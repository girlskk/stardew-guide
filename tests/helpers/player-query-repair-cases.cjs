// Same-batch browser cases. This module only uses public queries and real DOM actions.
"use strict";
const { readSourceEntry } = require("./public-native-assets.cjs");
const Cell = require("./item-detail-cell-oracle.cjs");
module.exports = function playerQueryRepairCases(context) {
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
    paint,
    attr,
    refinementShot,
  } = context;
  const qualities = [0, 1, 2, 4];
  const qualityLabels = ["普通", "银星", "金星", "铱星"];
  const ready = (value, id) => {
    assert.equal(value.status, "ready", id);
    assert.equal(value.item.id, id);
    return value;
  };
  const section = (value, id) =>
    value.sections.find((value) => value.id.endsWith(":" + id));
  const allLinks = Cell.resultLinks;
  const visibleText = Cell.resultText;
  const identity = (row, source) =>
    (row.identities || []).some(
      (value) =>
        value.kind === "shop" &&
        value.shopId === source.shopId &&
        value.offerId === source.offerId,
    );
  const publicShop = (value, source) => {
    const rows = (value.acquisitions || []).filter((row) =>
      identity(row, source),
    );
    assert.equal(
      rows.length,
      1,
      "One native offer is rendered once: " +
        source.shopId +
        "/" +
        source.offerId,
    );
    return rows[0];
  };
  const combatRecord = (data, id) =>
    data.equipment.find((value) => value.itemId === id) ||
    data.items.find((value) => value.id === id);
  const objectCache = new Map();
  function nativeObjects(profile) {
    if (!objectCache.has(profile)) {
      const root = path.resolve(__dirname, "../../data_sources");
      const manifest = JSON.parse(
        fs.readFileSync(path.join(root, "catalogues/cooking.json"), "utf8"),
      );
      const entry = manifest.entries.find(
        (value) =>
          value.origin === (profile === "vanilla" ? "game" : "content") &&
          value.id === "Data/Objects",
      );
      assert(entry, "Declared native cooking objects");
      objectCache.set(profile, readSourceEntry(entry));
    }
    return objectCache.get(profile);
  }
  async function show(page, frame, reference, i) {
    const result = ready(await query(page, reference), reference.id);
    await openClient(page, frame, reference);
    await renderedItem(page, result);
    return result;
  }
  function cleanText(value) {
    assert(
      !/PLAYER_[A-Z_]+|MINE_LOWEST_LEVEL_REACHED|Gil_Telephone|NPC\.withinPlayerThreshold|WithinPlayerThreshold_Prefix|Ghost_Prefix|\bmax\s*\(/.test(
        visibleText(value),
      ),
      "Normal player text contains no retired condition/function tokens",
    );
  }

  async function querySemantics(page, i) {
    const frame = await route(page, "#/cooking/catalogue");
    const data = truth[i.profile].cooking;
    const combat = truth[i.profile].combat;
    const findItem = (id) =>
      [...data.items, ...data.detailItems].find((item) => item.id === id);
    const proof = {};
    const recipeOffers = data.acquisition.filter(
      (source) => source.kind === "recipe-shop",
    );
    assert(recipeOffers.length);
    // The unlock's native acquisition IDs, rather than a formatted offer ID, establish learning.
    const learning = recipeOffers.map((source) => ({
      source,
      unlock: data.unlocks.find((unlock) =>
        unlock.acquisitionIds.includes(source.id),
      ),
    }));
    assert(
      learning.every((value) => value.unlock),
      "Every recipe-shop offer belongs to a recipe-learning condition",
    );
    for (const { unlock } of learning) {
      const recipe = data.recipes.find(
        (recipe) => recipe.id === unlock.recipeId,
      );
      assert(findItem(recipe.outputItemId));
    }
    const derived = await frame.evaluate(() => {
      const app = window.GuidePage.application();
      const current = window.GuidePage.current();
      const facts = app.project(current.preferences, current.conditions).data;
      return app
        .project(window.CookingState.defaults(facts), current.conditions)
        .rows.map((row) => ({
          itemId: row.item.id,
          variantId: row.variant.id,
          acquisitionIds: row.acquisitionIds,
          acquisition: row.acquisition,
        }));
    });
    assert(derived.length);
    const acquisitionFacts = new Map(
      data.acquisition.map((source) => [source.id, source]),
    );
    for (const row of derived) {
      assert(
        row.acquisitionIds.every(
          (id) => acquisitionFacts.get(id).kind !== "recipe-shop",
        ),
        "Actual derived finished-food acquisitions exclude recipe-learning offers",
      );
      assert.equal(
        row.acquisition,
        row.acquisitionIds
          .map((id) => acquisitionFacts.get(id).label)
          .join("；"),
        "The actual finished-food column consumes only its derived native acquisition IDs",
      );
    }
    const learned = learning.find(
      ({ source }) =>
        source.itemId === "(O)904" &&
        source.shopId === "IslandTrade" &&
        source.offerId === "(O)904 (Recipe)",
    );
    assert(
      learned,
      "Both profiles contain the native Banana Pudding recipe offer",
    );
    const recipe = data.recipes.find(
      (recipe) => recipe.id === learned.unlock.recipeId,
    );
    const learnedResult = await show(
      page,
      frame,
      { id: recipe.outputItemId },
      i,
    );
    const learningSections = learnedResult.sections.filter(
      (value) => value.id === "cooking:cooking-recipe:" + recipe.id,
    );
    assert.equal(learningSections.length, 1);
    assert(
      learningSections[0].paragraphs.some(
        (text) =>
          Cell.cellText(text).includes("配方费用：") &&
          Cell.cellText(text).includes(learned.source.label),
      ),
    );
    assert(
      !(learnedResult.acquisitions || []).some((row) =>
        identity(row, learned.source),
      ),
      "A recipe purchase is not an acquisition of finished food",
    );
    await closeItem(page, i);
    proof.recipeLearning = {
      offers: learning.length,
      actualDerivedRows: derived.length,
      itemId: recipe.outputItemId,
      recipeId: recipe.id,
    };

    const defaultEgg = data.acquisition.filter(
      (source) =>
        source.itemId === "(O)306" &&
        source.kind === "machine" &&
        source.condition.ruleId === "Default_Egg",
    );
    assert(defaultEgg.length);
    const eggInputs = [
      ...new Set(
        defaultEgg.flatMap((source) =>
          source.condition.machineCases.map((value) => value.inputItemId),
        ),
      ),
    ].sort();
    const expectedEggs = [
      "(O)176",
      "(O)180",
      ...(i.profile === "modded" ? ["(O)Cornucopia_EgglessEgg"] : []),
    ].sort();
    assert.deepEqual(
      eggInputs,
      expectedEggs,
      "Native first-match machine cases determine the default egg rule",
    );
    const mayo = await show(
      page,
      frame,
      { id: "(O)306", quality: 0, preserve: null },
      i,
    );
    const defaultSections = mayo.sections.filter((value) =>
      defaultEgg.some(
        (source) => value.id === "cooking:cooking-acquisition:" + source.id,
      ),
    );
    const shownEggs = new Set(
      defaultSections
        .flatMap((value) => Cell.resultLinks({ sections: [value] }))
        .filter((link) => link.kind === "item")
        .map((link) => link.id),
    );
    assert(defaultSections.length);
    for (const id of expectedEggs) {
      assert(shownEggs.has(id), "Actual default-egg candidates include " + id);
    }
    for (const id of ["107", "174", "182", "305", "442", "289", "928"]) {
      assert(
        !shownEggs.has("(O)" + id),
        "Dedicated egg rules cannot fall through to Default_Egg: " + id,
      );
    }
    await closeItem(page, i);
    proof.defaultEgg = {
      inputItemIds: eggInputs,
      displayedSections: defaultSections.length,
    };

    proof.quotes = [];
    for (const [id, amount] of [
      ["(O)368", 100],
      ["(O)369", 150],
    ]) {
      const source = combatRecord(combat, id).acquisitions.find(
        (source) => source.kind === "shop" && source.shopId === "SeedShop",
      );
      assert(source);
      assert.equal(source.purchase.quotedPrice, amount);
      const value = ready(await query(page, { id }), id);
      const offer = publicShop(value, source);
      assert(
        new RegExp("^" + amount + "\\s*g(?:$|[；\n])").test(
          Cell.cellText(offer.cost),
        ),
        "The actual shop quote is shown, not the native object base price",
      );
      proof.quotes.push({
        id,
        shopId: source.shopId,
        offerId: source.offerId,
        quotedPrice: amount,
        cost: Cell.cellText(offer.cost),
      });
    }
    const pendant = await show(page, frame, { id: "(O)808" }, i);
    const pendantSource = combatRecord(combat, "(O)808").acquisitions.find(
      (source) => source.kind === "shop" && source.shopId === "DesertTrade",
    );
    const pendantRow = publicShop(pendant, pendantSource);
    const conditionText = Cell.cellText(pendantRow.condition);
    assert.match(conditionText, /与科罗布斯的友谊达到10心/);
    assert.match(conditionText, /农舍至少升级至第1阶段/);
    assert.match(conditionText, /未与任何人物处于订婚或结婚状态/);
    assert.match(conditionText, /不满足「持有虚空幽灵吊坠」时可用/);
    assert.doesNotMatch(conditionText, /普通相识|尚未核实/);
    cleanText(pendant);
    await closeItem(page, i);
    proof.pendant = {
      itemId: "(O)808",
      conditionText,
    };
    const actors = ["Host", ...(i.profile === "modded" ? ["Any"] : [])];
    proof.playerScope = [];
    for (const actor of actors) {
      const candidates = [
        ...combat.equipment.map((record) => ({ id: record.itemId, record })),
        ...combat.items.map((record) => ({ id: record.id, record })),
      ];
      const sample = candidates
        .flatMap(({ id, record }) =>
          (record.acquisitions || [])
            .filter(
              (source) =>
                source.kind === "shop" &&
                new RegExp("PLAYER_[A-Z_]+ " + actor + "(?: |$)").test(
                  source.conditionText || "",
                ),
            )
            .map((source) => ({ id, source })),
        )
        .find((value) =>
          value.source.player.conditionText.includes(
            actor === "Host" ? "主机玩家" : "至少一位玩家（含离线玩家）",
          ),
        );
      assert(sample, "Captured " + actor + " shop condition exists");
      const value = ready(await query(page, { id: sample.id }), sample.id);
      const row = publicShop(value, sample.source);
      assert(
        Cell.cellText(row.condition).includes(
          actor === "Host" ? "主机玩家" : "至少一位玩家（含离线玩家）",
        ),
      );
      cleanText(value);
      proof.playerScope.push({
        id: sample.id,
        actor,
        conditionText: Cell.cellText(row.condition),
      });
    }
    const reward = combat.slayerRewards.find(
      (reward) => reward.id === "Data.MonsterSlayerQuests:FlameSpirits",
    );
    assert(reward);
    proof.marlon = [];
    for (const id of reward.monsterIds) {
      const value = ready(
        await query(page, { kind: "combat-monster", id }),
        id,
      );
      const text = visibleText(value);
      assert(text.includes("解锁马龙的电话物品找回服务（全体玩家）"));
      assert(!text.includes("解锁吉尔电话") && !text.includes("Gil_Telephone"));
      proof.marlon.push(id);
    }

    if (i.profile === "modded") {
      proof.countedOutputs = [];
      for (const [id, inputId, count] of [
        ["(O)Cornucopia_Kimchi", "(O)Cornucopia_Daikon", 3],
        ["(O)Cornucopia_Sauerkraut", "(O)266", 2],
      ]) {
        const sources = (data.ingredientSources[id] || []).filter(
          (source) =>
            source.kind === "machine" &&
            source.production?.inputItemId === inputId &&
            source.production.status !== "unresolved" &&
            source.production.minCount !== null &&
            source.production.maxCount !== null,
        );
        assert(sources.length, "Native known output counts " + id);
        const source = sources[0];
        const p = source.production;
        assert.equal(p.minCount, count);
        assert.equal(p.maxCount, count);
        const reference = {
          id,
          quality: Number(p.outputQualityId),
          preserve: p.outputPreserve,
        };
        const value = await show(page, frame, reference, i);
        assert.equal(source.machineId, "(BC)15");
        assert.equal(p.outputCount, count);
        const rows = value.acquisitions.filter(
          (row) =>
            row.kind === "machine" &&
            (row.reference?.kind ?? "item") === "item" &&
            row.reference?.id === source.machineId &&
            Cell.cellLinks(row.condition).some(
              (link) => link.kind === "item" && link.id === inputId,
            ),
        );
        assert(
          rows.length,
          "The preserves jar links the native input for " + id,
        );
        for (const row of rows) {
          assert.equal(
            Cell.cellText(row.quantity),
            p.outputName + "（普通）× " + count,
            "The machine output quantity is shown: " + id,
          );
        }
        await closeItem(page, i);
        proof.countedOutputs.push({
          reference,
          inputItemId: inputId,
          minCount: p.minCount,
          maxCount: p.maxCount,
        });
      }
      const preserve = "(O)Cornucopia_PineNuts";
      const id = "(O)Cornucopia_NutCheese";
      const milkSources = (data.ingredientSources[id] || []).filter(
        (source) =>
          source.kind === "machine" &&
          source.production?.inputItemId === "(O)Cornucopia_NutMilk" &&
          source.production.outputPreserve === preserve,
      );
      assert(milkSources.length);
      assert(
        milkSources.every(
          (source) => source.production.inputPreserve === preserve,
        ),
        "A flavored nut-milk input retains its actual native flavor",
      );
      const nut = await show(page, frame, { id, quality: 0, preserve }, i);
      assert(
        nut.variants.some(
          (variant) => variant.quality === 0 && variant.preserve === preserve,
        ),
      );
      assert(
        nut.acquisitions.some(
          (row) =>
            row.kind === "machine" &&
            Cell.cellLinks(row.condition).some(
              (link) =>
                link.kind === "item" &&
                link.id === "(O)Cornucopia_NutMilk" &&
                link.reference.preserve === preserve,
            ),
        ),
      );
      await refinementShot?.(page, i, "nut-cheese-native-flavor", "pc");
      await closeItem(page, i);
      proof.nutCheese = {
        id,
        preserve,
        inputItemId: "(O)Cornucopia_NutMilk",
        inputPreserve: preserve,
      };
      const glove = await show(
        page,
        frame,
        { id: "(O)Rafseazz.RSVCP_Glove_of_the_Assassin" },
        i,
      );
      cleanText(glove);
      assert(visibleText(glove).includes("最低为2"));
      assert(visibleText(glove).includes("画面左侧或上侧之外不触发"));
      await closeItem(page, i);
      proof.namedShops = [];
      for (const [id, shopId] of [
        ["(O)199", "FlashShifter.StardewValleyExpandedCP_ChloeVendor3"],
        ["(O)107", "FlashShifter.StardewValleyExpandedCP_RedJunimoVendor"],
        ["(O)158", "FlashShifter.StardewValleyExpandedCP_BlueJunimoVendor"],
      ]) {
        const source =
          data.acquisition.find(
            (source) =>
              source.itemId === id &&
              source.kind === "shop" &&
              source.shopId === shopId,
          ) ||
          (data.ingredientSources[id] || []).find(
            (source) => source.kind === "shop" && source.shopId === shopId,
          );
        assert(source, "Known native shop example " + shopId);
        const value = ready(await query(page, { id }), id);
        const row = publicShop(value, source);
        const declaredName = source.shopLabel || source.label;
        assert(
          row.label.startsWith(declaredName),
          "The public row preserves the evidenced native shop context",
        );
        assert(
          !row.label.includes("交易地点待补充") && !row.label.includes(shopId),
        );
        assert(/[\u4e00-\u9fff]/.test(row.label));
        cleanText(value);
        proof.namedShops.push({ id, shopId, label: row.label });
      }
    }
    return proof;
  }

  async function foodCoverage(page, i) {
    const frame = await route(page, "#/cooking/catalogue");
    const data = truth[i.profile].cooking;
    const objects = nativeObjects(i.profile);
    const mainIds = new Set(data.items.map((item) => item.id));
    const details = new Map(data.detailItems.map((item) => [item.id, item]));
    assert.equal(mainIds.size, i.profile === "vanilla" ? 110 : 893);
    assert(
      [...details.keys()].every((id) => !mainIds.has(id)),
      "Detail-only food does not expand the main catalogue",
    );
    const edible = data.ingredientItems.filter(
      (item) =>
        item.id.startsWith("(O)") &&
        objects[item.id.slice(3)]?.Edibility > -300,
    );
    assert(edible.length);
    for (const item of edible) {
      assert(
        mainIds.has(item.id) || details.has(item.id),
        "Every current native edible ingredient has food facts: " + item.id,
      );
    }
    // Batch only calls the actual public service; no provider or source overlay is installed.
    const coverage = await page.evaluate(
      async (ids) => {
        const rows = [];
        for (const id of ids) {
          const result = await window.GuideItemDetailService.query({ id });
          const food = result.sections?.find(
            (section) => section.id === "cooking:cooking-consumption",
          );
          rows.push({
            id,
            status: result.status,
            food: !!food,
            qualities: food?.rows.values.map((row) => row[0]) || [],
          });
        }
        return rows;
      },
      edible.map((item) => item.id),
    );
    assert(
      coverage.every((row) => row.status === "ready" && row.food),
      "Every current edible ingredient has an actual public consumption section",
    );
    const five = [
      "(O)306",
      ...(i.profile === "modded"
        ? [
            "(O)DN.SnS_ancientappleberrygingerbeer",
            "(O)DN.SnS_ancienthuckleberrygingerbeer",
            "(O)DN.SnS_blueberrygingerbeer",
            "(O)DN.SnS_peachgingerbeer",
          ]
        : []),
    ];
    const tested = [];
    for (const id of five) {
      const result = await show(
        page,
        frame,
        { id, quality: 1, preserve: null },
        i,
      );
      const food = section(result, "cooking-consumption");
      assert(food);
      assert.deepEqual(
        food.rows.values.map((row) => row[0]),
        qualityLabels,
      );
      assert.deepEqual(
        [
          ...new Set(
            result.variants
              .filter((variant) => variant.preserve === null)
              .map((variant) => variant.quality),
          ),
        ].sort((a, b) => a - b),
        qualities,
      );
      await closeItem(page, i);
      tested.push(id);
    }
    const projection = await frame.evaluate(() => {
      const current = window.GuidePage.current();
      return window.GuidePage.application()
        .project(current.preferences, current.conditions)
        .rows.map((row) => row.item.id);
    });
    assert(
      projection.every((id) => mainIds.has(id)),
      "Actual main-directory results exclude detail-only foods",
    );
    const ambiguous = [...data.items, ...data.detailItems].find(
      (item) =>
        item.priceSource !== "fish" &&
        item.variants.some((variant) => variant.priceCases?.length),
    );
    let ambiguity = {
      applicable: false,
      reason: "No non-fish native priceCases are declared in this profile",
    };
    if (ambiguous) {
      const v = ambiguous.variants.find(
        (variant) => variant.priceCases?.length,
      );
      const unknown = await show(
        page,
        frame,
        {
          id: ambiguous.id,
          quality: Number(v.qualityId),
          preserve: v.preservedItemId || null,
        },
        i,
      );
      const food = section(unknown, "cooking-consumption");
      assert(food.paragraphs.some((text) => text.includes("无法确定唯一售价")));
      assert(food.rows.values.some((row) => row[3] === null));
      assert(
        (
          await itemDialog(page)
            .locator('[data-item-section="' + food.id + '"]')
            .textContent()
        ).includes("待补充"),
      );
      await closeItem(page, i);
      ambiguity = { applicable: true, itemId: ambiguous.id };
    }
    const selection = await page.evaluate(() =>
      structuredClone(window.GuideConditionRuntime.selection()),
    );
    const fishRows = JSON.parse(
      fs.readFileSync(
        path.join(build, i.profile, "work/fish-prices.json"),
        "utf8",
      ),
    );
    const edibleIds = new Set([...mainIds, ...details.keys()]);
    const fish =
      i.profile === "modded"
        ? fishRows.find(
            (fish) =>
              edibleIds.has("(O)" + fish.id) &&
              JSON.stringify(fish.riveraPrices) !== JSON.stringify(fish.prices),
          )
        : fishRows.find((fish) => fish.id === "698");
    assert(fish, "An authoritative native fish price sample");
    let fishProof;
    try {
      await page.evaluate(() => {
        const runtime = window.GuideConditionRuntime;
        const value = runtime.selection();
        value.professions.fishing = { level5: "6", level10: "8" };
        value.professions.farming = { level5: "1", level10: "4" };
        value.events.rivera = true;
        runtime.update(value);
      });
      await paint(page);
      const expectedRaw = (
        i.profile === "modded" ? fish.riveraPrices : fish.prices
      )[2];
      const expectedSmoked = (
        i.profile === "modded" ? fish.riveraSmoked : fish.smoked
      )[1][2];
      for (const [reference, id, prices] of [
        [
          { id: "(O)" + fish.id, quality: 0, preserve: null },
          "fish-prices",
          expectedRaw,
        ],
        [
          { id: "(O)SmokedFish", quality: 0, preserve: "(O)" + fish.id },
          "smoked-fish-prices",
          expectedSmoked,
        ],
      ]) {
        const result = await show(page, frame, reference, i);
        const priceSection = section(result, id);
        const nutrition = section(result, "cooking-consumption");
        assert(priceSection);
        assert.deepEqual(
          priceSection.rows.values,
          qualityLabels.map((label, index) => [label, prices[index]]),
          "Public fish and smoked prices use the authoritative profession/event table",
        );
        assert(nutrition);
        assert(
          !nutrition.rows.columns.some((label) => label.includes("售价")),
          "The nutrition owner does not quote a second fish price",
        );
        await closeItem(page, i);
      }
      fishProof = {
        fishId: fish.id,
        fishingProfessionId: "8",
        artisan: true,
        rivera: i.profile === "modded",
        raw: expectedRaw,
        smoked: expectedSmoked,
      };
    } finally {
      await page.evaluate(
        (selection) => window.GuideConditionRuntime.update(selection),
        selection,
      );
      await paint(page);
    }
    const restored = await page.evaluate(() =>
      window.GuideConditionRuntime.selection(),
    );
    assert.deepEqual(
      { ...restored, revision: 0 },
      { ...selection, revision: 0 },
      "The real condition selection is restored after price scenarios",
    );
    return {
      mainCatalogueItems: mainIds.size,
      actualMainDirectoryRows: projection.length,
      detailOnlyItems: details.size,
      nativeEdibleIngredients: edible.length,
      publicConsumptionCoverage: coverage.length,
      fourQualityItems: tested,
      ambiguousPrice: ambiguity,
      fishAuthority: fishProof,
    };
  }

  async function typedSourceNavigation(page, i) {
    const frame = await route(page, "#/cooking/catalogue");
    const snapshot = await frame.evaluate(() =>
      structuredClone(window.GuidePage.current().preferences),
    );
    const hash = page.url();
    const proof = [];
    async function follow(link) {
      const button = itemDialog(page)
        .locator(
          attr("data-item-link-kind", link.kind) +
            attr("data-item-link-id", link.id),
        )
        .first();
      assert.equal(await button.count(), 1);
      await button.scrollIntoViewIfNeeded();
      const reference =
        link.reference ||
        (link.kind === "item"
          ? { id: link.id }
          : { kind: link.kind, id: link.id });
      const resolved = await query(page, reference);
      await press(button, i);
      await waitItem(page, resolved.reference.id);
      const result = ready(resolved, resolved.reference.id);
      await renderedItem(page, result);
      return result;
    }
    async function back(id) {
      await press(itemDialog(page).locator("[data-item-detail-back]"), i);
      await waitItem(page, id);
      await paint(page);
    }
    const dye = await show(page, frame, { id: "(TR)MagicHairDye" }, i);
    const trade = allLinks(dye).find(
      (link) => link.kind === "item" && link.id === "(O)CalicoEgg",
    );
    assert(trade, "Native barter material is actionable");
    const material = await follow(trade);
    assert.equal(material.item.id, "(O)CalicoEgg");
    await back(dye.item.id);
    await closeItem(page, i);
    proof.push({
      from: dye.item.id,
      kind: "item",
      to: trade.id,
      returned: true,
    });
    const truffle = await show(page, frame, { id: "(O)430" }, i);
    const animal = truffle.acquisitions.find(
      (row) =>
        row.kind === "animal" &&
        row.reference?.kind === "animal" &&
        row.reference.id === "Pig",
    );
    assert(animal, "Native animal acquisition references the Pig entity");
    const animalLink = { kind: "animal", id: animal.reference.id };
    const pig = await follow(animalLink);
    assert.equal(
      await itemDialog(page).getAttribute("data-entity-kind"),
      "animal",
    );
    assert(
      visibleText(pig).includes("室外") &&
        visibleText(pig).includes("冬") &&
        visibleText(pig).includes("雨"),
    );
    const product = allLinks(pig).find(
      (link) => link.kind === "item" && link.id === "(O)430",
    );
    assert(product);
    await follow(product);
    await back(pig.item.id);
    await back(truffle.item.id);
    await closeItem(page, i);
    proof.push({
      from: truffle.item.id,
      kind: "animal",
      to: pig.item.id,
      productId: product.id,
      returned: true,
    });
    const mayo = await show(
      page,
      frame,
      { id: "(O)306", quality: 0, preserve: null },
      i,
    );
    const machine = allLinks(mayo).find(
      (link) =>
        link.kind === "processing-device" ||
        (link.kind === "item" && link.id.startsWith("(BC)")),
    );
    assert(machine, "Native machine acquisition has a typed device link");
    const device = await follow(machine);
    assert.equal(
      await itemDialog(page).getAttribute("data-entity-kind"),
      "processing-device",
    );
    const ingredient = allLinks(device).find((link) => link.kind === "item");
    assert(
      ingredient,
      "Known device construction/recipe materials are actionable",
    );
    await follow(ingredient);
    await back(device.item.id);
    await back(mayo.item.id);
    await refinementShot?.(page, i, "typed-source-navigation", "pc");
    await closeItem(page, i);
    proof.push({
      from: mayo.item.id,
      kind: "processing-device",
      to: device.item.id,
      materialId: ingredient.id,
      returned: true,
    });
    assert.equal(page.url(), hash, "Related details never change the route");
    assert.deepEqual(
      await frame.evaluate(() => window.GuidePage.current().preferences),
      snapshot,
      "Typed source navigation does not change current legal preferences",
    );
    return { routes: proof, hashUnchanged: true, preferencesUnchanged: true };
  }
  return [
    ["query-semantics", querySemantics],
    ["food-coverage", foodCoverage],
    ["typed-source-navigation", typedSourceNavigation],
  ];
};
