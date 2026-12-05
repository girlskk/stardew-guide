// Actual local catalogue view; independent native target enumeration is an oracle,
// never a product directory or an emulation of unloading content by row filtering.
"use strict";
const {
  describeBundle,
} = require("../../tools/checks/entity_descriptions.cjs");
const Settings = require("./table-settings.cjs");
module.exports = function comprehensiveCatalogueCases(c) {
  const {
    assert,
    fs,
    path,
    build,
    query,
    waitItem,
    itemDialog,
    closeItem,
    renderedItem,
    press,
    focused,
    paint,
    attr,
    refinementShot,
  } = c;
  const cache = new Map();
  const read = (file) =>
    JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  const bundle = (profile) =>
    read(path.join(build, profile, "work/profile-bundle.json"));
  const nativeKey = (value) =>
    JSON.stringify([value.nativeReference.kind, value.nativeReference.id]);
  function oracle(profile, contentPacks = null) {
    const key = JSON.stringify([profile, contentPacks]);
    if (!cache.has(key)) {
      const all = describeBundle(bundle(profile), { contentPacks });
      cache.set(
        key,
        JSON.parse(
          JSON.stringify(
            all.records
              .map((row) => row.combined)
              .filter(
                (row) =>
                  row.nativeReference.kind !== "plant" &&
                  row.detailReference !== null,
              ),
          ),
        ),
      );
    }
    return cache.get(key);
  }
  async function ready(page) {
    await page.waitForFunction(
      () =>
        location.hash === "#/catalogue/all" &&
        !document.getElementById("app-catalogue").hidden &&
        window.GuideCatalogueService?.current()?.catalogue.rows.length > 0 &&
        document.querySelector("#catalogue-table"),
      null,
      { timeout: 120000 },
    );
    await paint(page);
  }
  async function enter(page) {
    await page.evaluate(() => (location.hash = "#/catalogue/all"));
    await ready(page);
  }
  const table = (page) => page.locator("#catalogue-table");
  const rows = (page) => table(page).locator("tbody tr");
  const snapshot = (page) =>
    page.evaluate(() => {
      const value = GuideCatalogueService.current();
      return {
        preferences: structuredClone(value.preferences),
        revision: value.revision,
        contextKey: value.contextKey,
        rows: structuredClone(value.catalogue.rows),
        sources: structuredClone(value.catalogue.sources),
        types: structuredClone(value.catalogue.types),
      };
    });
  async function reset(page, i) {
    await enter(page);
    await press(page.locator('[data-guide-filter-reset="catalogue"]'), i);
    await paint(page);
  }
  async function choice(page, i, className, id) {
    const scope = page.locator("#catalogue-controls");
    const picker = scope.locator(className + " details.device-picker");
    await press(picker.locator(":scope>summary"), i);
    await press(picker.locator('[data-device-picker-action="none"]'), i);
    await press(picker.locator("input[value=" + JSON.stringify(id) + "]"), i);

    await paint(page);
  }
  async function searchFor(page, value) {
    await page.locator("#catalogue-search").fill(value);
    await paint(page);
  }
  async function openRow(page, i, id, kind = "item") {
    const all = (await snapshot(page)).rows;
    const record = all.find(
      (row) =>
        row.nativeReference.kind === kind && row.nativeReference.id === id,
    );
    assert(record, "A real directory row exists: " + kind + "/" + id);
    await searchFor(page, record.name);
    const trigger = page.locator(
      "button" + attr("data-catalogue-open", record.key),
    );
    await trigger.waitFor({ state: "visible" });
    const before = {
      url: page.url(),
      preferences: (await snapshot(page)).preferences,
      scroll: await page.evaluate(() => scrollY),
    };
    await press(trigger, i);
    const result = await query(page, record.detailReference);
    await waitItem(page, result.reference.id);
    await renderedItem(page, result);
    return { record, trigger, before, result };
  }
  async function returned(page, i, state) {
    await closeItem(page, i);
    await focused(page, state.trigger);
    assert.equal(page.url(), state.before.url);
    assert.deepEqual(
      (await snapshot(page)).preferences,
      state.before.preferences,
    );
    assert.equal(await page.evaluate(() => scrollY), state.before.scroll);
  }
  async function universe(page, i) {
    await reset(page, i);
    const state = await snapshot(page);
    const expected = oracle(i.profile);
    assert.equal(expected.length, i.profile === "vanilla" ? 1540 : 3480);
    assert.deepEqual(
      state.rows.map((row) => row.key).sort(),
      expected.map(nativeKey).sort(),
      "Every current owner-native main candidate is listed exactly once",
    );
    assert.equal(
      new Set(state.rows.map((row) => row.key)).size,
      state.rows.length,
    );
    assert(
      !state.rows.some(
        (row) =>
          row.nativeReference.kind === "plant" ||
          row.nativeReference.id === "(O)selph.ExtraMachineConfig.Holder",
      ),
    );
    const lookup = new Map(expected.map((value) => [nativeKey(value), value]));
    for (const row of state.rows) {
      const value = lookup.get(row.key);
      assert.equal(row.name, value.item.name);
      assert.equal(row.sourceId, value.item.contentPack);
      assert.equal(row.typeId, value.classification.primaryId);
      assert.equal(row.brief, value.brief);
      assert.deepEqual(row.detailReference, value.detailReference);
      assert(row.acquisition.trim() && row.brief.trim());
      assert(!/undefined|\{\d+\}/.test(row.acquisition + " " + row.brief));
    }
    for (const id of ["(O)340", "(O)348", "(O)433", "(O)812"]) {
      assert.equal(
        state.rows.filter((row) => row.nativeReference.id === id).length,
        1,
        "Quality and flavor never split the item main row: " + id,
      );
    }
    assert.equal(await rows(page).count(), 40);
    assert.equal(await page.locator("#app-catalogue table").count(), 1);
    assert.equal(
      await page.locator("#app-content iframe:not([hidden])").count(),
      0,
    );
    assert.equal(await table(page).locator("thead th").count(), 5);
    await refinementShot(page, i, "catalogue-main", i.presentation);
    return {
      entry: "Actual #/catalogue/all root view",
      rows: state.rows.length,
      independentNativeTargets: expected.length,
      iframeKinds: await page
        .locator("#app-content iframe")
        .evaluateAll((nodes) =>
          [...new Set(nodes.map((node) => node.dataset.guideFrameKind))].sort(),
        ),
      qualityAndFlavorOneRow: true,
    };
  }
  async function queries(page, i) {
    await reset(page, i);
    const initial = await snapshot(page);
    const all = initial.rows;
    await choice(page, i, ".catalogue-source-control", "V");
    assert.deepEqual((await snapshot(page)).preferences.filters.sources, ["V"]);
    await choice(page, i, ".catalogue-type-control", "fish");
    const expected = all.filter(
      (row) => row.sourceId === "V" && row.typeId === "fish",
    );
    assert.equal(
      (await page.locator("[data-guide-table-result]").textContent()).includes(
        String(expected.length),
      ),
      true,
    );
    await searchFor(page, "鲟鱼");
    const keys = await rows(page).evaluateAll((nodes) =>
      nodes.map((node) => node.dataset.catalogueRow),
    );
    const matches = expected.filter((row) =>
      [row.name, row.typeLabel, row.sourceLabel, row.acquisition, row.brief]
        .join("\n")
        .includes("鲟鱼"),
    );
    assert.deepEqual(keys.sort(), matches.map((row) => row.key).sort());
    assert(keys.includes(JSON.stringify(["item", "(O)698"])));
    await refinementShot(page, i, "catalogue-filtered", "pc");
    await searchFor(page, "没有这一原生实体的查询字符串");
    assert.equal(await rows(page).count(), 0);
    assert(await page.locator(".catalogue-empty").isVisible());
    await reset(page, i);
    await press(table(page).locator('th[data-column-id="name"] button'), i);
    const sorted = (await snapshot(page)).preferences.sort;
    assert.deepEqual(sorted, { key: "name", direction: -1 });
    const pager = page.locator(
      '[data-guide-table-pagination="catalogue-table"]',
    );
    await press(pager.locator("button").nth(1), i);
    const collator = new Intl.Collator("zh-CN", {
      numeric: true,
      sensitivity: "base",
    });
    const ordered = [...all].sort(
      (a, b) =>
        collator.compare(a.name, b.name) * -1 ||
        (a.key < b.key ? -1 : a.key > b.key ? 1 : 0),
    );
    assert.deepEqual(
      await rows(page).evaluateAll((nodes) =>
        nodes.map((row) => row.dataset.catalogueRow),
      ),
      ordered.slice(40, 80).map((row) => row.key),
      "Sorting applies to the complete result before pagination",
    );
    const settings = await Settings.openSettings(page, "catalogue-table");
    assert(
      await settings.panel
        .locator('[data-guide-column-visible="brief"]')
        .isChecked(),
    );
    await press(
      settings.panel.locator('[data-guide-column-visible="brief"]'),
      i,
    );
    await Settings.closeSettings(settings);
    assert(
      !(await snapshot(page)).preferences.visibleColumns.includes("brief"),
    );
    await reset(page, i);
    assert.equal(
      (await snapshot(page)).preferences.sort.direction,
      -1,
      "Filter reset leaves the current sort intact",
    );
    assert(
      !(await snapshot(page)).preferences.visibleColumns.includes("brief"),
      "Filter reset leaves column choices intact",
    );
    await Settings.resetSettings(page, "catalogue-table");
    await press(table(page).locator('th[data-column-id="name"] button'), i);
    return {
      sourceIsContentOwnership: true,
      methodIsSeparateColumn: true,
      empty: true,
      globalSortBeforePage: true,
      filterResetPreservesSortAndColumns: true,
    };
  }
  async function details(page, i) {
    await reset(page, i);
    const proof = [];
    for (const [id, kind] of [
      ["(O)433", "item"],
      ["(BC)13", "item"],
      ["(O)698", "item"],
      ["0", "profession"],
    ]) {
      const state = await openRow(page, i, id, kind);
      if (id === "(BC)13") {
        assert.equal(state.result.reference.kind, "processing-device");
        assert.equal(state.result.reference.id, "13");
        const material = itemDialog(page)
          .locator('[data-item-link-kind="item"]')
          .first();
        if (await material.count()) {
          const target = JSON.parse(
            await material.getAttribute("data-item-link-reference"),
          );
          await press(material, i);
          await waitItem(page, target.id);
          await press(itemDialog(page).locator("[data-item-detail-back]"), i);
          await waitItem(page, "13");
          await focused(page, material);
        }
      }
      if (id === "(O)433") {
        assert.equal(
          state.result.sections.filter((section) =>
            /^planting:crop-(?:seed-)?plant:/.test(section.id),
          ).length,
          1,
        );
      }
      proof.push({
        nativeReference: state.record.nativeReference,
        detailReference: state.record.detailReference,
        canonicalReference: state.result.reference,
      });
      await returned(page, i, state);
    }
    const state = await openRow(page, i, "(O)348");
    const selector = itemDialog(page).locator("[data-item-flavor]");
    assert(await selector.count());
    const flavor = state.result.flavors.find(
      (value) => value.preserve !== null,
    );
    assert(flavor);
    await selector.selectOption(flavor.id);
    await page.waitForFunction(
      (id) =>
        document.getElementById("item-detail-dialog").dataset.flavorId === id,
      flavor.id,
    );
    assert.equal(
      (await snapshot(page)).rows.filter(
        (row) => row.nativeReference.id === "(O)348",
      ).length,
      1,
    );
    await returned(page, i, state);
    return {
      nativeEntries: proof,
      flavorOneMainRow: true,
      sharedModalAndOriginalFocus: true,
    };
  }
  async function selectPacks(page, i, ids) {
    const picker = page.locator("#app-mod-picker");
    if (!(await picker.evaluate((node) => node.open))) {
      await press(picker.locator(":scope>summary"), i);
    }
    await press(page.locator("#app-mod-none"), i);
    for (const id of ids) {
      await press(page.locator("input" + attr("data-content-pack", id)), i);
    }
    if (await page.locator("#app-mod-apply").isEnabled()) {
      await press(page.locator("#app-mod-apply"), i);
    } else {
      await press(picker.locator(":scope>summary"), i);
    }
    await ready(page);
  }
  async function globalStacking(page, i) {
    const before = await page.evaluate(() =>
      structuredClone(GuideConditionRuntime.selection()),
    );
    const proof = [];
    for (const id of [
      "app-profession-picker",
      "app-event-picker",
      "app-assumption-picker",
    ]) {
      const picker = page.locator("#" + id);
      if (!(await picker.evaluate((node) => node.open))) {
        await press(picker.locator(":scope>summary"), i);
      }
      const target = picker
        .locator("select:enabled,input:enabled,button:enabled")
        .first();
      await target.scrollIntoViewIfNeeded();
      const value = await target.evaluate((node) => {
        const box = node.getBoundingClientRect();
        const hit = document.elementFromPoint(
          box.x + box.width / 2,
          box.y + box.height / 2,
        );
        return {
          tag: node.tagName,
          id: node.id,
          visible: box.width > 0 && box.height > 0,
          ownsCenter: hit === node || node.contains(hit),
          hitTag: hit?.tagName,
          hitColumn: hit?.closest("[data-column-id]")?.dataset.columnId || null,
        };
      });
      assert(
        value.visible && value.ownsCenter,
        "The local catalogue fixed column cannot cover global " +
          id +
          ": " +
          JSON.stringify(value),
      );
      proof.push({ picker: id, ...value });
      await press(picker.locator(":scope>summary"), i);
    }
    assert.deepEqual(
      await page.evaluate(() =>
        structuredClone(GuideConditionRuntime.selection()),
      ),
      before,
    );
    return { applicable: true, controls: proof, globalValuesUnchanged: true };
  }
  async function content(page, i) {
    await reset(page, i);
    const stacking = await globalStacking(page, i);
    const full = (await snapshot(page)).rows.map((row) => row.key).sort();
    const allPacks = bundle("modded").contentPacks.map((row) => row.id);
    const combinations =
      i.profile === "modded" ? [["AM"], ["MC", "SVE", "CR"]] : [["SVE"], []];
    const proof = [];
    for (const selected of combinations) {
      await selectPacks(page, i, selected);
      const profile = selected.length ? "modded" : "vanilla";
      const expected = oracle(profile, selected);
      const actual = (await snapshot(page)).rows.map((row) => row.key).sort();
      assert.deepEqual(
        actual,
        expected.map(nativeKey).sort(),
        "Actual new projected provider applications match an independent selected-content query",
      );
      proof.push({
        contentPacks: selected,
        rows: actual.length,
        expectedFromFreshContentProjection: true,
      });
      assert.equal(
        await page.locator("#app-content iframe:not([hidden])").count(),
        0,
      );
    }
    await selectPacks(page, i, i.profile === "vanilla" ? [] : allPacks);
    await reset(page, i);
    assert.deepEqual(
      (await snapshot(page)).rows.map((row) => row.key).sort(),
      full,
    );
    return {
      stacking,
      selectedContent: proof,
      returnedToOriginalProfile: true,
      notAFilterOverFullRows: true,
    };
  }
  async function recovery(page, i) {
    const url = page.url().split("#")[0] + "#/home";
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.reload({ waitUntil: "domcontentloaded", timeout: 120000 });
    await page.evaluate(() => {
      const data = document.getElementById("app-catalogue-data");
      window.__catalogueFaultOriginal = data.textContent;
      data.textContent = "{}";
    });
    await press(page.locator('[data-home-domain="catalogue"]'), i);
    await page.locator("#catalogue-load-retry").waitFor({ state: "visible" });
    assert.equal(await page.locator("#catalogue-table").count(), 0);
    await page.evaluate(() => {
      document.getElementById("app-catalogue-data").textContent =
        window.__catalogueFaultOriginal;
      delete window.__catalogueFaultOriginal;
    });
    await press(page.locator("#catalogue-load-retry"), i);
    await ready(page);
    assert.equal(
      (await snapshot(page)).rows.length,
      i.profile === "vanilla" ? 1540 : 3480,
    );
    for (const reference of [
      { id: "(O)433", quality: 3 },
      { kind: "profession", id: "00" },
      { kind: "fishing-site", id: "bad|area|extra" },
    ]) {
      assert(
        await page.evaluate(async (reference) => {
          try {
            await GuideItemDetailService.query(reference);
            return false;
          } catch {
            return true;
          }
        }, reference),
      );
    }
    const unknown = await query(page, { id: "(O)not-a-native-catalogue-item" });
    assert.equal(unknown.status, "unavailable");
    return {
      controlledFailure:
        "Invalid embedded catalogue envelope restored before actual retry",
      errorUI: true,
      retryFullRows: true,
      invalidReferencesRejected: true,
      unknownUnavailable: true,
    };
  }
  async function effects(page, i) {
    await reset(page, i);
    const proof = [];
    for (const id of ["(O)348", "(O)428"]) {
      const state = await openRow(page, i, id);
      if (id === "(O)348") {
        const sectionId = "cooking:cooking-consumption";
        const control = itemDialog(page).locator(
          '[data-item-preview-control="event:susan"]',
        );
        if (i.profile === "modded") {
          assert.equal(await control.count(), 1);
          for (const [checked, expected] of [
            [
              false,
              [
                [50, 22],
                [70, 31],
                [90, 40],
                [130, 58],
              ],
            ],
            [
              true,
              [
                [150, 67],
                [210, 94],
                [270, 121],
                [390, 175],
              ],
            ],
          ]) {
            if ((await control.isChecked()) !== checked) {
              await press(control, i);
            }
            await page.waitForFunction(
              ({ sectionId, energy }) => {
                const section = [
                  ...document.querySelectorAll("[data-item-section]"),
                ].find((node) => node.dataset.itemSection === sectionId);
                return (
                  section?.querySelector("tbody tr")?.cells[1].textContent ===
                  String(energy)
                );
              },
              { sectionId, energy: expected[0][0] },
            );
            const actual = await itemDialog(page)
              .locator(attr("data-item-section", sectionId) + " tbody tr")
              .evaluateAll((nodes) =>
                nodes.map((row) => [
                  Number(row.cells[1].textContent),
                  Number(row.cells[2].textContent),
                ]),
              );
            assert.deepEqual(actual, expected);
            proof.push({ id, event: "susan", checked, energyHealth: actual });
          }
        } else {
          assert.equal(await control.count(), 0);
        }
      } else {
        const priceSections = state.result.sections.filter(
          (section) =>
            section.id === "animals:animal-product-prices" ||
            section.id === "cooking:cooking-consumption" ||
            section.id === "cooking:cooking-detail-event-prices",
        );
        assert.equal(priceSections.length, 1);
        const price = priceSections[0].rows.values[0].at(-1);
        assert.equal(price, 470);
        assert.equal(priceSections[0].rows.values.length, 1);
        proof.push({ id, plainQuality: 0, price, onePriceSection: true });
        await itemDialog(page)
          .locator(attr("data-item-section", priceSections[0].id))
          .scrollIntoViewIfNeeded();
        await refinementShot(page, i, "catalogue-cloth-price", "pc");
      }
      await returned(page, i, state);
    }
    return {
      facts: proof,
      plainWinePreserveNullOnly: true,
      clothNativeQualityOnly: true,
    };
  }
  return [
    ["catalogue-native-universe", universe],
    ["catalogue-query-table", queries],
    ["catalogue-native-details", details],
    ["catalogue-content-lifecycle", content],
    ["catalogue-load-recovery", recovery],
    ["catalogue-effect-summary", effects],
  ];
};
