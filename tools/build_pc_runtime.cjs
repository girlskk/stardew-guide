"use strict";

// 生成的运行时是显式生产输入，唯一源码位于 core。
const path = require("node:path");
const { buildSync } = require("esbuild");
const root = path.resolve(__dirname, "..");
const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== "--output")) {
  throw new Error("Usage: node tools/build_pc_runtime.cjs [--output file]");
}
const fishOutput = args[1]
  ? path.resolve(args[1])
  : path.join(root, ".build/pc/browser-runtime/fish-prices.js");
for (const [entry, globalName, outfile] of [
  ["web/core/domains/fish/prices.ts", "GuideFishPrices", fishOutput],
  [
    "web/core/domains/professions/catalogue.ts",
    "GuideProfessions",
    path.join(path.dirname(fishOutput), "professions.js"),
  ],
  ...[
    ["items/sale-price", "GuideItemSalePrice", "item-sale-price"],
    ["fish/sites", "FishingSiteModel", "fish-sites"],
    ["fish/pond", "FishPondModel", "fish-pond"],
    ["fish/smoking", "FishSmokingModel", "fish-smoking"],
    [
      "processing/route-costs",
      "ProcessingRouteCosts",
      "processing-route-costs",
    ],
    ["crops/processing-costs", "CropProcessingCosts", "processing-costs"],
    ["crops/season-calendar", "CropSeasonCalendar", "season-calendar"],
    ["crops/planting-model", "CropPlantingModel", "planting-model"],
  ].map(([source, globalName, filename]) => [
    `web/core/domains/${source}.mjs`,
    globalName,
    path.join(path.dirname(fishOutput), `${filename}.js`),
  ]),
]) {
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
}
