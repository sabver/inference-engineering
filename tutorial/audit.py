# -*- coding: utf-8 -*-
"""教程全量审计脚本（配合 REVIEW.md §8）

用法：
    cd tutorial
    python -I audit.py

查十项里的静态九项。另外两项（图内文字**超出 viewBox**、以及两段文字**互相重叠**）
必须在浏览器里用 getBBox() 查，静态查不出来——脚本末尾会打印那段 JS，拷进控制台跑。

退出码：有 FAIL 返回 1，全通过返回 0，方便挂进别的流程。

2026-11-29 扩充（T-EXT-3，补外部复审指出的四处盲区）：
    · 第 6 项：链接检查不再放过**目录**和 `<DocCardList />` 空壳页
    · 第 7 项：组件不再只查注释关键词，改查挂载闭环与出处可解析
    · 第 8 项（新）：顶层页面（首页与三个聚合页）——以前完全没扫
    · 第 9 项（新）：`app/` 的注册表一致性——`toc.js` / `data.js` / 磁盘三方对账
    · 第 10 项（新）：`ch/NN.data.js` 深度校验——`sec` 锚点、跨章重名、kind 齐全
"""
import io, os, re, sys, glob
import urllib.parse

sys.stdout.reconfigure(encoding="utf-8")

# 脚本里所有路径都是相对 tutorial/ 写的。在项目根上 `python tutorial/audit.py`
# 原先会直接 FileNotFoundError，所以这里先把工作目录挪到脚本自己所在的位置
# （第 4 轮：外部复审指出的工作目录假设）。
os.chdir(os.path.dirname(os.path.abspath(__file__)))

CH_GLOB = os.path.join("ch", "[01]*.html")
SECTIONS = ["s-basis", "s-scene", "s-mech", "s-quant",
            "s-tradeoff", "s-limits", "s-lab", "s-source", "s-feynman"]
TOP_PAGES = ["index.html", "figures.html", "review.html", "english.html", "read.html"]
ROOT = ".."                      # 项目根（read.html 的 src= 一律相对于它）

# 图内文字的下限，按**渲染后的 px** 算（PLAN §7.1）。
# FIG_RENDER_W 是 SVG 实际显示宽度的**下界**：宽屏被正文栏宽卡在 667，
# 窄屏被 tutorial.css 的 `figure.fig svg{min-width:40rem}` 托在 640。
# 改了那条 CSS 就要同步改这里，否则这项检查会和真实渲染脱节。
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


def chapters():
    """返回 [(章号, html路径, html文本, data路径, data文本)]，按章号排序。"""
    out = []
    for p in sorted(glob.glob(CH_GLOB)):
        n = os.path.basename(p)[:2]
        dp = os.path.join("ch", n + ".data.js")
        out.append((n, p, rd(p), dp, rd(dp) if os.path.isfile(dp) else None))
    return out


CHS = chapters()
def appendices():
    """附录按磁盘实际存在的文件来，不要硬编码。

    第 4 轮之前这里写死了只有附录 E，于是本轮新建的 A–D 四个附录
    在第 5 项（SVG 约定）和第 6 项（本地链接）里完全没被扫过。
    """
    out = []
    for p in sorted(glob.glob(os.path.join("ch", "[A-Z]-*.html"))):
        out.append((os.path.basename(p)[0], p, rd(p), "", None))
    return out


APX = appendices()
assert APX, "ch/ 下一个附录都没找到，APX 的 glob 写错了"
print("审计 %d 章 + %d 附录（%s） + %d 顶层页面\n"
      % (len(CHS), len(APX), "".join(a[0] for a in APX), len(TOP_PAGES)))

# ── 1. [判断] 声明数 == 实际数 ───────────────────────────────────────────
print("1. [判断] 声明数与实际数")
for n, p, s, dp, d in CHS:
    actual = len(re.findall(r"mk-judge", s))
    m = re.search(r"本章有\s*<b>(\d+)</b>", s)
    if not m:
        fail("Ch%s 缺「本章有 N 处 [判断]」声明（PLAN §9.2 强制）" % n)
    elif int(m.group(1)) != actual:
        fail("Ch%s [判断] 声明 %s 实际 %d" % (n, m.group(1), actual))
print("   —— 完\n")

# ── 2. 八段结构 + 验证点 ────────────────────────────────────────────────
print("2. 结构契约（八段 + s-basis + 验证点）")
for n, p, s, dp, d in CHS:
    miss = [x for x in SECTIONS if 'class="%s"' % x not in s]
    if miss:
        fail("Ch%s 缺段：%s" % (n, " ".join(miss)))
    if 'class="verify"' not in s:
        fail("Ch%s 无验证点（PLAN §9.4 要求每章至少一条可自测论断）" % n)
    feys = re.findall(r'data-fey="[^"]+"', s)
    if len(feys) != 3:
        fail("Ch%s 费曼题 %d 道，应为 3" % (n, len(feys)))
    # review.html 的「回到正文」靠 section 的 id 跳转，缺 id 等于锚点失效
    for x in SECTIONS:
        if 'class="%s"' % x in s and 'class="%s" id="%s"' % (x, x) not in s:
            fail("Ch%s 的 %s 段缺 id（review.html 的锚点会跳不过去）" % (n, x))
print("   —— 完\n")

# ── 3. 图号与引用 ───────────────────────────────────────────────────────
print("3. 图号连续性与引用解析")
allfigs = set()
for n, p, s, dp, d in CHS:
    for a, b in re.findall(r'class="fig" id="fig-(\d+)-(\d+)"', s):
        allfigs.add((a.lstrip("0") or "0", b))
total = 0
for n, p, s, dp, d in CHS:
    ids = re.findall(r'class="fig" id="fig-(\d+)-(\d+)"', s)
    total += len(ids)
    nums = [int(b) for _, b in ids]
    if nums != list(range(1, len(nums) + 1)):
        fail("Ch%s 图号不连续或非升序：%s" % (n, nums))
    if any(a != n for a, _ in ids):
        fail("Ch%s 图 id 的章号不符：%s" % (n, sorted({a for a, _ in ids})))
    # caption 用自然写法（图 2-1），id 补零（fig-02-1）——这是约定，比较时去零
    caps = re.findall(r"<b>图 (\d+)-(\d+)</b>", s)
    if [(a.lstrip("0") or "0", b) for a, b in ids] != caps:
        fail("Ch%s caption 与 id 不对应" % n)
    if len(re.findall(r'class="fig-read"', s)) != len(ids):
        fail("Ch%s fig-read 条数与图数不符（PLAN §7.2 强制每图一句解读）" % n)
    # 正文引用的图必须存在于全教程（允许跨章引用）
    for r in set(re.findall(r"图\s*(\d+)-(\d+)", s)) - allfigs:
        fail("Ch%s 引用了不存在的图 %s-%s" % (n, r[0], r[1]))
    if d:
        have = {"fig-%s-%s" % (a, b) for a, b in ids}
        for bad in {x for x in re.findall(r'fig: "([^"]+)"', d)} - have:
            fail("Ch%s data.js 引用了不存在的图 %s" % (n, bad))
print("   图总数 %d（PLAN §7 目标 87）" % total)
print("   —— 完\n")

# ── 4. 数据文件契约 ─────────────────────────────────────────────────────
print("4. 概念卡与英译")
for n, p, s, dp, d in CHS:
    if d is None:
        fail("Ch%s 缺 %s（PLAN §5：每章两个文件）" % (n, dp))
        continue
    nc = len(re.findall(r"\{ en:", d))
    ne = len(re.findall(r'kind: "', d))
    if nc < 8:
        fail("Ch%s 概念卡 %d < 8" % (n, nc))
    if ne < 10:
        fail("Ch%s 英译 %d < 10" % (n, ne))
    for x in re.findall(r'def: "([^"]+)"', d):
        if len(x) > 40:
            fail("Ch%s 定义超 40 字（%d）：%s" % (n, len(x), x[:24]))
print("   —— 完\n")

# ── 5. SVG 技术约定 ─────────────────────────────────────────────────────
print("5. SVG 约定")
for n, p, s, dp, d in CHS + APX:
    body = s[s.find("<main"):]
    for svg in re.findall(r"<svg\b[^>]*>", body):
        if "viewBox" not in svg:
            fail("Ch%s 有 svg 缺 viewBox" % n)
        if "aria-label" not in svg:
            fail("Ch%s 有 svg 缺 aria-label" % n)
        if re.search(r'\swidth="\d', svg):
            fail("Ch%s 有 svg 写死了 width" % n)
    # 非捕获组！用捕获组会让 findall 只返回组内容，把所有形状误判成缺 fill
    shapes = re.findall(r"<(?:rect|circle|path|ellipse|polygon)\b[^>]*>", body)
    nofill = [x for x in shapes if "fill=" not in x]
    if nofill:
        warn("Ch%s %d 个形状自身无 fill（若在设了 fill 的 <g> 内则无碍，见 REVIEW §7）"
             % (n, len(nofill)))
    hard = re.findall(r'(?:fill|stroke)="#[0-9a-fA-F]{3,8}"', body)
    if hard:
        fail("Ch%s 有硬编码颜色 %d 处" % (n, len(hard)))
    # 字号按**渲染 px** 查，不是按 font-size 属性值查（PLAN §7.1，2026-11-29 改）。
    # SVG 是 width:100% + viewBox，font-size 是用户单位，渲染尺寸要乘缩放比；
    # 实测显示宽度稳定在 640–667 px，按最坏的 640 折算 → font-size ≥ 9 × viewBox宽 ÷ 640。
    # 所以 viewBox 越宽，同一个 font-size 渲染出来越小——宽图要连字号一起放大。
    for fm in re.finditer(r'<figure class="fig" id="([^"]+)">(.*?)</figure>', s, flags=re.S):
        fid, fbody = fm.group(1), fm.group(2)
        vbm = re.search(r'viewBox="0 0 ([\d.]+) ', fbody)
        if not vbm:
            continue
        vbw = float(vbm.group(1))
        need = FIG_MIN_PX * vbw / FIG_RENDER_W
        got = sorted({float(x) for x in re.findall(r'font-size="([\d.]+)"', fbody)})
        low = [x for x in got if x < need - 0.01]
        if low:
            fail("Ch%s 的 %s 字号渲染后不足 %g px：viewBox 宽 %g 要求 font-size ≥ %.2f，"
                 "实际有 %s（渲染约 %s px）"
                 % (n, fid, FIG_MIN_PX, vbw, need, low,
                    ", ".join("%.1f" % (x * FIG_RENDER_W / vbw) for x in low)))
    # marker 必须在**本图之内**定义：聚合页按单张图调 dedupeMarkers，
    # 跨图引用在那里会丢箭头（在章节页里却看不出问题）
    for m in re.finditer(r'<figure class="fig" id="([^"]+)">(.*?)</figure>', s, flags=re.S):
        fid, fbody = m.group(1), m.group(2)
        defined = set(re.findall(r'<marker id="([^"]+)"', fbody))
        used = set(re.findall(r'marker-(?:end|start|mid)="url\(#([^)]+)\)"', fbody))
        for miss in sorted(used - defined):
            fail("Ch%s 的 %s 引用了本图之外的 marker #%s"
                 "（figures.html / review.html 上会丢箭头）" % (n, fid, miss))
print("   —— 完\n")


# ── 6. 本地链接可解析（强化：目录与空壳也算失效） ────────────────────────
def shell_reason(path):
    """判断一份 md/mdx 是不是「空壳」——打开了也读不到东西。

    Docusaurus 的目录首页只有一句话加一个 <DocCardList />，渲染出来是张卡片墙；
    本地阅读器不认那个组件，读者点进去只会看到一句话。链接到这种页等于没链接。
    返回失效原因，或 None 表示正常。
    """
    try:
        t = rd(path)
    except Exception as e:
        return "读不出来（%s）" % e.__class__.__name__
    # 认 Docusaurus 的真空壳，不认只是提到这个词的文档（TODO.md 自己就提了）
    if re.search(r"import\s+DocCardList\s+from\s+['\"]@theme/DocCardList", t):
        return "是 <DocCardList /> 卡片墙空壳，阅读器渲染不出内容"
    body = re.sub(r"^---.*?^---", "", t, flags=re.S | re.M)          # front matter
    body = re.sub(r"```.*?```", "", body, flags=re.S)                 # 代码块
    body = re.sub(r"^#.*$", "", body, flags=re.M)                     # 标题
    body = re.sub(r"<!--.*?-->", "", body, flags=re.S)
    if len(body.strip()) < 400:
        return "正文只有 %d 字，基本是空壳" % len(body.strip())
    return None


# ── 5b. <svg> 里不许有 HTML 破壳标签 ───────────────────────────────────
#   HTML5 §13.2.6.5（in foreign content）：在 <svg> 内遇到 <b>/<p>/<div>/<br>
#   这类标签，解析器会**立刻弹栈并提前闭合 <svg>**，把该标签之后的同图元素
#   全甩到 svg 外面变成裸 HTML——整张图就废了。
#   第 6 轮实测：Ch10 三张图都中招，fig-10-6 的最后一个 <text> 已经
#   变成 <svg> 的兄弟节点。**bbox 扫描查不出这个**（它也用 DOMParser，
#   被甩出去的文字不在 svg 里，自然量不到），所以必须在这里静态拦。
BREAKERS = r"b|i|em|strong|p|div|br|span|u|code|h[1-6]|ul|ol|li|table"
print("5b. <svg> 内的 HTML 破壳标签")
for n, p, s, dp, d in CHS + APX:
    for m in re.finditer(r"<svg\b.*?</svg>", s, flags=re.S):
        seg = m.group(0)
        bad = re.findall(r"</?(%s)\b[^>]*>" % BREAKERS, seg)
        if bad:
            fid = re.search(r'id="(fig-[\d-]+)"', s[max(0, m.start() - 300):m.start()])
            where = fid.group(1) if fid else "第 %d 行附近" % (s[:m.start()].count("\n") + 1)
            fail("%s 的 %s 在 <svg> 里用了 HTML 标签 %s —— "
                 "浏览器会就地提前闭合 <svg>，把后面的图元甩出去。改用 "
                 "<tspan font-weight=\"600\"> 之类的 SVG 原生写法"
                 % (n, where, "/".join(sorted(set(bad)))))
print("   —— 完\n")

print("6. 本地链接（含目录与空壳检查）")
LINKED_PAGES = [(n, p, s) for n, p, s, dp, d in CHS + APX] + \
               [(os.path.basename(f), f, rd(f)) for f in TOP_PAGES]
for n, p, s in LINKED_PAGES:
    base = os.path.dirname(p) or "."     # href 相对于页面自身所在目录
    for href in sorted(set(re.findall(r'href="([^"]+)"', s))):
        if href.startswith("http") or href.startswith("#") or "'" in href or "+" in href:
            continue                      # 外链、页内锚点、JS 拼出来的模板串
        if "read.html?" in href:
            qs = urllib.parse.parse_qs(href.split("?", 1)[1].replace("&amp;", "&"))
            src = qs.get("src", [""])[0]
            t = os.path.join(ROOT, src)   # src 一律相对项目根
            if not os.path.exists(t):
                fail("%s 阅读器指向不存在的文件：%s" % (n, src))
            elif os.path.isdir(t):
                fail("%s 阅读器指向的是目录，不是文件：%s" % (n, src))
            else:
                why = shell_reason(t) if src.endswith((".md", ".mdx")) else None
                if why:
                    fail("%s 链到空壳页（%s）：%s" % (n, why, src))
            continue
        bare = href.split("#")[0].split("?")[0]
        if not bare:
            continue
        t = os.path.normpath(os.path.join(base, bare))
        if not os.path.exists(t):
            fail("%s 链接失效：%s" % (n, href))
            continue
        if os.path.isdir(t):
            fail("%s 链到目录而非页面（点开只会看到文件列表或 403）：%s" % (n, href))
        if bare.endswith((".md", ".mdx")):
            fail("%s 裸 .md 链接（会触发下载，应走 read.html）：%s" % (n, href))
print("   —— 完\n")

# ── 7. 组件（强化：查挂载闭环与出处可解析，不只查注释关键词） ─────────────
print("7. 组件（PLAN §8.2）")
WFILES = sorted(glob.glob(os.path.join("app", "widgets", "w*.js")))
mounts, loads = {}, {}
for n, p, s, dp, d in CHS + APX:
    for w in re.findall(r'data-widget="(W\d+)"', s):
        mounts.setdefault(w.upper(), []).append(n)
    for src in re.findall(r'<script src="\.\./app/widgets/(w[\w-]+)\.js"', s):
        loads.setdefault(src.lower(), []).append(n)

for w in WFILES:
    s = rd(w)
    name = os.path.basename(w)
    stem = name[:-3]                                  # w1
    wid = stem.upper().split("-")[0]                  # W1
    head = s[:s.find("function init")] if "function init" in s else ""

    # (a) 入口函数名必须和文件名对上，否则 tutorial.js 调不到
    if "function init%s(" % wid not in s.replace(" ", "").replace("function init", "function init"):
        if not re.search(r"function\s+init%s\s*\(" % wid, s):
            fail("%s 没有 function init%s（tutorial.js 按文件名推函数名，对不上就挂不上）"
                 % (name, wid))
    # (b) 出处必须可解析：要么是磁盘上真实存在的资料路径，要么指向真有 [源] 的章节
    paths = re.findall(r"((?:books|papers)/[\w\-./]+\.(?:md|mdx|pdf))", head)
    chrefs = re.findall(r"第\s*(\d+)\s*章", head)
    if paths:
        for q in paths:
            if not os.path.isfile(os.path.join(ROOT, q)):
                fail("%s 注释里的出处路径不存在：%s" % (name, q))
    elif chrefs:
        for c in chrefs:
            c2 = c.zfill(2)
            hit = [x for x in CHS if x[0] == c2]
            if not hit:
                fail("%s 注释说「见第 %s 章」，但没有这一章" % (name, c))
            elif "mk-src" not in hit[0][2] and 'class="fn"' not in hit[0][2]:
                fail("%s 把出处推给第 %s 章，而那一章本身没有任何 [源] 或角标出处" % (name, c))
    elif stem != "w0-demo":
        fail("%s 顶部注释没有可解析的出处（既无资料路径也无章节指向）" % name)
    # (c) 契约：纯客户端、有默认值
    if re.search(r"\bfetch\(|XMLHttpRequest", s):
        fail("%s 有网络请求（契约要求纯客户端）" % name)
    if 'value="' not in s:
        fail("%s 可能没有默认值（契约要求打开即可用）" % name)
    # (d) 组件画的图也不许写死颜色
    hard = re.findall(r'(?:fill|stroke)="#[0-9a-fA-F]{3,8}"', s)
    if hard:
        fail("%s 有硬编码颜色 %d 处（暗色主题下会糊）" % (name, len(hard)))
    # (e) 挂载闭环：有文件就该有人用（w0-demo 是样板，不要求）
    if stem != "w0-demo" and wid not in mounts:
        warn("%s 存在但没有任何章节 data-widget=\"%s\"" % (name, wid))

for wid, chs in sorted(mounts.items()):
    stem = wid.lower()
    if not os.path.isfile(os.path.join("app", "widgets", stem + ".js")):
        fail("Ch%s 挂了 %s，但 app/widgets/%s.js 不存在（读者只会看到占位提示）"
             % ("/".join(chs), wid, stem))
    elif stem not in loads:
        fail("Ch%s 有 %s 的挂载点，却没有 <script src=\"../app/widgets/%s.js\">"
             % ("/".join(chs), wid, stem))
print("   组件 %d 个，挂载点 %d 处" % (len(WFILES), len(mounts)))
print("   —— 完\n")

# ── 8. 顶层页面（新增：以前完全没扫，E.data.js 那条 404 就是这么漏的） ────
print("8. 顶层页面")
MD_LEAK = re.compile(r"\*\*[^*<>\n]{1,40}\*\*")
for f in TOP_PAGES:
    s = rd(f)
    if "<title>" not in s:
        fail("%s 缺 <title>" % f)
    # Markdown 语法泄漏到 HTML 正文：** ** 不会渲染成粗体，读者看到的就是星号
    body = re.sub(r"<(pre|code|script|style)\b.*?</\1>", "", s, flags=re.S)
    for m in MD_LEAK.findall(body):
        fail("%s 正文有未渲染的 Markdown 粗体：%s" % (f, m))
    for m in re.findall(r"^\s{0,3}(#{1,4})\s+\S", body, flags=re.M):
        fail("%s 正文有未渲染的 Markdown 标题（%s）" % (f, m))
    hard = re.findall(r'(?:fill|stroke)="#[0-9a-fA-F]{3,8}"', s)
    if hard:
        fail("%s 有硬编码颜色 %d 处" % (f, len(hard)))
    for svg in re.findall(r"<svg\b[^>]*>", s):
        if "aria-label" not in svg and "aria-hidden" not in svg:
            warn("%s 有 svg 既无 aria-label 也无 aria-hidden" % f)
    # 聚合页必须按单一真相源取内容，不许自己抄一份
    if f in ("figures.html", "review.html", "english.html"):
        if "DOMParser" not in s and "aggregate.js" not in s and "IE.loadAll" not in s:
            fail("%s 没有走 fetch+DOMParser / IE.loadAll，可能复制了章节内容（PLAN §10.5）" % f)
for f in sorted(glob.glob("*.html")):
    if f not in TOP_PAGES:
        warn("顶层多出一个未纳入审计的页面：%s" % f)
print("   —— 完\n")

# ── 9. app/ 注册表三方对账（新增：toc.js / data.js / 磁盘） ───────────────
print("9. app/ 注册表一致性")
toc = rd(os.path.join("app", "toc.js"))
datajs = rd(os.path.join("app", "data.js"))
entries = re.findall(
    r'\{\s*n:\s*"([^"]+)",\s*phase:\s*"([^"]+)",\s*title:\s*"([^"]+)",\s*'
    r'file:\s*(null|"[^"]*"),\s*status:\s*"([^"]+)"', toc)
if not entries:
    fail("toc.js 的 chapters 解析不出来（格式变了？第 9 项检查已失效，先修检查）")
reg = {}
for n, phase, title, file, status in entries:
    reg[n] = dict(phase=phase, title=title,
                  file=None if file == "null" else file.strip('"'), status=status)
    if status == "built":
        if not file or file == "null":
            fail("toc.js 第 %s 章标了 built 但 file 是 null" % n)
        elif not os.path.isfile(os.path.join("ch", file.strip('"'))):
            fail("toc.js 第 %s 章标了 built，但 ch/%s 不存在" % (n, file.strip('"')))
    elif status == "planned" and file != "null" and os.path.isfile(
            os.path.join("ch", file.strip('"'))):
        fail("toc.js 第 %s 章文件已存在却仍是 planned（首页会把它灰掉）" % n)
# 磁盘上有页面却没登记
for p in sorted(glob.glob(os.path.join("ch", "*.html"))):
    b = os.path.basename(p)
    if b not in {v["file"] for v in reg.values() if v["file"]}:
        fail("ch/%s 没在 toc.js 登记（导航到不了）" % b)
# data.js 的 loadAll 会按 status 注入 ch/<n>.data.js —— 附录没有数据文件就是 404
if "IE.loadAll" in datajs:
    filt = re.search(r"var built = toc\.filter\(function \(c\) \{ return ([^;]+); \}\)", datajs)
    cond = filt.group(1) if filt else ""
    for n, v in sorted(reg.items()):
        if v["status"] != "built":
            continue
        skipped = "px" in cond and v["phase"] == "px"
        if skipped:
            continue
        if not os.path.isfile(os.path.join("ch", n + ".data.js")):
            fail("data.js 的 loadAll 会去取 ch/%s.data.js，但该文件不存在"
                 "（打开 review.html / english.html 必报 404）" % n)
print("   登记 %d 条（%d built）" % (len(reg),
                                   sum(1 for v in reg.values() if v["status"] == "built")))
print("   —— 完\n")

# ── 10. ch/NN.data.js 深度校验（新增） ───────────────────────────────────
print("10. 复习数据深度校验")
KINDS = {"def", "explain", "collocation"}
seen_en = {}


def arr(d, key):
    """取出 concepts / english 数组的文本。"""
    m = re.search(r"\n  %s: \[(.*?)\n  \],?" % key, d, flags=re.S)
    return m.group(1) if m else ""


def items(txt):
    """数组里的条目：以 4 空格缩进的 { 开头。

    早先这里用的是 `\\{ en: "..."(.*?)\\n\\s*\\}`，**那个写法是错的**：
    条目的收尾 `},` 跟在内容同一行，`\\n\\s*\\}` 只能匹配到数组末尾，
    于是整章 8–10 张概念卡被当成一条，查重和「既无 fig 也无 sec」都形同虚设。
    """
    return [x for x in re.split(r"\n    (?=\{)", txt) if x.strip().startswith("{")]

for n, p, s, dp, d in CHS:
    if d is None:
        continue
    m = re.search(r'ch:\s*"([^"]+)"', d)
    if not m:
        fail("Ch%s 的 data.js 缺 ch 字段（addChapterData 会直接拒收）" % n)
    elif m.group(1) != n:
        fail("Ch%s 的 data.js 里 ch 写成了 \"%s\"" % (n, m.group(1)))
    # sec 必须对上正文里真实存在的段 id，否则概念卡的「回到正文」跳不过去
    secs = set(re.findall(r'<section class="(s-[\w-]+)" id="', s))
    for x in sorted(set(re.findall(r'sec: "([^"]+)"', d))):
        if x not in secs:
            fail("Ch%s 的 data.js 指向不存在的段 %s（概念卡锚点会失效）" % (n, x))
    # 概念卡至少要有 fig 或 sec 之一（IE.lint 的规则，这里静态也查一遍）
    cs = items(arr(d, "concepts"))
    if len(cs) != len(re.findall(r"\{ en:", d)):
        warn("Ch%s 概念卡解析出 %d 条，与 `{ en:` 计数 %d 不符（格式不统一？）"
             % (n, len(cs), len(re.findall(r"\{ en:", d))))
    for c in cs:
        m2 = re.match(r'\{\s*en:\s*"([^"]+)"', c.strip())
        if not m2:
            fail("Ch%s 有概念卡没有 en 字段：%s" % (n, c.strip()[:40]))
            continue
        en = m2.group(1)
        if "fig:" not in c and "sec:" not in c:
            fail("Ch%s · %s 既无 fig 也无 sec（复习页点不进正文）" % (n, en))
        if not re.search(r'zh:\s*"[^"]+"', c):
            fail("Ch%s · %s 缺 zh" % (n, en))
        if not re.search(r'why:\s*"[^"]+"', c):
            fail("Ch%s · %s 缺 why（PLAN §10.5：概念卡要答「为什么重要」）" % (n, en))
        seen_en.setdefault(en.strip().lower(), []).append(n)
    # 英译三种 kind 必须齐，且 kind 取值合法
    ks = set(re.findall(r'kind: "([^"]+)"', d))
    if ks - KINDS:
        fail("Ch%s 的 data.js 有非法 kind：%s" % (n, sorted(ks - KINDS)))
    for k in sorted(KINDS - ks):
        fail("Ch%s 的 data.js 缺 kind=%s 的题" % (n, k))
    for i, e in enumerate(items(arr(d, "english"))):
        if "keys:" not in e:
            fail("Ch%s 的第 %d 道英译缺 keys（english.js 的评分 70%% 靠它）" % (n, i + 1))
        if not re.search(r'zh:\s*"[^"]+"', e) or not re.search(r'en:\s*"[^"]+"', e):
            fail("Ch%s 的第 %d 道英译缺 zh 或 en" % (n, i + 1))
        if "kind:" not in e:
            fail("Ch%s 的第 %d 道英译缺 kind" % (n, i + 1))
        for k in re.findall(r'keys:\s*\[([^\]]*)\]', e):
            for kw in re.findall(r'"([^"]*)"', k):
                en = (re.search(r'en:\s*"([^"]+)"', e) or [None, ""])[1]
                if kw and kw.lower() not in en.lower():
                    fail("Ch%s 第 %d 道英译的关键表达「%s」不在参考答案里"
                         "（这道题永远拿不到那部分分）" % (n, i + 1, kw))
for en, chs in sorted(seen_en.items()):
    if len(chs) > 1:
        warn("概念「%s」在 %s 章重复出现（复习页会出现两张同名卡）"
             % (en, "/".join(chs)))
print("   概念卡去重后 %d 个" % len(seen_en))
print("   —— 完\n")

print("=" * 60)
print("FAIL %d 项，warn %d 项" % (len(fails), len(warns)))
if not fails:
    print("静态检查全部通过。")
print(r"""
还有一项静态查不出来：图内文字是否被 viewBox 裁掉。
下面这段查**四条边**（左/上/右/下）——只查右和下会漏掉左侧裁切。
起服务后打开任一章，在浏览器控制台跑：

(async()=>{const u=['00-what-is-inference-engineering','01-decode-loop','02-roofline',
'03-memory','04-latency-metrics','05-gpu-model','06-kernels','07-attention','08-quantization',
'09-batching','10-kv-cache','11-speculative','12-parallelism','13-serving','14-modalities'];
const bust=Date.now();const bad=[],lap=[],cut=[];
const SEG=el=>{const t=el.tagName.toLowerCase(),o=[];
if(t==='line')o.push([+el.getAttribute('x1'),+el.getAttribute('y1'),+el.getAttribute('x2'),+el.getAttribute('y2')]);
else if(t==='path'){const d=el.getAttribute('d')||'';if(/[QCAST]/i.test(d))return null;
const P2=[...d.matchAll(/[ML]\s*(-?[\d.]+)[ ,]+(-?[\d.]+)/gi)].map(m=>[+m[1],+m[2]]);
for(let i=0;i<P2.length-1;i++)o.push([P2[i][0],P2[i][1],P2[i+1][0],P2[i+1][1]]);}return o;};
const XS=(s2,r)=>{const[x1,y1,x2,y2]=s2;for(let i=0;i<=120;i++){const x=x1+(x2-x1)*i/120,y=y1+(y2-y1)*i/120;
if(x>r.x0&&x<r.x1&&y>r.y0&&y<r.y1)return true;}return false;};
for(const x of u){const h=await(await fetch('/tutorial/ch/'+x+'.html?v='+bust,{cache:'reload'})).text();
const doc=new DOMParser().parseFromString(h,'text/html');
const host=document.createElement('div');host.style.cssText='position:absolute;left:-9999px;width:900px';
doc.querySelectorAll('figure.fig').forEach(f=>host.appendChild(f.cloneNode(true)));
document.body.appendChild(host);
host.querySelectorAll('svg').forEach(svg=>{const v=(svg.getAttribute('viewBox')||'').split(/[\s,]+/).map(Number);
if(v.length!==4)return;const[vx,vy,vw,vh]=v;
svg.querySelectorAll('text,rect,line').forEach(t=>{if(t.getAttribute('transform'))return;
let b;try{b=t.getBBox()}catch(e){return}if(!b.width&&!b.height)return;
const o={right:b.x+b.width-(vx+vw),bottom:b.y+b.height-(vy+vh),left:vx-b.x,top:vy-b.y};
const w=Math.max(o.right,o.bottom,o.left,o.top);
if(w>.5)bad.push({fig:svg.closest('figure')?.id,edge:Object.keys(o).find(k=>o[k]===w),
over:Math.round(w*10)/10,txt:(t.textContent||'').slice(0,20)})});
const B=[...svg.querySelectorAll('text')].filter(t=>!t.getAttribute('transform')&&(t.textContent||'').trim())
.map(t=>{let b;try{b=t.getBBox()}catch(e){return null}return b&&b.width?{b,t:t.textContent.trim()}:null}).filter(Boolean);
for(let i=0;i<B.length;i++)for(let j=i+1;j<B.length;j++){const A=B[i].b,C=B[j].b;
const ox=Math.min(A.x+A.width,C.x+C.width)-Math.max(A.x,C.x);
const oy=Math.min(A.y+A.height,C.y+C.height)-Math.max(A.y,C.y);
if(ox>1.5&&oy>1.5)lap.push({fig:svg.closest('figure')?.id,
frac:+((ox*oy)/Math.min(A.width*A.height,C.width*C.height)).toFixed(2),
a:B[i].t.slice(0,16),b:B[j].t.slice(0,16)})}
const LN=[...svg.querySelectorAll('line,path')].filter(e=>!e.getAttribute('transform'));
B.forEach(o=>{const b=o.b,r={x0:b.x+2,x1:b.x+b.width-2,y0:b.y+b.height*0.22,y1:b.y+b.height*0.78};
if(r.x1<=r.x0||r.y1<=r.y0)return;
for(const ln of LN){const ss=SEG(ln);if(!ss)continue;
if(ss.some(sg=>XS(sg,r))){cut.push({fig:svg.closest('figure')?.id,txt:o.t.slice(0,20),
line:ln.tagName,stroke:(ln.getAttribute('stroke')||'').slice(0,20)});break;}}});});host.remove()}
lap.sort((p,q)=>q.frac-p.frac);
console.table(bad);console.log('被裁 '+bad.length+' 处');
console.table(lap);console.log('文字互相重叠 '+lap.length+' 处');
console.table(cut);console.log('文字被线穿过 '+cut.length+' 处（需人判断）')})()

注意必须带 ?v= 缓存破坏参数，否则读到的是改之前的旧文件。

**第三张表是「文字被线/折线穿过」**，第 6 轮补的——第 5 轮只查了文字之间，
查不到文字被坐标轴、折线或虚线划过。fig-13-2 和 fig-04-2 就是这么被改出来的。
**这一项要人判断，不是硬性失败**：图注本来就常常贴着它标注的那条线，
bbox 擦到线不等于字被划花。扫出来之后逐条看一眼，真被划花的才动。
（它只处理直线段；贝塞尔曲线跳过了，所以仍有漏网。）

**第二张表是「两段文字互相重叠」**（bbox 相交），第 5 轮补的。
这一项从第一版起就写着「查不出来、得靠眼睛」——真写出来之后一次扫到 **17 处**，
其中 **3 处是当轮自己新写进去的**。靠眼睛是不行的。
`frac` 是重叠面积占较小那块的比例：**0.4 以上必修**（基本是整行压整行），
0.1 上下是行距留白相碰、字形没碰，但也建议顺手挪开——
**一条每次都报「若干条良性」的检查，迟早会被当成噪声忽略。**

第 8–10 项补上了顶层页面、`app/` 注册表和复习数据，但仍有两处静态查不到：
组件**算出来的数对不对**（只验了出处可解析与挂载闭环，没验数值），
以及 `english.js` 的评分是否合理。这两样要在浏览器里跑，见 TODO 的 T-REV-3。""")
sys.exit(1 if fails else 0)
