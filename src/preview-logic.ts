// @ts-nocheck
// 预览面板的逻辑层（不依赖 Obsidian）：
// - Pandoc 输出的全部后处理（编号注入、语言修正、表注样式、EN 表题合并、
//   公式行重排、内联对齐清理）
// - 编号计算、图片内联、分页与列宽决策
// - 预览文档组装与样式生成
// DOM 操作使用标准 DOM API（测试环境用 linkedom），文件读取用 node:fs。
import * as fs from "node:fs";
import * as path from "node:path";

export const PLACEHOLDER_PATTERN = /MEXWRREF(\d+)END/g;
export const IMAGE_MIME = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".bmp": "image/bmp",
  ".avif": "image/avif"
};
export const IMAGE_INLINE_LIMIT = 20 * 1024 * 1024;
export const IMAGE_PREVIEW_WIDTH = 1400;
export const IMAGE_DECODE_LIMIT = 25 * 1024 * 1024;

export function ptToPx(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n * (4 / 3) * 10) / 10 + "px" : "";
}

export function isChineseEntry(text) {
  const value = String(text || "");
  const han = (value.match(/[一-鿿㐀-䶿]/g) || []).length;
  return value.length > 0 && han / value.length >= 0.08;
}

// 按文档顺序给 fig/tbl/eq 标签编号（跳过 frontmatter 与代码围栏），
// 口径与 pandoc-crossref 在当前导出模板下的顺序编号一致。
export function countLabelNumbers(text) {
  const maps = { fig: new Map(), tbl: new Map(), eq: new Map() };
  const lines = text.split(/\r?\n/);
  let inFence = false;
  let fenceMark = "";
  let inFrontmatter = (lines[0] || "").trim() === "---";
  for (const raw of lines) {
    const line = raw.replace(/\r$/, "");
    if (inFrontmatter) {
      if (line.trim() === "---" || line.trim() === "...") inFrontmatter = false;
      continue;
    }
    const fence = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (fence) {
      if (!inFence) { inFence = true; fenceMark = fence[1][0]; }
      else if (fence[1][0] === fenceMark) { inFence = false; fenceMark = ""; }
      continue;
    }
    if (inFence) continue;
    const match = /\{#(fig|tbl|eq):([A-Za-z0-9:_-]+)/.exec(line);
    if (match) {
      const map = maps[match[1]];
      if (map && !map.has(match[2])) map.set(match[2], map.size + 1);
    }
  }
  return maps;
}

// 方括号/裸形式图表引用与公式标签行 → 占位符（kind 与 id 分开记录：
// 编号表以无前缀 id 为 key）。文献引用 [@key]/@key 保留给 citeproc。
export function replaceCrossReferences(text, targets) {
  text = text.replace(/\[(-?)@(fig|tbl|eq):([A-Za-z0-9:_-]+)((?:[ \t][^\]\r\n]*)?)\]/g, (_match, minus, kind, id) => {
    targets.push({ kind, id, refOnly: minus === "-" });
    return "MEXWRREF" + (targets.length - 1) + "END";
  });
  text = text.replace(/(?<![-\w[])@(fig|tbl|eq):([A-Za-z0-9:_-]+)/g, (_match, kind, id) => {
    targets.push({ kind, id, refOnly: false });
    return "MEXWRREF" + (targets.length - 1) + "END";
  });
  text = text.replace(/^[ \t]*\{#eq:([A-Za-z0-9:_-]+)\}[ \t]*$/gm, (_match, id) => {
    targets.push({ kind: "eq", id, refOnly: false });
    return "MEXWRREF" + (targets.length - 1) + "END";
  });
  return text;
}

export function resolveVaultPath(vaultRoot, rawPath, sourceDir) {
  let value = String(rawPath || "").trim();
  if (!value) return null;
  if (/^(https?:|data:|app:)/i.test(value)) return null;
  try { value = decodeURIComponent(value); } catch { /* 保留未编码路径 */ }
  if (!value) return null;
  if (/^(https?:|data:|app:)/i.test(value)) return null;
  const candidates = path.isAbsolute(value) ? [value] : [
    path.join(vaultRoot, value),
    path.join(sourceDir, value)
  ];
  for (const candidate of candidates) {
    try {
      const normalized = path.normalize(candidate);
      if (fs.existsSync(normalized) && fs.statSync(normalized).isFile()) return normalized;
    } catch { /* 忽略不可访问路径 */ }
  }
  return null;
}

// 图片读取本地文件、缩到预览宽度后内嵌 data URI（避开沙箱内的 app:// 资源限制）。
// pandoc 的 html 输出会把 <img 与 src 之间的属性排版换行（<img\r\nsrc=），
// 匹配必须允许标签内换行，否则一张图都匹配不到。
// downscaleFn 由调用方注入（Electron 渲染端的 canvas 缩图；测试可传 mock）。
export async function resolvePreviewImages(html, sourcePath, vaultRoot, downscaleFn) {
  const sourceDir = path.join(vaultRoot, path.dirname(sourcePath));
  const pattern = /(<img\b[^>]*?src=")([^"]+)(")/gi;
  const cache = new Map();
  let total = 0;
  const matches = [...html.matchAll(pattern)];
  for (const match of matches) {
    const src = match[2];
    if (cache.has(src)) continue;
    if (cache.size > 300) { cache.set(src, ""); continue; }
    let dataUri = "";
    const resolved = resolveVaultPath(vaultRoot, src, sourceDir);
    if (resolved) {
      const mime = IMAGE_MIME[path.extname(resolved).toLowerCase()] || "image/png";
      try {
        const buffer = fs.readFileSync(resolved);
        if (mime === "image/svg+xml" || mime === "image/gif" || buffer.length <= 60 * 1024) {
          // 矢量与超小图原样内联。
          if (total + buffer.length <= IMAGE_INLINE_LIMIT) {
            total += buffer.length;
            dataUri = "data:" + mime + ";base64," + buffer.toString("base64");
          }
        } else if (buffer.length <= IMAGE_DECODE_LIMIT) {
          // 位图统一缩放并转 JPEG（按内联后的实际体积计量总额，
          // 避免按原始字节累计时大图占满配额、后续图片全部漏内联）。
          const scaled = await downscaleFn(buffer, mime, IMAGE_PREVIEW_WIDTH);
          if (scaled && total + scaled.length <= IMAGE_INLINE_LIMIT) {
            total += scaled.length;
            dataUri = scaled;
          }
        }
      } catch { /* 读取失败保持空 */ }
    }
    cache.set(src, dataUri);
  }
  return html.replace(pattern, (match, head, src, tail) => {
    const dataUri = cache.get(src);
    return dataUri ? head + dataUri + tail : match;
  });
}

// GB/T 中文 CSL 样式会把英文条目的 et al. 渲染成「等」；按条目汉字占比
//（≥8% 视为中文条目）把拉丁条目的「等」改回 et al.（与正式导出口径一致）。
export function applyCitationLanguageFix(html) {
  return html.replace(/(<span class="citation"[^>]*>)([\s\S]*?)(<\/span>)/gi, (match, head, body, tail) => {
    if (!body.includes("等")) return match;
    let out = "";
    for (const segment of body.split(/(;(?:\s*)?)/)) {
      if (!segment || /^;/.test(segment)) { out += segment; continue; }
      out += isChineseEntry(segment) ? segment : segment.replace(/等/g, "et al.");
    }
    return head + out + tail;
  });
}

// 表注/图注（“注：”开头段落）按表注字号渲染。
export function applyTableNoteStyle(html) {
  return html.replace(/<p>((?:<[^>]+>\s*)*注[：:])/g, (_m, head) => "<p class=\"mew-table-note\">" + head);
}

// 图题编号注入（caption 由 pandoc 输出、编号按文档顺序本地计算）。
export function applyFigureCaptionNumbers(html, numbers, titles) {
  return html.replace(
    /<figure id="fig:([A-Za-z0-9:_-]+)">([\s\S]*?)<figcaption([^>]*)>/g,
    (match, id, middle, figAttr) => {
      const number = numbers.fig.get(id);
      if (number == null) return match;
      return "<figure id=\"fig:" + id + "\">" + middle + "<figcaption" + figAttr + ">" + titles.fig + number + "　";
    }
  );
}

// EN 表题块收集（移除原块，内容已带编号）；第 k 个块对应第 k 个表格。
export function collectEnTableCaptions(html) {
  const captions = [];
  const cleaned = html.replace(
    /<div data-custom-style="Table Caption EN"[^>]*>\s*(?:<p>\s*)?([\s\S]*?)(?:\s*<\/p>)?\s*<\/div>/gi,
    (_match, inner) => {
      captions.push(String(inner).trim());
      return "";
    }
  );
  return { html: cleaned, captions };
}

// 表题编号 + EN 表题注入 caption（中文之下换行呈现英文）。
export function applyTableCaptions(html, numbers, titles, enTableCaptions) {
  const tblEntries = [...numbers.tbl.entries()];
  let captionIndex = 0;
  return html.replace(/<caption>([\s\S]*?)<\/caption>/g, (_m, originalCaption) => {
    const entry = tblEntries[captionIndex];
    captionIndex++;
    if (!entry) return _m;
    const orderNo = entry[1];
    const original = String(originalCaption).trim();
    // 原题名已含表号（如「表14 xxx」）则不再重复添加前缀。
    const prefix = /表\s*\d+/.test(original) ? "" : titles.tbl + " " + orderNo + "　";
    // EN 块的手写编号（如 Table 15）可能因文档历史编辑与本地顺序号错位，
    // 统一改写为本地顺序编号，保证中英文编号一致。
    const en = enTableCaptions[captionIndex - 1];
    const enFixed = en ? en.replace(/Table \d+/g, "Table " + orderNo) : "";
    const enHtml = enFixed ? "　<br>" + enFixed : "";
    return "<caption id=\"tbl:" + entry[0] + "\">" + prefix + original + enHtml + "</caption>";
  });
}

// pandoc 的管道表格默认给单元格输出 text-align 内联样式（多数为右对齐），
// 覆盖样式表的居中规则；预览统一居中，删除这些内联对齐。
export function stripCellAlignment(html) {
  return html.replace(/(<(?:td|th)[^>]*?)\s*style="text-align:[^"]*"/gi, "$1");
}

// 公式行布局：display 公式居中、编号靠右（Word 论文标准格式）。
// pandoc 把 $$ 块后的 {#eq:id} 占位符解析进公式所在段落；编号替换时
// 该占位符输出为带 data-eqid 的锚 span，这里据此把整段重排为 flex 行
// 并将锚 id 提升到行上，供正文“式 N”点击跳转定位。
export function applyEqRowLayout(html) {
  return html.replace(
    /<p>\s*(<math[\s\S]*?<\/math>)\s*<span class="mew-eq-anchor" data-eqid="([A-Za-z0-9:_-]+)">([^<]*)<\/span>\s*<\/p>/g,
    (_m, mathPart, eqId, no) =>
      "<div class=\"mew-eq-row\" id=\"eq:" + eqId + "\"><span class=\"mew-eq-body\">" + mathPart +
      "</span><span class=\"mew-eq-no\">" + no + "</span></div>"
  );
}

// 列宽权重：每列权重 = 该列最长单元格的字符数（下限 4、上限 60 防独占）。
// ── DOM 层处理（标准 DOM API，linkedom 可测）──

// 深度兜底：预览文档里残留的 @fig:/@tbl:/@eq: 引用文本直接替换为编号
//（正常管线已在 Pandoc 前占位符化，这里只在异常路径下兜住）。
export function fixResidualCrossrefsDoc(doc, labelNumbers, labelTitles) {
  const maps = labelNumbers;
  const titles = labelTitles || { fig: "图", tbl: "表", eq: "式" };
  if (!maps) return;
  const labels = { fig: titles.fig, tbl: titles.tbl, eq: titles.eq };
  const walker = doc.createTreeWalker(doc.body, 4); // NodeFilter.SHOW_TEXT
  const nodes = [];
  let node;
  while ((node = walker.nextNode())) {
    if (/@(fig|tbl|eq):[A-Za-z0-9:_-]+/.test(node.textContent || "")) nodes.push(node);
  }
  for (node of nodes) {
    node.textContent = (node.textContent || "").replace(
      /(?:\[?-\[?)?@(fig|tbl|eq):([A-Za-z0-9:_-]+)\]?/g,
      (match, kind, id) => {
        const map = maps[kind];
        const number = map ? map.get(id) : null;
        if (number == null) return match;
        const label = labels[kind] || "";
        return /-/.test(match) ? String(number) : label + " " + number;
      }
    );
  }
}

// GB/T 中文 CSL 样式会把英文条目的 et al. 渲染成「等」；与正式导出一致，
// 按条目汉字占比（≥8% 视为中文条目）把拉丁条目的「等」改回 et al.。
export function fixCitationLanguageDoc(doc) {
  for (const span of Array.from(doc.querySelectorAll("span.citation"))) {
    const text = span.textContent || "";
    if (!text.includes("等")) continue;
    let out = "";
    for (const segment of text.split(/(;(?:s*)?)/)) {
      if (!segment || /^;/.test(segment)) { out += segment; continue; }
      out += isChineseEntry(segment) ? segment : segment.replace(/等/g, "et al.");
    }
    if (out !== text) span.textContent = out;
  }
  for (const entry of Array.from(doc.querySelectorAll("div#refs .csl-entry"))) {
    const text = entry.textContent || "";
    if (!text.includes("等") || isChineseEntry(text)) continue;
    const walker = doc.createTreeWalker(entry, 4);
    const nodes = [];
    let node;
    while ((node = walker.nextNode())) {
      if (node.textContent && node.textContent.includes("等")) nodes.push(node);
    }
    for (node of nodes) node.textContent = node.textContent.replace(/等/g, "et al.");
  }
}

// 智能列宽：按各列内容长度分配表格宽度，避免短列被压成一字一行。
// 只用通用 DOM API，不用 table.rows/cells 这类 HTML 表格专属属性。
export function smartTableColumnsDoc(doc) {
  for (const table of Array.from(doc.querySelectorAll("table"))) {
    if (table.getAttribute("data-col-sized") === "1") continue;
    table.setAttribute("data-col-sized", "1");
    const rows = Array.from(table.querySelectorAll("tr"));
    if (!rows.length) continue;
    const headerCells = rows[0].querySelectorAll("td,th");
    const colCount = headerCells.length;
    if (!colCount) continue;
    const rowLengths = rows.map((row) =>
      Array.from(row.querySelectorAll("td,th")).map(
        (cell) => String(cell.textContent || "").trim().length || 1
      )
    );
    const weights = computeColumnWeights(rowLengths, colCount);
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    if (!totalWeight) continue;
    const colgroup = doc.createElement("colgroup");
    for (let c = 0; c < colCount; c++) {
      const col = doc.createElement("col");
      col.style.width = ((weights[c] / totalWeight) * 100).toFixed(2) + "%";
      colgroup.appendChild(col);
    }
    table.insertBefore(colgroup, table.firstElementChild);
  }
}

export function computeColumnWeights(rowLengths, colCount) {
  const weights = new Array(colCount).fill(4);
  for (const lengths of rowLengths) {
    for (let c = 0; c < Math.min(lengths.length, colCount); c++) {
      weights[c] = Math.max(weights[c], Math.min(lengths[c] || 1, 60));
    }
  }
  return weights;
}

// 分页决策：按元素高度与可用页高切页（不跨块拆分）。
export function computePageBreaks(heights, avail) {
  const pages = [];
  let current = [];
  let used = 0;
  heights.forEach((height, index) => {
    if (current.length && used + height > avail) {
      pages.push(current);
      current = [index];
      used = height;
      return;
    }
    current.push(index);
    used += height;
  });
  if (current.length) pages.push(current);
  return pages;
}

// 双向滚动同步的比例映射：按双方可滚动范围等比例换算 scrollTop，并夹取到
// 合法区间。任一侧不可滚动（max<=0）时返回 0，避免除零。
export function mapScrollRatio(sourceTop, sourceMax, targetMax) {
  const sMax = Number(sourceMax);
  const tMax = Number(targetMax);
  const sTop = Number(sourceTop);
  if (!(sMax > 0) || !(tMax > 0)) return 0;
  if (!(sTop > 0)) return 0;
  const ratio = Math.min(1, Math.max(0, sTop / sMax));
  return Math.round(ratio * tMax);
}

export function buildPreviewCss(config = {}) {
  const f = {
    east_asia_font: "宋体",
    western_font: "Times New Roman",
    body_size_pt: 12,
    body_line_spacing: 1.5,
    body_first_line_chars: 2,
    title_size_pt: 16,
    title_line_spacing: 1.5,
    heading1_size_pt: 16,
    heading2_size_pt: 14,
    heading3_size_pt: 12,
    heading4_size_pt: 12,
    heading_line_spacing: 1.5,
    table_size_pt: 7.5,
    table_line_spacing: 1,
    caption_size_pt: 10.5,
    caption_line_spacing: 1,
    formula_size_pt: 12,
    note_size_pt: 7.5,
    note_line_spacing: 1.2,
    margin_cm: 2.54,
    ...config
  };
  const indent = Number(f.body_first_line_chars);
  const pagePad = Math.round(Number(f.margin_cm || 2.54) * 37.795);
  // Word 的"N 倍行距"按字体的单倍行高计算（宋体/Times 淮 12pt 实测 15.6pt，
  // ≈1.3 倍字号），而浏览器 line-height:N 直接按字号计算。预览的倍数须乘
  // 1.3 才与 Word 行距一致（1.docx 导出 PDF 实测正文行距 23.4pt @12pt/1.5 倍），
  // 否则预览每页容纳行数偏多、页数偏少（毕业论文实测 70 vs 81 页）。
  const lineFactor = 1.3;
  const L = (value, dflt) => {
    const multiple = Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : dflt;
    return Math.round(multiple * lineFactor * 100) / 100;
  };
  return [
    "body{margin:0;padding:34px 0 40px;background:#e3e3e3;color:#1a1a1a;",
    "font-family:'" + String(f.western_font).replace(/'/g, "") + "','" + String(f.east_asia_font).replace(/'/g, "") + "',serif;",
    "font-size:" + ptToPx(f.body_size_pt) + ";line-height:" + L(f.body_line_spacing, 1.5) + ";}",
    ".mew-preview-banner{position:fixed;top:0;left:0;right:0;z-index:9;background:#fff8e1;border-bottom:1px solid #dcc36a;color:#6b5b1e;",
    "font-family:system-ui,sans-serif;font-size:12px;line-height:1.4;padding:5px 14px;text-indent:0;text-align:left;}",
    ".mew-page{width:794px;min-height:1123px;padding:" + pagePad + "px;background:#ffffff;margin:12px auto;box-shadow:0 1px 5px rgba(0,0,0,.28);box-sizing:border-box;position:relative;}",
    ".mew-page-content{min-height:" + (1123 - pagePad * 2) + "px;}",
    ".mew-page-no{position:absolute;bottom:" + Math.round(pagePad / 2.5) + "px;left:0;right:0;text-align:center;color:#4a4a4a;",
    "font-size:" + ptToPx(9) + ";font-family:'" + String(f.western_font).replace(/'/g, "") + "','" + String(f.east_asia_font).replace(/'/g, "") + "',serif;text-indent:0;}",
    "div[data-custom-style] p{text-indent:0;text-align:center;margin:0;}",
    // Word 正文段落段前/段后均为 0（styles 实测 line=360 before=0 after=0），段间距保持一致
    ".mew-page p{margin:0;text-align:justify;text-indent:" + (Number.isFinite(indent) ? indent : 2) + "em;}",
    ".mew-page h1.title{font-size:" + ptToPx(f.title_size_pt) + ";line-height:" + L(f.title_line_spacing, 1.5) + ";}",
    "div[data-custom-style]{text-indent:0;text-align:center;font-size:" + ptToPx(f.caption_size_pt) + ";line-height:" + L(f.caption_line_spacing, 1) + ";margin:2px 0;}",
    ".mew-page figure{margin:10px 0 2px;text-align:center;}.mew-page figure img{max-width:100%;}",
    ".mew-page figcaption{text-indent:0;text-align:center;font-size:" + ptToPx(f.caption_size_pt) + ";line-height:" + L(f.caption_line_spacing, 1) + ";}",
    ".mew-page p:has(>img){text-indent:0;text-align:center;}",
    ".mew-page h1,.mew-page h2,.mew-page h3,.mew-page h4{text-indent:0;font-weight:bold;line-height:" + L(f.heading_line_spacing, 1.5) + ";margin:.8em 0 .4em;}",
    ".mew-page h1{font-size:" + ptToPx(f.heading1_size_pt) + ";text-align:center;}",
    ".mew-page h2{font-size:" + ptToPx(f.heading2_size_pt) + ";}",
    ".mew-page h3{font-size:" + ptToPx(f.heading3_size_pt) + ";}",
    ".mew-page h4{font-size:" + ptToPx(f.heading4_size_pt) + ";}",
    ".mew-page table{width:100%;max-width:100%;table-layout:auto;border-collapse:collapse;margin:8px auto 10px;font-size:" + ptToPx(f.table_size_pt) + ";line-height:" + L(f.table_line_spacing, 1) + ";border-top:2px solid #000;border-bottom:2px solid #000;}",
    ".mew-page th,.mew-page td{border:none;padding:3px 6px;vertical-align:middle !important;text-align:center !important;text-indent:0;min-width:3.5em;word-break:break-word;}",
    ".mew-page thead th{border-bottom:1px solid #000;font-weight:normal;}",
    ".mew-page caption{font-size:" + ptToPx(f.caption_size_pt) + ";line-height:" + L(f.caption_line_spacing, 1) + ";margin-bottom:3px;}",
    ".mew-page math{font-size:" + ptToPx(f.formula_size_pt) + ";font-family:'Cambria Math','STIX Two Math','Times New Roman'," + String(f.east_asia_font).replace(/'/g, "") + ",serif;}",
    ".mew-eq-row{display:flex;align-items:center;margin:6px 0;}",
    ".mew-eq-body{flex:1 1 auto;text-align:center;text-indent:0;}",
    ".mew-eq-no{flex-shrink:0;margin-left:1em;text-indent:0;}",
    ".mew-page mark{padding:0 1px;}",
    // Word 导出后的 Zotero 正文引文为纯蓝、无下划线；文献表保持黑色。
    // 引用条目是真实锚点（<a>），必须显式压掉浏览器默认的下划线与配色。
    ".mew-page span.citation{color:#0000ff;}",
    ".mew-page span.citation a,.mew-page a.mew-cite-item{color:#0000ff;text-decoration:none;}",
    ".mew-page span.citation a:hover,.mew-page a.mew-cite-item:hover{color:#0000ff;text-decoration:none;}",
    ".mew-page p.mew-table-note{font-size:" + ptToPx(f.note_size_pt) + ";line-height:" + L(f.note_line_spacing, 1.2) + ";color:#2a2a2a;}",
    ".mew-page .mew-xref{cursor:pointer;}",
    ".mew-page .mew-xref{text-decoration:none;}",
    ".mew-page .mew-xref:hover{text-decoration:underline;text-decoration-color:#888;}",
    ".mew-flash{background:#fff3a3;outline:2px solid #f59e0b;outline-offset:2px;transition:background .8s ease,outline-color .8s ease;}",
    "div#refs{text-indent:0;}",
    "div#refs p,div#refs .csl-entry{padding-left:2em;text-indent:-2em;margin:0 0 .3em;text-align:justify;}",
    // 打印 / 导出 PDF：隐藏界面元素、每张 A4 纸独占一页。打印页高必须用
    // 297mm 与 @page 精确相等——用 1123px 会让每页多出约 0.5px，逐页累积
    // 后 PDF 分割线漂移、出现窄条空白页。末页取消 break-after，避免多出
    // 一张空白尾页。
    "@media print{body{background:#ffffff;padding:0;}.mew-preview-banner{display:none !important;}",
    ".mew-page{width:210mm;min-height:0;height:297mm;margin:0;box-shadow:none;page-break-after:always;break-after:page;overflow:hidden;}",
    ".mew-page:last-of-type{page-break-after:auto;break-after:auto;}}",
    "@page{size:A4;margin:0;}"
  ].join("");
}

export function buildPreviewDocument(bodyHtml, css, banner, sourcePath) {
  const safePath = String(sourcePath || "").replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>" + safePath +
    "</title><style>" + css + "</style></head><body><div class=\"mew-preview-banner\">" + banner +
    "</div>" + bodyHtml + "</body></html>";
}

// 文献库与 CSL 解析顺序：笔记 frontmatter → Pandoc Reference List 设置。
export function resolveBibliographyConfig(frontmatter, vaultRoot) {
  let bibliography = typeof frontmatter.bibliography === "string" ? frontmatter.bibliography.trim() : "";
  let csl = typeof frontmatter.csl === "string" ? frontmatter.csl.trim() : "";
  if ((!bibliography || !csl)) {
    try {
      const refListSettingsPath = path.join(
        vaultRoot, ".obsidian", "plugins", "obsidian-pandoc-reference-list", "data.json"
      );
      if (fs.existsSync(refListSettingsPath)) {
        const refSettings = JSON.parse(fs.readFileSync(refListSettingsPath, "utf8"));
        if (!bibliography && typeof refSettings.pathToBibliography === "string" && refSettings.pathToBibliography.trim()) {
          bibliography = refSettings.pathToBibliography.trim();
        }
        if (!csl && typeof refSettings.cslStylePath === "string" && refSettings.cslStylePath.trim()) {
          csl = refSettings.cslStylePath.trim();
        }
      }
    } catch { /* 引用插件设置不可读时跳过兜底 */ }
  }
  const absolute = (raw) => {
    if (!raw) return "";
    const abs = path.isAbsolute(raw) ? raw : path.join(vaultRoot, raw);
    return fs.existsSync(abs) ? abs : "";
  };
  return { bibliography: absolute(bibliography), csl: absolute(csl) };
}
