/* Actual current artifact: smoking category, single material choice and pond acquisition. */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const { press } = require("../helpers/table-settings.cjs");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  assert(process.argv[i]?.startsWith("--") && process.argv[i + 1]);
  const key = process.argv[i].slice(2);
  assert(!Object.hasOwn(args, key));
  args[key] = process.argv[i + 1];
}
const legal = [
  "candidate",
  "build-root",
  "output",
  "temp",
  "visual-output",
  "playwright",
  "chrome",
  "protocols",
  "profiles",
  "presentations",
  "cases",
];
for (const key of Object.keys(args)) {
  assert(legal.includes(key));
}
for (const key of legal.slice(0, 7)) {
  assert(args[key]);
}
const candidate = path.resolve(args.candidate);
const build = path.resolve(args["build-root"]);
const bytes = fs.readFileSync(candidate);
const book = readHandbook(candidate);
const packs = book.profiles.modded.contentPacks.map((pack) => pack.id);
const output = path.resolve(args.output);
const temporary = path.resolve(args.temp);
const visual = path.resolve(args["visual-output"]);
const { chromium } = require(path.resolve(args.playwright));
for (const dir of [temporary, visual, path.dirname(output)]) {
  fs.mkdirSync(dir, {
    recursive: true,
  });
}
const selection = {
  protocols: (args.protocols || "file,http").split(","),
  profiles: (args.profiles || "vanilla,modded").split(","),
  presentations: (args.presentations || "pc").split(","),
  cases: args.cases ? args.cases.split(",") : null,
};
for (const [key, values] of Object.entries({
  protocols: ["file", "http"],
  profiles: ["vanilla", "modded"],
  presentations: ["pc"],
})) {
  assert(
    selection[key].length &&
      new Set(selection[key]).size === selection[key].length &&
      selection[key].every((value) => values.includes(value)),
  );
}
const truth = Object.fromEntries(
  selection.profiles.map((profile) => [
    profile,
    {
      fish: JSON.parse(
        fs.readFileSync(
          path.join(build, profile, "work/fish-prices.json"),
          "utf8",
        ),
      ),
      ponds: JSON.parse(
        fs.readFileSync(
          path.join(build, profile, "work/fish-ponds.json"),
          "utf8",
        ),
      ),
    },
  ]),
);
const report = {
  schemaVersion: 1,
  batch: "fish-query-details",
  startedAt: new Date().toISOString(),
  candidate,
  bytes: bytes.length,
  buildRoot: build,
  selection,
  scope:
    "Actual same-batch full artifact, native fish/reward/habitat IDs. " +
    "Windows Chrome desktop, file/HTTP and vanilla/Mod, without source overlays.",
  checks: [],
  errors: [],
  visuals: [],
};
const save = () =>
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
const attr = (key, value) => "[" + key + "=" + JSON.stringify(value) + "]";
const same = (a, b) => assert.deepEqual([...a].sort(), [...b].sort());
async function paint(f) {
  await f.page().bringToFront();
  await f.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const deadline = setTimeout(
          () =>
            reject(
              Error(
                "Visible fish frame did not produce two animation frames within 5 seconds",
              ),
            ),
          5000,
        );
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            clearTimeout(deadline);
            resolve();
          }),
        );
      }),
  );
}
async function route(page, view) {
  await page.evaluate((view) => (location.hash = "#/fish/" + view), view);
  await page.waitForFunction(
    (view) => {
      const frame = document.querySelector("#app-content iframe:not([hidden])");
      const api = frame?.contentWindow.GuideFishPage;
      return api?.isActive() && api.current().context.view === view;
    },
    view,
    {
      timeout: 120000,
    },
  );
  const handle = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  const frame = await handle.contentFrame();
  await handle.dispose();
  await paint(frame);
  return frame;
}
async function finish(f, i, apply = true) {
  await paint(f);
}
async function reset(f, i, id, key) {
  await press(f.locator(attr("data-guide-filter-reset", key)));
  await finish(f, i);
}
async function chooseMaterial(f, i, id) {
  await press(f.locator("#pond-material-item"));
  await press(
    f.locator(
      "#pond-material-item-options " + attr("data-guide-choice-id", id),
    ),
  );
  await paint(f);
}
async function state(f) {
  return f.evaluate(() => GuideFishPage.preferences());
}
async function shot(page, i, topic) {
  if (i.protocol !== "file") {
    return;
  }
  const filename = path.join(
    visual,
    [i.profile, i.presentation, topic].join("-") + ".png",
  );
  await page.screenshot({
    path: filename,
  });
  report.visuals.push({
    ...i,
    topic,
    path: filename,
  });
}
async function smoking(page, i) {
  const f = await route(page, "smoking");
  await reset(f, i, "fish-smoking-query", "fish:smoking");
  const before = await state(f);
  assert.equal(before.schemaVersion, 9);
  const snapshot = () =>
    f.locator("#smoking-table tbody tr").evaluateAll((nodes) =>
      nodes.map((row) => ({
        id: row.dataset.recordId,
        fishId: row.dataset.fishId,
        quality: Number(row.dataset.quality),
        values: [...row.querySelectorAll("td[data-column-id]")]
          .filter((cell) =>
            ["raw", "smoked", "gain"].includes(cell.dataset.columnId),
          )
          .map((cell) => [cell.dataset.columnId, cell.dataset.value]),
      })),
    );
  const baseline = await f.evaluate(() => {
    const P = GuideFishPage;
    const p = P.preferences();
    const all = {
      ...p,
      groups: {
        ...p.groups,
        smoking: {
          ...p.groups.smoking,
          quality: "all",
        },
      },
    };
    return P.application()
      .smoking(all, P.conditions())
      .map((row) => ({
        id: row.rowId,
        values: ["raw", "smoked", "gain"].map((key) => [key, String(row[key])]),
      }));
  });
  assert(baseline.length);
  const collect = async () => {
    const gathered = [];
    const next = f
      .locator('[data-guide-table-pagination="smoking-table"] button')
      .nth(1);
    for (let page = 0; page < Math.ceil(baseline.length / 40) + 1; page++) {
      gathered.push(...(await snapshot()));
      if (!(await next.isEnabled())) {
        return gathered;
      }
      await press(next);
    }
    throw Error("Smoking pagination did not reach its final page");
  };
  const observations = [];
  for (const kind of ["", "normal", "legendary"]) {
    for (const quality of ["all", "0", "1", "2", "3"]) {
      await f.locator("#smoke-kind").selectOption(kind);
      await f.locator("#smoke-quality").selectOption(quality);
      await finish(f, i);
      const rows = await collect();
      const fish = truth[i.profile].fish.filter(
        (fish) => !kind || fish.legendary === (kind === "legendary"),
      );
      const ids = fish.flatMap((fish) =>
        (quality === "all" ? [0, 1, 2, 3] : [Number(quality)]).map((q) =>
          JSON.stringify(["smoking", fish.id, q]),
        ),
      );
      same(
        rows.map((row) => row.id),
        ids,
      );
      for (const row of rows) {
        assert.deepEqual(
          row.values,
          baseline.find((original) => original.id === row.id).values,
          "Category/quality queries preserve original monetary values",
        );
      }
      observations.push({
        kind,
        quality,
        rows: rows.length,
      });
    }
  }
  await shot(page, i, "smoking-category");
  await reset(f, i, "fish-smoking-query", "fish:smoking");
  return {
    observations,
    nativeLegendaryFact: true,
    unchangedMonetaryValues: true,
  };
}
async function materials(page, i) {
  const f = await route(page, "ponds");
  await press(f.locator("#pond-materials-tab"));
  await reset(f, i, "fish-pond-materials", "fish:pond-materials");
  const before = await state(f);
  const input = f.locator("#pond-material-item");
  const native = new Map();
  for (const fish of truth[i.profile].ponds.fish) {
    for (const reward of fish.rewards || []) {
      if (reward.reachable && !reward.roe) {
        native.set(reward.id, reward.name);
      }
    }
  }
  assert(native.size);
  await press(input);
  const options = f.locator(
    "#pond-material-item-options [data-guide-choice-id]",
  );
  same(
    await options.evaluateAll((nodes) =>
      nodes.map((node) => node.dataset.guideChoiceId),
    ),
    ["special", "all", "roe", ...native.keys()],
  );
  assert.equal(
    await f
      .locator(
        "#pond-material-item-control input[type=checkbox],#pond-material-item-control .guide-selected-choice",
      )
      .count(),
    0,
  );
  const id = native.has("382") ? "382" : native.keys().next().value;
  const label = native.get(id);
  await input.fill(label);
  await paint(f);
  assert(
    await f
      .locator(
        "#pond-material-item-options " + attr("data-guide-choice-id", id),
      )
      .count(),
  );
  assert.deepEqual(await state(f), before, "Matching text is local UI state");
  await chooseMaterial(f, i, id);
  await finish(f, i);
  assert.equal((await state(f)).groups["pond-materials"].item, id);
  assert.equal(await input.inputValue(), label);
  assert(
    (
      await f
        .locator("#pond-material-body tr")
        .evaluateAll((nodes) => nodes.map((node) => node.dataset.materialId))
    ).every((value) => value === id),
  );
  await input.fill("__no_material_match__");
  await paint(f);
  assert.equal(await options.count(), 0);
  assert.equal((await state(f)).groups["pond-materials"].item, id);
  await input.press("Escape");
  await input.fill("");
  await finish(f, i);
  assert.equal((await state(f)).groups["pond-materials"].item, "special");
  await shot(page, i, "pond-single-material");
  return {
    choices: native.size + 3,
    selectedNativeId: id,
    temporarySearchNotSaved: true,
    clearDefault: "special",
    singleChoice: true,
  };
}
async function openPond(page, i) {
  const f = await route(page, "ponds");
  await press(f.locator("#pond-economy-tab"));
  await reset(f, i, "fish-pond-economy", "fish:pond-economy");
  const fish = truth[i.profile].fish.find((fish) => fish.id === "836");
  const pond = truth[i.profile].ponds.fish.find((pond) => pond.id === fish.id);
  assert(pond.canPond);
  await f.locator("#pond-search").fill(fish.name);
  await press(
    f.locator(
      "#pond-body tr" +
        attr("data-fish-id", fish.id) +
        " td[data-column-id=name] button",
    ),
  );
  await f.locator("#pond-dialog[open]").waitFor({
    state: "visible",
  });
  return {
    f,
    fish,
    pond,
  };
}
async function acquisition(page, i) {
  const { f, fish, pond } = await openPond(page, i);
  const reward = pond.rewards.find((reward) => reward.reachable);
  assert(reward);
  await f.locator("#pond-detail-search").fill(reward.name);
  await paint(f);
  const original = await f
    .locator("#pond-detail-body tr")
    .evaluateAll((nodes) => nodes.map((node) => node.dataset.recordId));
  await press(f.locator("#pond-acquisition-open"));
  assert.equal(await f.locator("#pond-dialog[open]").count(), 0);
  assert.equal(
    await f.locator("#habitat-dialog").getAttribute("data-fish-id"),
    fish.id,
  );
  assert.equal(await f.locator("dialog[open]").count(), 1);
  same(
    await f
      .locator("#habitat-body tr")
      .evaluateAll((nodes) => nodes.map((node) => node.dataset.recordId)),
    fish.habitats
      .filter((habitat) => !habitat.magic)
      .map((habitat) => habitat.habitatId),
  );
  await shot(page, i, "pond-reused-acquisition");
  await press(f.locator("#habitat-detail-close"));
  await f.locator("#pond-dialog[open]").waitFor({
    state: "visible",
  });
  assert.equal(await f.locator("dialog[open]").count(), 1);
  assert.equal(
    await f.locator("#pond-detail-search").inputValue(),
    reward.name,
  );
  assert.deepEqual(
    await f
      .locator("#pond-detail-body tr")
      .evaluateAll((nodes) => nodes.map((node) => node.dataset.recordId)),
    original,
  );
  assert.equal(
    await f.evaluate(() => document.activeElement?.id),
    "pond-acquisition-open",
  );
  const sameFrame = [];
  for (const view of ["prices", "smoking"]) {
    await press(f.locator("#pond-acquisition-open"));
    await f.locator("#habitat-dialog[open]").waitFor({
      state: "visible",
    });
    const moved = await route(page, view);
    if (await moved.locator("#habitat-dialog[open]").count()) {
      await press(moved.locator("#habitat-detail-close"));
    }
    assert.equal(
      await moved.locator("#pond-dialog[open]").count(),
      0,
      "A stale acquisition return cannot open pond details in " + view,
    );
    const returned = await route(page, "ponds");
    assert.equal(
      await returned.locator("dialog[open]").count(),
      0,
      "Returning to ponds cannot restore a cleared child history",
    );
    await openPond(page, i);
    sameFrame.push(view);
  }
  await press(f.locator("#pond-acquisition-open"));
  await page.evaluate(() => (location.hash = "#/crops/planting/spring"));
  await page.waitForFunction(
    () =>
      document.querySelector("#app-content iframe:not([hidden])")
        ?.contentDocument?.documentElement.dataset.appKind === "planting",
    null,
    {
      timeout: 120000,
    },
  );
  const back = await route(page, "ponds");
  assert.equal(
    await back.locator("dialog[open]").count(),
    0,
    "Stopping the fish page cannot restore its parent dialog",
  );
  return {
    fishId: fish.id,
    habitatIds: fish.habitats
      .filter((habitat) => !habitat.magic)
      .map((habitat) => habitat.habitatId),
    oneDialog: true,
    searchAndFocusRestored: true,
    deactivateClearsReturn: true,
    sameFrameViews: sameFrame,
    returnToPondsClearsHistory: true,
  };
}
async function provenance(page, i) {
  const { f, fish, pond } = await openPond(page, i);
  const evidence = await f.evaluate((id) => {
    const value = GuideFishPage.application()
      .datasets()
      .projectedPonds.fish.find((fish) => fish.id === id);
    return {
      ruleId: value.ruleId,
      source: value.source,
    };
  }, fish.id);
  assert.deepEqual(evidence, {
    ruleId: pond.ruleId,
    source: pond.source,
  });
  const audit = await f.evaluate(() => {
    const a = GuideFishPage.application();
    const values = [];
    for (const fish of a.datasets().projectedPonds.fish) {
      const result = a.pondDetail(fish.id, {}, GuideFishPage.conditions());
      if (fish.canPond) {
        if (
          Object.hasOwn(result, "sourceInfo") ||
          result.acquisition.fishId !== fish.id
        ) {
          throw Error("Invalid pond presentation " + fish.id);
        }
        values.push(fish.id);
      } else if (result.status !== "unavailable") {
        throw Error("Inapplicable pond unexpectedly enabled " + fish.id);
      }
    }
    return values;
  });
  assert(audit.length);
  assert.equal(await f.locator("#pond-source").count(), 0);
  const text = await f.locator("#pond-dialog").innerText();
  assert(!/Data\/FishPondData|Stingray|已核实|数据来源/.test(text));
  const rule = await f.locator("#pond-note").innerText();
  assert(
    rule.includes("每日概率按当前鱼群计算") &&
      rule.includes("满塘概率用于比较"),
  );
  assert((await f.locator("#pond-acquisition").innerText()).length > 0);
  await shot(page, i, "pond-direct-rule-explanation");
  const dialog = f.locator("#pond-dialog");
  await press(
    dialog.getByRole("button", {
      name: "关闭鱼塘详情",
      exact: true,
    }),
  );
  await dialog.waitFor({
    state: "hidden",
  });
  assert.equal(await dialog.getAttribute("open"), null);
  return {
    fishId: fish.id,
    applicableFishIds: audit,
    directRuleNotes: true,
    rawEvidenceRetainedOutsidePlayerText: true,
  };
}
const cases = [
  ["smoking-category", smoking],
  ["single-material-choice", materials],
  ["pond-acquisition", acquisition],
  ["pond-rule-explanation", provenance],
];
if (selection.cases) {
  assert(
    selection.cases.length &&
      selection.cases.every((id) => cases.some(([known]) => known === id)),
  );
}
async function main() {
  assert.equal(process.platform, "win32");
  const server = http.createServer((req, res) => {
    if (req.url?.split("?")[0] === "/index.html") {
      res.setHeader("Content-Type", "text/html;charset=utf-8");
      res.end(bytes);
    } else {
      res.statusCode = req.url === "/favicon.ico" ? 204 : 404;
      res.end();
    }
  });
  await listenHttp(server);
  const browser = await chromium.launch({
    executablePath: path.resolve(args.chrome),
    headless: true,
    env: {
      ...process.env,
      TEMP: temporary,
      TMP: temporary,
    },
  });
  report.chrome = browser.version();
  try {
    for (const protocol of selection.protocols) {
      for (const profile of selection.profiles) {
        for (const presentation of selection.presentations) {
          const i = {
            protocol,
            profile,
            presentation,
          };
          const context = await browser.newContext({
            viewport: {
              width: 1366,
              height: 900,
            },
            deviceScaleFactor: 1,
            locale: "zh-CN",
            timezoneId: "Asia/Shanghai",
          });
          await context.addInitScript(
            (packs) => {
              if (window === top) {
                localStorage.setItem(
                  "stardew-guide-environment-v3",
                  JSON.stringify({
                    contentPacks: packs,
                  }),
                );
              }
            },
            profile === "vanilla" ? [] : packs,
          );
          const page = await context.newPage();
          page.setDefaultTimeout(30000);
          page.on("pageerror", (e) =>
            report.errors.push({
              ...i,
              type: "page",
              message: e.message,
            }),
          );
          page.on("console", (m) => {
            if (m.type() === "error") {
              report.errors.push({
                ...i,
                type: "console",
                message: m.text(),
              });
            }
          });
          page.on("requestfailed", (r) =>
            report.errors.push({
              ...i,
              type: "request",
              message: r.failure()?.errorText,
            }),
          );
          try {
            await page.goto(
              protocol === "file"
                ? pathToFileURL(candidate).href
                : "http://127.0.0.1:" + server.address().port + "/index.html",
              {
                waitUntil: "domcontentloaded",
              },
            );
            for (const [id, action] of cases) {
              if (!selection.cases || selection.cases.includes(id)) {
                try {
                  report.checks.push({
                    ...i,
                    id,
                    status: "passed",
                    evidence: await action(page, i),
                  });
                } catch (error) {
                  report.checks.push({
                    ...i,
                    id,
                    status: "failed",
                    error: error.stack,
                  });
                  for (const f of page.frames()) {
                    try {
                      await f.evaluate(() => {
                        for (const d of document.querySelectorAll(
                          "dialog[open]",
                        )) {
                          d.close();
                        }
                      });
                    } catch {}
                  }
                }
                save();
                console.log(
                  JSON.stringify({
                    ...i,
                    id,
                    status: report.checks.at(-1).status,
                  }),
                );
              }
            }
          } finally {
            await context.close();
          }
        }
      }
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
  report.finishedAt = new Date().toISOString();
  report.passed =
    !report.errors.length &&
    report.checks.length ===
      selection.protocols.length *
        selection.profiles.length *
        selection.presentations.length *
        (selection.cases?.length || cases.length) &&
    report.checks.every((check) => check.status === "passed");
  save();
  console.log(
    JSON.stringify({
      passed: report.passed,
      checks: report.checks.length,
      errors: report.errors.length,
    }),
  );
  if (!report.passed) {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.errors.push({
    type: "fatal",
    message: error.stack,
  });
  report.passed = false;
  save();
  console.error(error);
  process.exitCode = 1;
});
