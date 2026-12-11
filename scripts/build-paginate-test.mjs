// 生成浏览器分页复现页：final.html 的 body 内容 + 与 preview.ts 相同的分页算法
// 用法：node scripts/build-paginate-test.mjs <final.html路径> <输出html路径>
import fs from "node:fs";

const finalPath = process.argv[2] || "C:/Users/wanxi/AppData/Local/Temp/tbl-diag/final.html";
const outPath = process.argv[3] || "C:/Users/wanxi/AppData/Local/Temp/tbl-diag/paginate-test.html";
const corePath = new URL("./paginate-core.js", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

const html = fs.readFileSync(finalPath, "utf8");
const bodyInner = html; // final.html 本身就是 body 片段（pandoc 非 standalone 输出）
const paginateJs = fs.readFileSync(corePath, "utf8");

const page = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
body { margin: 0; background: #e3e3e3; font-family: 'Times New Roman','宋体',serif; font-size: 16px; line-height: 1.95; }
.mew-preview-banner { padding: 5px; background: #fff8e1; }
.mew-page { width: 794px; min-height: 1123px; padding: 96px; background: #fff; margin: 12px auto; box-sizing: border-box; position: relative; }
.mew-page-content { min-height: 931px; }
.mew-page p { margin: 0; text-indent: 2em; text-align: justify; }
.mew-page h1 { text-align: center; }
.mew-page h1.title { font-size: 21px; }
.mew-p-cont { text-indent: 0 !important; }
.mew-page table { border-collapse: collapse; }
.debug-log { position: fixed; top: 0; left: 0; right: 0; background: #ffc; font: 12px monospace; z-index: 99; white-space: pre-wrap; max-height: 40vh; overflow: auto; }
</style></head><body>
<div class="debug-log" id="log">分页调试日志：</div>
<div id="host"></div>
<script>
${paginateJs}
</script>
<script>
(async function () {
  const log = function (m) { document.getElementById("log").textContent += "\\n" + m; };
  try {
    const doc = document;
    const host = doc.getElementById("host");
    const wrap = doc.createElement("div");
    wrap.innerHTML = '<div class="mew-preview-banner">'
    // eslint-disable-next-line
    const __INNER__ = ${JSON.stringify(bodyInner)};
    wrap.innerHTML = __INNER__;
    while (wrap.firstChild) doc.body.insertBefore(wrap.firstChild, host);
    host.remove();
    const content = doc.createElement("div");
    content.className = "mew-page-content";
    const pageDiv = doc.createElement("div");
    pageDiv.className = "mew-page";
    pageDiv.appendChild(content);
    doc.body.appendChild(pageDiv);
    const banner = doc.body.querySelector(".mew-preview-banner");
    if (banner) doc.body.insertBefore(banner, doc.body.firstChild);
    const nodes = [];
    for (const el of Array.from(doc.body.children)) {
      const cl = el.classList;
      if (cl && (cl.contains("mew-preview-banner") || cl.contains("mew-page") || cl.contains("debug-log") || cl.contains("mew-page-no"))) continue;
      nodes.push(el);
    }
    log("顶层块数量: " + nodes.length);
    log("前 6 块: " + nodes.slice(0, 6).map(function (n) { return (n.tagName || "?") + ":" + (n.textContent || "").slice(0, 14); }).join(" | "));
    for (const el of nodes) content.appendChild(el);
    const hs = [];
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (i < nodes.length - 1) hs.push(nodes[i + 1].offsetTop - el.offsetTop);
      else hs.push(el.offsetHeight + (parseFloat(getComputedStyle(el).marginBottom) || 0));
    }
    log("前 8 块高度: " + hs.slice(0, 8).map(function (h) { return Math.round(h); }).join(","));
    const avail = 1123 - 96 * 2;
    const result = paginateCore(nodes, hs, avail, doc, content, log);
    log("分页完成：页数 " + result.pageCount);
    log("第一页块数: " + result.firstPageCount + " | 第一页首块: " + result.firstPageFirst);
    log("第二页首块: " + result.secondPageFirst);
  } catch (e) {
    log("ERROR: " + ((e && e.stack) || e));
  }
})();
</script></body></html>`;

fs.writeFileSync(outPath, page);
console.log("written:", outPath, page.length, "chars");
