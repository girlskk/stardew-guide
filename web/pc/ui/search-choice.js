/* Search text is local UI state; only explicit choice/clear callbacks select IDs. */
(() => {
  "use strict";
  const node = (tag, text) => {
    const value = document.createElement(tag);
    if (text !== undefined) {
      value.textContent = text;
    }
    return value;
  };
  function appendLabel(parent, entry, query = "") {
    const label = node("strong");
    window.GuideSearchText.append(label, entry.label, query);
    parent.append(label);
    for (const [key, className] of [
      ["sourceLabel", "guide-choice-source"],
      ["description", "guide-choice-description"],
    ]) {
      if (entry[key]) {
        const value = node("span");
        window.GuideSearchText.append(value, entry[key], query);
        value.className = className;
        parent.append(value);
      }
    }
    if (entry.disambiguationId != null) {
      const value = node("span");
      window.GuideSearchText.append(
        value,
        "游戏编号：" + entry.disambiguationId,
        query,
      );
      value.className = "guide-choice-identity";
      parent.append(value);
    }
  }
  function create({
    host,
    input,
    popup,
    list,
    status,
    empty,
    isActive,
    onChoose,
    onOpen = () => {},
    renderLabel = appendLabel,
    optionAttribute = "data-guide-choice-id",
    retainSelectedLabel = false,
    onInputClear = () => {},
  }) {
    let sourceRecords = null;
    let entries = [];
    let matches = [];
    let optionNodes = [];
    let selectedId = "";
    let query = "";
    let active = -1;
    let opened = false;
    let ignoreFocus = false;
    let released = false;
    const releases = [];
    const selectedLabel = () =>
      entries.find((entry) => entry.id === selectedId)?.label || "";
    function listen(target, type, callback) {
      const handler = (event) => {
        if (!released && isActive()) {
          callback(event);
        }
      };
      target.addEventListener(type, handler);
      releases.push(() => target.removeEventListener(type, handler));
    }
    function close() {
      opened = false;
      active = -1;
      query = "";
      input.value = retainSelectedLabel ? selectedLabel() : "";
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
      popup.hidden = true;
      list.replaceChildren();
      matches = [];
      optionNodes = [];
    }
    function focus() {
      ignoreFocus = true;
      try {
        input.focus({ preventScroll: true });
      } finally {
        ignoreFocus = false;
      }
    }
    function choose(id) {
      if (
        released ||
        !isActive() ||
        !entries.some((entry) => entry.id === id)
      ) {
        return;
      }
      if (retainSelectedLabel) {
        selectedId = id;
      }
      close();
      onChoose(id);
      if (!released && isActive()) {
        focus();
      }
    }
    function render() {
      if (!opened || released) {
        return;
      }
      const text = query.trim().toLocaleLowerCase("zh-CN");
      matches = entries.filter((entry) => entry.searchText.includes(text));
      active = -1;
      input.removeAttribute("aria-activedescendant");
      optionNodes = matches.map((entry) => {
        const option = node("button");
        option.type = "button";
        option.className = "guide-choice-option";
        option.id = input.id + "-option-" + encodeURIComponent(entry.id);
        option.setAttribute(optionAttribute, entry.id);
        option.setAttribute("role", "option");
        option.setAttribute("aria-selected", String(entry.id === selectedId));
        option.tabIndex = -1;
        renderLabel(option, entry, query);
        return option;
      });
      list.replaceChildren(...optionNodes);
      empty.hidden = matches.length > 0;
      status.textContent =
        (text
          ? "匹配 " + matches.length + " / " + entries.length
          : "共 " + entries.length) + " 项";
      popup.hidden = false;
      input.setAttribute("aria-expanded", "true");
      list.scrollTop = 0;
    }
    function open(options = {}) {
      if (released || !isActive() || opened) {
        return;
      }
      onOpen(api);
      opened = true;
      query = options.query ?? "";
      render();
      if (
        retainSelectedLabel &&
        selectedId &&
        !Object.hasOwn(options, "query")
      ) {
        input.select?.();
      }
    }
    function highlight(index) {
      active = index;
      for (const [position, option] of optionNodes.entries()) {
        option.classList.toggle("guide-choice-active", position === active);
      }
      const option = optionNodes[active];
      if (option) {
        input.setAttribute("aria-activedescendant", option.id);
        option.scrollIntoView({ block: "nearest" });
      }
    }
    listen(input, "focus", () => {
      if (!ignoreFocus) {
        open();
      }
    });
    listen(input, "click", open);
    listen(input, "input", () => {
      const value = input.value;
      if (retainSelectedLabel && !value) {
        selectedId = "";
        onInputClear();
      }
      if (opened) {
        query = value;
        render();
      } else {
        open({ query: value });
      }
    });
    listen(input, "keydown", (event) => {
      if (event.isComposing) {
        return;
      }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        open();
        if (matches.length) {
          highlight(
            event.key === "ArrowDown"
              ? (active + 1) % matches.length
              : active < 0
                ? matches.length - 1
                : (active - 1 + matches.length) % matches.length,
          );
        }
      } else if (event.key === "Enter" && opened && active >= 0) {
        event.preventDefault();
        choose(matches[active].id);
      } else if (event.key === "Escape" && opened) {
        event.preventDefault();
        event.stopPropagation();
        close();
      } else if (event.key === "Tab") {
        close();
      }
    });
    listen(list, "click", (event) => {
      const option = event.target.closest("[" + optionAttribute + "]");
      if (option && list.contains(option)) {
        choose(option.getAttribute(optionAttribute));
      }
    });
    listen(document, "pointerdown", (event) => {
      if (opened && !host.contains(event.target)) {
        close();
      }
    });
    listen(host, "focusout", (event) => {
      if (
        opened &&
        event.relatedTarget &&
        !host.contains(event.relatedTarget)
      ) {
        close();
      }
    });
    listen(window, "blur", () => {
      if (opened) {
        close();
      }
    });
    const api = Object.freeze({
      update(records, id = "") {
        if (released) {
          return;
        }
        const changed = sourceRecords !== records || selectedId !== id;
        if (sourceRecords !== records) {
          sourceRecords = records;
          entries = records.map((entry) => ({
            ...entry,
            searchText: [
              entry.label,
              entry.sourceLabel,
              entry.description,
              entry.disambiguationId ?? "",
            ]
              .join("\n")
              .toLocaleLowerCase("zh-CN"),
          }));
        }
        selectedId = id;
        if (opened && changed) {
          render();
        } else if (!opened && retainSelectedLabel) {
          input.value = selectedLabel();
        }
      },
      close,
      focus,
      dispose() {
        if (released) {
          return;
        }
        close();
        released = true;
        while (releases.length) {
          releases.pop()();
        }
        sourceRecords = null;
        entries = [];
        selectedId = "";
      },
    });
    return api;
  }
  window.GuideSearchChoice = Object.freeze({ create, appendLabel });
})();
