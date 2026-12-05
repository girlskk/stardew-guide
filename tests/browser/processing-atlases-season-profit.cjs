// Actual packaged pages: equipment, profession descriptions and processing atlases.
// This runner never overlays source or treats a model-only result as browser acceptance.
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const {
  reportHandbookPaths,
  reportPath,
} = require("../helpers/pc-report-path.cjs");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const { moveColumn } = require("../helpers/table-settings.cjs");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  assert(process.argv[i].startsWith("--") && process.argv[i + 1]);
  args[process.argv[i].slice(2)] = process.argv[i + 1];
}
for (const key of [
  "candidate",
  "build-root",
  "output",
  "temp",
  "playwright",
  "chrome",
]) {
  assert(args[key], "Missing --" + key);
}
const candidate = path.resolve(args.candidate);
const buildRoot = path.resolve(args["build-root"]);
const bytes = fs.readFileSync(candidate);
const book = readHandbook(candidate);
const packs = book.profiles.modded.contentPacks.map((pack) => pack.id);
const { chromium } = require(path.resolve(args.playwright));
const selected = {
  protocols: (args.protocols || "file,http").split(","),
  profiles: (args.profiles || "vanilla,modded").split(","),
  devices: (args.devices || "pc").split(","),
};
const defaultCases = [
  "professions",
  "equipment",
  "atlases",
  "fish-prices",
  "corn",
  "timing",
  "partial",
];
const caseIds = [...defaultCases, "device-fields"];
const only = args.only ? args.only.split(",") : defaultCases;
const applicable = (id, profile) =>
  id === "corn"
    ? profile === "vanilla"
    : ["partial", "timing"].includes(id)
      ? profile === "modded"
      : true;
assert(
  only.length &&
    new Set(only).size === only.length &&
    only.every((id) => caseIds.includes(id)),
);
selected.cases = only;
for (const [key, allowed] of Object.entries({
  protocols: ["file", "http"],
  profiles: ["vanilla", "modded"],
  devices: ["pc"],
})) {
  assert(
    selected[key].length &&
      new Set(selected[key]).size === selected[key].length &&
      selected[key].every((value) => allowed.includes(value)),
  );
}
assert(
  selected.profiles.every((profile) =>
    only.some((id) => applicable(id, profile)),
  ),
  "Every selected profile requires an applicable case",
);
const output = path.resolve(args.output);
const temporary = path.resolve(args.temp);
fs.mkdirSync(path.dirname(output), {
  recursive: true,
});
fs.mkdirSync(temporary, {
  recursive: true,
});
const report = {
  schemaVersion: 1,
  batch: "processing-atlases-season-profit",
  startedAt: new Date().toISOString(),
  artifact: {
    path: candidate,
    bytes: bytes.length,
    buildRoot,
  },
  selection: selected,
  environment: {
    platform: process.platform,
    node: process.version,
    playwright: require(
      path.join(path.resolve(args.playwright), "package.json"),
    ).version,
    chromeExecutable: path.resolve(args.chrome),
    scope: "Actual Windows Chrome desktop over file and HTTP.",
  },
  checks: [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
  screenshots: [],
};
if (args.resume) {
  const previous = JSON.parse(
    fs.readFileSync(path.resolve(args.resume), "utf8"),
  );
  assert.deepEqual(previous.artifact, report.artifact);
  assert.deepEqual(previous.selection, selected);
  report.checks = previous.checks.filter((check) => check.passed);
  report.priorFailures = [
    ...(previous.priorFailures || []),
    ...previous.checks.filter((check) => !check.passed),
  ];
  report.screenshots = previous.screenshots;
  report.pageErrors = previous.pageErrors;
  report.consoleErrors = previous.consoleErrors;
  report.failedRequests = previous.failedRequests;
  report.resumedFrom = {
    path: path.resolve(args.resume),
    startedAt: previous.startedAt,
    acceptedCasesNotRepeated: report.checks.length,
  };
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
async function check(identity, name, fn) {
  const accepted = report.checks.find(
    (check) =>
      check.passed &&
      check.protocol === identity.protocol &&
      check.profile === identity.profile &&
      check.device === identity.device &&
      check.name === name,
  );
  if (accepted) {
    return accepted.evidence;
  }
  report.running = {
    ...identity,
    name,
  };
  save();
  try {
    const evidence = await fn();
    report.checks.push({
      ...identity,
      name,
      passed: true,
      evidence,
    });
    save();
    return evidence;
  } catch (error) {
    report.checks.push({
      ...identity,
      name,
      passed: false,
      error: error.stack,
    });
    save();
    throw error;
  }
}
async function route(page, hash, kind, view) {
  const season = hash.split("?")[0].replace(/^#\//, "").split("/")[2] || null;
  await page.evaluate((value) => (location.hash = value), hash);
  await page.waitForFunction(
    ({ kind, view, season }) => {
      const host = document.querySelector("#app-content iframe:not([hidden])");
      const api = host?.contentWindow.GuidePage;
      return (
        document.getElementById("app-loading").hidden &&
        host?.dataset.guideFrameKind === kind &&
        api?.isActive() &&
        api.current().context.view === view &&
        (!season || api.current().context.season === season) &&
        host.contentWindow.GuidePageStartup.current().phase === "ready"
      );
    },
    {
      kind,
      view,
      season,
    },
    {
      timeout: 30000,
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
const press = (locator) => locator.click();
const standaloneNames = {
  planting: "星露谷Mod收益全表.html",
  processing: "星露谷四季加工优先级.html",
};
const standaloneReports = new Map();
if (only.includes("device-fields")) {
  for (const profile of selected.profiles) {
    for (const [kind, name] of Object.entries(standaloneNames)) {
      const file = reportPath(buildRoot, profile, name);
      assert(fs.statSync(file).isFile());
      standaloneReports.set("/reports/" + profile + "/" + kind + ".html", {
        file,
        bytes: fs.readFileSync(file),
      });
    }
  }
}
async function deviceFields(page, identity) {
  const evidence = [];
  const specs = [
    {
      id: "crop-seasonal",
      hash: "#/crops/planting/spring",
      kind: "planting",
      view: "planting",
      host: "#season-spring .season-list",
      picker: ".planting-device-picker",
      reset: "crops:seasonal",
      source: ".planting-sources-picker",
      exercise: true,
    },
    {
      id: "crop-woody",
      hash: "#/crops/woody/spring",
      kind: "planting",
      view: "woody",
      host: "#woody-spring",
      picker: ".planting-device-picker",
      reset: "crops:woody",
    },
    {
      id: "crop-year",
      hash: "#/crops/year/all",
      kind: "planting",
      view: "year",
      host: "#year-round",
      picker: ".planting-device-picker",
      reset: "crops:year-round",
    },
    {
      id: "processing",
      hash: "#/processing/crops/spring",
      kind: "processing",
      view: "processing",
      host: "#priority-spring",
      picker: ".machine-picker",
      reset: "processing",
      source: ".priority-source-picker",
      exercise: true,
    },
    {
      id: "animal-farming",
      hash: "#/animals/farming",
      kind: "animals",
      view: "farming",
      host: "#animal-toolbar",
      picker: "#animal-device-picker",
      reset: "animals:query",
      source: "#farming-source-picker",
      exercise: true,
    },
    {
      id: "animal-products",
      hash: "#/animals/products",
      kind: "animals",
      view: "products",
      host: "#animal-toolbar",
      picker: "#animal-device-picker",
      reset: "animals:query",
      source: "#products-source-picker",
    },
    {
      id: "animal-atlas",
      hash: "#/processing/animals",
      kind: "animals",
      view: "catalogue",
      host: "#animal-processing-atlas",
      picker: ".atlas-devices",
      reset: "animal-processing-atlas",
      filter: true,
      source: ".atlas-source",
      exercise: true,
    },
    {
      id: "fish-atlas",
      hash: "#/processing/fish",
      kind: "fish",
      view: "processing",
      host: "#fish-processing-atlas",
      picker: ".atlas-devices",
      reset: "fish-processing-atlas",
      filter: true,
      source: ".atlas-source",
    },
  ];
  const preferences = (frame) =>
    frame.evaluate(() => window.GuidePage.current().preferences);
  const ids = (picker) =>
    picker
      .locator("[data-device-picker-option]:checked")
      .evaluateAll((nodes) => nodes.map((node) => node.value).sort());
  async function inspect(picker) {
    assert.equal(await picker.count(), 1);
    assert(await picker.isVisible());
    const value = await picker.evaluate((element) => {
      const summary = element.querySelector(":scope > summary");
      const label = summary.querySelector(".device-picker-field-label");
      const value = summary.querySelector(".device-picker-field-value");
      const box = value?.getBoundingClientRect();
      const caption = label?.getBoundingClientRect();
      return {
        field: element.classList.contains("device-picker-field"),
        label: label?.textContent,
        value: value?.textContent,
        labelCount: summary.querySelectorAll(".device-picker-field-label")
          .length,
        valueCount: summary.querySelectorAll("[data-device-picker-value]")
          .length,
        summaryBorder: parseFloat(getComputedStyle(summary).borderTopWidth),
        valueBorder:
          value && parseFloat(getComputedStyle(value).borderTopWidth),
        labelAboveValue: caption && box && caption.bottom <= box.top + 0.5,
        valueHeight: box?.height,
      };
    });
    assert(value.field);
    assert.equal(value.label, "设备");
    assert.equal(value.labelCount, 1);
    assert.equal(value.valueCount, 1);
    assert(value.value && !value.value.includes("设备"));
    assert.equal(value.summaryBorder, 0);
    assert(value.valueBorder > 0);
    assert(value.labelAboveValue);
    assert(value.valueHeight >= 40);
    return value;
  }
  async function screenshot(frame, spec) {
    if (
      identity.protocol !== "http" ||
      identity.profile !== "modded" ||
      !["crop-seasonal", "processing"].includes(spec.id)
    ) {
      return;
    }
    await frame.evaluate(() => scrollTo(0, 0));
    await paint(frame);
    const directory = path.join(temporary, "device-fields");
    fs.mkdirSync(directory, {
      recursive: true,
    });
    const file = path.join(directory, identity.device + "-" + spec.id + ".png");
    await page.screenshot({
      path: file,
    });
    report.screenshots.push({
      ...identity,
      view: "device-field-" + spec.id,
      path: file,
      inspection: "pending",
    });
    save();
  }
  for (const spec of specs) {
    const frame = await route(page, spec.hash, spec.kind, spec.view);
    const host = frame.locator(spec.host);
    const before = await preferences(frame);
    const picker = host.locator(spec.picker + ":visible");
    const options = await picker
      .locator("[data-device-picker-option]")
      .evaluateAll((nodes) => nodes.map((node) => node.value));
    const actions = await picker
      .locator("[data-device-picker-action]")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.dataset.devicePickerAction),
      );
    assert(
      options.length &&
        options.every(Boolean) &&
        new Set(options).size === options.length,
    );
    assert.deepEqual(
      actions,
      spec.id.startsWith("animal-") && !spec.filter
        ? ["all", "none"]
        : spec.id.startsWith("crop-")
          ? ["all", "single", "multi", "none"]
          : ["all", "none", "single", "multi"],
    );
    const layout = await inspect(picker);
    if (spec.source) {
      for (const source of await frame
        .locator(spec.host + " " + spec.source)
        .all()) {
        assert.equal(
          await source.locator(".device-picker-field-label").count(),
          0,
        );
        assert.equal(
          await source.locator(".device-picker-filter-label").textContent(),
          "来源",
        );
      }
    }
    await screenshot(frame, spec);
    if (spec.exercise) {
      await press(picker.locator(":scope > summary"));
      await press(picker.locator('[data-device-picker-action="none"]'));
      assert.deepEqual(await ids(picker), []);
      await inspect(picker);
      await press(picker.locator('[data-device-picker-action="all"]'));
      assert.equal((await ids(picker)).length, options.length);
      await inspect(picker);
      await press(
        host.locator(
          "[data-guide-" +
            (spec.filter ? "filter" : "plan") +
            "-reset=" +
            JSON.stringify(spec.reset) +
            "]",
        ),
      );
    }
    if (await picker.evaluate((node) => node.open)) {
      await picker.locator(":scope > summary").press("Escape");
    }
    const expected = structuredClone(before);
    if (spec.filter && spec.exercise) {
      // Selecting all after clearing devices makes every newly selected device
      // column visible. A filter reset restores devices but keeps column settings.
      const visible = new Set([
        ...before.atlas.visibleColumns.matrix,
        ...options,
      ]);
      expected.atlas.visibleColumns.matrix = [
        "name",
        "raw",
        ...options,
        "source",
      ].filter((id) => visible.has(id));
    }
    assert.deepEqual(
      await preferences(frame),
      expected,
      "Reset restores planning inputs and preserves independently updated column visibility",
    );
    evidence.push({
      id: spec.id,
      options: options.length,
      actions,
      externalLabel: true,
      valueOnly: true,
      layout,
      nativeSelectionsRestored: true,
    });
  }
  // The formal independent crop and processing reports share these producers.
  for (const [kind, resource] of [...standaloneReports]
    .filter(([url]) => url.startsWith("/reports/" + identity.profile + "/"))
    .map(([url, value]) => [
      url.includes("/planting.") ? "planting" : "processing",
      value,
    ])) {
    const url =
      identity.protocol === "file"
        ? pathToFileURL(resource.file).href
        : identity.origin +
          "/reports/" +
          identity.profile +
          "/" +
          kind +
          ".html";
    await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    await page.waitForFunction(
      () =>
        window.GuidePage?.isActive() &&
        window.GuidePageStartup?.current().phase === "ready",
      null,
      {
        timeout: 30000,
      },
    );
    const spec = specs.find(
      (value) =>
        value.id === (kind === "planting" ? "crop-seasonal" : "processing"),
    );
    if (kind === "planting") {
      const section = page.locator("#season-spring .season-list").first();
      if (!(await section.evaluate((node) => node.open))) {
        await press(section.locator(":scope > summary"));
      }
    }
    const picker = page.locator(spec.host).locator(spec.picker);
    const layout = await inspect(picker);
    await press(picker.locator(":scope > summary"));
    assert(await picker.locator(".device-picker-panel").isVisible());
    await picker.locator(":scope > summary").press("Escape");
    evidence.push({
      id: "standalone-" + kind,
      externalLabel: true,
      valueOnly: true,
      layout,
      pickerOpensAndCloses: true,
    });
  }
  return {
    fourActualDeviceProducers: true,
    views: evidence,
    sourceAndTypeFilterVariationsUnchanged: true,
    domainAndColumnStateUntouched: true,
  };
}
async function professions(page) {
  const picker = page.locator("#app-profession-picker");
  const shown = () =>
    picker
      .locator("[data-selected-profession]")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.dataset.selectedProfession),
      );
  async function open() {
    if (!(await picker.evaluate((node) => node.open))) {
      await press(picker.locator(":scope > summary"));
    }
  }
  async function apply() {
    if (await picker.evaluate((node) => node.open)) {
      await picker.locator(":scope > summary").click();
    }
  }
  await open();
  assert.equal(await picker.locator("[data-profession-effect]").count(), 10);
  assert.equal(await page.locator("#app-profession-details").count(), 0);
  assert.equal(
    await picker.locator("[data-guide-profession-details]").count(),
    5,
  );
  const branches = {
    farming: [
      ["0", ["2", "3"]],
      ["1", ["4", "5"]],
    ],
    foraging: [
      ["12", ["14", "15"]],
      ["13", ["16", "17"]],
    ],
    fishing: [
      ["6", ["8", "9"]],
      ["7", ["10", "11"]],
    ],
    mining: [
      ["18", ["20", "21"]],
      ["19", ["22", "23"]],
    ],
    combat: [
      ["24", ["26", "27"]],
      ["25", ["28", "29"]],
    ],
  };
  const seen = [];
  async function choice(select, id) {
    await select.selectOption(id);
    const option = select.locator("option:checked");
    const expected = await page.evaluate((id) => {
      const C = window.GuideConditions;
      for (const skill of C.skills) {
        for (const branch of skill.branches) {
          if (branch.id === id) {
            return branch.name;
          }
          const child = branch.children.find(([value]) => value === id);
          if (child) {
            return child[1];
          }
        }
      }
    }, id);
    assert.equal(await option.textContent(), expected);
    assert.equal(await option.getAttribute("title"), null);
    assert.equal(await select.getAttribute("title"), null);
    const skill = await select.getAttribute("data-skill");
    const tier = await select.getAttribute("data-tier");
    const effect = picker.locator(
      `[data-profession-effect="${skill}:${tier}"]`,
    );
    assert(await effect.isVisible());
    assert.equal(await effect.getAttribute("data-selected-profession"), id);
    const details = picker
      .locator(".guide-skill-row")
      .filter({ has: page.locator(`[data-skill="${skill}"]`) })
      .locator("[data-guide-profession-details]");
    assert.equal(
      await details.getAttribute("data-guide-profession-details"),
      id,
    );
    assert.equal(
      await effect.textContent(),
      await page.evaluate(
        (id) => window.GuideConditions.professionEffects[id],
        id,
      ),
    );
    assert.equal(
      await select.getAttribute("aria-describedby"),
      await effect.getAttribute("id"),
    );
    assert(
      await effect.evaluate((node) =>
        node.previousElementSibling?.contains(
          node.parentElement.querySelector("select"),
        ),
      ),
    );
    seen.push(id);
  }
  for (const [skill, parents] of Object.entries(branches)) {
    const parent = picker.locator(`[data-skill="${skill}"][data-tier="5"]`);
    const child = picker.locator(`[data-skill="${skill}"][data-tier="10"]`);
    for (const [id, children] of parents) {
      await choice(parent, id);
      assert.deepEqual(
        await child
          .locator("option")
          .evaluateAll((nodes) => nodes.map((node) => node.value)),
        ["", ...children],
      );
      for (const next of children) {
        await choice(child, next);
      }
    }
  }
  assert.equal(new Set(seen).size, 30);
  await apply();
  const expectedIds = ["1", "5", "13", "17", "7", "11", "19", "23", "25", "29"];
  assert.deepEqual(await shown(), expectedIds);
  await open();
  assert.equal(
    await picker.locator("[data-selected-profession]:visible").count(),
    10,
  );
  for (const id of expectedIds) {
    assert.equal(
      await picker.locator(`[data-selected-profession="${id}"]`).textContent(),
      await page.evaluate(
        (id) => window.GuideConditions.professionEffects[id],
        id,
      ),
    );
  }
  await open();
  await picker.locator("[data-profession-reset]").click();
  for (const skill of Object.keys(branches)) {
    assert.equal(
      await picker
        .locator(`[data-skill="${skill}"][data-tier="10"]`)
        .isDisabled(),
      true,
    );
  }
  assert.deepEqual(await shown(), []);
  assert.equal(
    await picker.locator("[data-profession-effect]:visible").count(),
    0,
  );
  await apply();
  await page.waitForFunction(() =>
    Object.values(window.GuideConditionRuntime.current().professions).every(
      (value) => value.level5 === null && value.level10 === null,
    ),
  );
  return {
    nativeProfessionIds: seen,
    candidatesOnlyNames: true,
    selectedEffectsUnderControls: true,
    allThirtySelectedEffectsReadable: true,
    dependentBranchesAndReset: true,
    externalSummaryAbsent: true,
  };
}
async function equipment(page) {
  const frame = await route(
    page,
    "#/processing/devices",
    "processing",
    "devices",
  );
  await frame.locator("#equipment-table tbody tr").first().waitFor();
  const facts = await frame.evaluate(() =>
    window.GuideCropInput.facts.equipment.devices.map((device) => ({
      id: device.id,
      name: device.name,
      recipes: device.recipes,
      construction: device.construction,
      contentPack: device.contentPack,
    })),
  );
  const pager = frame.locator(
    '[data-guide-table-pagination="equipment-table"]',
  );
  const position = pager.locator('input[type="number"]');
  const pages = Number(await position.getAttribute("max"));
  assert(Number.isInteger(pages) && pages > 0);
  const ids = [];
  let kegPage;
  for (let number = 1; number <= pages; number++) {
    assert.equal(await position.inputValue(), String(number));
    const pageIds = await frame
      .locator("#equipment-table tbody tr:visible")
      .evaluateAll((rows) => rows.map((row) => row.dataset.equipmentId));
    assert(pageIds.length > 0 && pageIds.length <= 40);
    ids.push(...pageIds);
    if (pageIds.includes("12")) {
      kegPage = number;
    }
    if (number < pages) {
      await pager.getByRole("button", { name: "下一页" }).click();
    }
  }
  assert.deepEqual([...ids].sort(), facts.map((device) => device.id).sort());
  assert(kegPage);
  if (kegPage !== pages) {
    await position.fill(String(kegPage));
    await pager.getByRole("button", { name: "跳转" }).click();
  }
  assert(ids.includes("FishSmoker"));
  assert(ids.includes("BaitMaker"));
  assert(!ids.includes("FlashShifter.StardewValleyExpandedCP_Butter_Churner"));
  const keg = facts.find((device) => device.id === "12");
  assert(
    keg &&
      keg.recipes.some(
        (recipe) =>
          recipe.output.itemId === "(BC)12" && recipe.output.count === 1,
      ),
  );
  await press(
    frame.locator(
      '#equipment-table [data-equipment-id="12"].equipment-detail-link',
    ),
  );
  await frame.locator("#equipment-detail-dialog").waitFor({
    state: "visible",
  });
  const text = await frame.locator("#equipment-detail-content").textContent();
  for (const material of keg.recipes[0].materials) {
    assert(
      text.includes(material.label) && text.includes(String(material.count)),
    );
  }
  await press(frame.locator("#equipment-detail-close"));
  await frame.locator("#equipment-search").fill(keg.name);
  assert((await frame.locator("#equipment-table tbody tr").count()) >= 1);
  assert(
    await frame
      .locator('#equipment-table tr[data-equipment-id="12"]')
      .isVisible(),
  );
  const before = await frame.evaluate(
    () => window.GuidePage.current().preferences,
  );
  await press(
    frame.locator(
      '#equipment-table [data-equipment-id="12"].equipment-detail-link',
    ),
  );
  await frame.locator("#equipment-detail-dialog").waitFor({
    state: "visible",
  });
  await route(page, "#/processing/crops/spring", "processing", "processing");
  assert.equal(
    await frame
      .locator("#equipment-detail-dialog")
      .evaluate((node) => node.open),
    false,
  );
  const returned = await route(
    page,
    "#/processing/devices",
    "processing",
    "devices",
  );
  assert.equal(returned, frame);
  assert.equal(await frame.locator("#equipment-search").inputValue(), keg.name);
  assert.deepEqual(
    await frame.evaluate(
      () => window.GuidePage.current().preferences.equipment,
    ),
    before.equipment,
  );
  await frame.locator("#equipment-search").fill("___no_equipment_match___");
  assert(await frame.locator("#equipment-empty").isVisible());
  await frame.locator("#equipment-search").fill("");
  return {
    count: ids.length,
    ids,
    kegNativeRecipe: true,
    structuredMaterialDetail: true,
    fishEquipmentIncluded: true,
    searchAndEmpty: true,
    samePageAndStateRestore: true,
    viewSwitchClosesDetail: true,
  };
}
async function atlases(page) {
  const animal = await route(page, "#/animals/farming", "animals", "farming");
  assert.equal(
    await animal
      .locator("#animal-processing-atlas")
      .evaluate((node) => node.childElementCount),
    0,
    "Hidden animal atlas does not mount controls",
  );
  assert.equal(
    await animal.locator("#animal-processing-atlas-detail").count(),
    0,
  );
  await animal.locator("#animal-search").fill("__keep_farming_query__");
  const fishBefore = await route(page, "#/fish/prices", "fish", "prices");
  assert.equal(
    await fishBefore
      .locator("#fish-processing-atlas")
      .evaluate((node) => node.childElementCount),
    0,
    "Ordinary fish query does not mount atlas controls",
  );
  assert.equal(
    await fishBefore.locator("#fish-processing-atlas-detail").count(),
    0,
  );
  const products = await route(
    page,
    "#/animals/products",
    "animals",
    "products",
  );
  assert.equal(products, animal);
  assert(await products.locator("#product-table").isVisible());
  await products.locator("#product-search").fill("__keep_product_query__");
  const atlas = await route(
    page,
    "#/processing/animals",
    "animals",
    "catalogue",
  );
  assert.equal(atlas, animal);
  const host = atlas.locator("#animal-processing-atlas");
  await press(host.locator('[data-atlas-view="compare"]'));
  await host.locator("[data-atlas-search]").fill("");
  assert(await host.locator("#animal-processing-atlas-matrix").isVisible());
  const preferences = await atlas.evaluate(
    () => window.GuidePage.current().preferences,
  );
  assert.equal(preferences.filters.animalSearch, "__keep_farming_query__");
  assert.equal(preferences.filters.productSearch, "__keep_product_query__");
  assert.equal(preferences.atlas.filters.search, "");
  const wool = [];
  async function chooseKind(value) {
    let owner = host;
    await owner.locator("[data-atlas-kind]").selectOption(value);
  }
  for (const kind of ["Barn", "Coop"]) {
    await chooseKind(kind);
    const values = await atlas.evaluate(() =>
      window.GuidePage.processing()
        .matrixRows.filter((row) => row.inputId === "440")
        .map((row) => ({
          id: row.id,
          name: row.name,
        })),
    );
    assert.equal(
      values.length,
      1,
      "Native wool is queryable once in both source-house types",
    );
    await host.locator("[data-atlas-search]").fill(values[0].name);
    assert.equal(
      await host.locator('tbody tr[data-input-id="440"]').count(),
      1,
    );
    wool.push({
      kind,
      id: values[0].id,
    });
    await host.locator("[data-atlas-search]").fill("");
  }
  assert.equal(
    wool[0].id,
    wool[1].id,
    "House filtering does not duplicate the native input identity",
  );
  await chooseKind("all");
  const collected = [];
  for (const [domain, hash, kind, view, id] of [
    [
      "animals",
      "#/processing/animals",
      "animals",
      "catalogue",
      "animal-processing-atlas",
    ],
    [
      "fish",
      "#/processing/fish",
      "fish",
      "processing",
      "fish-processing-atlas",
    ],
  ]) {
    const frame = await route(page, hash, kind, view);
    const root = frame.locator("#" + id);
    const matrix = root.locator("#" + id + "-matrix");
    const routes = root.locator("#" + id + "-routes");
    await press(root.locator('[data-atlas-view="compare"]'));
    assert(await matrix.isVisible());
    const picker = root.locator(".atlas-devices");
    assert.equal(
      await picker
        .locator(":scope > summary > .device-picker-field-label")
        .textContent(),
      "设备",
    );
    assert.equal(
      await picker
        .locator(":scope > summary > .device-picker-field-value")
        .count(),
      1,
    );
    assert(
      !(
        await picker.locator("[data-device-picker-value]").textContent()
      ).includes("设备"),
    );
    assert.equal(
      await root.locator(".atlas-source.device-picker-filter").count(),
      1,
      "Source filtering keeps its own unchanged explicit variation",
    );
    const count = await matrix.locator("tbody tr").count();
    assert(
      count > 0 && count <= 40,
      "Only a current page of matrix rows is mounted",
    );
    const moved = await moveColumn(frame, matrix, "raw");
    const firstRecipe = matrix.locator("button.atlas-recipe").first();
    await press(firstRecipe);
    const dialog = frame.locator("#" + id + "-detail");
    await dialog.waitFor({
      state: "visible",
    });
    assert((await dialog.textContent()).length > 30);
    await dialog.press("Escape");
    await press(root.locator('[data-atlas-view="routes"]'));
    assert(await routes.isVisible());
    assert(!(await matrix.isVisible()));
    assert(
      (await routes.locator("tbody tr").count()) > 0 &&
        (await routes.locator("tbody tr").count()) <= 40,
    );
    const product = routes.locator("[data-atlas-product-id]").first();
    const productId = await product.getAttribute("data-atlas-product-id");
    assert(productId);
    await press(product);
    const item = page.locator("#item-detail-dialog");
    await item
      .locator("[data-item-section]")
      .first()
      .waitFor({ state: "visible" });
    assert.equal(await item.getAttribute("data-item-id"), "(O)" + productId);
    assert(await dialog.isHidden());
    await item.press("Escape");
    await item.waitFor({ state: "hidden" });
    await frame.waitForFunction(
      (node) => node === document.activeElement,
      await product.elementHandle(),
      { timeout: 5000 },
    );
    await root.locator("[data-atlas-search]").fill("___no_atlas_match___");
    assert.equal(await routes.locator("tbody tr").count(), 0);
    await root.locator("[data-atlas-search]").fill("");
    await press(root.locator('[data-atlas-view="compare"]'));
    const state = await frame.evaluate(
      () => window.GuidePage.current().preferences.atlas,
    );
    await press(matrix.locator("button.atlas-recipe").first());
    await dialog.waitFor({
      state: "visible",
    });
    await route(
      page,
      domain === "fish" ? "#/fish/prices" : "#/animals/products",
      kind,
      domain === "fish" ? "prices" : "products",
    );
    assert.equal(await dialog.evaluate((node) => node.open), false);
    const restored = await route(page, hash, kind, view);
    assert.equal(restored, frame);
    assert.deepEqual(
      await frame.evaluate(() => window.GuidePage.current().preferences.atlas),
      state,
    );
    assert.equal(
      await root.locator(".atlas-controls").count(),
      1,
      "Returning to atlas reuses one mounted controller",
    );
    assert.equal(
      await frame.locator("#" + id + "-detail").count(),
      1,
      "Returning retains one owned detail dialog",
    );
    collected.push({
      domain,
      currentMatrixRows: count,
      fortyRowBound: true,
      matrixAndRouteDetails: true,
      emptyAndRestore: true,
      sameFrame: true,
      stateIsolated: true,
      immediateColumnMove: moved.direction,
      viewSwitchClosesDetail: true,
      lazyControls: true,
      singleMountOnReturn: true,
    });
  }
  await route(page, "#/animals/products", "animals", "products");
  assert.equal(
    await animal.locator("#product-search").inputValue(),
    "__keep_product_query__",
  );
  await animal.locator("#product-search").fill("");
  await route(page, "#/animals/farming", "animals", "farming");
  assert.equal(
    await animal.locator("#animal-search").inputValue(),
    "__keep_farming_query__",
  );
  await animal.locator("#animal-search").fill("");
  return {
    animalPlanningMoved: true,
    atlasAndPlanningFiltersIndependent: true,
    nativeWoolInBothHouses: wool,
    atlases: collected,
  };
}
async function fishArithmetic(page) {
  const frame = await route(page, "#/processing/fish", "fish", "processing");
  const values = await frame.evaluate(() => {
    const page = window.GuideFishPage;
    const projection = page
      .application()
      .processing(page.preferences(), page.conditions());
    const row = projection.allRows.find(
      (row) =>
        row.inputId === "128" &&
        row.quality === 0 &&
        row.deviceId === "FishSmoker",
    );
    const bait = projection.allRows.find(
      (row) =>
        row.inputId === "128" &&
        row.quality === 0 &&
        row.deviceId === "BaitMaker",
    );
    if (!row || !bait) {
      throw Error("Native 128 ordinary smoker and bait maker routes required");
    }
    return {
      smoked: {
        raw: row.raw,
        sale: row.sale,
        net: row.net,
        gain: row.gain,
      },
      bait: {
        raw: bait.raw,
        sale: bait.sale,
        net: bait.net,
        gain: bait.gain,
      },
      stepCount: row.steps.length,
    };
  });
  assert.deepEqual(values.smoked, {
    raw: 200,
    sale: 400,
    net: 150,
    gain: -50,
  });
  assert.deepEqual(values.bait, {
    raw: 200,
    sale: 150,
    net: 150,
    gain: -50,
  });
  assert.equal(values.stepCount, 1);
  return {
    nativeFishId: "128",
    quality: 0,
    coalPrice: 250,
    independentExpected: true,
    ...values,
  };
}
async function continuousCorn(page) {
  const frame = await route(
    page,
    "#/crops/planting/summer",
    "planting",
    "planting",
  );
  await press(frame.locator("#season-summer-panel-all-tab"));
  const host = frame.locator("#season-summer-panel-all");
  const controls = host;
  await controls.locator(".planting-mode").selectOption("continuous-regrowth");
  await controls.locator(".planting-start-day").selectOption("1");
  await controls.locator(".planting-fertilizer").selectOption("none");
  const picker = controls.locator(".planting-device-picker");
  if (!(await picker.evaluate((node) => node.open))) {
    await press(picker.locator(":scope > summary"));
  }
  await press(picker.locator('[data-device-picker-action="none"]'));
  await picker.locator('.planting-device-option[value="raw"]').check();
  if (await picker.evaluate((node) => node.open)) {
    await press(picker.locator(":scope > summary"));
  }
  const samples = [];
  for (const [season, harvests, net, seeds] of [
    ["summer", 4, 50, 1],
    ["fall", 7, 350, 0],
    ["all", 5.5, 200, 0.5],
  ]) {
    await route(page, "#/crops/planting/" + season, "planting", "planting");
    await press(frame.locator("#season-" + season + "-panel-all-tab"));
    const actual = await frame.evaluate((season) => {
      const row = window.CropPage.query("seasonal", season).rows.find(
        (row) => row.plantingId === "487",
      );
      if (!row) {
        throw Error("Native corn seed 487 required");
      }
      return {
        harvests: row.harvests,
        net: row.net,
        raw: row.raw,
        seeds: row.seasonPlan.seeds,
        totalHarvests: row.seasonPlan.totals.harvests,
        totalSeeds: row.seasonPlan.totals.seeds,
      };
    }, season);
    assert.deepEqual(actual, {
      harvests,
      net,
      raw: net,
      seeds,
      totalHarvests: season === "all" ? 11 : harvests,
      totalSeeds: season === "all" ? 1 : seeds,
    });
    const cell = frame.locator(
      "#season-" +
        season +
        '-panel-all tr[data-plant-id="487"] td[data-column-id="net"]',
    );
    assert.equal(Number(await cell.getAttribute("data-sort-value")), net);
    samples.push({
      season,
      ...actual,
    });
  }
  return {
    nativeSeedId: "487",
    nativeItemId: "270",
    growthDays: 14,
    regrowDays: 4,
    seedCost: 150,
    baseSale: 50,
    samples,
    firstGrowthOnce: true,
    seedCostInPlantingSeason: true,
    allIsTwoSeasonAverage: true,
  };
}
async function partialContent(page) {
  const original = await route(page, "#/processing/fish", "fish", "processing");
  const saved = await original.evaluate(
    () => window.GuidePage.current().preferences.atlas,
  );
  async function select(all) {
    const picker = page.locator("#app-mod-picker");
    if (!(await picker.evaluate((node) => node.open))) {
      await press(picker.locator(":scope > summary"));
    }
    await press(page.locator(all ? "#app-mod-all" : "#app-mod-none"));
    if (!all) {
      await picker.locator('[data-content-pack="SVE"]').check();
    }
    await press(page.locator("#app-mod-apply"));
  }
  async function defaults(frame) {
    return frame.evaluate(() => {
      const result = GuidePage.processing();
      const supported = new Set(result.allRows.map((row) => row.deviceId));
      const ordered = [
        "FishSmoker",
        "Cornucopia_DeluxeSmoker",
        "BaitMaker",
        "19",
        "15",
        "Cornucopia_CompactMill",
      ].filter((id) => supported.has(id));
      return {
        state: result.state,
        selected: result.selectedDevices.map((device) => device.id),
        defaults: ordered,
      };
    });
  }
  await select(false);
  const partial = await route(page, "#/processing/fish", "fish", "processing");
  assert.notEqual(partial, original);
  const projection = await partial.evaluate(() => {
    const page = window.GuideFishPage;
    const result = page
      .application()
      .processing(page.preferences(), page.conditions());
    const facts = JSON.parse(
      document.getElementById("fish-processing-data").textContent,
    );
    return {
      packs: window.GUIDE_CONTENT_PACKS,
      state: window.GuidePage.current().preferences.atlas,
      rows: result.allRows.length,
      excludedMachineRows: result.allRows.filter((row) =>
        row.steps.some(
          (step) => facts.machines[step.machineId].contentPack === "AM",
        ),
      ).length,
    };
  });
  assert.deepEqual(projection.packs, ["SVE"]);
  assert(projection.rows > 0);
  assert.equal(projection.excludedMachineRows, 0);
  const partialDefaults = await defaults(partial);
  assert.deepEqual(
    new Set(partialDefaults.selected),
    new Set(partialDefaults.defaults),
  );
  assert.notEqual(
    partialDefaults.state.contextId,
    saved.contextId,
    "A different effective environment resets matrix defaults",
  );
  await select(true);
  const restored = await route(page, "#/processing/fish", "fish", "processing");
  assert.equal(restored, original);
  const fullDefaults = await defaults(restored);
  assert.deepEqual(
    new Set(fullDefaults.selected),
    new Set(fullDefaults.defaults),
  );
  assert.notEqual(
    fullDefaults.state.contextId,
    partialDefaults.state.contextId,
  );
  return {
    partialPacks: ["SVE"],
    partialRows: projection.rows,
    unselectedMachineRows: 0,
    effectiveEnvironmentDefaults: true,
    currentScopeMarkersPersisted: true,
    fullOwnerReused: true,
  };
}
async function timingDetails(page) {
  const frame = await route(page, "#/processing/fish", "fish", "processing");
  const host = frame.locator("#fish-processing-atlas");
  const value = await frame.evaluate(() => {
    const projection = window.GuidePage.processing();
    const rows = projection.allRows.filter((row) =>
      row.steps.some((step) => step.timing?.basis === "outdoors-dry"),
    );
    const row = rows.find((row) => row.steps.length === 1);
    if (!row) {
      throw Error("Actual conditional drying route required");
    }
    return {
      count: rows.length,
      id: row.id,
      name: row.name,
      work: row.work,
      indoorWork: row.indoorWork,
      note: row.timingNote,
      duration: row.duration,
      step: row.steps[0],
    };
  });
  assert.equal(value.count, 4);
  assert.equal(value.step.machineId, "Cornucopia_DryingRack");
  assert.equal(value.step.timing.indoorMultiplier, 2);
  assert.deepEqual(value.step.timing.pausedDuring, ["rain"]);
  assert(Math.abs(value.indoorWork - value.work * 2) < 1e-10);
  for (const text of ["室外", "室内", "雨"]) {
    assert((value.note + " " + value.duration).includes(text));
  }
  // The default fish equipment selection excludes the drying rack.
  const picker = host.locator(".atlas-devices");
  await picker.locator(":scope > summary").click();
  await picker
    .locator('[data-device-picker-option][value="Cornucopia_DryingRack"]')
    .check();
  await picker.locator(":scope > summary").press("Escape");
  await host.locator("[data-atlas-best]").uncheck();
  await host.locator("[data-atlas-search]").fill(value.name);
  await press(host.locator('[data-atlas-view="routes"]'));
  const button = host.locator(
    "button[data-atlas-route=" + JSON.stringify(value.id) + "]",
  );
  await press(button);
  const dialog = frame.locator("#fish-processing-atlas-detail");
  await dialog.waitFor({
    state: "visible",
  });
  const detail = await dialog.textContent();
  for (const text of ["室外", "室内", "雨"]) {
    assert(detail.includes(text));
  }
  await dialog.press("Escape");
  await host.locator("[data-atlas-search]").fill("");
  await press(host.locator('[data-atlas-view="compare"]'));
  return {
    nativeRecipeId: value.id,
    conditionalRoutes: value.count,
    explicitOutdoorsDryBasis: true,
    indoorMultiplier: 2,
    rainPauseReadable: true,
  };
}
async function disposeOwnedAtlases(page, identity) {
  const evidence = [];
  for (const kind of ["animals", "fish"]) {
    const id = "frame-" + identity.profile + "-" + kind;
    const host =
      kind === "animals" ? "animal-processing-atlas" : "fish-processing-atlas";
    const handle = await page.locator("#" + id).elementHandle();
    if (!handle) {
      continue;
    }
    const frame = await handle.contentFrame();
    await handle.dispose();
    const result = await frame.evaluate((host) => {
      const element = document.getElementById(host);
      const scope = element.querySelector(":scope > .guide-table-intro");
      if (!scope) {
        throw Error("Missing the mounted atlas scope note");
      }
      const mounted = element.childElementCount > 0;
      const dialog = document.getElementById(host + "-detail");
      if (!mounted) {
        throw Error("Disposal requires the actual mounted atlas");
      }
      window.GuidePage.dispose();
      return {
        mounted,
        disposed: window.GuidePage.isDisposed(),
        children: element.childElementCount,
        ownedDialogRemoved: !dialog.isConnected,
        ownedScopeRemoved: !scope.isConnected,
      };
    }, host);
    assert.deepEqual(result, {
      mounted: true,
      disposed: true,
      children: 0,
      ownedDialogRemoved: true,
      ownedScopeRemoved: true,
    });
    evidence.push({
      kind,
      ...result,
    });
  }
  assert.equal(evidence.length, 2);
  const accepted = report.checks.find(
    (check) =>
      check.protocol === identity.protocol &&
      check.profile === identity.profile &&
      check.device === identity.device &&
      check.name ===
        "animal planning placement and two isolated processing atlases",
  );
  assert(accepted?.passed);
  accepted.evidence.finalDisposal = evidence;
  save();
}
async function visuals(page, identity) {
  if (
    !only.some((id) => ["equipment", "atlases"].includes(id)) ||
    identity.protocol !== "http" ||
    identity.profile !== "modded"
  ) {
    return;
  }
  const directory = path.join(temporary, "visual");
  fs.mkdirSync(directory, {
    recursive: true,
  });
  for (const [name, hash, kind, view] of [
    ["equipment", "#/processing/devices", "processing", "devices"],
    ["animal-atlas", "#/processing/animals", "animals", "catalogue"],
    ["fish-atlas", "#/processing/fish", "fish", "processing"],
  ]) {
    const frame = await route(page, hash, kind, view);
    await frame.evaluate(() => scrollTo(0, 0));
    await paint(frame);
    const file = path.join(directory, identity.device + "-" + name + ".png");
    await page.screenshot({
      path: file,
    });
    report.screenshots.push({
      ...identity,
      view: name,
      path: file,
      inspection: "pending",
    });
    save();
  }
}
async function main() {
  assert.equal(process.platform, "win32");
  const handbookPaths = reportHandbookPaths(buildRoot, candidate);
  const server = http.createServer((request, response) => {
    if (request.url === "/favicon.ico") {
      response.statusCode = 204;
      return response.end();
    }
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (handbookPaths.has(pathname)) {
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      return response.end(bytes);
    }
    const report = standaloneReports.get(pathname);
    if (report) {
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      return response.end(report.bytes);
    }
    response.statusCode = 404;
    response.end();
  });
  const port = await listenHttp(server);
  const browser = await chromium.launch({
    executablePath: path.resolve(args.chrome),
    headless: true,
  });
  report.environment.chrome = browser.version();
  try {
    for (const protocol of selected.protocols) {
      for (const profile of selected.profiles) {
        for (const device of selected.devices) {
          const identity = {
            protocol,
            profile,
            device,
          };
          const context = await browser.newContext({
            viewport: {
              width: 1440,
              height: 960,
            },
            deviceScaleFactor: 1,
            locale: "zh-CN",
            timezoneId: "Asia/Shanghai",
          });
          const page = await context.newPage();
          page.on("pageerror", (error) => {
            report.pageErrors.push({
              ...identity,
              error: error.message,
            });
            save();
          });
          page.on("console", (message) => {
            if (message.type() === "error") {
              report.consoleErrors.push({
                ...identity,
                text: message.text(),
              });
              save();
            }
          });
          page.on("requestfailed", (request) => {
            if (request.failure()?.errorText !== "net::ERR_ABORTED") {
              report.failedRequests.push({
                ...identity,
                url: request.url(),
                error: request.failure()?.errorText,
              });
              save();
            }
          });
          try {
            await context.addInitScript(
              ({ packs, profile }) =>
                localStorage.setItem(
                  "stardew-guide-environment-v3",
                  JSON.stringify({
                    contentPacks: profile === "modded" ? packs : [],
                  }),
                ),
              {
                packs,
                profile,
              },
            );
            await page.goto(
              (protocol === "file"
                ? pathToFileURL(candidate).href
                : `http://127.0.0.1:${port}/index.html`) +
                "#/processing/devices",
              {
                waitUntil: "domcontentloaded",
                timeout: 60000,
              },
            );
            await route(page, "#/processing/devices", "processing", "devices");
            if (only.includes("professions")) {
              await check(
                identity,
                "all native profession effects and dependent choices",
                () => professions(page),
              );
            }
            if (only.includes("equipment")) {
              await check(
                identity,
                "equipment native recipes, materials, search and page lifecycle",
                () => equipment(page),
              );
            }
            if (only.includes("atlases")) {
              await check(
                identity,
                "animal planning placement and two isolated processing atlases",
                () => atlases(page),
              );
            }
            if (only.includes("fish-prices")) {
              await check(
                identity,
                "native fish smoker and flavored bait independent prices",
                () => fishArithmetic(page),
              );
            }
            if (profile === "vanilla" && only.includes("corn")) {
              await check(
                identity,
                "native continuous corn seasonal profit and two-season average",
                () => continuousCorn(page),
              );
            }
            if (profile === "modded" && only.includes("timing")) {
              await check(
                identity,
                "conditional drying work and weather restrictions are readable",
                () => timingDetails(page),
              );
            }
            if (profile === "modded" && only.includes("partial")) {
              await check(
                identity,
                "partial content projection preserves complete current atlas choices",
                () => partialContent(page),
              );
            }
            if (only.includes("device-fields")) {
              await check(
                identity,
                "explicit device field labels, selection values and real planning panels",
                () =>
                  deviceFields(page, {
                    ...identity,
                    origin: `http://127.0.0.1:${port}`,
                  }),
              );
            }
          } finally {
            try {
              const completed = report.checks.filter(
                (check) =>
                  check.protocol === identity.protocol &&
                  check.profile === identity.profile &&
                  check.device === identity.device,
              );
              const expected = only.filter((id) =>
                applicable(id, identity.profile),
              ).length;
              if (
                completed.length === expected &&
                completed.every((check) => check.passed)
              ) {
                await visuals(page, identity);
                if (only.includes("atlases")) {
                  await disposeOwnedAtlases(page, identity);
                }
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
    report.finishedAt = new Date().toISOString();
    report.status =
      report.checks.every((check) => check.passed) &&
      !report.pageErrors.length &&
      !report.consoleErrors.length &&
      !report.failedRequests.length
        ? "passed"
        : "failed";
    delete report.running;
    save();
  }
  if (report.status !== "passed") {
    process.exitCode = 1;
  }
  console.log(
    JSON.stringify({
      status: report.status,
      checks: report.checks.length,
      pageErrors: report.pageErrors.length,
      consoleErrors: report.consoleErrors.length,
      failedRequests: report.failedRequests.length,
    }),
  );
}
main().catch((error) => {
  report.status = "failed";
  report.failure = error.stack;
  save();
  console.error(error);
  process.exitCode = 1;
});
