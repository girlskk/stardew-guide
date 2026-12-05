(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.CombatStorage = api;
  }
})(typeof window === "undefined" ? globalThis : window, () => {
  "use strict";
  function create({ storage, data, state }) {
    if (!["vanilla", "modded"].includes(data.profile)) {
      throw new TypeError("Invalid combat environment");
    }
    const key = "stardew-guide-combat-v11:" + data.profile;
    let memory = state.defaults(data);
    let unsaved = false;
    let readFailed = false;
    return Object.freeze({
      key,
      read() {
        if (unsaved) {
          return state.normalize(data, memory);
        }
        let raw;
        try {
          raw = storage.getItem(key);
          readFailed = false;
        } catch {
          readFailed = true;
          return state.normalize(data, memory);
        }
        let value;
        try {
          value = JSON.parse(raw || "null");
        } catch {
          value = null;
        }
        memory = state.normalize(data, value);
        return state.normalize(data, memory);
      },
      write(value) {
        memory = state.normalize(data, value);
        try {
          storage.setItem(key, JSON.stringify(memory));
          unsaved = false;
          return true;
        } catch {
          unsaved = true;
          return false;
        }
      },
      isUnsaved: () => unsaved,
      isReadFailed: () => readFailed,
    });
  }
  return Object.freeze({ create });
});
