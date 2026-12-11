export function tableColumns(table: HTMLTableElement): HTMLTableColElement[] {
  return Array.from(table.querySelectorAll<HTMLTableColElement>(":scope > colgroup > col"));
}

export function measureTableColumns(table: HTMLTableElement): number[] {
  const columns = tableColumns(table);
  if (columns.some(col => col.span !== 1)) return [];
  const widths = columns.map(col => col.getBoundingClientRect().width);
  const total = widths.reduce((sum, width) => sum + width, 0);
  return total && widths.every(width => width > 0) ? widths.map(width => width / total * 100) : [];
}

export function setTableColumns(table: HTMLTableElement, widths: number[]): void {
  const columns = tableColumns(table);
  if (!widths.length || columns.length !== widths.length) return;
  table.style.tableLayout = "fixed";
  columns.forEach((column, index) => { column.style.width = widths[index] + "%"; });
}

export function optimizePreviewTable(table: HTMLTableElement): void {
  const initial = measureTableColumns(table);
  const width = table.clientWidth;
  const rows = Array.from(table.rows);
  if (initial.length < 2 || !width || rows.length < 2) return;
  // Merged cells can cover several columns. Retain their authored width model.
  if (rows.some(row => row.cells.length !== initial.length ||
      Array.from(row.cells).some(cell => cell.colSpan !== 1 || cell.rowSpan !== 1))) return;

  const doc = table.ownerDocument;
  const win = doc.defaultView;
  const context = doc.createElement("canvas").getContext("2d");
  if (!context || !win) return;
  const cells = rows.map(row => Array.from(row.cells));
  const demands = initial.map((_, column) => {
    const samples = cells.map(row => {
      const cell = row[column];
      const style = win.getComputedStyle(cell);
      context.font = style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
      const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      const lines = (cell.innerText || cell.textContent || "").trim().split(/\n+/);
      const longest = Math.max(...lines.map(line => context.measureText(line).width));
      return longest + padding;
    });
    const header = samples[0];
    const body = samples.slice(1).sort((a,b) => a-b);
    const typical = body[Math.floor((body.length - 1) * 0.75)];
    const maximum = body[body.length - 1];
    return {
      minimum: Math.max(27, Math.min(62, header * 0.65)),
      desired: Math.max(header, 0.65 * typical + 0.35 * maximum)
    };
  });
  const minTotal = demands.reduce((sum, demand) => sum + demand.minimum, 0);
  const minFactor = Math.min(1, width * 0.8 / minTotal);
  const minimums = demands.map(demand => demand.minimum * minFactor / width * 100);
  const flexible = 100 - minimums.reduce((sum, value) => sum + value, 0);

  // Compare actual wrapped rows, including the effects of formulas and inline styles.
  const score = (candidate: number[]) => {
    setTableColumns(table, candidate);
    let sum = 0;
    let tallest = 0;
    let overflow = 0;
    for (const row of rows) {
      const height = row.getBoundingClientRect().height;
      sum += height;
      tallest = Math.max(tallest, height);
      for (const cell of Array.from(row.cells)) overflow += Math.max(0, cell.scrollWidth - cell.clientWidth - 1);
    }
    return sum + tallest * 0.25 + overflow * 4;
  };
  let best = initial;
  let bestScore = score(initial);
  const consider = (candidate: number[]) => {
    const value = score(candidate);
    if (value < bestScore - 0.1) {
      best = candidate;
      bestScore = value;
    }
  };
  for (const exponent of [0.65, 1]) {
    const relative = demands.map(demand => Math.pow(Math.max(1, demand.desired - demand.minimum), exponent));
    const total = relative.reduce((sum, value) => sum + value, 0);
    consider(relative.map((value, index) => minimums[index] + flexible * value / total));
  }
  // Small transfers smooth out cases where one particularly long row dominates.
  for (let index = 0; index < best.length - 1; index++) {
    const base = best;
    for (const direction of [-1, 1]) {
      const donor = direction < 0 ? index : index + 1;
      const delta = Math.min(3, base[donor] - minimums[donor]);
      if (delta < 0.4) continue;
      const candidate = base.slice();
      candidate[index] += direction * delta;
      candidate[index + 1] -= direction * delta;
      consider(candidate);
    }
  }
  setTableColumns(table, best);
}

// Each row span stays within one fragment, including rowspan=0 (to the final row of its group).
export function tableRowCuts(table: HTMLTableElement): number[] {
  const cuts: number[] = [];
  let cursor = 0;
  for (const body of Array.from(table.querySelectorAll(":scope > tbody"))) {
    const rows = Array.from(body.querySelectorAll(":scope > tr"));
    let occupiedThrough = 0;
    rows.forEach((row, index) => {
      for (const cell of Array.from(row.querySelectorAll(":scope > td, :scope > th"))) {
        const declared = Number.parseInt(cell.getAttribute("rowspan") || "1", 10);
        const span = declared === 0 ? rows.length - index : Math.max(1, declared || 1);
        occupiedThrough = Math.max(occupiedThrough, Math.min(rows.length, index + span));
      }
      cursor++;
      if (index + 1 >= occupiedThrough) cuts.push(cursor);
    });
  }
  return cuts.slice(0, -1);
}

function tableFragment(table: HTMLTableElement, first: number, last: number, continued: string, widths: number[]): HTMLTableElement {
  const fragment = table.cloneNode(false) as HTMLTableElement;
  if (first > 0) fragment.removeAttribute("id");
  fragment.dataset.mewTableRow = String(Number(table.dataset.mewTableRow || 0) + first);
  let cursor = 0;
  for (const child of Array.from(table.children)) {
    switch (child.tagName) {
      case "CAPTION": {
        const caption = child.cloneNode(true) as HTMLElement;
        if (first > 0) {
          caption.removeAttribute("id");
          caption.textContent = continued;
        }
        fragment.appendChild(caption);
        break;
      }
      case "THEAD": {
        const header = child.cloneNode(true) as HTMLElement;
        if (first > 0) {
          header.removeAttribute("id");
          for (const anchor of Array.from(header.querySelectorAll("[id]"))) anchor.removeAttribute("id");
        }
        fragment.appendChild(header);
        break;
      }
      case "TBODY": {
        const group = child.cloneNode(false) as HTMLTableSectionElement;
        const rows = Array.from((child as HTMLTableSectionElement).rows);
        for (const row of rows) {
          if (first <= cursor && cursor < last) group.appendChild(row.cloneNode(true));
          cursor++;
        }
        if (group.rows.length) {
          if (first > 0) group.removeAttribute("id");
          fragment.appendChild(group);
        }
        break;
      }
      case "TFOOT":
        if (last === Infinity) fragment.appendChild(child.cloneNode(true));
        break;
      case "COLGROUP":
        fragment.appendChild(child.cloneNode(true));
        break;
    }
  }
  if (first > 0 && !fragment.caption) fragment.createCaption().textContent = continued;
  setTableColumns(fragment, widths);
  return fragment;
}

export function splitPreviewTable(table: HTMLTableElement, pageBottom: number, continued: string) {
  const cuts = tableRowCuts(table);
  if (!cuts.length || !table.parentElement) return null;
  const parent = table.parentElement;
  const widths = measureTableColumns(table);
  let split = 0;
  let head: HTMLTableElement | null = null;
  let low = 0;
  let high = cuts.length - 1;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const candidate = tableFragment(table, 0, cuts[middle], continued, widths);
    parent.replaceChild(candidate, table);
    let fits: boolean;
    try {
      fits = candidate.getBoundingClientRect().bottom <= pageBottom;
    } finally {
      parent.replaceChild(table, candidate);
    }
    if (fits) {
      head = candidate;
      split = cuts[middle];
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return head ? { head, tail: tableFragment(table, split, Infinity, continued, widths) } : null;
}
