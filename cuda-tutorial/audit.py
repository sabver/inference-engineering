# -*- coding: utf-8 -*-
"""GPU 与 CUDA 算子工程教程 · 静态全量审计脚本

用法（在任意目录均可）：
    python -I cuda-tutorial/audit.py

检查项：
  1. [判断] 声明数 == 实际 mk-judge 数量
  2. 正文六段结构（s-scene / s-mech / s-quant / s-limits / s-lab / s-basis）与验证点 (.verify)
  3. 图号连续性、figcaption 与 fig-read 一一对应
  4. SVG 规范：viewBox、aria-label、禁止硬编码 width/height、禁止硬编码 hex 颜色、渲染字号 >= 9px
  5. 站内相对链接与锚点完整性（含 F-concepts.html#c-* 锚点）
  6. Widget 挂载闭环（data-widget="Wk" -> app/widgets/wk.js 中存在 initWk）
  7. toc.js 与磁盘文件双向对账
  8. 考据抽屉精确深链检查
  9. 教学自测微卡检查（details.self-check）
 10. HTML 裸 Markdown 反引号与附录动态渲染 XSS 转义检查
 11. JS 动态 SVG 渲染字号（>= 9px）、硬编码色值与 CSS Token 完整性检查
 12. 静态 Inline SVG 文本粗略宽度溢界检查（viewBox 边界）
 13. 配套 Labs 完整性检查（1:1 映射、链接存在性、Header 章号、cudaGetLastError）
 14. 全站核心数字与过时术语一致性检查（LeetGPU 题数、4070 算力口径、目录拼写）
"""
import io
import os
import re
import sys
import glob
import unicodedata

sys.stdout.reconfigure(encoding="utf-8")
os.chdir(os.path.dirname(os.path.abspath(__file__)))

SECTIONS = ["s-scene", "s-mech", "s-quant", "s-limits", "s-lab", "s-basis"]
FIG_MIN_PX = 9.0
FIG_RENDER_W = 640.0

fails, warns = [], []


def fail(msg):
    fails.append(msg)
    print("  FAIL  " + msg)


def warn(msg):
    warns.append(msg)
    print("  warn  " + msg)


def rd(p):
    return io.open(p, encoding="utf-8").read()


CHS = []
for p in sorted(glob.glob(os.path.join("ch", "[01][0-9]-*.html"))):
    CHS.append((os.path.basename(p)[:2], p, rd(p)))

APX = []
for p in sorted(glob.glob(os.path.join("ch", "[A-Z]-*.html"))):
    APX.append((os.path.basename(p)[0], p, rd(p)))

print("审计 %d 正文章 + %d 附录（%s）+ index.html\n"
      % (len(CHS), len(APX), "".join(a[0] for a in APX)))

# ── 1. [判断] 声明数 == 实际数 ──
print("1. [判断] 声明数与实际数")
for n, p, s in CHS:
    actual = len(re.findall(r"mk-judge", s))
    m = re.search(r"本章有\s*<b>(\d+)</b>", s)
    if not m:
        fail("Ch%s 缺「本章有 <b>N</b> 处 [判断]」声明" % n)
    elif int(m.group(1)) != actual:
        fail("Ch%s [判断] 声明 %s，实际 %d" % (n, m.group(1), actual))
print("   —— 完\n")

# ── 2. 章节六段结构 + 记分牌 + Crux + 验证点 ──
print("2. 章节结构契约")
for n, p, s in CHS:
    miss = [x for x in SECTIONS if 'class="%s"' % x not in s]
    if miss:
        fail("Ch%s 缺段：%s" % (n, " ".join(miss)))
    if 'class="scoreboard"' not in s:
        fail("Ch%s 缺 .scoreboard 记分牌" % n)
    if 'class="crux"' not in s:
        fail("Ch%s 缺 .crux 核心难题框" % n)
    if 'class="verify"' not in s:
        fail("Ch%s 缺 .verify 实测验证点" % n)
print("   —— 完\n")

# ── 3. 图号连续性与 fig-read ──
print("3. 图号连续性与 fig-read")
total_figs = 0
for n, p, s in CHS:
    ids = re.findall(r'class="fig" id="fig-(\d+)-(\d+)"', s)
    total_figs += len(ids)
    nums = [int(b) for _, b in ids]
    if not ids:
        fail("Ch%s 至少需要 1 张 Inline SVG 图解" % n)
    elif nums != list(range(1, len(nums) + 1)):
        fail("Ch%s 图号不连续：%s" % (n, nums))
    if any(a != n for a, _ in ids):
        fail("Ch%s 图 id 章号不符：%s" % (n, ids))
    caps = re.findall(r"<b>图 (\d+)-(\d+)</b>", s)
    if [(a.lstrip("0") or "0", b) for a, b in ids] != caps:
        fail("Ch%s caption 与 fig id 不一致" % n)
    if len(re.findall(r'class="fig-read"', s)) != len(ids):
        fail("Ch%s fig-read 数量与图数不符" % n)
print("   正文图总数：%d\n   —— 完\n" % total_figs)

# ── 4. SVG 技术规范（viewBox / 无硬编码颜色 / 渲染字号 >= 9px）──
print("4. SVG 规范（暗色适配 + 渲染字号 >= 9px）")
for tag, p, s in CHS + APX:
    idx_main = s.find("<main")
    body = s[idx_main:] if idx_main >= 0 else s
    for m in re.finditer(r"<svg\b[^>]*>[\s\S]*?</svg>", body):
        svg = m.group(0)
        head = svg[:svg.find(">") + 1]
        if "viewBox" not in head:
            fail("%s 有 svg 缺 viewBox" % p)
            continue
        if "aria-label" not in head:
            fail("%s 有 svg 缺 aria-label" % p)
        if re.search(r'\swidth="\d', head):
            fail("%s 有 svg 写死了 width" % p)
        vb = re.search(r'viewBox="[\d.\s-]+?([\d.]+)\s+([\d.]+)"', head)
        vb_w = float(vb.group(1)) if vb else 720.0
        for hex_m in re.findall(r'(?:fill|stroke)="#[0-9a-fA-F]{3,8}"', svg):
            fail("%s 的 svg 中硬编码了颜色 %s（请使用 var(--fig-*)）" % (p, hex_m))
        for fs_m in re.findall(r'font-size="([\d.]+)"', svg):
            fs = float(fs_m)
            rendered = fs * FIG_RENDER_W / vb_w
            if rendered < FIG_MIN_PX - 1e-6:
                fail("%s 有 svg 文字过小：font-size=%s (viewBox宽=%.0f -> 渲染 %.2fpx < 9px)"
                     % (p, fs_m, vb_w, rendered))
print("   —— 完\n")

# ── 5. 站内相对链接与锚点 ──
print("5. 站内链接与锚点完整性")
anchor_cache = {}


def get_ids(filepath):
    if filepath not in anchor_cache:
        txt = rd(filepath)
        anchor_cache[filepath] = set(re.findall(r'\bid="([^"]+)"', txt))
    return anchor_cache[filepath]


all_html = [("index", "index.html", rd("index.html"))] + CHS + APX
for tag, p, s in all_html:
    base_dir = os.path.dirname(p) or "."
    html_only = re.sub(r"<script\b[^>]*>[\s\S]*?</script>", "", s)
    for href in re.findall(r'href="([^"]+)"', html_only):
        if href.startswith(("http://", "https://", "mailto:", "javascript:")) or href == "#":
            continue
        if href.startswith("#"):
            if href[1:] not in get_ids(p):
                fail("%s 页内锚点不存在：%s" % (p, href))
            continue
        path_part, _, frag = href.partition("#")
        path_part = path_part.split("?")[0]
        target = os.path.normpath(os.path.join(base_dir, path_part))
        if not os.path.exists(target):
            fail("%s 断链：%s -> %s" % (p, href, target))
        elif frag and target.endswith(".html"):
            if frag not in get_ids(target):
                fail("%s 锚点断链：%s（目标无 id=%s）" % (p, href, frag))
    for src in re.findall(r'src="([^"]+)"', html_only):
        if src.startswith(("http://", "https://")):
            continue
        target = os.path.normpath(os.path.join(base_dir, src))
        if not os.path.exists(target):
            fail("%s 脚本/资源断链：%s -> %s" % (p, src, target))
print("   —— 完\n")

# ── 6. Widget 挂载闭环 ──
print("6. Widget 挂载闭环")
for tag, p, s in CHS + APX:
    for wid in re.findall(r'data-widget="([^"]+)"', s):
        wfile = os.path.join("app", "widgets", wid.lower() + ".js")
        if not os.path.isfile(wfile):
            fail("%s 挂载了 %s，但缺少 %s" % (p, wid, wfile))
        else:
            wsrc = rd(wfile)
            if "init" + wid not in wsrc:
                fail("%s 中未导出 init%s" % (wfile, wid))
            if (wid.lower() + ".js") not in s:
                fail("%s 使用了 data-widget=%s，但未引入脚本 %s" % (p, wid, wfile))
print("   —— 完\n")

# ── 7. toc.js 与磁盘对账 ──
print("7. toc.js 注册表对账")
toc_txt = rd(os.path.join("app", "toc.js"))
toc_files = set(re.findall(r'file:\s*"([^"]+)"', toc_txt))
disk_files = {os.path.basename(p) for _, p, _ in CHS + APX}
for f in sorted(toc_files - disk_files):
    fail("toc.js 注册了 %s，但 ch/ 下不存在" % f)
for f in sorted(disk_files - toc_files):
    fail("ch/%s 存在磁盘上，但未在 toc.js 中注册" % f)
print("   —— 完\n")

# ── 8. 考据深链检查（禁止在 s-basis 中裸链站点首页、仓库根、频道根或无锚点 index.html） ──
print("8. 考据抽屉精确深链检查")
import urllib.parse
for n, p, s in CHS:
    m = re.search(r'<section class="s-basis"[\s\S]*?</section>', s)
    if not m:
        continue
    for href in re.findall(r'href="(https?://[^"]+)"', m.group(0)):
        u = urllib.parse.urlparse(href)
        path = u.path.rstrip("/")
        segs = [x for x in path.split("/") if x]
        bad = False
        if not segs:
            bad = True
        elif u.netloc == "github.com" and len(segs) <= 2:
            bad = True
        elif u.netloc.endswith("youtube.com") and segs[0].startswith("@"):
            bad = True
        elif path.endswith("/index.html") and not u.fragment:
            bad = True
        elif u.netloc == "modal.com" and path == "/gpu-glossary":
            bad = True
        elif u.netloc == "docs.nvidia.com" and path.endswith("/cuda-c-best-practices-guide") and not u.fragment:
            bad = True
        if bad:
            fail("Ch%s 考据区出现顶层泛链（请换为具体章节/文件/锚点深链）：%s" % (n, href))
print("   —— 完\n")

# ── 9. 教学理解度：30 秒自测微卡检查（每章至少 1 个 details.self-check） ──
print("9. 教学自测微卡检查（details.self-check）")
for n, p, s in CHS:
    cnt = len(re.findall(r'class="self-check"', s))
    if cnt < 1:
        fail("Ch%s 缺少 30 秒自测微卡 (<details class=\"self-check\">)" % n)
print("   —— 完\n")

# ── 10. HTML 裸反引号与附录动态渲染 XSS 转义检查 ──
print("10. HTML 裸反引号与附录安全转义检查")
for tag, p, s in all_html:
    idx_main = s.find("<main")
    body = s[idx_main:] if idx_main >= 0 else s
    cleaned = re.sub(r"<(script|style|pre|code)\b[^>]*>[\s\S]*?</\1>", "", body)
    raw_bt = re.findall(r"`[^`\n]{2,80}`", cleaned)
    if raw_bt:
        fail("%s 正文存在未转成 <code> 的裸反引号：%s" % (p, ", ".join(raw_bt[:5])))
for apx_name in ("A-glossary.html", "B-leetgpu-map.html", "C-leetcuda-guide.html"):
    apx_path = os.path.join("ch", apx_name)
    apx_src = rd(apx_path)
    if "function esc(" not in apx_src:
        fail("%s 缺少 HTML 转义函数 esc()（innerHTML 渲染含 <T> 文本易被吃掉或触发 XSS）" % apx_path)
print("   —— 完\n")

# ── 11. JS 动态 SVG 渲染字号、无硬编码色值与全站 CSS Token 完整性 ──
print("11. JS 动态 SVG 规范与全站 CSS Token 检查")
css_src = rd(os.path.join("app", "tutorial.css"))
defined_vars = set(re.findall(r"(--[a-zA-Z0-9_-]+)\s*:", css_src)) | {"--navh"}
f_src = rd(os.path.join("ch", "F-concepts.html"))
f_svg_vbs = [
    float(m.group(1))
    for m in re.finditer(r'class="mp-svg-wrap"[^>]*>\s*<svg[^>]*viewBox="[\d.\s-]+?([\d.]+)\s+([\d.]+)"', f_src)
]
f_max_vb = max(f_svg_vbs) if f_svg_vbs else 640.0
js_files = sorted(glob.glob(os.path.join("app", "widgets", "w*.js"))) + [os.path.join("app", "concepts-play.js")]
for jf in js_files:
    jsrc = rd(jf)
    is_widget = os.path.basename(jf).startswith("w")
    render_w = 608.0 if is_widget else 544.0
    vb_m = re.search(r'viewBox="[\d.\s-]+?([\d.]+)\s+([\d.]+)"', jsrc)
    vb_w = float(vb_m.group(1)) if vb_m else (680.0 if is_widget else f_max_vb)
    for var_name in sorted(set(re.findall(r"var\((--[a-zA-Z0-9_-]+)", jsrc))):
        if var_name not in defined_vars:
            fail("%s 引用了未在 tutorial.css 中定义的 CSS 变量 %s" % (jf, var_name))
    for hex_m in re.findall(r'(?:fill|stroke)="#[0-9a-fA-F]{3,8}"', jsrc):
        fail("%s 动态 SVG 中硬编码了颜色 %s" % (jf, hex_m))
    for fs_m in re.findall(r'font-size="([\d.]+)"', jsrc):
        fs = float(fs_m)
        rendered = fs * render_w / vb_w
        if rendered < FIG_MIN_PX - 1e-6:
            fail("%s 动态 SVG 文字过小：font-size=%s (vb宽=%.0f -> 渲染 %.2fpx < 9px)"
                 % (jf, fs_m, vb_w, rendered))
for tag, p, s in all_html:
    local_vars = set(re.findall(r"(--[a-zA-Z0-9_-]+)\s*:", s))
    html_no_js = re.sub(r"<script\b[^>]*>[\s\S]*?</script>", "", s)
    for var_name in sorted(set(re.findall(r"var\((--[a-zA-Z0-9_-]+)", html_no_js))):
        if var_name not in defined_vars and var_name not in local_vars:
            fail("%s 引用了未在 tutorial.css 中定义的 CSS 变量 %s" % (p, var_name))
print("   —— 完\n")

# ── 12. 静态 Inline SVG 文本水平与垂直 viewBox 边界检查 ──
print("12. 静态 SVG 文本 viewBox 边界检查")


def approx_text_w(txt, fs):
    clean = re.sub(r"<[^>]+>", "", txt)
    clean = re.sub(r"&[a-zA-Z0-9#]+;", "x", clean)
    w = 0.0
    for ch in clean:
        w += 0.98 if unicodedata.east_asian_width(ch) in ("W", "F") else 0.54
    return w * fs


for tag, p, s in CHS + APX:
    idx_main = s.find("<main")
    body = s[idx_main:] if idx_main >= 0 else s
    for m in re.finditer(r"<svg\b[^>]*>[\s\S]*?</svg>", body):
        svg = m.group(0)
        head = svg[:svg.find(">") + 1]
        vb = re.search(r'viewBox="[\d.\s-]+?([\d.]+)\s+([\d.]+)"', head)
        if not vb:
            continue
        vb_w, vb_h = float(vb.group(1)), float(vb.group(2))
        for tm in re.finditer(r"<text\b([^>]*)>([\s\S]*?)</text>", svg):
            attrs, raw_txt = tm.group(1), tm.group(2)
            txt = re.sub(r"<[^>]+>", "", raw_txt).strip()
            if not txt or "rotate(" in attrs:
                continue
            xm = re.search(r'\bx="(-?[\d.]+)"', attrs)
            ym = re.search(r'\by="(-?[\d.]+)"', attrs)
            fsm = re.search(r'\bfont-size="([\d.]+)"', attrs)
            if not xm or not fsm:
                continue
            x = float(xm.group(1))
            fs = float(fsm.group(1))
            tw = approx_text_w(txt, fs)
            am = re.search(r'\btext-anchor="([^"]+)"', attrs)
            anchor = am.group(1) if am else "start"
            if anchor == "middle":
                left, right = x - tw / 2.0, x + tw / 2.0
            elif anchor == "end":
                left, right = x - tw, x
            else:
                left, right = x, x + tw
            if left < -8.0 or right > vb_w + 12.0:
                fail("%s SVG 文本疑似水平超出 viewBox(宽 %.0f)：\"%s\" (估算区间 [%.0f, %.0f])"
                     % (p, vb_w, txt[:28], left, right))
            if ym:
                y = float(ym.group(1))
                if y < 6.0 or y > vb_h + 4.0:
                    fail("%s SVG 文本疑似垂直超出 viewBox(高 %.0f)：\"%s\" (y=%.1f)"
                         % (p, vb_h, txt[:28], y))
print("   —— 完\n")

# ── 13. 配套 Labs 完整性与 CUDA 错检回归检查 ──
print("13. 配套 Labs 完整性与错误检查")
lab_files = sorted(
    f for f in glob.glob(os.path.join("labs", "ch*"))
    if os.path.isfile(f) and f.endswith((".cu", ".py", ".sh"))
)
lab_map = {}
for lf in lab_files:
    bn = os.path.basename(lf)
    m = re.match(r"ch(\d\d)_", bn)
    if m:
        lab_map[m.group(1)] = lf
for n, p, s in CHS:
    if n not in lab_map:
        fail("Ch%s 缺少 1:1 对应的配套实验文件 labs/ch%s_*" % (n, n))
doc_sources = CHS + APX + [("TODO", "TODO.md", rd("TODO.md")), ("PLAN", "PLAN.md", rd("PLAN.md"))]
for tag, p, s in doc_sources:
    for ref in set(re.findall(r"labs/(ch\d\d_[A-Za-z0-9_.-]+\.(?:cu|py|sh))", s)):
        if not os.path.isfile(os.path.join("labs", ref)):
            fail("%s 引用了不存在的实验文件 labs/%s" % (p, ref))
for lf in lab_files:
    bn = os.path.basename(lf)
    lsrc = rd(lf)
    m = re.match(r"ch(\d\d)_", bn)
    if m:
        first_lines = "\n".join(lsrc.splitlines()[:4])
        if ("Ch" + m.group(1)) not in first_lines:
            fail("%s 文件头注释未标注对应章节 Ch%s" % (lf, m.group(1)))
    if lf.endswith(".cu") and "<<<" in lsrc and "cudaGetLastError" not in lsrc:
        fail("%s 启动了 CUDA Kernel 但缺少 cudaGetLastError() 发射错检" % lf)
print("   配套实验文件数：%d\n   —— 完\n" % len(lab_files))

# ── 14. 全站核心数字与过时口径一致性检查 ──
print("14. 全站数字与术语一致性检查")
b_src = rd(os.path.join("ch", "B-leetgpu-map.html"))
prob_cnt = len(re.findall(r'\{\s*id:"[^"]+",\s*name:', b_src))
if prob_cnt < 25:
    fail("附录 B LeetGPU PROBLEMS 数量异常：%d" % prob_cnt)
for check_f, pat in [
    (os.path.join("ch", "B-leetgpu-map.html"), r"%d\s*道核心题" % prob_cnt),
    ("index.html", r"%d\s*道核心题" % prob_cnt),
    (os.path.join("app", "toc.js"), r"%d\s*道核心题" % prob_cnt),
    (os.path.join("ch", "13-nsight-profiling.html"), r"LeetGPU\s*%d\s*题" % prob_cnt),
    ("TODO.md", r"%d\s*题" % prob_cnt),
]:
    if not re.search(pat, rd(check_f)):
        fail("%s 中的 LeetGPU 题数未与附录 B (%d 题) 同步" % (check_f, prob_cnt))
stale_patterns = [
    (r"\b58\.2\s*T?F", "过时 RTX 4070 FP16 算力口径 58.2（应统一为 58.3 TF）"),
    (r"\b116\.5\s*T?F", "过时 RTX 4070 FP8 算力口径 116.5（应统一为 116.6 TF）"),
    (r"\bf4x4\b", "误拼 f4x4（LeetCUDA 实际命名为 f32x4）"),
    (r"[(（]待建[)）]", "残留历史占位符 (待建)"),
]
scan_targets = (
    [(p, s) for _, p, s in all_html]
    + [(f, rd(f)) for f in sorted(glob.glob(os.path.join("app", "*.js")) + glob.glob(os.path.join("app", "widgets", "*.js")))]
    + [("TODO.md", rd("TODO.md")), ("PLAN.md", rd("PLAN.md"))]
)
for p, s in scan_targets:
    for pat, desc in stale_patterns:
        if re.search(pat, s):
            fail("%s 命中过时口径：%s" % (p, desc))
print("   —— 完\n")

print("=" * 48)
print("汇总：FAIL = %d，WARN = %d" % (len(fails), len(warns)))
sys.exit(1 if fails else 0)
