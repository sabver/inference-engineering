// Ch00 实验：查询本地 GPU 硬件规格 + 实测纯显存拷贝带宽上限
// 编译（RTX 4070 / L4 为 sm_89；或直接用 -arch=native）：
//   nvcc -O3 -arch=sm_89 cuda-tutorial/labs/ch00_device_query.cu -o ch00_device_query
//   ./ch00_device_query

#include <cuda_runtime.h>
#include <cstdio>
#include <cstdlib>

#define CHECK_CUDA(call) do {                                            \
    cudaError_t err = (call);                                            \
    if (err != cudaSuccess) {                                            \
        std::fprintf(stderr, "CUDA error %s:%d: %s\n",                   \
                     __FILE__, __LINE__, cudaGetErrorString(err));       \
        std::exit(1);                                                    \
    }                                                                    \
} while (0)

__global__ void copy_vec4_kernel(const float4* __restrict__ in,
                                 float4* __restrict__ out, int vec_n) {
    int idx = blockIdx.x * blockDim.x + threadIdx.x;
    int stride = gridDim.x * blockDim.x;
    for (int i = idx; i < vec_n; i += stride) {
        out[i] = in[i];
    }
}

int main() {
    int count = 0;
    CHECK_CUDA(cudaGetDeviceCount(&count));
    if (count == 0) {
        std::printf("未检测到 CUDA GPU。\n");
        return 0;
    }

    cudaDeviceProp p{};
    CHECK_CUDA(cudaGetDeviceProperties(&p, 0));

    // CUDA 13 起推荐使用 cudaDeviceGetAttribute 获取显存频率（兼容 CUDA 11/12/13）
    int memClockKHz = 0;
    CHECK_CUDA(cudaDeviceGetAttribute(&memClockKHz, cudaDevAttrMemoryClockRate, 0));
    double peak_bw_gbs = 2.0 * memClockKHz * (p.memoryBusWidth / 8.0) / 1e6;

    std::printf("=== Ch00 GPU 硬件档案 ===\n");
    std::printf("设备名:           %s (Compute Capability %d.%d)\n", p.name, p.major, p.minor);
    std::printf("SM 数量:          %d\n", p.multiProcessorCount);
    std::printf("每 SM 最大线程:   %d (= %d Warps)\n",
                p.maxThreadsPerMultiProcessor, p.maxThreadsPerMultiProcessor / p.warpSize);
    std::printf("每 SM 最大 Block: %d\n", p.maxBlocksPerMultiProcessor);
    std::printf("每 SM 寄存器堆:   %d 个 32-bit (%.0f KB)\n",
                p.regsPerMultiprocessor, p.regsPerMultiprocessor * 4.0 / 1024.0);
    std::printf("每 SM 最大 SMEM:  %.0f KB (每 Block 默认上限 %.0f KB)\n",
                p.sharedMemPerMultiprocessor / 1024.0, p.sharedMemPerBlock / 1024.0);
    std::printf("显存容量 / 位宽:  %.2f GB / %d-bit\n",
                p.totalGlobalMem / (1024.0 * 1024.0 * 1024.0), p.memoryBusWidth);
    std::printf("理论显存带宽:     %.1f GB/s\n\n", peak_bw_gbs);

    // 实测 128 MB 数组纯拷贝带宽（读 128 MB + 写 128 MB = 256 MB）
    constexpr size_t N = 32 * 1024 * 1024; // 32M float = 128 MiB
    constexpr int VEC_N = static_cast<int>(N / 4);
    float *d_in = nullptr, *d_out = nullptr;
    CHECK_CUDA(cudaMalloc(&d_in, N * sizeof(float)));
    CHECK_CUDA(cudaMalloc(&d_out, N * sizeof(float)));
    CHECK_CUDA(cudaMemset(d_in, 1, N * sizeof(float)));

    int block = 256;
    int grid = p.multiProcessorCount * 32;

    // 预热
    for (int i = 0; i < 5; ++i) {
        copy_vec4_kernel<<<grid, block>>>(reinterpret_cast<const float4*>(d_in),
                                          reinterpret_cast<float4*>(d_out), VEC_N);
        CHECK_CUDA(cudaGetLastError());
    }
    CHECK_CUDA(cudaDeviceSynchronize());

    cudaEvent_t st, ed;
    CHECK_CUDA(cudaEventCreate(&st));
    CHECK_CUDA(cudaEventCreate(&ed));

    constexpr int ITERS = 50;
    CHECK_CUDA(cudaEventRecord(st));
    for (int i = 0; i < ITERS; ++i) {
        copy_vec4_kernel<<<grid, block>>>(reinterpret_cast<const float4*>(d_in),
                                          reinterpret_cast<float4*>(d_out), VEC_N);
        CHECK_CUDA(cudaGetLastError());
    }
    CHECK_CUDA(cudaEventRecord(ed));
    CHECK_CUDA(cudaEventSynchronize(ed));

    float ms = 0.0f;
    CHECK_CUDA(cudaEventElapsedTime(&ms, st, ed));
    double avg_ms = ms / ITERS;
    double bytes = 2.0 * N * sizeof(float);
    double measured_bw = (bytes / 1e9) / (avg_ms / 1e3);

    std::printf("=== 显存拷贝实测上限（256 MiB 搬运）===\n");
    std::printf("平均耗时: %.3f ms | 实测带宽: %.1f GB/s (理论峰值的 %.1f%%)\n",
                avg_ms, measured_bw,
                peak_bw_gbs > 0 ? measured_bw / peak_bw_gbs * 100.0 : 0.0);

    CHECK_CUDA(cudaEventDestroy(st));
    CHECK_CUDA(cudaEventDestroy(ed));
    CHECK_CUDA(cudaFree(d_in));
    CHECK_CUDA(cudaFree(d_out));
    return 0;
}
