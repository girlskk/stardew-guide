// Injected I/O owns one current key; unavailable storage keeps session choices.
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuideCatalogueStorage = api;
  }
})(typeof window === "undefined" ? globalThis : window, () => {
  "use strict";
  function create({ storage, profile, catalogue, state }) {
    if (
      !["vanilla", "modded"].includes(profile) ||
      !storage ||
      typeof storage.getItem !== "function" ||
      typeof storage.setItem !== "function" ||
      !state ||
      state.schemaVersion !== 1
    ) {
      throw new TypeError(
        "Explicit current catalogue storage dependencies required",
      );
    }
    const key = "stardew-guide-catalogue-v1:" + profile;
    let memory = state.defaults(catalogue);
    let unsaved = false;
    let readFailed = false;
    function read() {
      if (unsaved) {
        return state.normalize(catalogue, memory);
      }
      let raw;
      try {
        raw = storage.getItem(key);
        readFailed = false;
      } catch {
        readFailed = true;
        return state.normalize(catalogue, memory);
      }
      let input;
      try {
        input = JSON.parse(raw || "null");
      } catch {
        input = null;
      }
      memory = state.normalize(catalogue, input);
      return state.normalize(catalogue, memory);
    }
    function write(value) {
      memory = state.normalize(catalogue, value);
      try {
        storage.setItem(key, JSON.stringify(memory));
        unsaved = false;
        readFailed = false;
        return true;
      } catch {
        unsaved = true;
        return false;
      }
    }
    return Object.freeze({
      key,
      read,
      write,
      isUnsaved: () => unsaved,
      isReadFailed: () => readFailed,
    });
  }
  return Object.freeze({ create });
});
