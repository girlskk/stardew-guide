// Query/identity/projection regression checks on explicit current-contract facts.
"use strict";
const assert = require("node:assert/strict");
const {
  catalogue,
  spawnFacts,
  dropPlayer,
  rollPlayer,
} = require("../helpers/combat-fixture.cjs");
const Input = require("../../web/pc/contracts/effective-input.js");
const Content = require("../../web/pc/features/combat/content-model.js");
const State = require("../../web/pc/features/combat/state.js");
const Application = require("../../web/pc/features/combat/application.js");
const Storage = require("../../web/pc/features/combat/storage.js");
const Model = require("../../web/pc/features/combat/model.js");
const Definitions = require("../../web/pc/features/combat/definitions.js");
// Native Banana Pudding recipe purchase: retain learning facts/private sources,
// but neither an explicit recipe kind nor its native flag is a finished item.
for (const profile of ["vanilla", "modded"]) {
  for (const kind of ["recipe-shop", "shop"]) {
    const sample = catalogue();
    sample.profile = profile;
    const source = {
      id: "shop:IslandTrade:(O)904 (Recipe)",
      kind,
      pack: "V",
      requires: [],
      shopId: "IslandTrade",
      offerId: "(O)904 (Recipe)",
      itemIds: ["(O)904", "(O)881"],
      price: null,
      text: "姜岛商人（制作配方）",
      conditionText: "",
      conditions: [],
      isRecipe: true,
      sourceRefs: [
        "combat.equipment." +
          (profile === "vanilla" ? "vanilla" : "runtime") +
          ":Data/Shops#IslandTrade/(O)904 (Recipe)",
      ],
      purchase: {
        currency: 0,
        price: null,
        quotedPrice: null,
        tradeItemId: "(O)881",
        tradeAmount: 30,
      },
      player: {
        label: "姜岛商人（制作配方）",
        costText: "骨头碎片 ×30",
        quantityText: "按商店供货数量",
        conditionText: "",
      },
    };
    sample.items.push(
      {
        ...sample.items[0],
        id: "(O)881",
        name: "骨头碎片",
        nativeType: "O",
        nativeName: "Bone Fragment",
        acquisitions: [],
      },
      {
        ...sample.items[0],
        id: "(O)904",
        name: "香蕉布丁",
        nativeType: "O",
        nativeName: "Banana Pudding",
        acquisitions: [source],
      },
    );
    const before = JSON.stringify(sample);
    const application = Application.create({
      input: Content.resolve(
        sample,
        Input.create({ environment: profile, contentPacks: null }),
      ),
    });
    const facet = application.itemFacet({ id: "(O)904" }, {});
    const privateSource = application.entity("item", "(O)904").acquisition
      .direct;
    assert.deepEqual(
      facet.acquisitions,
      [],
      "Native recipe purchase does not become a public finished-food acquisition: " +
        profile +
        "/" +
        kind,
    );
    assert.deepEqual(
      privateSource,
      [source],
      "The private source topic retains the full native recipe-learning record",
    );
    assert.equal(
      Model.acquisitionPresentation(privateSource[0]).costText,
      "骨头碎片 ×30",
    );
    assert.equal(
      JSON.stringify(sample),
      before,
      "Public filtering never edits raw recipe relationships or costs",
    );
    application.dispose();
  }
}
{
  const columns = Definitions.columns("forging:reforge");
  const signature = columns.map(({ getValue, ...column }) => column);
  const rows = [
    ["name", "饰品", 210, true, true],
    ["reforgeStatus", "能否重铸", 180, false, true],
    ["reforgeChanges", "重铸变化", 320, false, true],
    ["results", "可能结果", 320, false, true],
    ["inputs", "材料消耗", 240, false, false],
    ["stage", "生成方式", 240, false, false],
    ["retention", "保留与覆盖", 240, false, false],
    ["facilities", "设施", 240, false, false],
    ["source", "来源", 110, false, false],
  ];
  const expected = rows.map(
    ([id, label, width, fixed, defaultVisible], defaultOrder) => ({
      id,
      label,
      kind: "text",
      unit: null,
      width,
      ...(id === "results" ? { fixedWidth: 320 } : {}),
      fixed,
      defaultOrder,
      defaultVisible,
    }),
  );
  assert.deepEqual(
    signature,
    expected,
    "The native reforge results column explicitly reserves 320px through " +
      "the existing fixedWidth contract; current labels and default " +
      "visibility follow the forging reading contract",
  );
  assert.equal(
    columns.find((column) => column.id === "results").fixedWidth,
    320,
  );
}
assert.equal(
  Definitions.columns("equipment:melee").find(
    (column) => column.id === "stat:speed",
  ).label,
  "攻击速度",
);
assert.equal(
  Definitions.columns("monsters:catalogue").find(
    (column) => column.id === "stat:speed",
  ).label,
  "基础速度",
);
assert.equal(Definitions.effectStatLabels.speed, "攻击速度");
assert.equal(Definitions.effectStatLabels.Speed, "移动速度");
for (const [value, unit, expected] of [
  [0.000001, "probability", "<0.1%"],
  [0, "probability", "0%"],
  [0.123456, "ratio", "12.3%"],
  [0.987654, "probability", "98.8%"],
  [1.23456, null, "1.2"],
  [-0.0001, null, "0"],
  [null, null, "—"],
  [true, null, "true"],
]) {
  assert.equal(
    Model.statText(value, unit),
    expected,
    "Combat stat presentation uses the shared one-decimal formatter without changing raw input",
  );
}
assert.equal(Model.floorRangeText(null), "");
assert.equal(Model.floorRangeText({ min: 121, max: null }), "121起");
assert.equal(Model.floorRangeText({ min: 8, max: 8 }), "8");
assert.equal(Model.floorRangeText({ min: 1, max: 120 }), "1–120");
assert.equal(
  Model.locationFloorText({
    id: "StardewValley.Locations.VolcanoDungeon",
    floorRange: { min: 0, max: 10 },
  }),
  "入口及第1–10层",
);
assert.equal(
  Model.locationFloorText({
    id: "fixture:other-location",
    floorRange: { min: 0, max: 10 },
  }),
  "0–10",
  "Volcano entrance wording uses its native location identity, not a global range rewrite",
);
{
  const sample = catalogue();
  const source = {
    id: "shop:native.shop:native.offer",
    kind: "shop",
    pack: "V",
    requires: [],
    shopId: "native.shop",
    offerId: "native.offer",
    itemIds: ["(W)4", "(O)fixture:ore"],
    price: 0,
    text: "中文商店",
    conditionText: "PLAYER_STAT Current mastery_4 1",
    sourceRefs: ["fixture:native-offer"],
    purchase: {
      currency: 0,
      price: 0,
      quotedPrice: 0,
      tradeItemId: "(O)fixture:ore",
      tradeAmount: 2,
    },
    player: {
      label: "中文商店",
      costText: "原生材料 ×2",
      quantityText: "1件",
      conditionText: "已解锁战斗精通",
    },
  };
  sample.equipment[0].acquisitions = [source];
  sample.items.find((item) => item.id === "(W)4").acquisitions = [source];
  Model.validate(sample);
  const application = Application.create({
    input: Content.resolve(
      sample,
      Input.create({ environment: "modded", contentPacks: null }),
    ),
  });
  const facet = application.itemFacet({ kind: "item", id: "(W)4" });
  const presentation = Model.acquisitionPresentation(source);
  const publicPresentation = facet.acquisitions[0];
  const { costText, quantityText, conditionText, ...identity } = presentation;
  assert.deepEqual(
    publicPresentation,
    {
      ...identity,
      cost: {
        type: "inline",
        tokens: [
          {
            type: "link",
            label: Model.itemName(sample, "(O)fixture:ore"),
            reference: { id: "(O)fixture:ore" },
          },
          " × 2",
        ],
      },
      quantity: quantityText,
      condition: conditionText,
    },
    "Public acquisition cells retain the native material and amount while " +
      "quantity/conditions use the original presenter",
  );
  assert(!Object.hasOwn(publicPresentation, "costText"));
  assert(
    !Object.hasOwn(publicPresentation, "links"),
    "A cost material is linked in its cost cell, without a second button",
  );
  assert.equal(presentation.costText, "原生材料 ×2");
  assert.equal(presentation.conditionText, "已解锁战斗精通");
  assert.deepEqual(presentation.identities, [
    { kind: "shop", shopId: "native.shop", offerId: "native.offer" },
  ]);
  assert(
    !facet.sections.some(
      (section) => section.id === "combat-acquisition:" + source.id,
    ),
    "Direct shop sources occur only in the common acquisition table",
  );
  assert.equal(
    source.conditionText,
    "PLAYER_STAT Current mastery_4 1",
    "The native condition remains a factual source field",
  );
  const invalid = structuredClone(sample);
  delete invalid.equipment[0].acquisitions[0].purchase;
  assert.throws(() => Model.validate(invalid), /purchase currency\/trade/);
  application.dispose();
}
const data = catalogue();
data.equipment[0].vanilla.name = "原版名称";
data.equipment[1].effects.push({
  id: "fixture:conditional-content",
  stat: "FishingLevel",
  value: 3,
  unit: "level",
  text: "额外内容依赖效果",
  conditionText: "事件未达也可查",
  requires: ["SNS"],
});
const context = (packs) =>
  Input.create({ environment: "modded", contentPacks: packs });
const app = (packs) =>
  Application.create({ input: Content.resolve(data, context(packs)) });
data.equipment[1].stats.defense = 7;
data.monsters[0].variantRules = [
  {
    id: "fixture:SNS-health",
    requires: ["SNS"],
    text: "SNS生命缩放规则",
    sourceRefs: ["fixture:rule"],
  },
  {
    id: "fixture:SVE-variant",
    requires: ["SVE"],
    text: "SVE强怪规则",
    sourceRefs: ["fixture:rule"],
  },
];
data.operations.push({
  ...data.operations[0],
  id: "fixture:output-operation",
  name: "产出装备操作",
  pack: "V",
  requires: ["BF"],
  primaryView: "forge",
  workshopKind: null,
  inputs: [],
  inputGroups: [],
  variantRules: [
    {
      id: "fixture:SNS-limit",
      requires: ["SNS"],
      text: "SNS普通组合限制",
      sourceRefs: ["fixture:rule"],
    },
    {
      id: "fixture:RSV-limit",
      requires: ["RSV"],
      text: "RSV普通组合限制",
      sourceRefs: ["fixture:rule"],
    },
  ],
  results: [
    {
      id: "fixture:equipment-result",
      itemId: "(S)fixture:shirt",
      quantity: 1,
      text: "产出本体；强化和继承另有条件",
      effects: [
        data.equipment[1].effects[0],
        {
          id: "fixture:additional-result",
          stat: "defense",
          value: 3,
          unit: "point",
          text: "独立强化规则＋3",
          conditionText: "阶段满足时",
        },
      ],
      conditionText: "第三阶段才产出",
    },
  ],
});
const tailoring = {
  id: "fixture:tailoring",
  kind: "tailoring",
  pack: "BF",
  requires: [],
  player: {
    label: "缝纫机裁缝",
    costText: "",
    quantityText: "",
    conditionText: "实际裁缝条件",
  },
  text: "左槽材料保留；右槽必须同时满足全部标签，从候选任选一件并消耗；原生性别分支与随机产出互斥。",
  conditionText: "实际裁缝条件",
  sourceRefs: ["fixture:tailoring"],
  itemIds: ["(W)4", "(O)fixture:ore"],
  materials: [
    {
      slot: "left",
      itemId: "(W)4",
      itemIds: ["(W)4"],
      requiredTags: ["fixture_left"],
      count: 1,
      consumed: false,
      text: "左槽：固定材料",
    },
    {
      slot: "right",
      itemId: null,
      itemIds: ["(W)4", "(O)fixture:ore"],
      requiredTags: ["fixture_a", "fixture_b"],
      count: 1,
      consumed: true,
      text: "右槽：同时满足两个标签，候选任选一件",
    },
  ],
  outputCount: 1,
};
data.equipment[1].acquisitions = [tailoring];
data.items.find((item) => item.id === "(S)fixture:shirt").acquisitions = [
  tailoring,
];
const longMechanism = "保留完整的特殊触发与叠加条件。".repeat(50);
data.equipment[1].effects.push({
  id: "fixture:long-mechanism",
  stat: null,
  value: null,
  unit: null,
  text: longMechanism,
  conditionText: "穿戴后满足触发条件",
});
data.drops[0].rolls.push({
  itemId: "(S)fixture:shirt",
  specialToken: null,
  quantity: 1,
  probability: 0.1,
  probabilityKind: "independent-roll",
  conditionText: "实际掉落条件",
  text: "已证衣物掉落",
  player: rollPlayer({
    conditionText: "实际掉落条件",
    noteText: "已证衣物掉落",
  }),
});
const complete = app(null);
for (const [kind, collection] of [
  ["combat-monster", "monsters"],
  ["combat-location", "locations"],
  ["combat-operation", "operations"],
  ["combat-skill", "skills"],
]) {
  const native = data[collection][0];
  assert(native, "Independent fixture covers " + collection);
  const reference = { kind, id: native.id };
  const value = complete.describe(reference);
  assert(!Object.hasOwn(value, "schemaVersion"));
  assert.equal(value.status, "ready");
  assert(value.brief);
  assert(value.acquisition.summary);
  assert.equal(value.owner, "combat");
  assert.deepEqual(value.nativeReference, reference);
  assert.deepEqual(value.detailReference, reference);
  assert.equal(value.item.id, native.id);
  assert.equal(value.item.contentPack, native.pack);
  assert.equal(value.coreFacts, "domain");
  assert.deepEqual(value.evidenceSelectors, [
    "combat-data.json#" + collection + "/" + native.id,
  ]);
}
const combatItem = complete.describe({ id: "(W)4" });
assert.equal(combatItem.status, "ready");
assert.deepEqual(combatItem.nativeReference, { kind: "item", id: "(W)4" });
assert.deepEqual(combatItem.detailReference, { id: "(W)4" });
assert.equal(combatItem.classification.primaryId, "equipment");
assert.deepEqual(
  complete.describe({ kind: "combat-location", id: "missing" }),
  { status: "unavailable" },
);
const shieldRow = complete.query({
  role: "equipment",
  category: "shields",
  preferences: State.defaults(data),
}).rows[0];
assert.equal(shieldRow.acquisition, "本期尚未收录获取渠道");
assert.match(
  complete.query({
    role: "equipment",
    category: "melee",
    preferences: State.defaults(data),
  }).rows[0].acquisition,
  /讨伐奖励/,
  "Known same-domain reward overrides a missing direct acquisition status",
);
const clothingAcquisition = complete.query({
  role: "equipment",
  category: "clothing",
  preferences: State.defaults(data),
}).rows[0].acquisition;
assert.doesNotMatch(
  clothingAcquisition,
  /已证衣物掉落/,
  "Main table does not contain complete drop rule text",
);
assert(
  complete
    .item("(S)fixture:shirt")
    .acquisition.searchTerms.some((text) => text.includes("已证衣物掉落")),
);
assert.match(clothingAcquisition, /另一洞穴/);
assert.doesNotMatch(
  clothingAcquisition,
  /尚未收录/,
  "Equipment table uses known drop/spawn sources rather than a missing-channel status",
);
let preferences = State.patch(data, State.defaults(data), {
  role: "equipment",
  categories: { equipment: "shields" },
  groups: { "equipment:shields": { search: "保留搜索" } },
  sorts: { "equipment:shields": ["effects", -1] },
  visibleColumns: { "equipment:shields": ["name", "effects"] },
});
const sword = complete.query({
  role: "equipment",
  category: "melee",
  preferences,
}).rows[0];
assert.equal(
  sword.stats.minDamage,
  80,
  "Full Mod facts use actual modified native values",
);
const partial = app(["BF"]);
const projection = partial.query({
  role: "equipment",
  category: "melee",
  preferences,
}).rows[0];
assert.equal(
  projection.stats.minDamage,
  10,
  "Closing the proven modifier restores baseline for the same native item",
);
assert.equal(partial.item("(W)4").record.id, "(W)4");
assert.equal(partial.skill("fixture:skill").status, "excluded");
assert.equal(
  partial.item("translated name").status,
  "not-found",
  "Display names never become identity aliases",
);
assert.equal(
  partial.item("(W)4").record.name,
  "原版名称",
  "Baseline restoration updates the base item and equipment together",
);
assert(
  !partial
    .item("(S)fixture:shirt")
    .equipment.effects.some(
      (effect) => effect.id === "fixture:conditional-content",
    ),
  "Extra effect content dependencies are projected without hiding its base item",
);
assert(
  complete
    .item("(S)fixture:shirt")
    .equipment.effects.some(
      (effect) => effect.conditionText === "事件未达也可查",
    ),
  "Event conditions remain visible independent of personal progress",
);
assert.equal(
  complete.item("(S)fixture:shirt").acquisition.direct[0].materials[1].itemIds
    .length,
  2,
);
assert.equal(
  partial.item("(S)fixture:shirt").acquisition.direct.length,
  1,
  "Closing one OR material candidate does not remove a still-valid tailoring channel",
);
assert.deepEqual(
  partial.item("(S)fixture:shirt").acquisition.direct[0].materials[1].itemIds,
  ["(W)4"],
);
assert.deepEqual(
  partial.item("(S)fixture:shirt").acquisition.direct[0].materials[1]
    .requiredTags,
  ["fixture_a", "fixture_b"],
);
assert.equal(
  Model.resultProjection(partial.item("(W)4").data, {
    id: "fixture:baseline-output",
    itemId: "(W)4",
    quantity: 1,
    text: "产出",
    effects: [],
    conditionText: "",
  }).stats.minDamage,
  10,
  "Output projections use effective baseline equipment after its modifier closes",
);
assert.equal(
  complete.query({ role: "equipment", category: "clothing", preferences })
    .rows[0].name,
  sword.name,
);
assert.notEqual(
  complete.query({ role: "equipment", category: "clothing", preferences })
    .rows[0].id,
  sword.id,
  "Identical names do not merge different native entities",
);
const fallback = partial.resolveRoute(
  { role: "equipment", category: "shields" },
  preferences,
);
assert.equal(fallback.route.category, "melee");
assert.equal(fallback.replace, true);
assert.equal(preferences.categories.equipment, "shields");
assert.equal(preferences.groups["equipment:shields"].search, "保留搜索");
assert.equal(
  complete.resolveRoute({ role: "equipment" }, preferences).route.category,
  "shields",
  "Legal saved choice is usable after restoring content",
);
assert.equal(
  partial.resolveRoute({ role: "skills" }, preferences).route.role,
  "equipment",
);
assert.equal(
  partial.resolveRoute({ role: "forging", category: "workshop" }, preferences)
    .route.category,
  "forge",
);
const choices = complete.choices({
  role: "equipment",
  category: "clothing",
  preferences: State.defaults(data),
});
assert(choices.effects.some((row) => row.id === "Speed"));
preferences = State.patch(data, preferences, {
  groups: { "forging:workshop": { effect: "MiningLevel" } },
});
const operations = complete.query({
  role: "forging",
  category: "workshop",
  preferences,
});
assert.equal(operations.rows.length, 1);
assert.match(operations.rows[0].results, /采矿等级＋2/);
assert.match(
  operations.rows[0].results,
  /速度－1/,
  "Effect filtering retains complete operation including its cost and negative effects",
);
assert.equal(operations.rows[0].costs, "200金");
assert.equal(
  complete.item("(O)fixture:ore").status,
  "found",
  "Ordinary material has a same-domain public detail entry",
);
const shortChoice = choices.effects.find(
  (row) => row.id === "fixture:long-mechanism",
);
assert(shortChoice.label.startsWith(data.equipment[1].name));
assert(
  shortChoice.label.length < 80,
  "Native effect options have a concise presentation label",
);
assert(shortChoice.title.includes(longMechanism));
assert(
  complete
    .query({
      role: "equipment",
      category: "clothing",
      preferences: State.defaults(data),
    })
    .rows[0].effects.includes(longMechanism),
  "Mechanisms without a source-authored summary remain complete",
);
const before = operations.rows;
preferences = State.patch(data, preferences, {
  sorts: { "forging:workshop": ["name", -1] },
});
const sorted = complete.query({
  role: "forging",
  category: "workshop",
  preferences,
});
assert.equal(
  sorted.rows[0],
  before[0],
  "Sorting reuses projected business rows",
);
preferences = State.patch(data, preferences, {
  groups: { "equipment:melee": { sources: [] } },
});
const empty = complete.query({
  role: "equipment",
  category: "melee",
  preferences,
});
assert.equal(empty.emptyReason, "filtered-empty");
assert.equal(
  complete.resolveRoute({ role: "equipment", category: "melee" }, preferences)
    .replace,
  false,
  "A zero-row filter does not navigate away",
);
const reset = State.resetFilters(data, preferences, "equipment:melee");
assert.deepEqual(reset.sorts, preferences.sorts);
assert.deepEqual(reset.visibleColumns, preferences.visibleColumns);
assert.deepEqual(
  reset.groups["equipment:shields"],
  preferences.groups["equipment:shields"],
);
const memory = new Map();
const storage = Storage.create({
  storage: {
    getItem: (key) => memory.get(key),
    setItem: (key, value) => memory.set(key, value),
  },
  data,
  state: State,
});
storage.write(preferences);
assert.deepEqual(storage.read(), preferences);
assert.equal(storage.key, "stardew-guide-combat-v11:modded");
assert.equal(
  State.normalize(data, {
    categories: { equipment: "shields" },
  }).categories.equipment,
  "melee",
  "No legacy schema restoration",
);
const noSNS = Content.resolve(data, context(["BF"])).facts.visibleData;
assert.equal(noSNS.spawns.length, 0);
assert.equal(noSNS.drops.length, 0);
assert(
  noSNS.operations.every((row) => row.pack !== "SNS"),
  "Content projection retains reference closure while keeping legal base operations",
);
const output = complete.operation("fixture:output-operation");
const outputRow = complete
  .query({
    role: "forging",
    category: "forge",
    preferences: State.defaults(data),
  })
  .rows.find((row) => row.id === output.id);
const projected = Model.resultProjection(output.data, output.record.results[0]);
assert.doesNotMatch(
  outputRow.results,
  /产出基础属性|防御 7|速度－1/,
  "Equipment output summaries do not duplicate its complete equipment detail",
);
assert.deepEqual(outputRow.resultItems, [
  {
    id: "(S)fixture:shirt",
    name: data.items.find((item) => item.id === "(S)fixture:shirt").name,
    quantity: 1,
  },
]);
assert.match(outputRow.resultSummary, /第三阶段才产出/);
assert.match(
  outputRow.resultSummary,
  /独立强化规则＋3/,
  "The operation own additional effects remain in its compact result",
);
assert(
  outputRow.searchTerms.some((text) => text.includes("速度－1")),
  "Linked equipment full effects remain searchable",
);
assert.equal(
  projected.stats.defense,
  7,
  "Output base values are not combined with strengthening effects",
);
assert.equal(
  projected.effects.filter(
    (effect) => effect.id === data.equipment[1].effects[0].id,
  ).length,
  1,
  "A same native effect ID is displayed once",
);
assert(
  projected.effects.some((effect) => effect.id === "fixture:additional-result"),
);
assert(
  outputRow.effectIds.includes("Speed"),
  "An output equipment effect participates in operation queries without a duplicated rule",
);
const locationInformation = complete.location("fixture:location").information;
assert.equal(locationInformation.locationId, "fixture:location");
assert.equal(locationInformation.entryText, "测试进入规则");
assert.equal(locationInformation.areaText, "实际区域");
assert.equal(locationInformation.floorText, "1–5");
assert(
  !Object.hasOwn(locationInformation, "monsters") &&
    !Object.hasOwn(locationInformation, "drops"),
  "Location information is independent of relation list pages",
);
assert.equal(Model.locationInformation(data, "translated location"), null);
for (const row of complete.query({
  role: "monsters",
  category: "catalogue",
  preferences: State.defaults(data),
}).rows) {
  const detail = Model.monsterSpawnRules(
    complete.monster(row.entityId).data,
    row.entityId,
    row.locationId,
  );
  assert.equal(row.spawnRuleCount, detail?.ruleCount || 0);
  assert.equal(row.hasSpawnRuleDetails, !!detail);
  assert.match(row.spawnSummary, /事件生成规则/);
  assert.doesNotMatch(
    row.spawnSummary,
    /真实候选/,
    "Main overview never copies each candidate condition",
  );
}
{
  const sourcesData = structuredClone(data);
  const operation = sourcesData.operations.find(
    (row) => row.id === "fixture:output-operation",
  );
  operation.results.push({
    ...operation.results[0],
    id: "fixture:another-output",
    itemId: "(W)4",
  });
  operation.inputGroups = [
    {
      id: "fixture:source-options",
      name: "目标",
      optional: false,
      selectionRole: "destination",
      unlockRequirement: null,
      effectStatus: null,
      text: "",
      choices: [
        {
          id: "fixture:shirt-option",
          name: "目标衣物",
          itemId: "(S)fixture:shirt",
          quantity: 1,
          unlockRequirement: { skillId: "fixture:skill", level: 2 },
          effectStatus: null,
          resultIds: ["fixture:equipment-result"],
          conditionText: "",
          text: "",
          effects: [],
        },
      ],
    },
  ];
  const sources = Model.itemSources(sourcesData, "(S)fixture:shirt");
  const matched = sources.operationSources.find(
    (source) => source.operationId === operation.id,
  );
  assert.equal(
    matched.operation.results.length,
    2,
    "Full operation keeps every result",
  );
  assert.deepEqual(
    matched.results.map((result) => result.itemId),
    ["(S)fixture:shirt"],
    "Item acquisition only projects matching native outputs",
  );
  assert.deepEqual(
    matched.unlockRequirements.map((value) => [value.skillId, value.level]),
    [["fixture:skill", 2]],
  );
  assert.match(sources.summary, /产出装备操作/);
  assert.doesNotMatch(sources.summary, /制作与锻造/);
}
const mixed = app(["BF", "SVE"]);
const mixedMonster = mixed
  .query({
    role: "monsters",
    category: "catalogue",
    preferences: State.defaults(data),
  })
  .rows.find((row) => row.entityId === "fixture:monster");
assert(mixedMonster.searchTerms.includes("SVE强怪规则"));
assert(!mixedMonster.searchTerms.includes("SNS生命缩放规则"));
assert(
  !mixedMonster.mechanism.includes("SVE强怪规则"),
  "Optional mechanism cells are concise states, complete rules stay in search/detail",
);
assert.equal(mixedMonster.stats.health, 100);
const fullMonster = complete
  .query({
    role: "monsters",
    category: "catalogue",
    preferences: State.defaults(data),
  })
  .rows.find((row) => row.entityId === "fixture:monster");
assert(fullMonster.searchTerms.includes("SNS生命缩放规则"));
assert.match(outputRow.conditions, /SNS普通组合限制/);
assert.match(outputRow.conditions, /RSV普通组合限制/);
assert.doesNotMatch(
  mixed.query({
    role: "forging",
    category: "forge",
    preferences: State.defaults(data),
  }).rows[0].conditions,
  /SNS|RSV/,
);
const searched = State.patch(data, State.defaults(data), {
  groups: { "monsters:catalogue": { search: "SNS生命缩放规则" } },
});
assert.equal(
  complete.query({
    role: "monsters",
    category: "catalogue",
    preferences: searched,
  }).rows.length,
  2,
);
assert.equal(
  mixed.query({
    role: "monsters",
    category: "catalogue",
    preferences: searched,
  }).rows.length,
  0,
);
mixed.dispose();
assert.equal(complete.location("fixture:location").status, "found");
assert.equal(
  complete.query({
    role: "locations",
    category: "catalogue",
    preferences: State.defaults(data),
  }).rows.length,
  4,
);
assert(
  complete
    .query({
      role: "monsters",
      category: "catalogue",
      preferences: State.defaults(data),
    })
    .rows.some((row) => row.locationId === data.locations[1].id),
  "A multi-location spawn yields distinct known native pair rows",
);
const modMonster = complete
  .query({
    role: "monsters",
    category: "catalogue",
    preferences: State.defaults(data),
  })
  .rows.find((row) => row.entityId === "fixture:mod-monster");
assert(modMonster.searchTerms.includes("第一次判定"));
assert(
  modMonster.searchTerms.includes("第二次判定"),
  "Repeated item rolls remain distinct",
);
assert.equal(modMonster.rewardSummary.specific.itemCount, 2);
assert.equal(modMonster.rewardSummary.common.itemCount, 0);
assert.equal(modMonster.rewardSummary.countText, "直接2种");
assert.equal(
  modMonster.drops,
  modMonster.specificRewardPreview.entries.map((item) => item.name).join("、") +
    "；直接2种",
);
assert.equal(
  modMonster.relations,
  Model.monsterDetailQuery(
    complete.monster("fixture:mod-monster").data,
    modMonster.entityId,
    { locationId: modMonster.locationId, sourceKind: modMonster.sourceKind },
  ).relations,
  "Rows and details consume the same native pair projection",
);
assert.match(
  operations.rows[0].results,
  /可选合金槽按所选候选生效/,
  "Optional slots remain part of the same complete operation",
);
const materialSources = complete.item("(O)fixture:ore").acquisition;
assert.equal(materialSources.statusText, "");
assert.match(materialSources.summary, /掉落/);
assert.doesNotMatch(
  materialSources.summary,
  /测试怪物|模组怪物/,
  "Acquisition overview omits individual monster names",
);
assert.match(materialSources.summary, /另一洞穴/);
assert.equal(
  materialSources.drops[0].rolls.length,
  2,
  "Acquisition relations preserve repeated roll paths",
);
assert.equal(materialSources.drops[0].spawns.length, 1);
// Overview/detail contract: native relations, bounded previews and complete search.
{
  const sample = catalogue();
  const common = (id, name, extra = {}) => ({
    id,
    name,
    pack: "V",
    requires: [],
    description: "",
    conditionText: "",
    sourceRefs: ["fixture:readability"],
    ...(extra.nativeType ? { placementEffect: null } : {}),
    ...(extra.stats && !extra.itemId
      ? { isGlider: false, behaviorRules: [] }
      : {}),
    ...(Object.hasOwn(extra, "floorRange")
      ? { entryText: "进入条件未收录", entrySourceRefs: [] }
      : {}),
    ...extra,
    ...(Array.isArray(extra.choices)
      ? { probabilityFacts: spawnFacts(id) }
      : {}),
    ...(Array.isArray(extra.rolls)
      ? {
          player: dropPlayer(id),
          rolls: extra.rolls.map((roll) => ({
            ...roll,
            player: rollPlayer({
              monsterIds: extra.monsterIds || [],
              conditionText: roll.conditionText || "",
              noteText: roll.text || "",
            }),
          })),
        }
      : {}),
  });
  const home = sample.locations[0];
  const baseMonster = sample.monsters[0];
  baseMonster.description = "完整基础说明不可放入主表。".repeat(100);
  const extraMonsters = Array.from({ length: 4 }, (_, i) =>
    common("fixture:overview-monster:" + i, i < 2 ? "同名怪物" : "怪物" + i, {
      stats: { health: 30 + i },
    }),
  );
  const specialMonster = common(
    "fixture:special-only-monster",
    "特殊机制怪物",
    { stats: { health: 10 } },
  );
  sample.monsters.push(...extraMonsters, specialMonster);
  const extraLocations = Array.from({ length: 4 }, (_, i) =>
    common("fixture:overview-location:" + i, i < 2 ? "同名地点" : "地点" + i, {
      regionText: "区域" + i,
      floorRange: null,
      spawnContextText: "实际进入说明",
    }),
  );
  const foreign = common("fixture:foreign-location", "外地洞穴", {
    regionText: "其他区域",
    floorRange: null,
    spawnContextText: "",
  });
  const modLocation = common("fixture:mod-location", "额外模组地点", {
    pack: "SNS",
    regionText: "模组区域",
    floorRange: null,
    spawnContextText: "",
  });
  sample.locations.push(...extraLocations, foreign, modLocation);
  const extraItems = Array.from({ length: 4 }, (_, i) =>
    common("(O)fixture:overview-drop:" + i, i < 2 ? "同名掉落" : "材料" + i, {
      heldEffect: null,
      nativeType: "Object",
      nativeName: "native material " + i,
      acquisitions: [],
      acquisitionStatusText: "本期尚未收录获取渠道",
    }),
  );
  sample.items.push(...extraItems);
  const primary = common("fixture:overview-spawn", "完整出现规则", {
    monsterIds: [
      baseMonster.id,
      ...extraMonsters.map((x) => x.id),
      specialMonster.id,
    ],
    locationIds: [home.id, ...extraLocations.map((x) => x.id)],
    methodText: "按原生条件生成",
    countText: "完整生成数量",
    probabilityText: "不是每层总概率",
    timingText: "本次生成时",
    choices: [],
    conditionText: "预览外生成条件。".repeat(100),
    variantText: "生成完整变体",
  });
  const repeated = {
    ...primary,
    id: "fixture:overview-repeat-spawn",
    monsterIds: [baseMonster.id],
    locationIds: [home.id, foreign.id, modLocation.id],
  };
  sample.spawns.push(primary, repeated);
  const roll = (itemId, text) => ({
    itemId,
    quantity: 1,
    probability: 0.2,
    probabilityKind: "independent-roll",
    text,
    conditionText: "额外路径",
  });
  const global = common("fixture:overview-global-drop", "无地点限定掉落", {
    monsterIds: [baseMonster.id, ...extraMonsters.map((x) => x.id)],
    locationIds: [],
    rolls: [
      roll(extraItems[0].id, "第一次判定"),
      roll(extraItems[0].id, "第二次判定"),
      ...extraItems
        .slice(1)
        .map((item, i) =>
          roll(item.id, i === 2 ? "预览外掉落条件" : "其余判定"),
        ),
    ],
    ruleText: "每条roll独立，重复物品不合并",
  });
  const elsewhere = common("fixture:overview-foreign-drop", "仅限外地的掉落", {
    monsterIds: [baseMonster.id],
    locationIds: [foreign.id],
    rolls: [roll(extraItems[3].id, "仅外地才有的检索词")],
    ruleText: "外地专属条件",
  });
  const regional = common("fixture:overview-regional-drop", "本区域机制", {
    monsterIds: [],
    locationIds: [home.id],
    rolls: [],
    ruleText: "本地未列明物品的特殊规则",
  });
  const special = common("fixture:overview-special-drop", "特殊机制掉落", {
    monsterIds: [specialMonster.id],
    locationIds: [],
    rolls: [],
    ruleText: "特殊条件机制，不能写成零掉落",
  });
  sample.drops.push(global, elsewhere, regional, special);
  const make = (packs) =>
    Application.create({
      input: Content.resolve(
        sample,
        Input.create({ environment: "modded", contentPacks: packs }),
      ),
    });
  const all = make(null);
  const base = make([]);
  const defaults = State.defaults(sample);
  const row = Model.monsterRow(
    all.monster(baseMonster.id).data,
    all.monster(baseMonster.id).record,
  );
  const where = Model.locationRow(
    all.location(home.id).data,
    all.location(home.id).record,
  );
  assert.equal(
    where.areas,
    home.regionText,
    "Explicit region text is not duplicated with the same floor range",
  );
  assert.equal(
    Model.locationRow(sample, {
      ...home,
      regionText: "",
      floorRange: { min: 121, max: null },
    }).areas,
    "楼层 121起",
  );
  assert.equal(
    Model.locationRow(sample, { ...home, regionText: "", floorRange: null })
      .areas,
    "",
  );
  assert.equal(row.relations, all.monster(baseMonster.id).relations);
  assert.equal(where.relations, all.location(home.id).relations);
  assert.equal(row.relations.previews.locations.entries.length, 3);
  assert.equal(
    row.relations.previews.locations.total,
    8,
    "Multiple spawn relations deduplicate by native location ID",
  );
  assert.equal(where.relations.previews.monsters.entries.length, 3);
  assert.equal(
    where.relations.previews.monsters.total,
    7,
    "Identical labels still count distinct native monster records",
  );
  assert.equal(row.relations.previews.drops.entries.length, 3);
  assert.equal(
    row.relations.previews.drops.total,
    4,
    "Same-name and repeated-roll items use unique native IDs",
  );
  assert.equal(row.relations.previews.drops.ruleCount, 2);
  assert.equal(
    row.relations.drops.find((x) => x.id === global.id).rolls.length,
    5,
    "All five original roll paths remain intact",
  );
  assert(where.relations.monsterDrops.some((x) => x.id === global.id));
  assert(where.relations.regionalDrops.some((x) => x.id === regional.id));
  assert(
    !where.relations.drops.some((x) => x.id === elsewhere.id),
    "Explicitly foreign drops cannot enter this location",
  );
  assert(
    !where.searchTerms.some((text) => text.includes("仅外地才有的检索词")),
    "Other-area conditions do not pollute local search",
  );
  assert.equal(
    where.relations.dropLinks.find((x) => x.id === global.id).monsters.length,
    5,
    "Local rule links consume the model intersection",
  );
  assert(
    row.locations.length < 140 &&
      row.drops.length < 140 &&
      row.mechanism.length < 40,
  );
  assert(
    where.monsters.length < 140 &&
      where.drops.length < 140 &&
      where.conditions.length < 40,
    "Optional cells remain brief even if enabled",
  );
  assert(!row.drops.includes(extraItems[3].name));
  const searched = (application, role, query) =>
    application.query({
      role,
      category: "catalogue",
      preferences: State.patch(sample, defaults, {
        groups: { [role + ":catalogue"]: { search: query } },
      }),
    }).rows;
  assert(
    searched(all, "monsters", "预览外掉落条件").some(
      (x) => x.entityId === baseMonster.id,
    ),
  );
  assert(
    searched(all, "monsters", extraItems[3].name).some(
      (x) => x.entityId === baseMonster.id,
    ),
  );
  assert(
    searched(all, "locations", "预览外生成条件").some(
      (x) => x.entityId === home.id,
    ),
  );
  assert(
    searched(all, "monsters", "20%").some((x) => x.entityId === baseMonster.id),
    "Formatted probabilities remain searchable",
  );
  const blocked = State.patch(sample, defaults, {
    groups: { "monsters:catalogue": { search: "预览外掉落条件", sources: [] } },
  });
  assert.equal(
    all.query({ role: "monsters", category: "catalogue", preferences: blocked })
      .rows.length,
    0,
    "Full-text matches do not bypass source filters",
  );
  assert.equal(
    base.monster(baseMonster.id).relations.previews.locations.total,
    6,
    "Closing sources changes full native relation counts",
  );
  assert(
    !base
      .monster(baseMonster.id)
      .relations.locations.some((x) => x.id === modLocation.id),
  );
  assert.equal(base.location(home.id).relations.previews.monsters.total, 6);
  const specialRow = all
    .query({ role: "monsters", category: "catalogue", preferences: defaults })
    .rows.find((x) => x.entityId === specialMonster.id);
  assert.equal(specialRow.relations.previews.drops.total, 0);
  assert.equal(specialRow.relations.previews.drops.ruleCount, 1);
  assert.match(specialRow.drops, /已收录直接奖励规则/);
  assert.doesNotMatch(specialRow.drops, /0种|没有掉落/);
  assert.deepEqual(defaults.visibleColumns["monsters:catalogue"], [
    "name",
    "locations",
    "drops",
    "stat:health",
    "stat:damage",
    "stat:defense",
    "source",
    "spawnRules",
  ]);
  assert.deepEqual(defaults.visibleColumns["locations:catalogue"], [
    "name",
    "monster",
    "areas",
    "drops",
    "source",
  ]);
  const allColumns = Definitions.columns("monsters:catalogue").map((x) => x.id);
  const saved = State.normalize(sample, {
    ...defaults,
    visibleColumns: {
      ...defaults.visibleColumns,
      "monsters:catalogue": allColumns,
    },
  });
  assert.deepEqual(
    saved.visibleColumns["monsters:catalogue"],
    allColumns,
    "Current legal explicit column selections still restore",
  );
  assert.throws(
    () => Model.monsterRelations(sample, "display label"),
    /Unknown combat monster/,
  );
  assert.throws(
    () => Model.locationRelations(sample, "display label"),
    /Unknown combat location/,
  );
  all.dispose();
  base.dispose();
}
// Melee exposes only extra effects; legal scoped apparel filters retain unavailable choices.
{
  const sample = catalogue();
  sample.equipment[0].stats.speed = -2;
  sample.equipment[0].stats.defense = 0;
  sample.equipment[0].specialAction = {
    id: "fixture:weapon-action",
    name: "格挡",
    summary: "右键格挡",
    text: "右键格挡；完整持续和冷却条件",
    cooldownSeconds: 4,
    sourceRefs: ["fixture:action"],
  };
  sample.equipment[0].usageSummary = "短机制";
  sample.equipment[0].mechanismText = "完整机制".repeat(100);
  sample.equipment[0].effects.push({
    id: "fixture:shared-capacity",
    stat: null,
    value: null,
    unit: null,
    overview: false,
    summary: "共同基础容量",
    text: "完整共同容量规则",
  });
  sample.equipment[1].effects.push({
    id: "fixture:brief-effect",
    stat: null,
    value: null,
    unit: null,
    summary: "短效果",
    text: "完整长效果".repeat(100),
  });
  sample.equipment[1].effects.push({
    id: "fixture:content-effect",
    stat: "FishingLevel",
    value: 1,
    unit: "level",
    text: "内容限定钓鱼等级",
    requires: ["SNS"],
  });
  const make = (packs) =>
    Application.create({ input: Content.resolve(sample, context(packs)) });
  const all = make(null);
  const hidden = make(["BF"]);
  const defaults = State.defaults(sample);
  const scope = { role: "equipment", category: "melee", preferences: defaults };
  assert.deepEqual(
    all.choices(scope).effects,
    [],
    "Base melee stats and common mechanisms do not become extra-effect options",
  );
  assert(
    !Definitions.equipmentFilterIds(sample.equipment[0]).some((id) =>
      id.startsWith("stat:"),
    ),
    "Even negative native melee stats remain sorting values only",
  );
  const removed = State.patch(sample, defaults, {
    groups: { "equipment:melee": { effect: "stat:speed" } },
  });
  assert.equal(
    removed.groups["equipment:melee"].effect,
    "all",
    "A stat available in a different category cannot remain a legal melee filter",
  );
  assert.equal(
    State.patch(sample, defaults, {
      groups: { "equipment:melee": { effect: "MiningLevel" } },
    }).groups["equipment:melee"].effect,
    "all",
    "Unrelated skill/apparel effects cannot normalize as melee choices",
  );
  const selected = State.patch(sample, defaults, {
    groups: {
      "equipment:clothing": { effect: "FishingLevel", search: "不存在的查询" },
    },
  });
  const unavailable = all
    .choices({ role: "equipment", category: "clothing", preferences: selected })
    .effects.find((option) => option.id === "FishingLevel");
  assert.equal(unavailable.count, 0);
  assert(unavailable.unavailable);
  assert.match(unavailable.label, /当前条件无匹配/);
  assert.equal(
    State.normalize(sample, selected).groups["equipment:clothing"].effect,
    "FishingLevel",
  );
  const shirtChoice = State.patch(sample, defaults, {
    groups: { "equipment:clothing": { effect: "FishingLevel" } },
  });
  const hiddenOption = hidden
    .choices({
      role: "equipment",
      category: "clothing",
      preferences: shirtChoice,
    })
    .effects.find((option) => option.id === "FishingLevel");
  assert(hiddenOption.unavailable);
  assert.equal(hiddenOption.count, 0);
  assert.equal(
    all.query({
      role: "equipment",
      category: "clothing",
      preferences: shirtChoice,
    }).rows.length,
    1,
    "Restoring allowed content restores the same legal selected effect",
  );
  const weapon = all.query(scope).rows[0];
  assert.equal(weapon.effects, "—");
  assert.equal(weapon.stats.speed, -2);
  assert.equal(weapon.mechanism, "短机制");
  assert.equal(weapon.specialAction, "右键格挡");
  assert(
    weapon.searchTerms.some((text) =>
      text.includes(sample.equipment[0].mechanismText),
    ),
  );
  assert(weapon.searchTerms.includes(sample.equipment[0].specialAction.text));
  assert.equal(
    Model.resultProjection(all.item("(W)4").data, {
      itemId: "(W)4",
      effects: [],
    }).specialAction,
    sample.equipment[0].specialAction,
  );
  assert.match(
    Model.resultText(all.item("(W)4").data, {
      itemId: "(W)4",
      effects: [],
      text: "产出",
    }),
    /完整持续和冷却条件/,
  );
  const shield = all.query({
    role: "equipment",
    category: "shields",
    preferences: defaults,
  }).rows[0];
  const sortColumn = Definitions.columns("equipment:melee").find(
    (column) => column.id === "stat:speed",
  );
  assert.equal(sortColumn.getValue(weapon), -2);
  assert.deepEqual(
    Model.sort(
      [
        { ...weapon, id: "a", stats: { speed: 2 } },
        { ...weapon, id: "b", stats: { speed: -2 } },
      ],
      [sortColumn],
      ["stat:speed", 1],
    ).map((row) => row.id),
    ["b", "a"],
    "Negative and positive base melee properties remain numerically sortable",
  );
  assert.equal(shield.slotId, sample.equipment[2].slot);
  const shirt = all.query({
    role: "equipment",
    category: "clothing",
    preferences: defaults,
  }).rows[0];
  assert(shirt.effects.includes("短效果"));
  assert(!shirt.effects.includes("完整长效果"));
  assert.equal(shirt.hasExtraAttributes, true);
  assert(
    all
      .item("(S)fixture:shirt")
      .equipment.effects.some((effect) => effect.text.includes("完整长效果")),
    "Source-authored summaries do not replace complete facts",
  );
  const sourcesEmpty = State.patch(sample, defaults, {
    groups: { "equipment:melee": { sources: [] } },
  });
  assert.deepEqual(
    all.choices({ ...scope, preferences: sourcesEmpty }).effects,
    [],
  );
  const forged = all.choices({
    role: "forging",
    category: "workshop",
    preferences: defaults,
  });
  assert.deepEqual(forged.effects, [], "Workshop effect query is retired");
  assert.equal(forged.filterPolicy.effect, false);
  const baselineSample = catalogue();
  baselineSample.equipment[0].stats.speed = 0;
  baselineSample.equipment[0].vanilla.stats.speed = 2;
  const baseline = Application.create({
    input: Content.resolve(baselineSample, context(["BF"])),
  });
  const baselinePrefs = State.patch(
    baselineSample,
    State.defaults(baselineSample),
    { groups: { "equipment:melee": { effect: "stat:speed" } } },
  );
  assert.equal(
    baselinePrefs.groups["equipment:melee"].effect,
    "all",
    "Original projection stats do not reintroduce forbidden melee stat choices",
  );
  baseline.dispose();
  assert(
    !Definitions.equipmentHasExtraAttributes({
      effects: [{ value: 0 }, { value: -5, overview: false }],
    }),
  );
  assert(Definitions.equipmentHasExtraAttributes({ effects: [{ value: -1 }] }));
  assert(
    Definitions.equipmentHasExtraAttributes({ effects: [{ value: null }] }),
  );
  const invalid = catalogue();
  delete invalid.equipment[0].specialAction;
  assert.throws(() => Model.validate(invalid), /special action/);
  assert.throws(
    () => Model.validate({ ...sample, profile: "unknown" }),
    /valid profile/,
  );
  all.dispose();
  hidden.dispose();
}
// Every supported equipment category uses its own current property/effect directory.
{
  const sample = catalogue();
  const equipmentTemplate = sample.equipment[0];
  const itemTemplate = sample.items[0];
  for (const category of Definitions.equipment
    .map((entry) => entry.id)
    .filter((id) => !sample.equipment.some((row) => row.categoryId === id))) {
    const id = "(O)fixture:category:" + category;
    const item = {
      ...itemTemplate,
      id,
      name: "分类装备" + category,
      nativeName: "native-" + category,
      description: "原生描述颜色变化-" + category,
      ...(category === "trinkets" ? { nativeType: "TR" } : {}),
    };
    sample.items.push(item);
    const stats =
      category === "boots"
        ? { defense: 3, immunity: 0 }
        : category === "armor"
          ? { armorValue: 8 }
          : {};
    const effects = ["ranged", "rings", "trinkets"].includes(category)
      ? [
          {
            id: "fixture:category-effect:" + category,
            stat: category === "rings" ? "LuckLevel" : null,
            value: 1,
            unit: "point",
            text: "完整效果-" + category,
          },
        ]
      : [];
    const equipment = {
      ...equipmentTemplate,
      id,
      itemId: id,
      name: item.name,
      pack: "V",
      modifiedBy: [],
      categoryId: category,
      ...(category === "trinkets" ? { nativeType: "TR" } : {}),
      stats,
      effects,
      specialAction: null,
      effectSummary: category === "hats" ? "仅改变外观，无属性效果" : "",
      usageSummary: "",
      sourceRefs: ["fixture:category"],
    };
    delete equipment.vanilla;
    sample.equipment.push(equipment);
  }
  sample.equipment.find((row) => row.categoryId === "shields").stats = {
    armorValue: 5,
  };
  sample.equipment.find((row) => row.categoryId === "clothing").effectSummary =
    "仅改变外观，无属性效果";
  sample.equipment.find((row) => row.categoryId === "clothing").effects = [];
  const application = Application.create({
    input: Content.resolve(sample, context(null)),
  });
  const defaults = State.defaults(sample);
  for (const category of Definitions.equipment.map((entry) => entry.id)) {
    const scope = { role: "equipment", category, preferences: defaults };
    const base = application.query(scope).rows;
    const choices = application.choices(scope).effects;
    assert(
      base.length,
      "Every category remains supported independently of current player progress",
    );
    const ids = new Set([
      ...base.flatMap((row) => row.effectIds),
      ...(["clothing", "hats"].includes(category)
        ? ["attribute:none", "attribute:present"]
        : []),
    ]);
    assert.deepEqual(
      new Set(choices.map((option) => option.id)),
      ids,
      "Only actual facts from " + category + " form its options",
    );
    for (const option of choices) {
      const preferences = State.patch(sample, defaults, {
        groups: { ["equipment:" + category]: { effect: option.id } },
      });
      const result = application.query({ ...scope, preferences });
      assert.equal(result.rows.length, option.count);
      assert.equal(option.unavailable, option.count === 0);
      if (!option.id.startsWith("attribute:")) {
        assert(
          result.rows.length > 0,
          category + " " + option.id + " must match",
        );
      }
    }
  }
  for (const category of ["clothing", "hats"]) {
    const result = application.query({
      role: "equipment",
      category,
      preferences: defaults,
    });
    assert.equal(result.rows[0].effects, "仅改变外观，无属性效果");
    const options = application.choices({
      role: "equipment",
      category,
      preferences: defaults,
    }).effects;
    assert.deepEqual(
      options.map((option) => option.id),
      ["attribute:none", "attribute:present"],
    );
    assert(
      options.find((option) => option.id === "attribute:present").unavailable,
    );
    assert.equal(
      options.find((option) => option.id === "attribute:none").count,
      result.rows.length,
    );
  }
  const preferences = State.patch(sample, defaults, {
    groups: { "equipment:boots": { search: "颜色变化-boots" } },
    visibleColumns: { "equipment:boots": ["name"] },
  });
  assert.equal(
    application.query({ role: "equipment", category: "boots", preferences })
      .rows.length,
    1,
    "Full fact search is independent of visible columns",
  );
  const nativeSearch = State.patch(sample, preferences, {
    groups: { "equipment:boots": { search: "native-boots" } },
  });
  assert.equal(
    application.query({
      role: "equipment",
      category: "boots",
      preferences: nativeSearch,
    }).rows.length,
    1,
    "Base-item native display text participates in search without becoming identity",
  );
  application.dispose();
}
// Apparel slot and categorical filters intersect without using translated status text.
{
  const sample = catalogue();
  const shirt = sample.equipment.find((row) => row.categoryId === "clothing");
  const baseItem = sample.items.find((row) => row.id === shirt.itemId);
  const add = (id, name, slot, effects, pack = "V") => {
    const item = {
      ...baseItem,
      id,
      name,
      pack,
      requires: [],
      nativeType: slot === "pants" ? "Pants" : "Hat",
      acquisitions: [],
    };
    const equipment = {
      ...shirt,
      id,
      itemId: id,
      name,
      pack,
      requires: [],
      categoryId: slot === "hat" ? "hats" : "clothing",
      slot,
      stats: {},
      effects,
      effectSummary: "展示文案不能决定属性身份",
      acquisitions: [],
    };
    sample.items.push(item);
    sample.equipment.push(equipment);
    return equipment;
  };
  const plain = add("(P)fixture:plain-pants", "普通裤装", "pants", [
    {
      id: "fixture:zero-value",
      stat: "Defense",
      value: 0,
      unit: "point",
      text: "数值为零的记录",
    },
  ]);
  const negative = add(
    "(P)fixture:negative-pants",
    "负面裤装",
    "pants",
    [
      {
        id: "fixture:negative-defense",
        stat: "Defense",
        value: -1,
        unit: "point",
        text: "负面防御",
      },
    ],
    "SNS",
  );
  const plainHat = add("(H)fixture:plain-hat", "普通帽子", "hat", [
    {
      id: "fixture:shared-refresh",
      stat: null,
      value: null,
      overview: false,
      text: "共同刷新机制",
    },
  ]);
  const magicHat = add(
    "(H)fixture:magic-hat",
    "机制帽子",
    "hat",
    [
      {
        id: "fixture:magic-hat-rule",
        stat: null,
        value: null,
        text: "特殊效果",
      },
    ],
    "BF",
  );
  const make = (packs) =>
    Application.create({ input: Content.resolve(sample, context(packs)) });
  const all = make(null);
  const partial = make(["BF"]);
  const defaults = State.defaults(sample);
  const scope = { role: "equipment", category: "clothing" };
  const prefs = (patch) =>
    State.patch(sample, defaults, { groups: { "equipment:clothing": patch } });
  const choices = (p) => all.choices({ ...scope, preferences: p });
  const count = (options, id) =>
    options.find((option) => option.id === id).count;
  assert.deepEqual(
    choices(defaults).slots.map((option) => [option.id, option.count]),
    [
      ["shirt", 1],
      ["pants", 2],
    ],
  );
  assert.equal(count(choices(defaults).effects, "attribute:present"), 2);
  assert.equal(count(choices(defaults).effects, "attribute:none"), 1);
  const both = prefs({ slotId: "pants", effect: "attribute:present" });
  assert.deepEqual(
    all.query({ ...scope, preferences: both }).rows.map((row) => row.id),
    [negative.id],
  );
  assert.deepEqual(
    choices(both).slots.map((option) => [option.id, option.count]),
    [
      ["shirt", 1],
      ["pants", 1],
    ],
  );
  assert.equal(count(choices(both).effects, "attribute:none"), 1);
  assert.equal(count(choices(both).effects, "attribute:present"), 1);
  const empty = prefs({ slotId: "shirt", effect: "attribute:none" });
  assert.equal(all.query({ ...scope, preferences: empty }).rows.length, 0);
  assert.equal(empty.groups["equipment:clothing"].slotId, "shirt");
  assert.equal(empty.groups["equipment:clothing"].effect, "attribute:none");
  assert(
    choices(empty).effects.find((option) => option.id === "attribute:none")
      .unavailable,
  );
  assert(
    choices(empty).slots.find((option) => option.id === "shirt").unavailable,
  );
  assert.equal(count(choices(empty).slots, "pants"), 1);
  assert.equal(partial.query({ ...scope, preferences: both }).rows.length, 0);
  const unavailable = partial.choices({ ...scope, preferences: both });
  assert(
    unavailable.effects.find((option) => option.id === "attribute:present")
      .unavailable,
  );
  assert(unavailable.slots.find((option) => option.id === "pants").unavailable);
  assert.equal(
    State.normalize(sample, both).groups["equipment:clothing"].slotId,
    "pants",
  );
  assert.equal(
    all.query({ ...scope, preferences: both }).rows.length,
    1,
    "Restoring content recovers the saved legal slot/category intersection",
  );
  const hats = all.choices({
    role: "equipment",
    category: "hats",
    preferences: defaults,
  });
  assert.equal(count(hats.effects, "attribute:none"), 1);
  assert.equal(count(hats.effects, "attribute:present"), 1);
  assert.equal(
    all.item(plainHat.itemId).equipment.effects[0].text,
    "共同刷新机制",
  );
  assert.equal(
    Model.equipmentRow(
      all.item(plainHat.itemId).data,
      all.item(plainHat.itemId).equipment,
    ).hasExtraAttributes,
    false,
  );
  assert.equal(
    Model.equipmentRow(
      all.item(magicHat.itemId).data,
      all.item(magicHat.itemId).equipment,
    ).hasExtraAttributes,
    true,
  );
  assert.equal(
    Model.equipmentRow(
      all.item(plain.itemId).data,
      all.item(plain.itemId).equipment,
    ).hasExtraAttributes,
    false,
  );
  const normalized = State.patch(sample, defaults, {
    groups: {
      "equipment:hats": { effect: "MiningLevel", slotId: "shirt" },
      "equipment:clothing": { effect: "stat:minDamage", slotId: "hat" },
    },
  });
  assert.equal(normalized.groups["equipment:hats"].effect, "all");
  assert.equal(normalized.groups["equipment:hats"].slotId, "all");
  assert.equal(normalized.groups["equipment:clothing"].effect, "all");
  assert.equal(normalized.groups["equipment:clothing"].slotId, "all");
  const reset = State.resetFilters(sample, both, "equipment:clothing");
  assert.equal(reset.groups["equipment:clothing"].effect, "all");
  assert.equal(reset.groups["equipment:clothing"].slotId, "all");
  assert.deepEqual(reset.sorts, both.sorts);
  assert.equal(
    State.normalize(sample, { ...both, schemaVersion: 2 }).groups[
      "equipment:clothing"
    ].slotId,
    "all",
    "No former preference version is read",
  );
  all.dispose();
  partial.dispose();
}
// Item drop details group exact native monster/location relationships, never their Cartesian product.
{
  const sample = catalogue();
  const [first, second] = sample.locations;
  const [one, two] = sample.monsters;
  const extra = { ...first, id: "fixture:location:3", name: "同名洞穴" };
  const unknown = { ...one, id: "fixture:unlocated-monster", name: one.name };
  sample.locations.push(extra);
  sample.monsters.push(unknown);
  sample.spawns = [
    {
      ...sample.spawns[0],
      id: "fixture:spawn:one",
      monsterIds: [one.id],
      locationIds: [first.id, extra.id],
      choices: [],
    },
    {
      ...sample.spawns[0],
      id: "fixture:spawn:two",
      monsterIds: [two.id],
      locationIds: [second.id],
      choices: [],
    },
  ];
  sample.drops = [
    {
      ...sample.drops[0],
      monsterIds: [one.id, two.id, unknown.id],
      locationIds: [first.id, second.id],
      rolls: sample.drops[0].rolls.map((roll) => ({
        ...roll,
        player: { ...roll.player, monsterIds: [one.id, two.id, unknown.id] },
      })),
    },
  ];
  const info = Model.itemSources(sample, "(O)fixture:ore");
  const group = (id) =>
    info.dropGroups.find((group) => group.location?.id === id);
  const unlocated = info.dropGroups.find((group) => group.location === null);
  assert.deepEqual(
    info.drops[0].locations.map((location) => location.id),
    [first.id, second.id],
    "An explicitly restricted drop cannot expand to every location in a multi-location spawn",
  );
  assert(!group(extra.id));
  assert.deepEqual(
    group(first.id).sources[0].monsters.map((monster) => monster.id),
    [one.id],
  );
  assert.deepEqual(
    group(second.id).sources[0].monsters.map((monster) => monster.id),
    [two.id],
  );
  assert.deepEqual(
    unlocated.sources[0].monsters.map((monster) => monster.id),
    [unknown.id],
  );
  assert.equal(group(first.id).sources[0].rolls.length, 2);
  assert.notEqual(
    group(first.id).sources[0].rolls[0].probability,
    group(first.id).sources[0].rolls[1].probability,
    "Repeated independent rolls retain their original values in each applicable detail group",
  );
  assert(!info.summary.includes("第一次判定"));
  assert(info.searchTerms.includes("第一次判定"));
  assert(info.searchTerms.includes(two.name));
  assert(info.summary.length < 90);
  const locationOnly = catalogue();
  locationOnly.spawns = [];
  locationOnly.locations[0].monsterIds = [locationOnly.monsters[1].id];
  const explicit = Model.itemSources(locationOnly, "(O)fixture:ore");
  assert.equal(
    explicit.dropGroups[0].location.id,
    locationOnly.locations[0].id,
    "An explicit location monster list remains usable without a spawn record",
  );
  assert.equal(
    explicit.dropGroups[0].sources[0].monsters[0].id,
    locationOnly.monsters[1].id,
  );
  const scopes = catalogue();
  scopes.spawns = [];
  scopes.drops[0].locationIds = [
    "StardewValley.Locations.MineShaft:getMineArea:0",
    "StardewValley.Locations.MineShaft:getMineArea:40",
    "StardewValley.Locations.MineShaft:getMineArea:121",
  ];
  scopes.locations = scopes.drops[0].locationIds.map((id, index) => ({
    ...scopes.locations[0],
    id,
    name: "应按原生ID归类的名称" + index,
    monsterIds: [scopes.monsters[1].id],
  }));
  const scopeSummary = Model.itemSources(scopes, "(O)fixture:ore").summary;
  assert.equal(scopeSummary, "矿井和骷髅洞穴怪物掉落");
  assert(!scopeSummary.includes(scopes.monsters[1].name));
}
// Explicit probability facts and shared player reward cases drive every public query.
{
  const sample = catalogue();
  const monsterId = sample.monsters[1].id;
  const itemId = "(O)fixture:ore";
  const original = sample.drops[0];
  sample.spawns[0].probabilityText = "文字故意写99%，不作数值输入";
  sample.spawns[0].probabilityFacts = spawnFacts("fixture:native-pool", {
    kind: "weighted-pool",
    pool: [
      { monsterId: sample.monsters[0].id, weight: 1 },
      { monsterId, weight: 3 },
    ],
    noteText: "仅在对应区域的单次候选抽取",
  });
  original.ruleText = "INTERNAL_PARSE_CODE";
  original.player = dropPlayer("fixture:ordinary", {
    label: "普通战利品",
    noteText: "独立判定，可同时获得",
  });
  original.rolls = [0.75, 0.05].map((probability) => ({
    itemId,
    quantity: 1,
    probability,
    probabilityKind: "independent-roll",
    text: "INTERNAL_ROLL_CODE",
    conditionText: "INTERNAL_CONDITION",
    player: rollPlayer({
      conditionText: "普通条件",
      noteText: "同一玩家备注",
      independenceGroupId: original.id,
    }),
  }));
  original.rolls.push(
    ...[0.003, 0.033].map((probability) => ({
      itemId: null,
      specialToken: null,
      quantity: 1,
      probability,
      probabilityKind: "conditional-rule",
      text: "INTERNAL_QUERY_CODE",
      conditionText: "INTERNAL_QUERY_CONDITION",
      player: rollPlayer({ conditionText: "按原生随机查询选择结果" }),
    })),
  );
  const extraId = "(O)fixture:common-only";
  sample.items.push({
    ...sample.items[2],
    id: extraId,
    name: "通用条件物品",
    pack: "V",
    acquisitions: [],
  });
  const common = {
    ...original,
    id: "fixture:common-rule",
    pack: "V",
    monsterIds: sample.monsters.map((monster) => monster.id),
    player: dropPlayer("fixture:common-rule", {
      scope: "common",
      kind: "extra",
      label: "通用奖励",
      noteText: "满足通用条件时才可获得",
    }),
    rolls: [itemId, extraId].map((id) => ({
      itemId: id,
      quantity: 1,
      probability: 0.1,
      probabilityKind: "conditional-rule",
      text: "INTERNAL_COMMON",
      conditionText: "INTERNAL_COMMON_CONDITION",
      player: rollPlayer({
        monsterIds: sample.monsters.map((monster) => monster.id),
        conditionText: "通用玩家条件",
      }),
    })),
  };
  sample.drops.push(common);
  for (let i = 0; i < 18; i++) {
    const id = "fixture:ftm-region:" + i;
    const quantity = i === 17 ? 3 : 1;
    const outcomeId = JSON.stringify([
      id,
      "configured-loot-outcome",
      monsterId,
      Array(quantity).fill(itemId),
    ]);
    sample.drops.push({
      ...original,
      id,
      locationIds: [sample.locations[i % 2].id],
      conditions: { nativeType: "GreenSlime", settings: { MaxHealth: 20 + i } },
      player: dropPlayer("ftm:configured-loot", {
        kind: "replacement",
        label: "区域变体战利品",
        noteText: "本候选替换普通战利品",
      }),
      rolls: Array.from({ length: quantity }, () => ({
        itemId,
        quantity: 1,
        probability: 1,
        probabilityKind: "configured-loot-entry",
        text: "INTERNAL_FTM_TRACE",
        player: rollPlayer({
          conditionText: "生命 " + (20 + i) + " 的区域变体",
          configuredQuantity: quantity,
          configuredOutcomeId: outcomeId,
        }),
      })),
    });
  }
  const all = Application.create({
    input: Content.resolve(sample, context(null)),
  });
  const entity = all.monster(monsterId);
  const relations = entity.relations;
  const defaults = State.defaults(sample);
  const row = all
    .query({ role: "monsters", category: "catalogue", preferences: defaults })
    .rows.find((row) => row.entityId === monsterId);
  const nativeRow = relations.rewardRows.find((row) => row.itemId === itemId);
  const specific = relations.specificRewardRows.find(
    (row) => row.itemId === itemId,
  );
  const shared = relations.commonRewardRows.find(
    (row) => row.itemId === itemId,
  );
  assert.equal(relations.spawnRows[0].rules[0].probabilityText, "单次抽取 75%");
  assert(!relations.spawnRows[0].rules[0].probabilityText.includes("99%"));
  assert.equal(
    relations.spawnRows[0].rules[0].noteText,
    "仅在对应区域的单次候选抽取",
  );
  assert.equal(nativeRow.rules.length, 20);
  assert.equal(specific.rules.length, 19);
  assert.equal(shared.rules.length, 1);
  assert.notEqual(specific.id, shared.id);
  assert(specific.rules.every((rule) => rule.scope === "specific"));
  assert(shared.rules.every((rule) => rule.scope === "common"));
  const ordinary = nativeRow.rules.find((rule) => rule.id === original.id);
  assert.equal(ordinary.rolls.length, 2);
  assert.equal(ordinary.rolls[0].roll, original.rolls[0]);
  assert.equal(ordinary.rolls[1].roll, original.rolls[1]);
  assert.equal(ordinary.displayRolls.length, 1);
  assert.match(ordinary.displayRolls[0].quantityText, /最多2个/);
  assert.match(ordinary.displayRolls[0].probabilityText, /76.3%/);
  assert.equal(ordinary.displayRolls[0].rawRolls.length, 2);
  assert.equal(ordinary.displayRolls[0].conditionText, "普通条件");
  assert.equal(
    ordinary.displayRolls[0].noteText.split("同一玩家备注").length - 1,
    1,
  );
  assert.equal(
    ordinary.rolls.filter((value) => value.noteText === "同一玩家备注").length,
    2,
    "Presentation wording deduplication never removes source rolls or their notes",
  );
  const ordinaryCase = specific.displayCases.find((value) =>
    value.ruleIds.includes(original.id),
  );
  assert.equal(ordinaryCase.locationRestricted, false);
  assert.equal(ordinaryCase.locationText, "");
  assert(
    ordinaryCase.locations.length > 0,
    "Full original associations remain available despite the compact default display",
  );
  const presentation = Model.dropPresentation(
    entity.data,
    original,
    original.rolls.filter((roll) => roll.itemId === itemId),
  );
  assert.equal(
    presentation.displayRolls[0].probabilityText,
    ordinary.displayRolls[0].probabilityText,
  );
  assert(!Model.dropText(entity.data, original).includes("INTERNAL_"));
  assert.equal(
    presentation.rule,
    original,
    "Player wording never replaces its original evidence",
  );
  const configured = specific.displayCases.filter((value) => value.configured);
  assert.equal(
    configured.length,
    2,
    "Eighteen regional rules become two real quantity cases",
  );
  assert.deepEqual(
    configured
      .map((value) => value.displayRolls[0].mechanism.quantity)
      .sort((a, b) => a - b),
    [1, 3],
  );
  assert.equal(
    configured.reduce((n, value) => n + value.ruleIds.length, 0),
    18,
  );
  assert.equal(
    configured.reduce((n, value) => n + value.variants.length, 0),
    18,
  );
  assert(
    configured.every(
      (value) => value.locations.length <= 2 && value.locationRestricted,
    ),
  );
  assert.equal(
    configured.find((value) => value.displayRolls[0].mechanism.quantity === 3)
      .displayRolls[0].quantityText,
    "3个",
    "Three duplicate configured entries mean three items, never nine",
  );
  assert(row.rewardItemIds.includes(extraId));
  assert(!row.drops.includes("通用条件物品"));
  assert.equal(row.rewardSummary.specific.itemCount, 1);
  assert.equal(row.rewardSummary.common.itemCount, 2);
  assert.equal(row.rewardSummary.all.itemCount, 2);
  assert.equal(row.rewardSummary.all.queryCount, 1);
  assert.equal(row.rewardSummary.countText, "直接1种 · 通用2种 · 动态查询1项");
  assert.equal(
    row.drops,
    row.specificRewardPreview.entries.map((item) => item.name).join("、") +
      "；" +
      row.rewardSummary.countText,
  );
  assert.equal(row.specificRewardPreview.total, 1);
  assert(
    !row.specificRewardPreview.entries.some((item) => item.id === extraId),
  );
  assert.deepEqual(
    Model.rewardChoices(entity.data)
      .map((choice) => choice.id)
      .sort(),
    [itemId, extraId].sort(),
  );
  assert.deepEqual(
    Model.rewardChoices(entity.data, relations.rewardRows)
      .map((choice) => choice.id)
      .sort(),
    [itemId, extraId].sort(),
  );
  assert.equal(
    Model.rewardRowsFiltered(entity.data, monsterId, itemId).length,
    1,
  );
  assert.equal(
    Model.rewardRowsFiltered(entity.data, monsterId, itemId, "specific").length,
    1,
  );
  assert.equal(
    Model.rewardRowsFiltered(entity.data, monsterId, itemId, "common").length,
    1,
  );
  assert(
    Model.rewardRowsFiltered(entity.data, monsterId, "").some(
      (row) => row.kind === "unresolved-item-query",
    ),
  );
  assert(
    Model.rewardRowsFiltered(entity.data, monsterId, itemId).every(
      (row) => row.kind === "item",
    ),
  );
  assert.equal(
    Model.rewardRowsFiltered(entity.data, monsterId, "显示名称").length,
    0,
  );
  const before = JSON.stringify(defaults);
  const filtered = all.query({
    role: "monsters",
    category: "catalogue",
    preferences: defaults,
    rewardItemId: extraId,
  });
  assert.equal(
    filtered.rows.length,
    4,
    "The main selector also finds explicitly applicable common rewards",
  );
  assert.equal(
    all.query({
      role: "monsters",
      category: "catalogue",
      preferences: defaults,
      rewardItemId: "",
    }).rows.length,
    4,
  );
  assert.equal(
    all.query({
      role: "equipment",
      category: "melee",
      preferences: defaults,
      rewardItemId: extraId,
    }).rows.length,
    1,
    "Transient reward filtering only belongs to the monster catalogue",
  );
  assert.equal(JSON.stringify(defaults), before);
  assert(!Object.hasOwn(defaults.groups["monsters:catalogue"], "rewardItemId"));
  assert(
    !Object.hasOwn(
      State.patch(sample, defaults, {
        groups: { "monsters:catalogue": { rewardItemId: itemId } },
      }).groups["monsters:catalogue"],
      "rewardItemId",
    ),
    "The local reward query is never serialized into preferences",
  );
  const named = structuredClone(sample);
  named.items.find((item) => item.id === extraId).name = named.items.find(
    (item) => item.id === itemId,
  ).name;
  const duplicateChoices = Model.rewardChoices(named);
  assert.equal(duplicateChoices.length, 2);
  assert(
    duplicateChoices.every(
      (choice) => choice.disambiguationId === choice.id && choice.sourceLabel,
    ),
  );
  assert(
    Model.rewardChoices(entity.data).every(
      (choice) => !Object.hasOwn(choice, "disambiguationId"),
    ),
    "Unique labels do not gain noisy native-ID decorations",
  );
  assert.throws(
    () =>
      all.query({
        role: "monsters",
        category: "catalogue",
        preferences: defaults,
        rewardItemId: [itemId],
      }),
    /single reward item ID/,
  );
  const ownBefore = Model.rewardRowsFiltered(entity.data, monsterId, "").length;
  Model.rewardRowsFiltered(entity.data, monsterId, itemId);
  assert.equal(
    Model.rewardRowsFiltered(entity.data, monsterId, "").length,
    ownBefore,
    "Detail selection has no stored mutation",
  );
  const renamed = structuredClone(sample);
  for (const rule of renamed.drops.filter(
    (rule) => rule.player.familyId === "ftm:configured-loot",
  )) {
    rule.conditions.settings.MaxHealth = 999;
    for (const roll of rule.rolls) {
      roll.player.conditionText = "不同显示条件";
    }
  }
  const other = Model.monsterRewardRows(renamed, monsterId).find(
    (row) => row.itemId === itemId,
  );
  assert.deepEqual(
    other.displayCases
      .filter((value) => value.configured)
      .map((value) => value.id)
      .sort(),
    nativeRow.displayCases
      .filter((value) => value.configured)
      .map((value) => value.id)
      .sort(),
    "Health and Chinese labels never become this item case identity",
  );
  const mixed = structuredClone(sample);
  const unrestricted = structuredClone(
    mixed.drops.find((rule) => rule.player.familyId === "ftm:configured-loot"),
  );
  unrestricted.id = "fixture:unrestricted-configured-rule";
  unrestricted.locationIds = [];
  for (const roll of unrestricted.rolls) {
    roll.player.configuredOutcomeId = "fixture:unrestricted-outcome";
  }
  mixed.drops.push(unrestricted);
  const mixedCases = Model.monsterRewardRows(mixed, monsterId)
    .find((row) => row.itemId === itemId)
    .displayCases.filter(
      (value) =>
        value.configured && value.displayRolls[0].mechanism.quantity === 1,
    );
  assert.equal(mixedCases.length, 2);
  assert.deepEqual(mixedCases.map((value) => value.locationRestricted).sort(), [
    false,
    true,
  ]);
  assert.notEqual(
    mixedCases[0].id,
    mixedCases[1].id,
    "Distinct native contributing rules retain stable identity without encoding the display flag",
  );
  const quantityChanged = structuredClone(sample);
  for (const rule of quantityChanged.drops.filter(
    (rule) => rule.player.familyId === "ftm:configured-loot",
  )) {
    for (const roll of rule.rolls) {
      if (roll.player.configuredQuantity === 1) {
        roll.player.configuredQuantity = 2;
      }
    }
  }
  const changedCases = Model.monsterRewardRows(quantityChanged, monsterId)
    .find((row) => row.itemId === itemId)
    .displayCases.filter((value) => value.configured);
  assert.deepEqual(
    changedCases.map((value) => value.id).sort(),
    nativeRow.displayCases
      .filter((value) => value.configured)
      .map((value) => value.id)
      .sort(),
    "Changed numeric quantities are never inserted into final case identities",
  );
  assert.deepEqual(
    changedCases
      .map((value) => value.displayRolls[0].mechanism.quantity)
      .sort((a, b) => a - b),
    [2, 3],
  );
  all.dispose();
}
// A regional candidate pool never makes every item apply to every native monster.
{
  const sample = catalogue();
  const [green, golem] = sample.monsters;
  const ore = "(O)fixture:ore";
  const weapon = "(W)4";
  const place = sample.locations[0].id;
  sample.items.find((item) => item.id === ore).pack = "V";
  sample.spawns[0].pack = "V";
  const configured = (itemId, monsterId, quantity, outcome, note) => ({
    itemId,
    quantity: 1,
    probability: 1,
    probabilityKind: "configured-loot-entry",
    text: note,
    conditionText: note,
    player: rollPlayer({
      monsterIds: [monsterId],
      conditionText: note,
      configuredQuantity: quantity,
      configuredOutcomeId: outcome,
    }),
  });
  const base = sample.drops[0];
  const forest = {
    ...base,
    id: "fixture:forest-candidate-loot",
    pack: "V",
    monsterIds: [green.id, golem.id],
    locationIds: [place],
    player: dropPlayer("ftm:configured-loot", { kind: "replacement" }),
    rolls: [
      configured(
        ore,
        green.id,
        1,
        "fixture:forest-green-ore",
        "仅绿色怪物战利品",
      ),
      configured(
        weapon,
        golem.id,
        1,
        "fixture:forest-golem-weapon",
        "仅石魔战利品",
      ),
    ],
  };
  const rare = {
    ...forest,
    id: "fixture:rare-candidate-loot",
    rolls: [
      configured(ore, green.id, 1, "fixture:rare-green-ore", "绿色候选固定1件"),
      ...Array.from({ length: 3 }, () =>
        configured(
          ore,
          golem.id,
          3,
          "fixture:rare-golem-ore",
          "大型候选固定3件",
        ),
      ),
    ],
  };
  const regional = {
    ...forest,
    id: "fixture:regional-only",
    monsterIds: [],
    player: dropPlayer("fixture:regional-only", { scope: "common" }),
    rolls: [
      {
        itemId: weapon,
        quantity: 1,
        probability: 0.2,
        probabilityKind: "conditional-rule",
        text: "明确区域奖励",
        player: rollPlayer({ monsterIds: [], conditionText: "区域路径" }),
      },
    ],
  };
  sample.drops = [forest, rare, regional];
  Model.validate(sample);
  const all = Application.create({
    input: Content.resolve(sample, context(null)),
  });
  const greenRows = all.monster(green.id).relations.rewardRows;
  const golemRows = all.monster(golem.id).relations.rewardRows;
  assert.deepEqual(
    greenRows.map((row) => row.itemId),
    [ore],
  );
  assert(golemRows.some((row) => row.itemId === weapon));
  assert.deepEqual(
    greenRows[0].displayCases.map(
      (value) => value.displayRolls[0].mechanism.quantity,
    ),
    [1],
    "Green fixed1 never inherits another monster fixed3",
  );
  assert.equal(
    golemRows.find((row) => row.itemId === ore).displayCases[0].displayRolls[0]
      .mechanism.quantity,
    3,
  );
  const defaults = State.defaults(sample);
  const rows = all.query({
    role: "monsters",
    category: "catalogue",
    preferences: defaults,
  }).rows;
  const greenRow = rows.find((row) => row.entityId === green.id);
  assert.deepEqual(greenRow.rewardItemIds, [ore]);
  assert.equal(greenRow.specificRewardPreview.total, 1);
  assert.equal(greenRow.relations.dropItems.length, 1);
  assert(!greenRow.searchTerms.some((value) => value.includes("仅石魔战利品")));
  const searched = State.patch(sample, defaults, {
    groups: { "monsters:catalogue": { search: "仅石魔战利品" } },
  });
  assert.deepEqual(
    all
      .query({ role: "monsters", category: "catalogue", preferences: searched })
      .rows.filter((row) => row.locationId === place)
      .map((row) => row.entityId),
    [golem.id],
  );
  assert.deepEqual(
    all
      .query({
        role: "monsters",
        category: "catalogue",
        preferences: defaults,
        rewardItemId: weapon,
      })
      .rows.filter((row) => row.locationId === place)
      .map((row) => row.entityId),
    [golem.id],
  );
  const sources = all.item(weapon).acquisition;
  const forestSource = sources.drops.find(
    (value) => value.rule.id === forest.id,
  );
  assert.deepEqual(
    forestSource.monsters.map((monster) => monster.id),
    [golem.id],
  );
  const group = sources.dropGroups.find(
    (value) => value.location?.id === place,
  );
  const scoped = group.sources.find((value) => value.rule.id === forest.id);
  assert.deepEqual(
    scoped.monsters.map((monster) => monster.id),
    [golem.id],
  );
  assert.deepEqual(
    scoped.rolls.map((roll) => roll.itemId),
    [weapon],
  );
  assert(
    scoped.presentation.displayRolls.every(
      (line) => line.monsterIds.length === 1 && line.monsterIds[0] === golem.id,
    ),
  );
  const local = all.location(place).relations;
  assert.equal(
    local.monsters.length,
    2,
    "Location monster coverage is not reduced by item-specific applicability",
  );
  const link = local.dropLinks.find((value) => value.id === forest.id);
  assert.equal(link.rolls.length, 2);
  assert.deepEqual(
    link.presentation.displayRolls.map((line) => line.monsterIds),
    [[green.id], [golem.id]],
  );
  assert(local.regionalDrops.some((rule) => rule.id === regional.id));
  assert.equal(
    local.dropLinks.find((value) => value.id === regional.id).rolls.length,
    1,
  );
  assert(
    !greenRows.some((row) => row.itemId === weapon),
    "Region-only empty targets never mean all monsters",
  );
  const partialInput = Content.resolve(sample, context(["BF"]));
  Model.validate(partialInput.facts.visibleData);
  const partial = Application.create({ input: partialInput });
  assert(
    partialInput.facts.visibleData.drops
      .filter((rule) => rule.id !== regional.id)
      .every((rule) =>
        rule.rolls.every(
          (roll) =>
            roll.player.monsterIds.length === 1 &&
            roll.player.monsterIds[0] === green.id,
        ),
      ),
  );
  assert(
    partialInput.facts.visibleData.drops.find((rule) => rule.id === regional.id)
      .rolls[0].player.monsterIds.length === 0,
  );
  assert(
    !Model.rewardChoices(partialInput.facts.visibleData).some(
      (choice) => choice.id === weapon,
    ),
    "Hidden candidate targets cannot survive via a region parent or a non-monster reward",
  );
  assert.equal(
    partial.item(weapon).acquisition.drops.length,
    1,
    "Only the explicit regional path remains for this item after its monster target is hidden",
  );
  const invalid = structuredClone(sample);
  invalid.drops[0].rolls[0].player.monsterIds = [];
  assert.throws(() => Model.validate(invalid), /player-facing combat roll/);
  all.dispose();
  partial.dispose();
}
// A public monster detail scope uses the actual native pair without changing probability pools.
{
  const sample = catalogue();
  const monsterId = sample.monsters[0].id;
  const locationId = sample.locations[0].id;
  const global = Model.monsterDetailRelations(sample, monsterId);
  const local = Model.monsterDetailRelations(sample, monsterId, locationId);
  assert.equal(global.relations, Model.monsterRelations(sample, monsterId));
  assert.equal(
    Model.monsterDetailRelations(sample, monsterId, locationId),
    local,
  );
  assert.deepEqual(
    local.locations.map((location) => location.id),
    [locationId],
  );
  assert.deepEqual(
    local.spawnRows.map((row) => row.locationId),
    [locationId],
  );
  assert.equal(
    local.spawnRows[0].summaryProbabilityText,
    global.spawnRows.find((row) => row.locationId === locationId)
      .summaryProbabilityText,
  );
  assert.deepEqual(
    local.spawnRows[0].rules[0].rule.probabilityFacts,
    sample.spawns[0].probabilityFacts,
    "Scoping selects rows while retaining the complete native probability pool",
  );
  assert.equal(
    Model.monsterDetailRelations(sample, "translated monster"),
    null,
  );
  assert.equal(
    Model.monsterDetailRelations(sample, monsterId, "unknown location"),
    null,
  );
  assert.throws(
    () => Model.monsterDetailRelations(sample, monsterId, []),
    /Native/,
  );
  const other = structuredClone(sample);
  other.spawns = [];
  const empty = Model.monsterDetailRelations(other, monsterId, locationId);
  assert.equal(empty.status, "empty");
  assert.equal(empty.relations, null);
  assert.deepEqual(empty.locations, []);
  assert.deepEqual(empty.spawnRows, []);
  assert.match(empty.spawnStatusText, /未收录/);
}
// Combined location and reward filters require the same real native pair, not two independent memberships.
{
  const sample = catalogue();
  const monsterId = sample.monsters[1].id;
  const itemId = sample.items[2].id;
  const [first, second] = sample.locations;
  sample.drops[0].locationIds = [second.id];
  for (const roll of sample.drops[0].rolls) {
    roll.player.locationScope = "only";
    roll.player.locationIds = [second.id];
  }
  const application = Application.create({
    input: Content.resolve(sample, context(null)),
  });
  const defaults = State.defaults(sample);
  const scope = { role: "monsters", category: "catalogue" };
  const at = (id) =>
    State.patch(sample, defaults, {
      groups: { "monsters:catalogue": { locationId: id } },
    });
  assert(
    application
      .query({ ...scope, preferences: at(first.id) })
      .rows.some((row) => row.entityId === monsterId),
    "Appearance at the first location remains known",
  );
  assert(
    application
      .query({ ...scope, preferences: defaults, rewardItemId: itemId })
      .rows.some((row) => row.entityId === monsterId),
    "Global reward remains known",
  );
  assert.deepEqual(
    application.query({
      ...scope,
      preferences: at(first.id),
      rewardItemId: itemId,
    }).rows,
    [],
    "A reward available only elsewhere does not qualify this location",
  );
  assert.deepEqual(
    application
      .query({ ...scope, preferences: at(second.id), rewardItemId: itemId })
      .rows.map((row) => row.entityId),
    [monsterId],
  );
  assert.deepEqual(
    application.query({
      ...scope,
      preferences: at(first.id),
      rewardItemId: itemId,
    }).rows,
    [],
    "Returning to the first scope invalidates the joint-query cache",
  );
  application.dispose();
}
// Temporary equipment comparison owns native identity and never mutates saved filters.
{
  const sample = catalogue();
  const template = sample.equipment[0];
  const item = sample.items.find((row) => row.id === template.itemId);
  const ids = [];
  for (let position = 0; position < 5; position++) {
    const id = "(W)fixture:compare:" + position;
    const pack = position === 4 ? "SNS" : "V";
    const copy = {
      ...template,
      id,
      itemId: id,
      name: "同名候选",
      pack,
      modifiedBy: [],
      stats: {
        ...template.stats,
        minDamage: position,
        maxDamage: position + 10,
      },
      sourceRefs: ["fixture:compare"],
    };
    delete copy.vanilla;
    sample.items.push({ ...item, id, name: copy.name, pack, acquisitions: [] });
    sample.equipment.push(copy);
    ids.push(id);
  }
  const application = Application.create({
    input: Content.resolve(sample, context(null)),
  });
  const defaults = State.defaults(sample);
  const scope = { role: "equipment", category: "melee", preferences: defaults };
  const before = JSON.stringify(defaults);
  assert.equal(application.comparison("melee").selectedIds.length, 0);
  assert.equal(
    application.changeComparison({ category: "melee", action: "start" }).status,
    "not-enough",
  );
  assert.equal(
    application.changeComparison({
      category: "melee",
      action: "add",
      itemId: "同名候选",
    }).status,
    "not-found",
  );
  assert.equal(
    application.changeComparison({
      category: "melee",
      action: "add",
      itemId: sample.equipment[1].itemId,
    }).status,
    "wrong-category",
  );
  assert.throws(() => application.comparison("display name"), /category/);
  for (const id of ids.slice(0, 4)) {
    assert.equal(
      application.changeComparison({
        category: "melee",
        action: "add",
        itemId: id,
      }).status,
      "success",
    );
  }
  assert.equal(
    application.changeComparison({
      category: "melee",
      action: "add",
      itemId: ids[0],
    }).status,
    "already-selected",
  );
  assert.equal(
    application.changeComparison({
      category: "melee",
      action: "add",
      itemId: ids[4],
    }).status,
    "limit",
  );
  assert.deepEqual(
    application.comparison("melee").selectedIds,
    ids.slice(0, 4),
  );
  assert(Object.isFrozen(application.comparison("melee").selectedIds));
  const hidden = State.patch(sample, defaults, {
    groups: {
      "equipment:melee": { search: "no matching candidate", sources: [] },
    },
    sorts: { "equipment:melee": ["stat:minDamage", -1] },
  });
  assert.equal(
    application.query({ ...scope, preferences: hidden }).rows.length,
    0,
  );
  assert.equal(
    application.changeComparison({ category: "melee", action: "start" }).status,
    "success",
  );
  assert.deepEqual(
    application
      .query({ ...scope, preferences: hidden })
      .rows.map((row) => row.entityId),
    ids.slice(0, 4).reverse(),
    "Comparison selects effective base facts and keeps original numeric sorting independent of browse filters",
  );
  assert.equal(JSON.stringify(defaults), before);
  assert.equal(
    application.changeComparison({
      category: "clothing",
      action: "add",
      itemId: sample.equipment[1].itemId,
    }).status,
    "success",
  );
  application.endComparisons();
  assert(!application.comparison("melee").active);
  assert.deepEqual(
    application.comparison("melee").selectedIds,
    ids.slice(0, 4),
  );
  assert.equal(application.comparison("clothing").selectedIds.length, 1);
  assert.equal(
    application.query({ ...scope, preferences: hidden }).rows.length,
    0,
    "Ending comparison restores untouched browse filters",
  );
  application.changeComparison({ category: "melee", action: "start" });
  for (const id of ids.slice(0, 3)) {
    application.changeComparison({
      category: "melee",
      action: "remove",
      itemId: id,
    });
  }
  assert(
    !application.comparison("melee").active,
    "Dropping below two stops comparison",
  );
  assert.deepEqual(application.comparison("melee").selectedIds, [ids[3]]);
  application.changeComparison({ category: "melee", action: "clear" });
  assert.equal(application.comparison("melee").selectedIds.length, 0);
  const columns = Definitions.columns("equipment:melee");
  assert.deepEqual(
    columns.slice(0, 2).map((column) => [column.id, column.fixed]),
    [
      ["comparison", true],
      ["name", true],
    ],
  );
  assert.equal(columns[0].sortable, false);
  assert.equal(columns[0].getValue({ name: "irrelevant" }), null);
  const adjusted = State.patch(sample, defaults, {
    sorts: { "equipment:melee": ["comparison", -1] },
    columns: {
      "equipment:melee": columns.map((column) => column.id).reverse(),
    },
    visibleColumns: { "equipment:melee": ["stat:minDamage"] },
  });
  assert.deepEqual(adjusted.sorts["equipment:melee"], ["name", 1]);
  assert.deepEqual(adjusted.columns["equipment:melee"].slice(0, 2), [
    "comparison",
    "name",
  ]);
  assert(
    adjusted.visibleColumns["equipment:melee"].includes("comparison") &&
      adjusted.visibleColumns["equipment:melee"].includes("name"),
  );
  const projected = Application.create({
    input: Content.resolve(sample, context([])),
  });
  assert.equal(
    projected.changeComparison({
      category: "melee",
      action: "add",
      itemId: ids[4],
    }).status,
    "not-found",
    "Excluded content cannot enter a new effective application comparison",
  );
  assert.deepEqual(projected.comparison("melee").selectedIds, []);
  application.dispose();
  assert.throws(() => application.comparison("melee"), /disposed/);
  assert.throws(
    () => application.changeComparison({ category: "melee", action: "clear" }),
    /disposed/,
  );
  assert.throws(() => application.endComparisons(), /disposed/);
  projected.dispose();
}
// Every legal category uses the same 2–4 comparison contract, including footwear and other non-weapon tables.
{
  const sample = catalogue();
  const equipmentTemplate = sample.equipment[0];
  const itemTemplate = sample.items[0];
  const nativeTypes = {
    melee: "W",
    ranged: "W",
    shields: "W",
    armor: "W",
    boots: "B",
    clothing: "S",
    hats: "H",
    rings: "O",
    trinkets: "TR",
  };
  const byCategory = new Map();
  for (const { id: category } of Definitions.equipment) {
    const ids = [];
    for (let number = 0; number < 5; number++) {
      const id =
        "(" +
        nativeTypes[category] +
        ")fixture:all-categories:" +
        category +
        ":" +
        number;
      const item = {
        ...itemTemplate,
        id,
        name: "同名候选",
        nativeType: nativeTypes[category],
        pack: "V",
        requires: [],
        acquisitions: [],
      };
      const equipment = {
        ...equipmentTemplate,
        id,
        itemId: id,
        name: item.name,
        categoryId: category,
        nativeType: nativeTypes[category],
        ...(category === "clothing"
          ? {
              nativeFields: {
                CanBeDyed: true,
                IsPrismatic: false,
                CanChooseDuringCharacterCustomization: false,
                HasSleeves: true,
              },
            }
          : {}),
        pack: "V",
        requires: [],
        modifiedBy: [],
        acquisitions: [],
      };
      delete equipment.vanilla;
      sample.items.push(item);
      sample.equipment.push(equipment);
      ids.push(id);
    }
    byCategory.set(category, ids);
  }
  const application = Application.create({
    input: Content.resolve(sample, context(null)),
  });
  const preferences = State.defaults(sample);
  for (const [category, ids] of byCategory) {
    const definitions = Definitions.columns("equipment:" + category);
    assert.equal(definitions[0].id, "comparison");
    assert.equal(definitions[0].fixed, true);
    assert.equal(definitions[0].fixedWidth, 52);
    assert.equal(definitions[0].sortable, false);
    assert.equal(definitions[1].id, "name");
    assert.equal(definitions[1].fixed, true);
    for (const id of ids.slice(0, 2)) {
      assert.equal(
        application.changeComparison({ category, action: "add", itemId: id })
          .status,
        "success",
      );
    }
    assert.equal(
      application.changeComparison({ category, action: "start" }).status,
      "success",
    );
    const query = () =>
      application
        .query({ role: "equipment", category, preferences })
        .rows.map((row) => row.entityId)
        .sort();
    assert.deepEqual(query(), ids.slice(0, 2).sort());
    for (const id of ids.slice(2, 4)) {
      application.changeComparison({ category, action: "add", itemId: id });
    }
    assert.deepEqual(query(), ids.slice(0, 4).sort());
    assert.equal(
      application.changeComparison({ category, action: "add", itemId: ids[4] })
        .status,
      "limit",
    );
    application.endComparisons();
    assert.equal(application.comparison(category).active, false);
    assert.deepEqual(
      application.comparison(category).selectedIds,
      ids.slice(0, 4),
    );
  }
  application.dispose();
}
// Skill progression follows native prerequisite IDs, keeping full text in search and every legal branch.
{
  const sample = catalogue();
  const skill = sample.skills[0];
  skill.levels = [
    {
      level: 10,
      text: "等级十完整奖励",
      conditionText: "分支选择",
      sourceRefs: ["fixture:10"],
      unlockRefs: [],
    },
    {
      level: 1,
      text: "首级独特检索词",
      conditionText: "初次解锁",
      sourceRefs: ["fixture:1"],
      unlockRefs: [],
    },
  ];
  skill.branches = [
    {
      id: "native:child-b",
      name: "同名职业",
      level: 10,
      parentId: "native:root-b",
      description: "第二路线十级奖励",
      conditionText: "",
      sourceRefs: ["fixture:b10"],
    },
    {
      id: "native:root-a",
      name: "同名职业",
      level: 5,
      parentId: null,
      description: "第一路线五级效果",
      conditionText: "",
      sourceRefs: ["fixture:a5"],
    },
    {
      id: "native:child-a",
      name: "同名职业",
      level: 10,
      parentId: "native:root-a",
      description: "第一路线十级奖励",
      conditionText: "",
      sourceRefs: ["fixture:a10"],
    },
    {
      id: "native:root-b",
      name: "同名职业",
      level: 5,
      parentId: null,
      description: "第二路线五级效果",
      conditionText: "",
      sourceRefs: ["fixture:b5"],
    },
    {
      id: "native:unlinked",
      name: "待补前置",
      level: 10,
      parentId: "native:uncaptured",
      description: "已知效果仍保留",
      conditionText: "前置资料待补",
      sourceRefs: ["fixture:unknown"],
    },
  ];
  const progression = Model.skillProgression(sample, skill.id);
  assert.equal(Model.skillProgression(sample, "同名职业"), null);
  assert.equal(Model.skillProgression(sample, skill.id), progression);
  assert.deepEqual(
    progression.levels.map((level) => level.level),
    [1, 10],
  );
  assert.deepEqual(
    progression.branches.map((branch) => [
      branch.id,
      branch.children.map((child) => child.id),
    ]),
    [
      ["native:root-a", ["native:child-a"]],
      ["native:root-b", ["native:child-b"]],
    ],
  );
  assert.deepEqual(
    progression.unlinkedBranches.map((branch) => [branch.id, branch.parentId]),
    [["native:unlinked", "native:uncaptured"]],
  );
  assert(progression.levelSummary.includes("1–10级"));
  assert(progression.branchSummary.includes("第一路线"));
  assert(progression.branchSummary.includes("第二路线"));
  const renamed = structuredClone(sample);
  for (const level of renamed.skills[0].levels) {
    level.text = "新文案";
  }
  for (const branch of renamed.skills[0].branches) {
    branch.name = "另一显示名";
  }
  assert.deepEqual(
    Model.skillProgression(renamed, skill.id).levels.map((level) => level.id),
    progression.levels.map((level) => level.id),
    "Stable level identities use native skill and level rather than display text",
  );
  const application = Application.create({
    input: Content.resolve(sample, context(null)),
  });
  const preferences = State.defaults(sample);
  assert.equal(preferences.schemaVersion, 11);
  assert(!Object.hasOwn(preferences.groups["skills:catalogue"], "effect"));
  assert(
    !Object.hasOwn(
      State.patch(sample, preferences, {
        groups: { "skills:catalogue": { effect: "MiningLevel" } },
      }).groups["skills:catalogue"],
      "effect",
    ),
  );
  assert.deepEqual(State.effectIds(sample, "skills:catalogue"), []);
  assert.deepEqual(
    application.choices({ role: "skills", category: "catalogue", preferences })
      .effects,
    [],
  );
  assert.equal(application.skill(skill.id).progression.skillId, skill.id);
  const row = application.query({
    role: "skills",
    category: "catalogue",
    preferences,
  }).rows[0];
  assert(row.levels.length < 80);
  assert(row.branchColumns.branchFirst && row.branchColumns.branchSecond);
  assert.equal(row.branchColumns.branchFirstAdvanced.length, 1);
  assert.equal(row.branchColumns.branchSecondAdvanced.length, 1);
  assert(
    row.branchFirstAdvanced.includes("第二路线十级奖励") ||
      row.branchSecondAdvanced.includes("第二路线十级奖励"),
  );
  assert(row.branchOverview.entries.length > 0);
  assert(!Object.hasOwn(row, "effectIds"));
  assert(row.searchTerms.includes("首级独特检索词"));
  const searched = State.patch(sample, preferences, {
    groups: { "skills:catalogue": { search: "第二路线十级奖励" } },
  });
  assert.equal(
    application.query({
      role: "skills",
      category: "catalogue",
      preferences: searched,
    }).rows.length,
    1,
  );
  assert(
    !Definitions.columns("skills:catalogue").some(
      (column) => column.id === "effects",
    ),
  );
  const cycle = structuredClone(sample);
  cycle.skills[0].branches[1].parentId = "native:child-a";
  assert.throws(() => Model.skillProgression(cycle, skill.id), /Cyclic/);
  const duplicate = structuredClone(sample);
  duplicate.skills[0].levels.push({ ...duplicate.skills[0].levels[0] });
  assert.throws(() => Model.skillProgression(duplicate, skill.id), /level/);
  const duplicateBranch = structuredClone(sample);
  duplicateBranch.skills[0].branches.push({
    ...duplicateBranch.skills[0].branches[0],
  });
  assert.throws(
    () => Model.skillProgression(duplicateBranch, skill.id),
    /branch/,
  );
  application.dispose();
  const quarry = {
    ...sample.locations[0],
    id: "StardewValley.Locations.MineShaft:getMineArea:77377",
    floorRange: { min: 77377, max: 77377 },
  };
  assert.doesNotMatch(Model.locationFloorText(quarry), /77377/);
  assert.match(Model.locationFloorText(quarry), /独立洞穴/);
  assert.deepEqual(quarry.floorRange, { min: 77377, max: 77377 });
  assert.equal(Model.locationFloorText(sample.locations[0]), "1–5");
  const skull = {
    ...quarry,
    id: "StardewValley.Locations.MineShaft:getMineArea:121",
    floorRange: { min: 121, max: null },
  };
  assert.equal(Model.locationFloorText(skull), "骷髅洞穴第1层起");
  assert.deepEqual(skull.floorRange, { min: 121, max: null });
  assert.equal(
    Definitions.columns("skills:catalogue").find(
      (column) => column.id === "leveling",
    ).label,
    "经验获取方式",
  );
}
// Related goals, native pair scopes and selected-entity overviews share one query contract.
{
  const sample = catalogue();
  const [a, b] = sample.monsters;
  const [l1, l2] = sample.locations;
  const ore = "(O)fixture:ore";
  const sword = "(W)4";
  const base = sample.drops[0];
  const unlocated = {
    ...a,
    id: "fixture:unlocated-actor",
    name: "未收录地点怪物",
  };
  const regionalId = "(O)fixture:regional-reward";
  const commonId = "(O)fixture:common-reward";
  sample.monsters.push(unlocated);
  for (const [id, name] of [
    [regionalId, "区域专属物品"],
    [commonId, "通用命中奖励"],
  ]) {
    sample.items.push({
      ...sample.items[2],
      id,
      name,
      pack: "V",
      requires: [],
    });
  }
  sample.spawns = [
    {
      ...sample.spawns[0],
      id: "fixture:a-spawn",
      monsterIds: [a.id],
      locationIds: [l1.id, l2.id],
      choices: [],
    },
    {
      ...sample.spawns[0],
      id: "fixture:b-spawn",
      monsterIds: [b.id],
      locationIds: [l2.id],
      choices: [],
    },
  ];
  const roll = (itemId, actors, extra = {}) => ({
    itemId,
    quantity: 1,
    probability: 0.2,
    probabilityKind: "conditional-rule",
    text: "保留原始规则",
    player: rollPlayer({ monsterIds: actors, ...extra }),
  });
  const drop = (id, actors, places, rolls, extra = {}) => ({
    ...base,
    id,
    monsterIds: actors,
    locationIds: places,
    rolls,
    player: dropPlayer(id, extra),
  });
  sample.drops = [
    drop(
      "fixture:all-ore",
      [a.id, b.id, unlocated.id],
      [],
      [roll(ore, [a.id, b.id, unlocated.id])],
    ),
    drop("fixture:b-weapon", [b.id], [], [roll(sword, [b.id])]),
    drop(
      "fixture:a-local-weapon",
      [a.id],
      [l1.id],
      [
        roll(sword, [a.id], {
          scopeRuleId: "fixture:first-place",
          locationScope: "only",
          locationIds: [l1.id],
        }),
      ],
    ),
    drop("fixture:regional-reward", [], [l1.id], [roll(regionalId, [])]),
    drop(
      "fixture:common-reward",
      [a.id, b.id],
      [],
      [roll(commonId, [a.id, b.id])],
      { scope: "common", kind: "extra" },
    ),
  ];
  sample.slayerRewards.push({
    ...sample.slayerRewards[0],
    id: "fixture:shared-goal",
    monsterIds: [a.id, b.id],
    count: 200,
    rewardItemId: ore,
    conditionText: "领取后生效",
  });
  Model.validate(sample);
  const application = Application.create({
    input: Content.resolve(sample, context(null)),
  });
  const visible = application.monster(a.id).data;
  const defaults = State.defaults(sample);
  const locationQuery = {
    role: "locations",
    category: "catalogue",
    preferences: defaults,
  };
  const goals = Model.monsterSlayerRows(visible, a.id);
  assert.deepEqual(
    goals.map((row) => row.requiredCount),
    [10, 200],
  );
  assert.deepEqual(
    goals.map((row) => row.rewardItemId),
    [sword, ore],
  );
  assert.equal(goals[1].conditions, "达到目标领取；领取后生效");
  assert.equal(Model.monsterSlayerRows(visible, "测试怪物"), null);
  assert.deepEqual(Model.monsterSlayerRows(visible, unlocated.id), []);
  for (const spawn of Model.monsterDetailRelations(visible, a.id).spawnRows) {
    const summary = Model.monsterLocationRewardSummary(
      visible,
      a.id,
      spawn.locationId,
    );
    const opposite = Model.locationMonsterRows(visible, spawn.locationId).find(
      (row) => row.entityId === a.id,
    );
    assert.equal(spawn.rewardSummary, summary.rewardSummary);
    assert.equal(opposite.rewardSummary, summary.rewardSummary);
    assert.equal(opposite.rewardStatusText, summary.rewardStatusText);
    assert.equal(
      summary.rewardRows,
      Model.rewardRowsFiltered(visible, a.id, "", null, spawn.locationId),
    );
  }
  assert.equal(
    Model.monsterLocationRewardSummary(visible, unlocated.id, null)
      .rewardSummary.all.itemCount,
    0,
  );
  assert.deepEqual(
    Model.monsterLocationRewardSummary(visible, unlocated.id, null).rewardRows,
    [],
  );
  assert.deepEqual(
    Model.monsterLocationRewardSummary(visible, b.id, l1.id).rewardRows,
    [],
  );
  const pairs = Model.itemDropSourceRows(visible, ore);
  assert.deepEqual(
    pairs.map((row) => [row.monsterId, row.locationId]).sort(),
    [
      [a.id, l1.id],
      [a.id, l2.id],
      [b.id, l2.id],
      [unlocated.id, null],
    ].sort(),
  );
  const unknown = pairs.find((row) => row.sourceKind === "unlocated");
  assert.equal(unknown.monsterId, unlocated.id);
  assert(unknown.statusText);
  assert(
    unknown.displayCases.every((entry) =>
      entry.sourceRows.every(
        (source) =>
          source.locationId === null &&
          source.monsterIds.every((id) => id === unlocated.id),
      ),
    ),
  );
  assert(Object.getOwnPropertyDescriptor(pairs[0], "displayCases").get);
  assert(Object.getOwnPropertyDescriptor(pairs[0], "rewardRows").get);
  assert.equal(Model.itemDropSourceRows(visible, ore), pairs);
  assert.equal(Model.itemDropSourceRows(visible, "工艺材料"), null);
  const regional = Model.itemDropSourceRows(visible, regionalId);
  assert.equal(regional.length, 1);
  assert.equal(regional[0].sourceKind, "regional");
  assert.equal(regional[0].monsterId, null);
  assert.equal(regional[0].locationId, l1.id);
  assert(
    regional[0].displayCases.every((entry) =>
      entry.sourceRows.every((source) => !source.monsterIds.length),
    ),
  );
  const aL1 = Model.locationDetailRelations(visible, l1.id, a.id, sword);
  assert.deepEqual(
    aL1.monsterRows.map((row) => row.entityId),
    [a.id],
  );
  assert.deepEqual(
    aL1.rewardRows.map((row) => row.itemId),
    [sword],
  );
  assert(aL1.monsterChoices.some((option) => option.id === a.id));
  assert(aL1.rewardChoices.some((option) => option.id === ore));
  assert(aL1.rewardChoices.some((option) => option.id === commonId));
  assert(!aL1.rewardChoices.some((option) => option.id === regionalId));
  assert.equal(Model.locationDetailRelations(visible, l1.id, a.id, sword), aL1);
  const independent = Model.locationDetailRelations(
    visible,
    l1.id,
    "",
    regionalId,
  );
  assert.equal(independent.monsterRows.length, 0);
  assert.deepEqual(
    independent.rewardRows.map((row) => row.itemId),
    [regionalId],
  );
  assert(independent.monsterChoices.some((option) => option.id === a.id));
  assert(independent.rewardChoices.some((option) => option.id === sword));
  assert.equal(Model.locationDetailRelations(visible, "未收录地点"), null);
  assert.deepEqual(
    Model.locationDetailRelations(visible, l1.id, b.id).rewardRows,
    [],
  );
  assert.deepEqual(
    application
      .query({ ...locationQuery, monsterId: a.id, rewardItemId: sword })
      .rows.map((row) => row.entityId),
    [l1.id],
    "Two independent matching directories cannot fabricate an actor/place/reward intersection",
  );
  assert.deepEqual(
    application
      .query({ ...locationQuery, monsterId: b.id, rewardItemId: sword })
      .rows.map((row) => row.entityId),
    [l2.id],
  );
  assert.equal(
    application.query({
      ...locationQuery,
      monsterId: a.id,
      rewardItemId: regionalId,
    }).rows.length,
    0,
  );
  assert.deepEqual(
    application
      .query({ ...locationQuery, rewardItemId: regionalId })
      .rows.map((row) => row.entityId),
    [l1.id],
  );
  const options = application.choices(locationQuery);
  assert(options.monsters.some((option) => option.id === a.id));
  assert(!options.monsters.some((option) => option.id === unlocated.id));
  assert(options.rewards.some((option) => option.id === regionalId));
  for (const key of [
    "sources",
    "effects",
    "slots",
    "weaponTypes",
    "rewards",
    "monsters",
    "locations",
    "targetKinds",
  ]) {
    assert(Array.isArray(options[key]));
  }
  assert(
    !Object.hasOwn(
      State.patch(sample, defaults, {
        groups: {
          "locations:catalogue": { monsterId: a.id, rewardItemId: ore },
        },
      }).groups["locations:catalogue"],
      "monsterId",
    ),
  );
  const monsterArgs = {
    role: "monsters",
    category: "catalogue",
    preferences: defaults,
  };
  const baseRow = application
    .query(monsterArgs)
    .rows.find((row) => row.entityId === a.id);
  const originalOverview = baseRow.drops;
  const commonRow = application
    .query({ ...monsterArgs, rewardItemId: commonId })
    .rows.find((row) => row.entityId === a.id);
  assert(commonRow.drops.startsWith("通用命中奖励"));
  assert(commonRow.drops.includes(commonRow.rewardSummary.countText));
  assert(commonRow.rewardSummary.common.itemCount > 0);
  assert.equal(baseRow.drops, originalOverview);
  assert.equal(baseRow.relations.dropItems[0].id, ore);
  const promotion = Model.promoteEntityPreview([a, b, unlocated], unlocated.id);
  assert.equal(promotion.entries[0].id, unlocated.id);
  assert.equal(promotion.total, 3);
  assert.deepEqual(Model.promoteEntityPreview([a, b], a.name).entries, [a, b]);
  const locationRow = application.query({
    ...locationQuery,
    monsterId: b.id,
    rewardItemId: sword,
  }).rows[0];
  assert(locationRow.monsters.startsWith(b.name));
  assert(
    locationRow.drops.startsWith(
      sample.items.find((item) => item.id === sword).name,
    ),
  );
  const prefs = State.patch(sample, defaults, {
    groups: { "monsters:catalogue": { locationId: l2.id } },
    sorts: { "monsters:catalogue": ["drops", 1] },
  });
  const first = application.query({ ...monsterArgs, preferences: prefs });
  const second = application.query({
    ...monsterArgs,
    preferences: prefs,
    rewardItemId: commonId,
  });
  assert.deepEqual(
    second.rows.map((row) => row.entityId),
    first.rows
      .filter((row) => row.rewardItemIds.includes(commonId))
      .map((row) => row.entityId),
    "Presentation promotion runs after semantic row sorting",
  );
  assert(
    second.rows
      .find((row) => row.entityId === a.id)
      .locations.startsWith(l2.name),
  );
  application.dispose();
}
// Native weapon class, current choices and raw typed comparison differences.
{
  const sample = catalogue();
  const base = sample.equipment[0];
  const baseItem = sample.items[0];
  base.weaponType = 0;
  const equipment = [];
  for (const [type, category] of [
    [3, "melee"],
    [1, "melee"],
    [2, "melee"],
    [4, "ranged"],
  ]) {
    const id = "(W)fixture:native-type:" + type;
    const item = { ...baseItem, id, name: "显示名称" + type };
    const record = {
      ...base,
      id,
      itemId: id,
      name: item.name,
      weaponType: type,
      categoryId: category,
      modifiedBy: [],
      vanilla: undefined,
      stats: { ...base.stats },
      effects: [],
    };
    sample.items.push(item);
    sample.equipment.push(record);
    equipment.push(record);
  }
  const application = Application.create({
    input: Content.resolve(sample, context(null)),
  });
  const defaults = State.defaults(sample);
  const scope = { role: "equipment", category: "melee" };
  const prefs = (weaponTypeId) =>
    State.patch(sample, defaults, {
      groups: { "equipment:melee": { weaponTypeId } },
    });
  assert.equal(defaults.schemaVersion, 11);
  assert.equal(defaults.groups["equipment:melee"].weaponTypeId, "all");
  assert(!Object.hasOwn(defaults.groups["equipment:ranged"], "weaponTypeId"));
  assert.deepEqual(
    application
      .query({ ...scope, preferences: prefs("3") })
      .rows.map((row) => row.entityId)
      .sort(),
    [base.itemId, equipment[0].itemId].sort(),
  );
  assert.equal(
    application.query({ ...scope, preferences: prefs("1") }).rows[0].entityId,
    equipment[1].itemId,
  );
  assert.equal(
    application.query({ ...scope, preferences: prefs("2") }).rows[0].entityId,
    equipment[2].itemId,
  );
  assert.equal(prefs("4").groups["equipment:melee"].weaponTypeId, "all");
  assert.equal(Definitions.weaponTypeId(equipment[3]), null);
  assert.equal(Definitions.weaponTypeId({ ...base, weaponType: 0 }), "3");
  assert.equal(Definitions.weaponTypeId({ ...base, weaponType: 3 }), "3");
  assert.deepEqual(
    application
      .choices({ ...scope, preferences: defaults })
      .weaponTypes.map((row) => [row.id, row.count]),
    [
      ["3", 2],
      ["1", 1],
      ["2", 1],
    ],
  );
  const saved = prefs("1");
  const memory = new Map();
  const store = Storage.create({
    storage: {
      getItem: (key) => memory.get(key),
      setItem: (key, value) => memory.set(key, value),
    },
    data: sample,
    state: State,
  });
  assert(store.write(saved));
  assert.equal(store.key, "stardew-guide-combat-v11:modded");
  assert.equal(store.read().groups["equipment:melee"].weaponTypeId, "1");
  assert.equal(
    State.normalize(sample, { ...saved, schemaVersion: 4 }).groups[
      "equipment:melee"
    ].weaponTypeId,
    "all",
  );
  assert.equal(
    State.resetFilters(sample, saved, "equipment:melee").groups[
      "equipment:melee"
    ].weaponTypeId,
    "all",
  );
  const first = application
    .query({ ...scope, preferences: defaults })
    .rows.find((row) => row.entityId === base.itemId);
  const second = application
    .query({ ...scope, preferences: defaults })
    .rows.find((row) => row.entityId === equipment[0].itemId);
  const columns = Definitions.columns("equipment:melee");
  const clone = {
    ...second,
    record: {
      ...first.record,
      stats: { ...first.record.stats },
      name: "不同名称",
      pack: "SNS",
      acquisitions: [{ kind: "shop" }],
    },
    name: "另一个名称",
    source: "不同来源",
  };
  assert.deepEqual(Model.comparisonDifferences([first, clone], columns), []);
  clone.record.stats.defense = 0;
  assert(
    Model.comparisonDifferences([first, clone], columns).includes(
      "stat:defense",
    ),
  );
  clone.record.stats = { ...first.record.stats };
  clone.record.statsUnits = { critChance: "probability" };
  assert(
    Model.comparisonDifferences([first, clone], columns).includes(
      "stat:critChance",
    ),
  );
  clone.record.statsUnits = first.record.statsUnits;
  const buff = (id, text, value = 2) => ({
    id,
    stat: "Attack",
    value,
    unit: "point",
    text,
    conditionText: "穿戴时",
  });
  const x = {
    ...first,
    record: { ...first.record, effects: [buff("native:one", "展示＋2")] },
  };
  const y = {
    ...first,
    record: {
      ...first.record,
      effects: [buff("native:two", "全新翻译，但相同数值")],
    },
  };
  assert(
    Model.comparisonDifferences([x, y], columns).includes("effects"),
    "Authored text can carry unstructured duration/probability and is compared without parsing",
  );
  y.record.effects[0].text = x.record.effects[0].text;
  assert(
    !Model.comparisonDifferences([x, y], columns).includes("effects"),
    "Per-item numeric effect IDs do not create a property difference",
  );
  y.record.effects[0].value = -2;
  assert(Model.comparisonDifferences([x, y], columns).includes("effects"));
  y.record.effects = [
    { id: "native:mechanism", stat: null, value: null, text: "明确特殊规则" },
  ];
  assert(Model.comparisonDifferences([x, y], columns).includes("effects"));
  const action = {
    id: "native:dagger-special",
    name: "右键",
    summary: "展示",
    text: "原生明确动作",
    cooldownSeconds: 3,
  };
  const u = { ...first, record: { ...first.record, specialAction: action } };
  const v = {
    ...first,
    record: {
      ...first.record,
      specialAction: { ...action, cooldownSeconds: 4 },
    },
  };
  assert.deepEqual(Model.comparisonDifferences([u, v], columns), [
    "specialAction",
  ]);
  application.changeComparison({
    category: "melee",
    action: "add",
    itemId: base.itemId,
  });
  application.changeComparison({
    category: "melee",
    action: "add",
    itemId: equipment[1].itemId,
  });
  application.changeComparison({
    category: "melee",
    action: "highlight",
    enabled: true,
  });
  assert.equal(application.comparison("melee").highlightDifferences, true);
  assert.deepEqual(application.comparison("melee").differingColumnIds, []);
  application.changeComparison({ category: "melee", action: "start" });
  assert.equal(application.comparison("melee").active, true);
  assert.deepEqual(
    application.comparison("melee").differingColumnIds,
    Model.comparisonDifferences(
      application.query({ ...scope, preferences: defaults }).rows,
      columns,
    ),
  );
  application.changeComparison({ category: "melee", action: "stop" });
  assert.deepEqual(application.comparison("melee").differingColumnIds, []);
  assert.equal(application.comparison("ranged").highlightDifferences, false);
  application.changeComparison({ category: "melee", action: "clear" });
  assert.equal(application.comparison("melee").highlightDifferences, false);
  assert.throws(
    () =>
      application.changeComparison({
        category: "melee",
        action: "highlight",
        enabled: "true",
      }),
    /boolean/,
  );
  application.dispose();
}
// Literal free search promotes native child previews after sorting, while explicit selections stay first.
{
  const sample = catalogue();
  const actor = sample.monsters[1];
  const baseItem = sample.items[2];
  const baseLocation = sample.locations[0];
  const baseRule = sample.drops[0];
  const added = [];
  for (let i = 0; i < 5; i++) {
    const item = {
      ...baseItem,
      id: "(O)fixture:text-tail:" + i,
      name: i === 4 ? "Tail.[Reward]" : "并列奖励" + i,
      pack: "V",
      requires: [],
    };
    sample.items.push(item);
    added.push(item);
  }
  for (let i = 0; i < 4; i++) {
    sample.locations.push({
      ...baseLocation,
      id: "fixture:text-place:" + i,
      name: i === 3 ? "Tail.[Place]" : "并列地点" + i,
      pack: "V",
      requires: [],
    });
  }
  sample.spawns[0].locationIds = sample.locations.map((row) => row.id);
  sample.drops.push({
    ...baseRule,
    id: "fixture:text-rewards",
    rolls: added.map((item) => ({
      ...baseRule.rolls[0],
      itemId: item.id,
      player: rollPlayer({ monsterIds: [actor.id] }),
    })),
  });
  const application = Application.create({
    input: Content.resolve(sample, context(null)),
  });
  const defaults = State.defaults(sample);
  const scope = { role: "monsters", category: "catalogue" };
  const prefs = (search) =>
    State.patch(sample, defaults, {
      groups: { "monsters:catalogue": { search } },
      sorts: { "monsters:catalogue": ["drops", -1] },
    });
  const visible = application.monster(actor.id).data;
  const base = Model.rows(visible, "monsters", "catalogue");
  const original = base.find((row) => row.entityId === actor.id);
  const before = JSON.stringify(
    original.relations.dropItems.map((item) => item.id),
  );
  const found = application.query({
    ...scope,
    preferences: prefs("  TAIL.[reward] "),
  }).rows;
  assert.equal(found.length, sample.locations.length);
  assert(found[0].drops.startsWith("Tail.[Reward]"));
  assert.equal(
    JSON.stringify(original.relations.dropItems.map((item) => item.id)),
    before,
  );
  assert(!original.drops.includes("Tail.[Reward]"));
  assert.equal(
    application.query({ ...scope, preferences: prefs("Tail.*") }).rows.length,
    0,
    "Literal matching does not become regex",
  );
  const promoted = Model.queryOverviewRow(visible, original, {
    rewardItemId: added[0].id,
    search: "tail.[reward]",
  });
  assert.equal(promoted.rewardPreview.entries[0].id, added[0].id);
  assert.equal(promoted.rewardPreview.entries[1].id, added[4].id);
  const place = application.query({
    ...scope,
    preferences: prefs("tail.[place]"),
  }).rows[0];
  assert(place.locations.startsWith("Tail.[Place]"));
  assert.deepEqual(
    application
      .query({ ...scope, preferences: prefs("并列") })
      .rows.map((row) => row.id),
    Model.sort(
      Model.filter(base, prefs("并列").groups["monsters:catalogue"]),
      Definitions.columns("monsters:catalogue"),
      ["drops", -1],
    ).map((row) => row.id),
  );
  const definitions = Definitions.columns("locations:catalogue");
  assert(
    !definitions.some((column) => column.id === "conditions"),
    "Entry conditions belong to the common location information detail",
  );
  assert.equal(
    application.location(baseLocation.id).information.entryText,
    baseLocation.entryText,
  );
  assert(
    Model.locationRow(visible, visible.locations[0]).conditions.includes(
      baseLocation.entryText,
    ),
  );
  assert(
    Model.locationRow(
      {
        ...visible,
        locations: [
          {
            ...visible.locations[0],
            spawnContextText: "",
            entryText: "进入条件未收录",
            entrySourceRefs: [],
            conditionText: "",
          },
        ],
      },
      {
        ...visible.locations[0],
        spawnContextText: "",
        entryText: "进入条件未收录",
        entrySourceRefs: [],
        conditionText: "",
      },
    ).conditions.includes("未收录"),
  );
  const custom = State.patch(sample, defaults, {
    visibleColumns: {
      "locations:catalogue": defaults.visibleColumns[
        "locations:catalogue"
      ].filter((id) => id !== "areas"),
    },
  });
  assert(
    !State.normalize(sample, custom).visibleColumns[
      "locations:catalogue"
    ].includes("areas"),
    "Current legal hidden columns are still restored",
  );
  application.dispose();
}
// Monster details use one pair/reward query, and reward presentation keeps native cases and variants intact.
{
  const sample = catalogue();
  const actor = sample.monsters[1];
  const [l1, l2] = sample.locations;
  const ore = "(O)fixture:ore";
  const weapon = "(W)4";
  const base = sample.drops[0];
  sample.spawns[0].monsterIds = [actor.id];
  base.rolls = base.rolls.map((roll, i) => ({
    ...roll,
    probability: i === 0 ? 0.75 : 0.05,
    quantity: 1,
    minQuantity: null,
    maxQuantity: null,
    player: rollPlayer({
      monsterIds: [actor.id],
      independenceGroupId: "fixture:independent",
      conditionText: "普通表未被替换；原文整段保留",
    }),
  }));
  base.player.noteText = "共同说明整段；不能按中文分号拆解";
  sample.drops.push({
    ...base,
    id: "fixture:local-weapon",
    locationIds: [l1.id],
    rolls: [
      {
        ...base.rolls[0],
        itemId: weapon,
        probability: 0.4,
        player: rollPlayer({
          monsterIds: [actor.id],
          locationScope: "only",
          locationIds: [l1.id],
          scopeRuleId: "fixture:weapon-place",
          conditionText: "仅本地点",
        }),
      },
    ],
  });
  const configured = (id, health) => ({
    ...base,
    id,
    locationIds: [l1.id],
    conditions: { season: "spring", settings: { MaxHealth: health } },
    player: dropPlayer("fixture:configured", {
      kind: "replacement",
      conditionText: "春季",
      noteText: "指定变体替换普通战利品",
    }),
    rolls: [
      {
        itemId: ore,
        quantity: 1,
        probability: 1,
        probabilityKind: "configured-loot-entry",
        player: rollPlayer({
          monsterIds: [actor.id],
          locationScope: "only",
          locationIds: [l1.id],
          configuredQuantity: 1,
          configuredOutcomeId: JSON.stringify([
            id,
            "native-outcome",
            actor.id,
            ore,
          ]),
          conditionText: "明确变体条件",
          noteText: "同一额外说明",
        }),
      },
    ],
  });
  sample.drops.push(
    configured("fixture:variant-a", 50),
    configured("fixture:variant-b", 50),
    configured("fixture:variant-c", 60),
  );
  const regional = {
    ...base,
    id: "fixture:presentation-regional",
    monsterIds: [],
    locationIds: [l1.id],
    player: dropPlayer("fixture:regional"),
    rolls: [
      {
        itemId: ore,
        quantity: 1,
        probability: 0.2,
        probabilityKind: "conditional-rule",
        player: rollPlayer({ monsterIds: [] }),
      },
    ],
  };
  sample.drops.push(regional);
  Model.validate(sample);
  const query = Model.monsterDetailQuery(sample, actor.id, {
    rewardItemId: weapon,
  });
  assert.equal(
    Model.monsterDetailQuery(sample, actor.id, { rewardItemId: weapon }),
    query,
  );
  assert.deepEqual(
    query.spawnRows.map((row) => row.locationId),
    [l1.id],
  );
  assert.equal(query.locationChoices.length, 2);
  assert(query.rewardChoices.some((choice) => choice.id === ore));
  assert.deepEqual(
    query.rewardRows.map((row) => row.itemId),
    [weapon],
  );
  const empty = Model.monsterDetailQuery(sample, actor.id, {
    locationId: l2.id,
    rewardItemId: weapon,
  });
  assert.deepEqual(empty.rewardRows, []);
  assert.deepEqual(empty.spawnRows, []);
  assert.equal(empty.locationChoices.length, 2);
  assert(!empty.rewardChoices.some((choice) => choice.id === weapon));
  assert.equal(
    Model.monsterDetailQuery(sample, actor.id, { locationId: "显示地点" }),
    null,
  );
  assert.equal(
    Model.monsterDetailQuery(sample, actor.id, { rewardItemId: "显示奖励" }),
    null,
  );
  assert.throws(
    () => Model.monsterDetailQuery(sample, actor.id, { locationId: [] }),
    /Native/,
  );
  const row = Model.rewardRowsFiltered(sample, actor.id, ore)[0];
  const raw = JSON.stringify(row);
  const presentation = Model.rewardTablePresentation(sample, row, {
    kind: "monster",
    monsterId: actor.id,
  });
  assert.equal(JSON.stringify(row), raw);
  assert.equal(presentation.row, row);
  assert.equal(
    Model.rewardTablePresentation(sample, row, {
      kind: "monster",
      monsterId: actor.id,
    }),
    presentation,
  );
  assert.deepEqual(
    presentation.dropLocations.map((location) => location.id).sort(),
    [l1.id, l2.id].sort(),
  );
  assert.deepEqual(
    presentation.dropMonsters.map((monster) => monster.id),
    [actor.id],
  );
  assert(
    presentation.caseGroups.some((group) =>
      group.probabilityText.includes("76.3%"),
    ),
  );
  const fixed = presentation.caseGroups.find(
    (group) => group.kind === "replacement",
  );
  assert.equal(fixed.probabilityText, "指定变体固定掉落");
  assert(!fixed.probabilityText.includes("100%"));
  assert.equal(
    fixed.variantGroups.length,
    2,
    "Equal display variants share a group; a different native health condition remains separate",
  );
  assert.deepEqual(
    fixed.variantGroups.map((group) => group.members.length).sort(),
    [1, 2],
  );
  assert.equal(fixed.variantGroups.flatMap((group) => group.members).length, 3);
  assert.equal(
    fixed.cases[0],
    row.displayCases.find((entry) => entry.kind === "replacement"),
  );
  assert(fixed.noteParts.includes("同一额外说明"));
  assert(
    fixed.variantGroups.every(
      (group) => !group.noteParts.includes("同一额外说明"),
    ),
  );
  assert(presentation.noteParts.includes("共同说明整段；不能按中文分号拆解"));
  assert(
    presentation.caseGroups.some((group) =>
      group.conditionParts.includes("普通表未被替换；原文整段保留"),
    ),
  );
  assert.equal(presentation.actorProbabilitySummaries.length, 1);
  assert(presentation.actorProbabilitySummaries[0].hasDifferentConditions);
  assert(
    presentation.actorProbabilitySummaries[0].probabilityTexts.includes(
      "指定变体固定掉落",
    ),
  );
  assert(
    presentation.actorProbabilitySummaries[0].probabilityTexts.some((text) =>
      text.includes("76.3%"),
    ),
  );
  assert.equal(presentation.probabilityRows.length, 2);
  const localRow = Model.locationRewardRows(sample, l1.id, null, ore)[0];
  const local = Model.rewardTablePresentation(sample, localRow, {
    kind: "location",
    locationId: l1.id,
  });
  assert(local.hasRegional);
  assert(local.actorProbabilitySummaries.some((row) => row.monsterId === null));
  assert.equal(local.dropLocations.length, 1);
  assert(local.dropMonsters.some((monster) => monster.id === actor.id));
  assert(local.probabilityRows.some((row) => row.monsterId === null));
  const application = Application.create({
    input: Content.resolve(sample, context(null)),
  });
  const entityFacet = application.entityFacet(
    { kind: "combat-monster", id: actor.id },
    {},
  );
  const relatedText = JSON.stringify(entityFacet);
  require("../../web/pc/features/items/model.js").facet(entityFacet, actor.id);
  assert(relatedText.includes("76.3%"));
  assert(relatedText.includes("指定变体固定掉落"));
  assert(relatedText.includes("共同说明整段；不能按中文分号拆解"));
  for (const group of presentation.detailGroups) {
    const section = entityFacet.sections.find((section) =>
      section.id.endsWith(":case:" + group.id),
    );
    assert(section, "Each typed conditional reward group remains distinct");
    for (const variant of group.variantGroups) {
      assert(
        entityFacet.sections.some((section) =>
          section.id.endsWith(":variant:" + variant.id),
        ),
        "Each typed variant scope remains distinct",
      );
    }
  }
  for (const entry of row.displayCases) {
    const section = entityFacet.sections.find((section) =>
      section.id.endsWith(":roll-case:" + entry.id),
    );
    assert(section);
    assert.deepEqual(
      section.rows.values,
      entry.displayRolls.map((line) => [
        line.quantityText,
        line.probabilityText,
        line.conditionText,
        line.noteText,
      ]),
      "Native case rolls keep their paired quantities/probabilities/conditions without summing",
    );
  }
  application.dispose();
  const scoped = Model.rewardTablePresentation(sample, row, {
    kind: "monster",
    monsterId: actor.id,
    search: l2.name,
  });
  assert.equal(scoped.dropLocations[0].id, l2.id);
  assert.deepEqual(
    row.displayCases.flatMap((entry) => entry.ruleIds),
    presentation.caseGroups.flatMap((group) =>
      group.cases.flatMap((entry) => entry.ruleIds),
    ),
    "Display grouping does not remove or reorder native cases",
  );
}
// A hidden-field match is shown only when no currently visible semantic text already explains it.
{
  const sample = catalogue();
  const application = Application.create({
    input: Content.resolve(sample, context(null)),
  });
  const defaults = State.defaults(sample);
  const args = { role: "monsters", category: "catalogue" };
  const prefs = State.patch(sample, defaults, {
    groups: { "monsters:catalogue": { search: "条件变体保留" } },
  });
  const matched = application.query({ ...args, preferences: prefs }).rows[0];
  assert(matched.searchMatchText.includes("条件变体保留"));
  assert.equal(matched.entityId, sample.monsters[0].id);
  const visible = State.patch(sample, prefs, {
    visibleColumns: {
      "monsters:catalogue": [
        ...prefs.visibleColumns["monsters:catalogue"],
        "mechanism",
      ],
    },
  });
  assert(
    application.query({ ...args, preferences: visible }).rows[0]
      .searchMatchText,
    "A generic visible mechanism placeholder does not falsely explain an authored-condition match",
  );
  const name = State.patch(sample, defaults, {
    groups: { "monsters:catalogue": { search: sample.monsters[0].name } },
  });
  assert(
    !application.query({ ...args, preferences: name }).rows[0].searchMatchText,
    "A visible native name needs no redundant explanation",
  );
  const place = State.patch(sample, defaults, {
    groups: { "locations:catalogue": { search: "测试进入规则" } },
  });
  assert(
    application
      .query({ role: "locations", category: "catalogue", preferences: place })
      .rows[0].searchMatchText.includes("测试进入规则"),
    "Entry condition searches remain explained after the column moves to location information",
  );
  const area = State.patch(sample, place, {
    groups: { "locations:catalogue": { search: "实际区域" } },
  });
  assert(
    !application.query({
      role: "locations",
      category: "catalogue",
      preferences: area,
    }).rows[0].searchMatchText,
  );
  const hidden = State.patch(sample, area, {
    visibleColumns: {
      "locations:catalogue": area.visibleColumns["locations:catalogue"].filter(
        (id) => id !== "areas",
      ),
    },
  });
  assert(
    application
      .query({ role: "locations", category: "catalogue", preferences: hidden })
      .rows[0].searchMatchText.includes("实际区域"),
    "Visibility changes invalidate just the presentation context cache",
  );
  application.dispose();
}
// Current skill unlock references are typed, validated and projected through visible native dependencies.
{
  const sample = catalogue();
  const skill = sample.skills[0];
  const level = skill.levels[0];
  skill.pack = "V";
  skill.requires = [];
  const ref = (kind, itemId, native) => ({
    id: JSON.stringify([
      "skill-level-unlock",
      skill.id,
      level.level,
      kind,
      native,
      itemId,
    ]),
    kind,
    itemId,
    recipeId: kind === "recipe-output" ? native : null,
    operationId: kind === "equipment-option" ? native : null,
    sourceRefs: ["fixture:unlock-reference"],
  });
  level.unlockRefs = [
    ref("recipe-output", "(W)4", "native:recipe"),
    ref("recipe-output", "(O)fixture:ore", "native:ore-recipe"),
    ref("equipment-option", "(W)fixture:shield", sample.operations[0].id),
  ];
  Model.validate(sample);
  const closed = Content.resolve(sample, context(["BF"])).facts.visibleData;
  Model.validate(closed);
  assert.deepEqual(
    closed.skills[0].levels[0].unlockRefs.map((ref) => ref.itemId),
    ["(W)4"],
  );
  assert.equal(level.unlockRefs.length, 3);
  assert.equal(
    Model.skillProgression(closed, skill.id).levels[0].unlockRefs[0].itemId,
    "(W)4",
  );
  const missing = structuredClone(sample);
  delete missing.skills[0].levels[0].unlockRefs;
  assert.throws(() => Model.validate(missing), /unlockRefs/);
  const invalid = structuredClone(sample);
  invalid.skills[0].levels[0].unlockRefs[0].itemId = "显示物品名";
  assert.throws(() => Model.validate(invalid), /unlock reference/);
  const withoutSkills = structuredClone(sample);
  delete withoutSkills.skills;
  assert.throws(
    () => Model.validate(withoutSkills),
    /Missing combat facts: skills/,
  );
  const root = {
    id: "native:root-tail",
    name: "尾部分支",
    level: 5,
    parentId: null,
    description: "😀".repeat(20),
    conditionText: "",
    children: [
      {
        id: "native:child-tail",
        name: "可见子职业",
        level: 10,
        parentId: "native:root-tail",
        description: "实际增益说明",
        conditionText: "",
        children: [],
      },
    ],
  };
  const progression = {
    branches: [
      {
        ...root,
        id: "native:first",
        name: "第一分支",
        description: "其他说明",
        children: [],
      },
      root,
    ],
    unlinkedBranches: [],
  };
  const overview = Model.skillBranchOverview(progression, "实际增益说明");
  assert.equal(overview.entries[0].id, root.id);
  assert.equal(overview.entries[0].children[0].name, "可见子职业");
  assert.equal(overview.entries[0].description, "😀".repeat(20));
  assert(!Object.hasOwn(overview.entries[0], "descriptionSummary"));
  assert.equal(root.description, "😀".repeat(20));
}
// Catalogue rows are native pairs; empty, regional and unlocated scopes never widen to an entity range.
{
  const sample = catalogue();
  const [a, b] = sample.monsters;
  const [l1, l2] = sample.locations;
  const ore = "(O)fixture:ore";
  const weapon = "(W)4";
  const c = { ...a, id: "fixture:known-no-drop", name: "已知无掉落怪物" };
  const u = {
    ...b,
    id: "fixture:unknown-rule-actor",
    name: "未定位掉落怪物",
    pack: "V",
    requires: [],
  };
  const d = {
    ...a,
    id: "fixture:unknown-placeholder",
    name: "仅有基础资料怪物",
  };
  const empty = {
    ...l1,
    id: "fixture:empty-pair-place",
    name: "无怪物地点",
    monsterIds: [],
  };
  const region = {
    ...l1,
    id: "fixture:regional-pair-place",
    name: "独立区域地点",
    monsterIds: [],
  };
  sample.monsters.push(c, u, d);
  sample.locations.push(empty, region);
  sample.spawns = [
    {
      ...sample.spawns[0],
      id: "fixture:pairs:first",
      monsterIds: [a.id, c.id],
      locationIds: [l1.id],
      choices: [],
    },
    {
      ...sample.spawns[0],
      id: "fixture:pairs:second",
      monsterIds: [a.id, b.id],
      locationIds: [l2.id],
      choices: [],
    },
  ];
  const base = sample.drops[0];
  const roll = (itemId, actors, extra = {}) => ({
    itemId,
    quantity: 1,
    probability: 0.2,
    probabilityKind: "conditional-rule",
    player: rollPlayer({ monsterIds: actors, ...extra }),
  });
  sample.drops = [
    {
      ...base,
      id: "fixture:pair-ore",
      monsterIds: [a.id, b.id, u.id],
      locationIds: [],
      rolls: [roll(ore, [a.id, b.id, u.id])],
    },
    {
      ...base,
      id: "fixture:unknown-only-weapon",
      monsterIds: [a.id],
      locationIds: [empty.id],
      rolls: [
        roll(weapon, [a.id], {
          locationScope: "only",
          locationIds: [empty.id],
          scopeRuleId: "fixture:unproven-appearance",
        }),
      ],
    },
    {
      ...base,
      id: "fixture:pair-regional",
      monsterIds: [],
      locationIds: [l1.id, region.id],
      rolls: [roll(weapon, [])],
    },
  ];
  Model.validate(sample);
  const application = Application.create({
    input: Content.resolve(sample, context(null)),
  });
  const preferences = State.defaults(sample);
  const ms = { role: "monsters", category: "catalogue", preferences };
  const ls = { role: "locations", category: "catalogue", preferences };
  const monsters = application.query(ms).rows;
  const places = application.query(ls).rows;
  const tuples = (rows) =>
    rows
      .map((row) =>
        JSON.stringify([row.monsterId, row.locationId, row.sourceKind]),
      )
      .sort();
  assert.deepEqual(
    tuples(monsters),
    [
      [a.id, l1.id, "monster"],
      [a.id, l2.id, "monster"],
      [a.id, null, "unlocated"],
      [b.id, l2.id, "monster"],
      [c.id, l1.id, "monster"],
      [u.id, null, "unlocated"],
      [d.id, null, "unlocated"],
    ]
      .map((value) => JSON.stringify(value))
      .sort(),
  );
  assert.equal(new Set(monsters.map((row) => row.id)).size, monsters.length);
  assert(
    monsters.every(
      (row) =>
        row.entityId === row.monsterId && row.monster.id === row.monsterId,
    ),
  );
  assert(
    monsters.every(
      (row) =>
        row.id ===
        JSON.stringify([
          "monster-pair",
          row.monsterId,
          row.sourceKind,
          row.locationId,
        ]),
    ),
  );
  assert.deepEqual(
    tuples(places),
    [
      [a.id, l1.id, "monster"],
      [c.id, l1.id, "monster"],
      [null, l1.id, "regional"],
      [a.id, l2.id, "monster"],
      [b.id, l2.id, "monster"],
      [null, empty.id, "empty"],
      [null, region.id, "regional"],
    ]
      .map((value) => JSON.stringify(value))
      .sort(),
  );
  assert(
    places.every(
      (row) =>
        row.entityId === row.locationId && row.location.id === row.locationId,
    ),
  );
  assert(
    places.every(
      (row) =>
        row.id ===
        JSON.stringify([
          "location-pair",
          row.locationId,
          row.sourceKind,
          row.monsterId,
        ]),
    ),
  );
  const nativeColumn = Definitions.columns("locations:catalogue").find(
    (column) => column.id === "monster",
  );
  assert(nativeColumn);
  assert(
    !Definitions.columns("locations:catalogue").some(
      (column) => column.id === "monsters",
    ),
  );
  for (const row of places) {
    assert.equal(
      nativeColumn.getValue(row),
      row.monster ? row.monster.name : row.monsterText,
    );
  }
  const actual = application.monster(a.id).data;
  const known = monsters.find(
    (row) => row.monsterId === a.id && row.locationId === l1.id,
  );
  const unknown = monsters.find(
    (row) => row.monsterId === a.id && row.sourceKind === "unlocated",
  );
  assert.deepEqual(known.rewardItemIds, [ore]);
  assert.deepEqual(unknown.rewardItemIds, [weapon]);
  assert.equal(
    monsters.find((row) => row.monsterId === c.id).rewardItemIds.length,
    0,
    "A proven no-drop pair is still a row",
  );
  assert.equal(
    monsters.find((row) => row.monsterId === d.id).rewardItemIds.length,
    0,
    "A basic record without location is still an explicit placeholder",
  );
  assert.deepEqual(
    application
      .query({ ...ms, rewardItemId: weapon })
      .rows.map((row) => row.id),
    [unknown.id],
  );
  assert(
    application
      .query({ ...ls, rewardItemId: weapon })
      .rows.every((row) => row.sourceKind === "regional"),
  );
  assert.equal(
    application.query({ ...ls, monsterId: a.id, rewardItemId: weapon }).rows
      .length,
    0,
    "An actor reward and independent regional reward never fabricate a pair",
  );
  assert.equal(application.query({ ...ls, monsterId: c.id }).rows.length, 1);
  assert.equal(
    application.query({ ...ls, monsterId: c.id, rewardItemId: ore }).rows
      .length,
    0,
  );
  const knownQuery = Model.monsterDetailQuery(actual, a.id, {
    sourceKind: "monster",
    locationId: l1.id,
  });
  const unknownQuery = Model.monsterDetailQuery(actual, a.id, {
    sourceKind: "unlocated",
  });
  const rangeQuery = Model.monsterDetailQuery(actual, a.id);
  assert.deepEqual(
    knownQuery.rewardRows.map((row) => row.itemId),
    [ore],
  );
  assert.deepEqual(
    unknownQuery.rewardRows.map((row) => row.itemId),
    [weapon],
  );
  assert(unknownQuery.hasUnlocated);
  assert(!Model.monsterDetailQuery(actual, b.id).hasUnlocated);
  assert(Model.monsterDetailQuery(actual, d.id).hasUnlocated);
  assert.deepEqual(
    Model.monsterDetailQuery(actual, d.id, { sourceKind: "unlocated" })
      .rewardRows,
    [],
  );
  assert.deepEqual(
    rangeQuery.rewardRows.map((row) => row.itemId).sort(),
    [ore, weapon].sort(),
  );
  assert.equal(
    Model.monsterDetailQuery(actual, a.id, { sourceKind: "monster" }),
    null,
  );
  assert.equal(
    Model.monsterDetailQuery(actual, a.id, {
      sourceKind: "unlocated",
      locationId: l1.id,
    }),
    null,
  );
  const unknownPresentation = Model.rewardTablePresentation(
    actual,
    unknownQuery.rewardRows[0],
    { kind: "monster", monsterId: a.id },
  );
  assert(unknownPresentation.hasUnlocated);
  assert.equal(unknownPresentation.dropLocations.length, 0);
  const regional = Model.locationDetailRelations(
    actual,
    l1.id,
    "",
    "",
    "regional",
  );
  const emptyQuery = Model.locationDetailRelations(
    actual,
    empty.id,
    "",
    "",
    "empty",
  );
  assert(regional.hasRegional);
  assert(!regional.hasEmpty);
  assert.equal(regional.monsterRows.length, 0);
  assert.deepEqual(
    regional.rewardRows.map((row) => row.itemId),
    [weapon],
  );
  assert(
    Model.rewardTablePresentation(actual, regional.rewardRows[0], {
      kind: "location",
      locationId: l1.id,
    }).hasRegional,
  );
  assert(emptyQuery.hasEmpty);
  assert.equal(emptyQuery.rewardRows.length, 0);
  assert.equal(emptyQuery.monsterRows.length, 0);
  assert.equal(
    Model.locationDetailRelations(actual, l1.id, a.id, "", "regional"),
    null,
  );
  assert.deepEqual(
    Model.locationDetailRelations(
      actual,
      l1.id,
      a.id,
      "",
      "monster",
    ).rewardRows.map((row) => row.itemId),
    [ore],
  );
  const renamed = structuredClone(sample);
  for (const collection of ["monsters", "locations"]) {
    for (const row of renamed[collection]) {
      row.name = "统一显示名";
    }
  }
  assert.deepEqual(
    Model.rows(renamed, "monsters", "catalogue")
      .map((row) => row.id)
      .sort(),
    monsters.map((row) => row.id).sort(),
  );
  assert.deepEqual(
    Model.rows(renamed, "locations", "catalogue")
      .map((row) => row.id)
      .sort(),
    places.map((row) => row.id).sort(),
  );
  assert.equal(preferences.schemaVersion, 11);
  assert.equal(
    State.normalize(sample, {
      ...preferences,
      schemaVersion: 5,
      role: "locations",
    }).role,
    "equipment",
  );
  assert.equal(
    Model.locationRow(actual, actual.locations[0]).conditions,
    actual.locations[0].entryText,
  );
  const invalid = structuredClone(sample);
  invalid.locations[0].accessText = "旧字段";
  assert.throws(() => Model.validate(invalid), /entry and spawn/);
  application.dispose();
}
// Counts are native item unions; dynamic query/token groups are not item kinds.
function expectedRewardSummary(rows) {
  const key = (row) =>
    JSON.stringify([
      row.kind,
      row.specialToken ?? null,
      row.rules.map((rule) => rule.id).sort(),
    ]);
  const count = (scope) => {
    const selected = scope
      ? rows.filter((row) =>
          row.rules.some((rule) => rule.rule.player.scope === scope),
        )
      : rows;
    const itemIds = [
      ...new Set(
        selected.filter((row) => row.kind === "item").map((row) => row.itemId),
      ),
    ].sort();
    return {
      itemIds,
      itemCount: itemIds.length,
      queryCount: new Set(
        selected.filter((row) => row.kind === "unresolved-item-query").map(key),
      ).size,
      specialRuleCount: new Set(
        selected.filter((row) => row.kind === "special-token").map(key),
      ).size,
    };
  };
  const specific = count("specific");
  const common = count("common");
  return {
    specific,
    common,
    all: count(null),
    sharedItemIds: specific.itemIds.filter((id) => common.itemIds.includes(id)),
  };
}
function assertRewardSummary(summary, rows) {
  const expected = expectedRewardSummary(rows);
  for (const scope of ["specific", "common", "all"]) {
    assert.deepEqual(
      [...summary[scope].itemIds].sort(),
      expected[scope].itemIds,
    );
    for (const count of ["itemCount", "queryCount", "specialRuleCount"]) {
      assert.equal(
        summary[scope][count],
        expected[scope][count],
        scope + "/" + count,
      );
    }
    assert.equal(
      new Set(summary[scope].itemIds).size,
      summary[scope].itemIds.length,
    );
  }
  assert.deepEqual([...summary.sharedItemIds].sort(), expected.sharedItemIds);
  assert.equal(typeof summary.countText, "string");
  assert(summary.countText.length > 0);
}
function nativeRewardSignature(rows) {
  return rows
    .map((row) => ({
      key:
        row.kind === "item"
          ? JSON.stringify(["item", row.itemId])
          : JSON.stringify([
              row.kind,
              row.specialToken ?? null,
              row.rules.map((rule) => rule.id).sort(),
            ]),
      rules: row.rules
        .map((rule) => ({
          id: rule.id,
          scope: rule.scope,
          lines: rule.displayRolls
            .map((line) => ({
              raw: line.rawRolls
                .map((roll) => rule.rule.rolls.indexOf(roll))
                .sort((a, b) => a - b),
              mechanism: line.mechanism,
              quantity: line.quantityText,
              probability: line.probabilityText,
              condition: line.conditionText,
              note: line.noteText,
              sources: line.sourceRows
                .map((source) => [
                  source.locationId,
                  [...source.monsterIds].sort(),
                ])
                .sort(),
            }))
            .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
        }))
        .sort((a, b) => a.id.localeCompare(b.id)),
    }))
    .sort((a, b) => a.key.localeCompare(b.key));
}
function checkKnownPairSummaries(facts, profile) {
  const visible = Content.resolve(
    facts,
    Input.create({ environment: profile, contentPacks: null }),
  ).facts.visibleData;
  const actors = Model.rows(visible, "monsters", "catalogue").filter(
    (row) => row.sourceKind === "monster",
  );
  const places = Model.rows(visible, "locations", "catalogue").filter(
    (row) => row.sourceKind === "monster",
  );
  const key = (row) => JSON.stringify([row.monsterId, row.locationId]);
  const opposite = new Map(places.map((row) => [key(row), row]));
  assert.equal(actors.length, profile === "vanilla" ? 74 : 339);
  assert.deepEqual(actors.map(key).sort(), [...opposite.keys()].sort());
  for (const row of actors) {
    const mid = row.monsterId;
    const lid = row.locationId;
    const pair = Model.monsterLocationRewardSummary(visible, mid, lid);
    const monster = Model.monsterDetailQuery(visible, mid, {
      locationId: lid,
      sourceKind: "monster",
    });
    const place = Model.locationDetailRelations(
      visible,
      lid,
      mid,
      "",
      "monster",
    );
    assert.deepEqual(
      nativeRewardSignature(pair.rewardRows),
      nativeRewardSignature(monster.rewardRows),
    );
    assert.deepEqual(
      nativeRewardSignature(pair.rewardRows),
      nativeRewardSignature(place.rewardRows),
    );
    assertRewardSummary(pair.rewardSummary, pair.rewardRows);
    for (const value of [row, opposite.get(key(row)), monster, place]) {
      assert.deepEqual(value.rewardSummary, pair.rewardSummary);
    }
    assert.equal(row.rewardSummary, pair.rewardSummary);
    assert.equal(opposite.get(key(row)).rewardSummary, pair.rewardSummary);
    const spawn = monster.spawnRows.find((value) => value.locationId === lid);
    if (spawn) {
      assert.deepEqual(spawn.rewardSummary, pair.rewardSummary);
    }
    const localMonster = Model.locationMonsterRows(visible, lid).find(
      (value) => value.entityId === mid,
    );
    assert.deepEqual(localMonster.rewardSummary, pair.rewardSummary);
    for (const reward of pair.rewardRows) {
      for (const rule of reward.rules) {
        for (const line of rule.displayRolls) {
          for (const source of line.sourceRows) {
            assert.equal(source.locationId, lid);
            assert(
              source.monsterIds.includes(mid),
              "A common reward must still retain the selected native actor/place scope",
            );
          }
        }
      }
    }
    if (pair.rewardSummary.all.itemIds.length) {
      const id = pair.rewardSummary.all.itemIds[0];
      for (const filtered of [
        Model.monsterDetailQuery(visible, mid, {
          locationId: lid,
          rewardItemId: id,
          sourceKind: "monster",
        }),
        Model.locationDetailRelations(visible, lid, mid, id, "monster"),
      ]) {
        assertRewardSummary(filtered.rewardSummary, filtered.rewardRows);
        assert.equal(filtered.rewardSummary.all.itemCount, 1);
        assert.equal(filtered.rewardSummary.all.queryCount, 0);
        assert.equal(filtered.rewardSummary.all.specialRuleCount, 0);
      }
    }
  }
  const sentry = Model.monsterLocationRewardSummary(
    visible,
    "Dwarvish Sentry",
    "StardewValley.Locations.VolcanoDungeon",
  ).rewardSummary;
  assert.equal(sentry.specific.itemCount, 7);
  assert.equal(sentry.common.itemCount, 21);
  assert.equal(sentry.all.itemCount, 27);
  assert.equal(sentry.all.queryCount, 1);
  assert.deepEqual(sentry.sharedItemIds, ["(O)72"]);
}
{
  const sample = catalogue();
  const actor = sample.monsters[1].id;
  const place = sample.locations[0].id;
  const ore = "(O)fixture:ore";
  const sword = "(W)4";
  const common = structuredClone(sample.drops[0]);
  common.id = "native:common-summary";
  common.player = dropPlayer(common.id, { scope: "common", kind: "extra" });
  const base = structuredClone(common.rolls[0]);
  common.rolls = [
    { ...structuredClone(base), itemId: ore },
    { ...structuredClone(base), itemId: sword },
    {
      ...structuredClone(base),
      itemId: null,
      specialToken: null,
      probability: null,
      quantity: null,
      probabilityKind: "conditional-rule",
    },
    {
      ...structuredClone(base),
      itemId: null,
      specialToken: -123,
      probability: null,
      quantity: null,
      probabilityKind: "conditional-rule",
    },
  ];
  sample.drops.push(common);
  Model.validate(sample);
  const pair = Model.monsterLocationRewardSummary(sample, actor, place);
  const summary = pair.rewardSummary;
  assertRewardSummary(summary, pair.rewardRows);
  assert.equal(summary.specific.itemCount, 1);
  assert.equal(summary.common.itemCount, 2);
  assert.equal(summary.all.itemCount, 2);
  assert.equal(summary.all.queryCount, 1);
  assert.equal(summary.all.specialRuleCount, 1);
  assert.deepEqual(summary.sharedItemIds, [ore]);
  assert.notEqual(
    summary.specific.itemCount + summary.common.itemCount,
    summary.all.itemCount,
    "Scope partitions can share an item and must not be added",
  );
  const renamed = structuredClone(sample);
  for (const name of ["items", "monsters", "locations"]) {
    for (const row of renamed[name]) {
      row.name = "同一个显示名";
    }
  }
  assert.deepEqual(
    Model.monsterLocationRewardSummary(renamed, actor, place).rewardSummary,
    summary,
    "Translations do not become reward identities",
  );
}
{
  const sample = catalogue();
  const original = sample.operations[0];
  const operation = {
    ...structuredClone(original),
    id: "native:enchant-operation",
    primaryView: "enchant",
    workshopKind: null,
    targetKinds: ["melee", "tools"],
    results: [
      {
        id: "native:enchant-first",
        name: "同名附魔",
        targetKinds: ["melee"],
        targetText: "非镰刀近战武器",
        text: "抽取条件另列",
        itemId: null,
        quantity: null,
        effects: [
          {
            id: "native:effect-a",
            stat: null,
            value: null,
            unit: null,
            text: "第一效果",
            conditionText: "",
          },
          {
            id: "native:effect-b",
            stat: null,
            value: null,
            unit: null,
            text: "第二效果",
            conditionText: "",
          },
        ],
        effectText: "第一效果；第二效果",
        conditionText: "实际适用条件",
        sourceRefs: ["fixture:enchant"],
      },
      {
        id: "native:enchant-second",
        name: "同名附魔",
        targetKinds: ["tools"],
        targetText: "钓竿",
        text: "",
        itemId: null,
        quantity: null,
        effects: [
          {
            id: "native:effect-c",
            stat: null,
            value: null,
            unit: null,
            text: "第三效果",
            conditionText: "",
          },
        ],
        effectText: "第三效果",
        conditionText: "另一适用条件",
        sourceRefs: ["fixture:enchant"],
      },
    ],
  };
  sample.operations.push(operation);
  Model.validate(sample);
  const rows = Model.rows(sample, "forging", "enchant");
  assert.equal(rows.length, 2);
  assert.equal(new Set(rows.map((row) => row.id)).size, 2);
  assert.deepEqual(
    rows.map((row) => row.id),
    operation.results.map((result) =>
      JSON.stringify(["enchantment-result", operation.id, result.id]),
    ),
  );
  assert.deepEqual(
    rows.map((row) => row.name),
    ["同名附魔", "同名附魔"],
  );
  assert.equal(rows[0].effects, "第一效果；第二效果");
  assert(
    !Object.hasOwn(rows[0], "resultSummary"),
    "Per-outcome rows do not inherit the operation-wide output summary",
  );
  const firstOnly = Model.filter(rows, {
    sources: sample.sources.map((source) => source.id),
    effect: "all",
    slotId: "all",
    locationId: "all",
    targetKind: "all",
    search: "第一效果",
  });
  assert.deepEqual(
    firstOnly.map((row) => row.resultId),
    ["native:enchant-first"],
    "Search stays scoped to the actual enchantment outcome",
  );
  assert.equal(rows[0].result.effects.length, 2);
  assert.equal(rows[0].entityId, operation.id);
  assert.equal(rows[0].record, operation);
  assert.equal(rows[0].result, operation.results[0]);
  assert.deepEqual(
    rows.map((row) => row.targetKinds),
    [["melee"], ["tools"]],
  );
  assert.deepEqual(
    rows.map((row) => row.targets),
    ["非镰刀近战武器", "钓竿"],
  );
  const renamed = structuredClone(sample);
  renamed.operations
    .at(-1)
    .results.forEach((result) => (result.name = "另一译名"));
  assert.deepEqual(
    Model.rows(renamed, "forging", "enchant").map((row) => row.id),
    rows.map((row) => row.id),
    "Outcome identity never follows a translated result name",
  );
  assert(
    Definitions.columns("forging:enchant").some(
      (column) => column.id === "effects",
    ),
  );
  assert(
    !Definitions.columns("skills:catalogue").some(
      (column) => column.id === "branches",
    ),
  );
  assert(
    Definitions.columns("skills:catalogue").some(
      (column) => column.id === "branchFirst",
    ),
  );
  assert(
    Definitions.columns("skills:catalogue").some(
      (column) => column.id === "branchSecond",
    ),
  );
}
// Current monster selection, full player information and held native facts.
{
  const sample = catalogue();
  const base = sample.monsters[0];
  const unknown = {
    ...base,
    id: "native:unlocated-player-monster",
    name: base.name,
    stats: { health: 40, damage: 0, jitteriness: 0.01 },
    variantText: "属性受真实难度影响",
    variantRules: [
      {
        id: "native:peaceful",
        requires: ["SVE"],
        conditionText: "和平条件满足时",
        text: "改变以下属性与行动方式。",
        stats: { damage: 0, moveTowardPlayer: 0, missChance: 100 },
        statsUnits: {
          damage: "health",
          moveTowardPlayer: "raw",
          missChance: "ratio",
        },
        sourceRefs: ["fixture:peaceful"],
      },
    ],
  };
  sample.monsters.push(unknown);
  const information = Model.monsterInformation(sample, unknown.id);
  assert.equal(information.monsterId, unknown.id);
  assert.equal(
    information.basicStats.find((stat) => stat.id === "damage").value,
    0,
  );
  assert(
    !information.variants[0].stats.some((stat) =>
      ["moveTowardPlayer", "missChance"].includes(stat.id),
    ),
  );
  assert.equal(unknown.variantRules[0].stats.moveTowardPlayer, 0);
  assert.equal(unknown.variantRules[0].stats.missChance, 100);
  assert.equal(
    information.basicStats.find((stat) => stat.id === "jitteriness").value,
    0.01,
  );
  assert.equal(Model.monsterInformation(sample, "同名显示"), null);
  const bad = structuredClone(sample);
  bad.monsters.at(-1).variantRules[0].stats.damage = Infinity;
  assert.throws(() => Model.validate(bad), /Monster variants/);
  const before = JSON.stringify(sample);
  const application = Application.create({
    input: Content.resolve(sample, context(null)),
  });
  const preferences = State.defaults(sample);
  const args = { role: "monsters", category: "catalogue", preferences };
  const all = application.query(args);
  const native = application.query({ ...args, monsterId: unknown.id });
  assert.equal(native.rows.length, 1);
  assert.equal(native.rows[0].monsterId, unknown.id);
  assert.equal(native.rows[0].sourceKind, "unlocated");
  assert(native.rows.every((row) => row.monsterIds.includes(unknown.id)));
  assert.equal(
    application.query({ ...args, monsterId: unknown.name }).rows.length,
    0,
    "A display name cannot become a native ID filter",
  );
  assert.throws(
    () => application.query({ ...args, monsterId: [] }),
    /single monster/,
  );
  assert(
    application
      .choices(args)
      .monsters.some((option) => option.id === unknown.id),
    "Catalogue choices include an explicitly unlocated monster",
  );
  assert(
    !application
      .choices({ role: "locations", category: "catalogue", preferences })
      .monsters.some((option) => option.id === unknown.id),
  );
  assert.equal(
    application.choices({ role: "equipment", category: "melee", preferences })
      .monsters.length,
    0,
    "Cached location choices do not leak to other roles",
  );
  assert.equal(
    application.query({
      ...args,
      monsterId: unknown.id,
      rewardItemId: "(O)fixture:ore",
    }).rows.length,
    0,
  );
  assert.equal(
    application.query({
      ...args,
      monsterId: unknown.id,
      preferences: State.patch(sample, preferences, {
        groups: { "monsters:catalogue": { sources: [] } },
      }),
    }).rows.length,
    0,
  );
  assert.deepEqual(
    application.query(args).rows.map((row) => row.id),
    all.rows.map((row) => row.id),
    "Clearing the temporary native selector restores original sorted rows",
  );
  assert.equal(JSON.stringify(sample), before);
  application.dispose();
}
{
  const sample = catalogue();
  const effect = {
    id: "native:held-curse",
    stat: "MiningLevel",
    value: -2,
    unit: "level",
    text: "手持时采矿等级－2",
    conditionText: "当前持有该物品时",
    requires: ["SNS"],
    sourceRefs: ["fixture:held-rule"],
  };
  const item = sample.items[0];
  item.heldEffect = {
    effects: [effect],
    usageText: "当前手持时生效，放入背包其它位置不生效。",
    sourceRefs: ["fixture:held-rule"],
  };
  Model.validate(sample);
  const full = Application.create({
    input: Content.resolve(sample, context(null)),
  });
  const partial = Application.create({
    input: Content.resolve(sample, context(["SVE"])),
  });
  assert.equal(full.item(item.id).heldEffect.effects[0].id, effect.id);
  assert.equal(partial.item(item.id).heldEffect, null);
  assert(full.item(item.id).record.heldEffect.usageText.includes("手持"));
  assert.equal(
    sample.items[0].heldEffect.effects.length,
    1,
    "Effective conditions do not mutate complete facts",
  );
  for (const mutate of [
    (value) => delete value.items[0].heldEffect,
    (value) => (value.items[0].heldEffect.usageText = ""),
    (value) => (value.items[0].heldEffect.effects = []),
    (value) => (value.items[0].heldEffect.sourceRefs = []),
    (value) => (value.items[0].heldEffect.effects[0].requires = "SNS"),
  ]) {
    const bad = structuredClone(sample);
    mutate(bad);
    assert.throws(() => Model.validate(bad), /heldEffect/);
  }
  const equipment = {
    ...sample.equipment[0],
    id: "(T)native:held-tool",
    itemId: "(T)native:held-tool",
    name: "中文名叫饰品",
    categoryId: "trinkets",
    nativeType: "T",
    slot: "held-or-tool-attachment",
    modifiedBy: [],
  };
  const nativeItem = {
    ...item,
    id: equipment.itemId,
    name: equipment.name,
    nativeType: "T",
    contextTags: [],
  };
  sample.items.push(nativeItem);
  sample.equipment.push(equipment);
  assert.throws(
    () => Model.validate(sample),
    /Trinkets/,
    "A wearable effect cannot turn a native tool into a trinket",
  );
  equipment.nativeType = nativeItem.nativeType = "O";
  equipment.slot = "weapon-keychain";
  assert.throws(() => Model.validate(sample), /Trinkets/);
  nativeItem.contextTags = ["keychain_item"];
  Model.validate(sample);
  equipment.nativeType = nativeItem.nativeType = "TR";
  nativeItem.contextTags = [];
  Model.validate(sample);
  full.dispose();
  partial.dispose();
}
{
  const sample = catalogue();
  const skill = sample.skills[0];
  const long = "完整职业效果和限制。".repeat(80);
  const make = (id, level, parentId, description) => ({
    id,
    name: "同名职业",
    level,
    parentId,
    description,
    conditionText: "真实非等级条件",
    sourceRefs: ["fixture:branch"],
    effects: [
      {
        id: id + ":effect",
        text: "独立完整属性",
        conditionText: "效果实际条件",
      },
    ],
  });
  skill.branches = [
    make("native:first", 5, null, long),
    make("native:first-child", 10, "native:first", "第一线全部效果"),
    make("native:second", 5, null, "第二根完整效果"),
    make("native:second-child", 10, "native:second", "第二线尾部搜索词"),
  ];
  const row = Model.skillRow(sample, skill);
  assert.equal(row.branchColumns.branchFirst.description, long);
  assert(row.branchFirst.includes(long));
  assert(row.branchFirst.includes("独立完整属性"));
  assert(!row.branchFirst.startsWith("5级"));
  assert.deepEqual(
    row.branchColumns.branchFirstAdvanced.map((node) => node.id),
    ["native:first-child"],
  );
  assert.deepEqual(
    row.branchColumns.branchSecondAdvanced.map((node) => node.id),
    ["native:second-child"],
  );
  assert(
    !row.branchFirst.includes("第一线全部效果"),
    "Root and advanced effects occupy separate semantic cells",
  );
  assert(row.branchFirstAdvanced.includes("第一线全部效果"));
  const overview = Model.skillBranchOverview(
    row.progression,
    "第二线尾部搜索词",
  );
  assert.equal(overview.entries[0].id, "native:second");
  assert.deepEqual(
    overview.entries[0].children.map((node) => node.id),
    ["native:second-child"],
  );
  assert.equal(overview.entries[1].description, long);
  assert.equal(skill.branches[0].description, long);
}
{
  const sample = catalogue();
  const skill = sample.skills[0];
  skill.unlockText = "真实原生事件解锁";
  skill.conditionText = "";
  assert.equal(
    Model.skillRow(sample, skill).conditions,
    skill.unlockText,
    "An unlock fact is displayed once when there is no additional use condition",
  );
  skill.conditionText = "独立的额外适用限制";
  const conditions = Model.skillRow(sample, skill).conditions;
  assert.equal(
    conditions,
    skill.unlockText + "；" + skill.conditionText,
    "Distinct unlock and applicability facts both remain complete",
  );
  assert.equal(conditions.split(skill.unlockText).length - 1, 1);
  assert.equal(conditions.split(skill.conditionText).length - 1, 1);
  const operation = sample.operations[0];
  operation.targetIds = [];
  operation.targetKinds = ["tools"];
  const row = Model.operationRow(sample, operation);
  assert.equal(row.targets, "工具");
  assert.deepEqual(row.targetKinds, ["tools"]);
  const application = Application.create({
    input: Content.resolve(sample, context(null)),
  });
  const options = application.choices({
    role: "forging",
    category: "workshop",
    preferences: State.defaults(sample),
  }).targetKinds;
  assert.deepEqual(
    options,
    [],
    "Workshop target control is retired; native target facts remain in the operation row",
  );
  assert(
    !Definitions.equipment.some((category) => category.id === "tools"),
    "A forging target kind does not invent an equipment category",
  );
  application.dispose();
}
{
  const sample = catalogue();
  const operation = sample.operations[0];
  const template = operation.inputGroups[0];
  const skillId = sample.skills[0].id;
  const requirement = (level) => ({ skillId, level });
  const status = { kind: "inactive", text: "仍消耗材料；本版本效果未生效。" };
  operation.inputs.push({
    itemId: null,
    quantity: 1,
    text: "通用武器槽",
    conditionText: "任意合法近战武器",
  });
  operation.stageText = "三个槽可同时处理";
  operation.retentionText = "空槽保留原效果";
  operation.inputGroups = [
    ["gemSlot", 4, 1],
    ["coatingSlot", 6, 500],
    ["alloyingSlot", 2, 25],
  ].map(([id, level, quantity]) => ({
    ...structuredClone(template),
    id,
    name: "同名槽",
    selectionRole: "material",
    optional: true,
    text: "一种材料或留空；真实共同限制",
    unlockRequirement: requirement(level),
    effectStatus: id === "alloyingSlot" ? status : null,
    choices: [0, 1].map((position) => ({
      ...structuredClone(template.choices[0]),
      id: id + ":choice:" + position,
      itemId: sample.items[2].id,
      quantity,
      conditionText: "完整行条件仍保留",
      effects: [
        {
          id: id + ":effect:" + position,
          text: "完整效果" + id + position,
          conditionText: "真实效果触发条件",
        },
      ],
      unlockRequirement: null,
      effectStatus: id === "gemSlot" && position === 1 ? status : null,
      resultIds: [operation.id + ":" + id],
    })),
  }));
  operation.results = [
    ...operation.inputGroups.map((group) => ({
      id: operation.id + ":" + group.id,
      text: "本槽按实际状态处理材料",
      itemId: null,
      quantity: null,
      effects: [],
      conditionText: "仅该槽满足要求时",
    })),
    {
      id: "native:extra-result",
      text: "未关联组的完整结果仍保留",
      itemId: null,
      quantity: null,
      effects: [],
      conditionText: "独立真实条件",
    },
  ];
  Model.validate(sample);
  const before = JSON.stringify(sample);
  const projection = Model.workshopPresentation(sample, operation.id);
  assert.equal(projection.id, operation.id);
  assert.equal(projection.kind, "weapon-modification");
  assert.deepEqual(
    projection.groups.map((group) => group.id),
    ["alloyingSlot", "gemSlot", "coatingSlot"],
  );
  assert.deepEqual(
    projection.groups.map((group) => group.unlockRequirement.level),
    [2, 4, 6],
  );
  assert(
    projection.groups.every(
      (group) =>
        group.choiceRole === "material" &&
        group.optional &&
        group.choices.length === 2,
    ),
  );
  assert.equal(projection.groups[0].effectStatus, status);
  assert.equal(projection.groups[1].choices[1].effectStatus, status);
  assert.equal(projection.groups[2].effectStatus, null);
  assert.equal(
    projection.groups[0].unlockRequirement.skillName,
    sample.skills[0].name,
  );
  assert.equal(
    projection.groups[0].unlockRequirement.text,
    sample.skills[0].name + " 2级",
  );
  assert.equal(projection.common.inputs[0].item, sample.items[2]);
  assert.equal(projection.common.inputs[1].item, null);
  assert.equal(projection.common.inputs[1].quantity, 1);
  assert.equal(projection.common.inputs[1].text, "通用武器槽");
  assert.equal(projection.common.stageText, operation.stageText);
  assert.equal(projection.common.retentionText, operation.retentionText);
  assert.equal(projection.common.costs, operation.costs);
  assert.equal(projection.common.facilities, operation.facilities);
  assert.deepEqual(projection.common.deliveryItems, []);
  assert.deepEqual(
    projection.unlinkedResults.map((result) => result.result.id),
    ["native:extra-result"],
  );
  for (const group of projection.groups) {
    const native = operation.inputGroups.find((value) => value.id === group.id);
    assert.equal(group.text, native.text);
    assert.deepEqual(
      group.choices.map((choice) => choice.id),
      native.choices.map((choice) => choice.id),
    );
    assert.equal(
      group.results.length,
      1,
      "A shared group result is projected once, without merging its two candidate identities",
    );
    for (const choice of group.choices) {
      const source = native.choices.find((value) => value.id === choice.id);
      assert.equal(choice.item, sample.items[2]);
      assert.equal(choice.name, sample.items[2].name);
      assert.equal(choice.quantity, source.quantity);
      assert.equal(choice.effects, source.effects);
      assert.equal(choice.conditionText, source.conditionText);
      assert.deepEqual(choice.resultIds, source.resultIds);
      assert.equal(choice.results[0], group.results[0]);
      assert.equal(
        choice.results[0].result,
        operation.results.find((result) => result.id === source.resultIds[0]),
      );
    }
  }
  assert.equal(
    JSON.stringify(sample),
    before,
    "Presentation is pure and does not sort or edit native facts",
  );
  assert.equal(Model.workshopPresentation(sample, "同名槽"), null);
  assert.equal(Model.workshopPresentation(sample, "unknown:operation"), null);
  const renamed = structuredClone(sample);
  renamed.skills[0].name = "另一个技能译名";
  renamed.items[2].name = "另一材料译名";
  renamed.operations[0].name = "另一工艺译名";
  const renamedProjection = Model.workshopPresentation(renamed, operation.id);
  assert.deepEqual(
    renamedProjection.groups.map((group) => group.id),
    projection.groups.map((group) => group.id),
  );
  assert.deepEqual(
    renamedProjection.groups.flatMap((group) =>
      group.choices.map((choice) => choice.id),
    ),
    projection.groups.flatMap((group) =>
      group.choices.map((choice) => choice.id),
    ),
  );
  assert.equal(
    renamedProjection.groups[0].unlockRequirement.skillName,
    "另一个技能译名",
  );
  assert.equal(renamedProjection.groups[0].choices[0].name, "另一材料译名");
  const application = Application.create({
    input: Content.resolve(sample, context(null)),
  });
  const defaults = State.defaults(sample);
  const all = application.query({
    role: "forging",
    category: "workshop",
    preferences: defaults,
  });
  const filtered = application.query({
    role: "forging",
    category: "workshop",
    preferences: State.patch(sample, defaults, {
      groups: { "forging:workshop": { search: "完整效果gemSlot1" } },
    }),
  });
  assert.equal(all.rows.length, 1);
  assert.equal(filtered.rows.length, 1);
  assert.equal(
    Model.workshopPresentation(
      application.operation(operation.id).data,
      operation.id,
    ).groups.reduce((sum, group) => sum + group.choices.length, 0),
    6,
    "A matching effect selects the complete native operation; options are not pruned to the search hit",
  );
  const closed = Application.create({
    input: Content.resolve(sample, context(["SVE"])),
  });
  assert.equal(closed.operation(operation.id).status, "excluded");
  assert.equal(
    closed.query({
      role: "forging",
      category: "workshop",
      preferences: defaults,
    }).rows.length,
    0,
  );
  application.dispose();
  closed.dispose();
  for (const mutate of [
    (value) => delete value.operations[0].workshopKind,
    (value) => (value.operations[0].workshopKind = "material"),
    (value) =>
      (value.operations[0].inputGroups[0].selectionRole = "destination"),
    (value) => delete value.operations[0].inputGroups[0].unlockRequirement,
    (value) =>
      (value.operations[0].inputGroups[0].unlockRequirement.skillId =
        "显示技能名"),
    (value) =>
      (value.operations[0].inputGroups[0].unlockRequirement.level = -1),
    (value) =>
      (value.operations[0].inputGroups[0].effectStatus = {
        kind: "active",
        text: "无依据的状态",
      }),
    (value) =>
      delete value.operations[0].inputGroups[0].choices[0].effectStatus,
    (value) =>
      (value.operations[0].inputGroups[0].choices[0].itemId = "显示材料名"),
    (value) =>
      (value.operations[0].inputGroups[0].choices[0].resultIds = [
        "unknown:result",
      ]),
  ]) {
    const invalid = structuredClone(sample);
    mutate(invalid);
    assert.throws(() => Model.validate(invalid), /workshop/);
  }
  const withoutOperations = structuredClone(sample);
  delete withoutOperations.operations;
  assert.throws(
    () => Model.validate(withoutOperations),
    /Missing combat facts: operations/,
  );
}
{
  const sample = catalogue();
  const operation = sample.operations[0];
  const first = sample.items[3];
  const second = {
    ...structuredClone(first),
    id: "(W)native:second-shield",
    name: first.name,
  };
  const gear = {
    ...structuredClone(sample.equipment[2]),
    id: second.id,
    itemId: second.id,
    stats: { ...sample.equipment[2].stats, defense: 27 },
    effects: [
      {
        id: "native:second-shield-effect",
        text: "目标盾完整装备效果",
        conditionText: "持用目标时",
      },
    ],
  };
  sample.items.push(second);
  sample.equipment.push(gear);
  operation.workshopKind = "shield-conversion";
  operation.targetIds = [first.id, second.id];
  operation.targetKinds = ["shields"];
  operation.inputs = [
    {
      itemId: null,
      quantity: 1,
      conditionText: "交付任意一面合法盾；输入盾会被替换",
    },
  ];
  operation.results = [first, second].map((item) => ({
    id: operation.id + ":" + item.id,
    text: "得到全新的目标盾",
    itemId: item.id,
    quantity: 1,
    effects: [],
    conditionText: "当前选择此目标时",
  }));
  operation.inputGroups = [
    {
      id: "destination",
      name: "转换目标",
      selectionRole: "destination",
      optional: false,
      text: "五选一的原生选择说明；不得选同款",
      unlockRequirement: null,
      effectStatus: null,
      choices: [first, second].map((item, index) => ({
        id: item.id,
        itemId: item.id,
        name: item.name,
        quantity: 1,
        text: "目标款式",
        conditionText: "完整额外选择条件",
        effects: [],
        unlockRequirement: {
          skillId: sample.skills[0].id,
          level: index ? 8 : 0,
        },
        effectStatus: null,
        resultIds: [operation.results[index].id],
      })),
    },
  ];
  Model.validate(sample);
  const before = JSON.stringify(sample);
  const projection = Model.workshopPresentation(sample, operation.id);
  assert.equal(projection.kind, "shield-conversion");
  assert.deepEqual(projection.common.deliveryItems, [first, second]);
  assert.equal(projection.common.inputs[0].quantity, 1);
  assert.equal(projection.common.inputs[0].item, null);
  const group = projection.groups[0];
  assert.equal(group.choiceRole, "destination");
  assert.equal(group.optional, false);
  assert.equal(group.unlockRequirement, null);
  assert.deepEqual(
    group.choices.map((choice) => choice.unlockRequirement.level),
    [0, 8],
  );
  assert.deepEqual(
    group.choices.map((choice) => choice.itemId),
    [first.id, second.id],
  );
  assert.equal(group.choices[1].results[0].equipment, gear);
  assert.equal(group.choices[1].results[0].stats.defense, 27);
  assert.equal(
    group.choices[1].results[0].effects[0],
    gear.effects[0],
    "The target uses existing equipment facts rather than a copied forging rule",
  );
  assert.equal(
    group.choices[1].quantity,
    1,
    "Destination quantity is output metadata; input count is independently explicit on common.inputs",
  );
  assert.deepEqual(projection.unlinkedResults, []);
  assert.equal(JSON.stringify(sample), before);
  const generic = structuredClone(sample);
  generic.operations[0].primaryView = "forge";
  generic.operations[0].workshopKind = null;
  Model.validate(generic);
  assert.equal(Model.workshopPresentation(generic, operation.id), null);
  generic.operations[0].workshopKind = "shield-conversion";
  assert.throws(() => Model.validate(generic), /workshop/);
}
{
  const sample = catalogue();
  const operationId = "StardewValley.Object.OutputAnvil";
  const refs = ["fixture:explicit-reforge-rule"];
  const makeOutcome = (
    itemId,
    branch,
    name,
    probability,
    conditionText = "",
  ) => ({
    id: JSON.stringify([
      "trinket-reforge-outcome",
      operationId,
      itemId,
      branch,
    ]),
    name,
    probability,
    resultText: "完整随机结果 " + branch,
    conditionText,
    noteText: "完整注意事项 " + branch,
    sourceRefs: refs,
  });
  const specs = [
    ["(TR)fixture:eligible", "V", "eligible"],
    ["(TR)fixture:conditional", "SNS", "conditional"],
    ["(TR)fixture:fixed", "V", "ineligible"],
    ["(O)fixture:keychain", "BF", "ineligible"],
    ["(TR)fixture:unknown", "SNS", "unknown"],
  ];
  const targets = specs.map(([id, pack, status], index) => {
    const item = {
      ...structuredClone(sample.items[3]),
      id,
      name: index < 2 ? "同名饰品" : "其他饰品" + index,
      pack,
      nativeType: id.startsWith("(TR)") ? "TR" : "O",
      contextTags: id.startsWith("(O)") ? ["keychain_item"] : [],
      requires: [],
    };
    const gear = {
      ...structuredClone(sample.equipment[2]),
      id,
      itemId: id,
      name: item.name,
      pack,
      requires: [],
      categoryId: "trinkets",
      nativeType: item.nativeType,
      slot: item.nativeType === "O" ? "weapon-keychain" : "trinket",
      effects: [
        {
          id: id + ":effect",
          stat: index === 0 ? "Speed" : null,
          value: index === 0 ? 1 : null,
          unit: index === 0 ? "point" : null,
          text: "饰品独立效果 " + index,
          conditionText: "装备该饰品时",
        },
      ],
    };
    sample.items.push(item);
    sample.equipment.push(gear);
    const outcomes =
      status === "eligible"
        ? [0, 1, 2, 3].map((branch) =>
            makeOutcome(
              id,
              branch,
              branch === 3 ? "Tail.[Result]" : "候选" + branch,
              0.25,
            ),
          )
        : status === "conditional"
          ? [
              makeOutcome(
                id,
                "income-a:level-1",
                "等级1",
                0.5,
                "累计收入75万至不足150万",
              ),
              makeOutcome(
                id,
                "income-a:level-2",
                "等级2",
                0.5,
                "累计收入75万至不足150万",
              ),
              makeOutcome(
                id,
                "income-b:level-1",
                "等级1",
                1 / 3,
                "累计收入150万至不足225万",
              ),
            ]
          : [];
    return {
      itemId: id,
      status,
      reasonText: "原生证据明确适用状态 " + status,
      conditionText:
        status === "conditional"
          ? "累计收入至少75万；不满足时拒绝且不消耗材料"
          : "",
      changesText: outcomes.length
        ? "重新生成本饰品的已证随机属性"
        : "没有已证可重铸属性",
      outcomes,
      sourceRefs: refs,
    };
  });
  for (const target of targets) {
    const supported = ["eligible", "conditional"].includes(target.status);
    target.summaryText = supported
      ? target.status === "conditional"
        ? "可生成等级随累计收入变化"
        : "全部4种候选的完整可变范围"
      : "没有可用结果";
    target.parameterColumns = supported
      ? [{ id: "value", label: "完整参数" }]
      : [];
    target.noteText = supported ? "这是重铸结果概率；集中展示一次" : "";
    target.groups =
      target.status === "conditional"
        ? [
            {
              id: JSON.stringify([
                "trinket-reforge-group",
                operationId,
                target.itemId,
                "IncomeMaximum",
                2,
              ]),
              conditionText: "累计收入75万至不足150万",
              outcomeIds: target.outcomes
                .slice(0, 2)
                .map((outcome) => outcome.id),
            },
            {
              id: JSON.stringify([
                "trinket-reforge-group",
                operationId,
                target.itemId,
                "IncomeMaximum",
                3,
              ]),
              conditionText: "累计收入150万至不足225万",
              outcomeIds: target.outcomes.slice(2).map((outcome) => outcome.id),
            },
          ]
        : [];
    for (const outcome of target.outcomes) {
      outcome.parameters = { value: "结构化参数 " + outcome.name };
      outcome.appearance = null;
    }
  }
  const material = {
    ...structuredClone(sample.items[2]),
    id: "(O)337",
    name: "铱锭",
    pack: "V",
    requires: [],
  };
  sample.items.push(material);
  const operation = {
    ...structuredClone(sample.operations[0]),
    id: operationId,
    name: "铁砧饰品重铸",
    pack: "V",
    requires: [],
    primaryView: "reforge",
    workshopKind: null,
    reforge: {
      targets,
      commonText:
        "每次接受重铸消耗3个铱锭，耗时10游戏分钟；使用铁砧，战斗精通解锁制作。",
    },
    targetIds: targets
      .filter((target) => ["eligible", "conditional"].includes(target.status))
      .map((target) => target.itemId),
    targetKinds: ["trinkets"],
    inputs: [
      {
        itemId: material.id,
        quantity: 3,
        conditionText: "满足目标条件并成功重铸时",
      },
    ],
    inputGroups: [],
    results: [
      {
        id: operationId + ":reroll",
        text: "重新生成当前饰品随机属性",
        itemId: null,
        quantity: null,
        effects: [],
        conditionText: "",
      },
    ],
    costs: [],
    stageText: "耗时10游戏分钟",
    retentionText: "保持原饰品种类，随机值重新生成",
    facilities: [
      { id: "(BC)Anvil", name: "铁砧", conditionText: "已解锁战斗精通制作" },
    ],
  };
  sample.operations.push(operation);
  Model.validate(sample);
  const before = JSON.stringify(sample);
  const rows = Model.rows(sample, "forging", "reforge");
  assert.equal(rows.length, 5);
  assert.equal(new Set(rows.map((row) => row.id)).size, 5);
  for (const target of targets) {
    const projection = Model.itemReforge(sample, target.itemId);
    const row = rows.find((row) => row.reforgeItemId === target.itemId);
    const item = sample.items.find((item) => item.id === target.itemId);
    const gear = sample.equipment.find((gear) => gear.itemId === target.itemId);
    assert.equal(projection.status, target.status);
    assert.equal(projection.reasonText, target.reasonText);
    assert.equal(projection.conditionText, target.conditionText);
    assert.equal(projection.outcomes, target.outcomes);
    assert.equal(projection.sourceRefs, target.sourceRefs);
    assert.equal(projection.item, item);
    assert.equal(projection.equipment, gear);
    assert.equal(projection.operation, operation);
    assert.equal(
      projection.id,
      JSON.stringify(["trinket-reforge", operationId, item.id]),
    );
    assert.equal(row.entityId, operationId);
    assert.equal(row.kind, "operation");
    assert.equal(row.name, item.name);
    assert.equal(row.pack, item.pack);
    assert.equal(row.item, item);
    assert.equal(row.reforgeItemId, item.id);
    assert.deepEqual(row.effectIds, Definitions.equipmentFilterIds(gear));
    const supported = ["eligible", "conditional"].includes(target.status);
    assert.equal(projection.inputs.length, supported ? 1 : 0);
    assert.equal(row.inputs.includes("铱锭"), supported);
    assert.equal(row.stage, supported ? operation.stageText : "");
    assert.equal(row.facilities.includes("铁砧"), supported);
    if (target.status === "ineligible") {
      assert.equal(
        row.reforgeStatus,
        "不可重铸",
        "Ineligible rows show the status without repeated rejection explanations",
      );
    }
  }
  assert.equal(Model.itemReforge(sample, "同名饰品"), null);
  assert.equal(Model.itemReforge(sample, material.id), null);
  assert.equal(Model.itemReforge(sample, "unknown:item"), null);
  const eligible = rows.find((row) => row.reforgeItemId === specs[0][0]);
  const conditional = rows.find((row) => row.reforgeItemId === specs[1][0]);
  assert.equal(eligible.resultPreview.entries.length, 0);
  assert.equal(eligible.results, eligible.reforge.summaryText);
  assert.equal(conditional.resultPreview.total, 3);
  assert.equal(conditional.results, conditional.reforge.summaryText);
  assert(
    !conditional.results.includes("%"),
    "Conditional income branches never display isolated percentages",
  );
  assert.equal(
    conditional.reforge.outcomes.filter((outcome) => outcome.name === "等级1")
      .length,
    2,
    "Repeated labels do not merge native condition branches",
  );
  assert(conditional.reforge.conditionText.includes("拒绝且不消耗"));
  const application = Application.create({
    input: Content.resolve(sample, context(null)),
  });
  const defaults = State.defaults(sample);
  const scope = { role: "forging", category: "reforge" };
  const preferences = (change) =>
    State.patch(sample, defaults, { groups: { "forging:reforge": change } });
  const query = (change) =>
    application.query({ ...scope, preferences: preferences(change) });
  assert.deepEqual(
    application.choices({ ...scope, preferences: defaults }).targetKinds,
    [],
  );
  assert.equal(
    preferences({ targetKind: "tools" }).groups["forging:reforge"].targetKind,
    "all",
  );
  assert.equal(
    preferences({ targetKind: "trinkets" }).groups["forging:reforge"]
      .targetKind,
    "all",
  );
  assert.equal(defaults.schemaVersion, 11);
  assert.deepEqual(defaults.visibleColumns["forging:reforge"], [
    "name",
    "reforgeStatus",
    "reforgeChanges",
    "results",
  ]);
  for (const id of ["inputs", "stage", "retention", "facilities"]) {
    assert(
      Definitions.columns("forging:reforge").some(
        (column) => column.id === id && !column.defaultVisible,
      ),
    );
  }
  assert.equal(query({ search: "同名饰品" }).rows.length, 2);
  const tail = query({ search: "Tail.[Result]" }).rows;
  assert.equal(tail.length, 1);
  assert(tail[0].results.includes("Tail.[Result]"));
  assert.equal(
    eligible.resultPreview.entries.length,
    0,
    "Search never mutates the range overview cached on the source row",
  );
  assert.equal(eligible.reforge.outcomes[0].name, "候选0");
  assert.equal(
    query({ search: "完整随机结果 income-b" }).rows[0].reforgeItemId,
    specs[1][0],
  );
  assert.equal(
    query({ search: specs[0][0] }).rows.length,
    0,
    "Native identity is not an accidental displayed search field",
  );
  assert(State.effectIds(sample, "forging:reforge").includes("Speed"));
  assert.equal(
    preferences({ effect: "Speed" }).groups["forging:reforge"].effect,
    "Speed",
  );
  assert.equal(query({ effect: "Speed" }).rows[0].reforgeItemId, specs[0][0]);
  assert(
    application
      .choices({ ...scope, preferences: defaults })
      .effects.some((option) => option.id === "Speed" && option.count === 1),
  );
  assert.deepEqual(
    query({ sources: ["BF"] }).rows.map((row) => row.reforgeItemId),
    [specs[3][0]],
    "Source filters follow the item owner rather than the shared vanilla operation",
  );
  const closedInput = Content.resolve(sample, context(["BF"]));
  const closed = closedInput.facts.visibleData;
  Model.validate(closed);
  const closedOperation = closed.operations.find(
    (row) => row.id === operationId,
  );
  assert.deepEqual(
    closedOperation.reforge.targets.map((target) => target.itemId),
    [specs[0][0], specs[2][0], specs[3][0]],
  );
  assert.deepEqual(closedOperation.targetIds, [specs[0][0]]);
  assert.equal(Model.itemReforge(closed, specs[1][0]), null);
  const closedApp = Application.create({ input: closedInput });
  assert.equal(
    closedApp.query({ ...scope, preferences: defaults }).rows.length,
    3,
  );
  assert.equal(
    application.query({ ...scope, preferences: defaults }).rows.length,
    5,
    "Restoring the full environment retains all native positive and negative joins",
  );
  const renamed = structuredClone(sample);
  renamed.items.forEach((item) => (item.name = "统一译名"));
  renamed.equipment.forEach((gear) => (gear.name = "统一译名"));
  assert.deepEqual(
    Model.rows(renamed, "forging", "reforge").map((row) => row.id),
    rows.map((row) => row.id),
  );
  assert.equal(
    JSON.stringify(sample),
    before,
    "All status, preview and content projections leave source facts intact",
  );
  const emptyEligibleReason = structuredClone(sample);
  emptyEligibleReason.operations.at(-1).reforge.targets[0].reasonText = "";
  emptyEligibleReason.operations.at(-1).reforge.targets[1].reasonText = "";
  Model.validate(emptyEligibleReason);
  assert.equal(
    Model.itemReforge(emptyEligibleReason, specs[0][0]).reasonText,
    "",
    "Eligible facts may have no additional reason; no display text is invented",
  );
  assert(
    conditional.reforgeStatus.includes(conditional.reforge.conditionText),
    "Conditional acceptance and rejected-no-consumption prerequisite remain visible in the main status",
  );
  assert.equal(
    conditional.results,
    conditional.reforge.summaryText,
    "The default overview describes the full range rather than choosing three outcomes",
  );
  for (const mutate of [
    (value) => (value.operations.at(-1).reforge.targets[2].reasonText = ""),
    (value) => (value.operations.at(-1).reforge.targets[1].conditionText = ""),
  ]) {
    const invalid = structuredClone(sample);
    mutate(invalid);
    assert.throws(() => Model.validate(invalid), /reforge/);
  }
  assert.equal(Model.reforgeCommonText(sample), operation.reforge.commonText);
  assert.deepEqual(
    Model.reforgeDetailPresentation(eligible.reforge).columns,
    eligible.reforge.parameterColumns,
  );
  const detail = Model.reforgeDetailPresentation(conditional.reforge);
  assert.deepEqual(
    detail.groups.map((group) => group.outcomes.length),
    [2, 1],
  );
  assert.deepEqual(
    detail.groups.map((group) => group.probability),
    [0.5, 1 / 3],
  );
  assert.deepEqual(
    detail.groups.flatMap((group) =>
      group.outcomes.map((outcome) => outcome.id),
    ),
    conditional.reforge.outcomes.map((outcome) => outcome.id),
  );
  assert.equal(
    Model.reforgeDetailPresentation(conditional.reforge, "income-b").groups[0]
      .id,
    conditional.reforge.groups[1].id,
  );
  assert(
    !Object.hasOwn(
      Model.reforgeDetailPresentation(conditional.reforge, "income-b")
        .groups[0],
      "searchMatch",
    ),
    "Search presentation does not own or preserve disclosure state",
  );
  assert.equal(
    query({ search: "结构化参数 Tail.[Result]" }).rows[0].reforgeItemId,
    specs[0][0],
  );
  const facet = application.entityFacet(
    { kind: "combat-operation", id: operationId },
    {},
  );
  require("../../web/pc/features/items/model.js").facet(facet, operationId);
  for (const target of targets) {
    const native = Model.itemReforge(sample, target.itemId);
    const prefix = "combat-reforge:" + native.id;
    const section = facet.sections.find((section) => section.id === prefix);
    assert(section);
    assert(section.paragraphs.includes(target.reasonText));
    const resultRows = facet.sections
      .filter((section) => section.id.startsWith(prefix + ":group:"))
      .flatMap((section) => section.rows.values);
    assert.equal(resultRows.length, target.outcomes.length);
    for (const outcome of target.outcomes) {
      assert(
        resultRows.some(
          (row) =>
            row[0] === outcome.name &&
            row.includes(outcome.parameters.value) &&
            row.includes(outcome.resultText),
        ),
      );
    }
    for (const group of target.groups) {
      assert(
        facet.sections.some(
          (section) =>
            section.id === prefix + ":group:" + group.id &&
            section.paragraphs.includes(group.conditionText),
        ),
        "Income conditions retain separate native reforge groups",
      );
    }
  }
  assert(
    JSON.stringify(facet).includes("Tail.[Result]"),
    "Full reforge facets keep tail outcomes rather than a three-item preview",
  );
  for (const mutate of [
    (value) => delete value.operations.at(-1).reforge.commonText,
    (value) => (value.operations.at(-1).reforge.commonText = ""),
    (value) => delete value.operations.at(-1).reforge.targets[0].summaryText,
    (value) =>
      value.operations.at(-1).reforge.targets[0].parameterColumns.push({
        id: "value",
        label: "重复列",
      }),
    (value) =>
      (value.operations.at(-1).reforge.targets[0].outcomes[0].parameters = {
        other: "不对应列",
      }),
    (value) =>
      delete value.operations.at(-1).reforge.targets[0].outcomes[0].appearance,
    (value) =>
      value.operations
        .at(-1)
        .reforge.targets[1].groups[0].outcomeIds.push("显示名代替ID"),
    (value) =>
      value.operations
        .at(-1)
        .reforge.targets[1].groups[1].outcomeIds.push(
          value.operations.at(-1).reforge.targets[1].outcomes[0].id,
        ),
    (value) => value.operations.at(-1).reforge.targets[1].groups.pop(),
  ]) {
    const invalid = structuredClone(sample);
    mutate(invalid);
    assert.throws(() => Model.validate(invalid), /reforge/);
  }
  const repeated = structuredClone(eligible.reforge);
  repeated.outcomes[0].noteText = "两个结果共享的概率解释";
  repeated.outcomes[1].noteText = "两个结果共享的概率解释";
  const compact = Model.reforgeDetailPresentation(repeated);
  assert.deepEqual(compact.sharedNotes, [
    repeated.noteText,
    "两个结果共享的概率解释",
  ]);
  assert.equal(compact.outcomeNotes[repeated.outcomes[0].id], "");
  assert.equal(compact.outcomeNotes[repeated.outcomes[1].id], "");
  assert.equal(
    compact.outcomeNotes[repeated.outcomes[2].id],
    repeated.outcomes[2].noteText,
  );
  assert.equal(
    repeated.outcomes[0].noteText,
    "两个结果共享的概率解释",
    "Presentation keeps raw evidence intact",
  );
  const appearance = {
    variantId: 0,
    textureAsset: "TileSheets/companions",
    sourceRect: { x: 0, y: 16, width: 16, height: 16 },
    effect: "none",
    sourceRefs: ["fixture:native-draw"],
    previewText: "契约夹具预览",
    imageUrl:
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jrS8AAAAASUVORK5CYII=",
  };
  const withAppearance = structuredClone(sample);
  withAppearance.operations.at(-1).reforge.targets[0].outcomes[0].appearance =
    appearance;
  Model.validate(withAppearance);
  for (const mutate of [
    (value) => (value.variantId = 8),
    (value) => (value.variantId = "0"),
    (value) => (value.sourceRect.width = 0),
    (value) => (value.effect = "invented"),
    (value) => (value.sourceRefs = []),
    (value) => (value.imageUrl = "https://example.invalid/frog.png"),
    (value) => delete value.previewText,
  ]) {
    const invalid = structuredClone(withAppearance);
    mutate(invalid.operations.at(-1).reforge.targets[0].outcomes[0].appearance);
    assert.throws(() => Model.validate(invalid), /reforge/);
  }
  const saved = preferences({ effect: "Speed", search: "同名饰品" });
  const memory = new Map([
    ["stardew-guide-combat-v8:modded", JSON.stringify(saved)],
  ]);
  const store = Storage.create({
    storage: {
      getItem: (key) => memory.get(key),
      setItem: (key, value) => memory.set(key, value),
    },
    data: sample,
    state: State,
  });
  assert.equal(store.key, "stardew-guide-combat-v11:modded");
  assert.equal(store.read().groups["forging:reforge"].search, "");
  assert.equal(
    State.normalize(sample, { ...saved, schemaVersion: 8 }).groups[
      "forging:reforge"
    ].effect,
    "all",
  );
  assert(store.write(saved));
  assert.equal(store.read().groups["forging:reforge"].effect, "Speed");
  assert.equal(store.read().groups["forging:reforge"].search, "同名饰品");
  for (const mutate of [
    (value) => delete value.operations.at(-1).reforge,
    (value) => (value.operations[0].reforge = { targets: [] }),
    (value) =>
      (value.operations.at(-1).reforge.targets[0].itemId = "显示饰品名称"),
    (value) => (value.operations.at(-1).reforge.targets[0].status = "true"),
    (value) => (value.operations.at(-1).reforge.targets[0].sourceRefs = []),
    (value) =>
      (value.operations.at(-1).reforge.targets[0].outcomes[0].probability =
        1.1),
    (value) =>
      (value.operations.at(-1).reforge.targets[0].outcomes[0].sourceRefs = []),
    (value) => value.operations.at(-1).targetIds.push(specs[2][0]),
    (value) => value.operations.at(-1).reforge.targets.pop(),
  ]) {
    const invalid = structuredClone(sample);
    mutate(invalid);
    assert.throws(() => Model.validate(invalid), /reforge/);
  }
  const withoutEquipment = structuredClone(sample);
  delete withoutEquipment.equipment;
  assert.throws(
    () => Model.validate(withoutEquipment),
    /Missing combat facts: equipment/,
  );
  application.dispose();
  closedApp.dispose();
}
// Optional actual-data probes read the explicitly supplied same-batch build, never hidden old products.
{
  const path = require("node:path");
  const fs = require("node:fs");
  const flag = process.argv.find((value) =>
    value.startsWith("--combat-build-root="),
  );
  if (flag) {
    const root = path.resolve(flag.slice("--combat-build-root=".length));
    for (const [profile, count] of [
      ["vanilla", 2],
      ["modded", 15],
    ]) {
      const facts = JSON.parse(
        fs.readFileSync(
          path.join(root, profile, "work", "combat-data.json"),
          "utf8",
        ),
      );
      Model.validate(facts);
      checkKnownPairSummaries(facts, profile);
      const relatedApp = Application.create({
        input: Content.resolve(
          facts,
          Input.create({ environment: profile, contentPacks: null }),
        ),
      });
      for (const [kind, collection] of [
        ["combat-monster", "monsters"],
        ["combat-location", "locations"],
        ["combat-operation", "operations"],
        ["combat-skill", "skills"],
      ]) {
        for (const record of facts[collection]) {
          require("../../web/pc/features/items/model.js").facet(
            relatedApp.entityFacet({ kind, id: record.id }, {}),
            record.id,
          );
        }
      }
      relatedApp.dispose();
      const rows = Model.itemDropSourceRows(facts, "(W)2");
      assert.equal(
        rows.length,
        count,
        profile + " actual dark sword actor/place pairs",
      );
      assert(
        rows.every(
          (row) => row.sourceKind === "monster" && row.monster && row.location,
        ),
      );
      assert(
        rows.every((row) =>
          row.displayCases.some((entry) =>
            entry.displayRolls.some(
              (line) =>
                line.quantityText === "1" && line.probabilityText === "不固定",
            ),
          ),
        ),
      );
      assert(new Set(rows.map((row) => row.id)).size === rows.length);
      for (const row of rows) {
        const local = Model.rewardRowsFiltered(
          facts,
          row.monsterId,
          "(W)2",
          null,
          row.locationId,
        );
        assert(local.length > 0);
        assert.deepEqual(
          row.displayCases.flatMap((entry) =>
            entry.displayRolls.flatMap((line) => line.rawRolls),
          ),
          local.flatMap((reward) =>
            reward.displayCases.flatMap((entry) =>
              entry.displayRolls.flatMap((line) => line.rawRolls),
            ),
          ),
        );
      }
      const goals = Model.monsterSlayerRows(facts, "Green Slime");
      assert(
        goals.some(
          (row) => row.requiredCount === 1000 && row.rewardItemId === "(O)520",
        ),
      );
      assert(
        facts.equipment
          .filter((row) => row.categoryId === "melee")
          .every((row) =>
            Definitions.weaponTypes.some(
              (type) => type.id === Definitions.weaponTypeId(row),
            ),
          ),
      );
    }
  }
}
// Forging target choices and preference legality share one intrinsic native category scope.
{
  const sample = catalogue();
  const template = sample.operations[0];
  const make = (id, category, kinds, pack = "V") => ({
    ...structuredClone(template),
    id,
    name: "同名操作",
    pack,
    requires: [],
    primaryView: category,
    workshopKind: null,
    targetIds: [],
    targetKinds: kinds,
    inputs: [],
    inputGroups: [],
    results: template.results.map((result, index) => ({
      ...structuredClone(result),
      id: id + ":result:" + index,
    })),
  });
  sample.operations.push(
    make("native:forge-melee", "forge", ["melee"]),
    make("native:forge-shield", "forge", ["shields"], "SNS"),
    make("native:ring-combine", "rings", ["rings"]),
  );
  const enchant = make("native:scoped-enchant", "enchant", [
    "melee",
    "tools",
    "shields",
  ]);
  enchant.results = ["melee", "tools"].map((kind, index) => ({
    ...structuredClone(enchant.results[0]),
    id: enchant.id + ":result:" + kind,
    name: "同名附魔",
    targetKinds: [kind],
    targetText: Definitions.targetKindLabels[kind],
    effectText: "真实结果效果 " + index,
    sourceRefs: ["fixture:scoped-enchant"],
  }));
  sample.operations.push(enchant);
  Model.validate(sample);
  const before = JSON.stringify(sample);
  const defaults = State.defaults(sample);
  const application = Application.create({
    input: Content.resolve(sample, context(null)),
  });
  const emptyFilters = State.patch(sample, defaults, {
    groups: Object.fromEntries(
      Definitions.forging.map(({ id }) => [
        "forging:" + id,
        {
          sources: [],
          search: "没有匹配的搜索",
          targetKind: id === "enchant" ? "melee" : "all",
        },
      ]),
    ),
  });
  const expected = {
    forge: ["melee", "shields"],
    enchant: ["melee", "tools"],
    rings: ["rings"],
    reforge: [],
    workshop: ["melee"],
  };
  for (const [category, ids] of Object.entries(expected)) {
    assert.deepEqual(
      Definitions.forgingTargetKinds(sample, category),
      ids,
      "Target kinds use this native primaryView and the actual enchantment outcomes",
    );
    const offered = ["forge", "enchant"].includes(category) ? ids : [];
    for (const prefs of [defaults, emptyFilters]) {
      assert.deepEqual(
        application
          .choices({ role: "forging", category, preferences: prefs })
          .targetKinds.map((option) => option.id),
        offered,
        "Multiple native target choices survive local queries; retired and single-value controls have no choices",
      );
    }
    for (const id of offered) {
      const selected = State.patch(sample, defaults, {
        groups: { ["forging:" + category]: { targetKind: id } },
      });
      assert.equal(selected.groups["forging:" + category].targetKind, id);
      assert(
        application.query({ role: "forging", category, preferences: selected })
          .rows.length > 0,
        "Every offered native target kind has a matching unfiltered row",
      );
      assert.equal(
        State.normalize(sample, selected).groups["forging:" + category]
          .targetKind,
        id,
        "Current lawful selections restore without changing schema",
      );
    }
  }
  const invalid = State.patch(sample, defaults, {
    groups: {
      "forging:enchant": { targetKind: "shields" },
      "forging:rings": { targetKind: "melee" },
      "forging:reforge": { targetKind: "tools" },
      "equipment:melee": { targetKind: "melee" },
    },
  });
  for (const tableId of [
    "forging:enchant",
    "forging:rings",
    "forging:reforge",
    "equipment:melee",
  ]) {
    assert.equal(
      invalid.groups[tableId].targetKind,
      "all",
      "A kind from another category is not a lawful current selection",
    );
  }
  assert.equal(invalid.schemaVersion, 11);
  assert.deepEqual(
    application.choices({
      role: "equipment",
      category: "melee",
      preferences: defaults,
    }).targetKinds,
    [],
  );
  assert.deepEqual(
    Definitions.forgingTargetKinds(sample, "absent-category"),
    [],
  );
  const selected = State.patch(sample, defaults, {
    groups: { "forging:forge": { targetKind: "shields" } },
  });
  const partial = Application.create({
    input: Content.resolve(sample, context(["BF", "SVE"])),
  });
  assert.deepEqual(
    partial.choices({
      role: "forging",
      category: "forge",
      preferences: defaults,
    }).targetKinds,
    [
      { id: "melee", label: "近战武器" },
      { id: "shields", label: "盾牌（当前游戏环境未收录）", unavailable: true },
    ],
  );
  assert.deepEqual(
    partial.choices({
      role: "forging",
      category: "forge",
      preferences: selected,
    }).targetKinds,
    [
      { id: "melee", label: "近战武器" },
      { id: "shields", label: "盾牌（当前游戏环境未收录）", unavailable: true },
    ],
  );
  assert.equal(
    State.normalize(sample, selected).groups["forging:forge"].targetKind,
    "shields",
    "A lawful complete-data selection is retained while a content pack is inactive",
  );
  assert.equal(
    partial.query({ role: "forging", category: "forge", preferences: selected })
      .rows.length,
    0,
  );
  assert.equal(
    application.query({
      role: "forging",
      category: "forge",
      preferences: selected,
    }).rows.length,
    1,
  );
  assert.equal(
    JSON.stringify(sample),
    before,
    "The shared target directory and preference validation never modify native facts",
  );
  application.dispose();
  partial.dispose();
}
// Related facets retain the entity's whole scope, every rule case and all results/branches.
{
  const Detail = require("../../web/pc/features/items/model.js");
  const sample = catalogue();
  const skill = sample.skills[0];
  const operation = sample.operations[0];
  const choice = operation.inputGroups[0].choices[0];
  operation.results.push({
    id: "fixture:unlinked-result",
    text: "最后一个完整结果也必须保留",
    itemId: null,
    quantity: null,
    effects: [],
    conditionText: "独立结果条件",
  });
  operation.inputGroups[0].unlockRequirement = { skillId: skill.id, level: 5 };
  operation.inputGroups[0].effectStatus = {
    kind: "inactive",
    text: "本组选项的技能效果暂未生效",
  };
  choice.unlockRequirement = { skillId: skill.id, level: 10 };
  choice.effectStatus = { kind: "inactive", text: "本选项的技能效果暂未生效" };
  skill.branches[0].level = 5;
  skill.branches.push(
    {
      id: "fixture:child-branch",
      name: "完整进阶分支",
      level: 10,
      parentId: skill.branches[0].id,
      description: "进阶职业的完整效果",
      conditionText: "选择上一级职业后",
      effects: [],
    },
    {
      id: "fixture:unlinked-branch",
      name: "前置未收录的职业",
      level: 10,
      parentId: "fixture:missing-parent",
      description: "前置缺资料仍可查询",
      conditionText: "独立条件",
      effects: [],
    },
  );
  const unlock = {
    kind: "equipment-option",
    operationId: operation.id,
    recipeId: null,
    itemId: sample.items[0].id,
    sourceRefs: ["fixture:skill-unlock"],
  };
  unlock.id = JSON.stringify([
    "skill-level-unlock",
    skill.id,
    1,
    unlock.kind,
    operation.id,
    unlock.itemId,
  ]);
  skill.levels[0].unlockRefs = [unlock];
  const application = Application.create({
    input: Content.resolve(sample, context(null)),
  });
  const before = JSON.stringify(sample);
  const refs = [
    ["combat-monster", sample.monsters[1].id],
    ["combat-location", sample.locations[0].id],
    ["combat-operation", operation.id],
    ["combat-skill", skill.id],
  ];
  const snapshots = refs.map(([kind, id]) =>
    application.entityFacet({ kind, id }, {}),
  );
  for (const [position, [kind, id]] of refs.entries()) {
    const facet = snapshots[position];
    Detail.facet(facet, id);
    assert.equal(facet.status, "ready");
    assert.deepEqual(facet.variants, []);
    assert.equal(facet.selectedVariantId, null);
    assert.equal(facet.item.id, id);
    assert.equal(application.publicEntity({ kind, id }).record.id, id);
  }
  const [monster, location, workshop, skillDetail] = snapshots;
  const serialized = (value) => JSON.stringify(value);
  const monsterPlaces = monster.sections.find(
    (section) => section.id === "combat-monster-locations",
  );
  assert.equal(monsterPlaces.rows.values.length, 2);
  assert.deepEqual(
    monsterPlaces.links.map((link) => link.id),
    sample.locations.map((row) => row.id),
  );
  assert(
    monster.sections.some(
      (section) =>
        section.title.includes("另一洞穴") &&
        section.title.includes("刷新规则"),
    ),
    "A monster entity retains the second location instead of a selected pair",
  );
  for (const facet of [monster, location]) {
    const text = serialized(facet);
    assert(text.includes("20%"));
    assert(text.includes("30%"));
    assert(
      !text.includes("50%"),
      "Independent native cases must not be summed",
    );
    assert(text.includes("额外路径"));
    assert(text.includes("第二条真实路径"));
    assert(text.includes("独立规则完整保留"));
  }
  assert.deepEqual(
    location.sections
      .find((section) => section.id === "combat-location-monsters")
      .links.map((link) => link.id),
    sample.monsters.map((row) => row.id),
  );
  for (const result of operation.results) {
    assert(
      workshop.sections.some(
        (section) =>
          section.id === "combat-operation-result:" + result.id &&
          section.paragraphs.some((text) => text.includes(result.text)),
      ),
      "Every operation result remains, including unlinked results",
    );
  }
  const option = workshop.sections.find((section) =>
    section.id.endsWith(":choice:" + choice.id),
  );
  assert(option.paragraphs.includes("完整独立技能 10级"));
  assert(option.paragraphs.includes(choice.effectStatus.text));
  assert(
    option.links.some(
      (link) => link.kind === "combat-skill" && link.id === skill.id,
    ),
  );
  assert(
    serialized(workshop).includes(operation.inputGroups[0].effectStatus.text),
  );
  for (const branch of skill.branches) {
    assert(
      skillDetail.sections.some(
        (section) =>
          section.id === "combat-skill-branch:" + branch.id &&
          section.paragraphs.includes(branch.description),
      ),
      "All root, child and unlinked branches remain",
    );
  }
  assert(serialized(skillDetail).includes("该分支的前置尚未收录"));
  const level = skillDetail.sections.find((section) =>
    section.id.startsWith("combat-skill-level:"),
  );
  assert(
    level.links.some(
      (link) => link.kind === "item" && link.id === unlock.itemId,
    ),
  );
  assert(
    level.links.some(
      (link) => link.kind === "combat-operation" && link.id === operation.id,
    ),
  );
  const defaults = State.defaults(sample);
  const empty = State.patch(sample, defaults, {
    groups: {
      "monsters:catalogue": { sources: [], search: "no matching rows" },
    },
    visibleColumns: { "monsters:catalogue": ["name"] },
  });
  assert.equal(
    application.query({
      role: "monsters",
      category: "catalogue",
      preferences: empty,
    }).rows.length,
    0,
  );
  application.changeComparison({
    category: "melee",
    action: "add",
    itemId: sample.items[0].id,
  });
  for (const [position, [kind, id]] of refs.entries()) {
    assert.deepEqual(
      application.entityFacet({ kind, id }, {}),
      snapshots[position],
      "Tables, visible columns and comparisons cannot crop related entity facts",
    );
  }
  assert.equal(JSON.stringify(sample), before);
  for (const kind of refs.map(([kind]) => kind)) {
    assert.equal(
      application.entityFacet({ kind, id: "fixture:unknown" }, {}).status,
      "unavailable",
    );
  }
  for (const ref of [
    { kind: "combat-item", id: sample.items[0].id },
    { kind: "combat-monster", id: sample.monsters[0].id, quality: 0 },
    { kind: "combat-monster", id: "" },
  ]) {
    assert.throws(
      () => application.entityFacet(ref, {}),
      /Explicit related combat/,
    );
  }
  const excluded = Application.create({
    input: Content.resolve(sample, context(["BF"])),
  });
  assert.equal(
    excluded.entityFacet({ kind: "combat-skill", id: skill.id }, {}).status,
    "unavailable",
  );
  excluded.dispose();
  application.dispose();
  assert.throws(
    () =>
      application.entityFacet(
        { kind: "combat-monster", id: sample.monsters[0].id },
        {},
      ),
    /disposed/,
  );
}
// Item facets are read-only native-ID projections, independent of table state.
{
  const Detail = require("../../web/pc/features/items/model.js");
  const reference = {
    id: "(O)fixture:ore",
    variantId: "cooking-owned-variant",
  };
  const before = JSON.stringify(data);
  const baseline = complete.itemFacet(reference, {});
  Detail.facet(baseline, reference.id);
  assert.equal(baseline.status, "ready");
  assert.deepEqual(baseline.variants, []);
  assert.equal(baseline.selectedVariantId, null);
  assert(
    !baseline.sections.some((section) => section.id === "combat-drop-sources"),
  );
  assert(
    !baseline.sections.some((section) => section.id === "combat-operations"),
    "Operation lists belong to the combat operation module",
  );
  const prefs = State.patch(data, State.defaults(data), {
    groups: {
      "equipment:melee": { sources: [], search: "no matching table rows" },
    },
    visibleColumns: { "equipment:melee": ["name"] },
  });
  assert.equal(
    complete.query({ role: "equipment", category: "melee", preferences: prefs })
      .rows.length,
    0,
  );
  assert.deepEqual(complete.itemFacet(reference, {}), baseline);
  assert.equal(JSON.stringify(data), before);
  const gear = complete.itemFacet({ id: "(W)4" }, {});
  Detail.facet(gear, "(W)4");
  assert(
    gear.sections
      .find((section) => section.id === "combat-equipment")
      .facts.some(
        (fact) =>
          fact.label === "最低基础伤害" && String(fact.value).includes("80"),
      ),
  );
  assert.equal(
    complete.itemFacet({ id: "(O)unknown" }, {}).status,
    "unavailable",
  );
  assert.equal(
    partial.itemFacet({ id: "(O)fixture:ore" }, {}).status,
    "unavailable",
  );
}
complete.dispose();
partial.dispose();
assert.throws(() => complete.navigation(), /disposed/);
console.log(
  "PASS combat model: native identity, proven modification restore, " +
    "partial-content reference closure, complete effects/operation, " +
    "materials, current preferences, fallback, independent reset, bounded " +
    "native overview/detail relations, exact pair rewards and acquisition " +
    "rows, slayer goals, native melee types, current facts and schema11 " +
    "preferences, explicit trinket summaries/groups/parameter cells and " +
    "structured comparison differences.",
);
