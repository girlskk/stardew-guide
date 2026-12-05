"use strict";

const path = require("node:path");
const {
  readH5BuildId: readReleaseId,
} = require("../../tools/mobile-output.mjs");

const artifact = path.resolve(__dirname, "../../.build/mobile/h5/current");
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

module.exports = {
  h5DataDirectory,
  h5DataPath,
  h5DataRequest,
  readH5BuildId,
};
