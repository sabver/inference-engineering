/* W0 · 组件契约样板（PLAN §8.2）
   这个组件不教任何知识，只用来验证挂载机制。写真组件时复制它的结构。

   契约：
     1. 文件放 app/widgets/<id 小写>.js，章节里用 <script src="../app/widgets/w1.js"></script> 引入
     2. 暴露全局 init<ID>(rootEl, opts)，由 tutorial.js 自动调用
     3. 章节里写 <div data-widget="W1"></div> 作为挂载点
     4. 所有计算公式写在文件顶部注释里并标明出处 —— 读者会质疑数字，agent 也要能复核
     5. 必须有合理默认值，打开就是可用状态，不许是空表单
     6. 纯客户端，无网络请求

   本样板的"公式"：out = a * b（没有出处，因为它不是真的知识）
*/
function initW0(root, opts) {
  opts = opts || {};
  var a = opts.a || 8, b = opts.b || 4;

  root.innerHTML =
    '<div class="w-head">组件契约样板</div>' +
    '<p class="w-sub">它只做乘法，用来确认挂载、默认值、联动都正常。真组件请照这个结构写。</p>' +
    '<div class="w-row"><label for="w0a">a</label>' +
      '<input type="range" id="w0a" min="1" max="64" step="1" value="' + a + '">' +
      '<span class="w-out" id="w0av"></span></div>' +
    '<div class="w-row"><label for="w0b">b</label>' +
      '<input type="range" id="w0b" min="1" max="64" step="1" value="' + b + '">' +
      '<span class="w-out" id="w0bv"></span></div>' +
    '<div class="w-row"><label>a × b</label><span class="w-out" id="w0out" style="flex:1;text-align:left"></span></div>';

  var ia = root.querySelector("#w0a"), ib = root.querySelector("#w0b");
  var oa = root.querySelector("#w0av"), ob = root.querySelector("#w0bv"), oo = root.querySelector("#w0out");

  function tick() {
    var x = +ia.value, y = +ib.value;
    oa.textContent = x; ob.textContent = y; oo.textContent = (x * y).toLocaleString();
  }
  ia.addEventListener("input", tick);
  ib.addEventListener("input", tick);
  tick();
}
