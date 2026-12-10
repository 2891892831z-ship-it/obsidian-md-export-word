var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/preview-test-exports.ts
var preview_test_exports_exports = {};
__export(preview_test_exports_exports, {
  fixCitationLanguageDoc: () => fixCitationLanguageDoc,
  fixResidualCrossrefsDoc: () => fixResidualCrossrefsDoc,
  smartTableColumnsDoc: () => smartTableColumnsDoc
});
module.exports = __toCommonJS(preview_test_exports_exports);

// src/preview.ts
var import_obsidian = require("obsidian");
var IMAGE_INLINE_LIMIT = 20 * 1024 * 1024;
var IMAGE_DECODE_LIMIT = 25 * 1024 * 1024;
function fixResidualCrossrefsDoc(doc, labelNumbers, labelTitles) {
  const maps = labelNumbers;
  const titles = labelTitles || { fig: "\u56FE", tbl: "\u8868", eq: "\u5F0F" };
  if (!maps) return;
  const labels = { fig: titles.fig, tbl: titles.tbl, eq: titles.eq };
  const walker = doc.createTreeWalker(doc.body, 4);
  const nodes = [];
  let node;
  while (node = walker.nextNode()) {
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
function fixCitationLanguageDoc(doc) {
  for (const span of Array.from(doc.querySelectorAll("span.citation"))) {
    const text = span.textContent || "";
    if (!text.includes("\u7B49")) continue;
    let out = "";
    for (const segment of text.split(/(;(?:\s*)?)/)) {
      if (!segment || /^;/.test(segment)) {
        out += segment;
        continue;
      }
      out += isChineseEntry(segment) ? segment : segment.replace(/等/g, "et al.");
    }
    if (out !== text) span.textContent = out;
  }
  for (const entry of Array.from(doc.querySelectorAll("div#refs .csl-entry"))) {
    const text = entry.textContent || "";
    if (!text.includes("\u7B49") || isChineseEntry(text)) continue;
    const walker = doc.createTreeWalker(entry, 4);
    const nodes = [];
    let node;
    while (node = walker.nextNode()) {
      if (node.textContent && node.textContent.includes("\u7B49")) nodes.push(node);
    }
    for (node of nodes) node.textContent = node.textContent.replace(/等/g, "et al.");
  }
}
function smartTableColumnsDoc(doc) {
  for (const table of Array.from(doc.querySelectorAll("table"))) {
    if (table.dataset.colSized === "1") continue;
    table.dataset.colSized = "1";
    const firstRow = table.rows && table.rows[0];
    if (!firstRow || !firstRow.cells.length) continue;
    const colCount = firstRow.cells.length;
    const weights = new Array(colCount).fill(4);
    for (const row of Array.from(table.rows)) {
      const cells = row.cells;
      for (let c = 0; c < Math.min(cells.length, colCount); c++) {
        const len = String(cells[c].textContent || "").trim().length || 1;
        weights[c] = Math.max(weights[c], Math.min(len, 60));
      }
    }
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    if (!totalWeight) continue;
    const colgroup = doc.createElement("colgroup");
    for (let c = 0; c < colCount; c++) {
      const col = doc.createElement("col");
      col.style.width = (weights[c] / totalWeight * 100).toFixed(2) + "%";
      colgroup.appendChild(col);
    }
    table.insertBefore(colgroup, table.firstElementChild);
  }
}
function isChineseEntry(text) {
  const value = String(text || "");
  const han = (value.match(/[一-鿿㐀-䶿]/g) || []).length;
  return value.length > 0 && han / value.length >= 0.08;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  fixCitationLanguageDoc,
  fixResidualCrossrefsDoc,
  smartTableColumnsDoc
});
