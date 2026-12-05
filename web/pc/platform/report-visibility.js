// Shared by bundled reports. Controllers keep state while hidden and do DOM work on demand.
(() => {
  const callbacks = [];
  let refreshing = false;
  let again = false;
  function prune() {
    for (let i = callbacks.length - 1; i >= 0; i--) {
      if (callbacks[i].alive && !callbacks[i].alive()) {
        callbacks.splice(i, 1);
      }
    }
  }
  function isVisible(element) {
    if (!element || window.frameElement?.hidden) {
      return false;
    }
    let child = element;
    for (let node = element; node; child = node, node = node.parentElement) {
      if (node.hidden || node.hasAttribute?.("hidden")) {
        return false;
      }
      if (node.tagName === "MAIN" && !node.classList.contains("app-ready")) {
        return false;
      }
      if (node.tagName === "DIALOG" && !node.open) {
        return false;
      }
      if (
        node.tagName === "DETAILS" &&
        !node.open &&
        !node.hasAttribute("open") &&
        child.tagName !== "SUMMARY"
      ) {
        return false;
      }
    }
    return !!element.closest("html");
  }
  function refresh() {
    if (refreshing) {
      again = true;
      return;
    }
    refreshing = true;
    try {
      do {
        again = false;
        prune();
        for (const { callback } of [...callbacks]) {
          callback();
        }
      } while (again);
    } finally {
      refreshing = false;
    }
  }
  window.reportVisibility = {
    isVisible,
    refresh,
    register(callback, priority = 0, alive = null) {
      prune();
      const entry = { callback, priority, alive };
      callbacks.push(entry);
      callbacks.sort((a, b) => a.priority - b.priority);
      return () => {
        const index = callbacks.indexOf(entry);
        if (index >= 0) {
          callbacks.splice(index, 1);
        }
      };
    },
  };
  // Picker menus and explanatory text do not reveal a report table. Avoid
  // broadcasting a full lifecycle pass just because those details were opened.
  document.addEventListener(
    "toggle",
    (event) => {
      if (event.target?.querySelector?.("table")) {
        refresh();
      }
    },
    true,
  );
})();
