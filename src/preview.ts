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
  backfillFigureGaps,
  buildDocTitleHtml,
  collectTableCaptions,
  countLabelNumbers,
  detectDocumentLanguage,
  findOrphanTableLabels,
  fixCitationLanguageDoc,
  fixResidualCrossrefsDoc,
  ensureBundledPandocStyle,
  isSplittableParagraph,
  mapScrollRatio,
  pandocStyleFallback,
  parseBibLanguages,
  planParagraphSplit,
  replaceCrossReferences,
  resolveBibliographyConfig,
  resolvePreviewImages,
  resolveStylePath,
  splitParagraphAt,
  extractCitedKeys,
  extractBibEntries,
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
// 段落跨页切分 + 图片换页回填：1.7.7 引入后在部分真实文档上产生分页错乱
//（内容块顺序异常、首页空白），暂默认关闭——预览回到整块分页的稳定行为，
// 修复验证后再放开。
const PARAGRAPH_SPLIT_ENABLED = false;
const REFRESH_DEBOUNCE_MS = 1500;
// 双向滚动同步的防乒乓锁：程序化滚动触发的事件在此时间窗内被忽略。
const SYNC_LOCK_MS = 160;

// decodeURIComponent 的安全版：编码异常时退回原串，不阻断跳转。
function decodeURIComponentSafe(text) {
  try { return decodeURIComponent(text); } catch { return text; }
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
    this.langMap = new Map();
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
          // 渲染后强制回到文档顶部：Chromium 会恢复 iframe 旧滚动位置，
          // 旧位置停在文档中部 + 悬浮横幅，会被误判为"标题/摘要丢失"。
          try {
            const sc = doc.scrollingElement || doc.documentElement;
            if (sc) sc.scrollTop = 0;
            doc.body.scrollTop = 0;
          } catch { /* 滚动重置失败可忽略 */ }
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
    // macOS 没有 Microsoft Print to PDF，对应入口是打印对话框的 PDF 菜单。
    const guideKey = process.platform === "darwin" ? "preview.pdfGuideMac" : "preview.pdfGuide";
    const guideNotice = new Notice(t(guideKey), 0);
    setTimeout(() => guideNotice.hide(), 60000);
    // 打印对话框的建议文件名取自"打印任务名"（Chromium 从文档标题生成）。
    // 从沙箱 srcdoc iframe 发起打印时 Chromium 常拿不到 iframe 标题（文件名
    // 变空白），故打印期间把顶层窗口标题与 iframe 标题同时临时设为笔记名，
    // 结束后恢复（Obsidian 自身也会在切换文件时重写窗口标题，不受影响）。
    const prevTitle = window.document.title;
    const name = this.sourceName || prevTitle;
    try { window.document.title = name; } catch { /* 标题不可写时跳过 */ }
    try {
      if (frame.contentDocument) frame.contentDocument.title = name;
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } catch (error) {
      guideNotice.hide();
      new Notice(t("preview.pdfFailed", { message: String(error?.message || error) }));
    } finally {
      // 若 print() 同步阻塞（Electron 内通常如此），返回即对话框已结束；
      // 异步实现下 5 秒后兜底恢复，标题短暂停留为笔记名无实际影响。
      setTimeout(() => {
        try { window.document.title = prevTitle; } catch { /* 忽略 */ }
      }, 5000);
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

  setPreview(html, sourceName, labelNumbers, titles, langMap) {
    this.html = html;
    this.sourceName = sourceName || "";
    if (labelNumbers) this.labelNumbers = labelNumbers;
    if (titles) this.labelTitles = titles;
    if (langMap) this.langMap = langMap;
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
  // 优先按 Zotero 语言字段（langMap）逐条修正，字段缺失才按文字推断。
  fixCitationLanguage(doc) {
    fixCitationLanguageDoc(doc, this.langMap);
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
  // 判定逻辑在 resolvePreviewClickAction（纯函数，可单测）；无论是否按
  // Ctrl 都拦截锚点原生跳转（普通点击不动作，避免 iframe 原生锚点跳到
  // 空白处），按住 Ctrl/Cmd 才实际滚动。
  handlePreviewClick(event, doc) {
    const action = resolvePreviewClickAction(event.target, doc, {
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      clientX: event.clientX,
      clientY: event.clientY
    });
    if (!action) return;
    event.preventDefault();
    if (action.requiresCtrl && !(event.ctrlKey || event.metaKey)) return;
    if (action.type === "cite") {
      const el = doc.getElementById("ref-" + action.key) || doc.getElementById("ref-" + action.key.toLowerCase());
      if (el) this.scrollToElement(el);
    } else if (action.type === "xref") {
      const el = doc.getElementById(action.anchorId);
      if (el) this.scrollToElement(el);
    }
  }

  scrollToElement(el) {
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("mew-flash");
    setTimeout(() => el.classList.remove("mew-flash"), 4000);
  }

  // ── 双向滚动同步（默认关闭，用户明确不需要；开启后按比例跟随）──
  // 预览侧滚动容器是 iframe 内部文档（页高跟随内容）；
  // MD 侧是各叶子编辑器的 CM6 scrollDOM。两侧都按可滚动范围等比例映射，
  // 程序化滚动用时间戳锁防止乒乓。

  syncEnabled() {
    const settings = this.plugin.exportSettings;
    return !!(settings && settings.scrollSync === true);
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
    // 标题孤行判定：h1-h6 视为标题，页尾标题随下一段一起换页
    let pageGroups = computePageBreaks(heights, avail, (index) =>
      /^h[1-6]$/i.test(nodes[index].tagName || "")
    );
    // 图片换页自动回填（与正式导出一致）：图放不下整体挪到下页时，
    // 把图后的连续正文段提前填补当前页底的空白。
    if (PARAGRAPH_SPLIT_ENABLED) pageGroups = backfillFigureGaps(pageGroups, heights, avail, (index) => {
      const el = nodes[index];
      const tag = String(el.tagName || "").toLowerCase();
      const hasImg = tag === "img" || (typeof el.querySelector === "function" && !!el.querySelector("img"));
      const figure = hasImg || tag === "figure";
      const barrier =
        /^h[1-6]$/i.test(el.tagName || "") ||
        ["table", "figure", "math"].includes(tag) ||
        (typeof el.querySelector === "function" && !!el.querySelector("table, figure, math")) ||
        (el.classList && el.classList.contains("mew-eq-row"));
      return { figure, filler: tag === "p" && !hasImg && !barrier };
    });
    // 按 group 重新分配元素到各页
    const containers = [];
    for (let p = 0; p < pageGroups.length; p++) {
      containers.push(p === 0 ? content : newPage());
    }
    const lineHeightOf = (el) => {
      try {
        const lh = parseFloat(win.getComputedStyle(el).lineHeight);
        return lh > 0 ? lh : 0;
      } catch {
        return 0;
      }
    };
    // 切点精修：在克隆上二分试切并真实测量高度，找到"前半高度 ≤ 目标
    // 高度"的最大切点。字符数估算只能给初值——行的实际占位受标点、行内
    // 标记影响，估算会留下空带或把切点推得过晚。
    const refineSplitCut = (el, initialCut, targetHeight) => {
      const total = (el.textContent || "").length;
      if (total < 6) return Math.max(1, Math.min(initialCut, total - 1));
      let lo = 2;
      let hi = total - 2;
      let cut = Math.max(lo, Math.min(initialCut, hi));
      for (let iter = 0; iter < 8; iter++) {
        const trial = cloneKeepHead(el, cut);
        content.appendChild(trial);
        const h = trial.offsetHeight || 0;
        if (trial.parentNode) trial.parentNode.removeChild(trial);
        if (h <= 0) break;
        const lh = lineHeightOf(el) || 24;
        if (h <= targetHeight && targetHeight - h < lh * 0.5) break; // 已贴近页底
        if (h <= targetHeight) {
          lo = Math.max(lo, cut);
          const step = Math.max(1, Math.round(((targetHeight - h) / targetHeight) * (hi - cut)));
          cut = Math.min(hi, cut + step);
        } else {
          hi = Math.min(hi, cut);
          cut = Math.max(lo, Math.round((lo + hi) / 2));
        }
        if (hi - lo <= 2) break;
      }
      return cut;
    };
    let prevLeftover = 0; // 上一页剩余未填空间
    for (let p = 0; p < pageGroups.length; p++) {
      const group = pageGroups[p];
      let used = 0; // 本页已用高度
      for (let gi = 0; gi < group.length; gi++) {
        const index = group[gi];
        const el = nodes[index];
        const h = Number(heights[index]) || 0;
        const lh = lineHeightOf(el) || 24;
        const minLines = 2;
        // ① 页首节点：上一页还有 ≥2 行空间时，边界切分回填上一页
        if (PARAGRAPH_SPLIT_ENABLED && gi === 0 && p > 0 && prevLeftover >= minLines * lh && isSplittableParagraph(el)) {
          const plan = planParagraphSplit((el.textContent || "").length, h, lh, prevLeftover, minLines);
          if (plan.splittable) {
            const cut = refineSplitCut(el, plan.cutChars, prevLeftover);
            const restEl = splitParagraphAt(doc, el, cut);
            restEl.classList.add("mew-p-cont");
            containers[p].appendChild(restEl);
            // 前半必须显式移入上一页容器：el 此刻还挂在第一页的测量容器里，
            // 若不移走，所有被切段的前半都会堆到第 1 页、打乱全文顺序
            containers[p - 1].appendChild(el);
            used = Math.max(1, h - prevLeftover); // 本页以余段开始
            prevLeftover = 0; // 上一页已被填满
            continue;
          }
        }
        const remainingNow = avail - used;
        // ② 本页装不下：可切段落切成两段，前半填满本页，余段紧随其后，
        //    本页后续节点接在余段之后（标题后大段落放不下同样适用）
        if (PARAGRAPH_SPLIT_ENABLED && h > remainingNow && remainingNow >= minLines * lh && isSplittableParagraph(el)) {
          const plan = planParagraphSplit((el.textContent || "").length, h, lh, remainingNow, minLines);
          if (plan.splittable) {
            const cut = refineSplitCut(el, plan.cutChars, remainingNow);
            const restEl = splitParagraphAt(doc, el, cut);
            restEl.classList.add("mew-p-cont");
            containers[p].appendChild(el); // 前半（从测量容器移入本页）
            containers[p].appendChild(restEl); // 余段；本页后续节点接在其后
            used = avail; // 前半按剩余空间填满
            prevLeftover = 0;
            continue;
          }
        }
        containers[p].appendChild(el);
        used += h;
      }
      prevLeftover = avail - used;
    }
    // 完整性校验：重排后所有节点必须按原始顺序、恰好出现一次。
    // 切分/回填/空页丢弃叠加后一旦出现乱序或丢失，立即回退安全分页
    // （按原始顺序整块分配，牺牲切分保内容），不再让问题内容呈现。
    const posIndex = new Map(nodes.map((n, i) => [n, i]));
    const seen = new Set();
    const seq = [];
    let ordered = true;
    let prevIdx = -1;
    for (const c of containers) {
      for (const child of Array.from(c.children)) {
        const i = posIndex.get(child);
        if (i === undefined || seen.has(i)) { ordered = false; continue; }
        seen.add(i);
        if (i <= prevIdx) ordered = false;
        prevIdx = i;
        seq.push(i);
      }
    }
    if (!ordered || seen.size !== nodes.length) {
      new Notice(t("preview.orderSafetyFallback"), 12000);
      // 安全模式：按原始顺序与原始分组重新分配（不做切分/回填/孤行处理）
      for (let p = 0; p < pageGroups.length; p++) {
        for (const index of pageGroups[p]) containers[p].appendChild(nodes[index]);
      }
    }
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

// 预览点击行为判定（纯函数，可单测）。返回值：
//   {type:"cite", key, requiresCtrl:true}  文献条目跳转（Ctrl 才滚动）
//   {type:"xref", anchorId, requiresCtrl:true} 图表/公式跳转
// 全部结果都要求调用方 preventDefault（拦截 iframe 原生锚点导航——
// 不按 Ctrl 的点击必须什么都不发生，而不是跳到空白处）。
export function resolvePreviewClickAction(targetEl, doc, opts) {
  const o = opts || {};
  const ctrl = !!(o.ctrlKey || o.metaKey);
  if (!targetEl || typeof targetEl.closest !== "function") return null;
  // ① 条目级引用锚点：每条自带 key（link-citations，与簇内渲染顺序无关）
  const anchor = targetEl.closest("a.mew-cite-item");
  if (anchor) {
    const key = (anchor.dataset && anchor.dataset.key) || decodeURIComponentSafe((anchor.getAttribute("href") || "").replace(/^#ref-/, ""));
    return key ? { type: "cite", key, requiresCtrl: true } : null;
  }
  // ② 未归一化的文献表锚点兜底：同样拦截并按 href 的 key 定位
  const refAnchor = targetEl.closest('a[href^="#ref"]');
  if (refAnchor) {
    const key = decodeURIComponentSafe((refAnchor.getAttribute("href") || "").replace(/^#ref[:-]/, ""));
    return key ? { type: "cite", key, requiresCtrl: true } : null;
  }
  // ③ 图表/公式编号锚点
  const xref = targetEl.closest(".mew-xref");
  if (xref && xref.dataset && xref.dataset.kind && xref.dataset.id) {
    return { type: "xref", anchorId: xref.dataset.kind + ":" + xref.dataset.id, requiresCtrl: true };
  }
  // ④ 点在引用簇的括号/分隔符上：取簇内离点击处最近的条目锚点（有布局时）；
  //    无布局（测试环境）或无锚点时退回字符偏移推算。
  const cite = targetEl.closest("span.citation");
  if (cite && cite.dataset && cite.dataset.cites) {
    const keys = String(cite.dataset.cites).split(/\s+/).filter(Boolean);
    if (!keys.length) return null;
    let key = "";
    const items = cite.querySelectorAll("a.mew-cite-item[data-key]");
    if (items.length && typeof items[0].getBoundingClientRect === "function") {
      let best = null;
      let bestDist = Infinity;
      let anyRect = false;
      for (const item of items) {
        const r = item.getBoundingClientRect();
        if (r && (r.width > 0 || r.height > 0)) {
          anyRect = true;
          const dx = (o.clientX || 0) - (r.left + r.width / 2);
          const dy = (o.clientY || 0) - (r.top + r.height / 2);
          const d = dx * dx + dy * dy;
          if (d < bestDist) { bestDist = d; best = item; }
        }
      }
      if (anyRect && best) key = best.dataset.key;
    }
    if (!key) key = keyAtClickSegment(cite, o.clientX, o.clientY, doc, keys);
    return key ? { type: "cite", key, requiresCtrl: true } : null;
  }
  return null;
}

function keyAtClickSegment(cite, clientX, clientY, doc, keys) {
  try {
    if (!doc.caretRangeFromPoint) return keys[0];
    const range = doc.caretRangeFromPoint(clientX, clientY);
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
            resolve(canvas.toDataURL("image/jpeg", 0.72));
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
    const tableCaptions = collectTableCaptions(source);
    const orphanLabels = findOrphanTableLabels(source);
    if (orphanLabels.length) {
      // 游离标签点名：这些表没有题注、不会编号（与导出 Word 一致），
      // 但多半是作者想给表加编号时写错了位置。
      new Notice(t("preview.orphanTableLabels", { labels: orphanLabels.join("、"), count: String(orphanLabels.length) }), 15000);
    }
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
    const { bibliography: bibliographyFromConfig, csl: cslConfigured } = resolveBibliographyConfig(frontmatter, vaultRoot);
    // 随稿文献库：笔记没配 bibliography 时，自动找同目录的 "<笔记名>.bib"
    //（作者机器上一键生成、随库同步，其他人无需 Zotero）。
    let bibliography = bibliographyFromConfig;
    if (!bibliography) {
      try {
        const companion = path.join(vaultRoot, file.path, "..", file.basename + ".bib");
        const companionPath = path.normalize(companion);
        if (fs.existsSync(companionPath)) bibliography = companionPath;
      } catch { /* 路径异常时按未配置处理 */ }
    }
    if (!bibliography) {
      new Notice(t("preview.bibMissing"));
    }
    // 样式路径跨机器回退解析：frontmatter 写死的绝对路径（如别人的
    // Zotero 目录）在本机不存在时，依次尝试库内同名文件与本机
    // ~/Zotero/styles/；都没有则降级为不带 --csl 渲染（不再整体失败）。
    const csl = resolveStylePath(cslConfigured, vaultRoot);
    if (cslConfigured && !csl) {
      new Notice(t("preview.cslMissing", { path: cslConfigured }), 12000);
    }
    // 逐条文献的 Zotero 语言字段（langid/language），供 等/et al. 精确判定。
    let langMap = new Map();
    if (bibliography) {
      try {
        const bibPath = path.isAbsolute(bibliography) ? bibliography : path.join(vaultRoot, bibliography);
        langMap = parseBibLanguages(fs.readFileSync(bibPath, "utf8"));
      } catch { // 文献库读取失败不阻断预览，语言判定退回文字推断
        langMap = new Map();
      }
    }
    const buildArgs = (stylePath) => {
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
      if (stylePath) args.push("--csl=" + stylePath);
      return args;
    };

    const cleanup = () => {
      try { fs.unlinkSync(sourcePath); } catch { /* 临时文件清理失败可忽略 */ }
    };
    return runPandoc(pandocPath, buildArgs(csl), vaultRoot, t)
      .catch((primaryError) => {
        // 样式失败的两级回退（都失败才抛原始错误）：
        // ① 同目录存在 "<名字>-pandoc.csl" 兼容版（作者机器上的常见形态）；
        // ② 插件内置的 pandoc 兼容 GB/T 样式（其他机器的保底，任何机器可用）。
        const sibling = pandocStyleFallback(csl);
        const bundled = ensureBundledPandocStyle(workDir);
        if (sibling) {
          return runPandoc(pandocPath, buildArgs(sibling), vaultRoot, t)
            .catch((siblingError) => {
              if (!bundled) throw siblingError;
              return runPandoc(pandocPath, buildArgs(bundled), vaultRoot, t)
                .catch(() => {
                  throw primaryError;
                });
            });
        }
        if (bundled) {
          return runPandoc(pandocPath, buildArgs(bundled), vaultRoot, t)
            .catch(() => {
              throw primaryError;
            });
        }
        throw primaryError;
      })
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
        bodyHtml = applyCitationLanguageFix(bodyHtml, langMap);
        bodyHtml = applyTableNoteStyle(bodyHtml);
        bodyHtml = applyFigureCaptionNumbers(bodyHtml, numbers, titles);
        const en = collectEnTableCaptions(bodyHtml);
        bodyHtml = applyTableCaptions(en.html, numbers, titles, en.captions, tableCaptions);
        bodyHtml = stripCellAlignment(bodyHtml);
        bodyHtml = applyEqRowLayout(bodyHtml);
        return resolvePreviewImages(bodyHtml, file.path, vaultRoot, downscaleImage).then((withImages) => {
          // 打印对话框的建议文件名取自文档标题——用笔记名（与导出 Word 一致）。
          // 横幅带渲染时间与插件版本：面板会保留上一次的内容，且插件代码
          // 只有禁用/启用才更新——时间戳+版本号让"新代码旧渲染"一目了然。
          const renderedAt = new Date();
          const hh = String(renderedAt.getHours()).padStart(2, "0");
          const mm = String(renderedAt.getMinutes()).padStart(2, "0");
          const pluginVersion = (this.plugin && this.plugin.manifest && this.plugin.manifest.version) || "";
          const banner =
            t("preview.banner") + " · v" + pluginVersion + " · " + hh + ":" + mm;
          // 英文稿首行缩进按半角字符（与正式导出一致）
          const docLang = detectDocumentLanguage(source, frontmatter);
          // frontmatter 标题注入为文档大标题（正文已有同名标题时跳过）
          const withTitle = buildDocTitleHtml(frontmatter, withImages);
          const page = buildPreviewDocument(
            withTitle,
            buildPreviewCss({ ...config, doc_language: docLang }),
            banner,
            file.basename
          );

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
            view.setPreview(page, file.basename, numbers, titles, langMap);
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
  // 注意：pandoc html5 writer 会在标签内折行（<a\nhref=...>），属性间必须允许任意空白
  let anchored = html.replace(
    /<a\s+href="#ref-([^"]+)"/g,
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
