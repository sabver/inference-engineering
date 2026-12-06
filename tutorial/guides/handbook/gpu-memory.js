window.IEGuide.register("books/web-books/llm-inference-handbook/docs/kernel-optimization/gpu-architecture-fundamentals/gpu-memory.md", {
  title: "GPU 四级存储金字塔与合并访存：为什么改个步长就慢 8 倍？",
  enTitle: "GPU memory hierarchy",
  book: "LLM Inference Handbook",
  group: "hb-kernel",
  groupLabel: "LLM Inference Handbook · GPU 架构与 Kernel 优化",
  readMin: 14,
  diataxis: "explanation",
  diataxisLabel: "Diátaxis · 原理解释 (Explanation)",
  diataxisShort: "原理解释",
  model: "3b1b",
  modelLabel: "3Blue1Brown · 具体→视觉→公式",
  modelShort: "3B1B 直觉",
  modelWhy: "几乎所有 LLM 推理优化（算子融合、FlashAttention、GQA、量化）归根结底都在对抗 GPU 存储金字塔里 400 倍的延迟鸿沟。用 32-byte Sector 的几何连线亲眼看到跨步访存怎么扔掉 7/8 的带宽，比背一百条规则管用。",
  tldr: "GPU 内存是严格分层的金字塔：从 **Register（~1 周期）→ SMEM/L1（~25 周期）→ L2（~200 周期）→ HBM（~400+ 周期）**，每往下一层容量暴涨而速度断崖下跌。此外，全局显存按 **32-byte Sector** 搬运——让同一 Warp 32 线程读连续地址（**合并访存**），能避免高达 **8 倍的带宽浪费**！",
  crux: "32 个线程各读 1 个 `float32`（有效载荷仅 128 字节）：相邻读只需搬运 **4 个 Sector（128 B，100% 有效）**；一旦改成跨步读落进 32 个不同 Sector，硬件被迫搬运 **1,024 B**，整整 **87.5% 的珍贵 HBM 带宽直接打了水漂**！",
  related: [
    { label: "第 03 章 · 显存去哪了", href: "ch/03-memory.html" },
    { label: "第 05 章 · GPU 心智模型", href: "ch/05-gpu-model.html" },
    { label: "第 06 章 · Kernel 与融合", href: "ch/06-kernels.html" }
  ],
  glossary: [
    { en: "Register File", zh: "寄存器堆", hint: "最快存储（~1 周期，H100 每 SM 256 KB），逻辑上线程私有，不支持其他线程直接寻址。" },
    { en: "Shared Memory (SMEM)", zh: "共享内存", hint: "程序员显式管理的片上 SRAM（H100 最高 228 KB/SM），同 Block 协作复用数据，需注意 32-Bank 冲突。" },
    { en: "Bank Conflict", zh: "存储体冲突", hint: "同 Warp 多线程同时访问 SMEM 同一 Bank 的不同地址，被迫串行化执行（读同一地址会广播，不冲突）。" },
    { en: "L2 Cache", zh: "二级缓存", hint: "全卡所有 SM 共享的片上大缓存（H100 约 50 MB，~200 周期），捕获跨 Block 与 GQA 的 KV 复用。" },
    { en: "Memory Coalescing", zh: "合并访存", hint: "把同 Warp 32 个线程的全局内存请求合并成最少数量的 32-byte 硬件事务（Sector）。" },
    { en: "32-byte Sector", zh: "32 字节传输扇区", hint: "NVIDIA GPU 访问全局内存的最小对齐搬运粒度；哪怕只要 4 字节，也会拖回整块 32 字节。" }
  ],
  heroViz: {
    type: "stepper",
    title: "合并访存（Coalesced）vs 跨步访存（Strided）几何推演器",
    sub: "严格按原文数字：1 个 Warp = 32 线程，各读 1 个 float32（4 B），总共只需要 128 B 有效数据。看 32-byte Sector 传输怎么放大浪费！",
    steps: [
      {
        label: "① 完美合并（Stride=1，对齐）",
        svg: `<svg viewBox="0 0 640 210" role="img" aria-label="完全合并访存：32 线程连续读取 4 个 32-byte Sector，有效率 100%">
  <defs>
    <marker id="gm-a1" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-good)"/>
    </marker>
  </defs>
  <rect x="16" y="16" width="608" height="178" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="34" y="38" font-size="12" font-weight="600" fill="var(--fig-good)">Stride = 1（addr = base + tid * 4，首地址 32B 对齐）→ 命中恰好 4 个连续 Sector！</text>

  <!-- Warp Threads -->
  <rect x="38" y="54" width="130" height="32" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="103" y="74" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">T0 – T7 (32 B)</text>
  <rect x="182" y="54" width="130" height="32" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="247" y="74" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">T8 – T15 (32 B)</text>
  <rect x="326" y="54" width="130" height="32" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="391" y="74" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">T16 – T23 (32 B)</text>
  <rect x="470" y="54" width="130" height="32" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="535" y="74" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">T24 – T31 (32 B)</text>

  <!-- Arrows -->
  <line x1="103" y1="88" x2="103" y2="122" stroke="var(--fig-good)" stroke-width="1.8" marker-end="url(#gm-a1)"/>
  <line x1="247" y1="88" x2="247" y2="122" stroke="var(--fig-good)" stroke-width="1.8" marker-end="url(#gm-a1)"/>
  <line x1="391" y1="88" x2="391" y2="122" stroke="var(--fig-good)" stroke-width="1.8" marker-end="url(#gm-a1)"/>
  <line x1="535" y1="88" x2="535" y2="122" stroke="var(--fig-good)" stroke-width="1.8" marker-end="url(#gm-a1)"/>

  <!-- 4 Sectors -->
  <rect x="38" y="126" width="130" height="44" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="103" y="145" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">Sector 0 (0–31 B)</text>
  <text x="103" y="162" text-anchor="middle" font-size="11" fill="var(--fig-ink)">8/8 全用 ✓</text>

  <rect x="182" y="126" width="130" height="44" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="247" y="145" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">Sector 1 (32–63 B)</text>
  <text x="247" y="162" text-anchor="middle" font-size="11" fill="var(--fig-ink)">8/8 全用 ✓</text>

  <rect x="326" y="126" width="130" height="44" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="391" y="145" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">Sector 2 (64–95 B)</text>
  <text x="391" y="162" text-anchor="middle" font-size="11" fill="var(--fig-ink)">8/8 全用 ✓</text>

  <rect x="470" y="126" width="130" height="44" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="535" y="145" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">Sector 3 (96–127 B)</text>
  <text x="535" y="162" text-anchor="middle" font-size="11" fill="var(--fig-ink)">8/8 全用 ✓</text>
</svg>`,
        metrics: [
          { label: "需要拉取 Sector 数", value: "4 个（最优下限）", tone: "good" },
          { label: "实际搬运总字节", value: "128 B（需要 128 B）", tone: "good" },
          { label: "总线带宽有效率", value: "100%", tone: "good" }
        ],
        bars: [
          { label: "有效字节占比", pct: 100, text: "128 / 128 B (100%)", tone: "good" }
        ],
        note: "相邻线程读相邻元素（行主序矩阵按行连续扫），32 线程的 128 字节请求严丝合缝塞进 **4 个 32-byte Sector**，没有浪费哪怕 1 个字节的 HBM 带宽！"
      },
      {
        label: "② 连续但未对齐（偏移 +4 B）",
        svg: `<svg viewBox="0 0 640 210" role="img" aria-label="未对齐的连续访存跨入第 5 个 Sector，有效率降至 80%">
  <rect x="16" y="16" width="608" height="178" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="34" y="38" font-size="12" font-weight="600" fill="var(--fig-warn)">仍然连续，但起始地址偏了 1 个 float（+4 B）→ 尾巴顶进第 5 个 Sector！</text>

  <!-- 5 sectors -->
  <rect x="34" y="64" width="108" height="58" rx="6" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.4"/>
  <text x="88" y="84" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">Sector 0</text>
  <text x="88" y="102" text-anchor="middle" font-size="11" fill="var(--fig-ink)">首 4B 废 · 用 28B</text>

  <rect x="150" y="64" width="108" height="58" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="204" y="84" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">Sector 1</text>
  <text x="204" y="102" text-anchor="middle" font-size="11" fill="var(--fig-ink)">全用 32B</text>

  <rect x="266" y="64" width="108" height="58" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="320" y="84" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">Sector 2</text>
  <text x="320" y="102" text-anchor="middle" font-size="11" fill="var(--fig-ink)">全用 32B</text>

  <rect x="382" y="64" width="108" height="58" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)"/>
  <text x="436" y="84" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">Sector 3</text>
  <text x="436" y="102" text-anchor="middle" font-size="11" fill="var(--fig-ink)">全用 32B</text>

  <rect x="498" y="64" width="108" height="58" rx="6" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.4"/>
  <text x="552" y="84" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">Sector 4</text>
  <text x="552" y="102" text-anchor="middle" font-size="11" fill="var(--fig-ink)">仅用 4B · 废 28B!</text>

  <text x="34" y="152" font-size="11" fill="var(--fig-ink)">• 硬件被迫多拉 1 个完整的 32B Sector：总共搬运 5 × 32 B = 160 B（多花 25% 事务开销）。</text>
  <text x="34" y="174" font-size="11" fill="var(--fig-muted)">• 这就是为什么张量行宽（Leading Dimension）常需做 16B / 32B 对齐补齐（Padding）！</text>
</svg>`,
        metrics: [
          { label: "需要拉取 Sector 数", value: "5 个（多 1 笔）", tone: "warn" },
          { label: "实际搬运总字节", value: "160 B（浪费 32 B）", tone: "warn" },
          { label: "总线带宽有效率", value: "80%", tone: "warn" }
        ],
        bars: [
          { label: "有效字节占比", pct: 80, text: "128 / 160 B (80%)", tone: "warn" }
        ],
        note: "对应原文提醒「Alignment matters too」：即使访存完全连续，只要指针偏移越过 32-byte 边界，就会多触发 1 个 Sector 事务，平白丢掉 20% 有效带宽。"
      },
      {
        label: "③ 小跨步（Stride=2，隔项读取）",
        svg: `<svg viewBox="0 0 640 210" role="img" aria-label="Stride=2 跨步访存导致拉取 8 个 Sector，带宽利用率腰斩至 50%">
  <rect x="16" y="16" width="608" height="178" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="34" y="38" font-size="12" font-weight="600" fill="var(--fig-warn)">Stride = 2（如只读交错数组里的实部/奇数项）→ 每个 Sector 有一半字节白拖！</text>

  <!-- 8 sectors illustrated as 4 pairs -->
  <rect x="34" y="62" width="134" height="60" rx="6" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.4"/>
  <text x="101" y="83" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">Sector 0 &amp; 1</text>
  <text x="101" y="101" text-anchor="middle" font-size="11" fill="var(--fig-ink)">■ □ ■ □ ■ □ ■ □</text>
  <text x="101" y="116" text-anchor="middle" font-size="11" fill="var(--fig-muted)">T0–T7 用 50%</text>

  <rect x="180" y="62" width="134" height="60" rx="6" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.4"/>
  <text x="247" y="83" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">Sector 2 &amp; 3</text>
  <text x="247" y="101" text-anchor="middle" font-size="11" fill="var(--fig-ink)">■ □ ■ □ ■ □ ■ □</text>
  <text x="247" y="116" text-anchor="middle" font-size="11" fill="var(--fig-muted)">T8–T15 用 50%</text>

  <rect x="326" y="62" width="134" height="60" rx="6" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.4"/>
  <text x="393" y="83" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">Sector 4 &amp; 5</text>
  <text x="393" y="101" text-anchor="middle" font-size="11" fill="var(--fig-ink)">■ □ ■ □ ■ □ ■ □</text>
  <text x="393" y="116" text-anchor="middle" font-size="11" fill="var(--fig-muted)">T16–T23 用 50%</text>

  <rect x="472" y="62" width="134" height="60" rx="6" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.4"/>
  <text x="539" y="83" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">Sector 6 &amp; 7</text>
  <text x="539" y="101" text-anchor="middle" font-size="11" fill="var(--fig-ink)">■ □ ■ □ ■ □ ■ □</text>
  <text x="539" y="116" text-anchor="middle" font-size="11" fill="var(--fig-muted)">T24–T31 用 50%</text>

  <text x="34" y="154" font-size="11" fill="var(--fig-ink)">• 搬运 8 × 32 B = 256 B，但只有 128 B 真正送进线程寄存器，另一半被直接丢弃。</text>
  <text x="34" y="176" font-size="11" fill="var(--fig-warn)">• 典型踩坑：AoS（结构体数组）布局只取单个字段，改用 SoA（数组结构体）即可恢复 100%。</text>
</svg>`,
        metrics: [
          { label: "需要拉取 Sector 数", value: "8 个（翻倍）", tone: "warn" },
          { label: "实际搬运总字节", value: "256 B（浪费一半）", tone: "warn" },
          { label: "总线带宽有效率", value: "50%", tone: "warn" }
        ],
        bars: [
          { label: "有效字节占比", pct: 50, text: "128 / 256 B (50%)", tone: "warn" }
        ],
        note: "步长仅仅变成 2，HBM 事务数就直接翻倍。对于访存受限的 LLM 算子，这意味着算子延迟几乎立刻慢 2 倍！"
      },
      {
        label: "④ 灾难大跨步（Stride≥8，如按列扫矩阵）",
        svg: `<svg viewBox="0 0 640 215" role="img" aria-label="大跨步访存导致 32 个线程命中 32 个独立 Sector，有效带宽暴跌至 12.5%">
  <defs>
    <marker id="gm-a2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-bad)"/>
    </marker>
  </defs>
  <rect x="16" y="16" width="608" height="183" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="34" y="38" font-size="12" font-weight="600" fill="var(--fig-bad)">大跨步（如按列读取行主序矩阵）：32 个线程分散打中 32 个不同 Sector！</text>

  <!-- Sample scattered threads -->
  <rect x="38" y="54" width="110" height="30" rx="5" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="93" y="73" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">Thread 0 (4B)</text>
  <rect x="172" y="54" width="110" height="30" rx="5" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="227" y="73" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">Thread 1 (4B)</text>
  <rect x="306" y="54" width="110" height="30" rx="5" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="361" y="73" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">Thread 2 (4B)</text>
  <rect x="490" y="54" width="110" height="30" rx="5" fill="var(--accent-soft)" stroke="var(--fig-a)"/>
  <text x="545" y="73" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">Thread 31 (4B)</text>
  <text x="453" y="74" text-anchor="middle" font-size="12" fill="var(--fig-muted)">…</text>

  <line x1="93" y1="86" x2="93" y2="118" stroke="var(--fig-bad)" stroke-width="1.6" marker-end="url(#gm-a2)"/>
  <line x1="227" y1="86" x2="227" y2="118" stroke="var(--fig-bad)" stroke-width="1.6" marker-end="url(#gm-a2)"/>
  <line x1="361" y1="86" x2="361" y2="118" stroke="var(--fig-bad)" stroke-width="1.6" marker-end="url(#gm-a2)"/>
  <line x1="545" y1="86" x2="545" y2="118" stroke="var(--fig-bad)" stroke-width="1.6" marker-end="url(#gm-a2)"/>

  <!-- 32 sectors each using only 4B out of 32B -->
  <rect x="38" y="122" width="110" height="44" rx="5" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.5"/>
  <rect x="42" y="126" width="14" height="36" rx="2" fill="var(--fig-bad)"/>
  <text x="100" y="141" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-bad)">Sector 0</text>
  <text x="100" y="157" text-anchor="middle" font-size="11" fill="var(--fig-muted)">4B用/28B废</text>

  <rect x="172" y="122" width="110" height="44" rx="5" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.5"/>
  <rect x="176" y="126" width="14" height="36" rx="2" fill="var(--fig-bad)"/>
  <text x="234" y="141" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-bad)">Sector k</text>
  <text x="234" y="157" text-anchor="middle" font-size="11" fill="var(--fig-muted)">4B用/28B废</text>

  <rect x="306" y="122" width="110" height="44" rx="5" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.5"/>
  <rect x="310" y="126" width="14" height="36" rx="2" fill="var(--fig-bad)"/>
  <text x="368" y="141" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-bad)">Sector 2k</text>
  <text x="368" y="157" text-anchor="middle" font-size="11" fill="var(--fig-muted)">4B用/28B废</text>

  <text x="453" y="148" text-anchor="middle" font-size="12" fill="var(--fig-muted)">…</text>

  <rect x="490" y="122" width="110" height="44" rx="5" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.5"/>
  <rect x="494" y="126" width="14" height="36" rx="2" fill="var(--fig-bad)"/>
  <text x="552" y="141" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-bad)">Sector 31k</text>
  <text x="552" y="157" text-anchor="middle" font-size="11" fill="var(--fig-muted)">4B用/28B废</text>

  <text x="320" y="188" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-bad)">32 Sectors × 32 B = 1,024 B 搬运，只用了 128 B → 有效带宽暴跌 8 倍（12.5%）！</text>
</svg>`,
        metrics: [
          { label: "需要拉取 Sector 数", value: "32 个（最坏 8×）", tone: "bad" },
          { label: "实际搬运总字节", value: "1,024 B（浪费 896 B！）", tone: "bad" },
          { label: "总线带宽有效率", value: "12.5% (1/8)", tone: "bad" }
        ],
        bars: [
          { label: "有效字节占比", pct: 12.5, text: "128 / 1,024 B (12.5%)", tone: "bad" }
        ],
        note: "这就是为什么原文说「只改访问顺序、不改任何算术，吞吐就能差 8 倍」：如果必须按列读取，标准破法是先让线程**按行合并读入 Shared Memory 瓦片**，再在片上 SMEM 里按列转置读出！"
      }
    ],
    caption: "逐步切换，彻底吃透原文 `<MemoryCoalescingVisualizer />` 展示的 32-byte Sector 合并访存机制。"
  },
  sections: [
    {
      anchor: "Registers",
      title: "第一层 · Registers（寄存器）：~1 周期最快区，却也是 Occupancy 的命门",
      badge: "金字塔顶 · ~1 cycle",
      md: "寄存器紧贴计算流水线，速度几乎无延迟（**~1 周期**），是片上最贵的黄金地段：\n- **逻辑私有，物理共享**：每个线程只能读写自己的寄存器，不能直读别人的；但物理上它们全切自单 SM 固定的大寄存器堆（H100 为 **256 KB / SM** = 65,536 个 32-bit 寄存器）。\n- **核心权衡**：线程里放的局部变量（如累加矩阵碎片）越多，单 SM 能同时驻留的线程/Warp 就越少，直接决定 Occupancy；更糟的是如果单线程超了硬件上限（255 寄存器），编译器会把多余变量溢写到慢速本地显存（Register Spilling）。",
      readTip: "左侧这节很短，抓住「logically private, physically partitioned from 256 KB/SM」这一对关系。",
      pitfall: "在 CUDA/Triton 中用**运行时动态下标**索引局部数组（如 `float tmp[16]; tmp[dyn_idx]`），编译器无法静态确定哪个寄存器被访问，往往会把整个数组直接踢出寄存器堆、扔进慢速 Local Memory！"
    },
    {
      anchor: "Shared memory (SMEM) and L1 cache",
      title: "第二层 · SMEM vs L1 Cache：共用同一块片上 SRAM，分工截然不同",
      badge: "金字塔第 2 层 · ~20–30 cycles",
      md: "H100 每颗 SM 内有一块 **256 KB 统一片上 SRAM**，按配置拆给 **L1 Cache** 和 **Shared Memory (SMEM，最高 228 KB)** 使用：\n\n| 对比维度 | Shared Memory (SMEM) | L1 Cache |\n|---|---|---|\n| 谁管数据进出？ | **程序员显式加载** + `__syncthreads()` | **硬件自动缓存**，对代码透明 |\n| 作用域与生命周期 | 整个 Thread Block 共享，持续到 Block 结束 | 整颗 SM 共享，随时可能被硬件淘汰 |\n| Bank Conflict？ | **会！32 个 Bank 并发碰撞会串行化** | 无需程序员操心 |\n| 最佳场景 | **可预见的高频复用**（GEMM / FlashAttention 瓦片） | 不规则或难预测的局部访存 |\n\n**为什么有了寄存器还必须要有 SMEM？** 原文给出三条铁理由：① 寄存器私有且不能跨 Warp 共享（同 Warp 内可用 Shuffle，跨 Warp 必须走 SMEM）；② 寄存器容量装不下整块权重或注意力瓦片；③ 线程间需要一个共享工作台做协作和同步。\n\n**一句话秒懂 Bank Conflict**：SMEM 横向切成 **32 个宽度为 4 字节的 Bank**（地址 `i` 落在 `Bank = (i / 4) % 32`）。如果一个 Warp 里的多个线程同时去敲**同一个 Bank 的不同地址**（例如按列扫 `32×32` 矩阵，所有线程全撞进 Bank 0！），访问就会排队串行慢 32 倍；而多个人读**完全相同的地址**会触发广播（Broadcast），零冲突！解决利器是给每行加 **1 列 Padding（`32×33`）** 或做 **Swizzle 异或重排**。",
      readTip: "左侧对比表格和「为什么有了寄存器还要 SMEM/L1」的三条原因非常清晰，强烈建议一字不漏精读。",
      pitfall: "Shared Memory 不是「用了就自动变快」：如果数据从 HBM 读进 SMEM 只被使用 **1 次**就扔了，反而平白多了一次 SMEM 写入+同步开销！只有当同一批数据在 Block 内被**多次复用**（或用于做合并访存转置）时，经由 SMEM 才划算。"
    },
    {
      anchor: "L2 cache",
      title: "第三层 · L2 Cache（50 MB）：跨 SM 复用的最后一道高速防线",
      badge: "金字塔第 3 层 · ~200 cycles",
      md: "L2 缓存焊在整颗 GPU 芯片上，由**全部 SM 共享**（A100 约 **40 MB**，H100 约 **50 MB**，带宽 ~12 TB/s），是跨出芯片去慢速 HBM 之前的最后一道缓冲。\n\n在 LLM 推理中，L2 缓存的三大立功场景（原文精准点出）：\n1. **GQA / MQA 共享 KV Cache**：多个 Query Head 读同一份 K/V，第一个 Head 把它拖进 L2，其他 Head 直接在 L2 命中；\n2. **多请求批处理共享权重瓦片**：同一批请求共用同一层线性权重，不同 Block 轮流从 L2 复用；\n3. **小查表与元数据**（如 PagedAttention 的 Block Table、量化 Scale 因子）。\n\n> 失效边界：大模型权重动辄几十上百 GB，远远超出 50 MB L2 容量——一旦工作集太大且缺乏 Block 调度亲和性，L2 命中率骤降，吞吐立刻退回 HBM 带宽硬上限。",
      readTip: "读这一节时留意 **L2 Swizzling / Thread Block Scheduling** 的隐含意义：高性能 GEMM 会特意调整 Block 执行顺序（按大块 Z 字形扫），只为让相邻时刻活跃的 SM 尽可能复用留在 50 MB L2 里的同一块权重！",
      pitfall: "把 50 MB L2 错当成「可以把整个 7B 模型缓存进去」——7B 模型 FP16 占 14 GB，是 L2 的 280 倍，每层权重流过去就会把前一层全部冲刷出 L2。"
    },
    {
      anchor: "HBM (High Bandwidth Memory)",
      title: "第四层 · HBM 主显存：为什么 Decode 吞吐几乎由它一锤定音？",
      badge: "金字塔底座 · ~400+ cycles",
      md: "HBM（VRAM / 全局显存）位于 GPU 芯片封装旁边的独立堆叠颗粒中，存放全部权重、KV Cache 和激活。记住原文表格里三张主力卡的硬参数：\n\n| GPU 型号 | HBM 容量 | 峰值 HBM 带宽 | 决定什么？ |\n|---|---|---|---|\n| **NVIDIA A100 SXM** | 80 GB | 2.0 TB/s | 装得下多大权重+KV；每步 Decode 最快扫多快 |\n| **NVIDIA H100 SXM** | 80 GB | **3.35 TB/s** | 带宽比 A100 快 1.68× |\n| **NVIDIA H200 SXM** | **141 GB** | **4.8 TB/s** | 同架构升级 HBM3e，容量 +76%，带宽 +43% → Decode 直接提速！ |\n\n> 速算体感：一个 70B FP16 模型权重约 **140 GB**，在单卡（若能装下）或 2×H100（合计 6.7 TB/s）上每生成 1 个 Token 至少要把 140 GB 权重从 HBM 扫一遍：\n> $$t_{\\text{min}} = \\frac{140\\text{ GB}}{6.7\\text{ TB/s}} \\approx 20.9\\text{ ms/token}$$\n> 不管 Tensor Core 多快，单请求 Decode 速度的物理天花板直接被 HBM 带宽锁死！",
      readTip: "对比 H100 和 H200 两行：两张卡计算核心完全一样，唯独 HBM 从 80GB/3.35TB/s 升级成 141GB/4.8TB/s，却让 Llama-70B Decode 吞吐直接暴涨——这就是为什么 HBM 是 LLM 推理的生命线。",
      pitfall: "宣传页标称的 3.35 TB/s 是理论峰值带宽；实际 Kernel 能打到 **80%–88%（~2.7–2.95 TB/s）** 就已经是顶级水准，做容量估算时切勿按 100% 理论带宽倒推 SLA！"
    },
    {
      anchor: "Memory coalescing",
      title: "合并访存实战心法：如何用布局和转置保住 100% HBM 带宽？",
      badge: "访存效率 · 32B Sector 铁律",
      md: "结合顶部的 4 步推演器，记住把合并访存落到代码的 **三条实操习惯**：\n1. **最内层连续维度绑定 `threadIdx.x`**（例如行主序二维张量 `A[row][col]`，务必让相邻 `threadIdx.x` 对应相邻 `col`，绝对不要让 `threadIdx.x` 沿着 `row` 跨行跳！）。\n2. **用向量化加载（`float4` / `128-bit load`）叠加对齐**：满足 16 字节对齐时，单线程一条指令拉 16 字节，大幅减少指令发射压力。\n3. **非连续访问先借道 SMEM 转置**：需要按列消费数据时，先按行合并读入 SMEM（避免 HBM 浪费 7/8 带宽），同步后再在高速 SMEM 中按列读出（顺手加 1 列 Padding 避开 Bank Conflict）。",
      readTip: "左侧这节特别纠正了一个误区：「Caches may help on later accesses, but they don't make the original address pattern coalesced」——缓存只是事后补救，无法挽回初次跨步拉取造成的带宽浪费。",
      pitfall: "PyTorch 里执行完 `.transpose()` 或 `.permute()` 后张量变成了非连续视图，如果把底层指针直接扔给自定义 Triton/CUDA Kernel 而没检查 `stride`，极易在不经意间把连续行扫变成 8 倍减速的跨步列扫！"
    },
    {
      anchor: "The memory pyramid",
      title: "终极全景图：把 H100 四级存储的「容量 × 延迟 × 带宽」刻进大脑",
      badge: "全景收官 · 400 倍鸿沟",
      md: "把原文末尾的 Hopper 存储金字塔表格化成直观的物理梯度图——以后无论读 FlashAttention、PagedAttention 还是量化论文，遇到任何数据搬运问题，第一时间把数据往这张金字塔上摆一摆，瓶颈立刻现形：",
      viz: {
        type: "svg",
        title: "NVIDIA H100 四级存储金字塔：容量指数膨胀 vs 延迟暴增 400 倍",
        sub: "Kernel 优化的本质只有一句话：把能复用的数据拼命往上层推，尽量别跌落到金字塔底座的 HBM！",
        svg: `<svg viewBox="0 0 640 275" role="img" aria-label="NVIDIA H100 四级存储金字塔：寄存器、SMEM/L1、L2 与 HBM 的容量、延迟与带宽对比">
  <rect x="16" y="16" width="608" height="243" rx="10" fill="var(--fig-surface)" stroke="var(--fig-line)"/>
  <text x="320" y="38" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-ink)">H100 存储金字塔（往上：极快极小 · 往下：极大极慢）</text>

  <!-- Tier 1: Registers -->
  <polygon points="240,52 400,52 426,96 214,96" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <text x="320" y="72" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-good)">Registers</text>
  <text x="320" y="88" text-anchor="middle" font-size="11" fill="var(--fig-ink)">256 KB / SM</text>
  <text x="202" y="79" text-anchor="end" font-size="11" fill="var(--fig-muted)">单线程私有 · 编译器管</text>
  <text x="438" y="79" text-anchor="start" font-size="11" font-weight="600" fill="var(--fig-good)">~1 cycle · 峰值最高</text>

  <!-- Tier 2: SMEM / L1 -->
  <polygon points="208,102 432,102 464,146 176,146" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.5"/>
  <text x="320" y="122" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-a)">SMEM / L1 Cache</text>
  <text x="320" y="138" text-anchor="middle" font-size="11" fill="var(--fig-ink)">256 KB/SM (SMEM≤228KB)</text>
  <text x="166" y="129" text-anchor="end" font-size="11" fill="var(--fig-muted)">Block / SM 级</text>
  <text x="474" y="129" text-anchor="start" font-size="11" font-weight="600" fill="var(--fig-a)">~20–30 cy · ~20 TB/s</text>

  <!-- Tier 3: L2 Cache -->
  <polygon points="168,152 472,152 508,196 132,196" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.5"/>
  <text x="320" y="172" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-warn)">L2 Cache（全卡共享）</text>
  <text x="320" y="188" text-anchor="middle" font-size="11" fill="var(--fig-ink)">50 MB（硬件自动管理）</text>
  <text x="122" y="179" text-anchor="end" font-size="11" fill="var(--fig-muted)">全卡 132 SM</text>
  <text x="518" y="179" text-anchor="start" font-size="11" font-weight="600" fill="var(--fig-warn)">~200 cy · ~12 TB/s</text>

  <!-- Tier 4: HBM -->
  <polygon points="122,202 518,202 558,246 82,246" fill="var(--surface)" stroke="var(--fig-bad)" stroke-width="1.6"/>
  <text x="320" y="222" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fig-bad)">HBM3 主显存（片外全局）</text>
  <text x="320" y="238" text-anchor="middle" font-size="11" fill="var(--fig-ink)">80 GB（权重 / KV Cache / 激活）</text>
  <text x="72" y="229" text-anchor="end" font-size="11" fill="var(--fig-muted)">全局 Grid</text>
  <text x="564" y="229" text-anchor="start" font-size="11" font-weight="600" fill="var(--fig-bad)">~400+ cy</text>
</svg>`,
        caption: "延迟跨度：1 → 25 → 200 → 400+ 周期；带宽跨度：寄存器 → ~20 TB/s → ~12 TB/s → 3.35 TB/s。一切 Tiling 与 Fusion 都是为了爬上金字塔！"
      },
      readTip: "把这张金字塔图里的 4 组 H100 量级（256KB / 228KB / 50MB / 80GB 与 1 / 25 / 200 / 400+ cycles）记成估算锚点，能秒杀 80% 的推理架构笔试与系统评审。",
      pitfall: "不要把 SMEM 的「~20 TB/s」和 HBM 的「3.35 TB/s」直接当作单颗 SM 的速度：20 TB/s 量级是**全卡所有 132 颗 SM 聚合后的片上共享内存有效总带宽**，而 3.35 TB/s 是全卡所有 SM 共同争抢的唯一片外 HBM 总带宽！"
    }
  ],
  checks: [
    {
      q: "为什么同一 Warp 的 32 个线程按列读取行主序 float32 矩阵时，有效带宽可能直接掉到原来的 1/8？",
      a: "因为 NVIDIA GPU 访问全局内存的最小事务单位是 **32-byte Sector**。32 线程共需 $32\\times 4=128\\text{ B}$；按行连续读恰好落进 4 个连续 Sector（搬 128 B，效率 100%）；按大跨步列读时，32 个地址分散进 32 个不同 Sector，硬件被迫拖回 $32\\times 32=1024\\text{ B}$，其中 896 B 被直接扔掉，有效率仅 $128/1024 = 12.5\\%$（1/8）。"
    },
    {
      q: "如果一个 Warp 里的 32 个线程同时读取 Shared Memory 里的**同一个 4 字节地址**，会不会发生 32 路 Bank Conflict？为什么？",
      a: "**不会！** 多个线程访问同一 Bank 中的**相同地址**时，硬件通过**广播（Broadcast）**机制在单周期同时发给全部线程，零冲突；只有访问同一 Bank 的**不同地址**时才会发生 Bank Conflict 导致串行化。"
    },
    {
      q: "H200 和 H100 拥有相同的计算架构与 Tensor Core 峰值算力，为什么运行大参数 LLM 的 Decode 阶段时 H200 仍明显更快？",
      a: "因为小 Batch Decode 阶段处于**HBM 带宽受限区**（每生成 1 Token 要把整套权重和 KV Cache 从 HBM 读一遍），H200 将 HBM 带宽从 H100 的 **3.35 TB/s** 提升到了 **4.8 TB/s（+43%）**，容量从 80 GB 增至 141 GB（支持更大 Batch 与更长上下文），直接打破了 Decode 的带宽天花板。"
    }
  ]
});
