// Concrete content assertions against the actual common detail service and DOM.
"use strict";
const Cell = require("./item-detail-cell-oracle.cjs");
module.exports = function detailCompletenessCases(c) {
  const {
    assert,
    truth,
    route,
    query,
    openClient,
    itemDialog,
    closeItem,
    press,
    paint,
    attr,
    refinementShot,
  } = c;
  const text = Cell.resultText;
  const section = (result, id) =>
    result.sections.find((value) => value.id === id);
  async function ordinary(page, i) {
    const frame = await route(page, "#/cooking/catalogue");
    const id = "(O)908";
    const result = await query(page, { id });
    assert.equal(result.status, "ready");
    assert(
      result.sections.some((value) => value.id.startsWith("cooking:item-use:")),
      "Magic bait must have its own use and limits, not only metadata",
    );
    const value = text(result);
    for (const word of ["季节", "时间", "天气"]) {
      assert(value.includes(word));
    }
    assert(
      result.sections.some((value) => value.nativeRecipeId === "Magic Bait"),
      "Native own crafting recipe is present",
    );
    assert(
      result.acquisitions.some(
        (row) =>
          row.kind === "shop" &&
          Cell.cellText(row.cost).includes("5") &&
          Cell.cellText(row.quantity).includes("20"),
      ),
      "Five gems buy twenty bait; recipe purchase is separate",
    );
    const own = result.sections.filter(
      (value) => value.nativeRecipeId === "Magic Bait",
    );
    assert.equal(own.length, 1, "One authoritative native recipe");
    const links = Cell.resultLinks(result);
    assert(links.some((link) => link.id === "(O)909"));
    assert(links.some((link) => link.id === "(O)684"));
    await openClient(page, frame, { id });
    await refinementShot(page, i, "magic-bait-content", i.presentation);
    await closeItem(page, i);
    const samples = [];
    for (const native of [
      "(O)686",
      "(O)687",
      "(O)368",
      "(O)370",
      "(O)645",
      "(O)Book_Bombs",
      "(O)Book_Grass",
      "(O)388",
      "(O)74",
    ]) {
      const current = await query(page, { id: native });
      assert.equal(current.status, "ready", native);
      assert(
        current.sections.some(
          (value) =>
            value.facts?.length ||
            value.paragraphs?.length ||
            value.rows?.values.length,
        ),
        "Own substantive content " + native,
      );
      assert(
        !current.sections.some((value) =>
          /production-relations|cooking-uses|monster-drops|slingshot-ammo/.test(
            value.id,
          ),
        ),
      );
      samples.push({
        id: native,
        sections: current.sections.map((value) => value.id),
      });
    }
    const artifact = "(O)96";
    const nativeArtifact = truth[i.profile].cooking.itemFacts.items.find(
      (value) => value.id === artifact,
    );
    assert(nativeArtifact && nativeArtifact.baseSalePrice > 0);
    await openClient(page, frame, { id: artifact });
    const guide = itemDialog(page).locator(
      '[data-item-preview-control="event:artifactGuide"]',
    );
    assert.equal(await guide.count(), 1);
    const checked = await guide.isChecked();
    await press(guide, i);
    const expected = nativeArtifact.baseSalePrice * (checked ? 1 : 3);
    await page.waitForFunction((expected) => {
      const section = document.querySelector(
        '[data-item-section="cooking:item-base-sale-price"]',
      );
      return (
        section &&
        [...section.querySelectorAll("dd")].some(
          (value) => value.textContent.replaceAll(",", "") === String(expected),
        )
      );
    }, expected);
    await closeItem(page, i);
    return {
      nativeMagicBait: id,
      ownRecipeCount: 1,
      trade: { currency: "(O)858", cost: 5, count: 20 },
      samples,
      artifactGuide: {
        id: artifact,
        base: nativeArtifact.baseSalePrice,
        toggledPrice: expected,
      },
    };
  }
  async function flavors(page, i) {
    const frame = await route(page, "#/cooking/catalogue");
    const baseIds = [
      "(O)340",
      "(O)342",
      "(O)344",
      "(O)DriedFruit",
      "(O)DriedMushrooms",
      "(O)SmokedFish",
      "(O)SpecificBait",
    ];
    const modIds = [
      "Candles",
      "DriedFlower",
      "DriedHerb",
      "DriedVegetable",
      "EssentialOil",
      "PickledEggs",
      "WaxMelts",
      "NutButter",
      "PickledFish",
    ].map((id) => "(O)Cornucopia_" + id);
    const requiredIds = [...baseIds, ...(i.profile === "modded" ? modIds : [])];
    const nativeIds = new Set(
      truth[i.profile].cooking.ingredientItems.map((value) => value.id),
    );
    const proof = [];
    function productPrice(result, id) {
      const selected = result.variants.find(
        (value) => value.id === result.selectedVariantId,
      );
      const prices = result.sections.filter(
        (value) =>
          value.id.endsWith(":processing-product-price") ||
          value.id === "cooking:cooking-detail-event-prices",
      );
      assert(selected, "The Mod product uses a legal native state " + id);
      if (selected.preserve === null) {
        const native = truth[i.profile].cooking.detailItems.find(
          (value) => value.id === id,
        );
        assert(
          id === "(O)Cornucopia_PickledEggs" &&
            native?.variants.some(
              (value) =>
                Number(value.qualityId) === selected.quality &&
                (value.preservedItemId ?? null) === null &&
                value.sourceRefs.some((ref) => ref.includes("Data/Machines")),
            ),
          "An unflavored state needs a real native machine-output proof " + id,
        );
      }
      assert.equal(
        prices.length,
        1,
        "One authoritative selected-flavor valuation " + id,
      );
      const price = prices[0];
      const cooking = price.id === "cooking:cooking-detail-event-prices";
      assert.deepEqual(price.priceItemIds, [id]);
      assert.deepEqual(price.rows.columns, [
        "品质",
        cooking ? "售价（g）" : "售价（g/份）",
      ]);
      assert.deepEqual(price.rows.columnKinds, ["enum", "number"]);
      assert.equal(
        price.facts.find((fact) => fact.label === "口味")?.value,
        selected.flavorLabel,
        "The price section belongs to the selected native flavor " + id,
      );
      const qualityIds = [
        ...new Set(
          result.variants
            .filter((value) => value.preserve === selected.preserve)
            .map((value) => value.quality),
        ),
      ].sort((a, b) => a - b);
      const qualities = qualityIds.map(
        (value) => truth[i.profile].cooking.labels.qualities[String(value)],
      );
      assert.deepEqual(
        price.rows.values.map((row) => row[0]),
        qualities,
        "Current flavor qualities are combined exactly once " + id,
      );
      assert(
        price.rows.values.length > 0 &&
          price.rows.values.length <= 4 &&
          price.rows.values.every(
            (row) =>
              row.length === 2 &&
              (row[1] === null ||
                (typeof row[1] === "number" &&
                  Number.isFinite(row[1]) &&
                  row[1] >= 0)),
          ),
        "Current evidenced Mod flavor prices are numeric or explicitly unresolved " +
          id,
      );
      if (price.rows.values.some((row) => row[1] === null)) {
        const native = truth[i.profile].cooking.detailItems.find(
          (value) => value.id === id,
        );
        assert(
          native &&
            qualityIds.every(
              (quality, index) =>
                price.rows.values[index][1] !== null ||
                native.variants.some(
                  (value) =>
                    value.preservedItemId === selected.preserve &&
                    Number(value.qualityId) === quality &&
                    value.price === null &&
                    value.priceCases?.length,
                ),
            ),
          "Every unknown price retains its real native competing cases " + id,
        );
        assert(
          price.paragraphs?.length,
          "An unresolved native price has its necessary mechanism explanation " +
            id,
        );
      }
      assert(
        !section(result, "cooking:item-base-sale-price"),
        "A flavored Mod product does not display its template base valuation " +
          id,
      );
      assert(
        !section(result, "cooking:cooking-consumption"),
        "A nonfood machine product does not show edible recovery columns " + id,
      );
      return {
        section: price.id,
        preserve: selected.preserve,
        qualities,
        prices: price.rows.values.map((row) => row[1]),
      };
    }
    for (const id of requiredIds) {
      assert(
        nativeIds.has(id),
        "The required current native object is present " + id,
      );
      const result = await query(page, { id });
      assert.equal(result.status, "ready", id);
      assert(
        result.selectedVariantId && result.selectedFlavorId,
        "Implicit open must select a legal native flavor " + id,
      );
      const selected = result.variants.find(
        (value) => value.id === result.selectedVariantId,
      );
      assert(
        selected,
        "Selected flavor keeps a real current native variant " + id,
      );
      assert(
        result.sections.some(
          (value) =>
            value.facts?.length ||
            value.paragraphs?.length ||
            value.rows?.values.length,
        ),
        "Selected flavor must have substantive content " + id,
      );
      if (
        [
          "(O)342",
          "(O)344",
          "(O)DriedFruit",
          "(O)DriedMushrooms",
          "(O)SmokedFish",
        ].includes(id)
      ) {
        const food = section(result, "cooking:cooking-consumption");
        assert(
          food?.rows?.values.length > 0 && food.rows.values.length <= 4,
          "Only selected flavor qualities and consumption are present " + id,
        );
      }
      let ownPrice = null;
      let alternatePrice = null;
      if (modIds.includes(id)) {
        ownPrice = productPrice(result, id);
        const alternate = result.flavors.find(
          (value) => value.preserve !== selected.preserve,
        );
        if (alternate) {
          const variant = result.variants.find(
            (value) => value.preserve === alternate.preserve,
          );
          assert(
            variant,
            "An alternate native flavor has a legal quality " + id,
          );
          const changed = await query(page, {
            id,
            quality: variant.quality,
            preserve: alternate.preserve,
          });
          assert.equal(
            changed.variants.find(
              (value) => value.id === changed.selectedVariantId,
            )?.preserve,
            alternate.preserve,
            "Explicit alternate ingredient is retained " + id,
          );
          alternatePrice = productPrice(changed, id);
          assert.notEqual(alternatePrice.preserve, ownPrice.preserve);
        }
      }
      if (id === "(O)Cornucopia_PickledEggs" && i.presentation === "pc") {
        await openClient(page, frame, { id });
        await refinementShot(page, i, "nonfood-flavor-price", "pc");
        await closeItem(page, i);
      }
      const invalid = await query(page, {
        id,
        variantId: "explicit-missing-variant",
      });
      assert.equal(
        invalid.selectedVariantId,
        null,
        "Explicit invalid variants do not silently select a different flavor",
      );
      proof.push({
        id,
        variantId: result.selectedVariantId,
        preserve: selected.preserve,
        sections: result.sections.map((value) => value.id),
        ...(ownPrice ? { ownPrice, alternatePrice } : {}),
      });
    }
    assert.deepEqual(
      proof.map((value) => value.id),
      requiredIds,
      "Every declared native flavor case was executed, without membership filtering",
    );
    const preservedSources = [];
    if (i.profile === "modded") {
      for (const [id, preserve, machineId, ruleId] of [
        [
          "(O)Cornucopia_NutButter",
          "(O)Cornucopia_Oats",
          "(BC)Cornucopia_ButterChurn",
          "Cornucopia_GranolaButter",
        ],
        [
          "(O)Cornucopia_PickledFish",
          "(O)128",
          "(BC)15",
          "Cornucopia_PickledFish",
        ],
      ]) {
        const native = (
          truth[i.profile].cooking.ingredientSources[id] || []
        ).filter(
          (value) =>
            value.kind === "machine" &&
            value.production?.ruleId === ruleId &&
            value.production.outputPreserve === preserve,
        );
        assert(native.length, "Same-batch native flavored acquisition " + id);
        const reference = { id, quality: 0, preserve };
        const result = await query(page, reference);
        assert.equal(result.status, "ready");
        assert.equal(
          result.variants.find((value) => value.id === result.selectedVariantId)
            ?.preserve,
          preserve,
          "A real recorded machine acquisition has its queryable native flavor " +
            id,
        );
        productPrice(result, id);
        assert(
          result.acquisitions.some(
            (value) =>
              value.kind === "machine" && value.reference?.id === machineId,
          ),
          "The real current-flavor machine acquisition survives adding own prices " +
            id,
        );
        const links = Cell.resultLinks(result);
        assert(
          links.some((value) => value.id === native[0].production.inputItemId),
          "Native acquisition input remains linked " + id,
        );
        if (id === "(O)Cornucopia_NutButter") {
          await openClient(page, frame, reference);
          await refinementShot(page, i, "current-nut-butter", i.presentation);
          await closeItem(page, i);
        }
        preservedSources.push({
          reference,
          machineId,
          ruleId,
          inputItemId: native[0].production.inputItemId,
        });
      }
    }
    const id = "(O)DriedFruit";
    const initial = await query(page, { id });
    await openClient(page, frame, { id });
    assert.equal(
      await itemDialog(page).getAttribute("data-variant-id"),
      initial.selectedVariantId,
    );
    const alternatives = initial.flavors.filter(
      (value) => value.id !== initial.selectedFlavorId,
    );
    assert(alternatives.length);
    const selector = itemDialog(page).locator("[data-item-flavor]");
    await selector.selectOption(alternatives[0].id);
    await page.waitForFunction(
      (flavor) =>
        document.querySelector("#item-detail-dialog").dataset.flavorId ===
        flavor,
      alternatives[0].id,
    );
    assert.equal(
      await itemDialog(page).locator("[data-item-variant]").count(),
      0,
      "Qualities remain combined, no quality selector",
    );
    await refinementShot(page, i, "default-flavor-content", i.presentation);
    await closeItem(page, i);
    return {
      proof,
      preservedSources,
      explicitRequiredNativeIds: requiredIds,
      explicitInvalidPreserved: true,
      flavorSwitch: true,
      qualitiesCombined: true,
    };
  }
  async function domainContent(page, i) {
    const frame = await route(page, "#/cooking/catalogue");
    const proof = [];
    const fish = await query(page, { id: "(O)698" });
    assert(
      section(fish, "fish:fish-identity").facts.some(
        (value) => value.label.includes("难度") && value.value === 78,
      ),
      "Sturgeon native difficulty 78",
    );
    proof.push({ id: "(O)698", difficulty: 78 });
    for (const id of ["(P)0", "(S)1000"]) {
      const current = await query(page, { id });
      assert(
        section(current, "combat:combat-clothing-appearance")?.facts.length,
        "Native clothing traits " + id,
      );
      proof.push({ id, appearance: true });
    }
    const mummy = await query(page, { kind: "combat-monster", id: "Mummy" });
    assert(section(mummy, "combat:combat-monster-behaviors"));
    assert(/复活|倒地/.test(text(mummy)) && /爆炸|炸弹/.test(text(mummy)));
    await openClient(page, frame, { kind: "combat-monster", id: "Mummy" });
    await refinementShot(page, i, "monster-own-behavior", i.presentation);
    await closeItem(page, i);
    for (const id of ["12", "13", "15", "163"]) {
      const current = await query(page, { kind: "processing-device", id });
      assert(
        current.sections.some(
          (value) =>
            value.id === "processing:device-operation" && value.facts?.length,
        ),
        "Own device operation " + id,
      );
      proof.push({ id, operation: true });
    }
    for (const id of ["Town|", "Beach|", "Submarine|", "Desert|TopPond"]) {
      const current = await query(page, { kind: "fishing-site", id });
      const info = section(current, "fish:fish-site-information");
      assert(
        info?.facts.some(
          (value) =>
            ["前往与进入", "地图连接"].includes(value.label) && value.value,
        ),
        "Native fishing access " + id,
      );
      if (id === "Submarine|") {
        const details = info.facts.map((value) => value.value).join(" ");
        assert(/夜市/.test(details));
        assert(
          /1,?000/.test(details),
          "Known submarine access fee, not generic unknown",
        );
      }
      proof.push({ id, access: true });
    }
    if (i.profile === "modded") {
      const skills = truth[i.profile].combat.skills;
      assert.equal(skills.length, 5);
      for (const skill of skills) {
        const current = await query(page, {
          kind: "combat-skill",
          id: skill.id,
        });
        assert.equal(
          current.item.description,
          "",
          "Native author notes are retained as evidence, not repeated above structured skill facts",
        );
        const levels = current.sections.filter((value) =>
          value.id.startsWith("combat:combat-skill-level:"),
        );
        assert.equal(levels.length, 10);
        assert.deepEqual(
          levels.map(
            (value) =>
              value.facts.find((fact) => fact.label === "累计经验（XP）").value,
          ),
          skill.experienceCurve,
        );
        proof.push({ id: skill.id, experienceLevels: 10 });
      }
      await openClient(page, frame, { kind: "combat-skill", id: skills[0].id });
      await refinementShot(page, i, "skill-structured-content", i.presentation);
      await closeItem(page, i);
    }
    return { proof };
  }
  async function paddy(page, i) {
    const frame = await route(page, "#/cooking/catalogue");
    const proof = [];
    for (const [id, base, watered] of [
      ["(O)273", 8, 6],
      ["(O)831", 10, 7],
    ]) {
      await openClient(page, frame, { id });
      const controls = itemDialog(page).locator(
        '[data-item-preview-control="preview:paddyWatered"]',
      );
      assert.equal(
        await controls.count(),
        1,
        "One local paddy control at its own growth result",
      );
      const source = controls.locator("..").locator("..").locator("..");
      const sectionId = await source.getAttribute("data-item-section");
      assert(sectionId);
      const scoped = itemDialog(page).locator(
        attr("data-item-section", sectionId),
      );
      const fertilizer = scoped.locator(
        '[data-item-preview-control="preview:growthFertilizerId"]',
      );
      const agriculturist = scoped.locator(
        '[data-item-preview-control="profession:5"]',
      );
      await fertilizer.selectOption("none");
      if (await agriculturist.isChecked()) {
        await press(agriculturist, i);
        await paint(page);
      }
      const maturity = () =>
        scoped
          .locator("dt")
          .filter({ hasText: "成熟（天）" })
          .locator("xpath=following-sibling::dd[1]");
      await page.waitForFunction(
        ({ sectionId, base }) => {
          const section = [
            ...document.querySelectorAll("[data-item-section]"),
          ].find((value) => value.dataset.itemSection === sectionId);
          return (
            [...section.querySelectorAll("dt")].find(
              (value) => value.textContent === "成熟（天）",
            )?.nextElementSibling.textContent === String(base)
          );
        },
        { sectionId, base },
      );
      await press(controls, i);
      await page.waitForFunction(
        ({ sectionId, watered }) => {
          const section = [
            ...document.querySelectorAll("[data-item-section]"),
          ].find((value) => value.dataset.itemSection === sectionId);
          return (
            [...section.querySelectorAll("dt")].find(
              (value) => value.textContent === "成熟（天）",
            )?.nextElementSibling.textContent === String(watered)
          );
        },
        { sectionId, watered },
      );
      assert.equal(await maturity().count(), 1);
      await refinementShot(page, i, "paddy-local-growth", i.presentation);
      await closeItem(page, i);
      proof.push({ id, base, watered });
    }
    await openClient(page, frame, { id: "(O)417" });
    assert.equal(
      await itemDialog(page)
        .locator('[data-item-preview-control="preview:paddyWatered"]')
        .count(),
      0,
      "Non-paddy crop has no inapplicable switch",
    );
    await closeItem(page, i);
    return { proof };
  }
  async function valueOwnership(page, i) {
    if (i.presentation !== "pc") {
      return {
        applicable: false,
        reason:
          "This value-ownership regression is a PC common-detail check; the " +
          "shared interaction suite separately covers desktop interaction.",
      };
    }
    let frame = await route(page, "#/cooking/catalogue");
    const proof = {
      fertilizers: [],
      honey: null,
      roe: null,
      crop: null,
      coffee: null,
      otherHarvest: null,
      devices: [],
    };
    for (const id of ["(O)465", "(O)466", "(O)918"]) {
      const result = await query(page, { id });
      assert.equal(result.status, "ready", id);
      const own = result.sections.filter(
        (value) =>
          value.id.startsWith("cooking:item-use:") ||
          ["combat:combat-equipment", "combat:combat-held-effects"].includes(
            value.id,
          ),
      );
      assert.deepEqual(
        own.map((value) => value.id),
        ["cooking:item-use:game.HoeDirt.speed-fertilizer"],
        "One native owner for growth fertilizer " + id,
      );
      await openClient(page, frame, { id });
      assert.equal(
        await itemDialog(page)
          .locator(attr("data-item-section", own[0].id))
          .count(),
        1,
      );
      await closeItem(page, i);
      proof.fertilizers.push({ id, section: own[0].id });
    }
    const honeyRef = { id: "(O)340", quality: 0, preserve: "(O)591" };
    const honey = await query(page, honeyRef);
    const honeySection = honey.sections.filter((value) =>
      value.id.startsWith("planting:crop-honey-sources:"),
    );
    assert.equal(
      honeySection.length,
      1,
      "Only the selected native flower honey",
    );
    assert(
      !section(honey, "cooking:item-base-sale-price"),
      "Wild-honey base 100 is not the selected flower valuation",
    );
    assert.deepEqual(honeySection[0].priceItemIds, ["(O)340"]);
    const cropTruth = truth[i.profile]["crop-page-model"];
    const flower = Object.entries(cropTruth.views.plants).filter(
      ([seed, plant]) => plant.itemId === "591" && cropTruth.views.honey[seed],
    );
    assert.equal(flower.length, 1, "One native 591 flower-honey rule");
    const honeyPrices = [
      ...new Set(
        Object.values(cropTruth.views.honey[flower[0][0]].values).map(
          (value) => value.sale,
        ),
      ),
    ];
    assert(
      honeySection[0].facts.some(
        (fact) =>
          typeof fact.value === "number" &&
          fact.value !== 100 &&
          honeyPrices.includes(fact.value),
      ),
      "Current flower value is retained",
    );
    await openClient(page, frame, honeyRef);
    assert.equal(
      await itemDialog(page)
        .locator(attr("data-item-section", honeySection[0].id))
        .count(),
      1,
    );
    assert.equal(
      await itemDialog(page)
        .locator(attr("data-item-section", "cooking:item-base-sale-price"))
        .count(),
      0,
    );
    await closeItem(page, i);
    proof.honey = {
      reference: honeyRef,
      section: honeySection[0].id,
      allowedNativePrices: honeyPrices,
    };
    const roeRef = { id: "(O)812", quality: 0, preserve: "(O)145" };
    const roe = await query(page, roeRef);
    const roeFood = section(roe, "cooking:cooking-consumption");
    assert(
      roeFood?.rows?.values.length,
      "Current 145 roe retains its authoritative food/price section",
    );
    assert.deepEqual(roeFood.rows.columns, [
      "品质",
      "恢复体力",
      "恢复生命",
      "售价（g）",
    ]);
    assert(
      !section(roe, "fish:pond-product-price") &&
        !section(roe, "cooking:item-base-sale-price"),
      "No duplicate roe valuation",
    );
    assert(
      roe.acquisitions.some(
        (value) => value.kind === "pond" && value.reference?.id === "(O)145",
      ),
      "The source fish pond remains after price deduplication",
    );
    await openClient(page, frame, roeRef);
    assert.equal(
      await itemDialog(page)
        .locator(attr("data-item-section", "cooking:cooking-consumption"))
        .count(),
      1,
    );
    await closeItem(page, i);
    proof.roe = {
      reference: roeRef,
      priceRows: roeFood.rows.values.length,
      pondSource: "(O)145",
    };
    const cropRef = { id: "(O)24", quality: 0, preserve: null };
    const crop = await query(page, cropRef);
    const food = section(crop, "cooking:cooking-consumption");
    const harvests = crop.sections.filter(
      (value) =>
        value.id.startsWith("planting:crop-plant:") ||
        value.id.startsWith("planting:crop-seed-plant:"),
    );
    assert(
      food?.rows?.values.length && harvests.length,
      "Current raw crop has food prices and planting facts",
    );
    for (const source of harvests) {
      assert.deepEqual(
        source.rows.columns,
        ["当前收获物", "期望数量／次"],
        "Covered current harvest price column is removed",
      );
      assert.deepEqual(source.rows.columnKinds, ["text", "number"]);
      assert(source.rows.values.every((row) => row.length === 2));
    }
    await openClient(page, frame, cropRef);
    await closeItem(page, i);
    proof.crop = {
      reference: cropRef,
      harvestSections: harvests.map((value) => value.id),
      foodPriceSection: food.id,
    };
    const coffeeRef = { id: "(O)433", quality: 0, preserve: null };
    const coffee = await query(page, coffeeRef);
    const coffeeHarvests = coffee.sections.filter(
      (value) =>
        value.id.startsWith("planting:crop-plant:") ||
        value.id.startsWith("planting:crop-seed-plant:"),
    );
    assert(
      !section(coffee, "cooking:cooking-consumption"),
      "Coffee beans have no edible-price table",
    );
    assert(coffeeHarvests.length);
    for (const source of coffeeHarvests) {
      assert.deepEqual(source.rows.columns, [
        "当前收获物",
        "期望数量／次",
        "当前普通品质售价（g/份）",
      ]);
      assert.deepEqual(source.rows.columnKinds, ["text", "number", "number"]);
      assert(
        source.rows.values.every(
          (row) => row.length === 3 && typeof row[2] === "number" && row[2] > 0,
        ),
        "Uncovered native coffee harvest prices remain",
      );
    }
    await openClient(page, frame, coffeeRef);
    await closeItem(page, i);
    proof.coffee = {
      reference: coffeeRef,
      harvestSections: coffeeHarvests.map((value) => value.id),
    };
    // Current native plans do not have a self-edible mixed harvest. Exercise that
    // finite contract using the actual artifact's public model, without replacing
    // any provider, source module or current catalogued record.
    proof.otherHarvest = await page.evaluate((item) => {
      const Model = window.GuideItemDetailModel;
      if (!Model) {
        throw new Error("Current public item model required");
      }
      const variant = {
        id: "native-ownership:quality:0",
        label: "普通",
        flavorLabel: "原味",
        quality: 0,
        preserve: null,
      };
      const facet = (sections) => ({
        status: "ready",
        item,
        variants: [variant],
        selectedVariantId: variant.id,
        sections,
      });
      const price = (itemId, amount) => ({
        type: "item-price",
        itemId,
        quality: 0,
        preserve: null,
        amount,
      });
      const result = Model.combine({ id: "(O)24" }, [
        {
          owner: "cooking",
          value: facet([
            {
              id: "cooking-consumption",
              title: "当前食用售价",
              priceItemIds: ["(O)24"],
              rows: { columns: ["品质", "售价"], values: [["普通", 35]] },
            },
          ]),
        },
        {
          owner: "planting",
          value: facet([
            {
              id: "native-mixed-harvest",
              title: "有限混合产物回归",
              priceItemIds: ["(O)24", "(O)188"],
              rows: {
                columns: ["产物", "数量", "售价"],
                columnKinds: ["text", "number", "number"],
                values: [
                  ["当前产物", 1, price("(O)24", 35)],
                  ["其它原生产物", 1, price("(O)188", 99)],
                ],
              },
            },
          ]),
        },
      ]);
      const rows = result.sections.find(
        (value) => value.id === "planting:native-mixed-harvest",
      ).rows;
      if (
        JSON.stringify(rows.values) !==
        JSON.stringify([
          ["当前产物", 1, ""],
          ["其它原生产物", 1, 99],
        ])
      ) {
        throw new Error(
          "Mixed harvest lost an uncovered native price: " +
            JSON.stringify(rows),
        );
      }
      return {
        scope:
          "Finite native-ID public-model fixture; not a claimed current mixed-harvest record",
        currentItemId: "(O)24",
        otherItemId: "(O)188",
        currentCoveredPrice: "",
        otherUncoveredPrice: 99,
        columns: rows.columns,
      };
    }, crop.item);
    frame = await route(page, "#/processing/devices");
    const equipment = JSON.parse(
      await frame.locator("#processing-equipment-data").textContent(),
    );
    assert.deepEqual(Object.keys(equipment).sort(), ["devices", "profile"]);
    for (const device of equipment.devices) {
      assert(
        !device.operation.facts.some((fact) => fact.id === "duration"),
        "Recipe default total duration is not an own device fact " + device.id,
      );
    }
    for (const id of [
      "12",
      "101",
      "254",
      "156",
      ...(i.profile === "modded" ? ["Cornucopia_DryingRack"] : []),
    ]) {
      const native = equipment.devices.find((value) => value.id === id);
      assert(native, "Current device " + id);
      const result = await query(page, { kind: "processing-device", id });
      const operation = section(result, "processing:device-operation");
      const mechanism = native.operation.facts.find(
        (fact) => fact.id === "time-mechanism",
      );
      if (id !== "12") {
        assert(
          mechanism,
          "Native duration modifier remains a device mechanism " + id,
        );
        assert(
          operation?.facts.some(
            (fact) =>
              fact.label === mechanism.label && fact.value === mechanism.value,
          ),
          "The real native modifier is shown in place " + id,
        );
      }
      await openClient(page, frame, { kind: "processing-device", id });
      await closeItem(page, i);
      proof.devices.push({
        id,
        hasTimeMechanism: !!mechanism,
        defaultDurationFact: false,
      });
    }
    return { applicable: true, ...proof };
  }
  async function cookingRepairs(page, i) {
    if (i.presentation !== "pc") {
      return {
        applicable: false,
        reason:
          "The current native cooking repair acceptance is Windows Chrome PC.",
      };
    }
    const frame = await route(page, "#/cooking/catalogue");
    const native = truth[i.profile].cooking;
    const proof = {
      stardrop: null,
      spray: null,
      ingredients: [],
      books: [],
      herb: [],
      machineSources: null,
    };
    const lookup = (id) =>
      [...native.items, ...native.detailItems].find((value) => value.id === id);
    const recipeSections = (result) =>
      result.sections.filter((value) =>
        value.id.startsWith("cooking:cooking-recipe:"),
      );
    const stardropId = "(O)434";
    const stardropNative = lookup(stardropId);
    assert(stardropNative, "Current native Stardrop consumption");
    for (const variant of stardropNative.variants) {
      assert.equal(variant.energy, null);
      assert.deepEqual(
        variant.actions.map((action) => action.kind),
        ["increase-maximum", "restore-full"],
      );
      assert.equal(variant.actions[0].amount, 34);
      assert.equal(variant.actions[0].permanent, true);
      assert(variant.actions.every((action) => action.resource === "energy"));
    }
    const stardrop = await query(page, { id: stardropId });
    const stardropUse = section(stardrop, "cooking:cooking-consumption");
    assert(stardropUse);
    assert(
      (stardropUse.paragraphs || []).some(
        (value) => Cell.cellText(value) === "永久增加最大体力34点",
      ),
    );
    assert(
      (stardropUse.paragraphs || []).some(
        (value) => Cell.cellText(value) === "当前体力恢复至新的最大值",
      ),
    );
    assert(
      stardropUse.rows.values.every((row) => row[1] === "恢复至上限"),
      "Stardrop is not an ordinary fixed 250-energy recovery",
    );
    await openClient(page, frame, { id: stardropId });
    const dropDom = itemDialog(page).locator(
      attr("data-item-section", stardropUse.id),
    );
    assert.equal(await dropDom.count(), 1);
    assert((await dropDom.textContent()).includes("永久增加最大体力34点"));
    assert((await dropDom.textContent()).includes("当前体力恢复至新的最大值"));
    await closeItem(page, i);
    proof.stardrop = {
      id: stardropId,
      increaseMaximum: 34,
      restoreNewMaximum: true,
    };
    const sprayId = "(O)879";
    const sprayNative = native.itemFacts.items.find(
      (value) => value.id === sprayId,
    );
    const sprayEffect = sprayNative.effects.find(
      (value) => value.id === "game.Object.monster-musk",
    );
    assert(sprayEffect);
    assert.equal(
      sprayEffect.facts.find((value) => value.id === "duration").value,
      600,
    );
    const spray = await query(page, { id: sprayId });
    const sprayPrice = section(spray, "cooking:cooking-detail-event-prices");
    const sprayUse = section(
      spray,
      "cooking:item-use:game.Object.monster-musk",
    );
    assert(sprayUse && sprayPrice);
    assert(!section(spray, "cooking:cooking-consumption"));
    assert.deepEqual(sprayPrice.rows.columns, ["品质", "售价（g）"]);
    assert(
      sprayUse.facts.some(
        (value) => value.label === "使用方式" && value.value === "喷洒",
      ),
    );
    assert(
      sprayUse.facts.some(
        (value) =>
          value.label === "持续时间" && Cell.cellText(value.value) === "600秒",
      ),
    );
    assert(
      !spray.sections.some((value) =>
        value.rows?.columns.some((column) =>
          ["恢复体力", "恢复生命"].includes(column),
        ),
      ),
    );
    await openClient(page, frame, { id: sprayId });
    assert.equal(
      await itemDialog(page)
        .locator(attr("data-item-section", sprayUse.id))
        .count(),
      1,
    );
    assert.equal(
      await itemDialog(page)
        .locator(attr("data-item-section", sprayPrice.id))
        .count(),
      1,
    );
    await closeItem(page, i);
    proof.spray = {
      id: sprayId,
      priceOnly: true,
      ownUseSection: sprayUse.id,
      durationSeconds: 600,
    };
    const genericId = "(O)227";
    const genericRecipe = native.recipes.find(
      (value) => value.outputItemId === genericId,
    );
    const genericSlot = genericRecipe.ingredients[0];
    assert.equal(genericSlot.requiredItemId, null);
    assert(
      genericSlot.candidateItemIds.length > 1,
      "The native fish-category requirement is genuinely generic",
    );
    const generic = await query(page, { id: genericId });
    const genericSection = section(
      generic,
      "cooking:cooking-recipe:" + genericRecipe.id,
    );
    assert(genericSection);
    assert.deepEqual(genericSection.rows.columns, [
      "成品品质",
      "原料",
      "数量",
      "原料品质与说明",
    ]);
    assert.equal(Cell.cellLinks(genericSection.rows.values[0][1]).length, 0);
    assert.equal(
      Cell.cellText(genericSection.rows.values[0][1]),
      genericSlot.label,
    );
    assert(!genericSection.links?.length);
    assert(
      !Cell.sectionCells(genericSection)
        .flatMap(Cell.cellLinks)
        .some((link) => genericSlot.candidateItemIds.includes(link.id)),
      "A generic recipe does not enumerate all fish candidates",
    );
    await openClient(page, frame, { id: genericId });
    assert.equal(
      await itemDialog(page)
        .locator(attr("data-item-section", genericSection.id))
        .locator("thead th")
        .count(),
      4,
    );
    await closeItem(page, i);
    proof.ingredients.push({
      id: genericId,
      predicateId: genericSlot.predicateId,
      candidates: genericSlot.candidateItemIds.length,
      renderedCandidateLinks: 0,
    });
    const exactId = "(O)223";
    const exactRecipes = native.recipes.filter(
      (value) => value.outputItemId === exactId,
    );
    assert(exactRecipes.length);
    const exact = await query(page, { id: exactId });
    const exactSections = recipeSections(exact);
    for (const recipe of exactRecipes) {
      const rendered = section(exact, "cooking:cooking-recipe:" + recipe.id);
      assert(rendered);
      assert.deepEqual(rendered.rows.columns, [
        "成品品质",
        "原料",
        "数量",
        "原料品质与说明",
      ]);
      for (const row of rendered.rows.values) {
        assert(
          Cell.cellLinks(row[1]).length <= 1,
          "A material cell has at most its one exact native reference",
        );
      }
      for (const id of new Set(
        recipe.ingredients.flatMap((slot) =>
          slot.requiredItemId ? [slot.requiredItemId] : [],
        ),
      )) {
        assert.equal(
          Cell.sectionCells(rendered)
            .flatMap(Cell.cellLinks)
            .filter((link) => link.id === id).length,
          1,
          "An exact native recipe material is shown once " + id,
        );
      }
    }
    assert(exactSections.length);
    await openClient(page, frame, { id: exactId });
    for (const rendered of exactSections) {
      assert.equal(
        await itemDialog(page)
          .locator(attr("data-item-section", rendered.id))
          .locator("thead th")
          .count(),
        4,
      );
    }
    await closeItem(page, i);
    proof.ingredients.push({
      id: exactId,
      recipes: exactRecipes.map((value) => value.id),
      oneInlinePerMaterial: true,
    });
    if (i.profile === "modded") {
      for (const [suffix, count, kind] of [
        ["TerenRecipes", 7, "料理"],
        ["BearRecipes", 6, "料理"],
        ["SondraRecipes", 5, "料理"],
        ["GunnarRecipes", 6, "药剂"],
      ]) {
        const id = "(O)MadDog.HashtagBearFam_" + suffix;
        const effectId = JSON.stringify([
          "native-item-use",
          id,
          "spacechase0.SpaceCore_OnItemUsed",
        ]);
        const own = native.itemFacts.items.find((value) => value.id === id);
        const effect = own.effects.find((value) => value.id === effectId);
        const countFact = effect.facts.find(
          (value) => value.id === "recipe-count",
        );
        assert.equal(countFact.value, count);
        const result = await query(page, { id });
        const use = section(result, "cooking:item-use:" + effectId);
        assert.equal(
          result.item.description,
          "阅读后学习" + count + "份" + kind + "配方；使用后消耗1件。",
        );
        assert(
          use?.facts.some(
            (value) =>
              value.label === countFact.label &&
              Cell.cellText(value.value) === String(count),
          ),
        );
        await openClient(page, frame, { id });
        assert(
          (await itemDialog(page).textContent()).includes(
            result.item.description,
          ),
        );
        await closeItem(page, i);
        proof.books.push({ id, nativeRecipeCount: count, kind });
      }
      const milkId = "(O)Cornucopia_NutMilk";
      const preserve = "(O)Cornucopia_PineNuts";
      const milkVariant = lookup(milkId).variants.find(
        (value) => value.preservedItemId === preserve,
      );
      const rawSources = native.acquisition.filter(
        (value) =>
          value.itemId === milkId &&
          value.kind === "machine" &&
          value.condition.machineCases.some(
            (value) =>
              value.inputItemId === preserve &&
              value.outputPreserve === preserve,
          ),
      );
      assert(
        rawSources.length >= 2,
        "Both native default and explicit PineNuts sources remain in evidence",
      );
      const milkReference = {
        id: milkId,
        quality: Number(milkVariant.qualityId),
        preserve,
      };
      const milk = await query(page, milkReference);
      const sourceIds = new Set(
        rawSources.map((value) => "cooking:cooking-acquisition:" + value.id),
      );
      const milkSections = milk.sections.filter((value) =>
        sourceIds.has(value.id),
      );
      assert.equal(
        milkSections.length,
        1,
        "Equivalent native PineNuts production is displayed once",
      );
      assert.equal(
        Cell.sectionCells(milkSections[0])
          .flatMap(Cell.cellLinks)
          .filter((value) => value.id === preserve).length,
        1,
      );
      await openClient(page, frame, milkReference);
      assert.equal(
        await itemDialog(page)
          .locator(attr("data-item-section", milkSections[0].id))
          .count(),
        1,
      );
      await closeItem(page, i);
      const yogurtId = "(O)Cornucopia_FlavoredYogurt";
      const pendingNative = native.acquisition.filter(
        (value) =>
          value.itemId === yogurtId &&
          value.kind === "machine" &&
          !value.variantIds.length,
      );
      const yogurt = await query(page, { id: yogurtId });
      const pending = yogurt.sections.filter((value) =>
        value.id.startsWith("cooking:cooking-pending-machine:"),
      );
      assert(pendingNative.length > 1);
      assert.equal(
        pending.length,
        new Set(pendingNative.map((value) => value.machineId)).size,
        "One pending region per native device",
      );
      assert(
        pending.every((value) => value.rows?.values.length > 1),
        "Different native ingredient/quality requirements survive grouping",
      );
      proof.machineSources = {
        milkReference,
        nativeSourceCount: rawSources.length,
        renderedSourceCount: 1,
        pendingNativeRecords: pendingNative.length,
        pendingRegions: pending.length,
      };
      const herbId = "(O)Cornucopia_DriedHerb";
      const herb = lookup(herbId);
      assert(
        herb?.variants.length,
        "DriedHerb real native machine states are present",
      );
      assert(
        herb.variants.every(
          (value) =>
            value.preservedItemId &&
            value.sourceRefs.some((ref) => ref.includes("Data/Machines")),
        ),
      );
      const states = new Set();
      for (const variant of herb.variants) {
        const reference = {
          id: herbId,
          quality: Number(variant.qualityId),
          preserve: variant.preservedItemId,
        };
        const result = await query(page, reference);
        const selected = result.variants.find(
          (value) => value.id === result.selectedVariantId,
        );
        const price = section(result, "cooking:cooking-detail-event-prices");
        assert(selected && price);
        assert.equal(selected.quality, reference.quality);
        assert.equal(selected.preserve, reference.preserve);
        assert.deepEqual(price.priceItemIds, [herbId]);
        assert.deepEqual(price.rows.columns, ["品质", "售价（g）"]);
        assert.equal(
          price.facts.find((value) => value.label === "口味").value,
          selected.flavorLabel,
        );
        const family = herb.variants
          .filter((value) => value.preservedItemId === reference.preserve)
          .sort((a, b) => Number(a.qualityId) - Number(b.qualityId));
        assert.deepEqual(
          price.rows.values.map((row) => row[0]),
          family.map((value) => native.labels.qualities[value.qualityId]),
        );
        assert(
          !section(result, "cooking:item-base-sale-price") &&
            !section(result, "cooking:cooking-consumption"),
        );
        states.add(JSON.stringify([selected.quality, selected.preserve]));
        proof.herb.push({ reference, priceRows: price.rows.values });
      }
      assert.equal(
        states.size,
        herb.variants.length,
        "Every native DriedHerb flavor/quality was queried, with no membership skip",
      );
      const first = proof.herb[0];
      await openClient(page, frame, first.reference);
      assert.equal(
        await itemDialog(page)
          .locator(
            attr("data-item-section", "cooking:cooking-detail-event-prices"),
          )
          .locator("thead th")
          .count(),
        2,
      );
      await refinementShot(page, i, "dried-herb-native-content", "pc");
      await closeItem(page, i);
    }
    return { applicable: true, ...proof };
  }
  async function audit(page, i) {
    if (i.protocol !== "file" || i.presentation !== "pc") {
      return {
        applicable: false,
        reason:
          "Full native content sweep is performed once per profile on the bound " +
          "file artifact; interaction cases cover all protocol/viewports.",
      };
    }
    await page.evaluate(() => (location.hash = "#/catalogue/all"));
    await page.waitForFunction(
      () =>
        !document.getElementById("app-catalogue").hidden &&
        window.GuideCatalogueService?.current()?.catalogue.rows.length > 0,
    );
    return await page.evaluate(async () => {
      const rows = GuideCatalogueService.current().catalogue.rows;
      const noOwnContent = [];
      const acquisitionsOnly = [];
      const unreadable = [];
      const errors = new Map();
      let successfulQueries = 0;
      const cell = (value) =>
        value && typeof value === "object"
          ? value.tokens
              .map((token) => (typeof token === "string" ? token : token.label))
              .join("")
          : value === null
            ? "待补充"
            : String(value);
      const text = (result) =>
        [
          result.item.name,
          result.item.description,
          ...result.sections.flatMap((section) => [
            section.title,
            ...(section.paragraphs || []).map(cell),
            ...(section.facts || []).map((row) => cell(row.value)),
            ...(section.rows?.values || []).flat().map(cell),
          ]),
          ...(result.acquisitions || []).flatMap((row) => [
            row.label,
            cell(row.cost),
            cell(row.quantity),
            cell(row.condition),
          ]),
        ].join(" ");
      const forbidden =
        /PLAYER_[A-Z_]+|MINE_LOWEST_LEVEL_REACHED|\bitem_[a-z_]+|arrow_item|bullet_item|GetAmmoDamage|Rafseazz\.RSVCC|CustomCompanions|\bHasMod\b|DN\.SnS|\b[A-Z]+_[A-Z_]+\b/;
      for (const row of rows) {
        try {
          const result = await GuideItemDetailService.query(
            row.detailReference,
          );
          if (result.status !== "ready") {
            throw new Error("Unavailable current native detail " + row.key);
          }
          const match = text(result).match(forbidden);
          if (match) {
            unreadable.push({ id: row.nativeReference.id, token: match[0] });
          }
          const body = result.sections.some(
            (value) =>
              value.acquisitionStatus !== "unknown" &&
              (value.facts?.length ||
                value.paragraphs?.length ||
                value.rows?.values.length),
          );
          if (!body) {
            const record = {
              kind: row.nativeReference.kind,
              id: row.nativeReference.id,
              name: row.name,
            };
            (result.acquisitions?.length
              ? acquisitionsOnly
              : noOwnContent
            ).push(record);
          }
          successfulQueries++;
        } catch (error) {
          const message = String(error.message || error).slice(0, 3000);
          const key = JSON.stringify([error.name || "Error", message]);
          let group = errors.get(key);
          if (!group) {
            group = {
              name: error.name || "Error",
              message,
              count: 0,
              samples: [],
            };
            errors.set(key, group);
          }
          group.count++;
          if (group.samples.length < 10) {
            group.samples.push({
              kind: row.nativeReference.kind,
              id: row.nativeReference.id,
              key: row.key,
              reference: row.detailReference,
            });
          }
        }
      }
      const queryErrors = [...errors.values()];
      const evidence = {
        applicable: true,
        checked: rows.length,
        successfulQueries,
        queryErrorCount: queryErrors.reduce(
          (sum, value) => sum + value.count,
          0,
        ),
        queryErrors,
        noOwnContent,
        acquisitionsOnly,
        unreadable,
      };
      if (
        queryErrors.length ||
        noOwnContent.length ||
        acquisitionsOnly.length ||
        unreadable.length
      ) {
        throw new Error(
          "Complete current native detail audit: " + JSON.stringify(evidence),
        );
      }
      return evidence;
    });
  }
  async function millHistory(page, i) {
    if (i.presentation !== "pc") {
      return {
        applicable: false,
        reason: "Current Mill-source acceptance is Windows Chrome PC.",
      };
    }
    const frame = await route(page, "#/cooking/catalogue");
    const ids = [
      "(O)245",
      "(O)246",
      "(O)423",
      ...(i.profile === "modded"
        ? [
            "BuckwheatFlour",
            "CornFlour",
            "Molasses",
            "SemolinaFlour",
            "WholeGrainFlour",
          ].map((value) => "(O)Cornucopia_" + value)
        : []),
    ];
    const proof = [];
    for (const id of ids) {
      const native = truth[i.profile].cooking.ingredientSources[id].filter(
        (value) => value.kind === "machine" && value.machineId === "Mill",
      );
      assert(native.length, "Current native Mill source " + id);
      const result = await query(page, { id });
      assert.equal(result.status, "ready");
      const sources = result.acquisitions.filter(
        (value) =>
          value.kind === "machine" &&
          value.reference?.kind === "processing-device" &&
          value.reference.id === "Mill",
      );
      assert(sources.length, "Mill acquisition remains available " + id);
      for (const source of sources) {
        const related = source.links.filter(
          (value) => value.kind === "processing-device" && value.id === "Mill",
        );
        assert.equal(related.length, 1);
        assert.equal(
          Object.hasOwn(related[0], "reference"),
          false,
          "A related Mill identity has no item-only override",
        );
        assert(
          Cell.resultLinks({ sections: [], acquisitions: [source] }).some(
            (value) =>
              value.kind === "processing-device" && value.id === "Mill",
          ),
        );
      }
      proof.push({
        id,
        nativeSources: native.length,
        sources: sources.map((value) => value.id),
      });
    }
    const reference = { id: "(O)246" };
    const before = await query(page, reference);
    const source = before.acquisitions.find(
      (value) => value.kind === "machine" && value.reference?.id === "Mill",
    );
    const shell = await openClient(page, frame, reference);
    const row = itemDialog(page).locator(
      attr("data-acquisition-id", source.id),
    );
    const button = row.locator(
      '[data-item-link-kind="processing-device"][data-item-link-id="Mill"]',
    );
    assert.equal(
      await button.count(),
      1,
      "One real source button, with no repeated Mill relation",
    );
    assert.deepEqual(
      JSON.parse(await button.getAttribute("data-item-link-reference")),
      { kind: "processing-device", id: "Mill" },
    );
    const mill = await query(page, { kind: "processing-device", id: "Mill" });
    assert.equal(mill.status, "ready");
    await press(button, i);
    await page.waitForFunction((name) => {
      const value = document.querySelector("#item-detail-dialog");
      return (
        value.dataset.itemId === "Mill" &&
        value.dataset.entityKind === "processing-device" &&
        value.querySelector("h2")?.textContent === name + " · 详情"
      );
    }, mill.item.name);
    assert.equal(
      await itemDialog(page).locator("[data-item-detail-back]").isVisible(),
      true,
    );
    await press(itemDialog(page).locator("[data-item-detail-back]"), i);
    await page.waitForFunction((variantId) => {
      const value = document.querySelector("#item-detail-dialog");
      return (
        value?.dataset.itemId === "(O)246" &&
        value.dataset.variantId === (variantId || "") &&
        document.activeElement?.dataset.itemLinkId === "Mill"
      );
    }, before.selectedVariantId);
    assert.equal(
      await itemDialog(page).getAttribute("data-variant-id"),
      before.selectedVariantId || "",
    );
    assert.equal(
      await page.evaluate(() => document.activeElement?.dataset.itemLinkId),
      "Mill",
      "History restores focus to the same native source button",
    );
    assert.deepEqual(
      await page.evaluate(() => ({
        hash: location.hash,
        active: document.querySelector("#app-content iframe:not([hidden])")?.id,
      })),
      shell,
      "Mill details and history keep the active domain in place",
    );
    await closeItem(page, i);
    return {
      proof,
      history: {
        from: "(O)246",
        to: { kind: "processing-device", id: "Mill" },
        singleSourceButton: true,
        restoredVariantId: before.selectedVariantId,
        restoredFocus: "Mill",
      },
    };
  }
  async function confirmedItemUses(page, i) {
    if (i.presentation !== "pc") {
      return {
        applicable: false,
        reason: "Confirmed own-item-use acceptance is Windows Chrome PC.",
      };
    }
    const frame = await route(page, "#/cooking/catalogue");
    const native = truth[i.profile].cooking;
    const proof = [];
    const cases = [
      {
        id: "(O)CalicoEgg",
        ruleId: "game.Shop.calico-egg-currency",
        factIds: ["use"],
      },
      {
        id: "(O)TroutDerbyTag",
        ruleId: "game.FishingRod.trout-derby-tag",
        factIds: ["fish", "period", "use", "consumption"],
      },
      {
        id: "(O)StardropTea",
        ruleId: "game.NPC.stardrop-tea-gift-limits",
        factIds: ["gift-limit", "consumption"],
      },
      ...(i.profile === "modded"
        ? [
            {
              id: "(O)FlashShifter.StardewValleyExpandedCP_Golden_Key",
              ruleId: "sve.Event:55134259",
              factIds: ["location", "use", "condition", "consumption"],
            },
          ]
        : []),
    ];
    for (const example of cases) {
      const record = native.itemFacts.items.find(
        (value) => value.id === example.id,
      );
      const effect = record.effects.find(
        (value) => value.id === example.ruleId,
      );
      assert(effect, "The declared native use rule is present " + example.id);
      assert.deepEqual(
        effect.facts.map((value) => value.id),
        example.factIds,
        "Stable fact IDs define the own-use projection",
      );
      const result = await query(page, { id: example.id });
      const own = section(result, "cooking:item-use:" + example.ruleId);
      assert.equal(result.status, "ready");
      assert(own);
      assert.equal(
        result.sections.filter((value) => value.id === own.id).length,
        1,
      );
      assert.equal(own.facts.length, effect.facts.length);
      const fact = (id) => {
        const index = effect.facts.findIndex((value) => value.id === id);
        assert(index >= 0);
        assert.equal(own.facts[index].label, effect.facts[index].label);
        return own.facts[index].value;
      };
      if (example.id === "(O)CalicoEgg") {
        assert.equal(fact("use"), "沙漠节摊位兑换商品");
        assert(
          own.paragraphs.some((value) =>
            Cell.cellText(value).includes("按商品标明的三花蛋数量消耗"),
          ),
        );
      }
      if (example.id === "(O)TroutDerbyTag") {
        assert.deepEqual(
          Cell.cellLinks(fact("fish")).map((value) => value.reference),
          [{ id: "(O)138" }],
        );
        assert.equal(fact("period"), "夏季20—21日");
        assert.equal(Cell.cellText(fact("consumption")), "1");
        assert(
          own.paragraphs.some((value) =>
            Cell.cellText(value).includes("鱼塘捕获不适用"),
          ),
        );
        assert(
          !section(result, "cooking:cooking-ingredient-source-status"),
          "A proved fishing source does not show an unrecorded ingredient-source notice",
        );
        // Packed catalogue rows only contain the display summary. Read the
        // typed method from the owner that publishes the native fishing fact.
        const description = await frame.evaluate(
          (id) => GuideItemFacet.describe({ id }),
          example.id,
        );
        assert.equal(description.nativeReference.id, example.id);
        assert(
          description.acquisition.methodIds.includes("fishing"),
          "The catalogue descriptor exposes the proved native fishing method",
        );
        assert.equal(description.acquisition.factsStatus, "positive");
        assert(!text(result).includes("料理原料来源中暂未收录获取途径"));
      }
      if (example.id === "(O)StardropTea") {
        assert(
          Cell.cellText(fact("gift-limit")).includes(
            "不受普通每日／每周赠礼次数限制",
          ),
        );
        assert(Cell.cellText(fact("gift-limit")).includes("不计入这两项次数"));
        assert.equal(Cell.cellText(fact("consumption")), "1");
        assert(
          own.paragraphs.some((value) =>
            Cell.cellText(value).includes("仍需满足角色可接受礼物"),
          ),
        );
      }
      if (example.ruleId === "sve.Event:55134259") {
        assert.equal(fact("location"), "高地洞穴的牢房");
        assert.equal(fact("use"), "营救被关押的高地矮人");
        assert(Cell.cellText(fact("condition")).includes("掌握矮人语"));
        assert(Cell.cellText(fact("condition")).includes("前置剧情"));
        assert(Cell.cellText(fact("consumption")).includes("消耗钥匙"));
      }
      await openClient(page, frame, { id: example.id });
      const rendered = itemDialog(page).locator(
        attr("data-item-section", own.id),
      );
      assert.equal(await rendered.count(), 1);
      assert.equal(
        await rendered.locator("dl dd").count(),
        effect.facts.length,
      );
      for (const [index, value] of own.facts.entries()) {
        const expected = Cell.cellText(value.value);
        assert.equal(
          (await rendered.locator("dl dd").nth(index).textContent()).trim(),
          expected,
          "Current own-use fact reaches the real common dialog " +
            example.id +
            "/" +
            example.factIds[index],
        );
      }
      if (example.id === "(O)TroutDerbyTag") {
        assert.equal(
          await rendered.locator('[data-item-link-id="(O)138"]').count(),
          1,
          "One native fish inline reference",
        );
      }
      await closeItem(page, i);
      proof.push({
        id: example.id,
        ruleId: example.ruleId,
        factIds: example.factIds,
        ownSection: own.id,
        commonDialog: true,
      });
    }
    return { applicable: true, proof };
  }
  return [
    ["detail-current-content-audit", audit],
    ["detail-own-item-content", ordinary],
    ["detail-initial-flavor-content", flavors],
    ["detail-domain-content", domainContent],
    ["detail-paddy-local-content", paddy],
    ["detail-value-ownership", valueOwnership],
    ["detail-cooking-repair-content", cookingRepairs],
    ["detail-mill-source-history", millHistory],
    ["detail-confirmed-item-uses", confirmedItemUses],
  ];
};
