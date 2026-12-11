/* GPU 与 CUDA 算子工程教程 · 目录真相源（唯一注册表） */
window.CUDA_TOC = {
  phases: [
    { id: "p0", name: "Phase 0 · 硬件心智与执行模型（通关 LeetGPU Easy + Transpose / Conv）" },
    { id: "p1", name: "Phase 1 · 并行原语与 LLM 访存算子（通关 LeetGPU Medium 主力）" },
    { id: "p2", name: "Phase 2 · GEMM 炼金术、Tensor Core 与现代架构（打通 LeetCUDA SGEMM / HGEMM / CuTe）" },
    { id: "p3", name: "Phase 3 · 融合注意力、低精度、Triton 与 Profiling 闭环（冲击 Hard）" },
    { id: "px", name: "附录与实战索引" }
  ],
  chapters: [
    /* ── Phase 0（M1 第一批：已建） ── */
    {
      n: "00", phase: "p0", status: "built",
      title: "GPU 为什么这样设计：吞吐优先与延迟隐藏",
      file: "00-gpu-architecture.html",
      lg: "环境初探 · Vector Add",
      lc: "仓库导览 · PyTorch 绑定"
    },
    {
      n: "01", phase: "p0", status: "built",
      title: "SIMT 执行模型、线程索引与合并访存",
      file: "01-simt-coalescing.html",
      lg: "Easy 10+ 题 · float4 向量化",
      lc: "kernels/elementwise/"
    },
    {
      n: "02", phase: "p0", status: "built",
      title: "共享内存、Bank Conflict 与转置 / 卷积",
      file: "02-shared-memory-bank.html",
      lg: "Transpose · 1D/2D/3D Conv",
      lc: "Padding / Swizzle 铺垫"
    },

    /* ── Phase 1（M1 第二批：已建） ── */
    {
      n: "03", phase: "p1", status: "built",
      title: "Warp 原语、归约（Reduction）与直方图",
      file: "03-warp-reduce-histogram.html",
      lg: "Reduction · Dot · Histogram",
      lc: "reduction/ · sgemv/"
    },
    {
      n: "04", phase: "p1", status: "built",
      title: "前缀和（Scan）、排序与 Top-K / SpMV",
      file: "04-prefix-sum-sort-spmv.html",
      lg: "Prefix Sum · Sort · Top-K · SpMV",
      lc: "embedding/ · 稀疏模式"
    },
    {
      n: "05", phase: "p1", status: "built",
      title: "Safe Softmax、Online Softmax 与 RMSNorm",
      file: "05-online-softmax-rmsnorm.html",
      lg: "Softmax · Softmax Attention",
      lc: "softmax/ · layer-norm/"
    },

    /* ── Phase 2（M2：已建） ── */
    {
      n: "06", phase: "p2", status: "built",
      title: "SGEMM 10 阶演进：从 1% 到逼近 cuBLAS",
      file: "06-sgemm-optimization.html",
      lg: "Matmul FP32 · Batched GEMM",
      lc: "kernels/sgemm/"
    },
    {
      n: "07", phase: "p2", status: "built",
      title: "Tensor Core 实战：WMMA → MMA PTX → cp.async",
      file: "07-tensor-core-hgemm.html",
      lg: "GEMM FP16 冲榜",
      lc: "hgemm/wmma · hgemm/mma"
    },
    {
      n: "08", phase: "p2", status: "built",
      title: "CuTe Layout 代数从零到 GEMM（与 CuTe DSL）",
      file: "08-cute-layout-algebra.html",
      lg: "CuTe DSL 赛道",
      lc: "hgemm/cutlass/"
    },
    {
      n: "09", phase: "p2", status: "built",
      title: "Hopper / Blackwell 现代架构与 Stream-K 调度",
      file: "09-hopper-blackwell-streamk.html",
      lg: "H100 TMA/WGMMA · Stream-K",
      lc: "Aleksa Gordić · Colfax"
    },

    /* ── Phase 3（已建） ── */
    {
      n: "10", phase: "p3", status: "built",
      title: "从 Softmax Attention 到手写 FlashAttention",
      file: "10-flashattention.html",
      lg: "Hard · Multi-Head Attention",
      lc: "kernels/flash-attn/"
    },
    {
      n: "11", phase: "p3", status: "built",
      title: "低精度浮点（BF16 / FP8 / NVFP4）与块缩放算子",
      file: "11-low-precision-quant.html",
      lg: "RTX 4070 FP8 · 块缩放内核",
      lc: "FP8 / NVFP4 扩展"
    },
    {
      n: "12", phase: "p3", status: "built",
      title: "OpenAI Triton 从零到 GEMM 与 Fused Attention",
      file: "12-triton-from-zero.html",
      lg: "Triton 赛道横评 5 题",
      lc: "Triton 01–06 教程对照"
    },
    {
      n: "13", phase: "p3", status: "built",
      title: "Nsight Profiling（nsys / ncu）与算子调优闭环",
      file: "13-nsight-profiling.html",
      lg: "真机调优与实测病历",
      lc: "Benchmark 与 L2 调优"
    },

    /* ── 附录（A–F 全部已建） ── */
    {
      n: "A", phase: "px", status: "built",
      title: "附录 A · GPU / CUDA 双语术语表",
      file: "A-glossary.html",
      lg: "46 条全书双语词条", lc: ""
    },
    {
      n: "B", phase: "px", status: "built",
      title: "附录 B · LeetGPU 通关地图与勾选台",
      file: "B-leetgpu-map.html",
      lg: "30 道核心题索引", lc: ""
    },
    {
      n: "C", phase: "px", status: "built",
      title: "附录 C · LeetCUDA 导读与命名黑话词典",
      file: "C-leetcuda-guide.html",
      lg: "", lc: "kernels/ 全景图"
    },
    {
      n: "D", phase: "px", status: "built",
      title: "附录 D · 硬件规格与 PTX 指令速查卡",
      file: "D-hardware-ptx-ref.html",
      lg: "5 大 GPU · PTX / ncu 速查", lc: ""
    },
    {
      n: "E", phase: "px", status: "built",
      title: "附录 E · 刷题与真机环境指南（LeetGPU / RTX 4070 / Colab）",
      file: "E-env-setup.html",
      lg: "零配置 + 本地 nvcc", lc: ""
    },
    {
      n: "F", phase: "px", status: "built",
      title: "附录 F · 3Blue1Brown 全可视化核心概念（23 概念）",
      file: "F-concepts.html",
      lg: "覆盖 Ch00–Ch13 · 8 个互动实验", lc: ""
    }
  ]
};
