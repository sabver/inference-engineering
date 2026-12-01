# 推理工程学习路线

**版本：2026-11-27。** 这个方向半年就能让一份资料的细节失效，所以每条都标了时效判断。

---

## 零、先说该跳过什么

资料不是越多越好。下面这些要么过时、要么和推理工程的目标不对口，**按这个清单砍掉能省一半时间**。

### 明确过时

| 资料 | 问题 | 处置 |
|---|---|---|
| `books/commercial/PMPP-1st-edition-2010.pdf` 的架构章节 | 2010 年，Tesla / Fermi 时代。**没有 Tensor Core**——而"衡量推理算力只看 Tensor Core"是书 Ch3 的前提 | 只读 thread/block、shared memory、coalescing、occupancy 这几章；架构和性能数字全部作废 |
| 同书的 OpenCL 章节 | OpenCL 在今天的 NVIDIA 推理栈里不用 | 整章跳过 |
| `books/commercial/Sze-...-BOOK-SAMPLE-59p.pdf` | 残本，59 页停在第 2 章 | 删了也不影响，免费 survey 覆盖面更大 |
| HF `llm_optims` / `kv_cache` 的 v4.41 / v4.47 / v4.51 文档页 | 搜索经常把旧版本排在前面，API 已变 | 只认 `/docs/transformers/main/` 路径 |
| CS336 **Spring 2025** 页面 | 无录播链接，且 Lecture 3 之后的顺序和标题都变了 | 用 Spring 2026（有公开 YouTube playlist） |

### 不过时，但目标不对口

| 资料 | 为什么不看 |
|---|---|
| `free/Sze-...-Tutorial-Survey.pdf` 的 CNN 加速器细节 | **这是 2017 年的 CNN 时代文献，没有 Transformer、没有 attention、没有 KV cache。** 它的价值只在"硬件—dataflow—能耗"这套看问题的视角，读完第 2–3 章建立视角就停，不要深挖脉动阵列和 CNN dataflow 分类 |
| MIT 6.5940 的 Pruning/Sparsity、NAS、MCUNet、TinyEngine | TinyML 血统。剪枝和 NAS 在 LLM 推理里基本不是主流手段，结构化稀疏实际用得很少 |
| CS336 的 A1 / A3 / A4 / A5，以及 Lec 9、11、13–17 | scaling law、数据清洗、post-training、alignment——都是训练侧，和推理无关 |
| CMU 11-868 的 Minitorch 作业 | 教学价值高但耗时极大；HW7 还需要 TPU v5e |
| Ultra-Scale Playbook 的训练专属部分 | ZeRO 优化器状态分片、梯度累积这些推理用不到。只取 GPU 显存分析、profiling、kernel fusion、并行基础 |
| Berkeley 的 LLM Agents / Agentic AI MOOC | 是 agent 方向，不是推理系统 |

### 状态提醒

- **MLSysBook Vol2 是 preview 状态**，内容还在改。Vol1 稳定。
- **CMU 15-442 Spring 2026 已结课**（1/12–4/30）。slides 全公开，**但从来没有录播**。
- **MIT 6.5940 Fall 2026 正在进行**（9/10–12/13），部分 slides 和视频还没放。缺的用 [2024 Fall 存档](https://hanlab.mit.edu/courses/2024-fall-65940) 补，但 2024 版没有 "LLM Quantization and Deployment" 和 "Long Context LLM" 这两讲。
- **《Inference Engineering》的 Ch3 会最先过时**。它写在 Blackwell 刚发、Rubin 未发的时点，代际那节半年后就要对照 NVIDIA 官方规格重读。

### 一条总的时效规律

```
书  ←1~2年←  论文  ←3~6月←  课程 slides  ←同步←  引擎源码 / GPU MODE
```

所以分工是固定的：**术语和判断看书，系统设计看课程 slides，最前沿看源码和 GPU MODE。** 任何一头偏了都会出问题——只看书会落后一年，只看源码会没有框架。

---

## 一、主干与分工

| 角色 | 资料 | 为什么是它 |
|---|---|---|
| **骨架** | 《Inference Engineering》(2026) + `复习台` | 唯一覆盖 Ch6 多模态和 Ch7 生产的资料，学院课都不讲这两块 |
| **定量方法** | `web-books/scaling-book/` | 书里 ops:byte 只给结论不给推导，roofline 这套必须在这里补 |
| **术语展开** | `web-books/llm-inference-handbook/` | 58 篇，和书的 Ch5 / Ch7 几乎一一对应 |
| **系统设计** | CMU 15-442 Spring 2026 slides | continuous batching / PagedAttention / RadixAttention / speculative decoding 讲得最系统 |
| **动手** | CS336 A2（Triton 写 FlashAttention-2）+ MIT 6.5940 Lab 4/5 | 公开、可自学、有标准答案 |
| **前沿** | GPU MODE 频道 + vLLM / SGLang 源码 | 讲者基本都是项目作者本人 |

书是地图不是课本：193 页正文约 110 个小节，平均每节不到两页。

---

## 二、12 周计划

每周三件事：**读**（建立概念）、**看**（补深度）、**做**（证明学会了）。过关标准写在最后一列——答不上来就别进下一周。

### 第 1–3 周：建立定量直觉

| 周 | 读 | 看 | 做 | 过关 |
|---|---|---|---|---|
| **1** 词汇与基线 | 书 Ch0 + Ch1；handbook `llm-inference-basics/`、`getting-started/` | — | 装 vLLM 跑通一个模型，测出 TTFT / TPOT / 吞吐三个数，存成基线 | 能解释为什么 prefill 和 decode 的瓶颈类型相反 |
| **2** roofline | **scaling-book `roofline.md` + `transformers.md`**；书 Ch2 的 ops:byte 节 | CS336 Lec 2（资源核算） | 写一个脚本：输入模型配置和 batch/seq，输出 KV cache 显存、算术强度、瓶颈判定；和第 1 周实测对比 | 手算结果和实测在同一量级，差异能解释 |
| **3** 硬件 | 书 Ch3；scaling-book `gpus.md` | — | 查自己那张卡的官方规格，算出它的 ops:byte 比 | 知道自己的卡在什么 batch size 以下是 memory bound |

> 第 2 周是整条路线的地基，宁可多花一周。`free/Sze-...-Tutorial-Survey.pdf` 第 2–3 章可以在这里穿插读，只为建立能耗视角。

### 第 4–6 周：下到 kernel 层

| 周 | 读 | 看 | 做 | 过关 |
|---|---|---|---|---|
| **4** CUDA 基本功 | `free/NVIDIA-CUDA-C-Programming-Guide.pdf` 前 6 章；PMPP 第 1 版只读并行基本功那几章 | CS336 **Lec 6 Kernels, Triton**；GPU MODE 的 GPU 基础几期 | 写一个 fused kernel（RMSNorm 或 softmax），和 PyTorch 原生对比 | 能说清 coalescing 和 occupancy 怎么影响你那个 kernel |
| **5** FlashAttention | 书 Ch2「优化注意力」节 | GPU MODE **Lec 36 CUTLASS + FlashAttention 3** | **CS336 Assignment 2**：用 Triton 写 FlashAttention-2（仓库 `stanford-cs336/assignment2-systems` 公开） | 自己的实现正确，且能画出它为什么省显存带宽 |
| **6** 量化 | 书 Ch5 量化节；handbook `model-preparation/` | MIT 6.5940 **Quantization I/II** + **LLM Quantization and Deployment**（有录播） | MIT **Lab 4（量化）+ Lab 5（LLM 部署到笔记本）**；再按 HF `kv_cache` 文档实测量化 KV cache 的延迟拐点 | 做出 FP16 / INT8 / INT4 的「质量—显存—延迟」三角对比表，并能说出量化 KV 什么时候反而更慢 |

### 第 7–9 周：serving 系统核心

这三周是推理工程的真正主体。

| 周 | 读 | 看 | 做 | 过关 |
|---|---|---|---|---|
| **7** 批处理与缓存 | handbook `static-dynamic-continuous-batching.md`、`pagedattention.md`、`prefix-caching.md` | **15-442 Week 9 slides**（Continuous Batching / PagedAttention / RadixAttention） | 读 vLLM scheduler 源码，画出一个 request 从入队到吐出第一个 token 的完整路径 | 能解释 PagedAttention 的块表解决了什么浪费，以及 RadixAttention 和前缀缓存的区别 |
| **8** 投机解码 | 书 Ch5 投机解码节（draft-target / Medusa / EAGLE / n-gram）；handbook `speculative-decoding.md` | **15-442 Week 10**；GPU MODE **Lec 35 SGLang** + **Lec 40 FlashInfer** | 在自己环境开投机解码，测 accept rate 和端到端收益 | 能说出什么负载下投机解码反而变慢 |
| **9** 并行与分离 | 书 Ch5 并行/分离节；scaling-book **`inference.md` + `applied-inference.md`** + `sharding.md`；handbook `prefill-decode-disaggregation.md` | Ultra-Scale Playbook 的 TP / PP 章节 | 跑 TP=2 和 TP=4，测 scaling 效率，找出通信开始吃掉收益的点 | 能解释 PD 分离为什么需要足够流量才划算 |

### 第 10–12 周：长上下文、多模态、生产

| 周 | 读 | 看 | 做 | 过关 |
|---|---|---|---|---|
| **10** 长上下文与缓存层级 | 书 Ch5 长上下文 / KV 存哪儿 / 缓存感知路由；handbook `kv-cache-offloading.md`、`inference-routing.md` | MIT 6.5940 **Long Context LLM** | 把 KV cache offload 到 CPU，测长上下文下的延迟代价 | 知道 KV 该放显存、CPU 还是远端，依据是什么 |
| **11** 多模态 | **书 Ch6**（本地无替代资料，公开课也不讲） | — | 选一个方向（VLM 或 TTS）部署一遍，**重新设计它的延迟指标** | 能说清为什么 TTS 不该量 TTFT |
| **12** 生产 | **书 Ch7**；handbook `infrastructure-and-operations/` 全部 10 篇 | MIT 6.5940 **Guest Lecture II: Efficient Inference in Production**；Stanford MLSys Seminar 挑 2–3 期 | 写一份容量规划文档：给定 QPS 和 SLO，算出需要多少卡、什么配置、每百万 token 成本 | 成本估算能拆到「卡时 × 利用率 × token 速率」三项 |

---

## 三、六个交付物

学完的证据不是看完了多少，是这六样东西在不在：

1. **瓶颈估算脚本**（W2）——输入配置输出 roofline 判定
2. **一个自己写的 fused kernel**（W4）
3. **Triton 版 FlashAttention-2**（W5）
4. **量化三角对比表**（W6）
5. **vLLM 请求生命周期图**（W7）
6. **容量规划文档**（W12）

第 1、3、6 个最值得拿出去给人看。

---

## 四、学完之后

- **GPU MODE** 每周跟，这是唯一能持续同步前沿的渠道
- **CMU 15-779 的 reading list** 当论文地图照着读
- **MLSys / OSDI** 会议，工业界的真实数字在这里
- **vLLM 和 SGLang 的 release notes**——新技术往往先进代码再进论文

---

## 五、时间不够的最小路径

只有三周的话：

1. **scaling-book `roofline.md` + `inference.md` + `applied-inference.md`**（定量直觉）
2. **15-442 Week 9 + Week 10 slides**（serving 系统设计）
3. **handbook `inference-optimization/` 全部 12 篇**（术语和工程细节）

配书的 Ch2 和 Ch5 读。这个组合能让你看懂绝大多数推理优化的讨论，但写不出 kernel。

---

相关文件：[books/README.md](books/README.md) 是本地书籍清单和按章对应表；[papers/README.md](papers/README.md) 是 31 篇论文的阅读顺序；[README.md](README.md) 是配套的复习台。
