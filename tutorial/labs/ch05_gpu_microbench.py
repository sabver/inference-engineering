"""
第 05 章配套实验：测出这台机器的真身——算力尺寸效应、缓存层级带宽悬崖与规格表拆解

三个实验（普通 CPU 笔记本 3~5 秒跑通；有 NVIDIA GPU 加 --device cuda）：
  1. 矩阵尺寸 n = 256 -> 4096 算力实测：验证为什么小矩阵既吃不满并行度、又算术强度低
  2. 纯拷贝 y.copy_(x) 带宽分层实测：64 KiB（命中片上缓存）vs 64 MiB（撞上主内存/显存墙）
  3. 规格表「29.15 vs 58.2」算术复算 + H100 三级带宽（HBM 3350 → NVLink 450 → IB 50 GB/s）对照

运行方式（项目根目录）：
  python tutorial/labs/ch05_gpu_microbench.py
  python tutorial/labs/ch05_gpu_microbench.py --device cuda
"""

from __future__ import annotations

import argparse
import statistics
import time

import torch


def _sync(device: torch.device) -> None:
    if device.type == "cuda":
        torch.cuda.synchronize(device)


def _median_sec(fn, device: torch.device, warmup: int = 5, iters: int = 15) -> float:
    for _ in range(warmup):
        fn()
    _sync(device)
    ts = []
    for _ in range(iters):
        _sync(device)
        t0 = time.perf_counter()
        fn()
        _sync(device)
        ts.append(time.perf_counter() - t0)
    return statistics.median(ts)


@torch.no_grad()
def exp1_compute_vs_size(device: torch.device) -> None:
    dtype = torch.float16 if device.type == "cuda" else torch.float32
    dtype_b = 2 if dtype == torch.float16 else 4
    print(f"=== [实验 1] 方阵乘法 A[n,n] @ B[n,n] 随尺寸 n 的实测算力 ({dtype}, device={device}) ===")
    print(f"  {'尺寸 n':>6} | {'算术强度(F/B)':>12} | {'中位耗时(ms)':>11} | {'实测算力(GFLOP/s)':>16}")
    print("  " + "-" * 56)
    for n in [256, 512, 1024, 2048, 4096]:
        a = torch.randn(n, n, device=device, dtype=dtype)
        b = torch.randn(n, n, device=device, dtype=dtype)
        flops = 2.0 * (n ** 3)
        bytes_moved = 3.0 * (n ** 2) * dtype_b
        ai = flops / bytes_moved
        iters = 25 if n <= 1024 else (10 if n == 2048 else 5)
        t = _median_sec(lambda: a @ b, device, warmup=3, iters=iters)
        gflops = (flops / 1e9) / t
        print(f"  {n:6d} | {ai:12.1f} | {t * 1000:11.3f} | {gflops:16.1f}")
    print("  观察：小矩阵（n=256）同时输在「算术强度低」和「并行度填不满」，远不能代表芯片峰值算力。\n")


@torch.no_grad()
def exp2_memory_hierarchy_cliff(device: torch.device) -> None:
    dtype = torch.float16 if device.type == "cuda" else torch.float32
    elem_b = 2 if dtype == torch.float16 else 4
    print(f"=== [实验 2] 存储层级带宽悬崖：纯拷贝 y.copy_(x) 从 64 KiB 扫到 64 MiB ({device}) ===")
    print(f"  {'单张量大小':>10} | {'单次读写总量':>12} | {'中位耗时(ms)':>11} | {'实测带宽(GB/s)':>14}")
    print("  " + "-" * 58)
    for kb in [64, 512, 4096, 32768, 65536]:
        n_elem = (kb * 1024) // elem_b
        x = torch.empty(n_elem, device=device, dtype=dtype)
        y = torch.empty_like(x)
        bytes_rw = 2 * n_elem * elem_b  # 读一遍 x + 写一遍 y
        iters = 80 if kb <= 512 else (30 if kb <= 4096 else 12)
        t = _median_sec(lambda: y.copy_(x), device, warmup=5, iters=iters)
        gb_s = (bytes_rw / 1e9) / t
        lbl = f"{kb} KiB" if kb < 1024 else f"{kb // 1024} MiB"
        rw_lbl = f"{2 * kb} KiB" if 2 * kb < 1024 else f"{(2 * kb) // 1024} MiB"
        print(f"  {lbl:>10} | {rw_lbl:>12} | {t * 1000:11.4f} | {gb_s:14.1f}")
    print("  观察：小张量待在片上缓存里带宽极高；张量超出 L2/L3 后，带宽瞬间跌落到主内存/显存真实带宽。\n")


def exp3_spec_decoder() -> None:
    print("=== [实验 3] 拆穿规格表「29.15 vs 58.2」+ H100 三级互联带宽衰减 ===")
    sm, sub_per_sm, cuda_per_sub, boost_ghz = 46, 4, 32, 2.475
    cuda_cores = sm * sub_per_sm * cuda_per_sub
    fp32_tflops = cuda_cores * 2 * boost_ghz / 1e3  # FMA 记 2 FLOP
    print(f"  RTX 4070 CUDA Core 复算: {sm} SM × {sub_per_sm} × {cuda_per_sub} = {cuda_cores} 核")
    print(f"    × 2 (FMA) × {boost_ghz:.3f} GHz = {fp32_tflops:.2f} TFLOPS -> 这就是 29.15（标量 FP32），不是 Tensor Core!")
    print(f"  RTX 4070 拐点: Tensor Core 58.2 TFLOPS ÷ 504 GB/s = {58.2e12 / 504e9:.1f} FLOP/byte")
    print(f"  Decode B=1 算力利用理论值: 1 ÷ 115.5 = {100.0 / 115.5:.2f}%（约 0.9%，屋顶线直接推出）")

    hbm, nvlink, ib_per_gpu = 3350.0, 450.0, 50.0
    print(f"\n  H100 三级带宽悬崖（单向口径，防全双工宣传翻倍坑）:")
    print(f"    卡内 HBM ({hbm:.0f} GB/s) -> 卡间 NVLink ({nvlink:.0f} GB/s, 慢 {hbm/nvlink:.1f}×) "
          f"-> 跨节点 IB ({ib_per_gpu:.0f} GB/s/卡, 再慢 {nvlink/ib_per_gpu:.1f}×, 总衰减 {hbm/ib_per_gpu:.0f}×)\n")


def main() -> None:
    parser = argparse.ArgumentParser(description="Ch05 GPU Mental Model Microbench")
    parser.add_argument("--device", default="cpu", choices=["cpu", "cuda"])
    args = parser.parse_args()
    dev = torch.device("cuda" if (args.device == "cuda" and torch.cuda.is_available()) else "cpu")
    if args.device == "cuda" and dev.type != "cuda":
        print("(未检测到 CUDA GPU，自动回退到 CPU 模式)\n")
    exp1_compute_vs_size(dev)
    exp2_memory_hierarchy_cliff(dev)
    exp3_spec_decoder()


if __name__ == "__main__":
    main()
