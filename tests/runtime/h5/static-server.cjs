"use strict";

const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

function createH5Server(product) {
  return http.createServer((request, response) => {
    const { pathname } = new URL(request.url, "http://localhost");
    let file;
    try {
      file = path.resolve(
        product,
        "." + decodeURIComponent(pathname === "/" ? "/index.html" : pathname),
      );
    } catch {
      response.writeHead(400).end();
      return;
    }
    if (
      !file.startsWith(product + path.sep) ||
      !fs.statSync(file, { throwIfNoEntry: false })?.isFile()
    ) {
      response.writeHead(pathname === "/favicon.ico" ? 204 : 404).end();
      return;
    }
    response.writeHead(200, {
      "Content-Type":
        contentTypes[path.extname(file)] || "application/octet-stream",
    });
    const body = fs.createReadStream(file);
    body.on("error", (error) => response.destroy(error));
    body.pipe(response);
  });
}

module.exports = { createH5Server };
