# GPU 与 CUDA 算子工程教程 · 任务清单

对照 [PLAN.md](PLAN.md) 推进。状态：`todo` / `in_progress` / `done`。

---

## M0 · 独立骨架与参考附录

| ID | 任务 | 状态 | 产出 |
| :--- | :--- | :--- | :--- |
| `C-M0-1` | 搭建 `cuda-tutorial/` 独立骨架（`PLAN.md`、`TODO.md`、`index.html`、`app/tutorial.css`、`app/tutorial.js`、`app/toc.js`、`app/code-hl.js`、`audit.py`） | `done` | 独立入口 + CUDA/PTX 高亮器 + 静态质检脚本 |
| `C-M0-2` | 附录 B：`ch/B-leetgpu-map.html`（LeetGPU Easy/Medium/Hard 通关总表，带难度筛选与通关勾选） | `done` | 30 题筛选 + localStorage 勾选进度台 |
| `C-M0-3` | 附录 C：`ch/C-leetcuda-guide.html`（LeetCUDA 目录导读 + 命名后缀黑话词典） | `done` | 四阶段路线 SVG + 17 条高频缩写词典 |
| `C-M0-4` | 附录 E：`ch/E-env-setup.html`（LeetGPU 网页轨 + 本地 RTX 4070 `nvcc`/PyTorch/Colab 环境指南） | `done` | 三轨环境速查 + LeetGPU 模板 + 14 章实验索引 |
| `C-M0-5` | 附录 F：`ch/F-concepts.html`（全书 Ch00–Ch13 共 23 个 3Blue1Brown 可视化核心概念） | `done` | 23 概念 4 步卡 + 8 个交互迷你实验 (`concepts-play.js`) + 15 张 SVG |

## M1 第一批 · Phase 0（Ch00–Ch02，通关 LeetGPU Easy + Transpose/Conv）

| ID | 任务 | 状态 | 产出 |
| :--- | :--- | :--- | :--- |
| `C-M1-0` | Ch00 · GPU 为什么这样设计（`ch/00-gpu-architecture.html` + `W1` SM 延迟隐藏模拟器 + `labs/ch00_device_query.cu`） | `done` | 3 张 SVG + `W1` + `labs/ch00_device_query.cu` |
| `C-M1-1` | Ch01 · SIMT、线程索引与合并访存（`ch/01-simt-coalescing.html` + `W2` Warp 合并访存可视化器 + `labs/ch01_elementwise_vec4.cu`） | `done` | 2 张 SVG + `W2` + `labs/ch01_elementwise_vec4.cu` |
| `C-M1-2` | Ch02 · 共享内存、Bank Conflict 与转置/卷积（`ch/02-shared-memory-bank.html` + `W3` 32-Bank 冲突探针 + `labs/ch02_transpose_conv.cu`） | `done` | 3 张 SVG + `W3` + `labs/ch02_transpose_conv.cu` |

## M1 第二批 · Phase 1（Ch03–Ch05，通关 LeetGPU Medium 主力）

| ID | 任务 | 状态 | 产出 |
| :--- | :--- | :--- | :--- |
| `C-M1-3` | Ch03 · Warp 原语、归约与直方图（OSTEP 破案）+ `W4` Warp Shuffle 模拟器 | `done` | 2 张 SVG + `W4` (`w4.js`) + `labs/ch03_reduce_hist.cu` |
| `C-M1-4` | Ch04 · 前缀和（Scan）、排序与 Top-K / SpMV（3Blue1Brown 直觉推导） | `done` | 3 张 SVG + `labs/ch04_scan_sort_spmv.cu` |
| `C-M1-5` | Ch05 · Safe Softmax、Online Softmax 与 RMSNorm（3Blue1Brown）+ `W5` 探针 | `done` | 2 张 SVG + `W5` (`w5.js`) + `labs/ch05_softmax_rmsnorm.cu` |

## M2 · Phase 2（Ch06–Ch08，GEMM 炼金术与 Tensor Core）

| ID | 任务 | 状态 | 产出 |
| :--- | :--- | :--- | :--- |
| `C-M2-6` | Ch06 · SGEMM 10 阶演进（Simon Boehm）+ `W6` GEMM 三级分块计算器 | `done` | 3 张 SVG + `W6` (`w6.js`) + `labs/ch06_sgemm_ladder.cu` |
| `C-M2-7` | Ch07 · Tensor Core 实战（HGEMM：WMMA → MMA PTX → `cp.async`）+ `W7` `mma.m16n8k16` 寄存器探针 | `done` | 2 张 SVG + `W7` (`w7.js`) + `labs/ch07_hgemm_tensorcore.cu` |
| `C-M2-8` | Ch08 · CUTLASS、CuTe Layout 代数与 Hopper/Blackwell + `W8` Layout 映射器 | `done` | 3 张 SVG + `W8` (`w8.js`) + `labs/ch08_cute_conceptual.cu` |

## M3 · Phase 3 与全书收口（现已按 M4/M5 拆分为 Ch10–Ch13 + 附录 A/D）

| ID | 任务 | 状态 | 产出 |
| :--- | :--- | :--- | :--- |
| `C-M3-9` | Ch10 · 从 Softmax Attention 到手写 FlashAttention（Outer-Q / Split-Q / MMA） | `done` | 2 张 SVG + `W9` (`w9.js`) + `labs/ch10_flashattention_minimal.cu` |
| `C-M3-10` | Ch11–Ch12 · 低精度算子（BF16 / FP8 / NVFP4 双级缩放）与 Triton 4 阶慢爬 | `done` | `W10` / `W13` + `labs/ch11_fp8_nvfp4_lab.py` + `labs/ch12_triton_gemm_lab.py` |
| `C-M3-11` | Ch13 · Nsight Profiling（`nsys` / `ncu`）与算子调优闭环 | `done` | 2 张 SVG + `W11` (`w11.js`) + `labs/ch13_profile_playbook.sh` |
| `C-M3-12` | 附录 A（GPU/CUDA 双语术语表）+ 附录 D（硬件规格与 PTX 指令速查卡）+ 全量验收 | `done` | `A-glossary.html` (46 词条) + `D-hardware-ptx-ref.html` + 0 FAIL 验收 |

## M4 · 教学理解度系统重构（12 章 → 14 章零跳步 + 30 秒自测微卡）

| ID | 任务 | 状态 | 产出 |
| :--- | :--- | :--- | :--- |
| `C-M4-1` | 拆解超载章：原 Ch08 拆为 Ch08（CuTe 代数）+ Ch09（Hopper/Blackwell & Stream-K + `W12`）；原 Ch10 拆为 Ch11（低精度二进制手算与块缩放）+ Ch12（Triton 4 阶慢爬 + `W13`） | `done` | `08-cute-layout-algebra.html` / `09-hopper-blackwell-streamk.html` + `w12.js` / `11-low-precision-quant.html` / `12-triton-from-zero.html` + `w13.js` |
| `C-M4-2` | 红/黄/绿全书 14 章补齐零跳步手算台阶（PTX 速成与单 Warp、SGEMM 256 线程协作、Blelloch/Bitonic、FA-2 Warp 行协作、真实 `ncu` 病历）+ 全书 `.self-check` 30 秒自测微卡 + `audit.py` Check 9 | `done` | 全书 14 正文章 + 6 附录 + 13 个 Widget 全部 9 项质检 `FAIL=0, WARN=0` |

## M5 · 全站独立技术审计加固（P0–P3 全部修复 + Lab 1:1 对齐 + 14 项审计）

| ID | 任务 | 状态 | 产出 |
| :--- | :--- | :--- | :--- |
| `C-M5-1` | 修复全部 13 项 P0 缺陷：Scan 越界写、Softmax WAW/同步屏障、Ch03 Bank 冲突硬件模型、PTX `smem_u32`、CuTe 3-Stage 完整循环、Hopper TMA/WGMMA 协议、Triton GEMM 越界写回、ncu 过滤与 CUDA 12/13 Graphs API、附录 XSS 转义、W4/W12/延迟隐藏算法 | `done` | 全部正文、Widget、附录与 Lab 的核心正确性零缺陷 |
| `C-M5-2` | 修复全部 21 项 P1 + 20 项 P2 + 12 项 P3 缺陷：统一 4070/L4/B200 硬件规格、SGEMM v3 零冲突与 Boehm K10 桥接、NVFP4 双级缩放、LeetGPU 30 题对齐、全站 SVG 防重叠与字号 ≥ 9px、Labs 1:1 重组为 `ch00`–`ch13` 且全补 `cudaGetLastError()` | `done` | 14 个独立 Lab 文件与 14 章 1:1 对齐 + 全站数字与样式统一 |
| `C-M5-3` | 升级 `audit.py` 新增 Checks 10–14（HTML 裸反引号与转义、JS 动态 SVG 字号与 CSS token、SVG 文本溢界估算、Lab 完整性与错检检查、全站数字一致性） | `done` | `audit.py` 14/14 强检 `FAIL = 0, WARN = 0` + `node --check` 与 Python 实跑通过 |
