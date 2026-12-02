"""
Ch08 Lab: 量化微实验 —— 离群值灾难、SmoothQuant 迁移、AWQ 保护与屋顶线提速真相
运行方式（纯 CPU，约 1 秒完成）：
    python tutorial/labs/ch08_quantization_lab.py

你将亲眼看到 4 件事：
  1. 离群值灾难：激活里仅 0.6% 通道放大 20×，直接让朴素 INT8 per-tensor 误差暴涨
  2. SmoothQuant 等价迁移：s = max(|X|)^0.5 / max(|W|)^0.5 做到 FP32 零误差，同时 W8A8 误差暴跌
  3. AWQ 重要权重保护 + 4-bit Group-128：纯通道缩放不靠混合精度，压低 INT4 误差，并核验 0.15 bit/权重的真实开销
  4. 屋顶线提速真相：为什么 W4A16 在 B=1 接近 4× 提速，过了拐点就退回 1.0×，只有 W8A8/FP8 能加速算力受限区
"""

import math
import torch

torch.manual_seed(42)


def quant_dequant_sym(x: torch.Tensor, bits: int, dim=None, group_size: int | None = None) -> torch.Tensor:
    """对称均匀量化再反量化（模拟真实截断与舍入误差）。"""
    qmax = (1 << (bits - 1)) - 1
    if group_size is not None:
        orig_shape = x.shape
        assert orig_shape[-1] % group_size == 0
        xg = x.reshape(-1, orig_shape[-1] // group_size, group_size)
        scale = xg.abs().amax(dim=-1, keepdim=True).clamp(min=1e-8) / qmax
        q = torch.clamp(torch.round(xg / scale), -qmax, qmax)
        return (q * scale).reshape(orig_shape)
    if dim is None:
        scale = x.abs().amax().clamp(min=1e-8) / qmax
    else:
        scale = x.abs().amax(dim=dim, keepdim=True).clamp(min=1e-8) / qmax
    q = torch.clamp(torch.round(x / scale), -qmax, qmax)
    return q * scale


def rel_l2_err(y_hat: torch.Tensor, y_ref: torch.Tensor) -> float:
    return (y_hat - y_ref).norm().item() / y_ref.norm().item()


def cos_sim(y_hat: torch.Tensor, y_ref: torch.Tensor) -> float:
    return torch.nn.functional.cosine_similarity(y_hat.flatten(), y_ref.flatten(), dim=0).item()


def exp1_outlier_and_smoothquant():
    print("=== [实验 1] 激活离群值灾难（W8A8）与 SmoothQuant 数学等价迁移 ===")
    T, C_in, C_out = 64, 512, 512
    X = torch.randn(T, C_in) * 0.5
    W = torch.randn(C_out, C_in) * (1.0 / math.sqrt(C_in))

    # 复现 LLM.int8() 现象：仅 3 个输入通道（0.59%）出现约 20× 离群值
    outlier_ch = [17, 139, 402]
    X[:, outlier_ch] *= 22.0
    Y_ref = X @ W.T

    # v0: 朴素 INT8 per-tensor (W8A8)
    Y_v0 = quant_dequant_sym(X, 8, dim=None) @ quant_dequant_sym(W, 8, dim=None).T

    # v1: INT8 per-token 激活 + per-channel 权重（GEMM 硬件友好，但仍救不了跨通道离群值）
    Y_v1 = quant_dequant_sym(X, 8, dim=-1) @ quant_dequant_sym(W, 8, dim=-1).T

    # 仅作对照：把这 3 个离群通道直接置零 vs 随机 3 个通道置零（复现 LLM.int8() p.2 对照实验）
    X_zero_out = X.clone()
    X_zero_out[:, outlier_ch] = 0.0
    X_zero_rnd = X.clone()
    X_zero_rnd[:, [5, 88, 250]] = 0.0
    err_zero_out = rel_l2_err(X_zero_out @ W.T, Y_ref)
    err_zero_rnd = rel_l2_err(X_zero_rnd @ W.T, Y_ref)

    # v2: SmoothQuant 难度迁移 (alpha = 0.5)
    # s_j = max(|X_j|)^alpha / max(|W_j|)^(1 - alpha)
    alpha = 0.5
    x_max = X.abs().amax(dim=0).clamp(min=1e-5)      # [C_in]
    w_max = W.abs().amax(dim=0).clamp(min=1e-5)      # [C_in]
    s = (x_max.pow(alpha) / w_max.pow(1.0 - alpha)).clamp(min=1e-5)
    X_smooth = X / s.unsqueeze(0)
    W_smooth = W * s.unsqueeze(0)

    # 先验证 FP32 等价性：数学上严格不变
    fp32_diff = (X_smooth @ W_smooth.T - Y_ref).abs().max().item()
    # 再做硬件友好的 W8A8（per-token 激活 + per-channel 权重）
    Y_v2 = quant_dequant_sym(X_smooth, 8, dim=-1) @ quant_dequant_sym(W_smooth, 8, dim=-1).T

    print(f"  张量形状: X=({T}, {C_in}), W=({C_out}, {C_in}) | 离群通道: {len(outlier_ch)}/{C_in} ({len(outlier_ch)/C_in*100:.2f}%, 幅度 ~22×)")
    print(f"  动态范围对比: 迁移前 max|X|={X.abs().max():.2f} -> 迁移后 max|X_smooth|={X_smooth.abs().max():.2f}")
    print(f"  置零对照 (LLM.int8() 现象): 置零 3 个离群通道 RelErr={err_zero_out*100:.1f}% vs 置零 3 个随机通道 RelErr={err_zero_rnd*100:.2f}%")
    print(f"  SmoothQuant FP32 等价核验: max|X_s@W_s^T - X@W^T| = {fp32_diff:.2e}  (allclose={torch.allclose(X_smooth @ W_smooth.T, Y_ref, atol=1e-4)})")
    print()
    print(f"  {'W8A8 方案':<34} {'相对 L2 误差':>12} {'余弦相似度':>12}")
    print("  " + "-" * 62)
    for name, yh in [
        ("v0 朴素 per-tensor (W8A8)", Y_v0),
        ("v1 per-token + per-channel", Y_v1),
        ("v2 + SmoothQuant (alpha=0.5)", Y_v2),
    ]:
        print(f"  {name:<34} {rel_l2_err(yh, Y_ref)*100:>11.2f}% {cos_sim(yh, Y_ref):>12.6f}")
    print(f"  -> SmoothQuant 把硬件友好 W8A8 的相对误差压低了 {rel_l2_err(Y_v1, Y_ref)/rel_l2_err(Y_v2, Y_ref):.2f}×，无需任何混合精度！")
    print()


def exp2_awq_and_group128():
    print("=== [实验 2] 4-bit 仅权重量化（W4A16）：Group-128 与 AWQ 激活感知保护 ===")
    T, C_in, C_out = 64, 512, 512
    X = torch.randn(T, C_in) * 0.5
    W = torch.randn(C_out, C_in) * (1.0 / math.sqrt(C_in))
    salient_ch = [17, 139, 402, 455, 501]  # ~1% 激活显著通道
    X[:, salient_ch] *= 15.0
    Y_ref = X @ W.T

    # 1. INT4 per-tensor (RTN)
    Y_pt = X @ quant_dequant_sym(W, 4, dim=None).T
    # 2. INT4 per-channel (RTN)
    Y_pc = X @ quant_dequant_sym(W, 4, dim=-1).T
    # 3. INT4 group_size=128 (RTN)
    Y_g128 = X @ quant_dequant_sym(W, 4, group_size=128).T
    # 4. AWQ 思路：按激活平均幅值构造通道缩放 s = mean(|X|)^gamma，放大重要通道后统一 INT4 group-128 量化
    x_act = X.abs().mean(dim=0)
    best_gamma, best_err, best_y = 0.0, 1e9, None
    for g_idx in range(1, 21):
        gamma = g_idx * 0.05
        s = x_act.pow(gamma).clamp(min=1e-5)
        W_q = quant_dequant_sym(W * s.unsqueeze(0), 4, group_size=128) / s.unsqueeze(0)
        y_awq = X @ W_q.T
        err = rel_l2_err(y_awq, Y_ref)
        if err < best_err:
            best_err, best_gamma, best_y = err, gamma, y_awq

    print(f"  {'W4A16 4-bit 方案':<36} {'相对 L2 误差':>12} {'相对 RTN-g128 降幅':>18}")
    print("  " + "-" * 70)
    err_g128 = rel_l2_err(Y_g128, Y_ref)
    for name, yh in [
        ("INT4 per-tensor (RTN)", Y_pt),
        ("INT4 per-channel (RTN)", Y_pc),
        ("INT4 group_size=128 (RTN)", Y_g128),
        (f"INT4 group_size=128 + AWQ (γ={best_gamma:.2f})", best_y),
    ]:
        e = rel_l2_err(yh, Y_ref)
        delta = f"-{(1 - e/err_g128)*100:.1f}%" if e < err_g128 else f"+{(e/err_g128 - 1)*100:.1f}%"
        print(f"  {name:<36} {e*100:>11.2f}% {delta:>18}")

    # 核验 GPTQ/AWQ 缩放因子开销 (0.15 bit/weight)
    for g in (1024, 128, 64):
        # 典型对称/非对称 4-bit：FP16 scale (16b) + INT4 zero-point (4b) = 20b / group
        extra_bits = 20.0 / g
        eff_bits = 4.0 + extra_bits
        print(f"  [元数据开销] group_size={g:<4d}: 每权重额外 {extra_bits:.3f} bit -> 有效 {eff_bits:.2f} bit/权重 (FP16 的 {eff_bits/16*100:.1f}%)")
    print()


def exp3_roofline_quant_speedup():
    print("=== [实验 3] 屋顶线提速真相：为什么 4-bit 在 B=1 快 ~3.8×，大批却退回 1.0×？ ===")
    # RTX 4070 (58.2 TF FP16 dense, 504 GB/s) 与 H100 SXM (989 TF FP16 / 1979 TF FP8, 3350 GB/s)
    # 假设 7B 权重 (7e9 参数)，简化 GEMM 屋顶线时间：T = max(2*P*B / Peak_FLOPs, P*b_w / BW)
    P = 7e9
    bw_4070 = 504e9
    peak_fp16_4070 = 58.2e12
    peak_fp8_4070 = 116.4e12  # Ada FP8 Tensor Core 理论翻倍

    print("  硬件参考: RTX 4070 (FP16 Tensor=58.2 TF, FP8=116.4 TF, BW=504 GB/s, FP16 拐点≈115 FLOP/B)")
    print(f"  {'批大小 B':>8} | {'FP16 (ms)':>10} | {'W4A16 (ms)':>10} {'相对FP16':>9} | {'FP8 W8A8 (ms)':>13} {'相对FP16':>9} | {'瓶颈区(W4A16)'}")
    print("  " + "-" * 86)
    for B in (1, 4, 16, 32, 64, 128, 256):
        flops = 2.0 * P * B
        t_fp16 = max(flops / peak_fp16_4070, (P * 2.0) / bw_4070) * 1e3
        # W4A16 有效 4.15 bit/weight = 0.519 B/weight，但计算仍走 FP16 Tensor Core
        t_w4_mem = (P * 0.519) / bw_4070 * 1e3
        t_w4_cmp = (flops / peak_fp16_4070) * 1e3
        t_w4 = max(t_w4_mem, t_w4_cmp)
        # FP8 W8A8: 1.0 B/weight，且计算走 FP8 Tensor Core (2× 峰值)
        t_fp8 = max(flops / peak_fp8_4070, (P * 1.0) / bw_4070) * 1e3
        regime = "带宽受限 (赚)" if t_w4_mem > t_w4_cmp else "算力受限 (不提速!)"
        print(f"  {B:>8d} | {t_fp16:>10.2f} | {t_w4:>10.2f} {t_fp16/t_w4:>8.2f}× | {t_fp8:>13.2f} {t_fp16/t_fp8:>8.2f}× | {regime}")
    print("  -> 结论: W4A16 治的是搬运（B<=29 赚满 ~3.85×，过了 B=32 立刻掉回 1.0×）；想加速大批/Prefill 必须用 W8A8/FP8 抬高算力天花板！")


if __name__ == "__main__":
    exp1_outlier_and_smoothquant()
    exp2_awq_and_group128()
    exp3_roofline_quant_speedup()
