import { measureTableColumns, setTableColumns } from "./preview-tables";

export class PreviewTableEditor {
  private table: HTMLTableElement | null = null;
  private overlay: HTMLDivElement | null = null;
  private restoreColumns: (() => void) | null = null;
  private startDrag: ((handle: HTMLDivElement, event: PointerEvent) => void) | null = null;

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
    const position = (values: number[]) => {
      const box = table.getBoundingClientRect();
      const scroll = doc.scrollingElement;
      overlay.style.left = box.left + (scroll?.scrollLeft || 0) + "px";
      overlay.style.top = box.top + (scroll?.scrollTop || 0) + (table.caption?.offsetHeight || 0) + "px";
      overlay.style.width = box.width + "px";
      overlay.style.height = box.height - (table.caption?.offsetHeight || 0) + "px";
      let offset = 0;
      handles.forEach((handle, index) => {
        offset += values[index];
        handle.style.left = offset + "%";
      });
    };
    const adjusted = (values: number[], index: number, distance: number) => {
      const width = table.getBoundingClientRect().width;
      const delta = distance / width * 100;
      const min = Math.min(2600 / width, values[index], values[index + 1]);
      const shift = Math.max(min - values[index], Math.min(delta, values[index + 1] - min));
      const result = values.slice();
      result[index] += shift;
      result[index + 1] -= shift;
      return result;
    };
    handles.forEach((handle, index) => {
      let drag: { start: number; initial: number[]; result: number[] } | null = null;
      const start = (event: PointerEvent) => {
        if (event.button !== 0 || drag) return;
        const initial = measureTableColumns(table);
        if (initial.length !== widths.length) return;
        handle.setPointerCapture(event.pointerId);
        event.preventDefault();
        event.stopPropagation();
        handle.focus({ preventScroll: true });
        handle.classList.add("mew-table-dragging");
        drag = { start: event.clientX, initial, result: initial };
        const originalStyle = table.getAttribute("style");
        const columns = Array.from(table.querySelectorAll(":scope > colgroup > col"));
        const styles = columns.map(column => column.getAttribute("style"));
        this.restoreColumns = () => {
          if (originalStyle === null) table.removeAttribute("style");
          else table.setAttribute("style", originalStyle);
          columns.forEach((column, i) => {
            if (styles[i] === null) column.removeAttribute("style");
            else column.setAttribute("style", styles[i]);
          });
        };
      };
      starters.set(handle, start);
      handle.addEventListener("pointerdown", start);
      handle.addEventListener("pointermove", event => {
        if (!drag) return;
        drag.result = adjusted(drag.initial, index, event.clientX - drag.start);
        setTableColumns(table, drag.result);
        position(drag.result);
      });
      const stop = (save: boolean) => {
        if (!drag) return;
        const { initial, result } = drag;
        drag = null;
        handle.classList.remove("mew-table-dragging");
        this.restoreColumns?.();
        this.restoreColumns = null;
        if (save && Math.abs(result[index] - initial[index]) > 0.05) commit(table, result);
        else position(initial);
      };
      handle.addEventListener("pointerup", () => stop(true));
      handle.addEventListener("lostpointercapture", () => stop(false));
      handle.addEventListener("pointercancel", () => stop(false));
      handle.addEventListener("keydown", event => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        const initial = measureTableColumns(table);
        if (initial.length === widths.length) commit(table, adjusted(initial, index, event.key === "ArrowLeft" ? -8 : 8));
      });
    });
    position(widths);
  }
}
