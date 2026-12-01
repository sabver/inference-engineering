# 操作说明：用 roadmap-sources.json 在 NotebookLM 建笔记本

这份文件是给**执行 agent**（Antigravity）看的。
目标：读取 [roadmap-sources.json](roadmap-sources.json)，在 NotebookLM 里建立 4 个笔记本，把对应来源加进去。

写于 2026-11-27。

---

## 0. 先读这段

- **输入文件是 `roadmap-sources.json`，不是这份 Markdown。** 这里只说怎么处理它
- **不要修改 `roadmap-sources.json`。** 它同时被 `roadmap-local.html` 使用
- **所有 `local` 路径都相对于项目根目录** `inference_engineering/`
- NotebookLM 的界面和限制随时可能和下面描述的不一样。**以 JSON 的语义为准**，界面对不上就按意图做，并在最后的报告里写明差异

---

## 1. 前置条件

| 项 | 要求 |
|---|---|
| 工作目录 | 项目根目录 `inference_engineering/` |
| 本地服务器 | 需要预览页面时：`python -m http.server 8778 --bind 127.0.0.1`。**只建笔记本的话不需要** |
| NotebookLM | 已登录。使用者有 Google AI Pro 订阅 |
| 文件可读 | JSON 里 `nb: "upload"` 的 38 个本地文件都应存在。开工前先校验一遍，见 §6 |

---

## 2. 数据结构

```
roadmap-sources.json
├── meta         说明与免责
├── notebooks[]  要建的 4 个笔记本：id / title / weeks / focus / sources[]
├── phases[]     学习阶段
├── weeks[]      12 周，每周引用 sources 里的 id
└── sources{}    资源字典，key 是 id
```

每个 source 的字段：

| 字段 | 含义 |
|---|---|
| `title` | 显示名。**用它作为 NotebookLM 里的来源名**（界面允许重命名时） |
| `kind` | `pdf` / `md` / `web` / `slides` / `video` / `code` |
| `local` | 项目内相对路径，可能没有 |
| `url` | 公开网址，可能没有 |
| **`nb`** | **决定怎么处理，见下表** |
| `note` | 备注。带 `★` 的是优先级高的 |

---

## 3. 按 `nb` 字段处理

这是整件事的核心规则。**只按 `nb` 决定动作，不要自己根据 `kind` 猜。**

| `nb` 值 | 数量 | 动作 |
|---|---|---|
| `url` | 29 | 用 `url` 字段作为**网站来源**添加。不要上传本地副本 |
| `upload` | 38 | 把 `local` 指向的文件**上传**为来源 |
| `youtube-on-page` | 4 | 打开 `url`，在页面上找视频链接。**找到就添加视频来源**；找不到就把网页本身作为来源，并在报告里标注 |
| `decide` | 4 | **跳过，不要添加。** 这是使用者自备的版权书，是否上传由他本人决定。在报告里列出清单，让他自己选 |

两条容易做错的：

- **同时有 `local` 和 `url` 的资源**（例如 scaling-book 的各章），`nb` 标的是 `url`。**走网址，不要上传本地 Markdown**——在线版有目录结构，解析质量更高，本地副本是给断网时看的
- **一份资源出现在多个笔记本里是正常的**，照加。但**同一个笔记本内要去重**（`sources[]` 里理论上不重复，加之前仍检查一次）

---

## 4. 执行步骤

对 `notebooks[]` 里的每一项，按顺序做：

1. **建笔记本**，名字用 `title` 字段，例如 `推理工程 1 · 定量基础`
2. **先加所有 `nb: "url"` 的来源**。网址加起来快，失败了也好重试
3. **再处理 `nb: "youtube-on-page"`**，按 §3 的规则
4. **最后上传 `nb: "upload"` 的文件**。这一步最慢，放最后
5. **跳过 `nb: "decide"`**
6. 记录这个笔记本实际加成了多少、哪些失败

四个笔记本是独立的，**可以按任意顺序做，但建议按 nb-1 → nb-4**，因为前面的笔记本使用者会先用到。

### 碰到来源数量上限怎么办

NotebookLM 对单个笔记本的来源数有上限，具体值随套餐变化。**如果加到一半超限**：

1. 停下，不要换个笔记本硬塞
2. 保留已加的，**优先保证 `note` 里带 `★` 的那些在里面**（它们是骨干，缺了会断链）
3. 在报告里写明：哪个笔记本超限、上限是多少、哪些没加进去
4. 建议使用者把该笔记本再拆一层（例如 nb-3 可拆成「批处理与 KV cache」和「投机解码与并行」）

---

## 5. 做完之后的验证

**不要只报告「全部添加成功」。** 来源加进去了不代表解析成功——PDF 可能只提取出目录，网页可能被挡。

对每个笔记本问一个检查问题，确认它**能引用到正确的来源**：

| 笔记本 | 检查问题 | 期望它引用到 |
|---|---|---|
| nb-1 定量基础 | prefill 和 decode 的瓶颈类型为什么不同？ | roofline.md 或 Efficiently Scaling 论文 |
| nb-2 硬件与 kernel | FlashAttention 相比朴素实现省掉了什么？ | FlashAttention 论文 |
| nb-3 serving 核心 | continuous batching 和按请求批处理的区别是什么？ | Orca 或 vLLM 论文 |
| nb-4 生产与多模态 | 推理服务的成本该怎么拆解？ | handbook 的基础设施部分 |

答案本身不用判对错——**看它有没有引用，以及引用的是不是对应的来源**。引用不到说明那份资料没解析进去，要查。

---

## 6. 开工前的自检

标签用 ASCII，避免 Windows 控制台把中文显示成乱码：

```bash
python -c "
import json,os
d=json.load(open('roadmap-sources.json',encoding='utf-8'))
s=d['sources']
miss=[(k,v['local']) for k,v in s.items() if v.get('nb')=='upload' and not os.path.exists(v['local'])]
noturl=[k for k,v in s.items() if v.get('nb') in ('url','youtube-on-page') and not v.get('url')]
dangling=[i for nb in d['notebooks'] for i in nb['sources'] if i not in s]
print('missing upload files:', miss or 'none')
print('url-kind without url:', noturl or 'none')
print('dangling refs:', dangling or 'none')
for nb in d['notebooks']:
    c={}
    for i in nb['sources']: c[s[i]['nb']]=c.get(s[i]['nb'],0)+1
    print(nb['id'], nb['title'], len(nb['sources']), c)
"
```

2026-11-27 的运行结果：三项检查均无问题。各笔记本的来源数分别是 13 / 18 / 22 / 7。

**`sources` 里共 75 份，但只有 59 份被四个笔记本引用。** 剩下 16 份是故意不加的：
次要公开课（11-868、15-779、CSE 234、CSE 599O、MIT 2024 存档）、选读论文（Attention Is All You Need、ZeRO、Switch Transformer、DeepSpeed Inference）、
重复的在线版入口、CNN 时代的 Sze survey，以及 4 份 `nb: "decide"` 的版权书。
**不要为了"用满"而把它们加进去。**

---

## 7. 最后输出的报告

写成 Markdown，包含：

1. **每个笔记本**：名字、链接、成功加入的来源数、失败清单（带原因）
2. **`decide` 类的 4 份清单**，告诉使用者这些被跳过了，是否加入由他决定
3. **`youtube-on-page` 的 4 份**：实际加的是视频还是网页
4. **验证结果**：§5 的四个检查问题，每个笔记本是否引用到了预期来源
5. **界面与本说明不一致的地方**（如果有）

---

## 8. 不要做的事

- 不要修改 `roadmap-sources.json` 或项目里任何其他文件
- 不要添加 `nb: "decide"` 的来源
- 不要把 JSON 里没有的资料自行加进去
- 不要为了凑满来源数而重复添加同一份资料
- 笔记本已存在时不要重复创建，先检查

---

## 相关文件

- [roadmap-sources.json](roadmap-sources.json) — 输入数据
- [roadmap-local.html](roadmap-local.html) — 人看的渲染版（需本地服务器）
- [ROADMAP.md](ROADMAP.md) — 路线说明与资料时效判断
- [books/README.md](books/README.md) · [papers/README.md](papers/README.md) — 本地资料的来源与阅读顺序
