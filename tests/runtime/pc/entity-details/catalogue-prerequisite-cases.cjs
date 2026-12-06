// 使用当前实际入口及公开元数据 API。
"use strict";
const Cell = require("../../../helpers/item-detail-cell-oracle.cjs");
const {
  reportRelativePath,
  reportUrl,
} = require("../../../helpers/pc-report-path.cjs");
module.exports = function prerequisiteCases(context) {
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
  const rawRef = (link) =>
    link.reference ||
    (link.kind === "item" ? { id: link.id } : { kind: link.kind, id: link.id });
  function devices(profile) {
    if (!cache.has(profile)) {
      const bundle = JSON.parse(
        fs.readFileSync(
          path.join(build, profile, "work/profile-bundle.json"),
          "utf8",
        ),
      );
      const slot =
        bundle.assemblies.processing.inputs["data:processing-equipment-data"];
      cache.set(profile, JSON.parse(slot.text).devices);
    }
    return cache.get(profile);
  }
  async function show(page, frame, reference) {
    const value = await query(page, reference);
    assert.equal(value.status, "ready");
    await openClient(page, frame, reference);
    await waitItem(page, value.reference.id);
    await renderedItem(page, value);
    return value;
  }
  async function follow(page, i, button) {
    const reference = JSON.parse(
      await button.getAttribute("data-item-link-reference"),
    );
    const value = await query(page, reference);
    assert.equal(value.status, "ready");
    await press(button, i);
    await waitItem(page, value.reference.id);
    await renderedItem(page, value);
    return { reference, value };
  }
  async function back(page, i, id) {
    await press(itemDialog(page).locator("[data-item-detail-back]"), i);
    await waitItem(page, id);
    await paint(page);
  }
  async function metadata(page, reference) {
    return page.evaluate((reference) => {
      const entries = [];
      let descriptor;
      for (const frame of document.querySelectorAll("#app-content iframe")) {
        const method = frame.contentWindow?.GuideItemFacet?.describe;
        if (method) {
          entries.push(method(reference));
        }
        descriptor ??= frame.contentWindow?.GuideEntityDescriptor;
      }
      if (!descriptor) {
        throw new Error("Missing current domain descriptor module");
      }
      return descriptor.combine(entries);
    }, reference);
  }
  async function equipmentEntry(frame, i, native, material) {
    await frame.locator("#equipment-search").fill(native.name);
    await paint(frame);
    const trigger = frame.locator(
      "#equipment-table .equipment-detail-link" +
        attr("data-equipment-id", native.id),
    );
    await press(trigger, i);
    const parent = frame.locator("#equipment-detail-dialog");
    await parent.waitFor({ state: "visible" });
    const button = parent
      .locator(attr("data-equipment-material-id", material))
      .first();
    await button.waitFor({ state: "visible" });
    return { parent, button, trigger };
  }

  async function bcNavigation(page, i) {
    const frame = await route(page, "#/processing/devices");
    const proof = [];
    for (const [parentId, nativeId] of [
      ["HeavyFurnace", "13"],
      ["DeluxeWormBin", "154"],
    ]) {
      const native = devices(i.profile).find((row) => row.id === parentId);
      assert(native);
      assert(
        native.recipes.some((recipe) =>
          recipe.materials.some(
            (material) => material.itemId === "(BC)" + nativeId,
          ),
        ),
        "Independent captured recipe contains this native BC material",
      );
      const { parent, button, trigger } = await equipmentEntry(
        frame,
        i,
        native,
        "(BC)" + nativeId,
      );
      const preferences = await frame.evaluate(() =>
        structuredClone(GuidePage.current().preferences),
      );
      const hash = page.url();
      await button.scrollIntoViewIfNeeded();
      const parentScroll = await parent.evaluate(
        (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
      );
      await press(button, i);
      await waitItem(page, nativeId);
      assert.equal(await parent.isVisible(), false);
      const result = await query(page, { id: "(BC)" + nativeId });
      assert.deepEqual(result.reference, {
        kind: "processing-device",
        id: nativeId,
      });
      assert.equal(
        await itemDialog(page).getAttribute("data-entity-kind"),
        "processing-device",
      );
      await renderedItem(page, result);
      if (nativeId === "13") {
        await refinementShot(page, i, "prereq-bc-device", i.presentation);
      }
      const material = Cell.resultLinks(result).find(
        (link) => link.kind === "item" && link.id.startsWith("(O)"),
      );
      assert(material);
      const child = itemDialog(page)
        .locator(
          attr("data-item-link-kind", "item") +
            attr("data-item-link-id", material.id),
        )
        .first();
      await child.scrollIntoViewIfNeeded();
      await child.focus();
      const childLocation = await child.getAttribute("data-item-link-location");
      const scroll = await itemDialog(page).evaluate(
        (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
      );
      await follow(page, i, child);
      await back(page, i, nativeId);
      assert.equal(
        await itemDialog(page).evaluate(
          (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
        ),
        scroll,
      );
      assert.equal(
        await page.evaluate(
          () => document.activeElement?.dataset.itemLinkLocation,
        ),
        childLocation,
      );
      await closeItem(page, i);
      await parent.waitFor({ state: "visible" });
      assert.equal(
        await parent.evaluate(
          (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
        ),
        parentScroll,
      );
      await focused(
        frame,
        parent
          .locator(attr("data-equipment-material-id", "(BC)" + nativeId))
          .first(),
      );
      await press(parent.locator("#equipment-detail-close"), i);
      await parent.waitFor({ state: "hidden" });
      try {
        await focused(frame, trigger);
      } catch (error) {
        const observed = await frame.evaluate(() => ({
          activeTag: document.activeElement?.tagName,
          activeId: document.activeElement?.id,
          activeClass: document.activeElement?.className,
          activeText: document.activeElement?.textContent?.slice(0, 100),
          activeEquipment: document.activeElement?.dataset.equipmentId,
        }));
        throw new Error(
          "Parent close did not return to its table name: " +
            JSON.stringify(observed),
        );
      }
      assert.equal(page.url(), hash);
      assert.deepEqual(
        await frame.evaluate(() => GuidePage.current().preferences),
        preferences,
      );
      proof.push({
        parentId,
        nativeMaterial: "(BC)" + nativeId,
        canonical: result.reference,
        itemMaterial: material.id,
        actualEntry:
          "equipment-table → local equipment material → common device → O material",
        scrollAndFocusRestored: true,
      });
    }
    const separate = await page.context().newPage();
    const filename = "星露谷四季加工优先级.html";
    const url =
      reportUrl(build, i.profile, filename, page.url()).href +
      "#processing-devices";
    separate.on("pageerror", (error) =>
      recordError({
        ...i,
        standalone: "bc-material",
        type: "page",
        message: error.message,
      }),
    );
    separate.on("console", (message) => {
      if (message.type() === "error") {
        recordError({
          ...i,
          standalone: "bc-material",
          type: "console",
          message: message.text(),
        });
      }
    });
    separate.on("requestfailed", (request) =>
      recordError({
        ...i,
        standalone: "bc-material",
        type: "request",
        message: request.failure()?.errorText,
      }),
    );
    try {
      await separate.goto(url, {
        waitUntil: "domcontentloaded",
        timeout: 120000,
      });
      await separate.waitForFunction(() => GuidePage?.isActive(), null, {
        timeout: 120000,
      });
      const native = devices(i.profile).find(
        (row) => row.id === "HeavyFurnace",
      );
      const entry = await equipmentEntry(separate, i, native, "(BC)13");
      await press(entry.button, i);
      await waitItem(separate, "13");
      assert.equal(
        await itemDialog(separate).getAttribute("data-entity-kind"),
        "processing-device",
      );
      assert.equal(await entry.parent.isVisible(), false);
      await closeItem(separate, i);
      await entry.parent.waitFor({ state: "visible" });
      await focused(
        separate,
        entry.parent
          .locator(attr("data-equipment-material-id", "(BC)13"))
          .first(),
      );
      assert.equal(separate.url(), url);
      await press(entry.parent.locator("#equipment-detail-close"), i);
      await entry.parent.waitFor({ state: "hidden" });
      await focused(separate, entry.trigger);
      assert.equal(separate.url(), url);
    } finally {
      await separate.close();
    }
    return {
      routes: proof,
      standalone: {
        relative: reportRelativePath(i.profile, filename),
        nativeMaterial: "(BC)13",
        canonical: { kind: "processing-device", id: "13" },
        actualPage: true,
        parentFocusRestored: true,
        tableFocusRestored: true,
        urlUnchanged: true,
      },
    };
  }

  async function bcBoundaries(page, i) {
    const frame = await route(page, "#/cooking/catalogue");
    const native = devices(i.profile).filter((row) => row.id !== "Mill");
    assert.equal(native.length, i.profile === "vanilla" ? 39 : 52);
    const rows = await page.evaluate(
      async (ids) => {
        const output = [];
        for (const id of ids) {
          const result = await GuideItemDetailService.query({
            id: "(BC)" + id,
          });
          output.push({
            nativeId: id,
            status: result.status,
            reference: result.reference,
            name: result.item?.name,
          });
        }
        return output;
      },
      native.map((row) => row.id),
    );
    for (const row of rows) {
      assert.equal(row.status, "ready");
      assert.deepEqual(row.reference, {
        kind: "processing-device",
        id: row.nativeId,
      });
      assert.equal(
        row.name,
        native.find((device) => device.id === row.nativeId).name,
      );
    }
    for (const reference of [
      { id: "(BC)13" },
      { id: "(BC)13", quality: 0 },
      { id: "(BC)13", preserve: null },
      { id: "(BC)13", quality: 0, preserve: null },
    ]) {
      assert.deepEqual((await query(page, reference)).reference, {
        kind: "processing-device",
        id: "13",
      });
    }
    const rejected = [
      ...[1, 2, 4].map((quality) => ({ id: "(BC)13", quality })),
      { id: "(BC)13", variantId: "explicit-unrecorded-native-variant" },
      { id: "(BC)13", preserve: "(O)24" },
    ];
    for (const reference of rejected) {
      const result = await query(page, reference);
      assert.equal(result.status, "unavailable");
      assert.deepEqual(
        result.reference,
        reference,
        "Explicit unsupported conditions are not silently removed",
      );
    }
    const ordinary = await show(page, frame, { id: "(BC)272" });
    assert.deepEqual(ordinary.reference, { id: "(BC)272" });
    assert.equal(
      await itemDialog(page).getAttribute("data-entity-kind"),
      "item",
    );
    await closeItem(page, i);
    assert.equal((await query(page, { id: "(BC)Mill" })).status, "unavailable");
    const mill = await show(page, frame, {
      kind: "processing-device",
      id: "Mill",
    });
    assert.equal(mill.item.id, "Mill");
    await closeItem(page, i);
    return {
      nativeMappings: rows,
      coverage: "Public batch queries, not individual UI clicks",
      unsupportedReferences: rejected,
      nonProductionNativeId: "(BC)272",
      mill: "building/Mill → processing-device/Mill; (BC)Mill unavailable",
    };
  }

  async function harvestToSeed(page, i, seedId) {
    const crop = truth[i.profile]["crop-page-model"];
    const fact = crop.views.plants[seedId];
    const native = crop.visiblePlants.find((row) => row.seed === seedId);
    assert(fact && native);
    const woody = native.kindId !== "crop";
    const frame = await route(
      page,
      woody ? "#/crops/woody/all" : "#/crops/planting/all",
    );
    const item = truth[i.profile].cooking.ingredientItems.find(
      (row) => row.id === "(O)" + fact.itemId,
    );
    assert(item);
    const search = frame
      .locator("input.filter:visible,input.planting-search:visible")
      .first();
    await search.fill(item.name);
    await paint(frame);
    const trigger = frame
      .locator(
        "button[data-crop-item-name]" + attr("data-item-id", fact.itemId),
      )
      .first();
    await trigger.waitFor({ state: "visible" });
    const preferences = await frame.evaluate(() =>
      structuredClone(CropPage.current().preferences),
    );
    const hash = page.url();
    await press(trigger, i);
    await waitItem(page, "(O)" + fact.itemId);
    const seedButton = itemDialog(page)
      .locator(
        attr("data-item-link-kind", "item") +
          attr("data-item-link-id", fact.seedItem.id),
      )
      .first();
    await seedButton.scrollIntoViewIfNeeded();
    await follow(page, i, seedButton);
    const result = await query(page, {
      id: fact.seedItem.id,
      quality: 0,
      preserve: null,
    });
    assert.equal(result.item.name, fact.seedItem.name);
    assert(
      result.sections.some(
        (section) => section.id === "planting:crop-seed-plant:" + seedId,
      ),
    );
    const planting = result.sections.find(
      (section) => section.id === "planting:crop-seed-plant:" + seedId,
    );
    const expected = crop.methods.professions.none.selectionPlans[seedId];
    assert.deepEqual(
      planting.rows.values.map((row) => Cell.cellLinks(row[0])[0].id),
      expected.map((row) => "(O)" + row.item),
    );
    assert.deepEqual(
      planting.rows.values.map((row) => row[1]),
      expected.map((row) => row.amount),
    );
    assert.equal(
      await frame.locator("#crop-detail-dialog[open]").count(),
      0,
      "The retired local plant UI is not restored",
    );
    if (seedId === "472") {
      await refinementShot(page, i, "prereq-seed", i.presentation);
    }
    const product = Cell.resultLinks(result).find(
      (link) => link.kind === "item" && link.id === "(O)" + fact.itemId,
    );
    assert(product);
    await follow(
      page,
      i,
      itemDialog(page).locator(attr("data-item-link-id", product.id)).first(),
    );
    await back(page, i, fact.seedItem.id);
    await back(page, i, "(O)" + fact.itemId);
    await closeItem(page, i);
    await focused(frame, trigger);
    assert.equal(page.url(), hash);
    assert.deepEqual(
      await frame.evaluate(() => CropPage.current().preferences),
      preferences,
    );
    return {
      seedItem: fact.seedItem.id,
      harvest: "(O)" + fact.itemId,
      actualEntry:
        "Existing crop name → common harvest seed reference → native seed → harvest",
      outputIds: expected.map((row) => row.item),
      localPlantUi: false,
      focusAndPreferencesRestored: true,
    };
  }
  async function seedNavigation(page, i) {
    return {
      entries: [
        await harvestToSeed(page, i, "472"),
        await harvestToSeed(page, i, "628"),
      ],
    };
  }

  async function seedRules(page, i) {
    const frame = await route(page, "#/crops/planting/all");
    const crop = truth[i.profile]["crop-page-model"];
    const nativeSeeds = [
      ...new Set(
        Object.values(crop.views.plants).map((row) => row.seedItem.id),
      ),
    ];
    assert.equal(nativeSeeds.length, i.profile === "vanilla" ? 55 : 277);
    const descriptors = await frame.evaluate(
      (ids) => ids.map((id) => GuideItemFacet.describe({ id })),
      nativeSeeds,
    );
    assert(
      descriptors.every(
        (row) =>
          row.status === "ready" &&
          row.detailReference.id === row.nativeReference.id &&
          row.classification.primaryId === "seed",
      ),
    );
    assert.equal(
      new Set(descriptors.map((row) => row.nativeReference.id)).size,
      nativeSeeds.length,
    );
    const proof = {
      nativeSeedDescriptions: descriptors.length,
      qualityAndRuleDoNotCreateNativeRows: true,
    };
    if (i.profile === "modded") {
      const pepper = "Cornucopia_BellPepperSeeds";
      const reference = { id: crop.views.plants[pepper].seedItem.id };
      const result = await show(page, frame, reference);
      const section = result.sections.find(
        (row) => row.id === "planting:crop-seed-plant:" + pepper,
      );
      const ids = section.rows.values.map(
        (row) => Cell.cellLinks(row[0])[0].id,
      );
      assert.deepEqual(
        ids,
        [
          "Cornucopia_BellPepper",
          "Cornucopia_BellPepperYellow",
          "Cornucopia_BellPepperOrange",
          "Cornucopia_BellPepperGreen",
        ].map((id) => "(O)" + id),
      );
      await closeItem(page, i);
      const base = "Cornucopia_MungBeans";
      const early = "Cornucopia_MungBeans__early";
      const seedId = crop.views.plants[base].seedItem.id;
      assert.equal(crop.views.plants[early].seedItem.id, seedId);
      const mung = await show(page, frame, { id: seedId });
      const modes = mung.sections.filter(
        (row) =>
          row.id.startsWith("planting:crop-seed-plant:") &&
          !row.id.endsWith(":maturity"),
      );
      assert.equal(modes.length, 2);
      assert.deepEqual(
        modes
          .map(
            (row) =>
              row.facts.find((fact) => fact.label === "成熟（天）").value,
          )
          .sort((a, b) => a - b),
        [1, 6],
      );
      assert.equal(
        mung.sections.filter(
          (row) => row.id === "planting:crop-seed-acquisition",
        ).length,
        1,
      );
      const descriptor = await frame.evaluate(
        (id) => GuideItemFacet.describe({ id }),
        seedId,
      );
      assert(descriptor.acquisition.methodIds.includes("fishing"));
      assert(
        !descriptor.acquisition.methodIds.includes("purchase"),
        "The old planning boolean does not invent a shop",
      );
      await closeItem(page, i);
      proof.modded = {
        fourNativePepperOutputs: ids,
        oneMungSeed: seedId,
        twoRules: [base, early],
        fishingAcquisition: true,
      };
    }
    return proof;
  }

  async function useFacts(page, i) {
    const frame = await route(page, "#/cooking/catalogue");
    const saved = await page.evaluate(() =>
      structuredClone(GuideConditionRuntime.selection()),
    );
    const proof = {
      entryMode:
        "Public client API + actual common renderer; no synthetic name DOM/trigger is created",
      events: [],
      fertilizers: [],
    };
    try {
      for (const [id, eventId] of [
        ["(O)Book_Artifact", "artifactGuide"],
        ["(O)GoldenAnimalCracker", "goldenCracker"],
      ]) {
        const result = await show(page, frame, { id });
        const expected = await frame.evaluate(
          (id) =>
            GuideConditions.events.find((row) => row.id === id).description,
          eventId,
        );
        const section = result.sections.find(
          (row) => row.id === "cooking:item-effect:" + eventId,
        );
        assert.deepEqual(section.paragraphs, [expected]);
        await page.evaluate((eventId) => {
          const next = GuideConditionRuntime.selection();
          next.events[eventId] = !next.events[eventId];
          GuideConditionRuntime.update(next);
        }, eventId);
        await paint(page);
        const after = await query(page, { id });
        assert.deepEqual(
          after.sections.find((row) => row.id === section.id).paragraphs,
          section.paragraphs,
          "Intrinsic item effects survive either global toggle",
        );
        await renderedItem(page, after);
        if (eventId === "artifactGuide") {
          await refinementShot(page, i, "prereq-book", i.presentation);
        }
        await closeItem(page, i);
        proof.events.push({ id, eventId, effect: expected, unclipped: true });
      }
      for (const [id, percent] of [
        ["465", 10],
        ["466", 25],
        ["918", 33],
      ]) {
        const result = await show(page, frame, { id: "(O)" + id });
        const section = result.sections.find(
          (row) => row.id === "cooking:item-use:game.HoeDirt.speed-fertilizer",
        );
        assert.equal(
          section.facts.find((fact) => fact.label === "生长速度加成").value,
          `${percent}%`,
        );
        assert.equal(
          truth[i.profile]["crop-page-model"].methods.fertilizers.find(
            (row) => row.id === id,
          ).boost * 100,
          percent,
        );
        await closeItem(page, i);
        proof.fertilizers.push({ id: "(O)" + id, percent });
      }
      for (const id of [
        "(O)Book_AnimalCatalogue",
        "(O)685",
        "(O)686",
        "(O)691",
        "(O)369",
      ]) {
        const result = await query(page, { id });
        assert(
          !result.sections.some(
            (row) =>
              row.id.startsWith("cooking:item-effect:") ||
              row.id === "cooking:item-use:game.HoeDirt.speed-fertilizer",
          ),
          "No unsupported effect formula or empty duplicate block is added for " +
            id,
        );
      }
    } finally {
      await page.evaluate(
        (value) => GuideConditionRuntime.update(value),
        saved,
      );
      await paint(page);
    }
    return proof;
  }

  async function descriptorQuality(page, i) {
    await route(page, "#/cooking/catalogue");
    await query(page, { id: "(O)186" });
    const results = [];
    for (const id of [
      "(O)472",
      "(O)186",
      "(O)167",
      "(O)168",
      "(O)110",
      "(O)685",
      "(O)Book_Artifact",
    ]) {
      const row = await metadata(page, { id });
      assert.equal(row.status, "ready");
      assert.equal(row.nativeReference.id, id);
      assert.equal(row.item.contentPack, "V");
      const native = truth[i.profile].cooking.ingredientItems.find(
        (item) => item.id === id,
      );
      assert(native);
      assert.equal(row.classification.nativeType, native.nativeType);
      assert.equal(row.classification.nativeCategory, native.nativeCategory);
      if (["(O)167", "(O)168"].includes(id)) {
        assert.notEqual(
          row.classification.primaryId,
          "fish",
          "Native Type=Fish alone is not the fish catalogue",
        );
      }
      if (id === "(O)472") {
        assert(row.acquisition.methodIds.includes("purchase"));
      }
      if (id === "(O)186") {
        assert(row.acquisition.methodIds.includes("animal"));
      }
      if (id === "(O)110") {
        assert.equal(row.acquisition.factsStatus, "positive");
        assert(row.acquisition.methodIds.includes("other"));
        const result = await query(page, { id });
        assert(
          result.sections.some(
            (section) =>
              section.id ===
                "cooking:item-use:game.Object.artifact-spot-candidates" &&
              section.acquisitionStatus === "known",
          ),
        );
      }
      results.push({
        id,
        classification: row.classification,
        acquisition: row.acquisition,
        coreFacts: row.coreFacts,
      });
    }
    const animal = await metadata(page, { kind: "animal", id: "White Cow" });
    assert.equal(animal.status, "ready");
    assert.equal(animal.classification.primaryId, "animal");
    assert(animal.acquisition.methodIds.includes("purchase"));
    const domains = await page
      .locator("[data-home-domain]")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.dataset.homeDomain).sort(),
      );
    assert.deepEqual(domains, [
      "animals",
      "catalogue",
      "combat",
      "cooking",
      "crops",
      "fish",
      "processing",
    ]);
    return {
      publicDescriptors: results,
      animal: animal.nativeReference,
      typedPositiveAcquisition: true,
      artifactSpotCandidates: true,
      existingHomeDomains: domains.length,
    };
  }
  return [
    ["prereq-bc-material-navigation", bcNavigation],
    ["prereq-bc-identity-boundaries", bcBoundaries],
    ["prereq-seed-navigation", seedNavigation],
    ["prereq-seed-rules", seedRules],
    ["prereq-use-facts", useFacts],
    ["prereq-descriptor-quality", descriptorQuality],
  ];
};
