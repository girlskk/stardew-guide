// Actual-artifact self-seed planting union. Native crop identities determine
// the affected set; neither labels nor section text provide business identity.
"use strict";
const Cell = require("./item-detail-cell-oracle.cjs");
module.exports = function selfSeedPlantingCases(context) {
  const {
    assert,
    fs,
    path,
    truth,
    route,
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
  } = context;
  const cache = new Map();
  const read = (file) =>
    JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  const reference = (id) => ({ id: "(O)" + id, quality: 0, preserve: null });
  const plantingSections = (result) =>
    result.sections.filter((section) =>
      /^planting:crop-(?:seed-)?plant:/.test(section.id),
    );
  function nativeFacts(profile) {
    if (cache.has(profile)) {
      return cache.get(profile);
    }
    const folder = path.join(
      __dirname,
      "../../data_sources/assets",
      profile === "vanilla" ? "game" : "content",
    );
    const crops = read(path.join(folder, "Data_Crops.json"));
    const objects = read(path.join(folder, "Data_Objects.json"));
    const shops = read(path.join(folder, "Data_Shops.json"));
    const facts = truth[profile]["crop-page-model"];
    const expected = [
      "433",
      ...(profile === "modded"
        ? [
            "Cornucopia_Soybeans",
            "Cornucopia_SesameSeeds",
            "Cornucopia_CuminSeeds",
          ]
        : []),
    ].sort();
    const actual = Object.entries(facts.views.plants)
      .filter(
        ([, fact]) =>
          fact.harvestRuleId === "normal" &&
          crops[fact.nativeSeedId]?.HarvestItemId === fact.nativeSeedId,
      )
      .map(([, fact]) => fact.nativeSeedId)
      .sort();
    assert.deepEqual(
      actual,
      expected,
      "The complete currently supported self-seed set is independently located by native HarvestItemId",
    );
    for (const id of expected) {
      assert.equal(crops[id].HarvestItemId, id);
      assert.equal(facts.views.plants[id].nativeSeedId, id);
      assert.equal(facts.views.plants[id].harvestRuleId, "normal");
      assert.equal(facts.views.plants[id].seedItem.id, "(O)" + id);
    }
    assert.equal(objects["433"].Name, "Coffee Bean");
    assert.deepEqual(crops["433"].DaysInPhase, [1, 2, 2, 3, 2]);
    assert.equal(crops["433"].RegrowDays, 2);
    assert.equal(objects["433"].Price, 15);
    assert.equal(crops["433"].HarvestMinStack, 4);
    assert.equal(crops["433"].ExtraHarvestChance, 0.02);
    const offer = shops.Traveler.Items.find((offer) => offer.Id === "(O)433");
    assert.equal(offer.ItemId, "(O)433");
    assert.equal(offer.Price, 2500);
    const result = {
      expected,
      crops,
      objects,
      facts,
      coffee: {
        days: 10,
        regrow: 2,
        amount: 4 + 0.02 / (1 - 0.02),
        price: 15,
        cost: offer.Price,
      },
    };
    cache.set(profile, result);
    return result;
  }
  function assertPlanting(
    result,
    id,
    native,
    { days = null, price = null, amount = null, cost = null } = {},
  ) {
    assert.equal(result.status, "ready");
    const sections = plantingSections(result);
    assert.deepEqual(
      sections.map((section) => section.id),
      ["planting:crop-seed-plant:" + id],
      "Seed and harvest share one stable planting-rule section",
    );
    assert(
      !result.sections.some(
        (section) => section.id === "planting:crop-seed-acquisition",
      ),
      "The same source summary is not repeated in a separate seed section",
    );
    const section = sections[0];
    const facts = new Map(
      section.facts.map((fact) => [fact.label, fact.value]),
    );
    assert.equal(
      facts.get("成熟（天）"),
      days === null
        ? native.crops[id].DaysInPhase.reduce((sum, value) => sum + value, 0)
        : days,
    );
    assert.equal(
      section.facts.filter((fact) => fact.label === "成熟（天）").length,
      1,
    );
    assert(!facts.has("种苗"), "A self-seed is not a link back to itself");
    assert.equal(
      facts.get("复收间隔（天；非复收为不适用）"),
      native.crops[id].RegrowDays > 0 ? native.crops[id].RegrowDays : "不适用",
    );
    if (cost !== null) {
      assert.equal(facts.get("种苗参考成本（g）"), cost);
    }
    const rows = section.rows.values;
    const expected = native.facts.methods.professions.none.selectionPlans[id];
    assert.equal(
      rows.length,
      expected.length,
      "All native rule outputs survive the union",
    );
    // Soybeans already show all four quality prices in the food section.
    // The common detail omits the duplicate price from the planting section.
    const foodOwnsPrice = id === "Cornucopia_Soybeans";
    assert.deepEqual(section.rows.columns, [
      "当前收获物",
      "期望数量／次",
      ...(foodOwnsPrice ? [] : ["当前普通品质售价（g/份）"]),
    ]);
    if (foodOwnsPrice) {
      const food = result.sections.find(
        (entry) => entry.id === "cooking:cooking-consumption",
      );
      assert.deepEqual(food.priceItemIds, ["(O)" + id]);
      assert.deepEqual(food.rows.columns, [
        "品质",
        "恢复体力",
        "恢复生命",
        "售价（g）",
      ]);
      const base = native.objects[id].Price;
      assert.equal(base, expected[0].raw);
      assert.deepEqual(
        food.rows.values.map(([quality, , , value]) => [quality, value]),
        [
          ["普通", base],
          ["银星", Math.floor(base * 1.25)],
          ["金星", Math.floor(base * 1.5)],
          ["铱星", base * 2],
        ],
      );
    }
    for (let n = 0; n < expected.length; n++) {
      const output = expected[n];
      const cell = rows[n][0];
      assert.equal(Cell.cellText(cell), output.name);
      assert.equal(
        rows[n][1],
        output.item === id && amount !== null ? amount : output.amount,
      );
      assert.equal(rows[n].length, section.rows.columns.length);
      if (!foodOwnsPrice) {
        assert.equal(
          rows[n][2],
          output.item === id && price !== null ? price : output.raw,
        );
      }
      if (output.item === id) {
        assert.equal(
          typeof cell,
          "string",
          "The current harvested item is plain text",
        );
      } else {
        assert.deepEqual(
          Cell.cellLinks(cell).map((link) => link.reference),
          [reference(output.item)],
        );
      }
    }
    assert(
      !Cell.sectionCells(section)
        .flatMap(Cell.cellLinks)
        .some((link) => link.id === "(O)" + id),
      "Neither seed facts nor yield cells link the current entity to itself",
    );
    const source = native.facts.acquisitions[id];
    const paragraphs = [
      source.summary,
      ...new Set([
        ...source.notes,
        ...source.inlineNotes,
        ...source.plantingNotes,
      ]),
    ];
    for (const text of new Set(paragraphs.filter(Boolean))) {
      assert.equal(
        section.paragraphs.filter((value) => value === text).length,
        1,
        "Every native acquisition/planting note is retained once",
      );
    }
    assert.deepEqual(
      section.controls.map((control) => control.id),
      ["preview:growthFertilizerId", "profession:5"],
    );
    return section;
  }
  async function snapshot(page, frame) {
    return {
      global: await page.evaluate(() =>
        structuredClone(GuideConditionRuntime.selection()),
      ),
      preferences: await frame.evaluate(() =>
        structuredClone(GuidePage.current().preferences),
      ),
      url: page.url(),
    };
  }
  async function current(page) {
    return page.evaluate(() =>
      GuideItemDetailService.query(
        { id: "(O)433", quality: 0, preserve: null },
        GuideConditionRuntime.current(),
        GuideItemDetailModel.preview(),
      ),
    );
  }
  async function expectedDays(page, days) {
    await page.waitForFunction(
      (days) => {
        const section = [
          ...document.querySelectorAll(
            "#item-detail-dialog [data-item-section]",
          ),
        ].find(
          (node) => node.dataset.itemSection === "planting:crop-seed-plant:433",
        );
        const fact = [
          ...(section?.querySelectorAll(":scope>dl>dt") || []),
        ].find((node) => node.textContent === "成熟（天）");
        return fact?.nextElementSibling.textContent === String(days);
      },
      days,
      { timeout: 60000 },
    );
  }
  async function selfSeed(page, i) {
    const native = nativeFacts(i.profile);
    const frame = await route(page, "#/crops/planting/all");
    const name = native.facts.views.plants["433"].seedItem.name;
    const search = frame
      .locator("input.filter:visible,input.planting-search:visible")
      .first();
    await search.fill(name);
    await paint(frame);
    const trigger = frame
      .locator(
        'table[data-planting-table-role="seasonal"] button[data-crop-item-name]' +
          attr("data-item-id", "433") +
          ":visible",
      )
      .first();
    await trigger.waitFor({ state: "visible" });
    assert.equal(await trigger.getAttribute("data-item-quality"), "0");
    assert.equal(await trigger.getAttribute("data-item-preserve"), "");
    const before = await snapshot(page, frame);
    await press(trigger, i);
    await waitItem(page, "(O)433");
    const initial = await current(page);
    const section = assertPlanting(initial, "433", native, native.coffee);
    await renderedItem(page, initial);
    const dom = itemDialog(page).locator(attr("data-item-section", section.id));
    const fertilizer = dom.locator(
      '[data-item-preview-control="preview:growthFertilizerId"]',
    );
    const agriculturist = dom.locator(
      '[data-item-preview-control="profession:5"]',
    );
    assert.equal(
      await itemDialog(page).locator("[data-item-preview-control]").count(),
      2,
    );
    assert.equal(await dom.locator('[data-item-link-id="(O)433"]').count(), 0);
    assert.equal(await itemDialog(page).locator("fieldset,legend").count(), 0);
    assert.equal(await fertilizer.inputValue(), "none");
    assert.equal(await agriculturist.isChecked(), false);
    await press(agriculturist, i);
    await expectedDays(page, 9);
    await focused(
      page,
      dom.locator('[data-item-preview-control="profession:5"]'),
    );
    await fertilizer.focus();
    await fertilizer.selectOption("465");
    await expectedDays(page, 8);
    await focused(
      page,
      dom.locator('[data-item-preview-control="preview:growthFertilizerId"]'),
    );
    assert.equal(
      await itemDialog(page)
        .locator('[data-item-section$=":maturity"]')
        .count(),
      0,
    );
    assert.equal(
      await dom
        .locator(":scope>dl>dt")
        .evaluateAll(
          (nodes) =>
            nodes.filter((node) => node.textContent === "成熟（天）").length,
        ),
      1,
    );
    await dom.scrollIntoViewIfNeeded();
    await refinementShot(page, i, "self-seed-planting", i.presentation);
    await closeItem(page, i);
    await focused(frame, trigger);
    assert.deepEqual(
      await snapshot(page, frame),
      before,
      "Local growth controls preserve the source table/global state and hash",
    );
    await press(trigger, i);
    await waitItem(page, "(O)433");
    await expectedDays(page, 10);
    assert.equal(
      await dom
        .locator('[data-item-preview-control="preview:growthFertilizerId"]')
        .inputValue(),
      "none",
    );
    await closeItem(page, i);
    await focused(frame, trigger);
    const queried = [];
    for (const id of native.expected.filter((id) => id !== "433")) {
      const result = await query(page, reference(id));
      const value = assertPlanting(result, id, native);
      queried.push({
        id,
        sectionId: value.id,
        entry: "Public native-reference query",
        days: native.crops[id].DaysInPhase.reduce(
          (sum, value) => sum + value,
          0,
        ),
        rows: value.rows.values,
      });
    }
    let explicitRules = null;
    if (i.profile === "modded") {
      const result = await query(page, reference("Cornucopia_MungBeans"));
      const expected = Object.entries(native.facts.views.plants)
        .filter(([, fact]) => fact.nativeSeedId === "Cornucopia_MungBeans")
        .map(([id, fact]) => ({ id, rule: fact.harvestRuleId }));
      assert.deepEqual(expected.map((value) => value.rule).sort(), [
        "early-harvest",
        "normal",
      ]);
      assert.deepEqual(
        plantingSections(result).map((section) => section.id),
        expected.map((value) => "planting:crop-seed-plant:" + value.id),
        "Different explicit normal/early rules remain independent",
      );
      explicitRules = expected;
    }
    assert.deepEqual(await snapshot(page, frame), before);
    return {
      nativeId: "433",
      entry: "Real seasonal crop-name button",
      sourceAssets: [
        "Data/Objects#433",
        "Data/Crops#433",
        "Data/Shops#Traveler/(O)433",
      ],
      uniqueSection: section.id,
      nativeCoffee: native.coffee,
      growthStates: [
        { fertilizer: "none", agriculturist: false, days: 10 },
        { fertilizer: "none", agriculturist: true, days: 9 },
        { fertilizer: "465", agriculturist: true, days: 8 },
      ],
      otherSelfSeeds: queried,
      explicitRules,
      selfLink: false,
      sourceFocusRestored: true,
      tableGlobalAndHashUnchanged: true,
    };
  }
  return [["self-seed-planting", selfSeed]];
};
