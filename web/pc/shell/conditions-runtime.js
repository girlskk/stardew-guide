(() => {
  "use strict";
  const C = window.GuideConditions;
  const config = window.GUIDE_CONDITION_CONTEXT || {
    mode: "shell",
    profile: "vanilla",
  };
  const embedded = config.mode === "embedded";
  const readOnly = config.readOnly === true;
  const listeners = new Set();
  const storageKey = "stardew-guide-conditions-v1";
  let selection = C.defaults();
  let received = false;
  let unsaved = false;
  let contextPacks = config.profile === "modded" ? ["SVE", "RSV"] : [];
  if (!embedded && !readOnly) {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
      if (saved?.schemaVersion === C.schemaVersion) {
        selection = C.normalize(saved);
      }
    } catch {}
  }
  const current = () =>
    embedded ? C.normalize(selection) : C.effective(selection, contextPacks);
  const notify = () => {
    const snapshot = current();
    for (const callback of [...listeners]) {
      callback(snapshot);
    }
  };
  function persist() {
    if (readOnly) {
      return;
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify(selection));
      unsaved = false;
    } catch {
      unsaved = true;
    }
  }
  function update(value) {
    if (embedded || readOnly) {
      return false;
    }
    const next = C.normalize(value);
    next.revision = selection.revision + 1;
    selection = next;
    persist();
    notify();
    return true;
  }
  function setContext(packs) {
    if (embedded || readOnly) {
      return;
    }
    const next = Array.isArray(packs) ? [...packs] : [];
    if (JSON.stringify(next) === JSON.stringify(contextPacks)) {
      return;
    }
    contextPacks = next;
    selection.revision++;
    persist();
    notify();
  }
  function receive(value, revision) {
    if (
      !value ||
      value.schemaVersion !== C.schemaVersion ||
      !Number.isSafeInteger(revision) ||
      revision < 0 ||
      value.revision !== revision
    ) {
      return false;
    }
    if (received && revision <= selection.revision) {
      return false;
    }
    selection = C.normalize(value);
    received = true;
    notify();
    return true;
  }
  if (embedded) {
    window.addEventListener("message", (event) => {
      const packet = event.data;
      if (
        event.source !== window.parent ||
        packet?.type !== "stardew-conditions" ||
        packet.schemaVersion !== C.schemaVersion
      ) {
        return;
      }
      receive(packet.conditions, packet.revision);
    });
  }
  function onChange(callback) {
    listeners.add(callback);
    return () => listeners.delete(callback);
  }
  window.GuideConditionRuntime = {
    current,
    selection: () => C.normalize(selection),
    update,
    setContext,
    onChange,
    isUnsaved: () => unsaved,
    storageKey,
    embedded,
    readOnly,
  };
  if (!embedded && !readOnly) {
    window.addEventListener("pageshow", (event) => {
      if (!event.persisted) {
        return;
      }
      // Another report can save current-version choices while this owner is frozen.
      // Resume with those choices and a new revision so cached children refresh too.
      try {
        const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
        if (saved?.schemaVersion !== C.schemaVersion) {
          return;
        }
        const next = C.normalize(saved);
        next.revision = Math.max(selection.revision, next.revision) + 1;
        selection = next;
        persist();
        notify();
      } catch {}
    });
  }
})();
