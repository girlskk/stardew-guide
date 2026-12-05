// Same-candidate regressions for the current entity contracts; native facts own expectations.
"use strict";
const Cell = require("./item-detail-cell-oracle.cjs");
module.exports = function entityContractRepairCases(context) {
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
    processingSetup,
    processingPage,
    processingSpecs,
    refinementShot,
  } = context;
  const cache = new Map();
  const cropSpec = processingSpecs.find((spec) => spec.domain === "crops");
  const virtualIds = new Set([
    "Wine",
    "Juice",
    "Jelly",
    "Pickles",
    "DriedMushroom",
  ]);
  function facts(profile) {
    if (!cache.has(profile)) {
      const bundle = JSON.parse(
        fs.readFileSync(
          path.join(build, profile, "work/profile-bundle.json"),
          "utf8",
        ),
      );
      const inputs = bundle.assemblies.processing.inputs;
      const registry = JSON.parse(inputs["data:priority-record-data"].text);
      const index = JSON.parse(inputs["data:priority-route-index"].text);
      const catalogue = JSON.parse(
        inputs["data:processing-catalogue-data"].text,
      );
      assert.deepEqual(
        catalogue.conditionCoverage,
        { status: "complete", unresolved: [] },
        "The current native-source probe proves complete condition interpretation in both profiles",
      );
      cache.set(profile, { registry, index, catalogue });
    }
    return cache.get(profile);
  }
  async function projection(frame) {
    return frame.evaluate(() => {
      const app = ProcessingApplication.create({ input: GuideCropInput });
      const current = GuidePage.current();
      try {
        const result = app.query({
          sectionId: "priority-all",
          preferences: current.preferences,
          conditions: current.conditions,
        });
        return {
          criterion: result.criterion,
          matrixDefinitions: result.matrixDefinitions.map(
            ({ id, kind, unit }) => ({
              id,
              kind,
              unit,
            }),
          ),
          routes: result.routes.map((row) => ({
            id: row.id,
            recommended: row.recommended,
            status: row.data.conditionStatus,
            sale: row.sale,
            gain: row.gain,
            efficiency: row.efficiency,
          })),
          matrixRows: result.matrixRows.map((group) => ({
            key: group.key,
            itemId: group.itemId,
            best: group.best,
            raw: group.raw,
            routes: group.routes.map((row) => ({
              id: row.id,
              status: row.data.conditionStatus,
              recommended: row.recommended,
              sale: row.sale,
              gain: row.gain,
              efficiency: row.efficiency,
            })),
          })),
          conditionNote: result.conditionNote,
          unresolved: result.unresolved,
        };
      } finally {
        app.dispose();
      }
    });
  }
  async function filters(frame, change) {
    await change();

    await paint(frame);
  }
  async function rowFor(frame, table, record, i) {
    const result = await projection(frame);
    const index = result.routes.findIndex((row) => row.id === record.id);
    assert(
      index >= 0,
      "The current all-routes API retains the exact native route",
    );
    await processingPage(frame, table, Math.floor(index / 40) + 1, i);
    const row = table.locator(
      "tbody tr" + attr("data-record-id", record.id) + ":visible",
    );
    await row.waitFor({ state: "visible" });
    return row;
  }
  async function productReference(button, product) {
    const actual = await button.evaluate((node) => ({
      id: "(O)" + node.dataset.productId,
      quality: Number(node.dataset.productQuality),
      preserve: node.dataset.productPreserve
        ? "(O)" + node.dataset.productPreserve
        : null,
    }));
    const expected = {
      id: "(O)" + product.itemId,
      quality: product.quality,
      preserve: product.preserve === null ? null : "(O)" + product.preserve,
    };
    assert.deepEqual(
      actual,
      expected,
      "The real product button retains native item, quality and flavor",
    );
    return expected;
  }
  async function productRoundTrip(page, frame, button, product, i) {
    const reference = await productReference(button, product);
    const expected = await query(page, reference);
    assert.equal(expected.status, "ready");
    assert.deepEqual(expected.reference, reference);
    await press(button, i);
    await waitItem(page, reference.id);
    await renderedItem(page, expected);
    const selected = expected.variants.find(
      (value) => value.id === expected.selectedVariantId,
    );
    assert(
      selected,
      "The real legal product state has an exact selected native variant",
    );
    assert.equal(selected.quality, reference.quality);
    assert.equal(selected.preserve, reference.preserve);
    if (reference.id === "(O)348") {
      await refinementShot(page, i, "contract-native-product", i.presentation);
    }
    await closeItem(page, i);
    await focused(frame, button);
    return { reference, selectedVariantId: expected.selectedVariantId };
  }
  async function nativeProcessingLinks(page, i) {
    const source = facts(i.profile);
    const nativeItems = new Set(
      [
        ...truth[i.profile].cooking.ingredientItems,
        ...truth[i.profile].cooking.items,
        ...truth[i.profile].cooking.detailItems,
      ].map((item) => item.id),
    );
    const allRefs = source.registry.flatMap((record) => [
      record.itemId,
      ...record.products.map((product) => product.itemId),
    ]);
    assert(
      allRefs.every((id) => !virtualIds.has(id) && nativeItems.has("(O)" + id)),
      "Every raw and product identity belongs to the current native object " +
        "collection, without synthetic flavor-type IDs",
    );
    const { frame, host, table } = await processingSetup(page, i, cropSpec, {
      view: "routes",
      all: true,
    });
    const hash = page.url();
    const proof = [];
    for (const id of ["348", "DriedFruit"]) {
      const entry = source.index["priority-all"].find(
        ([ref]) =>
          source.registry[ref].conditionStatus === "unconditional" &&
          source.registry[ref].products.some(
            (product) => product.itemId === id && product.role === "final",
          ),
      );
      assert(
        entry,
        "An explicit native factory output has a real raw-material route: " +
          id,
      );
      const record = source.registry[entry[0]];
      const product = record.products.find(
        (product) => product.itemId === id && product.role === "final",
      );
      await host.locator(".priority-search").fill(entry[1]);
      await paint(frame);
      const row = await rowFor(frame, table, record, i);
      const button = row
        .locator(
          "button.processing-product-link" +
            attr("data-product-id", product.itemId) +
            attr("data-product-role", product.role),
        )
        .first();
      const before = await frame.evaluate(() =>
        structuredClone(GuidePage.current().preferences),
      );
      proof.push({
        routeId: record.id,
        ...(await productRoundTrip(page, frame, button, product, i)),
      });
      assert.deepEqual(
        await frame.evaluate(() => GuidePage.current().preferences),
        before,
      );
    }
    await host.locator(".priority-search").fill("");
    assert.equal(page.url(), hash);
    return {
      registryRecords: source.registry.length,
      nativeItemReferences: allRefs.length,
      virtualItemIds: 0,
      realProductLinks: proof,
    };
  }
  async function conditionalProcessing(page, i) {
    const source = facts(i.profile);
    const { frame, host, table } = await processingSetup(page, i, cropSpec, {
      view: "routes",
      all: true,
    });
    const nativeRuleId = "MadDog.HashtagBearFam_FerskenPeachHoney";
    const candidates = source.index["priority-all"]
      .map(([ref, name]) => ({ record: source.registry[ref], name }))
      .filter(({ record }) =>
        record.requirements.some(
          (requirement) =>
            requirement.machineId === "13" &&
            requirement.ruleId === nativeRuleId &&
            requirement.mailId === "SigMansplainsHoney",
        ),
      );
    const proof = {
      conditionalRecords: source.registry.filter(
        (record) => record.conditionStatus === "conditional",
      ).length,
      unsupportedRecords: source.registry.filter(
        (record) => record.conditionStatus === "unsupported",
      ).length,
      criteria: [],
    };
    if (i.profile === "modded") {
      const machines = JSON.parse(
        fs
          .readFileSync(
            path.join(
              __dirname,
              "../../data_sources/assets/content/Data_Machines.json",
            ),
            "utf8",
          )
          .replace(/^\uFEFF/, ""),
      );
      const native = machines["(BC)13"].OutputRules.find(
        (rule) => rule.Id === nativeRuleId,
      );
      assert(native);
      assert.equal(
        native.Triggers[0].Condition,
        "PLAYER_HAS_MAIL Current SigMansplainsHoney Any",
      );
      assert(
        candidates.length,
        "The real native mail-conditioned peach route is retained",
      );
      const { record, name } =
        candidates.find(({ record }) => record.machineIds.length === 1) ||
        candidates[0];
      const requirement = record.requirements.find(
        (value) =>
          value.ruleId === nativeRuleId &&
          value.mailId === "SigMansplainsHoney",
      );
      assert.equal(record.itemId, "MadDog.HashtagBearFam_FerskenPeach");
      assert.equal(record.conditionStatus, "conditional");
      assert.equal(requirement.query, native.Triggers[0].Condition);
      assert.equal(requirement.expected, true);
      assert.equal(requirement.kind, "player-mail");
      assert.equal(requirement.playerId, "Current");
      assert.equal(requirement.mailState, "Any");
      assert(record.conditionLabel.trim());
      await host.locator(".priority-search").fill(name);
      await paint(frame);
      const row = await rowFor(frame, table, record, i);
      assert.equal(
        await row.locator(".priority-best-badge:visible").count(),
        0,
      );
      const action = row.locator(
        "button" + attr("data-processing-route", record.id),
      );
      await press(action, i);
      const detail = frame.locator("#priority-all-route-detail");
      await detail.waitFor({ state: "visible" });
      assert((await detail.textContent()).includes(record.conditionLabel));
      assert(
        !/PLAYER_HAS_MAIL/.test(await detail.textContent()),
        "The domain renders the explicit translated condition, not raw GSQ",
      );
      await press(detail.locator(":scope>.guide-dialog-close"), i);
      await detail.waitFor({ state: "hidden" });
      await focused(frame, action);
      const product = record.products.find(
        (value) => value.itemId === native.OutputItem[0].ItemId.slice(3),
      );
      assert(
        product,
        "The native conditioned output is not a flavor-type stand-in",
      );
      const link = row
        .locator(
          "button.processing-product-link" +
            attr("data-product-id", product.itemId),
        )
        .first();
      proof.peach = {
        ruleId: nativeRuleId,
        routeId: record.id,
        requirement,
        conditionLabel: record.conditionLabel,
        ...(await productRoundTrip(page, frame, link, product, i)),
      };
      await filters(frame, () =>
        frame.locator(".priority-best-only:visible").check(),
      );
      assert(
        !(await projection(frame)).routes.some(
          (value) => value.id === record.id,
        ),
        "The conditional route is not silently promoted by only-recommended",
      );
      await filters(frame, () =>
        frame.locator(".priority-best-only:visible").uncheck(),
      );
    } else {
      assert.equal(
        candidates.length,
        0,
        "The BF mail rule is absent from the native vanilla profile",
      );
    }
    await host.locator(".priority-search").fill("");
    await press(host.locator('[data-processing-view="compare"]'), i);
    await paint(frame);
    for (const criterion of ["sale", "gain", "efficiency"]) {
      await filters(frame, () =>
        frame.locator(".priority-criterion:visible").selectOption(criterion),
      );
      const result = await projection(frame);
      assert.equal(result.criterion, criterion);
      const conditionalDevices = [
        ...new Set(
          source.registry
            .filter((record) => record.conditionStatus !== "unconditional")
            .map((record) => record.selectionId),
        ),
      ].sort();
      for (const id of conditionalDevices) {
        const definition = result.matrixDefinitions.find(
          (column) => column.id === id,
        );
        assert.equal(definition.kind, "number");
        assert.equal(definition.unit, "criterion");
      }
      let checked = 0;
      for (const group of result.matrixRows) {
        const numeric = (route) =>
          criterion === "sale"
            ? route.sale
            : criterion === "gain"
              ? route.gain
              : route.efficiency;
        const eligible = group.routes.filter(
          (route) =>
            route.status === "unconditional" &&
            route.gain > 0 &&
            numeric(route) !== null,
        );
        const best = Math.max(-Infinity, ...eligible.map(numeric));
        const expectedBest = Math.max(
          criterion === "sale" ? group.raw : 0,
          ...group.routes
            .filter(
              (route) =>
                route.status === "unconditional" &&
                numeric(route) !== null &&
                (criterion === "sale" || route.gain > 0),
            )
            .map(numeric),
        );
        assert.equal(
          group.best,
          expectedBest,
          "Only unconditional routes contribute to the automatic matrix best",
        );
        for (const route of group.routes) {
          const expected =
            route.status === "unconditional" &&
            route.gain > 0 &&
            numeric(route) !== null &&
            Math.abs(numeric(route) - best) < 1e-8;
          assert.equal(route.recommended, expected);
          if (route.status !== "unconditional") {
            assert.equal(route.recommended, false);
          }
          if (route.status === "unsupported") {
            for (const key of ["sale", "gain", "efficiency"]) {
              assert.equal(route[key], null);
            }
          }
          checked++;
        }
      }
      proof.criteria.push({
        criterion,
        matrixRows: result.matrixRows.length,
        routesChecked: checked,
        conditionalRecommended: 0,
        unsupportedNumericValues: 0,
      });
      if (proof.peach) {
        const entry = candidates.find(
          (value) => value.record.id === proof.peach.routeId,
        );
        await host.locator(".priority-search").fill(entry.name);
        await paint(frame);
        const button = frame.locator(
          "#priority-all-matrix button" +
            attr("data-processing-route", proof.peach.routeId),
        );
        await button.waitFor({ state: "visible" });
        assert.equal(
          await button.evaluate((node) => node.classList.contains("is-best")),
          false,
        );
        assert.equal(
          await button
            .locator('[data-processing-condition="conditional"]')
            .textContent(),
          entry.record.conditionLabel,
        );

        if (criterion === "sale") {
          await button.scrollIntoViewIfNeeded();
          await refinementShot(
            page,
            i,
            "contract-conditional-matrix",
            i.presentation,
          );
        }
        await host.locator(".priority-search").fill("");
      }
    }
    await filters(frame, () =>
      frame.locator(".priority-criterion:visible").selectOption("sale"),
    );
    return proof;
  }
  const shopKey = (value) =>
    JSON.stringify([value.kind || "shop", value.shopId, value.offerId]);
  async function shopIdentityAndReturn(page, i) {
    const reference = { id: "(O)176", quality: 0, preserve: null };
    const cooking = truth[i.profile].cooking;
    const combat = truth[i.profile].combat;
    const item = combat.items.find((value) => value.id === reference.id);
    assert(item, "The native egg is in the current combat item collection");
    const nativeSources = (
      cooking.ingredientSources[reference.id] || []
    ).filter(
      (source) =>
        source.kind === "shop" && source.itemVariant?.preserve === null,
    );
    const cookingKeys = new Set(
      nativeSources.filter((source) => source.offerId).map(shopKey),
    );
    const shared = (item.acquisitions || []).filter(
      (source) => source.kind === "shop" && cookingKeys.has(shopKey(source)),
    );
    assert(
      shared.length,
      "Independent current native collections contain a real cross-owner shop mirror",
    );
    const frame = await route(page, "#/cooking/catalogue");
    const hash = page.url();
    const preferences = await frame.evaluate(() =>
      structuredClone(GuidePage.current().preferences),
    );
    const result = await query(page, reference);
    assert.equal(result.status, "ready");
    await openClient(page, frame, reference);
    await renderedItem(page, result);
    for (const section of result.sections) {
      assert(!Object.hasOwn(section, "acquisitionIdentity"));
      assert(!Object.hasOwn(section, "acquisitionIdentities"));
    }
    for (const source of shared) {
      const key = shopKey(source);
      const rows = result.acquisitions.filter((row) =>
        (row.identities || []).some((identity) => shopKey(identity) === key),
      );
      assert.equal(
        rows.length,
        1,
        "The exact item/shop/offer is rendered once",
      );
      assert.equal(
        rows[0].owner,
        "cooking",
        "The current native acquisition record replaces its combat mirror",
      );
    }
    for (const source of nativeSources.filter((source) => source.offerId)) {
      assert(
        result.acquisitions.some((row) =>
          (row.identities || []).some(
            (identity) => shopKey(identity) === shopKey(source),
          ),
        ),
        "Independent native offers remain represented",
      );
    }
    const nativeTrade = nativeSources.find(
      (source) =>
        source.shopId === "DesertFestival_Shane" && source.offerId === "(O)176",
    );
    assert.equal(nativeTrade.tradeItemId, "(O)CalicoEgg");
    assert.equal(nativeTrade.tradeItemCount, 1);
    const row = result.acquisitions.find((value) =>
      (value.identities || []).some(
        (identity) => shopKey(identity) === shopKey(nativeTrade),
      ),
    );
    const links = Cell.cellLinks(row.cost);
    assert.equal(
      links.filter((link) => link.id === nativeTrade.tradeItemId).length,
      1,
    );
    const button = itemDialog(page).locator(
      attr("data-acquisition-id", row.id) +
        " " +
        attr("data-item-link-id", nativeTrade.tradeItemId),
    );
    assert.equal(await button.count(), 1);
    await button.scrollIntoViewIfNeeded();
    const occurrence = await button.getAttribute("data-item-link-location");
    const scroll = await itemDialog(page).evaluate(
      (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
    );
    const target = JSON.parse(
      await button.getAttribute("data-item-link-reference"),
    );
    assert.deepEqual(target, { id: nativeTrade.tradeItemId });
    await press(button, i);
    await waitItem(page, target.id);
    await renderedItem(page, await query(page, target));
    await press(itemDialog(page).locator("[data-item-detail-back]"), i);
    await waitItem(page, reference.id);
    await renderedItem(page, result);
    await focused(
      page,
      itemDialog(page).locator(attr("data-item-link-location", occurrence)),
    );
    assert.equal(
      await itemDialog(page).evaluate(
        (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
      ),
      scroll,
    );
    await refinementShot(
      page,
      i,
      "contract-shop-inline-return",
      i.presentation,
    );
    await closeItem(page, i);
    assert.equal(page.url(), hash);
    assert.deepEqual(
      await frame.evaluate(() => GuidePage.current().preferences),
      preferences,
    );
    return {
      reference,
      sharedNativeOffers: shared.map((source) => ({
        shopId: source.shopId,
        offerId: source.offerId,
      })),
      allNativeCookingOffers: nativeSources.map((source) => ({
        shopId: source.shopId,
        offerId: source.offerId,
      })),
      legacySectionFields: 0,
      trade: { reference: target, count: nativeTrade.tradeItemCount },
      exactOccurrenceRestored: true,
      scrollAndDomainPreferencesRestored: true,
    };
  }
  return [
    ["contract-processing-native-links", nativeProcessingLinks],
    ["contract-processing-conditions", conditionalProcessing],
    ["contract-shop-identity-return", shopIdentityAndReturn],
  ];
};
