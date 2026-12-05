// Bind explicit environment inputs to one renderer-declared page per module.
(() => {
  "use strict";
  const pageKinds = [
    "planting",
    "processing",
    "fish",
    "animals",
    "cooking",
    "combat",
  ];
  const scenes = ["vanilla", "modded"];
  const kinds = new Set([
    "literal",
    "script",
    "style",
    "data",
    "markup",
    "text",
  ]);
  const fixedKinds = new Set(["literal", "script", "style"]);
  const inputKinds = new Set(["data", "markup", "text"]);
  const validId = /^guide-piece-(0|[1-9][0-9]*)$/;
  const object = (value) =>
    value && typeof value === "object" && !Array.isArray(value);
  const sameKeys = (value, keys) =>
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key));
  const pieces = new Map();
  let payload;
  function manifest() {
    if (payload) {
      return payload;
    }
    const value = JSON.parse(
      document.getElementById("app-payload").textContent,
    );
    if (
      !sameKeys(value, ["pieces", "definitions", "profiles"]) ||
      !object(value.pieces) ||
      !sameKeys(value.definitions, pageKinds) ||
      !sameKeys(value.profiles, scenes)
    ) {
      throw new Error("Invalid current page manifest");
    }
    payload = Object.freeze(value);
    return payload;
  }
  function inputs(definition, record, descriptors) {
    if (
      !sameKeys(definition, ["parts", "inputs"]) ||
      !Array.isArray(definition.parts) ||
      !definition.parts.length ||
      !object(definition.inputs)
    ) {
      throw new Error("Invalid common page definition");
    }
    if (
      !sameKeys(record, ["values", "bytes"]) ||
      !sameKeys(record.values, Object.keys(definition.inputs)) ||
      !Number.isSafeInteger(record.bytes) ||
      record.bytes < 0
    ) {
      throw new Error("Invalid current page input binding");
    }
    for (const [slot, id] of Object.entries(record.values)) {
      const type = definition.inputs[slot];
      if (
        !inputKinds.has(type) ||
        typeof id !== "string" ||
        !Object.hasOwn(descriptors, id) ||
        descriptors[id]?.kind !== type
      ) {
        throw new Error("Invalid page input kind or reference: " + slot);
      }
    }
  }
  function piece(identity, metadata) {
    if (pieces.has(identity)) {
      return pieces.get(identity);
    }
    if (
      !validId.test(identity) ||
      !sameKeys(metadata, ["identity", "kind", "bytes"]) ||
      typeof metadata.identity !== "string" ||
      !metadata.identity ||
      !kinds.has(metadata.kind) ||
      !Number.isSafeInteger(metadata.bytes) ||
      metadata.bytes < 0
    ) {
      throw new Error("Invalid fragment descriptor: " + identity);
    }
    const nodes = document.querySelectorAll('template[id="' + identity + '"]');
    if (nodes.length !== 1) {
      throw new Error("Missing or duplicate fragment template: " + identity);
    }
    const node = nodes[0];
    if (!node.content || node.dataset.guidePiece !== metadata.kind) {
      throw new Error("Invalid fragment template kind: " + identity);
    }
    const carriers = [...node.content.children];
    if (
      carriers.length !== 1 ||
      carriers[0].tagName !== "NOSCRIPT" ||
      !carriers[0].hasAttribute("data-guide-source")
    ) {
      throw new Error("Invalid native fragment text carrier: " + identity);
    }
    const text = carriers[0].textContent;
    const start = "<!--guide-piece:" + identity + ":start-->";
    const end = "<!--guide-piece:" + identity + ":end-->";
    if (!text.startsWith("\n" + start) || !text.endsWith(end + "\n")) {
      throw new Error("Invalid fragment markers: " + identity);
    }
    const source = text.slice(start.length + 1, -end.length - 1);
    pieces.set(identity, source);
    return source;
  }
  window.readGuideManifest = manifest;
  window.readGuidePage = (kind, record) => {
    if (!pageKinds.includes(kind)) {
      throw new Error("Unknown common page kind");
    }
    const { definitions, pieces: descriptors } = manifest();
    const definition = definitions[kind];
    inputs(definition, record, descriptors);
    let bytes = 0;
    const source = definition.parts.map((part) => {
      let id;
      if (
        sameKeys(part, ["ref"]) &&
        typeof part.ref === "string" &&
        Object.hasOwn(descriptors, part.ref) &&
        fixedKinds.has(descriptors[part.ref]?.kind)
      ) {
        id = part.ref;
      } else if (
        sameKeys(part, ["input"]) &&
        typeof part.input === "string" &&
        Object.hasOwn(record.values, part.input)
      ) {
        id = record.values[part.input];
      } else {
        throw new Error("Invalid common page part or reference: " + kind);
      }
      const text = piece(id, descriptors[id]);
      bytes += descriptors[id].bytes;
      return text;
    });
    if (bytes !== record.bytes) {
      throw new Error("Page source byte count mismatch");
    }
    return source.join("");
  };
})();
