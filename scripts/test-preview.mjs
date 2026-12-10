// 预览面板回归测试：覆盖用户曾逐一挑出的全部历史问题。
// DOM 层用 linkedom（Obsidian 的 CSP/沙箱与布局引擎无法在 CI 复现，
// 但结构转换、文本替换与决策逻辑都可以在标准 DOM 上断言）。
import assert from "node:assert/strict";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { parseHTML } from "linkedom";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const esbuild = (await import("esbuild")).default;
await esbuild.build({
  entryPoints: [path.join(root, "src", "preview-test-exports.ts")],
  bundle: true,
  format: "cjs",
  platform: "node",
  outfile: path.join(root, "test-artifacts", "preview-exports.cjs"),
  external: ["obsidian"],
  logLevel: "silent"
});

const require = createRequire(import.meta.url);
const Module = await import("node:module");
const ModuleClass = Module.default;
const obsidianStub = {
  ItemView: class {},
  Menu: class {
    addItem() { return this; }
    showAtMouseEvent() {}
  },
  Notice: class {},
  TFile: class {},
  setIcon() {}
};
const originalLoad = ModuleClass._load;
ModuleClass._load = function (request, ...rest) {
  if (request === "obsidian") return obsidianStub;
  return originalLoad.call(this, request, ...rest);
};
const lib = require(path.join(root, "test-artifacts", "preview-exports.cjs"));
ModuleClass._load = originalLoad;

let failures = 0;
function check(name, fn) {
  try {
    fn();
    console.log("✓", name);
  } catch (error) {
    failures++;
    console.log("✗", name, "\n  ", error.message);
  }
}

// ── 测试文档（模拟 pandoc 管线的典型输出）──
const sample = [
  '<p>断裂控制氦气成藏（<span class="citation" data-cites="Cao2025">（Cao Q 等, 2022）</span>）。',
  '关键层位断距按下盘与上盘对应层位深度差计算：</p>',
  '<p><math display="block"><semantics><mi>D</mi></semantics></math><span class="mew-eq-anchor" data-eqid="fault-throw">式 1</span></p>',
  '<p>上覆地层被多条次级断裂分割（@fig:3-2-e）；剖面对比见（@tbl:3-1）。</p>',
  '<figure id="fig:3-2-e"><img\r\nsrc="fig3-2e.png" alt="椒东断裂北段" /><figcaption aria-hidden="true">椒东断裂北段地震解释剖面</figcaption></figure>',
  '<p>Fig. <span class="mew-xref" data-kind="fig" data-id="3-2-e">6</span> Seismic interpretation</p>',
  '<table><caption></caption><thead><tr><th>因子</th><th>权重</th><th>主要赋分依据很长很长很长很长很长很长很长很长很长很长很长很长</th></tr></thead><tbody><tr><td>断裂—火成岩响应</td><td>0.40</td><td>目标层段顶部泥岩连续</td></tr></tbody></table>',
  '<div data-custom-style="Table Caption EN"><p>Table 1 MEXWRREF0END Factors</p></div>',
  '<p><img\r\nsrc="big.png" alt="大图" /></p>',
  '<p>注：数据来自项目气体组分与稀有气体分析记录。WZ13-5-1 的 CO<sub>2</sub> 为无空气摩尔百分数。</p>',
  '<p>储层气样的成分、氦同位素与配对比值（@tbl:5-2）。</p>',
  '<p>单元名称列不应该竖排 LS35-7-1d</p>'
].join("\n");

const { document } = parseHTML(
  "<!DOCTYPE html><html><head></head><body>" + sample + "</body></html>"
);
let html = document.body.innerHTML;

// ── 历史问题回归 ──

check("① 换行 img 标签可被内联正则命中（图片裂图回归）", () => {
  const pattern = /(<img\b[^>]*?src=")([^"]+)(")/gi;
  const hits = [...html.matchAll(pattern)];
  assert.ok(hits.length >= 2, "应匹配 <img 换行 src= 与 <img src= 两种形态，实际命中 " + hits.length);
});

check("② 表注按小字号渲染（表注字号回归）", () => {
  const styled = lib.applyTableNoteStyle(html);
  assert.ok(styled.includes('class="mew-table-note"'), "注：段落应加 mew-table-note");
  const css = lib.buildPreviewCss({});
  assert.ok(css.includes("mew-table-note{font-size:"), "样式表应有表注字号");
});

check("③ 英文条目 等→et al.（引用语言回归）", () => {
  const fixed = lib.applyCitationLanguageFix(
    '<span class="citation" data-cites="Marfurt1998">（Marfurt K 等, 1998）</span>' +
    '<span class="citation" data-cites="Cao2022">（Cao Q 等, 2022）</span>' +
    '<span class="citation" data-cites="Tao2024">（陶士振 等, 2024）</span>'
  );
  assert.ok(fixed.includes("Marfurt K et al., 1998"), "拉丁条目应改为 et al.");
  assert.ok(fixed.includes("Cao Q et al., 2022"), "拼音作者条目应改为 et al.（占比判定会误判为中文）");
  assert.ok(fixed.includes("陶士振 等, 2024"), "中文条目保持 等");
});

check("④ 裸形式引用（@tbl:5-2）被占位符化（空括号回归）", () => {
  const targets = [];
  const text = lib.replaceCrossReferences("形成区别（@tbl:5-2）。", targets);
  assert.ok(!text.includes("@tbl:5-2"), "裸引用应替换为占位符");
  assert.equal(targets.length, 1);
  assert.equal(targets[0].kind, "tbl");
  assert.equal(targets[0].id, "5-2");
});

check("⑤ kind/id 分离（编号空白回归）", () => {
  const targets = [];
  lib.replaceCrossReferences("计算（@eq:fault-throw）：", targets);
  assert.equal(targets[0].kind, "eq");
  assert.equal(targets[0].id, "fault-throw");
  const numbers = lib.countLabelNumbers("$$\nD = Z_d - Z_u\n$$\n{#eq:fault-throw}\n");
  assert.equal(numbers.eq.get("fault-throw"), 1);
});

check("⑥ EN 表题合并后 caption 结构完整（表题散落回归）", () => {
  let doc = "<table><caption></caption><tr><td>x</td></tr></table>" +
    '<div data-custom-style="Table Caption EN"><p>Table 1 Factors</p></div>';
  const collected = lib.collectEnTableCaptions(doc);
  const withEn = lib.applyTableCaptions(collected.html, { tbl: new Map([["t1", 1]]) }, { tbl: "表" }, collected.captions);
  const open = (withEn.match(/<caption\b/g) || []).length;
  const close = (withEn.match(/<\/caption>/g) || []).length;
  assert.equal(open, 1, "caption 开标签应恰为 1，实际 " + open);
  assert.equal(close, 1, "caption 闭标签应恰为 1，实际 " + close);
  assert.ok(withEn.includes("Table 1 Factors"), "EN 应在 caption 内");
  assert.ok(!/<caption[^>]*>[^<]*<caption/.test(withEn), "不应出现嵌套 caption");
});

check("⑦ eq-row flex 转换（公式编号位置回归）", () => {
  const rowed = lib.applyEqRowLayout(
    '<p><math display="block"><mi>D</mi></math><span class="mew-eq-anchor" data-eqid="fault-throw">式 1</span></p>'
  );
  assert.ok(rowed.includes('class="mew-eq-row" id="eq:fault-throw"'), "行应挂 eq 锚点 id");
  assert.ok(rowed.includes('class="mew-eq-no">式 1'), "编号应在行内");
});

check("⑧ 跳转高亮样式必须在预览 CSS 内（高亮失效回归）", () => {
  const css = lib.buildPreviewCss({});
  assert.ok(css.includes(".mew-flash{"), "flash 样式必须在预览内嵌 CSS（iframe 不加载插件全局样式）");
  assert.ok(css.includes(".mew-eq-row{display:flex"), "eq-row 布局必须在预览内嵌 CSS");
  assert.ok(css.includes(".mew-xref:hover"), "xref 悬停提示必须在预览内嵌 CSS");
});

check("⑨ 智能列宽（表 16/9 竖排回归）", () => {
  const { document } = parseHTML(
    "<!DOCTYPE html><html><head></head><body><table><tr><th>区带名称</th><th>主要赋分依据</th></tr>" +
    "<tr><td>丽水 A 洼东北部</td><td>主干断裂切入基底型火成岩响应；断裂外倾三段式；泥岩盖层品质好；断裂侧向接触泥岩盖层</td></tr>" +
    "<tr><td>椒江 A 洼中部</td><td>切入基底的裂谷期主干断裂发育</td></tr></table></body>"
  );
  lib.smartTableColumnsDoc(document);
  const cols = document.querySelectorAll("colgroup col");
  assert.equal(cols.length, 2);
  const w0 = parseFloat(cols[0].style.width);
  const w1 = parseFloat(cols[1].style.width);
  assert.ok(w1 > w0, "长文本列应分到比短名称列更大的宽度");
  assert.ok(w0 >= 8, "短列保底不低于防竖排宽度");
});

check("⑩ 预览文档残留引用兜底（sweep）", () => {
  const { document } = parseHTML(
    '<!DOCTYPE html><html><head></head><body><p>形成区别（@fig:basement-granite-response）。</p><figure id="fig:basement-granite-response"></figure></body></html>'
  );
  const maps = { fig: new Map([["basement-granite-response", 4]]), tbl: new Map(), eq: new Map() };
  lib.fixResidualCrossrefsDoc(document, maps, { fig: "图", tbl: "表", eq: "式" });
  assert.ok(document.body.textContent.includes("（图 4）。"), "残留裸引用应被兜底替换为编号");
});

check("⑪ DOM 层 et al. 修正（英文条目回归）", () => {
  const { document } = parseHTML(
    '<body><p><span class="citation">（Marfurt K 等, 1998; 陶士振 等, 2024）</span></p>' +
    '<div id="refs"><div class="csl-entry">Marfurt K J 等. Seismic attributes.</div>' +
    '<div class="csl-entry">陶士振 等. 氦气成藏.</div></div></body>'
  );
  lib.fixCitationLanguageDoc(document);
  const cite = document.querySelector("span.citation");
  assert.ok(cite.textContent.includes("Marfurt K et al."), "簇内拉丁条目应改为 et al.");
  assert.ok(cite.textContent.includes("陶士振 等"), "簇内中文条目保持 等");
  const entries = document.querySelectorAll(".csl-entry");
  assert.ok(entries[0].textContent.includes("et al."), "文献表拉丁条目应改为 et al.");
  assert.ok(entries[1].textContent.includes("等"), "文献表中文条目保持 等");
});

// ── 历史问题清单完 ──

check("⑫ 重排簇的锚点归一化（点郭刚跳钟锴回归）", () => {
  // GB/T 样式按引用编号重排簇内条目：源顺序 A;B，渲染顺序 B;A。
  // 每条锚点必须用自己 href 里的 key，绝不能按位置配 data-cites 的 key。
  const rendered =
    '<span class="citation" data-cites="ZhongKai2018 GuoGang2024">' +
    '(<a href="#ref-GuoGang2024" role="doc-biblioref">郭刚 et al., 2024</a>; ' +
    '<a href="#ref-ZhongKai2018" role="doc-biblioref">钟锴 et al., 2018</a>)</span>';
  const out = lib.annotateCitationAnchors(rendered);
  const anchors = [...out.matchAll(/<a href="#ref-([^"]+)" class="mew-cite-item" data-key="([^"]+)"/g)];
  assert.equal(anchors.length, 2, "两条锚点都应补齐 class 与 data-key");
  assert.equal(anchors[0][1], "GuoGang2024", "第一条（渲染为郭刚）href 应保持自身 key");
  assert.equal(anchors[0][2], "GuoGang2024", "第一条 data-key 必须是郭刚（渲染顺序无关源顺序）");
  assert.equal(anchors[1][2], "ZhongKai2018", "第二条 data-key 必须是钟锴");
  assert.ok(!out.includes("#ref:"), "旧版 #ref: 冒号 href 应绝迹（它指向不存在的 id，原生跳转变空白）");
});

check("⑬ 无锚点簇兜底拆分仍指向真实条目 id", () => {
  const rendered =
    '<span class="citation" data-cites="KeyA KeyB">(甲 et al., 2020; 乙 et al., 2021)</span>';
  const out = lib.annotateCitationAnchors(rendered);
  assert.ok(out.includes('href="#ref-KeyA"'), "兜底 href 应为 #ref-KeyA（横线，真实 id）");
  assert.ok(out.includes('href="#ref-KeyB"'), "兜底 href 应为 #ref-KeyB");
  assert.ok(!out.includes("#ref:"), "兜底也不应再产生 #ref: 冒号 href");
});

check("⑭ 引用无下划线仅蓝色（PDF 下划线回归）", () => {
  const css = lib.buildPreviewCss({});
  assert.ok(css.includes(".mew-page span.citation a,.mew-page a.mew-cite-item{color:#0000ff;text-decoration:none;}"),
    "引用锚点必须显式压掉浏览器默认下划线");
  assert.ok(!css.includes(".mew-page span.citation:hover{text-decoration:underline;}"),
    "引用簇悬停不应再出现下划线");
});

check("⑮ 打印分页几何（PDF 分割漂移回归）", () => {
  const css = lib.buildPreviewCss({});
  assert.ok(css.includes(".mew-page{width:210mm;min-height:0;height:297mm;"),
    "打印页高必须与 @page 精确相等（297mm），1123px 会逐页累积 0.5px 漂移");
  assert.ok(css.includes(".mew-page:last-of-type{page-break-after:auto;"),
    "末页必须取消 break-after，避免多出空白尾页");
});

check("⑯ 滚动同步比例映射（双向滚动回归）", () => {
  assert.equal(lib.mapScrollRatio(0, 1000, 500), 0, "顶部映到顶部");
  assert.equal(lib.mapScrollRatio(1000, 1000, 500), 500, "底部映到底部");
  assert.equal(lib.mapScrollRatio(500, 1000, 500), 250, "中点比例映射");
  assert.equal(lib.mapScrollRatio(500, 0, 500), 0, "源不可滚动时为 0（防除零）");
  assert.equal(lib.mapScrollRatio(500, 1000, 0), 0, "目标不可滚动时为 0（防除零）");
  assert.equal(lib.mapScrollRatio(2000, 1000, 500), 500, "超界夹取到底部");
  assert.equal(lib.mapScrollRatio(-5, 1000, 500), 0, "负值夹取到顶部");
});

check("⑰ 行距按 Word 单倍行高校准（页数 70≠81 回归）", () => {
  const css = lib.buildPreviewCss({});
  // Word「1.5 倍行距」实测 = 12pt × 1.3 × 1.5 = 23.4pt；浏览器需把倍数乘 1.3
  assert.ok(css.includes("line-height:1.95;"), "正文 1.5 倍行距应渲染为 line-height 1.95（×1.3 校准）");
  assert.ok(css.includes(".mew-page table{width:100%;max-width:100%;table-layout:auto;border-collapse:collapse;margin:8px auto 10px;font-size:10px;line-height:1.3;"),
    "表格 1 倍行距应渲染为 line-height 1.3");
  assert.ok(css.includes(".mew-page p{margin:0;"), "正文段前段后应与 Word 一致为 0");
});

console.log(failures === 0 ? "\n=== 全部通过 ===" : `\n=== ${failures} 项失败 ===`);
process.exit(failures === 0 ? 0 : 1);
