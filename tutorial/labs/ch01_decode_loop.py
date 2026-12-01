# -*- coding: utf-8 -*-
"""第 01 章 · Zero to Hero 动手实验：亲手造出 KV Cache，看清 Prefill 与 Decode

运行方式（项目根目录，CPU 和 GPU 均可直接跑，无需下载权重）：
    python tutorial/labs/ch01_decode_loop.py
    python tutorial/labs/ch01_decode_loop.py --size medium   # 有 GPU 时看更明显的带宽墙

本脚本对应第 01 章的四个递进观察：
  1. 撞墙：写最直觉的朴素自回归循环，看每一步耗时如何越走越慢（总耗时 O(N^2)）
  2. 微观验证：打印 T=4 小序列的 K/V 向量，亲眼看到历史 K/V 因因果掩码完全不变（误差 0.0）
  3. 动手改造：在注意力层里加 ~10 行 KV cache，用 torch.allclose 证明输出逐位一致，再看速度跳变
  4. 两阶段解剖：对比 Prefill（第 1 步）与 Decode（第 2..N 步），翻倍提示词观察超线性 TTFT 与平稳 ITL
"""
import argparse
import math
import time
import torch
import torch.nn as nn
import torch.nn.functional as F


def sync(device):
    if device.type == "cuda":
        torch.cuda.synchronize()


def now_ms(device):
    sync(device)
    return time.perf_counter() * 1000.0


# ── 1. 极简 GPT（约 55 行，结构与真实 Llama/GPT 推理完全同构） ────────────────
class CausalSelfAttention(nn.Module):
    def __init__(self, n_embd, n_head):
        super().__init__()
        assert n_embd % n_head == 0
        self.n_head = n_head
        self.head_dim = n_embd // n_head
        self.c_attn = nn.Linear(n_embd, 3 * n_embd, bias=False)
        self.c_proj = nn.Linear(n_embd, n_embd, bias=False)

    def forward(self, x, kv_cache=None):
        B, T, C = x.shape
        q, k, v = self.c_attn(x).split(C, dim=-1)
        q = q.view(B, T, self.n_head, self.head_dim).transpose(1, 2)  # (B, H, T, D)
        k = k.view(B, T, self.n_head, self.head_dim).transpose(1, 2)
        v = v.view(B, T, self.n_head, self.head_dim).transpose(1, 2)

        # ★ 核心改造点（共 6 行）：把新算出来的 k, v 拼到历史缓存后面
        if kv_cache is not None:
            k_prev, v_prev = kv_cache
            k = torch.cat([k_prev, k], dim=2)
            v = torch.cat([v_prev, v], dim=2)
        new_cache = (k, v)

        # 注意力分数：q 只有当前 T 个 token，k/v 包含全部历史 T_total 个 token
        T_total = k.size(2)
        att = (q @ k.transpose(-2, -1)) * (1.0 / math.sqrt(self.head_dim))
        if T > 1:
            # Prefill（或无缓存全量重算）：必须加下三角因果掩码
            mask = torch.ones(T, T_total, device=x.device, dtype=torch.bool).tril(diagonal=T_total - T)
            att = att.masked_fill(~mask, float("-inf"))
        # Decode 时 T == 1，新 token 在最末尾，本来就能看到全部历史，不需要掩码
        att = F.softmax(att, dim=-1)
        y = (att @ v).transpose(1, 2).contiguous().view(B, T, C)
        return self.c_proj(y), new_cache


class Block(nn.Module):
    def __init__(self, n_embd, n_head):
        super().__init__()
        self.ln1 = nn.LayerNorm(n_embd)
        self.attn = CausalSelfAttention(n_embd, n_head)
        self.ln2 = nn.LayerNorm(n_embd)
        self.mlp = nn.Sequential(
            nn.Linear(n_embd, 4 * n_embd, bias=False),
            nn.GELU(),
            nn.Linear(4 * n_embd, n_embd, bias=False),
        )

    def forward(self, x, kv_cache=None):
        h, new_cache = self.attn(self.ln1(x), kv_cache=kv_cache)
        x = x + h
        x = x + self.mlp(self.ln2(x))
        return x, new_cache


class TinyGPT(nn.Module):
    def __init__(self, vocab_size=4096, n_layer=4, n_head=4, n_embd=256, max_seq=2048):
        super().__init__()
        self.tok_emb = nn.Embedding(vocab_size, n_embd)
        self.pos_emb = nn.Embedding(max_seq, n_embd)
        self.blocks = nn.ModuleList([Block(n_embd, n_head) for _ in range(n_layer)])
        self.ln_f = nn.LayerNorm(n_embd)
        self.lm_head = nn.Linear(n_embd, vocab_size, bias=False)

    def forward(self, idx, past_kv=None):
        B, T = idx.shape
        past_len = 0 if past_kv is None else past_kv[0][0].size(2)
        pos = torch.arange(past_len, past_len + T, device=idx.device)
        x = self.tok_emb(idx) + self.pos_emb(pos)
        new_kv = []
        for i, blk in enumerate(self.blocks):
            layer_cache = None if past_kv is None else past_kv[i]
            x, c = blk(x, kv_cache=layer_cache)
            new_kv.append(c)
        logits = self.lm_head(self.ln_f(x[:, -1:, :]))  # 只需要最后一个位置的 logits
        return logits, new_kv


# ── 2. 阶段 0：最直觉的朴素自回归循环（无 KV cache） ─────────────────────────
@torch.no_grad()
def generate_naive(model, prompt, n_new, device):
    idx = prompt.clone()
    step_ms = []
    all_logits = []
    for _ in range(n_new):
        t0 = now_ms(device)
        logits, _ = model(idx, past_kv=None)        # 每一步都把整个 idx 从头算一遍！
        next_tok = logits[:, -1, :].argmax(dim=-1, keepdim=True)
        idx = torch.cat([idx, next_tok], dim=1)
        step_ms.append(now_ms(device) - t0)
        all_logits.append(logits[:, -1, :])
    return idx, torch.stack(all_logits, dim=1), step_ms


# ── 3. 阶段 1：把循环劈成 Prefill + Decode（带 KV cache） ─────────────────────
@torch.no_grad()
def generate_cached(model, prompt, n_new, device):
    step_ms = []
    all_logits = []

    # ① Prefill（只发生一次）：一次性喂进整段提示词，建好整段 KV cache
    t0 = now_ms(device)
    logits, past_kv = model(prompt, past_kv=None)
    next_tok = logits[:, -1, :].argmax(dim=-1, keepdim=True)
    step_ms.append(now_ms(device) - t0)
    all_logits.append(logits[:, -1, :])
    generated = [prompt, next_tok]

    # ② Decode（重复 n_new - 1 次）：每次只喂 1 个新 token，复用并追加 past_kv
    for _ in range(n_new - 1):
        t0 = now_ms(device)
        logits, past_kv = model(next_tok, past_kv=past_kv)
        next_tok = logits[:, -1, :].argmax(dim=-1, keepdim=True)
        step_ms.append(now_ms(device) - t0)
        all_logits.append(logits[:, -1, :])
        generated.append(next_tok)

    return torch.cat(generated, dim=1), torch.stack(all_logits, dim=1), step_ms, past_kv


# ── 4. 微观直觉：4 个 token 证明历史 K/V 纹丝不动 ──────────────────────────────
@torch.no_grad()
def micro_trace_kv_invariance(model, device):
    seq3 = torch.tensor([[10, 42, 7]], device=device)        # 第 3 步的输入（3 个 token）
    seq4 = torch.tensor([[10, 42, 7, 99]], device=device)    # 第 4 步的输入（追加了第 4 个 token）
    _, kv3 = model(seq3)
    _, kv4 = model(seq4)

    max_k_diff = max((kv3[i][0] - kv4[i][0][:, :, :3, :]).abs().max().item() for i in range(len(kv3)))
    max_v_diff = max((kv3[i][1] - kv4[i][1][:, :, :3, :]).abs().max().item() for i in range(len(kv3)))
    print("=== [实验 1] 微观验证：追加第 4 个 token 后，前 3 个 token 的 K/V 变了吗？ ===")
    print(f"  seq3 = [10, 42, 7]      -> 第 0 层 K 形状: {tuple(kv3[0][0].shape)}")
    print(f"  seq4 = [10, 42, 7, 99]  -> 第 0 层 K 形状: {tuple(kv4[0][0].shape)}")
    print(f"  所有层前 3 个 token 的最大误差:  max|ΔK| = {max_k_diff:.2e},  max|ΔV| = {max_v_diff:.2e}")
    print("  结论：因果掩码让历史 token 看不到未来，它们的 K/V 纹丝不动——每步重算是 100% 浪费。\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--size", choices=["tiny", "medium"], default="tiny",
                    help="tiny (~4M, CPU 3秒跑完) / medium (~85M, 适合 GPU)")
    ap.add_argument("--prompt", type=int, default=32)
    ap.add_argument("--gen", type=int, default=160)
    args = ap.parse_args()

    torch.manual_seed(42)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    dtype = torch.float16 if device.type == "cuda" else torch.float32

    cfg = (
        dict(n_layer=4, n_head=4, n_embd=256, max_seq=2048)
        if args.size == "tiny"
        else dict(n_layer=12, n_head=12, n_embd=768, max_seq=2048)
    )
    model = TinyGPT(**cfg).to(device=device, dtype=dtype).eval()
    n_params = sum(p.numel() for p in model.parameters())
    bytes_per_param = 2 if dtype == torch.float16 else 4
    weight_mb = n_params * bytes_per_param / (1024 ** 2)

    print(f"设备: {device} ({dtype}) | 参数量: {n_params / 1e6:.2f} M | 权重体积: {weight_mb:.1f} MB\n")

    # 预热：避开 PyTorch 首次内存分配与线程池冷启动噪声
    warm = torch.randint(0, 4096, (1, 128), device=device)
    for _ in range(3):
        _ = generate_cached(model, warm, 8, device)

    # 实验 1：4 token 微观验证
    micro_trace_kv_invariance(model, device)

    # 实验 2：v0（朴素无缓存） vs v1（带 KV cache）
    prompt = torch.randint(0, 4096, (1, args.prompt), device=device)
    out_naive, logits_naive, ms_naive = generate_naive(model, prompt, args.gen, device)
    out_cache, logits_cache, ms_cache, past_kv = generate_cached(model, prompt, args.gen, device)

    exact_tok = torch.equal(out_naive, out_cache)
    max_logit_diff = (logits_naive.float() - logits_cache.float()).abs().max().item()
    kv_bytes = sum(k.numel() * k.element_size() + v.numel() * v.element_size() for k, v in past_kv)

    def med(xs):
        s = sorted(xs)
        return s[len(s) // 2]

    w = max(8, args.gen // 8)
    print(f"=== [实验 2] v0 朴素循环 vs v1 加 KV cache（提示词 {args.prompt} -> 生成 {args.gen} token） ===")
    print(f"  正确性校验: token 完全一致={exact_tok}, logits 最大误差={max_logit_diff:.2e}（纯浮点累加顺序误差）")
    print(f"  v0 朴素循环: 总耗时 {sum(ms_naive):7.1f} ms | "
          f"前{w}步中位 {med(ms_naive[:w]):5.2f} ms -> "
          f"中段中位 {med(ms_naive[args.gen//2 - w//2 : args.gen//2 + w//2]):5.2f} ms -> "
          f"末{w}步中位 {med(ms_naive[-w:]):5.2f} ms")
    print(f"  v1 KV cache: 总耗时 {sum(ms_cache):7.1f} ms | "
          f"第1步(Prefill) {ms_cache[0]:5.2f} ms | "
          f"前{w}步Decode中位 {med(ms_cache[1:1+w]):5.2f} ms -> "
          f"末{w}步Decode中位 {med(ms_cache[-w:]):5.2f} ms")
    kv_tokens = past_kv[0][0].size(2)
    print(f"  提速: {sum(ms_naive)/sum(ms_cache):.2f}x | "
          f"代价: 额外占用 KV cache = {kv_bytes / (1024**2):.2f} MB（缓存 {kv_tokens} token，最后一个输出不再回喂）\n")

    # 实验 3：把提示词长度不断翻倍，验证「Prefill 超线性增长，Decode 几乎平稳」
    print("=== [实验 3] 提示词长度翻倍：观察 Prefill（第1步）vs Decode（后续步） ===")
    print(f"  {'提示词长度 P':>12} | {'第1步 Prefill (ms)':>18} | {'相对前档倍数':>12} | {'后续 Decode 中位 (ms)':>21}")
    print("  " + "-" * 72)
    prev_ttft = None
    for p_len in (128, 256, 512, 1024):
        p = torch.randint(0, 4096, (1, p_len), device=device)
        # 取 3 次中位数减少噪声
        ttfts, itls = [], []
        for _ in range(3):
            _, _, ms, _ = generate_cached(model, p, 16, device)
            ttfts.append(ms[0])
            itls.append(sorted(ms[1:])[len(ms[1:]) // 2])
        ttft = sorted(ttfts)[1]
        itl = sorted(itls)[1]
        ratio = f"{ttft / prev_ttft:.2f}x" if prev_ttft is not None else "   —"
        print(f"  {p_len:12d} | {ttft:18.2f} | {ratio:>12} | {itl:21.2f}")
        prev_ttft = ttft


if __name__ == "__main__":
    main()
