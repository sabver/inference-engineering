// Ch05 实验：Naive(NaN复现) vs Safe 3-Pass vs Online 2-Pass (MD Shuffle) Softmax + FLOAT4 RMSNorm + Welford 防抵消校验
// 编译：
//   nvcc -O3 -arch=sm_89 --ptxas-options=-v cuda-tutorial/labs/ch05_softmax_rmsnorm.cu -o ch05_lab
//   ./ch05_lab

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

// ── 防弹 MD 结合律合并（妥善处理双空通道 -INF 防 NaN） ──
struct MD {
    float m;
    float d;
};

__device__ __forceinline__ MD md_combine(MD a, MD b) {
    if (a.d == 0.0f) return b;
    if (b.d == 0.0f) return a;
    float m = fmaxf(a.m, b.m);
    float d = a.d * expf(a.m - m) + b.d * expf(b.m - m);
    return {m, d};
}

__device__ __forceinline__ MD warp_reduce_md(MD v) {
    #pragma unroll
    for (int off = 16; off > 0; off >>= 1) {
        MD o;
        o.m = __shfl_xor_sync(0xffffffff, v.m, off);
        o.d = __shfl_xor_sync(0xffffffff, v.d, off);
        v = md_combine(v, o);
    }
    return v;
}

__device__ __forceinline__ float warp_reduce_max(float v) {
    #pragma unroll
    for (int off = 16; off > 0; off >>= 1) v = fmaxf(v, __shfl_xor_sync(0xffffffff, v, off));
    return v;
}

__device__ __forceinline__ float warp_reduce_sum(float v) {
    #pragma unroll
    for (int off = 16; off > 0; off >>= 1) v += __shfl_xor_sync(0xffffffff, v, off);
    return v;
}

// ── v0：Naive Softmax（不减 max，用于复现 x>=89 的 Inf/NaN 崩溃） ──
template <int BLOCK = 256>
__global__ void softmax_naive_v0(const float* __restrict__ in, float* __restrict__ out, int C) {
    const float* ri = in + blockIdx.x * C;
    float* ro = out + blockIdx.x * C;
    float sum = 0.0f;
    for (int i = threadIdx.x; i < C; i += BLOCK) sum += expf(ri[i]);
    sum = warp_reduce_sum(sum);
    __shared__ float sm[BLOCK / 32];
    int lane = threadIdx.x & 31, wid = threadIdx.x >> 5;
    if (lane == 0) sm[wid] = sum;
    __syncthreads();
    if (wid == 0) {
        float s = (lane < BLOCK / 32) ? sm[lane] : 0.0f;
        s = warp_reduce_sum(s);
        if (lane == 0) sm[0] = s;
    }
    __syncthreads();
    float inv = 1.0f / sm[0];
    for (int i = threadIdx.x; i < C; i += BLOCK) ro[i] = expf(ri[i]) * inv;
}

// ── v1：Safe 3-Pass Softmax（3 趟读 + 1 趟写 = 4× 搬运） ──
template <int BLOCK = 256>
__global__ void softmax_safe_3pass_v1(const float* __restrict__ in, float* __restrict__ out, int C) {
    const float* ri = in + blockIdx.x * C;
    float* ro = out + blockIdx.x * C;
    __shared__ float sm[BLOCK / 32];
    int lane = threadIdx.x & 31, wid = threadIdx.x >> 5;

    // Pass 1：求 max
    float mx = -INFINITY;
    for (int i = threadIdx.x; i < C; i += BLOCK) mx = fmaxf(mx, ri[i]);
    mx = warp_reduce_max(mx);
    if (lane == 0) sm[wid] = mx;
    __syncthreads();
    if (wid == 0) {
        float v = (lane < BLOCK / 32) ? sm[lane] : -INFINITY;
        v = warp_reduce_max(v);
        if (lane == 0) sm[0] = v;
    }
    __syncthreads();
    float row_max = sm[0];
    __syncthreads(); // 防止快 Warp 在 Pass 2 覆盖 sm[0] 前，慢 Warp 尚未读完 row_max

    // Pass 2：重读整行求 sum
    float sum = 0.0f;
    for (int i = threadIdx.x; i < C; i += BLOCK) sum += (ri[i] == -INFINITY) ? 0.0f : expf(ri[i] - row_max);
    sum = warp_reduce_sum(sum);
    if (lane == 0) sm[wid] = sum;
    __syncthreads();
    if (wid == 0) {
        float v = (lane < BLOCK / 32) ? sm[lane] : 0.0f;
        v = warp_reduce_sum(v);
        if (lane == 0) sm[0] = v;
    }
    __syncthreads();
    float inv_sum = (sm[0] == 0.0f) ? 0.0f : (1.0f / sm[0]);

    // Pass 3：三读整行并写出
    for (int i = threadIdx.x; i < C; i += BLOCK) {
        ro[i] = (ri[i] == -INFINITY || inv_sum == 0.0f) ? 0.0f : expf(ri[i] - row_max) * inv_sum;
    }
}

// ── v2：Online 2-Pass Softmax（MD 结合律 + Warp/Block Shuffle，仅 2 读 1 写 = 3× 搬运） ──
template <int BLOCK = 256>
__global__ void softmax_online_2pass_v2(const float* __restrict__ in, float* __restrict__ out, int C) {
    const float* ri = in + blockIdx.x * C;
    float* ro = out + blockIdx.x * C;

    MD loc = {-INFINITY, 0.0f};
    for (int i = threadIdx.x; i < C; i += BLOCK) {
        float x = ri[i];
        if (x == -INFINITY) continue; // 跳过因果掩码 -INFINITY，防止 -INF - (-INF) = NaN
        float m = fmaxf(loc.m, x);
        loc.d = (loc.d == 0.0f ? 0.0f : loc.d * expf(loc.m - m)) + expf(x - m);
        loc.m = m;
    }
    loc = warp_reduce_md(loc);
    __shared__ MD sm[BLOCK / 32];
    int lane = threadIdx.x & 31, wid = threadIdx.x >> 5;
    if (lane == 0) sm[wid] = loc;
    __syncthreads();
    if (wid == 0) {
        MD v = (lane < BLOCK / 32) ? sm[lane] : MD{-INFINITY, 0.0f};
        v = warp_reduce_md(v);
        if (lane == 0) sm[0] = v;
    }
    __syncthreads();
    MD tot = sm[0];
    float inv_d = (tot.d == 0.0f) ? 0.0f : (1.0f / tot.d);
    for (int i = threadIdx.x; i < C; i += BLOCK) {
        ro[i] = (ri[i] == -INFINITY || tot.d == 0.0f) ? 0.0f : expf(ri[i] - tot.m) * inv_d;
    }
}

// ── RMSNorm（FLOAT4 向量化 + rsqrtf，对应 LeetCUDA kernels/rms-norm/） ──
template <int BLOCK = 256>
__global__ void rms_norm_f32x4(const float* __restrict__ x, const float* __restrict__ gamma,
                               float* __restrict__ y, int C, float eps) {
    const float* rx = x + blockIdx.x * C;
    float* ry = y + blockIdx.x * C;
    float sq = 0.0f;
    int vc = C / 4;
    for (int i = threadIdx.x; i < vc; i += BLOCK) {
        float4 v = reinterpret_cast<const float4*>(rx)[i];
        sq += v.x * v.x + v.y * v.y + v.z * v.z + v.w * v.w;
    }
    sq = warp_reduce_sum(sq);
    __shared__ float sm[BLOCK / 32];
    int lane = threadIdx.x & 31, wid = threadIdx.x >> 5;
    if (lane == 0) sm[wid] = sq;
    __syncthreads();
    if (wid == 0) {
        float s = (lane < BLOCK / 32) ? sm[lane] : 0.0f;
        s = warp_reduce_sum(s);
        if (lane == 0) sm[0] = rsqrtf(s / C + eps);
    }
    __syncthreads();
    float inv = sm[0];
    for (int i = threadIdx.x; i < vc; i += BLOCK) {
        float4 vx = reinterpret_cast<const float4*>(rx)[i];
        float4 vg = reinterpret_cast<const float4*>(gamma)[i];
        float4 vo{vx.x * inv * vg.x, vx.y * inv * vg.y, vx.z * inv * vg.z, vx.w * inv * vg.w};
        reinterpret_cast<float4*>(ry)[i] = vo;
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
    // 1) 复现大数溢出 [90, 92, 88, 91] + 与 CPU 双精度参考逐项核对 + 因果掩码含 -INFINITY 行检验
    float h_small[4] = {90.0f, 92.0f, 88.0f, 91.0f};
    float h_mask[4] = {-INFINITY, 2.0f, -INFINITY, 4.0f};
    float h_out_naive[4], h_out_safe[4], h_out_online[4], h_out_mask[4];
    float *ds_in = nullptr, *ds_out = nullptr;
    CHECK_CUDA(cudaMalloc(&ds_in, 16));
    CHECK_CUDA(cudaMalloc(&ds_out, 16));
    CHECK_CUDA(cudaMemcpy(ds_in, h_small, 16, cudaMemcpyHostToDevice));

    softmax_naive_v0<32><<<1, 32>>>(ds_in, ds_out, 4);
    CHECK_CUDA(cudaGetLastError());
    CHECK_CUDA(cudaMemcpy(h_out_naive, ds_out, 16, cudaMemcpyDeviceToHost));
    softmax_safe_3pass_v1<32><<<1, 32>>>(ds_in, ds_out, 4);
    CHECK_CUDA(cudaGetLastError());
    CHECK_CUDA(cudaMemcpy(h_out_safe, ds_out, 16, cudaMemcpyDeviceToHost));
    softmax_online_2pass_v2<32><<<1, 32>>>(ds_in, ds_out, 4);
    CHECK_CUDA(cudaGetLastError());
    CHECK_CUDA(cudaMemcpy(h_out_online, ds_out, 16, cudaMemcpyDeviceToHost));

    // CPU 双精度参考（[90, 92, 88, 91]）
    double ref_s[4], denom_s = 0.0;
    for (int i = 0; i < 4; ++i) { ref_s[i] = std::exp(static_cast<double>(h_small[i]) - 92.0); denom_s += ref_s[i]; }
    float err_safe_s = 0.0f, err_onl_s = 0.0f;
    for (int i = 0; i < 4; ++i) {
        float r = static_cast<float>(ref_s[i] / denom_s);
        err_safe_s = std::fmax(err_safe_s, std::fabs(h_out_safe[i] - r));
        err_onl_s  = std::fmax(err_onl_s,  std::fabs(h_out_online[i] - r));
    }

    CHECK_CUDA(cudaMemcpy(ds_in, h_mask, 16, cudaMemcpyHostToDevice));
    softmax_online_2pass_v2<32><<<1, 32>>>(ds_in, ds_out, 4);
    CHECK_CUDA(cudaGetLastError());
    CHECK_CUDA(cudaMemcpy(h_out_mask, ds_out, 16, cudaMemcpyDeviceToHost));

    std::printf("[实验 1] 大数溢出检验 [90, 92, 88, 91] & -INF 掩码检验：\n");
    std::printf("  Naive  Softmax: [%.4f, %.4f, %.4f, %.4f]  <- 必然溢出 NaN!\n",
                h_out_naive[0], h_out_naive[1], h_out_naive[2], h_out_naive[3]);
    std::printf("  Safe   3-Pass:  [%.4f, %.4f, %.4f, %.4f]  (vs CPU fp64 err=%.2e)\n",
                h_out_safe[0], h_out_safe[1], h_out_safe[2], h_out_safe[3], err_safe_s);
    std::printf("  Online 2-Pass:  [%.4f, %.4f, %.4f, %.4f]  (vs CPU fp64 err=%.2e)\n",
                h_out_online[0], h_out_online[1], h_out_online[2], h_out_online[3], err_onl_s);
    std::printf("  -INF Mask 行:   [%.4f, %.4f, %.4f, %.4f]  (零 NaN!)\n\n",
                h_out_mask[0], h_out_mask[1], h_out_mask[2], h_out_mask[3]);
    CHECK_CUDA(cudaFree(ds_in));
    CHECK_CUDA(cudaFree(ds_out));

    // 2) 超长行 (256 × 65,536 = 16M 元素) 对比 Safe 3-Pass vs Online 2-Pass + CPU 双精度抽样校验
    constexpr int R = 256, C = 65536;
    std::vector<float> h_in(R * C), h_g(C), h_o1(R * C), h_o2(R * C);
    for (int i = 0; i < R * C; ++i) h_in[i] = static_cast<float>((i % 29) - 14) * 0.25f;
    for (int i = 0; i < C; ++i) h_g[i] = 0.5f + static_cast<float>(i % 7) * 0.1f;

    float *d_in = nullptr, *d_out = nullptr, *d_g = nullptr;
    CHECK_CUDA(cudaMalloc(&d_in, R * C * sizeof(float)));
    CHECK_CUDA(cudaMalloc(&d_out, R * C * sizeof(float)));
    CHECK_CUDA(cudaMalloc(&d_g, C * sizeof(float)));
    CHECK_CUDA(cudaMemcpy(d_in, h_in.data(), R * C * sizeof(float), cudaMemcpyHostToDevice));
    CHECK_CUDA(cudaMemcpy(d_g, h_g.data(), C * sizeof(float), cudaMemcpyHostToDevice));

    CHECK_CUDA(cudaMemset(d_out, 0, R * C * sizeof(float)));
    double ms_3p = bench_ms([&]() { softmax_safe_3pass_v1<256><<<R, 256>>>(d_in, d_out, C); });
    CHECK_CUDA(cudaMemcpy(h_o1.data(), d_out, R * C * sizeof(float), cudaMemcpyDeviceToHost));
    CHECK_CUDA(cudaMemset(d_out, 0, R * C * sizeof(float)));
    double ms_2p = bench_ms([&]() { softmax_online_2pass_v2<256><<<R, 256>>>(d_in, d_out, C); });
    CHECK_CUDA(cudaMemcpy(h_o2.data(), d_out, R * C * sizeof(float), cudaMemcpyDeviceToHost));

    float max_diff = 0.0f, cpu_sm_err1 = 0.0f, cpu_sm_err2 = 0.0f;
    for (int i = 0; i < R * C; ++i) {
        if (!std::isfinite(h_o1[i]) || !std::isfinite(h_o2[i])) { max_diff = INFINITY; break; }
        max_diff = std::fmax(max_diff, std::fabs(h_o1[i] - h_o2[i]));
    }
    for (int r = 0; r < 4; ++r) {
        double mx = -INFINITY, ds = 0.0;
        for (int c = 0; c < C; ++c) mx = std::fmax(mx, static_cast<double>(h_in[r * C + c]));
        for (int c = 0; c < C; ++c) ds += std::exp(static_cast<double>(h_in[r * C + c]) - mx);
        for (int c = 0; c < C; ++c) {
            float ref = static_cast<float>(std::exp(static_cast<double>(h_in[r * C + c]) - mx) / ds);
            cpu_sm_err1 = std::fmax(cpu_sm_err1, std::fabs(h_o1[r * C + c] - ref));
            cpu_sm_err2 = std::fmax(cpu_sm_err2, std::fabs(h_o2[r * C + c] - ref));
        }
    }
    std::printf("[实验 2] 超长行 Softmax (%d × %d, gpu_diff=%.2e, vs CPU fp64: safe=%.2e, online=%.2e)\n",
                R, C, max_diff, cpu_sm_err1, cpu_sm_err2);
    std::printf("  Safe   3-Pass (4x HBM): %.3f ms\n", ms_3p);
    std::printf("  Online 2-Pass (3x HBM): %.3f ms  (提速 %.2fx)\n\n", ms_2p, ms_3p / ms_2p);

    // 3) RMSNorm FLOAT4 带宽测试 + CPU 精度校验（4096 × 4096，要求 NC % 4 == 0）
    constexpr int NR = 4096, NC = 4096;
    constexpr float EPS = 1e-6f;
    double ms_rms = bench_ms([&]() { rms_norm_f32x4<256><<<NR, 256>>>(d_in, d_g, d_out, NC, EPS); });
    CHECK_CUDA(cudaMemcpy(h_o1.data(), d_out, NR * NC * sizeof(float), cudaMemcpyDeviceToHost));
    float rms_err = 0.0f;
    for (int r = 0; r < 16; ++r) {
        double sq = 0.0;
        for (int c = 0; c < NC; ++c) sq += static_cast<double>(h_in[r * NC + c]) * h_in[r * NC + c];
        double inv = 1.0 / std::sqrt(sq / NC + EPS);
        for (int c = 0; c < NC; ++c) {
            float ref = static_cast<float>(h_in[r * NC + c] * inv * h_g[c]);
            rms_err = std::fmax(rms_err, std::fabs(h_o1[r * NC + c] - ref));
        }
    }
    double rms_bytes = 2.0 * NR * NC * sizeof(float);
    std::printf("[实验 3] RMSNorm FLOAT4 (%d × %d, max_err=%.2e)：%.3f ms | 有效带宽 %.1f GB/s\n\n",
                NR, NC, rms_err, ms_rms, (rms_bytes / 1e9) / (ms_rms / 1e3));

    // 4) CPU 现场演示灾难性抵消（[10000.1, 10000.2, 10000.3, 10000.4]）
    float vals[4] = {10000.1f, 10000.2f, 10000.3f, 10000.4f};
    float ex = 0.0f, ex2 = 0.0f;
    for (float v : vals) { ex += v; ex2 += v * v; }
    ex /= 4.0f; ex2 /= 4.0f;
    float bad_var = ex2 - ex * ex;
    float mean = 0.0f, m2 = 0.0f;
    for (int i = 0; i < 4; ++i) {
        float delta = vals[i] - mean;
        mean += delta / (i + 1);
        m2 += delta * (vals[i] - mean);
    }
    std::printf("[实验 4] 大均值方差稳定性（真值 = 0.012500）：\n");
    std::printf("  E[X^2] - E[X]^2 (FP32) = %.6f  <- 灾难性抵消!\n", bad_var);
    std::printf("  Welford 单趟递推 (FP32) = %.6f  <- 精确稳健!\n", m2 / 4.0f);

    CHECK_CUDA(cudaFree(d_in)); CHECK_CUDA(cudaFree(d_out)); CHECK_CUDA(cudaFree(d_g));
    return 0;
}
