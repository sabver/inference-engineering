# Inference Engineering 复习台

为《Inference Engineering》(Philip Kiely, Baseten Books, 2026) 做的离线复习 web app：
按章节的**概念卡**、**交互图解**，以及**中译英 / 挖空填词**两种英语训练。

## 怎么打开

**方式一：双击 `index.html`**（最简单，纯静态、无需服务器）。

**方式二：本地起一个静态服务器**（如果双击后学习进度无法保存，用这个）：

```bash
python -m http.server 8777 --bind 127.0.0.1
```

然后浏览器打开 http://localhost:8777 。

**方式三：在线版**（手机 / 平板也能用，需要登录同一个 Claude 账号）：
https://claude.ai/artifact/J64avF6JBhoMhK289m6ASA

> 三个入口的学习进度各自独立保存在所在设备的浏览器 localStorage 里，不会互通。
> 「设置与数据」页可以导出 / 导入 JSON 做迁移。

## 里面有什么

| 内容 | 数量 |
|---|---|
| 章节（Ch0–Ch7） | 8 |
| 概念卡（英文术语 + 英文定义 + 中文释义 + 为什么重要） | 223 |
| 图解（其中 8 张可拖滑块交互） | 58 |
| 英语练习（概念定义句 / 技术说明长句 / 术语搭配） | 291 |
| 双语用语集（书末 Appendix A） | 212 |

## 功能

- **章节页**：本章概览（一句话总结 + 必须记住的几件事 + 小节脉络）、概念卡、图解、英语练习。
- **英语训练场**：
  - *中译英*——看中文写英文，提交后按「关键表达命中率 + 词面重合度」打分，参考答案里绿色＝你写到了、红色＝漏掉的实词，另有逐词对照。
  - *挖空填词*——给中文和英文句子，随机挖掉 2–7 个关键词（术语、缩写、连字符复合词、易错介词优先），支持单复数和时态的宽松判定。
  - 可按章节、句子类型、题量组卷，默认优先出没练过和分数低的题。
- **错题本**：低于 80 分自动进来，重练达标自动移出。
- **概念速记卡**：英→中 / 中→英两个方向，标记「模糊」的概念会被多抽到。
- **全局搜索**：`Ctrl+K` 或 `/` 唤起，搜概念、图解、术语。

## 内容说明

概念释义与例句由原书内容**改写与归纳**而成，供个人复习使用，不是原文摘录；
图解是按书中机制重绘的示意图，其中的参数以书中给出的数据为准
（如 H100 FP16 989 TFLOPS ÷ 3.35 TB/s ≈ ops:byte 295）。

## 文件结构

```
index.html          本地入口
artifact.html       在线版入口（内容与 index.html 相同，去掉 html/head/body 外壳）
app/
  styles.css        样式与 SVG 图元
  core.js           数据注册表、localStorage、工具函数
  exercise.js       翻译评分 + 挖空生成与批改
  views.js          各页面渲染
  boot.js           路由、侧边栏、全局搜索
  diagrams*.js      58 张图解（diagrams=全书地图/Ch0-2，2=Ch0-3，3=Ch4-5，4=Ch6-7）
data/
  ch0.js … ch7.js   各章：概览、小节、概念卡、练习题
  glossary.js       双语用语集
```

想加题或改释义，直接编辑 `data/` 下对应的章节文件即可，格式照抄现有条目。

## 配套资料

`books/` 放了外挂阅读材料（MLSysBook 两卷、Ultra-Scale Playbook、How to Scale Your Model、
LLM Inference Handbook 等，均为官方免费发布版）。
清单、按章对应关系和获取来源见 [books/README.md](books/README.md)。
学习路线与资料时效判断见 [ROADMAP.md](ROADMAP.md)，论文包见 [papers/README.md](papers/README.md)。

## 不随仓库分发的文件

以下材料受版权保护，需要自行获取后放到对应位置（已在 `.gitignore` 中排除）：

- `Inference Engineering.pdf` / `Inference_Engineering.m4b` —— 原书与有声书（Baseten Books）
- `books/commercial/` —— 商业书籍 PDF（仅在 [ROADMAP.md](ROADMAP.md) 中作为书目列出，教程正文不依赖）

缺少这些文件不影响 `index.html` 与 `tutorial/` 的使用。
