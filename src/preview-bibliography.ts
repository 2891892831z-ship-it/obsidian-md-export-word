const HEADING_NAME = /^(?:\d+(?:[.．-]\d+)*[.．、)]?\s*)?(?:参考文献|引用文献|参考书目|参考资料|references?|bibliography|works cited|literature cited)\s*[:：]?$/iu;
const HEADING_SELECTOR = "h1, h2, h3, h4, h5, h6";

function markIndent(element: Element, english: boolean) {
  const letters = (element.textContent || "").match(/\p{L}/gu) || [];
  const han = letters.filter(letter => /\p{Script=Han}/u.test(letter)).length;
  element.classList.add("mew-bibliography-entry");
  element.classList.toggle("mew-bibliography-latin", letters.length ? han / letters.length < 0.08 : english);
}

export function preparePreviewBibliography(doc: Document, include = true) {
  const english = /^en(?:[-_]|$)/i.test(doc.documentElement.lang);
  const references = doc.getElementById("refs");
  const headings = Array.from(doc.body.querySelectorAll(HEADING_SELECTOR)).filter(heading =>
    !heading.classList.contains("title") && !heading.closest("table, figure, #refs") &&
    HEADING_NAME.test((heading.textContent || "").replace(/\s+/gu, " ").trim())
  );
  let manual = false;
  for (const heading of headings) {
    const level = Number(heading.tagName[1]);
    const blocks: Element[] = [];
    for (let sibling = heading.nextElementSibling; sibling; sibling = sibling.nextElementSibling) {
      if (sibling.matches(HEADING_SELECTOR) && Number(sibling.tagName[1]) <= level) break;
      if (sibling !== references) blocks.push(sibling);
    }
    if (include) {
      for (const block of blocks) {
        const selector = "p, li:not(:has(> p))";
        if (block.matches(selector)) markIndent(block, english);
        for (const entry of Array.from(block.querySelectorAll(selector))) markIndent(entry, english);
      }
      manual ||= blocks.some(block => (block.textContent || "").trim() || block.matches("img, table, math") || block.querySelector("img, table, math"));
    } else {
      for (const block of blocks) block.remove();
      heading.remove();
    }
  }
  if (!include || manual) references?.remove();
  else if (references?.textContent?.trim()) {
    let heading = headings[0];
    if (!heading) {
      heading = doc.createElement("h1");
      heading.textContent = english ? "Reference" : "参考文献";
      references.before(heading);
    } else if (heading.nextElementSibling !== references) {
      heading.after(references);
    }
    for (const entry of Array.from(references.querySelectorAll(".csl-entry"))) markIndent(entry, english);
  }
  if (!include || manual) {
    for (const link of Array.from(doc.querySelectorAll('.citation a[href^="#ref-"]'))) {
      const target = link.getAttribute("href")!.slice(1);
      let id = target;
      try { id = decodeURIComponent(target); } catch { /* Retain the literal fragment. */ }
      if (!doc.getElementById(id)) link.replaceWith(...Array.from(link.childNodes));
    }
  }
}
