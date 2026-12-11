// Ch07 实验：FP16 Tensor Core HGEMM 三阶对比（v0 CUDA Core / v1 WMMA / v2 Raw PTX mma.m16n8k16 + ldmatrix + cp.async）
// 架构要求：Ampere / Ada / Hopper（SM 8.0+，如本地 RTX 4070 sm_89 或 Colab L4 sm_89 / A100 sm_80）
// 编译：
//   nvcc -O3 -arch=sm_89 --ptxas-options=-v cuda-tutorial/labs/ch07_hgemm_tensorcore.cu -o ch07_hgemm
//   ./ch07_hgemm

#include <cuda_fp16.h>
#include <cuda_runtime.h>
#include <mma.h>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <vector>

using namespace nvcuda;

#define CHECK_CUDA(call) do {                                            \
    cudaError_t err = (call);                                            \
    if (err != cudaSuccess) {                                            \
        std::fprintf(stderr, "CUDA error %s:%d: %s\n",                   \
                     __FILE__, __LINE__, cudaGetErrorString(err));       \
        std::exit(1);                                                    \
    }                                                                    \
} while (0)

// ── PTX 核心三件套（标准 PTX ISA 限定符顺序 + "memory" clobber 防止编译器越界重排） ──
#define CP_ASYNC_CG(dst_u32, src_ptr) \
    asm volatile("cp.async.cg.shared.global.L2::128B [%0], [%1], 16;\n" \
                 :: "r"(dst_u32), "l"(src_ptr) : "memory")
#define CP_ASYNC_COMMIT() asm volatile("cp.async.commit_group;\n" ::: "memory")
#define CP_ASYNC_WAIT_ALL() asm volatile("cp.async.wait_group 0;\n" ::: "memory")

#define LDMATRIX_X4(R0, R1, R2, R3, addr) \
    asm volatile("ldmatrix.sync.aligned.m8n8.x4.shared.b16 {%0, %1, %2, %3}, [%4];\n" \
                 : "=r"(R0), "=r"(R1), "=r"(R2), "=r"(R3) : "r"(addr) : "memory")
#define LDMATRIX_X2_T(R0, R1, addr) \
    asm volatile("ldmatrix.sync.aligned.m8n8.x2.trans.shared.b16 {%0, %1}, [%2];\n" \
                 : "=r"(R0), "=r"(R1) : "r"(addr) : "memory")
#define HMMA16816_F32(D0, D1, D2, D3, A0, A1, A2, A3, B0, B1, C0, C1, C2, C3) \
    asm volatile("mma.sync.aligned.m16n8k16.row.col.f32.f16.f16.f32 " \
                 "{%0, %1, %2, %3}, {%4, %5, %6, %7}, {%8, %9}, {%10, %11, %12, %13};\n" \
                 : "=f"(D0), "=f"(D1), "=f"(D2), "=f"(D3) \
                 : "r"(A0), "r"(A1), "r"(A2), "r"(A3), "r"(B0), "r"(B1), \
                   "f"(C0), "f"(C1), "f"(C2), "f"(C3))

// ── v0：FP16 走 CUDA Core（对照基线：完全没用 Tensor Core） ──
__global__ void hgemm_cudacore_v0(const half* __restrict__ A, const half* __restrict__ B,
                                  half* __restrict__ C, int M, int N, int K) {
    __shared__ half As[32][32];
    __shared__ half Bs[32][32];
    int row = blockIdx.y * 32 + threadIdx.y;
    int col = blockIdx.x * 32 + threadIdx.x;
    float acc = 0.0f;
    for (int k0 = 0; k0 < K; k0 += 32) {
        As[threadIdx.y][threadIdx.x] = A[row * K + k0 + threadIdx.x];
        Bs[threadIdx.y][threadIdx.x] = B[(k0 + threadIdx.y) * N + col];
        __syncthreads();
        #pragma unroll
        for (int k = 0; k < 32; ++k) acc += __half2float(As[threadIdx.y][k]) * __half2float(Bs[k][threadIdx.x]);
        __syncthreads();
    }
    C[row * N + col] = __float2half(acc);
}

// ── v1：WMMA API（1 Block = 4×2=8 Warps 算 64×64 输出块，经 SMEM 复用） ──
__global__ void hgemm_wmma_v1(const half* __restrict__ A, const half* __restrict__ B,
                              half* __restrict__ C, int M, int N, int K) {
    constexpr int BM = 64, BN = 64, BK = 16;
    __shared__ __align__(16) half As[BM][BK + 8];
    __shared__ __align__(16) half Bs[BK][BN + 8];

    int tid = threadIdx.x; // 0..255 (8 Warps)
    int wid = tid >> 5;    // 0..7 → 4×2 网格，每 Warp 管 16×32（2 个 16×16）
    int wr = wid >> 1;     // 0..3 (×16)
    int wc = wid & 1;      // 0..1 (×32)

    int bm = blockIdx.y * BM, bn = blockIdx.x * BN;
    wmma::fragment<wmma::matrix_a, 16, 16, 16, half, wmma::row_major> fa;
    wmma::fragment<wmma::matrix_b, 16, 16, 16, half, wmma::row_major> fb[2];
    wmma::fragment<wmma::accumulator, 16, 16, 16, float> fc[2];
    wmma::fill_fragment(fc[0], 0.0f);
    wmma::fill_fragment(fc[1], 0.0f);

    for (int k0 = 0; k0 < K; k0 += BK) {
        // 256 线程协作搬 As(64×16=1024 half = 4 half/线程) 与 Bs(16×64=1024 half)
        for (int i = tid; i < BM * BK; i += 256) As[i / BK][i % BK] = A[(bm + i / BK) * K + k0 + (i % BK)];
        for (int i = tid; i < BK * BN; i += 256) Bs[i / BN][i % BN] = B[(k0 + i / BN) * N + bn + (i % BN)];
        __syncthreads();

        wmma::load_matrix_sync(fa, &As[wr * 16][0], BK + 8);
        wmma::load_matrix_sync(fb[0], &Bs[0][wc * 32 + 0], BN + 8);
        wmma::load_matrix_sync(fb[1], &Bs[0][wc * 32 + 16], BN + 8);
        wmma::mma_sync(fc[0], fa, fb[0], fc[0]);
        wmma::mma_sync(fc[1], fa, fb[1], fc[1]);
        __syncthreads();
    }

    __shared__ __align__(16) float out_s[BM][BN];
    wmma::store_matrix_sync(&out_s[wr * 16][wc * 32 + 0], fc[0], BN, wmma::mem_row_major);
    wmma::store_matrix_sync(&out_s[wr * 16][wc * 32 + 16], fc[1], BN, wmma::mem_row_major);
    __syncthreads();
    for (int i = tid; i < BM * BN; i += 256) {
        C[(bm + i / BN) * N + bn + (i % BN)] = __float2half(out_s[i / BN][i % BN]);
    }
}

// ── v2：Raw PTX mma.m16n8k16 + ldmatrix.x4 + ldmatrix.x2.trans + cp.async（BM=64, BN=64, BK=16） ──
__global__ void hgemm_mma_ptx_v2(const half* __restrict__ A, const half* __restrict__ B,
                                 half* __restrict__ C, int M, int N, int K) {
    constexpr int BM = 64, BN = 64, BK = 16;
    __shared__ __align__(16) half As[BM][BK + 8];
    __shared__ __align__(16) half Bs[BK][BN + 8];

    int tid = threadIdx.x; // 256 线程 = 8 Warps
    int wid = tid >> 5, lane = tid & 31;
    int wr = wid >> 1; // 0..3 → 每 Warp 管 16 行 × 32 列（即 4 组 16×8 MMA！）
    int wc = wid & 1;  // 0..1

    int bm = blockIdx.y * BM, bn = blockIdx.x * BN;
    float c[4][4] = {{0.0f}}; // 4 个 16×8 子块 × 每线程 4 个 FP32 累加器

    for (int k0 = 0; k0 < K; k0 += BK) {
        // 每块 64×16=1024 half = 128 个 16B 块：前 128 线程 cp.async 搬 A，后 128 线程 cp.async 搬 B！
        if (tid < 128) {
            int ar = tid >> 1, ac = (tid & 1) * 8;
            uint32_t s_addr = static_cast<uint32_t>(__cvta_generic_to_shared(&As[ar][ac]));
            CP_ASYNC_CG(s_addr, &A[(bm + ar) * K + k0 + ac]);
        } else {
            int t = tid - 128;
            int br = t >> 3, bc = (t & 7) * 8;
            uint32_t s_addr = static_cast<uint32_t>(__cvta_generic_to_shared(&Bs[br][bc]));
            CP_ASYNC_CG(s_addr, &B[(k0 + br) * N + bn + bc]);
        }
        CP_ASYNC_COMMIT();
        CP_ASYNC_WAIT_ALL();
        __syncthreads();

        // ldmatrix.x4：直接按 W7 映射把 16×16 的 A 装进 4 个寄存器 ra[0..3]
        uint32_t ra[4];
        int a_lane_r = wr * 16 + (lane & 15);
        int a_lane_c = (lane >> 4) * 8;
        uint32_t a_ptr = static_cast<uint32_t>(__cvta_generic_to_shared(&As[a_lane_r][a_lane_c]));
        LDMATRIX_X4(ra[0], ra[1], ra[2], ra[3], a_ptr);

        // 对 4 块 16×8 的 B 依次执行 ldmatrix.x2.trans + HMMA16816_F32
        #pragma unroll
        for (int j = 0; j < 4; ++j) {
            uint32_t rb[2];
            int b_lane_r = lane & 15; // 0..15 行
            int b_lane_c = wc * 32 + j * 8;
            uint32_t b_ptr = static_cast<uint32_t>(__cvta_generic_to_shared(&Bs[b_lane_r][b_lane_c]));
            LDMATRIX_X2_T(rb[0], rb[1], b_ptr);
            HMMA16816_F32(c[j][0], c[j][1], c[j][2], c[j][3],
                          ra[0], ra[1], ra[2], ra[3], rb[0], rb[1],
                          c[j][0], c[j][1], c[j][2], c[j][3]);
        }
        __syncthreads();
    }

    // 严格按 W7 的 C/D 坐标映射直接写回全局显存（0 SMEM 写回开销！）
    int g = lane >> 2, t = lane & 3;
    #pragma unroll
    for (int j = 0; j < 4; ++j) {
        int r0 = bm + wr * 16 + g;
        int r1 = r0 + 8;
        int c0 = bn + wc * 32 + j * 8 + t * 2;
        C[r0 * N + c0]     = __float2half(c[j][0]);
        C[r0 * N + c0 + 1] = __float2half(c[j][1]);
        C[r1 * N + c0]     = __float2half(c[j][2]);
        C[r1 * N + c0 + 1] = __float2half(c[j][3]);
    }
}

template <typename Fn>
double bench_ms(Fn fn, int warmup = 5, int iters = 30) {
    for (int i = 0; i < warmup; ++i) {
        fn();
        CHECK_CUDA(cudaGetLastError());
    }
    CHECK_CUDA(cudaDeviceSynchronize());
    cudaEvent_t s, e;
    CHECK_CUDA(cudaEventCreate(&s));
    CHECK_CUDA(cudaEventCreate(&e));
    CHECK_CUDA(cudaEventRecord(s));
    for (int i = 0; i < iters; ++i) {
        fn();
        CHECK_CUDA(cudaGetLastError());
    }
    CHECK_CUDA(cudaEventRecord(e));
    CHECK_CUDA(cudaEventSynchronize(e));
    float ms = 0.0f;
    CHECK_CUDA(cudaEventElapsedTime(&ms, s, e));
    CHECK_CUDA(cudaEventDestroy(s));
    CHECK_CUDA(cudaEventDestroy(e));
    return ms / iters;
}

int main() {
    constexpr int M = 2048, N = 2048, K = 2048;
    std::vector<half> hA(M * K), hB(K * N), hC0(M * N), hC1(M * N), hC2(M * N);
    // 非零均值初始化，防止长内积正负完全抵消而掩盖精度或坐标映射错误
    for (int i = 0; i < M * K; ++i) hA[i] = __float2half(static_cast<float>((i % 7) - 2) * 0.08f);
    for (int i = 0; i < K * N; ++i) hB[i] = __float2half(static_cast<float>((i % 5) - 1) * 0.08f);

    half *dA = nullptr, *dB = nullptr, *dC = nullptr;
    CHECK_CUDA(cudaMalloc(&dA, M * K * sizeof(half)));
    CHECK_CUDA(cudaMalloc(&dB, K * N * sizeof(half)));
    CHECK_CUDA(cudaMalloc(&dC, M * N * sizeof(half)));
    CHECK_CUDA(cudaMemcpy(dA, hA.data(), M * K * sizeof(half), cudaMemcpyHostToDevice));
    CHECK_CUDA(cudaMemcpy(dB, hB.data(), K * N * sizeof(half), cudaMemcpyHostToDevice));

    CHECK_CUDA(cudaMemset(dC, 0, M * N * sizeof(half)));
    double ms0 = bench_ms([&]() { hgemm_cudacore_v0<<<dim3(N / 32, M / 32), dim3(32, 32)>>>(dA, dB, dC, M, N, K); });
    CHECK_CUDA(cudaMemcpy(hC0.data(), dC, M * N * sizeof(half), cudaMemcpyDeviceToHost));

    CHECK_CUDA(cudaMemset(dC, 0, M * N * sizeof(half)));
    double ms1 = bench_ms([&]() { hgemm_wmma_v1<<<dim3(N / 64, M / 64), 256>>>(dA, dB, dC, M, N, K); });
    CHECK_CUDA(cudaMemcpy(hC1.data(), dC, M * N * sizeof(half), cudaMemcpyDeviceToHost));

    CHECK_CUDA(cudaMemset(dC, 0, M * N * sizeof(half)));
    double ms2 = bench_ms([&]() { hgemm_mma_ptx_v2<<<dim3(N / 64, M / 64), 256>>>(dA, dB, dC, M, N, K); });
    CHECK_CUDA(cudaMemcpy(hC2.data(), dC, M * N * sizeof(half), cudaMemcpyDeviceToHost));

    float e1 = 0.0f, e2 = 0.0f, e_cpu = 0.0f;
    for (int i = 0; i < M * N; ++i) {
        float r0 = __half2float(hC0[i]), r1 = __half2float(hC1[i]), r2 = __half2float(hC2[i]);
        if (!std::isfinite(r0) || !std::isfinite(r1) || !std::isfinite(r2)) { e1 = e2 = INFINITY; break; }
        e1 = std::fmax(e1, std::fabs(r1 - r0));
        e2 = std::fmax(e2, std::fabs(r2 - r0));
    }
    // 抽样 64 个输出坐标做 CPU 双精度内积基准核验，防止全版本同步错位
    for (int s = 0; s < 64; ++s) {
        int r = (s * 31) % M, c = (s * 97) % N;
        double acc = 0.0;
        for (int k = 0; k < K; ++k) acc += static_cast<double>(__half2float(hA[r * K + k])) * __half2float(hB[k * N + c]);
        e_cpu = std::fmax(e_cpu, std::fabs(__half2float(hC2[r * N + c]) - static_cast<float>(acc)));
    }
    double gflops = 2.0 * M * N * K / 1e9;
    auto tf = [&](double ms) { return (gflops / 1e3) / (ms / 1e3); };

    std::printf("=== Ch07 2048×2048 FP16 HGEMM Tensor Core 实测（v2 vs CPU 抽样误差=%.4f）===\n", e_cpu);
    std::printf("v0 CUDA Core (基线):               %7.3f ms | %6.2f TFLOPS\n", ms0, tf(ms0));
    std::printf("v1 WMMA API (err=%.4f):          %7.3f ms | %6.2f TFLOPS (vs v0: %.1fx)\n", e1, ms1, tf(ms1), ms0 / ms1);
    std::printf("v2 PTX mma+ldmatrix+cp.async(%.4f): %7.3f ms | %6.2f TFLOPS (vs v0: %.1fx)\n", e2, ms2, tf(ms2), ms0 / ms2);

    CHECK_CUDA(cudaFree(dA)); CHECK_CUDA(cudaFree(dB)); CHECK_CUDA(cudaFree(dC));
    return 0;
}
