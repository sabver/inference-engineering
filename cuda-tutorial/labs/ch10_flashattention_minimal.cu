// Ch10 实验：朴素 3-Pass Attention vs 手写 FlashAttention-2（Split-Q + 零 Spill 固定展开 + 延迟归一化 + Causal Mask）
// 支持任意非整除序列长度 N 与非因果 / 因果掩码验证，对照数值误差 (< 1e-5) 与 HBM 流量差距
//
// 编译与运行（加 --ptxas-options=-v 核对 0 bytes spill）：
//   nvcc -O3 -arch=sm_89 --ptxas-options=-v cuda-tutorial/labs/ch10_flashattention_minimal.cu -o ch10_fa
//   ./ch10_fa

#include <cuda_runtime.h>
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <vector>
#include <random>
#include <algorithm>

#define CHECK_CUDA(call) do {                                         \
    cudaError_t err = (call);                                         \
    if (err != cudaSuccess) {                                         \
        fprintf(stderr, "CUDA error %s:%d: %s\n",                     \
                __FILE__, __LINE__, cudaGetErrorString(err));         \
        exit(1);                                                      \
    }                                                                 \
} while (0)

// ── v0：朴素标准 Attention（1 线程负责 1 行，显式落地 N×N 矩阵 S 与 P 模拟 3 趟 HBM 读写） ──
__global__ void naive_attention_fwd(
    const float* __restrict__ Q, const float* __restrict__ K,
    const float* __restrict__ V, float* __restrict__ S_buf,
    float* __restrict__ O, int N, int D, float scale, bool causal) {

    int bh = blockIdx.z * gridDim.y + blockIdx.y;
    int r  = blockIdx.x * blockDim.x + threadIdx.x;
    if (r >= N) return;

    const float* Qb = Q + (size_t)bh * N * D;
    const float* Kb = K + (size_t)bh * N * D;
    const float* Vb = V + (size_t)bh * N * D;
    float*       Sb = S_buf + (size_t)bh * N * N;
    float*       Ob = O + (size_t)bh * N * D;

    // Pass 1：算整行分数 S[r, 0..N) 并写进 HBM（模拟标准 GEMM1 落地 S）
    float m = -INFINITY;
    for (int c = 0; c < N; ++c) {
        float val = -INFINITY;
        if (!causal || c <= r) {
            float dot = 0.0f;
            for (int d = 0; d < D; ++d) dot += Qb[r * D + d] * Kb[c * D + d];
            val = dot * scale;
        }
        Sb[r * N + c] = val;
        m = fmaxf(m, val);
    }

    // Pass 2：读回 S 做 Softmax 并覆写回 HBM（模拟 P 落地）
    float l = 0.0f;
    for (int c = 0; c < N; ++c) {
        float s = Sb[r * N + c];
        float p = (s == -INFINITY) ? 0.0f : expf(s - m);
        Sb[r * N + c] = p;
        l += p;
    }

    // Pass 3：读回 P 乘 V 写出 O
    float inv_l = (l == 0.0f) ? 0.0f : (1.0f / l);
    for (int d = 0; d < D; ++d) {
        float acc = 0.0f;
        for (int c = 0; c < N; ++c) acc += (Sb[r * N + c] * inv_l) * Vb[c * D + d];
        Ob[r * D + d] = acc;
    }
}

// ── v1：FlashAttention-2（Split-Q + Shared Memory KV Tiling + 固定编译期上界 Bc 零 Register Spill） ──
template <int Br, int Bc, int D>
__global__ void flash_attn_v2_fwd(
    const float* __restrict__ Q, const float* __restrict__ K,
    const float* __restrict__ V, float* __restrict__ O,
    int N, float scale, bool causal) {

    int bh = blockIdx.z * gridDim.y + blockIdx.y;
    int q_row = blockIdx.x * Br + threadIdx.x;
    const float* Qb = Q + (size_t)bh * N * D;
    const float* Kb = K + (size_t)bh * N * D;
    const float* Vb = V + (size_t)bh * N * D;
    float*       Ob = O + (size_t)bh * N * D;

    extern __shared__ float smem[];
    float* Ks = smem;            // [Bc * D]
    float* Vs = smem + Bc * D;   // [Bc * D]

    float q_reg[D];
    float o_acc[D];
    bool valid_q = (q_row < N);
    #pragma unroll
    for (int d = 0; d < D; ++d) {
        q_reg[d] = valid_q ? Qb[q_row * D + d] : 0.0f;
        o_acc[d] = 0.0f;
    }
    float m_i = -INFINITY;
    float l_i = 0.0f;

    int max_kv = causal ? min(N, (blockIdx.x + 1) * Br) : N;
    for (int j0 = 0; j0 < max_kv; j0 += Bc) {
        for (int idx = threadIdx.x; idx < Bc * D; idx += blockDim.x) {
            int r = idx / D;
            int c = idx % D;
            int gr = j0 + r;
            Ks[idx] = (gr < N) ? Kb[gr * D + c] : 0.0f;
            Vs[idx] = (gr < N) ? Vb[gr * D + c] : 0.0f;
        }
        __syncthreads();

        if (valid_q) {
            float s_blk[Bc];
            float m_blk = -INFINITY;
            // 关键：循环上界必须是编译期常量 Bc 并展开，否则 s_blk[c] 动态索引会触发 Local Memory Spill！
            #pragma unroll
            for (int c = 0; c < Bc; ++c) {
                int kv_col = j0 + c;
                if (kv_col >= N || (causal && kv_col > q_row)) {
                    s_blk[c] = -INFINITY;
                    continue;
                }
                float dot = 0.0f;
                #pragma unroll
                for (int d = 0; d < D; ++d) dot += q_reg[d] * Ks[c * D + d];
                s_blk[c] = dot * scale;
                m_blk = fmaxf(m_blk, s_blk[c]);
            }

            float m_new = fmaxf(m_i, m_blk);
            float alpha = (m_i == -INFINITY) ? 0.0f : expf(m_i - m_new);
            l_i *= alpha;
            #pragma unroll
            for (int d = 0; d < D; ++d) o_acc[d] *= alpha;

            #pragma unroll
            for (int c = 0; c < Bc; ++c) {
                float p = (s_blk[c] == -INFINITY) ? 0.0f : expf(s_blk[c] - m_new);
                l_i += p;
                #pragma unroll
                for (int d = 0; d < D; ++d) o_acc[d] += p * Vs[c * D + d];
            }
            m_i = m_new;
        }
        __syncthreads();
    }

    if (valid_q) {
        float inv_l = (l_i == 0.0f) ? 0.0f : (1.0f / l_i);
        #pragma unroll
        for (int d = 0; d < D; ++d) Ob[q_row * D + d] = o_acc[d] * inv_l;
    }
}

template <typename Fn>
static float bench_ms(Fn&& fn, int iters = 10) {
    fn();
    CHECK_CUDA(cudaGetLastError());
    CHECK_CUDA(cudaDeviceSynchronize());
    cudaEvent_t t0, t1;
    CHECK_CUDA(cudaEventCreate(&t0));
    CHECK_CUDA(cudaEventCreate(&t1));
    CHECK_CUDA(cudaEventRecord(t0));
    for (int i = 0; i < iters; ++i) {
        fn();
        CHECK_CUDA(cudaGetLastError());
    }
    CHECK_CUDA(cudaEventRecord(t1));
    CHECK_CUDA(cudaEventSynchronize(t1));
    float ms = 0.0f;
    CHECK_CUDA(cudaEventElapsedTime(&ms, t0, t1));
    CHECK_CUDA(cudaEventDestroy(t0));
    CHECK_CUDA(cudaEventDestroy(t1));
    return ms / iters;
}

int main() {
    // 使用非整除长度 N = 1000（不被 Br=64 或 Bc=32 整除）顺带测试尾部遮蔽
    constexpr int B = 2, H = 8, N = 1000, D = 64;
    constexpr int Br = 64, Bc = 32;
    size_t elems = (size_t)B * H * N * D;
    size_t bytes = elems * sizeof(float);
    size_t s_bytes = (size_t)B * H * N * N * sizeof(float);
    float scale = 1.0f / std::sqrt((float)D);

    std::mt19937 rng(42);
    std::uniform_real_distribution<float> dist(-0.5f, 0.5f);
    std::vector<float> hQ(elems), hK(elems), hV(elems), hO_ref(elems), hO_fa(elems);
    for (size_t i = 0; i < elems; ++i) { hQ[i] = dist(rng); hK[i] = dist(rng); hV[i] = dist(rng); }

    float *dQ = nullptr, *dK = nullptr, *dV = nullptr, *dS = nullptr, *dO_ref = nullptr, *dO_fa = nullptr;
    CHECK_CUDA(cudaMalloc(&dQ, bytes));
    CHECK_CUDA(cudaMalloc(&dK, bytes));
    CHECK_CUDA(cudaMalloc(&dV, bytes));
    CHECK_CUDA(cudaMalloc(&dS, s_bytes));
    CHECK_CUDA(cudaMalloc(&dO_ref, bytes));
    CHECK_CUDA(cudaMalloc(&dO_fa, bytes));
    CHECK_CUDA(cudaMemcpy(dQ, hQ.data(), bytes, cudaMemcpyHostToDevice));
    CHECK_CUDA(cudaMemcpy(dK, hK.data(), bytes, cudaMemcpyHostToDevice));
    CHECK_CUDA(cudaMemcpy(dV, hV.data(), bytes, cudaMemcpyHostToDevice));

    dim3 grid((N + Br - 1) / Br, H, B);
    size_t smem_bytes = 2 * Bc * D * sizeof(float);

    for (int mode = 0; mode < 2; ++mode) {
        bool causal = (mode == 1);
        float ms_ref = bench_ms([&]() {
            naive_attention_fwd<<<grid, Br>>>(dQ, dK, dV, dS, dO_ref, N, D, scale, causal);
        }, 5);
        float ms_fa = bench_ms([&]() {
            flash_attn_v2_fwd<Br, Bc, D><<<grid, Br, smem_bytes>>>(dQ, dK, dV, dO_fa, N, scale, causal);
        }, 10);

        CHECK_CUDA(cudaMemcpy(hO_ref.data(), dO_ref, bytes, cudaMemcpyDeviceToHost));
        CHECK_CUDA(cudaMemcpy(hO_fa.data(), dO_fa, bytes, cudaMemcpyDeviceToHost));

        float max_err = 0.0f;
        for (size_t i = 0; i < elems; ++i) max_err = std::max(max_err, std::fabs(hO_ref[i] - hO_fa[i]));

        printf("[%s] B=%d H=%d N=%d D=%d\n", causal ? "Causal" : "Full  ", B, H, N, D);
        printf("  Naive 3-Pass (需 %5.1f MB 额外 S/P 显存): %7.3f ms\n", s_bytes / 1e6, ms_ref);
        printf("  FlashAttn-2  (0.0 MB 额外显存!)          : %7.3f ms  (加速 %.2fx, max_err = %.2e)\n\n",
               ms_fa, ms_ref / ms_fa, max_err);
    }

    CHECK_CUDA(cudaFree(dQ)); CHECK_CUDA(cudaFree(dK)); CHECK_CUDA(cudaFree(dV));
    CHECK_CUDA(cudaFree(dS)); CHECK_CUDA(cudaFree(dO_ref)); CHECK_CUDA(cudaFree(dO_fa));
    return 0;
}
