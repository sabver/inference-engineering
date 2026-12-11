#!/usr/bin/env python3
"""Ch11 实验：FP8 E4M3FN (1x128 块缩放) 与 Blackwell NVFP4 E2M1 (1x16 UE4M3 + 全局 FP32 双级缩放)

纯 Python 零外部依赖，无 GPU 即可完整运行验证：
    python -I cuda-tutorial/labs/ch11_fp8_nvfp4_lab.py
"""
import math
import random
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

FP8_E4M3_MAX = 448.0
FP4_E2M1_MAX = 6.0


def quant_e4m3_scalar(x: float) -> float:
    """模拟 IEEE-like FP8 E4M3FN（bias=7，无 Inf，最大 448.0，最小次正规 2^-9）"""
    if x == 0.0:
        return 0.0
    sign = -1.0 if x < 0 else 1.0
    ax = min(abs(x), FP8_E4M3_MAX)
    min_norm = 2.0 ** -6
    if ax < min_norm:
        step = 2.0 ** -9  # subnormal step = 2^(1 - bias - m_bits) = 2^(1 - 7 - 3)
        return sign * round(ax / step) * step
    exp = math.floor(math.log2(ax))
    step = 2.0 ** (exp - 3)
    return sign * min(round(ax / step) * step, FP8_E4M3_MAX)


def quant_ue4m3_scale(s: float) -> float:
    """Blackwell NVFP4 局部 Scale：无符号 FP8 UE4M3（非负，上限 448.0）"""
    if s <= 0.0:
        return 0.0
    return max(quant_e4m3_scalar(min(s, FP8_E4M3_MAX)), 2.0 ** -9)


def quant_fp4_e2m1_scalar(x: float) -> float:
    """模拟 NVFP4 E2M1（bias=1，无 Inf/NaN，全部 16 个离散值 ±{0, 0.5, 1, 1.5, 2, 3, 4, 6}）"""
    grid = (0.0, 0.5, 1.0, 1.5, 2.0, 3.0, 4.0, 6.0)
    sign = -1.0 if x < 0 else 1.0
    ax = abs(x)
    best = min(grid, key=lambda g: abs(ax - g))
    return sign * best


def rel_l2_error(orig, recon) -> float:
    num = sum((a - b) ** 2 for a, b in zip(orig, recon))
    den = sum(a * a for a in orig) + 1e-12
    return math.sqrt(num / den) * 100.0


def nvfp4_dual_level_quant_dequant(vec):
    """Blackwell NVFP4 真实两级缩放（带全零张量 / 全零微块安全保护）：
      Level 1: 全局 Per-Tensor FP32 Scale  S_global = amax_tensor / (448 * 6)
      Level 2: 局部 1×16 无符号 UE4M3 Scale S_local  = quant_ue4m3(amax_blk / (6 * S_global))
    """
    amax_tensor = max((abs(x) for x in vec), default=0.0)
    if amax_tensor == 0.0:
        return [0.0] * len(vec)

    # 把最大微块 amax_blk / 6 映射到 UE4M3 最大值 448 附近，避免超高动态范围或极小值溢出/下溢 UE4M3
    s_global = amax_tensor / (FP8_E4M3_MAX * FP4_E2M1_MAX)
    out = []
    for i in range(0, len(vec), 16):
        blk = vec[i : i + 16]
        amax_blk = max(abs(x) for x in blk)
        if amax_blk == 0.0:
            out.extend(0.0 for _ in blk)
            continue
        s_local_ideal = amax_blk / (FP4_E2M1_MAX * s_global)
        s_local = quant_ue4m3_scale(s_local_ideal)
        eff_scale = s_global * s_local
        out.extend(quant_fp4_e2m1_scalar(x / eff_scale) * eff_scale for x in blk)
    return out


def nvfp4_single_level_quant_dequant(vec):
    """对照组：缺少全局 FP32 第一级缩放、仅用局部 UE4M3 Scale 的简化实现（极值时 UE4M3 会饱和！）"""
    out = []
    for i in range(0, len(vec), 16):
        blk = vec[i : i + 16]
        amax_blk = max(abs(x) for x in blk)
        if amax_blk == 0.0:
            out.extend(0.0 for _ in blk)
            continue
        s_local = quant_ue4m3_scale(amax_blk / FP4_E2M1_MAX)
        out.extend(quant_fp4_e2m1_scalar(x / s_local) * s_local for x in blk)
    return out


def run_bit_encoding_check():
    print("=== [1] 低精度浮点位编码与次正规数（Subnormal）核对 ===")
    # E2M1 (bias=1): e=0, m=1 -> (-1)^0 * 2^(1-1) * (0 + 1/2) = 0.5
    sub_fp4 = (2.0 ** (1 - 1)) * (0.0 + 1.0 / 2.0)
    max_fp4 = (2.0 ** (3 - 1)) * (1.0 + 1.0 / 2.0)
    max_e4m3 = (2.0 ** (15 - 7)) * (1.0 + 6.0 / 8.0)  # e=15, m=110 -> 256 * 1.75 = 448
    assert abs(sub_fp4 - 0.5) < 1e-12 and abs(max_fp4 - 6.0) < 1e-12 and abs(max_e4m3 - 448.0) < 1e-12
    # 全零块零除保护验证
    assert nvfp4_dual_level_quant_dequant([0.0] * 32) == [0.0] * 32
    print(f"  NVFP4 E2M1 次正规最小值 = {sub_fp4:.1f}，最大值 = {max_fp4:.1f}（无 Inf/NaN）")
    print(f"  FP8 E4M3FN 最大有限值   = {max_e4m3:.1f}（e=1111,m=111 留给 NaN，无 Inf）")
    print("  全零微块除零保护测试    = PASS\n")


def run_scenario(title: str, normal_std: float, outlier_lo: float, outlier_hi: float):
    print(f"=== {title} ===")
    rng = random.Random(2026)
    N = 2048
    vec = [rng.gauss(0.0, normal_std) for _ in range(N)]
    # 故意留一块全零微块（检验零块保护）和 4 个巨型异常值通道
    for j in range(160, 176):
        vec[j] = 0.0
    for idx in (17, 512, 1307, 1900):
        vec[idx] = rng.choice((-1.0, 1.0)) * rng.uniform(outlier_lo, outlier_hi)

    amax_all = max(abs(x) for x in vec)

    # A0) 粗粒度 Per-Tensor FP8 E4M3
    s_fp8_all = amax_all / FP8_E4M3_MAX
    q_fp8_tensor = [quant_e4m3_scalar(x / s_fp8_all) * s_fp8_all for x in vec]

    # A1) DeepSeek-V3 风格：1×128 细粒度块缩放 FP8 E4M3
    q_fp8_blk128 = []
    for i in range(0, N, 128):
        blk = vec[i : i + 128]
        amax_b = max(abs(x) for x in blk)
        if amax_b == 0.0:
            q_fp8_blk128.extend(0.0 for _ in blk)
        else:
            s_blk = amax_b / FP8_E4M3_MAX
            q_fp8_blk128.extend(quant_e4m3_scalar(x / s_blk) * s_blk for x in blk)

    # B0) 粗粒度 Per-Tensor NVFP4
    s_fp4_all = amax_all / FP4_E2M1_MAX
    q_fp4_tensor = [quant_fp4_e2m1_scalar(x / s_fp4_all) * s_fp4_all for x in vec]

    # B1) 缺少全局第一级的单级 1×16 NVFP4（用于对照极端异常值饱和失效）
    q_fp4_1lvl = nvfp4_single_level_quant_dequant(vec)

    # B2) Blackwell 完整两级缩放 1×16 NVFP4 (Global FP32 × Local UE4M3)
    q_fp4_2lvl = nvfp4_dual_level_quant_dequant(vec)

    normal_idx = [i for i, x in enumerate(vec) if 0.0 < abs(x) < 10.0 * normal_std]
    norm_orig = [vec[i] for i in normal_idx]

    print(f"  常规激活 σ={normal_std}，4 个异常值峰值 = {amax_all:.1f}（动态跨度 ≈ {amax_all / normal_std:,.0f}×）")
    print(f"  [A0] Per-Tensor FP8 E4M3          | 普通通道相对 L2: {rel_l2_error(norm_orig, [q_fp8_tensor[i] for i in normal_idx]):6.2f}% | 全局相对 L2: {rel_l2_error(vec, q_fp8_tensor):6.2f}%")
    print(f"  [A1] 1x128 Block-Scale FP8 E4M3   | 普通通道相对 L2: {rel_l2_error(norm_orig, [q_fp8_blk128[i] for i in normal_idx]):6.2f}% | 全局相对 L2: {rel_l2_error(vec, q_fp8_blk128):6.2f}%")
    print(f"  [B0] Per-Tensor NVFP4 E2M1        | 普通通道相对 L2: {rel_l2_error(norm_orig, [q_fp4_tensor[i] for i in normal_idx]):6.2f}% | 全局相对 L2: {rel_l2_error(vec, q_fp4_tensor):6.2f}%")
    print(f"  [B1] 单级 1x16 NVFP4 (无全局FP32) | 普通通道相对 L2: {rel_l2_error(norm_orig, [q_fp4_1lvl[i] for i in normal_idx]):6.2f}% | 全局相对 L2: {rel_l2_error(vec, q_fp4_1lvl):6.2f}%")
    print(f"  [B2] 双级 1x16 NVFP4 (Blackwell)  | 普通通道相对 L2: {rel_l2_error(norm_orig, [q_fp4_2lvl[i] for i in normal_idx]):6.2f}% | 全局相对 L2: {rel_l2_error(vec, q_fp4_2lvl):6.2f}%\n")


if __name__ == "__main__":
    run_bit_encoding_check()
    run_scenario("[2] 场景 A：宽动态跨度（σ=0.005，Outlier=600~950，~1.8e5× 跨度验证 FP8 块缩放与双级 NVFP4）",
                 normal_std=0.005, outlier_lo=600.0, outlier_hi=950.0)
    run_scenario("[3] 场景 B：超标异常值（σ=0.08，Outlier=4800~5200 > 448×6=2688，验证双级全局 FP32 Scale 救命！）",
                 normal_std=0.08, outlier_lo=4800.0, outlier_hi=5200.0)
