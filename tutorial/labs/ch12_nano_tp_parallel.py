"""
Ch12 Lab: 拆解 Nano-vLLM `layers/linear.py`（列切+行切张量并行）+ TP 饱和拐点与 PD 分离算账
运行方式（纯 CPU，约 1 秒完成）：
    python tutorial/labs/ch12_nano_tp_parallel.py

你将亲眼看到 3 件事：
  1. 真实 PyTorch `allclose` 核验 Nano-vLLM 的 ColumnParallelLinear + RowParallelLinear：
     证明「列切 -> 激活(零通信) -> 行切 -> 1 次 AllReduce」与单卡全矩阵乘法数值一分不差！
  2. 算清 TP 饱和点 Y_max = F / (B·β)：对比 NVLink (β=7.3) vs PCIe (β=103)，以及 TP=4 vs 4 独立副本吞吐差异
  3. 重算 DistServe 1.6 -> 3.33 rps/GPU 账本，并解出 MHA vs GQA 在 NVLink / 100GbE / 25GbE 下的 PD 分离盈亏点
"""

import torch
import torch.nn.functional as F

torch.manual_seed(42)


# ==============================================================================
# 核心拆解：Nano-vLLM `nanovllm/layers/linear.py` 的 ColumnParallel + RowParallel
# ==============================================================================

class ColumnParallelLinear:
    """按输出维（行/列对应权重 dim=0）切分 W，每张卡各自持有 1/TP 份输出，后接逐元素激活零通信！"""
    def __init__(self, full_weight: torch.Tensor, tp_size: int):
        assert full_weight.shape[0] % tp_size == 0
        self.shards = list(torch.chunk(full_weight, tp_size, dim=0))

    def forward_per_rank(self, x: torch.Tensor) -> list[torch.Tensor]:
        # 每张卡输入相同完整的 x，各自独立算出输出通道的一个切片 y_r
        return [F.linear(x, w_r) for w_r in self.shards]


class RowParallelLinear:
    """按输入维（权重 dim=1）切分 W，每张卡用本地切片算出部分和，最后做 1 次 AllReduce(SUM)！"""
    def __init__(self, full_weight: torch.Tensor, tp_size: int):
        assert full_weight.shape[1] % tp_size == 0
        self.shards = list(torch.chunk(full_weight, tp_size, dim=1))

    def forward_and_allreduce(self, xs: list[torch.Tensor]) -> tuple[torch.Tensor, int]:
        partials = [F.linear(x_r, w_r) for x_r, w_r in zip(xs, self.shards)]
        # 模拟 dist.all_reduce(y, op=ReduceOp.SUM)
        out = torch.stack(partials, dim=0).sum(dim=0)
        allreduce_count = 1
        return out, allreduce_count


def exp1_nano_tp_allclose():
    print("=== [实验 1] 拆解 Nano-vLLM `layers/linear.py`：列切 + 行切 TP 的数值等价核验 ===")
    B, D, F_dim = 8, 256, 1024
    x = torch.randn(B, D)
    W_gate = torch.randn(F_dim, D) * (D ** -0.5)
    W_up = torch.randn(F_dim, D) * (D ** -0.5)
    W_down = torch.randn(D, F_dim) * (F_dim ** -0.5)

    # 单卡完整 SwiGLU MLP 基线：down(silu(gate(x)) * up(x))
    y_ref = F.linear(F.silu(F.linear(x, W_gate)) * F.linear(x, W_up), W_down)

    for tp in (2, 4, 8):
        col_gate = ColumnParallelLinear(W_gate, tp)
        col_up = ColumnParallelLinear(W_up, tp)
        row_down = RowParallelLinear(W_down, tp)

        # 第 1 步：各卡本地算 gate & up，并在本地直接做 silu(g_r) * u_r（★ 0 次通信！）
        h_shards = [F.silu(g) * u for g, u in zip(col_gate.forward_per_rank(x), col_up.forward_per_rank(x))]
        # 第 2 步：各卡本地算 down 部分和，汇总 1 次 AllReduce
        y_tp, n_ar = row_down.forward_and_allreduce(h_shards)

        max_err = (y_tp - y_ref).abs().max().item()
        ok = torch.allclose(y_tp, y_ref, atol=1e-5)
        w_per_gpu = (W_gate.numel() + W_up.numel() + W_down.numel()) * 2 / tp / 1e6
        print(f"  TP={tp}: 每卡 MLP 权重={w_per_gpu:.2f} MB (1/{tp}) | 通信次数={n_ar} 次 AllReduce | max|Δout|={max_err:.2e} | allclose={ok}")
    print("  -> 注意：整个 MLP（含 gate/up/SiLU/down）只需 1 次 AllReduce；加上 Attention 的 o_proj，每层精确 2 次 AllReduce（80 层=160 次）！")
    print()


def exp2_tp_saturation_and_replicas():
    print("=== [实验 2] TP 饱和拐点（NVLink vs PCIe）与「TP=4 vs 4 独立副本」吞吐对决 ===")
    # 参数与 Ch12 正文对齐：F=16384, D=5120, L=40 层, 13B 级 BF16 模型 (~26 GB 权重)
    L, D, F_dim = 40, 5120, 16384
    P_bytes = 26e9  # 13B BF16 权重
    W_hbm = 3300e9  # 3.3 TB/s 参考口径（同 Ch12 正文只改互联对照）

    configs = [
        ("NVLink (W_ici=450 GB/s, β=7.3)", 450e9, 10e-6),
        ("PCIe Gen4 (W_ici=32 GB/s, β=103)", 32e9, 25e-6),
    ]
    for title, W_ici, lat_fixed in configs:
        beta = W_hbm / W_ici
        B = 32
        y_max_32 = F_dim / (B * beta)
        y_max_128 = F_dim / (128 * beta)
        print(f"  [{title}]  公式上界 Y_max = F/(B·β): B=32 -> {y_max_32:.1f} 路 | B=128 -> {y_max_128:.1f} 路")
        print(f"    {'TP 路数':>7} | {'搬权重(ms)':>10} | {'2L×AllReduce(ms)':>16} | {'单步总时(ms)':>12} | {'相对单卡提速':>12} | {'对比同卡数独立副本'}")
        print("    " + "-" * 84)
        t1 = None
        for Y in (1, 2, 4, 8, 16):
            t_hbm = (P_bytes / Y) / W_hbm * 1e3
            if Y == 1:
                t_comm = 0.0
            else:
                # 环状 AllReduce ≈ 2 * ((Y-1)/Y) * (2*B*D / W_ici) + 固定同步延迟，每层 2 次 × L 层
                act_bytes = 2.0 * B * D
                ring_factor = 2.0 * (Y - 1) / Y
                t_comm = (2 * L) * (lat_fixed + ring_factor * act_bytes / W_ici) * 1e3
            t_step = t_hbm + t_comm
            if t1 is None:
                t1 = t_step
            sp = t1 / t_step
            rep_note = "基准" if Y == 1 else f"独立 {Y} 副本 = {Y:.1f}× (TP 仅拿 {sp/Y*100:.0f}%)"
            print(f"    {Y:>7d} | {t_hbm:>10.2f} | {t_comm:>16.2f} | {t_step:>12.2f} | {sp:>11.2f}× | {rep_note}")
        print()


def exp3_pd_disaggregation_breakeven():
    print("=== [实验 3] DistServe Goodput 账本 & PD 分离跨机 KV 传输盈亏点 ===")
    # 1) DistServe §1 算例
    coloc_rps = 1.6
    p_rps, d_rps = 5.6, 10.0
    for n_p, n_d in [(1, 1), (2, 1), (3, 2)]:
        sys_rps = min(n_p * p_rps, n_d * d_rps)
        per_gpu = sys_rps / (n_p + n_d)
        print(f"  [DistServe 配比 {n_p}P+{n_d}D] P侧={n_p*p_rps:.1f}, D侧={n_d*d_rps:.1f} -> 系统={sys_rps:.1f} rps -> 单卡 {per_gpu:.2f} rps/GPU ({per_gpu/coloc_rps:.2f}× 合并部署)")

    # 2) KV 传输时间对比：13B MHA (40层×40头) vs GQA (40层×8头)，提示词 T=2048
    L, d_h = 40, 128
    T_prompt = 2048
    kv_mha_mb = 2 * L * 40 * d_h * 2 / 1e6   # ~0.8192 MB (二进制约 0.78 MiB，十进制 0.82 MB)
    kv_gqa_mb = 2 * L * 8 * d_h * 2 / 1e6    # ~0.1638 MB
    print(f"\n  [2048 token 提示词 KV 传输耗时]")
    print(f"    MHA-40头 ({kv_mha_mb:.2f} MB/tok -> {kv_mha_mb*T_prompt/1e3:.2f} GB): "
          f"NVLink(450GB/s)={kv_mha_mb*T_prompt/450e3*1e3:.1f} ms | "
          f"100GbE(12.5GB/s)={kv_mha_mb*T_prompt/12.5e3*1e3:.1f} ms | "
          f"25GbE(3.125GB/s)={kv_mha_mb*T_prompt/3.125e3*1e3:.1f} ms")
    print(f"    GQA-8头  ({kv_gqa_mb:.2f} MB/tok -> {kv_gqa_mb*T_prompt/1e3:.2f} GB): "
          f"NVLink(450GB/s)={kv_gqa_mb*T_prompt/450e3*1e3:.2f} ms | "
          f"100GbE(12.5GB/s)={kv_gqa_mb*T_prompt/12.5e3*1e3:.1f} ms | "
          f"25GbE(3.125GB/s)={kv_gqa_mb*T_prompt/3.125e3*1e3:.1f} ms")

    # 3) 图 12-7 精确解盈亏点：省下干扰时间 0.05*T ms = 固定开销 30 ms + (0.16 MB / 12.5 GB/s)*T
    save_per_tok = 0.05
    tx_per_tok_100g = 0.16 / 12.5  # 0.0128 ms/tok
    fixed_ms = 30.0
    t_breakeven = fixed_ms / (save_per_tok - tx_per_tok_100g)
    print(f"\n  [图 12-7 跨机 100GbE 盈亏平衡解] 0.05·T = 30 + 0.0128·T  =>  T* = {t_breakeven:.0f} tokens (≈ {save_per_tok*t_breakeven:.1f} ms)")
    print("  -> 提示词短于 ~800 token 时跨机分离净亏；而同机 NVLink (0.3 ms 固定) 盈亏点仅 ~6 token，同机分离几乎总划算！")


if __name__ == "__main__":
    exp1_nano_tp_allclose()
    exp2_tp_saturation_and_replicas()
    exp3_pd_disaggregation_breakeven()
