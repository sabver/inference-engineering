#!/usr/bin/env python3
"""Ch12 实验：OpenAI Triton Fused Softmax + Autotuned GEMM + GROUP_M=1 vs 8 L2 Swizzle 压测

运行方式（需 Linux / WSL2 + PyTorch + Triton + NVIDIA GPU，或复制到 Colab / LeetGPU Triton 赛道）：
    python cuda-tutorial/labs/ch12_triton_gemm_lab.py
"""
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

# 关键：import triton.language as tl 与所有 @triton.jit 内核必须定义在模块顶层！
# Triton AST 编译器通过 fn.__globals__ 查找 tl，嵌套在函数内会导致真机 JIT 报 NameError: name 'tl' is not defined。
HAS_TRITON = False
IMPORT_ERR = None
try:
    import torch
    import triton
    import triton.language as tl
    HAS_TRITON = True
except ImportError as e:
    IMPORT_ERR = e


if HAS_TRITON:
    # ── 1. Fused Softmax（1 Program = 1 行，全程片上 SRAM 无需二次读写 HBM） ──
    @triton.jit
    def fused_softmax_kernel(out_ptr, in_ptr, in_stride, out_stride, n_cols, BLOCK: tl.constexpr):
        row = tl.program_id(0)
        offs = tl.arange(0, BLOCK)
        mask = offs < n_cols
        x = tl.load(in_ptr + row * in_stride + offs, mask=mask, other=-float("inf"))
        x_shift = x - tl.max(x, axis=0)
        num = tl.exp(x_shift)
        y = num / tl.sum(num, axis=0)
        tl.store(out_ptr + row * out_stride + offs, y, mask=mask)

    # ── 2. 固定分块 GEMM（用于控制变量实测 GROUP_M=1 vs GROUP_M=8 的 L2 Swizzle 收益） ──
    @triton.jit
    def triton_matmul_fixed_kernel(
        a_ptr, b_ptr, c_ptr,
        M, N, K,
        stride_am, stride_ak,
        stride_bk, stride_bn,
        stride_cm, stride_cn,
        BM: tl.constexpr, BN: tl.constexpr, BK: tl.constexpr, GROUP_M: tl.constexpr,
    ):
        pid = tl.program_id(0)
        num_pid_m = tl.cdiv(M, BM)
        num_pid_n = tl.cdiv(N, BN)
        num_pid_in_group = GROUP_M * num_pid_n
        group_id = pid // num_pid_in_group
        first_pid_m = group_id * GROUP_M
        group_size_m = min(num_pid_m - first_pid_m, GROUP_M)
        pid_m = first_pid_m + ((pid % num_pid_in_group) % group_size_m)
        pid_n = (pid % num_pid_in_group) // group_size_m

        # 读端取模避免 A/B 越界读取（与 K 维 mask 配合）
        offs_am = (pid_m * BM + tl.arange(0, BM)) % M
        offs_bn = (pid_n * BN + tl.arange(0, BN)) % N
        offs_k = tl.arange(0, BK)

        a_ptrs = a_ptr + offs_am[:, None] * stride_am + offs_k[None, :] * stride_ak
        b_ptrs = b_ptr + offs_k[:, None] * stride_bk + offs_bn[None, :] * stride_bn

        acc = tl.zeros((BM, BN), dtype=tl.float32)
        for k in range(0, tl.cdiv(K, BK)):
            k_mask = offs_k < K - k * BK
            a = tl.load(a_ptrs, mask=k_mask[None, :], other=0.0)
            b = tl.load(b_ptrs, mask=k_mask[:, None], other=0.0)
            # 注：若用于 FP32 严格精度评测（如 LeetGPU FP32 GEMM），可传 input_precision="ieee" 关闭 TF32 截断
            acc = tl.dot(a, b, acc)
            a_ptrs += BK * stride_ak
            b_ptrs += BK * stride_bk

        # 写回端必须使用未取模的真实行/列坐标 + c_mask，绝不能复用取模后的 offs_am / offs_bn！
        offs_cm = pid_m * BM + tl.arange(0, BM)
        offs_cn = pid_n * BN + tl.arange(0, BN)
        c_ptrs = c_ptr + offs_cm[:, None] * stride_cm + offs_cn[None, :] * stride_cn
        c_mask = (offs_cm[:, None] < M) & (offs_cn[None, :] < N)
        tl.store(c_ptrs, acc.to(c_ptr.dtype.element_ty), mask=c_mask)

    # ── 3. 自动调参版 Autotuned GEMM（多配置搜索最优 BM/BN/BK/num_stages/num_warps） ──
    @triton.autotune(
        configs=[
            triton.Config({"BM": 128, "BN": 128, "BK": 32, "GROUP_M": 8}, num_stages=3, num_warps=8),
            triton.Config({"BM": 64, "BN": 128, "BK": 32, "GROUP_M": 8}, num_stages=4, num_warps=4),
            triton.Config({"BM": 64, "BN": 64, "BK": 32, "GROUP_M": 8}, num_stages=3, num_warps=4),
        ],
        key=["M", "N", "K"],
    )
    @triton.jit
    def triton_matmul_autotuned_kernel(
        a_ptr, b_ptr, c_ptr,
        M, N, K,
        stride_am, stride_ak,
        stride_bk, stride_bn,
        stride_cm, stride_cn,
        BM: tl.constexpr, BN: tl.constexpr, BK: tl.constexpr, GROUP_M: tl.constexpr,
    ):
        pid = tl.program_id(0)
        num_pid_m = tl.cdiv(M, BM)
        num_pid_n = tl.cdiv(N, BN)
        num_pid_in_group = GROUP_M * num_pid_n
        group_id = pid // num_pid_in_group
        first_pid_m = group_id * GROUP_M
        group_size_m = min(num_pid_m - first_pid_m, GROUP_M)
        pid_m = first_pid_m + ((pid % num_pid_in_group) % group_size_m)
        pid_n = (pid % num_pid_in_group) // group_size_m

        offs_am = (pid_m * BM + tl.arange(0, BM)) % M
        offs_bn = (pid_n * BN + tl.arange(0, BN)) % N
        offs_k = tl.arange(0, BK)

        a_ptrs = a_ptr + offs_am[:, None] * stride_am + offs_k[None, :] * stride_ak
        b_ptrs = b_ptr + offs_k[:, None] * stride_bk + offs_bn[None, :] * stride_bn

        acc = tl.zeros((BM, BN), dtype=tl.float32)
        for k in range(0, tl.cdiv(K, BK)):
            k_mask = offs_k < K - k * BK
            a = tl.load(a_ptrs, mask=k_mask[None, :], other=0.0)
            b = tl.load(b_ptrs, mask=k_mask[:, None], other=0.0)
            acc = tl.dot(a, b, acc)
            a_ptrs += BK * stride_ak
            b_ptrs += BK * stride_bk

        offs_cm = pid_m * BM + tl.arange(0, BM)
        offs_cn = pid_n * BN + tl.arange(0, BN)
        c_ptrs = c_ptr + offs_cm[:, None] * stride_cm + offs_cn[None, :] * stride_cn
        c_mask = (offs_cm[:, None] < M) & (offs_cn[None, :] < N)
        tl.store(c_ptrs, acc.to(c_ptr.dtype.element_ty), mask=c_mask)

    def triton_matmul(a: "torch.Tensor", b: "torch.Tensor") -> "torch.Tensor":
        M, K = a.shape
        _, N = b.shape
        c = torch.empty((M, N), device=a.device, dtype=a.dtype)
        grid = lambda meta: (triton.cdiv(M, meta["BM"]) * triton.cdiv(N, meta["BN"]),)
        triton_matmul_autotuned_kernel[grid](
            a, b, c, M, N, K,
            a.stride(0), a.stride(1),
            b.stride(0), b.stride(1),
            c.stride(0), c.stride(1),
        )
        return c

    def triton_matmul_fixed(a: "torch.Tensor", b: "torch.Tensor", group_m: int) -> "torch.Tensor":
        M, K = a.shape
        _, N = b.shape
        c = torch.empty((M, N), device=a.device, dtype=a.dtype)
        BM, BN, BK = 128, 128, 32
        grid = (triton.cdiv(M, BM) * triton.cdiv(N, BN),)
        triton_matmul_fixed_kernel[grid](
            a, b, c, M, N, K,
            a.stride(0), a.stride(1),
            b.stride(0), b.stride(1),
            c.stride(0), c.stride(1),
            BM=BM, BN=BN, BK=BK, GROUP_M=group_m,
            num_stages=3, num_warps=8,
        )
        return c


def main():
    if not HAS_TRITON:
        print(f"当前 Python 环境未安装 PyTorch / Triton ({IMPORT_ERR})。")
        print("可将本文件在 WSL2 / Linux CUDA 环境、Colab L4 或 LeetGPU Triton 赛道直接运行。")
        return

    if not torch.cuda.is_available():
        print("未检测到可用 CUDA GPU，无法运行 Triton GPU 内核。")
        return

    # [1] 非 2 的幂次列宽 n_cols = 2000，确保实际测试 mask 与 other=-inf 越界保护
    x = torch.randn(4096, 2000, device="cuda", dtype=torch.float32)
    y_triton = torch.empty_like(x)
    block_sz = triton.next_power_of_2(x.shape[1])
    fused_softmax_kernel[(x.shape[0],)](
        y_triton, x, x.stride(0), y_triton.stride(0), x.shape[1], BLOCK=block_sz
    )
    sm_err = (y_triton - torch.softmax(x, dim=-1)).abs().max().item()
    assert sm_err < 1e-5, f"Softmax accuracy check failed: {sm_err}"
    print(f"[1] Triton Fused Softmax (4096x2000, 非2幂次掩码) vs torch.softmax: max_err = {sm_err:.2e} (PASS)")

    # [2] 质数维度 (517, 523, 261) 验证写回边界零越界覆盖
    M_odd, N_odd, K_odd = 517, 523, 261
    a_odd = torch.randn((M_odd, K_odd), device="cuda", dtype=torch.float16) * 0.2
    b_odd = torch.randn((K_odd, N_odd), device="cuda", dtype=torch.float16) * 0.2
    c_odd = triton_matmul(a_odd, b_odd)
    ref_odd = torch.matmul(a_odd, b_odd)
    mm_err = (c_odd - ref_odd).abs().max().item()
    assert mm_err < 1e-2, f"Odd-shape GEMM accuracy check failed: {mm_err}"
    print(f"[2] 非整除 FP16 GEMM ({M_odd}x{N_odd}x{K_odd}) vs cuBLAS: max_err = {mm_err:.2e} (PASS)")

    # [3] 4096x4096 大矩阵（A+B+C = 96 MB > RTX 4070 36 MB L2）对比 Autotuned vs cuBLAS
    M, N, K = 4096, 4096, 4096
    a = torch.randn((M, K), device="cuda", dtype=torch.float16) * 0.2
    b = torch.randn((K, N), device="cuda", dtype=torch.float16) * 0.2
    _ = triton_matmul(a, b)  # 触发 autotune
    ms_triton = triton.testing.do_bench(lambda: triton_matmul(a, b))
    ms_cublas = triton.testing.do_bench(lambda: torch.matmul(a, b))
    tflops = lambda ms: (2.0 * M * N * K / 1e12) / (ms / 1e3)
    print(f"[3] {M}x{N}x{K} FP16 GEMM 性能对比（96 MB > L2 容量）：")
    print(f"    Triton Autotuned : {ms_triton:6.3f} ms  ({tflops(ms_triton):6.2f} TFLOPS)")
    print(f"    PyTorch cuBLAS   : {ms_cublas:6.3f} ms  ({tflops(ms_cublas):6.2f} TFLOPS)")

    # [4] 控制变量实测 GROUP_M=1（纯行扫描）vs GROUP_M=8（L2 Swizzle）真实带宽与算力差距
    c_g1 = triton_matmul_fixed(a, b, group_m=1)
    c_g8 = triton_matmul_fixed(a, b, group_m=8)
    assert (c_g1 - c_g8).abs().max().item() < 1e-2, "GROUP_M=1 vs 8 mismatch"
    ms_g1 = triton.testing.do_bench(lambda: triton_matmul_fixed(a, b, group_m=1))
    ms_g8 = triton.testing.do_bench(lambda: triton_matmul_fixed(a, b, group_m=8))
    print(f"[4] {M}x{N}x{K} 固定分块 (128x128x32) L2 Swizzle 对比：")
    print(f"    GROUP_M = 1 (逐行扫描): {ms_g1:6.3f} ms  ({tflops(ms_g1):6.2f} TFLOPS)")
    print(f"    GROUP_M = 8 (L2重排)  : {ms_g8:6.3f} ms  ({tflops(ms_g8):6.2f} TFLOPS · 提速 {ms_g1 / ms_g8:.2f}x)")


if __name__ == "__main__":
    main()
