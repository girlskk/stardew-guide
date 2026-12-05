(() => {
  "use strict";
  const P = window.GuideFishPage;
  const C = window.GuideSemanticColumns;
  const S = window.FishState;
  const models = new Map();
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext?.("2d");
  function measure(element) {
    // Measure each displayed line separately: Chinese name, English name, detail
    // link and pond products are separate lines, not one concatenated string.
    let width = 0;
    let inline = "";
    const font =
      typeof getComputedStyle === "function" ? getComputedStyle(element) : null;
    function textWidth(text) {
      if (ctx) {
        ctx.font = font?.font || '14px "Microsoft YaHei",sans-serif';
        return ctx.measureText(text).width;
      }
      return [...text].reduce(
        (n, c) => n + (/[\u0000-\u007f]/.test(c) ? 7 : 14),
        0,
      );
    }
    function flush() {
      width = Math.max(width, textWidth(inline.trim()));
      inline = "";
    }
    for (const node of element.childNodes) {
      if (node.nodeType === 3) {
        inline += node.textContent;
      } else if (node.nodeType === 1) {
        flush();
        width = Math.max(width, measure(node));
      }
    }
    flush();
    return width;
  }
  function fit(model, changed = true) {
    if (!P.visible(model.table)) {
      return;
    }
    if (window.fitReportTable) {
      if (changed || !window.checkReportTable) {
        window.fitReportTable(model.table, { preserve: true });
      } else {
        window.checkReportTable(model.table);
      }
      return;
    }
    if (window.reportVisibility) {
      return;
    }
    const widths = new Map(
      model.keys.map((key) => [
        key,
        measure(model.headers.get(key).querySelector("button[data-key]")) + 24,
      ]),
    );
    for (const row of model.table.tBodies[0].rows) {
      for (const cell of row.cells) {
        const key = cell.dataset.columnId;
        widths.set(key, Math.max(widths.get(key) || 0, measure(cell) + 24));
      }
    }
    let total = 0;
    for (const key of model.order) {
      const limit =
        key === "name"
          ? 240
          : ["habitatLocationText", "fish", "notes"].includes(key)
            ? 360
            : 260;
      const width = Math.ceil(Math.max(70, Math.min(limit, widths.get(key))));
      model.cols.get(key).style.width = width + "px";
      total += width;
    }
    model.table.style.width = total + "px";
  }
  function refresh(table) {
    const model = models.get(table.id);
    if (
      !model ||
      model.submitting ||
      model.table !== table ||
      !P.visible(table)
    ) {
      return;
    }
    const next = P.columns(table.id);
    const changed = JSON.stringify(next) !== JSON.stringify(model.order);
    const rows = [...table.tBodies[0].rows];
    const rowsChanged =
      !model.rows ||
      rows.length !== model.rows.length ||
      rows.some((row, index) => row !== model.rows[index]);
    model.order = next;
    C.reorder(table.tHead.rows[0], next);
    const visible = new Set(P.visibleColumns(table.id));
    for (const definition of model.definitions) {
      model.headers.get(definition.id).hidden = !visible.has(definition.id);
      model.cols.get(definition.id).hidden = !visible.has(definition.id);
    }
    for (const row of table.tBodies[0].rows) {
      const cells = C.cellMap(row);
      for (const definition of model.definitions) {
        const cell = cells.get(definition.id);
        if (!cell) {
          throw new Error("Missing fish semantic cell: " + definition.id);
        }
        cell.hidden = !visible.has(definition.id);
        cell.classList.toggle("fish-number", definition.kind === "number");
      }
      C.reorder(row, next);
    }
    if (
      next.some(
        (key, index) => model.group.children[index] !== model.cols.get(key),
      )
    ) {
      model.group.append(...next.map((key) => model.cols.get(key)));
    }
    fit(
      model,
      changed ||
        rowsChanged ||
        model.visibleKey !== JSON.stringify([...visible]),
    );
    model.visibleKey = JSON.stringify([...visible]);
    model.settings?.refresh();
    model.rows = rows;
  }
  function attach(table) {
    const wasOpen = models.get(table.id)?.settings.isOpen() === true;
    models.get(table.id)?.dispose();
    const keys = S.columnKeys[table.id];
    if (!keys) {
      throw new Error("Unknown fish semantic table: " + table.id);
    }
    const headers = C.cellMap(table.tHead.rows[0]);
    if (headers.size !== keys.length || keys.some((key) => !headers.has(key))) {
      throw new Error("Fish semantic headers do not match definitions");
    }
    const definitions = S.columnDefinitions(table.id);
    table.classList.add("fish-flex-table");
    const group = document.createElement("colgroup");
    const cols = new Map();
    for (const key of keys) {
      const col = document.createElement("col");
      col.dataset.columnId = key;
      cols.set(key, col);
      group.append(col);
    }
    table.prepend(group);
    const model = {
      table,
      keys,
      definitions,
      headers,
      group,
      cols,
      order: P.columns(table.id),
      rowsChanged: true,
      dispose: null,
    };
    const save = (change) => {
      model.submitting = true;
      try {
        return P.setTableSettings(table.id, change);
      } finally {
        model.submitting = false;
        refresh(table);
      }
    };
    for (const definition of definitions) {
      headers
        .get(definition.id)
        .classList.toggle("fish-number", definition.kind === "number");
    }
    model.settings = window.GuidePcPresentation.mountColumns({
      table,
      definitions,
      getOrder: () => P.columns(table.id),
      getVisible: () => P.visibleColumns(table.id),
      onSettings: save,
      isActive: () => P.visible(table),
    });
    let disposed = false;
    model.dispose = () => {
      if (disposed) {
        return;
      }
      disposed = true;
      model.settings.dispose();
      group.remove();
      model.rows = null;
      if (models.get(table.id) === model) {
        models.delete(table.id);
      }
    };
    models.set(table.id, model);
    refresh(table);
    if (wasOpen) {
      model.settings.open();
    }
    return Object.freeze({
      refresh: () => refresh(table),
      dispose: model.dispose,
      definitions,
    });
  }
  window.FishColumns = Object.freeze({ attach, refresh });
  window.refreshFishTable = (table) => {
    const model = models.get(table.id);
    if (!model || model.table !== table) {
      attach(table);
    }
    refresh(table);
  };
  for (const id of [
    "raw-fish-table",
    "smoking-table",
    "pond-table",
    "pond-material-table",
  ]) {
    const table = document.getElementById(id);
    if (table) {
      attach(table);
    }
  }
  function refreshVisible() {
    for (const model of models.values()) {
      refresh(model.table);
    }
  }
  P.register({
    render: refreshVisible,
    deactivate() {
      for (const model of models.values()) {
        model.settings.close();
      }
    },
    dispose() {
      for (const model of [...models.values()]) {
        model.dispose();
      }
      models.clear();
    },
  });
  P.watch(refreshVisible, 20);
  if (!window.reportVisibility && document.fonts?.ready) {
    document.fonts.ready.then(() => {
      if (!P.isDisposed()) {
        refreshVisible();
      }
    });
  }
})();
