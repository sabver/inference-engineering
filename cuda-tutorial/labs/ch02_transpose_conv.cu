// Ch02 实验：矩阵转置五版本（朴素 / SMEM / +1 Padding / XOR Swizzle / 32×8 4-Row ILP）+ 1D 卷积 Halo 复用
// 编译：
//   nvcc -O3 -arch=sm_89 --ptxas-options=-v cuda-tutorial/labs/ch02_transpose_conv.cu -o ch02_lab
//   ./ch02_lab

#include <cuda_runtime.h>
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

constexpr int TILE = 32;

// v0：朴素转置（读合并，写跨步）
__global__ void transpose_naive_v0(const float* __restrict__ in,
                                   float* __restrict__ out, int M, int N) {
    int x = blockIdx.x * TILE + threadIdx.x;
    int y = blockIdx.y * TILE + threadIdx.y;
    if (y < M && x < N) {
        out[x * M + y] = in[y * N + x];
    }
}

// v1：Shared Memory tile[32][32]（全局读写均合并，但读 tile[tx][ty] 触发 32-way Bank Conflict）
__global__ void transpose_smem_v1(const float* __restrict__ in,
                                  float* __restrict__ out, int M, int N) {
    __shared__ float tile[TILE][TILE];
    int x = blockIdx.x * TILE + threadIdx.x;
    int y = blockIdx.y * TILE + threadIdx.y;
    if (y < M && x < N) tile[threadIdx.y][threadIdx.x] = in[y * N + x];
    __syncthreads();
    int ox = blockIdx.y * TILE + threadIdx.x;
    int oy = blockIdx.x * TILE + threadIdx.y;
    if (oy < N && ox < M) out[oy * M + ox] = tile[threadIdx.x][threadIdx.y];
}

// v2a：+1 Padding（tile[32][33]）彻底消除 32-way Bank Conflict
__global__ void transpose_pad_v2a(const float* __restrict__ in,
                                  float* __restrict__ out, int M, int N) {
    __shared__ float tile[TILE][TILE + 1];
    int x = blockIdx.x * TILE + threadIdx.x;
    int y = blockIdx.y * TILE + threadIdx.y;
    if (y < M && x < N) tile[threadIdx.y][threadIdx.x] = in[y * N + x];
    __syncthreads();
    int ox = blockIdx.y * TILE + threadIdx.x;
    int oy = blockIdx.x * TILE + threadIdx.y;
    if (oy < N && ox < M) out[oy * M + ox] = tile[threadIdx.x][threadIdx.y];
}

// v2b：XOR Swizzle（零额外共享内存空间，tile[r][c ^ r] 消除冲突）
__global__ void transpose_swizzle_v2b(const float* __restrict__ in,
                                      float* __restrict__ out, int M, int N) {
    __shared__ float tile[TILE][TILE];
    int x = blockIdx.x * TILE + threadIdx.x;
    int y = blockIdx.y * TILE + threadIdx.y;
    if (y < M && x < N) tile[threadIdx.y][threadIdx.x ^ threadIdx.y] = in[y * N + x];
    __syncthreads();
    int ox = blockIdx.y * TILE + threadIdx.x;
    int oy = blockIdx.x * TILE + threadIdx.y;
    if (oy < N && ox < M) out[oy * M + ox] = tile[threadIdx.x][threadIdx.y ^ threadIdx.x];
}

// v2c：Mark Harris 经典 256 线程块 dim3(32, 8) + 4 行循环展开 + +1 Padding（高 Occupancy + 高 ILP）
constexpr int BLOCK_ROWS = 8;
__global__ void transpose_pad_ilp_v2c(const float* __restrict__ in,
                                      float* __restrict__ out, int M, int N) {
    __shared__ float tile[TILE][TILE + 1];
    int x = blockIdx.x * TILE + threadIdx.x;
    int y = blockIdx.y * TILE + threadIdx.y;
    #pragma unroll
    for (int j = 0; j < TILE; j += BLOCK_ROWS) {
        if (y + j < M && x < N) tile[threadIdx.y + j][threadIdx.x] = in[(y + j) * N + x];
    }
    __syncthreads();
    int ox = blockIdx.y * TILE + threadIdx.x;
    int oy = blockIdx.x * TILE + threadIdx.y;
    #pragma unroll
    for (int j = 0; j < TILE; j += BLOCK_ROWS) {
        if (oy + j < N && ox < M) out[(oy + j) * M + ox] = tile[threadIdx.x][threadIdx.y + j];
    }
}

// 1D 卷积（valid 模式）：朴素直读 vs Shared Memory Halo 复用
__global__ void conv1d_naive(const float* __restrict__ in,
                             const float* __restrict__ k,
                             float* __restrict__ out, int N, int K) {
    int out_n = N - K + 1;
    int idx = blockIdx.x * blockDim.x + threadIdx.x;
    if (idx < out_n) {
        float acc = 0.0f;
        for (int j = 0; j < K; ++j) acc += in[idx + j] * k[j];
        out[idx] = acc;
    }
}

__global__ void conv1d_smem(const float* __restrict__ in,
                            const float* __restrict__ k,
                            float* __restrict__ out, int N, int K) {
    extern __shared__ float smem[]; // 大小 = blockDim.x + K - 1
    int out_n = N - K + 1;
    int base = blockIdx.x * blockDim.x;
    int sm_len = blockDim.x + K - 1;
    for (int i = threadIdx.x; i < sm_len; i += blockDim.x) {
        int g = base + i;
        smem[i] = (g < N) ? in[g] : 0.0f;
    }
    __syncthreads();
    int idx = base + threadIdx.x;
    if (idx < out_n) {
        float acc = 0.0f;
        for (int j = 0; j < K; ++j) acc += smem[threadIdx.x + j] * k[j];
        out[idx] = acc;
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
    // 1) 完整初始化 4096×4096 缓冲区（确保后续转置与 1D 卷积全区间均无未初始化脏数据）
    constexpr int M = 4096, N = 4096;
    constexpr int RM = 4099, RN = 2051;
    constexpr size_t FULL_ELEMS = static_cast<size_t>(M) * N;
    std::vector<float> h_in(FULL_ELEMS), h_out(RM * RN);
    for (size_t i = 0; i < FULL_ELEMS; ++i) h_in[i] = static_cast<float>(i % 1009) * 0.125f;

    float *d_in = nullptr, *d_out = nullptr;
    CHECK_CUDA(cudaMalloc(&d_in, FULL_ELEMS * sizeof(float)));
    CHECK_CUDA(cudaMalloc(&d_out, FULL_ELEMS * sizeof(float)));
    CHECK_CUDA(cudaMemcpy(d_in, h_in.data(), FULL_ELEMS * sizeof(float), cudaMemcpyHostToDevice));

    dim3 blk(TILE, TILE);
    dim3 blk_ilp(TILE, BLOCK_ROWS);
    dim3 grd_rect((RN + TILE - 1) / TILE, (RM + TILE - 1) / TILE);

    auto verify_tp = [&](const char* name, auto launch) {
        CHECK_CUDA(cudaMemset(d_out, 0, RM * RN * sizeof(float)));
        launch();
        CHECK_CUDA(cudaGetLastError());
        CHECK_CUDA(cudaDeviceSynchronize());
        CHECK_CUDA(cudaMemcpy(h_out.data(), d_out, RM * RN * sizeof(float), cudaMemcpyDeviceToHost));
        float err = 0.0f;
        for (int r = 0; r < RM; ++r) {
            for (int c = 0; c < RN; ++c) {
                float v = h_out[c * RM + r], ref = h_in[r * RN + c];
                if (!std::isfinite(v)) { err = INFINITY; break; }
                err = std::fmax(err, std::fabs(v - ref));
            }
            if (!std::isfinite(err)) break;
        }
        std::printf("非方阵 %dx%d 校验 [%s]：max_abs_err = %.6f\n", RM, RN, name, err);
    };
    verify_tp("v0 朴素", [&]() { transpose_naive_v0<<<grd_rect, blk>>>(d_in, d_out, RM, RN); });
    verify_tp("v1 SMEM冲突", [&]() { transpose_smem_v1<<<grd_rect, blk>>>(d_in, d_out, RM, RN); });
    verify_tp("v2a Padding", [&]() { transpose_pad_v2a<<<grd_rect, blk>>>(d_in, d_out, RM, RN); });
    verify_tp("v2b Swizzle", [&]() { transpose_swizzle_v2b<<<grd_rect, blk>>>(d_in, d_out, RM, RN); });
    verify_tp("v2c 32x8 ILP", [&]() { transpose_pad_ilp_v2c<<<grd_rect, blk_ilp>>>(d_in, d_out, RM, RN); });
    std::printf("\n");

    // 2) 4096 x 4096 转置五版本带宽对比（读 64 MiB + 写 64 MiB = 134.2 MB）
    double bytes = 2.0 * M * N * sizeof(float);
    dim3 grd(N / TILE, M / TILE);

    double ms0  = bench_ms([&]() { transpose_naive_v0<<<grd, blk>>>(d_in, d_out, M, N); });
    double ms1  = bench_ms([&]() { transpose_smem_v1<<<grd, blk>>>(d_in, d_out, M, N); });
    double ms2a = bench_ms([&]() { transpose_pad_v2a<<<grd, blk>>>(d_in, d_out, M, N); });
    double ms2b = bench_ms([&]() { transpose_swizzle_v2b<<<grd, blk>>>(d_in, d_out, M, N); });
    double ms2c = bench_ms([&]() { transpose_pad_ilp_v2c<<<grd, blk_ilp>>>(d_in, d_out, M, N); });

    auto bw = [&](double ms) { return (bytes / 1e9) / (ms / 1e3); };
    std::printf("=== Ch02 4096x4096 FP32 矩阵转置带宽对比 ===\n");
    std::printf("v0  朴素转置 (写跨步):       %7.3f ms  |  %6.1f GB/s\n", ms0, bw(ms0));
    std::printf("v1  SMEM [32][32] (冲突):    %7.3f ms  |  %6.1f GB/s  (vs v0: %.2fx)\n", ms1, bw(ms1), ms0 / ms1);
    std::printf("v2a SMEM [32][33] Padding:   %7.3f ms  |  %6.1f GB/s  (vs v0: %.2fx)\n", ms2a, bw(ms2a), ms0 / ms2a);
    std::printf("v2b SMEM XOR Swizzle:        %7.3f ms  |  %6.1f GB/s  (vs v0: %.2fx)\n", ms2b, bw(ms2b), ms0 / ms2b);
    std::printf("v2c 32x8 4-Row ILP Padding:  %7.3f ms  |  %6.1f GB/s  (vs v0: %.2fx)\n\n", ms2c, bw(ms2c), ms0 / ms2c);

    // 3) 1D 卷积（N = 4M, K = 31）朴素 vs Shared Memory Halo（清零缓冲 + 抽样 CPU 双精度校验）
    constexpr int CN = 4 * 1024 * 1024, CK = 31, COUT = CN - CK + 1;
    std::vector<float> h_k(CK, 1.0f / CK), h_cn(COUT), h_cs(COUT);
    float *d_k = nullptr;
    CHECK_CUDA(cudaMalloc(&d_k, CK * sizeof(float)));
    CHECK_CUDA(cudaMemcpy(d_k, h_k.data(), CK * sizeof(float), cudaMemcpyHostToDevice));

    int c_blk = 256;
    int c_grd = (COUT + c_blk - 1) / c_blk;
    size_t smem_bytes = (c_blk + CK - 1) * sizeof(float);

    CHECK_CUDA(cudaMemset(d_out, 0, COUT * sizeof(float)));
    double ms_cn = bench_ms([&]() { conv1d_naive<<<c_grd, c_blk>>>(d_in, d_k, d_out, CN, CK); });
    CHECK_CUDA(cudaMemcpy(h_cn.data(), d_out, COUT * sizeof(float), cudaMemcpyDeviceToHost));

    CHECK_CUDA(cudaMemset(d_out, 0, COUT * sizeof(float)));
    double ms_cs = bench_ms([&]() { conv1d_smem<<<c_grd, c_blk, smem_bytes>>>(d_in, d_k, d_out, CN, CK); });
    CHECK_CUDA(cudaMemcpy(h_cs.data(), d_out, COUT * sizeof(float), cudaMemcpyDeviceToHost));

    float conv_diff = 0.0f, cpu_err = 0.0f;
    for (int i = 0; i < COUT; ++i) {
        if (!std::isfinite(h_cn[i]) || !std::isfinite(h_cs[i])) { conv_diff = INFINITY; break; }
        conv_diff = std::fmax(conv_diff, std::fabs(h_cn[i] - h_cs[i]));
    }
    const int probes[] = {0, 1, 255, 256, 10000, COUT - 2, COUT - 1};
    for (int i : probes) {
        double ref = 0.0;
        for (int j = 0; j < CK; ++j) ref += static_cast<double>(h_in[i + j]) * h_k[j];
        cpu_err = std::fmax(cpu_err, std::fabs(h_cs[i] - static_cast<float>(ref)));
    }
    std::printf("=== Ch02 1D 卷积（N=4M, K=%d, gpu_diff=%.2e, cpu_err=%.2e）对比 ===\n", CK, conv_diff, cpu_err);
    std::printf("朴素直读 HBM:     %7.3f ms\n", ms_cn);
    std::printf("SMEM Halo 复用:   %7.3f ms  (加速 %.2fx)\n", ms_cs, ms_cn / ms_cs);

    CHECK_CUDA(cudaFree(d_k));
    CHECK_CUDA(cudaFree(d_in));
    CHECK_CUDA(cudaFree(d_out));
    return 0;
}
