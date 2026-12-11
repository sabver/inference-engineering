// Ch03 实验：16M Reduction 三版本（全局原子 / 朴素 SMEM 树 / FLOAT4+Warp Shuffle）+ Histogram 私有化热点对比
// 编译：
//   nvcc -O3 -arch=sm_89 --ptxas-options=-v cuda-tutorial/labs/ch03_reduce_hist.cu -o ch03_lab
//   ./ch03_lab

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

// ── Reduction v0：全员全局 atomicAdd（灾难基线） ──
__global__ void reduce_atomic_v0(const float* __restrict__ x, float* out, int N) {
    int idx = blockIdx.x * blockDim.x + threadIdx.x;
    if (idx < N) atomicAdd(out, x[idx]);
}

// ── Reduction v1：朴素 SMEM 交错寻址树（Warp 分支发散 + 高开销 % 运算，注：此写法零 Bank Conflict） ──
__global__ void reduce_smem_naive_v1(const float* __restrict__ x, float* out, int N) {
    __shared__ float sdata[256];
    int tid = threadIdx.x;
    int idx = blockIdx.x * blockDim.x + tid;
    sdata[tid] = (idx < N) ? x[idx] : 0.0f;
    __syncthreads();
    for (int s = 1; s < blockDim.x; s *= 2) {
        if (tid % (2 * s) == 0) {
            sdata[tid] += sdata[tid + s];
        }
        __syncthreads();
    }
    if (tid == 0) atomicAdd(out, sdata[0]);
}

// ── Reduction v2：三级减速器（FLOAT4 Grid-Stride + Warp Shuffle + 32B SMEM 汇总） ──
__device__ __forceinline__ float warp_reduce_sum(float val) {
    #pragma unroll
    for (int offset = 16; offset > 0; offset >>= 1) {
        val += __shfl_down_sync(0xffffffff, val, offset);
    }
    return val;
}

template <int BLOCK = 256>
__global__ void reduce_shuffle_v2(const float* __restrict__ x, float* out, int N) {
    int tid = threadIdx.x;
    int gid = blockIdx.x * BLOCK + tid;
    int stride = gridDim.x * BLOCK;

    float sum = 0.0f;
    int vec_n = N / 4;
    for (int i = gid; i < vec_n; i += stride) {
        float4 v = reinterpret_cast<const float4*>(x)[i];
        sum += (v.x + v.y) + (v.z + v.w);
    }
    int tail = vec_n * 4 + gid;
    if (tail < N) sum += x[tail];

    sum = warp_reduce_sum(sum);

    __shared__ float warp_sums[BLOCK / 32];
    int lane = tid & 31;
    int wid = tid >> 5;
    if (lane == 0) warp_sums[wid] = sum;
    __syncthreads();

    if (wid == 0) {
        sum = (lane < BLOCK / 32) ? warp_sums[lane] : 0.0f;
        sum = warp_reduce_sum(sum);
        if (lane == 0) atomicAdd(out, sum);
    }
}

// ── Histogram：全局原子 vs Shared Memory 私有化 ──
__global__ void hist_global_v0(const int* __restrict__ in, int* hist, int N, int B) {
    int gid = blockIdx.x * blockDim.x + threadIdx.x;
    int stride = gridDim.x * blockDim.x;
    for (int i = gid; i < N; i += stride) {
        int b = in[i];
        if (b >= 0 && b < B) atomicAdd(&hist[b], 1);
    }
}

__global__ void hist_priv_v1(const int* __restrict__ in, int* hist, int N, int B) {
    extern __shared__ int s_hist[];
    for (int b = threadIdx.x; b < B; b += blockDim.x) s_hist[b] = 0;
    __syncthreads();

    int gid = blockIdx.x * blockDim.x + threadIdx.x;
    int stride = gridDim.x * blockDim.x;
    for (int i = gid; i < N; i += stride) {
        int b = in[i];
        if (b >= 0 && b < B) atomicAdd(&s_hist[b], 1);
    }
    __syncthreads();

    for (int b = threadIdx.x; b < B; b += blockDim.x) {
        if (s_hist[b] > 0) atomicAdd(&hist[b], s_hist[b]);
    }
}

template <typename Fn>
double bench_ms(Fn fn, int warmup = 3, int iters = 20) {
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
    // 1) Reduction：先在 SMALL_N = (1<<20)+3 上做 FP32 精确尾部校验（262144.75 在 FP32 24-bit 尾数内精确无舍入！）
    constexpr int SMALL_N = (1 << 20) + 3;
    constexpr int N = (1 << 24) + 3;
    std::vector<float> h_x(N, 0.25f);
    double ref_small = 0.25 * SMALL_N; // 262144.75（精确可表示，能抓住任何漏算尾部的 Bug）

    float *d_x = nullptr, *d_out = nullptr;
    CHECK_CUDA(cudaMalloc(&d_x, N * sizeof(float)));
    CHECK_CUDA(cudaMalloc(&d_out, sizeof(float)));
    CHECK_CUDA(cudaMemcpy(d_x, h_x.data(), N * sizeof(float), cudaMemcpyHostToDevice));

    auto verify_reduce = [&](const char* name, auto launch) {
        CHECK_CUDA(cudaMemset(d_out, 0, sizeof(float)));
        launch();
        CHECK_CUDA(cudaGetLastError());
        CHECK_CUDA(cudaDeviceSynchronize());
        float h_out = 0.0f;
        CHECK_CUDA(cudaMemcpy(&h_out, d_out, sizeof(float), cudaMemcpyDeviceToHost));
        std::printf("Reduction 精确尾部校验 [%s] (N=%d)：GPU=%.2f vs CPU=%.2f (err=%.6f)\n",
                    name, SMALL_N, h_out, ref_small, std::fabs(h_out - ref_small));
    };
    int g_small = (SMALL_N + 255) / 256;
    verify_reduce("v0 全局原子", [&]() { reduce_atomic_v0<<<g_small, 256>>>(d_x, d_out, SMALL_N); });
    verify_reduce("v1 SMEM 树", [&]() { reduce_smem_naive_v1<<<g_small, 256>>>(d_x, d_out, SMALL_N); });
    verify_reduce("v2 Shuffle+f4", [&]() { reduce_shuffle_v2<256><<<512, 256>>>(d_x, d_out, SMALL_N); });
    std::printf("\n");

    // 计时循环外清零，确保只测纯 Kernel 耗时而不混入 cudaMemset 开销
    int g_full = (N + 255) / 256;
    CHECK_CUDA(cudaMemset(d_out, 0, sizeof(float)));
    double ms0 = bench_ms([&]() { reduce_atomic_v0<<<g_full, 256>>>(d_x, d_out, N); }, 2, 10);
    CHECK_CUDA(cudaMemset(d_out, 0, sizeof(float)));
    double ms1 = bench_ms([&]() { reduce_smem_naive_v1<<<g_full, 256>>>(d_x, d_out, N); });
    CHECK_CUDA(cudaMemset(d_out, 0, sizeof(float)));
    double ms2 = bench_ms([&]() { reduce_shuffle_v2<256><<<512, 256>>>(d_x, d_out, N); });
    double bytes = static_cast<double>(N) * sizeof(float);
    auto bw = [&](double ms) { return (bytes / 1e9) / (ms / 1e3); };

    std::printf("=== Ch03 16M FP32 Reduction 带宽对比（只读 67.1 MB）===\n");
    std::printf("v0 全员全局 atomicAdd:     %7.3f ms  |  %6.1f GB/s\n", ms0, bw(ms0));
    std::printf("v1 朴素 SMEM 交错树:       %7.3f ms  |  %6.1f GB/s  (vs v0: %.2fx)\n", ms1, bw(ms1), ms0 / ms1);
    std::printf("v2 FLOAT4 + Warp Shuffle:  %7.3f ms  |  %6.1f GB/s  (vs v0: %.2fx, vs v1: %.2fx)\n\n",
                ms2, bw(ms2), ms0 / ms2, ms1 / ms2);

    // 2) Histogram：对比「均匀分布」vs「全白极端单值热点」
    constexpr int HN = 16 * 1024 * 1024, B = 256;
    std::vector<int> h_unif(HN), h_skew(HN, 255);
    for (int i = 0; i < HN; ++i) h_unif[i] = i % B;

    int *d_in = nullptr, *d_hist = nullptr;
    CHECK_CUDA(cudaMalloc(&d_in, HN * sizeof(int)));
    CHECK_CUDA(cudaMalloc(&d_hist, B * sizeof(int)));

    auto test_hist = [&](const char* label, const std::vector<int>& data) {
        CHECK_CUDA(cudaMemcpy(d_in, data.data(), HN * sizeof(int), cudaMemcpyHostToDevice));
        std::vector<int> cpu_hist(B, 0), gpu_g(B, 0), gpu_p(B, 0);
        for (int x : data) if (x >= 0 && x < B) cpu_hist[x]++;

        // 逐桶对照 CPU 参考，同时验证全局原子版 v0 与 SMEM 私有化版 v1
        CHECK_CUDA(cudaMemset(d_hist, 0, B * sizeof(int)));
        hist_global_v0<<<512, 256>>>(d_in, d_hist, HN, B);
        CHECK_CUDA(cudaGetLastError());
        CHECK_CUDA(cudaDeviceSynchronize());
        CHECK_CUDA(cudaMemcpy(gpu_g.data(), d_hist, B * sizeof(int), cudaMemcpyDeviceToHost));

        CHECK_CUDA(cudaMemset(d_hist, 0, B * sizeof(int)));
        hist_priv_v1<<<512, 256, B * sizeof(int)>>>(d_in, d_hist, HN, B);
        CHECK_CUDA(cudaGetLastError());
        CHECK_CUDA(cudaDeviceSynchronize());
        CHECK_CUDA(cudaMemcpy(gpu_p.data(), d_hist, B * sizeof(int), cudaMemcpyDeviceToHost));

        int bad_g = 0, bad_p = 0;
        for (int b = 0; b < B; ++b) {
            if (gpu_g[b] != cpu_hist[b]) ++bad_g;
            if (gpu_p[b] != cpu_hist[b]) ++bad_p;
        }

        // 计时阶段不包含 cudaMemset（3 次 warmup + 20 次计时 = 23 次累加 ≈ 3.86e8 < INT_MAX，不溢出 int32）
        CHECK_CUDA(cudaMemset(d_hist, 0, B * sizeof(int)));
        double g_ms = bench_ms([&]() { hist_global_v0<<<512, 256>>>(d_in, d_hist, HN, B); });
        CHECK_CUDA(cudaMemset(d_hist, 0, B * sizeof(int)));
        double p_ms = bench_ms([&]() { hist_priv_v1<<<512, 256, B * sizeof(int)>>>(d_in, d_hist, HN, B); });
        std::printf("Histogram [%s] (逐桶错数 v0=%d, v1=%d)：全局原子 %.3f ms vs SMEM私有化 %.3f ms (加速 %.2fx)\n",
                    label, bad_g, bad_p, g_ms, p_ms, g_ms / p_ms);
    };

    std::printf("=== Ch03 16M 256-bin Histogram 热点压力测试 ===\n");
    test_hist("均匀分布", h_unif);
    test_hist("全白单桶热点", h_skew);

    CHECK_CUDA(cudaFree(d_in));
    CHECK_CUDA(cudaFree(d_hist));
    CHECK_CUDA(cudaFree(d_x));
    CHECK_CUDA(cudaFree(d_out));
    return 0;
}
