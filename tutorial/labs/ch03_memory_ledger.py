"""
第 03 章配套实验：显存去哪了——真张量字节盘点 + MHA vs GQA 并发上限账本

三个实验（普通 CPU 笔记本 2 秒跑完）：
  1. 真实 PyTorch 张量字节盘点：同结构模型把 MHA 换成 GQA(4:1)，验证「权重只减 ~6%，KV cache 精确缩 4.00×」
  2. 12 GB 显卡（RTX 4070）跑 7B 模型的三步演进账本（v0 FP16 OOM -> v1 4-bit MHA 7条 -> v2 4-bit GQA 28条）
  3. B × S 双曲线可行域与 70B 大模型多卡显存倒推

运行方式（项目根目录）：
  python tutorial/labs/ch03_memory_ledger.py
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Tuple

import torch
import torch.nn as nn


# ==============================================================================
# 实验 1：用真实 PyTorch 模型测量 MHA vs GQA 的权重、KV 缓存与激活字节数
# ==============================================================================

class MiniDecoderLayer(nn.Module):
    def __init__(self, d_model: int, n_q_heads: int, n_kv_heads: int):
        super().__init__()
        assert d_model % n_q_heads == 0
        self.head_dim = d_model // n_q_heads
        self.n_q_heads = n_q_heads
        self.n_kv_heads = n_kv_heads
        self.q_proj = nn.Linear(d_model, n_q_heads * self.head_dim, bias=False)
        self.k_proj = nn.Linear(d_model, n_kv_heads * self.head_dim, bias=False)
        self.v_proj = nn.Linear(d_model, n_kv_heads * self.head_dim, bias=False)
        self.o_proj = nn.Linear(d_model, d_model, bias=False)
        self.mlp_up = nn.Linear(d_model, 4 * d_model, bias=False)
        self.mlp_down = nn.Linear(4 * d_model, d_model, bias=False)

    @torch.no_grad()
    def make_kv(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        B, T, _ = x.shape
        k = self.k_proj(x).view(B, T, self.n_kv_heads, self.head_dim)
        v = self.v_proj(x).view(B, T, self.n_kv_heads, self.head_dim)
        return k, v


def _tensor_bytes(t: torch.Tensor) -> int:
    return t.nelement() * t.element_size()


@torch.no_grad()
def exp1_real_tensor_audit() -> None:
    print("=== [实验 1] 真实 PyTorch 张量字节盘点：8 层小模型 (D=512, H_q=8, seq=512, B=16, FP16) ===")
    L, D, H_q, seq_len, batch = 8, 512, 8, 512, 16
    x = torch.randn(batch, seq_len, D, dtype=torch.float16)

    results = {}
    for label, H_kv in [("MHA (H_kv=8)", 8), ("GQA (H_kv=2, 4:1)", 2)]:
        layers = nn.ModuleList([MiniDecoderLayer(D, H_q, H_kv).half() for _ in range(L)])
        weight_bytes = sum(_tensor_bytes(p) for p in layers.parameters())
        kv_bytes = 0
        for layer in layers:
            k, v = layer.make_kv(x)
            kv_bytes += _tensor_bytes(k) + _tensor_bytes(v)
        act_bytes = _tensor_bytes(x)  # 推理不存反向传播中间激活，只需当前层缓冲

        # 公式核对：2 * L * H_kv * head_dim * 2B * batch * seq_len
        formula_kv = 2 * L * H_kv * (D // H_q) * 2 * batch * seq_len
        assert kv_bytes == formula_kv, f"mismatch: {kv_bytes} vs {formula_kv}"

        results[label] = (weight_bytes, kv_bytes, act_bytes)
        print(
            f"  {label:<18} | 权重: {weight_bytes / 1024**2:6.2f} MiB "
            f"| KV缓存(B=16,S=512): {kv_bytes / 1024**2:6.2f} MiB (公式精确吻合) "
            f"| 单层激活: {act_bytes / 1024**2:5.2f} MiB"
        )

    w_mha, kv_mha, _ = results["MHA (H_kv=8)"]
    w_gqa, kv_gqa, _ = results["GQA (H_kv=2, 4:1)"]
    print(f"  对比：GQA 让权重仅减少 {(1 - w_gqa / w_mha) * 100:.1f}%，但 KV 缓存精确缩小了 {kv_mha / kv_gqa:.2f}×！\n")


# ==============================================================================
# 实验 2：12 GB 显卡（RTX 4070）跑 7B 模型的三步演进账本（v0 -> v1 -> v2）
# ==============================================================================

@dataclass
class ModelConfig:
    name: str
    params_b: float       # 十亿参数
    num_layers: int
    n_q_heads: int
    n_kv_heads: int
    head_dim: int


def kv_bytes_per_token(cfg: ModelConfig, kv_dtype_bytes: int = 2) -> int:
    return 2 * cfg.num_layers * cfg.n_kv_heads * cfg.head_dim * kv_dtype_bytes


def analyze_deployment(
    cfg: ModelConfig,
    gpu_gib: float,
    weight_bytes_per_param: float,
    max_model_len: int = 2048,
    kv_dtype_bytes: int = 2,
    overhead_gib: float = 1.5,
    gpu_ridge_fp16: float = 115.0,
) -> dict:
    # 权重按 GB 近似（7B * 2B = 14 GB）
    weight_gib = cfg.params_b * weight_bytes_per_param
    kv_budget_gib = gpu_gib - weight_gib - overhead_gib
    per_tok_bytes = kv_bytes_per_token(cfg, kv_dtype_bytes)
    per_tok_mib = per_tok_bytes / (1024 * 1024)
    # 算力拐点按权重精度缩放：ridge_batch = gpu_ridge_fp16 * (weight_bytes_per_param / 2.0)
    ridge_batch = gpu_ridge_fp16 * (weight_bytes_per_param / 2.0)

    if kv_budget_gib <= 0:
        return dict(
            fits=False, weight_gib=weight_gib, kv_budget_gib=kv_budget_gib,
            per_tok_mib=per_tok_mib, max_tokens=0, max_seqs=0, ridge_batch=ridge_batch
        )

    max_tokens = int((kv_budget_gib * (1024 ** 3)) // per_tok_bytes)
    max_seqs = max_tokens // max_model_len
    return dict(
        fits=True, weight_gib=weight_gib, kv_budget_gib=kv_budget_gib,
        per_tok_mib=per_tok_mib, max_tokens=max_tokens, max_seqs=max_seqs, ridge_batch=ridge_batch
    )


def exp2_12gb_7b_evolution() -> None:
    print("=== [实验 2] RTX 4070 (12 GiB) 跑 7B 模型：v0 → v1 → v2 显存账本 (S=2048, 框架+激活预留=1.5 GiB) ===")
    mha_7b = ModelConfig("7B-MHA", params_b=7.0, num_layers=32, n_q_heads=32, n_kv_heads=32, head_dim=128)
    gqa_7b = ModelConfig("7B-GQA", params_b=7.0, num_layers=32, n_q_heads=32, n_kv_heads=8, head_dim=128)

    cases = [
        ("v0 FP16 + MHA (32 KV头)", mha_7b, 2.0),
        ("v1 4-bit + MHA (32 KV头)", mha_7b, 0.5),
        ("v2 4-bit + GQA ( 8 KV头)", gqa_7b, 0.5),
    ]
    for title, cfg, w_bpp in cases:
        r = analyze_deployment(cfg, gpu_gib=12.0, weight_bytes_per_param=w_bpp, max_model_len=2048)
        if not r["fits"]:
            print(f"  {title:<26} | 权重 {r['weight_gib']:4.1f} GiB > 12.0 GiB -> OOM 装不下! (0 条并发)")
        else:
            status = "显存单边卡死!" if r["max_seqs"] < r["ridge_batch"] * 0.7 else "刚好踩在算力拐点上!"
            print(
                f"  {title:<26} | 权重 {r['weight_gib']:4.1f} GiB | 留给KV {r['kv_budget_gib']:4.1f} GiB "
                f"| 单tok {r['per_tok_mib']:.3f} MiB | 上限 {r['max_tokens']:6d} tok -> {r['max_seqs']:2d} 条并发 "
                f"(对标4-bit拐点≈{r['ridge_batch']:.0f}: {status})"
            )
    print()


# ==============================================================================
# 实验 3：B × S 双曲线可行域检验（减半上下文 -> 并发精确翻倍）
# ==============================================================================

def exp3_hyperbola_and_70b() -> None:
    print("=== [实验 3] B × S = 常数双曲线：12 GiB 上 4-bit 7B-GQA（KV 预算 7.0 GiB = 57,344 token） ===")
    gqa_7b = ModelConfig("7B-GQA", params_b=7.0, num_layers=32, n_q_heads=32, n_kv_heads=8, head_dim=128)
    for S in [1024, 2048, 4096, 8192, 16384]:
        r = analyze_deployment(gqa_7b, gpu_gib=12.0, weight_bytes_per_param=0.5, max_model_len=S)
        print(f"  max_model_len = {S:5d} -> 并发上限 = {r['max_seqs']:3d} 条  (B × S = {r['max_seqs'] * S:6d} / {r['max_tokens']})")

    print("\n  附：Llama-3-70B (80层, GQA 8 KV头, d=128) 上单卡 80 GiB H100：")
    llama_70b = ModelConfig("70B-GQA", params_b=70.0, num_layers=80, n_q_heads=64, n_kv_heads=8, head_dim=128)
    for label, w_bpp in [("FP16 权重", 2.0), ("INT8 权重", 1.0), ("4-bit 权重", 0.5)]:
        r = analyze_deployment(llama_70b, gpu_gib=80.0, weight_bytes_per_param=w_bpp,
                               max_model_len=4096, overhead_gib=5.0, gpu_ridge_fp16=295.0)
        if not r["fits"]:
            print(f"    {label:<10}: 权重 {r['weight_gib']:5.1f} GiB -> 单卡 80 GiB 装不下（需多卡 TP，见 Ch12）")
        else:
            print(f"    {label:<10}: 权重 {r['weight_gib']:5.1f} GiB | 留给KV {r['kv_budget_gib']:4.1f} GiB "
                  f"| 单tok {r['per_tok_mib']:.3f} MiB | S=4096 并发上限 {r['max_seqs']:3d} 条")
    print()


def main() -> None:
    exp1_real_tensor_audit()
    exp2_12gb_7b_evolution()
    exp3_hyperbola_and_70b()


if __name__ == "__main__":
    main()
