"""
Ch09 Lab: 拆解 Nano-vLLM `scheduler.py` —— 静态批撞墙、连续批处理、Chunked Prefill 搭车与 KV 抢占
运行方式（纯 CPU，不到 1 秒完成）：
    python tutorial/labs/ch09_nano_scheduler.py

本脚本浓缩还原 GeeeekExplorer/nano-vllm `nanovllm/engine/scheduler.py` 核心逻辑，并对比现代调度五步演化：
  1. 实验 1：9 条短请求 (50 tok) + 1 条长请求 (2000 tok) —— 静态批 87.8% 槽位空转 vs Nano-vLLM 连续批短请求提速 40×
  2. 实验 2：Prefill 停顿 vs Sarathi-Serve 分块预填充（B=256, D=32, P=4000）—— 消除生成停顿并画出 TTFT / ITL 权衡
  3. 实验 3：实时运行 NanoScheduler + BlockManager，亲眼看 KV 显存吃紧时 `preempt()` 把队尾请求踢回 waiting 的全过程
  4. 实验 4：Ragged Tensor + CSR (`cu_seqlens`) 混批打包 —— 对比矩形零填充 96.5% 浪费 vs 1D 紧凑打包 0% 浪费
  5. 实验 5：Overlap Scheduling（重叠调度）离散事件仿真 —— 亲眼看 GPU 空转气泡归零、ITL 降 28%，以及新请求多等 1 个 in-flight step 的 TTFT 代价
"""

from collections import deque
from dataclasses import dataclass, field
import math


# ==============================================================================
# 核心拆解：Nano-vLLM Scheduler（对齐 nanovllm/engine/scheduler.py 核心约 70 行）
# ==============================================================================

@dataclass
class Sequence:
    seq_id: int
    prompt_len: int
    max_new_tokens: int
    num_tokens: int = 0
    prefilled: int = 0
    block_table: list[int] = field(default_factory=list)
    status: str = "WAITING"  # WAITING / RUNNING / FINISHED
    finish_step: int = -1
    first_token_step: int = -1
    preempt_count: int = 0

    def __post_init__(self):
        self.num_tokens = self.prompt_len

    @property
    def remaining_prefill(self) -> int:
        return self.prompt_len - self.prefilled

    @property
    def num_completion_tokens(self) -> int:
        return self.num_tokens - self.prompt_len

    def is_finished(self) -> bool:
        return self.num_completion_tokens >= self.max_new_tokens


class MiniBlockManager:
    """精简版物理块管理器（与 Ch10 block_manager.py 同口径，服务于本实验的抢占追踪）。"""
    def __init__(self, num_blocks: int, block_size: int = 16):
        self.block_size = block_size
        self.free_blocks: deque[int] = deque(range(num_blocks))

    def blocks_needed(self, num_tokens: int) -> int:
        return math.ceil(num_tokens / self.block_size)

    def can_allocate(self, seq: Sequence) -> bool:
        return len(self.free_blocks) >= self.blocks_needed(seq.num_tokens)

    def allocate(self, seq: Sequence):
        need = self.blocks_needed(seq.num_tokens)
        for _ in range(need):
            seq.block_table.append(self.free_blocks.popleft())

    def can_append(self, seq: Sequence) -> bool:
        # 只有跨越新块边界（num_tokens % block_size == 1）时才需要再要 1 块
        need_new = (seq.num_tokens % self.block_size == 1)
        return (not need_new) or (len(self.free_blocks) >= 1)

    def may_append(self, seq: Sequence):
        if seq.num_tokens % self.block_size == 1:
            seq.block_table.append(self.free_blocks.popleft())

    def deallocate(self, seq: Sequence):
        for bid in reversed(seq.block_table):
            self.free_blocks.append(bid)
        seq.block_table.clear()


class NanoScheduler:
    """
    真实还原 Nano-vLLM `scheduler.py` 调度策略：
      - 阶段 1 (Prefill 优先)：若 waiting 非空且未超 max_num_seqs / max_num_batched_tokens 且有空块，则拉进 running
      - 阶段 2 (Decode + 抢占)：逐条检查 running 是否能追加 1 个 token 的 KV；若空块不足，调用 preempt() 踢掉队尾最新请求！
    """
    def __init__(self, max_num_seqs: int, max_num_batched_tokens: int, num_blocks: int, block_size: int = 16):
        self.max_num_seqs = max_num_seqs
        self.max_num_batched_tokens = max_num_batched_tokens
        self.block_manager = MiniBlockManager(num_blocks, block_size)
        self.waiting: deque[Sequence] = deque()
        self.running: deque[Sequence] = deque()

    def add(self, seq: Sequence):
        self.waiting.append(seq)

    def preempt(self, seq: Sequence):
        seq.status = "WAITING"
        seq.prefilled = 0
        seq.preempt_count += 1
        self.block_manager.deallocate(seq)
        self.waiting.appendleft(seq)

    def schedule(self) -> tuple[list[Sequence], bool]:
        # 1. Prefill 优先（原版 Nano-vLLM 不混批：一旦本步有 prefill，直接返回 prefill 批）
        scheduled: list[Sequence] = []
        num_seqs = 0
        num_batched_tokens = 0
        while self.waiting and num_seqs < self.max_num_seqs:
            seq = self.waiting[0]
            if (num_batched_tokens + seq.num_tokens > self.max_num_batched_tokens
                    or not self.block_manager.can_allocate(seq)):
                break
            num_seqs += 1
            self.block_manager.allocate(seq)
            num_batched_tokens += seq.num_tokens
            seq.status = "RUNNING"
            seq.prefilled = seq.prompt_len
            self.waiting.popleft()
            self.running.append(seq)
            scheduled.append(seq)
        if scheduled:
            return scheduled, True

        # 2. Decode（若显存块不足，先 preempt 踢掉 running 队尾，腾出物理块给老请求活下去）
        while self.running and num_seqs < self.max_num_seqs:
            seq = self.running.popleft()
            while not self.block_manager.can_append(seq):
                if self.running:
                    self.preempt(self.running.pop())
                else:
                    self.preempt(seq)
                    break
            else:
                num_seqs += 1
                self.block_manager.may_append(seq)
                scheduled.append(seq)
        assert scheduled, "Scheduler deadlocked: single seq exceeds total KV pool"
        self.running.extendleft(reversed(scheduled))
        return scheduled, False

    def postprocess(self, seqs: list[Sequence], step_idx: int):
        for seq in seqs:
            if seq.first_token_step < 0:
                seq.first_token_step = step_idx
            seq.num_tokens += 1
            if seq.is_finished():
                seq.status = "FINISHED"
                seq.finish_step = step_idx
                self.block_manager.deallocate(seq)
                self.running.remove(seq)


# ==============================================================================
# 实验 1：9 短 (50 tok) + 1 长 (2000 tok) —— 静态批 vs 连续批处理
# ==============================================================================

def exp1_static_vs_continuous():
    print("=== [实验 1] 9 条短请求 (50 tok) + 1 条长请求 (2000 tok)：静态批 vs 连续批 ===")
    # 场景 A：仅看最初 10 条请求（对照费曼题 09-2）
    lens_10 = [50] * 9 + [2000]
    static_steps = max(lens_10)
    useful_slots = sum(lens_10)
    total_slots = len(lens_10) * static_steps
    waste_pct = (1.0 - useful_slots / total_slots) * 100

    print(f"  [10 条请求同批对照]")
    print(f"    v0 静态批:   总步数={static_steps:4d} 步 | 9 条短请求完成={static_steps:4d} 步 | 有效槽位={useful_slots}/{total_slots} (浪费 {waste_pct:.1f}%)")
    print(f"    v1 连续批:   总步数={static_steps:4d} 步 | 9 条短请求完成=  50 步 (快 {static_steps/50:.0f}×!) | 空出 9 槽位可立刻接新客")

    # 场景 B：持续来客流（10 个并发槽位，共 40 条请求：36 条 50 tok + 4 条 2000 tok）
    workload = []
    for i in range(40):
        workload.append(2000 if i % 10 == 9 else 50)

    # 模拟静态批（每批 10 条，凑满等全批结束）
    t_static = 0
    short_lat_static = []
    for b in range(0, len(workload), 10):
        batch = workload[b:b + 10]
        dur = max(batch)
        t_static += dur
        for L in batch:
            if L == 50:
                short_lat_static.append(t_static)

    # 模拟按迭代连续批（每步结束立刻踢掉完成的、补进排队的）
    q = deque(workload)
    active = []
    step = 0
    short_lat_cont = []
    while q or active:
        while len(active) < 10 and q:
            L = q.popleft()
            active.append([L, L, step])  # [orig_len, rem, start_step]
        step += 1
        next_active = []
        for orig, rem, st in active:
            rem -= 1
            if rem == 0:
                if orig == 50:
                    short_lat_cont.append(step - st)
            else:
                next_active.append([orig, rem, st])
        active = next_active

    total_toks = sum(workload)
    print(f"\n  [40 条混合客流 (36 短 + 4 长, 10 并发槽位)]")
    print(f"    v0 静态批:   总耗时={t_static:5d} 步 | 有效吞吐={total_toks/t_static:.2f} tok/步 | 短请求平均完成={sum(short_lat_static)/len(short_lat_static):6.1f} 步")
    print(f"    v1 连续批:   总耗时={step:5d} 步 | 有效吞吐={total_toks/step:.2f} tok/步 ({(t_static/step):.2f}×) | 短请求执行时长={sum(short_lat_cont)/len(short_lat_cont):6.1f} 步")
    print()


# ==============================================================================
# 实验 2：Prefill 停顿 vs Sarathi-Serve 分块预填充（B=256/512/1024/不切）
# ==============================================================================

def exp2_chunked_prefill():
    print("=== [实验 2] Prefill 停顿 vs Chunked Prefill 混合批搭车（D=32, P=4000） ===")
    # 参数与 Ch09 正文完全同步：Mistral-7B A100 口径，纯 decode 步时 ~20 ms，每额外 prefill token 增量约 0.085 ms
    D = 32
    P = 4000
    base_decode_ms = 20.0
    prefill_ms_per_tok = 0.085  # 4000 tok 整块 prefill ≈ 340 ms (与论文图 9 同量级)

    print(f"  场景: {D} 条 decode 请求正在平稳运行 (纯 decode ≈ {base_decode_ms:.0f} ms/步)，中途插入 1 条 P={P} token 长提示词")
    print(f"  {'方案 (Token 预算 B)':<24} {'每步搭车 P_c':>12} {'需切几步':>8} {'新请求 TTFT':>12} {'老请求单步峰值 ITL':>18} {'相对纯 decode 抖动':>16}")
    print("  " + "-" * 96)

    # 先算不切（Nano-vLLM 原版 prefill-first，老 decode 被整块打断）
    stall_ms = base_decode_ms + P * prefill_ms_per_tok
    print(f"  {'不切 (Prefill-first)':<24} {P:>12d} {1:>8d} {P*prefill_ms_per_tok:>10.1f} ms {stall_ms:>16.1f} ms {stall_ms/base_decode_ms:>15.2f}× (停顿!)")

    for B in (128, 256, 512, 1024, 2048):
        p_chunk = B - D
        steps_needed = math.ceil(P / p_chunk)
        # 混合批一步耗时：decode 基线 + 本步搭车的 prefill 增量 + 极小注意力重复读开销
        # （小 chunk 时重复读 KV 的轻微惩罚）
        attn_overhead = 0.0 if steps_needed <= 4 else 0.15 * steps_needed
        step_ms = base_decode_ms + p_chunk * prefill_ms_per_tok + attn_overhead / steps_needed
        ttft_ms = steps_needed * step_ms
        print(f"  {'Hybrid Chunked B=' + str(B):<24} {p_chunk:>12d} {steps_needed:>8d} {ttft_ms:>10.1f} ms {step_ms:>16.1f} ms {step_ms/base_decode_ms:>15.2f}×")

    print("  -> 注意 B=256 时每步搭车 224 tok、正好 18 步（和 Ch09 公式 ⌈4000/(256-32)⌉=18 逐位一致），峰值 ITL 从 360 ms 暴降至 ~39 ms！")
    print()


# ==============================================================================
# 实验 3：实时运行 NanoScheduler，直击 KV 块耗尽触发 `preempt()`
# ==============================================================================

def exp3_nano_preemption_trace():
    print("=== [实验 3] Nano-vLLM `scheduler.py` 实跑：直击 KV 物理块耗尽触发 preempt() ===")
    # 物理池仅 10 个块（每块 16 tok = 总容量 160 tok），放进 3 条请求（初始共 3×32=96 tok = 6 块，随着生成很快撞穿 10 块！）
    sched = NanoScheduler(max_num_seqs=4, max_num_batched_tokens=512, num_blocks=10, block_size=16)
    seqs = [
        Sequence(seq_id=0, prompt_len=32, max_new_tokens=36),
        Sequence(seq_id=1, prompt_len=32, max_new_tokens=36),
        Sequence(seq_id=2, prompt_len=32, max_new_tokens=36),
    ]
    for s in seqs:
        sched.add(s)

    step = 0
    preempt_events = 0
    while sched.waiting or sched.running:
        step += 1
        before_preempts = sum(s.preempt_count for s in seqs)
        batch, is_prefill = sched.schedule()
        after_preempts = sum(s.preempt_count for s in seqs)
        sched.postprocess(batch, step)

        if is_prefill or after_preempts > before_preempts or any(s.finish_step == step for s in seqs):
            mode = "PREFILL" if is_prefill else "DECODE "
            ids = [s.seq_id for s in batch]
            free_n = len(sched.block_manager.free_blocks)
            tag = ""
            if after_preempts > before_preempts:
                preempt_events += (after_preempts - before_preempts)
                kicked = [s.seq_id for s in sched.waiting]
                tag = f"  <-- ★ KV 块耗尽！触发 preempt()，队尾 Seq {kicked} 释放块退回 waiting"
            elif any(s.finish_step == step for s in seqs):
                done_ids = [s.seq_id for s in seqs if s.finish_step == step]
                tag = f"  <-- Seq {done_ids} 完成并归还全部物理块（空块={free_n}）"
            print(f"  Step {step:3d} [{mode}] batch={str(ids):<10} running={[s.seq_id for s in sched.running]} waiting={[s.seq_id for s in sched.waiting]} free_blocks={free_n:2d}{tag}")

    print(f"  -> 全程 {step} 步完成全部 3 条请求，无一 OOM！共发生 {preempt_events} 次 preempt() 抢占与重入。\n")


# ==============================================================================
# 实验 4：Ragged Tensor + CSR (cu_seqlens / indptr) 混批紧凑打包
# ==============================================================================

def pack_ragged_csr(seqs_tokens: list[list[int]]) -> tuple[list[int], list[int]]:
    """把变长序列无填充压进一根 1D 向量，并返回 CSR 边界下标 cu_seqlens (indptr)。"""
    packed: list[int] = []
    cu_seqlens = [0]
    for toks in seqs_tokens:
        packed.extend(toks)
        cu_seqlens.append(len(packed))
    return packed, cu_seqlens


def exp4_ragged_csr_packing():
    print("=== [实验 4] Ragged Tensor (CSR) 混批打包：消灭 96.5% 矩形零填充浪费 ===")
    # 场景 A：4 条迷你混批（2 条 decode 1 tok + 2 条 prefill chunk 3 tok / 4 tok）
    mini_batch = [[101], [202], [301, 302, 303], [401, 402, 403, 404]]
    packed, cu = pack_ragged_csr(mini_batch)
    # 校验无损还原
    unpacked = [packed[cu[i]:cu[i + 1]] for i in range(len(mini_batch))]
    assert unpacked == mini_batch, "CSR unpack mismatch!"

    padded_a = len(mini_batch) * max(len(s) for s in mini_batch)
    waste_a = (1.0 - len(packed) / padded_a) * 100
    print(f"  [迷你混批: 2 条 Decode(1) + 2 条 Prefill(3, 4)]")
    print(f"    传统矩形 Padded [4, 4] = {padded_a:2d} 槽位 (零填充浪费 {waste_a:.1f}%)")
    print(f"    Ragged 1D packed       = {packed} (共 {len(packed)} tok, 0.0% 浪费)")
    print(f"    CSR indptr (cu_seqlens)= {cu}  -> 无损还原校验通过 (assert OK)")

    # 场景 B：真实 Sarathi-Serve 混合批（32 条 Decode × 1 tok + 1 条 Prefill chunk × 224 tok = B=256）
    hybrid_lens = [1] * 32 + [224]
    real_toks = sum(hybrid_lens)
    padded_b = len(hybrid_lens) * max(hybrid_lens)
    waste_b = (1.0 - real_toks / padded_b) * 100
    print(f"  [真实 Sarathi 混合批 B=256: 32 条 Decode(1) + 1 条 Prefill(224)]")
    print(f"    传统矩形 Padded [33, 224] = {padded_b:,d} 槽位 | 真实仅 {real_toks} tok -> 浪费 {waste_b:.1f}%!")
    print(f"    Ragged 1D packed          = {real_toks:,d} 槽位 | CSR 仅 34 个整数 -> 浪费 0.0% (FlashInfer/FA 变长核直食)\n")


# ==============================================================================
# 实验 5：Overlap Scheduling（重叠调度）离散事件时间线仿真
# ==============================================================================

def exp5_overlap_scheduling():
    print("=== [实验 5] Overlap Scheduling（重叠调度）：消除 CPU 气泡，以及 TTFT 的 +1 步代价 ===")
    # 参数贴近快 GPU 场景（FlashInfer + CUDA Graphs 后：单步 GPU 4.6 ms，CPU 调度+准备 1.8 ms）
    cpu_ms = 1.8
    gpu_ms = 4.6
    n_steps = 100
    n_probe = 1000  # 均匀采样 1000 个新请求到达时刻，测严格期望 TTFT

    # 1. 无重叠（串行：每步先 CPU 调度 1.8ms，再 GPU 执行 4.6ms -> 周期 6.4ms）
    no_ov_period = cpu_ms + gpu_ms
    no_ov_gpu_util = gpu_ms / no_ov_period * 100
    no_ov_tps = 1000.0 / no_ov_period
    # 在周期 [0, no_ov_period) 内到达的新请求错过本步调度，等至下周期开始并跑完该步：
    no_ov_ttfts = [(no_ov_period - (i + 0.5) / n_probe * no_ov_period) + no_ov_period for i in range(n_probe)]
    no_ov_ttft_avg = sum(no_ov_ttfts) / n_probe

    # 2. 1-Step 重叠调度（GPU 跑第 N 步的同时，CPU 异步 plan 第 N+1 步 -> 周期 max(cpu, gpu) = 4.6ms）
    ov_period = max(cpu_ms, gpu_ms)
    ov_gpu_util = gpu_ms / ov_period * 100
    ov_tps = 1000.0 / ov_period
    # 关键权衡：第 N 步刚启动时 CPU 已经把第 N+1 步(in-flight)锁进发射队列；
    # 因此在第 N 步进行中到达的新请求必须跨过 in-flight 的第 N+1 步，在第 N+2 步才完成首个 token！
    ov_ttfts = [(ov_period - (i + 0.5) / n_probe * ov_period) + 2 * ov_period for i in range(n_probe)]
    ov_ttft_avg = sum(ov_ttfts) / n_probe

    itl_drop_pct = (1.0 - ov_period / no_ov_period) * 100
    tps_gain_pct = (ov_tps / no_ov_tps - 1.0) * 100
    ttft_delta_ms = ov_ttft_avg - no_ov_ttft_avg

    print(f"  工况设定: CPU 调度/发射={cpu_ms:.1f} ms | GPU 单步执行={gpu_ms:.1f} ms（模拟 CUDA Graph 之后）")
    print(f"  {'调度模式':<22} {'单步周期(ITL)':>13} {'GPU 忙碌率':>11} {'单流步率':>12} {'新客均 TTFT':>13}")
    print("  " + "-" * 76)
    print(f"  {'无重叠 (串行等 CPU)':<20} {no_ov_period:>10.2f} ms {no_ov_gpu_util:>10.1f}% {no_ov_tps:>8.1f} 步/s {no_ov_ttft_avg:>10.2f} ms")
    print(f"  {'1-Step 重叠调度 ★':<21} {ov_period:>10.2f} ms {ov_gpu_util:>10.1f}% {ov_tps:>8.1f} 步/s {ov_ttft_avg:>10.2f} ms")
    print(f"  -> 收益: GPU 气泡 {100-no_ov_gpu_util:.1f}% -> {100-ov_gpu_util:.1f}% | ITL 降 {itl_drop_pct:.1f}% | 稳态吞吐 +{tps_gain_pct:.1f}%")
    print(f"  -> 代价: 因第 N+1 步已提前发射(in-flight)，新请求均 TTFT 略增 +{ttft_delta_ms:.2f} ms（复现 GuyOnWifi/scheduler rung-09 实测规律！）")

    # 3. 额外核验：如果 CPU 比 GPU 更慢（cpu=6.0ms > gpu=4.6ms），重叠调度也会退化成 CPU-bound！
    slow_cpu = 6.0
    slow_period = max(slow_cpu, gpu_ms)
    print(f"  [边界核验] 若 CPU 膨胀至 {slow_cpu:.1f} ms (> GPU {gpu_ms:.1f} ms): 即使开重叠，步时也卡死在 {slow_period:.1f} ms (GPU 仅 {gpu_ms/slow_period*100:.1f}%)")
    assert ov_period == gpu_ms and ov_ttft_avg > no_ov_ttft_avg


if __name__ == "__main__":
    exp1_static_vs_continuous()
    exp2_chunked_prefill()
    exp3_nano_preemption_trace()
    exp4_ragged_csr_packing()
    exp5_overlap_scheduling()
