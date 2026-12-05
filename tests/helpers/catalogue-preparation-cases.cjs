// Actual-candidate local detail previews. Expectations come from native phases
// and the declared recipe patches, never from the queried facet itself.
"use strict";
const { spawnSync } = require("node:child_process");
const Cell = require("./item-detail-cell-oracle.cjs");
const { reportRelativePath, reportUrl } = require("./pc-report-path.cjs");
module.exports = function cataloguePreparationCases(context) {
  const {
    assert,
    fs,
    path,
    build,
    truth,
    route,
    query,
    openClient,
    waitItem,
    itemDialog,
    closeItem,
    renderedItem,
    press,
    focused,
    paint,
    attr,
    refinementShot,
    recordError,
  } = context;
  const cache = new Map();
  const growthOracle = {
    none: [24, 21],
    465: [21, 19],
    466: [18, 15],
    918: [16, 13],
  };
  const fertilizers = ["none", "465", "466", "918"];
  const combinations = [
    [false, false],
    [false, true],
    [true, false],
    [true, true],
  ];
  const read = (file) =>
    JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  const control = (surface, id, sectionId = null) =>
    (sectionId
      ? itemDialog(surface).locator(attr("data-item-section", sectionId))
      : itemDialog(surface)
    ).locator(attr("data-item-preview-control", id));
  async function compactControls(surface) {
    const dialog = itemDialog(surface);
    assert.equal(
      await dialog.locator("fieldset,legend").count(),
      0,
      "No separate trial heading or box",
    );
    assert(
      !/详情试算条件|本次详情试算|当前试算：|当前生长效果/.test(
        await dialog.innerText(),
      ),
      "Trial boilerplate is removed",
    );
    assert.equal(
      await dialog
        .locator("[data-item-preview-control]")
        .evaluateAll(
          (nodes) =>
            nodes.filter((node) => !node.closest("[data-item-section]")).length,
        ),
      0,
      "Controls stay in their result section",
    );
  }
  async function snapshot(page, frame = page) {
    return {
      global: await page.evaluate(() =>
        structuredClone(GuideConditionRuntime.selection()),
      ),
      preferences: await frame.evaluate(() =>
        structuredClone(GuidePage.current().preferences),
      ),
    };
  }
  async function unchanged(page, frame, before) {
    assert.deepEqual(
      await snapshot(page, frame),
      before,
      "Local detail choices never alter global conditions or domain preferences",
    );
  }
  async function checked(button, value, i) {
    if ((await button.isChecked()) !== value) {
      await press(button, i);
    }
  }
  async function readyGrowth(surface, id, sectionId, days) {
    await waitItem(surface, id);
    await surface.waitForFunction(
      ({ sectionId, days }) => {
        const section = [
          ...document.querySelectorAll(
            "#item-detail-dialog [data-item-section]",
          ),
        ].find((node) => node.dataset.itemSection === sectionId);
        const term = [
          ...(section?.querySelectorAll(":scope>dl>dt") || []),
        ].find((node) => node.textContent === "成熟（天）");
        return term?.nextElementSibling.textContent === String(days);
      },
      { sectionId, days },
      { timeout: 60000 },
    );
    const section = itemDialog(surface).locator(
      attr("data-item-section", sectionId),
    );
    assert.deepEqual(
      await section.locator(":scope>dl>dt").evaluateAll((nodes) =>
        nodes
          .filter((node) => node.textContent.includes("成熟"))
          .map((node) => ({
            label: node.textContent,
            value: node.nextElementSibling.textContent,
          })),
      ),
      [{ label: "成熟（天）", value: String(days) }],
      "Maturity appears once at the original native fact",
    );
    assert.equal(
      await itemDialog(surface)
        .locator('[data-item-section$=":maturity"]')
        .count(),
      0,
      "No second maturity section",
    );
    assert.deepEqual(
      await section
        .locator("[data-item-preview-control]")
        .evaluateAll((nodes) =>
          nodes.map((node) => node.dataset.itemPreviewControl),
        ),
      ["preview:growthFertilizerId", "profession:5"],
    );
    await compactControls(surface);
  }
  async function growthChoice(
    surface,
    i,
    id,
    sectionId,
    fertilizer,
    agriculturist,
  ) {
    await control(surface, "preview:growthFertilizerId").selectOption(
      fertilizer,
    );
    await waitItem(surface, id);
    await checked(control(surface, "profession:5"), agriculturist, i);
    await readyGrowth(
      surface,
      id,
      sectionId,
      growthOracle[fertilizer][Number(agriculturist)],
    );
    assert.equal(
      await control(surface, "preview:growthFertilizerId").inputValue(),
      fertilizer,
    );
    assert.equal(
      await control(surface, "profession:5").isChecked(),
      agriculturist,
    );
  }
  function nativeGrowth(profile) {
    const crop = truth[profile]["crop-page-model"];
    const plant = crop.visiblePlants.find(
      (row) => row.nativeSeedId === "347" && row.harvestRuleId === "normal",
    );
    const raw = read(
      path.join(
        __dirname,
        "../../data_sources/assets",
        profile === "vanilla" ? "game" : "content",
        "Data_Crops.json",
      ),
    )["347"];
    assert(plant);
    assert.deepEqual(raw.DaysInPhase, [2, 4, 6, 6, 6]);
    assert.equal(raw.HarvestItemId, "417");
    assert.equal(
      raw.DaysInPhase.reduce((a, b) => a + b),
      24,
    );
    assert.equal(plant.item, "417");
    assert.equal(crop.views.plants[plant.seed].seedItem.id, "(O)347");
    return { crop, plant };
  }
  async function cropName(surface, i, profile, standalone = false) {
    const { plant } = nativeGrowth(profile);
    let scope = surface;
    if (standalone) {
      scope = surface.locator(
        '#season-fall details[data-role="planting-panel"][data-panel="all"]',
      );
      await scope.waitFor({ state: "attached" });
      if (!(await scope.evaluate((node) => node.open))) {
        await press(scope.locator(":scope>summary"), i);
      }
    }
    const search = scope
      .locator("input.filter:visible,input.planting-search:visible")
      .first();
    await search.fill(plant.name);
    await paint(surface);
    const trigger = scope
      .locator(
        "button[data-crop-item-name]" +
          attr("data-item-id", "417") +
          ":visible",
      )
      .first();
    await trigger.waitFor({ state: "visible" });
    return trigger;
  }
  async function seedRoundTrip(surface, i) {
    const link = itemDialog(surface)
      .locator(
        attr("data-item-link-kind", "item") +
          attr("data-item-link-id", "(O)347"),
      )
      .first();
    await link.scrollIntoViewIfNeeded();
    await press(link, i);
    await waitItem(surface, "(O)347");
    await press(itemDialog(surface).locator("[data-item-detail-back]"), i);
    await readyGrowth(surface, "(O)417", "planting:crop-plant:347", 13);
    assert.equal(
      await control(surface, "preview:growthFertilizerId").inputValue(),
      "918",
    );
    assert.equal(await control(surface, "profession:5").isChecked(), true);
    await focused(
      surface,
      itemDialog(surface)
        .locator(
          attr(
            "data-item-link-location",
            await link.getAttribute("data-item-link-location"),
          ),
        )
        .first(),
    );
  }
  async function multiSourceGrowth(page, frame, i) {
    if (i.profile !== "modded") {
      return {
        applicable: false,
        reason:
          "The native Mung Beans early-harvest rule belongs to the Mod capture",
      };
    }
    const native = "Cornucopia_MungBeans";
    const crop = truth[i.profile]["crop-page-model"];
    const records = crop.visiblePlants.filter(
      (plant) => plant.nativeSeedId === native,
    );
    const normal = records.find((plant) => plant.harvestRuleId === "normal");
    const early = records.find(
      (plant) => plant.harvestRuleId === "early-harvest",
    );
    assert(normal && early);
    assert.equal(records.length, 2);
    const raw = read(
      path.join(__dirname, "../../data_sources/assets/content/Data_Crops.json"),
    )[native];
    assert.equal(
      raw.DaysInPhase.reduce((sum, value) => sum + value),
      6,
    );
    await openClient(page, frame, { id: "(O)" + native });
    const normalSection = "planting:crop-seed-plant:" + normal.seed;
    const earlySection = "planting:crop-seed-plant:" + early.seed;
    await checked(control(page, "profession:5", earlySection), false, i);
    await control(page, "preview:growthFertilizerId", earlySection).focus();
    await control(
      page,
      "preview:growthFertilizerId",
      earlySection,
    ).selectOption("none");
    await readyGrowth(page, "(O)" + native, normalSection, 6);
    await readyGrowth(page, "(O)" + native, earlySection, 1);
    const fertilizer = control(
      page,
      "preview:growthFertilizerId",
      earlySection,
    );
    await fertilizer.focus();
    await fertilizer.selectOption("465");
    await readyGrowth(page, "(O)" + native, earlySection, 1);
    await focused(
      page,
      control(page, "preview:growthFertilizerId", earlySection),
    );
    assert.equal(
      await control(
        page,
        "preview:growthFertilizerId",
        normalSection,
      ).inputValue(),
      "465",
    );
    await checked(control(page, "profession:5", earlySection), true, i);
    await readyGrowth(page, "(O)" + native, earlySection, 1);
    await focused(page, control(page, "profession:5", earlySection));
    assert.equal(
      await control(page, "profession:5", normalSection).isChecked(),
      true,
    );
    await closeItem(page, i);
    return {
      applicable: true,
      entry: "Public native seed API and actual renderer",
      normal: normal.seed,
      early: early.seed,
      baseDays: [6, 1],
      sameControlIdsAtBothSources: true,
      secondSourceFocusPreserved: true,
      sharedPreviewMirrored: true,
    };
  }
  async function localGrowth(page, i) {
    const frame = await route(page, "#/crops/planting/all");
    const trigger = await cropName(frame, i, i.profile);
    const before = await snapshot(page, frame);
    const hash = page.url();
    await press(trigger, i);
    await waitItem(page, "(O)417");
    const initialAgri = await control(page, "profession:5").isChecked();
    const proof = [];
    for (const fertilizer of fertilizers) {
      for (const agriculturist of [false, true]) {
        await growthChoice(
          page,
          i,
          "(O)417",
          "planting:crop-plant:347",
          fertilizer,
          agriculturist,
        );
        await unchanged(page, frame, before);
        proof.push({
          fertilizer,
          agriculturist,
          days: growthOracle[fertilizer][Number(agriculturist)],
        });
      }
    }
    await seedRoundTrip(page, i);
    await unchanged(page, frame, before);
    await itemDialog(page)
      .locator(attr("data-item-section", "planting:crop-plant:347"))
      .scrollIntoViewIfNeeded();
    await refinementShot(page, i, "local-growth", i.presentation);
    await closeItem(page, i);
    await focused(frame, trigger);
    await press(trigger, i);
    await readyGrowth(
      page,
      "(O)417",
      "planting:crop-plant:347",
      growthOracle.none[Number(initialAgri)],
    );
    assert.equal(
      await control(page, "preview:growthFertilizerId").inputValue(),
      "none",
    );
    assert.equal(await control(page, "profession:5").isChecked(), initialAgri);
    await closeItem(page, i);
    await focused(frame, trigger);
    const multiSource = await multiSourceGrowth(page, frame, i);
    await unchanged(page, frame, before);
    assert.equal(page.url(), hash);
    return {
      multiSource,
      nativeSeedId: "347",
      nativeHarvestId: "417",
      nativePhases: [2, 4, 6, 6, 6],
      samples: proof,
      seedBackPreservesPreview: true,
      reopenResetsPreview: true,
      globalAndTableUnchanged: true,
    };
  }
  function equipmentFacts(profile) {
    if (!cache.has(profile)) {
      const bundle = read(
        path.join(build, profile, "work/profile-bundle.json"),
      );
      const equipment = JSON.parse(
        bundle.assemblies.processing.inputs["data:processing-equipment-data"]
          .text,
      );
      assert.deepEqual(Object.keys(equipment).sort(), ["devices", "profile"]);
      const device = equipment.devices.find((row) => row.id === "15");
      assert(device, "The native preserves-jar device is present");
      const raw = read(
        path.join(
          __dirname,
          "../../data_sources/assets",
          profile === "vanilla" ? "game" : "content",
          "Data_CraftingRecipes.json",
        ),
      )["Preserves Jar"].split("/");
      assert.equal(raw[2], "15");
      assert.equal(raw[3], "true");
      const python = `
import json, sys

sys.path.insert(0, "pipeline/src")
from stardew_guide.data.source_json import read_source_json

d = read_source_json(sys.argv[1])
print(
    json.dumps(
        [
            {"when": c["When"], "materials": c["Fields"]["Preserves Jar"]["0"]}
            for c in d["Changes"]
            if c.get("Target") == "Data/CraftingRecipes"
            and "Preserves Jar" in c.get("Fields", {})
        ]
    )
)
`;
      const source = path.join(
        __dirname,
        "../../data_sources/assets/mods/Stardew Valley Expanded/[CP] Stardew Valley Expanded/code/NPCs/Susan.json",
      );
      const readPatch = spawnSync("py", ["-B", "-c", python, source], {
        cwd: path.resolve(__dirname, "../.."),
        encoding: "utf8",
        env: { ...process.env, PYTHONIOENCODING: "utf-8" },
      });
      assert.equal(readPatch.status, 0, readPatch.stderr);
      const patches = JSON.parse(readPatch.stdout);
      assert.equal(patches.length, 2);
      assert(patches.every((row) => row.when.HasSeenEvent === "1000083"));
      assert.equal(patches[0].when.BalancedCrafting, undefined);
      assert.equal(patches[1].when.BalancedCrafting, true);
      const parse = (value) => {
        const tokens = value.trim().split(/\s+/);
        assert.equal(tokens.length % 2, 0);
        return Array.from({ length: tokens.length / 2 }, (_, n) => ({
          id: "(O)" + tokens[n * 2],
          count: Number(tokens[n * 2 + 1]),
        }));
      };
      cache.set(profile, {
        device,
        base: parse(raw[0]),
        standard: parse(patches[0].materials),
        balanced: parse(patches[1].materials),
        balancedBase: nativeBalancedBase(parse),
      });
    }
    return cache.get(profile);
  }
  function nativeBalancedBase(parse) {
    const source = path.join(
      __dirname,
      "../../data_sources/assets/mods/Stardew Valley Expanded/[CP] Stardew Valley Expanded/code/Other/Craftables.json",
    );
    const python = `
import json, sys

sys.path.insert(0, "pipeline/src")
from stardew_guide.data.source_json import read_source_json

d = read_source_json(sys.argv[1])
c = d["Changes"][0]
assert c["When"] == {"BalancedCrafting": True}
print(json.dumps(c["Fields"]["Preserves Jar"]["0"]))
`;
    const result = spawnSync("py", ["-B", "-c", python, source], {
      cwd: path.resolve(__dirname, "../.."),
      encoding: "utf8",
      env: { ...process.env, PYTHONIOENCODING: "utf-8" },
    });
    assert.equal(result.status, 0, result.stderr);
    return parse(JSON.parse(result.stdout));
  }
  const materialsFor = (facts, profile, susan, balanced) =>
    profile === "modded"
      ? susan
        ? balanced
          ? facts.balanced
          : facts.standard
        : balanced
          ? facts.balancedBase
          : facts.base
      : facts.base;
  async function commonMaterials(surface, expected) {
    await surface.waitForFunction(
      (expected) => {
        const sections = [
          ...document.querySelectorAll(
            "#item-detail-dialog [data-item-section]",
          ),
        ].filter((section) =>
          section.dataset.itemSection.startsWith("processing:device-recipe:"),
        );
        if (sections.length !== 1) {
          return false;
        }
        const actual = [...sections[0].querySelectorAll("tbody tr")].map(
          (row) => ({
            id: JSON.parse(
              row.cells[0].querySelector("[data-item-link-reference]").dataset
                .itemLinkReference,
            ).id,
            count: row.cells[1].textContent,
          }),
        );
        return (
          JSON.stringify(actual) ===
          JSON.stringify(
            expected.map((row) => ({ id: row.id, count: String(row.count) })),
          )
        );
      },
      expected,
      { timeout: 60000 },
    );
    assert.equal(
      await itemDialog(surface)
        .locator('[data-item-section^="processing:device-variant:"]')
        .count(),
      0,
    );
  }
  async function deviceControls(surface, i, susan, balanced, local = false) {
    const get = (id) =>
      local
        ? surface.locator(
            "#equipment-detail-dialog input" +
              attr("data-equipment-preview", id),
          )
        : control(surface, "preview:" + id);
    await checked(get("susanCrafting"), susan, i);
    await paint(surface);
    await checked(get("sveBalancedCrafting"), balanced, i);
    await paint(surface);
  }
  async function localMaterials(surface, expected) {
    const dialog = surface.locator("#equipment-detail-dialog");
    await surface.waitForFunction(
      (expected) => {
        const dialog = document.getElementById("equipment-detail-dialog");
        const recipes = dialog?.querySelectorAll("[data-recipe-id]");
        if (recipes?.length !== 1) {
          return false;
        }
        const actual = [...recipes[0].querySelectorAll("li[data-item-id]")].map(
          (row) => ({
            id: row.dataset.itemId,
            count: Number(row.dataset.count),
          }),
        );
        return JSON.stringify(actual) === JSON.stringify(expected);
      },
      expected,
      { timeout: 60000 },
    );
    assert.equal(await dialog.locator("[data-recipe-id]").count(), 1);
  }
  async function deviceApplicability(page, frame, i) {
    const proof = [];
    for (const [id, recipe] of [
      ["12", "Keg"],
      ["163", "Cask"],
      ["15", "Preserves Jar"],
    ]) {
      const result = await query(page, { id: "(BC)" + id });
      const section = result.sections.find(
        (section) => section.id === "processing:device-recipe:" + recipe,
      );
      assert(section);
      assert.deepEqual(
        (section.controls || []).map((control) => control.id),
        i.profile === "modded"
          ? ["preview:susanCrafting", "preview:sveBalancedCrafting"]
          : [],
      );
      proof.push({
        id,
        recipe,
        controls: (section.controls || []).map((control) => control.id),
        entry: "Public immutable facet query",
      });
    }
    for (const [id, recipe, expectedControls] of [
      [
        "13",
        "Furnace",
        i.profile === "modded" ? ["preview:sveBalancedCrafting"] : [],
      ],
      ["MushroomLog", "Mushroom Log", []],
    ]) {
      await openClient(page, frame, { id: "(BC)" + id });
      const section = itemDialog(page).locator(
        attr("data-item-section", "processing:device-recipe:" + recipe),
      );
      await section.waitFor({ state: "visible" });
      assert.deepEqual(
        await itemDialog(page)
          .locator("[data-item-preview-control]")
          .evaluateAll((nodes) =>
            nodes.map((node) => node.dataset.itemPreviewControl),
          ),
        expectedControls,
      );
      assert.equal(
        await itemDialog(page).locator("[data-item-preview-control]").count(),
        await section.locator("[data-item-preview-control]").count(),
      );
      if (id === "13" && i.profile === "modded") {
        await checked(control(page, "preview:sveBalancedCrafting"), true, i);
        await commonMaterials(page, [
          { id: "(O)378", count: 50 },
          { id: "(O)390", count: 80 },
        ]);
      }
      await compactControls(page);
      await closeItem(page, i);
      proof.push({
        id,
        recipe,
        controls: expectedControls,
        entry: "Public native device client and actual renderer",
      });
    }
    return proof;
  }
  async function localDevice(page, i) {
    const facts = equipmentFacts(i.profile);
    const frame = await route(page, "#/processing/devices");
    const reference = { id: "(BC)15" };
    const hash = page.url();
    const before = await snapshot(page, frame);
    await openClient(page, frame, reference);
    await waitItem(page, "15");
    const proof = [];
    if (i.profile === "vanilla") {
      assert.equal(
        await itemDialog(page)
          .locator(
            '[data-item-preview-control^="preview:susan"],[data-item-preview-control="preview:sveBalancedCrafting"]',
          )
          .count(),
        0,
      );
      await commonMaterials(page, facts.base);
    } else {
      for (const [susan, balanced] of combinations) {
        await deviceControls(page, i, susan, balanced);
        const expected = materialsFor(facts, i.profile, susan, balanced);
        await commonMaterials(page, expected);
        await unchanged(page, frame, before);
        proof.push({ susan, balanced, materials: expected });
      }
    }
    const expected = materialsFor(
      facts,
      i.profile,
      i.profile === "modded",
      i.profile === "modded",
    );
    const material = itemDialog(page)
      .locator(
        attr("data-item-section", "processing:device-recipe:Preserves Jar") +
          " " +
          attr("data-item-link-id", expected[0].id),
      )
      .first();
    await material.scrollIntoViewIfNeeded();
    const location = await material.getAttribute("data-item-link-location");
    await press(material, i);
    await waitItem(page, expected[0].id);
    await press(itemDialog(page).locator("[data-item-detail-back]"), i);
    await waitItem(page, "15");
    await commonMaterials(page, expected);
    await focused(
      page,
      itemDialog(page).locator(attr("data-item-link-location", location)),
    );
    await itemDialog(page)
      .locator(
        attr("data-item-section", "processing:device-recipe:Preserves Jar"),
      )
      .scrollIntoViewIfNeeded();
    await compactControls(page);
    await refinementShot(page, i, "local-device", i.presentation);
    await closeItem(page, i);
    await unchanged(page, frame, before);
    await frame.locator("#equipment-search").fill(facts.device.name);
    await paint(frame);
    const trigger = frame.locator(
      "#equipment-table .equipment-detail-link" +
        attr("data-equipment-id", "15"),
    );
    await press(trigger, i);
    const parent = frame.locator("#equipment-detail-dialog");
    await parent.waitFor({ state: "visible" });
    const afterSearch = await snapshot(page, frame);
    await localMaterials(frame, facts.base);
    if (i.profile === "modded") {
      for (const [susan, balanced] of combinations) {
        await deviceControls(frame, i, susan, balanced, true);
        await localMaterials(
          frame,
          materialsFor(facts, i.profile, susan, balanced),
        );
        await unchanged(page, frame, afterSearch);
      }
    } else {
      assert.equal(await parent.locator("[data-equipment-preview]").count(), 0);
    }
    const child = parent
      .locator(attr("data-equipment-material-id", expected[0].id))
      .first();
    await child.scrollIntoViewIfNeeded();
    await press(child, i);
    await waitItem(page, expected[0].id);
    await closeItem(page, i);
    await parent.waitFor({ state: "visible" });
    await localMaterials(frame, expected);
    await focused(
      frame,
      parent
        .locator(attr("data-equipment-material-id", expected[0].id))
        .first(),
    );
    await press(parent.locator("#equipment-detail-close"), i);
    await parent.waitFor({ state: "hidden" });
    await focused(frame, trigger);
    await press(trigger, i);
    await parent.waitFor({ state: "visible" });
    await localMaterials(frame, facts.base);
    await press(parent.locator("#equipment-detail-close"), i);
    await focused(frame, trigger);
    const applicability = await deviceApplicability(page, frame, i);
    await unchanged(page, frame, afterSearch);
    assert.equal(page.url(), hash);
    return {
      applicability,
      nativeDeviceId: "15",
      nativeRecipeId: "Preserves Jar",
      base: facts.base,
      combinations: proof,
      commonAndNaturalTopic: true,
      childBackPreservesPreview: true,
      reopenResetsPreview: true,
    };
  }
  async function standalonePreview(page, i) {
    const evidence = [];
    for (const kind of ["planting", "fish"]) {
      const name =
        kind === "planting"
          ? "星露谷Mod收益全表.html"
          : "星露谷Mod鱼类价格.html";
      const separate = await page.context().newPage();
      for (const event of ["pageerror", "console", "requestfailed"]) {
        separate.on(event, (value) => {
          if (event === "console" && value.type() !== "error") {
            return;
          }
          recordError({
            ...i,
            standalone: kind,
            type: event,
            message:
              event === "pageerror"
                ? value.message
                : event === "console"
                  ? value.text()
                  : value.failure()?.errorText,
          });
        });
      }
      try {
        const url = reportUrl(build, i.profile, name, page.url()).href;
        await separate.goto(url, {
          waitUntil: "domcontentloaded",
          timeout: 120000,
        });
        await separate.waitForFunction(
          () => window.GuidePage?.isActive(),
          null,
          { timeout: 120000 },
        );
        if (kind === "planting") {
          const trigger = await cropName(separate, i, i.profile, true);
          const before = await snapshot(separate);
          const samples = [];
          await press(trigger, i);
          await waitItem(separate, "(O)417");
          for (const fertilizer of fertilizers) {
            for (const agriculturist of [false, true]) {
              await growthChoice(
                separate,
                i,
                "(O)417",
                "planting:crop-plant:347",
                fertilizer,
                agriculturist,
              );
              await unchanged(separate, separate, before);
              samples.push({
                fertilizer,
                agriculturist,
                days: growthOracle[fertilizer][Number(agriculturist)],
              });
            }
          }
          await seedRoundTrip(separate, i);
          await closeItem(separate, i);
          await focused(separate, trigger);
          await unchanged(separate, separate, before);
          evidence.push({
            kind,
            relative: reportRelativePath(i.profile, name),
            entry: "Natural crop name",
            samples,
            seedReturnPreserved: true,
            globalAndTableUnchanged: true,
            urlUnchanged: true,
          });
        } else {
          const trigger = separate
            .locator("#raw-fish-table button[data-fish-detail]")
            .first();
          await trigger.waitFor({ state: "visible" });
          const native = await trigger.getAttribute("data-fish-detail");
          const before = await snapshot(separate);
          await press(trigger, i);
          await waitItem(separate, "(O)" + native);
          await closeItem(separate, i);
          await focused(separate, trigger);
          const provider = separate
            .frames()
            .find(
              (frame) =>
                new URLSearchParams(frame.url().split("?")[1] || "").get(
                  "item-detail-provider",
                ) === "1",
            );
          assert(provider);
          await provider.evaluate(() => {
            window.__cataloguePreviewMessages = [];
            window.addEventListener("message", (event) => {
              if (
                event.source === parent &&
                event.data?.protocolVersion === 1 &&
                event.data.type === "stardew-item-detail-query"
              ) {
                window.__cataloguePreviewMessages.push({
                  reference: event.data.reference,
                  preview: event.data.preview,
                });
              }
            });
          });
          await separate.evaluate(() =>
            GuideItemDetails.open({ id: "(O)698", quality: 0, preserve: null }),
          );
          await waitItem(separate, "(O)698");
          const site = itemDialog(separate)
            .locator('[data-item-link-kind="fishing-site"]')
            .first();
          await site.waitFor({ state: "visible" });
          const target = JSON.parse(
            await site.getAttribute("data-item-link-reference"),
          );
          await press(site, i);
          await waitItem(separate, target.id);
          await press(
            itemDialog(separate).locator("[data-item-detail-back]"),
            i,
          );
          await waitItem(separate, "(O)698");
          const messages = await provider.evaluate(
            () => window.__cataloguePreviewMessages,
          );
          const expectedPreview = await separate.evaluate(() =>
            GuideItemDetailModel.preview(),
          );
          assert(messages.length >= 3);
          assert(
            messages.every(
              (message) =>
                JSON.stringify(message.preview) ===
                JSON.stringify(expectedPreview),
            ),
            "The standalone fish report transports the explicit default local " +
              "preview without creating an ineffective UI switch",
          );
          await closeItem(separate, i);
          await unchanged(separate, separate, before);
          evidence.push({
            kind,
            relative: reportRelativePath(i.profile, name),
            entry:
              "Natural fish name plus public native-698 client and real fishing-site relation",
            newLocalFishControls: false,
            transportedPreview: expectedPreview,
            messages: messages.length,
            relatedReturn: true,
            globalAndTableUnchanged: true,
            urlUnchanged: true,
          });
        }
        assert.equal(separate.url(), url);
      } finally {
        await separate.close();
      }
    }
    return evidence;
  }
  function priceFacts(profile) {
    const key = "price:" + profile;
    if (!cache.has(key)) {
      const folder = path.join(__dirname, "../../data_sources/assets");
      const objects = read(
        path.join(
          folder,
          profile === "vanilla" ? "game" : "content",
          "Data_Objects.json",
        ),
      );
      const python = `
import json, sys

sys.path.insert(0, "pipeline/src")
from pathlib import Path
from stardew_guide.data.source_json import read_source_json as r

p = Path(sys.argv[1])
s = p / "mods/Stardew Valley Expanded/[CP] Stardew Valley Expanded"
m = r(s / "code/NPCs/Morgan.json")
n = r(s / "code/NPCs/Marnie.json")
names = r(s / "i18n/zh.json")
print(
    json.dumps(
        {
            "morgan": [c for c in m["Changes"] if c.get("Target") == "Data/Objects"],
            "marnie": [c for c in n["Changes"] if c.get("Target") == "Data/Objects"],
            "names": {k: names[k] for k in ("Cheesewheel.01", "Cheesewheel.03")},
        }
    )
)
`;
      const native = spawnSync("py", ["-3.12", "-B", "-c", python, folder], {
        cwd: path.resolve(__dirname, "../.."),
        encoding: "utf8",
        env: { ...process.env, PYTHONIOENCODING: "utf-8" },
      });
      assert.equal(
        native.status,
        0,
        String(
          native.error ||
            native.stderr ||
            native.signal ||
            "Native source reader failed",
        ),
      );
      const patches = JSON.parse(native.stdout);
      assert.equal(patches.morgan.length, 23);
      assert.equal(patches.marnie.length, 2);
      assert(
        patches.marnie.every(
          (change) =>
            change.When["HasSeenEvent: anyPlayer| contains=1000026"] === true,
        ),
      );
      cache.set(key, { objects, patches });
    }
    return cache.get(key);
  }
  function eventObject(profile, id, events) {
    const { objects, patches } = priceFacts(profile);
    const value = { ...objects[id] };
    if (profile === "vanilla") {
      return value;
    }
    for (const patch of patches.morgan.filter(
      (change) => String(change.TargetField[0]) === id,
    )) {
      const keys = Object.keys(patch.When);
      const current = patch.When.HasSeenEvent === "5978939";
      const any = keys.some(
        (key) => key.includes("5978939") && patch.When[key] === true,
      );
      const cheese = keys.some(
        (key) => key.includes("1000026") && patch.When[key] === true,
      );
      assert(
        current || any,
        "The selected native patch has an explicit Morgan scope",
      );
      if (
        (current
          ? events.morganAnimalGoodsCurrent
          : events.morganAnimalGoods) &&
        (!cheese || events.marnieCheese)
      ) {
        Object.assign(value, patch.Entries);
      }
    }
    for (const patch of patches.marnie.filter(
      (change) => String(change.TargetField[0]) === id,
    )) {
      if (events.marnieCheese) {
        Object.assign(value, patch.Entries);
      }
    }
    return value;
  }
  const eventStates = [
    {
      morganAnimalGoods: false,
      morganAnimalGoodsCurrent: false,
      marnieCheese: false,
    },
    {
      morganAnimalGoods: true,
      morganAnimalGoodsCurrent: false,
      marnieCheese: false,
    },
    {
      morganAnimalGoods: true,
      morganAnimalGoodsCurrent: true,
      marnieCheese: false,
    },
    {
      morganAnimalGoods: false,
      morganAnimalGoodsCurrent: false,
      marnieCheese: true,
    },
    {
      morganAnimalGoods: true,
      morganAnimalGoodsCurrent: false,
      marnieCheese: true,
    },
    {
      morganAnimalGoods: true,
      morganAnimalGoodsCurrent: true,
      marnieCheese: true,
    },
  ];
  const eventKeys = [
    "morganAnimalGoodsCurrent",
    "morganAnimalGoods",
    "marnieCheese",
  ];
  async function setPriceEvents(page, i, events) {
    for (const id of eventKeys) {
      const input = control(page, "event:" + id);
      if (await input.count()) {
        await checked(input, false, i);
        await waitItem(
          page,
          await itemDialog(page).getAttribute("data-item-id"),
        );
      }
    }
    for (const id of [
      "morganAnimalGoods",
      "morganAnimalGoodsCurrent",
      "marnieCheese",
    ]) {
      const input = control(page, "event:" + id);
      if (events[id] && (await input.count())) {
        await checked(input, true, i);
        await waitItem(
          page,
          await itemDialog(page).getAttribute("data-item-id"),
        );
      }
    }
  }
  async function priceResult(page, id, events) {
    return page.evaluate(
      ({ id, events }) =>
        GuideItemDetailService.query(
          { id: "(O)" + id, quality: 0, preserve: null },
          GuideConditionRuntime.current(),
          { ...GuideItemDetailModel.preview(), events },
        ),
      { id, events },
    );
  }
  function expectedPriceRows(profile, id, events) {
    const object = eventObject(profile, id, events);
    const qualities = truth[profile].cooking.labels.qualities;
    return [0, 1, 2, 4].map((quality) => {
      const price = Math.trunc(object.Price * (1 + 0.25 * quality));
      if (object.Edibility <= -300) {
        return [qualities[String(quality)], price];
      }
      const energy =
        Math.ceil(object.Edibility * 2.5) + quality * object.Edibility;
      const health =
        object.Edibility < 0
          ? 0
          : Math.trunc(Math.fround(Math.fround(energy) * Math.fround(0.45)));
      return [qualities[String(quality)], energy, health, price];
    });
  }
  async function localPriceEvents(page, i) {
    const frame = await route(page, "#/cooking/catalogue");
    const before = await snapshot(page, frame);
    const hash = page.url();
    const derived = await page.evaluate(() =>
      GuideConditions.derive(GuideConditionRuntime.current()),
    );
    assert.equal(
      derived.rancher,
      false,
      "This native event oracle uses the explicitly unselected global price professions",
    );
    assert.equal(derived.artisan, false);
    const proof = [];
    for (const id of ["176", "424", "426", "438", "440"]) {
      await openClient(page, frame, {
        id: "(O)" + id,
        quality: 0,
        preserve: null,
      });
      const states = i.profile === "modded" ? eventStates : [eventStates[0]];
      for (const events of states) {
        if (i.profile === "modded") {
          await setPriceEvents(page, i, events);
        } else {
          assert.equal(
            await itemDialog(page)
              .locator(
                '[data-item-preview-control^="event:morgan"],[data-item-preview-control="event:marnieCheese"]',
              )
              .count(),
            0,
          );
        }
        const result = await priceResult(page, id, events);
        const native = eventObject(i.profile, id, events);
        const edible = native.Edibility > -300;
        const sectionId = edible
          ? "cooking:cooking-consumption"
          : i.profile === "vanilla" && id === "440"
            ? "animals:animal-product-prices"
            : "cooking:cooking-detail-event-prices";
        const section = result.sections.find(
          (section) => section.id === sectionId,
        );
        assert(
          section,
          "Current event effects have one explicit current-price section: " +
            i.profile +
            "/(O)" +
            id +
            " expected " +
            sectionId,
        );
        assert.deepEqual(
          section.rows.values.map((row) => row.slice(0, edible ? 4 : 2)),
          expectedPriceRows(i.profile, id, events),
        );
        assert.equal(
          result.sections.filter(
            (section) =>
              section.id === sectionId ||
              section.id === "animals:animal-product-prices",
          ).length,
          1,
          "Cross-owner item prices are presented once",
        );
        if (!edible) {
          assert(
            !result.sections.some(
              (section) => section.id === "cooking:cooking-consumption",
            ),
            "Wool is not converted into food by an event-price preview",
          );
        }
        const name =
          i.profile === "modded" &&
          events.marnieCheese &&
          ["424", "426"].includes(id)
            ? priceFacts(i.profile).patches.names[
                id === "424" ? "Cheesewheel.01" : "Cheesewheel.03"
              ]
            : truth[i.profile].cooking.ingredientItems.find(
                (item) => item.id === "(O)" + id,
              ).name;
        assert.equal(result.item.name, name);
        await renderedItem(page, result);
        await compactControls(page);
        const effectSection = itemDialog(page).locator(
          attr("data-item-section", sectionId),
        );
        assert.equal(
          await itemDialog(page).locator("[data-item-preview-control]").count(),
          await effectSection.locator("[data-item-preview-control]").count(),
          "All price controls are beside their one price/consumption result",
        );
        await unchanged(page, frame, before);
        proof.push({
          id,
          events,
          price: native.Price,
          edibility: native.Edibility,
          name,
          rows: section.rows.values,
        });
        if (
          id === "426" &&
          events.morganAnimalGoodsCurrent &&
          events.marnieCheese
        ) {
          await itemDialog(page)
            .locator(attr("data-item-section", sectionId))
            .scrollIntoViewIfNeeded();
          await compactControls(page);
          await refinementShot(page, i, "local-price-events", i.presentation);
        }
      }
      await closeItem(page, i);
      await openClient(page, frame, {
        id: "(O)" + id,
        quality: 0,
        preserve: null,
      });
      await renderedItem(page, await priceResult(page, id, {}));
      await closeItem(page, i);
      await unchanged(page, frame, before);
    }
    assert.equal(page.url(), hash);
    return {
      nativePatchSources: [
        "SVE/code/NPCs/Morgan.json",
        "SVE/code/NPCs/Marnie.json",
      ],
      scopeOrder:
        "Morgan native scopes first; later Marnie overwrites the two cheeses",
      samples: proof,
      priceAndConsumptionNativeFloat32Oracle: true,
      nonfoodRemainsNonfood: true,
      reopenResetsLocalEvents: true,
      globalAndTableUnchanged: true,
    };
  }
  return [
    ["details-local-growth", localGrowth],
    ["details-local-device", localDevice],
    ["standalone-local-preview", standalonePreview],
    ["price-event-local", localPriceEvents],
  ];
};
