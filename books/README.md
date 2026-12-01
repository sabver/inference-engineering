# 推理工程 · 本地书架

配合《Inference Engineering》(Philip Kiely, Baseten Books, 2026) 主干阅读的外挂资料。
下载日期：2026-11-27。全部文件均为**作者或出版方自己公开免费发布**的版本。

```
books/
  free/            5 份 PDF，可直接阅读（官方免费发布）
  study-sheets/    MLSysBook 章节速记卡
  web-books/       只有网页版、没有官方 PDF 的两本，已取其 Markdown 源码离线保存
  commercial/      在售版权书，自备副本 —— 不属于上面的免费书架，见第三节
```

总占用约 263 MB。

---

## 一、已下载清单

### free/ — 完整 PDF

| 文件 | 大小 | 出处 | 许可 | 角色 |
|---|---|---|---|---|
| `Machine-Learning-Systems-Vol1.pdf` | 58 MB | Harvard CS249r，Vijay Janapa Reddi | CC BY-NC-SA 4.0 | **唯一一本正经的 MLSys 教科书**，Vol I = 基础篇 |
| `Machine-Learning-Systems-Vol2.pdf` | 76 MB | 同上，Volume II: Scaling ML Systems | CC BY-NC-SA 4.0 | 规模化篇。官网标注为 **preview 状态**，内容仍在变 |
| `Ultra-Scale-Playbook.pdf` | 13 MB | Hugging Face / nanotron 团队 | 见文件内 | 基于 **4000+ 次 scaling 实验、最多 512 张 GPU**。偏训练，但 GPU 显存/profiling/kernel fusion/并行这套基本功通用 |
| `Sze-Efficient-Processing-of-DNNs-Tutorial-Survey.pdf` | 6.3 MB | arXiv:1703.09039，Sze / Chen / Yang / Emer | arXiv 公开 | **Sze 那本书的免费前身论文**，硬件与 dataflow 那套方法论基本都在这里 |
| `NVIDIA-CUDA-C-Programming-Guide.pdf` | 4.7 MB | NVIDIA 官方文档 | NVIDIA 文档许可 | CUDA 语言、内存层级、执行模型的权威定义，可顶掉 PMPP 的语言参考部分 |

### study-sheets/ — 速记卡

`MLSysBook-StudySheets-Vol1.pdf`（1.8 MB）、`MLSysBook-StudySheets-Vol2.pdf`（2.0 MB）。
MLSysBook 官方出的按章浓缩页，复习用，不替代正文。

### web-books/ — 无官方 PDF，保存了 Markdown 源码

这两本官方只有网页版，站点和 GitHub release 里都确认没有 PDF。已把源码仓库拉下来，正文是干净的 Markdown，本地可直接读；想要排版效果仍建议开在线版。

**`scaling-book/`** — *How to Scale Your Model*，Google DeepMind JAX 团队
在线版：https://jax-ml.github.io/scaling-book

推理主线按这个顺序读：

| 文件 | 内容 |
|---|---|
| `roofline.md` | **All About Rooflines** — 整个推理工程最核心的定量直觉 |
| `tpus.md` / `gpus.md` | 硬件：TPU 与 GPU |
| `transformers.md` | Transformer 的数学与计算量 |
| `sharding.md` | 分片矩阵与通信代价 |
| `inference.md` | **Part 7 推理** |
| `applied-inference.md` | **Part 8 在 TPU v5e 上服务 LLaMA 3-70B** |
| `profiling.md` | 剖析 |
| `training.md` / `applied-training.md` | 训练侧 |
| `jax-stuff.md` / `conclusion.md` | JAX 实现、结语与延伸阅读 |

**`llm-inference-handbook/`** — *LLM Inference Handbook*
在线版：https://bentoml.com/llm/ ｜ `docs/` 目录为 CC BY 4.0
仓库已迁到 `modular/llm-inference-handbook`（原 `bentoml/`，下载时自动重定向）。
在线版另有两个本地读不到的交互工具：**GPU 显存计算器**和**推理成本计算器**。

`docs/` 七个目录，共 58 篇：

| 目录 | 篇数 | 内容 |
|---|---|---|
| `llm-inference-basics/` | 6 | 推理是什么、prefill/decode |
| `getting-started/` | 9 | 选 GPU、算显存、选引擎、选模型、自建 vs serverless |
| `model-preparation/` | 4 | 量化等上线前处理 |
| `model-interaction/` | 11 | 接口与调用侧 |
| `inference-optimization/` | 12 | **PagedAttention、投机解码、前缀缓存、KV offload、PD 分离、各种并行、压测** |
| `kernel-optimization/` | 6 | kernel 层优化 |
| `infrastructure-and-operations/` | 10 | **分布式推理、快速扩缩、可观测性、建设与维护成本** |

---

## 二、和《Inference Engineering》章节的对应

书负责**广度、术语和工程判断**（193 页正文、约 110 个小节，平均每节不到两页），深度和动手靠下面这些补。

| 书的章 | 本地补充 |
|---|---|
| **Ch0 Inference**（运行时/基础设施/工具三层） | handbook `llm-inference-basics/`；MLSysBook Vol1 的 model serving 章 |
| **Ch1 Prerequisites**（延迟预算、单位经济学、指标） | handbook `getting-started/`（算显存、选 GPU）+ `inference-optimization/llm-performance-benchmarks.md` |
| **Ch2 Models**（ops:byte、算术强度、优化注意力） | **scaling-book `roofline.md` + `transformers.md`** ← 书里这块只有几页，但它是全局地基，必须在这里补足 |
| **Ch3 Hardware**（GPU 结构、代际、互联、MIG） | scaling-book `gpus.md` / `tpus.md`；Sze 论文的硬件与 dataflow 部分；MLSysBook Vol1 硬件加速章 |
| **Ch4 Software**（CUDA、kernel 融合、引擎、压测剖析） | NVIDIA CUDA Guide；handbook `kernel-optimization/`；scaling-book `profiling.md` |
| **Ch5 Techniques**（量化·投机·缓存·并行·分离） | handbook `inference-optimization/` 全部 12 篇 + scaling-book `inference.md` / `applied-inference.md` + Ultra-Scale Playbook（并行基础）+ MLSysBook Vol1 模型压缩章 + Sze 论文（量化剪枝的硬件视角） |
| **Ch6 Modalities**（VLM/嵌入/ASR/TTS/图像/视频） | **本地无对应资料，书是唯一主力。** 公开课也基本不覆盖这块 |
| **Ch7 Production**（容器化、扩缩、多云、成本、可观测性） | handbook `infrastructure-and-operations/` 全部 10 篇；MLSysBook Vol1 MLOps 章 / Vol2 计算基础设施章 |

两处要注意：

- **Ch2 是最该补的一章。** 书里用 ops:byte 比讲瓶颈判定，但只给结论不给推导；`roofline.md` 把这套方法完整建起来。
- **Ch6、Ch7 是这本书的独有价值。** 多模态工程和生产基础设施，学院派课程几乎不讲，handbook 只覆盖 Ch7 的一部分。

---

## 三、commercial/ — 在售版权书

这三本是在售的商业出版物，不在上面的免费书架里，所以单独放一个目录。
文件名里带了核查结论（`BOOK-SAMPLE-59p`、`1st-edition-2010`），避免以后误用。

核查于 2026-11-27，用 `pdftotext` 拆开正文逐一确认，不是只看文件名：

| 文件 | 真实身份 | 完整性 | 可用性判断 |
|---|---|---|---|
| `Sze-Efficient-Processing-of-DNNs-BOOK-SAMPLE-59p.pdf` | Sze / Chen / Yang / Emer, 2020, Synthesis Lectures（ISBN 9781681738314 / 21 / 38 对得上） | **残本。只有 59 页，正文停在第 2 章 2.5 节、书内页码第 34 页**；目录列 Chapter 1–10，全书约 450 页 | **基本无用。** `free/Sze-...-Tutorial-Survey.pdf`（同一批作者的免费完整 survey）覆盖面比这 34 页更大。这个残本的额外价值只有一份目录 |
| `PMPP-1st-edition-2010.pdf` | *Programming Massively Parallel Processors*，Kirk & Hwu，**第 1 版**，ISBN 978-0-12-381472-2 | 完整，280 页含索引 | **架构部分过时 16 年。** 作者只有 Kirk 和 Hwu（第 3 版起才加 El Hajj）；推荐语写"Tesla 是当前一代架构"、展望"OpenCL 与 Fermi"。**没有 Tensor Core**——而"衡量推理算力只看 Tensor Core"是书 Ch3 的前提。<br>还能用：thread/block 模型、shared memory、memory coalescing、occupancy 这层并行基本功，十几年没变。<br>别采信：任何架构章节和性能数字 |
| `AI-Systems-Performance-Engineering-Fregly.pdf` | Chris Fregly, O'Reilly | 内容完整。**显示的 1710 页是假的**——calibre 7.4.0 从 EPUB 转的 PDF，`/Count 1709` 是转换产物，排版会偏难读 | **三本里最对口的一本。** 覆盖 CUDA kernel、PyTorch 编译器内部、分离式推理；推荐语来自 vLLM maintainer、GPU MODE 创始人、Chris Lattner。<br>来源是盗版站拷贝，元数据里还留着 `(for hio hio)` 水印串。正版在 O'Reilly 订阅里 |

要补齐的话，合法路径与免费替代：

| 书 | 合法获取 | 已有的替代 |
|---|---|---|
| PMPP | Elsevier 官方电子版 / O'Reilly 订阅 / 图书馆。**要第 4 版（2022）**，它才有 Ampere 章节和 DL 章节；第 5 版 2026 年出但各处日期不一致（2 月 / 6 月），买前确认 | `free/NVIDIA-CUDA-C-Programming-Guide.pdf` 覆盖语言与内存模型；动手看 GPU MODE 频道的 PMPP 系列（免费逐章）。PMPP 是 UIUC ECE408 教材，那门课历年讲义有公开版本可搜——**这条未核实当前可用性** |
| Sze | Springer / Morgan & Claypool 官方；机构订阅常已包含 | `free/Sze-...-Tutorial-Survey.pdf`，**方法论骨架基本都在里面** |
| Fregly | O'Reilly 订阅 | 无直接替代；和 Ultra-Scale Playbook + scaling-book 覆盖面有重叠 |

按章对应（补充第二节的表）：Fregly → Ch2 / Ch4 / Ch5；PMPP 第 1 版 → 仅 Ch4 的 CUDA 基本功那部分。

另外两本：

- **Chip Huyen《AI Engineering》** — 应用层综述，推理只占一小部分，不是这个方向的主力书，不用优先。它的目录我没核实到。
- 《Inference Engineering》本体 — 已在上一级目录。Goodreads 均分 4.23，但有读者指出 **GPU 和 kernel 方向的专家会觉得大部分内容偏浅**；官方页面也写明它**聚焦 NVIDIA GPU 和数据中心推理**。这和上面"书管广度、外挂管深度"的定位一致。

---

## 四、下载来源（可复现）

```bash
# MLSysBook 两卷（GitHub Release）
curl -L -o Machine-Learning-Systems-Vol1.pdf \
  "https://github.com/harvard-edge/cs249r_book/releases/download/vol1-v0.8.3%2Bvol2-v0.3.3/Machine-Learning-Systems-Vol1.pdf"
curl -L -o Machine-Learning-Systems-Vol2.pdf \
  "https://github.com/harvard-edge/cs249r_book/releases/download/vol1-v0.8.3%2Bvol2-v0.3.3/Machine-Learning-Systems-Vol2.pdf"

# Ultra-Scale Playbook（Hugging Face Space）
curl -L -o Ultra-Scale-Playbook.pdf \
  "https://huggingface.co/spaces/nanotron/ultrascale-playbook/resolve/main/The_Ultra-Scale_Playbook_Training_LLMs_on_GPU_Clusters.pdf"

# Sze 等人的免费 tutorial & survey
curl -L -o Sze-Efficient-Processing-of-DNNs-Tutorial-Survey.pdf "https://arxiv.org/pdf/1703.09039"

# NVIDIA CUDA C++ Programming Guide
curl -L -o NVIDIA-CUDA-C-Programming-Guide.pdf "https://docs.nvidia.com/cuda/pdf/CUDA_C_Programming_Guide.pdf"

# 速记卡
curl -L -O "https://github.com/harvard-edge/cs249r_book/releases/download/studysheets-latest/MLSysBook-StudySheets-Vol1.pdf"
curl -L -O "https://github.com/harvard-edge/cs249r_book/releases/download/studysheets-latest/MLSysBook-StudySheets-Vol2.pdf"

# 两本网页书的源码
curl -L -o scaling-book.zip "https://github.com/jax-ml/scaling-book/archive/refs/heads/main.zip"
curl -L -o llm-inference-handbook.zip "https://github.com/modular/llm-inference-handbook/archive/refs/heads/main.zip"
```

MLSysBook 的卷号带版本（`vol1-v0.8.3+vol2-v0.3.3`），在线版持续更新，过几个月想要新版就去
https://github.com/harvard-edge/cs249r_book/releases 看最新 tag。
