// Ch04 实验：任意大 N 的 3-Pass 层次化 Prefix Sum + Shared Memory Bitonic Sort + 偏斜 CSR SpMV 对比
// 编译：
//   nvcc -O3 -arch=sm_89 cuda-tutorial/labs/ch04_scan_sort_spmv.cu -o ch04_lab
//   ./ch04_lab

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

// ── 1. 层次化 Warp + Block Prefix Sum（支持任意长度 3-Pass 递归） ──
__device__ __forceinline__ int warp_inclusive_scan_i32(int val) {
    int lane = threadIdx.x & 31;
    #pragma unroll
    for (int d = 1; d < 32; d <<= 1) {
        int up = __shfl_up_sync(0xffffffff, val, d);
        if (lane >= d) val += up;
    }
    return val;
}

template <int BLOCK = 256>
__global__ void block_scan_i32(const int* __restrict__ in, int* __restrict__ out,
                               int* __restrict__ block_sums, int N) {
    __shared__ int warp_totals[BLOCK / 32];
    int tid = threadIdx.x;
    int gid = blockIdx.x * BLOCK + tid;
    int lane = tid & 31, wid = tid >> 5;

    int val = (gid < N) ? in[gid] : 0;
    val = warp_inclusive_scan_i32(val);
    if (lane == 31) warp_totals[wid] = val;
    __syncthreads();

    if (wid == 0) {
        int w = (lane < BLOCK / 32) ? warp_totals[lane] : 0;
        int scanned = warp_inclusive_scan_i32(w);
        if (lane < BLOCK / 32) warp_totals[lane] = scanned; // 必须拦截 lane >= BLOCK/32，严防 SMEM 越界写
    }
    __syncthreads();

    int res = val + ((wid > 0) ? warp_totals[wid - 1] : 0);
    if (gid < N) out[gid] = res;
    if (block_sums && tid == BLOCK - 1) block_sums[blockIdx.x] = res;
}

template <int BLOCK = 256>
__global__ void add_block_offsets_i32(int* __restrict__ out,
                                      const int* __restrict__ scanned_sums, int N) {
    int gid = blockIdx.x * BLOCK + threadIdx.x;
    if (blockIdx.x > 0 && gid < N) {
        out[gid] += scanned_sums[blockIdx.x - 1];
    }
}

void gpu_inclusive_scan_i32(const int* d_in, int* d_out, int N) {
    constexpr int BLOCK = 256;
    int grid = (N + BLOCK - 1) / BLOCK;
    if (grid <= 1) {
        block_scan_i32<BLOCK><<<1, BLOCK>>>(d_in, d_out, nullptr, N);
        CHECK_CUDA(cudaGetLastError());
        return;
    }
    int *d_sums = nullptr, *d_sums_scanned = nullptr;
    CHECK_CUDA(cudaMalloc(&d_sums, grid * sizeof(int)));
    CHECK_CUDA(cudaMalloc(&d_sums_scanned, grid * sizeof(int)));

    block_scan_i32<BLOCK><<<grid, BLOCK>>>(d_in, d_out, d_sums, N);
    CHECK_CUDA(cudaGetLastError());
    gpu_inclusive_scan_i32(d_sums, d_sums_scanned, grid); // 递归扫块总和
    add_block_offsets_i32<BLOCK><<<grid, BLOCK>>>(d_out, d_sums_scanned, N);
    CHECK_CUDA(cudaGetLastError());

    CHECK_CUDA(cudaFree(d_sums));
    CHECK_CUDA(cudaFree(d_sums_scanned));
}

// ── 2. Shared Memory Bitonic Sort（N = 1024，2 的幂次块内排序演示） ──
__global__ void bitonic_sort_1024(float* __restrict__ data) {
    __shared__ float s[1024];
    int tid = threadIdx.x;
    s[tid] = data[tid];
    __syncthreads();

    for (int k = 2; k <= 1024; k <<= 1) {
        for (int j = k >> 1; j > 0; j >>= 1) {
            int ixj = tid ^ j;
            if (ixj > tid) {
                bool asc = ((tid & k) == 0);
                float a = s[tid], b = s[ixj];
                if ((asc && a > b) || (!asc && a < b)) {
                    s[tid] = b;
                    s[ixj] = a;
                }
            }
            __syncthreads();
        }
    }
    data[tid] = s[tid];
}

// ── 3. CSR SpMV：Thread-per-Row vs Warp-per-Row ──
__global__ void spmv_csr_thread(int rows, const int* __restrict__ rp,
                                const int* __restrict__ ci, const float* __restrict__ val,
                                const float* __restrict__ x, float* __restrict__ y) {
    int r = blockIdx.x * blockDim.x + threadIdx.x;
    if (r >= rows) return;
    float sum = 0.0f;
    for (int j = rp[r]; j < rp[r + 1]; ++j) sum += val[j] * x[ci[j]];
    y[r] = sum;
}

__global__ void spmv_csr_warp(int rows, const int* __restrict__ rp,
                              const int* __restrict__ ci, const float* __restrict__ val,
                              const float* __restrict__ x, float* __restrict__ y) {
    int r = (blockIdx.x * blockDim.x + threadIdx.x) >> 5;
    int lane = threadIdx.x & 31;
    if (r >= rows) return;
    float sum = 0.0f;
    for (int j = rp[r] + lane; j < rp[r + 1]; j += 32) {
        sum += val[j] * __ldg(&x[ci[j]]);
    }
    #pragma unroll
    for (int off = 16; off > 0; off >>= 1)
        sum += __shfl_down_sync(0xffffffff, sum, off);
    if (lane == 0) y[r] = sum;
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
    // 1) 验证非 2 的幂次大数组 N = 2,000,003 的 3-Pass Inclusive Scan
    constexpr int SN = 2000003;
    std::vector<int> h_in(SN), h_out(SN);
    for (int i = 0; i < SN; ++i) h_in[i] = (i % 7) - 3;

    int *d_in = nullptr, *d_out = nullptr;
    CHECK_CUDA(cudaMalloc(&d_in, SN * sizeof(int)));
    CHECK_CUDA(cudaMalloc(&d_out, SN * sizeof(int)));
    CHECK_CUDA(cudaMemcpy(d_in, h_in.data(), SN * sizeof(int), cudaMemcpyHostToDevice));

    gpu_inclusive_scan_i32(d_in, d_out, SN);
    CHECK_CUDA(cudaDeviceSynchronize());
    CHECK_CUDA(cudaMemcpy(h_out.data(), d_out, SN * sizeof(int), cudaMemcpyDeviceToHost));

    long long acc = 0, mismatches = 0;
    for (int i = 0; i < SN; ++i) {
        acc += h_in[i];
        if (h_out[i] != static_cast<int>(acc)) ++mismatches;
    }
    std::printf("[实验 1] 3-Pass Prefix Sum (N=%d)：mismatches = %lld (末尾和=%d)\n",
                SN, mismatches, h_out[SN - 1]);
    CHECK_CUDA(cudaFree(d_in));
    CHECK_CUDA(cudaFree(d_out));

    // 2) 验证 1024 元素 Bitonic Sort
    std::vector<float> h_sort(1024), h_ref(1024);
    for (int i = 0; i < 1024; ++i) h_sort[i] = h_ref[i] = static_cast<float>((i * 37) % 1024) - 500.0f;
    std::sort(h_ref.begin(), h_ref.end());
    float* d_sort = nullptr;
    CHECK_CUDA(cudaMalloc(&d_sort, 1024 * sizeof(float)));
    CHECK_CUDA(cudaMemcpy(d_sort, h_sort.data(), 1024 * sizeof(float), cudaMemcpyHostToDevice));
    bitonic_sort_1024<<<1, 1024>>>(d_sort);
    CHECK_CUDA(cudaGetLastError());
    CHECK_CUDA(cudaDeviceSynchronize());
    CHECK_CUDA(cudaMemcpy(h_sort.data(), d_sort, 1024 * sizeof(float), cudaMemcpyDeviceToHost));
    float sort_err = 0.0f;
    for (int i = 0; i < 1024; ++i) sort_err = std::fmax(sort_err, std::fabs(h_sort[i] - h_ref[i]));
    std::printf("[实验 2] Bitonic Sort (N=1024)：max_abs_err = %.6f\n\n", sort_err);
    CHECK_CUDA(cudaFree(d_sort));

    // 3) 构造极偏斜 CSR 矩阵（非常数 val 与 hx，确保能检出 col_idx 索引错误）
    constexpr int ROWS = 8192, COLS = 8192;
    std::vector<int> rp(ROWS + 1, 0), ci;
    std::vector<float> val, hx(COLS), hy1(ROWS), hy2(ROWS), h_cpu(ROWS, 0.0f);
    for (int c = 0; c < COLS; ++c) hx[c] = static_cast<float>((c % 17) + 1) * 0.125f;
    for (int r = 0; r < ROWS; ++r) {
        int len = (r % 32 == 0) ? 4096 : 4;
        double rsum = 0.0;
        for (int k = 0; k < len; ++k) {
            int col = (r + k * 7) % COLS;
            float v = static_cast<float>((k % 11) + 1) * 0.25f;
            ci.push_back(col);
            val.push_back(v);
            rsum += static_cast<double>(v) * static_cast<double>(hx[col]);
        }
        h_cpu[r] = static_cast<float>(rsum);
        rp[r + 1] = static_cast<int>(ci.size());
    }
    int nnz = static_cast<int>(ci.size());
    int *d_rp = nullptr, *d_ci = nullptr;
    float *d_val = nullptr, *d_x = nullptr, *d_y = nullptr;
    CHECK_CUDA(cudaMalloc(&d_rp, (ROWS + 1) * sizeof(int)));
    CHECK_CUDA(cudaMalloc(&d_ci, nnz * sizeof(int)));
    CHECK_CUDA(cudaMalloc(&d_val, nnz * sizeof(float)));
    CHECK_CUDA(cudaMalloc(&d_x, COLS * sizeof(float)));
    CHECK_CUDA(cudaMalloc(&d_y, ROWS * sizeof(float)));
    CHECK_CUDA(cudaMemcpy(d_rp, rp.data(), (ROWS + 1) * sizeof(int), cudaMemcpyHostToDevice));
    CHECK_CUDA(cudaMemcpy(d_ci, ci.data(), nnz * sizeof(int), cudaMemcpyHostToDevice));
    CHECK_CUDA(cudaMemcpy(d_val, val.data(), nnz * sizeof(float), cudaMemcpyHostToDevice));
    CHECK_CUDA(cudaMemcpy(d_x, hx.data(), COLS * sizeof(float), cudaMemcpyHostToDevice));

    double ms_t = bench_ms([&]() { spmv_csr_thread<<<(ROWS + 255) / 256, 256>>>(ROWS, d_rp, d_ci, d_val, d_x, d_y); });
    CHECK_CUDA(cudaMemcpy(hy1.data(), d_y, ROWS * sizeof(float), cudaMemcpyDeviceToHost));
    double ms_w = bench_ms([&]() { spmv_csr_warp<<<(ROWS * 32 + 255) / 256, 256>>>(ROWS, d_rp, d_ci, d_val, d_x, d_y); });
    CHECK_CUDA(cudaMemcpy(hy2.data(), d_y, ROWS * sizeof(float), cudaMemcpyDeviceToHost));

    float err_t = 0.0f, err_w = 0.0f;
    for (int r = 0; r < ROWS; ++r) {
        err_t = std::fmax(err_t, std::fabs(hy1[r] - h_cpu[r]));
        err_w = std::fmax(err_w, std::fabs(hy2[r] - h_cpu[r]));
    }
    std::printf("[实验 3] 偏斜 CSR SpMV (rows=%d, nnz=%d, err_t=%.2e, err_w=%.2e)\n", ROWS, nnz, err_t, err_w);
    std::printf("  Thread-per-Row: %.3f ms\n", ms_t);
    std::printf("  Warp-per-Row:   %.3f ms  (加速 %.2fx)\n", ms_w, ms_t / ms_w);

    CHECK_CUDA(cudaFree(d_rp)); CHECK_CUDA(cudaFree(d_ci));
    CHECK_CUDA(cudaFree(d_val)); CHECK_CUDA(cudaFree(d_x)); CHECK_CUDA(cudaFree(d_y));
    return 0;
}
