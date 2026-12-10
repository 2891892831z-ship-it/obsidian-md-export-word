// @ts-nocheck
// 导出效果演练预览：用当前笔记 + frontmatter 文献配置跑同一条 Pandoc 转换
// 管线（citeproc 渲染引用、MathML 渲染公式），但不生成 Word 文件。
// 图表交叉引用的编号由本模块按文档顺序计算（与当前模板 chaptersDepth:-11
// 的导出口径一致），避免 crossref 与 citeproc 抢占同一种引用语法。
import { ItemView } from "obsidian";
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

export const PREVIEW_VIEW_TYPE = "md-export-word-export-preview";

const PLACEHOLDER_PATTERN = /MEXWRREF(\d+)END/g;
const CROSSREF_PATTERN = /\[(-?)@((?:fig|tbl|eq):[A-Za-z0-9:_-]+)((?:[ \t][^\]\r\n]*)?)\]/g;
const IMAGE_INLINE_LIMIT = 30 * 1024 * 1024;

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
    this.frame.setAttribute("sandbox", "allow-same-origin");
    this.applyHtml();
  }

  onClose() {
    this.contentEl.empty();
    this.frame = null;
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
  const value = decodeURIComponent(String(rawPath || "").trim());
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

async function inlineVaultImages(plugin, html, sourcePath, vaultRoot) {
  const sourceDir = path.join(vaultRoot, path.dirname(sourcePath));
  const pattern = /(<img [^>]*src=")([^"]+)(")/g;
  const cache = new Map();
  let total = 0;
  const matches = [...html.matchAll(pattern)];
  for (const match of matches) {
    const src = match[2];
    if (cache.has(src)) continue;
    if (cache.size > 200) break;
    const resolved = resolveVaultPath(vaultRoot, src, sourceDir);
    if (!resolved) { cache.set(src, ""); continue; }
    const extension = path.extname(resolved).toLowerCase();
    const mime = IMAGE_MIME[extension];
    if (!mime) { cache.set(src, ""); continue; }
    const relative = path.relative(vaultRoot, resolved).replace(/\\/g, "/");
    const abstract = plugin.app.vault.getAbstractFileByPath(relative);
    if (!abstract || typeof abstract.arrayBuffer !== "function") { cache.set(src, ""); continue; }
    try {
      const buffer = Buffer.from(await plugin.app.vault.readBinary(abstract));
      if (total + buffer.length > IMAGE_INLINE_LIMIT) { cache.set(src, ""); continue; }
      total += buffer.length;
      cache.set(src, "data:" + mime + ";base64," + buffer.toString("base64"));
    } catch { cache.set(src, ""); }
  }
  return html.replace(pattern, (match, head, src, tail) => {
    const data = cache.get(src);
    return data ? head + data + tail : match;
  });
}

function buildPreviewCss(config = {}) {
  const f = {
    east_asia_font: "宋体",
    western_font: "Times New Roman",
    body_size_pt: 12,
    body_line_spacing: 1.5,
    body_first_line_chars: 2,
    heading_line_spacing: 1.5,
    heading1_size_pt: 16,
    heading2_size_pt: 14,
    heading3_size_pt: 12,
    table_size_pt: 7.5,
    caption_size_pt: 10.5,
    ...config
  };
  const indent = Number(f.body_first_line_chars);
  return [
    "body{margin:0 auto;max-width:860px;padding:0 28px 32px;color:#1a1a1a;",
    "font-family:'" + String(f.western_font).replace(/'/g, "") + "','" + String(f.east_asia_font).replace(/'/g, "") + "',serif;",
    "font-size:" + ptToPx(f.body_size_pt) + ";line-height:" + Number(f.body_line_spacing || 1.5) + ";}",
    "p{margin:0 0 .35em;text-align:justify;text-indent:" + (Number.isFinite(indent) ? indent : 2) + "em;}",
    "div[data-custom-style]{text-indent:0;text-align:center;font-size:" + ptToPx(f.caption_size_pt) + ";line-height:1.3;margin:2px 0;}",
    "figure{margin:10px 0 2px;text-align:center;}figure img{max-width:100%;}",
    "figcaption{text-indent:0;text-align:center;font-size:" + ptToPx(f.caption_size_pt) + ";line-height:1.3;}",
    "p:has(>img),p:has(math),p:has(.citation:first-child){text-indent:0;}",
    "h1,h2,h3,h4,h5,h6{text-indent:0;font-weight:bold;line-height:" + Number(f.heading_line_spacing || 1.5) + ";margin:.8em 0 .4em;}",
    "h1{font-size:" + ptToPx(f.heading1_size_pt) + ";text-align:center;}",
    "h2{font-size:" + ptToPx(f.heading2_size_pt) + ";}",
    "h3,h4{font-size:" + ptToPx(f.heading3_size_pt) + ";}",
    "table{border-collapse:collapse;margin:8px auto;font-size:" + ptToPx(f.table_size_pt) + ";line-height:1.1;}",
    "td,th{border:1px solid #5a5a5a;padding:2px 6px;}",
    "caption{font-size:" + ptToPx(f.caption_size_pt) + ";margin-bottom:3px;}",
    "math{font-size:95%;}",
    "mark{padding:0 1px;}",
    "div#refs{text-indent:0;}",
    "div#refs p,div#refs .csl-entry{padding-left:2em;text-indent:-2em;margin:0 0 .3em;text-align:justify;}",
    ".mew-preview-banner{position:sticky;top:0;z-index:2;background:#fff8e1;border-bottom:1px solid #dcc36a;color:#6b5b1e;",
    "font-family:system-ui,sans-serif;font-size:12px;line-height:1.4;padding:6px 14px;text-indent:0;text-align:left;}",
    ".mew-preview-banner b{font-weight:600;}"
  ].join("");
}

function wrapPreviewHtml(plugin, bodyHtml, config, sourcePath) {
  const t = plugin.t.bind(this === undefined ? plugin : plugin);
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

export async function runExportPreview(plugin, file, config) {
  const t = plugin.t.bind(plugin);
  if (!(file && typeof file.extension === "string" && file.extension.toLowerCase() === "md")) {
    new Notice(t("preview.needMarkdown"));
    return;
  }
  const runtimeRoot = plugin.getRuntimeRoot();
  const runtimePaths = runtimeRoot ? plugin.runtimePaths(runtimeRoot) : null;
  const pandocPath = runtimePaths && runtimePaths.pandoc;
  if (!pandocPath || !fs.existsSync(pandocPath)) {
    new Notice(t("preview.pandocMissing"));
    return;
  }
  const adapter = plugin.app.vault.adapter;
  const vaultRoot = String(
    (typeof adapter.getPath === "function" && adapter.getPath()) ||
    adapter.basePath ||
    ""
  ).trim();
  if (!vaultRoot) {
    new Notice(t("preview.vaultPathMissing"));
    return;
  }

  new Notice(t("preview.working"));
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

  bodyHtml = await inlineVaultImages(plugin, bodyHtml, file.path, vaultRoot);
  const page = wrapPreviewHtml(plugin, bodyHtml, config, file.path);

  const existing = plugin.app.workspace.getLeavesOfType(PREVIEW_VIEW_TYPE)[0];
  const leaf = existing || plugin.app.workspace.getRightLeaf(false);
  if (!leaf) return;
  if (!existing) {
    await leaf.setViewState({ type: PREVIEW_VIEW_TYPE, active: true });
  }
  plugin.app.workspace.revealLeaf(leaf);
  const view = leaf.view;
  if (view && view.setPreview) view.setPreview(page, file.basename);
  else new Notice(t("preview.viewMissing"));
}
