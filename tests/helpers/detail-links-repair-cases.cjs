// Same-batch actual-artifact cases for native inline links and habitat actions.
"use strict";
const { reportRelativePath, reportUrl } = require("./pc-report-path.cjs");
const Cell = require("./item-detail-cell-oracle.cjs");
module.exports = function detailLinkRepairCases(context) {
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

  const same = (actual, expected, message) =>
    assert.deepEqual([...actual].sort(), [...expected].sort(), message);
  const nativeRef = (link) =>
    link.reference ||
    (link.kind === "item" ? { id: link.id } : { kind: link.kind, id: link.id });
  const refKey = (ref) =>
    JSON.stringify([
      ref.kind || "item",
      ref.id,
      ref.variantId ?? null,
      ref.quality ?? null,
      ref.preserve ?? null,
    ]);
  async function show(page, frame, reference) {
    const result = await query(page, reference);
    assert.equal(result.status, "ready", reference.id);
    await openClient(page, frame, reference);
    await renderedItem(page, result);
    return result;
  }
  const linksIn = (row) => (row || []).flatMap(Cell.cellLinks);
  const buttonFor = (page, ref) =>
    itemDialog(page)
      .locator(
        attr("data-item-link-kind", ref.kind || "item") +
          attr("data-item-link-id", ref.id),
      )
      .filter({ visible: true });
  async function exactButton(page, reference) {
    const candidates = buttonFor(page, reference);
    for (let index = 0; index < (await candidates.count()); index++) {
      if (
        refKey(
          JSON.parse(
            await candidates
              .nth(index)
              .getAttribute("data-item-link-reference"),
          ),
        ) === refKey(reference)
      ) {
        return candidates.nth(index);
      }
    }
    assert.fail(
      "The complete native reference has a real button: " + refKey(reference),
    );
  }
  async function ownerCell(button) {
    assert(
      await button.getAttribute("data-item-link-location"),
      "A native link has a stable location for exact return focus",
    );
    return button.locator(
      "xpath=ancestor::*[self::td or self::dd or self::p][1]",
    );
  }
  async function filters(frame, change) {
    await change();

    await paint(frame);
  }

  async function habitatActions(page, i) {
    const raw = JSON.parse(
      fs.readFileSync(
        path.join(build, i.profile, "work/fish-prices.json"),
        "utf8",
      ),
    );
    const fish = raw.find((row) => row.id === "698");
    assert(fish);
    const frame = await route(page, "#/fish/prices");
    const original = await frame.evaluate(() =>
      structuredClone(GuideFishPage.preferences()),
    );
    const hash = page.url();
    await filters(frame, async () => {
      await frame.locator("#season").selectOption("summer");
    });
    await frame.locator("#search").fill(fish.name);
    await paint(frame);
    const trigger = frame.locator(
      "#raw-fish-table tr" + attr("data-fish-id", fish.id) + " .habitat-open",
    );
    await trigger.waitFor({ state: "visible" });
    const before = await frame.evaluate(() =>
      structuredClone(GuideFishPage.preferences()),
    );
    await press(trigger, i);
    const dialog = frame.locator("#habitat-dialog");
    await dialog.waitFor({ state: "visible" });
    assert.equal(await dialog.getAttribute("data-fish-id"), fish.id);
    assert.equal(
      await itemDialog(page).isVisible(),
      false,
      "The dedicated habitat action opens its own complete query",
    );
    const expected = (season) =>
      fish.habitats
        .filter(
          (row) => !row.magic && (!season || row.seasons.includes(season)),
        )
        .map((row) => row.habitatId);
    same(
      await frame
        .locator("#habitat-body tr")
        .evaluateAll((rows) => rows.map((row) => row.dataset.recordId)),
      expected("summer"),
      "The originating season is carried into the dedicated habitat query",
    );
    await filters(frame, async () => {
      await frame.locator("#habitat-season").selectOption("winter");
    });
    same(
      await frame
        .locator("#habitat-body tr")
        .evaluateAll((rows) => rows.map((row) => row.dataset.recordId)),
      expected("winter"),
      "The real detail season control changes the native habitat set",
    );
    await refinementShot(page, i, "fish-habitat-action", i.presentation);
    await press(dialog.locator("#habitat-detail-close"), i);
    await dialog.waitFor({ state: "hidden" });
    await focused(frame, trigger);
    assert.deepEqual(
      await frame.evaluate(() => GuideFishPage.preferences()),
      before,
      "Temporary habitat filters do not overwrite the fish table",
    );
    assert.equal(page.url(), hash);
    await filters(frame, async () => {
      await frame.locator("#season").selectOption(original.groups.raw.season);
    });
    await frame.locator("#search").fill(original.groups.raw.search);
    await paint(frame);
    const smoke = await route(page, "#/fish/smoking");
    await smoke.locator("#smoke-search").fill(fish.name);
    await paint(smoke);
    const smokeTrigger = smoke
      .locator(
        "#smoking-table tr" + attr("data-fish-id", fish.id) + " .habitat-open",
      )
      .first();
    await smokeTrigger.waitFor({ state: "visible" });
    await press(smokeTrigger, i);
    await smoke.locator("#habitat-dialog[open]").waitFor({ state: "visible" });
    assert.equal(
      await smoke.locator("#habitat-dialog").getAttribute("data-fish-id"),
      fish.id,
    );
    await press(smoke.locator("#habitat-detail-close"), i);
    await smoke.locator("#habitat-dialog").waitFor({ state: "hidden" });
    await focused(smoke, smokeTrigger);
    const ponds = await route(page, "#/fish/ponds");
    const pondFish = raw.find((row) => row.id === "836");
    assert(pondFish);
    await press(ponds.locator("#pond-economy-tab"), i);
    await ponds.locator("#pond-search").fill(pondFish.name);
    await paint(ponds);
    const pondTrigger = ponds.locator(
      "#pond-body tr" +
        attr("data-fish-id", pondFish.id) +
        " td[data-column-id=name] button",
    );
    await press(pondTrigger, i);
    await ponds.locator("#pond-dialog[open]").waitFor({ state: "visible" });
    await ponds.locator("#pond-detail-search").fill("石");
    await paint(ponds);
    const parentRows = await ponds
      .locator("#pond-detail-body tr")
      .evaluateAll((rows) => rows.map((row) => row.dataset.recordId));
    await press(ponds.locator("#pond-acquisition-open"), i);
    await ponds.locator("#habitat-dialog[open]").waitFor({ state: "visible" });
    assert.equal(await ponds.locator("#pond-dialog[open]").count(), 0);
    assert.equal(
      await ponds.locator("#habitat-dialog").getAttribute("data-fish-id"),
      pondFish.id,
    );
    await press(ponds.locator("#habitat-detail-close"), i);
    await ponds.locator("#pond-dialog[open]").waitFor({ state: "visible" });
    assert.equal(await ponds.locator("#pond-detail-search").inputValue(), "石");
    assert.deepEqual(
      await ponds
        .locator("#pond-detail-body tr")
        .evaluateAll((rows) => rows.map((row) => row.dataset.recordId)),
      parentRows,
    );
    await focused(ponds, ponds.locator("#pond-acquisition-open"));
    await press(ponds.locator("#pond-detail-close"), i);
    await ponds.locator("#pond-dialog").waitFor({ state: "hidden" });
    await focused(ponds, pondTrigger);
    const separate = await page.context().newPage();
    const filename = "星露谷Mod鱼类价格.html";
    const url = reportUrl(build, i.profile, filename, page.url()).href;
    separate.on("pageerror", (error) =>
      recordError({
        ...i,
        standalone: "fish-habitat",
        type: "page",
        message: error.message,
      }),
    );
    separate.on("console", (message) => {
      if (message.type() === "error") {
        recordError({
          ...i,
          standalone: "fish-habitat",
          type: "console",
          message: message.text(),
        });
      }
    });
    separate.on("requestfailed", (request) =>
      recordError({
        ...i,
        standalone: "fish-habitat",
        type: "request",
        message: request.failure()?.errorText,
      }),
    );
    try {
      await separate.goto(url, {
        waitUntil: "domcontentloaded",
        timeout: 120000,
      });
      await separate.waitForFunction(
        () => window.GuideFishPage?.isActive(),
        null,
        { timeout: 120000 },
      );
      await filters(separate, async () => {
        await separate.locator("#season").selectOption("summer");
      });
      await separate.locator("#search").fill(fish.name);
      await paint(separate);
      const standaloneButton = separate.locator(
        "#raw-fish-table tr" + attr("data-fish-id", fish.id) + " .habitat-open",
      );
      await press(standaloneButton, i);
      await separate
        .locator("#habitat-dialog[open]")
        .waitFor({ state: "visible" });
      assert.equal(
        await separate.locator("#habitat-dialog").getAttribute("data-fish-id"),
        fish.id,
      );
      same(
        await separate
          .locator("#habitat-body tr")
          .evaluateAll((rows) => rows.map((row) => row.dataset.recordId)),
        expected("summer"),
        "The actual standalone report uses the same native habitat facts",
      );
      await press(separate.locator("#habitat-detail-close"), i);
      await separate.locator("#habitat-dialog").waitFor({ state: "hidden" });
      await focused(separate, standaloneButton);
      assert.equal(separate.url(), url);
    } finally {
      await separate.close();
    }
    return {
      fishId: fish.id,
      realPriceAndSmokingActions: true,
      originSeason: "summer",
      detailSeason: "winter",
      nativeSeasonSets: true,
      tablePreferencesPreserved: true,
      focusRestored: true,
      pondParent: {
        fishId: pondFish.id,
        searchAndRowsPreserved: true,
        oneDialog: true,
        focusRestored: true,
      },
      standalone: {
        relative: reportRelativePath(i.profile, filename),
        actualStandalonePage: true,
        nativeFactsEqual: true,
        urlUnchanged: true,
        focusRestored: true,
      },
    };
  }

  async function inlineCostsAndMaterials(page, i) {
    const frame = await route(page, "#/cooking/catalogue");
    const proof = { costs: [], recipes: [], devices: [] };
    const nativeShops = JSON.parse(
      fs.readFileSync(
        path.resolve(
          __dirname,
          "../../data_sources/assets",
          i.profile === "vanilla" ? "game" : "content",
          "Data_Shops.json",
        ),
        "utf8",
      ),
    );
    for (const sample of [
      {
        id: "(O)928",
        material: "(O)858",
        amount: 100,
        shop: "QiGemShop",
        offer: "(O)928",
      },
      {
        id: "(TR)MagicHairDye",
        material: "(O)CalicoEgg",
        amount: 100,
        shop: "DesertFestival_Alex",
        offer: "(TR)MagicHairDye",
      },
      {
        id: "(W)40",
        material: "(O)CalicoEgg",
        amount: 70,
        shop: "DesertFestival_Abigail",
        offer: "(W)40",
      },
    ]) {
      const native = nativeShops[sample.shop].Items.find(
        (row) => row.Id === sample.offer,
      );
      assert(native);
      assert.equal(
        native.TradeItemId.startsWith("(")
          ? native.TradeItemId
          : "(O)" + native.TradeItemId,
        sample.material,
        "The native object trade field is explicitly qualified",
      );
      assert.equal(
        native.TradeItemAmount,
        sample.amount,
        "Independent captured native offer amount",
      );
      const result = await show(page, frame, { id: sample.id });
      const source = result.acquisitions.find((row) =>
        (row.identities || []).some(
          (identity) =>
            identity.shopId === sample.shop &&
            identity.offerId === sample.offer,
        ),
      );
      assert(source, "The exact native shop/offer owns this exchange");
      assert(
        !["costText", "quantityText", "conditionText"].some((key) =>
          Object.hasOwn(source, key),
        ),
        "Only the current cell contract is provided",
      );
      const refs = Cell.cellLinks(source.cost);
      assert.equal(
        refs.filter((link) => link.id === sample.material).length,
        1,
        "The cost contains one native material link",
      );
      assert(
        Cell.cellText(source.cost).includes(String(sample.amount)),
        "The native amount stays with its link",
      );
      const row = itemDialog(page).locator(
        "[data-item-section=acquisitions] tr" +
          attr("data-acquisition-id", source.id),
      );
      const button = row.locator(attr("data-item-link-id", sample.material));
      assert.equal(await button.count(), 1);
      const cell = await ownerCell(button);
      assert.equal(await cell.count(), 1);
      assert((await cell.textContent()).includes(String(sample.amount)));
      assert.equal(
        await row
          .locator("td")
          .nth(1)
          .locator(attr("data-item-link-id", sample.material))
          .count(),
        1,
        "A barter material belongs inside the cost cell",
      );
      assert.equal(
        (await cell.textContent()).split(await button.textContent()).length - 1,
        1,
        "The material name is shown once in its cell",
      );
      if (sample.id === "(O)928") {
        await refinementShot(page, i, "inline-golden-egg-cost", "pc");
      }
      if (sample.id === "(W)40") {
        await refinementShot(page, i, "inline-abigail-exchange", "pc");
      }
      await closeItem(page, i);
      proof.costs.push(sample);
    }
    const data = truth[i.profile].cooking;
    const recipeIds = [
      "Fried Egg",
      "Triple Shot Espresso",
      ...(i.profile === "modded"
        ? ["Cornucopia_Akara", "Cornucopia_FriedTofu"]
        : []),
    ];
    for (const id of recipeIds) {
      const recipe = data.recipes.find((row) => row.id === id);
      assert(recipe);
      const result = await show(page, frame, {
        id: recipe.outputItemId,
        quality: 0,
        preserve: null,
      });
      const section = result.sections.find(
        (row) => row.id === "cooking:cooking-recipe:" + id,
      );
      assert(section?.rows);
      const dom = itemDialog(page).locator(
        attr("data-item-section", section.id),
      );
      for (const slot of recipe.ingredients) {
        const matching = section.rows.values
          .map((row, index) => ({ row, index, links: linksIn(row) }))
          .filter(({ row, links }) =>
            slot.requiredItemId === null
              ? row.some((value) => Cell.cellText(value) === slot.label)
              : links.some((link) => link.id === slot.requiredItemId),
          );
        assert.equal(matching.length, 1, slot.predicateId);
        const chosen = matching[0];
        const row = dom.locator("tbody tr").nth(chosen.index);
        assert(
          chosen.row.some(
            (value) => Cell.cellText(value) === String(slot.count),
          ),
          "The native material quantity remains once in the row",
        );
        if (slot.requiredItemId === null) {
          assert.equal(chosen.links.length, 0);
          assert((await row.textContent()).includes(slot.label));
          assert.equal(
            await row.locator("[data-item-link-id]").count(),
            0,
            "A category requirement must not imply a particular mandatory item",
          );
          continue;
        }
        assert(slot.candidateItemIds.includes(slot.requiredItemId));
        const buttons = row.locator(
          attr("data-item-link-id", slot.requiredItemId),
        );
        assert.equal(await buttons.count(), 1);
        assert.equal(await (await ownerCell(buttons)).count(), 1);
      }
      assert.equal(
        await dom
          .locator(".item-detail-links [data-item-link-kind=item]")
          .count(),
        0,
        "The material names are not repeated as a trailing link collection",
      );
      const sameName = data.ingredientItems.filter((item) =>
        ["(O)176", "(O)180"].includes(item.id),
      );
      if (id === "Fried Egg") {
        assert.equal(sameName.length, 2);
        assert.equal(sameName[0].name, sameName[1].name);
        for (const item of sameName) {
          assert(
            recipe.ingredients.some((slot) =>
              slot.candidateItemIds.includes(item.id),
            ),
          );
          const detail = await query(page, { id: item.id });
          assert.equal(
            detail.item.id,
            item.id,
            "Same-name candidates remain distinct",
          );
        }
      }
      if (id === "Cornucopia_Akara") {
        await refinementShot(page, i, "inline-akara-materials", i.presentation);
      }
      await closeItem(page, i);
      proof.recipes.push({
        id,
        itemId: recipe.outputItemId,
        slots: recipe.ingredients.length,
        candidates: recipe.ingredients.flatMap((slot) => slot.candidateItemIds),
      });
    }
    const category = await show(page, frame, { id: "(O)369" });
    const categorySection = category.sections.find(
      (section) =>
        section.id === "combat:combat-acquisition:craft:Quality Fertilizer",
    );
    assert(categorySection?.rows);
    const categoryRow = categorySection.rows.values.find((row) =>
      row.some((value) => Cell.cellText(value).includes("任意鱼")),
    );
    assert(
      categoryRow,
      "The native category -4 requirement remains readable without a fabricated item candidate",
    );
    assert.equal(linksIn(categoryRow).length, 0);
    assert(categoryRow.some((value) => Cell.cellText(value) === "1"));
    await closeItem(page, i);
    proof.categoryOnlyMaterial = {
      itemId: "(O)369",
      sourceId: "craft:Quality Fertilizer",
      categoryId: -4,
      count: 1,
    };
    const device = { kind: "processing-device", id: "24" };
    const equipment = await show(page, frame, device);
    const recipeSection = equipment.sections.find((section) =>
      section.id.endsWith("device-recipe:Mayonnaise Machine"),
    );
    assert(
      recipeSection?.rows,
      "The original native mayonnaise machine recipe is available",
    );
    const recipeDom = itemDialog(page).locator(
      attr("data-item-section", recipeSection.id),
    );
    for (const row of recipeSection.rows.values) {
      const links = linksIn(row);
      assert(
        links.length,
        "Each explicit device material is linked in its own row",
      );
      for (const link of links) {
        assert.equal(
          await recipeDom.locator(attr("data-item-link-id", link.id)).count(),
          1,
        );
      }
    }
    assert.equal(await recipeDom.locator(".item-detail-links").count(), 0);
    await closeItem(page, i);
    proof.devices.push(device);
    const gemDevice = await show(page, frame, {
      kind: "processing-device",
      id: "265",
    });
    const offer = gemDevice.sections.find(
      (section) =>
        section.id ===
        "processing:device-offer:" + JSON.stringify(["QiGemShop", "(BC)265"]),
    );
    assert(offer);
    const cost = offer.facts.find((fact) => fact.label === "费用").value;
    assert.equal(
      Cell.cellLinks(cost).filter((link) => link.id === "(O)858").length,
      1,
    );
    assert(Cell.cellText(cost).includes("20"));
    const gemDom = itemDialog(page).locator(
      attr("data-item-section", offer.id),
    );
    const gemButton = gemDom.locator(attr("data-item-link-id", "(O)858"));
    assert.equal(await gemButton.count(), 1);
    assert.equal(await (await ownerCell(gemButton)).count(), 1);
    assert.equal(await gemDom.locator(".item-detail-links").count(), 0);
    await closeItem(page, i);
    proof.devices.push({
      kind: "processing-device",
      id: "265",
      tradeItemId: "(O)858",
      amount: 20,
    });
    return proof;
  }

  async function inlineLinkHistory(page, i) {
    const frame = await route(page, "#/cooking/catalogue");
    const preferences = await frame.evaluate(() =>
      structuredClone(GuidePage.current().preferences),
    );
    const hash = page.url();
    const reference = { id: "(O)348", quality: 2, preserve: "(O)454" };
    const original = await show(page, frame, reference);
    const flavor = original.selectedFlavorId;
    assert(flavor, "An explicit native ancient-fruit wine flavor exists");
    const link = Cell.resultLinks(original).find(
      (link) => link.kind === "item" && link.id === "(O)454",
    );
    assert(link, "The current native wine input is actionable");
    const button = buttonFor(page, nativeRef(link)).first();
    await button.scrollIntoViewIfNeeded();
    await button.focus();
    const marker = await button.getAttribute("data-item-link-location");
    assert(marker);
    const scroll = await itemDialog(page).evaluate(
      (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
    );
    const targetReference = JSON.parse(
      await button.getAttribute("data-item-link-reference"),
    );
    await press(button, i);
    await waitItem(page, link.id);
    await renderedItem(page, await query(page, targetReference));
    assert.equal(
      await itemDialog(page).getAttribute("data-variant-id"),
      (await query(page, targetReference)).selectedVariantId || "",
      "The complete exact material reference is retained",
    );
    await press(itemDialog(page).locator("[data-item-detail-back]"), i);
    await waitItem(page, reference.id);
    assert.equal(await itemDialog(page).getAttribute("data-flavor-id"), flavor);
    assert.equal(
      await itemDialog(page).getAttribute("data-variant-id"),
      original.selectedVariantId,
    );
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
      marker,
      "Return focuses the exact original link occurrence, including repeated native IDs",
    );
    await closeItem(page, i);
    let nativeFlavorInput = {
      applicable: false,
      reason: "Mod native nut-milk rules are not part of the vanilla profile",
    };
    let sameSectionRepeatedReference = {
      applicable: false,
      reason:
        "No shared native candidate exists between two vanilla recipe slots; " +
        "the independent repeated-reference DOM fixture covers that boundary",
    };
    if (i.profile === "modded") {
      const nutReference = {
        id: "(O)Cornucopia_NutCheese",
        quality: 0,
        preserve: "(O)Cornucopia_PineNuts",
      };
      const nut = await show(page, frame, nutReference);
      const inputs = Cell.resultLinks(nut).filter(
        (link) => link.kind === "item" && link.id === "(O)Cornucopia_NutMilk",
      );
      assert(inputs.length);
      assert(
        inputs.every(
          (link) => link.reference?.preserve === nutReference.preserve,
        ),
        "Each same-ID native milk input retains the chosen raw flavor",
      );
      const actual = await exactButton(page, inputs[0].reference);
      await actual.scrollIntoViewIfNeeded();
      await actual.focus();
      const occurrence = await actual.getAttribute("data-item-link-location");
      const nutScroll = await itemDialog(page).evaluate(
        (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
      );
      await press(actual, i);
      await waitItem(page, inputs[0].id);
      assert.equal(
        await itemDialog(page).getAttribute("data-flavor-id"),
        (await query(page, inputs[0].reference)).selectedFlavorId,
      );
      await press(itemDialog(page).locator("[data-item-detail-back]"), i);
      await waitItem(page, nutReference.id);
      assert.equal(
        await itemDialog(page).getAttribute("data-flavor-id"),
        nut.selectedFlavorId,
      );
      assert.equal(
        await itemDialog(page).evaluate(
          (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
        ),
        nutScroll,
      );
      assert.equal(
        await page.evaluate(
          () => document.activeElement?.dataset.itemLinkLocation,
        ),
        occurrence,
      );
      await closeItem(page, i);
      nativeFlavorInput = {
        applicable: true,
        parent: nutReference,
        materialReferences: [
          ...new Map(
            inputs.map((link) => [refKey(link.reference), link.reference]),
          ).values(),
        ],
        nativeFlavorIsolated: true,
      };
      const repeatedId = "(O)Cornucopia_EggFooYoung";
      const recipeId = "Cornucopia_EggFooYoung";
      const materialId = "(O)Cornucopia_BeanSprouts";
      const native = truth[i.profile].cooking.recipes.find(
        (recipe) => recipe.id === recipeId,
      );
      assert.equal(
        native.ingredients.filter((slot) =>
          slot.candidateItemIds.includes(materialId),
        ).length,
        2,
        "Two distinct native requirements legitimately accept the same item",
      );
      const repeated = await show(page, frame, {
        id: repeatedId,
        quality: 0,
        preserve: null,
      });
      const nativeSection = repeated.sections.find(
        (section) => section.id === "cooking:cooking-recipe:" + recipeId,
      );
      assert(nativeSection?.rows);
      const category = native.ingredients.find(
        (slot) =>
          slot.requiredItemId === null &&
          slot.candidateItemIds.includes(materialId),
      );
      assert(category);
      const categoryRow = nativeSection.rows.values.find((row) =>
        row.some((value) => Cell.cellText(value) === category.label),
      );
      assert(categoryRow);
      assert.equal(linksIn(categoryRow).length, 0);
      assert.equal(
        nativeSection.rows.values.filter((row) =>
          linksIn(row).some((link) => link.id === materialId),
        ).length,
        1,
        "Only the explicit bean-sprout requirement links to that item",
      );
      await closeItem(page, i);

      // Two separate festival vendors request the same currency for coffee.
      // Their links exercise exact focus restoration within a single table.
      const coffeeId = "(O)395";
      const currencyId = "(O)CalicoEgg";
      const coffee = await show(page, frame, { id: coffeeId });
      const offers = coffee.acquisitions.filter((offer) =>
        Cell.cellLinks(offer.cost).some((link) => link.id === currencyId),
      );
      assert.deepEqual(
        offers
          .flatMap((offer) =>
            offer.identities.map((identity) => identity.shopId),
          )
          .sort(),
        ["DesertFestival_George", "DesertFestival_Harvey"],
      );
      const repeatedButtons = itemDialog(page).locator(
        attr("data-item-section", "acquisitions") +
          " " +
          attr("data-item-link-id", currencyId),
      );
      assert.equal(await repeatedButtons.count(), 2);
      const firstReference = JSON.parse(
        await repeatedButtons.nth(0).getAttribute("data-item-link-reference"),
      );
      const secondReference = JSON.parse(
        await repeatedButtons.nth(1).getAttribute("data-item-link-reference"),
      );
      assert.equal(
        refKey(firstReference),
        refKey(secondReference),
        "This case exercises identical references in distinct rows of one section",
      );
      const second = repeatedButtons.nth(1);
      await second.scrollIntoViewIfNeeded();
      await second.focus();
      const secondLocation = await second.getAttribute(
        "data-item-link-location",
      );
      const secondScroll = await itemDialog(page).evaluate(
        (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
      );
      assert.notEqual(
        secondLocation,
        await repeatedButtons.nth(0).getAttribute("data-item-link-location"),
      );
      await press(second, i);
      await waitItem(page, currencyId);
      await press(itemDialog(page).locator("[data-item-detail-back]"), i);
      await waitItem(page, coffeeId);
      assert.equal(
        await page.evaluate(
          () => document.activeElement?.dataset.itemLinkLocation,
        ),
        secondLocation,
        "Back returns to the second identical reference, not the first",
      );
      assert.equal(
        await itemDialog(page).evaluate(
          (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
        ),
        secondScroll,
      );
      assert.equal(await repeatedButtons.count(), 2);
      await closeItem(page, i);
      sameSectionRepeatedReference = {
        applicable: true,
        itemId: coffeeId,
        recipeCheck: {
          itemId: repeatedId,
          recipeId,
          nativeIndependentSlots: 2,
        },
        material: secondReference,
        independentOffers: offers.length,
        clickedOccurrence: 2,
        exactLinkLocation: secondLocation,
        scrollRestored: true,
      };
    }
    const truffle = await show(page, frame, { id: "(O)430" });
    const animal = truffle.acquisitions.find(
      (row) => row.reference?.kind === "animal" && row.reference.id === "Pig",
    );
    assert(
      animal,
      "A non-material animal source still uses its native related reference",
    );
    await press(buttonFor(page, animal.reference).first(), i);
    await waitItem(page, "Pig");
    assert.equal(
      await itemDialog(page).getAttribute("data-entity-kind"),
      "animal",
    );
    await press(itemDialog(page).locator("[data-item-detail-back]"), i);
    await waitItem(page, "(O)430");
    await closeItem(page, i);
    assert.equal(page.url(), hash);
    assert.deepEqual(
      await frame.evaluate(() => GuidePage.current().preferences),
      preferences,
    );
    return {
      reference,
      flavor,
      material: targetReference,
      exactLinkLocation: marker,
      scrollRestored: true,
      focusRestored: true,
      nativeFlavorInput,
      sameSectionRepeatedReference,
      nonMaterialAnimalSourcePreserved: true,
      hashAndPreferencesPreserved: true,
    };
  }
  return [
    ["fish-habitat-action-repair", habitatActions],
    ["inline-costs-materials", inlineCostsAndMaterials],
    ["inline-material-history", inlineLinkHistory],
  ];
};
