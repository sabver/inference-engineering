# GPU 与 CUDA 算子工程教程 · 建设规格（独立入口）

本文件是 `cuda-tutorial/` 的**交接与建设规格**。本教程与仓库根目录下的 `tutorial/`（推理工程教程）**完全独立、零耦合**，共用项目根目录的 `serve.py` 启动，但拥有独立入口 `http://127.0.0.1:8778/cuda-tutorial/`、独立样式、独立进度存储（`cuda-tutorial-*`）和独立实验代码。

最后更新：2026-12-08（M4 14 章重构 + M5 全站深度技术审计修复完成）。

---

## 1. 目标与边界

**读者**：有通用编程与基础线性代数经验的工程师，想系统打通 **GPU 硬件直觉 → CUDA C++ / PTX / CuTe / Triton 算子编写 → 性能调优闭环**。

**双实战目标**：
1. **通关 [LeetGPU](https://leetgpu.com)**：系统解决平台 Easy → Medium → Hard 共 30 道核心题型，并支持 CUDA / Triton / CuTe DSL 多赛道对照。
2. **读懂并复现 [LeetCUDA (`xlite-dev/LeetCUDA`)](https://github.com/xlite-dev/LeetCUDA)**：逐章拆解 `kernels/` 下的现代大模型核心算子（`elementwise` → `reduction` / `softmax` / `rms-norm` / `layer-norm` → `sgemv` / `sgemm` → `hgemm` WMMA/MMA/CuTe → `flash-attn` → `fp8_gemm` / `fp4` / `openai-triton`）。

**不做什么**：
- **不做复习模块**：不建 `review.html`、`english.html`、`NN.data.js` 概念抽卡、中译英训练或强制字数费曼作文框；全部篇幅聚焦于**机制图解、逐阶代码 Diff、LeetGPU 题解与 LeetCUDA 源码拆解**。
- **不碰 `tutorial/`**：绝不修改现有推理工程教程的任何文件；仅通过相对链接引用 `../books/`、`../papers/` 等只读原始资料。
- **不做无构建依赖外的外部框架**：纯静态 HTML + 原生 JS + 手写 Inline SVG，无 Node/Webpack。

---

## 2. 目录结构

```text
cuda-tutorial/
  PLAN.md                     本文件
  TODO.md                     分里程碑任务单
  index.html                  独立首页（阶段导航、LeetGPU 进度、LeetCUDA 地图）
  audit.py                    全量静态质检脚本（14 项强检：结构、SVG、安全、Lab、数字一致性）
  app/
    tutorial.css              全局样式与图表配色 token（支持明/暗主题切换）
    tutorial.js               顶栏导航、主题切换、进度存储（cuda-tutorial-progress）、Widget 挂载
    code-hl.js                零依赖 VS Code 风格着色器（CUDA C++ / PTX / Python / Bash + Diff 高亮 + 一键复制）
    toc.js                    章节与附录目录真相源
    concepts-play.js          附录 F 8 个互动推演引擎
    widgets/                  原生 JS 交互组件（W1–W13）
  ch/
    00-gpu-architecture.html  ... 13-nsight-profiling.html（全书 14 章正文）
    A-glossary.html           附录 A：GPU/CUDA 46 条核心双语术语表
    B-leetgpu-map.html        附录 B：LeetGPU 30 道核心题 × 章节通关对照表
    C-leetcuda-guide.html     附录 C：LeetCUDA 目录导读与 17 条命名黑话词典
    D-hardware-ptx-ref.html   附录 D：硬件规格与 PTX / ncu 案头速查卡
    E-env-setup.html          附录 E：LeetGPU 网页轨 + 本地 RTX 4070 / Colab 环境指南
    F-concepts.html           附录 F：3Blue1Brown 23 个核心概念可视化微教程
  labs/
    ch00_device_query.cu      ... ch10_flashattention_minimal.cu（11 个独立可编译 .cu 实验）
    ch11_fp8_nvfp4_lab.py     Ch11 低精度 FP8 / NVFP4 双级缩放纯 Python 实测
    ch12_triton_gemm_lab.py   Ch12 Triton Fused Softmax + Autotuned GEMM 实测
    ch13_profile_playbook.sh  Ch13 nsys / ncu 6 指标剖析一键复现脚本
```

---

## 3. 核心教学法原则：按认知卡点选择主心智模型（绝不机械套模板）

本教程借鉴五套经典硬核教学心智模型，但**不要求每章硬凑五套，也不允许所有章节机械套用同一副模具**。动笔写每一章前，必须先诊断**读者在这一章真正卡在哪里**，然后选定最对口的 **1 个主心智模型**来决定本章叙事结构：

| 心智模型 | 适用认知卡点 | 本教程落点 | 叙事结构要求 |
| :--- | :--- | :--- | :--- |
| **1. Diátaxis 文档四象限** | 防体裁串味（全站边界纪律） | 全站分工：正文章节（Tutorial + Explanation）、附录 E（How-to）、附录 A/B/C/D（Reference）、附录 F（概念微教程），考据收进页尾抽屉 | 保持全站生效；不在正文堆砌环境安装步骤或冗长词典定义 |
| **2. OSTEP（Crux 试错破案）** | **反直觉硬件陷阱**（直觉并行写法撞上硬件墙） | **Ch01**（合并访存）、**Ch02**（Bank Conflict）、**Ch03**（Reduction 与 Histogram 原子竞争）、**Ch09**（Hopper/Blackwell & Stream-K）、**Ch10**（FlashAttention） | 朴素代码现场撞墙 → `.crux` 锁定核心矛盾 → 暴露新瓶颈 → 逼出真解法 |
| **3. 3Blue1Brown（Concrete → Visual → Formal）** | **算法 / 数学抽象直觉断层**（想不通凭什么成立） | **附录 F 全页**；**Ch04**（Prefix Sum / Scan）、**Ch05**（Online Softmax & Welford）、**Ch08**（CuTe Layout 代数）、**Ch11**（FP8 / NVFP4 二进制手算与块缩放） | **绝不先扔定义或先写慢代码**：先拿 4–8 个具体数字手算 → 视觉/交互直觉 → 通用公式 → CUDA 落地 |
| **4. Build-to-Understand（Zero to Hero）** | **单一算子逐阶榨干硬件极限** | **Ch06**（SGEMM 10 阶）、**Ch07**（HGEMM：WMMA → MMA PTX → `cp.async` → Swizzle）、**Ch12**（Triton 4 阶慢爬） | 全章只围绕**同一份活代码**连续做最小绿色 Diff，同一张记分牌推到硬件上限 |
| **5. Whole Game（Top-Down 剥洋葱）** | **宏观心智定位 & 黑盒诊断决策** | **Ch00**（GPU 性能坐标系总览）、**Ch13**（Nsight `nsys`/`ncu` 真实病历诊断） | 先看全局剖面 / 完整真实慢报告，再自顶向下逐层剥病灶、验证整张报告变绿 |

### 3.1 章节结构契约（弹性眉标 + 硬性底线）

为了不让所有章节被强制塞进 `OSTEP` 模具，每章保留 5 个主体 `<section>`（`s-scene`、`s-mech`、`s-quant`、`s-limits`、`s-lab`）+ 页尾折叠 `s-basis`，但**允许通过 `data-eyebrow="..."` 自定义每个段落的眉标**，使每章的阅读节奏贴合它所选的主心智模型（例如 3Blue1Brown 章节使用 `01 · 具体小例子` → `02 · 视觉直觉` → `03 · 公式与代码落地`；Whole Game 章节使用 `01 · 全局坐标系` → `02 · 硬件解剖` → `03 · 定量速算`）：

| 块 | 标记 | 硬性要求 |
| :--- | :--- | :--- |
| **章头 + 记分牌** | `<header class="ch-head">` + `<div class="scoreboard">` | 一句话核心问题 + 标注本章所选**主心智模型** + 核心定量指标记分牌 |
| **第 1 段** | `<section class="s-scene" id="s-scene">` | 按主模型切入：OSTEP 用朴素代码撞墙 + `.crux`；3B1B 用 4–8 个具体数字 + `.crux`；Whole Game 用全局现象/病历 + `.crux` |
| **第 2 段** | `<section class="s-mech" id="s-mech">` | 至少 1 张主题适配 Inline SVG 机制图 + 交互组件（如本章规划 `W*`） |
| **第 3 段** | `<section class="s-quant" id="s-quant">` | 公式推导（`.calc`）+ 最小化绿色 Diff 代码（`<span class="code-add">`） |
| **第 4 段** | `<section class="s-limits" id="s-limits">` | 至少 1 张显式权衡/对比图 + 明确说清在什么条件下该技巧失效或反噬 |
| **第 5 段** | `<section class="s-lab" id="s-lab">` | **LeetGPU 通关轨**（题目与边界陷阱）+ **LeetCUDA 精读轨**（目录与关键代码）+ **本地 `.cu` 验证点（`.verify`）** |
| **考据抽屉** | `<details class="ref-drawer">`（内含 `.s-basis`） | 列出本章主源/辅源的**精确深链**（具体文章、文档章节锚点 `#...`、GitHub 具体 `tree/`/`blob/` 路径、论文 arXiv 或本地 PDF `#page=N`），**严禁只链站点首页或仓库根目录**（由 `audit.py` 第 8 项自动强检）；并统计 `[判断]` 数量 |

---

## 4. 图表与代码规范

1. **Inline SVG 硬性约定**（`audit.py` 自动强检）：
   - 必须有 `viewBox` 与 `aria-label`，禁止写死 `width` / `height` 属性。
   - 颜色只许用 CSS token（`--fig-ink` / `--fig-muted` / `--fig-line` / `--fig-surface` / `--fig-a` / `--fig-b` / `--fig-c` / `--fig-good` / `--fig-warn` / `--fig-bad`），禁止硬编码 hex，保证暗色主题正常可读。
   - 所有绘制图形须带显式 `fill`（含 `fill="none"`）。
   - 渲染后图内文字 ≥ 9 px（按 `min-width: 40rem` ≈ 640 px 下界折算：720 宽 `viewBox` 下 `font-size ≥ 10.2`）。
   - 每张 `<figure class="fig" id="fig-NN-K">` 必须带 `<figcaption><b>图 N-K</b> 标题 <span class="fig-read">一句话解读</span></figcaption>`。
2. **代码着色与 Diff**：
   - 统一引入 `../app/code-hl.js`，使用 `<code class="lang-cuda">`、`lang-ptx`、`lang-python`、`lang-bash`。
   - 演进版本中仅对关键新增行包裹 `<span class="code-add">...</span>`，避免整段代码无重点。
3. **硬件基准**：
   - 本地参考卡沿用实测硬件 **RTX 4070（12 GB GDDR6X，Ada Lovelace SM 8.9，46 SM，504 GB/s，29.15 FP32 TFLOPS / 58.3 FP16 Dense Tensor TFLOPS [FP32 累加] / 116.6 TF [FP16 累加]）**；涉及数据中心卡（L4 / A100 / H100 / B200）时一律标明卡型与官方口径。

---

## 5. 全书里程碑

| 里程碑 | 范围 | 目标 |
| :--- | :--- | :--- |
| **M0 骨架** | `PLAN.md`、`TODO.md`、`index.html`、`app/`、`audit.py` + 附录 B / C / E / F（首批概念） | 独立入口可打开、主题/高亮/审计闭环跑通 |
| **M1 第一批（Phase 0）** | **Ch00–Ch02** + `W1–W3` + `labs/ch00–ch02` | 通关 LeetGPU 全部 Easy + Transpose/Conv，掌握 `elementwise/` |
| **M1 第二批（Phase 1）** | **Ch03–Ch05** + `W4–W5` + `labs/ch03–ch05` | 通关 LeetGPU Medium 主力（Reduction/Scan/Histogram/Softmax），掌握 `reduction/` `softmax/` `rms-norm/` `layer-norm/` `sgemv/` |
| **M2（Phase 2）** | **Ch06–Ch09** + `W6–W8` + `W12` + `labs/ch06–ch09` | 通关 LeetGPU FP32/FP16 GEMM & CuTe 赛道，打通 `sgemm/` & `hgemm/`，掌握 Hopper/Blackwell & Stream-K |
| **M3–M4（Phase 3 + 教学重构）** | **Ch10–Ch13** + `W9–W11` + `W13` + `labs/ch10–ch13` + 附录 A / D + 附录 F 完整补全 | 14 章零跳步 + 全书 `.self-check` 微卡，通关 LeetGPU 30 题 & `flash-attn/` `fp8_gemm/` `ncu` 闭环 |
| **M5（全站深度审计加固）** | 全书 14 章 + 6 附录 + 13 Widget + 14 个 Lab 1:1 对齐 + `audit.py` 14 项强检 | 修复全站 P0–P3 全部技术/数值/SVG/交互/安全缺陷，14/14 质检 0 FAIL 0 WARN |
