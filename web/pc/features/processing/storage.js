(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.ProcessingStorage = api;
  }
})(typeof window === "undefined" ? globalThis : window, () => {
  "use strict";
  function create({ storage, data, state }) {
    const key = "stardew-guide-processing-v8:" + data.profile;
    let memory = state.defaults(data);
    let unsaved = false;
    let readFailed = false;
    function read() {
      // An unpersisted edit is authoritative for this session. A later activation
      // must not replace it with the older value that remains in storage.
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
    }
    function write(value) {
      memory = state.normalize(data, value);
      try {
        storage.setItem(key, JSON.stringify(memory));
        unsaved = false;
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
