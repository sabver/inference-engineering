// Ch01 实验：跨步非合并 vs 连续合并 vs FLOAT4 128-bit 向量化（含奇数长度 N 校验）
// 编译（加 --ptxas-options=-v 观察寄存器占用）：
//   nvcc -O3 -arch=sm_89 --ptxas-options=-v cuda-tutorial/labs/ch01_elementwise_vec4.cu -o ch01_vec4
//   ./ch01_vec4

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

#define FLOAT4(val)  (reinterpret_cast<float4*>(&(val))[0])
#define CFLOAT4(val) (reinterpret_cast<const float4*>(&(val))[0])

// v0：把 row 绑给 threadIdx.x（2D 跨步非合并反面教材）
__global__ void mat_add_strided_v0(const float* __restrict__ A,
                                   const float* __restrict__ B,
                                   float* __restrict__ C, int M, int N) {
    int row = blockIdx.x * blockDim.x + threadIdx.x;
    int col = blockIdx.y * blockDim.y + threadIdx.y;
    if (row < M && col < N) {
        int idx = row * N + col;
        C[idx] = A[idx] + B[idx];
    }
}

// v1：1D 连续合并访存 + Grid-Stride Loop
__global__ void vec_add_coalesced_v1(const float* __restrict__ A,
                                     const float* __restrict__ B,
                                     float* __restrict__ C, int N) {
    int tid = blockIdx.x * blockDim.x + threadIdx.x;
    int stride = gridDim.x * blockDim.x;
    for (int i = tid; i < N; i += stride) {
        C[i] = A[i] + B[i];
    }
}

// v2：FLOAT4 128-bit 向量化 + 非 4 倍数尾部安全收尾（直接可用于 LeetGPU 冲榜）
__global__ void vec_add_f32x4_v2(const float* __restrict__ A,
                                 const float* __restrict__ B,
                                 float* __restrict__ C, int N) {
    int tid = blockIdx.x * blockDim.x + threadIdx.x;
    int stride = gridDim.x * blockDim.x;
    int vec_n = N / 4;
    for (int i = tid; i < vec_n; i += stride) {
        float4 a = CFLOAT4(A[i * 4]);
        float4 b = CFLOAT4(B[i * 4]);
        float4 c;
        c.x = a.x + b.x;
        c.y = a.y + b.y;
        c.z = a.z + b.z;
        c.w = a.w + b.w;
        FLOAT4(C[i * 4]) = c;
    }
    int tail = vec_n * 4 + tid;
    if (tail < N) {
        C[tail] = A[tail] + B[tail];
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
    // 1) 先跑奇数长度 N = 16,777,219（故意不能被 4 整除！）全版本正确性校验
    constexpr int ODD_N = (1 << 24) + 3;
    std::vector<float> h_a(ODD_N), h_b(ODD_N), h_c(ODD_N);
    for (int i = 0; i < ODD_N; ++i) {
        h_a[i] = static_cast<float>(i % 97) * 0.25f;
        h_b[i] = static_cast<float>(i % 53) * 0.5f;
    }

    float *d_a = nullptr, *d_b = nullptr, *d_c = nullptr;
    CHECK_CUDA(cudaMalloc(&d_a, ODD_N * sizeof(float)));
    CHECK_CUDA(cudaMalloc(&d_b, ODD_N * sizeof(float)));
    CHECK_CUDA(cudaMalloc(&d_c, ODD_N * sizeof(float)));
    CHECK_CUDA(cudaMemcpy(d_a, h_a.data(), ODD_N * sizeof(float), cudaMemcpyHostToDevice));
    CHECK_CUDA(cudaMemcpy(d_b, h_b.data(), ODD_N * sizeof(float), cudaMemcpyHostToDevice));

    auto verify = [&](const char* name, int len, auto launch) {
        CHECK_CUDA(cudaMemset(d_c, 0, len * sizeof(float)));
        launch();
        CHECK_CUDA(cudaGetLastError());
        CHECK_CUDA(cudaDeviceSynchronize());
        CHECK_CUDA(cudaMemcpy(h_c.data(), d_c, len * sizeof(float), cudaMemcpyDeviceToHost));
        float max_err = 0.0f;
        for (int i = 0; i < len; ++i) {
            max_err = std::fmax(max_err, std::fabs(h_c[i] - (h_a[i] + h_b[i])));
        }
        std::printf("正确性校验 [%s] (len=%d)：max_abs_err = %.6f\n", name, len, max_err);
    };

    // 2) 4096 x 4096（v0 使用 dim3(32, 8) 让同 Warp 32 线程沿列大跨步，复现 32 Sector / 12.5% 效率）
    constexpr int M = 4096, N = 4096, TOTAL = M * N;
    dim3 b2d(32, 8);
    dim3 g2d((M + 31) / 32, (N + 7) / 8);

    verify("v0 跨步非合并 4096x4096", TOTAL, [&]() { mat_add_strided_v0<<<g2d, b2d>>>(d_a, d_b, d_c, M, N); });
    verify("v1 连续合并 奇数长度", ODD_N, [&]() { vec_add_coalesced_v1<<<2048, 256>>>(d_a, d_b, d_c, ODD_N); });
    verify("v2 FLOAT4+尾部 奇数长度", ODD_N, [&]() { vec_add_f32x4_v2<<<2048, 256>>>(d_a, d_b, d_c, ODD_N); });
    std::printf("\n");

    // 3) 4096 x 4096 性能三阶对比（读 A + 读 B + 写 C = 3 * 16M * 4B = 201.3 MB）
    double bytes = 3.0 * TOTAL * sizeof(float);

    double ms_v0 = bench_ms([&]() { mat_add_strided_v0<<<g2d, b2d>>>(d_a, d_b, d_c, M, N); });
    double ms_v1 = bench_ms([&]() { vec_add_coalesced_v1<<<2048, 256>>>(d_a, d_b, d_c, TOTAL); });
    double ms_v2 = bench_ms([&]() { vec_add_f32x4_v2<<<2048, 256>>>(d_a, d_b, d_c, TOTAL); });

    auto bw = [&](double ms) { return (bytes / 1e9) / (ms / 1e3); };
    std::printf("=== Ch01 4096x4096 FP32 矩阵加法带宽对比（搬运 201.3 MB）===\n");
    std::printf("v0 跨步非合并 (dim3(32,8)): %7.3f ms  |  %6.1f GB/s\n", ms_v0, bw(ms_v0));
    std::printf("v1 连续合并 + Grid-Stride:  %7.3f ms  |  %6.1f GB/s  (vs v0: %.2fx)\n",
                ms_v1, bw(ms_v1), ms_v0 / ms_v1);
    std::printf("v2 FLOAT4 128-bit 向量化:   %7.3f ms  |  %6.1f GB/s  (vs v0: %.2fx, vs v1: %.2fx)\n",
                ms_v2, bw(ms_v2), ms_v0 / ms_v2, ms_v1 / ms_v2);

    CHECK_CUDA(cudaFree(d_a));
    CHECK_CUDA(cudaFree(d_b));
    CHECK_CUDA(cudaFree(d_c));
    return 0;
}
