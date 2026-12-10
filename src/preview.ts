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
  mapScrollRatio,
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
// 双向滚动同步的防乒乓锁：程序化滚动触发的事件在此时间窗内被忽略。
const SYNC_LOCK_MS = 160;

// decodeURIComponent 的安全版：编码异常时退回原串，不阻断跳转。
function decodeURIComponentSafe(text) {
  try { return decodeURIComponent(text); } catch { return text; }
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
    this.syncLock = 0;
    this.mdSyncFrame = 0;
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
      // 预览滚动 → MD 编辑器跟随（文档随刷新整体替换，监听器随之销毁，无需手动解绑）
      const previewScroller = doc.scrollingElement || doc.documentElement;
      if (previewScroller) {
        previewScroller.addEventListener("scroll", () => this.syncFromPreview(previewScroller), { passive: true });
      }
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
    // MD 编辑器滚动 → 预览跟随：捕获阶段监听主窗口全部滚动事件，
    // 处理器内部再过滤出源笔记编辑器的滚动容器（叶子开关不影响此单一绑定）。
    this.registerDomEvent(
      window,
      "scroll",
      (event) => this.handleWindowScrollCapture(event),
      { capture: true }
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
    if (this.mdSyncFrame) {
      globalThis.cancelAnimationFrame(this.mdSyncFrame);
      this.mdSyncFrame = 0;
    }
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

  // 预览内点击跳转：文献引用 → 文献表条目；图表/公式引用 → 对应位置。
  // 仅 Ctrl/Cmd+点击 触发跳转；无论是否按 Ctrl 都拦截引用锚点的原生跳转
  //（不按 Ctrl 时点击不应发生任何事，避免 iframe 原生锚点跳到顶部出现"空白"）。
  handlePreviewClick(event, doc) {
    const targetEl = event.target;
    if (!targetEl || typeof targetEl.closest !== "function") return;
    // 文献引用锚点：citeproc/归一化输出的每条 <a href="#ref-KEY"> 自带
    // 正确 key（与簇内渲染顺序无关），直接按 href 定位，零推算。
    const anchor = targetEl.closest("a.mew-cite-item");
    if (anchor) {
      event.preventDefault();
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = (anchor.dataset && anchor.dataset.key) || decodeURIComponentSafe((anchor.getAttribute("href") || "").replace(/^#ref-/, ""));
      if (!key) return;
      const el = doc.getElementById("ref-" + key) || doc.getElementById("ref-" + key.toLowerCase());
      if (el) this.scrollToElement(el);
      return;
    }
    if (!(event.ctrlKey || event.metaKey)) return;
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

  // ── 双向滚动同步：MD 编辑器 ⇄ 预览面板 ──
  // 预览侧滚动容器是 iframe 内部文档（页高跟随内容）；
  // MD 侧是各叶子编辑器的 CM6 scrollDOM。两侧都按可滚动范围等比例映射，
  // 程序化滚动用时间戳锁防止乒乓。

  syncEnabled() {
    const settings = this.plugin.exportSettings;
    return !settings || settings.scrollSync !== false;
  }

  // 源笔记当前在所有 markdown 叶子中的编辑器滚动容器（可能多窗格打开）。
  getMarkdownScrollers() {
    const out = [];
    if (!(this.sourceFile instanceof TFile)) return out;
    let leaves = [];
    try { leaves = this.plugin.app.workspace.getLeavesOfType("markdown") || []; } catch { return out; }
    for (const leaf of leaves) {
      const view = leaf && leaf.view;
      if (!view || typeof view.getFile !== "function") continue;
      let file = null;
      try { file = view.getFile(); } catch { continue; }
      if (!file || file.path !== this.sourceFile.path) continue;
      const scroller = view.editor && view.editor.cm && view.editor.cm.scrollDOM;
      if (scroller) out.push(scroller);
    }
    return out;
  }

  // MD 编辑器滚动 → 预览跟随（rAF 节流，一帧最多写一次）。
  syncFromMarkdown(scroller) {
    if (this.mdSyncFrame) return;
    this.mdSyncFrame = globalThis.requestAnimationFrame(() => {
      this.mdSyncFrame = 0;
      if (!this.syncEnabled() || Date.now() < this.syncLock) return;
      const doc = this.frame && this.frame.contentDocument;
      const target = doc && (doc.scrollingElement || doc.documentElement);
      if (!target || !scroller || !scroller.isConnected) return;
      const top = mapScrollRatio(
        scroller.scrollTop,
        scroller.scrollHeight - scroller.clientHeight,
        target.scrollHeight - target.clientHeight
      );
      if (Math.abs(target.scrollTop - top) < 2) return;
      this.syncLock = Date.now() + SYNC_LOCK_MS;
      target.scrollTop = top;
    });
  }

  // 预览滚动 → MD 编辑器跟随。
  syncFromPreview(previewScroller) {
    if (!this.syncEnabled() || Date.now() < this.syncLock) return;
    const scrollers = this.getMarkdownScrollers();
    if (!scrollers.length) return;
    const srcMax = previewScroller.scrollHeight - previewScroller.clientHeight;
    for (const scroller of scrollers) {
      const top = mapScrollRatio(
        previewScroller.scrollTop,
        srcMax,
        scroller.scrollHeight - scroller.clientHeight
      );
      if (Math.abs(scroller.scrollTop - top) < 2) continue;
      this.syncLock = Date.now() + SYNC_LOCK_MS;
      scroller.scrollTop = top;
    }
  }

  // 主窗口捕获阶段滚动：只认源笔记编辑器的滚动容器，其余（设置页、
  // 其他笔记窗格等）一律忽略。单一绑定不随叶子开合失效。
  handleWindowScrollCapture(event) {
    const target = event && event.target;
    if (!target || target.nodeType !== 1) return;
    const scrollers = this.getMarkdownScrollers();
    if (!scrollers.length || scrollers.indexOf(target) === -1) return;
    this.syncFromMarkdown(target);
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
    // 先把元素放进首页测实际堆叠位置（页宽会影响折行）。超高图片先压到
    // 版心内（与 Word 导出的纵向缩放行为一致），否则它在任何页都放不下。
    for (const el of nodes) content.appendChild(el);
    for (const img of Array.from(content.querySelectorAll("img"))) {
      if (img.getBoundingClientRect().height > avail - 24) {
        img.style.maxHeight = (avail - 24) + "px";
        img.style.width = "auto";
      }
    }
    // 相邻元素 offsetTop 之差即净高：自动计入外边距折叠，比逐个累加
    // margin 更接近真实排版，分页点更准。
    const heights = [];
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (i < nodes.length - 1) {
        heights.push(nodes[i + 1].offsetTop - el.offsetTop);
      } else {
        const style = win.getComputedStyle(el);
        heights.push(el.offsetHeight + (parseFloat(style.marginBottom) || 0));
      }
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
      // link-citations：citeproc 给每条引用输出自带正确 key 的锚点
      //（<a href="#ref-KEY">）。GB/T 等样式会按引用编号重排簇内条目，
      // 渲染顺序与源顺序不一致，只有 citeproc 自己的锚点能做到点哪条跳哪条。
      "-M", "link-citations=true",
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
        // 引用条目锚点归一化：citeproc（link-citations）已为每条引用生成
        // 带正确 key 的锚点，这里补 data-key 供点击跳转与样式使用；
        // 无锚点的残留簇退回文本拆分兜底。
        bodyHtml = annotateCitationAnchors(bodyHtml);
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

// 引用条目锚点归一化。citeproc 在 link-citations 下输出
// <a href="#ref-KEY" role="doc-biblioref">作者, 年份</a>，锚点自带正确 key，
// 与簇内渲染顺序无关（GB/T 样式会重排，按位置配 key 必然错位——历史教训）。
// 本函数：①给每个 #ref- 锚点补 class="mew-cite-item" 与 data-key；
// ②簇内没有锚点时（citeproc 未链接的异常路径）退回按分号文本拆分兜底，
// 兜底仅在 key 数与段数一致时生效，href 统一指向文献表条目 id（ref-KEY）。
export function annotateCitationAnchors(html) {
  let anchored = html.replace(
    /<a href="#ref-([^"]+)"/g,
    (_match, rawKey) => {
      let key = rawKey;
      try { key = decodeURIComponent(rawKey); } catch { /* 保留原样 */ }
      return '<a href="#ref-' + rawKey + '" class="mew-cite-item" data-key="' + key + '"';
    }
  );
  // 兜底：未被 citeproc 链接的多条目簇（span 内无 <a），按分号拆分。
  anchored = anchored.replace(
    /(<span class="citation"[^>]*data-cites="([^"]+)"[^>]*>)([\s\S]*?)(<\/span>)/gi,
    (match, head, keysAttr, body, tail) => {
      if (/<a\s/i.test(body)) return match; // 已有锚点，交给上面的归一化结果
      const keys = keysAttr.split(/\s+/).filter(Boolean);
      if (keys.length <= 1) return match;
      const rawParts = body.split(/;/);
      if (rawParts.length !== keys.length) return match; // 段数与 key 数不符时保持原样
      const parts = [];
      for (let i = 0; i < rawParts.length; i++) {
        const key = keys[i] || "";
        parts.push(
          '<a href="#ref-' + key + '" class="mew-cite-item" data-key="' + key + '">' + rawParts[i] + (i < rawParts.length - 1 ? ";" : "") + "</a>"
        );
      }
      return head + parts.join("") + tail;
    }
  );
  return anchored;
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
