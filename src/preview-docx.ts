import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import * as path from "node:path";
import { promisify } from "node:util";
import { DEFAULT_WESTERN_FONT, effectiveEastAsiaFont } from "./export-fonts";
import { measureTableColumns } from "./preview-tables";
import layoutScript from "./preview-docx-layout.py";

const run = promisify(execFile);
const processOptions = { windowsHide: true, timeout: 120000, maxBuffer: 1024 * 1024 };

export function previewWordSnapshot(source: Document, imageFiles: Map<string, string>, config: {
  western_font?: string; east_asia_font?: string; use_east_asia_font_in_english?: boolean; document_language?: string;
} = {}) {
  const pages = Array.from(source.querySelectorAll<HTMLElement>("body > .mew-page > .mew-page-content"));
  const win = source.defaultView;
  if (!pages.length || !win) return null;
  const snapshot = source.implementation.createHTMLDocument("");
  const meta = snapshot.createElement("meta");
  meta.setAttribute("charset", "utf-8");
  snapshot.head.prepend(meta);
  const prefix = "MEW" + randomUUID().replaceAll("-", "") + "_";
  const pageStyle = win.getComputedStyle(pages[0].parentElement!);
  const westernFont = config.western_font || DEFAULT_WESTERN_FONT;
  const english = /^en(?:[-_]|$)/i.test(source.documentElement.lang || config.document_language || "");
  const margins = Object.fromEntries(["top", "right", "bottom", "left"].map(side => [
    side, parseFloat(pageStyle.getPropertyValue("padding-" + side))
  ]));
  const layout = {
    prefix, margins, pageCount: pages.length,
    pageOrientations: pages.map(page => page.parentElement?.hasAttribute("data-mew-landscape") ? "landscape" : "portrait"),
    title: source.querySelector(".mew-page h1.title")?.textContent?.replace(/\s+/g, " ").trim() || "",
    westernFont,
    eastAsiaFont: effectiveEastAsiaFont(config, english),
    paragraphStyles: {},
    characterStyles: {},
    images: [],
    tables: [],
    numberedEquations: 0
  };
  const paragraphStyle = (name: string, style: CSSStyleDeclaration, overrides = {}) => {
    layout.paragraphStyles[name] = {
      fontSize: parseFloat(style.fontSize), lineHeight: parseFloat(style.lineHeight),
      indent: parseFloat(style.textIndent), before: parseFloat(style.marginTop),
      after: parseFloat(style.marginBottom), align: style.textAlign, ...overrides
    };
  };
  paragraphStyle("Normal", win.getComputedStyle(source.body), { align: "justify", before: 0, after: 0 });
  const styleBlock = (block: Element, name: string) => {
    const wrapper = snapshot.createElement("div");
    wrapper.setAttribute("custom-style", name);
    block.replaceWith(wrapper);
    wrapper.append(block);
  };
  const marker = (key: string) => {
    const element = snapshot.createElement("p");
    element.textContent = prefix + key;
    return element;
  };
  const color = (value: string) => {
    const rgb = value.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/);
    return rgb?.slice(1).map(component => Number(component).toString(16).padStart(2, "0")).join("").toUpperCase() || "";
  };

  for (const [pageIndex, page] of pages.entries()) {
    if (pageIndex) snapshot.body.append(marker("PAGE"));
    const contentWidth = page.getBoundingClientRect().width;
    if (!(contentWidth > 0)) return null;
    const copy = snapshot.importNode(page, true);
    const formats = "p, h1, h2, h3, h4, h5, h6, figure, figcaption, caption, th, td, li.mew-bibliography-entry, .csl-entry, .mew-eq-row";
    const before = Array.from(page.querySelectorAll<HTMLElement>(formats));
    const after = Array.from(copy.querySelectorAll<HTMLElement>(formats));
    for (const [index, original] of before.entries()) {
      const node = after[index];
      const style = win.getComputedStyle(original);
      const tag = original.tagName;
      if (original.classList.contains("mew-eq-row")) {
        const body = node.querySelector("math");
        const number = node.querySelector(".mew-eq-no");
        if (body && number) {
          const paragraph = snapshot.createElement("p");
          body.setAttribute("display", "inline");
          paragraph.append(body, prefix + "EQ", number.textContent || "");
          node.replaceChildren(paragraph);
          node.setAttribute("custom-style", "Preview Equation");
          layout.numberedEquations++;
          paragraphStyle("Preview Equation", win.getComputedStyle(original.querySelector(".mew-eq-body")!), { align: "left" });
        }
      } else if (original.classList.contains("mew-bibliography-entry") && tag === "P") {
        const name = original.classList.contains("mew-bibliography-latin") ? "Preview References Latin" : "Preview References";
        paragraphStyle(name, style);
        styleBlock(node, name);
      } else if (original.classList.contains("csl-entry") || tag === "LI") {
        const name = original.classList.contains("mew-bibliography-latin") ? "Preview References Latin" : "Preview References";
        paragraphStyle(name, style);
        const paragraph = snapshot.createElement("p");
        if (tag === "LI") {
          const children = Array.from(node.childNodes);
          const list = children.find(child => child.nodeType === 1 && (child as Element).matches("ol, ul"));
          node.prepend(paragraph);
          paragraph.append(...(list ? children.slice(0, children.indexOf(list)) : children));
          styleBlock(paragraph, name);
        } else {
          paragraph.append(...Array.from(node.childNodes));
          node.append(paragraph);
          node.setAttribute("custom-style", name);
        }
      } else if (tag === "FIGURE") {
        const container = snapshot.createElement("div");
        if (node.id) container.id = node.id;
        const caption = node.querySelector(":scope > figcaption");
        caption?.remove();
        const paragraph = snapshot.createElement("p");
        paragraph.append(...Array.from(node.childNodes));
        container.append(paragraph);
        styleBlock(paragraph, "Preview Figure");
        if (caption) container.append(caption);
        node.replaceWith(container);
        paragraphStyle("Preview Figure", style, { indent: 0 });
      } else if (tag === "FIGCAPTION") {
        const paragraph = snapshot.createElement("p");
        paragraph.append(...Array.from(node.childNodes));
        node.replaceWith(paragraph);
        styleBlock(paragraph, "Preview Figure Caption");
        paragraphStyle("Preview Figure Caption", style, { align: "center", indent: 0 });
      } else if (tag === "CAPTION") {
        paragraphStyle("Table Caption", style, { align: "center", indent: 0 });
      } else if (tag === "TD" || tag === "TH") {
        paragraphStyle("Preview Cell", style, { align: "center" });
      } else if (/^H[1-6]$/.test(tag)) {
        if (original.classList.contains("title")) {
          const title = snapshot.createElement("p");
          title.append(...Array.from(node.childNodes));
          node.replaceWith(title);
          styleBlock(title, "Preview Title");
          paragraphStyle("Preview Title", style);
        } else {
          paragraphStyle("heading " + tag[1], style);
        }
      } else if (tag === "P" && !original.closest("table, figcaption, caption, .csl-entry")) {
        const custom = original.closest("[data-custom-style], [custom-style]");
        const customName = custom?.getAttribute("data-custom-style") ?? custom?.getAttribute("custom-style");
        const caption = customName === "Figure Caption EN" || customName === "Table Caption EN";
        const role = original.classList.contains("mew-p-cont") ? "Preview Continuation"
          : original.classList.contains("mew-table-note") ? "Preview Note"
          : caption ? customName
          : custom ? "Preview Caption"
          : original.querySelector("img") ? "Preview Image"
          : original.parentElement === page ? "Preview Body" : "";
        if (role) {
          paragraphStyle(role, style, caption ? { align: "center", indent: 0 } : {});
          styleBlock(node, role);
        }
      }
    }
    const linkStyles = ".citation, a.mew-cite-item, a.mew-xref";
    const links = Array.from(copy.querySelectorAll(linkStyles));
    Array.from(page.querySelectorAll(linkStyles)).forEach((original, index) => {
      const anchor = links[index];
      const crossReference = original.classList.contains("mew-xref");
      const name = crossReference ? "Preview Cross Reference" : "Preview Citation";
      const foreground = color(win.getComputedStyle(original).color) || "0000FF";
      layout.characterStyles[name] = { foreground, underline: "none" };
      if (anchor.tagName === "A") {
        // Pandoc gives links its Hyperlink style unless the custom span is inside the link.
        const span = snapshot.createElement("span");
        span.setAttribute("custom-style", name);
        span.append(...Array.from(anchor.childNodes));
        anchor.append(span);
      } else {
        anchor.setAttribute("custom-style", name);
      }
    });

    const styled = "mark, [style*='background-color'], span[style*='color']";
    const originals = Array.from(page.querySelectorAll<HTMLElement>(styled));
    // Formatting above can move nodes without changing the order of styled inline elements.
    const styledCopies = Array.from(copy.querySelectorAll<HTMLElement>(styled));
    originals.forEach((original, index) => {
      const computed = win.getComputedStyle(original);
      const background = color(computed.backgroundColor);
      const foreground = original.style.color ? color(computed.color) : "";
      const node = styledCopies[index];
      if (!node || (!background && !foreground)) return;
      const name = "Preview Color " + (foreground || "None") + " " + (background || "None");
      layout.characterStyles[name] = { foreground, background };
      const span = snapshot.createElement("span");
      span.setAttribute("custom-style", name);
      span.append(...Array.from(node.childNodes));
      node.replaceWith(span);
    });

    const originalImages = Array.from(page.querySelectorAll("img"));
    Array.from(copy.querySelectorAll("img")).forEach((image, index) => {
      const original = originalImages[index];
      const src = original.currentSrc || original.src;
      const file = imageFiles.get(src) || imageFiles.get(original.getAttribute("src") || "");
      const localName = file ? "image-" + layout.images.length + path.extname(file).toLowerCase() : "";
      image.setAttribute("src", localName || src);
      for (const attribute of ["style", "width", "height", "srcset", "sizes", "loading"]) image.removeAttribute(attribute);
      const { width, height } = original.getBoundingClientRect();
      const extraWidth = original.hasAttribute("data-mew-image-oversize") ? Math.max(0, width - contentWidth) : 0;
      const title = original.title;
      image.title = prefix + "IMAGE" + layout.images.length;
      layout.images.push({ width, height, extraWidth, title, file, localName, loaded: original.naturalWidth > 0 });
    });
    const originalTables = Array.from(page.querySelectorAll("table"));
    Array.from(copy.querySelectorAll("table")).forEach((table, index) => {
      const original = originalTables[index];
      const columns = measureTableColumns(original);
      const width = original.getBoundingClientRect().width;
      const cell = original.rows[0]?.cells[0];
      const style = cell && win.getComputedStyle(cell);
      const padding = style ? ["top", "right", "bottom", "left"].map(side =>
        parseFloat(style.getPropertyValue("padding-" + side))) : [0, 0, 0, 0];
      table.before(marker("TABLE" + layout.tables.length));
      layout.tables.push({ columns, width, padding, rows: original.rows.length, headers: original.tHead?.rows.length || 0 });
      // The preview caption and its table can carry the same source anchor.
      if (table.caption?.id === table.id) table.caption.removeAttribute("id");
    });
    for (const element of Array.from(copy.querySelectorAll(
      ".mew-table-guides, script, style, iframe, object, embed, link, meta, base, picture source"
    ))) element.remove();
    snapshot.body.append(...Array.from(copy.childNodes));
  }
  return { html: "<!doctype html>\n" + snapshot.documentElement.outerHTML, layout };
}

export async function writePreviewWord(
  snapshot: NonNullable<ReturnType<typeof previewWordSnapshot>>,
  destination: string,
  runtime: { pandoc: string; python: string; template: string },
  missingImages: string
) {
  if (snapshot.layout.images.some(image => !image.loaded)) throw new Error(missingImages);
  const workDir = await fs.mkdtemp(path.join(path.dirname(destination), ".mew-word-"));
  try {
    const input = path.join(workDir, "preview.html");
    const metadata = path.join(workDir, "layout.json");
    const script = path.join(workDir, "layout.py");
    const converted = path.join(workDir, "converted.docx");
    const output = path.join(workDir, "preview.docx");
    for (const image of snapshot.layout.images) {
      if (image.file) await fs.copyFile(image.file, path.join(workDir, image.localName));
    }
    await fs.writeFile(input, snapshot.html, "utf8");
    await fs.writeFile(metadata, JSON.stringify(snapshot.layout), "utf8");
    await fs.writeFile(script, layoutScript, "utf8");
    await run(runtime.pandoc, [input, "--from=html", "--to=docx",
      "--reference-doc=" + runtime.template, "--output=" + converted], { ...processOptions, cwd: workDir });
    await run(runtime.python, ["-X", "utf8", "-B", script, converted, output, metadata], processOptions);
    await fs.rename(output, destination);
  } finally {
    await fs.rm(workDir, { recursive: true, force: true, maxRetries: 3 }).catch(error => {
      console.warn("[md-export-word] Could not clean up Word temporary files", error);
    });
  }
}
