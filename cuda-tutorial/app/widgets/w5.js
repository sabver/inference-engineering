/* W5 · Online Softmax 递推与 HBM 访存节流模拟器（Ch05）
   两部分互动：
     1) 4 元素步进验证：对比 Naive exp(x)（大数 [90..92] 上溢 NaN、极负数 [-110..-108] 下溢 0/0 NaN）vs Safe 3-Pass vs Online (m, d)
     2) 行宽 C 滑块：计算 256 行 × C 列 FP32 时，Safe 3-Pass (4x) vs Online 2-Pass (3x) vs 片上 1-Pass (2x) 的真实 HBM 搬运量 (MB)
   出处：Milakov & Gimelshein (2018) Online Normalizer Calculation for Softmax */
(function () {
  "use strict";

  window.initW5 = function (root) {
    root.innerHTML =
      '<div class="w-head"><span class="w-tag">W5 · 互动模拟</span>Online Softmax 递推与访存节流探针</div>' +
      '<div class="w-sub">切换「大数上溢组」或「极负下溢组」看 Naive Softmax 怎么爆成 NaN，再逐步推进 Online 递推、拖动行宽算清能省多少显存搬运。</div>' +
      '<div class="w-row"><label for="w5-preset">输入 4 个数</label>' +
        '<select id="w5-preset">' +
          '<option value="std" selected>常规组：[2, 5, 1, 4]（最易手算核对）</option>' +
          '<option value="big">大数上溢组：[90, 92, 88, 91]（FP32 exp 上溢 Inf/Inf → NaN!）</option>' +
          '<option value="neg">极负下溢组：[-110, -108, -112, -109]（FP32 exp 下溢 0/0 → NaN!）</option>' +
        '</select></div>' +
      '<div class="w-row"><label for="w5-step">扫描进度</label>' +
        '<input id="w5-step" type="range" min="1" max="4" step="1" value="2">' +
        '<span class="w-out" id="w5-step-v">已扫 2 / 4</span></div>' +
      '<div class="w-row"><label for="w5-cols">矩阵行宽 C</label>' +
        '<input id="w5-cols" type="range" min="1024" max="131072" step="1024" value="65536">' +
        '<span class="w-out" id="w5-cols-v">C = 65,536</span></div>' +
      '<div class="w-stats" id="w5-stats"></div>' +
      '<div style="overflow-x:auto"><svg id="w5-svg" viewBox="0 0 680 166" style="display:block;width:100%;min-width:38rem;height:auto" role="img" aria-label="Online Softmax 逐元素状态与 HBM 搬运对比"></svg></div>' +
      '<p class="w-note" id="w5-note"></p>';

    var elP = root.querySelector("#w5-preset");
    var elS = root.querySelector("#w5-step");
    var elC = root.querySelector("#w5-cols");
    var PRESETS = {
      std: [2, 5, 1, 4],
      big: [90, 92, 88, 91],
      neg: [-110, -108, -112, -109]
    };

    function update() {
      var arr = PRESETS[elP.value];
      var step = parseInt(elS.value, 10);
      var C = parseInt(elC.value, 10);

      root.querySelector("#w5-step-v").textContent = "已扫 " + step + " / 4";
      root.querySelector("#w5-cols-v").textContent = "C = " + C.toLocaleString();

      /* FP32 exp 上溢阈值 ≈ 88.72，全行下溢归零阈值 ≈ -103.97（最小次正规数 1.4e-45） */
      var naiveOverflow = arr.some(function (x) { return x > 88.72; });
      var naiveUnderflow = arr.every(function (x) { return x < -104.0; });
      var naiveBad = naiveOverflow || naiveUnderflow;
      var trueM = Math.max.apply(null, arr);
      var trueD = arr.reduce(function (acc, x) { return acc + Math.exp(x - trueM); }, 0);

      /* Online 推进到 step */
      var m = -Infinity, d = 0, scale = 0, prevM = -Infinity;
      for (var i = 0; i < step; i++) {
        prevM = m;
        var nm = Math.max(m, arr[i]);
        scale = i === 0 ? 0 : Math.exp(m - nm);
        d = (i === 0 ? 0 : d * scale) + Math.exp(arr[i] - nm);
        m = nm;
      }

      /* 256 行 × C 列 FP32 的 HBM 搬运量 (MB) */
      var rowBytes = 256 * C * 4 / (1024 * 1024);
      var mb3 = rowBytes * 4;
      var mb2 = rowBytes * 3;
      var fitsSmem = C <= 8192;

      var naiveLabel = naiveOverflow ? "上溢 Inf/Inf → NaN!" : (naiveUnderflow ? "下溢 0/0 → NaN!" : "未溢出");
      root.querySelector("#w5-stats").innerHTML =
        '<div class="w-stat"><span>FP32 Naive 状态</span><b class="' + (naiveBad ? "bad" : "good") + '">' + naiveLabel + '</b></div>' +
        '<div class="w-stat"><span>Online 当前 (m, d)</span><b>(' + m + ', ' + d.toFixed(4) + ')</b></div>' +
        '<div class="w-stat"><span>Safe 3-Pass 搬运</span><b class="warn">' + mb3.toFixed(1) + ' MB (4×)</b></div>' +
        '<div class="w-stat"><span>Online 2-Pass 搬运</span><b class="good">' + mb2.toFixed(1) + ' MB (省 ' + (mb3 - mb2).toFixed(1) + ' MB)</b></div>';

      var svg = '<text x="14" y="18" font-size="11.5" fill="var(--fig-muted)">4 元素单趟扫描轨迹（绝不回头读左侧已扫元素）</text>';
      for (var k = 0; k < 4; k++) {
        var x = 16 + k * 84, isCur = (k === step - 1), seen = k < step - 1;
        var col = isCur ? "var(--fig-good)" : seen ? "var(--fig-a)" : "var(--fig-line)";
        svg += '<rect x="' + x + '" y="30" width="72" height="46" rx="6" fill="' + col + '" fill-opacity="' + (isCur ? "0.32" : seen ? "0.16" : "0.1") + '" stroke="' + col + '" stroke-width="' + (isCur ? "1.8" : "1") + '"/>';
        svg += '<text x="' + (x + 36) + '" y="48" text-anchor="middle" font-size="10.5" fill="var(--fig-muted)">x[' + k + ']</text>';
        svg += '<text x="' + (x + 36) + '" y="68" text-anchor="middle" font-size="13" font-weight="600" fill="var(--fig-ink)">' + arr[k] + '</text>';
      }
      svg += '<rect x="364" y="26" width="302" height="104" rx="8" fill="var(--fig-surface)" stroke="var(--fig-a)" stroke-width="1.4"/>';
      svg += '<text x="378" y="48" font-size="11.5" font-weight="600" fill="var(--fig-a)">第 ' + step + ' 步递推公式代入：</text>';
      svg += '<text x="378" y="70" font-size="11" fill="var(--fig-ink)">m = max(' + (step === 1 ? '-∞' : prevM) + ', ' + arr[step - 1] + ') = ' + m + '</text>';
      svg += '<text x="378" y="92" font-size="11" fill="var(--fig-warn)">旧分母缩放 e^(m_old−m) = ' + (step === 1 ? '—' : scale.toFixed(4)) + '</text>';
      svg += '<text x="378" y="114" font-size="11" font-weight="600" fill="var(--fig-good)">当前 d = ' + d.toFixed(4) + (step === 4 ? '（= Safe ' + trueD.toFixed(4) + '!）' : '') + '</text>';

      svg += '<text x="16" y="106" font-size="11" fill="var(--fig-muted)">全行精确基准：m = ' + trueM + '，d = ' + trueD.toFixed(4) + '</text>';
      svg += '<text x="16" y="152" font-size="11" fill="' + (fitsSmem ? 'var(--fig-good)' : 'var(--fig-c)') + '">' +
        (fitsSmem
          ? '行宽 C = ' + C.toLocaleString() + ' 可整行驻留片上 SMEM/寄存器（仅 2× = ' + (rowBytes * 2).toFixed(1) + ' MB）！'
          : '行宽 C = ' + C.toLocaleString() + ' 超出片上 SRAM → 走 Online 2-Pass，直接省掉 1 整趟 HBM 读！') + '</text>';

      root.querySelector("#w5-svg").innerHTML = svg;
      root.querySelector("#w5-note").textContent = naiveOverflow
        ? "大数上溢组中 x=90, 92 直接爆掉 FP32 上限（e^88.72），Naive 版整行变 Inf/Inf = NaN；而 Online 版始终减去当前最大值，每一步指数都 ≤ e^0 = 1，绝对安全！"
        : naiveUnderflow
          ? "极负下溢组中所有元素都 < -104，FP32 下 expf(x) 全部下溢为 0.0f，Naive 版算 0/0 直接爆 NaN！减去最大值后最大项变成 e^0 = 1，彻底避免下溢！"
          : step === 4
            ? "4 个数扫描完毕：Online 递推的 d = " + d.toFixed(4) + " 与 3-Pass 精确值 " + trueD.toFixed(4) + " 误差为 0，且在 256×" + C.toLocaleString() + " 矩阵上少搬了 " + (mb3 - mb2).toFixed(1) + " MB 显存！"
            : "向右拖动扫描滑块到 4/4，观察即使碰到更大的数，也无需回头重读左侧已扫元素。";
    }

    elP.addEventListener("change", update);
    elS.addEventListener("input", update);
    elC.addEventListener("input", update);
    update();
  };
})();
