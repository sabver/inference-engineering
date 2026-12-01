# 推理工程 · 论文包

31 篇，82 MB。下载于 2026-11-27，全部来自 arXiv 或 USENIX 开放获取。
目录按 [ROADMAP.md](../ROADMAP.md) 的周次分段，**文件夹顺序就是阅读顺序**。

ID 是用 arXiv API 按标题反查的，不是凭记忆写的；每篇下载后都用 `pdftotext` 比对过首页标题，31/31 对得上。

---

## 时间紧就读这 12 篇

打 ★ 的是骨干，缺了会断链：

★ `efficiently-scaling-transformer-inference` · `flashattention` · `flashattention-2`
★ `orca-continuous-batching` · `vllm-pagedattention` · `sglang-radixattention` · `sarathi-serve-chunked-prefill`
★ `distserve-pd-disaggregation` · `speculative-decoding-leviathan` · `eagle`
★ `smoothquant` · `awq`

---

## 01-foundations

对应路线第 2 周。

| 文件 | 说明 |
|---|---|
| `attention-is-all-you-need.pdf` | 1706.03762v7。**选读**，知道结构就够，不必细读 |
| ★ `efficiently-scaling-transformer-inference.pdf` | 2211.05102，Pope et al., MLSys 2023。**这是整个论文包里最该先读的一篇**——它把推理的 roofline 分析做成了方法论，和 `scaling-book/roofline.md` 互为正反面 |

## 02-attention-kernels

对应路线第 5 周。**必须按顺序读**，后一篇都在改前一篇的瓶颈。

| 文件 | 说明 |
|---|---|
| `online-softmax.pdf` | 1805.02867。147 KB 的小论文，但它是 FlashAttention 的数学前提。跳过它后面会看不懂 |
| ★ `flashattention.pdf` | 2205.14135。IO 感知的精确注意力 |
| ★ `flashattention-2.pdf` | 2307.08691。并行与工作划分。**CS336 的 A2 就是复现这篇** |
| `flashattention-3.pdf` | 2407.08608。异步与低精度，Hopper 专属 |
| `flashinfer.pdf` | 2501.01005，MLSys 2025 最佳论文。可定制的 attention engine，vLLM/SGLang 都在用 |

## 03-serving-scheduling

对应路线第 7 周。**整个推理工程的核心四篇都在这里。**

| 文件 | 说明 |
|---|---|
| ★ `orca-continuous-batching.pdf` | OSDI'22（USENIX 开放获取）。continuous batching / iteration-level scheduling 的原始出处。<br>**时效提示**：工程实现早被 vLLM 和 SGLang 超越，但要理解"为什么要按迭代而不是按请求调度"，这篇仍是最清楚的 |
| ★ `vllm-pagedattention.pdf` | 2309.06180，SOSP'23。PagedAttention 与块表 |
| ★ `sglang-radixattention.pdf` | 2312.07104。RadixAttention，前缀缓存的树结构做法 |
| ★ `sarathi-serve-chunked-prefill.pdf` | 2403.02310。chunked prefill——**解决 prefill 阻塞 decode 的关键一篇**，书里 Ch5 没展开 |

下面三篇是**分离部署**，归到路线第 9 周和并行一起读：

| 文件 | 说明 |
|---|---|
| ★ `distserve-pd-disaggregation.pdf` | 2401.09670，OSDI'24。把 prefill 和 decode 拆到不同机器，按 goodput 优化 |
| `splitwise.pdf` | 2311.18677，微软。同期的相位拆分工作，**和 DistServe 对读能看清这条路线的两种取舍** |
| `mooncake.pdf` | 2407.00079v5。KVCache 为中心的架构，Kimi 的生产系统。**是三篇里唯一讲了真实生产规模的** |

> 读完这一段应该能回答两件事：一个请求从入队到吐出第一个 token 经过哪些调度决策；以及 PD 分离为什么需要足够流量才划算。

## 04-speculative-decoding

对应路线第 8 周。

| 文件 | 说明 |
|---|---|
| ★ `speculative-decoding-leviathan.pdf` | 2211.17192，Google。draft-target 的原始论文 |
| `speculative-sampling-deepmind.pdf` | 2302.01318，DeepMind。同期独立工作，**和上面一篇对读能看清这套方法的数学保证** |
| `medusa.pdf` | 2401.10774。多解码头，不需要独立的草稿模型 |
| ★ `eagle.pdf` | 2401.15077。特征层面的不确定性，目前接受率最高的一类 |
| `lookahead-decoding.pdf` | 2402.02057。无草稿模型的并行解码 |

## 05-quantization

对应路线第 6 周。按时间顺序读能看清技术演进。

| 文件 | 说明 |
|---|---|
| `llm-int8.pdf` | 2208.07339。离群值问题的发现——**后面所有工作都在处理这个问题** |
| `gptq.pdf` | 2210.17323，ICLR'23。权重量化的二阶方法 |
| ★ `smoothquant.pdf` | 2211.10438。激活与权重间迁移量化难度，已进 TensorRT-LLM |
| ★ `awq.pdf` | 2306.00978v6。激活感知的权重量化。注意这是 MLSys 2024 版，标题已改为 "for On-Device LLM Compression" |
| `fp8-formats.pdf` | 2209.05433。NVIDIA/Arm/Intel 联合的 FP8 标准，Hopper 起的硬件基础 |

## 06-long-context-kv

对应路线第 10 周。

| 文件 | 说明 |
|---|---|
| `streamingllm.pdf` | 2309.17453，ICLR'24。attention sink 现象。**和 MIT 6.5940 的 Long Context 那讲是同一批作者** |
| `h2o.pdf` | 2306.14048v3。KV cache 的淘汰策略 |
| `kivi.pdf` | 2402.02750。KV cache 的 2-bit 非对称量化，对应 HF 文档里的 quantized cache |

## 07-parallelism

对应路线第 9 周。**这四篇是训练侧文献，只读和推理相关的部分。**

| 文件 | 说明 |
|---|---|
| `megatron-lm.pdf` | 1909.08053。**只读张量并行那一节**——推理的 TP 就是从这里来的 |
| `deepspeed-inference.pdf` | 2207.00032。推理专用，可全读 |
| `zero.pdf` | 1910.02054。**选读**。优化器状态分片是训练专属，推理用不到；读它只为理解显存分片的思路 |
| `switch-transformer.pdf` | 2101.03961。**选读**。MoE 背景，对应书 Ch5 的专家并行 |

---

## 没收录的

- **NVIDIA Dynamo、TensorRT-LLM** — 没有论文，看官方文档和代码
- **Mirage / MPK（mega kernel）** — 太新，先看 GPU MODE Lec 79 的讲解
- **TVM、ML 编译器** — 另一条支线，不在这条路线的主干上
- **Medusa/EAGLE 的后续版本（EAGLE-2/3 等）** — 迭代很快，跟 arXiv 比存本地划算

## 复现

```bash
# arXiv（把 ID 换掉即可）
curl -L -o flashattention.pdf "https://arxiv.org/pdf/2205.14135"

# Orca（USENIX 开放获取）
curl -L -o orca-continuous-batching.pdf "https://www.usenix.org/system/files/osdi22-yu.pdf"
```

arXiv API 建议请求间隔 3 秒以上。
