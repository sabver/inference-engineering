#!/usr/bin/env bash
# Ch13 · Nsight Systems (nsys) & Nsight Compute (ncu) 一键体检手册脚本
# 适用：本机 Linux / WSL2 (RTX 4070 SM 8.9) 或云端 A100/L4/H100（请按目标 GPU 修改 ARCH）
# 用法（在项目根目录 inference_engineering/ 下执行）：
#   bash cuda-tutorial/labs/ch13_profile_playbook.sh [sm_89]
set -euo pipefail

ARCH="${1:-sm_89}"
OUT_DIR="build_prof"
mkdir -p "${OUT_DIR}"

echo "=== [1] 编译 Ch02 (转置)、Ch06 (SGEMM) 与 Ch10 (FlashAttention)，核对寄存器与 0 Spill ==="
nvcc -O3 -arch="${ARCH}" --ptxas-options=-v cuda-tutorial/labs/ch02_transpose_conv.cu -o "${OUT_DIR}/ch02_lab"
nvcc -O3 -arch="${ARCH}" --ptxas-options=-v cuda-tutorial/labs/ch06_sgemm_ladder.cu -o "${OUT_DIR}/ch06_lab"
nvcc -O3 -arch="${ARCH}" --ptxas-options=-v cuda-tutorial/labs/ch10_flashattention_minimal.cu -o "${OUT_DIR}/ch10_lab"

echo ""
echo "=== [2] 宏观时间线：nsys profile + nsys stats 热点排行 ==="
if command -v nsys >/dev/null 2>&1; then
  nsys profile --trace=cuda,nvtx --force-overwrite=true -o "${OUT_DIR}/ch06_trace" "${OUT_DIR}/ch06_lab" 2048
  nsys stats --report cuda_gpu_kern_sum "${OUT_DIR}/ch06_trace.nsys-rep"
else
  echo "未找到 nsys，请安装 NVIDIA Nsight Systems。"
fi

echo ""
echo "=== [3] 微观核心 6 指标：逐 Kernel 定点 ncu 剖析（避免通配符下 --launch-count 1 漏采） ==="
if command -v ncu >/dev/null 2>&1; then
  echo "--- Ch02 转置：逐一对比无 Padding (v1) vs +1 Padding (v2a) vs XOR Swizzle (v2b) ---"
  for k in transpose_smem_v1 transpose_pad_v2a transpose_swizzle_v2b; do
    echo ">>> Profiling ${k}"
    ncu --kernel-name "regex:${k}" --launch-skip 2 --launch-count 1 \
      --metrics gpu__compute_memory_throughput.avg.pct_of_peak_sustained_elapsed,\
gpu__dram_throughput.avg.pct_of_peak_sustained_elapsed,\
l1tex__data_bank_conflicts_pipe_lsu_mem_shared.sum,\
l1tex__t_sectors_pipe_lsu_mem_global_op_ld.sum \
      "${OUT_DIR}/ch02_lab"
  done

  echo "--- Ch06 SGEMM：逐一对比 v0..v3 的 6 大黄金指标（Compute SOL%、Memory SOL%、DRAM%、L2%、Occ%、Long Scoreboard） ---"
  for k in sgemm_naive_v0 sgemm_smem_v1 sgemm_reg8x8_v2 sgemm_f4_bcf_dbuf_v3; do
    echo ">>> Profiling ${k}"
    ncu --kernel-name "regex:${k}" --launch-skip 1 --launch-count 1 \
      --metrics sm__throughput.avg.pct_of_peak_sustained_elapsed,\
gpu__compute_memory_throughput.avg.pct_of_peak_sustained_elapsed,\
gpu__dram_throughput.avg.pct_of_peak_sustained_elapsed,\
lts__t_sector_hit_rate.pct,\
sm__warps_active.avg.pct_of_peak_sustained_active,\
smsp__warp_issue_stalled_long_scoreboard_per_warp_active.pct \
      "${OUT_DIR}/ch06_lab" 2048
  done

  echo "--- Ch10 FlashAttention：实测 Naive 3-Pass vs FlashAttention-2 的 dram__bytes.sum 显存流量差 ---"
  for k in naive_attention_fwd flash_attn_v2_fwd; do
    echo ">>> Profiling ${k}"
    ncu --kernel-name "regex:${k}" --launch-skip 1 --launch-count 1 \
      --metrics dram__bytes.sum,sm__throughput.avg.pct_of_peak_sustained_elapsed \
      "${OUT_DIR}/ch10_lab"
  done
else
  echo "未找到 ncu，请安装 NVIDIA Nsight Compute（若报 ERR_NVGPUCTRPERM，请以 sudo 运行或开启 GPU 性能计数器权限）。"
fi
