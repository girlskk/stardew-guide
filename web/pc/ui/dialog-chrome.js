// Dialog frame presentation. Owners retain close/cancel/apply and history state.
(() => {
  "use strict";
  const frames = new WeakMap();
  function mount({ dialog, closeButton, label = "关闭详情" }) {
    if (
      !dialog ||
      dialog.tagName !== "DIALOG" ||
      closeButton?.tagName !== "BUTTON" ||
      !dialog.contains(closeButton)
    ) {
      throw new TypeError("Explicit dialog and owned close control required");
    }
    if (frames.has(dialog)) {
      return frames.get(dialog);
    }
    const form = closeButton.closest("form");
    const nativeClose = form?.getAttribute("method") === "dialog";
    const scroll = document.createElement("div");
    const symbol = document.createElement("span");
    const caption = document.createElement("span");
    scroll.className = "guide-dialog-scroll";
    scroll.dataset.guideDialogScroll = "";
    caption.className = "guide-dialog-close-caption";
    caption.textContent = closeButton.textContent.trim() || "关闭";
    symbol.className = "guide-dialog-close-symbol";
    symbol.textContent = "×";
    symbol.setAttribute("aria-hidden", "true");
    closeButton.type = "button";
    closeButton.classList.add("guide-dialog-close");
    closeButton.setAttribute(
      "aria-label",
      closeButton.getAttribute("aria-label") || label,
    );
    closeButton.replaceChildren(symbol, caption);
    dialog.classList.add("guide-dialog-frame");
    const children = [...dialog.childNodes];
    dialog.append(closeButton);
    for (const child of children) {
      if (child !== closeButton) {
        scroll.append(child);
      }
    }
    dialog.insertBefore(scroll, closeButton);
    if (form && !form.children.length) {
      form.remove();
    }
    const closeNative = () => dialog.close();
    if (nativeClose) {
      closeButton.addEventListener("click", closeNative);
    }
    const frame = Object.freeze({
      dialog,
      scroller: scroll,
      closeButton,
      dispose() {
        if (nativeClose) {
          closeButton.removeEventListener("click", closeNative);
        }
        frames.delete(dialog);
      },
    });
    frames.set(dialog, frame);
    return frame;
  }
  function declared(dialog) {
    const selector = dialog?.getAttribute("data-guide-dialog-close");
    if (!selector) {
      throw new TypeError("Dialog close control must be explicitly declared");
    }
    return mount({
      dialog,
      closeButton: dialog.querySelector(selector),
      label: dialog.getAttribute("data-guide-dialog-close-label") || "关闭详情",
    });
  }
  function scroller(dialog) {
    return (frames.get(dialog) || declared(dialog)).scroller;
  }
  function mountDeclared() {
    for (const dialog of document.querySelectorAll(
      "dialog[data-guide-dialog-close]",
    )) {
      declared(dialog);
    }
  }
  window.GuideDialogChrome = Object.freeze({ mount, scroller, mountDeclared });
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountDeclared, {
      once: true,
    });
  } else {
    mountDeclared();
  }
})();
