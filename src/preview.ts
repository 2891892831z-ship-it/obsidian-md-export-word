// @ts-nocheck
// 导出效果演练预览：视图层。全部处理逻辑在 ./preview-logic（可独立测试），
// 本文件只负责 Obsidian 视图壳、事件接线与 Pandoc 进程调用。
import { ItemView, Menu, Modal, Notice, Setting, TFile, setIcon } from "obsidian";
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { publishPreviewFile, uniqueOutputPath } from "./output-path";
import { previewPdfElectron, previewPdfSnapshot, writePreviewPdf } from "./preview-pdf";
import { previewWordSnapshot, writePreviewWord } from "./preview-docx";
import { preparePreviewBibliography } from "./preview-bibliography";
import { optimizePreviewTable, setTableColumns, splitPreviewTable } from "./preview-tables";
import { PreviewTableEditor } from "./preview-table-editor";
import {
  IMAGE_MIME,
  PLACEHOLDER_PATTERN,
  applyEqRowLayout,
  applyFigureCaptionNumbers,
  applyPreviewImageWidths,
  applyTableCaptions,
  applyTableNoteStyle,
  bibliographyPageBlocks,
  buildPreviewCss,
  buildPreviewDocument,
  collectEnTableCaptions,
  buildDocTitleHtml,
  collectTableCaptions,
  countLabelNumbers,
  detectDocumentLanguage,
  findOrphanTableLabels,
  fixCitationLanguageDoc,
  fixResidualCrossrefsDoc,
  isChineseAbstractHeading,
  ensureBundledPandocStyle,
  mapScrollRatio,
  normalizeLocalPreviewImagePaths,
  pandocStyleFallback,
  parseBibLanguages,
  parsePreviewImageWidth,
  replaceCrossReferences,
  renderCrossReferences,
  resolveBibliographyConfig,
  resolvePreviewImages,
  resolveStylePath,
  splitPreviewParagraph,
  smartTableColumnsDoc,
  stripCellAlignment
} from "./preview-logic";

// 测试专用：字符串层处理函数的 re-export（scripts/test-preview.mjs 使用）。
export {
  PLACEHOLDER_PATTERN,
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
const IMAGE_WIDTH_PRESETS = [50, 55, 65, 70, 75, 80, 85, 90, 95];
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
    this.renderController = null;
    this.previewReady = Promise.resolve();
    this.imageWidthsBySource = new Map();
    this.imageWidthHistory = new Map();
    this.tableWidthsBySource = new Map();
    this.landscapePagesBySource = new Map();
    this.tableEditor = new PreviewTableEditor();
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
    this.contentEl.classList.add("mew-export-preview-content");
    const toolbar = this.contentEl.createDiv({ cls: "mew-preview-toolbar" });
    const refreshButton = toolbar.createEl("button", {
      cls: "clickable-icon mew-preview-refresh",
      attr: { "aria-label": t("preview.refresh") }
    });
    setIcon(refreshButton, "refresh-cw");
    refreshButton.addEventListener("click", () => this.refresh());
    this.registerDomEvent(refreshButton, "contextmenu", (event) => this.showContextMenu(event));
    const formatButton = toolbar.createEl("button", {
      cls: "clickable-icon mew-preview-format",
      attr: { "aria-label": t("preview.modifyFormat") }
    });
    setIcon(formatButton, "sliders-horizontal");
    this.registerDomEvent(formatButton, "click", () => {
      if (this.sourceFile) void this.plugin.openPreviewFormat(this.sourceFile, {
        initialConfig: this.previewConfig,
        initialPreset: this.previewPreset,
        initialPdfName: this.previewPdfName,
        initialCitationStyleId: this.previewCitationStyle?.id || ""
      });
    });
    this.bibliographyButton = toolbar.createEl("button", {
      cls: "mew-preview-save mew-preview-bibliography",
      text: t("preview.bibliography"),
      attr: { "aria-label": t("format.includeBibliography.name") }
    });
    setIcon(this.bibliographyButton.createSpan(), "book-open");
    this.updateBibliographyButton();
    this.registerDomEvent(this.bibliographyButton, "click", () => {
      if (!this.sourceFile) return;
      this.previewConfig = {
        ...this.previewConfig,
        include_bibliography: this.previewConfig?.include_bibliography === false
      };
      this.updateBibliographyButton();
      this.applyHtml({ scrollTop: this.frame?.contentDocument?.scrollingElement?.scrollTop || 0 });
    });
    for (const [format, label, icon] of [["pdf", "PDF", "file-down"], ["word", "Word", "file-text"]]) {
      const button = toolbar.createEl("button", {
        cls: "mew-preview-save",
        text: label,
        attr: { "aria-label": t("preview." + format) }
      });
      setIcon(button.createSpan(), icon);
      this.registerDomEvent(button, "click", () => format === "pdf" ? this.exportPdf() : this.savePreview("word"));
      this.registerDomEvent(button, "contextmenu", event => this.showContextMenu(event));
    }
    this.frame = this.contentEl.createEl("iframe", {
      cls: "mew-export-preview-frame",
      attr: { sandbox: "allow-scripts allow-same-origin allow-modals" }
    });
    const frame = this.frame;
    this.registerDomEvent(this.contentEl, "keydown", event => this.handleImageUndo(event));
    this.registerDomEvent(frame, "load", () => {
      if (this.frame === frame && frame.contentDocument?.body !== this.renderedBody) this.applyHtml();
    });
    this.layoutObserver = new ResizeObserver(async () => {
      const ready = this.previewReady;
      await ready;
      if (this.frame === frame && ready === this.previewReady) this.paginateFrame();
    });
    this.layoutObserver.observe(frame);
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

  bindPreviewEvents(doc, body, signal) {
    const frame = doc.defaultView.frameElement;
    doc.addEventListener("contextmenu", event => {
      if (!this.showImageWidthMenu(event, frame)) this.showContextMenu(event, frame);
    }, { signal });
    // Pointer events in the preview do not bubble to the window that owns the menu.
    const closeMenu = () => this.previewContextMenu?.hide();
    doc.addEventListener("pointerdown", closeMenu, { capture: true, signal });
    doc.addEventListener("click", closeMenu, { capture: true, signal });
    doc.addEventListener("wheel", event => {
      if (event.defaultPrevented || !event.cancelable || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const mode = event.deltaMode;
      const { deltaX, deltaY } = event;
      if (!deltaY || Math.abs(deltaX) > Math.abs(deltaY)) return;
      const scroller = doc.scrollingElement;
      if (!scroller || scroller.scrollHeight <= scroller.clientHeight) return;
      event.preventDefault();
      closeMenu();
      const verticalUnit = mode === 1
        ? parseFloat(doc.defaultView.getComputedStyle(body).lineHeight) || 16
        : mode === 2 ? scroller.clientHeight : 1;
      const horizontalUnit = mode === 2 ? scroller.clientWidth : verticalUnit;
      scroller.scrollBy({ left: deltaX * horizontalUnit, top: deltaY * verticalUnit, behavior: "instant" });
    }, { passive: false, signal });
    body.addEventListener("pointerdown", event => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.target?.closest?.(".mew-table-guides")) return;
      const table = event.target?.closest?.("table[data-mew-table-key]") || null;
      this.selectPreviewTable(table);
      if (table) this.tableEditor.startAtBoundary(event);
    }, { signal });
    body.addEventListener("keydown", event => {
      this.handleImageUndo(event);
      if (event.key === "Escape") {
        closeMenu();
        this.tableEditor.clear();
      }
      if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) this.showImageWidthMenu(event, frame);
    }, { signal });
    body.addEventListener("click", event => this.handlePreviewClick(event, doc), { capture: true, signal });
    doc.addEventListener("scroll", () => this.syncFromPreview(doc.scrollingElement || doc.documentElement), { passive: true, signal });
  }

  addPageOrientationItem(menu, page) {
    const source = this.sourceFile?.path;
    if (!page || !source) return;
    const number = Number(page.dataset.mewPageNumber);
    const landscape = page.hasAttribute("data-mew-landscape");
    const t = this.plugin.t.bind(this.plugin);
    menu.addItem(item => item
      .setTitle(t(landscape ? "preview.pagePortrait" : "preview.pageLandscape", { page: number }))
      .setIcon(landscape ? "rectangle-vertical" : "rectangle-horizontal")
      .onClick(() => {
        if (!page.isConnected || page.ownerDocument !== this.frame?.contentDocument || this.sourceFile?.path !== source) return;
        const selected = this.landscapePagesBySource.get(source) || new Set();
        if (landscape) selected.delete(number);
        else selected.add(number);
        if (selected.size) this.landscapePagesBySource.set(source, selected);
        else this.landscapePagesBySource.delete(source);
        this.applyHtml({ pageNumber: number, top: page.getBoundingClientRect().top });
      }));
  }

  showPreviewMenu(menu, event, frame = null) {
    this.previewContextMenu?.hide();
    this.previewContextMenu = menu;
    menu.onHide(() => {
      if (this.previewContextMenu === menu) this.previewContextMenu = null;
    });
    menu.setUseNativeMenu(false);
    if (!frame) {
      menu.showAtPosition({ x: event.clientX, y: event.clientY }, this.contentEl.ownerDocument);
      return;
    }
    const bounds = frame.getBoundingClientRect();
    const scaleX = bounds.width / frame.offsetWidth || 1;
    const scaleY = bounds.height / frame.offsetHeight || 1;
    const anchor = event.target?.getBoundingClientRect?.();
    const keyboard = event.type === "keydown" || (event.button !== 2 && !event.clientX && !event.clientY);
    const x = keyboard && anchor ? anchor.left + anchor.width / 2 : event.clientX;
    const y = keyboard && anchor ? anchor.top + anchor.height / 2 : event.clientY;
    const localX = Math.max(0, Math.min(x, frame.clientWidth));
    const localY = Math.max(0, Math.min(y, frame.clientHeight));
    menu.showAtPosition({
      x: bounds.left + (frame.clientLeft + localX) * scaleX,
      y: bounds.top + (frame.clientTop + localY) * scaleY,
      left: localX > frame.clientWidth / 2
    }, frame.ownerDocument);
  }

  handleImageUndo(event) {
    if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== "z") return;
    if (event.target?.closest?.("input, textarea, [contenteditable]")) return;
    const source = this.sourceFile?.path;
    const history = this.imageWidthHistory.get(source);
    const doc = this.frame?.contentDocument;
    if (!history?.length || !doc) return;
    event.preventDefault();
    event.stopPropagation();
    const { key, width } = history.pop();
    this.setImageWidth(source, key, width);
    this.applyHtml({ key, reveal: true, focus: true });
  }

  setImageWidth(source, key, width) {
    let widths = this.imageWidthsBySource.get(source);
    if (width === undefined) {
      widths?.delete(key);
      if (!widths?.size) this.imageWidthsBySource.delete(source);
      return;
    }
    if (!widths) {
      widths = new Map();
      this.imageWidthsBySource.set(source, widths);
    }
    widths.set(key, width);
  }

  openCustomImageWidth(current, apply) {
    const t = this.plugin.t.bind(this.plugin);
    const modal = new Modal(this.plugin.app).setTitle(t("preview.imageWidthCustom"));
    const form = modal.contentEl.createEl("form");
    let input;
    new Setting(form)
      .setName(t("preview.imageWidth"))
      .setDesc(t("preview.imageWidthCustomDesc"))
      .addText(text => {
        input = text.inputEl;
        text.setValue((current ?? 100) + "%");
        input.setAttribute("aria-label", t("preview.imageWidth"));
        input.addEventListener("input", () => input.setCustomValidity(""));
      });
    new Setting(form)
      .addButton(button => {
        button.setButtonText(t("preview.imageWidthApply")).setCta();
        button.buttonEl.type = "submit";
      })
      .addButton(button => button.setButtonText(t("common.cancel")).onClick(() => modal.close()));
    form.addEventListener("submit", event => {
      event.preventDefault();
      const width = parsePreviewImageWidth(input.value);
      if (width === undefined) {
        input.setCustomValidity(t("preview.imageWidthInvalid"));
        input.reportValidity();
        return;
      }
      modal.close();
      apply(width);
    });
    modal.open();
    input.focus();
    input.select();
  }

  showImageWidthMenu(event, frame) {
    const image = event.target?.closest?.("img[data-mew-image-key]");
    if (!image || !frame || image.ownerDocument !== frame.contentDocument || !this.sourceFile) return false;
    event.preventDefault();

    const t = this.plugin.t.bind(this.plugin);
    const source = this.sourceFile.path;
    const key = image.dataset.mewImageKey;
    const current = this.imageWidthsBySource.get(source)?.get(key);
    const selectWidth = (width) => {
      if (this.frame !== frame || this.sourceFile?.path !== source) return;
      const value = width === 100 ? undefined : width;
      const previous = this.imageWidthsBySource.get(source)?.get(key);
      if (previous === value) return;
      const target = image.isConnected ? image : Array.from(frame.contentDocument?.images || [])
        .find(img => img.dataset.mewImageKey === key);
      if (!target) return;
      const history = this.imageWidthHistory.get(source) || [];
      history.push({ key, width: previous });
      this.imageWidthHistory.set(source, history);
      this.setImageWidth(source, key, value);
      this.applyHtml({ key, top: target.getBoundingClientRect().top, focus: true });
    };

    const menu = new Menu();
    menu.addItem(item => item.setTitle(t("preview.imageWidth")).setDisabled(true));
    for (const width of IMAGE_WIDTH_PRESETS) {
      menu.addItem(item => item.setTitle(width + "%").setChecked(current === width).onClick(() => selectWidth(width)));
    }
    const custom = current !== undefined && !IMAGE_WIDTH_PRESETS.includes(current);
    menu.addItem(item => item
      .setTitle(custom ? t("preview.imageWidthCustomValue", { width: current }) : t("preview.imageWidthCustom"))
      .setChecked(custom)
      .onClick(() => this.openCustomImageWidth(current, selectWidth)));
    menu.addItem(item => item.setTitle(t("preview.imageWidthDefault")).setChecked(current === undefined).onClick(() => selectWidth(undefined)));
    this.addPageOrientationItem(menu, image.closest(".mew-page[data-mew-page-number]"));

    this.showPreviewMenu(menu, event, frame);
    return true;
  }

  showContextMenu(event, frame = null) {
    const t = this.plugin.t.bind(this.plugin);
    event.preventDefault();
    const menu = new Menu();
    this.addPageOrientationItem(menu, event.target?.closest?.(".mew-page[data-mew-page-number]"));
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
    menu.addItem(item =>
      item.setTitle(t("preview.word")).setIcon("file-text").onClick(() => this.savePreview("word"))
    );
    this.showPreviewMenu(menu, event, frame);
  }

  exportPdf() {
    return this.savePreview("pdf");
  }

  async savePreview(format) {
    if (this.savingPreview) return;
    this.savingPreview = true;
    const t = this.plugin.t.bind(this.plugin);
    const word = format === "word";
    let progress;
    let workDir;
    try {
      const frame = this.frame;
      const ready = this.previewReady;
      await ready;
      if (!frame || this.frame !== frame || this.previewReady !== ready) return;
      this.paginateFrame();
      const doc = frame.contentDocument;
      const file = this.sourceFile;
      const sourcePath = file?.path;
      const name = this.previewPdfName || this.sourceName || "preview";
      const articleTitle = doc?.querySelector(".mew-page h1.title")?.textContent.replace(/\s+/g, " ").trim() || name;
      const imageFiles = this.previewImageFiles;
      const wordSnapshot = doc && word ? previewWordSnapshot(doc, imageFiles, this.previewConfig || {}) : null;
      const pdfSnapshot = doc && !word ? previewPdfSnapshot(doc, imageFiles, articleTitle) : null;
      if (!wordSnapshot && !pdfSnapshot) throw new Error(t("preview.pdfNotReady"));
      const electron = previewPdfElectron();
      if (!electron?.dialog || (!word && !electron?.BrowserWindow)) {
        throw new Error(t(word ? "preview.wordUnavailable" : "preview.pdfUnavailable"));
      }
      const sourceFolder = sourcePath && this.previewVaultRoot
        ? path.dirname(path.join(this.previewVaultRoot, sourcePath))
        : os.homedir();
      const extension = word ? "docx" : "pdf";
      const { canceled, filePath } = await electron.dialog.showSaveDialog(electron.getCurrentWindow(), {
        title: t("preview." + format),
        defaultPath: uniqueOutputPath(path.join(sourceFolder, name + "." + extension)),
        filters: [{ name: word ? "Word" : "PDF", extensions: [extension] }]
      });
      if (canceled || !filePath) return;
      const destination = filePath.toLowerCase().endsWith("." + extension) ? filePath : filePath + "." + extension;
      workDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "mew-save-"));
      const staged = path.join(workDir, "preview." + extension);
      if (wordSnapshot) {
        const runtime = this.plugin.runtimePaths();
        if (!runtime || !fs.existsSync(runtime.pandoc) || !fs.existsSync(runtime.python)) {
          throw new Error(t("preview.wordUnavailable"));
        }
        progress = new Notice(t("preview.wordWorking"), 0);
        await writePreviewWord(wordSnapshot, staged, runtime, t("preview.wordImagesFailed"));
      } else {
        progress = new Notice(t("preview.pdfWorking"), 0);
        await writePreviewPdf(pdfSnapshot, staged, electron, {
          timeout: t("preview.pdfTimeout"),
          missingImages: t("preview.pdfImagesFailed")
        });
      }
      const saved = await publishPreviewFile(staged, destination);
      const filename = path.basename(saved);
      new Notice(t(word ? "preview.wordSaved" : "preview.pdfSaved", { file: filename }));
      try {
        const message = await require("electron").shell.openPath(saved);
        if (message) throw new Error(message);
      } catch (error) {
        new Notice(t("preview.openFailed", { file: filename, message: String(error?.message || error) }), 10000);
      }
    } catch (error) {
      console.error("[md-export-word] Preview export failed", error);
      const diagnostic = error?.stderr?.trim().split(/\r?\n/).pop();
      const message = String(diagnostic || error?.message || error).slice(0, 450);
      new Notice(t(word ? "preview.wordFailed" : "preview.pdfFailed", { message }), 10000);
    } finally {
      progress?.hide();
      if (workDir) await fs.promises.rm(workDir, { recursive: true, force: true, maxRetries: 3 }).catch(error => {
        console.warn("[md-export-word] Could not clean up preview temporary files", error);
      });
      this.savingPreview = false;
    }
  }

  onClose() {
    this.tableEditor.clear();
    this.previewContextMenu?.hide();
    this.renderController?.abort();
    this.layoutObserver?.disconnect();
    globalThis.clearTimeout(this.refreshTimer);
    this.refreshTimer = null;
    if (this.mdSyncFrame) {
      globalThis.cancelAnimationFrame(this.mdSyncFrame);
      this.mdSyncFrame = 0;
    }
    this.contentEl.classList.remove("mew-export-preview-content");
    this.contentEl.empty();
    this.frame = null;
    this.renderedBody = null;
    this.previewImageFiles = null;
  }

  updateBibliographyButton() {
    if (!this.bibliographyButton) return;
    this.bibliographyButton.disabled = !this.sourceFile;
    this.bibliographyButton.setAttribute("aria-pressed", String(this.previewConfig?.include_bibliography !== false));
  }

  setPreviewContext(sourceFile, config, vaultRoot, citationStyle, preset, pdfName) {
    this.previewPdfName = pdfName;
    this.previewPreset = preset;
    this.previewCitationStyle = citationStyle;
    this.previewVaultRoot = vaultRoot;
    this.sourceFile = sourceFile instanceof TFile ? sourceFile : null;
    this.previewConfig = config || null;
    this.updateBibliographyButton();
  }

  setPreview(html, sourceName, labelNumbers, titles, langMap, scrollTop = 0) {
    this.html = html;
    this.sourceName = sourceName || "";
    if (labelNumbers) this.labelNumbers = labelNumbers;
    if (titles) this.labelTitles = titles;
    if (langMap) this.langMap = langMap;
    this.applyHtml(scrollTop ? { scrollTop } : null);
  }

  applyHtml(viewAnchor = null) {
    const frame = this.frame;
    const doc = frame?.contentDocument;
    if (!doc?.documentElement || !this.html) return;
    this.tableEditor?.clear();
    this.previewContextMenu?.hide();
    const naturalSizes = new Map();
    if (viewAnchor) {
      for (const image of doc.images) {
        if (image.dataset.mewImageKey && image.naturalWidth && image.naturalHeight) {
          naturalSizes.set(image.dataset.mewImageKey, [image.naturalWidth, image.naturalHeight]);
        }
      }
    }
    const parsed = new DOMParser().parseFromString(this.html, "text/html");
    if (!parsed.body.firstElementChild?.classList.contains("mew-preview-banner")) {
      throw new Error("Preview HTML is missing its opening banner");
    }
    this.renderController?.abort();
    const controller = new AbortController();
    this.renderController = controller;
    const imageFiles = new Map();
    try {
      applyPreviewImageWidths(parsed, this.imageWidthsBySource?.get(this.sourceFile?.path), naturalSizes);
      if (this.sourceFile && this.previewVaultRoot) {
        const adapter = this.plugin.app.vault.adapter;
        const urls = [];
        controller.signal.addEventListener("abort", () => {
          for (const url of urls) URL.revokeObjectURL(url);
        }, { once: true });
        resolvePreviewImages(parsed, this.sourceFile.path, this.previewVaultRoot, (absolutePath) => {
          const relative = path.relative(this.previewVaultRoot, absolutePath);
          if (relative !== ".." && !relative.startsWith(".." + path.sep) && !path.isAbsolute(relative)
              && typeof adapter.getResourcePath === "function") {
            const url = adapter.getResourcePath(relative.split(path.sep).join("/"));
            imageFiles.set(url, absolutePath);
            return url;
          }
          const mime = IMAGE_MIME[path.extname(absolutePath).toLowerCase()];
          try {
            const bytes = fs.readFileSync(absolutePath);
            const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
            urls.push(url);
            imageFiles.set(url, absolutePath);
            return url;
          } catch {
            return "";
          }
        });
      }
      (doc.scrollingElement || doc.body).scrollTop = 0;
      doc.replaceChild(doc.adoptNode(parsed.documentElement), doc.documentElement);
      this.previewImageFiles = imageFiles;
    } catch (error) {
      controller.abort();
      throw error;
    }
    const body = doc.body;
    this.renderedBody = body;
    this.bindPreviewEvents(doc, body, controller.signal);
    const isCurrent = () => !controller.signal.aborted && this.frame === frame && doc.body === body;
    this.previewReady = this.preparePreview(doc, controller.signal).then(() => {
      if (!isCurrent()) return;
      const scroller = doc.scrollingElement || body;
      const scrollTop = scroller.scrollTop;
      this.paginateFrame();
      if (viewAnchor?.tableKey) {
        const fragments = Array.from(doc.querySelectorAll("table[data-mew-table-key]"))
          .filter(table => table.dataset.mewTableKey === viewAnchor.tableKey);
        const table = fragments.reverse().find(part => Number(part.dataset.mewTableRow || 0) <= viewAnchor.row);
        if (table) {
          scroller.scrollTop += table.getBoundingClientRect().top - viewAnchor.top;
          this.selectPreviewTable(table);
        }
      } else if (viewAnchor?.key) {
        const image = Array.from(doc.images).find(item => item.dataset.mewImageKey === viewAnchor.key);
        if (image) {
          if (viewAnchor.reveal) {
            image.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
          } else {
            scroller.scrollTop += image.getBoundingClientRect().top - viewAnchor.top;
          }
          if (viewAnchor.focus) image.focus({ preventScroll: true });
        }
      } else if (viewAnchor?.pageNumber) {
        const page = doc.querySelector('.mew-page[data-mew-page-number="' + viewAnchor.pageNumber + '"]');
        if (page) scroller.scrollTop += page.getBoundingClientRect().top - viewAnchor.top;
      } else {
        scroller.scrollTop = scrollTop || viewAnchor?.scrollTop || 0;
      }
    }).catch((error) => {
      if (isCurrent()) console.error("[md-export-word] Preview preparation failed", error);
    });
  }
  async preparePreview(doc, signal) {
    if (this.previewConfig?.include_english_captions === false && this.previewConfig.document_language !== "en-US") {
      for (const caption of doc.querySelectorAll('[data-custom-style="Figure Caption EN"], [custom-style="Figure Caption EN"]')) caption.remove();
    }
    this.fixResidualCrossrefs(doc);
    this.fixCitationLanguage(doc);
    preparePreviewBibliography(doc, this.previewConfig?.include_bibliography !== false);
    this.smartTableColumns(doc);
    const widths = this.tableWidthsBySource?.get(this.sourceFile?.path);
    let topLevelIndex = 0;
    Array.from(doc.body.querySelectorAll("table")).forEach((table, index) => {
      const fallback = table.parentElement === doc.body ? "table-" + topLevelIndex++ : "nested-table-" + index;
      const key = table.id || fallback;
      table.dataset.mewTableKey = key;
      setTableColumns(table, widths?.get(key) || []);
    });
    // Layout only needs the intrinsic image dimensions. Decoding every full-size
    // bitmap can stall, especially when Chromium's image cache is cold.
    const images = Array.from(doc.images);
    for (const image of images) {
      if (image.loading === "lazy") image.loading = "eager";
    }
    await new Promise((resolve) => {
      const pending = new Set(images.filter(image => !image.complete && !image.naturalWidth));
      const finish = () => {
        globalThis.clearTimeout(timeout);
        doc.removeEventListener("load", settle, true);
        doc.removeEventListener("error", settle, true);
        signal.removeEventListener("abort", finish);
        resolve();
      };
      const settle = (event) => {
        if (pending.delete(event.target) && !pending.size) finish();
      };
      const timeout = globalThis.setTimeout(finish, 15000);
      doc.addEventListener("load", settle, true);
      doc.addEventListener("error", settle, true);
      signal.addEventListener("abort", finish, { once: true });
      if (!pending.size || signal.aborted) finish();
    });
    if (signal.aborted) return;
    await doc.fonts.ready;
    if (signal.aborted) return;
    // Moving an image between page containers can briefly clear its intrinsic size.
    for (const image of images) {
      if (image.dataset.mewImageKey && image.naturalWidth && image.naturalHeight) {
        image.style.aspectRatio = "auto " + image.naturalWidth + " / " + image.naturalHeight;
      }
    }
  }
  // 深度兜底：预览文档里残留的 @fig:/@tbl:/@eq: 引用文本直接替换为编号
  //（正常管线已在 Pandoc 前占位符化，这里只在异常路径下兜住）。
  fixResidualCrossrefs(doc) {
    fixResidualCrossrefsDoc(doc, this.labelNumbers, this.labelTitles);
  }

  fixCitationLanguage(doc) {
    fixCitationLanguageDoc(doc, this.langMap);
  }

  // 智能列宽：按各列内容长度分配表格宽度，避免短列被压成一字一行。
  smartTableColumns(doc) {
    smartTableColumnsDoc(doc);
  }

  refresh() {
    if (!this.sourceFile) return;
    void runExportPreview(this.plugin, this.sourceFile, this.previewConfig, true, this.previewCitationStyle, this.previewPreset, this.previewPdfName).catch(() => {
      // 自动刷新失败保持上一次的预览内容，不打断写作。
    });
  }

  // 预览内点击跳转：文献引用 → 文献表条目；图表/公式引用 → 对应位置。
  // 判定逻辑在 resolvePreviewClickAction（纯函数，可单测）；无论是否按
  // Ctrl 都拦截锚点原生跳转（普通点击不动作，避免 iframe 原生锚点跳到
  // 空白处），按住 Ctrl/Cmd 才实际滚动。
  selectPreviewTable(table) {
    this.tableEditor.select(table, this.plugin.t("preview.tableBoundary"), (target, widths) => {
      const source = this.sourceFile?.path;
      if (!source || !target.isConnected) return;
      let overrides = this.tableWidthsBySource.get(source);
      if (!overrides) {
        overrides = new Map();
        this.tableWidthsBySource.set(source, overrides);
      }
      overrides.set(target.dataset.mewTableKey, widths);
      this.applyHtml({
        tableKey: target.dataset.mewTableKey,
        row: Number(target.dataset.mewTableRow || 0),
        top: target.getBoundingClientRect().top
      });
    });
  }

  handlePreviewClick(event, doc) {
    if (event.target?.closest?.(".mew-table-guides")) return;
    this.selectPreviewTable(event.target?.closest?.("table[data-mew-table-key]") || null);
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

  // Flow preview blocks into A4 pages using their rendered heights.
  paginateFrame() {
    const frame = this.frame;
    const doc = frame?.contentDocument;
    const body = doc?.body;
    const win = frame?.contentWindow;
    if (!win || !body || body.dataset.paginated === "1" || !frame.getClientRects().length) return;
    const banner = body.firstElementChild;
    if (!banner?.classList.contains("mew-preview-banner")) return;

    // Keep the original child nodes available until all page groups have been committed.
    const original = Array.from(body.childNodes);
    const nodes = [];
    try {
      for (const node of original) {
        if (node === banner) continue;
        if (node.nodeType === 1) {
          nodes.push(...(node.id === "refs" ? bibliographyPageBlocks(node) : [node]));
        } else if (node.nodeType === 3 && node.textContent.trim()) {
          const paragraph = doc.createElement("p");
          paragraph.appendChild(node.cloneNode());
          nodes.push(paragraph);
          body.replaceChild(paragraph, node);
        }
      }
      if (!nodes.length) return;

      const makePage = () => {
        const page = doc.createElement("div");
        page.className = "mew-page";
        const content = doc.createElement("div");
        content.className = "mew-page-content";
        page.appendChild(content);
        return { page, content };
      };
      const measure = makePage();
      body.appendChild(measure.page);
      measure.content.append(...nodes);
      const followingBlocks = new Map();
      const englishCaption = '[data-custom-style="Figure Caption EN"], [custom-style="Figure Caption EN"]';
      for (const block of measure.content.querySelectorAll(":scope > figure, :scope > table")) {
        const following = block.nextElementSibling;
        const selector = block.tagName === "FIGURE" ? englishCaption : ".mew-table-note";
        if (following?.matches(selector)) followingBlocks.set(block, following);
      }
      const pages = [];
      const content = measure.content;
      const selected = this.landscapePagesBySource.get(this.sourceFile?.path);
      const pageStyle = win.getComputedStyle(measure.page);
      let landscape;
      let available;
      const measureNextPage = () => {
        const nextOrientation = selected?.has(pages.length + 1) === true;
        if (nextOrientation === landscape) return;
        landscape = nextOrientation;
        measure.page.toggleAttribute("data-mew-landscape", landscape);
        available = parseFloat(pageStyle.minHeight) - parseFloat(pageStyle.paddingTop) - parseFloat(pageStyle.paddingBottom);
      };
      measureNextPage();
      if (!(available > 0) || !measure.content.getBoundingClientRect().width) {
        body.replaceChildren(...original);
        return;
      }
      const manualWidths = this.tableWidthsBySource?.get(this.sourceFile?.path);
      const fitted = new WeakMap();
      const fitBlock = (block, caption) => {
        if (fitted.get(block) === landscape) return;
        fitted.set(block, landscape);
        const images = Array.from(block.querySelectorAll("img"));
        if (block.matches("img")) images.push(block);
        for (const img of images) {
          if (img.hasAttribute("data-mew-unfitted-width")) {
            img.style.maxWidth = img.dataset.mewUnfittedWidth;
            delete img.dataset.mewUnfittedWidth;
          }
        }
        const tables = Array.from(block.querySelectorAll("table[data-mew-table-key]"));
        if (block.matches("table[data-mew-table-key]")) tables.unshift(block);
        for (const table of tables) {
          if (!manualWidths?.has(table.dataset.mewTableKey)) optimizePreviewTable(table);
        }
        const captionHeight = caption?.getBoundingClientRect().height || 0;
        for (const img of images) {
          const { height, width } = img.getBoundingClientRect();
          const container = img.closest("figure,p");
          const extra = container?.querySelectorAll("img").length === 1 ? container.getBoundingClientRect().height - height : 0;
          const usable = available - Math.max(24, extra + captionHeight + 2);
          if (usable > 0 && height > usable && width > 0) {
            img.dataset.mewUnfittedWidth = img.style.maxWidth;
            img.style.maxWidth = Math.floor(width * usable / height) + "px";
          }
        }
      };
      measure.content.replaceChildren();
      const splitEnabled = this.plugin.exportSettings.paragraphSplit !== false;
      const chapterPageBreaks = this.previewConfig?.thesis_chapter_page_breaks === true;
      const finishPage = () => {
        const page = makePage();
        page.page.toggleAttribute("data-mew-landscape", landscape);
        page.content.append(...content.children);
        pages.push(page);
        measureNextPage();
      };

      for (let index = 0; index < nodes.length; index++) {
        let next = nodes[index];
        if (chapterPageBreaks && content.firstElementChild && next.matches("h1:not(.title)")
            && !isChineseAbstractHeading(next.textContent)) {
          finishPage();
        }
        const caption = followingBlocks.get(next);
        const isTable = next.tagName === "TABLE";
        if (caption) index++;
        for (;;) {
          content.appendChild(next);
          if (caption) content.appendChild(caption);
          fitBlock(next, caption);
          const pageBottom = content.getBoundingClientRect().top + available;
          if ((caption || next).getBoundingClientRect().bottom <= pageBottom) break;

          const parts = isTable ? splitPreviewTable(next, pageBottom)
            : splitEnabled ? splitPreviewParagraph(next, pageBottom) : null;
          if (parts) {
            caption?.remove();
            next.replaceWith(parts.head);
            finishPage();
            next = parts.tail;
            continue;
          }

          const headings = [];
          let before = next.previousElementSibling;
          while (before && /^h[1-6]$/i.test(before.tagName)) {
            headings.unshift(before);
            before = before.previousElementSibling;
          }
          // An indivisible block may be taller than a full page.
          if (!before) break;
          next.remove();
          caption?.remove();
          for (const heading of headings) heading.remove();
          finishPage();
          content.append(...headings);
        }
      }
      if (content.firstElementChild) finishPage();
      pages.forEach(({ page }, index) => {
        page.dataset.mewPageNumber = String(index + 1);
        const pageNo = doc.createElement("div");
        pageNo.className = "mew-page-no";
        pageNo.textContent = (index + 1) + " / " + pages.length;
        page.appendChild(pageNo);
      });
      body.replaceChildren(banner, ...pages.map(({ page }) => page));
      body.dataset.paginated = "1";
    } catch (error) {
      body.replaceChildren(...original);
      console.error("[md-export-word] Preview pagination failed", error);
    }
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

const previewRequests = new WeakMap();
let nextPreviewRequest = 0;

export async function runExportPreview(plugin, file, config, silent = false, citationStyle = null, preset = "__default__", pdfName = file?.basename) {
  const t = plugin.t.bind(plugin);
  if (!(file && typeof file.extension === "string" && file.extension.toLowerCase() === "md")) {
    new Notice(t("preview.needMarkdown"));
    return Promise.resolve();
  }
  // 兼容未传入格式的调用。
  if (!config) {
    config = plugin.exportSettings?.lastUsedFormat || null;
  }
  if (!silent) {
    new Notice(t("preview.working"));
  }
  const request = ++nextPreviewRequest;
  previewRequests.set(plugin, request);
  const isLatest = () => previewRequests.get(plugin) === request;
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
    const prepared = normalizeLocalPreviewImagePaths(source, vaultRoot, path.dirname(path.join(vaultRoot, file.path)));
    const text = replaceCrossReferences(prepared, targets);

    const workDir = path.join(os.tmpdir(), "md-export-word-preview");
    fs.mkdirSync(workDir, { recursive: true });
    const stamp = process.pid + "-" + Date.now() + "-" + request;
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
    const csl = citationStyle?.renderPath || resolveStylePath(cslConfigured, vaultRoot);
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
        "-M", "reference-section-title=",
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
        const bundled = citationStyle ? "" : ensureBundledPandocStyle(workDir);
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
        if (citationStyle) throw new Error(t("preview.citationStyleFailed", { style: citationStyle.title, message: primaryError.message }));
        throw primaryError;
      })
      .then(async () => {
        let bodyHtml = fs.readFileSync(htmlPath, "utf8");
        try { fs.unlinkSync(htmlPath); } catch { /* 同上 */ }
        const titles = {
          fig: String(frontmatter.figureTitle || "图").trim() || "图",
          tbl: String(frontmatter.tableTitle || "表").trim() || "表",
          eq: String(frontmatter.eqnPrefix || "式").trim() || "式"
        };
        bodyHtml = renderCrossReferences(bodyHtml, targets, numbers, titles);
        // 引用条目锚点归一化：citeproc（link-citations）已为每条引用生成
        // 带正确 key 的锚点，这里补 data-key 供点击跳转与样式使用；
        // 无锚点的残留簇退回文本拆分兜底。
        bodyHtml = annotateCitationAnchors(bodyHtml);
        bodyHtml = applyTableNoteStyle(bodyHtml);
        bodyHtml = applyFigureCaptionNumbers(bodyHtml, numbers, titles);
        const en = collectEnTableCaptions(bodyHtml);
        const includeEnglishCaptions = config?.include_english_captions !== false || config?.document_language === "en-US";
        bodyHtml = applyTableCaptions(en.html, numbers, titles, includeEnglishCaptions ? en.captions : [], tableCaptions);
        bodyHtml = stripCellAlignment(bodyHtml);
        bodyHtml = applyEqRowLayout(bodyHtml);
        if (!isLatest()) return;
        // 打印对话框的建议文件名取自文档标题——用笔记名（与导出 Word 一致）。
        // 横幅带渲染时间与插件版本：面板会保留上一次的内容，且插件代码
        // 只有禁用/启用才更新——时间戳+版本号让"新代码旧渲染"一目了然。
        const renderedAt = new Date();
        const hh = String(renderedAt.getHours()).padStart(2, "0");
        const mm = String(renderedAt.getMinutes()).padStart(2, "0");
        const pluginVersion = plugin.manifest?.version || "";
        const banner =
          t("preview.banner") + " · v" + pluginVersion + " · " + hh + ":" + mm;
        // 英文稿首行缩进按半角字符（与正式导出一致）
        const docLang = config?.document_language
          ? (/^en(?:[-_]|$)/i.test(config.document_language) ? "en" : "zh")
          : detectDocumentLanguage(source, frontmatter);
        // frontmatter 标题注入为文档大标题（正文已有同名标题时跳过）
        const withTitle = buildDocTitleHtml(frontmatter, bodyHtml);
        const page = buildPreviewDocument(
          withTitle,
          buildPreviewCss({ ...config, doc_language: docLang }),
          banner,
          file.basename,
          docLang
        );

        const existing = plugin.app.workspace.getLeavesOfType(PREVIEW_VIEW_TYPE)[0];
        const leaf = existing || plugin.app.workspace.getRightLeaf(false);
        if (!leaf) return;
        if (!existing) {
          await leaf.setViewState({ type: PREVIEW_VIEW_TYPE, active: true });
        }
        if (!isLatest()) return;
        plugin.app.workspace.revealLeaf(leaf);
        const view = leaf.view;
        if (view && view.setPreview) {
          let drag;
          while ((drag = view.tableEditor.waitForDrag())) {
            await drag;
            await view.previewReady;
            if (!isLatest() || leaf.view !== view || !view.frame) return;
          }
          const scrollTop = silent && view.sourceFile === file
            ? view.frame?.contentDocument?.scrollingElement?.scrollTop || 0 : 0;
          view.setPreviewContext(file, config, vaultRoot, citationStyle, preset, pdfName);
          view.setPreview(page, file.basename, numbers, titles, langMap, scrollTop);
        } else if (!silent) {
          new Notice(t("preview.viewMissing"));
        }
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
    /(<span\s+class="citation"[^>]*data-cites="([^"]+)"[^>]*>)([\s\S]*?)(<\/span>)/gi,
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
