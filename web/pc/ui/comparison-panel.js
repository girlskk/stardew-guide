/* Present an explicit comparison snapshot; selections and rules stay in domains. */
(() => {
  "use strict";
  const node = (tag, text) => {
    const element = document.createElement(tag);
    if (text !== undefined) {
      element.textContent = text;
    }
    return element;
  };
  function create({
    before,
    id,
    title,
    unit,
    idleText,
    activeText,
    isActive,
    onAction,
  }) {
    if (
      !before?.parentNode ||
      typeof id !== "string" ||
      !/^\w[\w-]*$/.test(id) ||
      [title, unit, idleText, activeText].some(
        (value) => typeof value !== "string",
      ) ||
      typeof isActive !== "function" ||
      typeof onAction !== "function"
    ) {
      throw new TypeError(
        "Comparison presentation requires an anchor, explicit labels and lifecycle/action callbacks",
      );
    }
    let elements = null;
    let rowsKey = null;
    let disposed = false;
    function unmount() {
      if (!elements) {
        return;
      }
      elements.root.removeEventListener("click", clicked);
      elements.root.removeEventListener("change", changed);
      elements.root.remove();
      elements = null;
      rowsKey = null;
    }
    function enabled() {
      return (
        !disposed &&
        elements &&
        !elements.root.closest("[hidden]") &&
        elements.root.isConnected &&
        isActive()
      );
    }
    function clicked(event) {
      if (!enabled()) {
        return;
      }
      const control = event.target.closest("[data-guide-comparison-action]");
      if (!control || !elements.root.contains(control) || control.disabled) {
        return;
      }
      const action = control.dataset.guideComparisonAction;
      if (action === "remove") {
        onAction({ action, id: control.dataset.guideComparisonId });
      } else if (["start", "stop", "clear"].includes(action)) {
        onAction({ action });
      }
    }
    function changed(event) {
      if (enabled() && event.target === elements.highlight) {
        onAction({ action: "highlight", enabled: elements.highlight.checked });
      }
    }
    function mount() {
      if (document.getElementById(id)) {
        throw new Error("Comparison panel ID is already mounted: " + id);
      }
      const root = node("div");
      const heading = node("div");
      const name = node("h3", title);
      const count = node("span");
      const status = node("p");
      const items = node("div");
      const actions = node("div");
      const differences = node("label");
      const highlight = node("input");
      root.id = id;
      root.className = "guide-comparison-panel";
      root.setAttribute("role", "region");
      root.setAttribute("aria-labelledby", id + "-heading");
      heading.className = "guide-comparison-heading";
      name.id = id + "-heading";
      count.id = id + "-count";
      heading.append(name, count);
      status.id = id + "-status";
      status.className = "guide-comparison-status";
      status.setAttribute("role", "status");
      status.tabIndex = -1;
      items.id = id + "-items";
      items.className = "guide-comparison-items";
      actions.className = "guide-comparison-actions";
      differences.id = id + "-differences";
      differences.className = "guide-comparison-differences";
      highlight.id = id + "-highlight";
      highlight.type = "checkbox";
      highlight.dataset.guideComparisonAction = "highlight";
      differences.append(highlight, document.createTextNode("突出不同属性"));
      actions.append(differences);
      const buttons = {};
      for (const [action, label] of [
        ["start", "对比"],
        ["stop", "返回全部"],
        ["clear", "清空候选"],
      ]) {
        const button = node("button", label);
        button.type = "button";
        button.id = id + "-" + action;
        button.dataset.guideComparisonAction = action;
        buttons[action] = button;
        actions.append(button);
      }
      root.append(heading, status, items, actions);
      elements = {
        root,
        count,
        status,
        items,
        differences,
        highlight,
        ...buttons,
      };
      root.addEventListener("click", clicked);
      root.addEventListener("change", changed);
      before.before(root);
    }
    function render({
      rows,
      active,
      highlightDifferences,
      limit,
      canStart,
      notice,
      visible,
    }) {
      if (disposed) {
        return false;
      }
      if (
        !Array.isArray(rows) ||
        rows.some(
          (row) =>
            !row ||
            typeof row.id !== "string" ||
            !row.id ||
            typeof row.label !== "string" ||
            (row.icon != null && typeof row.icon !== "string"),
        ) ||
        new Set(rows.map((row) => row.id)).size !== rows.length ||
        [active, highlightDifferences, canStart, visible].some(
          (value) => typeof value !== "boolean",
        ) ||
        !Number.isSafeInteger(limit) ||
        limit < 1 ||
        typeof notice !== "string"
      ) {
        throw new TypeError(
          "Comparison panel requires an explicit presentation snapshot",
        );
      }
      if (!rows.length) {
        unmount();
        return false;
      }
      if (!elements && !visible) {
        return false;
      }
      if (!elements) {
        mount();
      }
      elements.root.hidden = !visible;
      elements.count.textContent =
        rows.length + " / " + limit + (unit ? " " + unit : "");
      elements.status.textContent = notice || (active ? activeText : idleText);
      elements.start.hidden = active;
      elements.start.disabled = !canStart;
      elements.stop.hidden = !active;
      elements.clear.disabled = false;
      elements.differences.hidden = !active;
      elements.highlight.checked = highlightDifferences;
      const key = JSON.stringify(
        rows.map((row) => [row.id, row.label, row.icon || null]),
      );
      if (key !== rowsKey) {
        elements.items.replaceChildren(
          ...rows.map((row) => {
            const chip = node("div");
            const label = node("span", row.label);
            const remove = node("button", "×");
            chip.className = "guide-comparison-item";
            chip.dataset.guideComparisonItem = row.id;
            if (row.icon) {
              const icon = node("img");
              icon.src = row.icon;
              icon.alt = "";
              icon.width = icon.height = 24;
              icon.className = "guide-comparison-icon";
              chip.append(icon);
            }
            remove.type = "button";
            remove.dataset.guideComparisonAction = "remove";
            remove.dataset.guideComparisonId = row.id;
            remove.setAttribute("aria-label", "移出对比：" + row.label);
            chip.append(label, remove);
            return chip;
          }),
        );
        rowsKey = key;
      }
      return visible;
    }
    function focus() {
      if (!enabled()) {
        return false;
      }
      const control = [
        elements.stop,
        elements.start,
        elements.clear,
        elements.status,
      ].find((control) => !control.disabled && !control.closest("[hidden]"));
      if (!control) {
        return false;
      }
      control.focus({ preventScroll: true });
      return true;
    }
    return Object.freeze({
      render,
      focus,
      dispose() {
        if (disposed) {
          return;
        }
        unmount();
        disposed = true;
      },
    });
  }
  window.GuideComparisonPanel = Object.freeze({ create });
})();
