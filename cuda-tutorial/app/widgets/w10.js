/* W10 · 浮点位宽比特解剖与 Block Scaling 量化误差模拟器（Ch11）
   支持精确模拟 FP32 / FP16 / BF16 / FP8 E4M3FN / FP8 E5M2 / NVFP4 E2M1：
     - 严格区分编码语义：FP32/FP16/BF16/E5M2 有 Inf；FP8 E4M3FN 无 Inf（饱和 448 或 NaN）；NVFP4 E2M1 无 Inf/NaN（饱和 ±6.0）
     - 一键开关 Block Scaling（s = amax / fmt_max），亲眼看块缩放如何拯救 FP8 / NVFP4！ */
(function () {
  "use strict";

  var FORMATS = [
    { id: "fp32",  name: "FP32",       bits: 32, e: 8, m: 23, bias: 127, maxVal: 3.4028e38, hasInf: true,  hw: "全系 CUDA Core" },
    { id: "fp16",  name: "FP16",       bits: 16, e: 5, m: 10, bias: 15,  maxVal: 65504,     hasInf: true,  hw: "Volta+ TC (2×)" },
    { id: "bf16",  name: "BF16",       bits: 16, e: 8, m: 7,  bias: 127, maxVal: 3.3895e38, hasInf: true,  hw: "Ampere+ TC (2×)" },
    { id: "e4m3",  name: "FP8 E4M3FN", bits: 8,  e: 4, m: 3,  bias: 7,   maxVal: 448,       hasInf: false, hw: "Ada/Hopper (4×)" },
    { id: "e5m2",  name: "FP8 E5M2",   bits: 8,  e: 5, m: 2,  bias: 15,  maxVal: 57344,     hasInf: true,  hw: "Ada/Hopper (4×)" },
    { id: "fp4",   name: "NVFP4 E2M1", bits: 4,  e: 2, m: 1,  bias: 1,   maxVal: 6.0,       hasInf: false, hw: "Blackwell (8×)" }
  ];

  var SAMPLES = [
    { label: "3.14159 (常规权重)", val: 3.14159, blockMax: 6.0 },
    { label: "500.0 (超 E4M3 上限!)", val: 500.0, blockMax: 512.0 },
    { label: "70,000 (超 FP16 上限!)", val: 70000.0, blockMax: 75000.0 },
    { label: "0.0235 (小激活值)", val: 0.0235, blockMax: 0.1 }
  ];

  function quantize(val, fmt) {
    if (val === 0) return { q: 0, overflow: false, underflow: false };
    var sign = val < 0 ? -1 : 1;
    var av = Math.abs(val);
    if (av > fmt.maxVal) {
      return { q: fmt.hasInf ? (sign * Infinity) : (sign * fmt.maxVal), overflow: true, underflow: false };
    }
    if (fmt.id === "fp32") return { q: val, overflow: false, underflow: false };

    if (fmt.id === "fp4") {
      var grid = [0, 0.5, 1.0, 1.5, 2.0, 3.0, 4.0, 6.0];
      var best = 0, bestD = Infinity;
      for (var i = 0; i < grid.length; i++) {
        var d = Math.abs(av - grid[i]);
        if (d < bestD) { bestD = d; best = grid[i]; }
      }
      return { q: sign * best, overflow: false, underflow: best === 0 && av > 0 };
    }

    var minNormExp = 1 - fmt.bias;
    var minNorm = Math.pow(2, minNormExp);
    var subStep = minNorm / Math.pow(2, fmt.m);
    if (av < minNorm) {
      var qsub = Math.round(av / subStep) * subStep;
      return { q: sign * qsub, overflow: false, underflow: qsub === 0 };
    }
    var exp = Math.floor(Math.log2(av));
    var step = Math.pow(2, exp - fmt.m);
    var q = Math.round(av / step) * step;
    if (q > fmt.maxVal) q = fmt.maxVal;
    return { q: sign * q, overflow: false, underflow: false };
  }

  window.initW10 = function (root) {
    root.innerHTML =
      '<div class="w-head"><span class="w-tag">W10 · 比特解剖台</span>低精度浮点格式与 Block Scaling 量化误差模拟器</div>' +
      '<div class="w-sub">点选不同测试数值并切换「是否开启 Block Scaling」——10 秒看穿为什么 FP16 会在 70,000 溢出成 Inf、FP8 E4M3FN/NVFP4 无 Inf 会直接截断/NaN，以及块缩放如何拯救它们！</div>' +
      '<div class="w-row" style="flex-wrap:wrap;gap:.45rem" id="w10-samples"></div>' +
      '<div class="w-row" style="flex-wrap:wrap;gap:.65rem;margin-top:.35rem">' +
        '<label style="display:inline-flex;align-items:center;gap:.4rem;cursor:pointer;font-size:.86rem;font-weight:600;min-width:auto">' +
          '<input id="w10-scale" type="checkbox" style="width:1rem;height:1rem;accent-color:var(--accent)"> 开启 Block Scaling（先除以 s = block_max / fmt_max 再量化，算完乘回 s）' +
        '</label>' +
      '</div>' +
      '<div style="overflow-x:auto;margin-top:.55rem"><svg id="w10-svg" viewBox="0 0 680 256" style="display:block;width:100%;min-width:38rem;height:auto" role="img" aria-label="六种浮点格式的比特结构、最大范围以及对选定测试值的量化误差对比"></svg></div>' +
      '<p class="w-note" id="w10-note"></p>';

    var sBox = root.querySelector("#w10-samples");
    SAMPLES.forEach(function (sp, i) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "mp-btn" + (i === 1 ? " on" : "");
      b.setAttribute("data-si", String(i));
      b.textContent = sp.label;
      sBox.appendChild(b);
    });

    var curSi = 1;
    var elScale = root.querySelector("#w10-scale");

    function render() {
      var sp = SAMPLES[curSi];
      var useScale = elScale.checked;
      var p = [];

      p.push('<text x="14" y="18" font-size="11.5" font-weight="600" fill="var(--fig-ink)">测试输入 x = ' + sp.val + '（块最大 amax = ' + sp.blockMax + (useScale ? ' · 已开 Block Scale）' : ' · 无缩放裸存）') + '</text>');
      p.push('<text x="14" y="34" font-size="10.5" fill="var(--fig-muted)">色块：蓝 = 符号位 S(1b) · 橙 = 指数位 E（管范围） · 绿 = 尾数位 M（管精度）</text>');

      FORMATS.forEach(function (f, idx) {
        var y = 46 + idx * 34;
        var qVal, overflow, underflow;
        if (useScale && f.id !== "fp32" && f.id !== "bf16") {
          var scale = sp.blockMax / f.maxVal;
          var resS = quantize(sp.val / scale, f);
          qVal = resS.q * scale;
          overflow = resS.overflow;
          underflow = resS.underflow;
        } else {
          var res = quantize(sp.val, f);
          qVal = res.q;
          overflow = res.overflow;
          underflow = res.underflow;
        }

        var relErr = overflow ? Infinity : (Math.abs(qVal - sp.val) / Math.max(1e-12, Math.abs(sp.val))) * 100.0;
        var statusTxt, statusCol;
        if (overflow) {
          if (f.hasInf) statusTxt = "OVERFLOW → Inf!";
          else if (f.id === "e4m3") statusTxt = "OVERFLOW → 饱和448/NaN(无Inf)";
          else statusTxt = "OVERFLOW → 饱和±6.0(无Inf)";
          statusCol = "var(--fig-bad)";
        } else if (underflow) {
          statusTxt = "UNDERFLOW → 0!";
          statusCol = "var(--fig-bad)";
        } else {
          var qStr = Math.abs(qVal) >= 1000 ? qVal.toFixed(1) : (Math.abs(qVal) < 0.1 ? qVal.toFixed(5) : qVal.toFixed(3));
          statusTxt = "≈ " + qStr + "（误差 " + relErr.toFixed(2) + "%）";
          statusCol = relErr < 1.0 ? "var(--fig-good)" : (relErr < 8.0 ? "var(--fig-warn)" : "var(--fig-bad)");
        }

        p.push('<text x="14" y="' + (y + 18) + '" font-size="11" font-weight="600" fill="var(--fig-ink)">' + f.name + '</text>');

        var bx0 = 112, bw = 7.2;
        var wS = 1 * bw, wE = f.e * bw, wM = f.m * bw;
        p.push('<rect x="' + bx0 + '" y="' + (y + 4) + '" width="' + wS.toFixed(1) + '" height="20" rx="2" fill="var(--fig-c)" fill-opacity="0.65"/>');
        p.push('<rect x="' + (bx0 + wS + 2).toFixed(1) + '" y="' + (y + 4) + '" width="' + wE.toFixed(1) + '" height="20" rx="2" fill="var(--fig-warn)" fill-opacity="0.58"/>');
        p.push('<rect x="' + (bx0 + wS + wE + 4).toFixed(1) + '" y="' + (y + 4) + '" width="' + wM.toFixed(1) + '" height="20" rx="2" fill="var(--fig-good)" fill-opacity="0.48"/>');
        p.push('<text x="' + (bx0 + wS + wE + wM + 8).toFixed(1) + '" y="' + (y + 18) + '" font-size="10.5" fill="var(--fig-muted)">E' + f.e + 'M' + f.m + '</text>');

        p.push('<text x="410" y="' + (y + 18) + '" font-size="10.5" font-weight="600" fill="' + statusCol + '">' + statusTxt + '</text>');
      });

      root.querySelector("#w10-svg").innerHTML = p.join("");

      if (!useScale && sp.val === 500.0) {
        root.querySelector("#w10-note").textContent = "未开 Block Scaling 时，x = 500.0 超出 FP8 E4M3FN（上限 448，无 Inf，硬件按模式截断至 448 或产出 NaN）与 NVFP4（上限 6.0，直接截断到 ±6.0）！勾选上方「开启 Block Scaling」，立刻看它们如何起死回生！";
      } else if (!useScale && sp.val === 70000.0) {
        root.querySelector("#w10-note").textContent = "这就是大模型训练从 FP16 全面转向 BF16 的铁证：70,000 把 FP16 / FP8 E5M2 打成 Inf、把 E4M3FN / NVFP4 打爆截断，唯独 BF16（与 FP32 同款 8 位指数）稳稳接住！";
      } else if (useScale) {
        root.querySelector("#w10-note").textContent = "开启 Block Scaling 后：每个 1×128 块（FP8）或 1×16 微块 + 全局 FP32 级（NVFP4）先把数据缩进安全区间再量化，乘加后再把 Scale 乘回 FP32 累加器——彻底消灭溢出的同时压低相对误差！";
      } else {
        root.querySelector("#w10-note").textContent = "对比 3.14159 或 0.0235 可以看到尾数位数 M 对相对误差的直接控制：每少 1 位尾数，量化步长翻倍（E4M3 步长 ~12.5%、E5M2 ~25%、NVFP4 裸存粗糙度最高但靠 1×16 微块 Scale 补齐！）。";
      }
    }

    sBox.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-si]");
      if (!b) return;
      sBox.querySelectorAll("button").forEach(function (x) { x.classList.remove("on"); });
      b.classList.add("on");
      curSi = parseInt(b.getAttribute("data-si"), 10);
      render();
    });
    elScale.addEventListener("change", render);
    render();
  };
})();
