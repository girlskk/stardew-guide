// Read the delivered candidate and its same-batch build facts. Never overlay source.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const {
  readHandbook,
  extractTemplateHosts,
} = require("../helpers/read-handbook.cjs");
const {
  readCookingData,
  strictJSON,
} = require("../helpers/read-cooking-data.cjs");
const Medication = require("../helpers/cooking-medications.cjs");
const susanNativeFacts = require("../fixtures/cooking-item-events.cjs")();
const args = {};
const requiredArgs = ["candidate", "build-root", "output"];
const acceptedArgs = new Set([
  ...requiredArgs,
  "source-root",
  "focus",
  "start-at",
]);
for (let n = 2; n < process.argv.length; n += 2) {
  const option = process.argv[n];
  const name = option.slice(2);
  assert(
    option.startsWith("--") && acceptedArgs.has(name) && process.argv[n + 1],
    "Invalid option or missing value: " + option,
  );
  args[name] = process.argv[n + 1];
}
for (const name of requiredArgs) {
  assert.equal(typeof args[name], "string", "--" + name + " is required");
}
const candidate = path.resolve(args.candidate);
const build = path.resolve(args["build-root"]);
const output = path.resolve(args.output);
const sourceRoot = path.resolve(
  args["source-root"] || path.join(__dirname, "../.."),
);
const book = readHandbook(candidate);
const plain = (value) => JSON.parse(JSON.stringify(value));
const focus = args.focus || "all";
assert(["all", "learning"].includes(focus));
const startAt = args["start-at"] || null;
let started = startAt === null;
const report = {
  schemaVersion: 1,
  batch: "cooking",
  focus,
  artifact: candidate,
  buildRoot: build,
  sourceRoot,
  checks: [],
};
if (startAt !== null) {
  report.startAt = startAt;
}
const dataFrom = readCookingData;
const hosts = new Map(
  extractTemplateHosts(book.source).map((host) => [host.id, host]),
);
const modules = [
  "ui/semantic-columns.js",
  "ui/search-text.js",
  "features/items/facts.js",
  "contracts/cooking.js",
  "contracts/effective-input.js",
  "features/cooking/state.js",
  "features/cooking/content-model.js",
  "../core/domains/meals/pairing.js",
  "features/cooking/model.js",
  "features/cooking/storage.js",
];
function runtime() {
  const context = vm.createContext({ console });
  context.window = context;
  for (const relative of modules) {
    const matches = Object.entries(book.rawPayload.pieces).filter(
      ([, metadata]) =>
        metadata.identity ===
        "resource:" + path.posix.normalize("web/pc/" + relative),
    );
    assert.equal(
      matches.length,
      1,
      "One complete actual model resource " + relative,
    );
    const [id, metadata] = matches[0];
    assert(
      book.rawPayload.definitions.cooking.parts.some((part) => part.ref === id),
      "Cooking consumes actual resource",
    );
    const content = hosts.get(id)?.content;
    const start = "\n<!--guide-piece:" + id + ":start-->";
    const end = "<!--guide-piece:" + id + ":end-->\n";
    assert(content?.startsWith(start) && content.endsWith(end));
    const text = content.slice(start.length, -end.length);
    assert.equal(Buffer.byteLength(text), metadata.bytes);
    vm.runInContext(text, context, {
      filename: "actual-cooking-" + relative,
      timeout: 20000,
    });
  }
  return context;
}
function check(name, run) {
  if (!started) {
    if (name !== startAt) {
      return;
    }
    started = true;
  }
  if (
    focus === "learning" &&
    !name.endsWith(": readable recipe-learning conditions")
  ) {
    return;
  }
  try {
    const evidence = run();
    report.checks.push({ name, status: "passed", evidence });
  } catch (error) {
    report.checks.push({ name, status: "failed", error: error.stack });
  }
}
function capturedDescriptions(profile) {
  const { readSourceEntry } = require("../helpers/public-native-assets.cjs");
  const root = path.join(sourceRoot, "data_sources");
  const read = (value) => {
    if (typeof value === "object") {
      return readSourceEntry(value, { sourceRoot });
    }
    const file = path.resolve(root, value);
    assert(
      file.startsWith(root + path.sep),
      "Declared cooking source stays inside its public root",
    );
    return strictJSON(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  };
  const manifest = read("catalogues/cooking.json");
  assert.equal(manifest.schemaVersion, 2);
  assert.equal(manifest.packageId, "public-data");
  const scope = profile === "vanilla" ? "game" : "content";
  const objectEntry = manifest.entries.find(
    (entry) => entry.origin === scope && entry.id === "Data/Objects",
  );
  assert(objectEntry, "Actual native Objects definition");
  const strings = new Map();
  const references = new Map();
  for (const entry of manifest.entries) {
    if (
      entry.id.startsWith("Strings/") &&
      entry.assetRef &&
      (entry.origin === "game" || scope === "content")
    ) {
      const asset = entry.id.replace(/\.zh-CN$/, "");
      strings.set(asset, read(entry));
      references.set(
        asset,
        manifest.packageId + ":" + entry.origin + ":" + entry.id,
      );
    }
  }
  function resolve(text) {
    assert.equal(typeof text, "string");
    for (let n = 0; n < 12; n++) {
      const before = text;
      text = text.replace(
        /\[LocalizedText ([^:\[\]]+):([^\[\]]+)\]/g,
        (_all, rawAsset, key) => {
          const asset = rawAsset.replace(/\\/g, "/");
          const values = strings.get(asset);
          assert(
            values && Object.hasOwn(values, key),
            "Declared actual language key " + asset + ":" + key,
          );
          return values[key];
        },
      );
      if (text === before) {
        break;
      }
    }
    assert(
      !/\[LocalizedText |\{\{i18n:/.test(text),
      "Resolved actual captured description",
    );
    return text;
  }
  function descriptionRefs(text) {
    return [...text.matchAll(/\[LocalizedText ([^:\[\]]+):([^\[\]]+)\]/g)]
      .map((match) => {
        const asset = match[1].replace(/\\/g, "/");
        assert(references.has(asset));
        return references.get(asset) + "#" + match[2];
      })
      .sort();
  }
  const shopEntry = manifest.entries.find(
    (entry) => entry.origin === scope && entry.id === "Data/Shops",
  );
  assert(shopEntry, "Actual native Shops definition");
  const triggerEntry = manifest.entries.find(
    (entry) => entry.origin === scope && entry.id === "Data/TriggerActions",
  );
  assert(triggerEntry, "Actual native item-use triggers");
  return {
    read,
    manifest,
    objects: read(objectEntry),
    shops: read(shopEntry),
    shopRef: manifest.packageId + ":" + shopEntry.origin + ":" + shopEntry.id,
    triggers: read(triggerEntry),
    triggerRef: manifest.packageId + ":" + scope + ":Data/TriggerActions",
    objectRef: manifest.packageId + ":" + scope + ":Data/Objects",
    resolve,
    descriptionRefs,
  };
}
function nativeRecipeBookDescription(itemId, captured, data) {
  const kinds = new Map(
    ["TerenRecipes", "BearRecipes", "SondraRecipes", "GunnarRecipes"].map(
      (id) => [
        "(O)MadDog.HashtagBearFam_" + id,
        id === "GunnarRecipes" ? "药剂" : "料理",
      ],
    ),
  );
  if (!kinds.has(itemId)) {
    return null;
  }
  assert(Array.isArray(captured.triggers), "Current TriggerActions list");
  const native = captured.triggers.filter(
    (row) =>
      row.Trigger === "spacechase0.SpaceCore_OnItemUsed" &&
      String(row.Condition)
        .split(",")
        .some((value) => {
          const terms = value.trim().split(/\s+/);
          return (
            terms.length === 3 &&
            terms[0] === "ITEM_ID" &&
            terms[1] === "Input" &&
            (terms[2].startsWith("(O)") ? terms[2] : "(O)" + terms[2]) ===
              itemId
          );
        }),
  );
  assert.equal(native.length, 1, "One explicit native BF book use action");
  const grants = new Set(
    (native[0].Actions || [])
      .filter((value) => value.startsWith("MarkCookingRecipeKnown Current "))
      .map((value) => value.split(/\s+/)[2]),
  );
  assert(grants.size > 0);
  for (const key of grants) {
    assert(
      data.recipes.some((row) => row.id === key),
      "Native grant names an actual cooking recipe",
    );
  }
  const effectId = JSON.stringify([
    "native-item-use",
    itemId,
    "spacechase0.SpaceCore_OnItemUsed",
  ]);
  const item = data.itemFacts.items.find((row) => row.id === itemId);
  const effect = item.effects.find((row) => row.id === effectId);
  assert(effect, "Current own use effect");
  assert.equal(
    effect.facts.find((row) => row.id === "recipe-count").value,
    grants.size,
  );
  const reference = captured.triggerRef + "#" + native[0].Id;
  assert(effect.sourceRefs.includes(reference));
  return {
    description:
      "阅读后学习" +
      grants.size +
      "份" +
      kinds.get(itemId) +
      "配方；使用后消耗1件。",
    reference,
    count: grants.size,
  };
}
try {
  assert.deepEqual(Object.keys(book.rawPayload).sort(), [
    "definitions",
    "pieces",
    "profiles",
  ]);
  assert.deepEqual(Object.keys(book.profiles).sort(), ["modded", "vanilla"]);
  for (const [profile, bundle] of Object.entries(book.profiles)) {
    const html = bundle.pages.cooking;
    const data = dataFrom(html);
    const facts = strictJSON(
      fs.readFileSync(
        path.join(build, profile, "work", "cooking-data.json"),
        "utf8",
      ),
    );
    const profileBundle = JSON.parse(
      fs.readFileSync(
        path.join(build, profile, "work", "profile-bundle.json"),
        "utf8",
      ),
    );
    const w = runtime(html);
    const M = w.GuideCookingModel;
    const S = w.CookingState;
    check(
      profile + ": actual inputs, script resources and current manifest",
      () => {
        assert.deepEqual(data, facts);
        assert.equal(profileBundle.pages.cooking, html);
        M.validate(data);
        assert(!Object.hasOwn(data, "schemaVersion"));
        assert(!Object.hasOwn(data.itemFacts, "schemaVersion"));
        assert.equal(
          data.profile,
          profile === "vanilla" ? "vanilla" : "modded",
        );
        assert(data.source && data.source.gameVersion && data.source.language);
        assert(data.items.length > 0 && data.recipes.length > 0);
        assert.equal(Object.keys(bundle.pages).length, 6);
        assert(!html.includes("C:\\Program Files"));
        return {
          items: data.items.length,
          recipes: data.recipes.length,
          source: data.source.id,
          inlineModelScripts: modules.length,
          profile: data.profile,
        };
      },
    );
    check(
      profile +
        ": identity, source Chinese, supported attributes and canonical ingredients",
      () => {
        const itemIds = new Set();
        const predicates = new Map();
        let specialCount = 0;
        let fractional = 0;
        let negative = 0;
        let invalidRecipes = 0;
        for (const item of data.items) {
          assert(item.id.startsWith("(O)"));
          assert(!itemIds.has(item.id));
          itemIds.add(item.id);
          assert(item.sourceRefs.length > 0);
          assert(
            !/\{\{i18n:|\[LocalizedText |\uFFFD/.test(item.name),
            "Resolved configured display name " + item.id,
          );
          for (const variant of item.variants) {
            assert(variant.sourceRefs.length > 0);
            for (const buff of variant.buffs) {
              assert(buff.sourceRefs.length > 0);
              assert(!/\{\{i18n:|\[LocalizedText |\uFFFD/.test(buff.label));
              if (buff.kind === "special") {
                specialCount++;
              }
              for (const value of Object.values(buff.attributes)) {
                if (!Number.isInteger(value)) {
                  fractional++;
                }
                if (value < 0) {
                  negative++;
                }
              }
            }
          }
        }
        for (const recipe of data.recipes) {
          assert(
            Number.isInteger(recipe.outputCount) && recipe.outputCount >= 1,
          );
          assert(recipe.sourceRefs.length > 0);
          for (const ingredient of recipe.ingredients) {
            if (predicates.has(ingredient.predicateId)) {
              assert.equal(
                ingredient.label,
                predicates.get(ingredient.predicateId),
                "A canonical predicate has a single configured label",
              );
            } else {
              predicates.set(ingredient.predicateId, ingredient.label);
            }
            assert(
              ingredient.candidateItemIds.length > 0,
              "Current recipe has explicit legal ingredient candidates",
            );
            assert(!/\{\{i18n:|\[LocalizedText |\uFFFD/.test(ingredient.label));
          }
          if (!recipe.isValid) {
            invalidRecipes++;
            assert(recipe.missingIngredients.length > 0);
            for (const missing of recipe.missingIngredients) {
              assert.equal(missing.count, null);
              const reverse = M.ingredientUses(data, missing.itemId).find(
                (row) => row.recipe?.id === recipe.id,
              );
              assert(reverse && reverse.direct && reverse.notCountable);
              assert(reverse.matchedIngredient.includes("原始配方未提供数量"));
              assert(!recipe.isValid);
            }
          }
        }
        for (const [shopId, label] of [
          ["Hospital", "哈维的诊所"],
          ["BooksellerTrade", "书摊老板"],
          ...(profile === "vanilla"
            ? []
            : [
                ["RSVPikaShop", "皮卡餐厅"],
                [
                  "FlashShifter.StardewValleyExpandedCP_SophiaLedger",
                  "索菲娅的订单簿",
                ],
              ]),
        ]) {
          const offers = data.acquisition.filter(
            (fact) => fact.shopId === shopId,
          );
          assert(offers.length, "Actual translated shop evidence " + shopId);
          for (const fact of offers) {
            assert.equal(fact.shopLabel, label);
            assert(fact.label.includes(label));
            assert(!fact.label.includes(shopId));
          }
        }
        assert(specialCount > 0);
        return {
          stableItems: itemIds.size,
          canonicalPredicates: predicates.size,
          specialCount,
          fractional,
          negative,
          invalidRecipes,
        };
      },
    );
    check(
      profile +
        ": captured descriptions, complete explicit selectors and native duplicate distinctions",
      () => {
        const captured = capturedDescriptions(profile);
        const ingredients = new Map(
          data.ingredientItems.map((item) => [item.id, item]),
        );
        const projection = M.project(data, S.defaults(data));
        const sources = new Map(
          data.sources.map((source) => [source.id, source.label]),
        );
        assert.equal(ingredients.size, data.ingredientItems.length);
        assert.equal(data.source.gameVersion, captured.manifest.gameVersion);
        assert.equal(data.source.language, captured.manifest.language);
        assert.equal(data.source.capturedAt, captured.manifest.capturedAt);
        const sceneDisplay = {
          "(O)590": [
            "古物点",
            "使用锄头挖掘的场景古物点，产物由地点挖掘规则决定。",
            "artifact-spot",
          ],
          "(O)SeedSpot": [
            "种子点",
            "使用锄头挖掘的场景种子点，可获得当前季节的浣熊种子。",
            "seed-spot",
          ],
          "(O)PotOfGold": [
            "金币罐",
            "场景中的可交互金币罐；开启后获得金币与小矮妖帽子。",
            "gold-pot",
          ],
          "(O)Cornucopia_SeaSaltRock": [
            "岩盐矿点",
            "可用镐开采的场景岩盐矿点，可获得海盐。",
            "stone-node",
          ],
        };
        for (const item of ingredients.values()) {
          const native = captured.objects[item.id.slice(3)];
          assert(
            native,
            "Description joins actual Objects by native ID " + item.id,
          );
          const original = native.Description || "";
          const resolved = captured.resolve(original);
          const scene = sceneDisplay[item.id];
          const nativeBook = nativeRecipeBookDescription(
            item.id,
            captured,
            data,
          );
          const expected = nativeBook
            ? nativeBook.description
            : scene
              ? scene[1]
              : item.id ===
                    "(O)MadDog.HashtagBearFam_EasyPerfectionRecipeBook" &&
                  resolved.startsWith("(no translation:")
                ? "原始来源尚未提供可用的中文说明。"
                : [
                      "(O)DriedFruit",
                      "(O)DriedMushrooms",
                      "(O)SmokedFish",
                    ].includes(item.id) && /\{\d+\}/.test(resolved)
                  ? "具体原料与说明随口味变化，请选择已收录口味。"
                  : item.id === "(O)SpecificBait"
                    ? resolved.replace("{0}", "指定鱼类")
                    : resolved;
          assert.equal(
            item.description,
            expected,
            "Current description equals its captured language value or explicit native-ID text adaptation " +
              item.id,
          );
          if (nativeBook) {
            assert(
              item.sourceRefs.includes(nativeBook.reference),
              "Corrected BF book description cites its actual native grants",
            );
          }
          if (scene) {
            assert.equal(item.name, scene[0]);
            assert.equal(item.sceneObject?.kind, scene[2]);
            assert(item.sceneObject.sourceRefs.length);
            assert(
              item.sceneObject.sourceRefs.every((ref) =>
                item.sourceRefs.includes(ref),
              ),
            );
            if (item.id === "(O)Cornucopia_SeaSaltRock") {
              assert(
                item.sceneObject.sourceRefs.some((ref) =>
                  ref.includes(
                    "Data/TriggerActions#Cornucopia_SeaSaltRock_Spawn",
                  ),
                ),
              );
            } else {
              assert(
                item.sceneObject.sourceRefs.some((ref) =>
                  ref.startsWith("evidence:game.object#"),
                ),
              );
            }
          }
          assert(
            item.sourceRefs.includes(
              captured.objectRef + "#" + item.id.slice(3),
            ),
          );
          for (const reference of captured.descriptionRefs(original)) {
            assert(
              item.sourceRefs.includes(reference),
              "Actual description reference " + reference,
            );
          }
          assert(!Object.hasOwn(item, "qualityId"));
          assert(!Object.hasOwn(item, "iconDataUrl"));
        }
        assert(
          !Object.hasOwn(projection.catalogue, "items"),
          "Retired raw item projection has no selector consumer",
        );
        for (const [key, raw] of [
          [
            "ingredientItems",
            projection.catalogue.ingredientItems.map(
              (item) =>
                ingredients.get(item.id) ||
                data.items.find((value) => value.id === item.id),
            ),
          ],
          [
            "exclusionItems",
            data.items.filter((item) =>
              item.variants.some((variant) =>
                variant.buffs.some((buff) => buff.duration.kind !== "none"),
              ),
            ),
          ],
        ]) {
          const actual = projection.catalogue[key];
          assert.equal(actual.length, raw.length);
          assert.equal(
            new Set(actual.map((item) => item.id)).size,
            actual.length,
          );
          assert.deepEqual(
            plain(actual.map((item) => item.id)),
            plain(raw.map((item) => item.id)),
          );
          for (let n = 0; n < actual.length; n++) {
            const item = actual[n];
            const source = raw[n];
            assert(source);
            assert.deepEqual(
              Object.keys(item).sort(),
              [
                "id",
                "label",
                "description",
                "sourceLabel",
                "disambiguationId",
              ].sort(),
            );
            assert.equal(item.label, source.name);
            assert.equal(item.description, source.description);
            assert.equal(item.sourceLabel, sources.get(source.contentPack));
            const duplicate = raw.some(
              (other) =>
                other.id !== source.id &&
                other.name === source.name &&
                other.contentPack === source.contentPack &&
                other.description === source.description,
            );
            assert.equal(
              item.disambiguationId,
              duplicate ? source.id : null,
              "Only still-identical native display metadata needs a numbered hint",
            );
          }
        }
        for (const [first, second] of [
          ["(O)176", "(O)180"],
          ["(O)174", "(O)182"],
          ...(profile === "vanilla"
            ? []
            : [
                [
                  "(O)EastScarp_PheasantEgg_female",
                  "(O)EastScarp_PheasantEgg_male",
                ],
              ]),
        ]) {
          const left = ingredients.get(first);
          const right = ingredients.get(second);
          assert(left && right);
          assert.equal(left.name, right.name);
          assert.notEqual(left.description, right.description);
          for (const id of [first, second]) {
            const option = projection.catalogue.ingredientItems.find(
              (item) => item.id === id,
            );
            assert(option);
            assert.equal(option.disambiguationId, null);
            assert.equal(
              option.label,
              ingredients.get(id).name,
              "Configured gold-colored names never imply a gold-quality variant",
            );
          }
        }
        const pepperIds =
          profile === "vanilla"
            ? []
            : [
                "BellPepper",
                "BellPepperGreen",
                "BellPepperOrange",
                "BellPepperYellow",
              ].map((id) => "(O)Cornucopia_" + id);
        assert.deepEqual(
          plain(
            projection.catalogue.ingredientItems
              .filter((item) => item.disambiguationId !== null)
              .map((item) => item.id),
          ).sort(),
          [...pepperIds].sort(),
          "The exact four same-source same-description peppers keep all native records",
        );
        if (pepperIds.length) {
          const peppers = pepperIds.map((id) => ingredients.get(id));
          assert(peppers.every(Boolean));
          assert.equal(
            new Set(
              peppers.map((item) =>
                JSON.stringify([item.name, item.contentPack, item.description]),
              ),
            ).size,
            1,
          );
        }
        const columns = S.columnDefinitions(data, "ingredients");
        assert.equal(
          columns.find((column) => column.id === "relation").label,
          "原料用法",
        );
        assert.equal(
          columns.find((column) => column.id === "matchedIngredient").label,
          "配方中使用的原料",
        );
        const eggUses = M.ingredientUses(data, "(O)176");
        assert(eggUses.some((row) => row.direct));
        assert(eggUses.some((row) => !row.direct));
        for (const row of eggUses) {
          assert.equal(
            row.relation,
            row.direct ? "配方直接需要此原料" : "需先做成其他原料",
          );
          assert.equal(typeof row.matchedIngredient, "string");
          assert(row.matchedIngredient.length);
        }
        return {
          currentDataSchema: 13,
          capturedDescriptions: ingredients.size,
          selectorFields: 5,
          ingredientOptions: projection.catalogue.ingredientItems.length,
          exclusionOptions: projection.catalogue.exclusionItems.length,
          nativeResidualIds: pepperIds,
          configuredNamesUnchanged: true,
          explicitRelationshipLabels: true,
        };
      },
    );
    check(
      profile + ": native shop directory and explicit source identities",
      () => {
        const native = capturedDescriptions(profile);
        const identities = new Set();
        const shops = new Set();
        let facts = 0;
        let shopFacts = 0;
        for (const [itemId, rows] of Object.entries(data.ingredientSources)) {
          for (const source of rows) {
            assert.deepEqual(
              Object.keys(source).sort(),
              [
                "id",
                "kind",
                "shopId",
                "contentPacks",
                "label",
                "details",
                "sourceRefs",
                ...(source.kind === "shop"
                  ? [
                      "offerId",
                      "itemVariant",
                      "supplyKind",
                      "tradeItemId",
                      "tradeItemCount",
                    ]
                  : source.kind === "animal"
                    ? ["animalId", "productItemId"]
                    : source.kind === "machine"
                      ? ["machineId", "outputVariants", "production"]
                      : []),
              ].sort(),
            );
            assert(
              !identities.has(source.id),
              "Every source fact retains a unique native identity",
            );
            identities.add(source.id);
            facts++;
            if (source.kind === "shop") {
              assert.equal(typeof source.shopId, "string");
              assert(
                source.offerId === null ||
                  (typeof source.offerId === "string" && source.offerId.length),
              );
              if (source.offerId !== null) {
                const offers = native.shops[source.shopId]?.Items;
                assert(Array.isArray(offers));
                const offer = offers.find(
                  (offer) => offer.Id === source.offerId,
                );
                assert(
                  offer,
                  "Native offerId matches the captured shop record",
                );
                if (source.itemVariant !== null) {
                  assert.equal(
                    source.itemVariant.quality,
                    Math.max(0, offer.Quality ?? -1),
                    "Current scope quality comes from the native offer",
                  );
                }
              }
              assert(
                Object.hasOwn(native.shops, source.shopId),
                "Source shopId joins the actual native Shops snapshot",
              );
              assert(
                source.sourceRefs.some((ref) =>
                  ref.startsWith(native.shopRef + "#" + source.shopId + "/"),
                ),
                "Native shop provenance remains explicit",
              );
              assert(
                ["fixed", "conditional", "random"].includes(source.supplyKind),
              );
              assert(source.label.trim());
              assert.notEqual(source.label, "商店");
              assert(
                !source.label.includes("购买原料"),
                "A shop heading is the actual shop display name, separate from supply facts",
              );
              shops.add(source.shopId);
              shopFacts++;
            } else {
              assert.equal(
                source.shopId,
                null,
                "A non-shop fact has explicit null shopId",
              );
            }
          }
        }
        assert(facts > 0 && shopFacts > 0 && shops.size > 1);
        return {
          sourceFacts: facts,
          nativeShopFacts: shopFacts,
          nativeShops: shops.size,
          flatIdentitiesPreserved: true,
        };
      },
    );
    check(profile + ": readable recipe-learning conditions", () => {
      assert.deepEqual(
        data,
        facts,
        "Learning checks read the actual complete same-batch data",
      );
      assert.equal(profileBundle.pages.cooking, html);
      const captured = capturedDescriptions(profile);
      const nativeScope = profile === "vanilla" ? "game" : "content";
      const entry = captured.manifest.entries.find(
        (row) => row.origin === nativeScope && row.id === "Data/TriggerActions",
      );
      const triggerValues = entry ? captured.read(entry) : [];
      const triggers = new Map(
        Array.isArray(triggerValues)
          ? triggerValues.map((row) => [row.Id, row])
          : Object.entries(triggerValues),
      );
      const recipes = new Map(
        data.recipes.map((recipe) => [recipe.id, recipe]),
      );
      const seen = new Set();
      const types = { bookAccessibility: 0, extended: 0, sveAlternative: 0 };
      const affectedIds = new Set();
      const forbidden =
        /Recipe Book Accessibility|WorldTraveler_Extended|HasMod\||\{\{|\b(?:True|False)\b|[A-Za-z_][A-Za-z_ ]*\s*=\s*(?:true|false)/;
      const extended =
        "需开启料理配方的「环球美食家」，启用更多作物的扩展作物包、扩展树包和草药包，并安装更多花卉、工匠设备。";
      for (const unlock of data.unlocks) {
        assert(!seen.has(unlock.id));
        seen.add(unlock.id);
        assert(
          recipes.has(unlock.recipeId),
          "Learning uses a current native recipe ID",
        );
        assert(
          !forbidden.test(unlock.label + "；" + unlock.conditionLabel),
          "No raw configuration key, boolean or CP expression is displayed " +
            unlock.recipeId,
        );
        const patches = unlock.condition.contentPatches || [];
        const when = (key) =>
          patches.some((patch) => Object.hasOwn(patch.when || {}, key));
        const unconditional = patches.some(
          (patch) => !Object.keys(patch.when || {}).length,
        );
        for (const patch of patches) {
          for (const key of [
            "Recipe Book Accessibility",
            "WorldTraveler_Extended",
            "HasMod|contains=FlashShifter.StardewValleyExpandedCP",
          ]) {
            if (Object.hasOwn(patch.when || {}, key)) {
              assert.equal(
                patch.when[key],
                true,
                "Native conditional evidence remains its original boolean",
              );
            }
          }
        }
        if (when("Recipe Book Accessibility")) {
          types.bookAccessibility++;
          affectedIds.add(unlock.recipeId);
          assert(
            unconditional,
            "The original book action also exists without the presentation replacement",
          );
          const terms = [
            ...String(unlock.condition.query).matchAll(
              /(?:^|,)\s*ITEM_ID\s+Input\s+(\S+)/g,
            ),
          ];
          assert.equal(terms.length, 1);
          const rawId = terms[0][1];
          const itemId = rawId.startsWith("(O)") ? rawId : "(O)" + rawId;
          const object = captured.objects[itemId.slice(3)];
          assert(object, "A real native input object supplies the book label");
          const nativeAction = triggers.get(unlock.condition.entryId);
          assert(nativeAction);
          assert.equal(
            nativeAction.Trigger,
            "spacechase0.SpaceCore_OnItemUsed",
          );
          assert.equal(
            unlock.condition.query,
            nativeAction.Condition,
            "Native input query is preserved in structured evidence",
          );
          const actions = nativeAction.Actions || [nativeAction.Action];
          assert(
            actions.includes(
              "MarkCookingRecipeKnown Current " + unlock.recipeId + " true",
            ),
            "The native action truly teaches this recipe",
          );
          const originalName = captured.resolve(
            object.DisplayName || object.Name,
          );
          const itemName =
            itemId === "(O)MadDog.HashtagBearFam_EasyPerfectionRecipeBook" &&
            originalName.startsWith("(no translation:")
              ? "配方书（中文名称待补充）"
              : originalName;
          assert.equal(unlock.label, "使用「" + itemName + "」学习");
          assert.equal(
            unlock.conditionLabel,
            "",
            "Presentation replacement and duplicate input text are absent",
          );
        }
        if (when("WorldTraveler_Extended")) {
          types.extended++;
          affectedIds.add(unlock.recipeId);
          assert(!unconditional);
          assert(
            unlock.conditionLabel.includes(extended),
            "The real extended-content requirement remains readable " +
              unlock.recipeId,
          );
        }
        if (when("HasMod|contains=FlashShifter.StardewValleyExpandedCP")) {
          types.sveAlternative++;
          affectedIds.add(unlock.recipeId);
          assert(unconditional);
          assert.equal(unlock.recipeId, "Cornucopia_RoyalHoneyToast");
          assert.equal(
            unlock.conditionLabel,
            "",
            "The SVE portrait alternative does not become a learning gate",
          );
        }
      }
      assert.deepEqual(
        types,
        profile === "vanilla"
          ? { bookAccessibility: 0, extended: 0, sveAlternative: 0 }
          : { bookAccessibility: 245, extended: 21, sveAlternative: 1 },
      );
      assert.equal(affectedIds.size, profile === "vanilla" ? 0 : 267);
      let sourceLearningDetails = 0;
      for (const rows of Object.values(data.ingredientSources)) {
        for (const source of rows) {
          for (const detail of source.details) {
            if (detail.id === "learning") {
              sourceLearningDetails++;
              assert(
                !forbidden.test(detail.value),
                "Derived ingredient sources do not reintroduce raw learning conditions",
              );
            }
          }
        }
      }
      if (profile !== "vanilla") {
        const recipe = recipes.get("Cornucopia_NigiriSushi");
        const item = data.items.find((item) => item.id === recipe.outputItemId);
        assert(
          item.variants.some(
            (variant) =>
              variant.preservedItemId ===
                "(O)FlashShifter.StardewValleyExpandedCP_Turretfish" &&
              variant.qualityId === "0",
          ),
          "The reported example remains its actual native fish flavor variant",
        );
      }
      return {
        unlocks: data.unlocks.length,
        affectedNativeRecipes: affectedIds.size,
        ...types,
        sourceLearningDetails,
        rawEvidencePreserved: true,
        allVisibleLearningLabelsReadable: true,
      };
    });
    const step = (id) => {
      const item = data.items.find((item) => item.id === id);
      assert(item, "Required current evidence item " + id);
      return {
        itemId: id,
        variantId: item.variants.find((variant) => variant.qualityId === "0")
          .id,
      };
    };
    const eat = (ids) => M.evaluateSequence(data, ids.map(step));
    check(
      profile + ": independent vanilla consumer regressions in actual model",
      () => {
        const coffee = eat(["(O)395"]);
        assert.equal(coffee.attributes.Speed, 1);
        assert.equal(coffee.ordinaryDuration, 84000);
        const ink = eat(["(O)921"]);
        assert.equal(ink.attributes.MiningLevel, 1);
        assert.equal(ink.ordinaryDuration, 280000);
        assert.equal(
          ink.specialEffects.find((buff) => buff.id === "28").duration
            .milliseconds,
          180000,
        );
        const after = eat(["(O)921", "(O)226"]);
        assert(after.activeBuffs.some((buff) => buff.id === "28"));
        assert.equal(
          after.activeBuffs.find((buff) => buff.id === "food").sourceItemId,
          "(O)226",
        );
        const noBuff = data.items.find(
          (item) =>
            item.variants[0].buffs.length === 0 &&
            item.variants[0].actions.length === 0,
        );
        assert(noBuff);
        const retained = eat(["(O)921", "(O)395", noBuff.id]);
        assert.deepEqual(
          plain(retained.activeBuffs.map((buff) => buff.id)).sort(),
          ["28", "drink", "food"],
        );
        const coexist = eat(["(O)772", "(O)879"]);
        assert.deepEqual(plain(coexist.activeBuffs.map((buff) => buff.id)), [
          "23",
          "24",
        ]);
        assert.equal(
          M.scenarioEffects(coexist.activeBuffs, {
            location: "mine",
            dangerous: false,
          })[0].spawnMultiplier,
          1,
        );
        assert.equal(
          M.scenarioEffects(coexist.activeBuffs, {
            location: "mine",
            dangerous: true,
          })[0].spawnMultiplier,
          2,
        );
        const full = eat(["(O)773"]);
        assert.equal(full.nominalRecovery.healthFull, true);
        assert.equal(full.nominalRecovery.healthUnknown, false);
        return {
          coffee84000ms: true,
          inkOrdinary280000ms: true,
          inkSpecial180000ms: true,
          noBuffSupply: noBuff.id,
          independent23and24: true,
          fullHealthAction: true,
        };
      },
    );
    if (profile !== "vanilla") {
      check(
        profile +
          ": complete medication groups, replacement and live regeneration",
        () => {
          const third = "(O)MadDog.HashtagBearFam_GunnarThirdPotion";
          const remedy = "(O)MadDog.HashtagBearFam_GunnarRemedyAll";
          for (const ids of [
            [third, remedy],
            [remedy, third],
          ]) {
            const value = eat(ids);
            assert.deepEqual(
              plain({
                luck: value.attributes.LuckLevel,
                speed: value.attributes.Speed,
                defense: value.attributes.Defense,
                attack: value.attributes.Attack,
              }),
              { luck: 6, speed: 2, defense: 2, attack: 2 },
            );
          }
          const coffee = eat([third, remedy, "(O)395"]);
          assert.deepEqual(
            plain({
              luck: coffee.attributes.LuckLevel,
              speed: coffee.attributes.Speed,
              defense: coffee.attributes.Defense,
              attack: coffee.attributes.Attack,
            }),
            { luck: 6, speed: 1, defense: 0, attack: 0 },
          );
          const food = eat([third, remedy, "(O)226"]);
          assert.equal(
            food.activeBuffs.find((buff) => buff.id === "food").sourceItemId,
            "(O)226",
          );
          assert.equal(
            food.activeBuffs.find((buff) => buff.id === "drink").sourceItemId,
            third,
          );
          assert.equal(Medication.drink.length, 30);
          assert.equal(Medication.food.length, 7);
          assert.equal(new Set(Medication.all).size, 43);
          const actualMedicineIds = data.items
            .filter((item) => item.kindId === "medicine")
            .map((item) => item.id)
            .sort();
          assert.deepEqual(
            actualMedicineIds,
            [...Medication.all].sort(),
            "All current medicine sources, including four untagged SVE medicines",
          );
          for (const id of Medication.drink) {
            assert.deepEqual(
              plain(eat([id]).activeBuffs.map((buff) => buff.id)),
              ["drink"],
            );
            const value = eat([id, "(O)395"]);
            assert.equal(
              value.activeBuffs.find((buff) => buff.id === "drink")
                .sourceItemId,
              "(O)395",
            );
            assert.deepEqual(plain(value.regen), {
              healthPerSecond: 0,
              energyPerSecond: 0,
            });
          }
          for (const id of Medication.food) {
            assert.deepEqual(
              plain(eat([id]).activeBuffs.map((buff) => buff.id)),
              ["food"],
            );
            assert.equal(
              eat([id, "(O)226"]).activeBuffs.find((buff) => buff.id === "food")
                .sourceItemId,
              "(O)226",
            );
          }
          for (const { id, buffId } of Medication.independent) {
            assert.deepEqual(
              plain(eat([id]).activeBuffs.map((buff) => buff.id)),
              [buffId],
            );
          }
          for (const id of Medication.noBuff) {
            assert.equal(eat([id]).activeBuffs.length, 0);
          }
          for (const expected of Medication.negativeRecovery) {
            const facts = data.items
              .find((item) => item.id === expected.id)
              .variants.find((variant) => variant.qualityId === "0");
            for (const key of ["energy", "health"]) {
              if (Object.hasOwn(expected, key)) {
                assert.equal(facts[key], expected[key]);
              }
            }
          }
          for (const first of Medication.regeneration) {
            const value = eat([first.id]);
            assert.deepEqual(plain(value.regen), {
              healthPerSecond: first.healthPerSecond,
              energyPerSecond: first.energyPerSecond,
            });
            assert.equal(value.ordinaryDuration, first.milliseconds);
            for (const second of Medication.regeneration) {
              const next = eat([first.id, second.id]);
              assert.deepEqual(plain(next.regen), {
                healthPerSecond: second.healthPerSecond,
                energyPerSecond: second.energyPerSecond,
              });
              assert.equal(next.ordinaryDuration, second.milliseconds);
            }
          }
          assert(
            eat(["(O)351"]).actions.some(
              (action) =>
                action.kind === "clear-status" &&
                action.statusId === "exhausted",
            ),
          );
          assert(
            eat(["(O)DN.SnS_ReturnPotion"]).actions.some(
              (action) =>
                action.kind === "warp" && action.destinationId === "Farm",
            ),
          );
          assert(data.sources.some((source) => source.id === "CR"));
          return {
            allCurrentMedicineSources: Medication.all.length,
            drink: 30,
            food: 7,
            noBuff: 4,
            independent: 2,
            bothOrders: true,
            coffeeReplacesDrink: true,
            foodReplacesFood: true,
            regenerationItems: 8,
            regenerationOrderedPairs: 64,
            returnAction: true,
            CRSource: true,
          };
        },
      );
    }
    check(
      profile +
        ": actual state, all legal quality rows, source projection and raw semantic sort",
      () => {
        const defaults = S.defaults(data);
        assert.equal(defaults.schemaVersion, 8);
        assert.deepEqual(
          plain(defaults.filters.sources),
          data.sources.map((row) => row.id),
        );
        assert.deepEqual(plain(defaults.filters.attributeIds), [
          ...data.attributes.map((row) => row.id),
          "regenHealth",
          "regenEnergy",
        ]);
        assert.deepEqual(plain(defaults.pairing), {
          attributeIds: [],
          attributeWeights: {},
          minimumDurationHours: 0,
          excludedItemIds: [],
          excludedVariantIds: [],
        });
        assert(!Object.hasOwn(defaults, "qualityId"));
        assert.deepEqual(Object.keys(defaults.recipe), ["ingredientId"]);
        assert.deepEqual(plain(S.tableIds), [
          "catalogue",
          "ingredients",
          "pairingCandidates",
        ]);
        const rows = M.query(data, {}, ["attr:Speed", -1]);
        for (let n = 1; n < rows.length; n++) {
          assert(rows[n - 1].attributes.Speed >= rows[n].attributes.Speed);
        }
        assert.equal(rows.length, new Set(rows.map((row) => row.id)).size);
        const expected = data.items.flatMap((item) =>
          item.variants.map((variant) => ({ item, variant })),
        );
        assert.equal(
          rows.length,
          expected.length,
          "Every legal quality and taste is a separate sortable row",
        );
        let gold = 0;
        let flavors = 0;
        for (const { item, variant } of expected) {
          const row = rows.find(
            (row) => row.item.id === item.id && row.variant.id === variant.id,
          );
          assert(row);
          assert.equal(row.price, variant.price);
          assert.equal(row.energy, variant.energy);
          assert.equal(row.health, variant.health);
          assert.equal(
            row.name,
            (variant.name || item.name) +
              (variant.qualityId === "0"
                ? ""
                : "（" + data.labels.qualities[variant.qualityId] + "）"),
          );
          assert(Object.hasOwn(variant, "qualitySource"));
          if (variant.qualityId === "2") {
            gold++;
            assert(
              variant.qualitySource &&
                typeof variant.qualitySource.ruleId === "string",
            );
          }
          if (variant.flavorType) {
            flavors++;
          }
        }
        const egg = data.items.find((item) => item.id === "(O)194");
        const eggGold = egg.variants.find(
          (variant) => variant.qualityId === "2",
        );
        assert(eggGold);
        assert.deepEqual(plain(eggGold.qualitySource), {
          ruleId: "game.CraftingPage.qi-seasoning",
          ingredientItemId: "(O)917",
          ingredientCount: 1,
          countUnit: "craft",
        });
        assert(
          M.ingredientUses(data, "(O)917").some(
            (row) => row.variant.qualityId === "2",
          ),
          "Real gold cooking consumes one Qi seasoning per craft",
        );
        assert.equal(M.query(data, { sources: [] }).length, 0);
        assert.equal(M.query(data, { attributeIds: [] }).length, 0);
        const speed = M.query(data, { attributeIds: ["Speed"] });
        assert(
          speed.length && speed.every((row) => row.attributes.Speed !== 0),
        );
        const legal = S.patch(data, defaults, {
          filters: { sources: [] },
          pairing: { attributeIds: ["Speed"], attributeWeights: { Speed: 3 } },
        });
        assert.equal(M.project(data, legal, null).rows.length, 0);
        assert.deepEqual(plain(S.normalize(data, legal).pairing.attributeIds), [
          "Speed",
        ]);
        assert.deepEqual(
          plain(S.normalize(data, legal).pairing.attributeWeights),
          { Speed: 3 },
        );
        for (const weight of [
          0,
          -1,
          1.5,
          "2",
          null,
          Number.MAX_SAFE_INTEGER + 1,
        ]) {
          assert.deepEqual(
            plain(
              S.patch(data, defaults, {
                pairing: {
                  attributeIds: ["Speed"],
                  attributeWeights: { Speed: weight, LuckLevel: 7, unknown: 8 },
                },
              }).pairing.attributeWeights,
            ),
            { Speed: 1 },
          );
        }
        assert.equal(
          w.CookingStorage.create({
            storage: {
              getItem() {
                return null;
              },
              setItem() {},
            },
            data,
            state: S,
          }).key,
          "stardew-guide-cooking-v8:" + data.profile,
        );
        return {
          currentPreferenceSchema: 8,
          currentDataSchema: 9,
          emptySource: true,
          emptyAttributes: true,
          stableRawSort: rows.length,
          goldRows: gold,
          flavorRows: flavors,
          currentPreferencesPreserved: true,
        };
      },
    );
    check(
      profile +
        ": independently expected all targets, no-buff exclusions and complete weighted matching",
      () => {
        const speed = M.findCombinations(data, { attributeIds: ["Speed"] });
        const luck = M.findCombinations(data, { attributeIds: ["LuckLevel"] });
        const speedMaximum = speed.rows.reduce(
          (maximum, row) => Math.max(maximum, row.attributes.Speed),
          -Infinity,
        );
        const luckMaximum = luck.rows.reduce(
          (maximum, row) => Math.max(maximum, row.attributes.LuckLevel),
          -Infinity,
        );
        assert.equal(
          speedMaximum,
          profile === "vanilla" ? 2 : 11,
          "Native food/drink maxima independently read from game Buff facts",
        );
        assert.equal(
          luckMaximum,
          profile === "vanilla" ? 7 : 14,
          "Native lucky food and drink maxima include legal gold facts",
        );
        for (const [result, id] of [
          [speed, "Speed"],
          [luck, "LuckLevel"],
        ]) {
          assert.deepEqual(Object.keys(result), ["rows"]);
          for (const row of result.rows) {
            assert.deepEqual(
              Object.keys(row).sort(),
              [
                "id",
                "name",
                "sourceSteps",
                "sourceLabel",
                "kindLabel",
                "attributes",
                "regen",
                "ordinaryDuration",
                "durationStatus",
                "notes",
                "weightedScore",
              ].sort(),
            );
            assert.equal(row.weightedScore, row.attributes[id]);
            assert(!Object.hasOwn(row, "rank"));
            assert(!Object.hasOwn(row, "primaryGap"));
          }
          const sources = new Map();
          for (const row of result.rows) {
            for (const step of row.sourceSteps) {
              sources.set(step.variantId, step);
            }
          }
          for (const step of sources.values()) {
            assert(
              M.evaluateSequence(data, [step]).activeBuffs.length > 0,
              "No-buff recovery/action supplies do not enter target recommendations",
            );
          }
        }
        assert(
          speed.rows.some(
            (row) =>
              row.sourceSteps.length === 1 &&
              row.sourceSteps[0].itemId === "(O)395",
          ),
          "The dominated, lower-Speed single coffee remains a real match",
        );
        const excluded = speed.rows[0].sourceSteps[0];
        const withoutVariant = M.findCombinations(data, {
          attributeIds: ["Speed"],
          excludedVariantIds: [excluded.variantId],
        });
        const withoutItem = M.findCombinations(data, {
          attributeIds: ["Speed"],
          excludedItemIds: [excluded.itemId],
        });
        assert(
          withoutVariant.rows.every((row) =>
            row.sourceSteps.every(
              (step) => step.variantId !== excluded.variantId,
            ),
          ),
        );
        assert(
          withoutItem.rows.every((row) =>
            row.sourceSteps.every((step) => step.itemId !== excluded.itemId),
          ),
        );
        assert.throws(
          () => M.findCombinations(data, { attributeIds: [] }),
          /selected attributes/,
        );
        for (const value of [
          0,
          -1,
          1.5,
          "2",
          null,
          Number.MAX_SAFE_INTEGER + 1,
        ]) {
          assert.throws(
            () =>
              M.findCombinations(data, {
                attributeIds: ["Speed"],
                attributeWeights: { Speed: value },
              }),
            /weight/i,
          );
        }
        assert.throws(
          () =>
            M.findCombinations(data, {
              attributeIds: ["Speed"],
              attributeWeights: { LuckLevel: 1 },
            }),
          /weight/i,
        );
        return {
          speedMaximum,
          luckMaximum,
          allMatches: true,
          compactFields: 11,
          dominatedMatches: true,
          stableVariantAndItemExclusion: true,
          noBuffSources: true,
          emptyTargets: true,
          invalidWeightsRejected: true,
        };
      },
    );
    check(
      profile +
        ": independent native weighted two and three target complete-set oracle",
      () => {
        const wine =
          "(O)FlashShifter.StardewValleyExpandedCP_Aged_Blue_Moon_Wine";
        const allowed = [
          "(O)226",
          "(O)279",
          "(O)395",
          ...(profile === "vanilla" ? [] : [wine]),
        ];
        const allowedSet = new Set(allowed);
        const excludedItemIds = data.items
          .filter((item) => !allowedSet.has(item.id))
          .map((item) => item.id);
        const native = (id, quality = "0") => {
          const item = data.items.find((item) => item.id === id);
          const variant = item?.variants.find(
            (variant) => variant.qualityId === quality,
          );
          assert(variant, "Native oracle variant " + id + "/" + quality);
          return { itemId: id, variantId: variant.id };
        };
        const foods = [
          native("(O)226"),
          native("(O)226", "2"),
          native("(O)279"),
        ];
        const drinks = [
          native("(O)395"),
          ...(profile === "vanilla" ? [] : [native(wine)]),
        ];
        const key = (steps) =>
          JSON.stringify(steps.map((step) => step.variantId).sort());
        const nativeFacts = {
          "(O)226|quality:0": { LuckLevel: 1, Speed: 1, Attack: 0 },
          "(O)226|quality:2": { LuckLevel: 2, Speed: 1, Attack: 0 },
          "(O)279|quality:0": { LuckLevel: 5, Speed: 1, Attack: 5 },
          "(O)395|quality:0": { LuckLevel: 0, Speed: 1, Attack: 0 },
          [wine + "|quality:0"]: { LuckLevel: 7, Speed: 0, Attack: 0 },
        };
        const expected = (foodRows) =>
          foodRows.flatMap((food) => [
            [food],
            ...drinks.map((drink) => [food, drink]),
          ]);
        const cases = [];
        for (const attributeIds of [
          ["LuckLevel", "Speed"],
          ["LuckLevel", "Speed", "Attack"],
        ]) {
          const expectedSteps = expected(
            attributeIds.length === 2 ? foods : [foods[2]],
          );
          const expectedKeys = expectedSteps.map(key).sort();
          const scores = [];
          let previous = null;
          for (const attributeWeights of [
            Object.fromEntries(attributeIds.map((id) => [id, 1])),
            Object.fromEntries(
              attributeIds.map((id) => [id, id === "LuckLevel" ? 10 : 1]),
            ),
            Object.fromEntries(
              attributeIds.map((id) => [id, id === "Speed" ? 10 : 1]),
            ),
          ]) {
            const expectedScores = new Map(
              expectedSteps.map((steps) => [
                key(steps),
                steps.reduce(
                  (sum, step) =>
                    sum +
                    attributeIds.reduce(
                      (total, id) =>
                        total +
                        nativeFacts[step.variantId][id] * attributeWeights[id],
                      0,
                    ),
                  0,
                ),
              ]),
            );
            const result = M.findCombinations(data, {
              attributeIds,
              attributeWeights,
              excludedItemIds,
            });
            const keys = plain(
              result.rows.map((row) => key(row.sourceSteps)),
            ).sort();
            assert.deepEqual(
              keys,
              expectedKeys,
              "Every independently enumerated native food/drink match remains, including lower and dominated values",
            );
            assert(
              result.rows.every((row) =>
                attributeIds.every((id) => row.attributes[id] > 0),
              ),
              "All selected targets are simultaneously positive",
            );
            assert.equal(new Set(keys).size, keys.length);
            if (previous) {
              assert.deepEqual(
                keys,
                previous,
                "Weights change ordering, never membership",
              );
            }
            previous = keys;
            for (let index = 0; index < result.rows.length; index++) {
              const row = result.rows[index];
              assert.equal(
                row.weightedScore,
                expectedScores.get(key(row.sourceSteps)),
                "Score uses hand-written native Buff facts and explicit integer weights",
              );
              if (index) {
                const prior = result.rows[index - 1];
                assert(prior.weightedScore >= row.weightedScore);
                if (prior.weightedScore === row.weightedScore) {
                  assert(
                    prior.id < row.id,
                    "Equal scores use native stable ID ascending",
                  );
                }
              }
            }
            scores.push(
              new Map(
                result.rows.map((row) => [
                  key(row.sourceSteps),
                  row.weightedScore,
                ]),
              ),
            );
            cases.push({
              attributeIds: [...attributeIds],
              attributeWeights,
              matches: keys.length,
            });
          }
          if (attributeIds.length === 2) {
            const candy = key([foods[2]]);
            const goldCoffee = key([foods[1], drinks[0]]);
            assert(scores[0].get(candy) > scores[0].get(goldCoffee));
            assert(
              scores[2].get(candy) < scores[2].get(goldCoffee),
              "Higher Speed weight reverses two real native alternatives",
            );
          }
        }
        return {
          nativeItemIds: allowed,
          cases,
          allSelectedPositive: true,
          dominatedAndLowerValuesRetained: true,
          weightsOnlySort: true,
          independentNativeScore: true,
          realOrderReversal: true,
        };
      },
    );
    check(
      profile + ": independent default columns and actual ingredient catalogue",
      () => {
        const catalogue = [
          "comparison",
          "name",
          "recipes",
          "kind",
          "effects",
          "price",
          "health",
          "energy",
          "ordinaryDuration",
          "attr:LuckLevel",
          "attr:Speed",
        ];
        const production = [
          "name",
          "ingredients",
          "outputCount",
          "kind",
          "productionKindLabel",
          "source",
        ];
        assert.deepEqual(
          plain(
            S.columnDefinitions(data, "catalogue")
              .slice(0, catalogue.length)
              .map((column) => column.id),
          ),
          catalogue,
        );
        for (const table of ["ingredients"]) {
          assert.deepEqual(
            plain(
              S.columnDefinitions(data, table)
                .slice(0, production.length)
                .map((column) => column.id),
            ),
            production,
          );
        }
        for (const table of S.tableIds) {
          assert(
            !S.columnDefinitions(data, table).some((column) =>
              column.id.startsWith("special:"),
            ),
            "Special identities share one effects column, without one column per identity",
          );
        }
        const pairColumns = S.columnDefinitions(data, "pairingCandidates").map(
          (column) => column.id,
        );
        assert(pairColumns.includes("weightedScore"));
        for (const id of ["rank", "primaryGap"]) {
          assert(!pairColumns.includes(id));
        }
        assert.deepEqual(plain(S.defaults(data).sorts.pairingCandidates), [
          "weightedScore",
          -1,
        ]);
        for (const id of [
          "cooking-pair-find",
          "cooking-query-cancel",
          "cooking-pair-primary",
          "cooking-pair-target-picker",
        ]) {
          assert(
            !html.includes('id="' + id + '"'),
            "Retired target/query controls leave actual HTML: " + id,
          );
        }
        for (const id of [
          "cooking-control-groups",
          "cooking-pair-exclude-panel",
          "cooking-pair-configure",
          "cooking-pair-config-picker",
          "cooking-pair-config-panel",
          "cooking-pair-config-more",
          "cooking-pair-config-advanced",
          "cooking-pair-config-apply",
          "cooking-pair-config-reset",
          "cooking-ingredient-query",
          "cooking-ingredient-prompt",
          "cooking-ingredient-results",
          "cooking-pair-required-prompt",
          "cooking-pairing-results",
        ]) {
          assert(html.includes('id="' + id + '"'));
        }
        const stored = w.CookingStorage;
        assert(stored);
        for (const id of [
          "cooking-recipes",
          "cooking-recipes-table",
          "cooking-pair-config-dialog",
          "cooking-pair-config-close",
          "cooking-pair-config-error",
          "cooking-clear-pairing",
        ]) {
          assert(
            !html.includes('id="' + id + '"'),
            "Retired page and modal controls leave actual HTML: " + id,
          );
        }
        assert(!html.includes("stardew-guide-cooking-v4:"));
        assert(!html.includes("stardew-guide-cooking-v3:"));
        assert(html.includes("stardew-guide-cooking-v8:"));
        const projection = M.project(data, S.defaults(data));
        const ids = new Set();
        for (const recipe of projection.data.recipes) {
          for (const input of recipe.ingredients) {
            for (const id of input.candidateItemIds) {
              ids.add(id);
            }
          }
        }
        for (const recipe of projection.data.recipes) {
          for (const missing of recipe.missingIngredients || []) {
            ids.add(missing.itemId);
          }
        }
        for (const fact of projection.data.acquisition.filter((fact) =>
          ["machine", "crafting"].includes(fact.kind),
        )) {
          for (const input of fact.ingredients || []) {
            for (const id of input.candidateItemIds) {
              ids.add(id);
            }
          }
        }
        if (
          projection.data.recipes.some((recipe) =>
            recipe.variantIds.some(
              (id) =>
                projection.data.items
                  .find((item) => item.id === recipe.outputItemId)
                  .variants.find((variant) => variant.id === id).qualitySource
                  ?.ruleId === "game.CraftingPage.qi-seasoning",
            ),
          )
        ) {
          ids.add("(O)917");
        }
        assert.deepEqual(
          plain(
            projection.catalogue.ingredientItems.map((item) => item.id),
          ).sort(),
          [...ids].sort(),
          "Ingredient options are precisely the native IDs of actual production inputs",
        );
        return {
          independentColumnPrefixes: true,
          noSpecialColumns: true,
          actualIngredientOptions: ids.size,
        };
      },
    );
    check(
      profile +
        ": explicit global profession prices and preserved quotation facts",
      () => {
        const beer = data.items.find((item) => item.id === "(O)346");
        const milk = data.items.find((item) => item.id === "(O)184");
        const maple = data.items.find((item) => item.id === "(O)724");
        const pizza = data.items.find((item) => item.id === "(O)206");
        const beerBase = 200;
        assert(beer && milk && maple && pizza);
        let cases = 0;
        for (const farming of ["none", "nonartisan", "artisan", "rancher"]) {
          for (const tapper of [false, true]) {
            const derived = {
              farmingMode: farming === "rancher" ? "none" : farming,
              rancher: farming === "rancher",
              tapper,
            };
            const prefs = S.patch(data, S.defaults(data), {
              sorts: { catalogue: ["price", -1] },
            });
            const rows = M.project(data, prefs, derived).rows;
            const actual = (id) =>
              rows.find(
                (row) => row.item.id === id && row.variant.qualityId === "0",
              ).price;
            assert.equal(
              actual(beer.id),
              farming === "artisan" ? 280 : beerBase,
            );
            assert.equal(actual(milk.id), farming === "rancher" ? 150 : 125);
            assert.equal(actual(maple.id), tapper ? 250 : 200);
            assert.equal(
              actual(pizza.id),
              pizza.variants.find((variant) => variant.qualityId === "0").price,
            );
            assert.equal(
              M.row(data, beer, null, derived).price,
              actual(beer.id),
            );
            for (let n = 1; n < rows.length; n++) {
              if (rows[n].price !== null) {
                assert(
                  rows[n - 1].price !== null &&
                    rows[n - 1].price >= rows[n].price,
                );
              }
            }
            assert.deepEqual(plain(S.normalize(data, prefs).sorts.catalogue), [
              "price",
              -1,
            ]);
            cases++;
          }
        }
        const quotes = plain(data.acquisition);
        M.project(data, S.defaults(data), {
          farmingMode: "artisan",
          rancher: false,
          tapper: true,
        });
        assert.deepEqual(plain(data.acquisition), quotes);
        return {
          professionTapperCases: cases,
          beerBase,
          artisanBeer: 280,
          rancherMilk150: true,
          tapperMaple250: true,
          ordinaryDishUnaffected: true,
          shopQuotesUnchanged: true,
        };
      },
    );
    check(
      profile + ": production acquisitions and input reverse lookup",
      () => {
        const projection = M.project(data, S.defaults(data));
        const coffee = data.acquisition.filter(
          (fact) => fact.itemId === "(O)395" && fact.kind === "machine",
        );
        assert(coffee.length > 0);
        for (const fact of coffee) {
          const row = M.acquisitionRow(data, fact);
          assert(
            row && row.recipe === null && row.productionKind === "machine",
          );
          if ((fact.ingredients || []).length) {
            for (const input of fact.ingredients) {
              assert(
                row.ingredients.includes(
                  input.label +
                    (input.count === null
                      ? "（原始配方未提供数量）"
                      : " ×" + input.count),
                ),
              );
            }
          } else {
            assert.equal(
              row.ingredients,
              null,
              "Automatic production with no required inputs retains null rather than inventing ingredients",
            );
          }
        }
        const keg = coffee.find(
          (fact) =>
            fact.machineId === "(BC)12" &&
            fact.condition.ruleId === "Default_CoffeeBeans",
        );
        const daily = coffee.find(
          (fact) =>
            fact.machineId === "(BC)246" &&
            fact.condition.ruleId === "Default" &&
            fact.condition.triggerId === "DayUpdate",
        );
        assert(keg && daily);
        assert(
          keg.ingredients.some(
            (input) =>
              input.count === 5 && input.candidateItemIds.includes("(O)433"),
          ),
        );
        assert.deepEqual(daily.ingredients, []);
        assert(
          M.ingredientUses(data, "(O)433").some(
            (row) => row.acquisitionFact?.id === keg.id && row.direct,
          ),
        );
        const garlicFacts = data.acquisition.filter(
          (fact) => fact.itemId === "(O)772" && fact.kind === "crafting",
        );
        assert.equal(garlicFacts.length, 1);
        const garlic = M.ingredientUses(data, "(O)248").find(
          (row) => row.acquisitionFact?.id === garlicFacts[0].id,
        );
        assert(
          garlic &&
            garlic.direct &&
            garlic.recipe === null &&
            garlic.productionKind === "crafting",
        );
        const noRecipeItem = data.items.find(
          (item) =>
            item.recipeIds.length === 0 &&
            item.acquisitionIds.some(
              (id) =>
                data.acquisition.find((fact) => fact.id === id)?.kind ===
                "shop",
            ),
        );
        assert(noRecipeItem);
        assert(projection.rows.some((row) => row.item.id === noRecipeItem.id));
        assert(!Object.hasOwn(projection, "recipeRows"));
        assert(!Object.hasOwn(M, "recipeTree"));
        return {
          coffeeMachineRows: coffee.length,
          kegRequiresFiveCoffeeBeans: true,
          dailyCoffeeMakerRequiresNoInputs: true,
          garlicCraftingReverse: true,
          nonRecipeAcquisitionItem: noRecipeItem.id,
        };
      },
    );
    if (profile !== "vanilla") {
      check(
        profile + ": native machine auxiliary input and quality requirement",
        () => {
          const fact = data.acquisition.find(
            (value) =>
              value.kind === "machine" &&
              value.machineId === "(BC)Cornucopia_YogurtJar" &&
              value.condition.ruleId === "Cornucopia_ChocolateYogurt" &&
              value.condition.machineCases.some(
                (native) => native.inputItemId === "(O)Cornucopia_CocoaPod",
              ) &&
              value.ingredients.some(
                (input) =>
                  input.candidateItemIds.includes(
                    "(O)Cornucopia_PlainYogurt",
                  ) && input.qualityIds?.includes(2),
              ),
          );
          assert(fact);
          const id = fact.id;
          const input = fact.ingredients.find((value) =>
            value.candidateItemIds.includes("(O)Cornucopia_PlainYogurt"),
          );
          assert(input);
          assert.equal(input.count, 1);
          assert.deepEqual(input.qualityIds, [2]);
          assert.equal(input.label, "原味酸奶");
          const yogurtId = "(O)Cornucopia_PlainYogurt";
          const uses = M.ingredientUses(data, yogurtId);
          const reverse = uses.find(
            (value) => value.acquisitionFact?.id === id,
          );
          assert(
            reverse && reverse.direct && reverse.productionKind === "machine",
          );
          assert.equal(reverse.matchedIngredient, "原味酸奶（金星） ×1");
          assert(reverse.ingredients.includes(reverse.matchedIngredient));
          assert.deepEqual(
            reverse.acquisitionFact.ingredients.find((value) =>
              value.candidateItemIds.includes("(O)Cornucopia_PlainYogurt"),
            ).qualityIds,
            [2],
          );
          const restricted = data.acquisition.filter(
            (source) =>
              source.kind === "machine" &&
              source.variantIds.length &&
              source.ingredients.some(
                (slot) =>
                  slot.requiredItemId === yogurtId && slot.qualityIds?.length,
              ),
          );
          const qualityRules = {};
          for (const source of restricted) {
            const slot = source.ingredients.find(
              (value) =>
                value.requiredItemId === yogurtId && value.qualityIds?.length,
            );
            const labels = slot.qualityIds.map(
              (value) => data.labels.qualities[value],
            );
            const expected =
              slot.label + "（" + labels.join("／") + "） ×" + slot.count;
            const matches = uses.filter(
              (row) => row.acquisitionFact?.id === source.id,
            );
            assert(matches.length, "A resolved yogurt input has reverse rows");
            for (const row of matches) {
              assert.equal(row.matchedIngredient, expected);
              assert(row.ingredients.includes(expected));
            }
            for (const quality of slot.qualityIds) {
              qualityRules[quality] = (qualityRules[quality] || 0) + 1;
            }
          }
          for (const quality of [1, 2, 4]) {
            assert(qualityRules[quality] > 0);
          }
          return {
            qualityRules,
            nativeAcquisitionId: id,
            requiredNativeInputId: "(O)Cornucopia_PlainYogurt",
            count: 1,
            qualityIds: [2],
            directReverse: true,
          };
        },
      );
    }
    check(
      profile +
        ": ordinary native Wine and Juice variants bind exact acquisition output",
      () => {
        const flavored = data.items.flatMap((item) =>
          item.variants
            .filter((variant) => ["wine", "juice"].includes(variant.flavorType))
            .map((variant) => ({ item, variant })),
        );
        assert(flavored.some((value) => value.variant.flavorType === "wine"));
        assert(flavored.some((value) => value.variant.flavorType === "juice"));
        for (const { item, variant } of flavored) {
          const row = M.row(data, item, variant.id);
          assert.equal(
            row.name,
            (variant.name || item.name) +
              (variant.qualityId === "0"
                ? ""
                : "（" + data.labels.qualities[variant.qualityId] + "）"),
          );
          for (const id of row.acquisitionIds) {
            const fact = data.acquisition.find((fact) => fact.id === id);
            assert(!fact.variantIds || fact.variantIds.includes(variant.id));
          }
        }
        if (profile !== "vanilla") {
          for (const [id, price] of [
            [
              JSON.stringify(["(O)348", "game-flavor", "wine", "(O)834", 2]),
              5000,
            ],
            [
              JSON.stringify(["(O)350", "game-flavor", "juice", "(O)276", 0]),
              800,
            ],
          ]) {
            const shop = data.acquisition.find(
              (fact) =>
                fact.kind === "shop" &&
                fact.price === price &&
                fact.variantIds?.includes(id),
            );
            assert(shop);
            assert.deepEqual(shop.variantIds, [id]);
            const item = data.items.find((item) => item.id === shop.itemId);
            assert(M.row(data, item, id).acquisitionIds.includes(shop.id));
            assert(!M.row(data, item).acquisitionIds.includes(shop.id));
            assert.equal(M.acquisitionRow(data, shop).variant.id, id);
          }
        }
        return {
          ordinaryWineJuiceVariants: flavored.length,
          explicitOutputVariantBinding: true,
          specificMangoWineAndPumpkinJuiceShops: profile !== "vanilla",
        };
      },
    );
  }
  check(
    "Susan explicit event: declared native prices and plain-wine recovery recompute in the same base catalogue",
    () => {
      const regular = dataFrom(book.profiles.modded.pages.cooking);
      const w = runtime(book.profiles.modded.pages.cooking);
      const M = w.GuideCookingModel;
      const S = w.CookingState;
      const on = M.withEvents(regular, { susan: true });
      const off = M.withEvents(regular, { susan: false });
      const original = JSON.stringify(regular);
      const affected = new Set(["(O)303", "(O)346", "(O)459"]);
      const nativeWine = susanNativeFacts.consumption[0];
      let variants = 0;
      let quotes = 0;
      let ingredientQuotes = 0;
      let recoveryVariants = 0;
      assert.strictEqual(off, regular);
      assert.strictEqual(M.withEvents(regular, { susan: true }), on);
      M.validate(on);
      for (const [id, base, bonus] of [
        ["(O)303", 300, 450],
        ["(O)346", 200, 300],
        ["(O)459", 300, 450],
      ]) {
        for (const qualityId of ["0", "2"]) {
          const before = regular.items
            .find((item) => item.id === id)
            .variants.find((value) => value.qualityId === qualityId);
          const after = on.items
            .find((item) => item.id === id)
            .variants.find((value) => value.qualityId === qualityId);
          if (!before) {
            continue;
          }
          assert.equal(
            before.price,
            Math.floor(base * (qualityId === "2" ? 1.5 : 1)),
          );
          assert.equal(
            after.price,
            Math.floor(bonus * (qualityId === "2" ? 1.5 : 1)),
          );
          assert.equal(
            after.salePrices.artisan["0"],
            Math.floor(Math.fround(after.price * Math.fround(1.4))),
          );
          variants++;
        }
      }
      for (const item of regular.items) {
        if (!affected.has(item.id)) {
          const expected = plain(item);
          if (item.id === nativeWine.itemId) {
            for (const variant of expected.variants) {
              if ((variant.preservedItemId ?? null) === nativeWine.preserve) {
                const native = nativeWine.variants.find(
                  (value) =>
                    value.variantId === variant.id &&
                    value.qualityId === variant.qualityId,
                );
                assert(
                  native,
                  "Only the four independently declared native plain-wine qualities change recovery",
                );
                assert.deepEqual(
                  { energy: variant.energy, health: variant.health },
                  native.base,
                  "C12 canonical plain-wine base recovery",
                );
                Object.assign(variant, native.active);
                recoveryVariants++;
              }
            }
          }
          assert.deepEqual(
            plain(on.items.find((value) => value.id === item.id)),
            expected,
            "Every other item field and every nonnull-preserve variant remain complete and unchanged",
          );
        }
      }
      assert.equal(recoveryVariants, 4);
      assert.equal(
        regular.itemEventRules.susan.playerScope,
        susanNativeFacts.playerScope,
      );
      for (const fact of regular.acquisition) {
        const changed = on.acquisition.find((value) => value.id === fact.id);
        assert(changed, "A native offer keeps the same event-independent ID");
        if (fact.priceInput) {
          assert(affected.has(fact.itemId));
          assert.equal(changed.priceInput.itemId, fact.itemId);
          quotes++;
        } else {
          assert.deepEqual(plain(changed), fact);
        }
      }
      for (const [itemId, sources] of Object.entries(
        regular.ingredientSources,
      )) {
        for (const source of sources) {
          const changed = on.ingredientSources[itemId].find(
            (value) => value.id === source.id,
          );
          assert(changed);
          for (const detail of source.details) {
            if (detail.id === "price" && detail.priceInput) {
              assert(affected.has(itemId));
              assert.equal(
                changed.details.find((value) => value.id === "price").priceInput
                  .itemId,
                itemId,
              );
              ingredientQuotes++;
            }
          }
        }
      }
      for (const [data, selected] of [
        [dataFrom(book.profiles.vanilla.pages.cooking), null],
        [regular, []],
        [regular, ["CR", "MC"]],
      ]) {
        const visible = w.GuideCookingContentModel.resolve(
          data,
          w.GuideEffectiveInput.create({
            environment: data.profile,
            contentPacks: selected,
          }),
        ).facts.visibleData;
        const active = M.withEvents(visible, { susan: true });
        assert.strictEqual(
          active,
          visible,
          "Absent SVE makes the explicit event inapplicable",
        );
      }
      const prefs = S.patch(regular, S.defaults(regular), {
        sorts: { catalogue: ["price", -1] },
      });
      const rows = M.project(regular, prefs, {
        farmingMode: "artisan",
        rancher: false,
        tapper: false,
        susan: true,
      }).rows;
      for (let n = 1; n < rows.length; n++) {
        if (rows[n].price !== null) {
          assert(
            rows[n - 1].price !== null && rows[n - 1].price >= rows[n].price,
          );
        }
      }
      assert.equal(JSON.stringify(regular), original);
      return {
        baseProfiles: 2,
        eventId: regular.itemEventRules.susan.eventId,
        nativeRewardedItemIds: [...affected],
        nativeRecoveryItemId: nativeWine.itemId,
        recoveryVariants,
        variants,
        quotes,
        ingredientQuotes,
        otherFieldsAndPreservedVariantsUnchanged: true,
        SVERequired: true,
        currentSortRecomputed: true,
        canonicalFactsUnchanged: true,
      };
    },
  );
  assert(started, "The selected actual-artifact check must exist");
  report.errors = report.checks
    .filter((row) => row.status === "failed")
    .map((row) => ({ name: row.name, error: row.error }));
  report.counts = {
    passed: report.checks.filter((row) => row.status === "passed").length,
    failed: report.errors.length,
  };
  report.status = report.counts.failed ? "failed" : "passed";
  report.allSelectedGroupsTraversed = true;
  if (focus === "all" && startAt === null) {
    report.expectedGroups = 29;
    assert.equal(
      report.checks.length,
      29,
      "Every current artifact group must run despite group failures",
    );
  }
  if (report.counts.failed) {
    process.exitCode = 1;
  }
} catch (error) {
  report.status = "failed";
  report.error = error.stack;
  report.counts = {
    passed: report.checks.filter((row) => row.status === "passed").length,
    failed: report.checks.filter((row) => row.status === "failed").length + 1,
  };
  process.exitCode = 1;
}
fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(
  path.join(output, "cooking-artifacts.json"),
  JSON.stringify(report, null, 2) + "\n",
);
console.log(
  JSON.stringify({
    status: report.status,
    counts: report.counts,
    error: report.error,
    failedGroups: (report.errors || []).map((row) => row.name),
  }),
);
