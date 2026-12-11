// ⑫ 簇内条目定位回归测试
import assert from "node:assert/strict";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const esbuild = (await import("esbuild")).default;
await esbuild.build({
  entryPoints: [path.join(root, "src", "preview-test-exports.ts")],
  bundle: true,
  loader: { ".py": "text" },
  format: "cjs",
  platform: "node",
  outfile: path.join(root, "test-artifacts", "preview-test-exports.cjs"),
  external: ["obsidian", "electron", "@electron/remote"],
  logLevel: "silent"
});
const require = createRequire(import.meta.url);
const Module = await import("node:module");
const ModuleClass = Module.default;
const obsidianStub = { ItemView: class {}, Notice: class {}, TFile: class {}, Menu: class { addItem() { return this; } showAtMouseEvent() {} }, setIcon() {} };
const originalLoad = ModuleClass._load;
ModuleClass._load = function (request, ...rest) {
  if (request === "obsidian") return obsidianStub;
  return originalLoad.call(this, request, ...rest);
};
const lib = require(path.join(root, "test-artifacts", "preview-test-exports.cjs"));
ModuleClass._load = originalLoad;

const keys = ["Cao2022", "Tao2024", "Wang2025"];
const text = "（Cao Q et al., 2022; 陶士振 等, 2024; 王 XX 等, 2025）";
let failures = 0;
function check(name, fn) {
  try { fn(); console.log("✓", name); }
  catch (error) { failures++; console.log("✗", name, "\n  ", error.message); }
}
const cases = [
  [0, "Cao2022", "点第 1 条"],
  [5, "Cao2022", "点第 1 条中部"],
  [22, "Tao2024", "点第 2 条"],
  [34, "Wang2025", "点第 3 条"],
  [1000, "Wang2025", "偏移超出末段"]
];
for (const [offset, expected, desc] of cases) {
  check("⑫ " + desc, () => {
    const index = lib.keyIndexAtOffset(text, offset, keys);
    assert.equal(keys[index], expected, "偏移 " + offset + " 应定位到 " + expected);
  });
}
console.log(failures === 0 ? "=== 全部通过 ===" : "=== 失败 ===");
process.exit(failures === 0 ? 0 : 1);
