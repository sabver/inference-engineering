/* 零依赖 VS Code 风格代码着色与 Diff 高亮器
   支持：CUDA C++ (lang-cuda / lang-cpp) · PTX (lang-ptx) · Python/Triton (lang-python) · Bash (lang-bash)
   新增高亮：用 <span class="code-add">...</span> 包裹；并自动在 .code-file 顶栏提供一键复制按钮。 */
(function () {
  "use strict";

  const CSS = `
:root{
  --hl-bg:#f8fafb; --hl-head:#edf2f5; --hl-gutter:#8d99a8; --hl-border:#d8e1e8;
  --hl-kw:#9c1dc4; --hl-def:#0c52d4; --hl-fn:#7c5b1e; --hl-cls:#0d7a72;
  --hl-str:#a81c1c; --hl-num:#097e56; --hl-cmt:#46784a; --hl-self:#05469e;
  --hl-dec:#b05008; --hl-add-bg:rgba(21,122,72,.11); --hl-add-bar:#157a48;
}
@media (prefers-color-scheme:dark){ :root:not([data-theme="light"]){
  --hl-bg:#11161d; --hl-head:#18202a; --hl-gutter:#637185; --hl-border:#253040;
  --hl-kw:#c586c0; --hl-def:#569cd6; --hl-fn:#dcdcaa; --hl-cls:#4ec9b0;
  --hl-str:#ce9178; --hl-num:#b5cea8; --hl-cmt:#6a9955; --hl-self:#9cdcfe;
  --hl-dec:#d7ba7d; --hl-add-bg:rgba(72,199,138,.14); --hl-add-bar:#48c78a;
}}
:root[data-theme="dark"]{
  --hl-bg:#11161d; --hl-head:#18202a; --hl-gutter:#637185; --hl-border:#253040;
  --hl-kw:#c586c0; --hl-def:#569cd6; --hl-fn:#dcdcaa; --hl-cls:#4ec9b0;
  --hl-str:#ce9178; --hl-num:#b5cea8; --hl-cmt:#6a9955; --hl-self:#9cdcfe;
  --hl-dec:#d7ba7d; --hl-add-bg:rgba(72,199,138,.14); --hl-add-bar:#48c78a;
}
pre.hl-pre{
  background:var(--hl-bg); border:1px solid var(--hl-border); border-radius:9px;
  padding:.65rem 0; margin:1rem 0; overflow-x:auto;
  font-family:var(--font-m); font-size:.82rem; line-height:1.62; tab-size:4;
}
.code-file + pre.hl-pre{ margin-top:0; border-top-left-radius:0; border-top-right-radius:0; }
.code-file.hl-bar{
  display:flex; align-items:center; justify-content:space-between; gap:.6rem;
  background:var(--hl-head); border:1px solid var(--hl-border); border-bottom:0;
  border-radius:9px 9px 0 0; padding:.42rem .9rem; margin:1rem 0 0;
  font:500 .74rem/1.2 var(--font-m); color:var(--muted);
}
.hl-copy{
  font:500 .7rem/1 var(--font-m); color:var(--muted); background:var(--surface);
  border:1px solid var(--hl-border); border-radius:5px; padding:.26rem .5rem; cursor:pointer;
}
.hl-copy:hover{ color:var(--fg); border-color:var(--muted); }
code.hl-code{
  display:block; width:max-content; min-width:100%; background:none; padding:0;
  white-space:normal; font-size:1em;
}
.hl-line{ display:flex; align-items:baseline; padding-right:1.1rem; border-left:3px solid transparent; }
.hl-line.hl-add{ background:var(--hl-add-bg); border-left-color:var(--hl-add-bar); }
.hl-ln{
  flex:0 0 auto; width:2.35rem; padding:0 .55rem 0 .45rem;
  text-align:right; color:var(--hl-gutter); font-size:.73rem;
  user-select:none; -webkit-user-select:none;
}
.hl-mk{
  flex:0 0 auto; width:1.05rem; text-align:center; font-weight:600;
  color:var(--hl-add-bar); user-select:none; -webkit-user-select:none;
}
.hl-src{ flex:1 0 auto; white-space:pre; }
.tk-kw{ color:var(--hl-kw); }
.tk-def{ color:var(--hl-def); }
.tk-fn{ color:var(--hl-fn); }
.tk-cls{ color:var(--hl-cls); }
.tk-str{ color:var(--hl-str); }
.tk-num{ color:var(--hl-num); }
.tk-cmt{ color:var(--hl-cmt); font-style:italic; }
.tk-self{ color:var(--hl-self); }
.tk-dec{ color:var(--hl-dec); }
`;

  function esc(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  /* ── CUDA C++ 着色 ── */
  const CUDA_QUAL = new Set([
    "__global__", "__device__", "__host__", "__shared__", "__constant__",
    "__managed__", "__restrict__", "__forceinline__", "__noinline__",
    "__launch_bounds__", "__align__", "__grid_constant__"
  ]);
  const CUDA_CTRL = new Set([
    "if", "else", "for", "while", "do", "switch", "case", "default",
    "break", "continue", "return", "template", "typename", "using",
    "namespace", "constexpr", "static", "extern", "const", "volatile",
    "inline", "struct", "class", "enum", "sizeof", "auto", "nullptr",
    "true", "false", "pragma", "unroll", "asm"
  ]);
  const CUDA_TYPES = new Set([
    "void", "bool", "char", "short", "int", "long", "unsigned", "signed",
    "float", "double", "size_t", "int8_t", "uint8_t", "int16_t", "uint16_t",
    "int32_t", "uint32_t", "int64_t", "uint64_t", "dim3", "cudaError_t",
    "cudaStream_t", "cudaEvent_t", "cudaDeviceProp",
    "half", "half2", "__half", "__half2", "__nv_bfloat16", "__nv_bfloat162",
    "__nv_fp8_e4m3", "__nv_fp8_e5m2",
    "float2", "float4", "int2", "int4", "uint2", "uint4", "uchar4"
  ]);
  const CUDA_BUILTIN = new Set([
    "threadIdx", "blockIdx", "blockDim", "gridDim", "warpSize",
    "__syncthreads", "__syncwarp", "__shfl_down_sync", "__shfl_xor_sync",
    "__shfl_sync", "__ballot_sync", "__activemask", "__ldg",
    "atomicAdd", "atomicMax", "atomicCAS", "fmaxf", "fminf", "expf",
    "rsqrtf", "sqrtf", "fabsf", "tanf", "tanhf", "fmaf",
    "cudaMalloc", "cudaFree", "cudaMemcpy", "cudaMemcpyHostToDevice",
    "cudaMemcpyDeviceToHost", "cudaDeviceSynchronize", "cudaGetLastError",
    "cudaEventCreate", "cudaEventRecord", "cudaEventSynchronize",
    "cudaEventElapsedTime", "cudaGetDeviceProperties", "cudaMemcpyToSymbol"
  ]);
  const CUDA_RE = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(^\s*#[A-Za-z_]\w*(?:\s+<[^>\n]+>)?)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\b0x[0-9a-fA-F]+[uUlL]*\b|\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?[fFuUlL]*\b)|(\b[A-Za-z_]\w*\b)/g;

  function hlCudaLine(line, st) {
    let out = "", last = 0, m;
    if (st.inBlock) {
      const end = line.indexOf("*/");
      if (end === -1) return line ? '<span class="tk-cmt">' + esc(line) + "</span>" : " ";
      out += '<span class="tk-cmt">' + esc(line.slice(0, end + 2)) + "</span>";
      st.inBlock = false;
      last = end + 2;
    }
    CUDA_RE.lastIndex = last;
    while ((m = CUDA_RE.exec(line)) !== null) {
      if (m.index > last) {
        const gap = line.slice(last, m.index);
        const open = gap.indexOf("/*");
        if (open !== -1) {
          out += esc(gap.slice(0, open)) + '<span class="tk-cmt">' + esc(line.slice(last + open)) + "</span>";
          st.inBlock = true;
          return out || " ";
        }
        out += esc(gap);
      }
      const full = m[0];
      if (m[1]) out += '<span class="tk-cmt">' + esc(full) + "</span>";
      else if (m[2]) out += '<span class="tk-dec">' + esc(full) + "</span>";
      else if (m[3]) out += '<span class="tk-str">' + esc(full) + "</span>";
      else if (m[4]) out += '<span class="tk-num">' + esc(full) + "</span>";
      else if (m[5]) {
        let cls = "";
        const nextCh = line[CUDA_RE.lastIndex] || "";
        if (CUDA_QUAL.has(full)) cls = "tk-dec";
        else if (CUDA_CTRL.has(full)) cls = "tk-kw";
        else if (CUDA_TYPES.has(full)) cls = "tk-cls";
        else if (CUDA_BUILTIN.has(full)) cls = "tk-self";
        else if (nextCh === "(" || nextCh === "<") cls = "tk-fn";
        else if (/^[A-Z][A-Z0-9_]{2,}$/.test(full)) cls = "tk-num";
        out += cls ? '<span class="' + cls + '">' + esc(full) + "</span>" : esc(full);
      }
      last = CUDA_RE.lastIndex;
    }
    if (last < line.length) {
      const tail = line.slice(last);
      const open = tail.indexOf("/*");
      if (open !== -1) {
        out += esc(tail.slice(0, open)) + '<span class="tk-cmt">' + esc(tail.slice(open)) + "</span>";
        st.inBlock = true;
      } else {
        out += esc(tail);
      }
    }
    return out || " ";
  }

  /* ── PTX 汇编着色 ── */
  const PTX_RE = /(\/\/[^\n]*)|("(?:\\.|[^"\\])*")|(%[A-Za-z0-9_]+)|(\.[A-Za-z0-9_]+)|(\b(?:ld|st|mov|add|sub|mul|fma|mad|mma|ldmatrix|cp|bar|shfl|setp|bra|ret|cvt)\b)|(\b0x[0-9a-fA-F]+\b|\b\d+\b)/g;
  function hlPtxLine(line) {
    let out = "", last = 0, m;
    PTX_RE.lastIndex = 0;
    while ((m = PTX_RE.exec(line)) !== null) {
      if (m.index > last) out += esc(line.slice(last, m.index));
      const full = m[0];
      if (m[1]) out += '<span class="tk-cmt">' + esc(full) + "</span>";
      else if (m[2]) out += '<span class="tk-str">' + esc(full) + "</span>";
      else if (m[3]) out += '<span class="tk-self">' + esc(full) + "</span>";
      else if (m[4]) out += '<span class="tk-cls">' + esc(full) + "</span>";
      else if (m[5]) out += '<span class="tk-kw">' + esc(full) + "</span>";
      else if (m[6]) out += '<span class="tk-num">' + esc(full) + "</span>";
      last = PTX_RE.lastIndex;
    }
    if (last < line.length) out += esc(line.slice(last));
    return out || " ";
  }

  /* ── Python / Triton 着色 ── */
  const PY_CTRL = new Set([
    "if", "elif", "else", "for", "while", "return", "import", "from", "as",
    "with", "try", "except", "finally", "raise", "assert", "yield", "break",
    "continue", "pass", "in", "and", "or", "not", "is", "del"
  ]);
  const PY_DEF = new Set(["def", "class", "lambda", "None", "True", "False"]);
  const PY_BUILTIN = new Set([
    "int", "float", "str", "bool", "list", "dict", "set", "tuple", "len",
    "range", "sum", "min", "max", "abs", "print", "tl", "triton", "torch"
  ]);
  /* 注意：未闭合三引号分支必须在单行引号分支之前，否则 "" 会被单行字符串抢先吞掉！ */
  const PY_RE = /(#[^\n]*)|((?:\b[fFrRbBuU]{1,2})?(?:"""[\s\S]*?"""|'''[\s\S]*?'''))|((?:\b[fFrRbBuU]{1,2})?(?:"""|'''))|((?:\b[fFrRbBuU]{1,2})?(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'))|(@[A-Za-z_][\w.]*)|(\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|(\b[A-Za-z_]\w*\b)/g;

  function hlPythonLine(line, st) {
    let out = "", last = 0, prev = "", m;
    if (st.inTriple) {
      const end = line.indexOf(st.inTriple);
      if (end === -1) return line ? '<span class="tk-str">' + esc(line) + "</span>" : " ";
      out += '<span class="tk-str">' + esc(line.slice(0, end + 3)) + "</span>";
      st.inTriple = null;
      last = end + 3;
    }
    PY_RE.lastIndex = last;
    while ((m = PY_RE.exec(line)) !== null) {
      if (m.index > last) out += esc(line.slice(last, m.index));
      const full = m[0];
      if (m[1]) out += '<span class="tk-cmt">' + esc(full) + "</span>";
      else if (m[2]) out += '<span class="tk-str">' + esc(full) + "</span>";
      else if (m[3]) {
        out += '<span class="tk-str">' + esc(line.slice(m.index)) + "</span>";
        st.inTriple = full.slice(-3);
        return out || " ";
      }
      else if (m[4]) out += '<span class="tk-str">' + esc(full) + "</span>";
      else if (m[5]) out += '<span class="tk-dec">' + esc(full) + "</span>";
      else if (m[6]) out += '<span class="tk-num">' + esc(full) + "</span>";
      else if (m[7]) {
        let cls = "";
        const nextCh = line[PY_RE.lastIndex] || "";
        if (prev === "def") cls = "tk-fn";
        else if (prev === "class") cls = "tk-cls";
        else if (PY_CTRL.has(full)) cls = "tk-kw";
        else if (PY_DEF.has(full)) cls = "tk-def";
        else if (PY_BUILTIN.has(full)) cls = "tk-cls";
        else if (nextCh === "(") cls = "tk-fn";
        out += cls ? '<span class="' + cls + '">' + esc(full) + "</span>" : esc(full);
        prev = full;
      }
      last = PY_RE.lastIndex;
    }
    if (last < line.length) out += esc(line.slice(last));
    return out || " ";
  }

  /* ── Bash 着色 ── */
  const SH_CMDS = new Set([
    "nvcc", "ncu", "nsys", "nvidia-smi", "python", "python3", "git", "cd",
    "pip", "cmake", "make", "mkdir", "curl", "pytest"
  ]);
  const SH_RE = /(#[^\n]*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|((?:^|(?<=\s))--?[A-Za-z0-9][A-Za-z0-9_=-]*)|(\|\||&&|\||\\|>)|(\b[A-Za-z][A-Za-z0-9_-]*\b)|(\b\d+(?:\.\d+)?\b)/g;
  function hlBashLine(line) {
    let out = "", last = 0, m;
    SH_RE.lastIndex = 0;
    while ((m = SH_RE.exec(line)) !== null) {
      if (m.index > last) out += esc(line.slice(last, m.index));
      const full = m[0];
      if (m[1]) out += '<span class="tk-cmt">' + esc(full) + "</span>";
      else if (m[2]) out += '<span class="tk-str">' + esc(full) + "</span>";
      else if (m[3]) out += '<span class="tk-self">' + esc(full) + "</span>";
      else if (m[4]) out += '<span class="tk-kw">' + esc(full) + "</span>";
      else if (m[5]) out += SH_CMDS.has(full) ? '<span class="tk-fn">' + esc(full) + "</span>" : esc(full);
      else if (m[6]) out += '<span class="tk-num">' + esc(full) + "</span>";
      last = SH_RE.lastIndex;
    }
    if (last < line.length) out += esc(line.slice(last));
    return out || " ";
  }

  function extractLines(codeEl) {
    const lines = [{ text: "", add: false }];
    function walk(node, inAdd) {
      if (node.nodeType === 3) {
        const parts = node.nodeValue.replace(/\r\n/g, "\n").split("\n");
        for (let i = 0; i < parts.length; i++) {
          if (i > 0) lines.push({ text: "", add: false });
          if (parts[i].length > 0) {
            const cur = lines[lines.length - 1];
            cur.text += parts[i];
            if (inAdd) cur.add = true;
          }
        }
      } else if (node.nodeType === 1) {
        const addHere = inAdd || node.classList.contains("code-add");
        for (const ch of node.childNodes) walk(ch, addHere);
      }
    }
    walk(codeEl, false);
    while (lines.length > 1 && lines[lines.length - 1].text === "") lines.pop();
    if (lines.length > 1 && lines[0].text === "") lines.shift();
    return lines;
  }

  function detectLang(codeEl, sample) {
    const c = codeEl.className || "";
    if (/\blang(?:uage)?-(?:cuda|cu|cpp|c)\b/.test(c)) return "cuda";
    if (/\blang(?:uage)?-ptx\b/.test(c)) return "ptx";
    if (/\blang(?:uage)?-python\b/.test(c)) return "python";
    if (/\blang(?:uage)?-(?:bash|sh)\b/.test(c)) return "bash";
    if (/\b(__global__|__shared__|threadIdx|blockIdx|cudaMalloc)\b/.test(sample)) return "cuda";
    if (/\b(def |import |@triton\.)/.test(sample)) return "python";
    if (/^\s*(nvcc|ncu|nsys|python|git|nvidia-smi)\b/m.test(sample)) return "bash";
    return "plain";
  }

  function run() {
    if (!document.getElementById("hl-cuda-style")) {
      const st = document.createElement("style");
      st.id = "hl-cuda-style";
      st.textContent = CSS;
      document.head.appendChild(st);
    }

    document.querySelectorAll(".code-file").forEach((el) => el.classList.add("hl-bar"));

    document.querySelectorAll("pre > code").forEach((codeEl) => {
      if (codeEl.classList.contains("hl-code")) return;
      const pre = codeEl.parentElement;
      const lines = extractLines(codeEl);
      const rawText = lines.map((l) => l.text).join("\n");
      const lang = detectLang(codeEl, rawText);
      const hasAdd = lines.some((l) => l.add);

      const hlState = { inBlock: false, inTriple: null };
      const html = lines.map((l, idx) => {
        const src = lang === "cuda"   ? hlCudaLine(l.text, hlState)
                  : lang === "ptx"    ? hlPtxLine(l.text)
                  : lang === "python" ? hlPythonLine(l.text, hlState)
                  : lang === "bash"   ? hlBashLine(l.text)
                  : (esc(l.text) || " ");
        const mk = hasAdd ? '<span class="hl-mk">' + (l.add ? "+" : "") + "</span>" : "";
        return '<span class="hl-line' + (l.add ? " hl-add" : "") + '">'
          + '<span class="hl-ln">' + (idx + 1) + "</span>"
          + mk
          + '<span class="hl-src">' + src + "</span>"
          + "</span>";
      }).join("");

      pre.classList.add("hl-pre");
      codeEl.classList.add("hl-code");
      codeEl.innerHTML = html;

      /* 若前面紧跟 .code-file 顶栏，挂一个复制按钮（含 file:// 降级回退） */
      const prev = pre.previousElementSibling;
      if (prev && prev.classList.contains("code-file") && !prev.querySelector(".hl-copy")) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "hl-copy";
        btn.textContent = "复制代码";
        const flash = (msg) => {
          btn.textContent = msg;
          setTimeout(() => { btn.textContent = "复制代码"; }, 1400);
        };
        const fallbackCopy = () => {
          const ta = document.createElement("textarea");
          try {
            ta.value = rawText;
            ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none";
            document.body.appendChild(ta);
            ta.select();
            const ok = document.execCommand("copy");
            flash(ok ? "已复制" : "请手动复制");
          } catch (e) {
            flash("请手动复制");
          } finally {
            if (ta.parentNode) ta.parentNode.removeChild(ta);
          }
        };
        btn.addEventListener("click", function () {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(rawText).then(() => flash("已复制"), fallbackCopy);
          } else {
            fallbackCopy();
          }
        });
        prev.appendChild(btn);
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run);
  else run();
})();
