/* Cooking table presentation. Rules, raw values and semantic definitions are injected. */
(() => {
  "use strict";
  const node = (tag, text) => {
    const result = document.createElement(tag);
    if (text !== undefined) {
      result.textContent = text;
    }
    return result;
  };
  const number = (value, unit = null) =>
    window.GuideSemanticColumns.formatNumber(value, unit);
  const unitLabels = Object.freeze({
    number: "数值",
    ratio: "原始倍率加成值",
    score: "所选原始属性值乘以对应权重后求和",
    pixels: "像素",
    ms: "毫秒，显示为分:秒",
    energy: "体力",
    health: "生命值",
    "energy/s": "体力/秒",
    "health/s": "生命值/秒",
    "g/item": "金币/份",
    "item/craft": "份/次制作",
    boolean: "是否具有该效果",
  });
  function duration(value) {
    if (value == null) {
      return "—";
    }
    const seconds = Math.floor(value / 1000);
    return (
      Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0")
    );
  }
  function create({
    table,
    definitions,
    getPreferences,
    getQueryKey,
    onSort,
    onSettings,
    onOpen,
    isActive,
    empty,
    comparison = () => null,
    onCompare = () => {},
  }) {
    const group = node("colgroup");
    const head = node("thead");
    const heading = node("tr");
    const body = node("tbody");
    const headers = new Map();
    const rows = new Map();
    const releases = [];
    let records = [];
    let disposed = false;
    let visibleKey = "";
    let lastDrawRecords = null;
    let lastDrawKey = "";
    const listen = (element, type, callback) => {
      const handler = (event) => {
        if (!disposed && isActive()) {
          callback(event);
        }
      };
      element.addEventListener(type, handler);
      releases.push(() => element.removeEventListener(type, handler));
    };
    for (const definition of definitions) {
      const col = node("col");
      const th = node("th");
      const button = node("button", definition.label + " ↕");
      col.dataset.columnId = th.dataset.columnId = definition.id;
      col.style.width = definition.width + "px";
      th.scope = "col";
      th.dataset.sortKind = definition.kind;
      th.setAttribute("aria-sort", "none");
      if (definition.unit) {
        th.dataset.columnUnit = definition.unit;
      }
      button.type = "button";
      button.className = "sort-button";
      button.title =
        definition.label +
        (unitLabels[definition.unit]
          ? " · " + unitLabels[definition.unit]
          : "");
      th.append(button);
      heading.append(th);
      group.append(col);
      if (definition.id === "effects") {
        button.title =
          "效果 · 表示持续效果的替换组；同组效果会替换，移除状态等动作见详情。";
      }
      if (definition.sortable === false) {
        button.textContent = definition.label;
        button.disabled = true;
        button.className += " cooking-action-heading";
        th.removeAttribute("aria-sort");
      } else {
        listen(button, "click", () => {
          const [id, direction] = getPreferences().sort;
          onSort([
            definition.id,
            id === definition.id
              ? -direction
              : definition.kind === "number"
                ? -1
                : 1,
          ]);
        });
      }
      headers.set(definition.id, { th, button, col, definition });
    }
    head.append(heading);
    table.replaceChildren(group, head, body);
    table.classList.add("fixed-table", "cooking-table");
    table.classList.toggle(
      "cooking-comparison-table",
      definitions.some((definition) => definition.id === "comparison"),
    );
    window.mountTableToolbar(table, empty);
    const pagination = window.GuideTablePagination.mount({
      table,
      isActive,
      onPage: () => draw(),
    });
    const columns = window.initSemanticTableColumns({
      tables: [table],
      definitions,
      getOrder: () => getPreferences().order,
      getVisible: () => getPreferences().visible,
      onSettings,
    });
    function format(definition, value, record) {
      if (definition.id === "ordinaryDuration") {
        if (value != null) {
          return duration(value);
        }
        return record.durationStatus === "multiple"
          ? "见备注"
          : record.durationStatus === "day"
            ? "当天"
            : record.durationStatus === "unknown"
              ? "待补充"
              : "—";
      }
      if (definition.unit === "boolean") {
        return value ? "有" : "—";
      }
      return definition.format
        ? definition.format(value, record)
        : typeof value === "number"
          ? number(value)
          : value == null
            ? "—"
            : String(value);
    }
    function fill(item, record, selection, comparisonKey) {
      const query = selection?.active ? "" : getPreferences().search || "";
      if (
        item.record === record &&
        item.query === query &&
        item.comparisonKey === comparisonKey
      ) {
        return;
      }
      if (record.item?.id) {
        item.row.dataset.itemId = record.item.id;
      }
      if (record.variant?.id) {
        item.row.dataset.variantId = record.variant.id;
      }
      if (record.recipe?.id) {
        item.row.dataset.recipeId = record.recipe.id;
      }
      if (record.acquisitionFact?.id) {
        item.row.dataset.acquisitionId = record.acquisitionFact.id;
      }
      for (const definition of definitions) {
        const cell = item.cells.get(definition.id);
        const value = definition.getValue(record);
        const text = format(definition, value, record);
        cell.dataset.sortValue = value == null ? "" : String(value);
        cell.classList.toggle(
          "cooking-negative",
          typeof value === "number" && value < 0,
        );
        if (
          selection?.active &&
          selection.highlightDifferences &&
          selection.differingColumnIds.includes(definition.id)
        ) {
          cell.dataset.cookingDifferent = "true";
        } else {
          delete cell.dataset.cookingDifferent;
        }
        if (definition.id === "comparison") {
          const selected = selection?.selectedIds.includes(record.variant.id);
          const button = node("button", selected ? "✓" : "+");
          button.type = "button";
          button.className = "cooking-compare-toggle";
          button.dataset.cookingCompareToggle = record.variant.id;
          button.setAttribute("aria-pressed", String(!!selected));
          button.setAttribute(
            "aria-label",
            (selected ? "移出对比：" : "加入对比：") + record.name,
          );
          button.title = selected ? "移出对比" : "加入对比";
          button.disabled =
            !selected && selection?.selectedIds.length >= selection?.limit;
          cell.replaceChildren(button);
        } else if (definition.id === "name") {
          let button = cell.querySelector(".cooking-item-button");
          if (!button) {
            button = node("button");
            button.type = "button";
            button.className = "cooking-item-button";
            cell.append(button);
          }
          button.replaceChildren();
          const icon = record.variant?.iconDataUrl || record.item?.iconDataUrl;
          if (icon) {
            const img = node("img");
            img.src = icon;
            img.alt = "";
            img.width = img.height = 24;
            img.className = "cooking-item-icon";
            button.append(img);
          }
          const primary = node("span");
          window.GuideSearchText.append(primary, text, query);
          primary.dataset.guideNamePrimary = "";
          button.append(primary);
          cell.replaceChildren(button);
          window.GuideSearchText.appendContext(
            cell,
            record.searchMatchText,
            query,
          );
        } else if (definition.id === "effects") {
          cell.replaceChildren();
          if (!record.effectGroups.length) {
            window.GuideSearchText.set(cell, text, query);
          } else {
            for (const [index, group] of record.effectGroups.entries()) {
              if (index) {
                cell.append("；");
              }
              const effect = node("span");
              window.GuideSearchText.append(effect, group.label, query);
              effect.dataset.cookingEffectId = group.id;
              cell.append(effect);
            }
          }
        } else {
          window.GuideSearchText.set(cell, text, query);
        }
      }
      item.record = record;
      item.query = query;
      item.comparisonKey = comparisonKey;
    }
    function draw() {
      if (
        disposed ||
        !isActive() ||
        table.isConnected === false ||
        table.closest("[hidden]") ||
        (window.reportVisibility && !window.reportVisibility.isVisible(table))
      ) {
        return;
      }
      const preference = getPreferences();
      const range = pagination.current();
      const selection = comparison();
      const comparisonKey = JSON.stringify([
        selection?.selectedIds,
        selection?.active,
        selection?.highlightDifferences,
        selection?.differingColumnIds,
      ]);
      const drawKey = JSON.stringify([
        range.page,
        preference.sort,
        preference.order,
        preference.visible,
        preference.search,
        comparisonKey,
      ]);
      if (lastDrawRecords === records && lastDrawKey === drawKey) {
        pagination.refresh();
        columns.refresh();
        window.checkReportTable?.(table);
        return;
      }
      const visible = new Set(preference.visible);
      const key = JSON.stringify(preference.visible);
      if (key !== visibleKey) {
        for (const [id, { th, col }] of headers) {
          th.hidden = !visible.has(id);
          col.hidden = !visible.has(id);
          col.style.display = visible.has(id) ? "" : "none";
        }
        visibleKey = key;
      }
      const selected = range.rows;
      const shown = [];
      const currentIds = new Set();
      for (const record of selected) {
        currentIds.add(record.id);
        let item = rows.get(record.id);
        if (!item) {
          const tr = node("tr");
          const cells = new Map();
          tr.dataset.recordId = record.id;
          for (const definition of definitions) {
            const td = node("td");
            td.dataset.columnId = definition.id;
            td.classList.toggle("number", definition.kind === "number");
            cells.set(definition.id, td);
            tr.append(td);
          }
          item = { row: tr, cells, record: null };
          rows.set(record.id, item);
        }
        fill(item, record, selection, comparisonKey);
        for (const [id, cell] of item.cells) {
          cell.hidden = !visible.has(id);
        }
        shown.push(item.row);
      }
      if (
        shown.length !== body.rows.length ||
        shown.some((row, index) => body.rows[index] !== row)
      ) {
        body.replaceChildren(...shown);
      }
      // Only this page owns row DOM; the application keeps the complete result.
      for (const [id, item] of rows) {
        if (!currentIds.has(id)) {
          item.row.remove();
          rows.delete(id);
        }
      }
      const [sortId, direction] = preference.sort;
      for (const [id, { th, button, definition }] of headers) {
        if (definition.sortable === false) {
          continue;
        }
        const active = id === sortId;
        const label =
          definition.label + (active ? (direction > 0 ? " ▲" : " ▼") : " ↕");
        const aria = active
          ? direction > 0
            ? "ascending"
            : "descending"
          : "none";
        if (button.textContent !== label) {
          button.textContent = label;
        }
        if (th.getAttribute("aria-sort") !== aria) {
          th.setAttribute("aria-sort", aria);
        }
      }
      pagination.refresh();
      empty.hidden = records.length > 0;
      lastDrawRecords = records;
      lastDrawKey = drawKey;
      columns.refresh();
      window.fitReportTable?.(table, { preserve: true });
    }
    function render(values) {
      if (disposed) {
        return;
      }
      records = values;
      pagination.update({
        records: values,
        queryKey: getQueryKey(),
        sort: getPreferences().sort,
      });
      // An empty result explicitly invalidates prior members even when its view
      // has just been hidden. Release old records without fitting an inactive table.
      if (!values.length) {
        rows.clear();
        if (body.rows.length) {
          body.replaceChildren();
        }
        empty.hidden = false;
        lastDrawRecords = null;
        lastDrawKey = "";
        return;
      }
      draw();
    }
    listen(body, "click", (event) => {
      const button = event.target.closest(
        ".cooking-item-button,[data-cooking-compare-toggle]",
      );
      if (!button) {
        return;
      }
      const row = button.closest("tr");
      const item = rows.get(row.dataset.recordId);
      if (item) {
        if (button.hasAttribute("data-cooking-compare-toggle")) {
          onCompare(item.record.variant.id, button);
        } else {
          onOpen(item.record, button);
        }
      }
    });
    return Object.freeze({
      render,
      refresh: draw,
      close() {
        columns.close();
        pagination.deactivate();
      },
      dispose() {
        if (disposed) {
          return;
        }
        disposed = true;
        columns.dispose();
        pagination.dispose();
        while (releases.length) {
          releases.pop()();
        }
        rows.clear();
        records = [];
        lastDrawRecords = null;
        body.replaceChildren();
      },
    });
  }
  window.GuideCookingColumns = Object.freeze({ create, number, duration });
})();
