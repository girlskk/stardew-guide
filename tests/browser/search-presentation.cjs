/* Actual artifact: shared literal highlighting and domain-owned display priority. */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const os = require("node:os");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  const key = process.argv[i]?.slice(2);
  assert(
    process.argv[i]?.startsWith("--") &&
      process.argv[i + 1] &&
      !Object.hasOwn(args, key),
  );
  args[key] = process.argv[i + 1];
}
const allowed = [
  "candidate",
  "output",
  "temp",
  "visual-output",
  "playwright",
  "chrome",
  "protocols",
  "profiles",
  "presentations",
  "domains",
  "phase",
  "baseline",
  "build-root",
  "merge-result",
];
for (const key of Object.keys(args)) {
  assert(allowed.includes(key));
}
for (const key of ["candidate", "output", "temp", "playwright", "chrome"]) {
  assert(args[key]);
}
if (args.phase) {
  assert(["before", "after"].includes(args.phase));
}
if (args["merge-result"]) {
  assert(!args.phase, "Only same-batch functional results can be combined");
}
const candidate = path.resolve(args.candidate);
const bytes = fs.readFileSync(candidate);
const book = readHandbook(candidate);
const packs = book.profiles.modded.contentPacks.map((value) => value.id);
const output = path.resolve(args.output);
const temporary = path.resolve(args.temp);
const visual = path.resolve(
  args["visual-output"] || path.join(temporary, "visual"),
);
const { chromium } = require(path.resolve(args.playwright));
for (const folder of [path.dirname(output), temporary, visual]) {
  fs.mkdirSync(folder, {
    recursive: true,
  });
}
const specs = [
  {
    id: "crops",
    hash: "#/crops/planting/all",
    kind: "planting",
    view: "planting",
    input: "#season-all-panel-all .planting-search",
    table: "#season-all-panel-all table[data-planting-table-role=seasonal]",
    query: "甜菜",
    searchPath: ["groups", "crops", "search"],
  },
  {
    id: "processing",
    hash: "#/processing/devices",
    kind: "processing",
    view: "devices",
    input: "#equipment-search",
    table: "#equipment-table",
    query: "煤炭",
    searchPath: ["equipment", "search"],
  },
  {
    id: "fish",
    hash: "#/fish/prices",
    kind: "fish",
    view: "prices",
    input: "#search",
    table: "#raw-fish-table",
    query: "Largemouth",
    searchPath: ["groups", "raw", "search"],
  },
  {
    id: "animals",
    hash: "#/animals/farming",
    kind: "animals",
    view: "farming",
    input: "#animal-search",
    table: "#animal-table",
    query: "动物毛",
    searchPath: ["filters", "animalSearch"],
  },
  {
    id: "cooking",
    hash: "#/cooking/catalogue",
    kind: "cooking",
    view: "catalogue",
    input: "#cooking-search",
    table: "#cooking-catalogue-table",
    query: "完美早餐",
    searchPath: ["filters", "search"],
  },
  {
    id: "combat",
    hash: "#/combat/equipment/melee",
    kind: "combat",
    view: "equipment",
    input: "#combat-search",
    table: "#combat-equipment-melee-table",
    query: "黑暗剑",
    searchPath: ["groups", "equipment:melee", "search"],
  },
];
const selection = {
  protocols: (args.protocols || "file,http").split(","),
  profiles: (args.profiles || "vanilla,modded").split(","),
  presentations: args.phase ? ["pc"] : (args.presentations || "pc").split(","),
  domains: (args.domains || specs.map((value) => value.id).join(",")).split(
    ",",
  ),
};
for (const [key, values] of Object.entries({
  protocols: ["file", "http"],
  profiles: ["vanilla", "modded"],
  presentations: ["pc"],
  domains: specs.map((value) => value.id),
})) {
  assert(
    selection[key].length &&
      new Set(selection[key]).size === selection[key].length &&
      selection[key].every((value) => values.includes(value)),
  );
}
const report = {
  schemaVersion: 1,
  batch: "search-presentation",
  phase: args.phase || "functional",
  startedAt: new Date().toISOString(),
  candidate,
  bytes: bytes.length,
  selection,
  scope:
    "Windows Chrome desktop, file/HTTP and vanilla/Mod. Uses packaged presentation queries and native records.",
  environment: {
    platform: process.platform,
    os: os.release(),
    cpu: os.cpus()[0].model,
    node: process.version,
    chromeExecutable: path.resolve(args.chrome),
    viewport: {
      width: 1366,
      height: 900,
    },
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  },
  checks: [],
  measurements: [],
  errors: [],
  visuals: [],
  summaries: [],
};
const priorReport = args["merge-result"]
  ? JSON.parse(fs.readFileSync(path.resolve(args["merge-result"]), "utf8"))
  : null;
if (priorReport) {
  assert.equal(priorReport.batch, report.batch);
  assert.equal(priorReport.phase, "functional");
  assert.equal(
    priorReport.checks.length,
    48,
    "Same-batch evidence must contain the full 48-identity matrix",
  );
  assert(
    priorReport.checks.every((entry) =>
      ["passed", "failed"].includes(entry.status),
    ),
  );
  if (priorReport.executions) {
    if (priorReport.executions.length === 4) {
      assert.deepEqual(selection.domains, ["fish"]);
      assert.equal(priorReport.passed, true);
      assert.equal(priorReport.actualExecutionCount, 76);
      assert.deepEqual(Object.keys(priorReport.cohorts).sort(), [
        "C1",
        "C2",
        "C3",
      ]);
      report.presentationCorrection =
        "C4 explicitly refreshes fish name match context when a nonempty query " +
        "loses or regains its matching visible column; no business values or " +
        "user sort changes.";
    } else {
      assert.deepEqual(selection.domains, ["cooking"]);
      if (priorReport.executions.length === 2) {
        assert.equal(priorReport.passed, true);
        assert.deepEqual(Object.keys(priorReport.cohorts).sort(), ["C1", "C2"]);
        assert.equal(priorReport.actualExecutionCount, 64);
      } else {
        assert.equal(
          priorReport.executions.length,
          3,
          "Only the documented C3 vanilla assertion correction can follow C3",
        );
        assert.equal(priorReport.passed, false);
        assert.equal(priorReport.actualExecutionCount, 72);
        assert.deepEqual(selection.profiles, ["vanilla"]);
        assert.equal(candidate, priorReport.candidate);
        assert.equal(bytes.length, priorReport.bytes);
        assert.equal(
          priorReport.checks.filter((entry) => entry.status === "failed")
            .length,
          4,
        );
        assert(
          priorReport.checks
            .filter((entry) => entry.status === "failed")
            .every(
              (entry) => entry.profile === "vanilla" && entry.id === "cooking",
            ),
        );
        report.harnessCorrection =
          "C3 vanilla requires no separate match excerpt when the query is " +
          "already visible in recipe/name columns; assertions still reject " +
          "unrelated food/drink IDs in every actual excerpt.";
      }
    }
  } else {
    assert.deepEqual(selection.domains, ["fish", "cooking"]);
  }
}
const caseKey = (entry) =>
  [entry.protocol, entry.profile, entry.presentation, entry.id].join("|");
function combineFunctional() {
  const artifact = {
    cohort: report.presentationCorrection
      ? "C4"
      : priorReport?.executions
        ? "C3"
        : priorReport
          ? "C2"
          : "C1",
    path: candidate,
    bytes: bytes.length,
  };
  for (const check of report.checks) {
    check.artifact = artifact;
  }
  report.cohorts = {
    [artifact.cohort]: {
      ...artifact,
      buildRoot: args["build-root"] ? path.resolve(args["build-root"]) : null,
    },
  };
  if (!priorReport) {
    return;
  }
  assert.deepEqual(
    priorReport.environment,
    report.environment,
    "All same-batch cohorts use the same Chrome/environment",
  );
  assert.equal(
    report.checks.length,
    artifact.cohort === "C2" ? 16 : report.harnessCorrection ? 4 : 8,
  );
  const fresh = new Set(report.checks.map(caseKey));
  assert.equal(fresh.size, report.checks.length);
  const retained = priorReport.checks.filter(
    (entry) => !fresh.has(caseKey(entry)),
  );
  assert(
    retained.every((entry) => entry.status === "passed"),
    "A previous failure must be explicitly rerun, never retained as passed",
  );
  const previousArtifact = {
    cohort: "C1",
    path: priorReport.candidate,
    bytes: priorReport.bytes,
  };
  const oldFailures = priorReport.checks.filter(
    (entry) => entry.status === "failed",
  );
  const failureSummary = (entries) =>
    entries.map((entry) => ({
      identity: caseKey(entry),
      reason: entry.error.split("\n").slice(0, 2).join("\n"),
    }));
  const previousExecutions = priorReport.executions || [
    {
      cohort: "C1",
      artifact: previousArtifact,
      selection: priorReport.selection,
      executed: priorReport.checks.length,
      passed: priorReport.checks.filter((entry) => entry.status === "passed")
        .length,
      failed: oldFailures.length,
      failures: failureSummary(oldFailures),
      pageErrors: priorReport.errors,
    },
  ];
  if (report.harnessCorrection) {
    previousExecutions.at(-1).failures = failureSummary(oldFailures);
  }
  report.executions = [
    ...previousExecutions,
    {
      cohort: artifact.cohort,
      attempt: report.harnessCorrection ? 2 : 1,
      artifact,
      selection,
      executed: report.checks.length,
      passed: report.checks.filter((entry) => entry.status === "passed").length,
      failed: report.checks.filter((entry) => entry.status === "failed").length,
      failures: failureSummary(
        report.checks.filter((entry) => entry.status === "failed"),
      ),
      pageErrors: report.errors,
    },
  ];
  report.actualExecutionCount = report.executions.reduce(
    (sum, entry) => sum + entry.executed,
    0,
  );
  report.cohorts = {
    ...(priorReport.cohorts || {
      C1: {
        ...previousArtifact,
        buildRoot: null,
      },
    }),
    ...report.cohorts,
  };
  report.checks = [
    ...retained.map((entry) => ({
      ...entry,
      artifact: entry.artifact || previousArtifact,
    })),
    ...report.checks,
  ];
  assert.equal(report.checks.length, 48);
  assert.equal(new Set(report.checks.map(caseKey)).size, 48);
  report.visuals = [
    ...priorReport.visuals.filter(
      (entry) =>
        !selection.domains.includes(entry.domain) ||
        !selection.profiles.includes(entry.profile),
    ),
    ...report.visuals,
  ];
  report.selection = priorReport.selection;
}
const save = () =>
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
const paint = (frame) =>
  frame.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
const attr = (key, value) => "[" + key + "=" + JSON.stringify(value) + "]";
async function route(page, spec) {
  await page.evaluate((value) => (location.hash = value), spec.hash);
  await page.waitForFunction(
    ({ kind, view }) => {
      const host = document.querySelector("#app-content iframe:not([hidden])");
      const api = host?.contentWindow.GuidePage;
      return (
        document.getElementById("app-loading").hidden &&
        host?.dataset.guideFrameKind === kind &&
        api?.isActive() &&
        api.current().context.view === view &&
        host.contentWindow.GuidePageStartup.current().phase === "ready"
      );
    },
    {
      kind: spec.kind,
      view: spec.view,
    },
    {
      timeout: 120000,
    },
  );
  const handle = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  const frame = await handle.contentFrame();
  await handle.dispose();
  await frame.locator(spec.input + ":visible").waitFor();
  await frame.locator(spec.table).waitFor({
    state: "visible",
  });
  await paint(frame);
  return frame;
}
const ids = (frame, spec) =>
  frame
    .locator(spec.table + " tbody tr:visible")
    .evaluateAll((rows) =>
      rows.map(
        (row) =>
          row.dataset.recordId ||
          row.dataset.equipmentId ||
          row.dataset.entityId ||
          row.dataset.plantId ||
          row.dataset.fishId,
      ),
    );
const sortSnapshot = (frame, spec) =>
  frame.evaluate((kind) => {
    const p = GuidePage.current().preferences;
    if (kind === "planting") {
      return JSON.stringify([
        Object.fromEntries(
          Object.entries(p.groups).map(([key, value]) => [key, value.sort]),
        ),
        p.transition.sort,
      ]);
    }
    if (kind === "fish") {
      return JSON.stringify(
        Object.fromEntries(
          Object.entries(p.groups).map(([key, value]) => [
            key,
            [value.sort, value.direction],
          ]),
        ),
      );
    }
    return JSON.stringify([p.sorts, p.equipment?.sort]);
  }, spec.kind);
async function fill(frame, spec, query) {
  await frame.locator(spec.input).fill(query);
  await frame.waitForFunction(
    ({ path, query }) => {
      let value = GuidePage.current().preferences;
      for (const key of path) {
        value = value[key];
      }
      return value === query;
    },
    {
      path: spec.searchPath,
      query,
    },
  );
  await paint(frame);
}
async function highlighted(frame, spec, query) {
  const marks = frame.locator(
    spec.table + " tbody mark.guide-search-hit:visible",
  );
  assert((await marks.count()) > 0, "A real result displays its matching text");
  const texts = await marks.allTextContents();
  assert(
    texts.every((value) =>
      value
        .toLocaleLowerCase("zh-CN")
        .includes(query.trim().toLocaleLowerCase("zh-CN")),
    ),
  );
  assert.equal(
    await marks.locator("mark").count(),
    0,
    "Highlights never nest across redraws",
  );
  return texts.slice(0, 6);
}
async function fishVisibilityEvidence(page) {
  const actions = [
    {
      id: "prices",
      hash: "#/fish/prices",
      view: "prices",
      input: "#search",
      table: "#raw-fish-table",
      searchPath: ["groups", "raw", "search"],
      api: "prices",
      column: "pack",
      query: "原版",
    },
    {
      id: "smoking",
      hash: "#/fish/smoking",
      view: "smoking",
      input: "#smoke-search",
      table: "#smoking-table",
      searchPath: ["groups", "smoking", "search"],
      api: "smoking",
      column: "pack",
      query: "原版",
    },
    {
      id: "pond-economy",
      hash: "#/fish/ponds",
      view: "ponds",
      input: "#pond-search",
      table: "#pond-table",
      searchPath: ["groups", "pond-economy", "search"],
      api: "pondEconomy",
      column: "pack",
      query: "原版",
      tab: "#pond-economy-tab",
    },
    {
      id: "pond-materials",
      hash: "#/fish/ponds",
      view: "ponds",
      input: "#pond-material-search",
      table: "#pond-material-table",
      searchPath: ["groups", "pond-materials", "search"],
      api: "pondMaterials",
      column: "pack",
      query: "原版",
      tab: "#pond-materials-tab",
    },
    {
      id: "sites",
      hash: "#/fish/sites",
      view: "sites",
      input: "#site-search",
      table: "#fishing-sites-table",
      searchPath: ["groups", "sites", "search"],
      api: "sites",
      column: "fish",
    },
  ];
  const results = [];
  for (const action of actions) {
    const initialSpec = {
      ...action,
      kind: "fish",
      ...(action.tab
        ? {
            input: "#pond-search",
            table: "#pond-table",
          }
        : {}),
    };
    const frame = await route(page, initialSpec);
    if (action.tab) {
      await frame.locator(action.tab).click();
      await paint(frame);
    }
    const query =
      action.query ||
      (await frame.evaluate(() => {
        const state = GuidePage.current();
        const rows = GuidePage.application().sites(
          state.preferences,
          state.conditions,
        ).rows;
        for (const row of rows) {
          for (const fish of row.fishEntries) {
            if (fish.name && !row.site.name.includes(fish.name)) {
              return fish.name;
            }
          }
        }
        throw Error("A native site fish display query is required");
      }));
    await fill(frame, action, query);
    const read = () =>
      frame.evaluate(
        ({ table, api, column, query }) => {
          const state = GuidePage.current();
          const model = GuidePage.application()[api](
            state.preferences,
            state.conditions,
          );
          const expected = new Map(
            (api === "sites" ? model.rows : model).map((row) => [
              row.rowId,
              row,
            ]),
          );
          const body = document.querySelector(table).tBodies[0];
          const rows = [...body.rows].filter(
            (row) => !row.hidden && row.getClientRects().length,
          );
          const numberIds = new Set(
            FishState.columnDefinitions(table.slice(1))
              .filter((column) => column.kind === "number")
              .map((column) => column.id),
          );
          return {
            rowIds: rows.map((row) => row.dataset.recordId),
            numbers: rows.map((row) => [
              row.dataset.recordId,
              [...row.cells]
                .filter((cell) => numberIds.has(cell.dataset.columnId))
                .map((cell) => [
                  cell.dataset.columnId,
                  cell.dataset.value ?? cell.textContent,
                ]),
            ]),
            columnVisible:
              state.preferences.visibleColumns[table.slice(1)].includes(column),
            contexts: rows.map((row) => ({
              id: row.dataset.recordId,
              expected:
                expected.get(row.dataset.recordId)?.searchMatchText || "",
              display:
                row.querySelector(".guide-search-match-context")?.textContent ||
                "",
            })),
            visibleHits: rows.flatMap((row) =>
              [...row.querySelectorAll("mark.guide-search-hit")]
                .filter((mark) => !mark.closest("[hidden]"))
                .map((mark) => mark.textContent),
            ),
          };
        },
        {
          ...action,
          query,
        },
      );
    const before = await read();
    assert(before.rowIds.length);
    assert(before.columnVisible);
    assert(
      before.visibleHits.some((text) =>
        text
          .toLocaleLowerCase("zh-CN")
          .includes(query.toLocaleLowerCase("zh-CN")),
      ),
    );
    const summary = frame.locator(
      "[data-guide-table-settings=" +
        JSON.stringify(action.table.slice(1)) +
        "]",
    );
    const check = () =>
      frame.locator(
        action.table +
          "-settings-panel [data-guide-column-visible=" +
          JSON.stringify(action.column) +
          "]",
      );
    await summary.click();
    await check().uncheck();
    await paint(frame);
    const hidden = await read();
    assert.equal(hidden.columnVisible, false);
    assert.deepEqual(hidden.rowIds, before.rowIds);
    assert.deepEqual(hidden.numbers, before.numbers);
    assert(hidden.contexts.some((value) => value.display.includes(query)));
    assert(
      hidden.contexts.every((value) => value.display === value.expected),
      "The current visible native rows consume their actual model match context",
    );
    assert(hidden.visibleHits.length);
    await check().check();
    await paint(frame);
    const restored = await read();
    assert(restored.columnVisible);
    assert.deepEqual(restored.rowIds, before.rowIds);
    assert.deepEqual(restored.numbers, before.numbers);
    assert.deepEqual(
      restored.contexts,
      before.contexts,
      "Restoring the matching column removes redundant context",
    );
    await summary.click();
    await fill(frame, action, "");
    results.push({
      table: action.table,
      query,
      hiddenColumn: action.column,
      rows: before.rowIds.length,
      contextBefore: before.contexts.filter((value) => value.display).length,
      contextHidden: hidden.contexts.filter((value) => value.display).length,
      contextRestored: restored.contexts.filter((value) => value.display)
        .length,
      realCheckbox: true,
      rowOrderAndNumbersUnchanged: true,
    });
  }
  return results;
}
// Off-page rows may be cached until their page becomes active.
async function visitPages(frame, spec, visit) {
  const table = frame.locator(spec.table);
  const id = await table.getAttribute("id");
  const pager = frame.locator(attr("data-guide-table-pagination", id));
  if (!(await pager.isVisible())) {
    return visit(table);
  }
  const position = pager.locator('input[type="number"]');
  const pages = Number(await position.getAttribute("max"));
  assert(Number.isInteger(pages) && pages > 1);
  const start = await position.inputValue();
  async function jump(page) {
    if ((await position.inputValue()) !== page) {
      await position.fill(page);
      await pager
        .getByRole("button", {
          name: "跳转",
        })
        .click();
      await paint(frame);
      assert.equal(await position.inputValue(), page);
    }
  }
  for (let page = 1; page <= pages; page++) {
    await jump(String(page));
    if (await visit(table)) {
      return true;
    }
  }
  await jump(start);
  return false;
}
async function tailEvidence(frame, spec) {
  if (spec.id === "cooking") {
    const before = await frame.evaluate(() => {
      const data = GuidePage.application().project(
        GuidePage.current().preferences,
        GuidePage.current().conditions,
      ).data;
      const recipe = data.recipes.find((value) => value.id === "Glazed Yams");
      return {
        id: recipe.id,
        slots: JSON.stringify(recipe.ingredients),
        last: recipe.ingredients.at(-1).label,
        first: recipe.ingredients[0].label,
      };
    });
    assert.notEqual(before.first, before.last);
    await fill(frame, spec, before.last);
    const target = await frame.evaluate(() => {
      const s = GuidePage.current();
      const result = GuidePage.application().project(
        s.preferences,
        s.conditions,
      );
      const index = result.rows.findIndex(
        (row) => row.item.id === "(O)208" && row.variant.qualityId === "0",
      );
      if (index < 0) {
        throw Error("Glazed Yams query target missing");
      }
      return {
        index,
        id: result.rows[index].id,
        recipes: result.rows[index].recipes,
        context: result.rows[index].searchMatchText,
      };
    });
    const found = await visitPages(frame, spec, (table) =>
      table.locator("tbody tr" + attr("data-record-id", target.id)).isVisible(),
    );
    assert(found, "Matching recipe must appear on a result page");
    const row = frame.locator(
      spec.table + " tbody tr" + attr("data-record-id", target.id),
    );
    await row.waitFor({
      state: "visible",
    });
    assert(
      target.recipes.startsWith(before.last),
      "The matching last recipe slot is the first display slot",
    );
    assert(
      (await row.locator("[data-column-id=recipes]").textContent()).startsWith(
        before.last,
      ),
    );
    assert(await row.locator("mark.guide-search-hit").count());
    assert.equal(
      await frame.evaluate(() => {
        const s = GuidePage.current();
        return JSON.stringify(
          GuidePage.application()
            .project(s.preferences, s.conditions)
            .data.recipes.find((value) => value.id === "Glazed Yams")
            .ingredients,
        );
      }),
      before.slots,
    );
    const excerpts = await frame
      .locator(spec.table + " .guide-search-match-context")
      .allTextContents();
    assert(
      excerpts.every((text) => !/\b(?:food|drink)\b/.test(text)),
      "Description matches do not leak unrelated internal effect IDs",
    );
    return {
      nativeRecipeId: before.id,
      queriedLastSlot: before.last,
      originalFirstSlot: before.first,
      display: target.recipes,
      rawSlotsUnchanged: true,
      humanReadableMatchExcerpts: excerpts.slice(0, 4),
    };
  }
  if (spec.id === "processing") {
    const before = await frame.evaluate(() => {
      const device = GuideCropInput.facts.equipment.devices.find(
        (value) => value.id === "12",
      );
      const recipe = device.recipes.find((value) => value.materials.length > 1);
      return {
        id: device.id,
        recipeId: recipe.id,
        materials: JSON.stringify(recipe.materials),
        first: recipe.materials[0].label,
        last: recipe.materials.at(-1).label,
      };
    });
    assert.notEqual(before.first, before.last);
    await fill(frame, spec, before.last);
    const row = frame.locator(
      spec.table + " tbody tr" + attr("data-equipment-id", before.id),
    );
    await row.waitFor({
      state: "visible",
    });
    const displayed = await row
      .locator("[data-column-id=materials]")
      .textContent();
    assert(
      displayed.startsWith(before.last),
      "The matching last material is the first material display",
    );
    assert(await row.locator("mark.guide-search-hit").count());
    assert.equal(
      await frame.evaluate(
        ({ id, recipeId }) =>
          JSON.stringify(
            GuideCropInput.facts.equipment.devices
              .find((value) => value.id === id)
              .recipes.find((value) => value.id === recipeId).materials,
          ),
        before,
      ),
      before.materials,
    );
    return {
      nativeDeviceId: before.id,
      queriedLastMaterial: before.last,
      originalFirstMaterial: before.first,
      display: displayed,
      rawMaterialsUnchanged: true,
    };
  }
  if (spec.id === "fish") {
    const target = await frame.evaluate(() => {
      const s = GuidePage.current();
      const rows = GuidePage.application().prices(s.preferences, s.conditions);
      const row = rows.find(
        (value) =>
          value.locationNames.length > 2 &&
          value.locationNames.at(-1).length > 1,
      );
      if (!row) {
        throw Error("A real tail location query target is required");
      }
      return {
        id: row.id,
        name: row.name,
        last: row.locationNames.at(-1),
        before: row.locationNames,
      };
    });
    await fill(frame, spec, target.last);
    const row = frame.locator(
      spec.table + " tbody tr" + attr("data-fish-id", target.id),
    );
    await row.waitFor({
      state: "visible",
    });
    const display = await row
      .locator("[data-column-id=habitatLocationText]")
      .textContent();
    assert(
      display.startsWith(target.last),
      "A real location beyond the former finite preview moves into its first position",
    );
    assert(await row.locator("mark.guide-search-hit").count());
    return {
      nativeFishId: target.id,
      queriedLastLocation: target.last,
      originalLocations: target.before,
      display,
    };
  }
  return null;
}
async function functional(page, spec, identity) {
  const frame = await route(page, spec);
  const initial = await ids(frame, spec);
  const sort = await sortSnapshot(frame, spec);
  assert(initial.length);
  await fill(frame, spec, spec.query);
  assert((await ids(frame, spec)).length);
  const marks = await highlighted(frame, spec, spec.query);
  assert.equal(await sortSnapshot(frame, spec), sort);
  await fill(frame, spec, "");
  assert.deepEqual(await ids(frame, spec), initial);
  await visitPages(frame, spec, async (table) => {
    const activeRows = table.locator("tbody tr:visible");
    assert((await activeRows.count()) > 0);
    assert.equal(
      await activeRows.locator("mark.guide-search-hit").count(),
      0,
      "Clearing the applied query removes prior marks on every activated page",
    );
  });
  const tail = await tailEvidence(frame, spec);
  assert.equal(await sortSnapshot(frame, spec), sort);
  if (identity.protocol === "file") {
    const file = path.join(
      visual,
      [identity.profile, identity.presentation, spec.id].join("-") + ".png",
    );
    await page.screenshot({
      path: file,
    });
    report.visuals.push({
      ...identity,
      domain: spec.id,
      path: file,
    });
  }
  await fill(frame, spec, "");
  assert.deepEqual(await ids(frame, spec), initial);
  const visibility =
    spec.id === "fish" ? await fishVisibilityEvidence(page) : null;
  if (visibility) {
    await route(page, spec);
    assert.deepEqual(await ids(frame, spec), initial);
    assert.equal(await sortSnapshot(frame, spec), sort);
  }
  return {
    query: spec.query,
    marks,
    sortUnchanged: true,
    clearedRowsRestored: true,
    tail,
    visibility,
  };
}
async function measure(page, spec) {
  const frame = await route(page, spec);
  await fill(frame, spec, spec.query);
  assert(
    (await ids(frame, spec)).length > 0,
    "Benchmark preflight requires actual nonempty results: " +
      spec.id +
      " / " +
      spec.query,
  );
  await fill(frame, spec, "");
  await frame.locator(spec.input).evaluate(
    (input, { selector, path, query }) => {
      input.addEventListener(
        "input",
        () => {
          const start = performance.now();
          window.__searchPresentationTiming = {
            done: false,
          };
          const check = () => {
            let value = GuidePage.current().preferences;
            for (const key of path) {
              value = value[key];
            }
            const rows = [
              ...document.querySelector(selector).tBodies[0].rows,
            ].filter((row) => !row.hidden && row.getClientRects().length);
            if (
              value === query &&
              rows.length &&
              rows.every((row) =>
                row.textContent
                  .toLocaleLowerCase("zh-CN")
                  .includes(query.toLocaleLowerCase("zh-CN")),
              )
            ) {
              requestAnimationFrame(() =>
                requestAnimationFrame(
                  () =>
                    (window.__searchPresentationTiming = {
                      done: true,
                      duration: performance.now() - start,
                      rows: rows.length,
                    }),
                ),
              );
            } else if (performance.now() - start > 10000) {
              window.__searchPresentationTiming = {
                done: true,
                error:
                  "Search did not produce nonempty matching rows within 10 seconds",
                query,
                appliedQuery: value,
                rows: rows.length,
              };
            } else {
              requestAnimationFrame(check);
            }
          };
          requestAnimationFrame(check);
        },
        {
          capture: true,
          once: true,
        },
      );
    },
    {
      selector: spec.table,
      path: spec.searchPath,
      query: spec.query,
    },
  );
  await frame.locator(spec.input).fill(spec.query);
  await frame.waitForFunction(
    () => window.__searchPresentationTiming?.done,
    null,
    {
      timeout: 15000,
    },
  );
  const result = await frame.evaluate(() => window.__searchPresentationTiming);
  assert(!result.error, JSON.stringify(result));
  assert(Number.isFinite(result.duration));
  await fill(frame, spec, "");
  return result;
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
  report.environment.chrome = browser.version();
  const samples = [];
  try {
    for (const protocol of selection.protocols) {
      for (const profile of selection.profiles) {
        for (const presentation of selection.presentations) {
          for (
            let repetition = 1;
            repetition <= (args.phase ? 5 : 1);
            repetition++
          ) {
            const identity = {
              protocol,
              profile,
              presentation,
              ...(args.phase
                ? {
                    repetition,
                  }
                : {}),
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
              (value) => {
                if (window === top) {
                  localStorage.setItem(
                    "stardew-guide-environment-v3",
                    JSON.stringify({
                      contentPacks: value,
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
                ...identity,
                type: "page",
                message: e.message,
              }),
            );
            page.on("console", (m) => {
              if (m.type() === "error") {
                report.errors.push({
                  ...identity,
                  type: "console",
                  message: m.text(),
                });
              }
            });
            page.on("requestfailed", (r) =>
              report.errors.push({
                ...identity,
                type: "request",
                message: r.failure()?.errorText,
              }),
            );
            try {
              await page.goto(
                (protocol === "file"
                  ? pathToFileURL(candidate).href
                  : "http://127.0.0.1:" +
                    server.address().port +
                    "/index.html") + specs[0].hash,
                {
                  waitUntil: "domcontentloaded",
                  timeout: 120000,
                },
              );
              const last = args.phase
                ? Math.max(
                    ...specs.map((spec, index) =>
                      selection.domains.includes(spec.id) ? index : -1,
                    ),
                  )
                : specs.length - 1;
              for (const [index, spec] of specs.entries()) {
                if (index > last) {
                  break;
                }
                if (!args.phase && !selection.domains.includes(spec.id)) {
                  continue;
                }
                let status = "passed";
                report.inProgress = {
                  ...identity,
                  domain: spec.id,
                  query: spec.query,
                };
                save();
                try {
                  if (args.phase) {
                    const result = await measure(page, spec);
                    report.measurements.push({
                      ...identity,
                      domain: spec.id,
                      query: spec.query,
                      status: "measured",
                      duration: result.duration,
                      rows: result.rows,
                      selected: selection.domains.includes(spec.id),
                    });
                    if (selection.domains.includes(spec.id)) {
                      samples.push({
                        ...identity,
                        domain: spec.id,
                        duration: result.duration,
                      });
                    }
                    status = "measured";
                  } else {
                    report.checks.push({
                      ...identity,
                      id: spec.id,
                      status: "passed",
                      evidence: await functional(page, spec, identity),
                    });
                  }
                } catch (error) {
                  status = "failed";
                  if (args.phase) {
                    report.measurements.push({
                      ...identity,
                      domain: spec.id,
                      query: spec.query,
                      status,
                      error: error.stack,
                    });
                    report.errors.push({
                      ...identity,
                      domain: spec.id,
                      type: "flow",
                      message: error.stack,
                    });
                    delete report.inProgress;
                    save();
                    console.log(
                      JSON.stringify({
                        ...identity,
                        domain: spec.id,
                        status,
                      }),
                    );
                    throw Error(
                      "Performance measurement stopped at its first failed action",
                      {
                        cause: error,
                      },
                    );
                  } else {
                    report.checks.push({
                      ...identity,
                      id: spec.id,
                      status,
                      error: error.stack,
                    });
                  }
                }
                delete report.inProgress;
                save();
                console.log(
                  JSON.stringify({
                    ...identity,
                    domain: spec.id,
                    status,
                  }),
                );
              }
            } finally {
              await context.close();
            }
          }
        }
      }
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
  if (args.phase) {
    report.budget = {
      samples: 5,
      median: "before + max(50 ms,25%)",
      maximum: "before + max(100 ms,50%)",
      preconditions:
        "Each action first verifies its actual query produces nonempty " +
        "results, then clears it outside timing. Original ordered predecessor " +
        "searches run before selected operations; only selected operations " +
        "enter budgets.",
    };
    for (const protocol of selection.protocols) {
      for (const profile of selection.profiles) {
        for (const domain of selection.domains) {
          const values = samples
            .filter(
              (value) =>
                value.protocol === protocol &&
                value.profile === profile &&
                value.domain === domain,
            )
            .map((value) => value.duration)
            .sort((a, b) => a - b);
          assert.equal(values.length, 5);
          report.summaries.push({
            protocol,
            profile,
            domain,
            samples: 5,
            medianMilliseconds: values[2],
            maximumMilliseconds: values[4],
          });
        }
      }
    }
    if (args.phase === "after") {
      assert(args.baseline);
      const before = JSON.parse(
        fs.readFileSync(path.resolve(args.baseline), "utf8"),
      );
      assert.deepEqual(before.environment, report.environment);
      report.comparison = report.summaries.map((value) => {
        const prior = before.summaries.find(
          (old) =>
            old.protocol === value.protocol &&
            old.profile === value.profile &&
            old.domain === value.domain,
        );
        assert(prior);
        const medianLimit =
          prior.medianMilliseconds +
          Math.max(50, 0.25 * prior.medianMilliseconds);
        const maximumLimit =
          prior.maximumMilliseconds +
          Math.max(100, 0.5 * prior.maximumMilliseconds);
        return {
          ...value,
          beforeMedian: prior.medianMilliseconds,
          beforeMaximum: prior.maximumMilliseconds,
          medianLimit,
          maximumLimit,
          passed:
            value.medianMilliseconds <= medianLimit &&
            value.maximumMilliseconds <= maximumLimit,
        };
      });
    }
  }
  if (!args.phase) {
    combineFunctional();
  }
  report.finishedAt = new Date().toISOString();
  report.passed =
    !report.errors.length &&
    (args.phase
      ? !report.comparison || report.comparison.every((value) => value.passed)
      : report.checks.length > 0 &&
        report.checks.every((value) => value.status === "passed"));
  save();
  console.log(
    JSON.stringify({
      passed: report.passed,
      cases: report.checks.length,
      groups: report.summaries.length,
      errors: report.errors.length,
      failedBudgets:
        report.comparison?.filter((value) => !value.passed).length || 0,
    }),
  );
  if (!report.passed) {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.passed = false;
  report.errors.push({
    type: "fatal",
    message: error.stack,
  });
  save();
  console.error(error);
  process.exitCode = 1;
});
