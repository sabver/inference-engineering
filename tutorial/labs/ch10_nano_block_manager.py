"""
第 10 章配套实验（Nano-vLLM 拆解）：手写与验证 PagedAttention BlockManager + Prefix Caching

对应上游 Nano-vLLM 核心文件：
  - nanovllm/engine/block_manager.py  (Block, BlockManager)
  - nanovllm/engine/sequence.py       (Sequence)
  - nanovllm/engine/model_runner.py   (slot_mapping / block_tables 构造)

特点：
  1. 调度与页表核心 100% 纯 CPU Python 逻辑，零额外依赖，笔记本 1 秒跑通；
  2. 若本机装有 PyTorch，还会额外运行「实验 3」：把非连续物理块里的 KV 做 PagedAttention，
     并与连续张量 Attention 逐元素对比，证明 max|Δout| < 1e-6 (torch.allclose == True)。

运行方式（项目根目录）：
  python tutorial/labs/ch10_nano_block_manager.py
  python tutorial/labs/ch10_nano_block_manager.py --block-size 32
"""

from __future__ import annotations

import argparse
from collections import deque
import hashlib
import math
import random
import struct
from typing import Dict, List, Optional, Tuple


# ==============================================================================
# 1. Nano-vLLM 风格的 Sequence 与 Block 元数据（纯 CPU，不碰 GPU Tensor）
# ==============================================================================

class Sequence:
    """精简版 nanovllm/engine/sequence.py：记录单条请求的 token 列表与页表。"""

    def __init__(self, seq_id: int, token_ids: List[int], block_size: int = 16):
        self.seq_id = seq_id
        self.block_size = block_size
        self.token_ids: List[int] = list(token_ids)
        self.num_prompt_tokens: int = len(token_ids)
        self.num_cached_tokens: int = 0       # 命中前缀缓存、可跳过 Prefill 的 token 数
        self.block_table: List[int] = []      # 逻辑块下标 i -> 物理块编号 block_id

    def __len__(self) -> int:
        return len(self.token_ids)

    @property
    def num_blocks(self) -> int:
        return (len(self.token_ids) + self.block_size - 1) // self.block_size

    @property
    def last_block_num_tokens(self) -> int:
        return len(self.token_ids) - (self.num_blocks - 1) * self.block_size

    def block(self, i: int) -> List[int]:
        assert 0 <= i < self.num_blocks
        return self.token_ids[i * self.block_size : (i + 1) * self.block_size]

    def append_token(self, token_id: int) -> None:
        self.token_ids.append(token_id)


class Block:
    """精简版 nanovllm/engine/block_manager.py 中的 Block。"""

    def __init__(self, block_id: int):
        self.block_id: int = block_id
        self.ref_count: int = 0
        self.hash: int = -1                   # -1 表示尚未填满或未入缓存表
        self.token_ids: List[int] = []

    def update(self, h: int, token_ids: List[int]) -> None:
        self.hash = h
        self.token_ids = list(token_ids)

    def reset(self) -> None:
        self.ref_count = 1
        self.hash = -1
        self.token_ids = []


class BlockManager:
    """
    忠实复现 Nano-vLLM 的 nanovllm/engine/block_manager.py 核心逻辑（~100 行）：
      - 物理块池 blocks[0..num_blocks-1]
      - free_block_ids（deque，O(1) 弹出/归还；归还时保留 hash 供热复活，需要时惰性驱逐）
      - used_block_ids（set，当前 ref_count >= 1 的活跃块）
      - hash_to_block_id（dict，链式前缀哈希 -> physical block_id）
    """

    def __init__(self, num_blocks: int, block_size: int, enable_prefix_caching: bool = True):
        self.block_size = block_size
        self.enable_prefix_caching = enable_prefix_caching
        self.blocks: List[Block] = [Block(i) for i in range(num_blocks)]
        self.hash_to_block_id: Dict[int, int] = {}
        self.free_block_ids: deque[int] = deque(range(num_blocks))
        self.used_block_ids: set[int] = set()

    @classmethod
    def compute_hash(cls, token_ids: List[int], prefix: int = -1) -> int:
        """
        链式哈希：把上一块的哈希 prefix 与当前块 token_ids 一起喂给哈希函数。
        （Nano-vLLM 用 xxhash.xxh64 追求极致速度；这里用标准库 blake2b(8B) 保持零依赖。）
        """
        h = hashlib.blake2b(digest_size=8)
        if prefix != -1:
            h.update(struct.pack("<Q", prefix))
        h.update(struct.pack(f"<{len(token_ids)}I", *token_ids))
        return int.from_bytes(h.digest(), "little")

    def _allocate_block(self, block_id: int) -> Block:
        block = self.blocks[block_id]
        assert block.ref_count == 0
        # 若该空闲块之前挂着旧前缀哈希，现在被新请求征用（惰性驱逐），顺手清掉旧映射
        if block.hash != -1 and self.hash_to_block_id.get(block.hash) == block_id:
            del self.hash_to_block_id[block.hash]
        block.reset()
        self.free_block_ids.remove(block_id)
        self.used_block_ids.add(block_id)
        return block

    def _deallocate_block(self, block_id: int) -> None:
        assert self.blocks[block_id].ref_count == 0
        self.used_block_ids.remove(block_id)
        # 关键：放回 free_block_ids 时 *不清空* block.hash 与 hash_to_block_id！
        # 这样既不锁死显存并发上限，又允许后续同前缀请求把块「热复活」。
        self.free_block_ids.append(block_id)

    def can_allocate(self, seq: Sequence) -> bool:
        return len(self.free_block_ids) >= seq.num_blocks

    def allocate(self, seq: Sequence) -> None:
        assert not seq.block_table
        h = -1
        cache_miss = False
        for i in range(seq.num_blocks):
            token_ids = seq.block(i)
            # 只有「满块」才计算链式哈希；最后一块未满时不参与前缀缓存
            if self.enable_prefix_caching and len(token_ids) == self.block_size:
                h = self.compute_hash(token_ids, h)
            else:
                h = -1

            block_id = self.hash_to_block_id.get(h, -1) if (h != -1 and not cache_miss) else -1
            # 校验 token_ids 逐项一致，防止极低概率的 64-bit 哈希碰撞
            if block_id == -1 or self.blocks[block_id].token_ids != token_ids:
                cache_miss = True

            if cache_miss:
                block_id = self.free_block_ids[0]
                block = self._allocate_block(block_id)
            else:
                seq.num_cached_tokens += self.block_size
                if block_id in self.used_block_ids:
                    # 场景 A：别的活跃请求正在用它，直接共享物理块
                    block = self.blocks[block_id]
                    block.ref_count += 1
                else:
                    # 场景 B：块已归还到 free 池但还没被覆盖 -> 热复活！
                    block = self._allocate_block(block_id)
                    block.update(h, token_ids)
                    self.hash_to_block_id[h] = block_id

            if h != -1 and cache_miss:
                block.update(h, token_ids)
                self.hash_to_block_id[h] = block_id
            seq.block_table.append(block_id)

    def deallocate(self, seq: Sequence) -> None:
        for block_id in reversed(seq.block_table):
            block = self.blocks[block_id]
            block.ref_count -= 1
            if block.ref_count == 0:
                self._deallocate_block(block_id)
        seq.num_cached_tokens = 0
        seq.block_table.clear()

    def can_append(self, seq: Sequence) -> bool:
        return len(self.free_block_ids) >= (1 if len(seq) % self.block_size == 1 else 0)

    def may_append(self, seq: Sequence) -> None:
        """Decode 每生成一个新 token 后调用：跨块时新领一块，填满时封存哈希。"""
        block_table = seq.block_table
        last_block = self.blocks[block_table[-1]]
        if len(seq) % self.block_size == 1:
            # 刚好跨进新块（说明前一块在上一轮已经填满）
            block_id = self.free_block_ids[0]
            self._allocate_block(block_id)
            block_table.append(block_id)
        elif len(seq) % self.block_size == 0:
            # 当前块刚刚填满，变得不可变 -> 可以加入前缀缓存表
            if self.enable_prefix_caching:
                token_ids = seq.block(seq.num_blocks - 1)
                prefix = self.blocks[block_table[-2]].hash if len(block_table) > 1 else -1
                if len(block_table) == 1 or prefix != -1:
                    h = self.compute_hash(token_ids, prefix)
                    last_block.update(h, token_ids)
                    self.hash_to_block_id[h] = last_block.block_id


def build_prefill_slot_mapping(seq: Sequence) -> List[int]:
    """
    对应 nanovllm/engine/model_runner.py 的 prepare_prefill：
    只为「未命中缓存的后缀 token」计算物理 slot = block_id * block_size + offset。
    """
    slots: List[int] = []
    start_block = seq.num_cached_tokens // seq.block_size
    for i in range(start_block, seq.num_blocks):
        block_id = seq.block_table[i]
        start = block_id * seq.block_size
        end = start + (seq.block_size if i < seq.num_blocks - 1 else seq.last_block_num_tokens)
        slots.extend(range(start, end))
    return slots


# ==============================================================================
# 实验 1：为什么按 max_model_len 连续预留会撞墙？（v0 连续 vs v1 分页）
# ==============================================================================

def exp1_static_vs_paged(block_size: int = 16) -> None:
    print("=== [实验 1] 同一块 KV 显存池（8,192 token 容量）：v0 连续预留 vs v1 分页管理 ===")
    kv_pool_tokens = 8192
    max_model_len = 2048
    # 模拟 20 条真实长短不一的请求（多数短对话 160~480，少数中等，1 条长文档 1560）
    rng = random.Random(42)
    req_lengths = [380, 1560, 190, 260, 410, 320, 780, 215, 510, 290,
                   185, 640, 340, 230, 450, 920, 275, 310, 195, 420]
    assert len(req_lengths) == 20
    _ = rng

    # v0：按 max_model_len 静态连续预留
    v0_admitted = kv_pool_tokens // max_model_len
    v0_used_tokens = sum(req_lengths[:v0_admitted])
    v0_reserved_tokens = v0_admitted * max_model_len
    v0_waste_pct = (1.0 - v0_used_tokens / v0_reserved_tokens) * 100.0

    # v1：Nano-vLLM BlockManager 分页按需分配（先不开前缀缓存）
    num_blocks = kv_pool_tokens // block_size
    bm = BlockManager(num_blocks=num_blocks, block_size=block_size, enable_prefix_caching=False)
    admitted_seqs: List[Sequence] = []
    for idx, length in enumerate(req_lengths):
        seq = Sequence(idx, list(range(1000 * idx, 1000 * idx + length)), block_size=block_size)
        if bm.can_allocate(seq):
            bm.allocate(seq)
            admitted_seqs.append(seq)
        else:
            break

    v1_admitted = len(admitted_seqs)
    v1_used_tokens = sum(len(s) for s in admitted_seqs)
    v1_alloc_tokens = len(bm.used_block_ids) * block_size
    v1_waste_pct = (1.0 - v1_used_tokens / v1_alloc_tokens) * 100.0

    print(f"  显存池容量: {kv_pool_tokens} tokens ({num_blocks} blocks × block_size={block_size}), max_model_len={max_model_len}")
    print(f"  v0 静态连续预留: 最多接纳 {v0_admitted:2d} 条并发 | 实际有效 {v0_used_tokens:4d}/{v0_reserved_tokens} tokens | 空间浪费 {v0_waste_pct:5.1f}%")
    print(f"  v1 Paged 分块  : 最多接纳 {v1_admitted:2d} 条并发 | 实际有效 {v1_used_tokens:4d}/{v1_alloc_tokens} tokens | 块内碎片 {v1_waste_pct:5.1f}%")
    print(f"  并发提升倍数   : {v1_admitted / v0_admitted:.2f}×（每条请求最多只浪费 < 1 个块 = <{block_size} tokens）\n")


# ==============================================================================
# 实验 2：微观单步追踪 Nano-vLLM BlockManager（8 块显存池，block_size=4）
# ==============================================================================

def _fmt_pool(bm: BlockManager) -> str:
    parts = []
    for b in bm.blocks:
        if b.ref_count > 0:
            tag = f"#{b.block_id}(ref={b.ref_count}{',H' if b.hash != -1 else ''})"
        elif b.hash != -1:
            tag = f"#{b.block_id}(free,warm)"
        else:
            tag = f"#{b.block_id}(empty)"
        parts.append(tag)
    return " ".join(parts)


def exp2_micro_trace() -> None:
    print("=== [实验 2] 微观单步追踪：8 块显存池 (block_size=4) 上的共享、跨块、热复活与时间戳雪崩 ===")
    bm = BlockManager(num_blocks=8, block_size=4, enable_prefix_caching=True)
    sys_prompt = [10, 20, 30, 40, 50, 60, 70, 80]  # 2 个完整块

    # Step A: Req A 到达
    seq_a = Sequence(1, sys_prompt + [90, 91], block_size=4)
    bm.allocate(seq_a)
    print(f"  Step A · Req A 到达 (len=10): block_table={seq_a.block_table}, cached={seq_a.num_cached_tokens}/10")
    print(f"           slot_mapping(需算Prefill)={build_prefill_slot_mapping(seq_a)}")
    print(f"           池状态: {_fmt_pool(bm)}")

    # Step B: Req B 到达（共享同 8-token 系统提示词）
    seq_b = Sequence(2, sys_prompt + [99, 88], block_size=4)
    bm.allocate(seq_b)
    print(f"  Step B · Req B 到达 (同前缀): block_table={seq_b.block_table}, cached={seq_b.num_cached_tokens}/10")
    print(f"           slot_mapping(只需算后缀 2 token!)={build_prefill_slot_mapping(seq_b)}")
    print(f"           池状态: {_fmt_pool(bm)}")

    # Step C: Req A Decode 3 步（填满 #2 并跨进新块 #4）
    for tok in [92, 93, 94]:
        seq_a.append_token(tok)
        bm.may_append(seq_a)
    print(f"  Step C · Req A 生成 3 token (len=13): block_table={seq_a.block_table}（#2 满后封存哈希，跨块领 #4）")
    print(f"           池状态: {_fmt_pool(bm)}")

    # Step D: Req A 和 Req B 相继结束
    bm.deallocate(seq_a)
    bm.deallocate(seq_b)
    print(f"  Step D · A & B 释放后: free_block_ids={list(bm.free_block_ids)}（注意 #0,#1 仍保留 warm 哈希！）")
    print(f"           池状态: {_fmt_pool(bm)}")

    # Step E: Req C 到达 -> 从空闲池「热复活」#0, #1
    seq_c = Sequence(3, sys_prompt + [77, 66], block_size=4)
    bm.allocate(seq_c)
    print(f"  Step E · Req C 到达 (同前缀): block_table={seq_c.block_table}, cached={seq_c.num_cached_tokens}/10  <- 从空闲池热复活!")
    print(f"           池状态: {_fmt_pool(bm)}")

    # Step F: Req D 在第 0 位插入时间戳 token=999 -> 链式哈希全线崩溃
    bad_prompt = [999, 20, 30, 40, 50, 60, 70, 80, 77, 66]
    seq_d = Sequence(4, bad_prompt, block_size=4)
    bm.allocate(seq_d)
    print(f"  Step F · Req D 开头插时间戳 [999,...]: block_table={seq_d.block_table}, cached={seq_d.num_cached_tokens}/10 <- 第 2 块完全相同也 0 命中!\n")


# ==============================================================================
# 实验 3：GPU 交接验证 —— 非连续物理块 PagedAttention vs 连续 Attention 数值等价
# ==============================================================================

def exp3_paged_attention_equivalence() -> None:
    print("=== [实验 3] 数值红线验证：非连续物理块 KV 池 Attention vs 连续 KV Attention ===")
    try:
        import torch
        import torch.nn.functional as F
    except ImportError:
        print("  (未检测到 PyTorch，跳过张量数值等价验证；安装 torch 后可自动运行)\n")
        return

    torch.manual_seed(0)
    num_blocks, block_size, n_heads, head_dim = 12, 4, 4, 32
    bm = BlockManager(num_blocks=num_blocks, block_size=block_size, enable_prefix_caching=True)

    # 先让别的请求占掉几个块再打散顺序，强迫目标请求拿到非连续物理块（例如 [2, 5, 7]）
    decoy1 = Sequence(101, [1, 2, 3, 4], block_size=block_size)
    decoy2 = Sequence(102, [5, 6, 7, 8], block_size=block_size)
    bm.allocate(decoy1)
    bm.allocate(decoy2)

    # 连续 KV 池按 Nano-vLLM 布局：[num_blocks, block_size, n_heads, head_dim]
    k_cache = torch.zeros(num_blocks, block_size, n_heads, head_dim)
    v_cache = torch.zeros(num_blocks, block_size, n_heads, head_dim)

    # 目标请求分两次增长，中间夹杂 decoy3，制造物理块不连续
    target = Sequence(200, [10, 11, 12, 13, 14, 15, 16, 17], block_size=block_size)
    bm.allocate(target)                       # 拿到物理块 [2, 3]
    decoy3 = Sequence(103, [21, 22, 23, 24], block_size=block_size)
    bm.allocate(decoy3)                       # 占走物理块 [4]
    for tok in [18, 19, 20]:                  # 跨进物理块 [5]
        target.append_token(tok)
        bm.may_append(target)

    T = len(target)                           # T = 11 tokens，分布在物理块 [2, 3, 5]
    assert target.block_table == [2, 3, 5], f"unexpected table: {target.block_table}"

    # 生成整段连续的 Q, K, V（假设此时正在做第 T 步 Decode，只需最后 1 个 Q）
    q_last = torch.randn(1, n_heads, 1, head_dim)
    k_contig = torch.randn(T, n_heads, head_dim)
    v_contig = torch.randn(T, n_heads, head_dim)

    # 1) 写入物理块池（模拟 Nano-vLLM Triton store_kvcache 按 slot_mapping 散列写入）
    slots = build_prefill_slot_mapping(target)
    assert len(slots) == T
    flat_k = k_cache.view(-1, n_heads, head_dim)
    flat_v = v_cache.view(-1, n_heads, head_dim)
    for pos, slot in enumerate(slots):
        flat_k[slot] = k_contig[pos]
        flat_v[slot] = v_contig[pos]

    # 2) 参考输出：连续 KV 直接做标准 Scaled Dot-Product Attention
    k_ref = k_contig.transpose(0, 1).unsqueeze(0)   # (1, H, T, D)
    v_ref = v_contig.transpose(0, 1).unsqueeze(0)
    out_ref = F.scaled_dot_product_attention(q_last, k_ref, v_ref)

    # 3) 分页输出：只凭 target.block_table = [2, 3, 5] 从 k_cache/v_cache 按块收集并算 Attention
    k_blocks = [k_cache[bid] for bid in target.block_table]
    v_blocks = [v_cache[bid] for bid in target.block_table]
    k_paged = torch.cat(k_blocks, dim=0)[:T].transpose(0, 1).unsqueeze(0)
    v_paged = torch.cat(v_blocks, dim=0)[:T].transpose(0, 1).unsqueeze(0)
    out_paged = F.scaled_dot_product_attention(q_last, k_paged, v_paged)

    max_diff = (out_ref - out_paged).abs().max().item()
    ok = torch.allclose(out_ref, out_paged, atol=1e-6)
    print(f"  目标请求长度 T={T}, 物理块表 block_table={target.block_table}（刻意被 #4 打断，物理不连续）")
    print(f"  slot_mapping = {slots}")
    print(f"  PagedAttention vs Contiguous Attention: max|Δout| = {max_diff:.2e} | allclose = {ok}\n")


# ==============================================================================
# 实验 4：20 并发共享 800-token 系统提示词（对应 Ch10 算账：v0 vs v1 vs v2 vs 时间戳破坏）
# ==============================================================================

def exp4_prefix_caching_scoreboard(block_size: int = 16) -> None:
    print(f"=== [实验 4] 20 条并发请求（共享 800-token 系统提示词 + 200-token 各自提问，block_size={block_size}）===")
    n_reqs = 20
    sys_len = 800
    q_len = 200
    max_model_len = 2048
    mb_per_token = 0.125  # 第 3 章 GQA 模型单价：0.125 MB/token

    sys_tokens = list(range(10_000, 10_000 + sys_len))
    prompts_shared = [sys_tokens + list(range(50_000 + i * 1000, 50_000 + i * 1000 + q_len)) for i in range(n_reqs)]
    # 破坏组：仅把第 0 个 token 换成每条请求不同的时间戳 ID
    prompts_ts = [[90_000 + i] + sys_tokens[1:] + list(range(50_000 + i * 1000, 50_000 + i * 1000 + q_len)) for i in range(n_reqs)]

    def run_mode(prompts: List[List[int]], enable_pc: bool) -> Tuple[int, int, int]:
        bm = BlockManager(num_blocks=4000, block_size=block_size, enable_prefix_caching=enable_pc)
        total_prompt = 0
        total_cached = 0
        for idx, toks in enumerate(prompts):
            s = Sequence(idx, toks, block_size=block_size)
            bm.allocate(s)
            total_prompt += len(toks)
            total_cached += s.num_cached_tokens
        return len(bm.used_block_ids), total_cached, total_prompt

    v0_tokens = n_reqs * max_model_len
    v0_mb = v0_tokens * mb_per_token

    v1_blocks, v1_cached, total_toks = run_mode(prompts_shared, enable_pc=False)
    v1_mb = v1_blocks * block_size * mb_per_token

    v2_blocks, v2_cached, _ = run_mode(prompts_shared, enable_pc=True)
    v2_mb = v2_blocks * block_size * mb_per_token

    ts_blocks, ts_cached, _ = run_mode(prompts_ts, enable_pc=True)
    ts_mb = ts_blocks * block_size * mb_per_token

    print(f"  v0 连续预留 (max_len=2048)   : 占显存 {v0_mb:7.1f} MB | Prefill 需算 {total_toks:5d} tok | 前缀命中   0.0%")
    print(f"  v1 仅 PagedAttention         : 占显存 {v1_mb:7.1f} MB | Prefill 需算 {total_toks - v1_cached:5d} tok | 前缀命中   0.0%")
    print(f"  v2 Paged + Prefix Caching    : 占显存 {v2_mb:7.1f} MB | Prefill 需算 {total_toks - v2_cached:5d} tok | 前缀命中 {v2_cached / total_toks * 100:5.1f}%  (省显存 {v1_mb - v2_mb:.0f} MB!)")
    print(f"  v2 破坏组 (开头混入 1 个时间戳): 占显存 {ts_mb:7.1f} MB | Prefill 需算 {total_toks - ts_cached:5d} tok | 前缀命中 {ts_cached / total_toks * 100:5.1f}%  (收益归零!)")


def main() -> None:
    parser = argparse.ArgumentParser(description="Ch10 Nano-vLLM BlockManager CPU Lab")
    parser.add_argument("--block-size", type=int, default=16, help="KV 物理块大小（默认 16，Nano-vLLM 默认 256）")
    args = parser.parse_args()

    exp1_static_vs_paged(block_size=args.block_size)
    exp2_micro_trace()
    exp3_paged_attention_equivalence()
    exp4_prefix_caching_scoreboard(block_size=args.block_size)


if __name__ == "__main__":
    main()
