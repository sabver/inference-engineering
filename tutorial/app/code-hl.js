/* 零依赖 VS Code 风格代码着色与 Diff 高亮器（支持 Light+ / Dark+ 自动跟随主题）
   受保护共享文件（PLAN §4）。
   用法：在 <pre><code class="lang-python"> 或 class="lang-bash" 上自动生效；
   需要绿色新增高亮的行用 <span class="code-add">...</span> 包裹即可，绝不产生多余空行。 */
(function () {
  "use strict";

  const CSS = `
:root{
  --hl-bg:#f8f9fb; --hl-head:#eef1f5; --hl-gutter:#96a0b0; --hl-border:#dde2ea;
  --hl-kw:#af00db; --hl-def:#0000ff; --hl-fn:#795e26; --hl-cls:#267f99;
  --hl-str:#a31515; --hl-num:#098658; --hl-cmt:#46784a; --hl-self:#001080;
  --hl-dec:#795e26; --hl-add-bg:rgba(26,122,76,.11); --hl-add-bar:#1a7a4c;
}
@media (prefers-color-scheme:dark){ :root:not([data-theme="light"]){
  --hl-bg:#161b22; --hl-head:#1c222b; --hl-gutter:#636e7e; --hl-border:#2a3240;
  --hl-kw:#c586c0; --hl-def:#569cd6; --hl-fn:#dcdcaa; --hl-cls:#4ec9b0;
  --hl-str:#ce9178; --hl-num:#b5cea8; --hl-cmt:#6a9955; --hl-self:#9cdcfe;
  --hl-dec:#dcdcaa; --hl-add-bg:rgba(76,194,137,.14); --hl-add-bar:#4cc289;
}}
:root[data-theme="dark"]{
  --hl-bg:#161b22; --hl-head:#1c222b; --hl-gutter:#636e7e; --hl-border:#2a3240;
  --hl-kw:#c586c0; --hl-def:#569cd6; --hl-fn:#dcdcaa; --hl-cls:#4ec9b0;
  --hl-str:#ce9178; --hl-num:#b5cea8; --hl-cmt:#6a9955; --hl-self:#9cdcfe;
  --hl-dec:#dcdcaa; --hl-add-bg:rgba(76,194,137,.14); --hl-add-bar:#4cc289;
}
pre.hl-pre{
  background:var(--hl-bg); border:1px solid var(--hl-border); border-radius:9px;
  padding:.65rem 0; margin:1rem 0; overflow-x:auto;
  font-family:var(--font-m); font-size:.83rem; line-height:1.62; tab-size:4;
}
.code-file + pre.hl-pre{ margin-top:0; border-top-left-radius:0; border-top-right-radius:0; }
.code-file.hl-bar{
  display:flex; align-items:center; justify-content:space-between; gap:.6rem;
  background:var(--hl-head); border:1px solid var(--hl-border); border-bottom:0;
  border-radius:9px 9px 0 0; padding:.42rem .9rem; margin:1rem 0 0;
  font:500 .74rem/1.2 var(--font-m); color:var(--muted);
}
code.hl-code{
  display:block; width:max-content; min-width:100%; background:none; padding:0;
  white-space:normal; font-size:1em;
}
.hl-line{
  display:flex; align-items:baseline; padding-right:1.1rem;
  border-left:3px solid transparent;
}
.hl-line.hl-add{
  background:var(--hl-add-bg); border-left-color:var(--hl-add-bar);
}
.hl-ln{
  flex:0 0 auto; width:2.35rem; padding:0 .55rem 0 .45rem;
  text-align:right; color:var(--hl-gutter); font-size:.74rem;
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

  const PY_CTRL = new Set([
    "if", "elif", "else", "for", "while", "return", "import", "from", "as",
    "with", "try", "except", "finally", "raise", "assert", "yield", "break",
    "continue", "pass", "in", "and", "or", "not", "is", "del"
  ]);
  const PY_DEF = new Set([
    "def", "class", "lambda", "None", "True", "False", "async", "await",
    "global", "nonlocal"
  ]);
  const PY_SELF = new Set(["self", "cls"]);
  const PY_BUILTIN = new Set([
    "int", "float", "str", "bool", "list", "dict", "set", "tuple", "bytes",
    "len", "range", "sum", "min", "max", "abs", "print", "reversed",
    "enumerate", "zip", "isinstance", "super", "object", "deque",
    "List", "Dict", "Tuple", "Optional", "Tensor"
  ]);

  const PY_RE = /(#[^\n]*)|((?:\b[fFrRbBuU]{1,2})?(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'))|(@[A-Za-z_][\w.]*)|(\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|(\b[A-Za-z_]\w*\b)/g;

  function hlPythonLine(line) {
    let out = "";
    let last = 0;
    let prevWord = "";
    let m;
    PY_RE.lastIndex = 0;
    while ((m = PY_RE.exec(line)) !== null) {
      if (m.index > last) out += esc(line.slice(last, m.index));
      const full = m[0];
      if (m[1]) {
        out += '<span class="tk-cmt">' + esc(full) + "</span>";
      } else if (m[2]) {
        out += '<span class="tk-str">' + esc(full) + "</span>";
      } else if (m[3]) {
        out += '<span class="tk-dec">' + esc(full) + "</span>";
      } else if (m[4]) {
        out += '<span class="tk-num">' + esc(full) + "</span>";
      } else if (m[5]) {
        let cls = "";
        const nextCh = line[PY_RE.lastIndex] || "";
        if (prevWord === "def") cls = "tk-fn";
        else if (prevWord === "class") cls = "tk-cls";
        else if (PY_CTRL.has(full)) cls = "tk-kw";
        else if (PY_DEF.has(full)) cls = "tk-def";
        else if (PY_SELF.has(full)) cls = "tk-self";
        else if (PY_BUILTIN.has(full)) cls = "tk-cls";
        else if (nextCh === "(") cls = "tk-fn";
        else if (full.length > 1 && /^[A-Z][A-Za-z0-9_]*$/.test(full) && /[a-z]/.test(full)) cls = "tk-cls";
        out += cls ? '<span class="' + cls + '">' + esc(full) + "</span>" : esc(full);
        prevWord = full;
      }
      last = PY_RE.lastIndex;
    }
    if (last < line.length) out += esc(line.slice(last));
    return out || " ";
  }

  const SH_CMDS = new Set([
    "python", "python3", "vllm", "git", "cd", "pip", "curl", "grep",
    "export", "echo", "mkdir", "pytest", "sglang", "nvidia-smi"
  ]);
  const SH_RE = /(#[^\n]*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|((?:^|(?<=\s))--?[A-Za-z0-9][A-Za-z0-9_-]*)|(\|\||&&|\||\\|>)|(\b[A-Za-z][A-Za-z0-9_-]*\b)|(\b\d+(?:\.\d+)?\b)/g;

  function hlBashLine(line) {
    let out = "";
    let last = 0;
    let m;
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
    return lines;
  }

  function detectLang(codeEl, sampleText) {
    if (codeEl.classList.contains("lang-python") || codeEl.classList.contains("language-python")) return "python";
    if (codeEl.classList.contains("lang-bash") || codeEl.classList.contains("language-bash") || codeEl.classList.contains("lang-sh")) return "bash";
    if (/\b(def |class |@torch\.|import |self\.)/.test(sampleText)) return "python";
    if (/^\s*(#|\$?\s*(python|vllm|git|curl|pip|cd)\b)/m.test(sampleText)) return "bash";
    return "plain";
  }

  function run() {
    if (!document.getElementById("hl-vscode-style")) {
      const st = document.createElement("style");
      st.id = "hl-vscode-style";
      st.textContent = CSS;
      document.head.appendChild(st);
    }

    document.querySelectorAll(".code-file").forEach((el) => el.classList.add("hl-bar"));

    document.querySelectorAll("pre > code").forEach((codeEl) => {
      if (codeEl.classList.contains("hl-code")) return;
      const pre = codeEl.parentElement;
      const lines = extractLines(codeEl);
      const lang = detectLang(codeEl, lines.map((l) => l.text).join("\n"));
      const hasAdd = lines.some((l) => l.add);

      const html = lines.map((l, idx) => {
        const src = lang === "python" ? hlPythonLine(l.text)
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
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run);
  } else {
    run();
  }
})();
