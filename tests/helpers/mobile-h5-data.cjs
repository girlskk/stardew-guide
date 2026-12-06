"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const {
  h5TemporaryDirectory,
  readH5BuildId: readReleaseId,
} = require("../../tools/mobile-output.mjs");

const root = path.resolve(__dirname, "../..");
const artifact = path.join(root, ".build/mobile/h5/current");
const validation = path.join(root, ".build/mobile/h5/validation");
const h5DataDirectory = "static/data";

function readH5BuildId(product = artifact) {
  return readReleaseId(product);
}

function h5DataPath(file = "") {
  return `${h5DataDirectory}/${file}`;
}

function h5DataRequest(file = "") {
  return "/" + h5DataPath(file);
}

function h5CheckTarget(temporaryId) {
  const product = temporaryId
    ? h5TemporaryDirectory(root, temporaryId)
    : artifact;
  const buildId = readH5BuildId(product);
  if (temporaryId) {
    assert.equal(buildId, temporaryId);
  }
  return {
    product,
    buildId,
    artifact: path
      .relative(root, path.join(product, "index.html"))
      .split(path.sep)
      .join("/"),
    validation: temporaryId ? path.join(validation, temporaryId) : validation,
  };
}

module.exports = {
  h5DataDirectory,
  h5DataPath,
  h5DataRequest,
  readH5BuildId,
  h5CheckTarget,
};
