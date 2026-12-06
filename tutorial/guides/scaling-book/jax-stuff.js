window.IEGuide.register("books/web-books/scaling-book/jax-stuff.md", {
  title: "用 JAX 驾驭多卡并行：从自动分片到手写 Collective Matmul",
  enTitle: "Programming TPUs in JAX",
  book: "How to Scale Your Model",
  group: "scaling-book",
  groupLabel: "How to Scale Your Model（Google DeepMind）",
  readMin: 16,
  diataxis: "tutorial",
  diataxisLabel: "Diátaxis · 动手教程 (Tutorial)",
  diataxisShort: "动手教程",
  model: "build",
  modelLabel: "Build-to-Understand · 机器演进",
  modelShort: "机器演进",
  secondaryModelLabel: "副模型：Diátaxis · 三种并行模式决策表",
  modelWhy: "JAX 的分布式哲学不是非黑即白，而是提供一条连续的控制权光谱（Auto → Explicit → Manual shard_map）。围绕同一个矩阵乘案例亲手演进四步代码，最终把 311 微秒的阻塞 AllGather 改造成 244 微秒的重叠流水线，才能真正把理论分片符号写进肌肉记忆。",
  tldr: String.raw`JAX 多卡编程提供三档控制权：**Auto**（Shardy/GSPMD 全自动推导通信）、**Explicit**（把分片写进类型系统 <code>jax.typeof</code>，有通信歧义直接编译期报错）、**Manual <code>shard_map</code>**（切到单设备视角手写 <code>ppermute</code>/<code>psum</code>/<code>all_to_all</code>，把阻塞 AllGather 从 **311 μs 压到 244 μs**，直逼 224 μs 无分片基线）。`,
  crux: String.raw`机器演进起点：面对一行再简单不过的矩阵乘 <code>jnp.einsum('bd,df-&gt;bf', In, W)</code>，怎样让它从单卡原型一路进化成 8 核 TPU 上零阻塞的 **Collective Matmul**，并且在编译器犯傻时知道该用哪一档工具夺回方向盘？`,
  related: [
    { href: "ch/12-parallelism.html", label: "第 12 章 · 张量并行与集合通信重叠" },
    { href: "ch/06-kernels.html", label: "第 6 章 · 算子调度与延迟隐藏" },
    { href: "ch/E-cloud-setup.html", label: "附录 E · 本地与云端实验环境搭建" }
  ],
  glossary: [
    { en: "Mesh & PartitionSpec (jax.P)", zh: "设备网格与分片规格", hint: "给物理芯片阵列命名逻辑轴（如 X、Y），用 P('X','Y') 声明张量各维如何映射上去" },
    { en: "Auto Sharding (Shardy / GSPMD)", zh: "自动分片模式", hint: "全局视角写单卡代码，由 XLA 编译器自动推导中间分片并插入集合通信" },
    { en: "with_sharding_constraint", zh: "中间分片约束提示", hint: "Auto 模式下修正 XLA 翻车的“方向盘轻推”接口，曾占旧版 JAX 并行调优的 60%" },
    { en: "Explicit Sharding (jax.typeof)", zh: "显式类型分片模式", hint: "让分片成为 JAX 类型系统的一部分，遇到通信歧义在追踪期直接抛错要求明确意图" },
    { en: "jax.shard_map", zh: "手动单设备 SPMD 映射", hint: "跳出全局视角进入单卡局部形状，所有跨卡通信必须手写集合原语" },
    { en: "Collective Matmul (ppermute)", zh: "通信-计算重叠矩阵乘", hint: "用环形移位 ppermute 分块轮转激活并同步累加乘积，把阻塞 AllGather 藏进算力里" },
    { en: "jax.lax.ragged_dot", zh: "不等长分组矩阵乘", hint: "MoE 场景中对按专家排序后的变长 token 块直接做无填充矩阵乘的高效原语" }
  ],
  heroViz: {
    type: "stepper",
    title: "JAX 并行编程 4 阶段演进步进器（同一段矩阵乘的四次蜕变）",
    sub: "点击 4 个阶段，沿着同一份矩阵乘代码逐步接管多卡控制权，对比全局视角、单卡视角与真实微秒级性能收益。",
    steps: [
      {
        label: "① 单卡基线 (jit)",
        svg: `<svg viewBox="0 0 640 128" role="img" aria-label="阶段一：单设备 jit 执行完整矩阵乘的示意图">
  <rect x="16" y="14" width="608" height="100" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="34" y="38" font-size="12" font-weight="600" fill="var(--fig-ink)">Device 0（单设备全局视角，无切分、无通信）</text>
  <rect x="34" y="52" width="136" height="44" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.3"/>
  <text x="102" y="78" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">In [B, D]</text>
  <text x="190" y="78" text-anchor="middle" font-size="14" font-weight="600" fill="var(--fig-ink)">×</text>
  <rect x="210" y="52" width="146" height="44" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.3"/>
  <text x="283" y="78" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">W [D, F]</text>
  <text x="378" y="78" text-anchor="middle" font-size="14" font-weight="600" fill="var(--fig-ink)">→</text>
  <rect x="400" y="52" width="198" height="44" rx="6" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="499" y="78" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">Out [B, F]（受限于单卡 HBM）</text>
</svg>`,
        metrics: [
          { label: "代码视角", value: "全局单卡", tone: "accent" },
          { label: "通信控制", value: "无多卡通信", tone: "c" },
          { label: "撞墙瓶颈", value: "单卡显存与算力封顶", tone: "warn" }
        ],
        note: String.raw`起点最纯粹：写一行标准 <code>jnp.einsum('bd,df-&gt;bf', jnp.square(In), W)</code> 套上 <code>jax.jit</code>，XLA 自动编成高效融合算子。一旦模型装不下或需要多卡加速，就必须进入下一阶段。`,
        code: "def matmul_square(In, W):\n  return jnp.einsum('bd,df->bf', jnp.square(In), W)\n\nout = jax.jit(matmul_square)(In, W)"
      },
      {
        label: "② Auto 自动分片 (Shardy)",
        svg: `<svg viewBox="0 0 640 132" role="img" aria-label="阶段二：Auto 模式下 XLA Shardy 自动插入 AllReduce 的示意图">
  <defs>
    <marker id="jax-a1" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fig-warn)"/>
    </marker>
  </defs>
  <rect x="16" y="14" width="608" height="104" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="34" y="37" font-size="12" font-weight="600" fill="var(--fig-ink)">4×2 Mesh (Auto, Auto)：业务代码零改动，Shardy 自动补 AllReduce</text>
  <rect x="34" y="52" width="150" height="48" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.3"/>
  <text x="109" y="72" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">In [B_X, D_Y]</text>
  <text x="109" y="89" text-anchor="middle" font-size="11" fill="var(--fig-muted)">单卡局部 [2, 1024]</text>
  <rect x="196" y="52" width="128" height="48" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.3"/>
  <text x="260" y="72" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">W [D_Y, F]</text>
  <text x="260" y="89" text-anchor="middle" font-size="11" fill="var(--fig-muted)">收缩维按 Y 切</text>
  <line x1="328" y1="76" x2="366" y2="76" stroke="var(--fig-warn)" stroke-width="1.8" marker-end="url(#jax-a1)"/>
  <rect x="372" y="52" width="120" height="48" rx="6" fill="var(--gate-soft)" stroke="var(--fig-warn)" stroke-width="1.4"/>
  <text x="432" y="72" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">自动 AllReduce</text>
  <text x="432" y="89" text-anchor="middle" font-size="11" fill="var(--fig-warn)">沿 Y 轴归约</text>
  <rect x="504" y="52" width="104" height="48" rx="6" fill="var(--fig-surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="556" y="72" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-ink)">Out [B_X, F]</text>
  <text x="556" y="89" text-anchor="middle" font-size="11" fill="var(--fig-muted)">P('X', None)</text>
</svg>`,
        metrics: [
          { label: "代码视角", value: "全局视角（代码零改动）", tone: "good" },
          { label: "通信决策", value: "XLA Shardy 自动猜测", tone: "warn" },
          { label: "隐藏风险", value: "可能静默插巨型 AllGather", tone: "bad" }
        ],
        note: String.raw`只需给输入挂上 <code>NamedSharding(mesh, P('X','Y'))</code> 和 <code>out_shardings=P('X', None)</code>，编译器就会在 HLO 里自动生成局部 <code>[2,1024]</code> 矩阵乘加 <code>AllReduce</code>。但一旦中间图复杂，编译器猜错只能到处塞 <code>with_sharding_constraint</code>“哄编译器”。`,
        code: "mesh = jax.make_mesh((4, 2), ('X', 'Y'), (Auto, Auto))\njax.set_mesh(mesh)\nIn = jnp.zeros((8, 2048), dtype=jnp.bfloat16, device=NamedSharding(mesh, P('X', 'Y')))\nW  = jnp.zeros((2048, 8192), dtype=jnp.bfloat16, device=NamedSharding(mesh, P('Y', None)))\njit_mm = jax.jit(matmul_square, out_shardings=P('X', None))"
      },
      {
        label: "③ Explicit 类型分片 (jax.typeof)",
        svg: `<svg viewBox="0 0 640 132" role="img" aria-label="阶段三：Explicit 模式下分片进入类型系统并在收缩维冲突时强制报错澄清">
  <rect x="16" y="14" width="608" height="104" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="34" y="37" font-size="12" font-weight="600" fill="var(--fig-ink)">Explicit 模式：分片是类型系统一部分，拒绝“编译器瞎猜”</text>
  <rect x="34" y="52" width="184" height="48" rx="6" fill="var(--accent-soft)" stroke="var(--fig-a)" stroke-width="1.3"/>
  <text x="126" y="72" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">bf16[8@X, 2048@Y]</text>
  <text x="126" y="89" text-anchor="middle" font-size="11" fill="var(--fig-muted)">× bf16[2048@Y, 8192]</text>
  <rect x="234" y="52" width="166" height="48" rx="6" fill="var(--gate-soft)" stroke="var(--fig-bad)" stroke-width="1.4"/>
  <text x="317" y="72" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-bad)">追踪期立即报错！</text>
  <text x="317" y="89" text-anchor="middle" font-size="11" fill="var(--fig-bad)">收缩维 Y 输出歧义</text>
  <rect x="416" y="52" width="192" height="48" rx="6" fill="var(--done-soft)" stroke="var(--fig-good)" stroke-width="1.3"/>
  <text x="512" y="72" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">显式声明 out_sharding</text>
  <text x="512" y="89" text-anchor="middle" font-size="11" fill="var(--fig-good)">P('X','Y')→RS 或 P('X',None)→AR</text>
</svg>`,
        metrics: [
          { label: "代码视角", value: "全局视角 + 静态分片类型", tone: "good" },
          { label: "调试体验", value: "jax.typeof 追踪期可见", tone: "good" },
          { label: "遗留天花板", value: "无法手写通信-计算细粒度重叠", tone: "warn" }
        ],
        note: String.raw`把轴类型改为 <code>AxisType.Explicit</code> 后，JAX 亲自在追踪期传播分片。遇到收缩维都被 <code>Y</code> 切分这种“既能 ReduceScatter 又能 AllReduce”的歧义时，**直接报错逼你表态**，彻底消灭静默性能回退。`,
        code: "mesh = jax.make_mesh((4, 2), ('X', 'Y'), (Explicit, Explicit))\n@jax.jit\ndef matmul_square(In, W):\n  # 显式指定 P('X', 'Y') 触发 ReduceScatter（而非默认瞎猜）\n  return jnp.einsum('bd,df->bf', jnp.square(In), W, out_sharding=jax.P('X', 'Y'))"
      },
      {
        label: "④ Manual shard_map (通信重叠)",
        svg: `<svg viewBox="0 0 640 138" role="img" aria-label="阶段四：shard_map 使用环形 ppermute 重叠通信与计算，耗时从 311 微秒降至 244 微秒">
  <rect x="16" y="14" width="608" height="110" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <text x="34" y="36" font-size="12" font-weight="600" fill="var(--fig-ink)">真实 TPU v5e-8 实测对比：默认阻塞 AllGather (311 μs) → shard_map 重叠 (244 μs)</text>

  <text x="34" y="65" font-size="11" font-weight="600" fill="var(--fig-muted)">默认 jit</text>
  <rect x="104" y="48" width="124" height="22" rx="4" fill="var(--fig-bad)"/>
  <text x="166" y="63" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">阻塞 AllGather</text>
  <rect x="232" y="48" width="286" height="22" rx="4" fill="var(--fig-a)"/>
  <text x="375" y="63" text-anchor="middle" font-size="11" fill="var(--surface)">MatMul (共 311 μs)</text>

  <text x="34" y="102" font-size="11" font-weight="600" fill="var(--fig-good)">shard_map</text>
  <rect x="104" y="84" width="96" height="24" rx="4" fill="var(--fig-good)"/>
  <text x="152" y="100" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">块0算∥传1</text>
  <rect x="204" y="84" width="96" height="24" rx="4" fill="var(--fig-good)"/>
  <text x="252" y="100" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">块1算∥传2</text>
  <rect x="304" y="84" width="96" height="24" rx="4" fill="var(--fig-good)"/>
  <text x="352" y="100" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">块2算∥传3</text>
  <rect x="404" y="84" width="96" height="24" rx="4" fill="var(--fig-good)"/>
  <text x="452" y="100" text-anchor="middle" font-size="11" font-weight="600" fill="var(--surface)">块3收尾</text>
  <text x="514" y="100" font-size="11" font-weight="600" fill="var(--fig-good)">244 μs!</text>
</svg>`,
        metrics: [
          { label: "默认 jit 耗时", value: "311 μs（大块 AllGather 阻塞）", tone: "bad" },
          { label: "shard_map 耗时", value: "244 μs（提速 21.5%）", tone: "good" },
          { label: "无分片理论下限", value: "224 μs（仅差 20 μs！）", tone: "accent" }
        ],
        note: String.raw`进入 <code>shard_map</code> 后直接操纵单卡局部块，在 <code>fori_loop(..., unroll=True)</code> 里一边算 <code>lhs @ rhs_chunk</code> 一边用 <code>jax.lax.ppermute</code> 沿环把 <code>lhs</code> 移给邻居——把通信几乎彻底藏进矩阵乘时间里！`,
        code: "def f(i, carrys):\n  accum, lhs = carrys\n  rhs_chunk = jax.lax.dynamic_slice_in_dim(rhs, (idx + i) % axis_size * chunk_size, chunk_size)\n  update = lhs @ rhs_chunk\n  lhs = jax.lax.ppermute(lhs, 'Y', perm=[(j, (j - 1) % axis_size) for j in range(axis_size)])\n  return accum + update, lhs"
      }
    ],
    caption: "4 步演进严格对应原文 Auto → Explicit → Manual (Collective Matmul) 的全部实测数据与源码。"
  },
  sections: [
    {
      anchor: "How Does Parallelism Work in JAX?",
      title: "全局地图：JAX 多卡并行的三大学派与控制权光谱",
      badge: "模式选型 · 三档并行决策矩阵",
      md: String.raw`读整章之前，先把 JAX 分布式编程的**三大学派**装进同一张决策表里（原文开篇的 3×3 表格是整章总纲）：

| 模式 | 编程视角 | 显式分片传播？ | 显式手写通信？ | 典型适用场景 |
| :--- | :---: | :---: | :---: | :--- |
| **Auto**（<code>jax.jit</code> + <code>Auto</code> 轴） | 全局张量 | ❌（XLA Shardy 推） | ❌（编译器自动插） | 快速把单卡模型扩到千卡、早期架构探索 |
| **Explicit**（<code>jax.jit</code> + <code>Explicit</code> 轴） | 全局张量 | ✅（<code>jax.typeof</code> 可查） | ❌（由明确分片决定） | **现代生产代码主力**：防静默退化，兼顾简洁与可控 |
| **Manual**（<code>jax.shard_map</code>） | **单卡局部** | ✅ | ✅（<code>psum</code> / <code>ppermute</code> / <code>all_to_all</code>） | 极致压榨热点：Collective Matmul、MoE AllToAll、Ring Attention |

记住一个极好的工程纪律：**从右往左看成本，从左往右看控制力**——平时尽量呆在 **Explicit** 舒适区，只有当 XProf 证明某块关键算子通信没重叠或编译器实在犯傻时，才局部切进 **<code>shard_map</code>** 写手工流水线（而且三者可以在同一个大程序里无缝混用！）。`,
      viz: {
        type: "svg",
        title: "Shardy (Auto) vs Explicit vs shard_map 控制权与失效方式对比",
        sub: "三种模式不是谁替代谁，而是把“猜分片”和“写通信”两项权限逐级从编译器交还给工程师。",
        svg: `<svg viewBox="0 0 640 232" role="img" aria-label="JAX Auto、Explicit 与 Manual shard_map 三种模式在视角、控制权和排错机制上的对比图">
  <rect x="16" y="16" width="194" height="200" rx="10" fill="var(--surface)" stroke="var(--fig-line)" stroke-width="1.2"/>
  <rect x="16" y="16" width="194" height="36" rx="10" fill="var(--accent-soft)"/>
  <text x="113" y="39" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-a)">1. Auto (Shardy)</text>
  <text x="30" y="74" font-size="11" font-weight="600" fill="var(--fig-ink)">视角：全局完整张量</text>
  <text x="30" y="96" font-size="11" fill="var(--fig-muted)">• 编译器全权推分片</text>
  <text x="30" y="116" font-size="11" fill="var(--fig-muted)">• 自动插入 AR/AG/RS</text>
  <text x="30" y="136" font-size="11" fill="var(--fig-muted)">• 靠 constraint 轻推</text>
  <rect x="28" y="154" width="170" height="48" rx="6" fill="var(--gate-soft)"/>
  <text x="113" y="174" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-warn)">翻车表现</text>
  <text x="113" y="192" text-anchor="middle" font-size="11" fill="var(--fig-warn)">静默插巨型 AllGather</text>

  <rect x="223" y="16" width="194" height="200" rx="10" fill="var(--surface)" stroke="var(--fig-good)" stroke-width="1.5"/>
  <rect x="223" y="16" width="194" height="36" rx="10" fill="var(--done-soft)"/>
  <text x="320" y="39" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-good)">2. Explicit (类型分片)</text>
  <text x="237" y="74" font-size="11" font-weight="600" fill="var(--fig-ink)">视角：全局 + 分片类型</text>
  <text x="237" y="96" font-size="11" fill="var(--fig-muted)">• JAX 追踪期传播规则</text>
  <text x="237" y="116" font-size="11" fill="var(--fig-muted)">• jax.typeof 实时可见</text>
  <text x="237" y="136" font-size="11" fill="var(--fig-muted)">• 歧义处写 out_sharding</text>
  <rect x="235" y="154" width="170" height="48" rx="6" fill="var(--done-soft)"/>
  <text x="320" y="174" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-good)">安全护栏</text>
  <text x="320" y="192" text-anchor="middle" font-size="11" fill="var(--fig-good)">歧义立刻报错、不瞎猜</text>

  <rect x="430" y="16" width="194" height="200" rx="10" fill="var(--surface)" stroke="var(--fig-c)" stroke-width="1.4"/>
  <rect x="430" y="16" width="194" height="36" rx="10" fill="var(--fig-surface)"/>
  <text x="527" y="39" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-c)">3. Manual (shard_map)</text>
  <text x="444" y="74" font-size="11" font-weight="600" fill="var(--fig-ink)">视角：单卡局部切片</text>
  <text x="444" y="96" font-size="11" fill="var(--fig-muted)">• 函数内看到 1/N 形状</text>
  <text x="444" y="116" font-size="11" fill="var(--fig-muted)">• 亲手写 ppermute/psum</text>
  <text x="444" y="136" font-size="11" fill="var(--fig-muted)">• 精确重叠通信与算力</text>
  <rect x="442" y="154" width="170" height="48" rx="6" fill="var(--accent-soft)"/>
  <text x="527" y="174" text-anchor="middle" font-size="11" font-weight="600" fill="var(--fig-a)">工程代价</text>
  <text x="527" y="192" text-anchor="middle" font-size="11" fill="var(--fig-a)">代码最重但零意外通信</text>
</svg>`,
        caption: "左侧原文先讲概念对比，随后三个小节依次给出同一套矩阵乘在这三种模式下的真实可运行代码。"
      },
      readTip: "原文最上方那张 3 行小表高度浓缩了三档差异：注意 Explicit 模式虽然勾选了“显式分片”，但集合通信依然由确定性的分片转换自动生成，无需手写 psum。",
      pitfall: "老资料里经常把自动分片称为 GSPMD，新版 XLA 正在全面迁移到 Shardy（原文链接指向 openxla.org/shardy）——核心心智模型完全一致，只是新编译器的传播算法和接口更规范。"
    },
    {
      anchor: "Auto sharding mode",
      title: "阶段 1：Auto 模式——交给 Shardy 接管方向盘与“哄编译器”困境",
      badge: "阶段 1 · Compiler, take the wheel!",
      md: String.raw`在 Auto 模式下，<code>jax.jit</code> 身兼两职：既做 JIT 编译加速，又根据输入和 <code>out_shardings</code> 自动并行化计算。跟着原文那段 8 核模拟代码逐行对照硬件真相：

1. **零硬件门槛复现**：一行 <code>jax.config.update("jax_num_cpu_devices", 8)</code> 就能在普通笔记本 CPU 上虚拟出 4×2 网格！
2. **输入分片对应符号**：
   - <code>In</code> 形状 <code>(8, 2048)</code>，规格 <code>P('X', 'Y')</code> $\iff \text{In}[B_X, D_Y]$（单卡只拿 <code>[2, 1024]</code>）。
   - <code>W</code> 形状 <code>(2048, 8192)</code>，规格 <code>P('Y', None)</code> $\iff W[D_Y, F]$（单卡拿 <code>[1024, 8192]</code>）。
3. **自动推导出的两步硬件动作**：因为两张矩阵都沿收缩维 $D$ 按 $Y$ 切分，而输出指定 <code>P('X', None)</code>（沿 $Y$ 复制），XLA 自动编译成：
   - 局部矩阵乘产生未归约部分和 $\text{Out}[B_X, F]\{U_Y\}$（在打印的 HLO 里可以清楚看到单卡局部形状 <code>bf16[2, 1024]</code>！）；
   - 自动追加 <code>ROOT %AllReduce</code> 沿 $Y$ 轴求全和。

### 为什么 Auto 模式常被工程师吐槽为 “Compiler Tickling”？
一旦模型变深，Shardy 偶尔会推导出离谱的中间分片（例如插入占满 80% 时间线的巨型 AllGather）。传统修法是在关键中间变量上贴 <code>jax.lax.with_sharding_constraint(hidden, P('X', 'Y'))</code>——原文坦言过去 60% 的 JAX 并行调优都在干这事，但你贴完所有约束依然无法百分之百保证编译器听话。这就引出了更现代的 **Explicit 模式**。`,
      readTip: "留意原文脚注提到的创建分片数组的三种等效写法：建数组时传 device=NamedSharding、建完调 jax.device_put(..., P(...))，或者包在 jit 里指定 out_shardings。",
      pitfall: "在 Auto 模式下只改一个下游算子的 shape，有时会引起上游 Shardy 分片推导连锁雪崩，造成毫无征兆的性能腰斩——线上发布前必须养成对比 HLO 文本或 XProf Trace 的习惯。"
    },
    {
      anchor: "Explicit sharding mode",
      title: "阶段 2：Explicit 模式——把分片写进类型系统，拒绝静默翻车",
      badge: "阶段 2 · Sharding in Types",
      md: String.raw`Explicit 模式的思想非常优雅：**别等到 XLA 后端黑盒瞎猜，直接在 JAX 前端类型系统里完成分片传播！**

- 建网格时只需把轴类型换成 <code>AxisType.Explicit</code>，之后每一步张量的分片都会明明白白印在 <code>jax.typeof(x)</code> 里，例如 <code>bfloat16[8@X, 2048@Y]</code>。
- **逐元素算子**（如 <code>x * 2</code>）：规则唯一，自动保留原分片 <code>float32[8@X, 2@Y]</code>。
- **有通信歧义的算子（精髓所在！）**：还是刚才那个 <code>In[8@X, 2048@Y] @ W[2048@Y, 8192]</code>，因为收缩维都被 <code>Y</code> 切分，输出既可以选 <code>P('X', 'Y')</code>（触发 **ReduceScatter**），也可以选 <code>P('X', None)</code>（触发 **AllReduce**）。
  - 在 Auto 模式下，编译器会悄悄替你二选一；
  - 在 Explicit 模式下，**JAX 直接在追踪期抛出清晰报错**，强迫你把意图写成 <code>jnp.einsum(..., out_sharding=jax.P('X', 'Y'))</code>！

而且你不必整套代码“一刀切”：JAX 提供了 <code>jax.sharding.auto_axes</code> 与 <code>jax.sharding.explicit_axes</code>，允许在同一个模型里按模块自由混搭 Auto 和 Explicit！`,
      readTip: "把原文报错信息的两行英文读一遍：Contracting dimensions are sharded and it is ambiguous how the output should be sharded——这种“编译期把通信成本暴露给作者”的设计，正是 Explicit 模式成为新标准的核心原因。",
      pitfall: "Explicit 模式能根治“通信选错种类”（比如不想要的 AllGather），但它仍属于全局视角：如果你想把一个 AllGather 拆成 4 次环形微传输去和矩阵乘重叠，就必须进入下一阶段的 shard_map。"
    },
    {
      anchor: "Manual sharding mode via shard_map",
      title: "阶段 3：shard_map 手动掌控——亲手写出提速 21% 的 Collective Matmul",
      badge: "阶段 3 · 单卡视角与通信-计算重叠",
      md: String.raw`进入 <code>@jax.shard_map(in_specs=..., out_specs=...)</code>，世界瞬间从“全局大数组”切换成**每张卡只看自己手里 1/N 切片**的局部视角：

### 热身小例：<code>slice_and_average</code>
全局 <code>x</code> 长 512，按 <code>P(('x','y'))</code> 切到 2×4=8 张卡上，函数体里 <code>assert x.shape == (64,)</code>！直接取每卡前 4 个元素 <code>x[:4]</code> 再调 <code>jax.lax.pmean(..., axis_name=('x','y'))</code>，两行代码就优雅实现了非连续跨卡均值（用全局 <code>jit</code> 写不仅要折腾复杂的 reshape，还容易把编译器绕晕）。

### 压轴大戏：Collective Matmul（通信与计算重叠）
场景是 Transformer 极高频的模型并行上投影：$A[B_X, D_Y] \times_D W[D, F_Y] \to \text{Out}[B_X, F_Y]$。
- **朴素做法（默认 <code>jit</code>，耗时 311 μs）**：先沿 $Y$ 轴阻塞式 <code>AllGather(A)</code> 拼出完整 $A[B_X, D]$，MXU 全程傻等通信结束，然后再一口气乘 $W$。
- **手工重叠做法（<code>shard_map</code>，耗时 244 μs，逼近无分片基线 224 μs！）**：
  1. 把 $W$ 沿收缩维 $D$ 逻辑切成 <code>axis_size = 4</code> 块；
  2. 在 <code>jax.lax.fori_loop(0, axis_size - 1, f, ..., unroll=True)</code> 的每轮迭代里：
     - 切出与当前手里 <code>lhs</code> 对应的 <code>rhs_chunk = dynamic_slice_in_dim(...)</code>，立刻在 MXU 上算出局部乘积累加进 <code>accum</code>；
     - **同时**用 <code>jax.lax.ppermute</code> 把当前 <code>lhs</code> 沿着环向左移交给相邻芯片，接收下一块激活；
  3. 展开循环后，XLA 底层调度器就能把第 $i$ 轮的矩阵乘与第 $i$ 轮的 <code>ppermute</code> 完美并行排期，把整块 AllGather 从时间线上“变魔术般抹掉”！`,
      readTip: "精读原文 313–342 行代码时，特别留意三个极其讲究的细节：① 为什么只循环 axis_size - 1 次、把最后一块放在循环外？（避免白做一次多余的末尾 ppermute）；② 为什么要加 unroll=True？（展开后 XLA 才能看见跨迭代的数据独立性并重排重叠）；③ 为什么 accum 要调 jax.lax.pcast(..., to='varying')？（满足 Explicit 轴下各卡累加器值不同的类型约束）。",
      pitfall: "不要为了炫技把全模型都改写成 shard_map——手写环形通信一旦写错索引或 perm 方向很容易静默算错数，务必像原文第 351 行那样先用 np.testing.assert_array_equal 和全局 jit 基线严格对拍！"
    },
    {
      anchor: "Worked Problems",
      title: "动手升级：从局部 Roll 到 MoE AllToAll 与双向环形流水线",
      badge: "课后实战 · 4 道工业级编程题攻略",
      md: String.raw`原文末尾的 4 道题直接对标前沿大模型基础设施里的真实内核：

- **Q1（分片内均值 & 分片内 <code>jnp.roll</code>）**：对比全局 <code>jit</code> 版本丑陋的 4 维 <code>reshape(X, S//X, Y, D//Y)</code> 与 <code>shard_map</code> 版本的一行 <code>lambda x: jnp.roll(x, shift, axis=0) - x</code>——直观体会“局部操作就该用局部视角写”。
- **Q2（从零演进分布式 MoE，必做！）**：
  1. **最朴素本地版**：<code>scan</code> 遍历 $E$ 个专家，每个专家乘全部 token 再乘 0/1 mask（白算 $(E-1)/E$ 废 FLOPs）；
  2. **高效排序无填充版**：按路由 <code>B</code> 对 token 排序，直接调用 <code>jax.lax.ragged_dot</code> 消除所有 padding 浪费；
  3. **跨卡防 OOM 版**：如果直接对 <code>W[E_X, D, F]</code> 做全局 <code>jit</code>，XLA 往往会傻乎乎 <code>AllGather</code> 全部激活导致显存爆炸！在 <code>shard_map</code> 里按 <code>chunk_size=128</code> 分块排序 + <code>jax.lax.all_to_all</code> 把 token 发给对应专家所在卡再做本地矩阵乘，才是大规模 MoE 的正解。
- **Q3（补全完整 Transformer FFW 块）**：把正文里的 **AllGather Collective Matmul（上投影）** 与 Q3.2 的 **ReduceScatter Collective Matmul（下投影：边算边把部分和沿环 <code>ppermute</code> 累加传给目标卡）** 拼起来，就得到了完整的全重叠 Megatron FFW 块！
- **Q4（单向环 → 双向环提速 2 倍）**：正文示例只朝 <code>(j - 1) % axis_size</code> 一个方向传数据，只用到了一半的 TPU 双向 ICI 链路！把 <code>lhs</code> 沿特征维一分为二，一半向左环传、一半向右环传，就能吃满双倍通信带宽！`,
      readTip: "做 Q2 的 MoE 实现和 Q3.2 的 ReduceScatter Collective Matmul 时，先在纸上用 4 张卡画一遍数据块流动轨迹，再上 8 核 CPU 模拟跑 assert_array_equal 验证正确性。",
      pitfall: "注意 Q3.1 原文给出的真实提醒：用 psum 做 AllReduce 重叠矩阵乘时，受限于 XLA 后端对 psum 调度的处理，有时反而跑不过基线——任何“手工优化”都必须用 XProf 实测验证，绝不凭直觉合并上线。"
    }
  ],
  checks: [
    {
      q: "同样是全局视角写代码，Explicit Sharding 模式相比 Auto 模式最大的工程优势是什么？它什么时候会报错？",
      a: String.raw`Explicit 模式把分片纳入 JAX 前端类型系统（可通过 <code>jax.typeof</code> 在追踪期直接查看），不再让后端编译器黑盒猜测。当某个算子存在多种合法输出分片、且对应不同集合通信时（例如两张输入矩阵都在收缩维按 <code>Y</code> 切分，输出既可 <code>P('X','Y')</code> 触发 ReduceScatter，也可 <code>P('X',None)</code> 触发 AllReduce），它会立即在追踪期报错，强迫开发者用 <code>out_sharding</code> 显式消歧。`
    },
    {
      q: "在正文 Collective Matmul 的 shard_map 代码里，为什么一定要给 fori_loop 传 unroll=True，并且把最后一次计算单独拎到循环外面？",
      a: String.raw`传 <code>unroll=True</code> 把循环完全展开成静态平铺的 HLO 指令，XLA 调度器才能跨迭代把第 $i$ 块的矩阵乘与第 $i$ 块的 <code>ppermute</code> 重叠排期；把最后一次 <code>i = axis_size - 1</code> 拎出循环，是因为所有 4 块激活都已经算完，没必要再白跑一轮多余的 <code>ppermute</code> 通信。`
    },
    {
      q: "正文里的 Collective Matmul 只使用了单向环形移位 (j - 1) % axis_size。如果硬件具备全双工双向 ICI，怎样改动才能让通信吞吐再翻倍？",
      a: String.raw`将每次需要轮转的局部张量拆成两半，一半沿着 <code>(j - 1) % axis_size</code> 逆时针传递，另一半同时沿着 <code>(j + 1) % axis_size</code> 顺时针传递，从而同时跑满双向链路带宽（使最远跳数减半、有效通信带宽翻倍）。`
    }
  ]
});
