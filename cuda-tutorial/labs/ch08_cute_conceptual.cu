// Ch08 零依赖概念实验：迷你 CuTe Layout 代数（idx2crd / size / cosize / composition）+ Swizzle<B,M,S> 冲突验证
// 无需安装庞大的 CUTLASS 头文件，纯 nvcc 开箱编译运行（支持本地 RTX 4070 SM 8.9 及任意 CUDA GPU）
// 注：Wave Quantization 与 Persistent Stream-K 实测已独立至 labs/ch09_persistent_streamk.cu
//
// 编译与运行：
//   nvcc -O3 -arch=sm_89 cuda-tutorial/labs/ch08_cute_conceptual.cu -o ch08_cute
//   ./ch08_cute

#include <cuda_runtime.h>
#include <cstdio>
#include <cstdlib>
#include <cstdint>
#include <vector>
#include <algorithm>
#include <cmath>

#define CHECK_CUDA(call) do {                                            \
    cudaError_t err = (call);                                            \
    if (err != cudaSuccess) {                                            \
        std::fprintf(stderr, "CUDA error %s:%d: %s\n",                   \
                     __FILE__, __LINE__, cudaGetErrorString(err));       \
        std::exit(1);                                                    \
    }                                                                    \
} while (0)

// ── 1. 迷你版 CuTe Layout2D：(Shape0, Shape1) : (Stride0, Stride1) ──
struct Layout2D {
    int shape0, shape1;
    int stride0, stride1;

    __host__ __device__ constexpr int operator()(int r, int c) const {
        return r * stride0 + c * stride1;
    }
    __host__ __device__ constexpr int size() const { return shape0 * shape1; }
    __host__ __device__ constexpr int cosize() const {
        return (shape0 - 1) * stride0 + (shape1 - 1) * stride1 + 1;
    }
    // CuTe 默认按列主序（Colexicographical）把 1D 线性索引转为 2D 逻辑坐标
    __host__ __device__ constexpr void idx2crd(int idx, int& r, int& c) const {
        r = idx % shape0;
        c = idx / shape0;
    }
};

// ── 2. 迷你版 CuTe Swizzle<B, M, S>（与 CUTLASS cute/swizzle.hpp 位语义完全一致！）──
// 公式：swizzle(idx) = idx ^ ((idx & (((1 << B) - 1) << (M + S))) >> S)
template <int B, int M, int S>
struct Swizzle {
    static_assert(B >= 0 && M >= 0 && S >= B,
                  "CuTe Swizzle<B, M, S> 要求 B >= 0, M >= 0 且 S >= B（保证异或源位段与目标位段不重叠）");
    static constexpr uint32_t bit_msk = (1u << B) - 1u;
    static constexpr uint32_t yyy_msk = bit_msk << (M + S);

    __host__ __device__ static constexpr uint32_t apply(uint32_t idx) {
        return idx ^ ((idx & yyy_msk) >> S);
    }
};

// ── 3. GPU 实测核函数：用 Swizzle<3, 3, 3> 对 8×64 FP16 (128B 行宽) 做 Shared Memory 搬运回环校验 ──
__global__ void verify_swizzle333_kernel(const uint16_t* __restrict__ in,
                                         uint16_t* __restrict__ out) {
    // 8 行 × 64 个 FP16 = 512 个 uint16_t = 1024 字节
    // 每 8 个 FP16 = 16 字节（1 个 cp.async / float4 块），每行 8 个块 = 128 字节 = 32 个 4B Bank
    __shared__ uint16_t smem[8 * 64];
    constexpr Layout2D smem_layout{8, 64, 64, 1};
    using Swz = Swizzle<3, 3, 3>;

    int tid = threadIdx.x; // 假设 64 线程，每线程搬 8 个 FP16 (16B)
    int row = tid / 8;     // 0..7
    int blk = tid % 8;     // 0..7（每块 8 个 FP16）
    int col0 = blk * 8;

    // 写入 SMEM（套用 Swizzle<3,3,3>）：低 3 位 (col0..col0+7) 原封不动保持 16B 连续！
    uint32_t base_idx = smem_layout(row, col0);
    uint32_t swz_base = Swz::apply(base_idx);
    for (int i = 0; i < 8; ++i) {
        smem[swz_base + i] = in[base_idx + i];
    }
    __syncthreads();

    // 按 Swizzle 地址读回并验证与逻辑坐标一一对应
    for (int i = 0; i < 8; ++i) {
        uint32_t logical = smem_layout(row, col0 + i);
        out[logical] = smem[Swz::apply(logical)];
    }
}

// 统计 8 行按相同列块（模拟 ldmatrix.m8n8 竖读 8 行 × 16B）时的 Shared Memory 32-Bank 冲突倍数
static int measure_ldmatrix_bank_way(bool enable_swizzle) {
    // 1 条 16B 行段占 4 个连续 4B Bank；对 8 个连续行 (r = 0..7) 读同一逻辑列块 blk = 0
    // 若无 Swizzle，每行步距 128B = 32 Banks，r=0..7 全部落回 Bank 0..3 -> 8-way 冲突！
    // 若开启 Swizzle<3,3,3>，每行 16B 块落到 (blk ^ r) -> 8 行分别占 Bank 0..3, 4..7, ..., 28..31 -> 1-way (0 冲突!)
    int bank_hits[32] = {0};
    Layout2D layout{8, 64, 64, 1};
    for (int r = 0; r < 8; ++r) {
        uint32_t idx = layout(r, 0); // 逻辑第 0 块 (8 个 FP16 = 16B)
        uint32_t phys_elem = enable_swizzle ? Swizzle<3, 3, 3>::apply(idx) : idx;
        uint32_t byte_off = phys_elem * 2u; // FP16 = 2 字节
        uint32_t bank0 = (byte_off / 4u) % 32u;
        for (int b = 0; b < 4; ++b) {
            bank_hits[(bank0 + b) % 32u]++;
        }
    }
    int max_way = 0;
    for (int b = 0; b < 32; ++b) max_way = std::max(max_way, bank_hits[b]);
    return max_way;
}

// 演示 CuTe 核心代数算子：composition(Swizzle<2,0,2>, Layout2D(4,4):(4,1))（对照 Ch08 W8 交互探针）
static void verify_cute_algebra_ops() {
    Layout2D row_maj{4, 4, 4, 1};
    Layout2D padded{4, 4, 5, 1};
    printf("  Row-Major (4,4):(4,1)  -> size = %d, cosize = %d (紧凑无空洞)\n", row_maj.size(), row_maj.cosize());
    printf("  Padded    (4,4):(5,1)  -> size = %d, cosize = %d (含 3 格 padding 空洞)\n", padded.size(), padded.cosize());
    printf("  复合函数 Swizzle<2,0,2> o (4,4):(4,1) 物理偏移矩阵（每列 4 行互不撞 Bank）：\n");
    for (int r = 0; r < 4; ++r) {
        printf("    r=%d: ", r);
        for (int c = 0; c < 4; ++c) {
            uint32_t phys = Swizzle<2, 0, 2>::apply(static_cast<uint32_t>(row_maj(r, c)));
            printf("%2u  ", phys);
        }
        printf("\n");
    }
    int r0 = 0, c0 = 0;
    row_maj.idx2crd(6, r0, c0);
    printf("  列主序 idx2crd(6) on (4,4) = (%d, %d) -> offset = %d\n\n", r0, c0, row_maj(r0, c0));
}

int main() {
    printf("=== [1] CuTe Swizzle<3, 3, 3> 16B 连续性与 32-Bank 冲突实测 ===\n");
    // 验证 Swizzle<3,3,3> 保护低 8 个 FP16 (16B) 完全连续
    bool vec16b_ok = true;
    Layout2D layout{8, 64, 64, 1};
    for (int r = 0; r < 8; ++r) {
        for (int blk = 0; blk < 8; ++blk) {
            uint32_t base = Swizzle<3, 3, 3>::apply(layout(r, blk * 8));
            for (int i = 0; i < 8; ++i) {
                if (Swizzle<3, 3, 3>::apply(layout(r, blk * 8 + i)) != base + i) {
                    vec16b_ok = false;
                }
            }
        }
    }
    int way_raw = measure_ldmatrix_bank_way(false);
    int way_swz = measure_ldmatrix_bank_way(true);
    printf("  16-Byte (8 FP16) 向量连续性校验 : %s\n", vec16b_ok ? "PASS (100% 保持连续!)" : "FAIL");
    printf("  无 Swizzle 竖读 8 行 (ldmatrix) : %d-way Bank 冲突!\n", way_raw);
    printf("  Swizzle<3,3,3> 竖读 8 行        : %d-way (%s)\n\n",
           way_swz, way_swz == 1 ? "0 冲突，完美打散到 32 Bank!" : "仍有冲突");

    // GPU 上跑一次端到端双射验证
    constexpr int N_ELEM = 8 * 64;
    std::vector<uint16_t> h_in(N_ELEM), h_out(N_ELEM, 0);
    for (int i = 0; i < N_ELEM; ++i) h_in[i] = static_cast<uint16_t>(i * 7 + 3);

    uint16_t *d_in = nullptr, *d_out = nullptr;
    int dev_cnt = 0;
    if (cudaGetDeviceCount(&dev_cnt) == cudaSuccess && dev_cnt > 0) {
        CHECK_CUDA(cudaMalloc(&d_in, N_ELEM * sizeof(uint16_t)));
        CHECK_CUDA(cudaMalloc(&d_out, N_ELEM * sizeof(uint16_t)));
        CHECK_CUDA(cudaMemcpy(d_in, h_in.data(), N_ELEM * sizeof(uint16_t), cudaMemcpyHostToDevice));
        verify_swizzle333_kernel<<<1, 64>>>(d_in, d_out);
        CHECK_CUDA(cudaGetLastError());
        CHECK_CUDA(cudaDeviceSynchronize());
        CHECK_CUDA(cudaMemcpy(h_out.data(), d_out, N_ELEM * sizeof(uint16_t), cudaMemcpyDeviceToHost));
        int errs = 0;
        for (int i = 0; i < N_ELEM; ++i) if (h_in[i] != h_out[i]) errs++;
        printf("  GPU Shared Memory Swizzle<3,3,3> 双射读写校验: %s (errors = %d)\n\n",
               errs == 0 ? "PASS" : "FAIL", errs);
        CHECK_CUDA(cudaFree(d_in));
        CHECK_CUDA(cudaFree(d_out));
    } else {
        printf("  (未检测到可用 CUDA 设备，已跳过 GPU 核函数回环校验)\n\n");
    }

    printf("=== [2] CuTe Layout 核心代数算子（size / cosize / idx2crd / composition） ===\n");
    verify_cute_algebra_ops();
    return 0;
}
