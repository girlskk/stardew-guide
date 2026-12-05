// Real left/right slots retain result status and the actual table settings nodes.
(() => {
  const toolbars = new WeakMap();
  const toolbarFor = (anchor) => {
    const scroll =
      anchor.tagName === "TABLE" ? anchor.closest(".scroll") : anchor;
    if (!scroll) {
      return null;
    }
    let toolbar = toolbars.get(scroll);
    if (!toolbar) {
      toolbar = document.createElement("div");
      toolbar.className = "table-toolbar";
      const left = document.createElement("div");
      const right = document.createElement("div");
      left.className = "table-toolbar-left";
      right.className = "table-toolbar-right";
      toolbar.append(left, right);
      scroll.before(toolbar);
      toolbars.set(scroll, toolbar);
    }
    return toolbar;
  };
  window.mountTablePresentationTools = (anchor, tools) => {
    const toolbar = toolbarFor(anchor);
    const right = toolbar?.querySelector(".table-toolbar-right");
    if (right && tools.parentElement !== right) {
      right.append(tools);
    }
    return toolbar;
  };
  window.mountTableToolbar = (anchor, status = null) => {
    const toolbar = toolbarFor(anchor);
    if (!toolbar) {
      return null;
    }
    if (status) {
      const left = toolbar.querySelector(".table-toolbar-left");
      status.classList.add("table-toolbar-status");
      if (status.parentElement !== left) {
        left.append(status);
      }
    }
    return toolbar;
  };
})();
