// 预览引用链路端到端测试：真实 pandoc + 用户自己的 .bib/CSL，
// 覆盖"点哪条跳哪条、普通点击不跳、等/et al. 按 Zotero 语言字段"。
// 个人文献库路径不入库：全部通过环境变量提供，未设置则跳过。
//   MEW_E2E_BIB   .bib 路径
//   MEW_E2E_CSL   .csl 路径（GB/T 双语样式）
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bib = process.env.MEW_E2E_BIB;
const csl = process.env.MEW_E2E_CSL;
if (!bib || !csl || !fs.existsSync(bib) || !fs.existsSync(csl)) {
  console.log("⏭ skip: 未设置 MEW_E2E_BIB / MEW_E2E_CSL（或文件不存在）");
  process.exit(0);
}

// 产物重建 + obsidian stub（与 test-preview.mjs 同法）
const esbuild = (await import("esbuild")).default;
await esbuild.build({
  entryPoints: [path.join(root, "src", "preview-test-exports.ts")],
  bundle: true, format: "cjs", platform: "node",
  loader: { ".py": "text" },
  outfile: path.join(root, "test-artifacts", "preview-exports.cjs"),
  external: ["obsidian", "electron", "@electron/remote"], logLevel: "silent"
});
const { parseHTML } = await import("linkedom").then((m) => m);
const require = createRequire(import.meta.url);
const ModuleClass = (await import("node:module")).default;
const stub = { ItemView: class {}, Menu: class { addItem() { return this; } showAtMouseEvent() {} }, Notice: class {}, TFile: class {}, setIcon() {} };
const originalLoad = ModuleClass._load;
ModuleClass._load = function (request, ...rest) {
  if (request === "obsidian") return stub;
  return originalLoad.call(this, request, ...rest);
};
const lib = require(path.join(root, "test-artifacts", "preview-exports.cjs"));
ModuleClass._load = originalLoad;

// 真实文献簇：源顺序与 GB/T 渲染顺序相反（历史 bug 场景）+ 多条簇 + 中英混排
const KEYS = {
  zhong: "ZhongKai2018DongHaiLuJiaPenDiXingChengYanHuaJiYouQiChengCangGuanJianDiZhiWenTi",
  guo: "GuoGangDongHaiLuJiaPenDiLiShuiJiaoJiangAoXianGouZaoYanHuaTeZhengJiQiYuYouQiChengCangDeGuanXi2024",
  zhao: "ZhaoZhiGang2016DongHaiPenDiXingChengDeQuYuDiZhiBeiJingYuGouZaoYanHuaTeZheng",
  ballentine: "Ballentine2002ProductionReleaseTransport",
  ballentine2001: "ballentineRareGasConstraints2001",
  cheng2021: "Cheng2021Determiningrolediffusion",
  liPengPeng: "LiPengPengHanYouQiPenDiHaiQiFenBuTeZhengYuChengCangJiZhi2024",
  ballentine2002thesis: "BallentineSherwoodLollar2002RegionalGroundwater"
};
const slice = [
  "---", "title: 引用链路端到端", "lang: zh-CN", "---", "",
  `反序簇[@${KEYS.zhong}; @${KEYS.guo}]。`, "",
  `三条簇[@${KEYS.zhong}; @${KEYS.zhao}; @${KEYS.ballentine}]。`, "",
  `英文单引[@${KEYS.ballentine}]。`, "",
  `论文三连簇[@${KEYS.ballentine2001}; @${KEYS.ballentine2002thesis}; @${KEYS.cheng2021}]。`, "",
  `英文三条[@${KEYS.ballentine2001}]。`, "",
  `英文三条B[@${KEYS.cheng2021}]。`, "",
  `中文拼音[@${KEYS.liPengPeng}]。`, "",
  "# References", ""
].join("\n");

const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "mew-e2e-"));
const slicePath = path.join(workDir, "slice.md");
const htmlPath = path.join(workDir, "slice.html");
fs.writeFileSync(slicePath, slice, "utf8");

// 与 runExportPreview 相同的 pandoc 参数（含 -M link-citations=true）
execFileSync("pandoc", [
  slicePath, "--from", "markdown", "--to", "html5",
  "--citeproc", "--mathml", "--output", htmlPath,
  "-M", "link-citations=true",
  "--bibliography=" + bib, "--csl=" + csl
], { stdio: ["ignore", "ignore", "pipe"] });

let html = fs.readFileSync(htmlPath, "utf8");
const langMap = lib.parseBibLanguages(fs.readFileSync(bib, "utf8"));
assert.ok(langMap.get(KEYS.guo.toLowerCase()) === "chinese", "bib 解析：郭刚应为 chinese");
assert.ok(langMap.get(KEYS.ballentine.toLowerCase()) === "english", "bib 解析：Ballentine 应为 english");
html = lib.annotateCitationAnchors(html);
html = lib.applyCitationLanguageFix(html, langMap);

const { document } = parseHTML(
  "<!DOCTYPE html><html><head></head><body>" + html + "</body></html>"
);

let failures = 0;
function check(name, fn) {
  try { fn(); console.log("✓", name); }
  catch (e) { failures++; console.log("✗", name, "\n  ", e.message); }
}

const anchors = [...document.querySelectorAll("a.mew-cite-item")];

check("E1 每条引用都有独立锚点与 data-key（簇不塌缩）", () => {
  assert.equal(anchors.length, 12, "簇 2+3+3+1+1+1+1 共 12 条引用，实际 " + anchors.length);
  for (const a of anchors) assert.ok(a.dataset.key, "锚点必须带 data-key");
});

check("E2 点哪条跳哪条：锚点 key 与自身文字同源（渲染顺序无关）", () => {
  for (const a of anchors) {
    const key = a.dataset.key;
    const entry = document.getElementById("ref-" + key);
    assert.ok(entry, "条目 id ref-" + key + " 必须存在");
    // GB/T 双语样式会给英文条目插「和」；姓氏提取须剔除 等/和/et al.
    const text = (a.textContent || "").replace(/\s/g, "").replace(/等|和|et al\.?/gi, "");
    const cjk = text.match(/[一-鿿]{1,2}/);
    const surname = cjk ? cjk[0] : text.split(/[,;（]/)[0].slice(0, 4);
    assert.ok(
      entry.textContent.replace(/\s/g, "").includes(surname),
      "锚点「" + text.slice(0, 12) + "」应指向含「" + surname + "」的条目，实际指向：" +
      entry.textContent.replace(/\s/g, "").slice(0, 24)
    );
  }
});

check("E3 反序簇：渲染第一条是郭刚，key 必须指向郭刚条目（点郭刚跳钟锴回归）", () => {
  const first = anchors.find((a) => (a.textContent || "").includes("郭刚"));
  assert.ok(first, "渲染输出中应有郭刚条目");
  assert.equal(first.dataset.key, KEYS.guo, "郭刚锚点的 key 必须是郭刚的 citekey");
  assert.ok(
    document.getElementById("ref-" + first.dataset.key).textContent.includes("郭刚"),
    "按郭刚锚点跳转必须落在郭刚条目上"
  );
});

check("E4 普通（不按 Ctrl）点击：只拦截、不产生跳转", () => {
  for (const a of anchors) {
    const action = lib.resolvePreviewClickAction(a, document, { ctrlKey: false });
    assert.ok(action, "必须返回拦截动作（preventDefault）");
    assert.equal(action.requiresCtrl, true, "普通点击不滚动（requiresCtrl）");
  }
});

check("E5 Ctrl+点击：每条锚点精确命中自己的条目", () => {
  for (const a of anchors) {
    const action = lib.resolvePreviewClickAction(a, document, { ctrlKey: true });
    assert.equal(action.type, "cite");
    const entry = document.getElementById("ref-" + action.key);
    assert.ok(entry, "Ctrl 点击的落点必须存在");
    assert.equal(action.key, a.dataset.key, "落点 key 必须与锚点一致");
  }
});

check("E6 等/et al. 按 Zotero 语言字段：中文不出 et al.、西文不出 等", () => {
  for (const a of anchors) {
    const lang = (langMap.get(a.dataset.key.toLowerCase()) || "").toLowerCase();
    const text = a.textContent || "";
    if (/^(zh|ch|cn)/.test(lang)) {
      assert.ok(!/et al\./i.test(text), "中文条目不应出现 et al.：「" + text.slice(0, 14) + "」");
    } else if (/^en|^amer/.test(lang)) {
      assert.ok(!text.includes("等"), "西文条目不应出现 等：「" + text.slice(0, 14) + "」");
    }
  }
});

check("E6b 论文三连簇：簇内英文条目不得出现 等（毕业论文截图回归）", () => {
  const spans = [...document.querySelectorAll("span.citation[data-cites]")];
  const trio = spans.find((sp) => {
    const keys = (sp.dataset.cites || "").toLowerCase().split(/\s+/);
    return [KEYS.ballentine2001, KEYS.ballentine2002thesis, KEYS.cheng2021]
      .map((k) => k.toLowerCase())
      .every((k) => keys.includes(k));
  });
  assert.ok(trio, "应存在同时含三个 key 的引用簇");
  const items = trio.querySelectorAll("a.mew-cite-item");
  assert.equal(items.length, 3, "三连簇应渲染 3 条锚点，实际 " + items.length);
  for (const a of items) {
    assert.ok(!/等/.test(a.textContent || ""), "簇内英文条目不应出现 等：「" + (a.textContent || "").slice(0, 16) + "」");
    const key = (a.dataset.key || "").toLowerCase();
    const multi = key === KEYS.ballentine2001.toLowerCase() || key === KEYS.cheng2021.toLowerCase();
    if (multi) {
      assert.ok(/et al\./i.test(a.textContent || ""), "三条作者以上的英文条目应为 et al.：「" + (a.textContent || "").slice(0, 16) + "」");
    }
  }
});

check("E7 文献表条目同样按语言字段修正", () => {
  lib.fixCitationLanguageDoc(document, langMap);
  const guoEntry = document.getElementById("ref-" + KEYS.guo);
  const balEntry = document.getElementById("ref-" + KEYS.ballentine);
  assert.ok(guoEntry.textContent.includes("等") && !/et al\./i.test(guoEntry.textContent), "郭刚文献条目应为 等");
  assert.ok(!balEntry.textContent.includes("等"), "Ballentine 条目不应出现 等");
});

console.log(failures === 0 ? "\n=== 端到端全部通过 ===" : `\n=== ${failures} 项失败 ===`);
fs.rmSync(workDir, { recursive: true, force: true });
process.exit(failures === 0 ? 0 : 1);
