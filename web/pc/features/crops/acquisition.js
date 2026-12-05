// Share one source per planting definition; only open its details on demand.
(() => {
  let data;
  let dialog;
  let heading;
  let summary;
  let body;
  let opener;
  let disposed = false;
  let contexts = new WeakMap();
  const node = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text !== undefined) {
      n.textContent = text;
    }
    if (cls) {
      n.className = cls;
    }
    return n;
  };
  const readData = () => {
    if (disposed) {
      throw new Error("Plant acquisition facts disposed");
    }
    return (data ??= window.GuideEffectiveInput.validate(window.GuideCropInput)
      .facts.acquisitions);
  };
  const readEntry = (seed) => readData()[seed];
  const createCell = (
    seed,
    entry = readEntry(seed),
    extraNotes = [],
    searchQuery = "",
  ) => {
    if (disposed) {
      throw new Error("Plant acquisition facts disposed");
    }
    if (!entry) {
      throw new Error("Missing verified planting source: " + seed);
    }
    const host = node("div", undefined, "plant-acquisition-cell");
    const button = node("button", undefined, "plant-acquisition-link");
    window.GuideSearchText.append(button, entry.summary, searchQuery);
    button.type = "button";
    button.dataset.seed = seed;
    button.title = "查看完整获取条件和种植说明";
    host.append(button);
    const notes = [...new Set(extraNotes.filter(Boolean))];
    if (notes.length || searchQuery) {
      contexts.set(button, { seed, notes, searchQuery });
    }
    return host;
  };
  const dispose = () => {
    if (disposed) {
      return;
    }
    disposed = true;
    document.removeEventListener("click", onClick);
    dialog?.close();
    dialog?.remove();
    data = dialog = opener = contexts = null;
  };
  window.GuidePlantAcquisition = Object.freeze({
    readData,
    readEntry,
    createCell,
    dispose,
    open,
  });
  function open(seed, trigger = null) {
    if (disposed || !window.GuidePage?.isActive()) {
      return false;
    }
    const entry = readEntry(seed);
    if (!entry) {
      return false;
    }
    if (!dialog) {
      dialog = node("dialog");
      dialog.id = "plant-acquisition-dialog";
      dialog.setAttribute("aria-labelledby", "plant-acquisition-heading");
      heading = node("h2");
      heading.id = "plant-acquisition-heading";
      summary = node("p", undefined, "plant-acquisition-summary");
      body = node("div");
      const close = node("button", "关闭");
      close.type = "button";
      close.addEventListener("click", () => dialog?.close());
      dialog.addEventListener("close", () => {
        if (!disposed && window.GuidePage?.isActive() && opener?.isConnected) {
          opener.focus();
        }
      });
      dialog.append(heading, summary, body, close);
      document.body.append(dialog);
      window.GuideDialogChrome.mount({
        dialog,
        closeButton: close,
        label: "关闭种植获取说明",
      });
    }
    const contextual = contexts.get(trigger);
    const query = contextual?.seed === seed ? contextual.searchQuery || "" : "";
    opener = trigger;
    dialog.dataset.plantingId = seed;
    heading.textContent = entry.name + "：获取与种植";
    window.GuideSearchText.set(summary, entry.summary, query);
    body.replaceChildren();
    const seen = new Set([entry.summary]);
    const appendNotes = (notes) => {
      for (const text of window.GuideSearchText.prioritize(
        notes,
        query,
        (text) => text,
      )) {
        if (text && !seen.has(text)) {
          seen.add(text);
          const p = node("p");
          window.GuideSearchText.append(p, text, query);
          body.append(p);
        }
      }
    };
    appendNotes(entry.notes);
    const planting = new Set(entry.plantingNotes.filter(Boolean));
    appendNotes(entry.inlineNotes.filter((text) => !planting.has(text)));
    if (entry.plantingNotes.some((text) => text && !seen.has(text))) {
      body.append(node("h3", "种植与收获"));
      appendNotes(entry.plantingNotes);
    }
    if (contextual?.seed === seed) {
      appendNotes(contextual.notes);
    }
    if (!dialog.open) {
      dialog.showModal();
    }
    return true;
  }
  const onClick = (event) => {
    const button = event.target.closest(".plant-acquisition-link");
    if (button) {
      open(button.dataset.seed, button);
    }
  };
  document.addEventListener("click", onClick);
})();
