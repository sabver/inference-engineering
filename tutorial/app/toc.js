/* 目录：章节清单的唯一真相源（PLAN §4）
   受保护文件。新增章节时在这里登记，并把 status 从 "planned" 改成 "built"。
   file 为 null 表示还没建，导航会显示为灰的。 */

window.TOC = {
  phases: [
    { id: "p0", name: "坐标系" },
    { id: "p1", name: "定量基础" },
    { id: "p2", name: "硬件与 kernel" },
    { id: "p3", name: "推理技术" },
    { id: "p4", name: "生产" },
    { id: "px", name: "附录" }
  ],
  chapters: [
    { n: "00", phase: "p0", title: "推理工程是什么", file: "00-what-is-inference-engineering.html", status: "built", lab: "全书地图" },
    { n: "01", phase: "p1", title: "一次生成里到底发生了什么", file: "01-decode-loop.html", status: "built", lab: "含手写实验" },
    { n: "02", phase: "p1", title: "算术强度与屋顶线", file: "02-roofline.html", status: "built", lab: "含屋顶线实测" },
    { n: "03", phase: "p1", title: "显存去哪了", file: "03-memory.html", status: "built", lab: "含显存账本" },
    { n: "04", phase: "p1", title: "延迟指标学", file: "04-latency-metrics.html", status: "built", lab: "含排队仿真" },
    { n: "05", phase: "p2", title: "GPU 心智模型", file: "05-gpu-model.html", status: "built", lab: "含硬件微基准" },
    { n: "06", phase: "p2", title: "kernel 与融合", file: "06-kernels.html", status: "built", lab: "含访存实测" },
    { n: "07", phase: "p2", title: "注意力的演化", file: "07-attention.html", status: "built", lab: "手写 FlashAttn" },
    { n: "08", phase: "p3", title: "量化", file: "08-quantization.html", status: "built", lab: "含离群值实验" },
    { n: "09", phase: "p3", title: "批处理与调度", file: "09-batching.html", status: "built", lab: "Nano-vLLM · 调度" },
    { n: "10", phase: "p3", title: "KV cache 管理", file: "10-kv-cache.html", status: "built", lab: "Nano-vLLM · 模拟器" },
    { n: "11", phase: "p3", title: "投机解码", file: "11-speculative.html", status: "built", lab: "Nano-vLLM · 投机" },
    { n: "12", phase: "p3", title: "并行与分离部署", file: "12-parallelism.html", status: "built", lab: "Nano-vLLM · TP" },
    { n: "13", phase: "p4", title: "服务工程", file: "13-serving.html", status: "built", lab: "含运维仿真" },
    { n: "14", phase: "p4", title: "其他模态", file: "14-modalities.html", status: "built", lab: "含多模态验算" },
    { n: "F",  phase: "px", title: "附录 F · 核心概念微教程", file: "F-concepts.html", status: "built", early: true, lab: "23 图交互" },
    { n: "E",  phase: "px", title: "附录 E · 云环境搭建", file: "E-cloud-setup.html", status: "built", early: true },
    { n: "A",  phase: "px", title: "附录 A · 双语术语表", file: "A-glossary.html", status: "built" },
    { n: "B",  phase: "px", title: "附录 B · 估算工具箱", file: "B-formulas.html", status: "built" },
    { n: "C",  phase: "px", title: "附录 C · 本地资料索引", file: "C-sources.html", status: "built" },
    { n: "D",  phase: "px", title: "附录 D · 费曼练习总表", file: "D-feynman.html", status: "built" }
  ]
};
