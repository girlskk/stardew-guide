(() => {
  const collator = new Intl.Collator("zh-CN", {
    numeric: true,
    sensitivity: "base",
  });
  const sorters = new WeakMap();
  const handlers = new WeakMap();
  const releases = new Map();
  function init(table, { onSort } = {}) {
    if (onSort !== undefined) {
      if (typeof onSort !== "function") {
        throw new TypeError("Table onSort must be a function");
      }
      handlers.set(table, onSort);
    }
    if (table.dataset.sortReady) {
      return;
    }
    table.dataset.sortReady = "true";
    const body = table.tBodies[0];
    const headers = [...table.tHead.rows[0].cells];
    const identifiers = headers.map((header) => header.dataset.columnId);
    if (
      identifiers.some((id) => !id) ||
      new Set(identifiers).size !== identifiers.length
    ) {
      throw new Error("Sortable tables require unique semantic column IDs");
    }
    [...body.rows].forEach((row, index) => (row.dataset.originalOrder = index));
    function sort(header, direction) {
      if (
        !headers.includes(header) ||
        !["ascending", "descending"].includes(direction)
      ) {
        return false;
      }
      const semanticId = header.dataset.columnId;
      const numeric = header.dataset.sortKind === "number";
      const sign = direction === "ascending" ? 1 : -1;
      const rows = [...body.rows].map((row) => {
        const raw =
          [...row.cells].find((cell) => cell.dataset.columnId === semanticId)
            ?.dataset.sortValue ?? "";
        return {
          row,
          raw,
          value: numeric ? Number(raw) : raw,
          originalOrder: Number(row.dataset.originalOrder),
        };
      });
      rows.sort((a, b) => {
        const av = a.raw;
        const bv = b.raw;
        if (av === "" || bv === "") {
          if (av === bv) {
            return a.originalOrder - b.originalOrder;
          }
          return av === "" ? 1 : -1;
        }
        const diff = numeric
          ? a.value - b.value
          : collator.compare(a.value, b.value);
        return diff * sign || a.originalOrder - b.originalOrder;
      });
      body.append(...rows.map((value) => value.row));
      headers.forEach((h) => {
        const active = h === header;
        h.setAttribute("aria-sort", active ? direction : "none");
        h.querySelector(".sort-icon").textContent = active
          ? direction === "ascending"
            ? "▲"
            : "▼"
          : "↕";
      });
      return true;
    }
    sorters.set(table, sort);
    const listeners = [];
    headers.forEach((header) => {
      const button = header.querySelector(".sort-button");
      const onClick = () => {
        if (window.GuidePage && !window.GuidePage.isActive()) {
          return;
        }
        const previous = header.getAttribute("aria-sort");
        const direction =
          previous === "descending"
            ? "ascending"
            : previous === "ascending"
              ? "descending"
              : header.dataset.sortKind === "number"
                ? "descending"
                : "ascending";
        const handler = handlers.get(table);
        if (handler) {
          handler(header, direction);
        } else {
          sort(header, direction);
        }
      };
      button.addEventListener("click", onClick);
      listeners.push(() => button.removeEventListener("click", onClick));
    });
    releases.set(table, () => {
      for (const release of listeners) {
        release();
      }
      sorters.delete(table);
      handlers.delete(table);
      releases.delete(table);
      delete table.dataset.sortReady;
    });
  }
  window.initReportTableSort = init;
  // Binding updates may reorder values without pretending to be user clicks.
  window.sortReportTable = (table, header, direction) => {
    init(table);
    return sorters.get(table)?.(header, direction) ?? false;
  };
  const tables = [...document.querySelectorAll("table.fixed-table")];
  const refresh = () =>
    tables.forEach((table) => {
      if (
        !window.reportVisibility ||
        window.reportVisibility.isVisible(table)
      ) {
        init(table);
      }
    });
  const releaseVisibility = window.reportVisibility?.register(refresh, -30);
  window.ReportTableSort = Object.freeze({
    dispose(table) {
      releases.get(table)?.();
    },
    disposeAll() {
      releaseVisibility?.();
      for (const release of [...releases.values()]) {
        release();
      }
    },
  });
  refresh();
})();
