"use strict";

function readResultCount(body) {
  const result = body.match(/共\s+(\d+)\s*条结果/);
  return result ? { text: result[0], count: Number(result[1]) } : null;
}

module.exports = { readResultCount };
