(() => {
  const selected = new Map();
  const routeCropKeys = new WeakMap();
  let disposed = false;
  const active = () =>
    !disposed && (!window.GuidePage || window.GuidePage.isActive());
  function context(table) {
    const section = table.closest("section");
    if (!section) {
      return null;
    }
    const role = table.dataset.plantingTableRole;
    if (
      role &&
      ["seasonal", "comparison", "woody", "transition"].includes(role)
    ) {
      return section.id + ":" + role;
    }
    return table.closest(".priority-section")
      ? section.id +
          ":" +
          (table.classList.contains("processing-matrix") ? "matrix" : "routes")
      : null;
  }
  function key(row) {
    if (row.dataset.cropKey || row.dataset.plantId) {
      return row.dataset.cropKey || row.dataset.plantId;
    }
    if (routeCropKeys.has(row)) {
      return routeCropKeys.get(row);
    }
    const marker = row.querySelector(".priority-record");
    if (marker) {
      // A route selection highlights the same crop across its processing options.
      // Recommendation badges and prices change, while the source crop key does
      // not. Cache only this identity, not profession/event-dependent values.
      const crop = window.processingReportData.readRecord(marker).cropKey;
      routeCropKeys.set(row, crop);
      return crop;
    }
    throw new Error("Selectable crop row requires explicit planting identity");
  }
  window.refreshCropRowHighlight = (table) => {
    if (!active()) {
      return;
    }
    const id = context(table);
    if (!id) {
      return;
    }
    table.classList.add("crop-selectable-table");
    for (const row of table.tBodies[0]?.rows || []) {
      row.classList.toggle("crop-row-selected", selected.get(id) === key(row));
      row.setAttribute("tabindex", "0");
    }
  };
  function toggle(row) {
    if (!active()) {
      return;
    }
    const table = row.closest("table");
    const id = context(table);
    if (!id) {
      return;
    }
    const k = key(row);
    if (selected.get(id) === k) {
      selected.delete(id);
    } else {
      selected.set(id, k);
    }
    window.refreshCropRowHighlight(table);
  }
  const onClick = (e) => {
    if (e.target.closest("button,input,select,a,summary")) {
      return;
    }
    const row = e.target.closest("tbody tr");
    if (row) {
      toggle(row);
    }
  };
  document.addEventListener("click", onClick);
  const onKey = (e) => {
    if (!["Enter", " "].includes(e.key) || e.target.tagName !== "TR") {
      return;
    }
    if (context(e.target.closest("table"))) {
      e.preventDefault();
      toggle(e.target);
    }
  };
  document.addEventListener("keydown", onKey);
  const initialized = new WeakSet();
  const tables = [...document.querySelectorAll("table")];
  const initialize = () =>
    tables.forEach((table) => {
      if (
        !active() ||
        initialized.has(table) ||
        (window.reportVisibility && !window.reportVisibility.isVisible(table))
      ) {
        return;
      }
      window.refreshCropRowHighlight(table);
      initialized.add(table);
    });
  const releaseVisibility = window.reportVisibility?.register(initialize, 20);
  window.GuidePage?.registerCleanup?.(() => {
    disposed = true;
    releaseVisibility?.();
    document.removeEventListener("click", onClick);
    document.removeEventListener("keydown", onKey);
    selected.clear();
    tables.length = 0;
    delete window.refreshCropRowHighlight;
  });
  initialize();
})();
