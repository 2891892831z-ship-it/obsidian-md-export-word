import { measureTableColumns, setTableColumns, tableColumns } from "./preview-tables";

export class PreviewTableEditor {
  private table: HTMLTableElement | null = null;
  private overlay: HTMLDivElement | null = null;
  private restoreColumns: (() => void) | null = null;
  private startDrag: ((handle: HTMLDivElement, event: PointerEvent) => void) | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private dragEvents: AbortController | null = null;

  waitForDrag(): Promise<void> | undefined {
    const signal = this.dragEvents?.signal;
    if (!signal || signal.aborted) return;
    return new Promise(resolve => signal.addEventListener("abort", () => resolve(), { once: true }));
  }

  startAtBoundary(event: PointerEvent): void {
    if (!this.overlay || !this.startDrag || event.button !== 0) return;
    const box = this.overlay.getBoundingClientRect();
    if (event.clientY < box.top || event.clientY > box.bottom) return;
    const handle = Array.from(this.overlay.querySelectorAll<HTMLDivElement>(".mew-table-grip")).find(item => {
      const bounds = item.getBoundingClientRect();
      return event.clientX >= bounds.left && event.clientX <= bounds.right;
    });
    if (handle) this.startDrag(handle, event);
  }

  clear(): void {
    this.startDrag = null;
    this.dragEvents?.abort();
    this.dragEvents = null;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.restoreColumns?.();
    this.restoreColumns = null;
    this.table?.classList.remove("mew-table-selected");
    this.overlay?.remove();
    this.table = null;
    this.overlay = null;
  }

  select(table: HTMLTableElement | null, boundaryLabel: string, commit: (table: HTMLTableElement, widths: number[]) => void): void {
    if (this.table === table) return;
    this.clear();
    if (!table) return;
    this.table = table;
    table.classList.add("mew-table-selected");
    const doc = table.ownerDocument;
    const widths = measureTableColumns(table);
    if (widths.length < 2) return;
    const overlay = doc.createElement("div");
    overlay.className = "mew-table-guides";
    this.overlay = overlay;
    doc.body.appendChild(overlay);
    const starters = new Map<HTMLDivElement, (event: PointerEvent) => void>();
    this.startDrag = (handle, event) => starters.get(handle)?.(event);
    const handles = widths.slice(0, -1).map((_, index) => {
      const handle = doc.createElement("div");
      handle.className = "mew-table-grip";
      handle.tabIndex = 0;
      handle.setAttribute("role", "separator");
      handle.setAttribute("aria-orientation", "vertical");
      handle.setAttribute("aria-label", boundaryLabel + " " + (index + 1));
      overlay.appendChild(handle);
      return handle;
    });
    const position = () => {
      const box = table.getBoundingClientRect();
      const scroll = doc.scrollingElement;
      const top = table.rows[0]?.getBoundingClientRect().top ?? box.top;
      const bottom = table.rows[table.rows.length - 1]?.getBoundingClientRect().bottom ?? box.bottom;
      overlay.style.left = box.left + (scroll?.scrollLeft || 0) + "px";
      overlay.style.top = top + (scroll?.scrollTop || 0) + "px";
      overlay.style.width = box.width + "px";
      overlay.style.height = Math.max(0, bottom - top) + "px";
      const columns = tableColumns(table);
      handles.forEach((handle, index) => {
        handle.style.left = columns[index].getBoundingClientRect().right - box.left + "px";
      });
    };
    const adjusted = (values: number[], index: number, distance: number) => {
      const width = table.getBoundingClientRect().width;
      const delta = distance / width * 100;
      const minimum = Math.min(1800 / width, (values[index] + values[index + 1]) / 3);
      const leftMinimum = Math.min(minimum, values[index]);
      const rightMinimum = Math.min(minimum, values[index + 1]);
      const shift = Math.max(leftMinimum - values[index], Math.min(delta, values[index + 1] - rightMinimum));
      const result = values.slice();
      result[index] += shift;
      result[index + 1] -= shift;
      return result;
    };
    handles.forEach((handle, index) => {
      const start = (event: PointerEvent) => {
        if (event.button !== 0 || this.dragEvents) return;
        const initial = measureTableColumns(table);
        if (initial.length !== widths.length) return;
        const originalStyle = table.getAttribute("style");
        const columns = tableColumns(table);
        const styles = columns.map(column => column.getAttribute("style"));
        const drag = new AbortController();
        this.dragEvents = drag;
        const pointer = event.pointerId;
        const startX = event.clientX;
        let result = initial;
        this.restoreColumns = () => {
          if (originalStyle === null) table.removeAttribute("style");
          else table.setAttribute("style", originalStyle);
          columns.forEach((column, i) => {
            if (styles[i] === null) column.removeAttribute("style");
            else column.setAttribute("style", styles[i]);
          });
        };
        const stop = (save: boolean) => {
          drag.abort();
          this.dragEvents = null;
          handle.classList.remove("mew-table-dragging");
          this.restoreColumns?.();
          this.restoreColumns = null;
          if (save && Math.abs(result[index] - initial[index]) > 0.05) commit(table, result);
          else position();
        };
        const options = { capture: true, signal: drag.signal };
        doc.addEventListener("pointermove", move => {
          if (move.pointerId !== pointer) return;
          result = adjusted(initial, index, move.clientX - startX);
          setTableColumns(table, result);
          position();
        }, options);
        doc.addEventListener("pointerup", up => {
          if (up.pointerId === pointer) stop(true);
        }, options);
        doc.addEventListener("pointercancel", cancel => {
          if (cancel.pointerId === pointer) stop(false);
        }, options);
        doc.defaultView?.addEventListener("blur", () => stop(false), { signal: drag.signal });
        event.preventDefault();
        event.stopPropagation();
        handle.focus({ preventScroll: true });
        handle.classList.add("mew-table-dragging");
        try {
          // A first drag can begin on a cell before its guide exists.
          (event.target as Element).setPointerCapture(pointer);
        } catch {
          // Document listeners still track the drag inside the preview.
        }
      };
      starters.set(handle, start);
      handle.addEventListener("pointerdown", start);
      handle.addEventListener("keydown", event => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        const initial = measureTableColumns(table);
        if (initial.length === widths.length) commit(table, adjusted(initial, index, event.key === "ArrowLeft" ? -8 : 8));
      });
    });
    position();
    this.resizeObserver = new ResizeObserver(position);
    this.resizeObserver.observe(table);
    if (doc.scrollingElement) this.resizeObserver.observe(doc.scrollingElement);
  }
}
