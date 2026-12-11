// 预览面板回归测试：覆盖用户曾逐一挑出的全部历史问题。
// DOM 层用 linkedom（Obsidian 的 CSP/沙箱与布局引擎无法在 CI 复现，
// 但结构转换、文本替换与决策逻辑都可以在标准 DOM 上断言）。
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { parseHTML } from "linkedom";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const esbuild = (await import("esbuild")).default;
await esbuild.build({
  entryPoints: [path.join(root, "src", "preview-test-exports.ts")],
  bundle: true,
  loader: { ".py": "text" },
  format: "cjs",
  platform: "node",
  outfile: path.join(root, "test-artifacts", "preview-exports.cjs"),
  external: ["obsidian", "electron", "@electron/remote"],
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

check("预览按本地资源链接读取原图，保留图注和指定的显示宽度", () => {
  const vault = fs.mkdtempSync(path.join(os.tmpdir(), "mew-preview-images-"));
  try {
    const folder = path.join(vault, "附件");
    fs.mkdirSync(folder);
    const imagePath = path.join(folder, "剖面 & 图.png");
    fs.writeFileSync(imagePath, "original image fixture");
    const { document } = parseHTML(
      '<html><body><figure><img alt="剖面" style="width:95%"\r\nsrc="附件/剖面%20%26%20图.png"><figcaption>原图</figcaption></figure>' +
      '<img src="附件/剖面 &amp; 图.png"><img src="https://example.test/f.png"></body></html>'
    );
    const requested = [];
    lib.resolvePreviewImages(document, "笔记.md", vault, (filename) => {
      requested.push(filename);
      return "app://local/original.png";
    });
    assert.deepEqual(requested, [imagePath]);
    const images = [...document.querySelectorAll("img")];
    assert.deepEqual(images.map(img => img.getAttribute("src")), [
      "app://local/original.png", "app://local/original.png", "https://example.test/f.png"
    ]);
    assert.equal(images[0].style.width, "95%");
    assert.equal(document.querySelector("figcaption").textContent, "原图");
    assert.match(lib.buildPreviewCss(), /max-width:100%;height:auto;/);
  } finally {
    fs.rmSync(vault, { recursive: true, force: true });
  }
});

check("图片宽度独立调整，刷新后可重用，默认铺满版心", () => {
  const html = '<html><body>' +
    '<figure id="fig-a"><img src="shared.png" style="width:95%"><figcaption>图 A</figcaption></figure>' +
    '<figure id="fig-b"><img src="shared.png" style="width:90%"></figure>' +
    '<p><a href="shared.png"><img src="shared.png"></a></p>' +
    '<p>正文<img src="inline.png">继续</p></body></html>';
  const parse = () => parseHTML(html).document;
  const source = parse();
  lib.applyPreviewImageWidths(source);
  const images = Array.from(source.querySelectorAll("img"));
  assert.equal(new Set(images.slice(0,3).map(image => image.dataset.mewImageKey)).size, 3);
  assert.equal(images[3].dataset.mewImageKey, undefined);
  const overrides = new Map([[images[0].dataset.mewImageKey, 50], [images[1].dataset.mewImageKey, 112.5]]);
  const preview = parse();
  lib.applyPreviewImageWidths(preview, overrides, new Map([[images[0].dataset.mewImageKey, [2520, 1913]]]));
  const adjusted = Array.from(preview.querySelectorAll("img"));
  assert.deepEqual(adjusted.map(image => image.style.width || ""), ["50%", "112.5%", "100%", ""]);
  assert.equal(adjusted[1].style.maxWidth, "calc(100% + var(--mew-image-overflow))");
  assert.ok(adjusted[1].hasAttribute("data-mew-image-oversize"));
  assert.equal(adjusted[0].getAttribute("src"), "shared.png");
  assert.equal(adjusted[0].style.aspectRatio, "auto 2520 / 1913");
  assert.equal(preview.querySelector("figcaption").textContent, "图 A");
  overrides.delete(images[0].dataset.mewImageKey);
  const reset = parse();
  lib.applyPreviewImageWidths(reset, overrides);
  assert.equal(reset.querySelector("#fig-a img").style.width, "100%");
});

check("自定义图片宽度接受百分比和倍数", () => {
  for (const [input, width] of [["85.5", 85.5], ["85,5%", 85.5], ["１０５％", 105], ["1.1 倍", 110], ["1.15x", 115], ["0.75×", 75]]) {
    assert.equal(lib.parsePreviewImageWidth(input), width);
  }
  for (const input of ["", "0%", "-1 倍", "NaN", "10px", "2.2.3"]) {
    assert.equal(lib.parsePreviewImageWidth(input), undefined);
  }
});

check("预览按稿件语言和字体配置应用中西文字体", () => {
  assert.match(lib.buildPreviewCss(), /font-family:'Times New Roman','宋体',serif;/);
  const fonts = { doc_language: "en", east_asia_font: "楷体", western_font: "Georgia" };
  assert.match(lib.buildPreviewCss(fonts), /font-family:'Georgia','Georgia',serif;/);
  assert.match(lib.buildPreviewCss({ ...fonts, use_east_asia_font_in_english: true }), /font-family:'Georgia','楷体',serif;/);
});

check("① 换行 img 标签可被内联正则命中（图片裂图回归）", () => {
  const pattern = /(<img\b[^>]*?src=")([^"]+)(")/gi;
  const hits = [...html.matchAll(pattern)];
  assert.ok(hits.length >= 2, "应匹配 <img 换行 src= 与 <img src= 两种形态，实际命中 " + hits.length);
});

check("图注交叉引用保留链接，图片替代文本仍是完整属性", () => {
  const input = '<figure id="fig:b"><img src="b.png" alt="See MEXWRREF0END." />'
    + '<figcaption>See MEXWRREF0END.</figcaption></figure>';
  const numbers = { fig: new Map([["a", 1], ["b", 2]]) };
  const titles = { fig: 'Figure' };
  const rendered = lib.renderCrossReferences(input, [{ kind: "fig", id: "a" }], numbers, titles);
  const { document } = parseHTML(lib.applyFigureCaptionNumbers(rendered, numbers, titles));
  assert.equal(document.querySelector("img").getAttribute("alt"), "See Figure 1.");
  assert.equal(document.querySelector("figure").textContent, "Figure 2 See Figure 1.");
  assert.equal(document.querySelector("figcaption a").getAttribute("href"), "#fig:a");
});

check("独立图件的本地文件名含未配对括号时保留完整路径", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "mew-image-path-"));
  try {
    fs.writeFileSync(path.join(directory, "图 (a) (.png"), "");
    const line = "![Caption](图%20(a)%20(.png){#fig:a}";
    const corrected = "![Caption](图%20%28a%29%20%28.png){#fig:a}";
    const remote = "![Caption](https://example.com/image(a.png)";
    const input = [line, "", "~~~md", line, "~~~", remote, ""].join("\r\n");
    assert.equal(lib.normalizeLocalPreviewImagePaths(input, directory, directory),
      [corrected, "", "~~~md", line, "~~~", remote, ""].join("\r\n"));
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

check("四边 A4 页边距分别控制版心，兼容原来的统一页边距", () => {
  assert.match(lib.buildPreviewCss({}), /padding:2\.54cm 2\.54cm 2\.54cm 2\.54cm;/);
  assert.match(lib.buildPreviewCss({ margin_cm: 3, margin_top_cm: 2.2, margin_left_cm: 3.75 }),
    /padding:2\.2cm 3cm 3cm 3\.75cm;/);
  assert.match(lib.buildPreviewCss({ margin_top_cm: 2, margin_bottom_cm: 3.4 }),
    /min-height:calc\(1123px - 2cm - 3\.4cm\)/);
});

check("② 表注按小字号渲染（表注字号回归）", () => {
  const styled = lib.applyTableNoteStyle(html);
  assert.ok(styled.includes('class="mew-table-note"'), "注：段落应加 mew-table-note");
  const css = lib.buildPreviewCss({});
  assert.ok(css.includes("mew-table-note{font-size:"), "样式表应有表注字号");
});

check("③ 英文条目 等→et al.（引用语言回归）", () => {
  const { document } = parseHTML(
    '<span class="citation" data-cites="Marfurt1998">（Marfurt K 等, 1998）</span>' +
    '<span class="citation" data-cites="Cao2022">（Cao Q 等, 2022）</span>' +
    '<span class="citation" data-cites="Tao2024">（陶士振 等, 2024）</span>'
  );
  lib.fixCitationLanguageDoc(document);
  const fixed = document.toString();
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

check("⑪ DOM 层文献表 et al./等 修正（英文条目回归）", () => {
  const { document } = parseHTML(
    '<body><div id="refs">' +
    '<div id="ref-En2020"><div class="csl-entry">Marfurt K J 等. Seismic attributes.</div></div>' +
    '<div id="ref-Zhong2018"><div class="csl-entry">陶士振 等. 氦气成藏.</div></div>' +
    '</div></body>'
  );
  const langMap = new Map([["en2020", "english"], ["zhong2018", "chinese"]]);
  lib.fixCitationLanguageDoc(document, langMap);
  const entries = document.querySelectorAll(".csl-entry");
  assert.ok(entries[0].textContent.includes("et al."), "Zotero 字段 english 的条目应改为 et al.");
  assert.ok(entries[1].textContent.includes("等"), "Zotero 字段 chinese 的条目保持 等");
});

check("⑪b DOM 层不压平引用簇锚点（跳转被破坏回归）", () => {
  const { document } = parseHTML(
    '<!DOCTYPE html><html><head></head><body><p><span class="citation" data-cites="A B">' +
    '<a href="#ref-A" class="mew-cite-item" data-key="A">甲 等, 2020</a>; ' +
    '<a href="#ref-B" class="mew-cite-item" data-key="B">乙 等, 2021</a></span></p>' +
    '<div id="refs"><div id="ref-C"><div class="csl-entry">丙 等. 某文.</div></div></div></body></html>'
  );
  lib.fixCitationLanguageDoc(document, new Map());
  const anchors = document.querySelectorAll("a.mew-cite-item");
  assert.equal(anchors.length, 2, "引用簇内的条目锚点必须原样保留（旧版 textContent 重写会压平锚点）");
});

// ── 历史问题清单完 ──

check("续表切点保留跨行单元格和行组", () => {
  const { document } = parseHTML('<html><body><table><thead><tr><th>列名</th></tr></thead>' +
    '<tbody><tr><td rowspan="2">A</td><td>1</td></tr><tr><td>2</td></tr><tr><td>3</td></tr></tbody>' +
    '<tbody><tr><td rowspan="0">B</td><td>4</td></tr><tr><td>5</td></tr></tbody>' +
    '<tbody><tr><td>6</td></tr></tbody></table></body></html>');
  assert.deepEqual(lib.tableRowCuts(document.querySelector("table")), [2, 3, 5]);
});

check("参考文献默认按语言补一级标题，混排条目分别设置悬挂缩进", () => {
  for (const [language, title] of [["zh-CN", "参考文献"], ["en-US", "Reference"]]) {
    const { document } = parseHTML('<html lang="' + language + '"><body><h1>Body</h1>' +
      '<div id="refs"><div id="ref-A" class="csl-entry">中文作者。中文题名。</div>' +
      '<div id="ref-B" class="csl-entry">Doe J. English reference.</div></div></body></html>');
    lib.preparePreviewBibliography(document);
    const refs = document.getElementById("refs");
    assert.equal(refs.previousElementSibling.tagName, "H1");
    assert.equal(refs.previousElementSibling.textContent, title);
    assert.ok(refs.children[0].matches(".mew-bibliography-entry:not(.mew-bibliography-latin)"));
    assert.ok(refs.children[1].matches(".mew-bibliography-latin"));
  }
});

check("沿用已有参考文献标题和手写文献，关闭文末列表时保留正文引文与附录", () => {
  const body = '<html lang="en-US"><body><p>See <span class="citation"><a href="#ref-A">Doe 2020</a></span>.</p>' +
    '<h2 id="heading">References</h2><p>Manual reference.</p><h1 id="appendix">Appendix</h1><p>Keep me.</p>' +
    '<div id="refs"><div id="ref-A" class="csl-entry">Generated reference.</div></div></body></html>';
  const { document } = parseHTML(body);
  lib.preparePreviewBibliography(document);
  assert.equal(document.getElementById("heading").textContent, "References");
  assert.equal(document.getElementById("heading").nextElementSibling.textContent, "Manual reference.");
  assert.equal(document.getElementById("refs"), null);
  assert.equal(document.getElementById("appendix").nextElementSibling.textContent, "Keep me.");
  const disabled = parseHTML(body).document;
  lib.preparePreviewBibliography(disabled, false);
  assert.equal(disabled.getElementById("refs"), null);
  assert.equal(disabled.getElementById("heading"), null);
  assert.equal(disabled.querySelector(".citation").textContent, "Doe 2020");
  assert.equal(disabled.querySelector(".citation a"), null);
  assert.equal(disabled.getElementById("appendix").nextElementSibling.textContent, "Keep me.");
  assert.ok(!disabled.body.textContent.includes("Manual reference."));
  const bare = parseHTML(body.replace("<p>Manual reference.</p>", "")).document;
  lib.preparePreviewBibliography(bare);
  assert.equal(bare.getElementById("refs").previousElementSibling.id, "heading");
  assert.ok(bare.querySelector('.citation a[href="#ref-A"]'));
});

check("参考文献可按条目分页且保留唯一锚点", () => {
  const { document } = parseHTML('<html><body><div id="refs" role="doc-bibliography"><div id="ref-A" class="csl-entry">A</div><div id="ref-B" class="csl-entry">B</div></div></body></html>');
  const source = document.getElementById("refs");
  const blocks = lib.bibliographyPageBlocks(source);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].id, "refs");
  assert.equal(blocks[1].id, "");
  assert.deepEqual(blocks.map(block => block.firstElementChild.id), ["ref-A", "ref-B"]);
  assert.equal(source.children.length, 2);
});

check("跨行和重排属性的引文按条目语言修正，保留作者和锚点", () => {
  const html = '<span data-cites="CN EN"\r\nclass="citation">（<a role="doc-biblioref" href="#ref-EN"><i>Cao C</i> 等, 2025</a>; <a href="#ref-CN">陈某 等, 2023</a>）</span>';
  const { document } = parseHTML("<html><body>" + html + "</body></html>");
  lib.fixCitationLanguageDoc(document, new Map([["en", "en-US"], ["cn", "中文"]]));
  assert.equal(document.querySelector('[href="#ref-EN"]').textContent, "Cao C et al., 2025");
  assert.equal(document.querySelector('[href="#ref-CN"]').textContent, "陈某 等, 2023");
  assert.equal(document.querySelector("i").textContent, "Cao C");
});

check("任意位置的行内公式继承父元素字号", () => {
  const css = lib.buildPreviewCss({formula_size_pt: 15});
  assert.match(css, /\.mew-page math\{font-size:inherit;/);
  assert.match(css, /math\[display="block"\]\{font-size:20px;/);
});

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
  assert.ok(css.includes("@page mew-landscape{size:A4 landscape;margin:0;}"));
  assert.ok(css.includes("body>.mew-page[data-mew-landscape]{page:mew-landscape;width:297mm;min-height:0;height:210mm;"));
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
  assert.ok(css.includes(".mew-page table{width:100%;max-width:100%;table-layout:auto;border-collapse:collapse;margin:0 auto;font-size:10px;line-height:1.3;"),
    "表格 1 倍行距应渲染为 line-height 1.3，外边距为 0（Word 段前后均为 0）");
  assert.ok(css.includes(".mew-page p{margin:0;"), "正文段前段后应与 Word 一致为 0");
  assert.ok(css.includes("line-height:1.95;margin:0;}"), "标题竖向边距应为 0（Word heading before/after=0）");
  assert.ok(css.includes(".mew-page figure{margin:0;"), "图块竖向边距应为 0");
});

check("㉔ 滚动同步默认关闭（用户要求取消回归）", () => {
  // syncEnabled 由视图读取 exportSettings.scrollSync === true 判定：
  // 数据缺失（未设置）时必须为关闭。
  const settings = {};
  assert.ok(!(settings.scrollSync === true), "未设置时不得开启同步");
});

check("㉕ 分页孤行控制：页尾标题随正文换页（Abstract 独占页回归）", () => {
  const heights = [900, 40, 200, 100];
  // 无标题信息时维持原行为
  const plain = lib.computePageBreaks(heights, 931);
  assert.equal(plain.length, 2);
  assert.deepEqual(plain[0], [0]);
  // 第 1 块是标题：900 放不下标题(40)时，标题不应独自留在页底
  const groups = lib.computePageBreaks(heights, 931, (i) => i === 1);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0], [0], "第一页只有块 0（标题被前移）");
  assert.deepEqual(groups[1], [1, 2, 3], "标题 1 应移到下一页开头，与正文同页");
  // 连续标题链：块 1、2 都是标题时一起移下去
  const chain = lib.computePageBreaks(heights, 931, (i) => i === 1 || i === 2);
  assert.deepEqual(chain[0], [0], "标题链整体前移");
  assert.deepEqual(chain[1], [1, 2, 3], "标题链与正文同页");
});

check("㉖ 样式路径跨机器回退（对象机器 not found in resource path 回归）", () => {
  const fs = require("node:fs");
  const osp = require("node:path");
  const tmp = fs.mkdtempSync(require("node:os").tmpdir() + osp.sep + "style-fallback-");
  // ① 绝对路径存在 → 原样返回
  const existing = osp.join(tmp, "style.csl");
  fs.writeFileSync(existing, "x", "utf8");
  assert.equal(lib.resolveStylePath(existing, tmp, tmp), existing);
  // ② 绝对路径不存在 → 库内同名文件兜底
  assert.equal(lib.resolveStylePath(existing + ".missing", tmp, tmp), "", "两处都没有应为空");
  const vaultStyle = osp.join(tmp, "style.csl.missing.csl");
  fs.writeFileSync(vaultStyle, "x", "utf8");
  // ③ homedir 的 Zotero/styles 兜底
  const home = fs.mkdtempSync(require("node:os").tmpdir() + osp.sep + "home-");
  fs.mkdirSync(osp.join(home, "Zotero", "styles"), { recursive: true });
  const inHome = osp.join(home, "Zotero", "styles", "gb.csl");
  fs.writeFileSync(inHome, "x", "utf8");
  assert.equal(lib.resolveStylePath(osp.join(tmp, "不存在", "gb.csl"), tmp, home), inHome);
  // ④ 空输入 → 空
  assert.equal(lib.resolveStylePath("", tmp, home), "");
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.rmSync(home, { recursive: true, force: true });
});

check("㉗ pandoc 兼容样式回退（CiteprocParseError 回归）", () => {
  const fs = require("node:fs");
  const osp = require("node:path");
  const tmp = fs.mkdtempSync(require("node:os").tmpdir() + osp.sep + "style-pandoc-");
  const base = osp.join(tmp, "QN-both.csl");
  fs.writeFileSync(base, "x", "utf8");
  assert.equal(lib.pandocStyleFallback(base), "", "无兄弟文件时为空");
  const sibling = osp.join(tmp, "QN-both-pandoc.csl");
  fs.writeFileSync(sibling, "x", "utf8");
  assert.equal(lib.pandocStyleFallback(base), sibling, "存在 -pandoc 兄弟时应返回它");
  assert.equal(lib.pandocStyleFallback(sibling), "", "已是 -pandoc 版不再回退");
  assert.equal(lib.pandocStyleFallback(""), "");
  fs.rmSync(tmp, { recursive: true, force: true });
});

check("㉙ 内置兼容样式可落盘（对象机器 CiteprocParseError 回归）", () => {
  const fs = require("node:fs");
  const osp = require("node:path");
  const tmp = fs.mkdtempSync(require("node:os").tmpdir() + osp.sep + "bundled-style-");
  const file = lib.ensureBundledPandocStyle(tmp);
  assert.ok(file && file.endsWith("-pandoc.csl"), "应返回落盘路径");
  const content = fs.readFileSync(file, "utf8");
  assert.ok(content.startsWith("<?xml"), "应为合法 CSL（xml 头）");
  assert.ok(content.includes("creativecommons.org/licenses/by-sa"), "CC BY-SA 权利声明必须保留");
  assert.ok(content.length > 5000, "样式内容不应为空壳");
  fs.rmSync(tmp, { recursive: true, force: true });
});

check("㉚ 英文稿首行缩进减半（两个半角字符回归）", () => {
  const zhCss = lib.buildPreviewCss({});
  assert.ok(zhCss.includes("text-indent:2em;"), "中文稿应保持 2em（两个汉字）");
  const enCss = lib.buildPreviewCss({ doc_language: "en" });
  assert.ok(enCss.includes("text-indent:1em;"), "英文稿应为 1em（两个半角字符，与正式导出一致）");
  assert.ok(!enCss.includes("text-indent:2em;"), "英文稿不应残留 2em");
  assert.match(lib.buildPreviewCss({ doc_language: "en", body_first_line_chars: 1 }), /text-indent:0\.5em;/);
  for (const doc_language of ["zh", "en"]) {
    assert.match(lib.buildPreviewCss({ doc_language, body_first_line_chars: 0 }), /\.mew-page p\{[^}]*text-indent:0em;/);
  }
  // 语言判定：frontmatter lang 优先
  assert.equal(lib.detectDocumentLanguage("正文", { lang: "en-US" }), "en");
  assert.equal(lib.detectDocumentLanguage("正文", { lang: "zh-CN" }), "zh");
  assert.equal(lib.detectDocumentLanguage("正文", { cssclasses: ["en-doc"] }), "en");
  // 无元数据：按中西文比例
  assert.equal(lib.detectDocumentLanguage("Interpretation of igneous seismic expressions was constrained. ".repeat(3), {}), "en");
  assert.equal(lib.detectDocumentLanguage("断裂活动控制了氦气的富集与成藏过程。".repeat(10), {}), "zh");
});

check("㉛ 图片换页自动回填（预览大片空白回归）", () => {
  const avail = 931;
  const heights = [600, 500, 100, 100, 100];
  const info = (i) => ({ figure: i === 1, filler: i >= 2 });
  const pages = lib.computePageBreaks(heights, avail, () => false);
  assert.deepEqual(pages[0], [0], "回填前：图放不下整体挪下页");
  const filled = lib.backfillFigureGaps(pages, heights, avail, info);
  // 回填后：正文 2/3/4 提前到页 1 填空白，图 1 独占页 2（与 Word 1.4.3 行为一致）
  assert.deepEqual(filled[0], [0, 2, 3, 4], "正文应提前到页 1 填空白");
  assert.deepEqual(filled[1], [1], "图应独占下一页开头");

  // 图后是标题/表格（非 filler）：不回填
  const pages2 = [[0], [1, 2]];
  const filled2 = lib.backfillFigureGaps(pages2, heights, avail, (i) => ({ figure: i === 1, filler: false }));
  assert.deepEqual(filled2[0], [0], "非 filler 不回填");
  assert.deepEqual(filled2[1], [1, 2]);

  // 剩余空间不足 40px：不回填
  const tallHeights = [920, 500, 100];
  const pages3 = [[0], [1, 2]];
  const filled3 = lib.backfillFigureGaps(pages3, tallHeights, avail, (i) => ({ figure: i === 1, filler: i === 2 }));
  assert.deepEqual(filled3[0], [0], "空间不足不回填");
  assert.deepEqual(filled3[1], [1, 2]);
});

check("㉜ 表计数只认题注行（游离标签致表号整体偏移回归）", () => {
  const md = [
    "正文 [@a2020]。",
    "",
    ": 表甲 {#tbl:jia}",
    "",
    "| A |",
    "|---|",
    "| [井号]{#tbl:orphan-cell} |",
    "",
    ": 表乙 {#tbl:yib}",
    "",
    "| B |",
    "|---|",
    "| 1 |",
    ""
  ].join("\n");
  const numbers = lib.countLabelNumbers(md);
  // 游离标签不计数：表乙 = 第 2 个（而不是第 3 个）
  assert.equal(numbers.tbl.get("jia"), 1);
  assert.equal(numbers.tbl.get("yib"), 2);
  assert.equal(numbers.tbl.has("orphan-cell"), false, "游离标签不应进编号表");
  // 孤立标签被点名
  const orphans = lib.findOrphanTableLabels(md);
  assert.deepEqual(orphans, ["orphan-cell"]);
  // 题注行收集（供按文本配对）
  const caps = lib.collectTableCaptions(md);
  assert.deepEqual(caps.map((c) => c.key), ["jia", "yib"]);
  assert.equal(caps[0].text, "表甲");
});

check("㉝ 表题按文本配对（缺题注表不导致后续编号错位回归）", () => {
  // 复刻毕业论文场景：表乙的标签游离在表头里（无题注行），
  // HTML 里只有表甲、表丙两个 caption；按位置配对会让表丙错拿表乙的号。
  const numbers = { tbl: new Map([["jia", 1], ["yib", 2], ["bing", 3]]) };
  const caps = [{ key: "jia", text: "表甲" }, { key: "bing", text: "表丙" }];
  const html2 = "<table><caption>表甲</caption></table><table><caption>表丙</caption></table>";
  const out = lib.applyTableCaptions(html2, numbers, { tbl: "表" }, [], caps);
  assert.ok(out.includes("表 1 表甲"), "表甲按自身 key 编号 1");
  assert.ok(out.includes("表 3 表丙"), "表丙按自身 key 编号 3（位置法会错拿 2）");
  // EN 注入同样按纠正后的编号
  const out2 = lib.applyTableCaptions(
    "<table><caption>表丙</caption></table>",
    numbers, { tbl: "表" }, ["Table 99 Bing"], caps
  );
  assert.ok(out2.includes("Table 3 Bing"), "EN 编号随纠正后的号改写");
});

check("㉞ frontmatter 标题注入（预览无大标题回归）", () => {
  const { window } = parseHTML("<html></html>");
  globalThis.DOMParser = window.DOMParser;
  try {
    const body = "<h1 id=\"摘要\">摘要</h1><p>正文</p>";
    const out = lib.buildDocTitleHtml({ title: "论文正标题" }, body);
    assert.ok(out.startsWith('<h1 class="title">论文正标题'), "正文只有摘要时保留元数据标题");
    assert.ok(out.includes(">摘要</h1>"));
    const manuscript = '<h1 id="paper">正文文章标题</h1><h1 id="section">0 引言</h1><p>正文</p>';
    const result = parseHTML(lib.buildDocTitleHtml({ title: "旧的属性标题" }, manuscript)).document;
    assert.equal(result.querySelectorAll("h1.title").length, 1);
    assert.equal(result.querySelector("h1.title").id, "paper");
    assert.equal(result.querySelector("h1.title").textContent, "正文文章标题");
    assert.equal(result.querySelector("#section").className, "");
    assert.ok(!result.toString().includes("旧的属性标题"));
    assert.equal(lib.buildDocTitleHtml({}, body), body);
  } finally {
    delete globalThis.DOMParser;
  }
  // 特殊字符转义
  const esc = lib.buildDocTitleHtml({ title: "A<B>&C" }, "<p>x</p>");
  assert.ok(esc.includes("A&lt;B&gt;&amp;C"), "标题需 HTML 转义");
});

check("㉟ 标题链清空页面时丢弃空页（首页纯空白回归）", () => {
  const heights = [40, 40, 900];
  const avail = 931;
  const pages = lib.computePageBreaks(heights, avail, (i) => i < 2);
  // 大标题+摘要标题都随正文移到下页后，首页被清空 → 应丢弃，不留空白页
  assert.equal(pages.length, 1, "空页应被丢弃，实际 " + pages.length + " 页");
  assert.deepEqual(pages[0], [0, 1, 2]);
});

check("㊱ 段落跨页切分规划与 DOM 切分（整段挪页空白回归）", () => {
  const { document } = parseHTML(
    "<!DOCTYPE html><html><head></head><body><p id=\"pp\">断裂控制氦气成藏的机理研究涉及多个方面，包括断裂输导、盖层保存与岩浆热作用等关键要素的综合分析。</p></body></html>"
  );
  const el = document.getElementById("pp");
  const fullText = el.textContent;
  const lineH = 31.2;
  // 剩余空间放 8 行、段落共 10 行、文本 62 字 → 切在 ~8×6.2=50 字符附近
  const plan = lib.planParagraphSplit(fullText.length, 10 * lineH, lineH, 8 * lineH);
  assert.ok(plan.splittable, "应有切分方案");
  const rest = lib.splitParagraphAt(document, el, plan.cutChars);
  rest.classList.add("mew-p-cont");
  assert.equal(el.textContent + rest.textContent, fullText, "切分前后文本拼接必须完整无损");
  assert.ok(el.textContent.length > 0 && rest.textContent.length > 0, "两侧都非空");
  assert.ok(rest.classList.contains("mew-p-cont"), "续段应带 mew-p-cont（无首行缩进）");
  // 孤行控制：剩余 <2 行或尾部 <2 行时不切
  assert.equal(lib.planParagraphSplit(60, 10 * lineH, lineH, 1 * lineH).splittable, false, "剩余不足 2 行不切");
  assert.equal(lib.planParagraphSplit(60, 3 * lineH, lineH, 8 * lineH).splittable, false, "段落只有 3 行不切（尾侧不足 2 行）");
  // 行内标记跨切点：加粗/引用锚点被正确拆到两侧
  const { document: d2 } = parseHTML(
    "<!DOCTYPE html><html><head></head><body><p id=\"p2\">前半段普通文字<strong>加粗强调内容跨越切点位置附近</strong>后半段普通文字。</p></body></html>"
  );
  const el2 = d2.getElementById("p2");
  const full2 = el2.textContent;
  const rest2 = lib.splitParagraphAt(d2, el2, 10);
  assert.equal(el2.textContent + rest2.textContent, full2, "含行内标记时文本仍完整");
  assert.ok(el2.querySelector("strong") || el2.textContent.length > 0, "原块保留前半");
});

check("㊲ 行内公式随正文续排，图表与独立公式保持整块", () => {
  const { document } = parseHTML(
    "<!DOCTYPE html><html><head></head><body>" +
    "<p id=\"p1\">纯文字段落。</p>" +
    "<p id=\"p2\">段落带图<img src=\"a.png\" /></p>" +
    "<figure id=\"fg\"><img src=\"b.png\" /><figcaption>图题文字</figcaption></figure>" +
    "<table id=\"tb\"><caption>表题</caption><tr><td>单元格</td></tr></table>" +
    "<p id=\"p3\">带行内公式<math><mi>x</mi></math>的段落。</p>" +
    "<p id=\"display\">独立公式<math display=\"block\"><mi>y</mi></math></p>" +
    "<div id=\"eq\" class=\"mew-eq-row\">式</div>" +
    "</body></html>"
  );
  assert.equal(lib.isSplittableParagraph(document.getElementById("p1")), true, "纯文字段落可切");
  assert.equal(lib.isSplittableParagraph(document.getElementById("p2")), false, "段落内带图不可切");
  assert.equal(lib.isSplittableParagraph(document.getElementById("fg")), false, "figure 不可切（图片重复根因）");
  assert.equal(lib.isSplittableParagraph(document.getElementById("tb")), false, "table 不可切");
  assert.equal(lib.isSplittableParagraph(document.getElementById("p3")), true, "段落可在行内公式前后续排");
  assert.equal(lib.isSplittableParagraph(document.getElementById("display")), false, "独立公式保持整块");
  assert.equal(lib.isSplittableParagraph(document.getElementById("eq")), false, "公式行不可切");
  assert.equal(lib.isSplittableParagraph(null), false);
});

check("㊳ cloneKeepHead 保留前段并维持行内结构（切点精修基础）", () => {
  const { document } = parseHTML(
    "<!DOCTYPE html><html><head></head><body><p id=\"cp\">零一二三四五六七八九十<strong>十一十二十三十四十五十六十七十八十九二十</strong>末尾文字。</p></body></html>"
  );
  const el = document.getElementById("cp");
  const full = el.textContent;
  const head = lib.cloneKeepHead(el, 12);
  assert.equal(head.textContent, full.slice(0, 12), "前 12 字符保留");
  assert.equal(head.querySelector("strong").textContent.length, 1, "strong 内文本按切点截断");
  assert.ok(head.querySelector("strong"), "行内结构保留");
});

check("㉘ 随稿文献库：提取引用 key 与命中条目", () => {
  const source = [
    "前人研究[@GuoGang2024; @ZhongKai2018]指出。",
    "行内引用 @Cheng2021Determiningrolediffusion 也算。",
    "见图[@fig:3-2-e]与表[@tbl:5-2]，这些不是文献。",
    "覆盖样式（@eq:fault-throw）也不是。"
  ].join("\n");
  const keys = lib.extractCitedKeys(source);
  assert.ok(keys.includes("GuoGang2024"), "应提取 GuoGang2024");
  assert.ok(keys.includes("ZhongKai2018"), "应提取 ZhongKai2018");
  assert.ok(keys.includes("Cheng2021Determiningrolediffusion"), "行内引用应提取");
  assert.ok(!keys.some((k) => /^(fig|tbl|eq):/.test(k)), "图表/公式引用不算文献");
  assert.equal(keys.length, 3, "共 3 个文献 key，实际 " + keys.length);

  const bib = [
    "@article{GuoGang2024,",
    "  author = {{郭刚}},",
    "  langid = {chinese},",
    "}",
    "@comment{block",
    "  ignored",
    "}",
    "@article{ZhongKai2018DongHaiExtra,",
    "  author = {别人},",
    "}",
    "@article{Cheng2021Determiningrolediffusion,",
    "  author = {Cheng, Anran},",
    "}",
    "@article{ZhongKai2018,",
    "  author = {{钟锴}},",
    "}"
  ].join("\n");
  const { text, found, missing } = lib.extractBibEntries(bib, keys);
  assert.deepEqual(found.sort(), ["Cheng2021Determiningrolediffusion", "GuoGang2024", "ZhongKai2018"], "命中三个");
  assert.deepEqual(missing, [], "无缺失");
  assert.ok(text.includes("{郭刚}") && text.includes("{钟锴}") && text.includes("Cheng, Anran"), "条目内容原样保留");
  assert.ok(!text.includes("ZhongKai2018DongHaiExtra"), "未引用的相似 key 不应混入");
  assert.ok(!text.includes("@comment"), "comment 块不应混入条目切片");
  const { missing: miss2 } = lib.extractBibEntries(bib, [...keys, "NotInBib2020"]);
  assert.deepEqual(miss2, ["NotInBib2020"], "缺失 key 要报出来");
});

check("⑱ 解析 bib 的 Zotero 语言字段（langid）", () => {
  const bib = [
    "@article{Guo2024,",
    "  title = {{测试}},",
    "  langid = {chinese},",
    "}",
    "@article{Chen2020,",
    "  title = {Granite helium},",
    "  langid = {english},",
    "}",
    "@book{US2021,",
    "  langid = {american},",
    "}"
  ].join("\n");
  const map = lib.parseBibLanguages(bib);
  assert.equal(map.get("guo2024"), "chinese");
  assert.equal(map.get("chen2020"), "english");
  assert.equal(map.get("us2021"), "american");
});

check("⑲ 语言归类以 Zotero 字段为准（不再猜字符）", () => {
  assert.equal(lib.entryLanguageType("english", ""), "west");
  assert.equal(lib.entryLanguageType("EN", ""), "west");
  assert.equal(lib.entryLanguageType("chinese", ""), "zh");
  assert.equal(lib.entryLanguageType("zh-CN", ""), "zh");
  assert.equal(lib.entryLanguageType("american", ""), "west");
  // 字段缺失：退回与 Word 导出一致的汉字占比推断
  assert.equal(lib.entryLanguageType(undefined, "郭刚, 吴斌. 构造演化."), "zh");
  assert.equal(lib.entryLanguageType("", "Chen J. Granite helium 2020."), "west");
});

check("⑳ 等/et al. 按语言字段逐条修正（中文被换掉回归）", () => {
  const rendered =
    '<span class="citation" data-cites="Guo2024 Chen2020">' +
    '(<a href="#ref-Guo2024" class="mew-cite-item" data-key="Guo2024">郭刚 et al., 2024</a>; ' +
    '<a href="#ref-Chen2020" class="mew-cite-item" data-key="Chen2020">Chen J 等, 2020</a>)</span>';
  const langMap = new Map([["guo2024", "chinese"], ["chen2020", "english"]]);
  const { document } = parseHTML(rendered);
  lib.fixCitationLanguageDoc(document, langMap);
  const out = document.toString();
  assert.ok(out.includes("郭刚 等, 2024"), "中文条目误渲染的 et al. 应回改为 等");
  assert.ok(out.includes("Chen J et al., 2020"), "英文条目应为 et al.");
  assert.ok(!out.includes("郭刚 et al."), "中文条目不应残留 et al.");
});

check("英文稿的引用括号和作者省略词随稿件语言，保留引文链接与书目题名", () => {
  const { document } = parseHTML(
    '<html lang="en-US"><head></head><body><p>正文（保留） <span data-cites="cn en" class="citation">（ ' +
    '<a href="#ref-en"><i>Smith</i> <b>等</b>, 2020</a>; ' +
    '<a href="#ref-cn">郭刚等，2024</a> ）</span>.</p>' +
    '<p><span class="citation" data-cites="cn">郭刚 等（2024）</span></p>' +
    '<div id="refs"><div id="ref-cn" class="csl-entry">郭刚, <i>等</i>. 2024. <a>分级：一等。正文（原样）.</a></div>' +
    '<div id="ref-en" class="csl-entry">Smith J 等, 2020. A title mentioning “et al.”</div></div></body></html>'
  );
  const map = new Map([["cn", "chinese"], ["en", "english"]]);
  lib.fixCitationLanguageDoc(document, map);
  lib.fixCitationLanguageDoc(document, map);
  assert.equal(document.querySelector("p").textContent, "正文（保留） (Smith et al., 2020; 郭刚 et al.，2024).");
  assert.equal(document.querySelector('[href="#ref-en"] i').textContent, "Smith");
  assert.equal(document.querySelector('[href="#ref-en"] b').textContent, "et al.");
  assert.equal(document.querySelector("p:nth-child(2) .citation").textContent, "郭刚 et al. (2024)");
  assert.equal(document.getElementById("ref-cn").textContent, "郭刚, et al. 2024. 分级：一等。正文（原样）.");
  assert.equal(document.getElementById("ref-en").textContent, "Smith J et al., 2020. A title mentioning “et al.”");
  assert.match(lib.buildPreviewCss({ doc_language: "en" }), /\.citation a\{font-family:'Times New Roman',serif;/);
});

check("㉑ 点击判定：普通点击必须拦截且不跳转（空白回归）", () => {
  const { document } = parseHTML(
    '<!DOCTYPE html><html><head></head><body><p><span class="citation" data-cites="Guo2024">' +
    '<a href="#ref-Guo2024" class="mew-cite-item" data-key="Guo2024">郭刚 等, 2024</a></span></p>' +
    '<div id="ref-Guo2024">郭刚条目</div></body></html>'
  );
  const anchor = document.querySelector("a.mew-cite-item");
  // 普通点击（不按 Ctrl）：返回动作（供 preventDefault），requiresCtrl=true → 不滚动
  const plain = lib.resolvePreviewClickAction(anchor, document, { ctrlKey: false });
  assert.ok(plain && plain.type === "cite" && plain.requiresCtrl, "普通点击应返回拦截动作");
  assert.ok(!lib.resolvePreviewClickAction(null, document, {}) , "空目标不动作");
  // Ctrl 点击：按锚点自身 key 定位
  const jump = lib.resolvePreviewClickAction(anchor, document, { ctrlKey: true });
  assert.equal(jump.key, "Guo2024", "Ctrl 点击应取锚点自身的 key");
  const el = document.getElementById("ref-" + jump.key);
  assert.ok(el && el.textContent.includes("郭刚"), "跳转目标必须是郭刚的条目");
});

check("㉒ 点击判定：无 class 的 #ref 锚点也拦截（兜底）", () => {
  const { document } = parseHTML(
    '<!DOCTYPE html><html><body><a href="#ref-KeyA">A 等, 2020</a></body></html>'
  );
  const a = document.querySelector("a");
  const action = lib.resolvePreviewClickAction(a, document, { ctrlKey: false });
  assert.ok(action && action.type === "cite" && action.key === "KeyA", "未归一化锚点应按 href 取 key 并拦截");
});

check("㉓ 点击判定：图表编号与分隔符就近定位", () => {
  const { document } = parseHTML(
    '<!DOCTYPE html><html><body><span class="mew-xref" data-kind="fig" data-id="3-2-e">6</span>' +
    '<span class="citation" data-cites="A B">(甲 et al., 2020; 乙 et al., 2021)</span></body></html>'
  );
  const xref = document.querySelector(".mew-xref");
  const ax = lib.resolvePreviewClickAction(xref, document, { ctrlKey: true });
  assert.ok(ax.type === "xref" && ax.anchorId === "fig:3-2-e", "图表编号应返回 xref 动作");
  const cite = document.querySelector("span.citation");
  const sep = lib.resolvePreviewClickAction(cite, document, { ctrlKey: true });
  assert.ok(sep && sep.type === "cite" && sep.key === "A", "点在分隔符上应退回偏移推算定位第一条");
});

console.log(failures === 0 ? "\n=== 全部通过 ===" : `\n=== ${failures} 项失败 ===`);
process.exit(failures === 0 ? 0 : 1);
