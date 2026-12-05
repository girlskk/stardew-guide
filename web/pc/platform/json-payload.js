/* Strict JSON transport. Callers supply their one current format explicitly. */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuideJsonPayload = api;
  }
})(typeof window === "undefined" ? globalThis : window, () => {
  "use strict";
  const fields = ["format", "bytes", "data"];
  async function decode(wrapper, expectedFormat) {
    if (
      typeof expectedFormat !== "string" ||
      !expectedFormat ||
      expectedFormat !== expectedFormat.trim()
    ) {
      throw new TypeError("Explicit JSON payload format required");
    }
    if (
      !wrapper ||
      typeof wrapper !== "object" ||
      Array.isArray(wrapper) ||
      Reflect.ownKeys(wrapper).length !== fields.length ||
      !fields.every((field) => Object.hasOwn(wrapper, field))
    ) {
      throw new TypeError("Invalid JSON payload fields");
    }
    if (wrapper.format !== expectedFormat) {
      throw new TypeError("Unsupported JSON payload format");
    }
    if (!Number.isSafeInteger(wrapper.bytes) || wrapper.bytes <= 0) {
      throw new TypeError("Invalid JSON payload byte count");
    }
    if (
      typeof wrapper.data !== "string" ||
      !wrapper.data.length ||
      wrapper.data.length % 4 !== 0 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(wrapper.data)
    ) {
      throw new TypeError("Invalid JSON payload Base64");
    }
    const binary = atob(wrapper.data);
    if (btoa(binary) !== wrapper.data) {
      throw new TypeError("Noncanonical JSON payload Base64");
    }
    if (typeof DecompressionStream !== "function") {
      throw new TypeError("JSON gzip decompression is unavailable");
    }
    const compressed = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++) {
      compressed[index] = binary.charCodeAt(index);
    }
    const reader = new Blob([compressed])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"))
      .getReader();
    const chunks = [];
    let length = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        length += value.byteLength;
        if (length > wrapper.bytes) {
          await reader.cancel();
          throw new TypeError("JSON payload byte count mismatch");
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    if (length !== wrapper.bytes) {
      throw new TypeError("JSON payload byte count mismatch");
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    // Preserve a BOM so JSON.parse rejects it instead of silently changing text.
    const text = new TextDecoder("utf-8", {
      fatal: true,
      ignoreBOM: true,
    }).decode(bytes);
    const data = JSON.parse(text);
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new TypeError("JSON payload must decode to an object");
    }
    return { data, text };
  }
  return Object.freeze({ decode });
});
