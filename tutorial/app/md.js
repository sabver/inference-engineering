/* Markdown + LaTeX 数学公式渲染器（离线版：本地 markdown-it + KaTeX）
   支持：
   - 完整 CommonMark + GFM（表格、删除线、嵌套列表、任务列表、反斜杠转义、自动链接、HTML 内嵌）
   - LaTeX 数学公式：块级 $$...$$（含缩进列表内与多行环境）、行内 $$...$$、行内 $...$、\(...\)
   - scaling-book（Jekyll / Distill / Kramdown）：
     {% include figure.liquid ... %}、{% details %}...{% enddetails %}、{% raw %}、
     {{ '...' | relative_url }}、markdown=1 块/行内标签、<d-footnote>、<d-cite>、\red/\blue 等宏
   - llm-inference-handbook（Docusaurus / MDX）：
     :::note/tip/info/warning/caution/danger、mdx-code-block、<Diagram />、<Tabs>/<TabItem>、
     <LinkList>、<Features>、<ContactCallout>、<DocCardList />、在线交互组件占位提示
   - 统一链接 / 图片 / iframe 路径改写与交互增强（read.html 与 excerpt.js 共用）
*/
(function () {
  "use strict";
  var M = window.IEMd = {};

  /* 记录 md.js 自身所在目录，便于按需加载本地 vendor（供章节页 excerpt.js 等使用） */
  var scriptBase = (function () {
    try {
      var cur = document.currentScript;
      if (cur && cur.src) return cur.src.replace(/[^/?#]+(?:\?.*)?(?:#.*)?$/, "");
    } catch (e) {}
    return "";
  })();

  var readyPromise = null;

  function ensureCss(href) {
    if (typeof document === "undefined" || !document.head) return;
    var links = document.querySelectorAll('link[rel="stylesheet"]');
    for (var i = 0; i < links.length; i++) {
      var h = links[i].getAttribute("href") || "";
      if (h.indexOf("katex") >= 0) return;
    }
    var l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = href;
    document.head.appendChild(l);
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error("加载脚本失败：" + src)); };
      document.head.appendChild(s);
    });
  }

  /* 确保 markdown-it 与 KaTeX 已加载；read.html 静态引入时会同步直接就绪 */
  M.ready = function () {
    if (typeof window !== "undefined" && typeof window.markdownit === "function" && window.katex) {
      if (scriptBase) ensureCss(scriptBase + "vendor/katex/katex.min.css");
      return Promise.resolve();
    }
    if (readyPromise) return readyPromise;
    var base = scriptBase || "app/";
    ensureCss(base + "vendor/katex/katex.min.css");
    var jobs = [];
    if (typeof window.markdownit !== "function") jobs.push(loadScript(base + "vendor/markdown-it.min.js"));
    if (!window.katex) jobs.push(loadScript(base + "vendor/katex/katex.min.js"));
    readyPromise = Promise.all(jobs).then(function () {});
    return readyPromise;
  };

  /* ── 基础工具 ── */
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function stripInlineMd(s) {
    return String(s || "")
      .replace(/<[^>]+>/g, "")
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/[*_~]+/g, "");
  }

  function slug(s) {
    return stripInlineMd(s).toLowerCase().trim()
      .replace(/[^\w\u4e00-\u9fff\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");
  }
  M.slug = slug;

  function normPath(p) {
    var segs = String(p).split("/"), out = [];
    for (var i = 0; i < segs.length; i++) {
      var sg = segs[i];
      if (!sg || sg === ".") continue;
      if (sg === "..") {
        if (out.length && out[out.length - 1] !== "..") out.pop();
        else out.push("..");
      } else {
        out.push(sg);
      }
    }
    return out.join("/");
  }
  M.normPath = normPath;

  /* Handbook 目录结构（用于解析目录型路由与渲染 <DocCardList />） */
  var HB_ROOT = "books/web-books/llm-inference-handbook/docs/";
  var HB_STATIC = "books/web-books/llm-inference-handbook/static/";
  var SB_ROOT = "books/web-books/scaling-book/";

  var HB_DIRS = {
    "": [
      "llm-inference-basics/", "getting-started/", "model-preparation/",
      "model-interaction/", "inference-optimization/", "kernel-optimization/",
      "infrastructure-and-operations/"
    ],
    "llm-inference-basics": [
      "what-is-llm-inference", "how-does-llm-inference-work",
      "training-inference-differences", "cpu-vs-gpu-vs-tpu", "llm-inference-metrics"
    ],
    "getting-started": [
      "choosing-the-right-model", "choosing-the-right-gpu",
      "choosing-the-right-inference-framework", "calculating-gpu-memory-for-llms",
      "serverless-vs-self-hosted-llm-inference", "bring-your-own-cloud", "on-prem-llms"
    ],
    "model-preparation": [
      "llm-quantization", "llm-fine-tuning", "llm-distillation"
    ],
    "model-interaction": [
      "inference-parameters", "prompt-engineering", "structured-outputs",
      "function-calling", "model-context-protocol", "agent-harnesses",
      "openai-compatible-api", "anthropic-compatible-api", "deterministic-inference"
    ],
    "inference-optimization": [
      "static-dynamic-continuous-batching", "pagedattention", "prefix-caching",
      "kv-cache-offloading", "speculative-decoding",
      "data-tensor-pipeline-expert-hybrid-parallelism", "prefill-decode-disaggregation",
      "inference-routing", "offline-batch-inference", "llm-performance-benchmarks"
    ],
    "kernel-optimization": [
      "kernel-optimization-for-llm-inference", "gpu-architecture-fundamentals/",
      "flashattention", "kernel-optimization-tools"
    ],
    "kernel-optimization/gpu-architecture-fundamentals": [
      "threads-warps-blocks", "streaming-multiprocessors", "gpu-memory", "tensor-cores"
    ],
    "infrastructure-and-operations": [
      "what-is-llm-inference-infrastructure", "build-and-maintenance-cost",
      "distributed-inference", "fast-scaling", "comprehensive-observability",
      "multi-cloud-and-cross-region-inference", "multi-model-inference-pipelines",
      "inferenceops-and-management"
    ]
  };

  /* Handbook 在线交互组件 → 本教程对应本地交互组件的映射 */
  var LOCAL_WIDGET_MAP = {
    GPUMemoryCalculator: { ch: "03-memory.html#s-quant", label: "第 03 章 · W2 显存与并发计算器" },
    KVCacheCalculator: { ch: "03-memory.html#s-quant", label: "第 03 章 · W2 显存与并发计算器" },
    QuantizationVisualizer: { ch: "08-quantization.html#s-quant", label: "第 08 章 · W6 位宽与屋顶线探针" },
    BatchingSimulator: { ch: "09-batching.html#s-tradeoff", label: "第 09 章 · W3 批处理调度模拟器" },
    ChunkedPrefillVisualizer: { ch: "09-batching.html#s-quant", label: "第 09 章 · W4 分块预填充模拟器" },
    InferenceCostCalculator: { ch: "13-serving.html#s-tradeoff", label: "第 13 章 · W8 容量与成本估算器" }
  };

  var ADMONITION_LABELS = {
    note: "Note",
    tip: "Tip",
    info: "Info",
    warning: "Warning",
    caution: "Caution",
    danger: "Danger"
  };

  /* ── 去掉 Jekyll / Docusaurus 的 front matter、MDX import 与注释 ── */
  function strip(src) {
    var t = String(src == null ? "" : src).replace(/^\uFEFF/, "");
    t = t.replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, "");
    t = t.replace(/^\+\+\+\r?\n[\s\S]*?\r?\n\+\+\+[ \t]*(?:\r?\n|$)/, "");
    t = t.replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?[ \t]*$/gm, "");
    t = t.replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
    return t;
  }
  M.strip = strip;

  /* ── BibTeX 轻量解析（用于 scaling-book 的 <d-cite>） ── */
  M.parseBib = function (bibText) {
    var out = {};
    if (!bibText) return out;
    var re = /@(\w+)\s*\{\s*([^,\s]+)\s*,([\s\S]*?)\n\}/g;
    var m;
    while ((m = re.exec(bibText)) !== null) {
      var key = m[2].trim();
      var body = m[3];
      var entry = { key: key };
      var fre = /(\w+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|\{((?:[^{}]|\{[^{}]*\})*)\}|(\w+))/g;
      var fm;
      while ((fm = fre.exec(body)) !== null) {
        var k = fm[1].toLowerCase();
        var v = (fm[2] != null ? fm[2] : fm[3] != null ? fm[3] : fm[4] || "")
          .replace(/\s+/g, " ")
          .replace(/[{}]/g, "")
          .trim();
        entry[k] = v;
      }
      if (entry.howpublished) {
        var um = /\\url\{([^}]+)\}/.exec(entry.howpublished) || /(https?:\/\/\S+)/.exec(entry.howpublished);
        if (um) entry.url = um[1].replace(/[}"']+$/, "");
      }
      if (entry.author) {
        var authors = entry.author.split(/\s+and\s+/i);
        var first = authors[0].trim();
        var surname = first.indexOf(",") >= 0 ? first.split(",")[0].trim() : first.split(/\s+/).pop();
        entry.shortAuthor = authors.length > 1 ? surname + " et al." : surname;
      }
      out[key] = entry;
    }
    return out;
  };

  /* ── 仅在围栏代码块之外执行变换 ── */
  function mapOutsideFences(text, fn) {
    var lines = text.split(/\r?\n/);
    var out = [], buf = [], fenceChar = "", fenceLen = 0;

    function flush() {
      if (buf.length) {
        out.push(fn(buf.join("\n")));
        buf = [];
      }
    }

    for (var i = 0; i < lines.length; i++) {
      var L = lines[i];
      if (!fenceChar) {
        var open = L.match(/^[ ]{0,3}(`{3,}|~{3,})(.*)$/);
        if (open) {
          /* 行内三反引号如 ```code``` 在同一行结束，不是围栏代码块 */
          var ch = open[1].charAt(0), len = open[1].length, rest = open[2] || "";
          if (ch === "`" && rest.indexOf(open[1]) >= 0) {
            buf.push(L);
            continue;
          }
          flush();
          fenceChar = ch;
          fenceLen = len;
          out.push(L);
          continue;
        }
        buf.push(L);
      } else {
        out.push(L);
        var closeRe = new RegExp("^[ ]{0,3}" + fenceChar + "{" + fenceLen + ",}[ \\t]*$");
        if (closeRe.test(L)) {
          fenceChar = "";
          fenceLen = 0;
        }
      }
    }
    flush();
    return out.join("\n");
  }

  /* ── 仅在行内反引号之外执行替换 ── */
  function replaceOutsideInlineCode(text, fn) {
    var parts = text.split(/(`+[^`\n]*?`+)/);
    for (var i = 0; i < parts.length; i += 2) {
      parts[i] = fn(parts[i]);
    }
    return parts.join("");
  }

  /* ── 解析 figure.liquid 属性（支持多行 caption 与转义引号 \"） ── */
  function parseLiquidAttrs(str) {
    var attrs = {};
    var i = 0, n = str.length;
    while (i < n) {
      while (i < n && /\s/.test(str.charAt(i))) i++;
      if (i >= n) break;
      var kStart = i;
      while (i < n && /[a-zA-Z0-9_-]/.test(str.charAt(i))) i++;
      var key = str.slice(kStart, i);
      while (i < n && /\s/.test(str.charAt(i))) i++;
      if (i >= n || str.charAt(i) !== "=") {
        if (key) attrs[key] = "true";
        continue;
      }
      i++; // skip '='
      while (i < n && /\s/.test(str.charAt(i))) i++;
      var val = "";
      if (i < n && (str.charAt(i) === '"' || str.charAt(i) === "'")) {
        var q = str.charAt(i++);
        while (i < n) {
          var c = str.charAt(i);
          if (c === "\\" && i + 1 < n && (str.charAt(i + 1) === q || str.charAt(i + 1) === "\\")) {
            val += str.charAt(i + 1);
            i += 2;
            continue;
          }
          if (c === q) { i++; break; }
          val += c;
          i++;
        }
      } else {
        var vStart = i;
        while (i < n && !/\s/.test(str.charAt(i))) i++;
        val = str.slice(vStart, i);
      }
      if (key) attrs[key] = val;
    }
    return attrs;
  }

  /* ── 预处理 KaTeX 公式（修正少量 MathJax 独有写法以零报错渲染） ── */
  function normalizeTex(tex, displayMode) {
    var s = String(tex || "").trim();
    if (!displayMode) {
      s = s.replace(/\\begin\{equation\*?\}([\s\S]*?)\\end\{equation\*?\}/g, "$1");
    }
    /* KaTeX 不允许 \text{...} 内部出现未转义的 _（MathJax 允许，如 \text{num_params}） */
    s = s.replace(/(\\(?:text|textrm|textbf|textsf|texttt|textnormal))\{([^{}]*)\}/g, function (_, cmd, inner) {
      return cmd + "{" + inner.replace(/(^|[^\\])_/g, "$1\\_") + "}";
    });
    /* 去掉 math 块里 \def 与环境之间的多余纯空行 */
    s = s.replace(/\r?\n[ \t]*\r?\n+/g, "\n");
    return s;
  }

  function renderMath(tex, displayMode, ctx) {
    var clean = normalizeTex(tex, displayMode);
    if (!clean) return "";
    if (typeof window !== "undefined" && window.katex && typeof window.katex.renderToString === "function") {
      try {
        var html = window.katex.renderToString(clean, {
          displayMode: !!displayMode,
          throwOnError: false,
          strict: false,
          trust: true,
          macros: ctx.macros,
          globalGroup: false
        });
        if (displayMode) {
          return '<div class="md-math-block">' + html + "</div>";
        }
        return '<span class="md-math-inline">' + html + "</span>";
      } catch (e) {
        return (displayMode ? '<div class="md-math-block md-math-fallback"><code>' : '<code class="md-math-fallback">') +
          esc(clean) + (displayMode ? "</code></div>" : "</code>");
      }
    }
    return (displayMode ? '<div class="md-math-block md-math-fallback"><code>' : '<code class="md-math-fallback">') +
      esc(clean) + (displayMode ? "</code></div>" : "</code>");
  }

  /* ── markdown-it 数学插件（支持 $$ 块、缩进列表内 $$、行内 $$、行内 $、\(...\)） ── */
  function mathPlugin(md, ctx) {
    /* 1. 块级数学：$$ ... $$（可打断段落、可缩进于列表/引用内、允许块内空行） */
    function mathBlock(state, startLine, endLine, silent) {
      var pos = state.bMarks[startLine] + state.tShift[startLine];
      var max = state.eMarks[startLine];
      if (pos + 2 > max) return false;
      if (state.src.charCodeAt(pos) !== 0x24 || state.src.charCodeAt(pos + 1) !== 0x24) return false;

      var afterOpen = pos + 2;
      var firstLine = state.src.slice(afterOpen, max);
      var trimmedFirst = firstLine.trim();
      var closeInFirst = firstLine.indexOf("$$");

      var content = "";
      var nextLine = startLine;

      if (closeInFirst >= 0) {
        /* 同一行出现闭合 $$：仅当后面没有其余文字时才作为块级公式；
           否则（如 "$$A$$ and $$B$$"）让行内公式规则处理 */
        var afterClose = firstLine.slice(closeInFirst + 2).trim();
        if (afterClose.length > 0) return false;
        content = firstLine.slice(0, closeInFirst);
        nextLine = startLine + 1;
      } else {
        /* 多行 $$ ... $$ 块 */
        var found = false;
        var lines = [];
        if (trimmedFirst) lines.push(firstLine);
        for (nextLine = startLine + 1; nextLine < endLine; nextLine++) {
          var lPos = state.bMarks[nextLine] + state.tShift[nextLine];
          var lMax = state.eMarks[nextLine];
          var lineText = state.src.slice(lPos, lMax);
          var cIdx = lineText.indexOf("$$");
          if (cIdx >= 0) {
            var beforeClose = lineText.slice(0, cIdx);
            if (beforeClose.trim()) lines.push(beforeClose);
            found = true;
            nextLine++;
            break;
          }
          lines.push(lineText);
        }
        if (!found) return false;
        content = lines.join("\n");
      }

      if (silent) return true;

      state.line = nextLine;
      var token = state.push("math_block", "math", 0);
      token.block = true;
      token.content = content;
      token.map = [startLine, state.line];
      token.markup = "$$";
      return true;
    }

    /* 2. 行内数学：$$...$$、$...$、\(...\) */
    function isSpace(ch) {
      return ch === 0x20 || ch === 0x09 || ch === 0x0A || ch === 0x0D;
    }
    function isDigit(ch) {
      return ch >= 0x30 && ch <= 0x39;
    }
    function isEscaped(src, idx) {
      var backslashes = 0;
      for (var k = idx - 1; k >= 0 && src.charCodeAt(k) === 0x5C; k--) backslashes++;
      return (backslashes % 2) === 1;
    }

    function mathInline(state, silent) {
      var src = state.src;
      var pos = state.pos;
      var max = state.posMax;

      /* \( ... \) 行内公式 */
      if (src.charCodeAt(pos) === 0x5C && pos + 1 < max && src.charCodeAt(pos + 1) === 0x28) {
        var endP = src.indexOf("\\)", pos + 2);
        if (endP > pos + 2 && endP < max) {
          if (!silent) {
            var tp = state.push("math_inline", "math", 0);
            tp.markup = "\\(";
            tp.content = src.slice(pos + 2, endP);
          }
          state.pos = endP + 2;
          return true;
        }
      }

      if (src.charCodeAt(pos) !== 0x24) return false;

      /* 行内 $$...$$（scaling-book / Kramdown 风格） */
      if (pos + 1 < max && src.charCodeAt(pos + 1) === 0x24) {
        var search = pos + 2;
        while (search < max) {
          var close2 = src.indexOf("$$", search);
          if (close2 < 0 || close2 >= max) return false;
          if (!isEscaped(src, close2)) {
            var tex2 = src.slice(pos + 2, close2);
            if (!tex2.trim()) return false;
            if (!silent) {
              var t2 = state.push("math_inline", "math", 0);
              t2.markup = "$$";
              t2.content = tex2;
            }
            state.pos = close2 + 2;
            return true;
          }
          search = close2 + 2;
        }
        return false;
      }

      /* 行内 $...$（Pandoc / GFM 边界规则，防止误把货币 $0.80 ... $2.10 当公式） */
      if (pos + 1 >= max || isSpace(src.charCodeAt(pos + 1))) return false;
      var i = pos + 1;
      while (i < max) {
        if (src.charCodeAt(i) === 0x24 && !isEscaped(src, i)) {
          /* 若紧挨另一个 $（$$），不把它的第一个 $ 当单 $ 闭合 */
          if (i + 1 < max && src.charCodeAt(i + 1) === 0x24) return false;
          /* 闭合 $ 前不能是空白 */
          if (isSpace(src.charCodeAt(i - 1))) return false;
          /* 闭合 $ 后不能紧跟数字（如 "$0.80/h，约 $2.10/h"） */
          if (i + 1 < max && isDigit(src.charCodeAt(i + 1))) return false;

          var tex1 = src.slice(pos + 1, i);
          if (!tex1.trim()) return false;
          /* 防止中文价格段被配对（若含中文且无 \text 宏则视为普通文本） */
          if (/[\u4e00-\u9fff]/.test(tex1) && tex1.indexOf("\\text") < 0) return false;

          if (!silent) {
            var t1 = state.push("math_inline", "math", 0);
            t1.markup = "$";
            t1.content = tex1;
          }
          state.pos = i + 1;
          return true;
        }
        i++;
      }
      return false;
    }

    md.block.ruler.before("fence", "math_block", mathBlock, {
      alt: ["paragraph", "reference", "blockquote", "list"]
    });
    md.inline.ruler.after("backticks", "math_inline", mathInline);

    md.renderer.rules.math_block = function (tokens, idx) {
      return renderMath(tokens[idx].content, true, ctx) + "\n";
    };
    md.renderer.rules.math_inline = function (tokens, idx) {
      return renderMath(tokens[idx].content, false, ctx);
    };
  }

  /* ── 构造每次渲染使用的 markdown-it 实例 ── */
  function createMd(ctx) {
    var md = window.markdownit({
      html: true,
      linkify: true,
      typographer: false,
      breaks: false
    });

    /* 禁用默认自动把裸域（非协议）当链接，保留 http(s):// 自动链接 */
    if (md.linkify && md.linkify.set) md.linkify.set({ fuzzyLink: false, fuzzyEmail: false });

    mathPlugin(md, ctx);

    /* 标题自动加 id（含重复去重） */
    var defaultHeadingOpen = md.renderer.rules.heading_open || function (tokens, idx, options, env, self) {
      return self.renderToken(tokens, idx, options);
    };
    md.renderer.rules.heading_open = function (tokens, idx, options, env, self) {
      var inlineTok = tokens[idx + 1];
      if (inlineTok && inlineTok.type === "inline") {
        var baseId = slug(inlineTok.content);
        if (baseId) {
          var id = baseId;
          if (ctx.headingIds[id]) {
            var k = ctx.headingIds[id]++;
            id = baseId + "-" + k;
          } else {
            ctx.headingIds[id] = 1;
          }
          tokens[idx].attrSet("id", id);
        }
      }
      return defaultHeadingOpen(tokens, idx, options, env, self);
    };

    /* 表格外包 .md-tablewrap 便于横向滚动 */
    var defaultTableOpen = md.renderer.rules.table_open || function (tokens, idx, options, env, self) {
      return self.renderToken(tokens, idx, options);
    };
    var defaultTableClose = md.renderer.rules.table_close || function (tokens, idx, options, env, self) {
      return self.renderToken(tokens, idx, options);
    };
    md.renderer.rules.table_open = function (tokens, idx, options, env, self) {
      return '<div class="md-tablewrap">' + defaultTableOpen(tokens, idx, options, env, self);
    };
    md.renderer.rules.table_close = function (tokens, idx, options, env, self) {
      return defaultTableClose(tokens, idx, options, env, self) + "</div>";
    };

    /* 任务列表 [ ] / [x] */
    md.core.ruler.after("inline", "ie_task_lists", function (state) {
      var toks = state.tokens;
      for (var i = 2; i < toks.length; i++) {
        if (toks[i].type === "inline" &&
            toks[i - 1].type === "paragraph_open" &&
            toks[i - 2].type === "list_item_open") {
          var children = toks[i].children;
          if (children && children.length && children[0].type === "text") {
            var m = children[0].content.match(/^\[([ xX])\]\s+/);
            if (m) {
              var checked = m[1].toLowerCase() === "x";
              children[0].content = children[0].content.slice(m[0].length);
              var box = new state.Token("html_inline", "", 0);
              box.content = '<input type="checkbox" class="md-task-cb" disabled' + (checked ? " checked" : "") + "> ";
              children.unshift(box);
              toks[i - 2].attrJoin("class", "md-task-item");
            }
          }
        }
      }
    });

    return md;
  }

  /* ── 构造占位符池（防止预处理出的 HTML 被 markdown-it 破坏） ── */
  function makeStash() {
    var map = {};
    var seq = 0;
    return {
      putBlock: function (html) {
        var key = "IEMD_BLK_" + (++seq) + "_TOKEN";
        map[key] = html;
        return "\n\n<div data-iemd-ph=\"" + key + "\"></div>\n\n";
      },
      putInline: function (html) {
        var key = "IEMD_INL_" + (++seq) + "_TOKEN";
        map[key] = html;
        return '<span data-iemd-ph="' + key + '"></span>';
      },
      restore: function (html) {
        return html
          .replace(/<div data-iemd-ph="(IEMD_BLK_\d+_TOKEN)"><\/div>/g, function (_, k) {
            return map[k] != null ? map[k] : "";
          })
          .replace(/<span data-iemd-ph="(IEMD_INL_\d+_TOKEN)"><\/span>/g, function (_, k) {
            return map[k] != null ? map[k] : "";
          });
      }
    };
  }

  /* ── 围栏代码块感知的块级容器提取（容器内部允许嵌套围栏代码块） ── */
  function scanFenceStep(L, state) {
    if (!state.fenceChar) {
      var open = L.match(/^[ ]{0,3}(`{3,}|~{3,})(.*)$/);
      if (open) {
        var ch = open[1].charAt(0), len = open[1].length, rest = open[2] || "";
        if (!(ch === "`" && rest.indexOf(open[1]) >= 0)) {
          state.fenceChar = ch;
          state.fenceLen = len;
          return true;
        }
      }
      return false;
    } else {
      var closeRe = new RegExp("^[ ]{0,3}" + state.fenceChar + "{" + state.fenceLen + ",}[ \\t]*$");
      if (closeRe.test(L)) {
        state.fenceChar = "";
        state.fenceLen = 0;
      }
      return true;
    }
  }

  /* 处理 Docusaurus 告示块 :::note / :::tip / :::info ... ::: */
  function preprocessAdmonitions(text, renderSub, stash) {
    var lines = text.split(/\r?\n/);
    var out = [], i = 0, topFence = { fenceChar: "", fenceLen: 0 };
    while (i < lines.length) {
      if (scanFenceStep(lines[i], topFence) || topFence.fenceChar) {
        out.push(lines[i]);
        i++;
        continue;
      }
      var m = lines[i].match(/^[ ]{0,3}:::(note|tip|info|warning|caution|danger)(?:[ \t]+([^\r\n]*))?[ \t]*$/i);
      if (!m) {
        out.push(lines[i]);
        i++;
        continue;
      }
      var kind = m[1].toLowerCase();
      var title = (m[2] && m[2].trim()) || ADMONITION_LABELS[kind] || kind;
      var body = [], depth = 1, innerFence = { fenceChar: "", fenceLen: 0 };
      i++;
      while (i < lines.length) {
        var ln = lines[i];
        var inF = scanFenceStep(ln, innerFence) || !!innerFence.fenceChar;
        if (!inF) {
          if (/^[ ]{0,3}:::[a-zA-Z]/.test(ln)) depth++;
          else if (/^[ ]{0,3}:::[ \t]*$/.test(ln)) {
            depth--;
            if (depth === 0) { i++; break; }
          }
        }
        body.push(ln);
        i++;
      }
      var innerHtml = renderSub(body.join("\n"));
      out.push(stash.putBlock(
        '<div class="md-admonition md-admonition-' + kind + '">' +
        '<div class="md-admonition-title">' + esc(title) + "</div>" +
        '<div class="md-admonition-body">' + innerHtml + "</div></div>"
      ));
    }
    return out.join("\n");
  }

  /* 处理 scaling-book {% details Title %} ... {% enddetails %}（内部允许含代码块） */
  function preprocessDetails(text, renderSub, renderInl, stash) {
    var lines = text.split(/\r?\n/);
    var out = [], i = 0, topFence = { fenceChar: "", fenceLen: 0 };
    while (i < lines.length) {
      if (scanFenceStep(lines[i], topFence) || topFence.fenceChar) {
        out.push(lines[i]);
        i++;
        continue;
      }
      var m = lines[i].match(/^[ \t]*\{%\s*details\s+([\s\S]*?)%\}[ \t]*$/);
      if (!m) {
        out.push(lines[i]);
        i++;
        continue;
      }
      var sum = m[1].trim();
      var body = [], innerFence = { fenceChar: "", fenceLen: 0 }, closed = false;
      i++;
      while (i < lines.length) {
        var ln = lines[i];
        var inF = scanFenceStep(ln, innerFence) || !!innerFence.fenceChar;
        if (!inF && /^[ \t]*\{%\s*enddetails\s*%\}[ \t]*$/.test(ln)) {
          closed = true;
          i++;
          break;
        }
        body.push(ln);
        i++;
      }
      if (!closed) {
        out.push(lines[i - body.length - 1]);
        for (var k = 0; k < body.length; k++) out.push(body[k]);
        continue;
      }
      out.push(stash.putBlock(
        '<details class="md-details"><summary>' + renderInl(sum) + "</summary>" +
        '<div class="md-details-body">' + renderSub(body.join("\n").trim()) + "</div></details>"
      ));
    }
    return out.join("\n");
  }

  /* 处理 <Tabs> / <TabItem>（内部通常含多个 fenced 代码块） */
  function preprocessTabs(text, renderSub, stash) {
    var lines = text.split(/\r?\n/);
    var out = [], i = 0, topFence = { fenceChar: "", fenceLen: 0 };
    while (i < lines.length) {
      if (scanFenceStep(lines[i], topFence) || topFence.fenceChar) {
        out.push(lines[i]);
        i++;
        continue;
      }
      if (!/^[ \t]*<Tabs\b[^>]*>[ \t]*$/.test(lines[i])) {
        out.push(lines[i]);
        i++;
        continue;
      }
      var tabLines = [], innerFence = { fenceChar: "", fenceLen: 0 }, closed = false;
      i++;
      while (i < lines.length) {
        var ln = lines[i];
        var inF = scanFenceStep(ln, innerFence) || !!innerFence.fenceChar;
        if (!inF && /^[ \t]*<\/Tabs>[ \t]*$/.test(ln)) {
          closed = true;
          i++;
          break;
        }
        tabLines.push(ln);
        i++;
      }
      if (!closed) {
        out.push("<Tabs>");
        for (var k = 0; k < tabLines.length; k++) out.push(tabLines[k]);
        continue;
      }
      /* 解析里面的 <TabItem ...> ... </TabItem>（同样感知代码块） */
      var items = [], j = 0, itemFence = { fenceChar: "", fenceLen: 0 };
      while (j < tabLines.length) {
        var tm = tabLines[j].match(/^[ \t]*<TabItem\b([^>]*)>[ \t]*$/);
        if (!tm) { j++; continue; }
        var attrs = parseLiquidAttrs(tm[1]);
        var ibody = [];
        itemFence = { fenceChar: "", fenceLen: 0 };
        j++;
        while (j < tabLines.length) {
          var iln = tabLines[j];
          var inIF = scanFenceStep(iln, itemFence) || !!itemFence.fenceChar;
          if (!inIF && /^[ \t]*<\/TabItem>[ \t]*$/.test(iln)) { j++; break; }
          ibody.push(iln);
          j++;
        }
        items.push({
          value: attrs.value || ("tab-" + items.length),
          label: attrs.label || attrs.value || ("Tab " + (items.length + 1)),
          html: renderSub(ibody.join("\n").trim())
        });
      }
      if (!items.length) continue;
      var bar = items.map(function (it, idx) {
        return '<button type="button" class="md-tab-btn' + (idx === 0 ? " is-active" : "") +
          '" role="tab" aria-selected="' + (idx === 0 ? "true" : "false") +
          '" data-tab-idx="' + idx + '">' + esc(it.label) + "</button>";
      }).join("");
      var panels = items.map(function (it, idx) {
        return '<div class="md-tab-panel' + (idx === 0 ? " is-active" : "") +
          '" role="tabpanel" data-tab-idx="' + idx + '"' + (idx === 0 ? "" : " hidden") + ">" +
          it.html + "</div>";
      }).join("");
      out.push(stash.putBlock(
        '<div class="md-tabs"><div class="md-tab-bar" role="tablist">' + bar +
        '</div><div class="md-tab-panels">' + panels + "</div></div>"
      ));
    }
    return out.join("\n");
  }

  /* 处理容器型标签（<LinkList>、<Features>、<ContactCallout>、<div markdown=1>） */
  function preprocessContainerTags(text, renderSub, stash) {
    var lines = text.split(/\r?\n/);
    var out = [], i = 0, topFence = { fenceChar: "", fenceLen: 0 };
    while (i < lines.length) {
      if (scanFenceStep(lines[i], topFence) || topFence.fenceChar) {
        out.push(lines[i]);
        i++;
        continue;
      }
      var mJsx = lines[i].match(/^[ \t]*<(LinkList|Features|ContactCallout)\b[^>]*>[ \t]*$/);
      var mDiv = !mJsx && lines[i].match(/^[ \t]*<div\b([^>]*?)\bmarkdown\s*=\s*(?:"1"|'1'|1)([^>]*)>[ \t]*$/i);
      if (!mJsx && !mDiv) {
        out.push(lines[i]);
        i++;
        continue;
      }
      var tagName = mJsx ? mJsx[1] : "div";
      var closeRe = new RegExp("^[ \\t]*<\\/" + tagName + ">[ \\t]*$", "i");
      var body = [], innerFence = { fenceChar: "", fenceLen: 0 }, closed = false;
      i++;
      while (i < lines.length) {
        var ln = lines[i];
        var inF = scanFenceStep(ln, innerFence) || !!innerFence.fenceChar;
        if (!inF && closeRe.test(ln)) {
          closed = true;
          i++;
          break;
        }
        body.push(ln);
        i++;
      }
      if (!closed) {
        out.push(lines[i - body.length - 1]);
        for (var k = 0; k < body.length; k++) out.push(body[k]);
        continue;
      }
      var rendered = renderSub(body.join("\n").trim());
      if (mJsx) {
        var cls = tagName === "LinkList" ? "md-linklist" : tagName === "Features" ? "md-features" : "md-callout";
        out.push(stash.putBlock('<div class="' + cls + '">' + rendered + "</div>"));
      } else {
        var attrs = (mDiv[1] + mDiv[2]).trim();
        out.push(stash.putBlock("<div" + (attrs ? " " + attrs : "") + ">" + rendered + "</div>"));
      }
    }
    return out.join("\n");
  }

  /* ── 渲染 <DocCardList /> 为实际可点的子页面目录 ── */
  function renderDocCardList(opts) {
    var srcPath = (opts && opts.srcPath) || "";
    if (srcPath.indexOf(HB_ROOT) !== 0) return "";
    var rel = srcPath.slice(HB_ROOT.length);
    var dir = rel.replace(/\/?index\.mdx?$/i, "").replace(/\/$/, "");
    var children = HB_DIRS[dir];
    if (!children || !children.length) return "";
    var prefix = dir ? "/" + dir + "/" : "/";
    var items = children.map(function (c) {
      var isDir = c.charAt(c.length - 1) === "/";
      var clean = c.replace(/\/$/, "");
      var label = clean.replace(/-/g, " ").replace(/\b\w/g, function (x) { return x.toUpperCase(); })
        .replace(/\bLlm(s?)\b/g, "LLM$1").replace(/\bGpu(s?)\b/g, "GPU$1")
        .replace(/\bCpu\b/g, "CPU").replace(/\bTpu\b/g, "TPU").replace(/\bKv\b/g, "KV")
        .replace(/\bApi\b/g, "API").replace(/\bMcp\b/g, "MCP")
        .replace(/\bOpenai\b/g, "OpenAI").replace(/\bPagedattention\b/g, "PagedAttention")
        .replace(/\bFlashattention\b/g, "FlashAttention").replace(/\bInferenceops\b/g, "InferenceOps");
      var href = prefix + clean + "/";
      return '<li><a href="' + esc(href) + '">' + esc(label) + (isDir ? " /" : "") + "</a></li>";
    }).join("");
    return '<div class="md-cardlist"><b>本节包含以下文章</b><ul>' + items + "</ul></div>";
  }

  /* ── 渲染在线 React 交互组件占位提示 ── */
  function renderWidgetPlaceholder(name, opts) {
    var local = LOCAL_WIDGET_MAP[name];
    var isChapter = opts && opts.readerBase && opts.readerBase.indexOf("../") === 0;
    var parts = ['<div class="md-widget-note"><span>原文档此处为交互组件 <code>&lt;' + esc(name) + " /&gt;</code>（离线阅读器不运行 React）。</span>"];
    var links = [];
    if (local) {
      var chHref = (isChapter ? "" : "ch/") + local.ch;
      links.push('<a href="' + esc(chHref) + '">去本教程对应组件：' + esc(local.label) + " →</a>");
    }
    if (opts && opts.onlineUrl) {
      links.push('<a href="' + esc(opts.onlineUrl) + '" target="_blank" rel="noopener">查看在线原版 ↗</a>');
    }
    if (links.length) parts.push('<div class="md-widget-links">' + links.join("") + "</div>");
    parts.push("</div>");
    return parts.join("");
  }

  /* ── 渲染完整 Markdown ── */
  M.render = function (src, opts) {
    opts = opts || {};

    /* 如果 markdown-it 尚未加载（极端同步调用），退回最简安全文本提示 */
    if (typeof window === "undefined" || typeof window.markdownit !== "function") {
      return "<pre>" + esc(strip(src)) + "</pre>";
    }

    var ctx = {
      opts: opts,
      bib: opts.bib || {},
      footnotes: [],
      headingIds: {},
      macros: {
        "\\red": "\\textcolor{##d93829}{#1}",
        "\\green": "\\textcolor{##1a8a4c}{#1}",
        "\\blue": "\\textcolor{##2a66d8}{#1}",
        "\\purple": "\\textcolor{##7c4dff}{#1}",
        "\\orange": "\\textcolor{##d97706}{#1}",
        "\\gray": "\\textcolor{##7a8599}{#1}"
      }
    };

    var md = createMd(ctx);
    var stash = makeStash();

    function renderInline(fragment) {
      var s = preprocessInlineFragments(fragment);
      return stash.restore(md.renderInline(s));
    }

    /* 跳过行内反引号提取 <d-footnote>...</d-footnote>（兼容紧跟反引号如 `code`<d-footnote> 与脚注内含反引号） */
    function extractFootnotes(text) {
      var out = "", i = 0, n = text.length;
      while (i < n) {
        if (text.charCodeAt(i) === 0x60) { // '`'
          var ticks = 1;
          while (i + ticks < n && text.charCodeAt(i + ticks) === 0x60) ticks++;
          var endTicks = text.indexOf(text.slice(i, i + ticks), i + ticks);
          if (endTicks >= 0) {
            out += text.slice(i, endTicks + ticks);
            i = endTicks + ticks;
            continue;
          }
          out += text.slice(i, i + ticks);
          i += ticks;
          continue;
        }
        if (text.slice(i, i + 12) === "<d-footnote>") {
          var closeIdx = text.indexOf("</d-footnote>", i + 12);
          if (closeIdx >= 0) {
            var fnBody = text.slice(i + 12, closeIdx);
            var idx = ctx.footnotes.length + 1;
            var html = renderInline(fnBody.trim());
            var plain = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
            ctx.footnotes.push({ idx: idx, html: html, plain: plain });
            out += stash.putInline(
              '<sup class="md-fn-sup"><a class="md-fn-ref" href="#md-fn-' + idx +
              '" id="md-fnref-' + idx + '" data-fn="' + idx + '" title="' + esc(plain) +
              '">' + idx + "</a></sup>"
            );
            i = closeIdx + 13;
            continue;
          }
        }
        out += text.charAt(i);
        i++;
      }
      return out;
    }

    /* 修复 CommonMark 遇到中文与标点紧挨 **（如 **算力（FP8）**决定 或 触发**「闲置税」**）时无法闭合的问题。
       逐行扫描，跳过行内反引号与 $...$ 公式，只把含标点边界的 **...** 转为 <strong>...</strong>。 */
    function fixCjkBold(text) {
      if (text.indexOf("**") < 0) return text;
      var PUNCT_START = /^[「『（《【“‘(\["'`]/;
      var PUNCT_END = /[」』）》】”’)\]"'`%?!！？。，；：]$/;
      return text.split("\n").map(function (line) {
        if (line.indexOf("**") < 0) return line;
        var out = "", i = 0, n = line.length;
        while (i < n) {
          /* 跳过行内反引号 */
          if (line.charCodeAt(i) === 0x60) {
            var t = 1;
            while (i + t < n && line.charCodeAt(i + t) === 0x60) t++;
            var endT = line.indexOf(line.slice(i, i + t), i + t);
            if (endT >= 0) { out += line.slice(i, endT + t); i = endT + t; continue; }
            out += line.slice(i, i + t); i += t; continue;
          }
          /* 跳过行内公式 $...$ / $$...$$ */
          if (line.charCodeAt(i) === 0x24) {
            var d = (i + 1 < n && line.charCodeAt(i + 1) === 0x24) ? 2 : 1;
            var endD = line.indexOf(d === 2 ? "$$" : "$", i + d);
            if (endD > i + d) { out += line.slice(i, endD + d); i = endD + d; continue; }
          }
          /* 检测到非转义、非 *** 的 ** 起始 */
          if (line.charCodeAt(i) === 0x2A && line.charCodeAt(i + 1) === 0x2A &&
              line.charCodeAt(i + 2) !== 0x2A && (i === 0 || line.charCodeAt(i - 1) !== 0x5C)) {
            /* 向前找本行对应的闭合 **（跳过内部反引号与公式） */
            var j = i + 2, closeAt = -1;
            while (j < n) {
              if (line.charCodeAt(j) === 0x60) {
                var t2 = 1;
                while (j + t2 < n && line.charCodeAt(j + t2) === 0x60) t2++;
                var e2 = line.indexOf(line.slice(j, j + t2), j + t2);
                if (e2 >= 0) { j = e2 + t2; continue; }
                j += t2; continue;
              }
              if (line.charCodeAt(j) === 0x24) {
                var d2 = (j + 1 < n && line.charCodeAt(j + 1) === 0x24) ? 2 : 1;
                var ed2 = line.indexOf(d2 === 2 ? "$$" : "$", j + d2);
                if (ed2 > j + d2) { j = ed2 + d2; continue; }
              }
              if (line.charCodeAt(j) === 0x2A && line.charCodeAt(j + 1) === 0x2A &&
                  line.charCodeAt(j + 2) !== 0x2A && line.charCodeAt(j - 1) !== 0x5C) {
                closeAt = j;
                break;
              }
              j++;
            }
            if (closeAt > i + 2) {
              var inner = line.slice(i + 2, closeAt);
              var needFix = !/^\s|\s$/.test(inner) && (PUNCT_START.test(inner) || PUNCT_END.test(inner));
              if (needFix) {
                out += "<strong>" + inner + "</strong>";
              } else {
                out += "**" + inner + "**";
              }
              i = closeAt + 2;
              continue;
            }
          }
          out += line.charAt(i);
          i++;
        }
        return out;
      }).join("\n");
    }

    function preprocessInlineFragments(text) {
      /* 先提取 <d-footnote>...</d-footnote>（内部可能包含反引号代码，也可能紧跟反引号） */
      text = extractFootnotes(text);
      text = fixCjkBold(text);

      /* {% raw %}...{% endraw %} 也可能包含反引号代码（如 profiling.md 第 278 行） */
      text = text.replace(/\{%\s*raw\s*%\}([\s\S]*?)\{%\s*endraw\s*%\}/g, function (_, inner) {
        return stash.putInline(md.renderInline(inner));
      });

      return replaceOutsideInlineCode(text, function (seg) {
        /* {{ 'assets/...' | relative_url }} */
        seg = seg.replace(/\{\{\s*['"]([^'"]+)['"]\s*\|\s*relative_url\s*\}\}/g, "$1");

        /* <d-cite key="..."></d-cite> */
        seg = seg.replace(/<d-cite\b[^>]*\bkey="([^"]+)"[^>]*>(?:<\/d-cite>)?/g, function (_, keyStr) {
          var keys = keyStr.split(",").map(function (k) { return k.trim(); }).filter(Boolean);
          var chips = keys.map(function (k) {
            var entry = ctx.bib[k];
            if (!entry) return '<span class="md-cite">[' + esc(k) + "]</span>";
            var lbl = (entry.shortAuthor || k) + (entry.year ? ", " + entry.year : "");
            var tip = (entry.author ? entry.author + ". " : "") + (entry.title || k) + (entry.year ? " (" + entry.year + ")" : "");
            if (entry.url) {
              return '<a class="md-cite" href="' + esc(entry.url) + '" target="_blank" rel="noopener" title="' + esc(tip) + '">[' + esc(lbl) + "]</a>";
            }
            return '<span class="md-cite" title="' + esc(tip) + '">[' + esc(lbl) + "]</span>";
          });
          return stash.putInline(chips.join(" "));
        });

        /* <Diagram name="..." alt="..." />（可能在 <figure> 里，也可能独立成行） */
        seg = seg.replace(/<Diagram\b([^>]*?)\/>/g, function (_, attrStr) {
          var attrs = parseLiquidAttrs(attrStr);
          if (!attrs.name) return "";
          var name = attrs.name.trim();
          var alt = attrs.alt || name;
          var cls = attrs.className ? " " + attrs.className : "";
          return stash.putInline(
            '<span class="md-diagram' + esc(cls) + '">' +
            '<img class="md-img-light" src="/img/diagrams/' + esc(name) + '.svg" alt="' + esc(alt) + '">' +
            '<img class="md-img-dark" src="/img/diagrams/' + esc(name) + '-dark.svg" alt="' + esc(alt) + '">' +
            "</span>"
          );
        });

        /* 行内 markdown=1 标签，如 <b markdown=1 style="...">Pop Quiz:</b> */
        seg = seg.replace(/<(b|span|em|strong|i)\b([^>]*?)\bmarkdown\s*=\s*(?:"1"|'1'|1)([^>]*)>([\s\S]*?)<\/\1>/gi, function (_, tag, a1, a2, inner) {
          var attrs = (a1 + a2).trim();
          return stash.putInline("<" + tag + (attrs ? " " + attrs : "") + ">" + renderInline(inner) + "</" + tag + ">");
        });

        return seg;
      });
    }

    function renderSubBlock(fragment) {
      var pre = preprocessDoc(fragment);
      return stash.restore(md.render(pre));
    }

    function preprocessDoc(rawText) {
      /* 0. Docusaurus ```mdx-code-block 围栏（用于 <DocCardList />）先拆包 */
      var text = rawText.replace(/^[ ]{0,3}```mdx-code-block[ \t]*\r?\n([\s\S]*?)^[ ]{0,3}```[ \t]*$/gm, function (_, inner) {
        return inner.replace(/^import\s+.*$/gm, "").trim();
      });

      /* 1. 围栏感知的外层容器块（内部可包含 fenced 代码块）：details / admonitions / Tabs / LinkList / div[markdown=1] */
      text = preprocessDetails(text, renderSubBlock, renderInline, stash);
      text = preprocessAdmonitions(text, renderSubBlock, stash);
      text = preprocessTabs(text, renderSubBlock, stash);
      text = preprocessContainerTags(text, renderSubBlock, stash);

      /* 2. 其余在围栏代码块之外执行 */
      return mapOutsideFences(text, function (chunk) {
        /* 去掉 HTML 注释（防止注释掉的公式/标签干扰解析） */
        chunk = chunk.replace(/<!--[\s\S]*?-->/g, "");

        /* <DocCardList /> */
        chunk = chunk.replace(/<DocCardList\b[^>]*\/>/g, function () {
          var html = renderDocCardList(opts);
          return html ? stash.putBlock(html) : "";
        });

        /* {% include figure.liquid ... %} */
        chunk = chunk.replace(/\{%\s*include\s+figure\.liquid\b([\s\S]*?)%\}/g, function (_, attrStr) {
          var a = parseLiquidAttrs(attrStr);
          var imgSrc = a.url || a.path || "";
          if (!imgSrc) return "";
          var imgCls = a["class"] ? ' class="' + esc(a["class"]) + '"' : "";
          var alt = a.alt || (a.caption ? a.caption.replace(/<[^>]+>/g, "").slice(0, 140) : "");
          var styleParts = [];
          if (a["max-width"]) styleParts.push("max-width:" + a["max-width"]);
          if (a.width) styleParts.push("width:" + a.width);
          var styleAttr = styleParts.length ? ' style="' + esc(styleParts.join(";")) + '"' : "";
          var img = '<img src="' + esc(imgSrc) + '"' + imgCls + styleAttr + ' alt="' + esc(alt) + '">';
          if (a.link === "true") {
            img = '<a href="' + esc(imgSrc) + '" target="_blank" rel="noopener">' + img + "</a>";
          }
          var cap = a.caption ? "<figcaption>" + renderInline(a.caption.trim()) + "</figcaption>" : "";
          return stash.putBlock('<figure class="md-figure">' + img + cap + "</figure>");
        });

        /* 其余单行/块级 Kramdown markdown=1 标签：<p markdown=1 ...>、<h3 markdown=1 ...>、<div markdown=1 ...> */
        chunk = chunk.replace(/<(div|p|h[1-6])\b([^>]*?)\bmarkdown\s*=\s*(?:"1"|'1'|1)([^>]*)>([\s\S]*?)<\/\1>/gi, function (_, tag, a1, a2, inner) {
          var tLow = tag.toLowerCase();
          var attrs = (a1 + a2).trim();
          var bodyHtml = tLow === "div" ? renderSubBlock(inner.trim()) : renderInline(inner.trim());
          return stash.putBlock("<" + tLow + (attrs ? " " + attrs : "") + ">" + bodyHtml + "</" + tLow + ">");
        });

        /* 其他自闭合 React 交互组件（排除已处理的 Diagram / DocCardList） */
        chunk = chunk.replace(/^[ \t]*<([A-Z][A-Za-z0-9_]*)\b[^>]*\/>[ \t]*$/gm, function (whole, name) {
          if (name === "Diagram" || name === "DocCardList") return whole;
          return stash.putBlock(renderWidgetPlaceholder(name, opts));
        });

        /* 行内片段（<d-footnote>、{% raw %}、relative_url、<d-cite>、<Diagram />、<b markdown=1>） */
        chunk = preprocessInlineFragments(chunk);

        return chunk;
      });
    }

    var bodyHtml = stash.restore(md.render(preprocessDoc(strip(src))));

    /* 如果收集到脚注，在文末附脚注列表 */
    if (ctx.footnotes.length) {
      var fnItems = ctx.footnotes.map(function (f) {
        return '<li id="md-fn-' + f.idx + '">' + f.html +
          ' <a class="md-fn-back" href="#md-fnref-' + f.idx + '" aria-label="返回正文">↩</a></li>';
      }).join("");
      bodyHtml += '\n<section class="md-footnotes"><h2>Footnotes</h2><ol>' + fnItems + "</ol></section>";
    }

    return bodyHtml;
  };

  /* ── 解析相对 / 跨站链接（read.html 与 excerpt.js 共用） ── */
  function resolveDocHref(href, srcPath, opts) {
    var readerBase = (opts && opts.readerBase) || "read.html";
    var rootPrefix = (opts && opts.rootPrefix) || "../";

    if (!href) return null;
    if (href.charAt(0) === "#") return { type: "hash", href: href };
    if (/^(?:https?:|mailto:|tel:|data:|javascript:)/i.test(href)) {
      return { type: "external", href: href };
    }

    var hashIdx = href.indexOf("#");
    var hash = hashIdx >= 0 ? href.slice(hashIdx) : "";
    var pathPart = hashIdx >= 0 ? href.slice(0, hashIdx) : href;
    var qIdx = pathPart.indexOf("?");
    if (qIdx >= 0) pathPart = pathPart.slice(0, qIdx);

    /* Case 1: Handbook 根目录相对链接（如 /model-preparation/llm-quantization/#... 或 /img/...） */
    if (srcPath && srcPath.indexOf(HB_ROOT) === 0 && pathPart.charAt(0) === "/") {
      if (pathPart.indexOf("/img/") === 0) {
        return { type: "asset", href: rootPrefix + HB_STATIC + pathPart.slice(1) + hash };
      }
      var clean = pathPart.replace(/^\/+|\/+$/g, "");
      var targetMd;
      if (HB_DIRS[clean]) {
        targetMd = HB_ROOT + (clean ? clean + "/index.mdx" : "index.md");
      } else if (/\.mdx?$/i.test(clean)) {
        targetMd = HB_ROOT + clean;
      } else {
        targetMd = HB_ROOT + clean + ".md";
      }
      return {
        type: "reader",
        href: readerBase + "?src=" + encodeURIComponent(targetMd) + (hash && hash !== "#" ? hash : "")
      };
    }

    /* Case 2: scaling-book 同目录无扩展名互链（如 ../transformers、../gpus#networking、applied-inference） */
    if (srcPath && srcPath.indexOf(SB_ROOT) === 0 && !/\.[a-zA-Z0-9]{2,5}$/.test(pathPart)) {
      var sbName = pathPart.replace(/^\.\.\//, "").replace(/^\.\//, "").replace(/\/+$/, "");
      if (sbName && sbName.indexOf("/") < 0) {
        var sbTarget = SB_ROOT + sbName + ".md";
        return {
          type: "reader",
          href: readerBase + "?src=" + encodeURIComponent(sbTarget) + (hash && hash !== "#" ? hash : "")
        };
      }
    }

    /* Case 3: 一般相对路径（含 .md / .mdx / 资源文件） */
    var base = srcPath ? srcPath.replace(/[^/]+$/, "") : "";
    var tgt = normPath(base + pathPart);
    if (/\.mdx?$/i.test(tgt)) {
      return {
        type: "reader",
        href: readerBase + "?src=" + encodeURIComponent(tgt) + (hash && hash !== "#" ? hash : "")
      };
    }
    return { type: "asset", href: rootPrefix + tgt + hash };
  }
  M.resolveHref = resolveDocHref;

  function resolveAssetSrc(rawSrc, srcPath, rootPrefix) {
    if (!rawSrc || /^(?:https?:|data:|blob:)/i.test(rawSrc)) return rawSrc;
    if (srcPath && srcPath.indexOf(HB_ROOT) === 0 && rawSrc.charAt(0) === "/") {
      return rootPrefix + HB_STATIC + rawSrc.slice(1);
    }
    if (rawSrc.charAt(0) === "/") return rawSrc;
    var base = srcPath ? srcPath.replace(/[^/]+$/, "") : "";
    return rootPrefix + normPath(base + rawSrc);
  }

  /* ── DOM 增强：重写链接/图片/iframe、处理跨节锚点、绑定 Tabs 交互 ── */
  M.enhance = function (rootEl, opts) {
    if (!rootEl) return;
    opts = opts || {};
    var srcPath = opts.srcPath || "";
    var readerBase = opts.readerBase || "read.html";
    var rootPrefix = opts.rootPrefix || "../";
    var isSectionView = !!opts.isSectionView;

    /* 1. 改写链接 */
    Array.prototype.forEach.call(rootEl.querySelectorAll("a[href]"), function (a) {
      /* 保留组件占位条中指向本教程章节的链接 */
      if (a.closest && a.closest(".md-widget-links")) return;
      var h = a.getAttribute("href");
      if (!h) return;
      if (h.charAt(0) === "#") {
        /* 仅显示单节时，如果锚点不在本节内，则改跳全文对应锚点 */
        if (isSectionView && srcPath && h.length > 1) {
          var targetId = decodeURIComponent(h.slice(1));
          if (!rootEl.querySelector('[id="' + targetId.replace(/"/g, '\\"') + '"]')) {
            a.setAttribute("href", readerBase + "?src=" + encodeURIComponent(srcPath) + h);
          }
        }
        return;
      }
      var res = resolveDocHref(h, srcPath, { readerBase: readerBase, rootPrefix: rootPrefix });
      if (!res) return;
      if (res.type === "external") {
        a.target = "_blank";
        a.rel = "noopener";
      } else {
        a.setAttribute("href", res.href);
      }
    });

    /* 2. 改写图片 */
    Array.prototype.forEach.call(rootEl.querySelectorAll("img[src]"), function (im) {
      var s2 = im.getAttribute("src");
      var resolved = resolveAssetSrc(s2, srcPath, rootPrefix);
      if (resolved && resolved !== s2) im.setAttribute("src", resolved);
    });

    /* 3. 改写 iframe（如 scaling-book 的 plotly 交互图） */
    Array.prototype.forEach.call(rootEl.querySelectorAll("iframe[src]"), function (fr) {
      var s2 = fr.getAttribute("src");
      var resolved = resolveAssetSrc(s2, srcPath, rootPrefix);
      if (resolved && resolved !== s2) fr.setAttribute("src", resolved);
    });

    /* 4. 绑定 <Tabs> 切换交互 */
    Array.prototype.forEach.call(rootEl.querySelectorAll(".md-tabs"), function (tabsEl) {
      var btns = tabsEl.querySelectorAll(".md-tab-btn");
      var panels = tabsEl.querySelectorAll(".md-tab-panel");
      Array.prototype.forEach.call(btns, function (btn) {
        btn.addEventListener("click", function () {
          var idx = btn.getAttribute("data-tab-idx");
          Array.prototype.forEach.call(btns, function (b) {
            var on = b.getAttribute("data-tab-idx") === idx;
            b.classList.toggle("is-active", on);
            b.setAttribute("aria-selected", on ? "true" : "false");
          });
          Array.prototype.forEach.call(panels, function (p) {
            var on = p.getAttribute("data-tab-idx") === idx;
            p.classList.toggle("is-active", on);
            p.hidden = !on;
          });
        });
      });
    });
  };

  /* ── 取某一节：从匹配的标题开始，到下一个同级或更高级标题为止 ── */
  M.section = function (src, sel) {
    if (!sel) return null;
    var lines = strip(src).split(/\r?\n/);
    var want = String(sel).replace(/^h[1-6]:/i, "").trim().toLowerCase();
    var wantSlug = slug(want);
    var start = -1, startLvl = 0;
    var fence = { fenceChar: "", fenceLen: 0 };

    for (var i = 0; i < lines.length; i++) {
      if (scanFenceStep(lines[i], fence)) continue;
      var h = lines[i].match(/^(#{1,6})\s+(.*)$/);
      if (!h) continue;
      var rawText = h[2].replace(/\s*#+\s*$/, "");
      var plain = stripInlineMd(rawText);
      var hSlug = slug(plain);
      if (hSlug === want || (wantSlug && hSlug === wantSlug) ||
          rawText.toLowerCase().indexOf(want) >= 0 ||
          plain.toLowerCase().indexOf(want) >= 0) {
        start = i;
        startLvl = h[1].length;
        break;
      }
    }
    if (start < 0) return null;
    var end = lines.length;
    fence = { fenceChar: "", fenceLen: 0 };
    for (var j = start + 1; j < lines.length; j++) {
      if (scanFenceStep(lines[j], fence)) continue;
      var h2 = lines[j].match(/^(#{1,6})\s+/);
      if (h2 && h2[1].length <= startLvl) { end = j; break; }
    }
    return {
      title: stripInlineMd(lines[start].replace(/^#+\s+/, "").replace(/\s*#+\s*$/, "")),
      md: lines.slice(start, end).join("\n")
    };
  };

  /* ── 抽前 n 段正文，用于内联摘录（app/excerpt.js） ── */
  M.lead = function (src, n) {
    n = n || 2;
    var lines = strip(src).split(/\r?\n/);
    var paras = [], buf = [];
    var fence = { fenceChar: "", fenceLen: 0 }, inMath = false, inAdm = false;

    function flush() {
      if (buf.length) { paras.push(buf.join(" ")); buf = []; }
    }

    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      var tr = l.trim();
      if (scanFenceStep(l, fence)) { flush(); continue; }
      if (/^\$\$/.test(tr)) {
        flush();
        if (!(tr.length > 2 && /\$\$$/.test(tr))) inMath = !inMath;
        continue;
      }
      if (inMath) {
        if (/\$\$/.test(tr)) inMath = false;
        continue;
      }
      if (/^:::[a-zA-Z]/.test(tr)) { flush(); inAdm = true; continue; }
      if (inAdm) { if (/^:::$/.test(tr)) inAdm = false; continue; }

      if (!tr || /^#{1,6}\s/.test(l) || /^\s*[-*+]\s/.test(l) || /^\s*\d+\.\s/.test(l) ||
          /^\s*\|/.test(l) || /^\s*>/.test(l) || /^\{%/.test(tr) ||
          /^<[A-Z][A-Za-z0-9_]*[\s/>]/.test(tr) || /^<\/?(?:figure|figcaption|div|table|iframe|details|hr)\b/i.test(tr)) {
        flush();
        continue;
      }
      buf.push(tr);
    }
    flush();
    return paras.slice(0, n).join("\n\n");
  };
})();
