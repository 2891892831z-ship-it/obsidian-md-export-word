// @ts-nocheck
// 预览面板的逻辑层（不依赖 Obsidian）：
// - Pandoc 输出的全部后处理（编号注入、语言修正、表注样式、EN 表题合并、
//   公式行重排、内联对齐清理）
// - 编号计算、图片内联、分页与列宽决策
// - 预览文档组装与样式生成
// DOM 操作使用标准 DOM API（测试环境用 linkedom），文件读取用 node:fs。
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { DEFAULT_WESTERN_FONT, effectiveEastAsiaFont } from "./export-fonts";
import { PAGE_MARGIN_SIDES, pageMarginsCm } from "./page-margins";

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
export function ptToPx(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n * (4 / 3) * 10) / 10 + "px" : "";
}

export function isChineseEntry(text) {
  const value = String(text || "");
  const han = (value.match(/[一-鿿㐀-䶿]/g) || []).length;
  return value.length > 0 && han / value.length >= 0.08;
}

// 从 .bib 文本解析每条文献的 langid/language 字段（Better BibTeX 从
// Zotero 的「语言」字段导出，如 english/chinese）。返回 citekey → 原始值。
// 只做字段级正则，不引入完整 bib 解析器；key 一律按小写存取。
export function parseBibLanguages(bibText) {
  const map = new Map();
  const text = String(bibText || "");
  const headRe = /@([A-Za-z]+)\s*\{\s*([^,\s]+)\s*,/g;
  const heads = [];
  let m;
  while ((m = headRe.exec(text))) {
    heads.push({ type: m[1].toLowerCase(), key: m[2], start: m.index });
  }
  for (let i = 0; i < heads.length; i++) {
    const entry = heads[i];
    if (["comment", "string", "preamble"].includes(entry.type)) continue;
    const body = text.slice(entry.start, i + 1 < heads.length ? heads[i + 1].start : text.length);
    const field = body.match(/(?:^|\r?\n\s*)(?:language|langid)\s*=\s*[{\s"]*([^\s}",]+)/i);
    if (field) map.set(entry.key.toLowerCase(), field[1]);
  }
  return map;
}

// 条目语言归类，供 等/et al. 判定：优先 Zotero 语言字段（用户明确要求以
// Zotero 元数据为准，不做字符猜测）；字段缺失时退回与 Word 导出一致的
// 汉字占比推断。返回 "zh" | "west"。
export function entryLanguageType(langRaw, text) {
  const lang = String(langRaw || "").trim().toLowerCase();
  if (/^(?:(?:zh|zho|chi|cmn|yue|cn)(?:[-_]|$)|chinese$|中文$|汉语$|漢語$|普通话$|普通話$)/.test(lang)) return "zh";
  if (lang) return "west";
  return isChineseEntry(text) ? "zh" : "west";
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
      if (!map || map.has(match[2])) continue;
      // tbl 标签只在表题行计数：写在表头/表体单元格里的游离标签
      //（如 | [井号]{#tbl:xxx} |）pandoc-crossref 不会编号，这里若也计数，
      // 后续所有中文表号会整体 +1、与导出 Word 不一致。
      if (match[1] === "tbl" && !isTableCaptionLine(line)) continue;
      map.set(match[2], map.size + 1);
    }
  }
  return maps;
}

// 表题行判定：以 ":" 开头（pandoc 表题前缀）且非 ":::" 围栏块；
// 也接受 "Table:" / "表:" 前缀的写法。
export function isTableCaptionLine(line) {
  const trimmed = String(line || "").trim();
  if (!trimmed.startsWith(":")) return false;
  if (trimmed.startsWith(":::")) return false;
  return true;
}

// 收集源文档的表题行（文本 + key），供表题与编号按内容配对，
// 不依赖"第 k 个题注 ↔ 第 k 个标签"的位置假设。
export function collectTableCaptions(source) {
  const out = [];
  const lines = String(source || "").split(/\r?\n/);
  let inFence = false;
  let fenceMark = "";
  let inFrontmatter = (lines[0] || "").trim() === "---";
  const re = /^[ \t]*:([^:\n][^\n]*?)\s*\{#tbl:([A-Za-z0-9:_-]+)\}\s*$/;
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
    const m = re.exec(line);
    if (m) out.push({ key: m[2], text: m[1].trim() });
  }
  return out;
}

// 游离的 tbl 标签：出现在非题注行（典型：表头单元格内联属性）。这些表
// 没有题注，pandoc-crossref 不编号，预览也不编号——但作者多半是想给表
// 加编号的，点名提醒。
export function findOrphanTableLabels(source) {
  const captionKeys = new Set(collectTableCaptions(source).map((c) => c.key));
  const orphans = new Set();
  const lines = String(source || "").split(/\r?\n/);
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
    if (inFence || isTableCaptionLine(line)) continue;
    const re = /\{#tbl:([A-Za-z0-9:_-]+)\}/g;
    let m;
    while ((m = re.exec(line))) orphans.add(m[1]);
  }
  return [...orphans];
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

export function renderCrossReferences(html, targets, numbers, titles) {
  const replace = (part, attribute) => part.replace(PLACEHOLDER_PATTERN, (match, index) => {
    const target = targets[Number(index)];
    if (!target) return match;
    const { kind, id, refOnly } = target;
    const number = numbers[kind]?.get(id);
    if (number == null) return "";
    const text = refOnly ? String(number) : titles[kind] + " " + number;
    const escaped = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    if (attribute) return escaped.replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    if (kind === "eq") return '<span class="mew-eq-anchor" data-eqid="' + id + '">' + escaped + "</span>";
    return '<a href="#' + kind + ':' + id + '" class="mew-xref" data-kind="' + kind
      + '" data-id="' + id + '">' + escaped + "</a>";
  });
  // Pandoc duplicates figure captions into image alt attributes. Links belong
  // in the visible caption, while alt/title attributes must stay plain text.
  return html.replace(/<!--[\s\S]*?-->|<\/?[A-Za-z](?:[^"'<>]|"[^"]*"|'[^']*')*>|[^<]+|</g, part => {
    if (!part.includes("MEXWRREF")) return part;
    if (part.startsWith("<")) {
      return part.replace(/(\s(?:alt|title)=)("[^"]*"|'[^']*')/gi,
        (_match, name, value) => name + replace(value, true));
    }
    return replace(part, false);
  });
}

export function normalizeLocalPreviewImagePaths(source, vaultRoot, sourceDir) {
  let fence = "";
  let metadata = /^\uFEFF?---[ \t]*\r?\n/.test(source);
  let displayMath = false;
  return source.split(/(\r?\n)/).map((line, index) => {
    if (index % 2) return line;
    if (metadata) {
      if (index && /^(?:---|\.\.\.)[ \t]*$/.test(line)) metadata = false;
      return line;
    }
    const delimiter = /^ {0,3}(\x60{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (delimiter?.[1].startsWith(fence) && !delimiter[2].trim()) fence = "";
      return line;
    }
    if (line.trim() === "$$") {
      displayMath = !displayMath;
      return line;
    }
    if (displayMath) return line;
    if (delimiter) {
      fence = delimiter[1];
      return line;
    }
    // Anchor at the final image delimiter because a local filename can contain
    // unbalanced parentheses. Confirm the entire destination exists on disk.
    return line.replace(/^( {0,3}!\[.*\]\()([^<>]*[()][^<>]*)(\)(?:[ \t]*\{[^{}]*\})?[ \t]*)$/,
      (match, start, destination, end) => resolveVaultPath(vaultRoot, destination, sourceDir)
        ? start + destination.replace(/\(/g, "%28").replace(/\)/g, "%29") + end
        : match);
  }).join("");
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

export function parsePreviewImageWidth(value: string): number | undefined {
  const match = value.normalize("NFKC").trim().match(/^(\d+(?:[.,]\d+)?|[.,]\d+)\s*(%|x|×|倍)?$/i);
  if (!match) return;
  const amount = Number(match[1].replace(",", "."));
  const width = match[2] && match[2] !== "%" ? amount * 100 : amount;
  if (width > 0 && Number.isFinite(width)) return Number(width.toPrecision(12));
}

// Index standalone figures before local filenames are rewritten to resource URLs.
export function applyPreviewImageWidths(doc, widths, naturalSizes) {
  const occurrences = new Map();
  for (const image of Array.from(doc.querySelectorAll("img"))) {
    const figure = image.closest("figure");
    const paragraph = image.closest("p");
    const standalone = paragraph && !paragraph.textContent.trim()
      && paragraph.querySelectorAll("img").length === 1;
    if ((!figure && !standalone && image.parentElement !== doc.body) || image.closest("table")) continue;

    const src = image.getAttribute("src") || "";
    const fingerprint = createHash("sha256").update(JSON.stringify([figure?.id || "", src])).digest("hex");
    const index = (occurrences.get(fingerprint) || 0) + 1;
    occurrences.set(fingerprint, index);
    const key = fingerprint + "-" + index;
    image.dataset.mewImageKey = key;
    image.tabIndex = 0;
    image.setAttribute("aria-haspopup", "menu");
    const width = widths?.get(key) ?? 100;
    image.toggleAttribute("data-mew-image-oversize", width > 100);
    image.style.width = width + "%";
    image.style.maxWidth = width > 100 ? "calc(100% + var(--mew-image-overflow))" : width + "%";
    image.style.height = "auto";
    const size = naturalSizes?.get(key);
    if (size) image.style.aspectRatio = "auto " + size[0] + " / " + size[1];
  }
}

// Keep the HTML small by passing local images to the renderer as resource URLs.
export function resolvePreviewImages(doc, sourcePath, vaultRoot, makeResourceUrl) {
  const sourceDir = path.join(vaultRoot, path.dirname(sourcePath));
  const urls = new Map();
  for (const image of Array.from(doc.images || doc.querySelectorAll("img"))) {
    const resolved = resolveVaultPath(vaultRoot, image.getAttribute("src"), sourceDir);
    if (!resolved) continue;
    if (!urls.has(resolved)) urls.set(resolved, makeResourceUrl(resolved));
    const url = urls.get(resolved);
    if (url) image.setAttribute("src", url);
  }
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
      const separator = /[A-Za-z.]$/.test(titles.fig) ? " " : "";
      return "<figure id=\"fig:" + id + "\">" + middle + "<figcaption" + figAttr + ">" + titles.fig + separator + number + " ";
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
// 配对策略：优先按题注文本与源文档表题行配对（tableCaptions，由
// collectTableCaptions 生成）——某张表缺题注时不会让后续编号错位；
// 匹配不到再按位置兜底（旧行为）。
export function applyTableCaptions(html, numbers, titles, enTableCaptions, tableCaptions) {
  const tblEntries = [...numbers.tbl.entries()];
  const norm = (s) => String(s || "").replace(/<[^>]*>/g, "").replace(/\s+/g, "");
  const byText = (tableCaptions || []).map((c) => ({ key: c.key, norm: norm(c.text) }));
  const usedKeys = new Set();
  let captionIndex = 0;
  const resolveEntry = (originalCaption) => {
    const text = norm(originalCaption);
    if (byText.length && text.length >= 2) {
      for (const candidate of byText) {
        if (usedKeys.has(candidate.key) || !candidate.norm) continue;
        if (candidate.norm === text || candidate.norm.startsWith(text) || text.startsWith(candidate.norm)) {
          usedKeys.add(candidate.key);
          const no = numbers.tbl.get(candidate.key);
          if (no == null) return null; // 文本对上了但编号表没有它：宁可不编号也不错位
          return [candidate.key, no];
        }
      }
    }
    const entry = tblEntries[captionIndex];
    return entry ? entry : null;
  };
  return html.replace(/<caption>([\s\S]*?)<\/caption>/g, (_m, originalCaption) => {
    const entry = resolveEntry(originalCaption);
    captionIndex++;
    if (!entry) return _m;
    const orderNo = entry[1];
    const original = String(originalCaption).trim();
    // 原题名已含表号（如「表14 xxx」）则不再重复添加前缀。
    const prefix = /表\s*\d+/.test(original) ? "" : titles.tbl + " " + orderNo + " ";
    // EN 块的手写编号（如 Table 15）可能因文档历史编辑与本地顺序号错位，
    // 统一改写为本地顺序编号，保证中英文编号一致。
    const en = enTableCaptions[captionIndex - 1];
    const enFixed = en ? en.replace(/Table \d+/g, "Table " + orderNo) : "";
    const enHtml = enFixed ? "<br>" + enFixed : "";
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
    node.nodeValue = (node.nodeValue || "").replace(
      /(?:\[?-\[?)?@(fig|tbl|eq):([A-Za-z0-9:_-]+)\]?/g,
      (match, kind, id) => {
        const map = maps[kind];
        const number = map ? map.get(id) : null;
        if (number == null) return match;
        const label = labels[kind] || "";
        // 减号引用（[-@fig:id]）只出编号；判据是 @ 前的 [- 前缀，
        // 不能看整串是否含 "-"——id 里的连字符（如 basement-granite）会误判。
        return /^\[-\[?@/.test(match) ? String(number) : label + " " + number;
      }
    );
  }
}

// Apply text edits across nested CSL spans without replacing links or inline styles.
function editCitationText(element, findEdits) {
  const walker = element.ownerDocument.createTreeWalker(element, 4);
  const runs = [];
  let text = "";
  let node;
  while ((node = walker.nextNode())) {
    if (!node.nodeValue) continue;
    runs.push({ node, start: text.length, end: text.length + node.nodeValue.length });
    text += node.nodeValue;
  }
  for (const { index, length, replacement } of findEdits(text).reverse()) {
    const end = index + length;
    for (const run of runs) {
      if (run.end <= index) continue;
      if (run.start >= end) break;
      const left = Math.max(0, index - run.start);
      const right = Math.min(run.end, end) - run.start;
      run.node.nodeValue = run.node.nodeValue.slice(0, left)
        + (run.start <= index ? replacement : "") + run.node.nodeValue.slice(right);
    }
  }
}

const CHINESE_OMISSION = /(?<![^\s,，、(（\p{L}])等(?=\s*(?:[,，.．。;；()（）]|[12]\d{3}\b|$))[.．。]?/gu;
const WESTERN_OMISSION = /\bet\s+al\./gi;

export function fixCitationLanguageDoc(doc, langMap) {
  const english = /^en(?:[-_]|$)/i.test(doc.documentElement?.getAttribute("lang") || "");
  const entryLanguage = (key, text) => {
    try { key = decodeURIComponent(key); } catch { /* Keep the original key. */ }
    return entryLanguageType(langMap?.get(key.toLowerCase()),
      text.replace(CHINESE_OMISSION, "").replace(WESTERN_OMISSION, ""));
  };
  const omissionEdits = (text, type, offset = 0) => Array.from(
    text.matchAll(type === "zh" ? WESTERN_OMISSION : CHINESE_OMISSION),
    match => ({
      index: offset + match.index, length: match[0].length,
      replacement: type === "zh" ? "等" : (/\p{L}/u.test(text[match.index - 1] || "") ? " et al." : "et al.")
    })
  );
  for (const element of doc.querySelectorAll("#refs .csl-entry")) {
    const key = (element.closest('[id^="ref-"]')?.id || "").slice(4);
    editCitationText(element, text => {
      // The first author–year delimiter bounds the author list in author-date styles.
      const year = /(?:^|[\s,，.(（])(?:[12]\d{3}[a-z]?|n\.\s*d\.)(?=[\s.,，)）]|$)/i.exec(text);
      const authors = year && year.index > 0 ? text.slice(0, year.index) : text;
      return omissionEdits(authors, english ? "west" : entryLanguage(key, text));
    });
  }
  for (const citation of doc.querySelectorAll(".citation")) {
    if (english) {
      editCitationText(citation, text => omissionEdits(text, "west"));
      editCitationText(citation, text => Array.from(text.matchAll(/[（(]\s*|\s*[）)]/gu), match => {
        const opens = /^[（(]/u.test(match[0]);
        const afterAuthor = opens && /\bet al\.$/i.test(text.slice(0, match.index));
        return { index: match.index, length: match[0].length, replacement: opens ? (afterAuthor ? " (" : "(") : ")" };
      }).filter(edit => text.slice(edit.index, edit.index + edit.length) !== edit.replacement));
      continue;
    }
    const anchors = Array.from(citation.querySelectorAll('a[href^="#ref-"]'));
    for (const anchor of anchors) {
      const key = anchor.getAttribute("href").slice(5);
      editCitationText(anchor, text => omissionEdits(text, entryLanguage(key, text)));
    }
    if (anchors.length) continue;
    const keys = (citation.getAttribute("data-cites") || "").trim().split(/\s+/);
    editCitationText(citation, text => {
      const segments = Array.from(text.matchAll(/[^;；]+/gu));
      return segments.flatMap((segment, index) => omissionEdits(segment[0],
        entryLanguage(keys.length === segments.length ? keys[index] : "", segment[0]), segment.index));
    });
  }
}

// 智能列宽：按各列内容长度分配表格宽度，避免短列被压成一字一行。
// 只用通用 DOM API，不用 table.rows/cells 这类 HTML 表格专属属性。
export function smartTableColumnsDoc(doc) {
  for (const table of Array.from(doc.querySelectorAll("table"))) {
    if (table.getAttribute("data-col-sized") === "1") continue;
    table.setAttribute("data-col-sized", "1");
    if (table.querySelector(":scope > colgroup")) continue;
    const rows = Array.from(table.querySelectorAll(":scope > thead > tr, :scope > tbody > tr, :scope > tfoot > tr, :scope > tr"));
    if (!rows.length) continue;
    const colCount = Math.max(...rows.map(row => Array.from(row.children).reduce((sum, cell) =>
      sum + (Number(cell.getAttribute("colspan")) || 1), 0)));
    if (!colCount) continue;
    const rowLengths = rows.map((row) =>
      Array.from(row.querySelectorAll(":scope > td, :scope > th")).map(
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
    const caption = table.querySelector(":scope > caption");
    table.insertBefore(colgroup, caption ? caption.nextElementSibling : table.firstElementChild);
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
export function computePageBreaks(heights, avail, isHeading) {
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
  // 孤行控制：页尾悬挂的标题（如 Abstract/章节标题独占页底、正文被分到
  // 下一页）随正文一起移到下一页开头；连续标题链逐个上移。
  if (typeof isHeading === "function") {
    for (let p = 0; p < pages.length - 1; p++) {
      while (pages[p].length && isHeading(pages[p][pages[p].length - 1])) {
        pages[p + 1].unshift(pages[p].pop());
      }
    }
  }
  // 标题链整体上移可能把某页清空（如首页只有大标题+摘要标题、正文放不下
  // 时的场景）：空页丢弃，避免渲染出一页纯空白。
  for (let p = pages.length - 1; p >= 0; p--) {
    if (!pages[p].length) pages.splice(p, 1);
  }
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

function quoteCssFont(font: string): string {
  return "'" + font.replace(/['\\<\n\r\f]/g, char => `\\${char.charCodeAt(0).toString(16)} `) + "'";
}

export function buildPreviewCss(config = {}) {
  const f = {
    western_font: DEFAULT_WESTERN_FONT,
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
    ...config
  };
  const indent = Number(f.body_first_line_chars);
  const margins = pageMarginsCm(config);
  const padding = PAGE_MARGIN_SIDES.map(side => margins[side] + "cm").join(" ");
  const imageOverflow = 2 * Math.min(margins.left, margins.right);
  // 英文稿首行缩进按两个半角字符（1em，与正式导出 1.5.4 行为一致），
  // 中文稿两个全角汉字（2em）。
  const indentChars = Number.isFinite(indent) && indent >= 0 ? indent : 2;
  const textIndent = (f.doc_language === "en" ? indentChars / 2 : indentChars) + "em";
  const westernFont = quoteCssFont(f.western_font || DEFAULT_WESTERN_FONT);
  const eastAsiaFont = quoteCssFont(effectiveEastAsiaFont(f, f.doc_language === "en"));
  const textFonts = westernFont + "," + eastAsiaFont + ",serif";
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
    "font-family:" + textFonts + ";",
    "font-size:" + ptToPx(f.body_size_pt) + ";line-height:" + L(f.body_line_spacing, 1.5) + ";}",
    // 横幅不悬浮：随内容滚动。此前 position:fixed 让横幅永远钉在面板
    // 顶部，文档滚到中部时横幅仍在"顶部"，用户会误以为标题/摘要丢失。
    ".mew-preview-banner{position:static;background:#fff8e1;border-bottom:1px solid #dcc36a;color:#6b5b1e;",
    "font-family:system-ui,sans-serif;font-size:12px;line-height:1.4;padding:5px 14px;text-indent:0;text-align:left;}",
    ".mew-page{width:794px;min-height:1123px;padding:" + padding + ";background:#ffffff;margin:12px auto;box-shadow:0 1px 5px rgba(0,0,0,.28);box-sizing:border-box;position:relative;}",
    ".mew-page-content{min-height:calc(1123px - " + margins.top + "cm - " + margins.bottom + "cm);}",
    ".mew-page-content{--mew-image-overflow:calc(" + imageOverflow + "cm - 2px);}",
    ".mew-page[data-mew-landscape]{width:1123px;min-height:794px;}",
    ".mew-page[data-mew-landscape]>.mew-page-content{min-height:calc(794px - " + margins.top + "cm - " + margins.bottom + "cm);}",
    ".mew-page-no{position:absolute;bottom:" + (margins.bottom / 2.5) + "cm;left:0;right:0;text-align:center;color:#4a4a4a;",
    "font-size:" + ptToPx(9) + ";font-family:" + textFonts + ";text-indent:0;}",
    "div[data-custom-style] p{text-indent:0;text-align:center;margin:0;}",
    // Word 正文段落段前/段后均为 0（styles 实测 line=360 before=0 after=0），段间距保持一致
    ".mew-page p{margin:0;text-align:justify;text-indent:" + textIndent + ";}",
    // 跨页段落的续段（下一页开头那半段）不带首行缩进，与 Word 一致
    ".mew-page p.mew-p-cont{text-indent:0;}",
    ".mew-page p.mew-p-break{text-align-last:justify;}",
    ".mew-page h1.title{text-align:center;font-size:" + ptToPx(f.title_size_pt) + ";line-height:" + L(f.title_line_spacing, 1.5) + ";}",
    "div[data-custom-style]{text-indent:0;text-align:center;font-size:" + ptToPx(f.caption_size_pt) + ";line-height:" + L(f.caption_line_spacing, 1) + ";margin:0;}",
    ".mew-page figure{margin:0;text-align:center;}",
    ".mew-page figure img,.mew-page p>img:only-child,.mew-page-content>img,.mew-page img[data-mew-image-key]{max-width:100%;height:auto;}",
    ".mew-page figcaption{text-indent:0;text-align:center;font-size:" + ptToPx(f.caption_size_pt) + ";line-height:" + L(f.caption_line_spacing, 1) + ";}",
    ".mew-page img[data-mew-image-key]{cursor:context-menu;}",
    ".mew-page img[data-mew-image-oversize]{display:block;position:relative;left:50%;transform:translateX(-50%);}",
    ".mew-page img[data-mew-image-key]:focus-visible{outline:2px solid #315ee8;outline-offset:2px;}",
    ".mew-page p:has(>img,>a>img[data-mew-image-key]){text-indent:0;text-align:center;}",
    ".mew-page h1,.mew-page h2,.mew-page h3,.mew-page h4{text-indent:0;font-weight:bold;line-height:" + L(f.heading_line_spacing, 1.5) + ";margin:0;}",
    ".mew-page h1{font-size:" + ptToPx(f.heading1_size_pt) + ";text-align:left;}",
    ".mew-page h2{font-size:" + ptToPx(f.heading2_size_pt) + ";}",
    ".mew-page h3{font-size:" + ptToPx(f.heading3_size_pt) + ";}",
    ".mew-page h4{font-size:" + ptToPx(f.heading4_size_pt) + ";}",
    ".mew-page table{width:100%;max-width:100%;table-layout:auto;border-collapse:collapse;margin:0 auto;font-size:" + ptToPx(f.table_size_pt) + ";line-height:" + L(f.table_line_spacing, 1) + ";border-top:2px solid #000;border-bottom:2px solid #000;}",
    ".mew-page th,.mew-page td{border:none;padding:3px 6px;vertical-align:middle !important;text-align:center !important;text-indent:0;min-width:3.5em;word-break:break-word;}",
    ".mew-page thead th{border-bottom:1px solid #000;font-weight:normal;}",
    "@media screen{.mew-table-selected th,.mew-table-selected td{box-shadow:inset -1px -1px #b3bdcc;}" +
      ".mew-table-guides{position:absolute;z-index:2;pointer-events:none;}" +
      ".mew-table-grip{position:absolute;top:0;height:100%;width:20px;transform:translateX(-50%);pointer-events:auto;cursor:col-resize;touch-action:none;}" +
      ".mew-table-grip::before{content:'';position:absolute;top:0;bottom:0;left:calc(50% - .5px);border-left:1px dashed #7d95b7;}" +
      ".mew-table-grip::after{content:'';position:absolute;top:4px;left:calc(50% - 4px);width:8px;height:12px;border:1px solid #7d95b7;border-radius:3px;background:white;}" +
      ".mew-table-grip:is(:hover,:focus-visible,.mew-table-dragging){background:#376bc233;outline:0;}" +
      ".mew-table-grip:is(:hover,:focus-visible,.mew-table-dragging)::before{border-left:2px solid #376bc2;}}",
    ".mew-page caption{text-indent:0;text-align:center;font-size:" + ptToPx(f.caption_size_pt) + ";line-height:" + L(f.caption_line_spacing, 1) + ";margin-bottom:0;}",
    ".mew-page math{font-size:inherit;font-family:'Cambria Math','STIX Two Math','Times New Roman'," + eastAsiaFont + ",serif;}",
    '.mew-page math[display="block"]{font-size:' + ptToPx(f.formula_size_pt) + ";}",
    ".mew-eq-row{display:flex;align-items:center;margin:0;}",
    ".mew-eq-body{flex:1 1 auto;text-align:center;text-indent:0;}",
    ".mew-eq-no{flex-shrink:0;margin-left:1em;text-indent:0;}",
    ".mew-page mark{padding:0 1px;}",
    // Word 导出后的 Zotero 正文引文为纯蓝、无下划线；文献表保持黑色。
    // 引用条目是真实锚点（<a>），必须显式压掉浏览器默认的下划线与配色。
    ".mew-page span.citation{color:#0000ff;}",
    f.doc_language === "en" ? ".mew-page .citation,.mew-page .citation a{font-family:" + westernFont + ",serif;}" : "",
    ".mew-page span.citation a,.mew-page a.mew-cite-item{color:#0000ff;text-decoration:none;}",
    ".mew-page span.citation a:hover,.mew-page a.mew-cite-item:hover{color:#0000ff;text-decoration:none;}",
    ".mew-page p.mew-table-note{font-size:" + ptToPx(f.note_size_pt) + ";line-height:" + L(f.note_line_spacing, 1.2) + ";color:#2a2a2a;}",
    ".mew-page .mew-xref{cursor:pointer;}",
    ".mew-page .mew-xref{text-decoration:none;}",
    ".mew-page .mew-xref:hover{text-decoration:underline;text-decoration-color:#888;}",
    ".mew-flash{background:#fff3a3;outline:2px solid #f59e0b;outline-offset:2px;transition:background .8s ease,outline-color .8s ease;}",
    "div#refs{text-indent:0;}",
    ".mew-page .mew-bibliography-entry{--mew-hanging-indent:2em;padding-left:var(--mew-hanging-indent);text-indent:calc(0px - var(--mew-hanging-indent));margin:0 0 .3em;text-align:justify;overflow-wrap:anywhere;}",
    ".mew-page .mew-bibliography-latin{--mew-hanging-indent:1em;}",
    // 打印 / 导出 PDF：隐藏界面元素、每张 A4 纸独占一页。打印页高必须用
    // 297mm 与 @page 精确相等——用 1123px 会让每页多出约 0.5px，逐页累积
    // 后 PDF 分割线漂移、出现窄条空白页。末页取消 break-after，避免多出
    // 一张空白尾页。
    "@media print{body{background:#ffffff;padding:0;}.mew-preview-banner{display:none !important;}",
    ".mew-page{width:210mm;min-height:0;height:297mm;margin:0;box-shadow:none;page-break-after:always;break-after:page;overflow:hidden;}",
    "body>.mew-page[data-mew-landscape]{page:mew-landscape;width:297mm;min-height:0;height:210mm;}",
    ".mew-page:last-of-type{page-break-after:auto;break-after:auto;}}",
    "@page{size:A4;margin:0;}@page mew-landscape{size:A4 landscape;margin:0;}"
  ].join("");
}

export function buildPreviewDocument(bodyHtml, css, banner, sourcePath, documentLanguage) {
  const safePath = String(sourcePath || "").replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const lang = documentLanguage === "en" ? "en-US" : "zh-CN";
  return "<!DOCTYPE html><html lang=\"" + lang + "\"><head><meta charset=\"utf-8\"><title>" + safePath +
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

// 引用样式路径解析（跨机器回退）。frontmatter 里常写死绝对路径
//（如 C:/Users/<某人>/Zotero/styles/xxx.csl），换一台机器就不存在，
// 直接传给 pandoc 会"not found in resource path"并让整个预览失败。
// 按优先级找第一个真实存在的：① 原样（绝对）或库内相对路径；
// ② 库根目录下同名文件；③ 本机用户 Zotero 样式目录（~/Zotero/styles/）。
// 都没有返回 ""，调用方降级为不带 --csl 渲染并提示。
export function resolveStylePath(rawPath, vaultRoot, homedir) {
  const value = String(rawPath || "").trim();
  if (!value) return "";
  const base = value.replace(/[\\/]+$/, "").split(/[\\/]/).pop();
  const home = homedir || (typeof os.homedir === "function" ? os.homedir() : "");
  const candidates = [];
  if (path.isAbsolute(value)) candidates.push(value);
  else candidates.push(path.join(String(vaultRoot || ""), value));
  if (home) candidates.push(path.join(home, "Zotero", "styles", base));
  for (const candidate of candidates) {
    try {
      if (candidate && fs.existsSync(candidate)) return candidate;
    } catch { /* 探测失败继续下一个候选 */ }
  }
  return "";
}

// pandoc 兼容样式回退：个别嵌套 CSL（Zotero citeproc-js 可渲染）pandoc
// 会报 CiteprocParseError。同目录存在 "<名字>-pandoc.csl" 时返回它。
export function pandocStyleFallback(stylePath) {
  const value = String(stylePath || "").trim();
  if (!value || /-pandoc\.csl$/i.test(value)) return "";
  const dir = path.dirname(value);
  const base = path.basename(value, path.extname(value));
  const candidate = path.join(dir, base + "-pandoc.csl");
  try {
    return fs.existsSync(candidate) ? candidate : "";
  } catch {
    return "";
  }
}

import { BUNDLED_GBT_PANDOC_CSL } from "./bundled-style";

// 内置兼容样式落盘：把随插件分发的 pandoc 兼容 GB/T 样式写到临时目录，
// 返回路径。作为引用样式的最终回退（frontmatter 样式缺失或 pandoc 无法
// 解析时），保证任何机器都能渲染引用。
export function ensureBundledPandocStyle(workDir) {
  try {
    fs.mkdirSync(workDir, { recursive: true });
    const file = path.join(workDir, "JM-Chinese-GB7714-2015-author-date-QN-both-pandoc.csl");
    fs.writeFileSync(file, BUNDLED_GBT_PANDOC_CSL, "utf8");
    return file;
  } catch {
    return "";
  }
}

// Use the manuscript's opening title when present. Notes beginning with a
// section such as the abstract can still supply their title in frontmatter.
export function buildDocTitleHtml(frontmatter, bodyHtml) {
  const title = String((frontmatter || {}).title || "").trim();
  if (/<h1(?=[\s>])/i.test(bodyHtml)) {
    const doc = new DOMParser().parseFromString("<html><body>" + bodyHtml + "</body></html>", "text/html");
    const heading = Array.from(doc.body.children).find(element => element.tagName === "H1");
    if (heading) {
      const text = heading.textContent.replace(/\s+/g, " ").trim();
      if (text && (!isArticleSectionHeading(text) || text === title)) {
        heading.classList.add("title");
        return doc.body.innerHTML;
      }
    }
  }
  if (!title) return bodyHtml;
  const escaped = title.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return '<h1 class="title">' + escaped + "</h1>\n" + String(bodyHtml || "");
}

export function isArticleSectionHeading(title: string): boolean {
  return /^(?:第\s*[零〇一二三四五六七八九十百千\d]+\s*[章节篇部]|chapter\s*\d+|chapter\s+[ivxlcdm]+\b)/i.test(title)
    || /^\d{1,3}(?:\.\d+)*(?:\s+|[.．、)）]\s*)(?=\p{L})/u.test(title)
    || isChineseAbstractHeading(title)
    || /^(?:英文\s*摘\s*要|(?:english\s+)?abstract)\s*[:：]?$/i.test(title.trim())
    || /^(?:引言|introduction|绪论|背景|background|方法|methods|结果|results|讨论|discussion|结论|conclusions?|目录|contents|致谢|acknowledg(?:e)?ments|参考文献|references?|bibliography)$/i.test(title);
}

export function isChineseAbstractHeading(title: string): boolean {
  return /^(?:中文\s*)?摘\s*要\s*[:：]?$/.test(title.trim());
}

// 文档语言判定（与正式导出口径一致：frontmatter lang → en-doc 类 →
// 中西文字符比例）。预览据此决定首行缩进宽度：英文稿两个半角字符
// （1em），中文稿两个全角汉字（2em）。
export function detectDocumentLanguage(source, frontmatter) {
  const fm = frontmatter || {};
  if (typeof fm.lang === "string" && fm.lang.trim()) {
    return fm.lang.trim().toLowerCase().startsWith("en") ? "en" : "zh";
  }
  const classes = Array.isArray(fm.cssclasses)
    ? fm.cssclasses
    : typeof fm.cssclasses === "string"
      ? [fm.cssclasses]
      : [];
  if (classes.some((c) => String(c).trim() === "en-doc")) return "en";
  const body = String(source || "")
    .replace(/^---\r?\n[\s\S]*?\r?\n---/, "")
    .replace(/```[\s\S]*?```|~~~[\s\S]*?~~~/g, "")
    .replace(/!\[[^\r\n]*|\[@[^\]]*\]|https?:\/\/\S+|<[^>]*>/g, "")
    .slice(0, 30000);
  const han = (body.match(/[\p{Script=Han}]/gu) || []).length;
  const latin = (body.match(/[A-Za-z]/g) || []).length;
  return latin >= 40 && han / (han + latin) < 0.15 ? "en" : "zh";
}

// 图片换页自动回填（与正式导出 1.4.3 行为一致）：下一页以图开头、当前页
// 页底还有成块空白时，把图片后面的连续正文段提前到当前页填补（不跨
// 标题/表格/公式/另一张图）。pages 原地修改并返回。
// info(i) 返回 { figure: 是否图片块, filler: 是否可作为回填正文 }。
export function backfillFigureGaps(pages, heights, avail, info) {
  if (!Array.isArray(pages) || pages.length < 2 || typeof info !== "function") return pages;
  const usedOf = (list) => list.reduce((sum, i) => sum + (Number(heights[i]) || 0), 0);
  for (let p = 0; p < pages.length - 1; p++) {
    const cur = pages[p];
    const nxt = pages[p + 1];
    if (!cur.length || !nxt.length) continue;
    if (!info(nxt[0]).figure) continue;
    let room = avail - usedOf(cur);
    if (room < 40) continue;
    const pulled = [];
    let scan = 1;
    while (scan < nxt.length) {
      const meta = info(nxt[scan]);
      if (!meta.filler) break;
      const h = Number(heights[nxt[scan]]) || 0;
      if (h > room) break;
      pulled.push(nxt[scan]);
      room -= h;
      scan++;
    }
    if (!pulled.length) continue;
    cur.push(...pulled);
    nxt.splice(1, pulled.length);
  }
  return pages;
}

// 可跨页切分的元素判定：只允许纯文字段落参与切分。图片（figure/img）、
// 表格、公式一旦被"按文字切分"，图片会随克隆整块重复出现（预览图片
// 出现两个的根因），因此非纯文字段落一律整体挪页、不做切分。
export function isSplittableParagraph(el) {
  if (!el) return false;
  const tag = String(el.tagName || "").toLowerCase();
  if (tag !== "p") return false;
  if (typeof el.querySelector === "function" && el.querySelector('img, figure, table, math[display="block"]')) return false;
  if (el.classList.contains("mew-eq-row")) return false;
  return true;
}

// 段落跨页切分规划：剩余空间能放下几行、切在哪一个字符附近。
// 与 Word 的孤行控制一致：切分后两侧各至少保留 minLines 行，否则不切。
// Pandoc groups the bibliography in one container. Paginate it at entry boundaries.
export function bibliographyPageBlocks(node) {
  const entries = Array.from(node.children);
  if (!entries.length || entries.some(entry => !entry.matches(".csl-entry"))) return [node];
  if (Array.from(node.childNodes).some(child => child.nodeType === 3 && child.textContent.trim())) return [node];
  return entries.map((entry, index) => {
    const block = node.cloneNode(false);
    block.classList.add("mew-reference-section");
    if (index > 0) {
      block.removeAttribute("id");
      block.removeAttribute("role");
    }
    block.appendChild(entry.cloneNode(true));
    return block;
  });
}

export function splitPreviewParagraph(node, pageBottom) {
  if (!isSplittableParagraph(node)) return null;
  const doc = node.ownerDocument;
  const lineHeight = parseFloat(doc.defaultView.getComputedStyle(node).lineHeight) || 24;
  const minHeadHeight = 2 * lineHeight - 1;
  const minTailHeight = lineHeight - 1;
  const bounds = node.getBoundingClientRect();
  if (pageBottom - bounds.top < minHeadHeight || bounds.height < minHeadHeight + minTailHeight) return null;

  const points = [];
  const segmenter = new Intl.Segmenter(undefined, { granularity: "word" });
  const collect = (parent) => {
    Array.from(parent.childNodes).forEach((child, index) => {
      if (child.nodeType === 3) {
        for (const { index: offset } of segmenter.segment(child.data)) {
          points.push([child, offset]);
        }
        points.push([child, child.length]);
      } else if (child.nodeType === 1) {
        // Keep citations, anchors, and inline scientific notation intact at page breaks.
        if (child.matches("a, .citation, math, sup, sub, code, br, [id]")) {
          points.push([parent, index], [parent, index + 1]);
        } else {
          collect(child);
        }
      }
    });
  };
  collect(node);

  const range = doc.createRange();
  let best = null;
  let low = 0;
  let high = points.length - 1;
  const parent = node.parentNode;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const [container, offset] = points[middle];
    range.selectNodeContents(node);
    range.setEnd(container, offset);
    const head = node.cloneNode(false);
    head.classList.add("mew-p-break");
    head.appendChild(range.cloneContents());
    range.selectNodeContents(node);
    range.setStart(container, offset);
    const tail = node.cloneNode(false);
    tail.classList.add("mew-p-cont");
    tail.removeAttribute("id");
    tail.appendChild(range.cloneContents());

    parent.replaceChild(head, node);
    let headFits;
    let headHeight;
    let tailHeight;
    try {
      const box = head.getBoundingClientRect();
      headFits = box.bottom <= pageBottom;
      headHeight = box.height;
      if (headFits) {
        parent.replaceChild(tail, head);
        tailHeight = tail.getBoundingClientRect().height;
      }
    } finally {
      parent.replaceChild(node, tail.parentNode === parent ? tail : head);
    }
    if (!headFits || tailHeight < minTailHeight || !tail.textContent.trim()) {
      high = middle - 1;
    } else {
      if (headHeight >= minHeadHeight) best = { head, tail };
      low = middle + 1;
    }
  }
  if (!best || best.head.textContent + best.tail.textContent !== node.textContent) return null;
  return best;
}

export function planParagraphSplit(textLen, blockHeight, lineHeight, remaining, minLines) {
  const min = Number(minLines) >= 1 ? Number(minLines) : 2;
  const h = Number(blockHeight) || 0;
  const lh = Number(lineHeight) || 0;
  const rem = Number(remaining) || 0;
  if (!(h > 0) || !(lh > 0)) return { splittable: false, cutChars: 0 };
  const totalLines = Math.max(1, Math.round(h / lh));
  const fitLines = Math.floor(rem / lh);
  if (totalLines <= min || fitLines < min || totalLines - fitLines < min) {
    return { splittable: false, cutChars: 0 };
  }
  const charsPerLine = textLen / totalLines;
  const cutChars = Math.max(1, Math.min(Math.round(fitLines * charsPerLine), textLen - 1));
  return { splittable: true, cutChars };
}

// 复制元素并只保留前 cutChars 个字符（用于切点精修时的真实测量）
export function cloneKeepHead(el, cutChars) {
  const clone = el.cloneNode(true);
  pruneParagraphSide(el.ownerDocument || el, clone, cutChars, true);
  return clone;
}

// 把段落元素在全局第 cutChars 个字符处切成两半：原元素保留前半，
// 返回的后半元素（同标签同 class）交给调用方放到下一页。
// 通过修剪两棵树的文本节点实现，行内标记（加粗/高亮/引用锚点等）
// 会被一并正确拆分；拉丁单词向前回退避免词中断开。
export function splitParagraphAt(doc, el, cutChars) {
  const full = el.textContent || "";
  let cut = Math.max(1, Math.min(Number(cutChars) || 0, full.length - 1));
  // 拉丁词回退：切点落在英文单词中间时向前找空格/标点
  if (cut < full.length && /[\w]/.test(full.charAt(cut)) && /[\w]/.test(full.charAt(cut - 1))) {
    let j = cut;
    while (j > 1 && j > cut - 20 && /[\w]/.test(full.charAt(j - 1))) j--;
    cut = j;
  }
  const clone = el.cloneNode(true);
  pruneParagraphSide(doc, el, cut, true); // 原元素保留前半（留在本页）
  pruneParagraphSide(doc, clone, cut, false); // 克隆保留后半（去下一页续行）
  return clone;
}

function pruneParagraphSide(doc, root, cut, keepHead) {
  const walker = doc.createTreeWalker(root, 4); // SHOW_TEXT
  const texts = [];
  let acc = 0;
  let n;
  while ((n = walker.nextNode())) {
    const len = (n.textContent || "").length;
    texts.push({ node: n, start: acc, end: acc + len });
    acc += len;
  }
  for (const { node, start, end } of texts) {
    const parent = node.parentNode;
    if (!parent) continue;
    if (keepHead) {
      if (start >= cut) { parent.removeChild(node); continue; }
      if (end > cut) node.textContent = (node.textContent || "").slice(0, cut - start);
    } else {
      if (end <= cut) { parent.removeChild(node); continue; }
      if (start < cut) node.textContent = (node.textContent || "").slice(cut - start);
    }
  }
}

// 从 Markdown 源提取被引用的 citekey（[@a; @b] 与行内 @a 两种形态）。
// @fig:/@tbl:/@eq: 是图表交叉引用不是文献，剔除。
export function extractCitedKeys(source) {
  const keys = new Set();
  const re = /(^|[^\w@.-])@((?:fig|tbl|eq):)?([A-Za-z0-9][A-Za-z0-9_:.#$%&+?<>/-]*)/g;
  let m;
  while ((m = re.exec(String(source || "")))) {
    if (m[2]) continue; // 图表/公式引用
    if (m[3]) keys.add(m[3]);
  }
  return [...keys];
}

// 从 .bib 文本里挑出 citedKeys 命中的条目（整段原样保留），用于生成
// 随稿精简文献库。返回 { text, found, missing }：text 为可写入的 bib 片段，
// found 为命中的 key，missing 为库里没找到的 key。
export function extractBibEntries(bibText, citedKeys) {
  const text = String(bibText || "");
  const wanted = (Array.isArray(citedKeys) ? citedKeys : []).map((k) => String(k));
  const wantedLower = new Set(wanted.map((k) => k.toLowerCase()));
  // 边界用宽匹配（@type{ 后不强制逗号）：@comment{} 等非条目块也要作为
  // 分界，否则其内容会被并进上一个条目的切片。
  const headRe = /@([A-Za-z]+)\s*\{\s*([^,\s{}]*)/g;
  const heads = [];
  let m;
  while ((m = headRe.exec(text))) {
    heads.push({ type: m[1].toLowerCase(), key: (m[2] || "").trim(), start: m.index });
  }
  const parts = [];
  const foundLower = new Set();
  const found = [];
  for (let i = 0; i < heads.length; i++) {
    const head = heads[i];
    if (["comment", "string", "preamble"].includes(head.type)) continue;
    if (!wantedLower.has(head.key.toLowerCase())) continue;
    const end = i + 1 < heads.length ? heads[i + 1].start : text.length;
    parts.push(text.slice(head.start, end).trim());
    foundLower.add(head.key.toLowerCase());
    found.push(head.key);
  }
  const missing = wanted.filter((k) => !foundLower.has(k.toLowerCase()));
  return { text: parts.join("\n\n"), found, missing };
}
