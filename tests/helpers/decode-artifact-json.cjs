/* Execute the current decoder carried by the actual handbook, using native Node streams. */
"use strict";
const assert = require("node:assert/strict");
const vm = require("node:vm");

function createArtifactJsonDecoder(rawPayload, hosts) {
  const identity = "resource:web/pc/platform/json-payload.js";
  const entries = Object.entries(rawPayload.pieces).filter(
    ([, value]) => value.identity === identity,
  );
  assert.equal(entries.length, 1, "One actual shared JSON decoder resource");
  const [resourceId, metadata] = entries[0];
  const matches = hosts.filter((host) => host.id === resourceId);
  assert.equal(matches.length, 1, "One actual shared JSON decoder host");
  const start = "\n<!--guide-piece:" + resourceId + ":start-->";
  const end = "<!--guide-piece:" + resourceId + ":end-->\n";
  const content = matches[0].content;
  assert(
    content.startsWith(start) && content.endsWith(end),
    "Complete decoder resource boundaries",
  );
  const source = content.slice(start.length, -end.length);
  assert.equal(Buffer.byteLength(source), metadata.bytes);
  assert.equal(
    typeof DecompressionStream,
    "function",
    "Actual Node native DecompressionStream is required",
  );
  const context = vm.createContext({
    DecompressionStream,
    Blob,
    TextDecoder,
    Uint8Array,
    atob,
    btoa,
  });
  context.window = context;
  vm.runInContext(source, context, {
    filename: "actual-artifact-shared-json-payload.js",
  });
  assert.equal(typeof context.GuideJsonPayload?.decode, "function");
  return async function decode(page, { kind, id, format }) {
    assert(
      rawPayload.definitions[kind].parts.some(
        (part) => part.ref === resourceId,
      ),
      kind + " consumes the actual shared decoder",
    );
    const blocks = [
      ...page.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/g),
    ].filter((match) =>
      new RegExp("(?:^|\\s)id=[\"']" + id + "[\"'](?:\\s|$)").test(match[1]),
    );
    assert.equal(blocks.length, 1, "One actual " + id + " carrier");
    assert(
      /(?:^|\s)type=["']application\/json["'](?:\s|$)/.test(blocks[0][1]),
      "Current JSON data host",
    );
    const body = blocks[0][2];
    const wrapper = JSON.parse(body);
    const decoded = await context.GuideJsonPayload.decode(wrapper, format);
    const data = JSON.parse(decoded.text);
    assert.equal(
      JSON.stringify(decoded.data),
      JSON.stringify(data),
      "Actual decoder returns its complete decoded JSON",
    );
    assert(data && typeof data === "object" && !Array.isArray(data));
    return {
      data,
      text: decoded.text,
      format,
      carrierBytes: Buffer.byteLength(body),
      decodedBytes: Buffer.byteLength(decoded.text),
      resourceId,
    };
  };
}

module.exports = { createArtifactJsonDecoder };
