// Focused same-candidate regression using native source identities.
"use strict";
const {
  readNativeAsset,
  readSourceEntry,
} = require("./public-native-assets.cjs");
const Cell = require("./item-detail-cell-oracle.cjs");
module.exports = function coverageRepairCases(context) {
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
  } = context;
  const holder = "(O)selph.ExtraMachineConfig.Holder";
  const treasure = "FlashShifter.StardewValleyExpandedCP_Statue_Of_Treasure";
  const disputed = [
    "Cornucopia_EgglessEgg",
    "Cornucopia_Kimchi",
    "Cornucopia_PickleSpears",
    "Cornucopia_PickledEggs",
    "Cornucopia_PickledFish",
    "Cornucopia_Sauerkraut",
    "Cornucopia_StinkyTofu",
    "Cornucopia_Umeboshi",
  ].map((id) => "(O)" + id);
  const ready = (result, id) => {
    assert.equal(result.status, "ready", id);
    assert.equal(result.item.id, id);
    return result;
  };
  const links = Cell.resultLinks;
  const text = Cell.resultText;
  const section = (result, id) =>
    result.sections.find((row) => row.id === "processing:" + id);
  const cache = new Map();
  let ownershipOracle = null;
  function nativeOwnership() {
    if (ownershipOracle) {
      return ownershipOracle;
    }
    const root = path.resolve(__dirname, "../../data_sources");
    const manifest = JSON.parse(
      fs.readFileSync(path.join(root, "catalogues/cooking.json"), "utf8"),
    );
    const origin = manifest.contentOwnershipSource;
    assert.deepEqual(
      {
        packageId: origin.packageId,
        path: origin.path,
        selector: origin.selector,
      },
      { packageId: "assets", path: "manifest.json", selector: "itemPacks" },
    );
    const native = JSON.parse(
      fs.readFileSync(
        path.resolve(root, origin.packageId, origin.path),
        "utf8",
      ),
    ).itemPacks;
    const objectsEntry = manifest.entries.find(
      (row) => row.origin === "content" && row.id === "Data/Objects",
    );
    assert(objectsEntry);
    const objects = readSourceEntry(objectsEntry);
    const candidates = Object.entries(native).filter(
      ([id, pack]) => ["AM", "MF"].includes(pack) && Object.hasOwn(objects, id),
    );
    assert.equal(candidates.length, 182);
    const expected = candidates
      .filter(([id]) => id !== "Cornucopia_SeaSaltRock")
      .map(([id, contentPack]) => ({ id: "(O)" + id, contentPack }));
    assert.equal(expected.filter((row) => row.contentPack === "AM").length, 81);
    assert.equal(
      expected.filter((row) => row.contentPack === "MF").length,
      100,
    );
    assert.equal(expected.length, 181);
    // The CR Early patch is a fallback definition. It does not supersede the
    // declared current native ownership for these four effective AM objects.
    for (const id of [
      "Cornucopia_Salt",
      "Cornucopia_WheatNoodles",
      "Cornucopia_CornFlour",
      "Cornucopia_SeaSalt",
    ]) {
      assert(
        expected.some(
          (row) => row.id === "(O)" + id && row.contentPack === "AM",
        ),
      );
    }
    ownershipOracle = {
      expected,
      unchanged: [{ id: "(O)Cornucopia_SeaSaltRock", contentPack: "AM" }],
      evidence: {
        declaration: "assets/manifest.json#itemPacks",
        currentObjects: objectsEntry.assetRef,
      },
    };
    return ownershipOracle;
  }
  function devices(profile) {
    if (!cache.has(profile)) {
      const bundle = JSON.parse(
        fs.readFileSync(
          path.join(build, profile, "work/profile-bundle.json"),
          "utf8",
        ),
      );
      const node =
        bundle.assemblies.processing.inputs["data:processing-equipment-data"];
      assert.equal(node.kind, "data");
      const facts = JSON.parse(node.text);
      assert.deepEqual(Object.keys(facts).sort(), ["devices", "profile"]);
      cache.set(profile, facts.devices);
    }
    return cache.get(profile);
  }
  function shops(profile) {
    return readNativeAsset("Data/Shops", { content: profile !== "vanilla" });
  }
  async function choosePacks(page, i, selected) {
    const picker = page.locator("#app-mod-picker");
    if (!(await picker.evaluate((node) => node.open))) {
      await press(picker.locator(":scope>summary"), i);
    }
    await press(page.locator("#app-mod-none"), i);
    for (const id of selected) {
      await page.locator(attr("data-content-pack", id)).check();
    }
    await press(page.locator("#app-mod-apply"), i);
    await paint(page);
  }
  async function show(page, frame, ref, i) {
    const result = ready(await query(page, ref), ref.id);
    await openClient(page, frame, ref);
    await renderedItem(page, result);
    return result;
  }
  async function ownershipAndInternal(page, i) {
    const data = truth[i.profile];
    const frame = await route(page, "#/cooking/catalogue");
    assert(
      ![
        ...data.cooking.ingredientItems,
        ...data.cooking.items,
        ...data.cooking.detailItems,
      ].some((row) => row.id === holder),
    );
    const internal = data.cooking.internalItems.find(
      (row) => row.id === holder,
    );
    if (i.profile === "modded") {
      assert(internal);
      assert.equal(internal.contentPack, "EMC");
      assert.equal(internal.kind, "technical-placeholder");
      assert(internal.sourceRefs.length);
    } else {
      assert.equal(internal, undefined);
    }
    assert.equal((await query(page, { id: holder })).status, "unavailable");
    await frame.evaluate((id) => GuideItemDetails.open({ id }), holder);
    await itemDialog(page).waitFor({ state: "visible" });
    await page.waitForFunction(
      (id) =>
        document.getElementById("item-detail-dialog")?.dataset.itemId === id &&
        document.getElementById("item-detail-title")?.textContent ===
          "资料待补充",
      holder,
    );
    assert.equal(
      await itemDialog(page).locator("[data-item-section]").count(),
      0,
    );
    await closeItem(page, i);
    if (i.profile === "vanilla") {
      for (const id of disputed) {
        assert.equal((await query(page, { id })).status, "unavailable");
      }
      return {
        holderPlayerQuery: "unavailable",
        modItemsAbsent: disputed,
        sourceFiltering: "not applicable in vanilla",
      };
    }
    const originals = [];
    for (const id of disputed) {
      assert.equal(
        data.cooking.ingredientItems.find((row) => row.id === id)?.contentPack,
        "AM",
      );
      assert.equal(data.combat.items.find((row) => row.id === id)?.pack, "AM");
      const result = ready(await query(page, { id }), id);
      assert.equal(result.item.contentPack, "AM");
      originals.push(result);
    }
    const sample = originals[1];
    const oracle = nativeOwnership();
    const directory = new Map(
      data.cooking.ingredientItems.map((row) => [row.id, row]),
    );
    for (const expected of [...oracle.expected, ...oracle.unchanged]) {
      assert.equal(
        directory.get(expected.id)?.contentPack,
        expected.contentPack,
        "Explicit source declaration owns " + expected.id,
      );
    }
    const publicOwners = await page.evaluate(async (expected) => {
      const rows = [];
      for (let offset = 0; offset < expected.length; offset += 8) {
        for (const result of await Promise.all(
          expected
            .slice(offset, offset + 8)
            .map((row) => GuideItemDetailService.query({ id: row.id })),
        )) {
          rows.push({
            id: result.item?.id,
            status: result.status,
            contentPack: result.item?.contentPack,
          });
        }
      }
      return rows;
    }, oracle.expected);
    assert.deepEqual(
      publicOwners,
      oracle.expected.map((row) => ({ ...row, status: "ready" })),
      "All 181 current owner repairs are present in actual public queries",
    );
    const providers = await page.evaluate((id) => {
      const conditions = GuideConditionRuntime.current();
      const rows = [];
      for (const frame of document.querySelectorAll("#app-content iframe")) {
        const api = frame.contentWindow?.GuideItemFacet;
        if (!api?.query) {
          continue;
        }
        const value = api.query({ id }, conditions);
        if (value.status === "ready") {
          rows.push({
            owner: frame.dataset.guideFrameKind,
            contentPack: value.item.contentPack,
          });
        }
      }
      return rows;
    }, sample.item.id);
    assert(
      providers.some((row) => row.owner === "cooking") &&
        providers.some((row) => row.owner === "combat"),
    );
    assert(providers.every((row) => row.contentPack === "AM"));
    for (const hash of ["#/cooking/catalogue", "#/combat/equipment/melee"]) {
      const origin = await route(page, hash);
      await show(page, origin, { id: sample.item.id }, i);
      assert.deepEqual(await query(page, { id: sample.item.id }), sample);
      await closeItem(page, i);
    }
    const mfId = oracle.expected.find((row) => row.contentPack === "MF").id;
    const mf = ready(await query(page, { id: mfId }), mfId);
    assert.equal(mf.item.contentPack, "MF");
    for (const hash of ["#/cooking/catalogue", "#/fish/prices"]) {
      const origin = await route(page, hash);
      await show(page, origin, { id: mfId }, i);
      assert.deepEqual(await query(page, { id: mfId }), mf);
      await closeItem(page, i);
    }
    const selected = await page
      .locator("[data-content-pack]")
      .evaluateAll((nodes) =>
        nodes
          .filter((node) => node.checked)
          .map((node) => node.dataset.contentPack),
      );
    assert(selected.includes("AM") && selected.includes("MC"));
    try {
      await choosePacks(
        page,
        i,
        selected.filter((id) => id !== "AM"),
      );
      await route(page, "#/cooking/catalogue");
      for (const id of disputed) {
        assert.equal(
          (await query(page, { id })).status,
          "unavailable",
          "AM cannot leak through MC",
        );
      }
      const mc = data.cooking.ingredientItems.find(
        (row) => row.contentPack === "MC",
      );
      assert(mc);
      assert.equal((await query(page, { id: mc.id })).status, "ready");
    } finally {
      await choosePacks(page, i, selected);
      await route(page, "#/cooking/catalogue");
    }
    for (let n = 0; n < disputed.length; n++) {
      assert.deepEqual(await query(page, { id: disputed[n] }), originals[n]);
    }
    try {
      await choosePacks(
        page,
        i,
        selected.filter((id) => id !== "MF"),
      );
      await route(page, "#/cooking/catalogue");
      assert.equal((await query(page, { id: mfId })).status, "unavailable");
      assert.equal(
        (await query(page, { id: sample.item.id })).item.contentPack,
        "AM",
      );
    } finally {
      await choosePacks(page, i, selected);
      await route(page, "#/cooking/catalogue");
    }
    assert.deepEqual(await query(page, { id: mfId }), mf);
    return {
      owners: publicOwners,
      independentSource: oracle.evidence,
      unchangedExceptions: oracle.unchanged,
      providers,
      mfSample: mfId,
      internal: {
        id: holder,
        contentPack: "EMC",
        kind: "technical-placeholder",
        playerQuery: "unavailable",
      },
      disabledPacks: ["AM", "MF"],
      retainedPack: "MC",
      restored: true,
    };
  }
  async function deviceAcquisitionContract(page, i) {
    const frame = await route(page, "#/processing/devices");
    const facts = devices(i.profile);
    const nativeShops = shops(i.profile);
    const checked = [];
    const currencies = [];
    for (const id of [
      "117",
      "127",
      "128",
      "160",
      "246",
      "280",
      ...(i.profile === "modded" ? [treasure] : []),
    ]) {
      const native = facts.find((row) => row.id === id);
      assert(native);
      assert.equal(native.craftingStatus, "not-craftable");
      assert.equal(native.recipes.length, 0);
      assert.equal(native.acquisition.coverage, "known");
      assert(native.acquisition.channels.length);
      assert.equal(Object.hasOwn(native, "recipeStatus"), false);
      const result = await show(
        page,
        frame,
        { kind: "processing-device", id },
        i,
      );
      assert.equal(result.item.contentPack, native.contentPack);
      assert(
        section(result, "device-information").facts.some(
          (fact) =>
            fact.label === "制作方式" && fact.value === "无普通制作配方",
        ),
      );
      assert.equal(
        section(result, "device-acquisition"),
        undefined,
        "Known channels replace the generic acquisition notice",
      );
      assert(
        !/获取方式待补充|制作配方与获取方式待补充|制作配方待补充/.test(
          text(result),
        ),
        "Known acquisition is not the retired placeholder",
      );
      for (const channel of native.acquisition.channels) {
        const offer =
          channel.shopId &&
          native.offers.find(
            (row) =>
              row.shopId === channel.shopId && row.id === channel.offerId,
          );
        assert.equal(
          result.sections.filter(
            (row) => row.id === "processing:device-channel:" + channel.id,
          ).length,
          offer ? 0 : 1,
          "A native channel is shown once, using its existing offer when present",
        );
        if (offer) {
          const offerId = JSON.stringify([offer.shopId, offer.id]);
          assert.equal(
            result.sections.filter(
              (row) => row.id === "processing:device-offer:" + offerId,
            ).length,
            1,
          );
        }
      }
      const required = {
        117: ["event:502261:joja", "replacement:LostItems:SodaMachine"],
        127: ["interaction:ClubSeller:127"],
        128: ["location-fixture:FarmCave:128"],
        160: ["interaction:GrandpaShrine:160"],
        246: [
          "quest-mail:Evelyn:georgeGifts:246",
          "replacement:LostItems:CoffeeMaker",
        ],
        280: [
          "interaction:QiCat:280",
          "replacement:LostItems:StatueOfTruePerfection",
        ],
      }[id];
      for (const channelId of required || []) {
        assert(
          native.acquisition.channels.some((row) => row.id === channelId),
          "The identified native acquisition path is retained: " + channelId,
        );
      }
      if (id === "127") {
        assert.deepEqual(
          native.acquisition.channels.find(
            (row) => row.id === "interaction:ClubSeller:127",
          ).cost,
          { currencyId: 0, amount: 1000000, itemId: null, itemLabel: null },
        );
      }
      if (id === "128") {
        assert.equal(
          native.acquisition.channels.find(
            (row) => row.id === "location-fixture:FarmCave:128",
          ).movable,
          false,
        );
      }
      if (id === "160") {
        assert(
          !native.acquisition.channels.some(
            (row) => row.kind === "replacement",
          ),
          "Perfect Statue is not invented in the native LostItems pool",
        );
      }
      if (id === "280") {
        const first = native.acquisition.channels.find(
          (row) => row.id === "interaction:QiCat:280",
        );
        assert.deepEqual(first.conditions, [
          "host-mail-received:Farm_Eternal",
          "host-mail-not-received:GotPerfectionStatue",
        ]);
        const firstView = section(result, "device-channel:" + first.id);
        assert(
          firstView.paragraphs.some(
            (value) =>
              Cell.cellText(value).includes("主机") &&
              Cell.cellText(value).includes("全农场一次领取"),
          ),
          "The first reward has a shared host-owned claim; replacement remains separate",
        );
      }
      for (const replacement of native.acquisition.channels.filter(
        (row) => row.kind === "replacement",
      )) {
        assert.deepEqual(replacement.cost, {
          currencyId: 0,
          amount: 10000,
          itemId: null,
          itemLabel: null,
        });
      }
      assert.equal(
        await itemDialog(page).getAttribute("data-entity-kind"),
        "processing-device",
      );
      await closeItem(page, i);
      checked.push({
        id,
        craftingStatus: native.craftingStatus,
        acquisitionCoverage: native.acquisition.coverage,
        channels: native.acquisition.channels.map((row) => ({
          id: row.id,
          kind: row.kind,
        })),
      });
    }
    for (const sample of [
      {
        id: "264",
        shopId: "QiGemShop",
        currencyId: 4,
        amount: 20,
        label: "齐钻",
        recipe: true,
      },
      {
        id: "265",
        shopId: "QiGemShop",
        currencyId: 4,
        amount: 20,
        label: "齐钻",
        recipe: false,
      },
      ...(i.profile === "modded"
        ? [
            {
              id: treasure,
              shopId: "Casino",
              currencyId: 2,
              amount: 12000,
              label: "齐币",
              recipe: false,
            },
          ]
        : []),
    ]) {
      const shop = nativeShops[sample.shopId];
      const native = shop.Items.find(
        (row) =>
          row.ItemId ===
          (sample.id === treasure ? sample.id : "(BC)" + sample.id),
      );
      assert(native);
      assert.equal(native.IsRecipe, sample.recipe);
      assert.equal(shop.Currency, sample.currencyId);
      assert.equal(
        native.TradeItemId ? native.TradeItemAmount : native.Price,
        sample.amount,
      );
      const offer = facts
        .find((row) => row.id === sample.id)
        .offers.find(
          (row) => row.shopId === sample.shopId && row.id === native.Id,
        );
      assert(offer);
      assert.deepEqual(offer.cost, {
        currencyId: sample.currencyId,
        amount: sample.amount,
        itemId: native.TradeItemId,
        itemLabel: native.TradeItemId ? sample.label : null,
      });
      const result = await show(
        page,
        frame,
        { kind: "processing-device", id: sample.id },
        i,
      );
      const view = section(
        result,
        "device-offer:" + JSON.stringify([sample.shopId, native.Id]),
      );
      assert(view);
      assert.equal(view.title, sample.recipe ? "购买配方" : "购买设备成品");
      const cost = Cell.cellText(
        view.facts.find((row) => row.label === "费用").value,
      );
      assert.equal(
        cost,
        new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 }).format(
          sample.amount,
        ) +
          (native.TradeItemId ? " × " : "") +
          sample.label,
      );
      assert(!/g|金币/.test(cost));
      if (sample.id === treasure) {
        await refinementShot(page, i, "equipment-costs", i.presentation);
      }
      await closeItem(page, i);
      currencies.push({
        id: sample.id,
        shopId: sample.shopId,
        offerId: native.Id,
        recipe: native.IsRecipe,
        currencyId: shop.Currency,
        amount: sample.amount,
        tradeItemId: native.TradeItemId,
        display: cost,
      });
    }
    return {
      equipment: checked,
      currencySource:
        "public-data:" +
        (i.profile === "vanilla" ? "game" : "content") +
        ":Data/Shops",
      currencies,
    };
  }
  async function deviceMaterialHistory(page, i) {
    const frame = await route(page, "#/cooking/catalogue");
    const preferences = await frame.evaluate(() =>
      structuredClone(GuidePage.current().preferences),
    );
    const url = page.url();
    const ref = { id: "(O)306", quality: 0, preserve: null };
    const original = await show(page, frame, ref, i);
    const machine = links(original).find(
      (row) => row.kind === "item" && row.id === "(BC)24",
    );
    assert(machine);
    const machineButton = itemDialog(page)
      .locator(
        attr("data-item-link-kind", machine.kind) +
          attr("data-item-link-id", machine.id),
      )
      .first();
    await machineButton.scrollIntoViewIfNeeded();
    const parentScroll = await itemDialog(page).evaluate(
      (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
    );
    await press(machineButton, i);
    await waitItem(page, "24");
    const device = ready(await query(page, { id: machine.id }), "24");
    await renderedItem(page, device);
    const native = devices(i.profile).find((row) => row.id === "24");
    const materials = new Set(
      native.recipes.flatMap((row) =>
        row.materials.map((material) => material.itemId),
      ),
    );
    const material = links(device).find(
      (row) => row.kind === "item" && materials.has(row.id),
    );
    assert(material);
    const materialButton = itemDialog(page)
      .locator(
        attr("data-item-link-kind", "item") +
          attr("data-item-link-id", material.id),
      )
      .first();
    await materialButton.scrollIntoViewIfNeeded();
    const deviceScroll = await itemDialog(page).evaluate(
      (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
    );
    await press(materialButton, i);
    await waitItem(page, material.id);
    await renderedItem(
      page,
      await query(page, material.reference || { id: material.id }),
    );
    await press(itemDialog(page).locator("[data-item-detail-back]"), i);
    await waitItem(page, "24");
    assert.equal(
      await itemDialog(page).evaluate(
        (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
      ),
      deviceScroll,
    );
    await focused(page, materialButton);
    await press(itemDialog(page).locator("[data-item-detail-back]"), i);
    await waitItem(page, ref.id);
    assert.equal(
      await itemDialog(page).evaluate(
        (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
      ),
      parentScroll,
    );
    await focused(page, machineButton);
    assert.deepEqual(await query(page, ref), original);
    await closeItem(page, i);
    assert.equal(page.url(), url);
    assert.deepEqual(
      await frame.evaluate(() => GuidePage.current().preferences),
      preferences,
    );
    return {
      origin: ref,
      deviceId: machine.id,
      deviceCatalogueId: "24",
      materialId: material.id,
      parentScroll,
      deviceScroll,
      returned: true,
      hashUnchanged: true,
      preferencesUnchanged: true,
      focusRestored: true,
    };
  }
  return [
    ["ownership-and-internal", ownershipAndInternal],
    ["device-acquisition-contract", deviceAcquisitionContract],
    ["device-material-history", deviceMaterialHistory],
  ];
};
