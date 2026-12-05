"use strict";
const assert = require("node:assert/strict");
const path = require("node:path");
const root = path.resolve(__dirname, "../../web/pc");
const Input = require(path.join(root, "contracts/effective-input.js"));
const Content = require(path.join(root, "features/crops/content-model.js"));
const State = require(path.join(root, "features/processing/state.js"));
const App = require(path.join(root, "features/processing/application.js"));
const Storage = require(path.join(root, "features/processing/storage.js"));
const equipment = {
  profile: "modded",
  devices: [
    {
      id: "native.a",
      kind: "machine",
      name: "同名设备",
      description: "处理作物",
      contentPack: "V",
      domains: ["crops"],
      craftingStatus: "recipe",
      recipes: [
        {
          id: "native.recipe",
          label: "标准配方",
          output: { itemId: "(BC)native.a", count: 1 },
          unlock: { label: "明确学习条件" },
          materials: [{ itemId: "(O)388", label: "木材", count: 20 }],
          contentPacks: [],
        },
      ],
      recipeVariants: [false, true].flatMap((susan) =>
        [false, true].map((balanced) => ({
          id: "SVE:1000083:" + susan + ":" + balanced,
          recipeId: "native.recipe",
          contentPacks: ["SVE"],
          materials: [
            {
              itemId: "(O)388",
              label: "木材",
              count: susan ? (balanced ? 5 : 10) : balanced ? 15 : 20,
            },
          ],
          condition: {
            eventId: "1000083",
            contentPack: "SVE",
            susanCrafting: susan,
            balancedCrafting: balanced,
          },
          conditionLabel: "苏珊事件 " + susan + "；平衡选项 " + balanced,
        })),
      ),
      construction: null,
      acquisition: {
        coverage: "known",
        channels: [],
        summary: "耕种学习",
        detail: "明确条件",
        sourceRefs: [],
      },
      sourceRefs: [],
      offers: [],
    },
    {
      id: "native.b",
      kind: "machine",
      name: "同名设备",
      description: "资源生产",
      contentPack: "AM",
      domains: ["resources"],
      craftingStatus: "not-craftable",
      recipes: [],
      recipeVariants: [],
      construction: null,
      acquisition: {
        coverage: "known",
        channels: [],
        summary: "特别订单",
        detail: "明确条件",
        sourceRefs: [],
      },
      sourceRefs: [],
      offers: [],
    },
  ],
};
for (const device of equipment.devices) {
  device.operation = {
    facts: [],
    consumables: [],
    sourceRefs: ["fixture:current-operation"],
  };
}
const catalogue = {
  conditionCoverage: { status: "complete", unresolved: [] },
  profile: "modded",
  plants: [],
  devices: [],
  sources: [],
  kinds: [],
  produceTypes: [],
  sectionDevices: {},
  equipmentSources: [
    { id: "V", label: "原版" },
    { id: "AM", label: "工匠设备" },
  ],
};
const data = {
  catalogue,
  content: { plants: {}, machines: {}, items: {} },
  methods: null,
  unlocks: null,
  views: null,
  transition: {},
  registry: [],
  index: {},
  acquisitions: {},
  deviceAcquisition: {},
  equipment,
};
const context = Input.create({ environment: "modded", contentPacks: null });
const input = Content.resolve(data, context);
const application = App.create({ input });
let preferences = State.defaults(catalogue);
assert.equal(State.schemaVersion, 8);
assert.deepEqual(preferences.equipment.sources, ["V", "AM"]);
assert.equal(application.equipment(preferences).length, 2);
assert.equal(application.equipmentDetail("native.a").id, "native.a");
assert.equal(application.equipmentDetail("同名设备"), null);
assert.deepEqual(
  preferences.equipment.order.slice(0, 3),
  ["name", "source", "materials"],
  "Default materials follow the source column",
);
assert.equal(application.equipmentDetail("native.b").domainText, "其他生产");
for (const id of ["native.a", "native.b"]) {
  const value = application.describe({ id: "(BC)" + id });
  assert.equal(value.status, "ready");
  assert.equal(value.owner, "processing");
  assert.deepEqual(value.nativeReference, { kind: "item", id: "(BC)" + id });
  assert.equal(value.item.id, "(BC)" + id);
  assert.deepEqual(value.detailReference, { kind: "processing-device", id });
  assert.equal(value.classification.primaryId, "production-machine");
  assert.equal(value.coreFacts, "domain");
  assert.deepEqual(value.evidenceSelectors, [
    "processing-equipment-data#devices/" + id,
  ]);
}
assert.deepEqual(application.describe({ id: "(BC)non-production" }), {
  status: "unavailable",
});
assert.deepEqual(
  application.entityFacet({ kind: "processing-device", id: "(BC)native.a" }),
  { status: "unavailable" },
  "Related device references no longer accept the qualified-item alias",
);
assert.deepEqual(
  application.describe({ kind: "processing-device", id: "(BC)native.a" }),
  { status: "unavailable" },
);

preferences = State.patch(catalogue, preferences, {
  equipment: { sources: [] },
});
assert.equal(application.equipment(preferences).length, 0);
preferences = State.patch(catalogue, preferences, {
  equipment: { sources: ["V", "AM"], search: "木材" },
});
assert.deepEqual(
  application.equipment(preferences).map((row) => row.id),
  ["native.a"],
);
preferences = State.patch(catalogue, preferences, {
  equipment: {
    search: "",
    sources: ["V", "AM"],
    sort: { key: "description", direction: -1 },
    order: ["materials", "name"],
    visibleColumns: ["materials"],
  },
});
assert.ok(preferences.equipment.visibleColumns.includes("name"));
assert.ok(preferences.equipment.visibleColumns.includes("materials"));
assert.equal(preferences.equipment.order[0], "name");
const partial = Content.resolve(
  data,
  Input.create({ environment: "modded", contentPacks: ["MC"] }),
);
const partialApplication = App.create({ input: partial });
assert.deepEqual(
  partialApplication.equipment(preferences).map((row) => row.id),
  ["native.a"],
);
assert.equal(
  partialApplication.equipmentDetail("native.a").recipeVariants.length,
  0,
);
assert.deepEqual(State.normalize(catalogue, preferences).equipment.sources, [
  "V",
  "AM",
]);
const ItemDetails = require(path.join(root, "features/items/model.js"));
const preview = ItemDetails.preview();
const before = JSON.stringify(preferences);
for (const susanCrafting of [false, true]) {
  for (const sveBalancedCrafting of [false, true]) {
    const local = { ...preview, susanCrafting, sveBalancedCrafting };
    const projection = application.equipmentPreview("native.a", local);
    const facet = application.entityFacet(
      { kind: "processing-device", id: "native.a" },
      undefined,
      local,
    );
    const recipes = facet.sections.filter((section) =>
      section.id.startsWith("device-recipe:"),
    );
    assert.equal(projection.recipes.length, 1);
    assert.equal(
      projection.recipes[0].materials[0].count,
      susanCrafting
        ? sveBalancedCrafting
          ? 5
          : 10
        : sveBalancedCrafting
          ? 15
          : 20,
    );
    assert.equal(recipes.length, 1);
    assert.equal(
      recipes[0].rows.values[0][1],
      projection.recipes[0].materials[0].count,
    );
    assert(!Object.hasOwn(facet, "controls"));
    assert.deepEqual(
      recipes[0].controls.map((control) => control.previewKey),
      ["susanCrafting", "sveBalancedCrafting"],
    );
    assert.deepEqual(projection.recipes[0].controls, recipes[0].controls);
    assert(
      projection.recipes[0].controls.every(
        (control) => !Object.hasOwn(control, "description"),
      ),
    );
    assert(!Object.hasOwn(projection, "controls"));
    assert(!Object.hasOwn(projection.recipes[0], "conditionLabel"));
    assert(!recipes[0].paragraphs?.length);
    assert(
      !facet.sections.some((section) =>
        section.id.startsWith("device-variant:"),
      ),
    );
  }
}
assert.equal(JSON.stringify(preferences), before);
assert.equal(
  application.equipmentDetail("native.a").recipes[0].materials[0].count,
  20,
);
assert.equal(
  application.equipmentPreview("native.a").preview.susanCrafting,
  false,
);
assert.equal(
  partialApplication.equipmentPreview("native.a", {
    ...preview,
    susanCrafting: true,
    sveBalancedCrafting: true,
  }).recipes[0].materials[0].count,
  20,
);
assert.deepEqual(
  partialApplication.equipmentPreview("native.a").recipes[0].controls,
  [],
);
for (const mutate of [
  (value) => (value.profile = "vanilla"),
  (value) => value.devices[0].recipeVariants.pop(),
  (value) =>
    (value.devices[0].recipeVariants[0].condition.configurationApplicable = true),
]) {
  const bad = structuredClone(data);
  mutate(bad.equipment);
  assert.throws(
    () =>
      App.create({
        input: Input.define(
          context,
          { ...input.facts, equipment: bad.equipment },
          input.view,
        ),
      }),
    /equipment/,
  );
}
const balanceData = structuredClone(data);
balanceData.equipment.devices[0].recipeVariants =
  balanceData.equipment.devices[0].recipeVariants
    .filter((variant) => !variant.condition.susanCrafting)
    .map((variant) => ({
      ...variant,
      condition: { ...variant.condition, eventId: null },
    }));
const balanceApp = App.create({ input: Content.resolve(balanceData, context) });
for (const susanCrafting of [false, true]) {
  for (const sveBalancedCrafting of [false, true]) {
    const projection = balanceApp.equipmentPreview("native.a", {
      ...preview,
      susanCrafting,
      sveBalancedCrafting,
    });
    assert.equal(
      projection.recipes[0].materials[0].count,
      sveBalancedCrafting ? 15 : 20,
    );
    assert.deepEqual(
      projection.recipes[0].controls.map((control) => control.previewKey),
      ["sveBalancedCrafting"],
      "A balance-only native recipe never advertises an inapplicable Susan event",
    );
  }
}
balanceApp.dispose();
const multipleData = structuredClone(data);
const multipleDevice = multipleData.equipment.devices[0];
const secondRecipe = {
  ...structuredClone(multipleDevice.recipes[0]),
  id: "native.recipe.second",
  label: "另一个真实配方槽",
};
multipleDevice.recipes.push(secondRecipe);
multipleDevice.recipeVariants.push(
  ...multipleDevice.recipeVariants.map((value) => ({
    ...structuredClone(value),
    id: value.id + ":second",
    recipeId: secondRecipe.id,
  })),
);
const multipleApp = App.create({
  input: Content.resolve(multipleData, context),
});
const multiple = multipleApp.entityFacet(
  { kind: "processing-device", id: "native.a" },
  undefined,
  { ...preview, susanCrafting: true, sveBalancedCrafting: true },
);
const multipleResult = ItemDetails.combine(
  { kind: "processing-device", id: "native.a" },
  [{ owner: "processing", value: multiple }],
);
assert.deepEqual(
  multipleResult.sections
    .filter((section) => section.id.startsWith("processing:device-recipe:"))
    .map((section) => [
      section.id,
      section.rows.values[0][1],
      section.controls.map((control) => control.id),
    ]),
  [
    [
      "processing:device-recipe:native.recipe",
      5,
      ["preview:susanCrafting", "preview:sveBalancedCrafting"],
    ],
    [
      "processing:device-recipe:native.recipe.second",
      5,
      ["preview:susanCrafting", "preview:sveBalancedCrafting"],
    ],
  ],
);
assert(!Object.hasOwn(multipleResult, "controls"));
multipleApp.dispose();
const keys = [];
const memory = new Map();
const storage = Storage.create({
  storage: {
    getItem: (key) => {
      keys.push(key);
      return memory.get(key);
    },
    setItem: (key, value) => memory.set(key, value),
  },
  data: catalogue,
  state: State,
});
assert.equal(storage.key, "stardew-guide-processing-v8:modded");
storage.write(preferences);
assert.deepEqual(storage.read().equipment, preferences.equipment);
assert.ok(keys.every((key) => key === storage.key));
const missing = { ...data };
delete missing.equipment;
assert.throws(() => Content.resolve(missing, context), /explicit equipment/);
assert.throws(
  () =>
    App.create({
      input: Input.define(
        context,
        { ...input.facts, equipment: null },
        input.view,
      ),
    }),
  /equipment catalogue/,
);
assert.throws(
  () =>
    Content.resolve(
      { ...data, equipment: { ...equipment, profile: "vanilla" } },
      context,
    ),
  /equipment facts/,
);

const entity = application.entityFacet({
  kind: "processing-device",
  id: "native.a",
});
assert.equal(entity.item.contentPack, "V");
assert.ok(
  entity.sections
    .find((section) => section.id === "device-information")
    .facts.some(
      (fact) => fact.label === "制作方式" && fact.value === "按制作配方制作",
    ),
);
const unknownData = structuredClone(data);
unknownData.equipment.devices = [
  {
    ...unknownData.equipment.devices[1],
    acquisition: {
      coverage: "unknown",
      channels: [],
      summary: "获取方式待补充",
      detail: "获取方式待补充。",
      sourceRefs: [],
    },
  },
];
const unknownApp = App.create({ input: Content.resolve(unknownData, context) });
const unknown = unknownApp.entityFacet({
  kind: "processing-device",
  id: "native.b",
});
assert.equal(unknown.item.contentPack, "AM");
assert.equal(
  unknown.sections.find((section) => section.id === "device-acquisition")
    .acquisitionStatus,
  "unknown",
);
assert.equal(
  unknown.sections.flatMap((section) => section.paragraphs || []).length,
  0,
);
assert.equal(
  unknown.sections
    .flatMap((section) => section.facts || [])
    .filter((fact) => fact.value === "获取方式待补充").length,
  1,
);
assert.ok(
  unknown.sections[0].facts.some((fact) => fact.value === "无普通制作配方"),
);
const coinData = structuredClone(data);
coinData.equipment.devices[0].offers = [
  {
    id: "native.coin.offer",
    shopId: "Casino",
    shopLabel: "赌场",
    recipe: false,
    cost: { currencyId: 2, amount: 12000, itemId: null, itemLabel: null },
    conditionLabel: "未声明额外出售条件。",
  },
];
const coinApp = App.create({ input: Content.resolve(coinData, context) });
assert.equal(
  coinApp.equipmentDetail("native.a").offers[0].costText,
  "12,000齐币",
);
assert.equal(
  coinApp
    .entityFacet({ kind: "processing-device", id: "native.a" })
    .sections.find((section) => section.id.startsWith("device-offer:"))
    .facts.find((fact) => fact.label === "费用").value,
  "12,000齐币",
);
const gemData = structuredClone(coinData);
gemData.equipment.devices[0].offers[0] = {
  ...gemData.equipment.devices[0].offers[0],
  shopId: "QiGemShop",
  recipe: true,
  cost: { currencyId: 4, amount: 20, itemId: "(O)858", itemLabel: "齐钻" },
};
const gemApp = App.create({ input: Content.resolve(gemData, context) });
assert.equal(gemApp.equipmentDetail("native.a").offers[0].costText, "20 齐钻");
assert.equal(
  gemApp
    .entityFacet({ kind: "processing-device", id: "native.a" })
    .sections.find((section) => section.id.startsWith("device-offer:"))
    .facts.find((fact) => fact.label === "费用")
    .value.tokens.find((token) => token.type === "link").reference.id,
  "(O)858",
);
const millData = structuredClone(data);
millData.equipment.devices = [
  {
    ...millData.equipment.devices[0],
    id: "Mill",
    kind: "building",
    craftingStatus: "construction",
    recipes: [],
    recipeVariants: [],
    construction: {
      buildingId: "Mill",
      priceG: 2500,
      days: 2,
      builderLabel: "明确建筑者",
      materials: [],
      conditionLabel: "",
    },
  },
];
const millApp = App.create({ input: Content.resolve(millData, context) });
const mill = millApp.describe({ kind: "building", id: "Mill" });
assert.deepEqual(mill.nativeReference, { kind: "building", id: "Mill" });
assert.equal(mill.item.id, "Mill");
assert.deepEqual(mill.detailReference, {
  kind: "processing-device",
  id: "Mill",
});
assert.deepEqual(millApp.describe({ id: "(BC)Mill" }), {
  status: "unavailable",
});
assert.equal(millApp.entityFacet(mill.detailReference).status, "ready");
millApp.dispose();
const explainedData = structuredClone(data);
explainedData.equipment.devices[0].recipes[0].unlock.kind = "event";
explainedData.equipment.devices[0].acquisition.channels = [
  {
    id: "crafting:native.a",
    kind: "crafting",
    label: "重复学习说明",
    conditionText: "已在配方展示",
    conditions: ["native.recipe"],
    locationId: null,
    movable: null,
    cost: null,
    sourceRefs: [],
  },
];
const explainedApp = App.create({
  input: Content.resolve(explainedData, context),
});
const explained = explainedApp.entityFacet({
  kind: "processing-device",
  id: "native.a",
});
assert(
  !explained.sections.some(
    (section) =>
      section.id === "device-acquisition" ||
      section.id === "device-channel:crafting:native.a",
  ),
);
assert(
  explained.sections
    .find((section) => section.id === "device-recipe:native.recipe")
    .facts.some((fact) => fact.label === "学习方式"),
);
explainedApp.dispose();
const extraData = structuredClone(explainedData);
extraData.equipment.devices[0].acquisition.channels[0].conditions = [
  "different-native-recipe",
];
const extraApp = App.create({ input: Content.resolve(extraData, context) });
assert(
  extraApp
    .entityFacet({ kind: "processing-device", id: "native.a" })
    .sections.some(
      (section) => section.id === "device-channel:crafting:native.a",
    ),
  "An additional native rule remains even when its display wording is identical",
);
extraApp.dispose();
const pendingData = structuredClone(explainedData);
pendingData.equipment.devices[0].recipes[0].unlock.kind = "unknown";
pendingData.equipment.devices[0].acquisition.coverage = "partial";
const pendingApp = App.create({ input: Content.resolve(pendingData, context) });
assert(
  pendingApp
    .entityFacet({ kind: "processing-device", id: "native.a" })
    .sections.some((section) => section.id === "device-acquisition"),
);
assert(
  pendingApp
    .entityFacet({ kind: "processing-device", id: "native.a" })
    .sections.some(
      (section) => section.id === "device-channel:crafting:native.a",
    ),
);
pendingApp.dispose();
unknownApp.dispose();
coinApp.dispose();
gemApp.dispose();
application.dispose();
partialApplication.dispose();
process.stdout.write(
  JSON.stringify({
    passed: true,
    scope:
      "equipment current facts, native descriptor and canonical detail " +
      "targets, qualified alias rejection, building identity, partial " +
      "content, current state and storage",
  }) + "\n",
);
