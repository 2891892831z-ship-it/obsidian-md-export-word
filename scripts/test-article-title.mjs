import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { transformSync } from "esbuild";

const source = fs.readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const start = source.indexOf("function visibleMarkdownHeading(");
const end = source.indexOf("function isInvalidWindowsFileNameCharacter(", start);
assert.ok(start >= 0 && end > start);
const context = vm.createContext({});
const previewLogic = fs.readFileSync(new URL("../src/preview-logic.ts", import.meta.url), "utf8");
const classifier = previewLogic.slice(
  previewLogic.indexOf("export function isArticleSectionHeading("),
  previewLogic.indexOf("export function detectDocumentLanguage(")
);
vm.runInContext(transformSync(classifier.replaceAll("export function", "function"), { loader: "ts" }).code, context);
vm.runInContext(source.slice(start, end), context);
for (const [markdown, expected] of [
  ["---\ntitle: Thesis\n---\n# 第1章 绪论\n# 第2章 方法", "Thesis"],
  ["---\ntitle: Thesis\n---\n# Chapter I Introduction", "Thesis"],
  ["---\ntitle: Article\n---\n# Article\n# Background\n# Methods", "Article"],
  ["---\ntitle: Article\n---\n# Abstract\n# Methods", "Article"],
  ["---\ntitle: Thesis\n---\n# 中文摘　要：\n# 英文摘要\n# 绪论", "Thesis"],
  ["---\ntitle: Short title\n---\n# Full manuscript title\n# 0 Background", "Full manuscript title"],
  ["---\ntitle: Metadata\n---\n````\n<!--\n%%\n$$\n```\n# Fake\n````\n# Actual title", "Actual title"],
  ["<!--\n```\n# Comment\n-->\n%%\n# Comment\n%%\n$$\n<!--\n# Math\n$$\n# Actual title", "Actual title"],
  ["Body only", "Fallback"],
  ["# 2026 年 CO<sub>2</sub>赋存量化测试", "2026 年 CO2赋存量化测试"],
  ["# m<sup>3</sup> 与 <span class=\"x\">H<sub>2</sub>O</span>", "m3 与 H2O"],
]) {
  assert.equal(context.markdownArticleTitle(markdown, "Fallback"), expected);
}
console.log("Article and thesis default filenames passed.");
