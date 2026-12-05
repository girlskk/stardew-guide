// Independent raw-source reader for common pages and explicit environment inputs.
const fs = require("node:fs");
const SCENARIOS = ["vanilla", "modded"];
const KINDS = [
  "planting",
  "processing",
  "fish",
  "animals",
  "cooking",
  "combat",
];
const PIECE_KINDS = ["literal", "script", "style", "data", "markup", "text"];
const FIXED_KINDS = ["literal", "script", "style"];
const INPUT_KINDS = ["data", "markup", "text"];
const validId = /^guide-piece-(0|[1-9][0-9]*)$/;
const sameKeys = (value, keys) =>
  value &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.keys(value).sort().join("|") === [...keys].sort().join("|");
const object = (value) =>
  value && typeof value === "object" && !Array.isArray(value);
function extractTemplateHosts(source) {
  const pattern =
    /<template\b([^>]*)><noscript data-guide-source>(\n<!--guide-piece:(guide-piece-(?:0|[1-9][0-9]*)):start-->[\s\S]*?<!--guide-piece:\3:end-->\n)<\/noscript><\/template>/g;
  return [...source.matchAll(pattern)].map((match) => {
    const id = match[1].match(/\bid="([^"]+)"/)?.[1];
    const kind = match[1].match(/\bdata-guide-piece="([^"]+)"/)?.[1];
    if (
      !id ||
      id !== match[3] ||
      !validId.test(id) ||
      !PIECE_KINDS.includes(kind)
    ) {
      throw new Error("Invalid fragment template identity/kind");
    }
    return {
      id,
      kind,
      content: match[2],
      markup: match[0],
      attributes: match[1],
      emptyMarkup: "<template" + match[1] + "></template>",
    };
  });
}
function decodePayload(payload, source) {
  if (!sameKeys(payload, ["pieces", "definitions", "profiles"])) {
    throw new Error("Invalid current handbook payload fields");
  }
  if (typeof source !== "string") {
    throw new Error("Literal fragment carriers are required");
  }
  if (
    !sameKeys(payload.profiles, SCENARIOS) ||
    !sameKeys(payload.definitions, KINDS) ||
    !object(payload.pieces)
  ) {
    throw new Error("Invalid current handbook catalogues");
  }
  const hosts = extractTemplateHosts(source);
  const hostMap = new Map();
  const contents = new Map();
  const used = new Set();
  for (const host of hosts) {
    if (hostMap.has(host.id)) {
      throw new Error("Duplicate fragment template " + host.id);
    }
    hostMap.set(host.id, host);
  }
  if (
    !Object.keys(payload.pieces).length ||
    !sameKeys(Object.fromEntries(hostMap), Object.keys(payload.pieces))
  ) {
    throw new Error("Missing or unexpected literal fragment hosts");
  }
  for (const [id, piece] of Object.entries(payload.pieces)) {
    if (
      !validId.test(id) ||
      !sameKeys(piece, ["identity", "kind", "bytes"]) ||
      typeof piece.identity !== "string" ||
      !piece.identity ||
      !PIECE_KINDS.includes(piece.kind) ||
      !Number.isSafeInteger(piece.bytes) ||
      piece.bytes < 0
    ) {
      throw new Error("Invalid fragment descriptor " + id);
    }
    const host = hostMap.get(id);
    const start = "<!--guide-piece:" + id + ":start-->";
    const end = "<!--guide-piece:" + id + ":end-->";
    if (
      host.kind !== piece.kind ||
      host.content.split(start).length !== 2 ||
      host.content.split(end).length !== 2 ||
      !host.content.startsWith("\n" + start) ||
      !host.content.endsWith(end + "\n")
    ) {
      throw new Error("Invalid fragment host metadata/markers " + id);
    }
    const text = host.content.slice(start.length + 1, -end.length - 1);
    if (Buffer.byteLength(text) !== piece.bytes) {
      throw new Error("Fragment source byte count mismatch " + id);
    }
    contents.set(id, text);
  }
  for (const [kind, definition] of Object.entries(payload.definitions)) {
    if (
      !sameKeys(definition, ["parts", "inputs"]) ||
      !Array.isArray(definition.parts) ||
      !definition.parts.length ||
      !object(definition.inputs)
    ) {
      throw new Error("Invalid current common page definition " + kind);
    }
    const declarations = Object.keys(definition.inputs);
    const slots = new Set();
    for (const [slot, type] of Object.entries(definition.inputs)) {
      if (
        !slot ||
        slot !== slot.trim() ||
        /[\u0000-\u001f\u007f]/.test(slot) ||
        !INPUT_KINDS.includes(type)
      ) {
        throw new Error("Invalid input declaration " + kind + "/" + slot);
      }
    }
    for (const part of definition.parts) {
      if (sameKeys(part, ["ref"])) {
        if (
          typeof part.ref !== "string" ||
          !contents.has(part.ref) ||
          !FIXED_KINDS.includes(payload.pieces[part.ref].kind)
        ) {
          throw new Error("Invalid common page fixed reference " + kind);
        }
        used.add(part.ref);
      } else if (sameKeys(part, ["input"])) {
        if (
          typeof part.input !== "string" ||
          !Object.hasOwn(definition.inputs, part.input)
        ) {
          throw new Error("Unknown common page input " + kind);
        }
        slots.add(part.input);
      } else {
        throw new Error("Invalid common page part " + kind);
      }
    }
    if (slots.size !== declarations.length) {
      throw new Error("Unused common page input " + kind);
    }
  }
  const profiles = Object.fromEntries(
    SCENARIOS.map((scene) => {
      const profile = payload.profiles[scene];
      if (
        !object(profile) ||
        Object.hasOwn(profile, "pages") ||
        Object.hasOwn(profile, "assemblies") ||
        !sameKeys(profile.inputs, KINDS)
      ) {
        throw new Error("Invalid current environment inputs for " + scene);
      }
      const pages = Object.fromEntries(
        KINDS.map((kind) => {
          const definition = payload.definitions[kind];
          const record = profile.inputs[kind];
          if (
            !sameKeys(record, ["values", "bytes"]) ||
            !Number.isSafeInteger(record.bytes) ||
            record.bytes < 0 ||
            !sameKeys(record.values, Object.keys(definition.inputs))
          ) {
            throw new Error(
              "Invalid current page input bindings " + scene + "/" + kind,
            );
          }
          for (const [slot, id] of Object.entries(record.values)) {
            if (
              typeof id !== "string" ||
              !contents.has(id) ||
              payload.pieces[id].kind !== definition.inputs[slot]
            ) {
              throw new Error(
                "Invalid page input kind or reference " +
                  scene +
                  "/" +
                  kind +
                  "/" +
                  slot,
              );
            }
          }
          const text = definition.parts
            .map((part) => {
              const id = Object.hasOwn(part, "ref")
                ? part.ref
                : record.values[part.input];
              used.add(id);
              return contents.get(id);
            })
            .join("");
          if (Buffer.byteLength(text) !== record.bytes) {
            throw new Error(
              "Page source byte count mismatch " + scene + "/" + kind,
            );
          }
          return [kind, text];
        }),
      );
      const { inputs, ...metadata } = profile;
      return [scene, { ...metadata, pages }];
    }),
  );
  if (used.size !== contents.size) {
    throw new Error("Unused fragment source");
  }
  return profiles;
}
function parseHandbook(source) {
  const matches = [
    ...source.matchAll(
      /<script\b(?=[^>]*\bid=["']app-payload["'])(?=[^>]*\btype=["']application\/json["'])[^>]*>([\s\S]*?)<\/script>/g,
    ),
  ];
  if (matches.length !== 1) {
    throw new Error("Missing or duplicate handbook app-payload");
  }
  const rawPayload = JSON.parse(matches[0][1]);
  return { rawPayload, profiles: decodePayload(rawPayload, source) };
}
function readHandbook(filename) {
  const source = fs.readFileSync(filename, "utf8");
  return { source, ...parseHandbook(source) };
}
module.exports = {
  decodePayload,
  parseHandbook,
  readHandbook,
  extractTemplateHosts,
};
