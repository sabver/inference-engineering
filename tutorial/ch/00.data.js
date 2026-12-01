/* 第 00 章 复习数据（PLAN §10.5）
   概念卡 + 中译英练习。句子都取自本章正文的实际表达，不是为出题现编。 */
IE.addChapterData({
  ch: "00",

  concepts: [
    { en: "inference", zh: "推理",
      def: "把训练好的权重放进生产环境，持续响应请求。",
      why: "它和训练是两种相反的工程问题：训练一次性、可重跑，推理 7×24、不能等。",
      fig: "fig-00-1", sec: "s-mech" },

    { en: "KV cache", zh: "KV 缓存",
      def: "每条请求在显存里占的一块空间，存提示词与已生成的上下文。",
      why: "它决定并发上限——不是算力决定的，是这块空间决定的。",
      fig: "fig-00-3", sec: "s-quant" },

    { en: "tail latency", zh: "尾延迟（为什么它才是验收口径）",
      def: "验收一个推理服务看的是尾部，不是均值。精确定义在第 4 章。",
      why: "均值好看但 p99 崩了，服务一样不能用——所以本教程从第 0 章起，所有延迟结论都按 p99 说。",
      sec: "s-mech" },

    { en: "throughput", zh: "吞吐",
      def: "单位时间内系统处理完的 token 或请求数量。",
      why: "它和延迟互相拉扯：提高吞吐的手段通常让单个用户等得更久。",
      sec: "s-tradeoff" },

    { en: "GPU utilization", zh: "GPU 利用率",
      def: "有 kernel 在执行的时间占比，不代表算力被用满。",
      why: "本章开头的矛盾全在这里：利用率 30% 不等于卡有富余。",
      fig: "fig-00-2", sec: "s-mech" },

    { en: "concurrency limit", zh: "并发上限",
      def: "显存装得下的最大同时在处理的请求数。",
      why: "它可以在部署前算出来，不需要压测才知道。",
      fig: "fig-00-3", sec: "s-quant" },

    { en: "batch size", zh: "批大小",
      def: "一次迭代里一起处理的请求数。",
      why: "最直接的吞吐与延迟调节旋钮，也是最常被调错的那个。",
      sec: "s-tradeoff" },

    { en: "quantization", zh: "量化",
      def: "用更少的比特表示权重或缓存，换取空间与速度。",
      why: "腾出显存最立竿见影的手段，代价是质量，第 8 章细算。",
      sec: "s-tradeoff" },

    { en: "offline batch inference", zh: "离线批处理",
      def: "没有用户在等结果、只看总时长的推理任务。",
      why: "本教程大半内容在它身上不成立——延迟约束消失了。",
      sec: "s-limits" },

    { en: "cost per million tokens", zh: "每百万 token 成本",
      def: "推理服务的单位经济学指标，决定业务能不能做。",
      why: "延迟和吞吐之外的第三个维度，常常是真正的约束。",
      sec: "s-tradeoff" }
  ],

  english: [
    { zh: "推理就是把训练好的权重放进生产环境，7×24 地响应请求。",
      en: "Inference means serving trained weights in production, answering requests around the clock.",
      kind: "def", keys: ["inference", "serving", "production"] },

    { zh: "KV 缓存是每条请求在显存里占的那块空间，用来存提示词和已经生成的上下文。",
      en: "The KV cache is the block of GPU memory each request holds to store the prompt and the context it has already generated.",
      kind: "def", keys: ["KV cache", "GPU memory", "prompt", "context"] },

    { zh: "p99 指的大致是一百次请求里最慢那次的延迟。",
      en: "p99 is roughly the latency of the slowest request out of a hundred.",
      kind: "def", keys: ["p99", "latency", "slowest"] },

    { zh: "卡并没有跑满，服务却慢得没法用。",
      en: "The GPU is not saturated, yet the service is too slow to be usable.",
      kind: "explain", keys: ["saturated", "too slow"] },

    { zh: "并发上限不是性能问题，而是显存的算术问题。",
      en: "The concurrency limit is not a performance problem; it is a question of memory arithmetic.",
      kind: "explain", keys: ["concurrency limit", "memory arithmetic"] },

    { zh: "权重先吃掉 14 GB，剩下的才归 KV 缓存。",
      en: "The weights take 14 GB first, and only what is left goes to the KV cache.",
      kind: "explain", keys: ["weights", "KV cache"] },

    { zh: "把批大小开大，吞吐上升、每 token 成本下降，但每个用户都等得更久。",
      en: "Increasing the batch size raises throughput and lowers the cost per token, but every user waits longer.",
      kind: "explain", keys: ["batch size", "throughput", "cost per token"] },

    { zh: "训练慢了只是多等几天，推理慢了是产品事故。",
      en: "A slow training run only means waiting a few more days; slow inference is a product incident.",
      kind: "explain", keys: ["training run", "inference", "incident"] },

    { zh: "量化能腾出显存，但要付质量的代价。",
      en: "Quantization frees up memory, but you pay for it in quality.",
      kind: "explain", keys: ["quantization", "frees up memory", "quality"] },

    { zh: "离线批处理没有人在等结果，只要总时长可以接受。",
      en: "In offline batch inference nobody is waiting for the result, so only the total runtime matters.",
      kind: "explain", keys: ["offline batch inference", "total runtime"] },

    { zh: "当延迟、吞吐和成本三者不打架时，你不需要推理工程。",
      en: "When latency, throughput and cost are not in conflict, you do not need inference engineering.",
      kind: "explain", keys: ["latency", "throughput", "cost", "in conflict"] },

    { zh: "尾延迟比平均值更要命。",
      en: "Tail latency matters more than the average.",
      kind: "collocation", keys: ["tail latency", "average"] },

    { zh: "GPU 利用率",
      en: "GPU utilization",
      kind: "collocation", keys: ["GPU utilization"] },

    { zh: "每百万 token 成本",
      en: "cost per million tokens",
      kind: "collocation", keys: ["cost per million tokens"] },

    { zh: "可用显存上限",
      en: "available memory headroom",
      kind: "collocation", keys: ["memory headroom"] }
  ]
});
