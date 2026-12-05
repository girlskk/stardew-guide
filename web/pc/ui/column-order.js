(() => {
  const visible = (table) =>
    !window.reportVisibility || window.reportVisibility.isVisible(table);
  // Domain state owns preferences; this adapter only binds explicit semantic cells.
  window.initSemanticTableColumns = ({
    tables,
    definitions,
    getOrder,
    getVisible,
    onSettings,
    settingsActions = [],
  }) => {
    const Columns = window.GuideSemanticColumns;
    const models = [];
    const cleanups = [];
    const applied = new WeakMap();
    const changedRows = new WeakSet();
    let disposed = false;
    let submitting = false;
    if (!Columns) {
      throw new Error("Semantic columns module is required");
    }
    if (typeof onSettings !== "function") {
      throw new TypeError("Semantic columns require one settings operation");
    }
    function changed(records) {
      for (const record of records) {
        const target = record.target;
        if (record.type === "attributes" || target.tagName === "TR") {
          const row = target.closest("tr");
          if (row) {
            changedRows.add(row);
          }
        }
        if (record.type === "childList") {
          for (const row of record.removedNodes) {
            if (
              row.nodeType === 1 &&
              row.tagName === "TR" &&
              !tables.some((table) => row.closest("table") === table)
            ) {
              changedRows.add(row);
            }
          }
        }
      }
    }
    const observer =
      typeof MutationObserver === "function"
        ? new MutationObserver(changed)
        : null;
    function reorder(row, order, key) {
      if (observer && applied.get(row) === key && !changedRows.has(row)) {
        return;
      }
      Columns.reorder(row, order);
      applied.set(row, key);
      changedRows.delete(row);
    }
    const refresh = () => {
      if (
        disposed ||
        submitting ||
        (window.GuidePage && !window.GuidePage.isActive())
      ) {
        return;
      }
      if (observer) {
        changed(observer.takeRecords());
      }
      const fullOrder = Columns.normalizeOrder(definitions, getOrder());
      for (const { table, group, cols, visibleIds, settings } of models) {
        if (!visible(table)) {
          continue;
        }
        const order = Columns.projectVisible(
          definitions,
          fullOrder,
          visibleIds,
        );
        const key = JSON.stringify(order);
        reorder(table.tHead.rows[0], order, key);
        for (const row of table.tBodies[0].rows) {
          reorder(row, order, key);
        }
        if (
          group &&
          order.some((id, index) => group.children[index] !== cols.get(id))
        ) {
          group.append(...order.map((id) => cols.get(id)));
        }
        if (getVisible) {
          const shown = new Set([
            ...getVisible(),
            ...definitions
              .filter((column) => column.fixed)
              .map((column) => column.id),
          ]);
          for (const row of [table.tHead.rows[0], ...table.tBodies[0].rows]) {
            for (const cell of row.cells) {
              const hidden = !shown.has(cell.dataset.columnId);
              if (cell.hidden !== hidden) {
                cell.hidden = hidden;
              }
            }
          }
          for (const [id, col] of cols) {
            const hidden = !shown.has(id);
            if (col.hidden !== hidden) {
              col.hidden = hidden;
            }
          }
        }
        settings?.refresh();
      }
      // External records were read first; drain this synchronous physical reorder.
      observer?.takeRecords();
    };
    const submit = (change) => {
      if (disposed || (window.GuidePage && !window.GuidePage.isActive())) {
        return false;
      }
      submitting = true;
      try {
        return onSettings(change);
      } finally {
        submitting = false;
        refresh();
      }
    };
    for (const table of tables) {
      const headers = Columns.cellMap(table.tHead.rows[0]);
      const group = table.querySelector("colgroup");
      const cols = new Map(
        [...table.querySelectorAll("colgroup > col")].map((col) => [
          col.dataset.columnId,
          col,
        ]),
      );
      const known = new Set(definitions.map((column) => column.id));
      const visibleIds = [...headers.keys()];
      if (
        !headers.size ||
        visibleIds.some((id) => !known.has(id)) ||
        definitions.some((column) => column.fixed && !headers.has(column.id))
      ) {
        throw new Error("Semantic column definitions do not match table");
      }
      if (
        group &&
        (cols.size !== headers.size || visibleIds.some((id) => !cols.has(id)))
      ) {
        throw new Error("Semantic colgroup does not match table");
      }
      const settings = window.GuidePcPresentation?.mountColumns({
        table,
        definitions,
        getOrder,
        getVisible,
        onSettings: submit,
        settingsActions,
        isActive: () =>
          !disposed && (!window.GuidePage || window.GuidePage.isActive()),
      });
      if (settings) {
        cleanups.push(() => settings.dispose());
      }
      models.push({ table, group, cols, visibleIds, settings });
    }
    for (const table of tables) {
      observer?.observe(table, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["data-column-id"],
      });
    }

    return Object.freeze({
      refresh,
      close() {
        for (const model of models) {
          model.settings?.close();
        }
      },
      dispose() {
        if (disposed) {
          return;
        }
        disposed = true;
        observer?.disconnect();
        for (const cleanup of cleanups) {
          cleanup();
        }
        models.length = 0;
      },
    });
  };
})();
