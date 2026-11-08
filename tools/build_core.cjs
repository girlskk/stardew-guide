"use strict";

// Generated runtime is an explicit production input. Its sole source stays in core.
const path = require("node:path");
const { buildSync } = require("esbuild");
const root = path.resolve(__dirname, "..");
const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== "--output")) {
  throw new Error("Usage: node tools/build_core.cjs [--output file]");
}
const fishOutput = args[1]
  ? path.resolve(args[1])
  : path.join(root, ".build/core/fish-prices.js");
for (const [entry, globalName, outfile] of [
  ["web/core/domains/fish/prices.ts", "GuideFishPrices", fishOutput],
  [
    "web/core/domains/professions/catalogue.ts",
    "GuideProfessions",
    path.join(path.dirname(fishOutput), "professions.js"),
  ],
])
  buildSync({
    absWorkingDir: root,
    entryPoints: [entry],
    outfile,
    bundle: true,
    format: "iife",
    globalName,
    platform: "browser",
    target: "es2022",
    legalComments: "none",
  });
