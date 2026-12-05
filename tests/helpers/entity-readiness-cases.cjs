// Targeted actual-artifact checks for entity-readiness-2026-11-04.
// Native source collections select the cases; domain descriptions are observed,
// never used to invent their own expected identities or acquisition rules.
"use strict";
const Cell = require("./item-detail-cell-oracle.cjs");
const { reportUrl } = require("./pc-report-path.cjs");
module.exports = function readinessCases(context) {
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
  const cached = new Map();
  const metadataIds = ["DriedFruit", "DriedMushrooms", "SmokedFish"];
  const rsvSeeds = [
    "Cherry_Pluot",
    "Desert_Tangelo",
    "Ember_Blood_Lime",
    "Highland_Jostaberry",
    "Mountain_Plumcot",
    "Northern_Limequat",
    "Paradise_Rangpur",
    "Tropi_Ugli_Fruit",
  ].map((id) => "(O)Rafseazz.RSVCP_" + id + "_Sapling");
  function inputs(profile) {
    if (!cached.has(profile)) {
      const folder = path.join(build, profile, "work");
      const bundle = JSON.parse(
        fs.readFileSync(path.join(folder, "profile-bundle.json"), "utf8"),
      );
      const data = (owner, id) =>
        JSON.parse(bundle.assemblies[owner].inputs["data:" + id].text);
      cached.set(profile, {
        equipment: data("processing", "processing-equipment-data"),
        sites: data("fish", "fishing-sites-data"),
        fish: data("fish", "fish-data"),
        ponds: data("fish", "pond-data"),
        processing: data("fish", "fish-processing-data"),
      });
    }
    return cached.get(profile);
  }
  async function show(page, frame, reference) {
    const value = await query(page, reference);
    assert.equal(value.status, "ready", JSON.stringify(reference));
    await openClient(page, frame, reference);
    await waitItem(page, value.reference.id);
    await renderedItem(page, value);
    return value;
  }
  async function describe(frame, references) {
    return frame.evaluate(
      (refs) => refs.map((ref) => GuideItemFacet.describe(ref)),
      references,
    );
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
  async function professionFocus(page, button, stage) {
    try {
      await focused(page, button);
    } catch (error) {
      const observed = await page.evaluate(() => ({
        pickerOpen: document.getElementById("app-profession-picker")?.open,
        activeTag: document.activeElement?.tagName,
        activeId: document.activeElement?.id,
        activeClass: document.activeElement?.className,
        activeProfession:
          document.activeElement?.dataset.guideProfessionDetails,
        commonOpen: document.getElementById("item-detail-dialog")?.open,
        openDialogs: [...document.querySelectorAll("dialog[open]")].map(
          (dialog) => dialog.id,
        ),
        trace: window.__readinessFocusObservation,
      }));
      observed.trigger = await button.evaluate((node) => ({
        connected: node.isConnected,
        pickerOpen: node.closest("details")?.open,
        profession: node.dataset.guideProfessionDetails,
        rect: {
          width: node.getBoundingClientRect().width,
          height: node.getBoundingClientRect().height,
        },
      }));
      throw new Error(
        stage +
          " did not restore exact profession trigger: " +
          JSON.stringify(observed),
      );
    }
  }
  const saneDescription = (value) => {
    assert.equal(value.status, "ready");
    assert.equal(typeof value.brief, "string");
    assert(
      value.brief.trim() && value.brief.length <= 160,
      "Every ready descriptor supplies a bounded nonempty brief",
    );
    assert.equal(typeof value.acquisition.summary, "string");
    assert(
      value.acquisition.summary.trim() &&
        value.acquisition.summary.length <= 500,
      "Every ready descriptor supplies a bounded player acquisition summary",
    );
    assert(
      !/\{\d+\}/.test(value.brief + " " + value.acquisition.summary),
      "No unresolved formatting slot",
    );
  };

  function references(profile) {
    const data = truth[profile];
    const extra = inputs(profile);
    const groups = {
      cooking: new Map(),
      combat: new Map(),
      planting: new Map(),
      animals: new Map(),
      fish: new Map(),
      processing: new Map(),
    };
    const add = (owner, kind, id) =>
      groups[owner].set(
        JSON.stringify([kind, id]),
        kind === "item" ? { id } : { kind, id },
      );
    for (const row of [
      ...data.cooking.ingredientItems,
      ...data.cooking.items,
      ...data.cooking.detailItems,
    ]) {
      add("cooking", "item", row.id);
    }
    for (const row of data.combat.items) {
      add("combat", "item", row.id);
    }
    for (const [field, kind] of [
      ["monsters", "combat-monster"],
      ["locations", "combat-location"],
      ["operations", "combat-operation"],
      ["skills", "combat-skill"],
    ]) {
      for (const row of data.combat[field]) {
        add("combat", kind, row.id);
      }
    }
    for (const row of data.animal.animals) {
      add("animals", "animal", row.id);
    }
    for (const row of data.animal.products) {
      add("animals", "item", "(O)" + row.id);
    }
    for (const qualities of Object.values(data.animal.routes)) {
      for (const routes of Object.values(qualities)) {
        for (const row of routes) {
          add("animals", "item", "(O)" + row.output);
        }
      }
    }
    for (const row of extra.fish) {
      add("fish", "item", "(O)" + row.id);
    }
    for (const row of extra.sites.sites) {
      add("fish", "fishing-site", row.id);
    }
    for (const row of extra.processing.inputs) {
      add("fish", "item", "(O)" + row.item);
      for (const output of row.routes) {
        add("fish", "item", "(O)" + output.outputId);
      }
    }
    for (const row of extra.ponds.fish) {
      for (const reward of row.rewards || []) {
        if (reward.id) {
          add("fish", "item", "(O)" + reward.id);
        }
      }
    }
    const crop = data["crop-page-model"];
    for (const row of crop.visiblePlants) {
      const seed = crop.views.plants[row.seed].seedItem;
      add("planting", "item", seed.id);
      if (row.harvestRuleId === "normal") {
        add("planting", "plant", row.nativeSeedId);
      }
      for (const output of crop.methods.professions.none.selectionPlans[
        row.seed
      ]) {
        add("planting", "item", "(O)" + output.item);
      }
    }
    // Fertilizers affect planting previews. Ordinary item facts own their details.
    const fertilizerIds = crop.methods.fertilizers
      .filter((row) => row.item)
      .map((row) => row.item.id);
    assert.deepEqual(fertilizerIds, ["(O)465", "(O)466", "(O)918"]);
    for (const id of fertilizerIds) {
      assert(groups.cooking.has(JSON.stringify(["item", id])));
    }
    add("planting", "item", "(O)340");
    for (const row of extra.equipment.devices) {
      add(
        "processing",
        row.kind === "building" ? "building" : "item",
        row.kind === "building" ? row.id : "(BC)" + row.id,
      );
    }
    return Object.fromEntries(
      Object.entries(groups).map(([owner, values]) => [
        owner,
        [...values.values()],
      ]),
    );
  }

  async function monstersAndPlaceholder(page, i) {
    const frame = await route(page, "#/combat/monsters/catalogue");
    const data = truth[i.profile].combat;
    const references = data.monsters.map((row) => ({
      kind: "combat-monster",
      id: row.id,
    }));
    const values = await describe(frame, references);
    const proof = [];
    for (let index = 0; index < values.length; index++) {
      const value = values[index];
      const monster = data.monsters[index];
      const spawnIds = data.spawns
        .filter(
          (row) =>
            row.monsterIds.includes(monster.id) ||
            row.choices.some((choice) => choice.monsterId === monster.id),
        )
        .map((row) => row.id);
      const locationIds = data.locations
        .filter((row) => (row.monsterIds || []).includes(monster.id))
        .map((row) => row.id);
      saneDescription(value);
      assert.equal(value.nativeReference.id, monster.id);
      assert.equal(value.acquisition.semantic, "appear");
      if (spawnIds.length || locationIds.length) {
        assert.equal(value.acquisition.factsStatus, "positive");
        assert(
          value.acquisition.methodIds.includes("spawn"),
          "Native monsterIds, weighted choices and explicit location relationships prove appearance for " +
            monster.id,
        );
      } else {
        assert.equal(
          monster.id,
          "Shadow Guy",
          "No new unexplained monster loses native appearance evidence",
        );
        assert.deepEqual(value.acquisition.methodIds, []);
        assert.equal(value.acquisition.factsStatus, "unrecorded");
        assert.equal(value.acquisition.coverage, "unknown");
        assert.equal(value.acquisition.summary, "出现资料暂未收录");
      }
      proof.push({
        id: monster.id,
        spawnIds,
        locationIds,
        factsStatus: value.acquisition.factsStatus,
      });
    }
    assert.equal(
      proof.filter((row) => row.spawnIds.length || row.locationIds.length)
        .length,
      i.profile === "vanilla" ? 48 : 66,
    );
    await show(page, frame, { kind: "combat-monster", id: "Green Slime" });
    await closeItem(page, i);
    const cooking = await route(page, "#/cooking/catalogue");
    const bait = await show(page, cooking, { id: "(O)SpecificBait" });
    assert(
      !/\{\d+\}/.test(
        bait.item.name +
          " " +
          bait.item.description +
          " " +
          Cell.resultText(bait),
      ),
      "A generic native bait item has no unresolved species placeholder",
    );
    await closeItem(page, i);
    return {
      nativeAppearance: proof,
      nativeUnrecordedException: "Shadow Guy",
      genericBait: {
        id: "(O)SpecificBait",
        description: bait.item.description,
      },
      entryMode:
        "Native monster descriptors plus public client and actual renderer for generic bait",
    };
  }

  async function summaryAndMetadata(page, i) {
    await route(page, "#/cooking/catalogue");
    await query(page, { id: "(O)186" });
    await query(page, { id: "(BC)13" });
    const expected = references(i.profile);
    const result = await page.evaluate((expected) => {
      const records = new Map();
      const ownerCounts = {};
      const unavailable = [];
      const invalid = [];
      const metadata = new Map();
      let descriptor;
      for (const [owner, refs] of Object.entries(expected)) {
        const frame = [
          ...document.querySelectorAll("#app-content iframe"),
        ].find(
          (frame) =>
            frame.dataset.guideFrameKind === owner &&
            frame.contentWindow?.GuideItemFacet?.describe,
        );
        if (!frame) {
          throw new Error("Missing read-only descriptor provider " + owner);
        }
        descriptor ??= frame.contentWindow.GuideEntityDescriptor;
        ownerCounts[owner] = refs.length;
        for (const reference of refs) {
          const value = frame.contentWindow.GuideItemFacet.describe(reference);
          if (value.status !== "ready") {
            unavailable.push({ owner, reference });
            continue;
          }
          if (
            value.nativeReference.kind !== (reference.kind ?? "item") ||
            value.nativeReference.id !== reference.id ||
            typeof value.brief !== "string" ||
            !value.brief.trim() ||
            value.brief.length > 160 ||
            typeof value.acquisition?.summary !== "string" ||
            !value.acquisition.summary.trim() ||
            value.acquisition.summary.length > 500
          ) {
            invalid.push({ owner, reference });
          }
          const key = JSON.stringify([
            value.nativeReference.kind,
            value.nativeReference.id,
          ]);
          records.set(key, value);
          if (value.nativeReference.kind === "item") {
            if (!metadata.has(value.nativeReference.id)) {
              metadata.set(value.nativeReference.id, []);
            }
            metadata.get(value.nativeReference.id).push(value);
          }
        }
      }
      // Check the declared metadata precedence independently in both arrival orders.
      // Scene objects can have different local names in cooking and combat.
      const conflicts = [];
      let sharedItems = 0;
      for (const [id, claims] of metadata) {
        if (claims.length < 2) {
          continue;
        }
        sharedItems++;
        let preferred = "combat";
        if (id.startsWith("(O)")) {
          preferred = "cooking";
        } else if (id.startsWith("(BC)")) {
          preferred = "processing";
        }
        const order = [
          preferred,
          "cooking",
          "combat",
          "fish",
          "animals",
          "planting",
          "processing",
        ];
        const authority = order
          .map((owner) => claims.find((claim) => claim.owner === owner))
          .find(Boolean);
        for (const entries of [claims, [...claims].reverse()]) {
          const merged = descriptor.combine(entries);
          if (
            merged.item.id !== id ||
            merged.item.name !== authority.item.name ||
            merged.item.description !== authority.item.description ||
            entries.some(
              (entry) => entry.item.contentPack !== merged.item.contentPack,
            )
          ) {
            conflicts.push({
              id,
              expected: authority.item,
              actual: merged.item,
            });
          }
        }
      }
      return {
        ownerCounts,
        uniqueNative: records.size,
        unavailable,
        invalid,
        sharedItems,
        conflicts,
        metadata: [...metadata]
          .map(([id, claims]) => [
            id,
            claims.map(({ owner, item }) => ({
              owner,
              name: item.name,
              description: item.description,
            })),
          ])
          .filter(
            ([id]) =>
              ["(O)DriedFruit", "(O)DriedMushrooms", "(O)SmokedFish"].includes(
                id,
              ) ||
              (id.startsWith("(O)Rafseazz.RSVCP_") && id.endsWith("_Sapling")),
          ),
      };
    }, expected);
    assert.deepEqual(result.unavailable, []);
    assert.deepEqual(result.invalid, []);
    assert.equal(
      result.uniqueNative,
      i.profile === "vanilla" ? 1565 : 3727,
      "The six declared owners retain the complete current native collection; professions are checked separately",
    );
    assert.deepEqual(
      result.conflicts,
      [],
      "Shared items retain canonical metadata and content ownership in either provider order",
    );
    const plantFrame = await route(page, "#/crops/planting/all");
    const plantFacts = truth[i.profile]["crop-page-model"];
    const nativePlants = plantFacts.visiblePlants.filter(
      (row) => row.harvestRuleId === "normal",
    );
    const plantDescriptions = await describe(
      plantFrame,
      nativePlants.map((row) => ({ kind: "plant", id: row.nativeSeedId })),
    );
    for (let index = 0; index < nativePlants.length; index++) {
      const row = nativePlants[index];
      const fact = plantFacts.views.plants[row.seed];
      const value = plantDescriptions[index];
      saneDescription(value);
      assert.equal(fact.nativeSeedId, row.nativeSeedId);
      assert.equal(fact.harvestRuleId, row.harvestRuleId);
      assert.equal(fact.seedItem.id, "(O)" + row.nativeSeedId);
      assert.equal(
        value.brief,
        fact.kindLabel + "；种苗：" + fact.seedItem.name + "。",
        "Plant brief consumes the current kind fact, not a query-row alias",
      );
    }
    assert.equal(nativePlants.length, i.profile === "vanilla" ? 55 : 277);
    const targets = [
      ...metadataIds.map((id) => "(O)" + id),
      ...(i.profile === "modded" ? rsvSeeds : []),
    ];
    for (const id of targets) {
      const row = result.metadata.find(([item]) => item === id);
      assert(
        row && row[1].length >= 2,
        "The real affected ID has at least two public owners: " + id,
      );
      const native = truth[i.profile].cooking.ingredientItems.find(
        (item) => item.id === id,
      );
      assert(native);
      for (const claim of row[1]) {
        assert.equal(claim.name, native.name);
      }
    }
    assert.deepEqual(
      await page
        .locator("[data-home-domain]")
        .evaluateAll((nodes) => nodes.map((node) => node.dataset.homeDomain)),
      [
        "catalogue",
        "crops",
        "processing",
        "fish",
        "animals",
        "cooking",
        "combat",
      ],
      "The home page exposes the catalogue and all six domain entries",
    );
    return {
      ...result,
      metadata: result.metadata.filter(([id]) => targets.includes(id)),
      explicitAffectedIds: targets,
      scope:
        "All declared current owner descriptions; ordinary metadata names " +
        "checked independently from localized ingredient records. Domain " +
        "briefs and legitimate description differences are not merged.",
    };
  }

  async function animalSummaries(page, i) {
    const frame = await route(page, "#/animals/farming");
    const animals = truth[i.profile].animal.animals;
    const values = await describe(
      frame,
      animals.map((row) => ({ kind: "animal", id: row.id })),
    );
    const proof = [];
    for (let index = 0; index < animals.length; index++) {
      const native = animals[index];
      const value = values[index];
      saneDescription(value);
      if (native.buy == null && native.acquisition?.methodLabel) {
        assert(
          value.acquisition.summary.includes(native.acquisition.methodLabel),
          "The existing explicit acquisition instruction is retained for " +
            native.id,
        );
        assert.notEqual(value.acquisition.summary, "其他");
        proof.push({
          id: native.id,
          methodLabel: native.acquisition.methodLabel,
          summary: value.acquisition.summary,
        });
      }
    }
    assert(proof.some((row) => row.id === "Dinosaur"));
    assert(proof.some((row) => row.id === "Ostrich"));
    const cooking = await route(page, "#/cooking/catalogue");
    const milk = await show(page, cooking, { id: "(O)186" });
    const button = itemDialog(page)
      .locator('[data-item-link-kind="animal"]')
      .first();
    assert(await button.count());
    const native = JSON.parse(
      await button.getAttribute("data-item-link-reference"),
    );
    await button.scrollIntoViewIfNeeded();
    const location = await button.getAttribute("data-item-link-location");
    await follow(page, i, button);
    assert.equal(
      await itemDialog(page).getAttribute("data-entity-kind"),
      "animal",
    );
    await back(page, i, milk.item.id);
    assert.equal(
      await page.evaluate(
        () => document.activeElement?.dataset.itemLinkLocation,
      ),
      location,
    );
    await closeItem(page, i);
    return {
      specificInstructions: proof,
      actualEntry: {
        from: "(O)186",
        animal: native,
        returnedToExactReference: true,
      },
    };
  }

  async function invalidReferences(page, values) {
    for (const reference of values) {
      const value = await page.evaluate(async (reference) => {
        try {
          return {
            resolved: true,
            result: await GuideItemDetailService.query(reference),
          };
        } catch (error) {
          return { resolved: false, name: error.name };
        }
      }, reference);
      assert.equal(
        value.resolved,
        false,
        "Malformed or unsupported related fields are rejected: " +
          JSON.stringify(reference),
      );
      assert.equal(value.name, "TypeError");
    }
    return values;
  }
  async function standalone(page, i, action) {
    const separate = await page.context().newPage();
    const url = reportUrl(
      build,
      i.profile,
      "星露谷Mod鱼类价格.html",
      page.url(),
    ).href;
    separate.on("pageerror", (error) =>
      recordError({
        ...i,
        standalone: "readiness-fish-report",
        type: "page",
        message: error.message,
      }),
    );
    separate.on("console", (message) => {
      if (message.type() === "error") {
        recordError({
          ...i,
          standalone: "readiness-fish-report",
          type: "console",
          message: message.text(),
        });
      }
    });
    separate.on("requestfailed", (request) =>
      recordError({
        ...i,
        standalone: "readiness-fish-report",
        type: "request",
        message: request.failure()?.errorText,
      }),
    );
    try {
      await separate.goto(url + "#app-fish-raw", {
        waitUntil: "domcontentloaded",
        timeout: 120000,
      });
      await separate.waitForFunction(() => GuidePage?.isActive(), null, {
        timeout: 120000,
      });
      return await action(separate);
    } finally {
      await separate.close();
    }
  }
  async function fishSummer(frame, i, name) {
    await frame.locator("#season").selectOption("summer");
    await frame.locator("#search").fill(name);
    await paint(frame);
  }
  async function fishSiteBridge(page, i) {
    const frame = await route(page, "#/fish/prices");
    const extra = inputs(i.profile);
    const ids = extra.sites.sites.map((site) => site.id);
    assert.equal(ids.length, i.profile === "vanilla" ? 31 : 83);
    const native = await frame.evaluate(
      (ids) =>
        ids.map((id) => {
          const value = GuideFishPage.application().siteDetail(id);
          return {
            id,
            status: value.status,
            rows: value.rows.map((row) => ({
              fishId: row.fishId,
              en: row.en,
              pack: row.pack,
              season: row.season,
              time: row.time,
              weather: row.weather,
              method: row.method,
              notes: row.notes,
            })),
          };
        }),
      ids,
    );
    const proof = [];
    for (const expected of native) {
      const result = await query(page, {
        kind: "fishing-site",
        id: expected.id,
      });
      assert.equal(result.status, "ready");
      assert.deepEqual(result.reference, {
        kind: "fishing-site",
        id: expected.id,
      });
      const captures = result.sections.find(
        (section) => section.id === "fish:fish-site-captures",
      );
      assert(captures);
      assert.deepEqual(captures.rows.columns, [
        "鱼类",
        "原名",
        "内容来源",
        "季节",
        "时间",
        "天气",
        "方式",
        "附加条件",
      ]);
      assert.deepEqual(
        captures.rows.values.map((row) => Cell.cellLinks(row[0])[0].id),
        expected.rows.map((row) => "(O)" + row.fishId),
      );
      assert.deepEqual(
        captures.rows.values.map((row) => row.slice(3)),
        expected.rows.map((row) => [
          row.season,
          row.time,
          row.weather,
          row.method,
          row.notes,
        ]),
      );
      proof.push({ id: expected.id, captureRows: expected.rows.length });
    }
    await fishSummer(
      frame,
      i,
      truth[i.profile].cooking.ingredientItems.find(
        (row) => row.id === "(O)128",
      ).name,
    );
    const trigger = frame.locator('#raw-fish-table [data-fish-detail="128"]');
    const preferences = await frame.evaluate(() =>
      structuredClone(GuidePage.current().preferences),
    );
    const url = page.url();
    await press(trigger, i);
    await waitItem(page, "(O)128");
    const siteButton = itemDialog(page)
      .locator(
        '[data-item-link-kind="fishing-site"]' +
          attr("data-item-link-id", "Beach|"),
      )
      .first();
    assert(
      await siteButton.count(),
      "The real rod habitat names carry the exact native map/area reference",
    );
    await siteButton.scrollIntoViewIfNeeded();
    const parentLocation = await siteButton.getAttribute(
      "data-item-link-location",
    );
    const parentScroll = await itemDialog(page).evaluate(
      (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
    );
    await follow(page, i, siteButton);
    const site = await query(page, { kind: "fishing-site", id: "Beach|" });
    await refinementShot(page, i, "readiness-fishing-site", i.presentation);
    const other = itemDialog(page)
      .locator('[data-item-link-kind="item"]')
      .first();
    const otherId = await other.getAttribute("data-item-link-id");
    await other.scrollIntoViewIfNeeded();
    const siteLocation = await other.getAttribute("data-item-link-location");
    const siteScroll = await itemDialog(page).evaluate(
      (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
    );
    await follow(page, i, other);
    await back(page, i, "Beach|");
    assert.equal(
      await itemDialog(page).evaluate(
        (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
      ),
      siteScroll,
    );
    assert.equal(
      await page.evaluate(
        () => document.activeElement?.dataset.itemLinkLocation,
      ),
      siteLocation,
    );
    await back(page, i, "(O)128");
    assert.equal(
      await itemDialog(page).evaluate(
        (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
      ),
      parentScroll,
    );
    assert.equal(
      await page.evaluate(
        () => document.activeElement?.dataset.itemLinkLocation,
      ),
      parentLocation,
    );
    await closeItem(page, i);
    await focused(frame, trigger);
    assert.deepEqual(
      await frame.evaluate(() => GuidePage.current().preferences),
      preferences,
    );
    assert.equal(page.url(), url);
    const unavailable = await query(page, {
      kind: "fishing-site",
      id: "__unrecorded_native_location__|",
    });
    assert.equal(unavailable.status, "unavailable");
    assert.deepEqual(unavailable.reference, {
      kind: "fishing-site",
      id: "__unrecorded_native_location__|",
    });
    const invalid = await invalidReferences(page, [
      { kind: "fishing-site", id: "Beach" },
      { kind: "fishing-site", id: "Beach||" },
      { kind: "fishing-site", id: "|" },
      ...[{ quality: 0 }, { preserve: null }, { variantId: "unrecorded" }].map(
        (fields) => ({ kind: "fishing-site", id: "Beach|", ...fields }),
      ),
    ]);
    const independent = await standalone(page, i, async (separate) => {
      await fishSummer(
        separate,
        i,
        truth[i.profile].cooking.ingredientItems.find(
          (row) => row.id === "(O)128",
        ).name,
      );
      const name = separate.locator('#raw-fish-table [data-fish-detail="128"]');
      const original = separate.url();
      await press(name, i);
      await waitItem(separate, "(O)128");
      const source = itemDialog(separate)
        .locator(
          '[data-item-link-kind="fishing-site"]' +
            attr("data-item-link-id", "Beach|"),
        )
        .first();
      await press(source, i);
      await waitItem(separate, "Beach|");
      await renderedItem(separate, site);
      await back(separate, i, "(O)128");
      await closeItem(separate, i);
      await focused(separate, name);
      assert.equal(separate.url(), original);
      assert.equal(await separate.locator("#season").inputValue(), "summer");
      return {
        actualNameAndHabitatEntry: true,
        parentAndReportFocusRestored: true,
        urlUnchanged: true,
      };
    });
    return {
      siteQueries: proof,
      scope:
        "All native site IDs queried; one existing fish-name/rod-habitat flow clicked, not every site row",
      nestedFish: otherId,
      unchangedFiltersAndUrl: true,
      malformedReferencesRejected: invalid,
      independent,
    };
  }
  async function professionPanel(page, i) {
    const picker = page.locator("#app-profession-picker");
    if (!(await picker.evaluate((node) => node.open))) {
      await press(picker.locator(":scope>summary"), i);
    }
    return picker;
  }
  async function closeProfessionPanel(page, i) {
    const picker = page.locator("#app-profession-picker");
    if (await picker.evaluate((node) => node.open)) {
      await press(picker.locator(":scope>summary"), i);
    }
  }
  async function professionBridge(page, i) {
    await route(page, "#/cooking/catalogue");
    const native = await page.evaluate(() =>
      GuideConditions.skills.flatMap((skill) =>
        skill.branches.flatMap((branch) => [
          {
            id: branch.id,
            name: branch.name,
            level: 5,
            parentId: null,
            skillId: skill.id,
            effect: GuideConditions.professionEffects[branch.id],
          },
          ...branch.children.map(([id, name]) => ({
            id,
            name,
            level: 10,
            parentId: branch.id,
            skillId: skill.id,
            effect: GuideConditions.professionEffects[id],
          })),
        ]),
      ),
    );
    assert.equal(native.length, 30);
    assert.deepEqual(
      native.map((row) => Number(row.id)).sort((a, b) => a - b),
      Array.from({ length: 30 }, (_, index) => index),
    );
    const framesBefore = await page.locator("#app-content iframe").count();
    const proof = [];
    for (const expected of native) {
      const result = await query(page, { kind: "profession", id: expected.id });
      assert.equal(result.status, "ready");
      assert.equal(result.item.id, expected.id);
      assert.equal(result.item.name, expected.name);
      assert.equal(result.item.description, expected.effect);
      const requirements = result.sections.find(
        (section) => section.id === "professions:profession-requirements",
      );
      assert.equal(
        requirements.facts.find((fact) => fact.label === "所需技能等级").value,
        expected.level,
      );
      const links = Cell.resultLinks(result);
      assert.deepEqual(
        [
          ...new Set(
            links
              .filter((link) => link.kind === "profession")
              .map((link) => link.id),
          ),
        ].sort(),
        native
          .filter(
            (row) => row.skillId === expected.skillId && row.id !== expected.id,
          )
          .map((row) => row.id)
          .sort(),
      );
      proof.push({
        id: expected.id,
        level: expected.level,
        parentId: expected.parentId,
      });
    }
    assert.equal(
      await page.locator("#app-content iframe").count(),
      framesBefore,
      "Profession facts need no new domain iframe",
    );
    const saved = await page.evaluate(() =>
      structuredClone(GuideConditionRuntime.selection()),
    );
    const url = page.url();
    let actual;
    try {
      const picker = await professionPanel(page, i);
      const button = picker.locator('[data-guide-profession-skill="farming"]');
      const defaultId = await button.getAttribute(
        "data-guide-profession-details",
      );
      const before = await page.evaluate(() =>
        structuredClone(GuideConditionRuntime.selection()),
      );
      await press(button, i);
      await waitItem(page, defaultId);
      assert.equal(
        await itemDialog(page).getAttribute("data-entity-kind"),
        "profession",
      );
      await renderedItem(
        page,
        await query(page, { kind: "profession", id: defaultId }),
      );
      await refinementShot(page, i, "readiness-profession", i.presentation);
      const branch = itemDialog(page)
        .locator('[data-item-link-kind="profession"]')
        .first();
      await branch.scrollIntoViewIfNeeded();
      const location = await branch.getAttribute("data-item-link-location");
      const scroll = await itemDialog(page).evaluate(
        (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
      );
      await follow(page, i, branch);
      await back(page, i, defaultId);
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
        location,
      );
      await closeItem(page, i);
      await professionFocus(page, button, "Default branch after common close");
      assert.deepEqual(
        await page.evaluate(() => GuideConditionRuntime.selection()),
        before,
      );
      assert.equal(page.url(), url);
      await picker
        .locator('[data-skill="farming"][data-tier="5"]')
        .selectOption("1");
      await picker
        .locator('[data-skill="farming"][data-tier="10"]')
        .selectOption("4");
      assert.equal(
        await button.getAttribute("data-guide-profession-details"),
        "4",
      );
      const selected = await picker
        .locator('[data-skill="farming"][data-tier="10"]')
        .inputValue();
      await press(button, i);
      await waitItem(page, "4");
      await closeItem(page, i);
      await focused(page, button);
      assert.equal(
        await picker
          .locator('[data-skill="farming"][data-tier="10"]')
          .inputValue(),
        selected,
      );
      actual = {
        defaultId,
        explicitSelectedId: "4",
        nativeButton: true,
        branchHistoryAndFocusRestored: true,
        selectionUnchangedByViewing: true,
      };
      await closeProfessionPanel(page, i);
    } finally {
      await page.evaluate(
        (value) => GuideConditionRuntime.update(value),
        saved,
      );
      await paint(page);
    }
    const rejected = await invalidReferences(page, [
      { kind: "profession", id: "00" },
      { kind: "profession", id: "30" },
      { kind: "profession", id: 0 },
      { kind: "profession", id: "-1" },
      ...[{ quality: 0 }, { preserve: null }, { variantId: "unrecorded" }].map(
        (fields) => ({ kind: "profession", id: "0", ...fields }),
      ),
    ]);
    const independent = await standalone(page, i, async (separate) => {
      const picker = await professionPanel(separate, i);
      const button = picker.locator('[data-guide-profession-skill="farming"]');
      const id = await button.getAttribute("data-guide-profession-details");
      const original = separate.url();
      const selection = await separate.evaluate(() =>
        structuredClone(GuideConditionRuntime.selection()),
      );
      await press(button, i);
      await waitItem(separate, id);
      assert.equal(
        await itemDialog(separate).getAttribute("data-entity-kind"),
        "profession",
      );
      await closeItem(separate, i);
      await focused(separate, button);
      assert.deepEqual(
        await separate.evaluate(() => GuideConditionRuntime.selection()),
        selection,
      );
      assert.equal(separate.url(), original);
      await closeProfessionPanel(separate, i);
      return {
        actualGlobalPanelButton: true,
        professionId: id,
        hiddenUnifiedHost: true,
        focusAndSelectionRestored: true,
      };
    });
    return {
      nativeProfessionQueries: proof,
      scope: "All 30 IDs queried; current natural global-panel entry clicked",
      actual,
      malformedReferencesRejected: rejected,
      independent,
    };
  }
  async function deviceEvidence(page, i) {
    const frame = await route(page, "#/processing/devices");
    const data = inputs(i.profile).equipment;
    assert.deepEqual(Object.keys(data).sort(), ["devices", "profile"]);
    assert.equal(data.devices.length, i.profile === "vanilla" ? 40 : 53);
    assert(
      data.devices.every((device) => device.acquisition.coverage === "known"),
      "Every current device has a proved channel; this is not inferred from recipes being nonempty",
    );
    const learning = [
      ["13", "Furnace", "event", "l 2", "#992553/t 600 1130/n copperFound"],
      [
        "163",
        "Cask",
        "house-upgrade",
        "null",
        "evidence:equipment.acquisition.semantic#StardewValley.Locations.FarmHouse::setMapForUpgradeLevel",
      ],
      [
        "182",
        "Geode Crusher",
        "special-order",
        "null",
        "evidence:asset.game:Data/SpecialOrders#Clint",
      ],
      [
        "231",
        "Solar Panel",
        "special-order",
        "null",
        "evidence:asset.game:Data/SpecialOrders#Caroline",
      ],
      [
        "254",
        "Ostrich Incubator",
        "event",
        "null",
        "evidence:asset.game:Strings/Locations#FieldOfficeFinale",
      ],
      [
        "90",
        "Bone Mill",
        "special-order",
        "null",
        "evidence:asset.game:Data/SpecialOrders#Gunther",
      ],
      [
        "Anvil",
        "Anvil",
        "mastery",
        "l 2",
        "evidence:equipment.acquisition.semantic#StardewValley.Menus.MasteryTrackerMenu::claimReward",
      ],
      [
        "HeavyFurnace",
        "Heavy Furnace",
        "mastery",
        "l 2",
        "evidence:equipment.acquisition.semantic#StardewValley.Menus.MasteryTrackerMenu::claimReward",
      ],
    ];
    const proof = [];
    for (const [id, recipeId, kind, nativeToken, source] of learning) {
      const device = data.devices.find((row) => row.id === id);
      const recipe = device.recipes.find((row) => row.id === recipeId);
      assert(recipe);
      assert.equal(
        recipe.unlock.native,
        nativeToken,
        "A newly proved teaching path does not rewrite the captured l2/null token",
      );
      assert.equal(recipe.unlock.kind, kind);
      assert(
        recipe.unlock.sourceRefs.some((reference) =>
          reference.endsWith(source),
        ),
        "The exact native teaching evidence is retained: " + recipeId,
      );
      assert(!/待补充|待核实|\bl 2\b|^null$/.test(recipe.unlock.label));
      const result = await query(page, { id: "(BC)" + id });
      assert.equal(result.status, "ready");
      assert.deepEqual(result.reference, { kind: "processing-device", id });
      const section = result.sections.find(
        (section) => section.id === "processing:device-recipe:" + recipeId,
      );
      assert.equal(
        section.facts.find((fact) => fact.label === "学习方式").value,
        recipe.unlock.label,
      );
      assert.deepEqual(
        section.rows.values.map((row) => row[1]),
        recipe.materials.map((row) => row.count),
      );
      assert(
        !result.sections.some(
          (row) =>
            row.id === "processing:device-acquisition" ||
            row.id === "processing:device-channel:crafting:" + id,
        ),
        "Known status and the same native recipe channel do not repeat the existing learning/material facts",
      );
      assert(!/学习方式待补充|已知部分获取方式/.test(Cell.resultText(result)));
      proof.push({
        id,
        recipeId,
        kind,
        nativeToken,
        sourceRefs: recipe.unlock.sourceRefs,
      });
    }
    const chipper = data.devices.find((row) => row.id === "211");
    const carpenter = chipper.offers.filter(
      (row) => row.shopId === "Carpenter",
    );
    assert.deepEqual(carpenter.map((row) => row.id).sort(), [
      "WoodChipper_AfterYearOne",
      "WoodChipper_BeforeWinterYearOne",
    ]);
    for (const offer of carpenter) {
      assert.equal(offer.nativePrice, -1);
      assert.deepEqual(offer.cost, {
        currencyId: 0,
        amount: 1000,
        itemId: null,
        itemLabel: null,
      });
      assert.equal(
        offer.condition,
        offer.id === "WoodChipper_AfterYearOne"
          ? "YEAR 2"
          : "!YEAR 2, SEASON winter",
      );
      assert(
        offer.sourceRefs.some((reference) =>
          reference.includes("ShopBuilder::GetBasePrice"),
        ),
      );
      assert(
        offer.sourceRefs.some((reference) => reference.includes("salePrice")),
      );
    }
    const kent = chipper.offers.find(
      (row) => row.shopId === "DesertFestival_Kent",
    );
    assert.equal(kent.cost.amount, 25);
    assert.equal(kent.cost.itemId, "(O)CalicoEgg");
    const quote = await query(page, { id: "(BC)211" });
    for (const offer of carpenter) {
      const section = quote.sections.find(
        (row) =>
          row.id ===
          "processing:device-offer:" + JSON.stringify([offer.shopId, offer.id]),
      );
      assert.equal(
        section.facts.find((fact) => fact.label === "费用").value,
        "1,000g",
      );
      assert(!Cell.resultText(quote).includes("6,000"));
    }
    assert(
      !quote.sections.some((row) => row.id === "processing:device-acquisition"),
    );
    const mill = data.devices.find((row) => row.id === "Mill");
    const building = await query(page, {
      kind: "processing-device",
      id: "Mill",
    });
    const buildingSection = building.sections.find(
      (row) => row.id === "processing:device-building",
    );
    assert(buildingSection);
    assert.deepEqual(
      buildingSection.rows.values.map((row) => row[1]),
      mill.construction.materials.map((row) => row.count),
    );
    assert(
      !building.sections.some(
        (row) =>
          row.id === "processing:device-acquisition" ||
          row.id === "processing:device-channel:construction:Mill",
      ),
    );
    const dryer = data.devices.find((row) => row.id === "Dehydrator");
    const drying = await query(page, { id: "(BC)Dehydrator" });
    for (const recipe of dryer.recipes) {
      const section = drying.sections.find(
        (row) => row.id === "processing:device-recipe:" + recipe.id,
      );
      assert(section);
      assert.deepEqual(
        section.rows.values.map((row) => row[1]),
        recipe.materials.map((row) => row.count),
      );
      if (recipe.unlock.kind === "purchase") {
        assert(
          !section.facts.some((fact) => fact.label === "学习方式"),
          "The actual recipe offer already gives the purchase instructions",
        );
      } else {
        assert.equal(
          section.facts.find((fact) => fact.label === "学习方式").value,
          recipe.unlock.label,
          "A distinct mail recipe is retained",
        );
      }
    }
    for (const offer of dryer.offers) {
      assert(
        drying.sections.some(
          (row) =>
            row.id ===
            "processing:device-offer:" +
              JSON.stringify([offer.shopId, offer.id]),
        ),
        "Every independent offer survives presentation deduplication",
      );
    }
    const heavy = data.devices.find((row) => row.id === "HeavyFurnace");
    await frame.locator("#equipment-search").fill(heavy.name);
    await paint(frame);
    const trigger = frame.locator(
      "#equipment-table .equipment-detail-link" +
        attr("data-equipment-id", "HeavyFurnace"),
    );
    const preferences = await frame.evaluate(() =>
      structuredClone(GuidePage.current().preferences),
    );
    const url = page.url();
    await press(trigger, i);
    const parent = frame.locator("#equipment-detail-dialog");
    await parent.waitFor({ state: "visible" });
    const material = parent
      .locator('[data-equipment-material-id="(BC)13"]')
      .first();
    await material.scrollIntoViewIfNeeded();
    await press(material, i);
    await waitItem(page, "13");
    await renderedItem(page, await query(page, { id: "(BC)13" }));
    await refinementShot(page, i, "readiness-device", "pc");
    const child = itemDialog(page)
      .locator('[data-item-link-kind="item"]')
      .first();
    await child.scrollIntoViewIfNeeded();
    const location = await child.getAttribute("data-item-link-location");
    await follow(page, i, child);
    await back(page, i, "13");
    assert.equal(
      await page.evaluate(
        () => document.activeElement?.dataset.itemLinkLocation,
      ),
      location,
    );
    await closeItem(page, i);
    await parent.waitFor({ state: "visible" });
    await focused(
      frame,
      parent.locator('[data-equipment-material-id="(BC)13"]').first(),
    );
    await press(parent.locator("#equipment-detail-close"), i);
    await parent.waitFor({ state: "hidden" });
    await focused(frame, trigger);
    assert.equal(page.url(), url);
    assert.deepEqual(
      await frame.evaluate(() => GuidePage.current().preferences),
      preferences,
    );

    return {
      nativeTeachingPaths: proof,
      woodChipper: {
        id: "211",
        carpenter: carpenter.map((row) => ({
          id: row.id,
          nativePrice: row.nativePrice,
          condition: row.condition,
          cost: row.cost,
          sourceRefs: row.sourceRefs,
        })),
        kentExchange: { itemId: kent.cost.itemId, count: kent.cost.amount },
      },
      acquisitionKnown: data.devices.length,
      presentationDedup: {
        knownStatusRemoved: true,
        existingRecipeLearningAndMaterialsOnce: true,
        millBuildingOnce: true,
        dehydratorRecipes: dryer.recipes.map((row) => ({
          id: row.id,
          learningKind: row.unlock.kind,
        })),
        independentOffersRetained: true,
      },
      actualEntry:
        "Heavy furnace table → native BC13 material → shared furnace → O " +
        "material → exact material and original table focus",
      quoteEntry:
        "Public client API plus actual renderer for BC211, no synthetic table trigger",
    };
  }
  return [
    ["readiness-monster-and-placeholder", monstersAndPlaceholder],
    ["readiness-summary-metadata", summaryAndMetadata],
    ["readiness-animal-acquisition", animalSummaries],
    ["readiness-fishing-site-bridge", fishSiteBridge],
    ["readiness-profession-bridge", professionBridge],
    ["readiness-device-evidence", deviceEvidence],
  ];
};
