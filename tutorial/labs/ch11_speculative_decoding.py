"""
Ch11 Lab: 投机解码（Speculative Decoding）—— 精确拒绝采样核验 + Nano-vLLM 扩展循环 + 高并发/MoE 边界
运行方式（纯 CPU，约 1 秒完成）：
    python tutorial/labs/ch11_speculative_decoding.py

你将亲眼看到 3 件事：
  1. 200,000 次蒙特卡洛抽样证明：拒绝采样 + 残差分布 norm(max(0, p-q)) 的输出分布与目标模型 p 数学完全一致（零近似！）
  2. 在 Nano-vLLM `step()` 外挂 45 行 SpeculativeLoop（含 KV 回滚），实测甲/乙/丙三组并逐位核验 Leviathan 公式
  3. 屋顶线高并发塌陷仿真 & MoE 验证步激活专家膨胀证明：为什么投机解码是延迟杠杆而不是吞吐万能药
"""

import math
import torch

torch.manual_seed(42)


def exp1_exact_distribution_proof():
    print("=== [实验 1] 200,000 次蒙特卡洛核验：输出分布与目标分布 p 精确一致 ===")
    # 与 Ch11 图 11-3 逐格对齐的 5 词分布（总面积 240 格，重叠面积 180 格 -> 理论 α = 0.7500）
    p = torch.tensor([80, 40, 70, 30, 20], dtype=torch.float64) / 240.0
    q = torch.tensor([50, 70, 40, 60, 20], dtype=torch.float64) / 240.0
    alpha_theory = torch.minimum(p, q).sum().item()

    # 修正分布 norm(max(0, p - q))
    residual = torch.clamp(p - q, min=0.0)
    residual = residual / residual.sum()

    N = 200_000
    # 1) 草稿模型按 q 独立采样 N 次
    draft_x = torch.multinomial(q, N, replacement=True)
    # 2) 按 min(1, p(x)/q(x)) 决定接受或拒绝
    accept_prob = torch.clamp(p[draft_x] / q[draft_x], max=1.0)
    u = torch.rand(N, dtype=torch.float64)
    accepted = u < accept_prob
    # 3) 被拒绝的位置从修正分布 residual 重新采样
    resamp_x = torch.multinomial(residual, N, replacement=True)
    final_x = torch.where(accepted, draft_x, resamp_x)

    emp = torch.bincount(final_x, minlength=5).double() / N
    emp_alpha = accepted.double().mean().item()
    max_diff = (emp - p).abs().max().item()
    tv_dist = 0.5 * (emp - p).abs().sum().item()

    print(f"  理论重叠率 α = {alpha_theory:.4f} | 200k 次实测接受率 = {emp_alpha:.4f}")
    print(f"  {'词':<6} {'目标 p(x)':>10} {'草稿 q(x)':>10} {'投机实测分布':>14} {'|实测 - p|':>12}")
    print("  " + "-" * 56)
    names = ["词 A", "词 B", "词 C", "词 D", "词 E"]
    for i in range(5):
        print(f"  {names[i]:<6} {p[i].item():>10.4f} {q[i].item():>10.4f} {emp[i].item():>14.4f} {abs(emp[i]-p[i]).item():>12.5f}")
    print(f"  -> 最大偏差 max|emp - p| = {max_diff:.5f}, 总变差距离 TV = {tv_dist:.5f}（纯蒙特卡洛抽样噪声 ~1/√N，算法零近似！）")
    print()


def leviathan_formula(alpha: float, gamma: int, c: float) -> tuple[float, float]:
    tau = (1.0 - alpha ** (gamma + 1)) / (1.0 - alpha) if alpha < 1.0 else (gamma + 1.0)
    speedup = tau / (gamma * c + 1.0)
    return tau, speedup


def simulate_nano_speculative_engine(alpha: float, gamma: int, c: float, n_rounds: int = 20_000) -> tuple[float, float, float]:
    """
    模拟在 Nano-vLLM `llm_engine.py` 外挂一层 SpeculativeLoop：
      1) Draft 串行生成 γ 个候选 token，暂存 draft_kv_len += γ
      2) Target 一次前向并行验证 γ+1 个位置（利用空闲算力）
      3) 从左到右找第一个拒绝点 k，保留 k 个接受词 + 1 个补发词 -> 净产出 k+1 个 token
      4) ★ 关键工程动作：回滚 Target/Draft 的 KV cache（丢弃 γ - k 个作废槽位！）
    """
    # 向量化运行 n_rounds 轮精确几何截尾过程
    u = torch.rand(n_rounds, gamma, dtype=torch.float64)
    rejected = u >= alpha
    # 找到每轮首次拒绝的位置；若全接受则为 gamma
    has_rej = rejected.any(dim=1)
    first_rej = torch.where(has_rej, rejected.int().argmax(dim=1), torch.full((n_rounds,), gamma))
    emitted = first_rej + 1                   # 每轮净产出：接受 k 个 + 补发 1 个（保底 1 个！）
    rolled_back_kv = gamma - first_rej        # 每轮必须回滚作废的 KV 槽位数

    emp_tau = emitted.double().mean().item()
    emp_speedup = emp_tau / (gamma * c + 1.0)
    avg_rollback = rolled_back_kv.double().mean().item()
    return emp_tau, emp_speedup, avg_rollback


def exp2_nano_speculative_loop():
    print("=== [实验 2] Nano-vLLM 投机解码循环（含 KV 回滚）vs Leviathan 理论公式 ===")
    cases = [
        ("甲 (高接受率，值得开)", 0.7, 4, 0.1),
        ("乙 (低接受率，勉强平)", 0.4, 4, 0.1),
        ("丙 (低接受率 + 贪多 γ=8)", 0.4, 8, 0.1),
        ("丁 (EAGLE 档 α=0.8, c=0.03)", 0.8, 5, 0.03),
    ]
    print(f"  {'配置':<28} {'理论 τ':>8} {'实测 τ':>8} {'理论加速':>9} {'实测加速':>9} {'每轮KV回滚槽':>12}")
    print("  " + "-" * 80)
    for label, alpha, gamma, c in cases:
        t_tau, t_sp = leviathan_formula(alpha, gamma, c)
        e_tau, e_sp, rb = simulate_nano_speculative_engine(alpha, gamma, c)
        flag = "  <-- 越猜越慢!" if e_sp < 1.0 else ""
        print(f"  {label:<28} {t_tau:>8.3f} {e_tau:>8.3f} {t_sp:>8.2f}× {e_sp:>8.2f}× {rb:>11.2f}{flag}")
    print()


def exp3_limits_concurrency_and_moe():
    print("=== [实验 3] 失效边界量化：高并发算力耗尽 & MoE 验证步专家膨胀 ===")
    # 边界 1：70B FP16 on H100 (989 TF, 3350 GB/s -> 拐点 ~295 FLOP/B -> B_ridge ≈ 148)
    P = 70e9
    bw = 3350e9
    peak = 989e12
    alpha, gamma, c = 0.70, 4, 0.10
    tau, _ = leviathan_formula(alpha, gamma, c)

    print(f"  [边界 A] 70B FP16 @ H100 (α={alpha}, γ={gamma}, c={c}, τ={tau:.2f}) 随并发批大小 B 的净加速衰减：")
    print(f"  {'并发批 B':>8} {'验证总 token B(γ+1)':>20} {'单步基线(ms)':>13} {'投机一轮(ms)':>13} {'净加速比':>10} {'状态'}")
    print("  " + "-" * 78)
    for B in (1, 4, 16, 32, 64, 128, 256):
        # 普通 decode：1 步处理 B 个 token
        t_base = max((2 * P * B) / peak, (2 * P) / bw) * 1e3
        # 投机验证：1 次前向同时验证 B*(gamma+1) 个 token + gamma 次草稿
        t_verify = max((2 * P * B * (gamma + 1)) / peak, (2 * P) / bw) * 1e3
        t_draft = gamma * c * t_base
        t_round = t_draft + t_verify
        # 等效产出 tau 个 token / 并发请求，所以每 token 墙钟时间比：
        net_speedup = (tau * t_base) / t_round
        state = "延迟/吞吐双赢" if net_speedup > 1.3 else ("收益收窄" if net_speedup > 1.0 else "★ 跌破 1× 反而变慢!")
        print(f"  {B:>8d} {B*(gamma+1):>20d} {t_base:>12.2f} {t_round:>12.2f} {net_speedup:>9.2f}×  {state}")

    # 边界 2：MoE (如 Mixtral 8x7B, top-2 / 8 experts) 一次验证 γ+1=5 个 token 的期望激活专家数
    E, k = 8, 2
    print(f"\n  [边界 B] MoE 验证步权重搬运膨胀（共 {E} 专家，每 token 激活 top-{k}）：")
    for n_tok in (1, 2, 4, 5, 8):
        # 假设路由近似均匀独立，单个专家在 n_tok 个 token 中至少被选中一次的概率 = 1 - ((E-k)/E)^n_tok
        exp_active = E * (1.0 - ((E - k) / E) ** n_tok)
        print(f"    一次验证 {n_tok} 个 token -> 期望激活 {exp_active:.2f}/{E} 个专家（权重搬运量膨胀 {exp_active/k:.2f}×！）")
    print("  -> 稠密模型验证 5 个 token 搬运量 1.00×（几乎免费）；MoE 膨胀到 ~3.05×，直接吃掉投机白赚的红利！")


if __name__ == "__main__":
    exp1_exact_distribution_proof()
    exp2_nano_speculative_loop()
    exp3_limits_concurrency_and_moe()
