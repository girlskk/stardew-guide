/* Shared multi-selection view: domains own stable IDs, selection, storage and rules. */
(() => {
  const mounted = new Map();
  function closeOutside(event) {
    const path = event.composedPath();
    for (const element of mounted.keys()) {
      if (!path.includes(element)) {
        element.open = false;
      }
    }
  }
  function create({
    items,
    actions = [
      { id: "all", label: "全选" },
      { id: "none", label: "清空" },
    ],
    className = "",
    optionClass = "",
    label = "设备",
    presentation = "device",
  }) {
    const filter = presentation === "filter";
    const field = presentation === "field";
    const element = document.createElement("details");
    element.className =
      "device-picker " +
      (filter
        ? "device-picker-filter "
        : field
          ? "machine-picker device-picker-field "
          : "machine-picker ") +
      className;
    const summary = document.createElement("summary");
    if (filter || field) {
      const title = document.createElement("span");
      const value = document.createElement("span");
      title.className = filter
        ? "device-picker-filter-label"
        : "device-picker-field-label";
      title.textContent = label;
      value.className = filter
        ? "device-picker-filter-value"
        : "device-picker-field-value";
      value.setAttribute("data-device-picker-value", "");
      value.textContent = "全部（可多选）";
      summary.append(title, value);
    } else {
      summary.textContent = label + "选择";
    }
    element.append(summary);
    const panel = document.createElement("div");
    panel.className = "device-picker-panel";
    const buttons = document.createElement("div");
    buttons.className = "device-picker-actions";
    for (const action of actions) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.devicePickerAction = action.id;
      button.textContent = action.label;
      buttons.append(button);
    }
    const options = document.createElement("div");
    options.className = "device-picker-options";
    for (const item of items) {
      const label = document.createElement("label");
      const input = document.createElement("input");
      const name = document.createElement("span");
      input.type = "checkbox";
      input.className = optionClass;
      input.value = item.id;
      input.setAttribute("data-device-picker-option", "");
      name.textContent = item.label;
      label.append(input, name);
      options.append(label);
    }
    panel.append(buttons, options);
    element.append(panel);
    return element;
  }
  function mount(
    element,
    {
      onChange,
      onAction,
      label = "设备",
      emptyLabel = "未选择（直接出售）",
      selectedUnit = "类",
    },
  ) {
    if (mounted.has(element)) {
      throw new Error("Device picker is already mounted");
    }
    const summary = element.querySelector("summary");
    const options = [
      ...element.querySelectorAll("[data-device-picker-option]"),
    ];
    if (!summary) {
      throw new Error("Device picker requires a summary");
    }
    const value = summary.querySelector("[data-device-picker-value]");
    const onKey = (event) => {
      if (event.key === "Escape" && element.open) {
        event.preventDefault();
        element.open = false;
        summary.focus();
      }
    };
    const change = (event) => {
      if (options.includes(event.target)) {
        onChange(event.target.value, event.target.checked);
      }
    };
    const action = (event) => {
      const button = event.target.closest("[data-device-picker-action]");
      if (button && element.contains(button)) {
        onAction(button.dataset.devicePickerAction);
      }
    };
    const api = {
      element,
      options,
      update(selectedIds) {
        const selected = new Set(selectedIds);
        let count = 0;
        for (const option of options) {
          option.checked = selected.has(option.value);
          if (option.checked) {
            count++;
          }
        }
        const text =
          count === 0
            ? emptyLabel
            : count === options.length
              ? "全部（可多选）"
              : "已选 " + count + " " + selectedUnit;
        if (value) {
          value.textContent = text;
        } else {
          summary.textContent = label + "：" + text;
        }
      },
      setVisible(visible) {
        element.hidden = !visible;
        if (!visible) {
          element.open = false;
        }
      },
      close() {
        element.open = false;
      },
      dispose() {
        if (!mounted.delete(element)) {
          return;
        }
        element.removeEventListener("keydown", onKey);
        element.removeEventListener("change", change);
        element.removeEventListener("click", action);
        if (mounted.size === 0) {
          document.removeEventListener("click", closeOutside);
        }
      },
    };
    if (mounted.size === 0) {
      document.addEventListener("click", closeOutside);
    }
    element.addEventListener("keydown", onKey);
    element.addEventListener("change", change);
    element.addEventListener("click", action);
    mounted.set(element, api);
    return api;
  }
  window.addEventListener("pagehide", (event) => {
    if (!event.persisted) {
      for (const api of [...mounted.values()]) {
        api.dispose();
      }
    }
  });
  window.GuideDevicePicker = Object.freeze({ create, mount });
})();
