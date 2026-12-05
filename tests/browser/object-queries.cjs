// Actual B13 query controls and unchanged numeric results, Windows Chrome only.
// No source overlays. Canonical expected seasons/ownership come from same-batch
// generated inputs, not displayed words, columns or inferred object identities.
"use strict";
const fs = require("node:fs");
const { readPages } = require("../helpers/table-pagination-browser.cjs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { listenHttp } = require("../helpers/listen-http.cjs");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  assert(
    process.argv[i]?.startsWith("--") &&
      process.argv[i + 1] &&
      !process.argv[i + 1].startsWith("--"),
  );
  args[process.argv[i].slice(2)] = process.argv[i + 1];
}
for (const name of [
  "candidate",
  "build-root",
  "output",
  "temp",
  "playwright",
  "chrome",
]) {
  assert.equal(typeof args[name], "string", "--" + name + " required");
}
const scope = args.scope || "all";
assert(["all", "query-filters"].includes(scope), "Unknown --scope");
const candidate = path.resolve(args.candidate);
const build = path.resolve(args["build-root"]);
const output = path.resolve(args.output);
const temp = path.resolve(args.temp);
const bytes = fs.readFileSync(candidate);
const profiles = readHandbook(candidate).profiles;
const { chromium } = require(path.resolve(args.playwright));
const seasons = ["spring", "summer", "fall", "winter"];
const packs = profiles.modded.contentPacks.map((pack) => pack.id);
const models = Object.fromEntries(
  Object.keys(profiles).map((profile) => [
    profile,
    JSON.parse(
      fs.readFileSync(path.join(build, profile, "work/results.json"), "utf8"),
    ),
  ]),
);
const block = (html, id) =>
  JSON.parse(
    html.match(
      new RegExp('<script\\b[^>]*id="' + id + '"[^>]*>([\\s\\S]*?)<\\/script>'),
    )[1],
  );
fs.mkdirSync(output, { recursive: true });
fs.mkdirSync(temp, { recursive: true });
const report = {
  schemaVersion: 1,
  scope,
  startedAt: new Date().toISOString(),
  artifact: { path: candidate, bytes: bytes.length, buildRoot: build },
  environment: {
    platform: process.platform,
    node: process.version,
    playwright: require(
      path.join(path.resolve(args.playwright), "package.json"),
    ).version,
    chromeExecutable: path.resolve(args.chrome),
    viewport: { width: 1920, height: 1080 },
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  },
  checks: [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
};
const save = () =>
  fs.writeFileSync(
    path.join(output, "chrome-object-queries.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
async function check(identity, name, action) {
  const evidence = await action();
  report.checks.push({ ...identity, name, status: "passed", evidence });
  save();
}
async function settled(page) {
  await page.waitForFunction(
    () => {
      const iframe = document.querySelector(
        "#app-content iframe:not([hidden])",
      );
      return (
        iframe &&
        document.querySelector("#app-loading")?.hidden &&
        iframe.contentWindow?.GuideConditionRuntime &&
        iframe.contentDocument?.documentElement?.dataset.appKind
      );
    },
    null,
    { timeout: 60000 },
  );
  const host = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  const frame = await host.contentFrame();
  await host.dispose();
  await frame
    .locator("body")
    .evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
  return frame;
}
async function route(page, hash) {
  await page.evaluate((hash) => (location.hash = hash), hash);
  return settled(page);
}
async function selected(frame, id, value) {
  const control = frame.locator("#" + id);
  if ((await control.getAttribute("role")) === "combobox") {
    await control.click();
    const popup = await control.getAttribute("aria-controls");
    await frame
      .locator(
        "#" + popup + " [data-guide-choice-id=" + JSON.stringify(value) + "]",
      )
      .click();
  } else {
    await control.selectOption(value);
  }
  await frame
    .locator("body")
    .evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
}
const sameSet = (actual, expected, message) =>
  assert.deepEqual([...actual].sort(), [...expected].sort(), message);
const captureSeasons = (fish, allowed) =>
  seasons.filter((season) =>
    fish.habitats.some(
      (habitat) =>
        !habitat.magic &&
        allowed.has(habitat.contentPack) &&
        habitat.seasons.includes(season),
    ),
  );
async function pondValues(frame, mode) {
  return readPages(
    frame,
    frame.locator(mode === "economy" ? "#pond-table" : "#pond-material-table"),
    (rows) =>
      rows.evaluateAll((rows) =>
        rows.map((row) => ({
          id:
            row.dataset.fishId +
            (row.dataset.materialId ? "|" + row.dataset.materialId : ""),
          fishId: row.dataset.fishId,
          cells: [...row.querySelectorAll("td[data-key]")].map((cell) => [
            cell.dataset.key,
            cell.dataset.value,
            cell.textContent,
          ]),
        })),
      ),
  );
}
function unchangedRows(actual, baseline, expected) {
  sameSet(
    actual.map((row) => row.id),
    expected,
    "Exact retained query row identities",
  );
  const source = new Map(baseline.map((row) => [row.id, row]));
  for (const row of actual) {
    assert.deepEqual(
      row.cells,
      source.get(row.id).cells,
      "Filtering preserves all retained values: " + row.id,
    );
  }
}
async function crops(page, identity) {
  const source = new Map(
    models[identity.baseProfile].plants.map((plant) => [
      plant.seed,
      plant.seasons,
    ]),
  );
  const summary = [];
  for (const [view, routeName] of [
    ["year-round", "year"],
    ["honey", "honey"],
    ["aging", "aging"],
  ]) {
    const frame = await route(page, "#/crops/" + routeName);
    const section = frame.locator("#" + view);
    const select = section.locator(".guide-object-season-select");
    assert(await select.isVisible());
    await select.selectOption("all");
    const search = section.locator("input.filter");
    if (await search.count()) {
      await search.fill("");
    }
    const catalogue = await frame.evaluate(() => window.CropPage.catalogue);
    const plantMetadata = new Map(
      catalogue.plants.map((plant) => [plant.id, plant]),
    );
    const selection = (field, ids) =>
      pickIds(page, section.locator('[data-query-field="' + field + '"]'), ids);
    for (const field of ["sources", "kinds", "produceTypes"]) {
      await selection(
        field,
        catalogue[field].map((item) => item.id),
      );
    }
    const snapshot = () =>
      readPages(
        frame,
        section.locator(
          "table[data-planting-table-role=" + JSON.stringify(view) + "]",
        ),
        (rows) =>
          rows.evaluateAll(
            (rows, view) =>
              rows
                .filter((row) =>
                  view === "aging"
                    ? row.dataset.sourcePlantingId
                    : row.dataset.plantId,
                )
                .map((row) => ({
                  key:
                    view === "aging"
                      ? row.dataset.entityId
                      : row.dataset.plantId,
                  id:
                    view === "aging"
                      ? row.dataset.sourcePlantingId
                      : row.dataset.plantId,
                  seasons: JSON.parse(row.dataset.applicableSeasons),

                  cells: [...row.cells].map((cell) => [
                    cell.getAttribute("data-sort-value"),
                    cell.textContent,
                  ]),
                })),
            view,
          ),
      );
    const baseline = await snapshot();
    assert(baseline.length > 0, view + " has actual records");
    assert.equal(
      new Set(baseline.map((row) => row.key)).size,
      baseline.length,
      view + " has distinct stable row identities",
    );
    const original = new Map(baseline.map((row) => [row.key, row]));
    for (const row of baseline) {
      assert(source.has(row.id), view + " stable source ID exists: " + row.id);
      sameSet(
        row.seasons,
        source.get(row.id),
        view + " seasons come from explicit source",
      );
    }
    let tested = 0;
    for (const season of seasons) {
      const hash = await page.evaluate(() => location.hash);
      await select.selectOption(season);
      const actual = await snapshot();
      assert.equal(
        await page.evaluate(() => location.hash),
        hash,
        "Object query does not navigate to a seasonal income route",
      );
      sameSet(
        actual.map((row) => row.key),
        baseline
          .filter((row) => source.get(row.id).includes(season))
          .map((row) => row.key),
        view + " selects the object season by stable planting ID",
      );
      for (const row of actual) {
        assert.deepEqual(
          row.cells,
          original.get(row.key).cells,
          view + " query preserves all cells",
        );
      }
      tested++;
    }
    if (await search.count()) {
      await search.fill("__query_no_match__");
      assert.equal(
        (await snapshot()).length,
        0,
        view + " search intersects season",
      );
      await search.fill("");
    }
    await select.selectOption("spring");
    await selection("sources", []);
    assert.equal(
      (await snapshot()).length,
      0,
      view + " an empty source multi-selection produces zero results",
    );
    const selectedSources = catalogue.sources
      .slice(0, 2)
      .map((item) => item.id);
    await selection("sources", selectedSources);
    sameSet(
      (await snapshot()).map((row) => row.key),
      baseline
        .filter(
          (row) =>
            selectedSources.includes(plantMetadata.get(row.id).pack) &&
            source.get(row.id).includes("spring"),
        )
        .map((row) => row.key),
      view + " multiple stable sources intersect object season",
    );
    await selection(
      "sources",
      catalogue.sources.map((item) => item.id),
    );
    await select.selectOption("all");
    const kinds = ["crop", "fruit-tree"];
    await selection("kinds", kinds);
    sameSet(
      (await snapshot()).map((row) => row.key),
      baseline
        .filter((row) => kinds.includes(plantMetadata.get(row.id).kindId))
        .map((row) => row.key),
      view + " multiple planting types use explicit kind IDs",
    );
    await selection(
      "kinds",
      catalogue.kinds.map((item) => item.id),
    );
    const produceTypes = ["category:-75", "category:-79"].filter((id) =>
      catalogue.produceTypes.some((type) => type.id === id),
    );
    assert(produceTypes.length);
    await selection("produceTypes", produceTypes);
    sameSet(
      (await snapshot()).map((row) => row.key),
      baseline
        .filter((row) =>
          plantMetadata
            .get(row.id)
            .produceTypeIds.some((id) => produceTypes.includes(id)),
        )
        .map((row) => row.key),
      view + " native produce category OR selection",
    );
    await selection(
      "produceTypes",
      catalogue.produceTypes.map((item) => item.id),
    );
    assert.equal(
      await section.locator('[data-query-field="seeds"]').count(),
      0,
      "Seed selector is removed, not hidden",
    );
    assert(
      !Object.hasOwn(
        (await frame.evaluate(() => window.GuidePage.current())).preferences
          .groups[view],
        "seeds",
      ),
    );
    const filterOrder = await section
      .locator('[data-role="planting-controls"]')
      .evaluate((controls) => {
        const filters = controls.querySelector(
          '[data-guide-control-group="filters"]',
        );
        const body = filters.querySelector(".guide-control-body");
        const shown = [...body.children].filter(
          (node) => node.tagName !== "OUTPUT" && node.getClientRects().length,
        );
        const search = controls.querySelector(
          '[data-role="planting-search-host"]',
        );
        return {
          sourceFirst: shown[0]?.dataset.queryField === "sources",
          seasonSecond: shown[1]?.classList.contains(
            "guide-object-season-filter",
          ),
          searchLast: shown.at(-1) === search,
          resetInHeading: !!filters.querySelector(
            ".guide-control-heading [data-guide-filter-reset]",
          ),
        };
      });
    assert(
      filterOrder.sourceFirst &&
        filterOrder.seasonSecond &&
        filterOrder.searchLast &&
        filterOrder.resetInHeading,
      view +
        " source first, season second, search last and reset in group heading",
    );
    const restored = await snapshot();
    for (const row of restored) {
      assert.deepEqual(
        row.cells,
        original.get(row.key).cells,
        view + " all new filters retain original cell values",
      );
    }
    await select.selectOption("summer");
    summary.push({
      view,
      records: baseline.length,
      singleSeasons: tested,
      valuesUnchanged: true,
      sourceAndTypeMultiSelection: true,
      seedFilterRemoved: true,
      emptySelection: true,
      sourceSeasonSearchOrder: true,
    });
  }
  const frame = await route(page, "#/crops/honey");
  assert.equal(
    await frame.locator("#honey .guide-object-season-select").inputValue(),
    "summer",
    "Cache restores current per-view selection",
  );
  await page.reload({ waitUntil: "domcontentloaded" });
  const reloaded = await settled(page);
  assert.equal(
    await reloaded.locator("#honey .guide-object-season-select").inputValue(),
    "summer",
    "Refresh restores the current schema",
  );
  return { views: summary, cacheAndRefresh: true };
}
async function ponds(page, identity, { partial = false } = {}) {
  const fish = block(profiles[identity.baseProfile].pages.fish, "fish-data");
  const data = block(profiles[identity.baseProfile].pages.fish, "pond-data");
  const allowed = new Set(partial ? ["V", "MC"] : ["V", ...packs]);
  const source = new Map(
    fish.map((record) => [record.id, captureSeasons(record, allowed)]),
  );
  let frame = await route(page, "#/fish/ponds");
  await selected(frame, "pond-season", "all");
  await frame.locator("#pond-search").fill("");
  const economy = await pondValues(frame, "economy");
  await frame.locator("#pond-materials-tab").click();
  await selected(frame, "pond-material-item", "all");
  await frame.locator("#pond-material-search").fill("");
  const materials = await pondValues(frame, "materials");
  await frame.locator("#pond-economy-tab").click();
  assert(
    economy.some((row) => row.fishId === "151") &&
      economy.some((row) => row.fishId === "136"),
  );
  const pool = await frame.evaluate(() =>
    JSON.stringify(window.GuideFishContent.allFish),
  );
  for (const season of seasons) {
    await selected(frame, "pond-season", season);
    assert.equal(
      await frame.locator("#pond-material-season").inputValue(),
      season,
      "One shared selector value",
    );
    const ids = new Set(
      economy
        .filter((row) => source.get(row.fishId).includes(season))
        .map((row) => row.fishId),
    );
    unchangedRows(await pondValues(frame, "economy"), economy, [...ids]);
    await frame.locator("#pond-materials-tab").click();
    unchangedRows(
      await pondValues(frame, "materials"),
      materials,
      materials.filter((row) => ids.has(row.fishId)).map((row) => row.id),
    );
    await frame.locator("#pond-economy-tab").click();
  }
  assert.equal(
    await frame.evaluate(() => JSON.stringify(window.GuideFishContent.allFish)),
    pool,
    "Query leaves the complete competition pool unchanged",
  );
  await selected(frame, "pond-season", "winter");
  await frame
    .locator("#pond-search")
    .fill(fish.find((row) => row.id === "151").name);
  await frame
    .locator('#pond-body tr[data-fish-id="151"] td[data-column-id=name] button')
    .click();
  assert(await frame.locator("#pond-dialog").isVisible());
  const detail = await frame.locator("#pond-detail-body").innerHTML();
  const title = await frame.locator("#pond-title").textContent();
  await frame.locator("#pond-dialog > .guide-dialog-close").click();
  await frame.locator("#pond-search").fill("");
  await selected(frame, "pond-season", "spring");
  assert.equal(await frame.locator("#pond-title").textContent(), title);
  assert.equal(await frame.locator("#pond-detail-body").innerHTML(), detail);
  const objects = new Map(data.fish.map((fish) => [fish.id, fish]));
  const searchMatches = (season) =>
    economy
      .filter(
        (row) =>
          source.get(row.fishId).includes(season) &&
          [
            objects.get(row.fishId).name,
            objects.get(row.fishId).en,
            objects.get(row.fishId).pack,
          ]
            .join(" ")
            .toLowerCase()
            .includes("squid"),
      )
      .map((row) => row.fishId);
  await frame.locator("#pond-search").fill("Squid");
  sameSet(
    (await pondValues(frame, "economy")).map((row) => row.fishId),
    searchMatches("spring"),
    "Season and search intersect across all current fish names",
  );
  await selected(frame, "pond-season", "winter");
  sameSet(
    (await pondValues(frame, "economy")).map((row) => row.fishId),
    searchMatches("winter"),
    "A search matches every supported squid name, including Midnight Squid",
  );
  await frame.locator("#pond-search").fill("");
  await frame.locator("#pond-materials-tab").click();
  await selected(frame, "pond-material-season", "summer");
  assert.equal(await frame.locator("#pond-season").inputValue(), "summer");
  await frame.locator("#pond-economy-tab").click();
  await route(page, "#/animals/farming");
  frame = await route(page, "#/fish/ponds");
  assert.equal(
    await frame.locator("#pond-season").inputValue(),
    "summer",
    "Cached query restores one owner",
  );
  await page.reload({ waitUntil: "domcontentloaded" });
  frame = await settled(page);
  assert.equal(await frame.locator("#pond-season").inputValue(), "summer");
  assert.equal(
    await frame.locator("#pond-material-season").inputValue(),
    "summer",
  );
  const saved = await frame.evaluate(
    (profile) =>
      JSON.parse(localStorage.getItem("stardew-guide-fish-v9:" + profile)),
    data.snapshot.profile,
  );
  assert.equal(saved.schemaVersion, 9);
  assert.equal(saved.pondSeason, "summer");
  if (partial) {
    await selected(frame, "pond-season", "spring");
    assert.equal(
      (await pondValues(frame, "economy")).filter((row) => row.fishId === "698")
        .length,
      0,
      "Disabled ES habitat cannot add spring to sturgeon",
    );
    await selected(frame, "pond-season", "winter");
    assert.equal(
      (await pondValues(frame, "economy")).filter((row) => row.fishId === "698")
        .length,
      1,
    );
  }
  return {
    fish: economy.length,
    materials: materials.length,
    seasonQueries: 4,
    sharedKey: "stardew-guide-fish-v9:" + data.snapshot.profile,
    partial,
    unchangedValues: true,
    cacheAndRefresh: true,
  };
}
async function animals(page, identity, { partial = false } = {}) {
  const data = block(
    profiles[identity.baseProfile].pages.animals,
    "animal-data",
  );
  const houses = new Map(
    data.animals.map((animal) => [animal.id, animal.House]),
  );
  const baseOwners = new Set(
    block(profiles.vanilla.pages.animals, "animal-data").animals.map(
      (animal) => animal.id,
    ),
  );
  const products = data.products.filter(
    (product) =>
      !partial ||
      (["V", "MC"].includes(product.contentPack) &&
        product.animalIds.some((id) => baseOwners.has(id))),
  );
  const expected = new Map(
    products.map((product) => {
      assert(Array.isArray(product.animalIds) && product.animalIds.length);
      for (const id of product.animalIds) {
        assert(houses.has(id), "Product owner is a known stable animal ID");
      }
      const owners = product.animalIds.filter(
        (id) => !partial || baseOwners.has(id),
      );
      return [product.id, owners.map((id) => houses.get(id))];
    }),
  );
  const frame = await route(page, "#/animals/products");
  await selected(frame, "house", "all");
  await selected(frame, "product-quality", "0");
  await frame.locator("#product-search").fill("");
  assert.equal(await frame.locator("#positive").count(), 0);
  const values = () =>
    readPages(frame, frame.locator("#product-table"), (rows) =>
      rows.evaluateAll((rows) =>
        rows.map((row) => ({
          id: row.dataset.recordId,
          item: JSON.parse(row.dataset.recordId)[0],
          cells: [
            ...row.querySelectorAll(
              [
                '[data-animal-field="raw"]',
                '[data-animal-field="net"]',
                '[data-animal-field="gain"]',
                '[data-animal-field="work"]',
              ].join(","),
            ),
          ].map((cell) => [
            cell.dataset.animalField,
            cell.dataset.sortValue,
            cell.textContent,
          ]),
        })),
      ),
    );
  const baseline = await values();
  assert(baseline.length);
  sameSet(
    new Set(baseline.map((row) => row.item)),
    products.map((product) => product.id),
    "All current available products have rows; excluded content owners do not add products",
  );
  const summary = [];
  const sourcePicker = frame.locator("#products-source-picker");
  const productPacks = new Map(
    data.products.map((product) => [product.id, product.contentPack]),
  );
  const sourceIds = await sourcePicker
    .locator(".animal-source")
    .evaluateAll((inputs) => inputs.map((input) => input.value));
  assert(sourceIds.includes("V"));
  for (const ids of [[], sourceIds.slice(0, 1), sourceIds.slice(0, 2)]) {
    await sourcePicker.locator("summary").click();
    await sourcePicker.locator('[data-device-picker-action="none"]').click();
    for (const id of ids) {
      await sourcePicker.locator('.animal-source[value="' + id + '"]').check();
    }
    await page.keyboard.press("Escape");
    unchangedRows(
      await values(),
      baseline,
      baseline
        .filter((row) => ids.includes(productPacks.get(row.item)))
        .map((row) => row.id),
    );
  }
  await sourcePicker.locator("summary").click();
  await sourcePicker.locator('[data-device-picker-action="all"]').click();
  await page.keyboard.press("Escape");
  unchangedRows(
    await values(),
    baseline,
    baseline.map((row) => row.id),
  );
  for (const house of ["Coop", "Barn"]) {
    await selected(frame, "house", house);
    const actual = await values();
    unchangedRows(
      actual,
      baseline,
      baseline
        .filter((row) => expected.get(row.item).includes(house))
        .map((row) => row.id),
    );
    summary.push({ house, rows: actual.length });
    const farming = await route(page, "#/animals/farming");
    assert.equal(
      await farming.locator("#house").inputValue(),
      house,
      "Both animal views share the current building",
    );
    await route(page, "#/animals/products");
    assert.equal(await frame.locator("#house").inputValue(), house);
  }
  await selected(frame, "house", "Coop");
  assert(
    (await values()).some((row) => row.item === "176"),
    "Coop includes chicken eggs",
  );
  assert(
    !(await values()).some((row) => row.item === "184"),
    "Coop excludes cow milk",
  );
  await frame.locator("#product-search").fill("__query_no_match__");
  assert.equal((await values()).length, 0);
  await frame.locator("#product-search").fill("");
  await selected(frame, "house", "Barn");
  assert((await values()).some((row) => row.item === "184"));
  assert((await values()).some((row) => row.item === "430"));
  const devices = frame.locator("#animal-device-picker");
  await devices.locator("summary").click();
  await devices.locator('[data-device-picker-action="none"]').click();
  await page.keyboard.press("Escape");
  const direct = await values();
  unchangedRows(
    direct,
    baseline,
    baseline
      .filter(
        (row) =>
          expected.get(row.item).includes("Barn") &&
          JSON.parse(row.id)[2] === null,
      )
      .map((row) => row.id),
  );
  assert(
    direct.every((row) => JSON.parse(row.id)[2] === null),
    "No selected equipment keeps only direct product rows",
  );
  await devices.locator("summary").click();
  await devices.locator('[data-device-picker-action="all"]').click();
  await page.keyboard.press("Escape");
  await selected(frame, "house", "all");
  unchangedRows(
    await values(),
    baseline,
    baseline.map((row) => row.id),
  );
  await selected(frame, "house", "Coop");
  const beforeClear = await frame.evaluate(
    () => window.GuidePage.current().preferences,
  );
  await frame.locator("#animal-reset-filters").click();
  const afterClear = await frame.evaluate(
    () => window.GuidePage.current().preferences,
  );
  for (const field of [
    "planning",
    "devices",
    "sorts",
    "columns",
    "visibleColumns",
  ]) {
    assert.deepEqual(
      afterClear[field],
      beforeClear[field],
      "Filter clear preserves " + field,
    );
  }
  assert.equal(await frame.locator("#animal-reset").count(), 0);
  assert.equal(await frame.locator("#house").inputValue(), "all");
  unchangedRows(
    await values(),
    baseline,
    baseline.map((row) => row.id),
  );
  return {
    products: products.length,
    houses: summary,
    partial,
    allAndFilterClearRestored: true,
    noEquipmentDirectRows: direct.length,
    searchIntersection: true,
    numericCellsUnchanged: true,
  };
}
// Narrow maintenance acceptance: existing real-product driver and reporting,
// without unrelated navigation, probability, numeric-rule or timing matrices.
async function filterStyle(picker, select) {
  const reference = await select.evaluate((node) => {
    const style = getComputedStyle(node);
    return {
      style: Object.fromEntries(
        [
          "fontFamily",
          "fontSize",
          "fontWeight",
          "lineHeight",
          "color",
          "backgroundColor",
          "borderTopWidth",
          "borderTopStyle",
          "borderTopColor",
          "borderRadius",
          "paddingTop",
          "paddingRight",
          "paddingBottom",
          "paddingLeft",
          "boxSizing",
        ].map((key) => [key, style[key]]),
      ),
      height: node.getBoundingClientRect().height,
    };
  });
  const actual = await picker.evaluate((node) => {
    const value = node.querySelector("[data-device-picker-value]");
    const label = node.querySelector(".device-picker-filter-label");
    const summary = node.querySelector("summary");
    if (!value || !label) {
      return null;
    }
    const style = getComputedStyle(value);
    const arrow = getComputedStyle(value, "::after");
    return {
      filterClass: node.classList.contains("device-picker-filter"),
      deviceClass: node.classList.contains("machine-picker"),
      style: Object.fromEntries(
        [
          "fontFamily",
          "fontSize",
          "fontWeight",
          "lineHeight",
          "color",
          "backgroundColor",
          "borderTopWidth",
          "borderTopStyle",
          "borderTopColor",
          "borderRadius",
          "paddingTop",
          "paddingRight",
          "paddingBottom",
          "paddingLeft",
          "boxSizing",
        ].map((key) => [key, style[key]]),
      ),
      height: value.getBoundingClientRect().height,
      labelOutside:
        label.parentElement === summary &&
        !value.contains(label) &&
        label.getBoundingClientRect().right <=
          value.getBoundingClientRect().left,
      marker: getComputedStyle(summary).listStyleType,
      arrow: {
        content: arrow.content,
        borderRightWidth: arrow.borderRightWidth,
        borderBottomWidth: arrow.borderBottomWidth,
      },
      closed: !node.open,
    };
  });
  assert(
    actual &&
      actual.filterClass &&
      !actual.deviceClass &&
      actual.labelOutside &&
      actual.closed,
    "Ordinary filter has an external label and closed value box",
  );
  assert.equal(actual.marker, "none", "Old disclosure triangle is removed");
  assert.equal(actual.arrow.content, '""');
  assert.equal(actual.arrow.borderRightWidth, "1px");
  assert.equal(actual.arrow.borderBottomWidth, "1px");
  assert.deepEqual(
    actual.style,
    reference.style,
    "Filter value matches neighbouring ordinary select styles",
  );
  assert(
    Math.abs(actual.height - reference.height) < 0.1,
    "Filter matches neighbouring select height",
  );
  return {
    style: actual.style,
    height: actual.height,
    labelOutside: true,
    rightArrow: true,
  };
}
async function pickIds(page, picker, ids) {
  if (!(await picker.evaluate((node) => node.open))) {
    await picker.locator("summary").click();
  }
  if (ids.length === 0) {
    await picker.locator('[data-device-picker-action="none"]').click();
  } else {
    const available = await picker
      .locator("[data-device-picker-option]")
      .evaluateAll((inputs) => inputs.map((input) => input.value));
    if (
      ids.length === available.length &&
      available.every((id) => ids.includes(id))
    ) {
      await picker.locator('[data-device-picker-action="all"]').click();
    } else {
      await picker.locator('[data-device-picker-action="none"]').click();
      for (const id of ids) {
        await picker
          .locator(
            "[data-device-picker-option][value=" + JSON.stringify(id) + "]",
          )
          .check();
      }
    }
  }
  await page.keyboard.press("Escape");
}
async function cropFilterScope(page) {
  let frame = await route(page, "#/crops/planting/spring");
  await frame.locator('#season-spring button[data-panel="all"]').click();
  const host = frame.locator(
    '#season-spring [data-role="planting-controls"][data-table-role="seasonal"]',
  );
  const catalogue = await frame.evaluate(() => window.CropPage.catalogue);
  const plants = new Map(catalogue.plants.map((plant) => [plant.id, plant]));
  const snapshot = () =>
    readPages(
      frame,
      frame.locator(
        "#season-spring-panel-all table[data-planting-table-role=seasonal]",
      ),
      (rows) =>
        rows.evaluateAll((rows) =>
          rows.map((row) => ({
            id: row.dataset.plantId,
            cells: [...row.cells].map((cell) => [
              cell.dataset.sortValue,
              cell.textContent,
            ]),
          })),
        ),
    );
  const baseline = await snapshot();
  assert(baseline.length);
  const styles = [];
  for (const field of ["sources", "kinds", "produceTypes"]) {
    const picker = host.locator('[data-query-field="' + field + '"]');
    styles.push({
      field,
      ...(await filterStyle(picker, host.locator("select").first())),
    });
    await pickIds(page, picker, []);
    assert.deepEqual(
      await snapshot(),
      [],
      "An empty " + field + " multi-selection has no matches",
    );
    const ids = catalogue[field].slice(0, 2).map((item) => item.id);
    await pickIds(page, picker, ids);
    const expected = baseline.filter((row) => {
      const plant = plants.get(row.id);
      return field === "sources"
        ? ids.includes(plant.pack)
        : field === "kinds"
          ? ids.includes(plant.kindId)
          : plant.produceTypeIds.some((id) => ids.includes(id));
    });
    unchangedRows(
      await snapshot(),
      baseline,
      expected.map((row) => row.id),
    );
    await pickIds(
      page,
      picker,
      catalogue[field].map((item) => item.id),
    );
  }
  const selectedSources = catalogue.sources.slice(0, 2).map((item) => item.id);
  await pickIds(
    page,
    host.locator('[data-query-field="sources"]'),
    selectedSources,
  );
  assert(
    await host.evaluate((node) => {
      const filters = node.querySelector(
        '[data-guide-control-group="filters"]',
      );
      const shown = [
        ...filters.querySelector(".guide-control-body").children,
      ].filter(
        (child) => child.tagName !== "OUTPUT" && child.getClientRects().length,
      );
      return (
        shown.at(-1)?.dataset.role === "planting-search-host" &&
        !!filters.querySelector(
          ".guide-control-heading [data-guide-filter-reset]",
        )
      );
    }),
    "Search ends the filter fields and reset belongs to the group heading",
  );
  const savedIds = (await snapshot()).map((row) => row.id);
  frame = await route(page, "#/crops/aging");
  assert.equal(
    await frame.locator('[data-query-field="seeds"]').count(),
    0,
    "Seed selector does not exist anywhere in crop DOM",
  );
  const state = await frame.evaluate(
    () => window.GuidePage.current().preferences,
  );
  assert.equal(state.schemaVersion, 10);
  for (const group of Object.values(state.groups)) {
    assert(!Object.hasOwn(group, "seeds"));
  }
  assert.match(
    await frame.evaluate(() => window.GuidePage.storageKey),
    /^stardew-guide-crops-v10:/,
  );
  const agingStyle = await filterStyle(
    frame.locator('#aging [data-query-field="sources"]'),
    frame.locator("#aging select").first(),
  );
  frame = await route(page, "#/crops/planting/spring");
  sameSet(
    (await snapshot()).map((row) => row.id),
    savedIds,
    "Cache restores current multi-selection",
  );
  await page.reload({ waitUntil: "domcontentloaded" });
  frame = await settled(page);
  sameSet(
    (await snapshot()).map((row) => row.id),
    savedIds,
    "Current v5 selection survives refresh",
  );
  return {
    records: baseline.length,
    styles,
    agingStyle,
    seedSelectorRemoved: true,
    currentV10CacheAndRefresh: true,
    searchLast: true,
    resetInHeading: true,
    numericCellsUnchanged: true,
  };
}
async function processingFilterScope(page) {
  let frame = await route(page, "#/processing/crops/spring");
  await frame
    .locator('#priority-spring [data-processing-view="compare"]')
    .click();
  const host = frame.locator("#priority-spring .priority-controls");
  const catalogue = await frame.evaluate(() =>
    JSON.parse(
      document.getElementById("processing-catalogue-data").textContent,
    ),
  );
  const plants = new Map(catalogue.plants.map((plant) => [plant.id, plant]));
  const snapshot = () =>
    readPages(frame, frame.locator("#priority-spring-matrix"), (rows) =>
      rows.evaluateAll((rows) =>
        rows.map((row) => ({
          id: JSON.stringify([row.dataset.plantingId, row.dataset.itemId]),
          plantingId: row.dataset.plantingId,
          itemId: row.dataset.itemId,
          cells: [...row.cells].map((cell) => [
            cell.dataset.sortValue,
            cell.textContent,
          ]),
        })),
      ),
    );
  const baseline = await snapshot();
  assert(baseline.length);
  const styles = [];
  for (const field of ["sources", "kinds", "produceTypes"]) {
    const picker = host.locator('[data-processing-filter="' + field + '"]');
    styles.push({
      field,
      ...(await filterStyle(picker, host.locator("select").first())),
    });
    await pickIds(page, picker, []);
    assert.deepEqual(await snapshot(), []);
    const ids = catalogue[field].slice(0, 2).map((item) => item.id);
    await pickIds(page, picker, ids);
    const expected = baseline.filter((row) => {
      const plant = plants.get(row.plantingId);
      return field === "sources"
        ? ids.includes(plant.pack)
        : field === "kinds"
          ? ids.includes(plant.kindId)
          : plant.produceTypesByItem[row.itemId].some((id) => ids.includes(id));
    });
    unchangedRows(
      await snapshot(),
      baseline,
      expected.map((row) => row.id),
    );
    await pickIds(
      page,
      picker,
      catalogue[field].map((item) => item.id),
    );
  }
  assert.equal(
    await frame.locator('[data-processing-filter="plants"]').count(),
    0,
    "Seed selector does not exist in processing DOM",
  );
  assert(
    await host.evaluate((node) =>
      (() => {
        const group = node.querySelector(
          '[data-guide-control-group="filters"]',
        );
        const body = group?.querySelector(".guide-control-body");
        const recommendation = body
          ?.querySelector(".priority-best-only")
          ?.closest("label");
        if (!body || !recommendation) {
          return false;
        }
        const fields = [...body.children].filter((child) =>
          child.matches("label,input,select,[data-processing-filter]"),
        );
        return (
          fields.at(-1) === recommendation &&
          !!group.querySelector(
            ".guide-control-heading [data-guide-filter-reset]",
          )
        );
      })(),
    ),
    "Recommendation is the final business field and reset remains in the group heading",
  );
  const selectedSources = catalogue.sources.slice(0, 2).map((item) => item.id);
  await pickIds(
    page,
    host.locator('[data-processing-filter="sources"]'),
    selectedSources,
  );
  const savedIds = (await snapshot()).map((row) => row.id);
  await frame
    .locator('#priority-spring [data-processing-view="routes"]')
    .click();
  const routes = await readPages(
    frame,
    frame.locator("#priority-spring-routes"),
    (rows) =>
      rows.evaluateAll((rows) => rows.map((row) => row.dataset.plantingId)),
  );
  assert(
    routes.length &&
      routes.every((id) => selectedSources.includes(plants.get(id).pack)),
  );
  await frame
    .locator('#priority-spring [data-processing-view="compare"]')
    .click();
  await route(page, "#/fish/prices");
  frame = await route(page, "#/processing/crops/spring");
  sameSet(
    (await snapshot()).map((row) => row.id),
    savedIds,
  );
  await page.reload({ waitUntil: "domcontentloaded" });
  frame = await settled(page);
  sameSet(
    (await snapshot()).map((row) => row.id),
    savedIds,
  );
  const state = await frame.evaluate(
    () => window.GuidePage.current().preferences,
  );
  assert.equal(state.schemaVersion, 8);
  assert(!Object.hasOwn(state.filters, "plants"));
  assert.match(
    await frame.evaluate(() => window.GuidePage.storageKey),
    /^stardew-guide-processing-v8:/,
  );
  return {
    records: baseline.length,
    styles,
    seedSelectorRemoved: true,
    sourceSelectionSharedByRoutesAndMatrix: true,
    currentV8CacheAndRefresh: true,
    recommendationIsLastBusinessField: true,
    resetRemainsInGroupHeader: true,
    numericCellsUnchanged: true,
  };
}
async function otherSourceFilterScope(page) {
  const result = [];
  for (const { hash, picker, select, table } of [
    {
      hash: "#/fish/prices",
      picker: "#pack details",
      select: "#season",
      table: "#raw-fish-table",
    },
    {
      hash: "#/animals/farming",
      picker: "#farming-source-picker",
      select: "#house",
      table: "#animal-table",
    },
  ]) {
    const frame = await route(page, hash);
    const control = frame.locator(picker);
    const styles = await filterStyle(control, frame.locator(select));
    const idsInTable = () =>
      readPages(frame, frame.locator(table), (rows) =>
        rows.evaluateAll((rows) => rows.map((row) => row.dataset.recordId)),
      );
    const before = await idsInTable();
    assert(before.length > 0 && before.every(Boolean));
    const ids = await control
      .locator("[data-device-picker-option]")
      .evaluateAll((inputs) => inputs.map((input) => input.value));
    await pickIds(page, control, []);
    assert.deepEqual(await idsInTable(), []);
    await pickIds(page, control, ids);
    assert.deepEqual(await idsInTable(), before);
    result.push({
      hash,
      styles,
      emptyAndAllSelection: true,
      records: before.length,
    });
  }
  return {
    mainFilters: result,
    fishDetails: await fishDetailFilterScope(page),
  };
}
async function fishDetailFilterScope(page) {
  const result = [];
  let siteStyle;
  for (const entry of [
    {
      hash: "#/fish/prices",
      dialog: "#habitat-dialog",
      search: "#habitat-search",
      rows: "#habitat-body tr",
      kind: "habitats",
    },
    {
      hash: "#/fish/smoking",
      dialog: "#habitat-dialog",
      search: "#habitat-search",
      rows: "#habitat-body tr",
      kind: "habitats",
    },
    {
      hash: "#/fish/sites",
      dialog: "#site-dialog",
      search: "#site-detail-search",
      rows: "#site-detail-table tbody tr",
      kind: "site",
    },
    {
      hash: "#/fish/ponds",
      dialog: "#pond-dialog",
      search: "#pond-detail-search",
      rows: "#pond-detail-body tr",
      kind: "pond",
    },
  ]) {
    const frame = await route(page, entry.hash);
    let button;
    if (entry.kind === "habitats") {
      const fish = await frame.evaluate(() =>
        JSON.parse(document.getElementById("fish-data").textContent).find(
          (record) => record.habitats.some((habitat) => !habitat.magic),
        ),
      );
      const smoking = entry.hash.includes("smoking");
      await frame
        .locator(smoking ? "#smoke-search" : "#search")
        .fill(fish.name);
      button = frame
        .locator(smoking ? "#smoking-table" : "#raw-fish-table")
        .locator(
          "tr[data-fish-id=" + JSON.stringify(fish.id) + "] .habitat-open",
        )
        .first();
    } else if (entry.kind === "site") {
      siteStyle = await filterStyle(
        frame.locator("#site-pack details"),
        frame.locator("#site-season"),
      );
      button = frame.locator("#fishing-sites-table .site-open").first();
    } else {
      await frame.locator("#pond-economy-tab").click();
      const fish = await frame.evaluate(() =>
        JSON.parse(document.getElementById("pond-data").textContent).fish.find(
          (record) => record.canPond && record.rewards.length,
        ),
      );
      await frame.locator("#pond-search").fill(fish.name);
      button = frame.locator(
        "#pond-body tr[data-fish-id=" +
          JSON.stringify(fish.id) +
          "] td[data-column-id=name] button",
      );
    }
    await button.click();
    const dialog = frame.locator(entry.dialog);
    assert(await dialog.isVisible());
    assert.equal(
      await dialog
        .locator(
          "#habitat-pack,#site-detail-pack,#pond-detail-pack,[data-device-picker-option]",
        )
        .count(),
      0,
      "Fish details have no source selector",
    );
    const before = await frame.locator(entry.rows).allTextContents();
    assert(before.length, "Actual fish detail contains searchable records");
    await frame.locator(entry.search).fill("__no_matching_fish_detail__");
    assert.equal(
      await frame.locator(entry.rows).count(),
      0,
      "Remaining simple search filters detail rows",
    );
    await frame.locator(entry.search).fill("");
    assert.deepEqual(
      await frame.locator(entry.rows).allTextContents(),
      before,
      "Clearing search restores unchanged detail data",
    );
    await dialog.locator(":scope > .guide-dialog-close").click();
    assert(await dialog.isHidden());
    await button.click();
    assert(await dialog.isVisible());
    assert.equal(
      await frame.locator(entry.search).inputValue(),
      "",
      "Reopening details resets the temporary search",
    );
    assert.deepEqual(await frame.locator(entry.rows).allTextContents(), before);
    await dialog.locator(":scope > .guide-dialog-close").click();
    result.push({
      entry: entry.hash,
      rows: before.length,
      sourceSelectorRemoved: true,
      searchAndReopen: true,
    });
  }
  return { entries: result, siteMainSourceStyle: siteStyle };
}
async function scenario(browser, url, identity) {
  const context = await browser.newContext({
    viewport: report.environment.viewport,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    deviceScaleFactor: 1,
  });
  await context.addInitScript(
    ({ profile, packs }) => {
      if (window !== top) {
        return;
      }
      const environmentKey = "stardew-guide-environment-v3";
      const conditionsKey = "stardew-guide-conditions-v1";
      if (!localStorage.getItem(environmentKey)) {
        localStorage.setItem(
          environmentKey,
          JSON.stringify({ contentPacks: profile === "vanilla" ? [] : packs }),
        );
      }
      if (!localStorage.getItem(conditionsKey)) {
        localStorage.setItem(
          conditionsKey,
          JSON.stringify({
            schemaVersion: 1,
            revision: 0,
            professions: {},
            events: { susan: profile === "modded_susan" },
            assumptions: { coalPrice: 250, hayPrice: 50, dailyLuck: 0 },
          }),
        );
      }
    },
    { ...identity, packs },
  );
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on("pageerror", (error) =>
    report.pageErrors.push({ ...identity, error: error.message }),
  );
  page.on("console", (message) => {
    if (message.type() === "error") {
      report.consoleErrors.push({ ...identity, text: message.text() });
    }
  });
  page.on("requestfailed", (request) =>
    report.failedRequests.push({
      ...identity,
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
  try {
    await page.goto(url + "#/crops/honey", {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    await settled(page);
    if (scope === "query-filters") {
      await check(
        identity,
        "ordinary crop multi-select filters and removed seed selector",
        () => cropFilterScope(page),
      );
      await check(
        identity,
        "ordinary processing multi-select filters and removed seed selector",
        () => processingFilterScope(page),
      );
      await check(
        identity,
        "fish and animal source filters use ordinary select styling",
        () => otherSourceFilterScope(page),
      );
      return;
    }
    await check(
      identity,
      "desktop domain navigation is left of content",
      async () => {
        const aside = await page.locator(".app-sidebar").boundingBox();
        const content = await page.locator("#app-content").boundingBox();
        const buttons = await page
          .locator("#app-tabs button")
          .evaluateAll((nodes) =>
            nodes.map((node) => ({
              left: node.getBoundingClientRect().left,
              top: node.getBoundingClientRect().top,
            })),
          );
        assert(aside && content && aside.x + aside.width <= content.x + 1);
        assert(
          buttons.length > 1 &&
            buttons[1].top > buttons[0].top &&
            Math.abs(buttons[1].left - buttons[0].left) < 1,
        );
        return { leftSidebar: true, verticalItems: buttons.length };
      },
    );
    if (identity.profile === "vanilla") {
      await check(
        identity,
        "all current sidebar routes retain active accessibility and history",
        async () => {
          const routes = [];
          for (const view of ["planting", "processing", "woody"]) {
            for (const season of [...seasons, "all"]) {
              routes.push(
                (view === "processing"
                  ? "#/processing/crops/"
                  : "#/crops/" + view + "/") + season,
              );
            }
          }
          for (const view of ["year", "honey", "aging", "info"]) {
            routes.push("#/crops/" + view);
          }
          for (const view of ["prices", "sites", "smoking", "ponds", "info"]) {
            routes.push("#/fish/" + view);
          }
          for (const view of ["farming", "products", "slime", "info"]) {
            routes.push(
              view === "products" ? "#/animals/products" : "#/animals/" + view,
            );
          }
          for (const hash of routes) {
            await route(page, hash);
            assert.equal(await page.evaluate(() => location.hash), hash);
            assert.equal(
              await page
                .locator(
                  '#app-tabs button[aria-current="page"][aria-pressed="true"].active',
                )
                .count(),
              1,
              "One explicit active navigation item",
            );
          }
          await route(page, "#/crops/honey");
          await route(page, "#/crops/year");
          await page.goBack();
          await settled(page);
          assert.equal(
            await page.evaluate(() => location.hash),
            "#/crops/honey",
          );
          await page.goForward();
          await settled(page);
          assert.equal(
            await page.evaluate(() => location.hash),
            "#/crops/year",
          );
          return {
            legalRoutes: routes.length,
            backAndForward: true,
            activeAriaCurrent: true,
          };
        },
      );
    }
    await check(
      identity,
      "three crop object queries select explicit seasons without changing values",
      () => crops(page, identity),
    );
    await check(
      identity,
      "two pond views share capture-season selection and preserve production",
      () => ponds(page, identity),
    );
    await check(
      identity,
      "animal product building filter consumes stable owner IDs",
      () => animals(page, identity),
    );
    if (identity.profile === "vanilla") {
      await check(
        identity,
        "malformed and rejected query storage keeps explicit defaults and current memory",
        async () => {
          let frame = await route(page, "#/fish/ponds");
          await frame.evaluate(() =>
            localStorage.setItem("stardew-guide-fish-v9:vanilla", "{broken"),
          );
          await route(page, "#/crops/honey");
          frame = await route(page, "#/fish/ponds");
          assert.equal(await frame.locator("#pond-season").inputValue(), "all");
          assert.equal(
            await frame.locator("#pond-material-season").inputValue(),
            "all",
          );
          await frame.evaluate(() => {
            const get = Storage.prototype.getItem;
            const set = Storage.prototype.setItem;
            Storage.prototype.getItem = function (key) {
              if (key === "stardew-guide-fish-v9:vanilla") {
                throw new Error("query read denied");
              }
              return get.call(this, key);
            };
            Storage.prototype.setItem = function (key, value) {
              if (key === "stardew-guide-fish-v9:vanilla") {
                throw new Error("query write denied");
              }
              return set.call(this, key, value);
            };
          });
          await selected(frame, "pond-season", "winter");
          await route(page, "#/animals/farming");
          frame = await route(page, "#/fish/ponds");
          assert.equal(
            await frame.locator("#pond-season").inputValue(),
            "winter",
          );
          assert.equal(
            await frame.locator("#pond-material-season").inputValue(),
            "winter",
          );
          return {
            malformedDefault: "all",
            rejectedStorageMemory: "winter",
            bothViews: true,
          };
        },
      );
    }
    if (identity.profile === "modded") {
      await check(
        identity,
        "partial content keeps query scope and excludes disabled habitat and animal owners",
        async () => {
          await page.locator("#app-mod-summary").click();
          await page.locator("#app-mod-none").click();
          await page.locator('[data-content-pack="MC"]').check();
          await page.locator("#app-mod-apply").click();
          await settled(page);
          return {
            ponds: await ponds(page, identity, { partial: true }),
            animals: await animals(page, identity, { partial: true }),
            crops: await crops(page, identity),
          };
        },
      );
    }
  } catch (error) {
    report.checks.push({
      ...identity,
      name: "actual object query flow",
      status: "failed",
      error: error.stack,
    });
    save();
    throw error;
  } finally {
    await context.close();
  }
}
async function main() {
  assert.equal(process.platform, "win32");
  const server = http.createServer((request, response) => {
    if (request.url?.split("?")[0] === "/index.html") {
      response.setHeader("Content-Type", "text/html;charset=utf-8");
      response.end(bytes);
    } else if (request.url === "/favicon.ico") {
      response.statusCode = 204;
      response.end();
    } else {
      response.statusCode = 404;
      response.end();
    }
  });
  await listenHttp(server);
  const urls = {
    file: pathToFileURL(candidate).href,
    http: "http://127.0.0.1:" + server.address().port + "/index.html",
  };
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: path.resolve(args.chrome),
      headless: true,
      env: { ...process.env, TEMP: temp, TMP: temp },
    });
    report.environment.chrome = browser.version();
    for (const protocol of ["file", "http"]) {
      for (const profile of ["vanilla", "modded", "modded_susan"]) {
        await scenario(browser, urls[protocol], {
          protocol,
          profile,
          baseProfile: profile === "vanilla" ? "vanilla" : "modded",
        });
      }
    }
  } finally {
    if (browser) {
      await browser.close();
    }
    await new Promise((resolve) => server.close(resolve));
  }
  report.finishedAt = new Date().toISOString();
  report.counts = {
    passed: report.checks.filter((check) => check.status === "passed").length,
    failed: report.checks.filter((check) => check.status === "failed").length,
    pageErrors: report.pageErrors.length,
    consoleErrors: report.consoleErrors.length,
    failedRequests: report.failedRequests.length,
  };
  report.status = Object.entries(report.counts).some(
    ([key, value]) => key !== "passed" && value,
  )
    ? "failed"
    : "passed";
  save();
  console.log(JSON.stringify({ status: report.status, counts: report.counts }));
  if (report.status === "failed") {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.status = "failed";
  report.fatalError = error.stack;
  report.finishedAt = new Date().toISOString();
  save();
  console.error(error);
  process.exitCode = 1;
});
