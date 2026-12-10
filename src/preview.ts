// @ts-nocheck
// 导出效果演练预览：用当前笔记 + 文献配置跑同一条 Pandoc 转换管线
// （pandoc-crossref 图表编号 + true_scripts/cjk-xref-squeeze + citeproc
// 渲染引用 + MathML 公式），但不生成 Word 文件。
// 图表交叉引用的编号由本模块按文档顺序计算（与当前模板 chaptersDepth:-11
// 的导出口径一致），避免 crossref 与 citeproc 抢占同一种引用语法。
// 面板按 A4 纸张近似分页；源笔记落盘后自动重跑（防抖）。
import { ItemView, Menu, Notice, TFile, setIcon } from "obsidian";
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

export const PREVIEW_VIEW_TYPE = "md-export-word-export-preview";

const PLACEHOLDER_PATTERN = /MEXWRREF(\d+)END/g;
const CROSSREF_PATTERN = /\[(-?)@((?:fig|tbl|eq):[A-Za-z0-9:_-]+)((?:[ \t][^\]\r\n]*)?)\]/g;
const IMAGE_MIME = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".bmp": "image/bmp",
  ".avif": "image/avif"
};
const IMAGE_INLINE_LIMIT = 20 * 1024 * 1024;
const IMAGE_PREVIEW_WIDTH = 1400;
const IMAGE_DECODE_LIMIT = 25 * 1024 * 1024;
const REFRESH_DEBOUNCE_MS = 1500;

function ptToPx(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n * (4 / 3) * 10) / 10 + "px" : "";
}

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
      /\[?-\[?@(fig|tbl|eq):([A-Za-z0-9:_-]+)\]?/g,
      (match, kind, id) => {
        const map = maps[kind];
        const number = map ? map.get(id) : null;
        if (number == null) return match;
        const label = labels[kind] || "";
        return kind === "eq" && /[-[]@(fig|tbl|eq)/.test(match) ? number : label + " " + number;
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
    for (const segment of text.split(/(;(?:\s*)?)/)) {
      if (!segment || /^;/.test(segment)) { out += segment; continue; }
      out += isChineseEntry(segment) ? segment : segment.replace(/等/g, "et al.");
    }
    if (out !== text) span.textContent = out;
  }
  for (const entry of Array.from(doc.querySelectorAll("div#refs .csl-entry"))) {
    const text = entry.textContent || "";
    if (!text.includes("等") || isChineseEntry(text)) continue;
    const walker = doc.createTreeWalker(entry, 4); // NodeFilter.SHOW_TEXT
    const nodes = [];
    let node;
    while ((node = walker.nextNode())) {
      if (node.textContent && node.textContent.includes("等")) nodes.push(node);
    }
    for (node of nodes) node.textContent = node.textContent.replace(/等/g, "et al.");
  }
}

// 智能列宽：按各列内容长度（最长单元格字符数）分配表格宽度，
// 避免长文本列挤占宽度、短列（编号/名称）被压成一字一行。
export function smartTableColumnsDoc(doc) {
  for (const table of Array.from(doc.querySelectorAll("table"))) {
    if (table.dataset.colSized === "1") continue;
    table.dataset.colSized = "1";
    const firstRow = table.rows && table.rows[0];
    if (!firstRow || !firstRow.cells.length) continue;
    const colCount = firstRow.cells.length;
    const weights = new Array(colCount).fill(4); // 每列至少 4 字符宽
    for (const row of Array.from(table.rows)) {
      const cells = row.cells;
      for (let c = 0; c < Math.min(cells.length, colCount); c++) {
        const len = String(cells[c].textContent || "").trim().length || 1;
        weights[c] = Math.max(weights[c], Math.min(len, 60)); // 单列权重上限，防独占
      }
    }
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

export class ExportPreviewView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.html = "";
    this.sourceName = "";
    this.sourceFile = null;
    this.previewConfig = null;
    this.refreshTimer = null;
  }

  getViewType() {
    return PREVIEW_VIEW_TYPE;
  }

  getDisplayText() {
    const t = this.plugin.t.bind(this.plugin);
    const title = t("preview.view.title");
    return this.sourceName ? title + " · " + this.sourceName : title;
  }

  onOpen() {
    const t = this.plugin.t.bind(this.plugin);
    this.contentEl.empty();
    // 工具条：刷新按钮（左键刷新，右键弹菜单）
    const toolbar = this.contentEl.createDiv({ cls: "mew-preview-toolbar" });
    const refreshButton = toolbar.createEl("button", {
      cls: "clickable-icon mew-preview-refresh",
      attr: { "aria-label": t("preview.refresh") }
    });
    setIcon(refreshButton, "refresh-cw");
    refreshButton.addEventListener("click", () => this.refresh());
    this.registerDomEvent(refreshButton, "contextmenu", (event) => this.showContextMenu(event));
    this.frame = this.contentEl.createEl("iframe", { cls: "mew-export-preview-frame" });
    // allow-same-origin 让插件侧可以进入 iframe 文档做分页与图片修正；
    // Obsidian 的 CSP 禁止 srcdoc 内联脚本执行，所以这些逻辑跑在插件侧。
    this.frame.setAttribute("sandbox", "allow-scripts allow-same-origin");
    this.frame.addEventListener("load", () => {
      const doc = this.frame && this.frame.contentDocument;
      if (!doc || !doc.body) return;
      // 预览文档内右键同样弹出刷新菜单
      doc.addEventListener("contextmenu", (event) => this.showContextMenu(event));
      // 点击跳转：图表/公式引用 → 对应位置；文献引用 → 文献表条目
      doc.addEventListener("click", (event) => this.handlePreviewClick(event, doc));
      const images = Array.from(doc.images);
      void Promise.all(
        images.map((image) =>
          image.complete
            ? Promise.resolve()
            : new Promise((resolve) => {
                image.onload = () => resolve();
                image.onerror = () => resolve();
              })
        )
      ).then(() => {
        this.fixResidualCrossrefs(doc);
        this.fixCitationLanguage(doc);
        this.smartTableColumns(doc);
        setTimeout(() => this.paginateFrame(), 30);
      });
    });
    this.applyHtml();
    // 源笔记落盘后自动重跑（防抖），预览跟随最新内容。
    this.registerEvent(
      this.plugin.app.vault.on("modify", (file) => {
        if (!(this.sourceFile instanceof TFile) || !this.sourceFile) return;
        if (!file || file.path !== this.sourceFile.path) return;
        globalThis.clearTimeout(this.refreshTimer);
        this.refreshTimer = globalThis.setTimeout(() => {
          this.refreshTimer = null;
          void this.refresh();
        }, REFRESH_DEBOUNCE_MS);
      })
    );
  }

  showContextMenu(event) {
    const t = this.plugin.t.bind(this.plugin);
    event.preventDefault();
    const menu = new Menu();
    menu.addItem((item) =>
      item
        .setTitle(t("preview.refresh"))
        .setIcon("refresh-cw")
        .onClick(() => this.refresh())
    );
    menu.showAtMouseEvent(event);
  }

  onClose() {
    globalThis.clearTimeout(this.refreshTimer);
    this.refreshTimer = null;
    this.contentEl.empty();
    this.frame = null;
  }

  setPreviewContext(sourceFile, config) {
    this.sourceFile = sourceFile instanceof TFile ? sourceFile : null;
    this.previewConfig = config || null;
  }

  setPreview(html, sourceName, labelNumbers, titles) {
    this.html = html;
    this.sourceName = sourceName || "";
    if (labelNumbers) this.labelNumbers = labelNumbers;
    if (titles) this.labelTitles = titles;
    this.applyHtml();
  }

  // 深度兜底：预览文档里残留的 @fig:/@tbl:/@eq: 引用文本直接替换为编号
  //（正常管线已在 Pandoc 前占位符化，这里只在异常路径下兜住）。
  fixResidualCrossrefs(doc) {
    fixResidualCrossrefsDoc(doc, this.labelNumbers, this.labelTitles);
  }

  refresh() {
    if (!this.sourceFile) return;
    void runExportPreview(this.plugin, this.sourceFile, this.previewConfig, true).catch(() => {
      // 自动刷新失败保持上一次的预览内容，不打断写作。
    });
  }

  setPreview(html, sourceName) {
    this.html = html;
    this.sourceName = sourceName || "";
    this.applyHtml();
  }

  applyHtml() {
    if (this.frame) this.frame.srcdoc = this.html;
  }

  // GB/T 中文 CSL 样式会把英文条目的 et al. 渲染成「等」；与正式导出一致，
  // 按条目汉字占比（≥8% 视为中文条目）把拉丁条目的「等」改回 et al.。
  fixCitationLanguage(doc) {
    fixCitationLanguageDoc(doc);
  }

  // 预览内点击跳转：图表/公式引用 span → 图表位置；文献引用 → 文献表条目。
  handlePreviewClick(event, doc) {
    // 仅 Ctrl/Cmd+点击 触发跳转，普通点击保持阅读不被打断。
    if (!(event.ctrlKey || event.metaKey)) return;
    const targetEl = event.target;
    if (!targetEl || typeof targetEl.closest !== "function") return;
    const xref = targetEl.closest(".mew-xref");
    if (xref && xref.dataset) {
      const anchorId = xref.dataset.kind + ":" + xref.dataset.id;
      const el = doc.getElementById(anchorId);
      if (el) {
        event.preventDefault();
        this.scrollToElement(el);
      }
      return;
    }
    const cite = targetEl.closest("span.citation");
    if (cite && cite.dataset && cite.dataset.cites) {
      const keys = String(cite.dataset.cites).split(/\s+/).filter(Boolean);
      if (!keys.length) return;
      const key = this.keyAtClick(cite, event, doc, keys);
      const el = doc.getElementById("ref-" + key) || doc.getElementById("ref-" + key.toLowerCase());
      if (el) {
        event.preventDefault();
        this.scrollToElement(el);
      }
    }
  }

  // 定位点击落在引用簇内的第几条（按点击处字符偏移与分号分段）。
  keyAtClick(cite, event, doc, keys) {
    try {
      if (!doc.caretRangeFromPoint) return keys[0];
      const range = doc.caretRangeFromPoint(event.clientX, event.clientY);
      if (!range) return keys[0];
      const text = cite.textContent || "";
      let offset = -1;
      if (range.startContainer.nodeType === 3) {
        let base = 0;
        const walker = doc.createTreeWalker(cite, 4); // SHOW_TEXT
        let n;
        while ((n = walker.nextNode())) {
          if (n === range.startContainer) { base += range.startOffset; offset = base; break; }
          base += (n.textContent || "").length;
        }
      }
      if (offset < 0) return keys[0];
      // 按分号切段，找到点击偏移所在的条目序号
      let pos = 0;
      const parts = text.split(/;\s*/);
      for (let i = 0; i < parts.length; i++) {
        if (offset >= pos && offset <= pos + parts[i].length) {
          return keys[Math.min(i, keys.length - 1)] || keys[0];
        }
        pos += parts[i].length + 1; // 分号 + 空格
      }
      return keys[0];
    } catch {
      return keys[0];
    }
  }

  // 智能列宽：按各列内容长度（最长单元格字符数）分配表格宽度，
  // 避免长文本列挤占宽度、短列（编号/名称）被压成一字一行。
  smartTableColumns(doc) {
    smartTableColumnsDoc(doc);
  }

  scrollToElement(el) {
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("mew-flash");
    setTimeout(() => el.classList.remove("mew-flash"), 4000);
  }

  // A4 纸面近似分页：图片加载完成后按实际高度把顶级块切进每一页。
  // 断页位置按块估算（不跨块拆分），与 Word 排版引擎存在一两段的差异。
  paginateFrame() {
    const frame = this.frame;
    if (!frame) return;
    const doc = frame.contentDocument;
    if (!doc || !doc.body || doc.body.dataset.paginated === "1") return;
    doc.body.dataset.paginated = "1";
    const win = frame.contentWindow;
    const PAGE_H = 1123;
    const nodes = [];
    for (const el of Array.from(doc.body.children)) {
      const cl = el.classList;
      if (cl && (cl.contains("mew-preview-banner") || cl.contains("mew-page"))) continue;
      nodes.push(el);
    }
    if (!nodes.length) return;
    const pages = [];
    const newPage = () => {
      const page = doc.createElement("div");
      page.className = "mew-page";
      const content = doc.createElement("div");
      content.className = "mew-page-content";
      page.appendChild(content);
      doc.body.appendChild(page);
      pages.push(content);
      return content;
    };
    let content = newPage();
    const rootStyle = win.getComputedStyle(pages[0].parentNode);
    const padY = parseFloat(rootStyle.paddingTop) || 90;
    const avail = PAGE_H - padY * 2;
    let used = 0;
    let first = true;
    for (const el of nodes) {
      content.appendChild(el);
      let style = win.getComputedStyle(el);
      let height =
        el.getBoundingClientRect().height +
        (parseFloat(style.marginTop) || 0) +
        (parseFloat(style.marginBottom) || 0);
      if (!first && used + height > avail && used > 0) {
        content.removeChild(el);
        content = newPage();
        used = 0;
        content.appendChild(el);
        style = win.getComputedStyle(el);
        height =
          el.getBoundingClientRect().height +
          (parseFloat(style.marginTop) || 0) +
          (parseFloat(style.marginBottom) || 0);
      }
      first = false;
      used += height;
    }
    // 页码（近似页序，与 Word 实际分页可能有差异）
    for (let p = 0; p < pages.length; p++) {
      const pageEl = pages[p].parentNode;
      const pageNo = doc.createElement("div");
      pageNo.className = "mew-page-no";
      pageNo.textContent = (p + 1) + " / " + pages.length;
      pageEl.appendChild(pageNo);
    }
    const banner = doc.body.querySelector(".mew-preview-banner");
    if (banner) doc.body.insertBefore(banner, doc.body.firstChild);
  }
}

function isChineseEntry(text) {
  const value = String(text || "");
  const han = (value.match(/[一-鿿㐀-䶿]/g) || []).length;
  return value.length > 0 && han / value.length >= 0.08;
}

// 按文档顺序给 fig/tbl/eq 标签编号（跳过 frontmatter 与代码围栏），
// 口径与 pandoc-crossref 在当前导出模板下的顺序编号一致。
function countLabelNumbers(text) {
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

// 方括号图表引用改为占位符；文献引用 [@key]/@key 保留给 citeproc。
function replaceCrossReferences(text, targets) {
  // kind 与 id 分开捕获：编号表以无前缀 id 为 key。
  text = text.replace(/\[(-?)@(fig|tbl|eq):([A-Za-z0-9:_-]+)((?:[ \t][^\]\r\n]*)?)\]/g, (_match, minus, kind, id) => {
    targets.push({ kind, id, refOnly: minus === "-" });
    return "MEXWRREF" + (targets.length - 1) + "END";
  });
  // 裸形式（如全角括号内的 @tbl:5-2）：先处理完方括号形式再扫剩余裸引用。
  text = text.replace(/(?<![-\[\w])@(fig|tbl|eq):([A-Za-z0-9:_-]+)/g, (_match, kind, id) => {
    targets.push({ kind, id, refOnly: false });
    return "MEXWRREF" + (targets.length - 1) + "END";
  });
  // 公式标签行（$$ 块后的独立 {#eq:id}）同样占位符化，后处理注入编号。
  text = text.replace(/^[ \t]*\{#eq:([A-Za-z0-9:_-]+)\}[ \t]*$/gm, (_match, id) => {
    targets.push({ kind: "eq", id, refOnly: false });
    return "MEXWRREF" + (targets.length - 1) + "END";
  });
  return text;
}

function resolveVaultPath(vaultRoot, rawPath, sourceDir) {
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
// 注意 pandoc 的 html 输出会把 <img 与 src 之间的属性排版换行（<img\r\nsrc=），
// 匹配必须允许标签内换行，否则一张图都匹配不到。
export async function resolvePreviewImages(plugin, html, sourcePath, vaultRoot) {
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
          const scaled = await downscaleImage(buffer, mime, IMAGE_PREVIEW_WIDTH);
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

function downscaleImage(buffer, mime, maxWidth) {
  return new Promise((resolve) => {
    try {
      const blob = new Blob([buffer], { type: mime });
      window.createImageBitmap(blob)
        .then((bitmap) => {
          try {
            const scale = Math.min(1, maxWidth / (bitmap.width || 1));
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(bitmap.width * scale));
            canvas.height = Math.max(1, Math.round((bitmap.height || 1) * scale));
            const context = canvas.getContext("2d");
            context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            if (bitmap.close) bitmap.close();
            resolve(canvas.toDataURL("image/jpeg", 0.9));
          } catch (error) {
            if (bitmap.close) bitmap.close();
            resolve("");
          }
        })
        .catch(() => resolve(""));
    } catch {
      resolve("");
    }
  });
}

function buildPreviewCss(config = {}) {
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
  return [
    "body{margin:0;padding:34px 0 40px;background:#e3e3e3;color:#1a1a1a;",
    "font-family:'" + String(f.western_font).replace(/'/g, "") + "','" + String(f.east_asia_font).replace(/'/g, "") + "',serif;",
    "font-size:" + ptToPx(f.body_size_pt) + ";line-height:" + Number(f.body_line_spacing || 1.5) + ";}",
    ".mew-preview-banner{position:fixed;top:0;left:0;right:0;z-index:9;background:#fff8e1;border-bottom:1px solid #dcc36a;color:#6b5b1e;",
    "font-family:system-ui,sans-serif;font-size:12px;line-height:1.4;padding:5px 14px;text-indent:0;text-align:left;}",
    ".mew-page{width:794px;min-height:1123px;padding:" + pagePad + "px;background:#ffffff;margin:12px auto;box-shadow:0 1px 5px rgba(0,0,0,.28);box-sizing:border-box;position:relative;}",
    ".mew-page-content{min-height:" + (1123 - pagePad * 2) + "px;}",
    ".mew-page-no{position:absolute;bottom:" + Math.round(pagePad / 2.5) + "px;left:0;right:0;text-align:center;color:#4a4a4a;",
    "font-size:" + ptToPx(9) + ";font-family:'" + String(f.western_font).replace(/'/g, "") + "','" + String(f.east_asia_font).replace(/'/g, "") + "',serif;text-indent:0;}",
    "div[data-custom-style] p{text-indent:0;text-align:center;margin:0;}",
    "div[data-custom-style] p{text-indent:0;text-align:center;margin:0;}",
    ".mew-page p{margin:0 0 .35em;text-align:justify;text-indent:" + (Number.isFinite(indent) ? indent : 2) + "em;}",
    ".mew-page h1.title{font-size:" + ptToPx(f.title_size_pt) + ";line-height:" + Number(f.title_line_spacing || 1.5) + ";}",
    "div[data-custom-style]{text-indent:0;text-align:center;font-size:" + ptToPx(f.caption_size_pt) + ";line-height:" + Number(f.caption_line_spacing || 1) + ";margin:2px 0;}",
    ".mew-page figure{margin:10px 0 2px;text-align:center;}.mew-page figure img{max-width:100%;}",
    ".mew-page figcaption{text-indent:0;text-align:center;font-size:" + ptToPx(f.caption_size_pt) + ";line-height:" + Number(f.caption_line_spacing || 1) + ";}",
    ".mew-page p:has(>img){text-indent:0;text-align:center;}",
    ".mew-page h1,.mew-page h2,.mew-page h3,.mew-page h4{text-indent:0;font-weight:bold;line-height:" + Number(f.heading_line_spacing || 1.5) + ";margin:.8em 0 .4em;}",
    ".mew-page h1{font-size:" + ptToPx(f.heading1_size_pt) + ";text-align:center;}",
    ".mew-page h2{font-size:" + ptToPx(f.heading2_size_pt) + ";}",
    ".mew-page h3{font-size:" + ptToPx(f.heading3_size_pt) + ";}",
    ".mew-page h4{font-size:" + ptToPx(f.heading4_size_pt) + ";}",
    ".mew-page table{width:100%;max-width:100%;table-layout:auto;border-collapse:collapse;margin:8px auto 10px;font-size:" + ptToPx(f.table_size_pt) + ";line-height:" + Number(f.table_line_spacing || 1) + ";border-top:2px solid #000;border-bottom:2px solid #000;}",
    ".mew-page th,.mew-page td{border:none;padding:3px 6px;vertical-align:middle !important;text-align:center !important;text-indent:0;min-width:3.5em;word-break:break-word;}",
    ".mew-page thead th{border-bottom:1px solid #000;font-weight:normal;}",
    ".mew-page caption{font-size:" + ptToPx(f.caption_size_pt) + ";line-height:" + Number(f.caption_line_spacing || 1) + ";margin-bottom:3px;}",
    ".mew-page math{font-size:" + ptToPx(f.formula_size_pt) + ";}",
    ".mew-eq-row{display:flex;align-items:center;margin:6px 0;}",
    ".mew-eq-body{flex:1 1 auto;text-align:center;text-indent:0;}",
    ".mew-eq-no{flex-shrink:0;margin-left:1em;text-indent:0;}",
    ".mew-page mark{padding:0 1px;}",
    // Word 导出后的 Zotero 正文引文为纯蓝、无下划线；文献表保持黑色。
    ".mew-page span.citation{color:#0000ff;cursor:pointer;}",
    ".mew-page p.mew-table-note{font-size:" + ptToPx(f.note_size_pt) + ";line-height:" + Number(f.note_line_spacing || 1.2) + ";color:#2a2a2a;}",
    ".mew-page span.citation:hover{text-decoration:underline;}",
    ".mew-page .mew-xref{cursor:pointer;}",
    ".mew-page .mew-xref:hover{text-decoration:underline;text-decoration-color:var(--mew-xref-hover,#888);}",
    ".mew-flash{background:#fff3a3;outline:2px solid #f59e0b;outline-offset:2px;transition:background .8s ease,outline-color .8s ease;}",
    "div#refs{text-indent:0;}",
    "div#refs p,div#refs .csl-entry{padding-left:2em;text-indent:-2em;margin:0 0 .3em;text-align:justify;}"
  ].join("");
}

function wrapPreviewHtml(plugin, bodyHtml, config, sourcePath) {
  const t = plugin.t.bind(plugin);
  const css = buildPreviewCss(config);
  const banner = t("preview.banner");
  const safePath = String(sourcePath || "").replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>" + safePath +
    "</title><style>" + css + "</style></head><body><div class=\"mew-preview-banner\">" + banner +
    "</div>" + bodyHtml + "</body></html>";
}

function runPandoc(pandocPath, args, cwd, t) {
  return new Promise((resolve, reject) => {
    const child = spawn(pandocPath, args, {
      cwd,
      windowsHide: true,
      stdio: ["ignore", "ignore", "pipe"]
    });
    let err = "";
    child.stderr.on("data", (data) => {
      err += data.toString("utf8");
      if (err.length > 20000) err = err.slice(-20000);
    });
    child.on("error", (error) => reject(new Error(String(error.message || error))));
    child.on("close", (code) => {
      if (code === 0) resolve();
      else {
        const tail = err.trim().split(/\r?\n/).filter(Boolean).slice(-3).join("；");
        reject(new Error(t("preview.pandocFailed", { message: tail || "exit " + code })));
      }
    });
  });
}

// 文献库与 CSL 解析顺序：笔记 frontmatter → Pandoc Reference List 设置。
function resolveBibliographyConfig(plugin, frontmatter, vaultRoot) {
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

export async function runExportPreview(plugin, file, config, silent = false) {
  const t = plugin.t.bind(plugin);
  if (!(file && typeof file.extension === "string" && file.extension.toLowerCase() === "md")) {
    new Notice(t("preview.needMarkdown"));
    return;
  }
  // 未显式指定格式时（命令/右键入口），使用上次导出的格式方案。
  if (!config) {
    config = plugin.exportSettings?.lastUsedFormat || null;
  }
  if (!silent) {
    new Notice(t("preview.working"));
  }
  const runtimeRoot = plugin.getRuntimeRoot();
  const runtimePaths = runtimeRoot ? plugin.runtimePaths(runtimeRoot) : null;
  const pandocPath = runtimePaths && runtimePaths.pandoc;
  if (!pandocPath || !fs.existsSync(pandocPath)) {
    throw new Error(t("preview.pandocMissing"));
  }
  const adapter = plugin.app.vault.adapter;
  const vaultRoot = String(
    (typeof adapter.getPath === "function" && adapter.getPath()) ||
    adapter.basePath ||
    ""
  ).trim();
  if (!vaultRoot) {
    throw new Error(t("preview.vaultPathMissing"));
  }

  const source = await plugin.app.vault.read(file);
  const numbers = countLabelNumbers(source);
  const targets = [];
  const text = replaceCrossReferences(source, targets);

  const workDir = path.join(os.tmpdir(), "md-export-word-preview");
  fs.mkdirSync(workDir, { recursive: true });
  const stamp = String(Date.now());
  const sourcePath = path.join(workDir, "preview-source-" + stamp + ".md");
  const htmlPath = path.join(workDir, "preview-output-" + stamp + ".html");
  fs.writeFileSync(sourcePath, text, "utf8");

  const cache = plugin.app.metadataCache.getFileCache(file);
  const frontmatter = (cache && cache.frontmatter) || {};
  const { bibliography, csl } = resolveBibliographyConfig(plugin, frontmatter, vaultRoot);
  if (!bibliography) {
    new Notice(t("preview.bibMissing"));
  }
  const args = [
    sourcePath, "--from", "markdown", "--to", "html5",
    "--citeproc", "--mathml", "--output", htmlPath,
    "--resource-path", vaultRoot
  ];
  // 注意：这里刻意不加载 pandoc-crossref——实测该过滤器与本版 Pandoc 的
  // --citeproc 组合会让全部引用渲染回退为原文（bisect 已验证）。图表与
  // 公式编号由本模块注入（见下方后处理），口径与顺序导出一致。
  const scriptsDir = runtimeRoot ? path.join(path.dirname(runtimeRoot), "scripts") : "";
  if (scriptsDir && fs.existsSync(path.join(scriptsDir, "true_scripts.lua"))) {
    args.push("--lua-filter=" + path.join(scriptsDir, "true_scripts.lua"));
  }
  if (bibliography) args.push("--bibliography=" + bibliography);
  if (csl) args.push("--csl=" + csl);

  try {
    await runPandoc(pandocPath, args, vaultRoot, t);
  } finally {
    try { fs.unlinkSync(sourcePath); } catch { /* 临时文件清理失败可忽略 */ }
  }

  let bodyHtml = fs.readFileSync(htmlPath, "utf8");
  try { fs.unlinkSync(htmlPath); } catch { /* 同上 */ }

  const titles = {
    fig: String(frontmatter.figureTitle || "图").trim() || "图",
    tbl: String(frontmatter.tableTitle || "表").trim() || "表",
    eq: String(frontmatter.eqnPrefix || "式").trim() || "式"
  };
  bodyHtml = bodyHtml.replace(PLACEHOLDER_PATTERN, (_match, index) => {
    const target = targets[Number(index)];
    if (!target) return "";
    const kind = target.kind;
    const label = kind === "fig" ? titles.fig : kind === "tbl" ? titles.tbl : titles.eq;
    const map = numbers[kind];
    const number = map ? map.get(target.id) : null;
    if (number == null) return "";
    const text = target.refOnly ? String(number) : label + " " + number;
    // 公式编号输出为带 data-eqid 的锚 span：公式行重排据此生成行锚点。
    if (target.kind === "eq") {
      return "<span class=\"mew-eq-anchor\" data-eqid=\"" + target.id + "\">" + text + "</span>";
    }
    // 包为可点击的引用 span：预览面板点击后跳转到对应图表/公式。
    return "<span class=\"mew-xref\" data-kind=\"" + kind + "\" data-id=\"" + target.id + "\">" + text + "</span>";
  });

  // GB/T 中文样式把英文条目的 et al. 渲染成「等」；按条目语言改回
  //（条目按分号切分，含汉字 ≥8% 视为中文条目），与正式导出口径一致。
  // 表注/图注（“注：”开头段落）按表注字号渲染。
  bodyHtml = bodyHtml.replace(/<p>((?:<[^>]+>\s*)*注[：:])/g, (_m, head) => "<p class=\"mew-table-note\">" + head);
  bodyHtml = bodyHtml.replace(/(<span class="citation"[^>]*>)([\s\S]*?)(<\/span>)/gi, (match, head, body, tail) => {
    if (!body.includes("等")) return match;
    let out = "";
    for (const segment of body.split(/(;(?:\s*)?)/)) {
      if (!segment || /^;/.test(segment)) { out += segment; continue; }
      out += isChineseEntry(segment) ? segment : segment.replace(/等/g, "et al.");
    }
    return head + out + tail;
  });

  // crossref 缺席时的题注编号注入（与占位符编号同一套 map、同一文档顺序）。
  bodyHtml = bodyHtml.replace(
    /<figure id="fig:([A-Za-z0-9:_-]+)">([\s\S]*?)<figcaption([^>]*)>/g,
    (match, id, middle, figAttr) => {
      const number = numbers.fig.get(id);
      if (number == null) return match;
      return "<figure id=\"fig:" + id + "\">" + middle + "<figcaption" + figAttr + ">" + titles.fig + number + "　";
    }
  );
  // EN 表题收集（占位符替换后进行，内容已带编号）；随后注入对应表格的
  // caption 内（第 k 个 EN 块对应第 k 个表格），中文之下换行呈现。
  const enTableCaptions = [];
  bodyHtml = bodyHtml.replace(
    /<div data-custom-style="Table Caption EN"[^>]*>\s*(?:<p>\s*)?([\s\S]*?)(?:\s*<\/p>)?\s*<\/div>/gi,
    (_match, inner) => {
      enTableCaptions.push(String(inner).trim());
      return "";
    }
  );
  const tblEntries = [...numbers.tbl.entries()];
  let captionIndex = 0;
  // 替换完整的 caption 元素（只匹配开标签会残留闭标签与题注文本，
  // 浏览器会把表格内的裸文本 foster-parent 到表格之前，题注就散落了）。
  bodyHtml = bodyHtml.replace(/<caption>[\s\S]*?<\/caption>/g, () => {
    const entry = tblEntries[captionIndex];
    captionIndex++;
    if (!entry) return "<caption></caption>";
    const en = enTableCaptions[captionIndex - 1];
    const enHtml = en ? "<br>" + en : "";
    return "<caption id=\"tbl:" + entry[0] + "\">" + titles.tbl + entry[1] + "　" + enHtml + "</caption>";
  });

  // pandoc 的管道表格默认给单元格输出 text-align 内联样式（多数为右对齐），
  // 覆盖样式表的居中规则；预览统一居中，删除这些内联对齐。
  bodyHtml = bodyHtml.replace(/(<(?:td|th)[^>]*?)\s*style="text-align:[^"]*"/gi, "$1");

  // 公式行布局：display 公式居中、编号靠右（Word 论文标准格式）。
  // pandoc 把 $$ 块后的 {#eq:id} 占位符解析进公式所在段落；编号替换时
  // 该占位符输出为带 data-eqid 的锚 span，这里据此把整段重排为 flex 行
  // 并将锚 id 提升到行上，供正文"式 N"点击跳转定位。
  bodyHtml = bodyHtml.replace(
    /<p>\s*(<math[\s\S]*?<\/math>)\s*<span class="mew-eq-anchor" data-eqid="([A-Za-z0-9:_-]+)">([^<]*)<\/span>\s*<\/p>/g,
    (_m, mathPart, eqId, no) =>
      "<div class=\"mew-eq-row\" id=\"eq:" + eqId + "\"><span class=\"mew-eq-body\">" + mathPart +
      "</span><span class=\"mew-eq-no\">" + no + "</span></div>"
  );

  bodyHtml = await resolvePreviewImages(plugin, bodyHtml, file.path, vaultRoot);
  const page = wrapPreviewHtml(plugin, bodyHtml, config, file.path);

  const existing = plugin.app.workspace.getLeavesOfType(PREVIEW_VIEW_TYPE)[0];
  const leaf = existing || plugin.app.workspace.getRightLeaf(false);
  if (!leaf) return;
  if (!existing) {
    await leaf.setViewState({ type: PREVIEW_VIEW_TYPE, active: true });
  }
  plugin.app.workspace.revealLeaf(leaf);
  const view = leaf.view;
  if (view && view.setPreview) {
    view.setPreviewContext(file, config);
    view.setPreview(page, file.basename, numbers, titles);
  } else if (!silent) {
    new Notice(t("preview.viewMissing"));
  }
}
