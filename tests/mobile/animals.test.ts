import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  animalEntityId,
  animalProduceMinimumFriendship,
  defaultsAnimalProductQuery,
  defaultsAnimalQuery,
  getAnimalProduct,
  isAnimalIdentity,
  normalizeAnimalProductQuery,
  normalizeAnimalQuery,
  queryAnimalProducts,
  queryAnimals,
  selectAnimalProductPrices,
  selectAnimalProductValue,
} from "../../web/core/domains/animals/catalogue";
import { selectAnimalProfile } from "../../web/core/domains/animals/content";
import { parseMobileAnimalData } from "../../web/core/domains/animals/validation";
import type {
  Animal,
  AnimalProduct,
  AnimalProductConditions,
  AnimalProductValue,
  MobileAnimalData,
} from "../../web/core/domains/animals/contracts";
import { defaultsArtisanEvents } from "../../web/core/domains/artisan/conditions";
import { normalizeProfessions } from "../../web/core/domains/professions/catalogue";

const conditions: AnimalProductConditions = {
  professions: normalizeProfessions(undefined),
  bearKnowledge: false,
  artifactBook: false,
  selectedMods: [],
  artisanEvents: defaultsArtisanEvents,
};
const prices: AnimalProductValue["prices"] = {
  none: [20, 25, 30, 40],
  rancher: [24, 30, 36, 48],
  tiller: [21, 26, 31, 41],
  artisan: [22, 27, 32, 42],
  noneBear: [60, 75, 90, 120],
  rancherBear: [72, 90, 108, 144],
  tillerBear: [63, 78, 93, 123],
  artisanBear: [66, 81, 96, 126],
};
test("deluxe animal produce must pass both native friendship thresholds", () => {
  const chicken = { deluxeMinimumFriendship: 200 };
  assert.equal(
    animalProduceMinimumFriendship(chicken, {
      kind: "ordinary",
      minimumFriendship: 0,
    }),
    0,
  );
  assert.equal(
    animalProduceMinimumFriendship(chicken, {
      kind: "deluxe",
      minimumFriendship: 0,
    }),
    200,
  );
  assert.equal(
    animalProduceMinimumFriendship(chicken, {
      kind: "deluxe",
      minimumFriendship: 500,
    }),
    500,
  );
});
function productValue(name = "同名产物"): AnimalProductValue {
  return {
    name,
    description: "显示文本不承担身份或条件判断",
    base: 20,
    prices,
    artifactPrices: {
      ...prices,
      none: [60, 75, 90, 120],
    },
    restoration: { energy: [10, 14, 18, 26], health: [4, 6, 8, 11] },
    buffs: [],
  };
}
function animal(id: string, contentPack = "V"): Animal {
  return {
    id,
    name: "同名动物",
    en: "Shared Animal Name",
    description: "饲养说明",
    contentPack,
    requires: contentPack === "V" ? [] : [contentPack],
    icon: null,
    housing: { id: "Coop", label: "鸡舍" },
    acquisition: { summary: "渠道摘要", detail: "渠道说明" },
    purchasePriceG: 800,
    saleBaseG: 400,
    matureDays: 3,
    produceDays: 1,
    canGetPregnant: false,
    canEatGoldenCrackers: true,
    grassEatAmount: 2,
    harvest: { kind: "drop", tool: null },
    deluxeMinimumFriendship: 200,
    friendshipForFasterProduce: null,
    fasterProduceProfession: null,
    qualityProfession: "2",
    produce: [],
    notes: [],
    sourceRefs: ["fixture:Data/FarmAnimals#" + id],
  };
}
function product(
  id: string,
  animalIds: readonly string[],
  contentPack = "V",
): AnimalProduct {
  return {
    ...productValue(),
    id,
    en: "Shared Product Name",
    contentPack,
    requires: contentPack === "V" ? [] : [contentPack],
    icon: null,
    artifactBookEligible: false,
    animalIds,
    artisan: [],
    eventCases: [],
    notes: [],
    sourceRefs: ["fixture:Data/Objects#" + id],
  };
}
function fixture(): MobileAnimalData {
  const chicken: Animal = {
    ...animal("White Chicken"),
    produce: [
      {
        id: JSON.stringify([
          "White Chicken",
          "ProduceItemIds",
          "Egg",
          "(O)176",
        ]),
        productId: "(O)176",
        kind: "ordinary",
        minimumFriendship: 0,
        conditionProbability: 1,
        condition: null,
        requires: [],
      },
    ],
  };
  const goose: Animal = {
    ...animal("Mod Goose", "ES"),
    purchasePriceG: null,
    matureDays: 5,
    produce: [
      {
        id: JSON.stringify([
          "Mod Goose",
          "ProduceItemIds",
          "GooseEgg",
          "(O)GooseEgg",
        ]),
        productId: "(O)GooseEgg",
        kind: "ordinary",
        minimumFriendship: 0,
        conditionProbability: 1,
        condition: null,
        requires: ["ES"],
      },
      {
        id: JSON.stringify([
          "Mod Goose",
          "DeluxeProduceItemIds",
          "SecretEgg",
          "(O)176",
        ]),
        productId: "(O)176",
        kind: "deluxe",
        minimumFriendship: 500,
        conditionProbability: 0.2,
        condition: "限定条件",
        requires: ["SVE"],
      },
    ],
  };
  const egg = product("(O)176", ["White Chicken"]);
  const modEgg: AnimalProduct = {
    ...product("(O)176", ["White Chicken", "Mod Goose"]),
    eventCases: [
      {
        ...productValue("普通鸡蛋"),
        id: "baseline",
        when: { morganAnimalGoods: false, morganAnimalGoodsCurrent: false },
        sourceRefs: ["fixture:event-base"],
      },
      {
        ...productValue("他人事件鸡蛋"),
        id: "other",
        when: { morganAnimalGoods: true, morganAnimalGoodsCurrent: false },
        sourceRefs: ["fixture:event-any"],
      },
      {
        ...productValue("本人事件鸡蛋"),
        id: "current",
        when: { morganAnimalGoods: true, morganAnimalGoodsCurrent: true },
        prices: { ...prices, none: [100, 125, 150, 200] },
        sourceRefs: ["fixture:event-current"],
      },
    ],
  };
  const provenance = { sourceId: "fixture", gameVersion: "native-version" };
  return {
    profiles: {
      vanilla: {
        profile: "vanilla",
        provenance,
        contentPacks: [{ id: "V", label: "原版" }],
        animals: [chicken],
        products: [egg],
      },
      modded: {
        profile: "modded",
        provenance,
        contentPacks: [
          { id: "V", label: "原版" },
          { id: "SVE", label: "SVE" },
          { id: "ES", label: "东斯卡普" },
        ],
        animals: [chicken, goose],
        products: [modEgg, product("(O)GooseEgg", ["Mod Goose"], "ES")],
      },
    },
  };
}

test("animal native IDs with spaces retain independent pins and product identity links", () => {
  const data = parseMobileAnimalData(fixture());
  assert(isAnimalIdentity(animalEntityId("White Chicken")));
  assert(!isAnimalIdentity('["animal", "White Chicken"]'));
  assert(!isAnimalIdentity('["animal",""]'));
  assert(!isAnimalIdentity('["product","White Chicken"]'));
  const all = selectAnimalProfile(data, ["SVE", "ES"]);
  const rows = queryAnimals(all, defaultsAnimalQuery, [
    animalEntityId("Mod Goose"),
  ]);
  assert.equal(rows.total, 2);
  assert.equal(rows.pinned[0]?.id, "Mod Goose");
  assert.equal(rows.others[0]?.id, "White Chicken");
  const filtered = queryAnimals(
    all,
    { ...defaultsAnimalQuery, search: "White Chicken" },
    [animalEntityId("Mod Goose")],
  );
  assert.equal(filtered.total, 1);
  assert.equal(filtered.pinned.length, 0);
  const animalNames = queryAnimals(all, defaultsAnimalQuery, []).others.map(
    ({ name }) => name,
  );
  assert.deepEqual(
    animalNames,
    animalNames.slice().sort((a, b) => a.localeCompare(b, "zh-CN")),
  );
  const prices = queryAnimalProducts(
    all,
    defaultsAnimalProductQuery,
    { ...conditions, selectedMods: ["SVE", "ES"] },
    ["(O)176"],
  );
  assert.equal(prices.pinned[0]?.product.id, "(O)176");
  assert.deepEqual(prices.pinned[0]?.prices, [20, 25, 30, 40]);
  assert.equal(prices.total, 2);
  const productPrices = queryAnimalProducts(
    all,
    defaultsAnimalProductQuery,
    { ...conditions, selectedMods: ["SVE", "ES"] },
    [],
  ).others.map(({ prices }) => prices[0]);
  assert.deepEqual(
    productPrices,
    productPrices.slice().sort((a, b) => b - a),
  );
  assert.deepEqual(normalizeAnimalQuery(null), defaultsAnimalQuery);
  assert.deepEqual(
    normalizeAnimalProductQuery(null),
    defaultsAnimalProductQuery,
  );
});

test("animal projection rebuilds real producer links through simultaneous source requirements", () => {
  const data = parseMobileAnimalData(fixture());
  const before = JSON.stringify(data);
  const es = selectAnimalProfile(data, ["ES"]);
  assert.deepEqual(getAnimalProduct(es, "(O)176")?.animalIds, [
    "White Chicken",
  ]);
  assert.equal(
    es.animals.find((animal) => animal.id === "Mod Goose")?.produce.length,
    1,
  );
  const sve = selectAnimalProfile(data, ["SVE"]);
  assert.equal(sve.animals.length, 1);
  assert.equal(sve.products.length, 1);
  assert.equal(selectAnimalProfile(data, []).profile, "vanilla");
  assert.equal(JSON.stringify(data), before);
});

test("animal product selectors choose explicit legal profession event book and bear facts", () => {
  const all = selectAnimalProfile(parseMobileAnimalData(fixture()), [
    "SVE",
    "ES",
  ]);
  const egg = getAnimalProduct(all, "(O)176");
  assert(egg);
  assert.deepEqual(
    selectAnimalProductPrices(egg, {
      ...conditions,
      professions: normalizeProfessions({
        farming: { level5: "0", level10: "2" },
      }),
    }),
    prices.rancher,
  );
  assert.deepEqual(
    selectAnimalProductPrices(egg, {
      ...conditions,
      bearKnowledge: true,
      professions: normalizeProfessions({
        farming: { level5: "1", level10: "4" },
      }),
    }),
    prices.artisanBear,
  );
  assert.deepEqual(
    selectAnimalProductPrices(egg, { ...conditions, artifactBook: true }),
    [60, 75, 90, 120],
  );
  const current = {
    ...conditions,
    selectedMods: ["SVE"],
    artisanEvents: { ...defaultsArtisanEvents, morganAnimalGoodsCurrent: true },
  };
  assert.equal(selectAnimalProductValue(egg, current).name, "本人事件鸡蛋");
  assert.deepEqual(
    selectAnimalProductPrices(egg, current),
    [100, 125, 150, 200],
  );
  assert.equal(
    selectAnimalProductValue(egg, { ...current, selectedMods: [] }).name,
    "普通鸡蛋",
  );
});

test("animal boundary rejects corrupt quantities event coverage and dangling native links", () => {
  type MutableProfile = {
    animals: Record<string, unknown>[];
    products: Record<string, unknown>[];
  };
  const corruptions = [
    (row: MutableProfile) => {
      row.animals[0]!.id = "(O)176";
    },
    (row: MutableProfile) => {
      row.animals[0]!.matureDays = -1;
    },
    (row: MutableProfile) => {
      row.animals[0]!.requires = ["UNKNOWN"];
    },
    (row: MutableProfile) => {
      row.products[0]!.animalIds = ["missing"];
    },
    (row: MutableProfile) => {
      row.products[0]!.eventCases = [];
      row.products[0]!.id = "(W)176";
    },
    (row: MutableProfile) => {
      const cases = row.products[0]!.eventCases as unknown[];
      cases.pop();
    },
    (row: MutableProfile) => {
      const cases = row.products[0]!.eventCases as Record<string, unknown>[];
      cases.push({ ...cases[0], id: "duplicate-matching-context" });
    },
    (row: MutableProfile) => {
      row.products[0]!.icon = "animals/modded/../../source.png";
    },
  ];
  for (const mutate of corruptions) {
    const raw = JSON.parse(JSON.stringify(fixture())) as {
      profiles: { modded: MutableProfile };
    };
    mutate(raw.profiles.modded);
    assert.throws(() => parseMobileAnimalData(raw), /动物与畜产品资料合同/);
  }
});

test("current animal payload retains native chicken eggs truffle and artifact book facts", () => {
  const data = parseMobileAnimalData(
    JSON.parse(
      readFileSync(".build/mobile/inputs/current/data/animals.json", "utf8"),
    ) as unknown,
  );
  const vanilla = data.profiles.vanilla;
  const egg = getAnimalProduct(vanilla, "(O)176");
  const dinosaurEgg = getAnimalProduct(vanilla, "(O)107");
  assert(egg && dinosaurEgg);
  assert(egg.animalIds.includes("White Chicken"));
  assert(dinosaurEgg.artifactBookEligible);
  assert.deepEqual(
    selectAnimalProductPrices(dinosaurEgg, conditions),
    [350, 437, 525, 700],
  );
  assert.deepEqual(
    selectAnimalProductPrices(dinosaurEgg, {
      ...conditions,
      artifactBook: true,
    }),
    [1050, 1311, 1575, 2100],
  );
  assert(
    vanilla.animals.some(
      (animal) =>
        animal.id === "Pig" &&
        animal.produce.some((row) => row.productId === "(O)430"),
    ),
  );
  for (const pack of data.profiles.modded.contentPacks.filter(
    (pack) => pack.id !== "V",
  )) {
    const profile = selectAnimalProfile(data, [pack.id]);
    for (const animal of profile.animals) {
      for (const row of animal.produce) {
        assert(
          profile.products.some(
            (product) =>
              product.id === row.productId &&
              product.animalIds.includes(animal.id),
          ),
        );
      }
    }
  }
});

test("catalogue building and producer filters use the visible native relationships", () => {
  const data = parseMobileAnimalData(
    JSON.parse(
      readFileSync(".build/mobile/inputs/current/data/animals.json", "utf8"),
    ) as unknown,
  );
  for (const profile of Object.values(data.profiles)) {
    for (const housingId of new Set(
      profile.animals.map((animal) => animal.housing.id),
    )) {
      const result = queryAnimals(
        profile,
        { ...defaultsAnimalQuery, housingId },
        [],
      );
      assert.deepEqual(
        result.others.map((animal) => animal.id).sort(),
        profile.animals
          .filter((animal) => animal.housing.id === housingId)
          .map((animal) => animal.id)
          .sort(),
      );
    }
    for (const animal of profile.animals) {
      const result = queryAnimalProducts(
        profile,
        { ...defaultsAnimalProductQuery, animalId: animal.id },
        conditions,
        [],
      );
      assert.deepEqual(
        result.others.map(({ product }) => product.id).sort(),
        profile.products
          .filter((product) => product.animalIds.includes(animal.id))
          .map((product) => product.id)
          .sort(),
      );
    }
  }
});
