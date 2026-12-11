import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import { withTimeout } from "./runtime-install";

const PDF_STYLES = [
  "@page mew-portrait{size:A4 portrait;margin:0}",
  "@page mew-landscape{size:A4 landscape;margin:0}",
  "html,body{padding:0;margin:0;background:#fff;print-color-adjust:exact}",
  // Clip sheet overflow to keep Chromium from shrinking the entire document.
  // The 1px height allowance prevents a rounding error from adding blank sheets.
  ".mew-pdf-sheet{page:mew-portrait;width:210mm;height:calc(297mm - 1px);position:relative;overflow:hidden;break-after:page;break-inside:avoid}",
  ".mew-pdf-sheet[data-mew-landscape]{page:mew-landscape;width:297mm;height:calc(210mm - 1px)}",
  ".mew-pdf-sheet:last-child{break-after:auto}",
  ".mew-pdf-sheet>.mew-page{position:absolute;top:0;left:50%;min-height:0;margin:0;box-shadow:none;" +
    "break-before:auto;break-after:auto;overflow:visible;transform-origin:top center}"
].join("");

export interface PreviewPdfSnapshot {
  html: string;
  requiredImages: number[];
}

export function previewPdfSnapshot(source: Document, imageFiles = new Map<string, string>(), title = source.title): PreviewPdfSnapshot | null {
  const pages = Array.from(source.querySelectorAll<HTMLElement>("body > .mew-page"));
  if (pages.length === 0) return null;

  const snapshot = source.implementation.createHTMLDocument(title);
  const head = snapshot.head;
  const encoding = snapshot.createElement("meta");
  encoding.setAttribute("charset", "utf-8");
  head.prepend(encoding);
  const csp = snapshot.createElement("meta");
  csp.httpEquiv = "Content-Security-Policy";
  csp.content = "default-src 'none'; style-src 'unsafe-inline'; img-src file: app: data: https: http:; font-src file: data: https: http:";
  head.appendChild(csp);
  for (const style of Array.from(source.head.querySelectorAll("style"))) {
    head.appendChild(snapshot.importNode(style, true));
  }
  const pdfStyle = snapshot.createElement("style");
  pdfStyle.textContent = PDF_STYLES;
  head.appendChild(pdfStyle);

  const requiredImages: number[] = [];
  let imageIndex = 0;
  for (const page of pages) {
    const { width, height } = page.getBoundingClientRect();
    const landscape = page.hasAttribute("data-mew-landscape");
    const [sheetWidth, sheetHeight] = landscape ? [297, 210] : [210, 297];
    const sheet = snapshot.createElement("section");
    sheet.className = "mew-pdf-sheet";
    sheet.toggleAttribute("data-mew-landscape", landscape);
    const copy = snapshot.importNode(page, true);
    copy.style.width = width + "px";
    copy.style.height = height + "px";
    // Exceptionally tall or wide blocks stay on their original sheet and scale proportionally.
    const scale = Math.min(1, (sheetWidth * 96 / 25.4 - 1) / width, (sheetHeight * 96 / 25.4 - 2) / height);
    copy.style.transform = "translateX(-50%) scale(" + scale + ")";
    for (const element of Array.from(copy.querySelectorAll("script, iframe, object, embed, link, meta, base"))) {
      element.remove();
    }
    const visibleImages = Array.from(page.querySelectorAll("img"));
    Array.from(copy.querySelectorAll("img")).forEach((image, index) => {
      const visible = visibleImages[index];
      const file = imageFiles.get(visible.currentSrc) || imageFiles.get(visible.getAttribute("src") || "");
      image.removeAttribute("srcset");
      image.removeAttribute("sizes");
      image.removeAttribute("loading");
      if (visible.currentSrc || file) image.src = file ? pathToFileURL(file).href : visible.currentSrc;
      if (visible.naturalWidth) requiredImages.push(imageIndex);
      imageIndex++;
    });
    for (const option of Array.from(copy.querySelectorAll("picture source"))) option.remove();
    sheet.appendChild(copy);
    snapshot.body.appendChild(sheet);
  }

  return { html: "<!doctype html>\n" + snapshot.documentElement.outerHTML, requiredImages };
}

export function previewPdfElectron() {
  try {
    return require("@electron/remote");
  } catch {
    return require("electron").remote;
  }
}

export async function writePreviewPdf(
  snapshot: PreviewPdfSnapshot,
  destination: string,
  electron: ReturnType<typeof previewPdfElectron>,
  messages: { timeout: string; missingImages: string }
): Promise<void> {
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "mew-pdf-"));
  let printWindow;
  const run = <T>(promise: Promise<T>) => withTimeout(promise, 120000, () => new Error(messages.timeout));
  try {
    const input = path.join(workDir, "preview.html");
    await fs.writeFile(input, snapshot.html, "utf8");
    printWindow = new electron.BrowserWindow({
      show: false,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false
      }
    });
    await run(printWindow.loadFile(input));
    const loaded = await run<boolean[]>(printWindow.webContents.executeJavaScript(
      "(async () => {" +
      " await document.fonts.ready;" +
      " const images = Array.from(document.images);" +
      " await Promise.allSettled(images.map(image => image.decode()));" +
      " return images.map(image => image.naturalWidth > 0);" +
      "})()"
    ));
    if (snapshot.requiredImages.some(index => !loaded[index])) {
      throw new Error(messages.missingImages);
    }
    const pdf = await run<Buffer>(printWindow.webContents.printToPDF({
      preferCSSPageSize: true,
      printBackground: true,
      margins: { top: 0, right: 0, bottom: 0, left: 0 }
    }));
    await fs.writeFile(destination, pdf);
  } finally {
    try {
      if (printWindow && !printWindow.isDestroyed()) printWindow.destroy();
    } finally {
      await fs.rm(workDir, { recursive: true, force: true, maxRetries: 3 }).catch(error => {
        console.warn("[md-export-word] Could not clean up PDF temporary files", error);
      });
    }
  }
}
