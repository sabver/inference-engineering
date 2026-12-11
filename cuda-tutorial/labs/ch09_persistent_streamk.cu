// Ch09 实验：Wave Quantization 尾波量化分析 + 常规 GEMM vs Persistent Stream-K GPU 实测
// 适用任意 CUDA GPU（RTX 4070 / L4 / A100 / H100），演示将所有 Tile 的 K 维迭代匀分给 SM 消除尾波空转
//
// 编译与运行：
//   nvcc -O3 -arch=sm_89 cuda-tutorial/labs/ch09_persistent_streamk.cu -o ch09_streamk
//   ./ch09_streamk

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

// ── 1. 理论模型（与 Ch09 W12 交互模拟器完全一致：计入整数 K 迭代向上取整 + 跨 SM Fixup 尾项） ──
static void analyze_streamk_model(const char* gpu_name, int num_sms, int M, int N, int K,
                                  int BM, int BN, int BK) {
    int tiles_m = (M + BM - 1) / BM;
    int tiles_n = (N + BN - 1) / BN;
    int total_tiles = tiles_m * tiles_n;
    int k_iters = (K + BK - 1) / BK;

    int waves = (total_tiles + num_sms - 1) / num_sms;
    double classic_util = 100.0 * total_tiles / (waves * num_sms);

    long long total_work = 1LL * total_tiles * k_iters;
    long long iters_per_sm = (total_work + num_sms - 1) / num_sms;
    long long fixup_equiv = (total_tiles % num_sms == 0) ? 0 : 2; // 跨 SM 边界块归约等价开销
    double streamk_util = 100.0 * static_cast<double>(total_work) /
                          (static_cast<double>(num_sms) * (iters_per_sm + fixup_equiv));

    std::printf("  %-18s | %4dx%-4dx%-4d (Tile %3dx%-3d = %4d blks) | 常规: %2d waves (%5.1f%%) | Stream-K: %5.1f%%\n",
                gpu_name, M, N, K, BM, BN, total_tiles, waves, classic_util, streamk_util);
}

// ── 2. 常规 Data-Parallel 分块 GEMM（1 Block = 1 个 32×32 输出 Tile，存在尾波量化） ──
constexpr int TILE = 32;

__global__ void gemm_classic_dp(const float* __restrict__ A, const float* __restrict__ B,
                                float* __restrict__ C, int M, int N, int K) {
    __shared__ float As[TILE][TILE + 1];
    __shared__ float Bs[TILE][TILE + 1];
    int row = blockIdx.y * TILE + threadIdx.y;
    int col = blockIdx.x * TILE + threadIdx.x;
    float acc = 0.0f;
    for (int k0 = 0; k0 < K; k0 += TILE) {
        As[threadIdx.y][threadIdx.x] = (row < M && k0 + threadIdx.x < K) ? A[row * K + k0 + threadIdx.x] : 0.0f;
        Bs[threadIdx.y][threadIdx.x] = (k0 + threadIdx.y < K && col < N) ? B[(k0 + threadIdx.y) * N + col] : 0.0f;
        __syncthreads();
        #pragma unroll
        for (int k = 0; k < TILE; ++k) acc = fmaf(As[threadIdx.y][k], Bs[k][threadIdx.x], acc);
        __syncthreads();
    }
    if (row < M && col < N) C[row * N + col] = acc;
}

// ── 3. Persistent Stream-K GEMM（固定发射 num_ctas 个常驻 CTA + GROUP_M 软件 L2 Swizzle） ──
// 每个 CTA 顺序消费连续区间 [iter_beg, iter_end)；独占整个 Tile 直接写回，跨 CTA 切分的边界 Tile 用 atomicAdd Fixup！
__global__ void gemm_streamk_persistent(const float* __restrict__ A, const float* __restrict__ B,
                                        float* __restrict__ C, int M, int N, int K,
                                        int tiles_m, int tiles_n, int k_iters, int num_ctas) {
    constexpr int GROUP_M = 4;
    __shared__ float As[TILE][TILE + 1];
    __shared__ float Bs[TILE][TILE + 1];

    int cta_id = blockIdx.x;
    long long total_iters = 1LL * tiles_m * tiles_n * k_iters;
    long long base = total_iters / num_ctas;
    long long rem = total_iters % num_ctas;
    long long iter_beg = cta_id * base + (cta_id < rem ? cta_id : rem);
    long long iter_end = iter_beg + base + (cta_id < rem ? 1 : 0);

    long long iter = iter_beg;
    while (iter < iter_end) {
        int tile_idx = static_cast<int>(iter / k_iters);
        int k_start = static_cast<int>(iter % k_iters);
        long long tile_end_global = 1LL * (tile_idx + 1) * k_iters;
        int k_stop = static_cast<int>((iter_end < tile_end_global ? iter_end : tile_end_global) - 1LL * tile_idx * k_iters);

        // 软件 L2 Swizzle（按 GROUP_M 竖条推进 tile_idx，提升相邻 SM 的 L2 缓存命中）
        int tiles_per_grp = GROUP_M * tiles_n;
        int grp_id = tile_idx / tiles_per_grp;
        int first_tm = grp_id * GROUP_M;
        int grp_sz_m = (tiles_m - first_tm < GROUP_M) ? (tiles_m - first_tm) : GROUP_M;
        int rem_in_grp = tile_idx % tiles_per_grp;
        int tm = first_tm + (rem_in_grp % grp_sz_m);
        int tn = rem_in_grp / grp_sz_m;

        int row = tm * TILE + threadIdx.y;
        int col = tn * TILE + threadIdx.x;

        float acc = 0.0f;
        for (int ki = k_start; ki < k_stop; ++ki) {
            int k0 = ki * TILE;
            As[threadIdx.y][threadIdx.x] = (row < M && k0 + threadIdx.x < K) ? A[row * K + k0 + threadIdx.x] : 0.0f;
            Bs[threadIdx.y][threadIdx.x] = (k0 + threadIdx.y < K && col < N) ? B[(k0 + threadIdx.y) * N + col] : 0.0f;
            __syncthreads();
            #pragma unroll
            for (int k = 0; k < TILE; ++k) acc = fmaf(As[threadIdx.y][k], Bs[k][threadIdx.x], acc);
            __syncthreads();
        }

        if (row < M && col < N) {
            bool is_full_tile = (k_start == 0 && k_stop == k_iters);
            if (is_full_tile) {
                C[row * N + col] = acc; // 本 CTA 独揽整块：零原子开销直接写回
            } else {
                atomicAdd(&C[row * N + col], acc); // 仅极少数跨 SM 边界 Tile 触发 Fixup 累加
            }
        }
        iter = 1LL * tile_idx * k_iters + k_stop;
    }
}

template <typename Fn>
static double bench_ms(Fn fn, int warmup = 3, int iters = 15) {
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
    std::printf("=== [1] Wave Quantization vs Stream-K 理论利用率模型（含 Fixup 尾项，BK=32） ===\n");
    analyze_streamk_model("RTX 4070 (46 SM)", 46, 512, 1920, 4096, 128, 128, 32);
    analyze_streamk_model("RTX 4070 (46 SM)", 46, 1024, 4096, 4096, 128, 128, 32);
    analyze_streamk_model("H100 SXM (132 SM)", 132, 1024, 2560, 4096, 128, 128, 32);
    analyze_streamk_model("B200 SXM (148 SM)", 148, 1024, 2560, 4096, 128, 128, 32);
    std::printf("\n");

    int dev_cnt = 0;
    if (cudaGetDeviceCount(&dev_cnt) != cudaSuccess || dev_cnt == 0) {
        std::printf("未检测到可用 CUDA GPU，已跳过第 [2] 步实机 Stream-K 对比。\n");
        return 0;
    }

    cudaDeviceProp prop{};
    CHECK_CUDA(cudaGetDeviceProperties(&prop, 0));
    int num_sms = prop.multiProcessorCount;

    // 动态查询每 SM 实际驻留块数（RTX 4070/L4 为 1 CTA/SM；A100/H100/B200 为 2 CTAs/SM），确保任何卡型均为真实 2-Wave 尾波！
    int dp_bpsm = 1, sk_bpsm = 1;
    CHECK_CUDA(cudaOccupancyMaxActiveBlocksPerMultiprocessor(&dp_bpsm, gemm_classic_dp, TILE * TILE, 0));
    CHECK_CUDA(cudaOccupancyMaxActiveBlocksPerMultiprocessor(&sk_bpsm, gemm_streamk_persistent, TILE * TILE, 0));
    dp_bpsm = std::max(1, dp_bpsm);
    sk_bpsm = std::max(1, sk_bpsm);

    int wave_ctas = num_sms * dp_bpsm;
    int sk_ctas = num_sms * sk_bpsm;

    // 故意构造触发严重 2-Wave 尾波量化的形状：总 Tile 数 ≈ 1.25 × wave_ctas
    int tiles_m = 4;
    int target_tiles = wave_ctas + std::max(4, wave_ctas / 4);
    int tiles_n = (target_tiles + tiles_m - 1) / tiles_m;
    int M = tiles_m * TILE;
    int N = tiles_n * TILE;
    int K = 4096;
    int k_iters = (K + TILE - 1) / TILE;
    int total_tiles = tiles_m * tiles_n;

    std::vector<float> hA(static_cast<size_t>(M) * K), hB(static_cast<size_t>(K) * N);
    std::vector<float> hC_dp(static_cast<size_t>(M) * N), hC_sk(static_cast<size_t>(M) * N);
    // 必须先转为有符号 int 再减，严防无符号 size_t 下溢成 1.84e19 导致矩阵乘全变 +Inf！
    for (size_t i = 0; i < hA.size(); ++i) hA[i] = static_cast<float>(static_cast<int>(i % 13) - 5) * 0.05f;
    for (size_t i = 0; i < hB.size(); ++i) hB[i] = static_cast<float>(static_cast<int>(i % 11) - 4) * 0.05f;

    float *dA = nullptr, *dB = nullptr, *dC = nullptr;
    CHECK_CUDA(cudaMalloc(&dA, hA.size() * sizeof(float)));
    CHECK_CUDA(cudaMalloc(&dB, hB.size() * sizeof(float)));
    CHECK_CUDA(cudaMalloc(&dC, hC_dp.size() * sizeof(float)));
    CHECK_CUDA(cudaMemcpy(dA, hA.data(), hA.size() * sizeof(float), cudaMemcpyHostToDevice));
    CHECK_CUDA(cudaMemcpy(dB, hB.data(), hB.size() * sizeof(float), cudaMemcpyHostToDevice));

    dim3 blk(TILE, TILE);
    dim3 grd_dp(tiles_n, tiles_m);

    // 校验数值一致性（Stream-K 前清零 C，并拦截 NaN/Inf）
    CHECK_CUDA(cudaMemset(dC, 0, hC_dp.size() * sizeof(float)));
    gemm_classic_dp<<<grd_dp, blk>>>(dA, dB, dC, M, N, K);
    CHECK_CUDA(cudaGetLastError());
    CHECK_CUDA(cudaMemcpy(hC_dp.data(), dC, hC_dp.size() * sizeof(float), cudaMemcpyDeviceToHost));

    CHECK_CUDA(cudaMemset(dC, 0, hC_sk.size() * sizeof(float)));
    gemm_streamk_persistent<<<sk_ctas, blk>>>(dA, dB, dC, M, N, K, tiles_m, tiles_n, k_iters, sk_ctas);
    CHECK_CUDA(cudaGetLastError());
    CHECK_CUDA(cudaMemcpy(hC_sk.data(), dC, hC_sk.size() * sizeof(float), cudaMemcpyDeviceToHost));

    float max_err = 0.0f;
    for (size_t i = 0; i < hC_dp.size(); ++i) {
        if (!std::isfinite(hC_dp[i]) || !std::isfinite(hC_sk[i])) { max_err = INFINITY; break; }
        max_err = std::fmax(max_err, std::fabs(hC_dp[i] - hC_sk[i]));
    }

    // 性能计时对比（不把 cudaMemset 混入纯 Kernel 计时）
    double ms_dp = bench_ms([&]() { gemm_classic_dp<<<grd_dp, blk>>>(dA, dB, dC, M, N, K); });
    CHECK_CUDA(cudaMemset(dC, 0, hC_sk.size() * sizeof(float)));
    double ms_sk = bench_ms([&]() {
        gemm_streamk_persistent<<<sk_ctas, blk>>>(dA, dB, dC, M, N, K, tiles_m, tiles_n, k_iters, sk_ctas);
    });

    int actual_waves = (total_tiles + wave_ctas - 1) / wave_ctas;
    std::printf("=== [2] 实机对比：%s (%d SMs, 满波 %d CTAs) · 尾波形状 M=%d, N=%d, K=%d (%d Tiles) ===\n",
                prop.name, num_sms, wave_ctas, M, N, K, total_tiles);
    std::printf("  数值校验 (Stream-K vs 常规 GEMM) : max_abs_err = %.2e\n", max_err);
    std::printf("  常规 Data-Parallel (%d Waves)     : %.3f ms\n", actual_waves, ms_dp);
    std::printf("  Persistent Stream-K (%d CTAs)    : %.3f ms  (提速 %.2fx)\n",
                sk_ctas, ms_sk, ms_dp / ms_sk);

    CHECK_CUDA(cudaFree(dA));
    CHECK_CUDA(cudaFree(dB));
    CHECK_CUDA(cudaFree(dC));
    return 0;
}
