"""
第 04 章配套实验：延迟指标学——用纯 Python 离散事件仿真拆穿「平均延迟」和「原始吞吐」的三个谎言

三个实验（零外部依赖，纯 Python 标准库，< 0.3 秒跑完）：
  1. TPOT vs ITL 陷阱：均速 24 ms 看着丝滑，但长 Prefill 插队让 p99 ITL 飙到 220+ ms；
     同时验证「按请求加权的平均 TPOT」≠「按 token 加权的平均 ITL」
  2. 1% 尾延迟放大律：单次 1% 超时如何让 39.5% 的高频用户每天至少卡一次
  3. 扫请求到达率（QPS）：亲眼看见「原始吞吐一路走高，但 Goodput（满足 SLO 的真实容量）过拐点后崩塌归零」，
     以及「等长压测 vs 混合长度压测」的 p99 巨大落差

运行方式（项目根目录）：
  python tutorial/labs/ch04_latency_sim.py
"""

from __future__ import annotations

import math
import random
from dataclasses import dataclass, field
from typing import List, Tuple


def percentile(xs: List[float], p: float) -> float:
    assert xs
    s = sorted(xs)
    idx = min(len(s) - 1, max(0, math.ceil(len(s) * p / 100.0) - 1))
    return s[idx]


# ==============================================================================
# 实验 1：TPOT vs ITL 陷阱 + 按请求加权 vs 按 token 加权差异
# ==============================================================================

def exp1_tpot_vs_itl() -> None:
    print("=== [实验 1] 拆穿「平均逐字耗时」的两个陷阱（200 条长短混合请求） ===")
    rng = random.Random(7)

    req_tpots: List[float] = []
    all_itls: List[float] = []

    for i in range(200):
        # 一半短回复（20 token，无明显卡顿），一半长回复（200 token，更容易撞上长 Prefill 插队）
        if i < 100:
            n_out = 20
            base_itl = 18.0
            stall_prob = 0.005
        else:
            n_out = 200
            base_itl = 28.0
            stall_prob = 0.025

        itls = []
        for _ in range(n_out - 1):
            t = base_itl + rng.uniform(-1.5, 1.5)
            if rng.random() < stall_prob:
                t += 220.0  # 一条长 prompt 的 Prefill 插队，卡住整个批次 220 ms
            itls.append(t)

        req_tpots.append(sum(itls) / len(itls))
        all_itls.extend(itls)

    mean_tpot_by_req = sum(req_tpots) / len(req_tpots)
    mean_itl_by_tok = sum(all_itls) / len(all_itls)
    p50_itl = percentile(all_itls, 50)
    p99_itl = percentile(all_itls, 99)

    print(f"  按请求加权 平均 TPOT : {mean_tpot_by_req:6.2f} ms  （短请求和长请求各占 1 票）")
    print(f"  按token加权 平均 ITL : {mean_itl_by_tok:6.2f} ms  （长请求 token 多、权重更大 -> 两者天然不等！）")
    print(f"  逐字间隔 p50 ITL     : {p50_itl:6.2f} ms  （大多数时候看着丝滑）")
    print(f"  逐字间隔 p99 ITL     : {p99_itl:6.2f} ms  （{p99_itl / p50_itl:.1f}× p50 —— 真实卡顿全藏在这里！）\n")


# ==============================================================================
# 实验 2：1% 尾延迟放大律（用户感受 = 1 - (1 - p)^k）
# ==============================================================================

def exp2_tail_amplification() -> None:
    print("=== [实验 2] 为什么 1% 的 p99 尾部能决定产品生死？（单次踩尾概率 p = 1%） ===")
    p = 0.01
    scenarios = [
        ("单次对话请求", 1),
        ("一个多组件页面（5 次调用）", 5),
        ("一个智能体任务（15 步工具调用）", 15),
        ("活跃用户一天使用（50 次请求）", 50),
    ]
    for name, k in scenarios:
        hit_prob = (1.0 - (1.0 - p) ** k) * 100.0
        print(f"  {name:<26} (k={k:2d}) -> 至少踩一次卡顿的概率 = {hit_prob:5.1f}%")
    print()


# ==============================================================================
# 实验 3：离散事件仿真 —— 扫 QPS 看原始吞吐 vs Goodput 崩塌 & 等长 vs 混合长度
# ==============================================================================

@dataclass
class Req:
    req_id: int
    submit_ms: float
    prompt_len: int
    output_len: int
    generated: int = 0
    first_tok_ms: float = 0.0
    last_tok_ms: float = 0.0
    itls: List[float] = field(default_factory=list)


def simulate_serving(
    qps: float,
    num_prompts: int = 500,
    mixed_lengths: bool = True,
    slo_ttft_ms: float = 500.0,
    slo_tpot_ms: float = 50.0,
    seed: int = 42,
) -> dict:
    """
    简化的单卡推理调度仿真（Prefill 优先、非分块——暴露长 Prefill 挤占与排队悬崖）：
      - Prefill 耗时(ms) = 25 + 0.08 * P + 0.000018 * P^2 （含注意力平方项）
      - Decode 单步耗时(ms) = 14 + 0.65 * batch_size      （受带宽主导，随批缓慢上升）
      - 最大活跃并发 max_batch = 16
    """
    rng = random.Random(seed)
    waiting: List[Req] = []
    t_arr = 0.0
    for i in range(num_prompts):
        t_arr += rng.expovariate(qps) * 1000.0
        if mixed_lengths:
            # 模拟真实长尾提示词分布（约 85% 短/中 prompt，15% 长文档 prompt）
            if rng.random() < 0.15:
                plen = int(rng.uniform(2200, 3600))
            else:
                plen = int(rng.uniform(200, 700))
            olen = int(rng.uniform(40, 120))
        else:
            # 相同平均长度（~830 prompt, 80 output）但完全等长 -> 掩盖挤占！
            plen = 830
            olen = 80
        waiting.append(Req(i, t_arr, plen, olen))

    running: List[Req] = []
    completed: List[Req] = []
    now_ms = 0.0
    w_idx = 0
    max_batch = 16

    while len(completed) < num_prompts:
        # 如果既没在跑也没人在等，时间直接跳到下一条请求到达
        if not running and w_idx < num_prompts and waiting[w_idx].submit_ms > now_ms:
            now_ms = waiting[w_idx].submit_ms

        # Prefill 优先准入（若已到达且未满最大并发）：一次做 1 条 Prefill（非分块 -> 打断正在 Decode 的请求）
        if w_idx < num_prompts and waiting[w_idx].submit_ms <= now_ms and len(running) < max_batch:
            req = waiting[w_idx]
            w_idx += 1
            p = req.prompt_len
            pf_ms = 25.0 + 0.08 * p + 0.000018 * p * p
            now_ms += pf_ms
            req.generated = 1
            req.first_tok_ms = now_ms
            req.last_tok_ms = now_ms
            if req.generated >= req.output_len:
                completed.append(req)
            else:
                running.append(req)
            continue

        # 否则对当前所有 running 请求做一步并行 Decode
        if running:
            step_ms = 14.0 + 0.65 * len(running)
            now_ms += step_ms
            still_running = []
            for req in running:
                req.itls.append(now_ms - req.last_tok_ms)
                req.last_tok_ms = now_ms
                req.generated += 1
                if req.generated >= req.output_len:
                    completed.append(req)
                else:
                    still_running.append(req)
            running = still_running

    total_sec = (max(r.last_tok_ms for r in completed) - waiting[0].submit_ms) / 1000.0
    ttfts = [r.first_tok_ms - r.submit_ms for r in completed]
    tpots = [sum(r.itls) / len(r.itls) for r in completed if r.itls]
    all_itls = [x for r in completed for x in r.itls]

    slo_ok = [
        r for r in completed
        if (r.first_tok_ms - r.submit_ms) <= slo_ttft_ms
        and (sum(r.itls) / len(r.itls) if r.itls else 0.0) <= slo_tpot_ms
    ]
    raw_rps = len(completed) / total_sec
    raw_tok_s = sum(r.output_len for r in completed) / total_sec
    goodput_rps = len(slo_ok) / total_sec
    slo_pct = len(slo_ok) / len(completed) * 100.0

    return dict(
        qps=qps,
        raw_rps=raw_rps,
        raw_tok_s=raw_tok_s,
        goodput_rps=goodput_rps,
        slo_pct=slo_pct,
        ttft_p50=percentile(ttfts, 50),
        ttft_p99=percentile(ttfts, 99),
        tpot_p50=percentile(tpots, 50),
        itl_p99=percentile(all_itls, 99),
    )


def exp3_goodput_and_realism() -> None:
    print("=== [实验 3A] 扫到达率 QPS（N=500，长短混合负载，SLO: TTFT ≤ 500ms 且 TPOT ≤ 50ms） ===")
    print(f"  {'到达QPS':>7} | {'原始吞吐(tok/s)':>14} | {'TTFT p50':>9} | {'TTFT p99':>9} | {'ITL p99':>8} | {'SLO达标率':>9} | {'Goodput(req/s)':>14}")
    print("  " + "-" * 92)
    for qps in [0.8, 1.4, 2.0, 2.6, 3.2, 4.0]:
        r = simulate_serving(qps=qps, num_prompts=500, mixed_lengths=True)
        print(
            f"  {qps:7.1f} | {r['raw_tok_s']:14.0f} | {r['ttft_p50']:7.0f}ms | {r['ttft_p99']:7.0f}ms "
            f"| {r['itl_p99']:6.0f}ms | {r['slo_pct']:8.1f}% | {r['goodput_rps']:14.2f}"
        )

    print("\n=== [实验 3B] 同平均长度、同 QPS=2.0：等长压测 vs 长短混合压测（拆穿偏乐观压测报告） ===")
    for label, mixed in [("等长请求（全 P=830, O=80）", False), ("长短混合（含 15% 长文档）", True)]:
        r = simulate_serving(qps=2.0, num_prompts=500, mixed_lengths=mixed)
        print(
            f"  {label:<26} | TTFT p50={r['ttft_p50']:5.0f}ms, p99={r['ttft_p99']:5.0f}ms "
            f"| ITL p99={r['itl_p99']:5.0f}ms | SLO达标率={r['slo_pct']:5.1f}% | Goodput={r['goodput_rps']:.2f} req/s"
        )
    print()


def main() -> None:
    exp1_tpot_vs_itl()
    exp2_tail_amplification()
    exp3_goodput_and_realism()


if __name__ == "__main__":
    main()
