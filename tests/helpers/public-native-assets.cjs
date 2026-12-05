"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
// Independent artifact checks read the declared native identity directly.
// File naming, date, process environment and a selected capture are not keys.
function readNativeAsset(
  assetId,
  { content = false, sourceRoot = path.resolve(__dirname, "../..") } = {},
) {
  const root = path.join(sourceRoot, "data_sources/assets");
  const manifest = JSON.parse(
    fs.readFileSync(path.join(root, "manifest.json"), "utf8"),
  );
  assert.equal(manifest.sourceId, "public-data");
  assert.equal(typeof content, "boolean");
  const entry = manifest.assets[assetId];
  const relative = entry?.[content ? "content" : "game"];
  assert(
    relative && Object.hasOwn(manifest.files, relative),
    "Declared native asset " + assetId,
  );
  const file = path.resolve(root, relative);
  assert(
    file.startsWith(root + path.sep),
    "Public asset remains inside its declared source root",
  );
  return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
}
function readSourceEntry(
  entry,
  { sourceRoot = path.resolve(__dirname, "../..") } = {},
) {
  if (entry.assetRef) {
    return readNativeAsset(entry.assetRef.id, {
      content: entry.assetRef.origin === "content",
      sourceRoot,
    });
  }
  const root = path.join(sourceRoot, "data_sources");
  const file = path.resolve(root, entry.path);
  assert(
    file.startsWith(root + path.sep),
    "Public evidence stays inside its explicit root",
  );
  return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
}
module.exports = { readNativeAsset, readSourceEntry };
