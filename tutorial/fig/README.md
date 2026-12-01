# 画图速查

画图前读这页，完整规范见 [PLAN.md](../PLAN.md) §7。下面两个样板直接复制改。

---

## 硬规则

1. **手写 inline SVG**，写在章节 HTML 里，不外链不建库
2. **必带 `viewBox`**，不写 `width`/`height`，外层包 `<figure class="fig">`
3. **颜色只能用 CSS 变量**，不许写死 hex。可用的 10 个 token：
   `--fig-ink` `--fig-muted` `--fig-line` `--fig-surface`
   `--fig-a` `--fig-b` `--fig-c` `--fig-good` `--fig-warn` `--fig-bad`
4. **每个形状都要有显式 `fill`**（`fill="none"` 也算）。漏了在暗色主题会变黑块
5. **文字最小 11（viewBox 单位）**，不许只靠颜色区分含义，同时用形状或虚实
6. **viewBox 要给最外层标签留余量**，标签被裁是常见错误
7. 宽图包 `<div class="fig-scroll">`，页面本身不许横向滚动
8. **每张图必须有 `fig-read` 一句话解读**，跳着读的人靠它理解

### 权衡曲线的额外要求

- 两个轴**必须有真实单位**（ms、tokens/s、GB、$/1M tokens），不画无量纲示意曲线
- **必须标出拐点或甜区** —— 那才是工程上有用的信息
- 刻度上的数字要和正文里的算例对得上

---

## 样板一：机制图

讲数据流动、谁等谁、什么时候动。

```html
<figure class="fig" id="fig-00-0">
<svg viewBox="0 0 720 240" role="img" aria-label="三个阶段依次处理，中间有一次等待">
  <!-- 阶段框 -->
  <rect x="20"  y="70" width="170" height="70" rx="9"
        fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.5"/>
  <rect x="275" y="70" width="170" height="70" rx="9"
        fill="var(--fig-surface)" stroke="var(--fig-a)" stroke-width="2"/>
  <rect x="530" y="70" width="170" height="70" rx="9"
        fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.5"/>

  <!-- 标题与副标题（两行分开写，不要指望自动换行） -->
  <text x="105" y="100" text-anchor="middle" font-size="15" fill="var(--fig-ink)">阶段一</text>
  <text x="105" y="121" text-anchor="middle" font-size="12" fill="var(--fig-muted)">做了什么</text>
  <text x="360" y="100" text-anchor="middle" font-size="15" fill="var(--fig-ink)">阶段二</text>
  <text x="360" y="121" text-anchor="middle" font-size="12" fill="var(--fig-muted)">瓶颈在这里</text>
  <text x="615" y="100" text-anchor="middle" font-size="15" fill="var(--fig-ink)">阶段三</text>
  <text x="615" y="121" text-anchor="middle" font-size="12" fill="var(--fig-muted)">做了什么</text>

  <!-- 箭头：实线=数据流，虚线=等待/反馈 -->
  <defs>
    <marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
      <path d="M0,0 L10,5 L0,10 z" fill="var(--fig-muted)"/>
    </marker>
  </defs>
  <line x1="190" y1="105" x2="268" y2="105" stroke="var(--fig-muted)" stroke-width="2" marker-end="url(#ah)"/>
  <line x1="445" y1="105" x2="523" y2="105" stroke="var(--fig-muted)" stroke-width="2" marker-end="url(#ah)"/>
  <text x="229" y="95" text-anchor="middle" font-size="11" fill="var(--fig-muted)">标注流了什么</text>

  <!-- 强调说明 -->
  <text x="360" y="175" text-anchor="middle" font-size="12" fill="var(--fig-a)">这一步要等上一步全部做完</text>
</svg>
<figcaption>
  <b>图 0-0</b> 样板：机制图
  <span class="fig-read">这张图在说：阶段二必须等阶段一结束才能开始，所以它决定了总耗时。</span>
</figcaption>
</figure>
```

**要点**：`<defs>` 里的 marker `id` 在同一页面必须唯一，多张图就写 `ah-00-1`、`ah-00-2`，否则后面的图会复用前面的箭头颜色。

---

## 样板二：权衡曲线

一个量上去、另一个下来。本教程最重要的一类图。

```html
<figure class="fig" id="fig-00-9">
<svg viewBox="0 0 720 360" role="img" aria-label="batch size 增大时吞吐上升而单 token 延迟变差，中间有一个甜区">
  <!-- 坐标轴（给四周留足标签空间：左 70、下 50、上 30、右 30） -->
  <line x1="70" y1="300" x2="690" y2="300" stroke="var(--fig-line)" stroke-width="1.5"/>
  <line x1="70" y1="40"  x2="70"  y2="300" stroke="var(--fig-line)" stroke-width="1.5"/>

  <!-- 轴标题：必须带单位 -->
  <text x="380" y="342" text-anchor="middle" font-size="13" fill="var(--fig-muted)">batch size（并发请求数）</text>
  <text x="18" y="170" font-size="13" fill="var(--fig-muted)" transform="rotate(-90 18 170)" text-anchor="middle">吞吐 tokens/s</text>

  <!-- 刻度：数字要和正文算例对得上 -->
  <g font-size="11" fill="var(--fig-muted)">
    <text x="70"  y="318" text-anchor="middle">1</text>
    <text x="225" y="318" text-anchor="middle">8</text>
    <text x="380" y="318" text-anchor="middle">32</text>
    <text x="535" y="318" text-anchor="middle">64</text>
    <text x="690" y="318" text-anchor="middle">128</text>
    <text x="62"  y="304" text-anchor="end">0</text>
    <text x="62"  y="175" text-anchor="end">2k</text>
    <text x="62"  y="46"  text-anchor="end">4k</text>
  </g>

  <!-- 曲线 A：吞吐（实线） -->
  <path d="M70,295 C180,250 260,150 380,110 C480,80 600,66 690,62"
        fill="none" stroke="var(--fig-a)" stroke-width="2.5"/>
  <!-- 曲线 B：单 token 延迟（虚线，示意第二个量） -->
  <path d="M70,285 C180,280 260,268 380,240 C480,205 600,130 690,55"
        fill="none" stroke="var(--fig-b)" stroke-width="2.5" stroke-dasharray="7 5"/>

  <!-- 甜区：必须标 -->
  <rect x="330" y="40" width="100" height="260" fill="var(--fig-good)" opacity="0.10"/>
  <line x1="380" y1="40" x2="380" y2="300" stroke="var(--fig-good)" stroke-width="1.5" stroke-dasharray="4 4"/>
  <text x="380" y="32" text-anchor="middle" font-size="12" fill="var(--fig-good)">甜区：吞吐已接近饱和，延迟还没恶化</text>

  <!-- 图例：线型和颜色同时区分 -->
  <g font-size="12">
    <line x1="430" y1="150" x2="465" y2="150" stroke="var(--fig-a)" stroke-width="2.5"/>
    <text x="472" y="154" fill="var(--fig-ink)">吞吐（左轴）</text>
    <line x1="430" y1="175" x2="465" y2="175" stroke="var(--fig-b)" stroke-width="2.5" stroke-dasharray="7 5"/>
    <text x="472" y="179" fill="var(--fig-ink)">单 token 延迟</text>
  </g>
</svg>
<figcaption>
  <b>图 0-9</b> 样板：权衡曲线
  <span class="fig-read">这张图在说：batch 加到 32 左右吞吐就基本吃满了，再往上只换来延迟变差。</span>
</figcaption>
</figure>
```

**注意**：上面曲线的形状是**样板示意**，真图的数据必须来自实测或可复现的算式（PLAN §9.1）。
画真图时在 `figcaption` 里注明数据来源，或在正文给出算式。

---

## 自查

- [ ] 有 `viewBox`，没有写死 `width`/`height`
- [ ] 所有颜色都是 `var(--fig-*)`
- [ ] 每个形状都有显式 `fill`
- [ ] `marker` 的 id 在本页唯一
- [ ] 最外层标签没被 viewBox 裁掉
- [ ] 有 `fig-read` 一句话解读
- [ ] 权衡图：两轴有单位、标了拐点或甜区
- [ ] 暗色主题下看一遍
- [ ] 窄屏（400px）下不撑破页面
