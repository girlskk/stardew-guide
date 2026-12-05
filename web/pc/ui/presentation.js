/* Presentation only. Explicit hosts and semantic callbacks own every operation. */
(() => {
  "use strict";
  let nextTable = 0;
  const tableModels = new WeakMap();
  const element = (tag, text) => {
    const value = document.createElement(tag);
    if (text !== undefined) {
      value.textContent = text;
    }
    return value;
  };
  const button = (text, action) => {
    const value = element("button", text);
    value.type = "button";
    value.addEventListener("click", action);
    return value;
  };
  function controlGroups({ host, page, groups }) {
    if (
      !host ||
      !page ||
      typeof page.isActive !== "function" ||
      !Array.isArray(groups)
    ) {
      throw new TypeError(
        "Control groups require an explicit host, page and groups",
      );
    }
    const entries = [];
    const elements = {};
    const buttons = {};
    const nodes = new Set();
    const ids = new Set();
    let disposed = false;
    for (const group of groups) {
      if (
        !["filters", "planning"].includes(group.id) ||
        ids.has(group.id) ||
        !Array.isArray(group.nodes) ||
        typeof group.reset !== "function"
      ) {
        throw new TypeError("Invalid explicit control group");
      }
      ids.add(group.id);
      for (const node of group.nodes) {
        if (
          !node ||
          node === host ||
          !host.contains(node) ||
          nodes.has(node) ||
          [...nodes].some(
            (other) => other.contains(node) || node.contains(other),
          )
        ) {
          throw new TypeError(
            "Each control belongs to one explicit non-overlapping group",
          );
        }
        nodes.add(node);
      }
    }
    host.classList.add("guide-control-groups");
    for (const group of groups) {
      if (!group.nodes.length) {
        continue;
      }
      const section = element("div");
      const heading = element("div");
      const body = element("div");
      const reset = element(
        "button",
        group.id === "filters" ? "重置" : "恢复默认",
      );
      const markers = [];
      section.className = "guide-control-group";
      section.dataset.guideControlGroup = group.id;
      section.setAttribute("role", "group");
      section.setAttribute(
        "aria-label",
        group.id === "filters" ? "筛选条件" : "规划参数",
      );
      heading.className = "guide-control-heading";
      body.className = "guide-control-body";
      reset.type = "button";
      reset.className =
        group.id === "filters" ? "guide-filter-reset" : "guide-plan-reset";
      reset.dataset[
        group.id === "filters" ? "guideFilterReset" : "guidePlanReset"
      ] = group.resetId || group.id;
      heading.append(
        element("strong", group.id === "filters" ? "筛选条件" : "规划参数"),
        reset,
      );
      section.append(heading, body);
      for (const node of group.nodes) {
        const marker = document.createComment("control-group:" + group.id);
        node.before(marker);
        markers.push({ node, marker });
        body.append(node);
      }
      const onReset = () => {
        if (
          !disposed &&
          page.isActive() &&
          (!group.available || group.available())
        ) {
          group.reset();
        }
      };
      reset.addEventListener("click", onReset);
      host.append(section);
      elements[group.id] = section;
      buttons[group.id] = reset;
      entries.push({ group, section, reset, markers, onReset });
    }
    const refresh = () => {
      if (!disposed) {
        for (const entry of entries) {
          entry.section.hidden = entry.group.available
            ? !entry.group.available()
            : false;
        }
      }
    };
    refresh();
    return Object.freeze({
      elements: Object.freeze(elements),
      buttons: Object.freeze(buttons),
      refresh,
      dispose() {
        if (disposed) {
          return;
        }
        disposed = true;
        for (const entry of entries) {
          entry.reset.removeEventListener("click", entry.onReset);
          for (const { node, marker } of entry.markers) {
            if (marker.isConnected) {
              marker.after(node);
            }
            marker.remove();
          }
          entry.section.remove();
        }
        entries.length = 0;
        host.classList.remove("guide-control-groups");
      },
    });
  }
  function mountColumns({
    table,
    definitions,
    getOrder,
    onSettings,
    getVisible,
    isActive = () => true,
    settingsActions = [],
  }) {
    const Columns = window.GuideSemanticColumns;
    const tools = element("div");
    const picker = element("details");
    const summary = element("summary", "表格设置");
    const popup = element("div");
    const list = element("div");
    const rows = new Map();
    const actionReleases = [];
    let disposed = false;
    let orderKey = "";
    let submitting = false;
    if (typeof onSettings !== "function") {
      throw new TypeError("Table presentation requires one settings operation");
    }
    if (
      !Array.isArray(settingsActions) ||
      settingsActions.some(
        (action) =>
          !action ||
          typeof action.id !== "string" ||
          !action.id ||
          typeof action.label !== "string" ||
          !action.label ||
          typeof action.getSettings !== "function",
      ) ||
      new Set(settingsActions.map((action) => action.id)).size !==
        settingsActions.length
    ) {
      throw new TypeError("Invalid table settings actions");
    }
    function perform(action) {
      if (disposed || !isActive()) {
        return false;
      }
      submitting = true;
      try {
        return action();
      } finally {
        submitting = false;
        refresh();
      }
    }
    tableModels.set(table, definitions);
    table.dataset.guideTableColumns = "";
    if (!table.id) {
      let identity;
      do {
        identity = "guide-table-" + ++nextTable;
      } while (document.getElementById(identity));
      table.id = identity;
    }
    tools.className = "guide-column-tools";
    picker.className = "guide-table-settings";
    summary.dataset.guideTableSettings = table.id;
    summary.setAttribute("aria-expanded", "false");
    popup.id = table.id + "-settings-panel";
    popup.className = "guide-table-settings-panel";
    popup.setAttribute("role", "group");
    popup.setAttribute("aria-label", "表格设置");
    summary.setAttribute("aria-controls", popup.id);
    list.className = "guide-table-settings-list";
    const actionButtons = settingsActions.map((action) => {
      const control = element("button", action.label);
      const apply = () => perform(() => onSettings(action.getSettings()));
      control.type = "button";
      control.dataset.guideTableAction = action.id;
      control.addEventListener("click", apply);
      actionReleases.push(() => control.removeEventListener("click", apply));
      return control;
    });
    const actionGroup = actionButtons.length ? element("div") : null;
    if (actionGroup) {
      actionGroup.className = "device-picker-actions";
      actionGroup.append(...actionButtons);
    }
    const reset = button("恢复默认列设置", () =>
      perform(() =>
        onSettings({
          order: Columns.normalizeOrder(definitions, null),
          visible: Columns.defaultVisible(definitions),
        }),
      ),
    );
    reset.dataset.guideColumnsReset = table.id;
    popup.append(list, ...(actionGroup ? [actionGroup] : []), reset);
    picker.append(summary, popup);
    tools.append(picker);
    const host = table.closest(".scroll") || table;
    if (!window.mountTablePresentationTools?.(table, tools)) {
      host.before(tools);
    }
    const pickerView = window.GuideDevicePicker.mount(picker, {
      onChange() {},
      onAction() {},
    });
    const byId = new Map(definitions.map((column) => [column.id, column]));
    function place() {
      if (!picker.open) {
        return;
      }
      const box = summary.getBoundingClientRect();
      const origin = picker.getBoundingClientRect();
      const width =
        document.documentElement.clientWidth || window.innerWidth || 360;
      const height =
        window.innerHeight || document.documentElement.clientHeight || 640;
      const panelWidth = Math.min(360, Math.max(160, width - 24));
      const left = Math.max(12, Math.min(box.left, width - panelWidth - 12));
      const below = height - box.bottom - 12;
      const above = box.top - 12;
      const up = below < 160 && above > below;
      popup.style.width = panelWidth + "px";
      popup.style.left = left - origin.left + "px";
      popup.style.top = up ? "auto" : "calc(100% + 4px)";
      popup.style.bottom = up ? "calc(100% + 4px)" : "auto";
      popup.style.maxHeight =
        Math.min(400, Math.max(80, up ? above : below)) + "px";
    }
    function redraw() {
      const order = Columns.normalizeOrder(definitions, getOrder());
      const key = JSON.stringify(order);
      const visible = new Set(
        getVisible ? getVisible() : definitions.map((column) => column.id),
      );
      if (key !== orderKey) {
        rows.clear();
        list.replaceChildren();
        for (const [index, id] of order.entries()) {
          const column = byId.get(id);
          const row = element("div");
          const label = element("label");
          const check = element("input");
          row.className = "guide-column-setting";
          row.dataset.guideColumnId = id;
          check.type = "checkbox";
          check.dataset.guideColumnVisible = id;
          check.disabled = !!column.fixed;
          check.addEventListener("change", () =>
            perform(() => {
              const selected = new Set(
                getVisible
                  ? getVisible()
                  : definitions.map((column) => column.id),
              );
              if (check.checked) {
                selected.add(id);
              } else {
                selected.delete(id);
              }
              onSettings({
                visible: definitions
                  .filter((value) => value.fixed || selected.has(value.id))
                  .map((value) => value.id),
              });
            }),
          );
          label.append(check, document.createTextNode(column.label));
          const move = (offset) => {
            if (disposed || !isActive()) {
              return;
            }
            const current = Columns.normalizeOrder(definitions, getOrder());
            const target = current[current.indexOf(id) + offset];
            if (!target) {
              return;
            }
            perform(() =>
              onSettings({
                order: Columns.moveOrder(definitions, current, id, target, {
                  after: offset > 0,
                }),
              }),
            );
            rows
              .get(id)
              ?.[offset < 0 ? "up" : "down"].focus({ preventScroll: true });
          };
          const upButton = button("上移", () => move(-1));
          const downButton = button("下移", () => move(1));
          for (const [control, action] of [
            [upButton, "up"],
            [downButton, "down"],
          ]) {
            control.dataset.guideColumnMove = action;
            control.dataset.guideColumnId = id;
            control.setAttribute(
              "aria-label",
              column.label + (action === "up" ? "上移" : "下移"),
            );
          }
          upButton.disabled =
            !!column.fixed ||
            index === 0 ||
            !!byId.get(order[index - 1])?.fixed;
          downButton.disabled = !!column.fixed || index === order.length - 1;
          row.append(label, upButton, downButton);
          list.append(row);
          rows.set(id, { check, up: upButton, down: downButton });
        }
        orderKey = key;
      }
      for (const [id, row] of rows) {
        row.check.checked = !!byId.get(id).fixed || visible.has(id);
      }
    }
    function tableActive() {
      return (
        !disposed &&
        isActive() &&
        table.isConnected !== false &&
        !table.closest("[hidden]") &&
        (!window.reportVisibility || window.reportVisibility.isVisible(table))
      );
    }
    function syncPresentation() {
      for (const cell of table.querySelectorAll("[data-column-id]")) {
        const definition = byId.get(cell.dataset.columnId);
        if (!definition) {
          continue;
        }
        const kind = definition.kind || "text";
        if (cell.dataset.guideCellKind !== kind) {
          cell.dataset.guideCellKind = kind;
        }
        if (definition.unit && cell.dataset.guideCellUnit !== definition.unit) {
          cell.dataset.guideCellUnit = definition.unit;
        }
        if (["TH", "TD"].includes(cell.tagName)) {
          const fixed = definition.fixed ? "1" : "0";
          if (cell.dataset.columnFixed !== fixed) {
            cell.dataset.columnFixed = fixed;
          }
        }
      }
    }
    function close() {
      pickerView.close();
      summary.setAttribute("aria-expanded", "false");
    }
    function refresh() {
      if (disposed || submitting) {
        return;
      }
      tools.hidden = !table.isConnected || !!table.closest("[hidden]");
      if (!tableActive()) {
        close();
        return;
      }
      syncPresentation();
      if (picker.open) {
        redraw();
        place();
      }
    }
    function open() {
      if (disposed || !isActive()) {
        return false;
      }
      redraw();
      picker.open = true;
      summary.setAttribute("aria-expanded", "true");
      place();
      return true;
    }
    const toggle = (event) => {
      event.preventDefault();
      if (disposed || !isActive()) {
        return;
      }
      if (picker.open) {
        close();
      } else {
        open();
      }
    };
    const syncExpanded = () =>
      summary.setAttribute("aria-expanded", String(picker.open));
    const resize = () => {
      close();
      refresh();
    };
    const releaseVisibility = window.reportVisibility?.register(
      () => {
        if (!isActive() || !window.reportVisibility.isVisible(table)) {
          close();
        }
      },
      90,
      () => !disposed,
    );
    summary.addEventListener("click", toggle);
    picker.addEventListener("toggle", syncExpanded);
    window.addEventListener("resize", resize);
    window.addEventListener("blur", close);
    refresh();
    return Object.freeze({
      refresh,
      open,
      isOpen: () => !disposed && picker.open,
      close,
      dispose() {
        if (disposed) {
          return;
        }
        close();
        disposed = true;
        releaseVisibility?.();
        pickerView.dispose();
        for (const release of actionReleases) {
          release();
        }
        actionReleases.length = 0;
        summary.removeEventListener("click", toggle);
        picker.removeEventListener("toggle", syncExpanded);
        window.removeEventListener("resize", resize);
        window.removeEventListener("blur", close);
        tableModels.delete(table);
        delete table.dataset.guideTableColumns;
        rows.clear();
        tools.remove();
      },
    });
  }
  window.GuidePcPresentation = Object.freeze({
    controlGroups,
    mountColumns,
    columns: (table) => tableModels.get(table) ?? [],
  });
})();
