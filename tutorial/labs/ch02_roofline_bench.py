"""
第 02 章配套实验：亲手测出你这台机器的 Roofline（屋顶线）与拐点

三个实验（普通 CPU 笔记本 3~5 秒跑完；若有 NVIDIA GPU 可加 --device cuda）：
  1. 真实 PyTorch 矩阵乘扫批大小 B=1..256：亲眼看到「B 翻倍但耗时几乎不动 → 越过拐点后耗时线性起飞」
  2. 算术强度近似误差检验：精确公式 BDF/(BD+DF+BF) vs 工程近似 ≈ B
  3. 常见 GPU（RTX 4070 / 4090 / A100 / H100）FP16 vs 4-bit 拐点对照表

运行方式（项目根目录）：
  python tutorial/labs/ch02_roofline_bench.py
  python tutorial/labs/ch02_roofline_bench.py --device cuda
"""

from __future__ import annotations

import argparse
import statistics
import time
from typing import List

import torch


def _sync(device: torch.device) -> None:
    if device.type == "cuda":
        torch.cuda.synchronize(device)


@torch.no_grad()
def exp1_gemm_roofline_sweep(device: torch.device, dim: int = 4096) -> None:
    dtype = torch.float16 if device.type == "cuda" else torch.float32
    dtype_bytes = 2 if dtype == torch.float16 else 4
    w_mb = dim * dim * dtype_bytes / (1024 * 1024)
    print(f"=== [实验 1] 真实矩阵乘扫批大小：X[B, {dim}] @ W[{dim}, {dim}] ({dtype}, 权重={w_mb:.1f} MiB, device={device}) ===")
    W = torch.randn(dim, dim, device=device, dtype=dtype)

    batches: List[int] = [1, 2, 4, 8, 16, 32, 64, 128, 256]
    # 预热，避免首次分配/编译污染计时
    _ = torch.randn(16, dim, device=device, dtype=dtype) @ W
    _sync(device)

    print(f"  {'批大小 B':>6} | {'算术强度(F/B)':>12} | {'中位耗时(ms)':>11} | {'实测算力(GFLOP/s)':>16} | {'吞吐(tok/s)':>12} | {'相对B=1吞吐':>10}")
    print("  " + "-" * 82)

    base_tps = None
    for B in batches:
        X = torch.randn(B, dim, device=device, dtype=dtype)
        # 精确读写字节数：读 X + 读 W + 写 Y
        bytes_moved = dtype_bytes * (B * dim + dim * dim + B * dim)
        flops = 2.0 * B * dim * dim
        ai = flops / bytes_moved

        # 多次计时取中位数
        iters = 30 if B <= 16 else (15 if B <= 64 else 8)
        times_ms = []
        for _ in range(iters):
            _sync(device)
            t0 = time.perf_counter()
            _ = X @ W
            _sync(device)
            times_ms.append((time.perf_counter() - t0) * 1000.0)

        med_ms = statistics.median(times_ms)
        gflops = (flops / 1e9) / (med_ms / 1000.0)
        tps = B / (med_ms / 1000.0)
        if base_tps is None:
            base_tps = tps
        print(f"  {B:6d} | {ai:12.2f} | {med_ms:11.3f} | {gflops:16.1f} | {tps:12.0f} | {tps / base_tps:9.2f}x")
    print("  观察：左段（受带宽限制）B 翻倍时耗时几乎不变、吞吐近线性起飞；越过本机拐点后，实测算力触顶趋平。\n")


def exp2_intensity_approximation(D: int = 4096, F: int = 11008) -> None:
    print(f"=== [实验 2] 「FP16 算术强度 ≈ 批大小 B」公式检验（线性层 D={D}, F={F}, FP16=2B） ===")
    print(f"  {'批大小 B':>8} | {'精确强度 BDF/(BD+DF+BF)':>24} | {'近似值 B':>8} | {'相对误差':>8}")
    print("  " + "-" * 60)
    for B in [1, 8, 32, 115, 256, 512, 2048]:
        exact = (B * D * F) / (B * D + D * F + B * F)
        rel_err = abs(exact - B) / exact * 100.0
        print(f"  {B:8d} | {exact:24.2f} | {B:8d} | {rel_err:7.2f}%")
    print("  结论：当 B 远小于 D、F（如 B ≤ 115）时误差 < 4%，直接记「FP16 强度 ≈ B」够快够准。\n")


def exp3_gpu_ridge_table() -> None:
    print("=== [实验 3] 常见 GPU 的硬件拐点与精度左移效应（FP16 vs 4-bit 权重） ===")
    # (名称, FP16/BF16 Tensor Core 峰值 TFLOPS(稠密), 显存带宽 GB/s)
    gpus = [
        ("RTX 4070 (Tensor Core)", 58.2, 504.0),
        ("RTX 4090 (FP16 稠密)", 165.2, 1008.0),
        ("A100 80GB SXM", 312.0, 2039.0),
        ("H100 80GB SXM", 989.0, 3350.0),
    ]
    print(f"  {'GPU 型号':<24} | {'算力(TF)':>8} | {'带宽(GB/s)':>10} | {'拐点(F/B)':>9} | {'FP16 甜区B':>10} | {'4-bit 甜区B':>11} | {'B=1 算力利用':>12}")
    print("  " + "-" * 102)
    for name, tflops, bw in gpus:
        ridge = (tflops * 1e12) / (bw * 1e9)  # FLOP/byte
        b_fp16 = ridge        # 强度 = 2*B / 2 = B
        b_int4 = ridge / 4.0  # 强度 = 2*B / 0.5 = 4B
        util_b1 = (1.0 / ridge) * 100.0
        print(f"  {name:<24} | {tflops:8.1f} | {bw:10.1f} | {ridge:9.1f} | {b_fp16:10.0f} | {b_int4:11.0f} | {util_b1:11.2f}%")
    print("  结论：同一份模型换卡后拐点完全不同；4-bit 权重把每参数字节砍到 1/4，把算力拐点同步左移 4 倍。\n")


def main() -> None:
    parser = argparse.ArgumentParser(description="Ch02 Roofline Benchmark Lab")
    parser.add_argument("--device", default="cpu", choices=["cpu", "cuda"], help="运行设备（默认 cpu）")
    parser.add_argument("--dim", type=int, default=4096, help="方阵维度（默认 4096，确保权重超过 L3 缓存）")
    args = parser.parse_args()

    dev = torch.device("cuda" if (args.device == "cuda" and torch.cuda.is_available()) else "cpu")
    if args.device == "cuda" and dev.type != "cuda":
        print("(未检测到 CUDA GPU，自动回退到 CPU 模式)\n")

    exp1_gemm_roofline_sweep(dev, dim=args.dim)
    exp2_intensity_approximation()
    exp3_gpu_ridge_table()


if __name__ == "__main__":
    main()
