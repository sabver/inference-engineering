"""
Ch13 Lab: 服务工程仿真 —— 客户端 vs 服务端盲区、冷启动余量、前缀路由命中率与有效成本账本
运行方式（纯 CPU，不到 1 秒完成）：
    python tutorial/labs/ch13_serving_ops_sim.py

你将亲眼看到 3 件生产里最常踩的坑：
  1. 过载盲区：早高峰流量撞穿单副本容量，上游应用队列堆积 -> 客户端 p99 TTFT 飙到 10+ 秒，而服务端面板依旧全绿 (~500 ms)!
  2. 冷启动阈值 & 路由分化：用公式算清冷启动 8 分钟 vs 2 分钟省下 1.4 台常驻机器；8 副本下轮询让「会话私有前缀」跌成 1/8 (12.5%)，而「全局系统提示词」照样 ~99.6% 命中！
  3. 有效成本与 L 形 SLO 膝点：利用率从 100% 跌到 30% -> 贵 3.3×；SLO 从 1s 死压到 200ms -> 成本飙升 4.4×！
"""

import heapq
import math
import random

random.seed(42)


def percentile(xs: list[float], p: float) -> float:
    s = sorted(xs)
    idx = min(len(s) - 1, int(math.ceil(p / 100.0 * len(s))) - 1)
    return s[max(0, idx)]


def exp1_client_vs_server_blindspot():
    print("=== [实验 1] 过载盲区复现：为什么客户端 p99 炸到 11+ 秒，服务端面板仍全绿 ~500 ms？ ===")
    # 模型：单个推理引擎最多同时受理 8 个请求，每个请求引擎内部 TTFT 稳定在 ~420–500 ms（稳态吞吐 ~16 req/s）
    # 上游网关队列按 FIFO 放行：只有引擎空出槽位时才转发给引擎 -> 引擎统计永远看不到上游排队！
    cap_inflight = 8
    # 生成 90 秒流量：前 15s 轻载 (10 rps)，中段 40s 早高峰过载 (24 rps > ~17 rps 容量)，后 35s 回落 (10 rps)
    arrivals = []
    t = 0.0
    while t < 90.0:
        lam = 24.0 if 15.0 <= t < 55.0 else 10.0
        t += random.expovariate(lam)
        if t < 90.0:
            arrivals.append(t)

    # 每个引擎槽位的下次空闲时间（小根堆）
    slot_free = [0.0] * cap_inflight
    heapq.heapify(slot_free)

    engine_ttfts_ms = []
    client_ttfts_ms = []
    max_queue_wait_s = 0.0

    for arr in arrivals:
        free_at = heapq.heappop(slot_free)
        enter_engine = max(arr, free_at)
        app_queue_wait = enter_engine - arr
        if app_queue_wait > max_queue_wait_s:
            max_queue_wait_s = app_queue_wait

        # 引擎内部耗时（prefill + 少量内部排队）：0.42–0.50 s
        eng_ttft = random.uniform(0.42, 0.50)
        finish_slot = enter_engine + eng_ttft
        heapq.heappush(slot_free, finish_slot)

        net_overhead = 0.035  # 客户端 DNS/TLS + 网关 + 流式回传 ~35 ms
        engine_ttfts_ms.append(eng_ttft * 1e3)
        client_ttfts_ms.append((app_queue_wait + eng_ttft + net_overhead) * 1e3)

    print(f"  模拟时长: 90s (共 {len(arrivals)} 条请求，早高峰 40s 到达率 24 rps > 单副本容量 ~17 rps)")
    print(f"  服务端引擎面板 TTFT : p50 = {percentile(engine_ttfts_ms, 50):6.1f} ms | p99 = {percentile(engine_ttfts_ms, 99):6.1f} ms  <-- 一条平线，全绿不报警!")
    print(f"  客户端真实体感 TTFT : p50 = {percentile(client_ttfts_ms, 50):6.1f} ms | p99 = {percentile(client_ttfts_ms, 99):6.1f} ms  <-- 队列最长积压 {max_queue_wait_s:.1f}s!")
    print(f"  -> 差额全部藏在引擎看不见的上游应用队列里：没有客户端端到端埋点，SLO 就是写给自己看的。")
    print()


def exp2_coldstart_and_routing():
    print("=== [实验 2] 冷启动扩容阈值算账 & 8 副本路由对两类前缀的截然不同影响 ===")
    # Part A: 冷启动阈值公式 <= C - r * T_cold / N
    cases = [
        ("Handbook 基准 (5min 冷启)", 32, 4, 0.10, 300),
        ("严重冷启动 (15min 冷启)",   32, 4, 0.10, 900),
        ("费曼 13-2 优化前 (8min)",   40, 5, 0.15, 480),
        ("费曼 13-2 优化后 (2min)",   40, 5, 0.15, 120),
    ]
    print(f"  {'场景':<28} {'单副本 C':>8} {'冷启(s)':>8} {'每副本余量':>10} {'安全扩容阈值':>12}")
    print("  " + "-" * 72)
    for name, C, N, r, t_cold in cases:
        margin = r * t_cold / N
        thresh = C - margin
        print(f"  {name:<28} {C:>8d} {t_cold:>8d} {margin:>10.1f} {thresh:>11.1f} ({thresh/C*100:.0f}% C)")
    print("  -> 对比后两行：把冷启动从 8 分钟压到 2 分钟，5 副本共释放 54 条可用并发 ≈ 白赚 1.35 台常驻 GPU！")

    # Part B: 8 副本路由对比（200 个多轮用户 × 每人 10 轮 = 2,000 条真实交错到达请求）
    N_rep = 8
    n_users, n_turns = 200, 10
    rr_global_cache = [set() for _ in range(N_rep)]
    rr_last_turn_rep = {}   # 记录每条会话上一轮实际落在哪个副本（只有那个副本有上一轮完整 KV！）
    aff_last_turn_rep = {}

    rr_global_hit = 0
    rr_priv_hit = 0
    aff_priv_hit = 0
    req_idx = 0
    total_followup = 0

    for turn in range(n_turns):
        order = list(range(n_users))
        random.shuffle(order)  # 真实多用户交错到达，而非固定步长同步到达
        for u in order:
            rep_rr = req_idx % N_rep
            rep_aff = u % N_rep  # 会话亲和：同一 session_id 固定路由到同一副本
            req_idx += 1

            # 1) 全局共享系统提示词（所有用户共用，每个副本被首条路过请求预热后永久命中）
            if "SYS_PROMPT" in rr_global_cache[rep_rr]:
                rr_global_hit += 1
            else:
                rr_global_cache[rep_rr].add("SYS_PROMPT")

            # 2) 会话私有前缀（第 2 轮起需要命中上一轮落点的完整对话历史 KV）
            if turn > 0:
                total_followup += 1
                if rr_last_turn_rep[u] == rep_rr:
                    rr_priv_hit += 1
                if aff_last_turn_rep[u] == rep_aff:
                    aff_priv_hit += 1
            rr_last_turn_rep[u] = rep_rr
            aff_last_turn_rep[u] = rep_aff

    total_reqs = n_users * n_turns
    print(f"\n  [8 副本路由实测 ({n_users} 多轮用户 × {n_turns} 轮 = {total_reqs} 请求)]")
    print(f"    轮询路由 -> 全局系统提示词命中率: {rr_global_hit/total_reqs*100:5.1f}%  (几乎全中! 代价是存了 {N_rep} 份显存)")
    print(f"    轮询路由 -> 会话私有前缀命中率:   {rr_priv_hit/total_followup*100:5.1f}%  (跌到 ~1/{N_rep} = {100/N_rep:.1f}%!)")
    print(f"    会话亲和 -> 会话私有前缀命中率:   {aff_priv_hit/total_followup*100:5.1f}%  (恢复满分，注意需配合负载防热点)")
    print()


def exp3_cost_and_slo_knee():
    print("=== [实验 3] 峰谷利用率对每百万 Token 成本的放大 & L 形 SLO 膝点 ===")
    node_hr = 47.76   # 8×H100 (AWS p5.48xlarge 参考报价口径)
    gpu_hr = node_hr / 8.0
    peak_tps = 10_000.0
    print(f"  [8×H100 节点 ($47.76/h, 单卡 $5.97/h, 峰值 10,000 tok/s)]")
    print(f"    {'全天平均利用率':>12} | {'有效均吞吐(tok/s)':>16} | {'有效卡时($/GPU·h)':>17} | {'每百万 Token 成本':>16}")
    print("    " + "-" * 72)
    for util in (1.00, 0.70, 0.30, 0.10, 0.05):
        avg_tps = peak_tps * util
        eff_gpu_hr = gpu_hr / util
        cost_1m = node_hr * 1e6 / (avg_tps * 3600.0)
        print(f"    {util*100:>11.0f}% | {avg_tps:>16.0f} | ${eff_gpu_hr:>15.2f} | ${cost_1m:>14.2f} ({1/util:.1f}×)")

    print(f"\n  [图 13-5 L 形 SLO–成本曲线: 相对成本 = 1 + 450 / (t_ms - 120)]")
    for t_ms in (150, 200, 350, 1000, 3000, 10000):
        rel_cost = 1.0 + 450.0 / (t_ms - 120.0)
        tag = "  <-- ★ 膝点 (放松 1% 省 1%)" if t_ms == 350 else ("  <-- 比 1s 贵 4.4×!" if t_ms == 200 else "")
        print(f"    p99 TTFT = {t_ms:5d} ms  ->  相对成本 = {rel_cost:5.2f}×{tag}")


if __name__ == "__main__":
    exp1_client_vs_server_blindspot()
    exp2_coldstart_and_routing()
    exp3_cost_and_slo_knee()
