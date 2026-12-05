/* Actual formal PC file/HTTP catalogue click and readiness timing. */
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");
const { listenHttp } = require("../helpers/listen-http.cjs");
const { resolveChromeExecutable } = require("../helpers/chrome-executable.cjs");

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .flatMap((arg, index, values) =>
      index % 2 === 0 ? [[arg, values[index + 1]]] : [],
    ),
);
const index = path.resolve(args["--candidate"] || "index.html");
const output = path.resolve(
  args["--output"] || ".build/pc/validation/pc-catalogue-startup.json",
);
const chrome = resolveChromeExecutable(args["--chrome"]);
const bytes = fs.readFileSync(index);
const html = bytes.toString("utf8");
const manifest = JSON.parse(
  html.match(
    /<script id="app-payload" type="application\/json">([^<]+)<\/script>/,
  )[1],
);
const packs = manifest.profiles.modded.contentPacks.map(({ id }) => id);
const viewport = { width: 1440, height: 900 };
const report = {
  runId: randomUUID(),
  startedAt: new Date().toISOString(),
  status: "running",
  artifact: {
    path: index,
    bytes: bytes.length,
    modifiedAt: fs.statSync(index).mtime.toISOString(),
  },
  viewport,
  selectedMods: packs,
  timings: [],
  checks: [],
  errors: [],
  method:
    "Windows headless Chrome, three interleaved fresh contexts per " +
    "protocol, one browser process. Target from real homepage button, " +
    "timestamp captured on actual click. Catalogue ready at visible table, " +
    "40 rows, and 3480 full-Mod native records. No product overlays or " +
    "external/network deployments.",
};
const server = http.createServer((request, response) => {
  if (request.url !== "/index.html") {
    return void response.writeHead(204).end();
  }
  response.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Length": bytes.length,
  });
  response.end(bytes);
});

async function observe(page, selectedMods) {
  await page.addInitScript((mods) => {
    if (window !== top) {
      return;
    }
    localStorage.setItem(
      "stardew-guide-environment-v3",
      JSON.stringify({ contentPacks: mods }),
    );
    const marks = (window.__startupMarks = {
      clickable: null,
      readyState: null,
      click: null,
    });
    const find = () => document.querySelector('[data-home-domain="catalogue"]');
    const scan = () => {
      const button = find();
      if (!button || button.disabled || !window.GuideCatalogueService) {
        return;
      }
      if (marks.clickable === null) {
        marks.clickable = performance.now();
      }
      if (marks.readyState === null && button.dataset.loadState === "ready") {
        marks.readyState = performance.now();
      }
    };
    new MutationObserver(scan).observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["disabled", "data-load-state"],
    });
    document.addEventListener("DOMContentLoaded", scan, { once: true });
    document.addEventListener(
      "click",
      (event) => {
        if (event.target.closest('[data-home-domain="catalogue"]')) {
          marks.click = performance.now();
        }
      },
      true,
    );
  }, selectedMods);
}

async function main() {
  const port = await listenHttp(server);
  const urls = {
    file: pathToFileURL(index).href,
    http: `http://127.0.0.1:${port}/index.html`,
  };
  let browser;
  try {
    browser = await chromium.launch({ executablePath: chrome, headless: true });
    report.chrome = browser.version();
    for (let repetition = 1; repetition <= 3; repetition++) {
      for (const [protocol, url] of Object.entries(urls)) {
        const context = await browser.newContext({
          viewport,
          locale: "zh-CN",
          timezoneId: "Asia/Shanghai",
        });
        try {
          const page = await context.newPage();
          await observe(page, packs);
          page.on("pageerror", (error) =>
            report.errors.push({
              protocol,
              repetition,
              message: error.message,
            }),
          );
          await page.goto(`${url}#/`, { waitUntil: "commit" });
          await page.waitForFunction(
            () => window.__startupMarks.clickable !== null,
          );
          await page.locator('[data-home-domain="catalogue"]').click();
          const ready = await page.waitForFunction(() => {
            const rows = document.querySelectorAll(
              "#catalogue-table tbody tr[data-catalogue-native-id]",
            );
            const catalogue =
              window.GuideCatalogueService?.current()?.catalogue;
            if (
              catalogue?.rows.length !== 3480 ||
              rows.length !== 40 ||
              !document
                .querySelector("#catalogue-table")
                ?.getBoundingClientRect().width
            ) {
              return false;
            }
            return {
              ...window.__startupMarks,
              result: performance.now(),
              rows: rows.length,
              total: catalogue.rows.length,
              frames: [...document.querySelectorAll("#app-content iframe")].map(
                (frame) => frame.dataset.guideFrameKind,
              ),
            };
          });
          const marks = await ready.jsonValue();
          assert(Number.isFinite(marks.click) && marks.result >= marks.click);
          if (!args["--baseline"]) {
            assert(
              marks.frames.length < 6,
              "Full-Mod catalogue is ready without all six providers",
            );
          }
          report.timings.push({
            protocol,
            repetition,
            ...marks,
            clickToResult: marks.result - marks.click,
          });
        } finally {
          await context.close();
        }
      }
    }
    if (!args["--baseline"]) {
      for (const [protocol, url] of Object.entries(urls)) {
        for (const [profile, mods, total] of [
          ["vanilla", [], 1540],
          ["modded", packs, 3480],
        ]) {
          const context = await browser.newContext({
            viewport,
            locale: "zh-CN",
            timezoneId: "Asia/Shanghai",
          });
          try {
            const page = await context.newPage();
            await observe(page, mods);
            page.on("pageerror", (error) =>
              report.errors.push({ protocol, profile, message: error.message }),
            );
            await page.goto(`${url}#/catalogue/all`);
            await page.waitForFunction((expected) => {
              const table = document.querySelector("#catalogue-table");
              return (
                table?.getBoundingClientRect().width &&
                table.querySelectorAll("tbody tr").length === 40 &&
                window.GuideCatalogueService?.current()?.catalogue.rows
                  .length === expected
              );
            }, total);
            assert.equal(await page.locator("#app-content iframe").count(), 0);
            report.checks.push({ protocol, profile, total, frames: 0 });
          } finally {
            await context.close();
          }
        }
      }
    }
    assert.deepEqual(report.errors, []);
    const median = (values) => [...values].sort((a, b) => a - b)[1];
    report.medians = Object.fromEntries(
      Object.keys(urls).map((protocol) => {
        const runs = report.timings.filter((row) => row.protocol === protocol);
        return [
          protocol,
          Object.fromEntries(
            ["clickable", "click", "result", "clickToResult"].map((key) => [
              key,
              median(runs.map((row) => row[key])),
            ]),
          ),
        ];
      }),
    );
    report.status = "passed";
  } catch (error) {
    report.status = "failed";
    report.failure = error.stack;
    process.exitCode = 1;
  } finally {
    await browser?.close();
    await new Promise((resolve) => server.close(resolve));
    report.completedAt = new Date().toISOString();
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, JSON.stringify(report, null, 2));
    console.log(
      JSON.stringify({
        status: report.status,
        medians: report.medians,
        failure: report.failure,
        output,
      }),
    );
  }
}
void main();
