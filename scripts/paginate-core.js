// 与 preview.ts paginateFrame 一致的核心逻辑（浏览器复现用）
function planParagraphSplit(textLen, blockHeight, lineHeight, remaining, minLines) {
  const min = Number(minLines) >= 1 ? Number(minLines) : 2;
  const h = Number(blockHeight) || 0;
  const lh = Number(lineHeight) || 0;
  const rem = Number(remaining) || 0;
  if (!(h > 0) || !(lh > 0)) return { splittable: false, cutChars: 0 };
  const totalLines = Math.max(1, Math.round(h / lh));
  const fitLines = Math.floor(rem / lh);
  if (totalLines <= min || fitLines < min || totalLines - fitLines < min) return { splittable: false, cutChars: 0 };
  const charsPerLine = textLen / totalLines;
  return { splittable: true, cutChars: Math.max(1, Math.min(Math.round(fitLines * charsPerLine), textLen - 1)) };
}
function pruneSide(root, cut, keepHead) {
  const walker = document.createTreeWalker(root, 4);
  const texts = [];
  let acc = 0, n;
  while ((n = walker.nextNode())) { const len = (n.textContent || "").length; texts.push({ node: n, start: acc, end: acc + len }); acc += len; }
  for (const t of texts) {
    const parent = t.node.parentNode;
    if (!parent) continue;
    if (keepHead) {
      if (t.start >= cut) { parent.removeChild(t.node); continue; }
      if (t.end > cut) t.node.textContent = (t.node.textContent || "").slice(0, cut - t.start);
    } else {
      if (t.end <= cut) { parent.removeChild(t.node); continue; }
      if (t.start < cut) t.node.textContent = (t.node.textContent || "").slice(cut - t.start);
    }
  }
}
function splitParagraphAt(el, cutChars) {
  const full = el.textContent || "";
  let cut = Math.max(1, Math.min(Number(cutChars) || 0, full.length - 1));
  if (cut < full.length && /\w/.test(full.charAt(cut)) && /\w/.test(full.charAt(cut - 1))) {
    let j = cut;
    while (j > 1 && j > cut - 20 && /\w/.test(full.charAt(j - 1))) j--;
    cut = j;
  }
  const clone = el.cloneNode(true);
  pruneSide(el, cut, true);
  pruneSide(clone, cut, false);
  return clone;
}
function isSplittableParagraph(el) {
  if (!el) return false;
  const tag = String(el.tagName || "").toLowerCase();
  if (tag !== "p") return false;
  if (el.querySelector && el.querySelector("img, figure, table, math")) return false;
  if (el.classList && (el.classList.contains("mew-eq-row") || el.classList.contains("mew-p-cont"))) return false;
  return true;
}
function paginateCore(nodes, heights, avail, doc, content, log) {
  const lineHeightOf = (el) => { try { const lh = parseFloat(getComputedStyle(el).lineHeight); return lh > 0 ? lh : 0; } catch (e) { return 0; } };
  const pages = [];
  let current = [];
  let used = 0;
  heights.forEach(function (height, index) {
    if (current.length && used + height > avail) { pages.push(current); current = [index]; used = height; return; }
    current.push(index); used += height;
  });
  if (current.length) pages.push(current);
  for (let p = 0; p < pages.length - 1; p++) {
    while (pages[p].length && /^h[1-6]$/i.test(nodes[pages[p][pages[p].length - 1]].tagName || "")) {
      pages[p + 1].unshift(pages[p].pop());
    }
  }
  for (let p = pages.length - 1; p >= 0; p--) { if (!pages[p].length) pages.splice(p, 1); }
  log("贪心分组页数: " + pages.length + " | 首页块索引: [" + pages[0].join(",") + "]");
  log("首页块内容: " + pages[0].map(function (i) { return nodes[i].tagName + ":" + (nodes[i].textContent || "").slice(0, 12); }).join(" | "));
  const containers = [];
  for (let p = 0; p < pages.length; p++) {
    const c = doc.createElement("div"); c.className = "mew-page-content";
    const pd = doc.createElement("div"); pd.className = "mew-page";
    pd.appendChild(c); doc.body.appendChild(pd);
    containers.push(c);
  }
  const refineSplitCut = function (el, initialCut, targetHeight) {
    const total = (el.textContent || "").length;
    if (total < 6) return Math.max(1, Math.min(initialCut, total - 1));
    let lo = 2, hi = total - 2;
    let cut = Math.max(lo, Math.min(initialCut, hi));
    for (let iter = 0; iter < 8; iter++) {
      const trial = el.cloneNode(true);
      pruneSide(trial, cut, true);
      content.appendChild(trial);
      const h = trial.offsetHeight || 0;
      if (trial.parentNode) trial.parentNode.removeChild(trial);
      if (h <= 0) break;
      const lh = lineHeightOf(el) || 24;
      if (h <= targetHeight && targetHeight - h < lh * 0.5) break;
      if (h <= targetHeight) { lo = Math.max(lo, cut); cut = Math.min(hi, cut + Math.max(1, Math.round(((targetHeight - h) / targetHeight) * (hi - cut)))); }
      else { hi = Math.min(hi, cut); cut = Math.max(lo, Math.round((lo + hi) / 2)); }
      if (hi - lo <= 2) break;
    }
    return cut;
  };
  let prevLeftover = 0;
  for (let p = 0; p < pages.length; p++) {
    const group = pages[p];
    let used = 0;
    if (p < 3) {
      log("组" + p + " 开始 | containers[" + p + "]===content? " + (containers[p] === content) + " | 首块=" + nodes[group[0]].tagName + ":" + (nodes[group[0]].textContent || "").slice(0, 12));
    }
    for (let gi = 0; gi < group.length; gi++) {
      const el = nodes[group[gi]];
      const h = Number(heights[group[gi]]) || 0;
      const lh = lineHeightOf(el) || 24;
      if (gi === 0 && p > 0 && prevLeftover >= 2 * lh && isSplittableParagraph(el)) {
        const plan = planParagraphSplit((el.textContent || "").length, h, lh, prevLeftover, 2);
        if (plan.splittable) {
          const cut = refineSplitCut(el, plan.cutChars, prevLeftover);
          const restEl = splitParagraphAt(el, cut);
          restEl.classList.add("mew-p-cont");
          containers[p].appendChild(restEl);
          containers[p - 1].appendChild(el);
          used = Math.max(1, h - prevLeftover);
          prevLeftover = 0;
          continue;
        }
      }
      const remainingNow = avail - used;
      if (h > remainingNow && remainingNow >= 2 * lh && isSplittableParagraph(el)) {
        const plan = planParagraphSplit((el.textContent || "").length, h, lh, remainingNow, 2);
        if (plan.splittable) {
          const cut = refineSplitCut(el, plan.cutChars, remainingNow);
          const restEl = splitParagraphAt(el, cut);
          restEl.classList.add("mew-p-cont");
          containers[p].appendChild(el);
          containers[p].appendChild(restEl);
          used = avail;
          prevLeftover = 0;
          continue;
        }
      }
      containers[p].appendChild(el);
      used += h;
    }
    prevLeftover = avail - used;
    if (p < 3) {
      log("组" + p + " 完成 | containers[" + p + "].children=" + containers[p].children.length + " | 首子=" + (containers[p].firstElementChild ? containers[p].firstElementChild.tagName + ":" + (containers[p].firstElementChild.textContent || "").slice(0, 12) : "空") + " | 末子=" + (containers[p].lastElementChild ? containers[p].lastElementChild.tagName + ":" + (containers[p].lastElementChild.textContent || "").slice(0, 12) : "空"));
    }
  }
  const pos = new Map(nodes.map(function (n, i) { return [n, i]; }));
  const seq = [];
  for (const c of containers) for (const child of Array.from(c.children)) { const i = pos.get(child); if (i !== undefined) seq.push(i); }
  const inOrder = seq.every(function (v, i) { return i === 0 || v > seq[i - 1]; });
  log("完整性: 节点数 " + seq.length + "/" + nodes.length + " | 顺序 " + (inOrder ? "OK" : "!!乱序!!"));
  if (!inOrder) log("序列前 30: " + seq.slice(0, 30).join(","));
  return {
    pageCount: containers.length,
    firstPageCount: containers[0] ? containers[0].children.length : 0,
    firstPageFirst: containers[0] && containers[0].firstElementChild ? containers[0].firstElementChild.tagName + ":" + (containers[0].firstElementChild.textContent || "").slice(0, 20) : "无",
    secondPageFirst: containers[1] && containers[1].firstElementChild ? containers[1].firstElementChild.tagName + ":" + (containers[1].firstElementChild.textContent || "").slice(0, 20) : "无"
  };
}
