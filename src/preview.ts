// @ts-nocheck
// 导出效果演练预览：用当前笔记 + frontmatter 文献配置跑同一条 Pandoc 转换
// 管线（citeproc 渲染引用、MathML 渲染公式），但不生成 Word 文件。
// 图表交叉引用的编号由本模块按文档顺序计算（与当前模板 chaptersDepth:-11
// 的导出口径一致），避免 crossref 与 citeproc 抢占同一种引用语法。
// 面板按 A4 纸张近似分页；源笔记保存后自动重跑（防抖）。
import { ItemView, TFile } from "obsidian";
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

export const PREVIEW_VIEW_TYPE = "md-export-word-export-preview";

const PLACEHOLDER_PATTERN = /MEXWRREF(\d+)END/g;
const CROSSREF_PATTERN = /\[(-?)@((?:fig|tbl|eq):[A-Za-z0-9:_-]+)((?:[ \t][^\]\r\n]*)?)\]/g;
const REFRESH_DEBOUNCE_MS = 1500;

function ptToPx(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n * (4 / 3) * 10) / 10 + "px" : "";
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
    this.contentEl.empty();
    this.frame = this.contentEl.createEl("iframe", { cls: "mew-export-preview-frame" });
    // allow-same-origin 让插件侧可以进入 iframe 文档做分页；
    // Obsidian 的 CSP 禁止 srcdoc 内联脚本执行，所以分页逻辑必须跑在插件侧。
    this.frame.setAttribute("sandbox", "allow-scripts allow-same-origin");
    this.frame.addEventListener("load", () => {
      const doc = this.frame && this.frame.contentDocument;
      if (!doc || !doc.body) return;
      // 图片加载失败的降级链：app:// 资源被拒时改用本地字节缩图内联。
      for (const image of Array.from(doc.images)) {
        const onError = () => this.showImageFallback(image, doc);
        image.addEventListener("error", onError);
        if (image.complete && image.naturalWidth === 0 && !image.dataset.mewTried) {
          this.showImageFallback(image, doc);
        }
      }
      const images = Array.from(doc.images);
      void Promise.all(
        images.map((image) =>
          image.complete && image.naturalWidth > 0
            ? Promise.resolve()
            : new Promise((resolve) => {
                image.onload = () => resolve();
                image.onerror = () => resolve();
              })
        )
      ).then(() => {
        this.fixCitationLanguage(doc);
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

  // GB/T 中文 CSL 样式会把英文条目的 et al. 渲染成「等」；与正式导出一致，
  // 按条目汉字占比（≥8% 视为中文条目）把拉丁条目的「等」改回 et al.。
  fixCitationLanguage(doc) {
    for (const span of Array.from(doc.querySelectorAll(".mew-page span.citation"))) {
      const text = span.textContent || "";
      if (!text.includes("等")) continue;
      let out = "";
      for (const segment of text.split(/(;(?:\s*)?)/)) {
        if (!segment || /^;/.test(segment)) { out += segment; continue; }
        out += this.isChineseEntry(segment) ? segment : segment.replace(/等/g, "et al.");
      }
      if (out !== text) span.textContent = out;
    }
    for (const entry of Array.from(doc.querySelectorAll("div#refs .csl-entry"))) {
      const text = entry.textContent || "";
      if (!text.includes("等") || this.isChineseEntry(text)) continue;
      const walker = doc.createTreeWalker(entry, 4); // NodeFilter.SHOW_TEXT
      const nodes = [];
      let node;
      while ((node = walker.nextNode())) {
        if (node.textContent && node.textContent.includes("等")) nodes.push(node);
      }
      for (node of nodes) node.textContent = node.textContent.replace(/等/g, "et al.");
    }
  }

  isChineseEntry(text) {
    const value = String(text || "");
    const han = (value.match(/[一-鿿㐀-䶿]/g) || []).length;
    return value.length > 0 && han / value.length >= 0.08;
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
    const banner = doc.body.querySelector(".mew-preview-banner");
    if (banner) doc.body.insertBefore(banner, doc.body.firstChild);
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

  vaultRoot() {
    const adapter = this.plugin.app.vault.adapter;
    return String(
      (typeof adapter.getPath === "function" && adapter.getPath()) ||
      adapter.basePath ||
      ""
    ).trim();
  }

  // 图片以 app:// 资源 URL 加载失败时的兜底：读取本地字节，
  // 缩到预览宽度内后转为 JPEG data URI 直接写入 src。
  showImageFallback(image, doc) {
    if (!image || image.dataset.mewTried === "1") return;
    image.dataset.mewTried = "1";
    const vaultRoot = this.vaultRoot();
    const relative = decodeURIComponent(image.dataset.mewRel || "");
    if (!relative || !vaultRoot) return;
    const absolute = path.join(vaultRoot, relative);
    const mime = IMAGE_MIME[path.extname(absolute).toLowerCase()] || "image/png";
    fs.readFile(absolute, (error, buffer) => {
      if (error || !buffer) return;
      if (mime === "image/svg+xml" || mime === "image/gif") {
        image.src = "data:" + mime + ";base64," + buffer.toString("base64");
        return;
      }
      if (buffer.length > 8 * 1024 * 1024) return;
      try {
        const blob = new Blob([buffer], { type: mime });
        window.createImageBitmap(blob)
          .then((bitmap) => {
            const scale = Math.min(1, 700 / (bitmap.width || 1));
            const canvas = doc.createElement("canvas");
            canvas.width = Math.max(1, Math.round(bitmap.width * scale));
            canvas.height = Math.max(1, Math.round((bitmap.height || 1) * scale));
            const context = canvas.getContext("2d");
            context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            if (bitmap.close) bitmap.close();
            image.src = canvas.toDataURL("image/jpeg", 0.75);
          })
          .catch(() => { /* 解码失败保持原状 */ });
      } catch { /* 忽略 */ }
    });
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
  return text.replace(CROSSREF_PATTERN, (_match, minus, id) => {
    targets.push({ id, refOnly: minus === "-" });
    return "MEXWRREF" + (targets.length - 1) + "END";
  });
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

const IMAGE_MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".svg": "image/svg+xml", ".webp": "image/webp", ".bmp": "image/bmp", ".avif": "image/avif" };

// 优先使用 Obsidian 的资源 URL（零拷贝、编辑器零额外内存）；
// 拿不到 TFile 时退回 base64 内联。
async function resolvePreviewImages(plugin, html, sourcePath, vaultRoot) {
  const sourceDir = path.join(vaultRoot, path.dirname(sourcePath));
  const pattern = /(<img [^>]*src=")([^"]+)(")/g;
  const cache = new Map();
  let total = 0;
  const matches = [...html.matchAll(pattern)];
  for (const match of matches) {
    const src = match[2];
    if (cache.has(src)) continue;
    if (cache.size > 300) { cache.set(src, ""); continue; }
    let resourceUrl = "";
    const resolved = resolveVaultPath(vaultRoot, src, sourceDir);
    if (resolved) {
      const relative = path.relative(vaultRoot, resolved).replace(/\\/g, "/");
      const abstract = plugin.app.vault.getAbstractFileByPath(relative);
      if (abstract && !abstract.isDirectory && typeof plugin.app.vault.getResourcePath === "function") {
        resourceUrl = plugin.app.vault.getResourcePath(abstract);
      } else {
        const mime = IMAGE_MIME[path.extname(resolved).toLowerCase()];
        try {
          const buffer = fs.readFileSync(resolved);
          if (total + buffer.length <= IMAGE_INLINE_LIMIT) {
            total += buffer.length;
            resourceUrl = "data:" + mime + ";base64," + buffer.toString("base64");
          }
        } catch { /* 读取失败保持空 */ }
      }
    }
    const vaultRelative = resolved ? path.relative(vaultRoot, resolved).replace(/\\/g, "/") : "";
    cache.set(src, { url: resourceUrl, relative: vaultRelative });
  }
  return html.replace(pattern, (match, head, src, tail) => {
    const entry = cache.get(src);
    if (!entry || !entry.url) return match;
    const headWithRel = head.replace(
      /^<img /i,
      '<img data-mew-rel="' + encodeURIComponent(entry.relative) + '" '
    );
    return headWithRel + entry.url + tail;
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
    ".mew-page{width:794px;min-height:1123px;padding:" + pagePad + "px;background:#ffffff;margin:12px auto;box-shadow:0 1px 5px rgba(0,0,0,.28);box-sizing:border-box;}",
    ".mew-page-content{min-height:" + (1123 - pagePad * 2) + "px;}",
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
    ".mew-page table{border-collapse:collapse;margin:8px auto;font-size:" + ptToPx(f.table_size_pt) + ";line-height:" + Number(f.table_line_spacing || 1) + ";border-top:2px solid #000;border-bottom:2px solid #000;}",
    ".mew-page th,.mew-page td{border:none;padding:2px 6px;}",
    ".mew-page thead th{border-bottom:1px solid #000;}",
    ".mew-page caption{font-size:" + ptToPx(f.caption_size_pt) + ";line-height:" + Number(f.caption_line_spacing || 1) + ";margin-bottom:3px;}",
    ".mew-page math{font-size:" + ptToPx(f.formula_size_pt) + ";}",
    ".mew-page mark{padding:0 1px;}",
    // Word 导出后的 Zotero 正文引文为纯蓝、无下划线；文献表保持黑色。
    ".mew-page span.citation{color:#0000ff;}",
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

async function buildPreviewHtml(plugin, file, config) {
  const t = plugin.t.bind(plugin);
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
  const args = [
    sourcePath, "--from", "markdown", "--to", "html5",
    "--citeproc", "--mathml", "--output", htmlPath,
    "--resource-path", vaultRoot
  ];
  // 与正式导出同一套过滤器：true_scripts（上下标）、pandoc-crossref（图表
  // 与公式编号）、cjk-xref-squeeze（压缩中文交叉引用空格）。
  const scriptsDir = runtimeRoot ? path.join(path.dirname(runtimeRoot), "scripts") : "";
  if (scriptsDir && fs.existsSync(path.join(scriptsDir, "true_scripts.lua"))) {
    args.push("--lua-filter=" + path.join(scriptsDir, "true_scripts.lua"));
  }
  const crossrefName = process.platform === "win32" ? "pandoc-crossref.exe" : "pandoc-crossref";
  const crossrefPath = path.join(path.dirname(pandocPath), crossrefName);
  if (fs.existsSync(crossrefPath)) {
    args.push("--filter=" + crossrefPath);
  }
  if (scriptsDir && fs.existsSync(path.join(scriptsDir, "cjk-xref-squeeze.lua"))) {
    args.push("--lua-filter=" + path.join(scriptsDir, "cjk-xref-squeeze.lua"));
  }
  const bibliography = String(frontmatter.bibliography || "").trim();
  if (bibliography && typeof bibliography === "string") {
    const abs = path.isAbsolute(bibliography) ? bibliography : path.join(vaultRoot, bibliography);
    if (fs.existsSync(abs)) args.push("--bibliography=" + abs);
  }
  const csl = String(frontmatter.csl || "").trim();
  if (csl && typeof csl === "string") {
    const abs = path.isAbsolute(csl) ? csl : path.join(vaultRoot, csl);
    if (fs.existsSync(abs)) args.push("--csl=" + abs);
  }

  try {
    await runPandoc(pandocPath, args, vaultRoot, t);
  } finally {
    try { fs.unlinkSync(sourcePath); } catch { /* 临时文件清理失败可忽略 */ }
  }

  let bodyHtml = fs.readFileSync(htmlPath, "utf8");
  try { fs.unlinkSync(htmlPath); } catch { /* 同上 */ }

  const numbers = countLabelNumbers(text);
  const titles = {
    fig: String(frontmatter.figureTitle || "图").trim() || "图",
    tbl: String(frontmatter.tableTitle || "表").trim() || "表",
    eq: String(frontmatter.eqnPrefix || "式").trim() || "式"
  };
  bodyHtml = bodyHtml.replace(PLACEHOLDER_PATTERN, (_match, index) => {
    const target = targets[Number(index)];
    if (!target) return "";
    const kind = target.id.slice(0, 3);
    const label = kind === "fig" ? titles.fig : kind === "tbl" ? titles.tbl : titles.eq;
    const map = numbers[kind];
    const number = map ? map.get(target.id) : null;
    if (number == null) return "";
    return target.refOnly ? String(number) : label + " " + number;
  });

  bodyHtml = await resolvePreviewImages(plugin, bodyHtml, file.path, vaultRoot);
  return wrapPreviewHtml(plugin, bodyHtml, config, file.path);
}

export async function runExportPreview(plugin, file, config, silent = false) {
  const t = plugin.t.bind(plugin);
  if (!(file && typeof file.extension === "string" && file.extension.toLowerCase() === "md")) {
    new Notice(t("preview.needMarkdown"));
    return;
  }
  if (!silent) {
    new Notice(t("preview.working"));
  }
  const page = await buildPreviewHtml(plugin, file, config);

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
    view.setPreview(page, file.basename);
  } else if (!silent) {
    new Notice(t("preview.viewMissing"));
  }
}
