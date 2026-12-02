"""
第 07 章配套实验：手写 35 行分块 FlashAttention（Online Softmax）——亲眼证明零近似、彻底消灭 N×N 大方阵！

三个实验（普通 CPU 笔记本 < 1 秒全跑完，零外部依赖只需 PyTorch）：
  1. 朴素 N×N 显存爆炸表：N = 1k → 256k（32 头 FP16 单层），24 GB 卡在 N≈19k 处直接 OOM，分块版仅 67 MB
  2. Online Softmax 微观手算追踪（6 个数分 3 块）：亲眼看「遇到更大值时用 exp(m_old - m_new) 缩放旧累计量」
  3. 手写 35 行 Tiled FlashAttention 前向：全程绝不分配 N×N 矩阵，与朴素 Attention 逐元素对比验证 allclose == True！

运行方式（项目根目录）：
  python tutorial/labs/ch07_mini_flashattention.py
"""

from __future__ import annotations

import math
import torch
import torch.nn.functional as F


# ==============================================================================
# 实验 1：朴素 N×N 显存爆炸 vs FlashAttention O(N) 额外显存（32 头, FP16, 单层）
# ==============================================================================

def exp1_quadratic_explosion() -> None:
    print("=== [实验 1] 单层单请求中间显存占用（32 头, FP16）：朴素 64·N² vs 分块 256·N ===")
    print(f"  {'序列长度 N':>10} | {'朴素 N×N 分数矩阵':>16} | {'分块 O(N) 统计量':>15} | {'差距倍数':>10} | {'24 GB 卡状态':>12}")
    print("  " + "-" * 76)
    for N in [1024, 4096, 16384, 19365, 65536, 262144]:
        naive_b = 32 * N * N * 2          # N×N × 32头 × 2B = 64·N²
        flash_b = 32 * N * 2 * 4          # 每行 m 和 l 两个 FP32 = 256·N

        def fmt(b: float) -> str:
            if b >= 1e12:
                return f"{b / 1e12:6.2f} TB"
            if b >= 1e9:
                return f"{b / 1e9:6.2f} GB"
            return f"{b / 1e6:6.2f} MB"

        status = "装得下" if naive_b < 24e9 else "朴素 OOM!"
        print(f"  {N:10d} | {fmt(naive_b):>16} | {fmt(flash_b):>15} | {naive_b / flash_b:9.0f}× | {status:>12}")
    print("  结论：N ≈ 19k 时朴素实现单层就把 24 GB 显存吃光；分块实现到 256k 仍只占 67 MB（但 FLOPs 仍是平方级！）。\n")


# ==============================================================================
# 实验 2：Online Softmax 微观追踪（6 个数分 3 块，亲手核对缩放因子）
# ==============================================================================

def exp2_online_softmax_trace() -> None:
    print("=== [实验 2] Online Softmax 微观追踪：输入 x = [1.0, 2.0 | 4.0, 0.5 | 3.0, 1.0]（分 3 块） ===")
    chunks = [
        torch.tensor([1.0, 2.0]),
        torch.tensor([4.0, 0.5]),
        torch.tensor([3.0, 1.0]),
    ]
    full = torch.cat(chunks)
    m_ref = full.max().item()
    d_ref = torch.exp(full - m_ref).sum().item()

    m = float("-inf")
    d = 0.0
    for idx, blk in enumerate(chunks, 1):
        m_blk = blk.max().item()
        m_new = max(m, m_blk)
        scale = math.exp(m - m_new) if m > float("-inf") else 0.0
        d_blk = torch.exp(blk - m_new).sum().item()
        d_new = d * scale + d_blk
        print(
            f"  块 {idx} {blk.tolist()}: m_old={m if m > -1e9 else '-inf':>5} -> m_new={m_new:.1f} "
            f"| 缩放旧累计量 ×exp({m - m_new if m > -1e9 else 0:.1f})={scale:.4f} -> d={d_new:.5f}"
        )
        m, d = m_new, d_new

    print(f"  最终结果对比: Online (m={m:.1f}, d={d:.6f}) vs 常规整行 (m={m_ref:.1f}, d={d_ref:.6f}) "
          f"| 误差={abs(d - d_ref):.2e}\n")


# ==============================================================================
# 实验 3：手写 35 行 Tiled FlashAttention —— 零 N×N 分配 + allclose 精确等价证明
# ==============================================================================

@torch.no_grad()
def naive_attention(Q: torch.Tensor, K: torch.Tensor, V: torch.Tensor, causal: bool = True) -> torch.Tensor:
    """朴素注意力：必须完整造出 [N, N] 的 S 和 P 矩阵落入 HBM。"""
    N, d = Q.shape
    S = (Q @ K.T) / math.sqrt(d)          # 罪魁祸首：完整 [N, N] 分数矩阵！
    if causal:
        mask = torch.triu(torch.ones(N, N, dtype=torch.bool, device=Q.device), diagonal=1)
        S = S.masked_fill(mask, float("-inf"))
    P = F.softmax(S, dim=-1)              # 又一个完整 [N, N] 矩阵！
    return P @ V


@torch.no_grad()
def flash_attention_tiled(
    Q: torch.Tensor,
    K: torch.Tensor,
    V: torch.Tensor,
    block_q: int = 32,
    block_k: int = 32,
    causal: bool = True,
) -> tuple[torch.Tensor, int]:
    """
    教学版 FlashAttention 前向（对应论文 Algorithm 1 / FA2 外层切 Q 内层切 KV）：
    全程只在「模拟片上 SRAM」里出现 [block_q, block_k] 的小块，绝不造出 [N, N] 大方阵！
    """
    N, d = Q.shape
    scale = 1.0 / math.sqrt(d)
    O = torch.zeros_like(Q)               # 输出 [N, d]
    peak_tile_elems = 0

    # 外层循环：每次只把一块 Q_i [Bq, d] 搬进片上 SRAM（FA2 做法，输出只写一次 HBM）
    for i0 in range(0, N, block_q):
        i1 = min(i0 + block_q, N)
        Qi = Q[i0:i1]                     # [Bq, d]
        Bq = i1 - i0

        Oi = torch.zeros(Bq, d, dtype=Q.dtype, device=Q.device)
        mi = torch.full((Bq, 1), float("-inf"), dtype=Q.dtype, device=Q.device)
        li = torch.zeros((Bq, 1), dtype=Q.dtype, device=Q.device)

        # 内层循环：流式扫描 K_j, V_j 小块，边走边修正（因果掩码下 j0 >= i1 的未来块直接跳过！）
        j_end = i1 if causal else N
        for j0 in range(0, j_end, block_k):
            j1 = min(j0 + block_k, N)
            Kj, Vj = K[j0:j1], V[j0:j1]   # [Bk, d]

            Sij = (Qi @ Kj.T) * scale     # 仅 [Bq, Bk] 小块，留在 SRAM！
            peak_tile_elems = max(peak_tile_elems, Sij.numel())

            if causal and j1 > i0:
                q_pos = torch.arange(i0, i1, device=Q.device)[:, None]
                k_pos = torch.arange(j0, j1, device=Q.device)[None, :]
                Sij = Sij.masked_fill(k_pos > q_pos, float("-inf"))

            # ★ Online Softmax 递推核心（4 行把整行耦合彻底拆开）
            m_ij = torch.maximum(mi, Sij.max(dim=-1, keepdim=True).values)
            alpha = torch.exp(mi - m_ij)          # 修正旧累计量的缩放因子
            Pij = torch.exp(Sij - m_ij)           # 当前小块未归一化权重
            li = li * alpha + Pij.sum(dim=-1, keepdim=True)
            Oi = Oi * alpha + (Pij @ Vj)          # 旧输出按同比例缩小，加上本块贡献
            mi = m_ij

        O[i0:i1] = Oi / li                # 扫完所有 K/V 块，最后只除一次 li 写回 HBM!
    return O, peak_tile_elems


def exp3_flash_equivalence() -> None:
    print("=== [实验 3] 手写 35 行分块 FlashAttention vs 朴素 Attention 精确等价证明 ===")
    torch.manual_seed(42)
    N, d, Bq, Bk = 256, 64, 32, 32
    Q = torch.randn(N, d)
    K = torch.randn(N, d)
    V = torch.randn(N, d)

    for causal in (False, True):
        out_ref = naive_attention(Q, K, V, causal=causal)
        out_flash, peak_tile = flash_attention_tiled(Q, K, V, block_q=Bq, block_k=Bk, causal=causal)
        max_diff = (out_ref - out_flash).abs().max().item()
        ok = torch.allclose(out_ref, out_flash, atol=1e-5)
        mode = "因果掩码 (Causal)" if causal else "全注意力 (Full)  "
        print(
            f"  {mode} | max|Δout| = {max_diff:.2e} | allclose = {ok} "
            f"| 峰值分数块 = {peak_tile:,} 元素 vs 朴素 {N*N:,} 元素（缩小 {N*N // peak_tile}×！）"
        )
    print("  结论：FlashAttention 不是近似算法——它是用递推缩放实现的数学恒等变形（Exact Attention）。\n")


def main() -> None:
    exp1_quadratic_explosion()
    exp2_online_softmax_trace()
    exp3_flash_equivalence()


if __name__ == "__main__":
    main()
