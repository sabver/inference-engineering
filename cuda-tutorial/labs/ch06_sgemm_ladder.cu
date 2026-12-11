// Ch06 实验：SGEMM 四阶演进（v0 朴素 / v1 SMEM 32x32 / v2 寄存器 8x8 任意尺寸安全 / v3 FLOAT4+转置As+双缓冲）
// 编译（务必用 --ptxas-options=-v 核对 0 spill！）：
//   nvcc -O3 -arch=sm_89 --ptxas-options=-v cuda-tutorial/labs/ch06_sgemm_ladder.cu -o ch06_sgemm
//   ./ch06_sgemm

#include <cuda_runtime.h>
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <vector>

#define CHECK_CUDA(call) do {                                            \
    cudaError_t err = (call);                                            \
    if (err != cudaSuccess) {                                            \
        std::fprintf(stderr, "CUDA error %s:%d: %s\n",                   \
                     __FILE__, __LINE__, cudaGetErrorString(err));       \
        std::exit(1);                                                    \
    }                                                                    \
} while (0)

#define FLOAT4(val)  (reinterpret_cast<float4*>(&(val))[0])
#define CFLOAT4(val) (reinterpret_cast<const float4*>(&(val))[0])

// ── v0：朴素三重循环（~7% 峰值 · 对应 Boehm Kernel 2 合并版） ──
__global__ void sgemm_naive_v0(const float* __restrict__ A, const float* __restrict__ B,
                               float* __restrict__ C, int M, int N, int K) {
    int col = blockIdx.x * blockDim.x + threadIdx.x;
    int row = blockIdx.y * blockDim.y + threadIdx.y;
    if (row < M && col < N) {
        float acc = 0.0f;
        for (int k = 0; k < K; ++k) acc += A[row * K + k] * B[k * N + col];
        C[row * N + col] = acc;
    }
}

// ── v1：32×32 Shared Memory Tiling（~14% 峰值） ──
template <int TILE = 32>
__global__ void sgemm_smem_v1(const float* __restrict__ A, const float* __restrict__ B,
                              float* __restrict__ C, int M, int N, int K) {
    __shared__ float As[TILE][TILE];
    __shared__ float Bs[TILE][TILE];
    int row = blockIdx.y * TILE + threadIdx.y;
    int col = blockIdx.x * TILE + threadIdx.x;
    float acc = 0.0f;
    for (int k0 = 0; k0 < K; k0 += TILE) {
        As[threadIdx.y][threadIdx.x] = (row < M && k0 + threadIdx.x < K) ? A[row * K + k0 + threadIdx.x] : 0.0f;
        Bs[threadIdx.y][threadIdx.x] = (k0 + threadIdx.y < K && col < N) ? B[(k0 + threadIdx.y) * N + col] : 0.0f;
        __syncthreads();
        #pragma unroll
        for (int k = 0; k < TILE; ++k) acc += As[threadIdx.y][k] * Bs[k][threadIdx.x];
        __syncthreads();
    }
    if (row < M && col < N) C[row * N + col] = acc;
}

// ── v2：2D Register Tiling（BM=128, BN=128, BK=8, TM=8, TN=8 · 任意 M/N/K 边界安全，LeetGPU 冲榜直接可用！） ──
__global__ void sgemm_reg8x8_v2(const float* __restrict__ A, const float* __restrict__ B,
                                float* __restrict__ C, int M, int N, int K) {
    constexpr int BM = 128, BN = 128, BK = 8, TM = 8, TN = 8;
    __shared__ float As[BK][BM + 4]; // 转置存放 As 便于沿 M 向连续读（完整 0 Bank Conflict 见 v3）
    __shared__ float Bs[BK][BN];

    int tx = threadIdx.x; // 0..15
    int ty = threadIdx.y; // 0..15
    int tid = ty * 16 + tx; // 0..255
    int block_row = blockIdx.y * BM;
    int block_col = blockIdx.x * BN;

    float reg_c[TM][TN] = {0.0f};
    float reg_a[TM], reg_b[TN];

    // 256 线程协作搬 As(128×8=1024) 与 Bs(8×128=1024)：每线程各搬 4 个 float
    int a_row = tid >> 1;          // 0..127
    int a_col = (tid & 1) * 4;     // 0 or 4
    int b_row = tid >> 5;          // 0..7
    int b_col = (tid & 31) * 4;    // 0, 4, ..., 124

    for (int k0 = 0; k0 < K; k0 += BK) {
        #pragma unroll
        for (int i = 0; i < 4; ++i) {
            int gr = block_row + a_row, gc = k0 + a_col + i;
            As[a_col + i][a_row] = (gr < M && gc < K) ? A[gr * K + gc] : 0.0f;
            int br = k0 + b_row, bc = block_col + b_col + i;
            Bs[b_row][b_col + i] = (br < K && bc < N) ? B[br * N + bc] : 0.0f;
        }
        __syncthreads();

        #pragma unroll
        for (int k = 0; k < BK; ++k) {
            #pragma unroll
            for (int m = 0; m < TM; ++m) reg_a[m] = As[k][ty * TM + m];
            #pragma unroll
            for (int n = 0; n < TN; ++n) reg_b[n] = Bs[k][tx * TN + n];
            #pragma unroll
            for (int m = 0; m < TM; ++m)
                #pragma unroll
                for (int n = 0; n < TN; ++n)
                    reg_c[m][n] = fmaf(reg_a[m], reg_b[n], reg_c[m][n]);
        }
        __syncthreads();
    }

    #pragma unroll
    for (int m = 0; m < TM; ++m) {
        int gr = block_row + ty * TM + m;
        if (gr >= M) continue;
        #pragma unroll
        for (int n = 0; n < TN; ++n) {
            int gc = block_col + tx * TN + n;
            if (gc < N) C[gr * N + gc] = reg_c[m][n];
        }
    }
}

// ── v3：FLOAT4 128-bit 向量化 + 半幅零冲突布局 (ty*4 / ty*4+64, tx*4 / tx*4+64) + 双缓冲 dbuf ──
// 要求 M, N 为 128 倍数，K 为 8 倍数；对标 LeetCUDA sgemm_t_8x8_sliced_k_f32x4_bcf_dbuf
__global__ void sgemm_f4_bcf_dbuf_v3(const float* __restrict__ A, const float* __restrict__ B,
                                     float* __restrict__ C, int M, int N, int K) {
    constexpr int BM = 128, BN = 128, BK = 8, TM = 8, TN = 8;
    __shared__ __align__(16) float As[2][BK][BM + 4];
    __shared__ __align__(16) float Bs[2][BK][BN];

    int tx = threadIdx.x, ty = threadIdx.y;
    int tid = ty * 16 + tx;
    int block_row = blockIdx.y * BM, block_col = blockIdx.x * BN;

    int a_row = tid >> 1, a_col = (tid & 1) * 4;
    int b_row = tid >> 5, b_col = (tid & 31) * 4;

    alignas(16) float reg_c[TM][TN] = {{0.0f}};
    alignas(16) float reg_a[TM], reg_b[TN];

    // 预取第 0 块进槽 0
    {
        float4 va = CFLOAT4(A[(block_row + a_row) * K + a_col]);
        As[0][a_col + 0][a_row] = va.x;
        As[0][a_col + 1][a_row] = va.y;
        As[0][a_col + 2][a_row] = va.z;
        As[0][a_col + 3][a_row] = va.w;
        FLOAT4(Bs[0][b_row][b_col]) = CFLOAT4(B[b_row * N + block_col + b_col]);
    }
    __syncthreads();

    int write_buf = 1;
    for (int k0 = BK; k0 <= K; k0 += BK) {
        int read_buf = write_buf ^ 1;
        float4 next_a{}, next_b{};
        if (k0 < K) {
            next_a = CFLOAT4(A[(block_row + a_row) * K + k0 + a_col]);
            next_b = CFLOAT4(B[(k0 + b_row) * N + block_col + b_col]);
        }

        // 在 read_buf 上做 8×8 外积计算：
        // 每线程取 [ty*4..+3, ty*4+64..+67] 与 [tx*4..+3, tx*4+64..+67]
        // 同半 Warp (tx=0..7 与 tx=8..15) 的 LDS.128 各自精准落满 32 个独立 Bank，彻底 0 Bank Conflict！
        #pragma unroll
        for (int k = 0; k < BK; ++k) {
            FLOAT4(reg_a[0]) = FLOAT4(As[read_buf][k][ty * 4 + 0]);
            FLOAT4(reg_a[4]) = FLOAT4(As[read_buf][k][ty * 4 + 64]);
            FLOAT4(reg_b[0]) = FLOAT4(Bs[read_buf][k][tx * 4 + 0]);
            FLOAT4(reg_b[4]) = FLOAT4(Bs[read_buf][k][tx * 4 + 64]);
            #pragma unroll
            for (int m = 0; m < TM; ++m)
                #pragma unroll
                for (int n = 0; n < TN; ++n)
                    reg_c[m][n] = fmaf(reg_a[m], reg_b[n], reg_c[m][n]);
        }

        if (k0 < K) {
            As[write_buf][a_col + 0][a_row] = next_a.x;
            As[write_buf][a_col + 1][a_row] = next_a.y;
            As[write_buf][a_col + 2][a_row] = next_a.z;
            As[write_buf][a_col + 3][a_row] = next_a.w;
            FLOAT4(Bs[write_buf][b_row][b_col]) = next_b;
            __syncthreads();
            write_buf ^= 1;
        }
    }

    // 向量化合并写回 4 块 4×4（每条 STG.E.128 跨 tx=0..15 连续 256B 完全合并！）
    #pragma unroll
    for (int i = 0; i < 4; ++i) {
        int gr_top = block_row + ty * 4 + i;
        int gr_bot = gr_top + 64;
        int gc_l = block_col + tx * 4;
        int gc_r = gc_l + 64;
        FLOAT4(C[gr_top * N + gc_l]) = FLOAT4(reg_c[i][0]);
        FLOAT4(C[gr_top * N + gc_r]) = FLOAT4(reg_c[i][4]);
        FLOAT4(C[gr_bot * N + gc_l]) = FLOAT4(reg_c[i + 4][0]);
        FLOAT4(C[gr_bot * N + gc_r]) = FLOAT4(reg_c[i + 4][4]);
    }
}

template <typename Fn>
double bench_ms(Fn fn, int warmup = 3, int iters = 15) {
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

int main(int argc, char** argv) {
    // 默认 4096×4096（总显存 201 MB > RTX 4070 36 MB L2，避免小矩阵 L2 缓存虚高；可传 ./ch06_sgemm 2048）
    int M = (argc > 1) ? std::atoi(argv[1]) : 4096;
    if (M < 1024 || M % 128 != 0) M = 4096;
    int N = M, K = M;

    // 1) 非整除尺寸 1027 × 1031 × 517 校验 v2 vs v1（确保 ./ch06_sgemm 1024 也有足够缓冲）
    constexpr int RM = 1027, RN = 1031, RK = 517;
    size_t max_elems = std::max<size_t>(static_cast<size_t>(M) * N, static_cast<size_t>(RM) * RN);
    std::vector<float> hA(max_elems), hB(max_elems), hC1(max_elems), hC2(max_elems);
    // 必须先转为有符号 int 再减，严防无符号 size_t 下溢成 1.84e19 导致矩阵乘全部溢出 +Inf！
    for (size_t i = 0; i < max_elems; ++i) {
        hA[i] = static_cast<float>(static_cast<int>((i * 13) % 19) - 8) * 0.1f;
        hB[i] = static_cast<float>(static_cast<int>((i * 7) % 17) - 7) * 0.1f;
    }
    float *dA = nullptr, *dB = nullptr, *dC = nullptr;
    CHECK_CUDA(cudaMalloc(&dA, max_elems * sizeof(float)));
    CHECK_CUDA(cudaMalloc(&dB, max_elems * sizeof(float)));
    CHECK_CUDA(cudaMalloc(&dC, max_elems * sizeof(float)));
    CHECK_CUDA(cudaMemcpy(dA, hA.data(), max_elems * sizeof(float), cudaMemcpyHostToDevice));
    CHECK_CUDA(cudaMemcpy(dB, hB.data(), max_elems * sizeof(float), cudaMemcpyHostToDevice));

    CHECK_CUDA(cudaMemset(dC, 0, max_elems * sizeof(float)));
    sgemm_smem_v1<32><<<dim3((RN + 31) / 32, (RM + 31) / 32), dim3(32, 32)>>>(dA, dB, dC, RM, RN, RK);
    CHECK_CUDA(cudaGetLastError());
    CHECK_CUDA(cudaMemcpy(hC1.data(), dC, RM * RN * sizeof(float), cudaMemcpyDeviceToHost));
    CHECK_CUDA(cudaMemset(dC, 0, max_elems * sizeof(float)));
    sgemm_reg8x8_v2<<<dim3((RN + 127) / 128, (RM + 127) / 128), dim3(16, 16)>>>(dA, dB, dC, RM, RN, RK);
    CHECK_CUDA(cudaGetLastError());
    CHECK_CUDA(cudaMemcpy(hC2.data(), dC, RM * RN * sizeof(float), cudaMemcpyDeviceToHost));

    float rect_err = 0.0f;
    for (int i = 0; i < RM * RN; ++i) {
        if (!std::isfinite(hC1[i]) || !std::isfinite(hC2[i])) { rect_err = INFINITY; break; }
        rect_err = std::fmax(rect_err, std::fabs(hC1[i] - hC2[i]));
    }
    std::printf("非整除矩阵 (%d × %d × %d) v2 校验：max_abs_err = %.6f\n\n", RM, RN, RK, rect_err);

    // 2) M × N × K 四阶性能爬梯
    double gflops = 2.0 * M * N * K / 1e9;

    double ms0 = bench_ms([&]() { sgemm_naive_v0<<<dim3(N / 16, M / 16), dim3(16, 16)>>>(dA, dB, dC, M, N, K); }, 1, 3);
    CHECK_CUDA(cudaMemset(dC, 0, static_cast<size_t>(M) * N * sizeof(float)));
    double ms1 = bench_ms([&]() { sgemm_smem_v1<32><<<dim3(N / 32, M / 32), dim3(32, 32)>>>(dA, dB, dC, M, N, K); }, 2, 8);
    CHECK_CUDA(cudaMemcpy(hC2.data(), dC, static_cast<size_t>(M) * N * sizeof(float), cudaMemcpyDeviceToHost));

    double ms2 = bench_ms([&]() { sgemm_reg8x8_v2<<<dim3(N / 128, M / 128), dim3(16, 16)>>>(dA, dB, dC, M, N, K); }, 2, 10);
    CHECK_CUDA(cudaMemset(dC, 0, static_cast<size_t>(M) * N * sizeof(float)));
    double ms3 = bench_ms([&]() { sgemm_f4_bcf_dbuf_v3<<<dim3(N / 128, M / 128), dim3(16, 16)>>>(dA, dB, dC, M, N, K); }, 2, 10);
    CHECK_CUDA(cudaMemcpy(hC1.data(), dC, static_cast<size_t>(M) * N * sizeof(float), cudaMemcpyDeviceToHost));

    float v3_err = 0.0f;
    for (size_t i = 0; i < static_cast<size_t>(M) * N; ++i) {
        if (!std::isfinite(hC1[i]) || !std::isfinite(hC2[i])) { v3_err = INFINITY; break; }
        v3_err = std::fmax(v3_err, std::fabs(hC1[i] - hC2[i]));
    }

    auto tf = [&](double ms) { return (gflops / 1e3) / (ms / 1e3); };
    std::printf("=== Ch06 %d×%d FP32 SGEMM 四阶记分牌（v3 vs v1 最大误差=%.2e）===\n", M, N, v3_err);
    std::printf("v0 朴素 1×1:                 %7.3f ms  |  %6.2f TFLOPS\n", ms0, tf(ms0));
    std::printf("v1 Block SMEM (32×32):       %7.3f ms  |  %6.2f TFLOPS  (vs v0: %.1fx)\n", ms1, tf(ms1), ms0 / ms1);
    std::printf("v2 Register 2D Tile (8×8):   %7.3f ms  |  %6.2f TFLOPS  (vs v0: %.1fx)\n", ms2, tf(ms2), ms0 / ms2);
    std::printf("v3 FLOAT4 + 零冲突 + dbuf:   %7.3f ms  |  %6.2f TFLOPS  (vs v0: %.1fx)\n", ms3, tf(ms3), ms0 / ms3);

    CHECK_CUDA(cudaFree(dA)); CHECK_CUDA(cudaFree(dB)); CHECK_CUDA(cudaFree(dC));
    return 0;
}
