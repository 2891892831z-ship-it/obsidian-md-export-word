// @ts-nocheck
// 导出效果演练预览：视图层。全部处理逻辑在 ./preview-logic（可独立测试），
// 本文件只负责 Obsidian 视图壳、事件接线与 Pandoc 进程调用。
import { ItemView, Menu, Notice, TFile, setIcon } from "obsidian";
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {
  PLACEHOLDER_PATTERN,
  applyCitationLanguageFix,
  applyEqRowLayout,
  applyFigureCaptionNumbers,
  applyTableCaptions,
  applyTableNoteStyle,
  buildPreviewCss,
  buildPreviewDocument,
  collectEnTableCaptions,
  computePageBreaks,
  countLabelNumbers,
  fixCitationLanguageDoc,
  fixResidualCrossrefsDoc,
  replaceCrossReferences,
  resolveBibliographyConfig,
  resolvePreviewImages,
  smartTableColumnsDoc,
  stripCellAlignment
} from "./preview-logic";

// 测试专用：字符串层处理函数的 re-export（scripts/test-preview.mjs 使用）。
export {
  PLACEHOLDER_PATTERN,
  applyCitationLanguageFix,
  applyEqRowLayout,
  applyFigureCaptionNumbers,
  applyTableCaptions,
  applyTableNoteStyle,
  buildPreviewCss,
  collectEnTableCaptions,
  countLabelNumbers,
  replaceCrossReferences,
  stripCellAlignment
} from "./preview-logic";

export const PREVIEW_VIEW_TYPE = "md-export-word-export-preview";
const REFRESH_DEBOUNCE_MS = 1500;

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
        return label + " " + number;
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
    for (const segment of text.split(/;(?:" + BS + "s*)?/)) {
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

// ── 基础工具（与 preview-logic 共享实现口径）──

export function ptToPx(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n * (4 / 3) * 10) / 10 + "px" : "";
}

export function isChineseEntry(text) {
  const value = String(text || "");
  const han = (value.match(/[一-鿿㐀-䶿]/g) || []).length;
  const latin = (value.match(/[A-Za-z]/g) || []).length;
  // 汉字多于拉丁字母才算中文条目：拼音作者+「等」的短条目（如
  // Cao Q 等, 2022）按占比判定会被误判为中文。
  return value.length > 0 && han > latin;
}

// 列宽权重：每列权重 = 该列最长单元格的字符数（下限 4、上限 60 防独占）。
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

export class ExportPreviewView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.html = "";
    this.sourceName = "";
    this.sourceFile = null;
    this.previewConfig = null;
    this.refreshTimer = null;
    this.labelNumbers = null;
    this.labelTitles = null;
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
    // 工具条：刷新按钮（左键刷新，右键弹菜单）+ 导出 PDF 按钮
    const toolbar = this.contentEl.createDiv({ cls: "mew-preview-toolbar" });
    const refreshButton = toolbar.createEl("button", {
      cls: "clickable-icon mew-preview-refresh",
      attr: { "aria-label": t("preview.refresh") }
    });
    setIcon(refreshButton, "refresh-cw");
    refreshButton.addEventListener("click", () => this.refresh());
    this.registerDomEvent(refreshButton, "contextmenu", (event) => this.showContextMenu(event));
    const pdfButton = toolbar.createEl("button", {
      cls: "clickable-icon mew-preview-pdf",
      attr: { "aria-label": t("preview.pdf") }
    });
    setIcon(pdfButton, "file-down");
    pdfButton.addEventListener("click", () => this.exportPdf());
    this.registerDomEvent(pdfButton, "contextmenu", (event) => this.showContextMenu(event));
    this.frame = this.contentEl.createEl("iframe", { cls: "mew-export-preview-frame" });
    // allow-modals 允许沙箱内的 iframe 调起浏览器打印对话框（导出 PDF）。
    this.frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-modals");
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
        setTimeout(() => {
          this.paginateFrame();
          // 分页完成后补绑预览文档内的导出 PDF 按钮（若模板含自定义按钮）
        }, 30);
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
    menu.addItem((item) =>
      item
        .setTitle(t("preview.pdf"))
        .setIcon("file-down")
        .onClick(() => this.exportPdf())
    );
    menu.showAtMouseEvent(event);
  }

  // 导出 PDF：调起浏览器打印对话框。Obsidian 沙箱内没有直接生成 PDF
  // 文件的接口，用户在打印对话框选择 Microsoft Print to PDF 即可保存。
  exportPdf() {
    const t = this.plugin.t.bind(this.plugin);
    const frame = this.frame;
    if (!frame || !frame.contentWindow) return;
    // 确保已完成分页
    if (frame.contentDocument && frame.contentDocument.body.dataset.paginated !== "1") {
      this.paginateFrame();
    }
    // 常驻提示 60 秒：打印写入无进度显示，提示期间用户不会误以为卡死。
    const guideNotice = new Notice(t("preview.pdfGuide"), 0);
    setTimeout(() => guideNotice.hide(), 60000);
    try {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } catch (error) {
      guideNotice.hide();
      new Notice(t("preview.pdfFailed", { message: String(error?.message || error) }));
    }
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

  applyHtml() {
    if (this.frame) this.frame.srcdoc = this.html;
  }

  // 深度兜底：预览文档里残留的 @fig:/@tbl:/@eq: 引用文本直接替换为编号
  //（正常管线已在 Pandoc 前占位符化，这里只在异常路径下兜住）。
  fixResidualCrossrefs(doc) {
    fixResidualCrossrefsDoc(doc, this.labelNumbers, this.labelTitles);
  }

  // GB/T 中文 CSL 样式会把英文条目的 et al. 渲染成「等」；与正式导出一致，
  // 按条目汉字占比把拉丁条目的「等」改回 et al.。
  fixCitationLanguage(doc) {
    fixCitationLanguageDoc(doc);
  }

  // 智能列宽：按各列内容长度分配表格宽度，避免短列被压成一字一行。
  smartTableColumns(doc) {
    smartTableColumnsDoc(doc);
  }

  refresh() {
    if (!this.sourceFile) return;
    void runExportPreview(this.plugin, this.sourceFile, this.previewConfig, true).catch(() => {
      // 自动刷新失败保持上一次的预览内容，不打断写作。
    });
  }

  // 预览内点击跳转：图表/公式引用 span → 图表位置；文献引用 → 文献表条目。
  // 仅 Ctrl/Cmd+点击 触发，普通点击保持阅读不被打断。
  handlePreviewClick(event, doc) {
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
    // 条目级 span（拆分后的单条引用）优先：直接按 data-key 跳转
    const item = targetEl.closest(".mew-cite-item");
    if (item && item.dataset && item.dataset.key) {
      const key = item.dataset.key;
      const el = doc.getElementById("ref-" + key) || doc.getElementById("ref-" + key.toLowerCase());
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
      const key = keyAtClickSegment(cite, event, doc, keys);
      const el = doc.getElementById("ref-" + key) || doc.getElementById("ref-" + key.toLowerCase());
      if (el) {
        event.preventDefault();
        this.scrollToElement(el);
      }
    }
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
    const content = newPage();
    const rootStyle = win.getComputedStyle(pages[0].parentNode);
    const padY = parseFloat(rootStyle.paddingTop) || 90;
    const avail = PAGE_H - padY * 2;
    // 先把元素放进首页测实际高度（页宽会影响折行），再按高度决策分页。
    const heights = [];
    for (const el of nodes) {
      content.appendChild(el);
      const style = win.getComputedStyle(el);
      heights.push(
        el.getBoundingClientRect().height +
        (parseFloat(style.marginTop) || 0) +
        (parseFloat(style.marginBottom) || 0)
      );
    }
    const pageGroups = computePageBreaks(heights, avail);
    // 按 group 重新分配元素到各页
    const containers = [];
    for (let p = 0; p < pageGroups.length; p++) {
      containers.push(p === 0 ? content : newPage());
    }
    pageGroups.forEach((group, p) => {
      for (const index of group) containers[p].appendChild(nodes[index]);
    });
    // 页码（近似页序，与 Word 实际分页可能有差异）
    for (let p = 0; p < containers.length; p++) {
      const pageEl = containers[p].parentNode;
      const pageNo = doc.createElement("div");
      pageNo.className = "mew-page-no";
      pageNo.textContent = (p + 1) + " / " + containers.length;
      pageEl.appendChild(pageNo);
    }
    const banner = doc.body.querySelector(".mew-preview-banner");
    if (banner) doc.body.insertBefore(banner, doc.body.firstChild);
  }
}

// 定位点击落在引用簇内的第几条：按点击处字符偏移与分隔符的实际位置判定。
// 纯函数（offset 可测）。
export function keyIndexAtOffset(text, offset, keys) {
  if (offset < 0) return 0;
  let count = 0;
  const sepRe = /;\s*/g;
  let m;
  while ((m = sepRe.exec(text))) {
    if (offset < m.index) break;
    count++;
  }
  return Math.min(count, keys.length - 1);
}

function keyAtClickSegment(cite, event, doc, keys) {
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
    const index = keyIndexAtOffset(text, offset, keys);
    return keys[index] || keys[0];
  } catch {
    return keys[0];
  }
}

// 图片缩到预览宽度后转 JPEG（Electron 渲染端 canvas；宽度上限与体积
// 配额由 preview-logic 的常量约定）。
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

export async function runExportPreview(plugin, file, config, silent = false) {
  const t = plugin.t.bind(plugin);
  if (!(file && typeof file.extension === "string" && file.extension.toLowerCase() === "md")) {
    new Notice(t("preview.needMarkdown"));
    return Promise.resolve();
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
    return Promise.reject(new Error(t("preview.pandocMissing")));
  }
  const adapter = plugin.app.vault.adapter;
  const vaultRoot = String(
    (typeof adapter.getPath === "function" && adapter.getPath()) ||
    adapter.basePath ||
    ""
  ).trim();
  if (!vaultRoot) {
    return Promise.reject(new Error(t("preview.vaultPathMissing")));
  }

  return plugin.app.vault.read(file).then((source) => {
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
    const { bibliography, csl } = resolveBibliographyConfig(frontmatter, vaultRoot);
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
    // 公式编号由 preview-logic 注入（见下方后处理），口径与顺序导出一致。
    const scriptsDir = runtimeRoot ? path.join(path.dirname(runtimeRoot), "scripts") : "";
    if (scriptsDir && fs.existsSync(path.join(scriptsDir, "true_scripts.lua"))) {
      args.push("--lua-filter=" + path.join(scriptsDir, "true_scripts.lua"));
    }
    if (bibliography) args.push("--bibliography=" + bibliography);
    if (csl) args.push("--csl=" + csl);

    const cleanup = () => {
      try { fs.unlinkSync(sourcePath); } catch { /* 临时文件清理失败可忽略 */ }
    };
    return runPandoc(pandocPath, args, vaultRoot, t)
      .then(() => {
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
          const label = target.kind === "fig" ? titles.fig : target.kind === "tbl" ? titles.tbl : titles.eq;
          const map = numbers[target.kind];
          const number = map ? map.get(target.id) : null;
          if (number == null) return "";
          const text = target.refOnly ? String(number) : label + " " + number;
          // 公式编号输出为带 data-eqid 的锚 span：公式行重排据此生成行锚点。
          if (target.kind === "eq") {
            return "<span class=\"mew-eq-anchor\" data-eqid=\"" + target.id + "\">" + text + "</span>";
          }
          // 包为内部锚链接：屏幕预览 Ctrl+点击跳转；打印/导出 PDF 时保留为
          // PDF 内部链接，指向对应图表的 id（fig:/tbl:<id>）。
          return "<a href=\"#" + target.kind + ":" + target.id + "\" class=\"mew-xref\" data-kind=\"" + target.kind + "\" data-id=\"" + target.id + "\">" + text + "</a>";
        });
        // 引用簇条目级拆分：把 citeproc 渲染的文本按分号切成独立条目 span，
        // 每条携带对应的 citekey——点击跳转零推算、精确命中。
        bodyHtml = splitCitationClusterItems(bodyHtml);
        bodyHtml = applyCitationLanguageFix(bodyHtml);
        bodyHtml = applyTableNoteStyle(bodyHtml);
        bodyHtml = applyFigureCaptionNumbers(bodyHtml, numbers, titles);
        const en = collectEnTableCaptions(bodyHtml);
        bodyHtml = applyTableCaptions(en.html, numbers, titles, en.captions);
        bodyHtml = stripCellAlignment(bodyHtml);
        bodyHtml = applyEqRowLayout(bodyHtml);
        return resolvePreviewImages(bodyHtml, file.path, vaultRoot, downscaleImage).then((withImages) => {
          // 打印对话框的建议文件名取自文档标题——用笔记名（与导出 Word 一致）。
          const page = buildPreviewDocument(withImages, buildPreviewCss(config), t("preview.banner"), file.basename);

          const existing = plugin.app.workspace.getLeavesOfType(PREVIEW_VIEW_TYPE)[0];
          const leaf = existing || plugin.app.workspace.getRightLeaf(false);
          if (!leaf) return;
          if (!existing) {
            leaf.setViewState({ type: PREVIEW_VIEW_TYPE, active: true });
          }
          plugin.app.workspace.revealLeaf(leaf);
          const view = leaf.view;
          if (view && view.setPreview) {
            view.setPreviewContext(file, config);
            view.setPreview(page, file.basename, numbers, titles);
          } else if (!silent) {
            new Notice(t("preview.viewMissing"));
          }
        });
      })
      .then(
        (result) => { cleanup(); return result; },
        (error) => { cleanup(); throw error; }
      );
  });
}

// 引用簇条目级拆分：citeproc 渲染的文本按分号切成独立条目 span，
// 每条携带对应的 citekey（data-key 与 data-cites 的顺序一致），
// 点击跳转直接按 data-key 定位文献表条目，无需坐标推算。
export function splitCitationClusterItems(html) {
  return html.replace(
    /(<span class="citation"[^>]*data-cites="([^"]+)"[^>]*>)([\s\S]*?)(<\/span>)/gi,
    (match, head, keysAttr, body, tail) => {
      const keys = keysAttr.split(/\s+/).filter(Boolean);
      if (keys.length <= 1) return match;
      // 按分号切段；段内可能含 <math>/<strong> 等内联标签，原样保留
      const rawParts = body.split(/;/);
      if (rawParts.length !== keys.length) return match; // 段数与 key 数不符时保持原样
      const parts = [];
      for (let i = 0; i < rawParts.length; i++) {
        const key = keys[i] || "";
        parts.push(
          '<a href="#ref:' + key + '" class="mew-cite-item" data-key="' + key + '">' + rawParts[i] + (i < rawParts.length - 1 ? ";" : "") + "</a>"
        );
      }
      return head + parts.join("") + tail;
    }
  );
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

// 图片缩到预览宽度后转 JPEG（Electron 渲染端 canvas；宽度上限与体积
// 配额由 preview-logic 的常量约定）。
