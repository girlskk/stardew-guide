// Independent current transport acceptance reader; no production codec import.
"use strict";
const zlib = require("node:zlib");
const { TextDecoder } = require("node:util");
const FORMAT = "stardew-cooking-data-gzip";

function strictJSON(text) {
  if (typeof text !== "string") {
    throw new Error("JSON text must be a string");
  }
  let at = 0;
  const fail = (message) => {
    throw new Error(message + " at " + at);
  };
  const space = () => {
    while (/[\x20\t\r\n]/.test(text[at] || "\0")) {
      at++;
    }
  };
  function string() {
    const start = at++;
    while (at < text.length) {
      const character = text[at++];
      if (character === '"') {
        return JSON.parse(text.slice(start, at));
      }
      if (character === "\\") {
        if (at >= text.length) {
          fail("Unterminated JSON escape");
        }
        at++;
      }
    }
    fail("Unterminated JSON string");
  }
  function value() {
    space();
    const character = text[at];
    if (character === "{") {
      at++;
      space();
      const keys = new Set();
      if (text[at] === "}") {
        at++;
        return;
      }
      while (true) {
        space();
        if (text[at] !== '"') {
          fail("Expected JSON object key");
        }
        const key = string();
        if (keys.has(key)) {
          fail("Duplicate JSON object key " + key);
        }
        keys.add(key);
        space();
        if (text[at++] !== ":") {
          fail("Expected JSON colon");
        }
        value();
        space();
        const close = text[at++];
        if (close === "}") {
          return;
        }
        if (close !== ",") {
          fail("Expected JSON object delimiter");
        }
      }
    }
    if (character === "[") {
      at++;
      space();
      if (text[at] === "]") {
        at++;
        return;
      }
      while (true) {
        value();
        space();
        const close = text[at++];
        if (close === "]") {
          return;
        }
        if (close !== ",") {
          fail("Expected JSON array delimiter");
        }
      }
    }
    if (character === '"') {
      string();
      return;
    }
    const token = text
      .slice(at)
      .match(
        /^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/,
      )?.[0];
    if (!token) {
      fail("Invalid JSON value");
    }
    at += token.length;
    if (/^-?\d/.test(token) && !Number.isFinite(Number(token))) {
      fail("Non-finite JSON number");
    }
  }
  value();
  space();
  if (at !== text.length) {
    fail("Trailing JSON data");
  }
  return JSON.parse(text);
}

function decodeCookingPayload(body) {
  const wrapper = strictJSON(body);
  if (
    !wrapper ||
    typeof wrapper !== "object" ||
    Array.isArray(wrapper) ||
    Object.keys(wrapper).sort().join("|") !== "bytes|data|format" ||
    wrapper.format !== FORMAT
  ) {
    throw new Error("Invalid current cooking transport fields/format");
  }
  if (!Number.isSafeInteger(wrapper.bytes) || wrapper.bytes <= 0) {
    throw new Error(
      "Cooking decoded byte count must be a positive safe integer",
    );
  }
  if (
    typeof wrapper.data !== "string" ||
    !wrapper.data ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
      wrapper.data,
    )
  ) {
    throw new Error("Cooking transport requires canonical standard Base64");
  }
  const packed = Buffer.from(wrapper.data, "base64");
  if (
    packed.toString("base64") !== wrapper.data ||
    packed[0] !== 31 ||
    packed[1] !== 139
  ) {
    throw new Error("Cooking transport requires canonical Base64 gzip bytes");
  }
  const decoded = zlib.gunzipSync(packed);
  if (decoded.length !== wrapper.bytes) {
    throw new Error("Cooking decoded UTF8 byte count mismatch");
  }
  const text = new TextDecoder("utf-8", {
    fatal: true,
    ignoreBOM: true,
  }).decode(decoded);
  const data = strictJSON(text);
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Cooking transport must contain a facts object");
  }
  return data;
}

function readCookingData(html) {
  const scripts = [
    ...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/g),
  ];
  const hosts = scripts.filter((match) =>
    /(?:^|\s)id=["']cooking-data["']/.test(match[1]),
  );
  if (hosts.length !== 1) {
    throw new Error("Missing or duplicate current cooking-data host");
  }
  if (!/(?:^|\s)type=["']application\/json["']/.test(hosts[0][1])) {
    throw new Error("Current cooking-data must use application/json");
  }
  return decodeCookingPayload(hosts[0][2]);
}
module.exports = { FORMAT, strictJSON, decodeCookingPayload, readCookingData };
