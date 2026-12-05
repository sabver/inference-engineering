"""
Ch14 Lab: 多模态推理工程定量验证 —— VLM 视觉膨胀、TTS 硬实时 RTFx 断崖与扩散步数常数项
运行方式（纯 CPU，不到 1 秒完成）：
    python tutorial/labs/ch14_multimodal_roofline.py

用前面 13 章建好的同一套第一性原理（屋顶线 + 显存账 + 尾部预算），一键校验三类非文本模态：
  1. VLM 视觉输入膨胀：336×336 单图 576 tok (94 MB) -> 高清 4 切块并发直接砍掉 4×
  2. 流式语音合成（TTS）硬实时断崖：75 Hz 编码器硬预算 13.33 ms/帧，演示为什么均值 RTFx > 1 仍会因尾部抖动出现听得见的卡顿断音（并辨清 RTF 与 RTFx 方向相反！）
  3. 迭代去噪（扩散模型）：验证批 1 算术强度已撞算力墙、步数砍半为何省不到一半（文本编码 + VAE 常数项）、以及高峰期 30→12 步动态降质收益
"""

import math
import random

random.seed(42)


def exp1_vlm_token_inflation():
    print("=== [实验 1] VLM 视觉 Token 膨胀与 24 GB 卡并发悬崖 ===")
    # 对齐 Ch14 费曼 14-2 与 Ch12 GQA 口径：40 层, 8 KV 头, head_dim=128, BF16
    L, n_kv, d_h, b_elem = 40, 8, 128, 2
    kv_per_tok_bytes = 2 * L * n_kv * d_h * b_elem   # 163,840 B ≈ 0.16384 MB (10^6)
    kv_per_tok_mb = kv_per_tok_bytes / 1e6
    avail_kv_mb = 7200.0  # 24 GB 卡扣 16 GB 权重与 10% 余量 -> ~7.2 GB 给 KV

    print(f"  模型口径: 40L / GQA-8 / d=128 / BF16 -> 单 token KV = {kv_per_tok_bytes:,} B ({kv_per_tok_mb:.4f} MB)")
    print(f"  {'输入形态':<30} {'视觉 Token 数':>12} {'单请求 KV(MB)':>14} {'7.2GB KV 并发上界':>18}")
    print("  " + "-" * 80)
    scenarios = [
        ("纯文本短问 (64 tok)", 64),
        ("VLM 单图 336×336 (14px 块)", (336 // 14) ** 2),
        ("VLM 高清 4 切块 (4×576)", 4 * (336 // 14) ** 2),
        ("VLM 多轮 10 张单图", 10 * (336 // 14) ** 2),
    ]
    for name, toks in scenarios:
        kv_mb = toks * kv_per_tok_mb
        max_conc = int(avail_kv_mb // kv_mb)
        print(f"  {name:<30} {toks:>12d} {kv_mb:>13.1f} {max_conc:>16d} 路")
    print("  -> 仅把「高清 4 切块」开关打开，单卡并发天花板立刻缩水 4×（76 路 -> 19 路），部署前不用跑卡就能算死！")
    print()


def exp2_tts_hard_realtime_rtfx():
    print("=== [实验 2] 流式语音合成（TTS）硬实时断崖：RTFx vs RTF 与尾部断音 ===")
    # 设音频编解码器 75 帧/秒 -> 硬预算 13.33 ms/帧（对照文本聊天 50 ms/字紧了 3.75×）
    fps = 75.0
    budget_ms = 1000.0 / fps  # 13.333 ms
    n_frames = 300            # 4 秒音频

    print(f"  音频帧率: {fps:.0f} 帧/秒 -> 物理硬预算 = {budget_ms:.2f} ms/帧（对照纯文本 50 ms/字紧 {50.0/budget_ms:.2f}×）")
    print(f"  {'并发流数':>8} | {'均帧耗时(ms)':>12} | {'均值 RTFx':>10} | {'均值 RTF':>9} | {'p99 帧耗时(ms)':>14} | {'播放断音次数(4秒)':>16}")
    print("  " + "-" * 84)

    for conc in (1, 4, 8, 12, 14, 16, 20):
        # 模拟每步耗时：基础 6.2 ms + 随并发增长的带宽/排队开销 0.48*conc ms + 偶发尾部抖动（如 GC/prefill 干扰）
        base_ms = 6.2 + 0.48 * conc
        buf_ms = 20.0  # 低延迟对话语音缓冲上限 20 ms（约 1.5 帧）
        underruns = 0
        frame_times = []
        for f_idx in range(n_frames):
            # 模拟真实混批中的偶发短 prefill 抖动（每 80 帧出现一次 ~18–26 ms 尖峰）
            burst = (18.0 + 0.6 * conc) if (f_idx > 0 and f_idx % 80 == 0) else 0.0
            jitter = burst + random.uniform(-0.3, 0.4)
            dt = max(1.0, base_ms + jitter)
            frame_times.append(dt)
            buf_ms = min(20.0, buf_ms - dt + budget_ms)
            if buf_ms < 0:
                underruns += 1
                buf_ms = 0.0

        mean_dt = sum(frame_times) / len(frame_times)
        p99_dt = sorted(frame_times)[int(0.99 * len(frame_times))]
        rtfx = budget_ms / mean_dt      # > 1 才跟得上（越大越快！）
        rtf = mean_dt / budget_ms       # < 1 才跟得上（越小越快！）
        note = "✓ 流畅" if underruns == 0 else f"✕ 卡顿 {underruns} 次!"
        print(f"  {conc:>8d} | {mean_dt:>12.2f} | {rtfx:>9.2f}× | {rtf:>9.3f} | {p99_dt:>14.2f} | {note:>16}")

    print("  -> 盯紧两件事：① RTFx = 1/RTF（方向相反，RTF=0.50 等价 RTFx=2.00×）；② 即使均值 RTFx 略高于 1，尾部抖动照样烧穿缓冲导致听得见的断音！")
    print()


def exp3_diffusion_steps_and_roofline():
    print("=== [实验 3] 迭代去噪（扩散模型）：批 1 即算力受限 & 步数—常数项账本 ===")
    # 1) 为什么批 1 就已经算力受限？以 1024×1024 潜空间 (64×64 = 4,096 spatial tokens) DiT 为例：
    # 一次去噪前向同时处理 4,096 个 token，线性层算术强度 ≈ 2 * 4096 / 2 = 4,096 FLOP/B（远超 H100 拐点 295！）
    spatial_toks = 64 * 64
    ai_dit_b1 = 2 * spatial_toks / 2.0  # FP16/BF16: 2 B/param
    print(f"  [屋顶线对照] 文本 Decode (B=1): AI = 1 FLOP/B (极度带宽受限)")
    print(f"               扩散 DiT    (B=1, 64×64 潜空间=4096 tokens): AI ≈ {ai_dit_b1:.0f} FLOP/B (远超 H100 拐点 295 -> 批 1 即算力受限！)")

    # 2) 步数与非过原点常数项（对齐 Ch14 正文算例：每步 50 ms，文本编码+VAE 常数项 300 ms）
    t_const_ms = 300.0
    t_step_ms = 50.0
    t_30 = t_const_ms + 30 * t_step_ms
    print(f"\n  [非过原点延迟模型] T = 常数项(文本编码+VAE {t_const_ms:.0f}ms) + Steps × {t_step_ms:.0f}ms")
    print(f"  {'去噪步数':>8} | {'去噪耗时(ms)':>12} | {'总耗时(ms)':>10} | {'常数项占比':>10} | {'相对 30 步提速':>14} | {'场景'}")
    print("  " + "-" * 78)
    for steps, desc in [
        (50, "过度采样（默认常见浪费区）"),
        (30, "标准基线"),
        (15, "步数砍半（只省 41.7%，不到 50%！）"),
        (12, "高峰动态降质（吞吐 ↑ 2.00×，不断流）"),
        (8,  "少步/快采（常数项已占 42.9%）"),
        (4,  "蒸馏模型（常数项主导 60.0%！）"),
    ]:
        t_denoise = steps * t_step_ms
        t_tot = t_const_ms + t_denoise
        const_pct = t_const_ms / t_tot * 100.0
        sp = t_30 / t_tot
        print(f"  {steps:>8d} | {t_denoise:>12.0f} | {t_tot:>10.0f} | {const_pct:>9.1f}% | {sp:>13.2f}× | {desc}")
    print("  -> 步数降到 4–8 步后，VAE 解码与文本编码反客为主占去 43%–60% 耗时，此时该去优化 VAE 而不是继续死砍步数！")


if __name__ == "__main__":
    exp1_vlm_token_inflation()
    exp2_tts_hard_realtime_rtfx()
    exp3_diffusion_steps_and_roofline()
