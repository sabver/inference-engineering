"""
第 06 章配套实验：kernel 融合省多少字节、跨步访存慢几倍、寄存器怎么压低占用率

三个实验（Windows / macOS / Linux 纯 CPU 笔记本 3 秒全跑通；有 CUDA 卡可加 --device cuda）：
  1. 融合搬运账本与张量规模实验：5S -> 3S（1.67× 天花板）vs k=5 链（5.0×），并实测小张量 vs 大张量启动开销
  2. 连续访存 vs 跨步访存实测：对同一块 [4096, 4096] 矩阵分别按行（连续）与按列（大跨步）求和 + GPU 32B 扇区计算
  3. SM 寄存器压力与占用率阶梯计算：256 KB/SM 寄存器文件如何把活跃 warp 数一档一档压下去

运行方式（项目根目录）：
  python tutorial/labs/ch06_fusion_coalescing.py
  python tutorial/labs/ch06_fusion_coalescing.py --device cuda
"""

from __future__ import annotations

import argparse
import statistics
import time

import torch
import torch.nn.functional as F


def _sync(device: torch.device) -> None:
    if device.type == "cuda":
        torch.cuda.synchronize(device)


def _med_ms(fn, device: torch.device, warmup: int = 5, iters: int = 20) -> float:
    for _ in range(warmup):
        fn()
    _sync(device)
    ts = []
    for _ in range(iters):
        _sync(device)
        t0 = time.perf_counter()
        fn()
        _sync(device)
        ts.append((time.perf_counter() - t0) * 1000.0)
    return statistics.median(ts)


@torch.no_grad()
def exp1_fusion_bytes_and_launch_overhead(device: torch.device) -> None:
    print(f"=== [实验 1] 融合字节账本 + 小张量启动开销效应 (device={device}) ===")
    print("  算子: y = silu(x) * gate  (单个张量体积记作 S)")
    print("    未融合: kernel1 silu(x) [读x + 写tmp = 2S] + kernel2 tmp*gate [读tmp + 读gate + 写y = 3S] = 5S")
    print("    融合后: 1 个 kernel     [读x + 读gate + 写y = 3S]，中间 tmp 留在寄存器(1周期)不落 HBM(400+周期)")
    print(f"    带宽受限提速上限 = 5S / 3S = {5/3:.2f}×  (若 5 步单输入链融合: 10S / 2S = 5.00×)\n")

    dtype = torch.float16 if device.type == "cuda" else torch.float32
    elem_b = 2 if dtype == torch.float16 else 4
    print(f"  实测 silu(x) * gate 随张量规模变化（注意小张量被固定启动开销淹没）：")
    print(f"  {'元素数 n':>10} | {'单张量 S':>9} | {'未融合耗时(ms)':>13} | {'按 5S 换算带宽(GB/s)':>20}")
    print("  " + "-" * 62)
    for exp_p in [16, 20, 23, 24]:
        n = 1 << exp_p
        x = torch.randn(n, device=device, dtype=dtype)
        g = torch.randn(n, device=device, dtype=dtype)
        ms = _med_ms(lambda: F.silu(x) * g, device, warmup=5, iters=30 if exp_p <= 20 else 12)
        s_bytes = n * elem_b
        bw = (5.0 * s_bytes) / (ms / 1000.0) / 1e9
        s_lbl = f"{s_bytes / 1024:.0f} KiB" if s_bytes < 1024**2 else f"{s_bytes / 1024**2:.1f} MiB"
        print(f"  {n:10d} | {s_lbl:>9} | {ms:13.3f} | {bw:20.2f}")
    print("  观察：n=65536 时有效带宽极难看——不是硬件慢了，是固定启动/调度开销把搬运时间淹没了。\n")


@torch.no_grad()
def exp2_coalesced_vs_strided(device: torch.device) -> None:
    print(f"=== [实验 2] 访存合并对照：同一块 [4096, 4096] 矩阵，连续行访问 vs 大跨步列访问 ({device}) ===")
    mat = torch.randn(4096, 4096, device=device, dtype=torch.float32)
    # 严格公平对照：两者都真正把 4096 × 256 (4.0 MiB) 复制进预分配目标张量 dst！
    # 连续切片 mat[:256, :] 步长为 1；跨步切片 mat[:, ::16] 每读 1 个 float32 跳过 64 字节（每读必撞新缓存行/扇区）
    k = 256
    dst_row = torch.empty(k, 4096, device=device, dtype=torch.float32)
    dst_str = torch.empty(4096, k, device=device, dtype=torch.float32)
    t_row = _med_ms(lambda: dst_row.copy_(mat[:k, :]), device, warmup=5, iters=30)
    t_str = _med_ms(lambda: dst_str.copy_(mat[:, ::16]), device, warmup=5, iters=30)

    print(f"  完全相同的元素量（{k * 4096:,} 个 FP32 = 4.0 MiB 真正写入目标张量）：")
    print(f"    连续拷贝 mat[:256, :]  (stride=1)  : {t_row:7.3f} ms  ({4.0*2 / (t_row/1000) / 1024:.1f} GiB/s)")
    print(f"    跨步拷贝 mat[:, ::16]  (stride=16) : {t_str:7.3f} ms  （慢 {t_str / t_row:.2f}×！）")
    print("  GPU 32 线程 Warp 扇区算账（每线程读 1 个 FP32 = 4B，共需 128B）：")
    print("    连续读 -> 4 个 32B 扇区 = 取回  128 B（有效率 100.0%）")
    print("    大跨步 -> 32 个 32B 扇区 = 取回 1024 B（有效率  12.5%，896 B 纯浪费！）\n")


def exp3_occupancy_steps() -> None:
    print("=== [实验 3] SM 寄存器文件 (256 KB = 65,536 个 32-bit 寄存器) 决定的占用率阶梯 ===")
    regs_per_sm = 65536
    max_warps_per_sm = 64  # Hopper/Ampere 常见上限 64 warps = 2048 线程
    threads_per_warp = 32
    print(f"  {'每线程寄存器':>10} | {'每 Warp 寄存器':>12} | {'SM 最多驻留 Warp':>15} | {'理论占用率':>9}")
    print("  " + "-" * 58)
    for r in [32, 48, 64, 96, 128, 192, 256]:
        regs_per_warp = r * threads_per_warp
        warps = min(max_warps_per_sm, regs_per_sm // regs_per_warp)
        occ = warps / max_warps_per_sm * 100.0
        print(f"  {r:10d} | {regs_per_warp:12d} | {warps:11d} / 64 | {occ:8.1f}%")
    print("  结论：寄存器一过 32，驻留 warp 立刻掉档；但像 FlashAttention 会主动用低占用率换少碰 HBM。\n")


def main() -> None:
    parser = argparse.ArgumentParser(description="Ch06 Kernel Fusion & Coalescing Lab")
    parser.add_argument("--device", default="cpu", choices=["cpu", "cuda"])
    args = parser.parse_args()
    dev = torch.device("cuda" if (args.device == "cuda" and torch.cuda.is_available()) else "cpu")
    if args.device == "cuda" and dev.type != "cuda":
        print("(未检测到 CUDA GPU，自动回退到 CPU 模式)\n")
    exp1_fusion_bytes_and_launch_overhead(dev)
    exp2_coalesced_vs_strided(dev)
    exp3_occupancy_steps()


if __name__ == "__main__":
    main()
