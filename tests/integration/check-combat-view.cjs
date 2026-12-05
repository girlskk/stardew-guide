// Execute unchanged combat/shared view scripts; no browser layout claims.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { environment } = require("../helpers/dom-environment.cjs");
const {
  catalogue,
  skillExperienceDetails,
} = require("../helpers/combat-fixture.cjs");
const work = path.resolve(__dirname, "../..");
const data = catalogue();
const scripts = [
  "ui/search-text.js",
  "ui/search-choice.js",
  "ui/comparison-panel.js",
  "contracts/effective-input.js",
  "ui/semantic-columns.js",
  "ui/device-picker.js",
  "ui/dialog-chrome.js",
  "ui/presentation.js",
  "platform/report-visibility.js",
  "ui/table-toolbar.js",
  "ui/table-pagination.js",
  "ui/table-sort.js",
  "ui/column-order.js",
  "features/combat/definitions.js",
  "features/combat/state.js",
  "features/combat/content-model.js",
  "features/combat/probability.js",
  "../core/domains/equipment/comparison.js",
  "features/combat/model.js",
  "features/items/model.js",
  "features/items/descriptor.js",
  "features/combat/application.js",
  "features/combat/storage.js",
  "features/combat/columns.js",
  "features/combat/view.js",
];
data.items.find((item) => item.id === "(O)fixture:ore").acquisitions = [
  {
    id: "fixture:craft",
    pack: "SNS",
    requires: ["SNS"],
    kind: "crafting",
    player: {
      label: "制作",
      costText: "",
      quantityText: "",
      conditionText: "通用类别材料",
    },
    text: "完整制作来源",
    conditionText: "通用类别材料",
    itemIds: [],
    materials: [{ itemId: null, categoryId: "-4", text: "任意鱼", count: 2 }],
    outputCount: 1,
    sourceRefs: ["fixture:craft"],
  },
];
data.spawns[0].variantText = "危险变体完整属性差额说明";
data.spawns[0].variantRules = [
  {
    id: "fixture:spawn:variant",
    requires: ["SNS"],
    text: "生成组合条件完整说明",
    sourceRefs: ["fixture:current"],
  },
];
data.drops[0].variantRules = [
  {
    id: "fixture:drop:variant",
    requires: ["SNS"],
    text: "掉落组合条件完整说明",
    sourceRefs: ["fixture:current"],
  },
];
data.drops.push({
  ...data.drops[0],
  id: "fixture:drop:local",
  name: "本地额外掉落",
  rolls: data.drops[0].rolls.map((roll) => ({ ...roll })),
  monsterIds: [],
  locationIds: ["fixture:location"],
  ruleText: "本区域追加掉落条件",
});
data.drops.push({
  ...data.drops[0],
  id: "fixture:drop:other",
  name: "他处限定掉落",
  rolls: data.drops[0].rolls.map((roll) => ({ ...roll })),
  locationIds: ["fixture:location:2"],
  ruleText: "另一地点独有条件",
});
data.locations[1].floorRange = { min: 121, max: null };
data.locations.push({
  ...data.locations[0],
  id: "fixture:empty-location",
  name: "未收录地点",
  monsterIds: [],
});
data.equipment[0].weaponType = 0;
data.equipment[0].specialAction = {
  id: "fixture:weapon-action",
  name: "格挡",
  summary: "格挡攻击",
  text: "按右键短暂格挡，冷却4秒。",
  cooldownSeconds: 4,
  sourceRefs: ["fixture:current"],
};
data.equipment[0].effects = [
  {
    id: "fixture:sword-extra",
    stat: "AttackMultiplier",
    value: 0.1,
    unit: "multiplier-addition",
    text: "伤害倍率＋10%",
    conditionText: "佩戴时",
    sourceRefs: ["fixture:current"],
  },
];
data.drops.push({
  ...data.drops[0],
  id: "fixture:sword-drop",
  name: "武器掉落",
  rolls: data.drops[0].rolls.map((roll) => ({ ...roll, itemId: "(W)4" })),
});
data.equipment[2].stats = {
  ...data.equipment[2].stats,
  minDamage: 6,
  maxDamage: 9,
  defense: 35,
  armorValue: 5,
  speed: -1,
  knockback: 1,
};
data.equipment[1].slot = "shirt";
data.equipment[1].usageSummary = "上衣槽穿戴，明确启用条件";
data.equipment[2].slot = "offhand";
const fixtureGear = [
  ["clothing", "(P)fixture:pants", "pants", {}, []],
  ["hats", "(H)fixture:cosmetic", "hat", {}, []],
  [
    "ranged",
    "(W)fixture:slingshot",
    "weapon",
    {},
    [
      {
        id: "fixture:ammo",
        stat: "ammoDamageMultiplier",
        value: 2,
        unit: "multiplier",
        text: "弹药伤害提高100%",
        conditionText: "",
      },
    ],
  ],
  [
    "armor",
    "(W)fixture:armor",
    "armor",
    { armorValue: 10 },
    [
      {
        id: "fixture:penalty",
        stat: "Attack",
        value: -10,
        unit: "point",
        summary: "攻击－10",
        text: "穿戴时攻击－10",
        conditionText: "",
      },
    ],
  ],
  ["boots", "(B)fixture:boots", "boots", { defense: 3, immunity: 4 }, []],
  ["hats", "(H)fixture:hat", "hat", {}, [data.equipment[1].effects[0]]],
  ["rings", "(O)fixture:ring", "ring", {}, [data.equipment[1].effects[1]]],
  ["trinkets", "(O)fixture:keychain", "weapon-keychain", {}, []],
  ["trinkets", "(TR)fixture:trinket", "trinket", {}, []],
];
for (const [category, id, slot, stats, effects] of fixtureGear) {
  const item = {
    ...data.items[0],
    id,
    name: "测试" + id,
    ...(category === "trinkets"
      ? {
          nativeType: slot === "weapon-keychain" ? "O" : "TR",
          contextTags: slot === "weapon-keychain" ? ["keychain_item"] : [],
        }
      : {}),
    pack: "SNS",
    acquisitions: [],
  };
  data.items.push(item);
  data.equipment.push({
    ...data.equipment[2],
    id,
    itemId: id,
    name: item.name,
    categoryId: category,
    nativeType: item.nativeType,
    slot,
    stats: {
      ...Object.fromEntries(
        Object.keys(data.equipment[2].stats).map((key) => [key, null]),
      ),
      ...stats,
    },
    effects,
    specialAction: null,
    usageSummary: "明确使用方式",
    acquisitions: [],
  });
}
data.locations[1].name = data.locations[0].name;
data.spawns[0].choices[0].conditionText = "仅基础怪物候选条件，不属于模组怪物";
const secondOre = {
  ...data.items.find((item) => item.id === "(O)fixture:ore"),
  id: "(O)fixture:ore2",
  acquisitions: [],
};
data.items.push(secondOre);
const baseRoll = data.drops[0].rolls[0];
data.drops.push({
  ...data.drops[0],
  id: "fixture:reward-shapes",
  name: "多种奖励",
  ruleText: "本规则通用完整说明",
  conditionText: "本规则显式可见条件",
  rolls: [
    {
      ...baseRoll,
      itemId: secondOre.id,
      quantity: 2,
      minQuantity: null,
      maxQuantity: null,
      text: "同名不同ID物品路径",
    },
    {
      ...baseRoll,
      itemId: null,
      specialToken: "debris:-5",
      text: "真实特殊标记路径",
    },
    {
      ...baseRoll,
      itemId: null,
      specialToken: null,
      probability: null,
      probabilityKind: "configured-loot-entry",
      text: "随机物品查询路径A",
    },
    {
      ...baseRoll,
      itemId: null,
      specialToken: null,
      probability: null,
      probabilityKind: "configured-loot-entry",
      text: "随机物品查询路径B",
    },
  ],
});
data.equipment[1].stats.defense = 7;
data.operations[0].variantRules = [
  {
    id: "fixture:rule:SNS",
    requires: ["SNS"],
    text: "SNS组合资格限制",
    sourceRefs: ["fixture:rule"],
  },
  {
    id: "fixture:rule:RSV",
    requires: ["RSV"],
    text: "RSV组合资格限制",
    sourceRefs: ["fixture:rule"],
  },
];
data.operations[0].results.push({
  id: "fixture:gear-result",
  itemId: "(S)fixture:shirt",
  quantity: 1,
  text: "完整产出装备",
  effects: [data.equipment[1].effects[0]],
  conditionText: "本阶段产出",
});
data.monsters[0].variantRules = [
  {
    id: "fixture:health:SNS",
    requires: ["SNS"],
    text: "SNS生命缩放条件",
    sourceRefs: ["fixture:rule"],
  },
];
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
  text: "左槽保留，右槽候选任选一件；必须满足全部标签，随机产出互斥。",
  conditionText: "完整条件",
  itemIds: ["(W)4", "(O)fixture:ore"],
  materials: [
    {
      slot: "left",
      itemId: "(W)4",
      itemIds: ["(W)4"],
      requiredTags: ["fixture_left"],
      count: 1,
      consumed: false,
      text: "左槽固定材料",
    },
    {
      slot: "right",
      itemId: null,
      itemIds: ["(W)4", "(O)fixture:ore"],
      requiredTags: ["fixture_a", "fixture_b"],
      count: 1,
      consumed: true,
      text: "右槽全部标签",
    },
  ],
  outputCount: 1,
  sourceRefs: ["fixture:tailoring"],
};
data.equipment[1].acquisitions = [tailoring];
data.items.find((item) => item.id === "(S)fixture:shirt").acquisitions = [
  tailoring,
];
data.skills[0].levels.push(
  {
    level: 5,
    text: "选择五级分支",
    conditionText: "",
    sourceRefs: ["fixture:level"],
    unlockRefs: [],
  },
  {
    level: 10,
    text: "按五级职业解锁十级分支",
    conditionText: "",
    sourceRefs: ["fixture:level"],
    unlockRefs: [],
  },
);
data.skills[0].branches[0].parentId = "fixture:branch:5";
data.skills[0].branches.unshift({
  id: "fixture:branch:5",
  name: "五级职业",
  level: 5,
  parentId: null,
  description: "五级完整效果",
  conditionText: "",
  sourceRefs: ["fixture:branch"],
});
data.skills[0].branches.push(
  {
    id: "fixture:branch:10:a2",
    name: "第一线十级备选",
    level: 10,
    parentId: "fixture:branch:5",
    description: "第一线另一完整效果",
    conditionText: "",
    sourceRefs: ["fixture:branch"],
  },
  {
    id: "fixture:branch:5:b",
    name: "第二五级职业",
    level: 5,
    parentId: null,
    description: "第二线五级完整效果",
    conditionText: "",
    sourceRefs: ["fixture:branch"],
  },
  {
    id: "fixture:branch:10:b1",
    name: "第二线十级职业",
    level: 10,
    parentId: "fixture:branch:5:b",
    description: "第二线十级完整效果",
    conditionText: "真实额外解锁条件",
    effects: [
      {
        id: "fixture:branch-effect",
        text: "真实职业额外属性",
        conditionText: "实际触发条件",
      },
    ],
    sourceRefs: ["fixture:branch"],
  },
  {
    id: "fixture:branch:10:b2",
    name: "第二线十级备选",
    level: 10,
    parentId: "fixture:branch:5:b",
    description: "第二线另一完整效果",
    conditionText: "",
    sourceRefs: ["fixture:branch"],
  },
);
for (const spawn of data.spawns) {
  spawn.probabilityFacts = {
    kind: "weighted-pool",
    scopeId: "fixture:weighted-pool",
    pool: [
      { monsterId: "fixture:monster", weight: 3 },
      { monsterId: "fixture:mod-monster", weight: 3 },
    ],
    noteText: "事件生成；每次抽取一种怪物",
    sourceRefs: ["fixture:current"],
  };
}
data.spawns.push({
  ...data.spawns[0],
  id: "SVE:FTM:fixture-scoped-spawn",
  locationIds: ["fixture:location:2"],
  methodText: "区域候选生成",
  conditionText: "仅夏季；普通模式",
  countText: "每日2–3次候选尝试",
  timingText: "06:00–08:00；至少间隔10分钟",
  sourceRefs: ["combat.rules.semantic.FarmTypeManager.ModEntry+Generation"],
  region: { include: ["10,20;30,40"], exclude: [] },
});
data.spawns.push({
  ...data.spawns[data.spawns.length - 1],
  id: "SVE:FTM:fixture-second-scoped-spawn",
  conditionText: "仅冬季；普通模式",
});
for (const rule of data.drops) {
  rule.player = {
    familyId: "fixture:ordinary",
    scope: "specific",
    kind: "ordinary",
    label: "本怪物掉落",
    conditionText: rule.conditionText,
    noteText: "每项奖励分别判断",
  };
  for (const roll of rule.rolls) {
    roll.player = {
      monsterIds: [...rule.monsterIds],
      conditionText: roll.conditionText,
      noteText: roll.text,
      independenceGroupId: null,
      configuredOutcomeId: null,
      configuredQuantity: null,
      locationScope: "any",
      locationIds: [],
      mineLevelRange: null,
      scopeRuleId: null,
    };
  }
}
const commonItem = {
  ...data.items[0],
  id: "(O)fixture:common-reward",
  name: "共同条件奖励",
  pack: "V",
  acquisitions: [],
};
data.items.push(commonItem);
data.drops.push({
  ...data.drops[0],
  id: "fixture:common-reward",
  monsterIds: data.monsters.map((monster) => monster.id),
  player: {
    familyId: "fixture:common",
    scope: "common",
    kind: "extra",
    label: "通用条件奖励",
    conditionText: "完成相关任务后",
    noteText: "满足条件的怪物都可能额外掉落",
  },
  ruleText: "InternalSharedDrop.Apply()",
  rolls: [
    ["fixture:monster", 3],
    ["fixture:mod-monster", 1],
  ].map(([monsterId, quantity]) => ({
    ...data.drops[0].rolls[0],
    itemId: commonItem.id,
    quantity,
    minQuantity: null,
    maxQuantity: null,
    probability: 0.05,
    text: "Game1.random.NextDouble()",
    player: {
      monsterIds: [monsterId],
      conditionText: "完成相关任务后",
      noteText: "额外掉落" + quantity + "个",
      independenceGroupId: null,
      configuredOutcomeId: null,
      configuredQuantity: null,
      locationScope: "any",
      locationIds: [],
      mineLevelRange: null,
      scopeRuleId: null,
    },
  })),
});
const repeatedExplanation = "同一完整条件只需展示一次";
data.drops.push({
  ...data.drops[0],
  id: "fixture:repeated-explanation",
  player: {
    ...data.drops[0].player,
    conditionText: repeatedExplanation,
    noteText: repeatedExplanation,
  },
  rolls: [
    {
      ...data.drops[0].rolls[0],
      itemId: secondOre.id,
      player: {
        ...data.drops[0].rolls[0].player,
        conditionText: repeatedExplanation,
        noteText: repeatedExplanation,
      },
    },
  ],
});

for (const [primaryView, suffix] of [
  ["forge", "first"],
  ["forge", "second"],
  ["enchant", "first"],
  ["enchant", "second"],
]) {
  const operation = structuredClone(data.operations[0]);
  operation.id = "fixture:related:" + primaryView + ":" + suffix;
  operation.name = "完整操作" + suffix;
  operation.primaryView = primaryView;
  operation.workshopKind = null;
  if (primaryView === "enchant") {
    operation.targetKinds = ["melee", "tools"];
    operation.targetIds = [];
  }
  operation.results = operation.results.slice(0, 1).map((result) => ({
    ...result,
    id: operation.id + ":result",
    name: "测试：附魔" + suffix,
    effectText: result.effects.map((effect) => effect.text).join("；"),
    sourceRefs: ["fixture:enchant"],
    targetKinds: [suffix === "first" ? "melee" : "tools"],
    targetText: suffix === "first" ? "近战武器" : "工具",
    text: primaryView === "enchant" ? "" : "完整结果",
  }));
  data.operations.push(operation);
}
const unlock = JSON.stringify([
  "skill-level-unlock",
  data.skills[0].id,
  1,
  "recipe-output",
  "fixture:known-recipe",
  "(W)4",
]);
data.skills[0].levels[0].unlockRefs = [
  {
    id: unlock,
    kind: "recipe-output",
    itemId: "(W)4",
    recipeId: "fixture:known-recipe",
    operationId: null,
    sourceRefs: ["fixture:known-recipe"],
  },
];
for (let n = 0; n < 4; n++) {
  const item = {
    ...data.items[2],
    id: "(O)fixture:tail-reward:" + n,
    name: n === 3 ? "Tail.[Reward]" : "并列材料" + n,
    pack: "V",
    acquisitions: [],
  };
  data.items.push(item);
  data.drops.push({
    ...data.drops[0],
    id: "fixture:tail-drop:" + n,
    rolls: [{ ...data.drops[0].rolls[0], itemId: item.id }],
  });
}
for (let n = 0; n < 41; n++) {
  const place = {
    ...data.locations[0],
    id: "fixture:source-location:" + n,
    name: "来源地点" + n,
  };
  data.locations.push(place);
  data.spawns.push({
    ...data.spawns[0],
    id: "fixture:source-spawn:" + n,
    monsterIds: ["fixture:mod-monster"],
    locationIds: [place.id],
    choices: data.spawns[0].choices.filter(
      (row) => row.monsterId === "fixture:mod-monster",
    ),
  });
}
const onlyUnknown = {
  ...data.items[0],
  id: "(O)fixture:only-unlocated",
  name: "仅未定位规则奖励",
  nativeType: "Object",
  pack: "V",
  acquisitions: [],
};
data.items.push(onlyUnknown);
data.drops.push({
  ...data.drops[0],
  id: "fixture:only-unlocated-rule",
  locationIds: ["fixture:empty-location"],
  rolls: [
    {
      ...data.drops[0].rolls[0],
      itemId: onlyUnknown.id,
      player: {
        ...data.drops[0].rolls[0].player,
        locationScope: "only",
        locationIds: ["fixture:empty-location"],
        scopeRuleId: "fixture:unknown-appearance",
      },
    },
  ],
});
data.monsters[0].stats.jitteriness = 0.01;
data.monsters[0].statsUnits = { jitteriness: "ratio" };
data.monsters[0].variantRules[0].conditionText = "真实和平条件";
data.monsters[0].variantRules[0].stats = {
  damage: 0,
  moveTowardPlayer: 0,
  missChance: 100,
};
data.monsters[0].variantRules[0].statsUnits = {
  damage: "health",
  moveTowardPlayer: "raw",
  missChance: "ratio",
};
const heldOnly = {
  ...data.items[0],
  id: "(T)fixture:held-only",
  name: "真实手持工具",
  nativeType: "T",
  toolTypeLabel: "工具",
  pack: "SNS",
  acquisitions: [],
  heldEffect: {
    usageText: "仅当前持有时生效。",
    sourceRefs: ["fixture:held"],
    effects: [
      {
        id: "native:held",
        stat: "MiningLevel",
        value: -2,
        unit: "level",
        text: "采矿等级－2",
        conditionText: "当前持有时",
        requires: [],
        sourceRefs: ["fixture:held"],
      },
    ],
  },
};
data.items.push(heldOnly);
data.skills[0].conditionText = "真实额外使用限制";
data.skills[0].experienceDetails = skillExperienceDetails(data.skills[0].id);
const workshopShield = data.items.find(
  (item) => item.id === "(W)fixture:shield",
);
const shieldWorkshop = {
  ...structuredClone(data.operations[0]),
  id: "fixture:shield-workshop",
  name: "目标盾转换工艺",
  workshopKind: "shield-conversion",
  targetIds: [workshopShield.id],
  targetKinds: ["shields"],
  inputs: [
    {
      itemId: null,
      quantity: 1,
      conditionText: "交付物只接受已列出的原生盾，不接受其他款式",
    },
  ],
  inputGroups: [
    {
      id: "destination",
      name: "转换目标",
      optional: false,
      selectionRole: "destination",
      unlockRequirement: null,
      effectStatus: null,
      text: "选择一个目标；不得选择与交付物相同的款式",
      choices: [
        {
          id: workshopShield.id,
          itemId: workshopShield.id,
          name: workshopShield.name,
          quantity: 1,
          text: "获得全新目标盾",
          conditionText: "完整额外目标条件",
          effects: [],
          unlockRequirement: { skillId: data.skills[0].id, level: 8 },
          effectStatus: null,
          resultIds: ["fixture:shield-target-result"],
        },
      ],
    },
  ],
  results: [
    {
      id: "fixture:shield-target-result",
      text: "得到全新目标盾",
      itemId: workshopShield.id,
      quantity: 1,
      effects: [],
      conditionText: "仅选择该目标时",
    },
  ],
  costs: [{ id: "fixture:free", amount: 0, unit: "gold", text: "不额外收费" }],
  retentionText: "原交付盾被全新目标盾替换，不继承附魔",
};
data.operations.push(shieldWorkshop);
const viewReforgeId = "StardewValley.Object.OutputAnvil";
const reforgeTemplateItem = data.items.find(
  (item) => item.id === "(TR)fixture:trinket",
);
const reforgeTemplateGear = data.equipment.find(
  (gear) => gear.itemId === reforgeTemplateItem.id,
);
for (const suffix of ["conditional", "unknown"]) {
  const item = {
    ...structuredClone(reforgeTemplateItem),
    id: "(TR)fixture:reforge-" + suffix,
    name: suffix === "conditional" ? "条件饰品" : "未核实饰品",
  };
  data.items.push(item);
  data.equipment.push({
    ...structuredClone(reforgeTemplateGear),
    id: item.id,
    itemId: item.id,
    name: item.name,
  });
}
const viewReforgeRefs = ["fixture:explicit-trinket-regeneration"];
const viewReforgeTargets = data.equipment
  .filter((gear) => gear.categoryId === "trinkets")
  .map((gear) => {
    const status =
      gear.itemId === "(O)fixture:keychain"
        ? "ineligible"
        : gear.itemId.endsWith("conditional")
          ? "conditional"
          : gear.itemId.endsWith("unknown")
            ? "unknown"
            : "eligible";
    const conditions =
      status === "conditional"
        ? [
            "累计收入75万至不足150万",
            "累计收入75万至不足150万",
            "累计收入150万至不足225万",
          ]
        : ["", ""];
    return {
      itemId: gear.itemId,
      status,
      reasonText:
        status === "eligible"
          ? ""
          : status === "conditional"
            ? "收入决定可生成的等级范围"
            : status === "ineligible"
              ? "普通钥饰没有铁砧随机生成规则"
              : "当前效果类的随机生成规则尚未核实",
      conditionText:
        status === "conditional"
          ? "累计收入至少75万；不满足条件时拒绝且不消耗材料"
          : "",
      changesText: ["eligible", "conditional"].includes(status)
        ? "重置本饰品已核实的随机属性"
        : "没有已核实的重铸结果",
      outcomes: ["eligible", "conditional"].includes(status)
        ? conditions.map((conditionText, index) => ({
            id: JSON.stringify([
              "trinket-reforge-outcome",
              viewReforgeId,
              gear.itemId,
              index,
            ]),
            name:
              status === "conditional"
                ? "等级" + (index === 1 ? 2 : 1)
                : "结果" + index,
            probability: status === "conditional" && index === 2 ? 1 / 3 : 0.5,
            resultText: "本分支完整参数 " + index,
            conditionText,
            noteText: "本分支完整说明 " + index,
            sourceRefs: viewReforgeRefs,
          }))
        : [],
      sourceRefs: viewReforgeRefs,
    };
  });
for (const target of viewReforgeTargets) {
  const supported = ["eligible", "conditional"].includes(target.status);
  target.summaryText = supported ? "已核实的完整变化范围" : "没有可用结果";
  target.parameterColumns = supported
    ? [
        { id: "first", label: "参数一" },
        { id: "second", label: "参数二" },
      ]
    : [];
  target.noteText = supported ? "重铸口径的共同说明只出现一次" : "";
  target.groups =
    target.status === "conditional"
      ? [
          {
            id: JSON.stringify([
              "trinket-reforge-group",
              viewReforgeId,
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
              viewReforgeId,
              target.itemId,
              "IncomeMaximum",
              3,
            ]),
            conditionText: "累计收入150万至不足225万",
            outcomeIds: target.outcomes.slice(2).map((outcome) => outcome.id),
          },
        ]
      : [];
  for (const [index, outcome] of target.outcomes.entries()) {
    outcome.parameters = {
      first: "参数一数值 " + index,
      second: "参数二数值 " + index,
    };
    outcome.appearance = null;
  }
}
const viewAppearanceTarget = viewReforgeTargets.find(
  (target) => target.status === "eligible",
);
viewAppearanceTarget.outcomes[0].appearance = {
  variantId: 0,
  textureAsset: "TileSheets/companions",
  sourceRect: { x: 0, y: 16, width: 16, height: 16 },
  effect: "none",
  sourceRefs: ["fixture:native-draw"],
  previewText: "契约夹具预览",
  imageUrl:
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jrS8AAAAASUVORK5CYII=",
};
const viewReforgeMaterial = {
  ...structuredClone(data.items[2]),
  id: "(O)337",
  name: "铱锭",
  pack: "V",
  requires: [],
  acquisitions: [],
};
data.items.push(viewReforgeMaterial);
data.operations.push({
  ...structuredClone(data.operations[0]),
  id: viewReforgeId,
  name: "铁砧饰品重铸",
  pack: "V",
  requires: [],
  primaryView: "reforge",
  workshopKind: null,
  reforge: {
    targets: viewReforgeTargets,
    commonText:
      "每次接受重铸消耗3个铱锭，耗时10游戏分钟；使用铁砧，战斗精通解锁制作。",
  },
  targetIds: viewReforgeTargets
    .filter((target) => ["eligible", "conditional"].includes(target.status))
    .map((target) => target.itemId),
  targetKinds: ["trinkets"],
  inputs: [
    {
      itemId: viewReforgeMaterial.id,
      quantity: 3,
      conditionText: "仅满足条件并成功重铸时消耗",
    },
  ],
  inputGroups: [],
  results: [],
  costs: [],
  stageText: "耗时10游戏分钟",
  retentionText: "保留饰品种类，随机属性重新生成",
  facilities: [
    { id: "(BC)Anvil", name: "铁砧", conditionText: "战斗精通解锁制作" },
  ],
  variantRules: [],
});
const template = fs
  .readFileSync(
    path.join(work, "pipeline/src/stardew_guide/render/templates/combat.html"),
    "utf8",
  )
  .replace("${help}", '<section id="guide-data-info" hidden></section>')
  .replace(/\$\{[^}]+\}/g, "");
const source = scripts
  .map(
    (name) =>
      "<script>" +
      fs.readFileSync(path.join(work, "web/pc", name), "utf8") +
      "</script>",
  )
  .join("");
function run() {
  const env = environment(
    template.replace("</body>", source + "</body>"),
    new Map(),
    { bubbleClicks: true },
  );
  const { doc, context: w } = env;
  const State = w.CombatState;
  const application = w.CombatApplication.create({
    input: w.CombatContent.resolve(
      data,
      w.GuideEffectiveInput.create({
        environment: "modded",
        contentPacks: null,
      }),
    ),
  });
  const $ = (id) => doc.getElementById(id);
  Object.getPrototypeOf(doc.createElement("div")).scrollIntoView = () => {};
  Object.getPrototypeOf(doc.createElement("div")).getBoundingClientRect =
    () => ({ left: 0, top: 0, right: 200, bottom: 40, width: 200, height: 40 });
  let preferences = State.defaults(data);
  let context = { view: "equipment", category: "melee" };
  let revision = 0;
  let active = true;
  let disposed = false;
  let view;
  let itemRequest = null;
  const itemRequests = [];
  const returnItem = () => {
    assert(itemRequest);
    const previous = itemRequest;
    itemRequest = null;
    previous.options.onReturn?.();
  };
  const itemText = () => JSON.stringify(itemRequest?.facet);
  const assertItem = (id) => {
    assert(itemRequest);
    assert.equal(itemRequest.reference.id, id);
    assert.equal(
      $("combat-detail-dialog").open,
      false,
      "Only the public item modal is active",
    );
    return itemRequest.facet;
  };
  w.GuideItemDetails = {
    open(reference, options) {
      const facet = application.itemFacet(reference, {});
      itemRequest = { reference, options, facet };
      itemRequests.push(itemRequest);
      return true;
    },
    deactivate() {
      itemRequest = null;
    },
    dispose() {
      itemRequest = null;
    },
  };
  const releases = [];
  const navigation = [];
  function bind(target, type, callback) {
    const handler = (event) => {
      if (active && !disposed) {
        callback(event);
      }
    };
    target.addEventListener(type, handler);
    releases.push(() => target.removeEventListener(type, handler));
  }
  const render = () => view.render(preferences, {}, context);
  const commit = (change) => {
    preferences =
      typeof change === "function"
        ? change(preferences)
        : State.patch(data, preferences, change);
    revision++;
    render();
    return true;
  };
  w.GuidePage = { isActive: () => active, isDisposed: () => disposed };
  view = w.CombatView.create({
    data,
    application,
    state: State,
    getSnapshot: () => ({ preferences, context, revision }),
    commit,
    bind,
    isActive: () => active,
    navigate: (route) => navigation.push(route),
  });
  render();
  assert.equal(
    $("combat-comparison"),
    null,
    "Empty comparison creates no panel or controls",
  );
  assert.equal($("combat-comparison-start"), null);
  const table = () =>
    doc.getElementById(
      "combat-" + context.view + "-" + context.category + "-table",
    );
  const relation = (key) =>
    doc.querySelector(
      "[data-combat-relation-table=" + JSON.stringify(key) + "]",
    );
  const change = (input, value, type = "input") => {
    input.value = value;
    input.dispatchEvent({ type });
  };
  const route = (role, category) => {
    context = { view: role, category };
    render();
  };
  const choose = (prefix, id) => {
    const input = $(prefix + "-search");
    assert(input, prefix);
    input.click();
    const option = $(prefix + "-options").querySelector(
      "[data-guide-choice-id=" + JSON.stringify(id) + "]",
    );
    assert(option, "Explicit native choice " + id);
    option.click();
  };
  const open = (id, section = null, scope = {}) => {
    const match = (row) =>
      row.entityId === id &&
      Object.entries(scope).every(([key, value]) => row[key] === value);
    const all = application.query({
      role: context.view,
      category: context.category,
      preferences,
    }).rows;
    let record;
    for (;;) {
      const visible = new Set(
        [...table().tBodies[0].children].map((row) => row.dataset.recordId),
      );
      record = all.find((row) => match(row) && visible.has(row.id));
      if (record) {
        break;
      }
      const next = table()
        .closest(".scroll")
        .nextElementSibling.querySelectorAll("button")[1];
      assert(!next.disabled, id);
      next.click();
    }
    assert(record, id);
    const row = [...table().tBodies[0].children].find(
      (row) => row.dataset.recordId === record.id,
    );
    assert(row, id);
    const button =
      section === "acquisition"
        ? row.querySelector("[data-combat-acquisition-open]")
        : section
          ? row.querySelector(
              "[data-combat-relation-section=" + JSON.stringify(section) + "]",
            )
          : row.querySelector("[data-combat-open]");
    assert(button, JSON.stringify({ id, section, row: row.outerHTML }));
    button.click();
    if (record.kind === "item" && !section) {
      assertItem(record.entityId);
    } else {
      assert($("combat-detail-dialog").open);
    }
    return record;
  };
  const close = () =>
    itemRequest ? returnItem() : $("combat-detail-close").click();
  const filters = (callback) => {
    callback();
  };
  const reset = () =>
    filters(() => doc.querySelector("[data-guide-filter-reset]").click());
  function expand(root) {
    for (const d of root.querySelectorAll(
      "details[data-combat-reward-cases]",
    )) {
      assert.equal(
        d.querySelectorAll(".combat-reward-case-card").length,
        0,
        "Rules start lazy",
      );
      d.open = true;
      d.dispatchEvent({ type: "toggle" });
      assert(d.querySelector(".combat-reward-case-card"));
      const original = [...d.querySelectorAll(".combat-reward-case-card")];
      d.open = false;
      d.dispatchEvent({ type: "toggle" });
      d.open = true;
      d.dispatchEvent({ type: "toggle" });
      assert.deepEqual(
        [...d.querySelectorAll(".combat-reward-case-card")],
        original,
      );
    }
  }
  const noBanner = () =>
    assert.equal(
      doc.querySelector("[data-combat-query-scope]"),
      null,
      "Selected conditions live in current controls, with no second parameter banner",
    );
  const bodyButtonSections = () =>
    [
      ...$("combat-detail-body").querySelectorAll(
        "[data-combat-detail-subview]",
      ),
    ].filter((button) =>
      ["monster-locations", "monster-drops"].includes(
        button.dataset.combatDetailSubview,
      ),
    );
  route("monsters", "catalogue");
  reset();
  const initialMonsters = [...table().tBodies[0].children].map(
    (row) => row.dataset.recordId,
  );
  const beforeMonsterSelection = JSON.stringify(preferences);
  assert.equal($("combat-monster-control").hidden, false);
  filters(() => choose("combat-monster", "fixture:mod-monster"));
  assert(
    [...table().tBodies[0].children].every(
      (row) => row.dataset.monsterId === "fixture:mod-monster",
    ),
  );
  assert.equal(
    JSON.stringify(preferences),
    beforeMonsterSelection,
    "The native monster choice is temporary and never enters saved preferences",
  );

  filters(() => change($("combat-monster-search"), ""));
  assert.deepEqual(
    [...table().tBodies[0].children].map((row) => row.dataset.recordId),
    initialMonsters,
  );
  open("fixture:monster");
  assert.equal($("combat-detail-location-search"), null);
  assert.equal($("combat-detail-reward-search"), null);
  assert.equal(bodyButtonSections().length, 1);
  assert.equal(relation("monster-locations"), null);
  assert.equal(relation("monster-drops"), null);
  const information = $("combat-detail-body").textContent;
  assert(information.includes("行动随机性"));
  assert(information.includes("1%"));
  assert(!information.includes("10000%"));
  assert(!information.includes("主动接近玩家"));
  assert(information.includes("真实和平条件"));
  assert(!information.includes("moveTowardPlayer"));
  close();
  assert(view.openEntity({ kind: "combat-item", id: heldOnly.id }));
  assertItem(heldOnly.id);
  assert(itemText().includes("携带效果"));
  assert(itemText().includes("仅当前持有时生效。"));
  assert(itemText().includes("采矿等级－2"));
  close();
  route("equipment", "melee");
  // Replaced native name buttons are resolved after a global redraw.
  open("(W)4");
  const originalItemRequest = itemRequest;
  const originalName = originalItemRequest.options.trigger;
  render();
  const currentName = table().querySelector(
    'tr[data-entity-id="(W)4"] td[data-column-id=name] [data-combat-open]',
  );
  assert(
    originalItemRequest.options.resolveTrigger(
      originalItemRequest.reference,
      originalName,
    ) === currentName,
    "Resolve current combat native name",
  );
  close();
  // Ordinary filters, settings and native comparison remain connected.
  assert.equal($("combat-weapon-type-control").hidden, false);
  assert(
    [...$("combat-weapon-type").querySelectorAll("option")].some(
      (option) => option.value === "3",
    ),
  );
  filters(() => change($("combat-weapon-type"), "3", "change"));
  assert.equal(preferences.groups["equipment:melee"].weaponTypeId, "3");
  reset();

  open("(W)4", "acquisition");
  const sources = w.CombatModel.itemDropSourceRows(
    application.item("(W)4").data,
    "(W)4",
  );
  const firstSource = relation("item-drop-sources");
  assert(sources.length > 40);
  assert.equal(firstSource.tBodies[0].children.length, 40);
  assert.deepEqual(
    [...firstSource.querySelectorAll("thead th")].map((h) => h.textContent),
    ["怪物", "地点", "数量", "概率", "条件与特殊规则"],
  );
  const first = firstSource.tBodies[0].children[0].dataset.combatRelationRow;
  doc
    .querySelector(
      '[data-guide-table-pagination="combat-item-drop-sources-table"]',
    )
    .querySelectorAll("button")[1]
    .click();
  assert.notEqual(
    relation("item-drop-sources").tBodies[0].children[0].dataset
      .combatRelationRow,
    first,
  );
  const position = doc.querySelector(
    '[data-guide-table-pagination="combat-item-drop-sources-table"] span',
  ).textContent;
  const pairButton = relation("item-drop-sources").querySelector(
    "[data-combat-entity-kind=monster]",
  );
  pairButton.click();
  noBanner();
  assert.equal($("combat-detail-location-search"), null);
  assert.equal($("combat-detail-reward-search"), null);
  assert.equal(relation("monster-locations"), null);
  assert.equal(relation("monster-drops"), null);
  $("combat-detail-back").click();
  assert.equal(
    doc.querySelector(
      '[data-guide-table-pagination="combat-item-drop-sources-table"] span',
    ).textContent,
    position,
  );
  close();
  route("equipment", "clothing");
  assert.equal($("combat-comparison"), null);
  const comparisonIds = ["(S)fixture:shirt", "(P)fixture:pants"];
  const toggle = (id) =>
    table().querySelector(
      "[data-combat-compare-toggle=" + JSON.stringify(id) + "]",
    );
  const remove = (id) =>
    $("combat-comparison-items").querySelector(
      "[data-guide-comparison-id=" + JSON.stringify(id) + "]",
    );
  toggle(comparisonIds[0]).click();
  const firstPanel = $("combat-comparison");
  const firstStart = $("combat-comparison-start");
  const firstClear = $("combat-comparison-clear");
  assert(
    firstPanel && !firstPanel.hidden,
    "The first native candidate mounts the panel",
  );
  assert.equal(firstPanel._events.click.length, 1);
  assert.equal(firstPanel._events.change.length, 1);
  assert.equal($("combat-comparison-items").children.length, 1);
  assert(firstStart.disabled);
  toggle(comparisonIds[1]).click();
  assert.strictEqual(
    $("combat-comparison"),
    firstPanel,
    "Adding a second candidate reuses the mounted panel",
  );
  const beforeComparison = JSON.stringify(preferences);
  $("combat-comparison-start").click();
  assert(application.comparison("clothing").active);
  const difference = $("combat-comparison-highlight");
  difference.checked = true;
  difference.dispatchEvent({ type: "change", bubbles: true });
  const ids = Array.from(application.comparison("clothing").differingColumnIds);
  assert(ids.includes("slot") && ids.includes("effects"));
  for (const row of table().tBodies[0].children) {
    assert.deepEqual(
      [...row.querySelectorAll("[data-combat-different=true]")]
        .map((cell) => cell.dataset.columnId)
        .sort(),
      ids.slice().sort(),
    );
  }
  assert.equal(JSON.stringify(preferences), beforeComparison);
  $("combat-comparison-stop").click();
  assert.equal(
    table().querySelectorAll("[data-combat-different=true]").length,
    0,
  );
  $("combat-comparison-clear").click();
  assert.equal(
    $("combat-comparison"),
    null,
    "Clear removes the complete panel",
  );
  assert.equal(firstPanel._events.click.length, 0);
  assert.equal(firstPanel._events.change.length, 0);
  toggle(comparisonIds[0]).click();
  const remounted = $("combat-comparison");
  assert(remounted && remounted !== firstPanel);
  firstStart.click();
  firstClear.click();
  assert.equal(
    application.comparison("clothing").active,
    false,
    "Detached panel controls cannot dispatch",
  );
  assert.deepEqual(
    Array.from(application.comparison("clothing").selectedIds),
    comparisonIds.slice(0, 1),
  );
  assert.equal(
    remounted._events.click.length,
    1,
    "Remount has exactly one delegated click subscription",
  );
  toggle(comparisonIds[1]).click();
  $("combat-comparison-start").click();
  assert(application.comparison("clothing").active);
  route("monsters", "catalogue");
  assert.strictEqual($("combat-comparison"), remounted);
  assert(remounted.hidden, "Leaving equipment hides the mounted panel");
  assert(!application.comparison("clothing").active);
  assert.deepEqual(
    Array.from(application.comparison("clothing").selectedIds),
    comparisonIds,
  );
  route("equipment", "melee");
  assert.equal(
    $("combat-comparison"),
    null,
    "An empty equipment category unmounts the previous tray",
  );
  assert.equal(remounted._events.click.length, 0);
  route("equipment", "clothing");
  assert($("combat-comparison") && !$("combat-comparison").hidden);
  assert.equal($("combat-comparison-items").children.length, 2);
  assert(!application.comparison("clothing").active);
  $("combat-comparison-start").click();
  remove(comparisonIds[0]).click();
  assert(
    !application.comparison("clothing").active,
    "One remaining candidate ends active comparison",
  );
  assert.equal($("combat-comparison-items").children.length, 1);
  const finalPanel = $("combat-comparison");
  remove(comparisonIds[1]).click();
  assert.equal(
    $("combat-comparison"),
    null,
    "Removing the last candidate releases the panel",
  );
  assert.equal(finalPanel._events.click.length, 0);
  assert.equal(finalPanel._events.change.length, 0);
  assert.equal(
    JSON.stringify(preferences),
    beforeComparison,
    "All comparison transitions leave saved preferences unchanged",
  );
  // Literal free search promotes the matched child and highlights safely without replacing sort.
  route("monsters", "catalogue");
  reset();
  const beforeSort = JSON.stringify(preferences.sorts);
  change($("combat-search"), "tail.[reward]");
  assert(table().tBodies[0].children.length > 1);
  const preview = table().querySelector("td[data-column-id=drops]");
  assert(preview.textContent.startsWith("Tail.[Reward]"));
  assert(preview.querySelector("mark.guide-search-hit"));
  assert.equal(JSON.stringify(preferences.sorts), beforeSort);
  const originalOrder = application
    .monster("fixture:mod-monster")
    .relations.dropItems.map((item) => item.id)
    .join();
  assert.notEqual(originalOrder.split(",")[0], "(O)fixture:tail-reward:3");
  open("fixture:mod-monster", "monster-drops");
  assert(
    $("combat-detail-body").querySelector("mark.guide-search-hit"),
    "Free query is inherited where the matching reward is in scope",
  );
  close();
  filters(() => choose("combat-reward", "(O)fixture:ore"));
  assert(
    table()
      .querySelector("td[data-column-id=drops]")
      .textContent.startsWith("工艺材料"),
  );
  open("fixture:mod-monster");
  noBanner();
  assert.equal($("combat-detail-reward-search"), null);
  assert.equal($("combat-detail-location-search"), null);
  assert.equal(relation("monster-locations"), null);
  assert.equal(relation("monster-drops"), null);
  assert.equal(bodyButtonSections().length, 1);
  close();
  filters(() => {
    change($("combat-search"), "");
    choose("combat-reward", "(O)fixture:common-reward");
  });
  const scopedRow = [...table().tBodies[0].children].find(
    (row) =>
      row.dataset.monsterId === "fixture:mod-monster" &&
      row.dataset.locationId === "fixture:location:2",
  );
  assert(scopedRow);
  assert.equal(
    [...table().querySelectorAll("thead th")].at(-1).dataset.columnId,
    "spawnRules",
  );
  const resizeBase = (env.handlers.resize || []).length;
  scopedRow.querySelector("[data-combat-spawn-rule-open]").click();
  noBanner();
  const rulePlace = doc.querySelector(
    "[data-combat-spawn-rule-scope] [data-combat-entity-kind=location]",
  );
  assert.equal(rulePlace.dataset.combatEntityId, "fixture:location:2");
  rulePlace.click();
  noBanner();
  assert(
    doc.querySelector(
      '[data-combat-location-information="fixture:location:2"]',
    ),
  );
  assert.equal($("combat-detail-monster-search"), null);
  assert.equal($("combat-detail-reward-search"), null);
  assert.equal(relation("location-drops"), null);
  $("combat-detail-back").click();
  assert(doc.querySelector("[data-combat-spawn-rule-scope]"));
  assert((env.handlers.resize || []).length <= resizeBase + 3);
  close();
  scopedRow.querySelector("[data-combat-pair-location-open]").click();
  assert(
    doc.querySelector(
      '[data-combat-location-information="fixture:location:2"]',
    ),
  );
  close();
  reset();
  // Entry conditions belong to the single location information detail; explicit reward actions retain scoped queries.
  route("locations", "catalogue");
  reset();
  assert(
    !preferences.visibleColumns["locations:catalogue"].includes("conditions"),
  );
  assert.equal(table().querySelector("th[data-column-id=conditions]"), null);
  const saved = JSON.stringify(preferences);
  filters(() => {
    choose("combat-monster", "fixture:mod-monster");
    choose("combat-reward", "(O)fixture:ore");
  });
  assert.equal(JSON.stringify(preferences), saved);
  open("fixture:location");
  noBanner();
  assert(
    doc.querySelector('[data-combat-location-information="fixture:location"]'),
  );
  assert.equal($("combat-detail-monster-search"), null);
  assert.equal($("combat-detail-reward-search"), null);
  assert.equal(relation("location-monsters"), null);
  assert.equal(relation("location-drops"), null);
  assert(
    $("combat-detail-body").textContent.includes(data.locations[0].entryText),
  );
  close();
  open("fixture:location", "location-drops");
  noBanner();
  assert.equal($("combat-detail-monster-search").value, "模组怪物");
  assert.equal($("combat-detail-reward-search").value, "工艺材料");
  const local = relation("location-drops");
  assert(local);
  assert.deepEqual(
    [...local.querySelectorAll("thead th")].map((h) => h.textContent),
    ["掉落奖励", "掉落怪物", "数量", "概率", "条件与特殊规则"],
  );
  assert.equal(doc.querySelector("[data-combat-reward-sources]"), null);
  assert(
    local.querySelector(
      "tbody tr td:nth-child(2) [data-combat-entity-kind=monster]",
    ),
  );
  expand(local);
  const related = local.querySelector(
    "tbody tr td:nth-child(2) [data-combat-entity-kind=monster]",
  );
  related.click();
  assert.equal($("combat-detail-reward-search"), null);
  assert.equal($("combat-detail-location-search"), null);
  assert.equal(relation("monster-drops"), null);
  assert.equal(bodyButtonSections().length, 1);
  $("combat-detail-back").click();
  assert.equal($("combat-detail-monster-search").value, "模组怪物");
  assert.equal($("combat-detail-reward-search").value, "工艺材料");
  choose("combat-detail-monster", "fixture:monster");
  assert.equal(relation("location-monsters"), null);
  assert.equal($("combat-detail-reward-search").value, "工艺材料");
  $("combat-detail-reward-search").click();
  assert.match(
    $("combat-detail-reward-options").textContent,
    /当前范围未收录此奖励/,
  );
  change($("combat-detail-reward-search"), "");
  assert.equal(relation("location-drops"), null);
  assert(
    $("combat-detail-body").textContent.includes("当前没有匹配的已收录奖励。"),
  );
  close();
  reset();
  // Monster subdetails expose both current query controls and exactly the structured reward groups.
  route("monsters", "catalogue");
  const openedMonster = open("fixture:mod-monster", "monster-drops");
  assert(
    $("combat-detail-location-search") && $("combat-detail-reward-search"),
  );
  noBanner();
  let t = relation("monster-drops");
  const expected = w.CombatModel.monsterDetailQuery(
    application.monster("fixture:mod-monster").data,
    "fixture:mod-monster",
    {
      locationId: openedMonster.locationId,
      sourceKind: openedMonster.sourceKind,
    },
  ).specificRewardRows;
  assert.equal(t.tBodies[0].children.length, expected.length);
  expand(t);
  for (const row of t.tBodies[0].children) {
    const native = expected.find(
      (entry) => entry.id === row.dataset.combatRelationRow,
    );
    const projection = w.CombatModel.rewardTablePresentation(
      application.monster("fixture:mod-monster").data,
      native,
      { kind: "monster", monsterId: "fixture:mod-monster" },
    );
    const cards = [...row.querySelectorAll(".combat-reward-case-card")];
    const inline = Array.from([
      ...projection.inlineConditionParts,
      ...projection.inlineNoteParts,
    ]);
    assert.equal(cards.length, projection.detailGroups.length);
    assert.equal(new Set(inline).size, inline.length);
    assert.equal(
      !!row.querySelector("details[data-combat-reward-cases]"),
      projection.detailGroups.length > 0,
    );
    for (const group of projection.detailGroups) {
      const card = cards.find(
        (card) => card.dataset.combatRelationRule === group.id,
      );
      assert(card);
      assert(card.textContent.includes(group.label));
      for (const part of [
        ...group.conditionParts,
        ...group.noteParts,
        group.mechanismText,
      ].filter(Boolean)) {
        assert.equal(
          [...card.querySelectorAll("p")].filter((p) => p.textContent === part)
            .length,
          1,
        );
      }
    }
    for (const part of inline) {
      assert.equal(
        [...row.querySelectorAll("p")].filter((p) => p.textContent === part)
          .length,
        1,
        "Expanded cards do not repeat inline conditions or notes",
      );
    }
    assert.deepEqual(
      Array.from(
        projection.caseGroups.flatMap((group) => group.cases),
        (entry) => entry.id,
      ).sort(),
      Array.from(native.displayCases, (entry) => entry.id).sort(),
    );
  }
  choose("combat-detail-location", "fixture:location");
  assert.equal(
    $("combat-detail-location-search").value,
    data.locations[0].name,
  );
  choose("combat-detail-reward", "(O)fixture:ore");
  assert.equal(relation("monster-drops").tBodies[0].children.length, 1);
  close();
  // Two peer skill columns preserve each native root and its separate child elements.
  route("skills", "catalogue");
  assert.equal(preferences.schemaVersion, 11);
  const roots = data.skills[0].branches.filter(
    (branch) => branch.parentId === null && branch.level === 5,
  );
  const skillConditions = table().querySelector(
    "td[data-column-id=conditions]",
  ).textContent;
  for (const value of [
    data.skills[0].unlockText,
    data.skills[0].conditionText,
  ]) {
    assert.equal(
      skillConditions.split(value).length - 1,
      1,
      "Distinct skill unlock and use conditions remain once in the catalogue",
    );
  }
  assert(view.openEntity({ kind: "combat-skill", id: data.skills[0].id }));
  assert.equal(
    $("combat-detail-body").querySelectorAll("[data-combat-skill-branch]")
      .length,
    data.skills[0].branches.length,
    "Complete skill detail contains every native profession",
  );
  const skillInfo = $("combat-detail-body").textContent;
  for (const value of [
    data.skills[0].unlockText,
    data.skills[0].conditionText,
  ]) {
    assert.equal(
      skillInfo.split(value).length - 1,
      1,
      "Distinct skill unlock and use conditions remain once in the native detail",
    );
  }
  close();
  const experienceResize = (env.handlers.resize || []).length;
  const experienceOpen = table().querySelector(
    '[data-combat-relation-section="skill-experience"]',
  );
  assert(experienceOpen);
  experienceOpen.click();
  assert.equal(
    $("combat-detail-title").textContent,
    data.skills[0].name + "经验获取",
  );
  let experienceHost = $("combat-detail-body").querySelector(
    "[data-combat-skill-experience]",
  );
  assert.equal(experienceHost.dataset.combatSkillExperience, data.skills[0].id);
  assert.equal(
    experienceHost.querySelector("[data-combat-skill-progression]"),
    null,
  );
  assert.equal(
    experienceHost.querySelector("[data-combat-skill-branch]"),
    null,
  );
  assert.deepEqual(
    [
      ...experienceHost.querySelectorAll("[data-combat-experience-kind=spell]"),
    ].map((row) => [
      row.dataset.nativeId,
      ...[...row.querySelectorAll("[data-combat-experience-value]")].map(
        (cell) => cell.textContent,
      ),
    ]),
    [
      ["spell_fixed", "9", "0", "9"],
      ["spell_targeted", "24", "24", "48"],
    ],
  );
  assert.equal(
    experienceHost.querySelector(
      "[data-combat-experience-kind=book] [data-combat-experience-value=base]",
    ).textContent,
    "250",
  );
  assert.equal(
    experienceHost.querySelector(
      "[data-combat-experience-kind=initial] [data-combat-experience-value=base]",
    ).textContent,
    "100",
  );
  assert.equal(
    experienceHost.querySelectorAll("[data-combat-experience-exclusion]")
      .length,
    1,
  );
  assert(experienceHost.textContent.includes("作用于有效目标后追加经验"));
  close();
  assert.equal(
    (env.handlers.resize || []).length,
    experienceResize,
    "Experience tables release their resize listeners on close",
  );
  assert(view.openEntity({ kind: "combat-skill", id: data.skills[0].id }));
  const experienceLink = () =>
    body.querySelector("[data-combat-skill-experience-open]");
  const body = $("combat-detail-body");
  experienceLink().focus();
  const experienceScroll = w.GuideDialogChrome.scroller(
    $("combat-detail-dialog"),
  );
  experienceScroll.scrollTop = 125;
  experienceLink().click();
  assert.equal($("combat-detail-back").hidden, false);
  assert(body.querySelector("[data-combat-skill-experience]"));
  $("combat-detail-back").click();
  assert(body.querySelector("[data-combat-skill-progression]"));
  assert.equal(experienceScroll.scrollTop, 125);
  close();
  experienceOpen.click();
  view.deactivate();
  assert.equal($("combat-detail-dialog").open, false);
  assert.equal(
    (env.handlers.resize || []).length,
    experienceResize,
    "Experience tables release on module deactivation",
  );
  render();
  assert.equal(
    $("combat-detail-dialog").open,
    false,
    "Reactivation does not reopen stale skill experience details",
  );
  const skillColumns = [
    "branchFirst",
    "branchFirstAdvanced",
    "branchSecond",
    "branchSecondAdvanced",
  ];
  assert.deepEqual(
    [...table().querySelectorAll("thead th")]
      .filter((th) => skillColumns.includes(th.dataset.columnId))
      .map((th) => th.dataset.columnId),
    skillColumns,
  );
  for (const [position, columnId] of [
    "branchFirst",
    "branchSecond",
  ].entries()) {
    const cell = table().querySelector("td[data-column-id=" + columnId + "]");
    const root = roots[position];
    const group = cell.querySelector(
      ".combat-profession-entry[data-combat-skill-branch=" +
        JSON.stringify(root.id) +
        "]",
    );
    const children = data.skills[0].branches.filter(
      (branch) => branch.parentId === root.id,
    );
    const advanced = table().querySelector(
      "td[data-column-id=" + columnId + "Advanced]",
    );
    assert(group);
    assert(group.textContent.includes(root.name));
    assert(group.textContent.includes(root.description));
    assert.deepEqual(
      [...advanced.querySelectorAll("[data-combat-skill-branch]")].map(
        (child) => child.dataset.combatSkillBranch,
      ),
      children.map((child) => child.id),
    );
    for (const child of children) {
      const entry = advanced.querySelector(
        "[data-combat-skill-branch=" + JSON.stringify(child.id) + "]",
      );
      assert(entry.textContent.includes(child.name));
      assert(entry.textContent.includes(child.description));
      if (child.conditionText) {
        assert(entry.textContent.includes(child.conditionText));
      }
      for (const effect of child.effects || []) {
        assert(entry.textContent.includes(effect.text));
        if (effect.conditionText) {
          assert(entry.textContent.includes(effect.conditionText));
        }
      }
    }
    for (const scope of [cell, advanced]) {
      assert.equal(scope.querySelector("button"), null);
      assert(
        !scope.textContent.includes("5级可选") &&
          !scope.textContent.includes("10级可选"),
      );
      assert.equal(
        scope.querySelector(
          "[data-combat-skill-branch=" +
            JSON.stringify(roots[1 - position].id) +
            "]",
        ),
        null,
      );
    }
  }
  table()
    .querySelector('[data-combat-relation-section="skill-levels"]')
    .click();
  const progression = doc.querySelector("[data-combat-skill-progression]");
  assert(progression);
  assert.equal(progression.querySelector("[data-combat-skill-branch]"), null);
  const unlockLink = progression.querySelector(
    "[data-combat-skill-unlock-ref]",
  );
  assert.equal(unlockLink.dataset.combatSkillUnlockRef, unlock);
  unlockLink.click();
  assertItem("(W)4");
  assert(
    !itemRequest.facet.sections.some(
      (section) => section.id === "combat-drop-sources",
    ),
  );
  returnItem();
  assert(doc.querySelector("[data-combat-skill-progression]"));
  close();
  // Equipment details omit operation lists; complete enchantment results stay in their own module.
  route("equipment", "melee");
  reset();
  open("(W)4");
  assert(
    !assertItem("(W)4").sections.some(
      (section) => section.id === "combat-operations",
    ),
    "Equipment details do not repeat operation tables",
  );
  close();
  route("forging", "enchant");
  reset();
  assert.deepEqual(
    [...$("combat-target").children].map((option) => option.value),
    ["all", "melee", "tools"],
    "Applicable-object options belong to the current enchantment result category",
  );
  assert(!$("combat-target").textContent.includes("undefined"));
  const resultRows = application.query({
    role: "forging",
    category: "enchant",
    preferences,
  }).rows;
  assert.equal(resultRows.length, 2);
  assert.equal(table().querySelector("th[data-column-id=results]"), null);
  assert(table().querySelector("th[data-column-id=effects]"));
  assert(table().querySelector("th[data-column-id=method]"));
  for (const resultRow of resultRows) {
    const tr = [...table().tBodies[0].children].find(
      (row) => row.dataset.recordId === resultRow.id,
    );
    assert(tr);
    const effectsCell = tr.querySelector("[data-column-id=effects]");
    const effectContent = effectsCell;
    assert.equal(tr.dataset.resultId, resultRow.resultId);
    assert.equal(
      resultRow.id,
      JSON.stringify([
        "enchantment-result",
        resultRow.entityId,
        resultRow.resultId,
      ]),
    );
    assert.equal(
      tr.querySelector("[data-column-id=name] [data-guide-name-primary]")
        .textContent,
      resultRow.result.name,
    );
    assert.equal(effectContent.textContent, resultRow.result.effectText);
    assert.equal(resultRow.result.effects.length, 2);
    for (const effect of resultRow.result.effects) {
      assert(effectContent.textContent.includes(effect.text));
    }
    tr.querySelector("[data-combat-open]").click();
    const selected = doc.querySelector(
      "[data-combat-operation-result=" +
        JSON.stringify(resultRow.resultId) +
        "]",
    );
    assert(selected);
    assert.equal(selected.dataset.combatSelectedResult, "true");
    assert.equal(
      $("combat-detail-title").textContent,
      resultRow.result.name + "附魔详情",
    );
    close();
  }
  for (const targetKind of ["melee", "tools"]) {
    filters(() => change($("combat-target"), targetKind, "change"));
    const actual = application.query({
      role: "forging",
      category: "enchant",
      preferences,
    }).rows;
    const wanted = data.operations
      .filter((operation) => operation.primaryView === "enchant")
      .flatMap((operation) =>
        operation.results
          .filter((result) => result.targetKinds.includes(targetKind))
          .map((result) =>
            JSON.stringify(["enchantment-result", operation.id, result.id]),
          ),
      );
    assert.equal(wanted.length, 1);
    assert.deepEqual(Array.from(actual, (row) => row.id).sort(), wanted.sort());
    assert.deepEqual(
      [...table().tBodies[0].children]
        .map((row) => row.dataset.recordId)
        .sort(),
      wanted.sort(),
    );
  }
  reset();
  // Workshop main and private operation detail share native option tables and existing item details.
  route("equipment", "melee");
  const beforeWorkshopResize = (env.handlers.resize || []).length;
  route("forging", "workshop");
  reset();
  const workshopHost = $("combat-workshop");
  const workshopArticles = () => [
    ...workshopHost.querySelectorAll("article[data-combat-workshop-operation]"),
  ];
  const workshopArticle = (id) =>
    workshopArticles().find(
      (article) => article.dataset.combatWorkshopOperation === id,
    );
  const workshopShape = (article) => [
    article.dataset.combatWorkshopKind,
    ...[...article.querySelectorAll("[data-combat-workshop-group]")].map(
      (group) => [
        group.dataset.combatWorkshopGroup,
        ...[...group.querySelectorAll("tbody tr")].map((row) => [
          row.dataset.combatWorkshopChoice,
          row.dataset.combatWorkshopItem,
          ...[...row.children].map((cell) => cell.textContent),
        ]),
      ],
    ),
  ];
  assert.equal(workshopHost.hidden, false);
  assert.equal(
    $("combat-forging-workshop-table"),
    null,
    "The dedicated workshop does not mount a retired generic operation table",
  );
  assert.equal(workshopArticles().length, 2);
  const nativeWorkshop = data.operations[0];
  const mainWorkshop = workshopArticle(nativeWorkshop.id);
  const mainProjection = w.CombatModel.workshopPresentation(
    application.operation(nativeWorkshop.id).data,
    nativeWorkshop.id,
  );
  assert.equal(mainWorkshop.dataset.combatWorkshopKind, "weapon-modification");
  assert.equal(
    mainWorkshop.querySelectorAll("[data-combat-workshop-group]").length,
    1,
  );
  assert(
    mainWorkshop.textContent.includes(mainProjection.groups[0].text),
    "Optional groups retain complete source common instructions",
  );
  const materialRow = mainWorkshop.querySelector(
    "tr[data-combat-workshop-choice]",
  );
  const materialChoice = mainProjection.groups[0].choices[0];
  assert.equal(materialRow.dataset.combatWorkshopChoice, materialChoice.id);
  assert.equal(materialRow.dataset.combatWorkshopItem, materialChoice.itemId);
  assert.deepEqual(
    [...materialRow.children].map((cell) => cell.textContent),
    [
      materialChoice.item.name,
      String(materialChoice.quantity),
      materialChoice.text +
        materialChoice.effects.map((effect) => effect.text).join(""),
      materialChoice.effects.map((effect) => effect.conditionText).join("") +
        materialChoice.conditionText,
    ],
  );
  const mainShape = workshopShape(mainWorkshop);
  const mainText = mainWorkshop.textContent;
  const mainResize = (env.handlers.resize || []).length;
  materialRow.querySelector("[data-combat-entity-kind=item]").click();
  assertItem(materialChoice.itemId);
  close();
  assert.deepEqual(
    workshopShape(workshopArticle(nativeWorkshop.id)),
    mainShape,
  );
  assert.equal((env.handlers.resize || []).length, mainResize);
  assert(view.openEntity({ kind: "combat-operation", id: nativeWorkshop.id }));
  let workshopDetail = $("combat-detail-body").querySelector(
    "[data-combat-workshop-operation]",
  );
  assert.deepEqual(workshopShape(workshopDetail), mainShape);
  assert.equal(
    workshopDetail.textContent,
    mainText,
    "Main and operation details consume the same complete workshop presentation",
  );
  workshopDetail
    .querySelector(
      "tr[data-combat-workshop-choice] [data-combat-entity-kind=item]",
    )
    .click();
  assertItem(materialChoice.itemId);
  returnItem();
  workshopDetail = $("combat-detail-body").querySelector(
    "[data-combat-workshop-operation]",
  );
  assert.deepEqual(workshopShape(workshopDetail), mainShape);
  close();
  assert.equal(
    (env.handlers.resize || []).length,
    mainResize,
    "Opening material then returning releases replaced option table listeners",
  );
  const shieldArticle = workshopArticle(shieldWorkshop.id);
  assert.equal(shieldArticle.dataset.combatWorkshopKind, "shield-conversion");
  assert(
    shieldArticle.textContent.includes(shieldWorkshop.inputs[0].conditionText),
    "Delivery restrictions are separate from destination choices",
  );
  assert(shieldArticle.textContent.includes(shieldWorkshop.retentionText));
  assert.deepEqual(
    [...shieldArticle.querySelectorAll("thead th")].map((th) => th.textContent),
    ["转换目标", "所需圣骑士等级", "装备资料"],
  );
  const destinationRow = shieldArticle.querySelector(
    "tr[data-combat-workshop-choice]",
  );
  assert.equal(destinationRow.dataset.combatWorkshopItem, workshopShield.id);
  assert.equal(destinationRow.children[1].textContent, "8级");
  destinationRow.querySelector("[data-combat-entity-kind=item]").click();
  assertItem(workshopShield.id);
  assert(
    itemText().includes("护甲容量"),
    "Target reuses complete equipment facts",
  );
  close();
  assert(view.openEntity({ kind: "combat-operation", id: shieldWorkshop.id }));
  assert.deepEqual(
    workshopShape(
      $("combat-detail-body").querySelector("[data-combat-workshop-operation]"),
    ),
    workshopShape(shieldArticle),
  );
  close();
  assert.equal((env.handlers.resize || []).length, mainResize);
  filters(() => change($("combat-search"), "速度－1"));
  assert.deepEqual(
    workshopArticles().map(
      (article) => article.dataset.combatWorkshopOperation,
    ),
    [nativeWorkshop.id],
  );
  assert.equal(
    workshopArticle(nativeWorkshop.id).querySelectorAll(
      "tr[data-combat-workshop-choice]",
    ).length,
    1,
  );
  assert(
    workshopArticle(nativeWorkshop.id).querySelector("mark.guide-search-hit"),
  );
  reset();
  assert.equal(workshopArticles().length, 2);
  filters(() => {
    const picker = $("combat-source-picker");
    picker.querySelector("summary").click();
    picker.querySelector("[data-device-picker-action=none]").click();
  });
  assert.equal(
    workshopArticles().length,
    2,
    "Retired single-source filters remain neutral",
  );
  reset();
  assert.equal(workshopArticles().length, 2);
  assert.equal(
    (env.handlers.resize || []).length,
    mainResize,
    "Filter redraws release the prior option tables",
  );
  view.deactivate();
  active = false;
  assert.equal(workshopHost.hidden, true);
  assert.equal(workshopArticles().length, 0);
  assert.equal((env.handlers.resize || []).length, beforeWorkshopResize);
  active = true;
  render();
  assert.equal(workshopArticles().length, 2);
  assert.equal((env.handlers.resize || []).length, mainResize);
  route("equipment", "melee");
  assert.equal(
    (env.handlers.resize || []).length,
    beforeWorkshopResize,
    "Leaving workshop releases its option table listeners",
  );
  // Per-item summaries, shared costs, structured parameter tables and explicit income groups.
  route("forging", "reforge");
  reset();
  assert.deepEqual(
    [...$("combat-target").children].map((option) => option.value),
    ["all"],
  );
  assert.deepEqual(
    [...$("combat-target").children].map((option) => option.textContent),
    ["全部适用对象"],
  );
  const reforgeTable = table();
  const reforgeRow = (itemId) =>
    [...reforgeTable.tBodies[0].children].find(
      (row) => row.dataset.reforgeItemId === itemId,
    );
  const reforgeBody = () =>
    $("combat-detail-body").querySelector("[data-combat-reforge-item]");
  assert.equal(reforgeTable.id, "combat-forging-reforge-table");
  assert.equal(
    reforgeTable.tBodies[0].children.length,
    viewReforgeTargets.length,
  );
  assert.equal(
    reforgeTable
      .querySelector("th[data-column-id=name]")
      .textContent.replace(/[▲↕]/g, "")
      .trim(),
    "饰品",
  );
  assert.equal(
    $("combat-scope-note").textContent,
    data.operations.find((op) => op.id === viewReforgeId).reforge.commonText,
  );
  const reforgeResize = (env.handlers.resize || []).length;
  function assertReforgeOutcomes(target) {
    const host = reforgeBody();
    const actual = [
      ...host.querySelectorAll("tr[data-combat-reforge-outcome]"),
    ];
    assert.deepEqual(
      actual.map((row) => row.dataset.combatReforgeOutcome),
      target.outcomes.map((outcome) => outcome.id),
    );
    for (const [index, outcome] of target.outcomes.entries()) {
      const row = actual[index];
      assert(row.textContent.includes(outcome.name));
      assert(
        row.textContent.includes(
          w.CombatColumns.format(outcome.probability, { unit: "probability" }),
        ),
      );
      assert.deepEqual(
        [...row.querySelectorAll("[data-combat-reforge-parameter]")].map(
          (cell) => [cell.dataset.combatReforgeParameter, cell.textContent],
        ),
        target.parameterColumns.map((column) => [
          column.id,
          outcome.parameters[column.id],
        ]),
      );
      if (!target.groups.length) {
        for (const part of [outcome.conditionText, outcome.noteText].filter(
          Boolean,
        )) {
          assert(row.textContent.includes(part));
        }
      }
      const preview = row.querySelector("img[data-combat-reforge-appearance]");
      if (outcome.appearance) {
        assert(preview);
        assert.equal(
          preview.dataset.combatReforgeAppearance,
          String(outcome.appearance.variantId),
        );
        assert.equal(preview.src, outcome.appearance.imageUrl);
        assert(row.textContent.includes(outcome.appearance.previewText));
      } else {
        assert.equal(preview, null);
      }
    }
    assert.equal(
      [...host.querySelectorAll("p")].filter(
        (p) => p.textContent === target.noteText,
      ).length,
      1,
      "The outcome probability convention is shown once per item",
    );
    if (target.groups.length) {
      assert.deepEqual(
        [
          ...[...relation("trinket-reforge-groups").children].find(
            (child) => child.tagName === "THEAD",
          ).children[0].children,
        ].map((cell) => cell.textContent),
        ["累计收入", "可生成等级", "各等级概率"],
      );
      const groups = [
        ...host.querySelectorAll("tr[data-combat-reforge-group]"),
      ];
      assert.deepEqual(
        groups.map((row) => row.dataset.combatReforgeGroup),
        target.groups.map((group) => group.id),
      );
      for (const [index, group] of target.groups.entries()) {
        const row = groups[index];
        const details = [
          ...host.querySelectorAll(
            "details[data-combat-reforge-group-details]",
          ),
        ].find((node) => node.dataset.combatReforgeGroupDetails === group.id);
        const toggle = row.children[1].querySelector(
          "button[data-combat-reforge-group-toggle]",
        );
        const outcomes = target.outcomes.filter((outcome) =>
          group.outcomeIds.includes(outcome.id),
        );
        assert.equal(
          relation("trinket-reforge-groups").querySelector("table"),
          null,
          "The three-column income overview has no descendant result table or col elements",
        );
        assert(details);
        assert.equal(
          details.parentElement,
          host,
          "Full results are sibling sections outside the income overview table",
        );
        assert.equal(details.closest("table"), null);
        assert(toggle);
        assert.equal(toggle.dataset.combatReforgeGroupToggle, group.id);
        assert.equal(toggle.getAttribute("aria-controls"), details.id);
        assert(row.children[0].textContent.includes(group.conditionText));
        assert(
          toggle.textContent.includes(
            outcomes.map((outcome) => outcome.name).join("、"),
          ),
        );
        assert(
          row.children[2].textContent.includes(
            "各 " +
              w.CombatColumns.format(outcomes[0].probability, {
                unit: "probability",
              }),
          ),
        );
        assert.equal(details.open, false);
        assert.equal(details.hidden, true);
        assert.equal(toggle.getAttribute("aria-expanded"), "false");
        toggle.click();
        assert.equal(details.open, true);
        assert.equal(details.hidden, false);
        assert.equal(toggle.getAttribute("aria-expanded"), "true");
        assert.equal(
          details.querySelectorAll("tr[data-combat-reforge-outcome]").length,
          group.outcomeIds.length,
        );
        toggle.click();
        assert.equal(details.open, false);
        assert.equal(details.hidden, true);
        toggle.click();
        assert.equal(details.open, true);
        assert.equal(details.hidden, false);
      }
    } else {
      assert.equal(relation("trinket-reforge-groups"), null);
    }
  }
  for (const target of viewReforgeTargets) {
    const row = reforgeRow(target.itemId);
    const info = w.CombatModel.itemReforge(
      application.item(target.itemId).data,
      target.itemId,
    );
    const supported = ["eligible", "conditional"].includes(target.status);
    assert(row);
    assert.equal(row.dataset.recordId, info.id);
    assert.equal(row.dataset.entityId, viewReforgeId);
    assert(
      row
        .querySelector("td[data-column-id=reforgeStatus]")
        .textContent.includes(info.statusText),
    );
    assert.equal(
      row.querySelector("td[data-column-id=results]").textContent,
      target.summaryText,
    );
    if (target.status === "conditional") {
      assert(
        row
          .querySelector("td[data-column-id=reforgeStatus]")
          .textContent.includes(target.conditionText),
      );
    }
    row.querySelector("td[data-column-id=name] [data-combat-open]").click();
    assertItem(target.itemId);
    close();
    for (const columnId of ["results"]) {
      row
        .querySelector("td[data-column-id=" + columnId + "] [data-combat-open]")
        .click();
      assert.equal(
        $("combat-detail-title").textContent,
        info.item.name + "重铸详情",
      );
      assert.equal(reforgeBody().dataset.combatReforgeItem, target.itemId);
      if (target.status === "ineligible") {
        assert.equal(reforgeBody().querySelectorAll("dt").length, 1);
        assert(!reforgeBody().textContent.includes(target.reasonText));
      } else {
        assert(reforgeBody().textContent.includes(info.changesText));
        if (target.reasonText) {
          assert(reforgeBody().textContent.includes(target.reasonText));
        }
      }
      if (supported) {
        assert(reforgeBody().textContent.includes("铱锭"));
        assert(reforgeBody().textContent.includes("× 3"));
        assertReforgeOutcomes(target);
      } else {
        assert.equal(
          reforgeBody().querySelector("tr[data-combat-reforge-outcome]"),
          null,
        );
        assert(!reforgeBody().textContent.includes("消耗与操作"));
        assert(!reforgeBody().textContent.includes("铱锭"));
      }
      const fullItem = [
        ...reforgeBody().querySelectorAll("[data-combat-entity-kind=item]"),
      ].find((button) => button.dataset.combatEntityId === target.itemId);
      assert(fullItem);
      fullItem.click();
      assertItem(target.itemId);
      returnItem();
      assert.equal(reforgeBody().dataset.combatReforgeItem, target.itemId);
      if (supported) {
        if (target.groups.length) {
          assert(
            [
              ...reforgeBody().querySelectorAll(
                "details[data-combat-reforge-group-details]",
              ),
            ].every((details) => !details.open && details.hidden),
            "Leaving an item discards income-group disclosure state; Back starts collapsed",
          );
        }
        const materialLink = [
          ...reforgeBody().querySelectorAll("[data-combat-entity-kind=item]"),
        ].find(
          (button) => button.dataset.combatEntityId === viewReforgeMaterial.id,
        );
        assert(materialLink);
        materialLink.click();
        assertItem(viewReforgeMaterial.id);
        returnItem();
        assert.equal(reforgeBody().dataset.combatReforgeItem, target.itemId);
        assert.equal(
          reforgeBody().querySelectorAll("tr[data-combat-reforge-outcome]")
            .length,
          target.outcomes.length,
        );
      }
      close();
      assert.equal(
        (env.handlers.resize || []).length,
        reforgeResize,
        "Scoped outcome tables release listeners when nested history is closed",
      );
    }
  }
  assert(view.openEntity({ kind: "combat-item", id: heldOnly.id }));
  assertItem(heldOnly.id);
  assert(!itemText().includes("combat-operations"));
  close();
  change($("combat-search"), "本分支完整说明 2");
  assert.equal(table().tBodies[0].children.length, 1);
  assert.equal(
    table().tBodies[0].children[0].dataset.reforgeItemId,
    "(TR)fixture:reforge-conditional",
  );
  assert(table().querySelector("mark.guide-search-hit"));
  table()
    .querySelector("td[data-column-id=results] [data-combat-open]")
    .click();
  const incomeGroups = () => [
    ...reforgeBody().querySelectorAll(
      "details[data-combat-reforge-group-details]",
    ),
  ];
  const assertIncomeClosed = () => {
    assert(
      incomeGroups().every((details) => !details.open && details.hidden),
      "Search entry and every return render income groups collapsed",
    );
    assert(
      [
        ...reforgeBody().querySelectorAll("[data-combat-reforge-group-toggle]"),
      ].every((button) => button.getAttribute("aria-expanded") === "false"),
    );
  };
  const incomeToggle = () =>
    reforgeBody().querySelector("[data-combat-reforge-group-toggle]");
  assertIncomeClosed();
  incomeToggle().click();
  assert.equal(incomeGroups()[0].open, true);
  assert(reforgeBody().querySelector("mark.guide-search-hit"));
  assert(
    reforgeBody().textContent.includes("本分支完整说明 2"),
    "Full evidence notes remain searchable and highlighted when the user expands the group",
  );
  incomeToggle().click();
  assertIncomeClosed();
  for (const leaveOpen of [false, true]) {
    for (const nextId of [
      "(TR)fixture:reforge-conditional",
      viewReforgeMaterial.id,
    ]) {
      if (leaveOpen) {
        incomeToggle().click();
      } else {
        incomeToggle().click();
        incomeToggle().click();
      }
      const next = [
        ...reforgeBody().querySelectorAll("[data-combat-entity-kind=item]"),
      ].find((button) => button.dataset.combatEntityId === nextId);
      assert(next);
      next.click();
      assertItem(nextId);
      returnItem();
      assertIncomeClosed();
    }
  }
  close();
  table()
    .querySelector("td[data-column-id=results] [data-combat-open]")
    .click();
  assertIncomeClosed();
  close();
  reset();
  assert.equal(table().tBodies[0].children.length, viewReforgeTargets.length);
  // The three explicit non-range conditions are visible and never fall back to the whole entity.
  route("monsters", "catalogue");
  reset();
  assert.deepEqual(
    [...table().querySelectorAll("thead th")]
      .slice(0, 3)
      .map((th) => th.dataset.columnId),
    ["name", "locations", "drops"],
  );
  open("fixture:mod-monster", "monster-drops", { sourceKind: "unlocated" });
  assert.equal($("combat-detail-location-search").value, "地点资料待补充");
  assert.deepEqual(
    [...relation("monster-drops").tBodies[0].children].map(
      (row) => row.dataset.itemId,
    ),
    [onlyUnknown.id],
  );
  assert(relation("monster-drops").textContent.includes("地点资料待补充"));
  change($("combat-detail-location-search"), "");
  assert(
    [...relation("monster-drops").tBodies[0].children].some(
      (row) => row.dataset.itemId === "(O)fixture:ore",
    ),
    "Explicit clear opens the range; the initial unknown row did not",
  );
  close();
  route("locations", "catalogue");
  reset();
  assert.deepEqual(
    [...table().querySelectorAll("thead th")]
      .slice(0, 2)
      .map((th) => th.dataset.columnId),
    ["name", "monster"],
  );
  open("fixture:location", "location-drops", { sourceKind: "regional" });
  assert.equal($("combat-detail-monster-search").value, "区域独立奖励");
  assert.equal(relation("location-drops").tBodies[0].children.length, 1);
  assert.equal(
    relation("location-drops").tBodies[0].children[0].dataset.itemId,
    "(O)fixture:ore",
  );
  assert(relation("location-drops").textContent.includes("区域独立奖励"));
  change($("combat-detail-monster-search"), "");
  assert(relation("location-drops").tBodies[0].children.length > 1);
  close();
  open("fixture:empty-location", null, { sourceKind: "empty" });
  assert(
    doc.querySelector(
      '[data-combat-location-information="fixture:empty-location"]',
    ),
  );
  assert.equal($("combat-detail-monster-search"), null);
  assert.equal(relation("location-monsters"), null);
  assert.equal(relation("location-drops"), null);
  close();
  route("equipment", "clothing");
  table()
    .querySelector(
      "[data-combat-compare-toggle=" + JSON.stringify("(S)fixture:shirt") + "]",
    )
    .click();
  const disposedPanel = $("combat-comparison");
  assert(disposedPanel);
  const before = JSON.stringify(preferences);
  view.deactivate();
  assert(
    disposedPanel.hidden,
    "Deactivation hides the shared panel without discarding native candidates",
  );
  active = false;
  change($("combat-search"), "停用不得写入");
  $("combat-comparison-clear").click();
  assert.equal(
    application.comparison("clothing").selectedIds.length,
    1,
    "Inactive controls do not mutate comparison",
  );
  assert.equal(JSON.stringify(preferences), before);
  active = true;
  render();
  assert.strictEqual($("combat-comparison"), disposedPanel);
  assert(!disposedPanel.hidden);
  view.dispose();
  assert.equal(
    $("combat-comparison"),
    null,
    "Dispose releases a mounted panel",
  );
  assert.equal(disposedPanel._events.click.length, 0);
  assert.equal(disposedPanel._events.change.length, 0);
  disposed = true;
  while (releases.length) {
    releases.pop()();
  }
  application.dispose();
  assert.equal(
    doc.querySelectorAll(".guide-column-tools,[data-guide-control-group]")
      .length,
    0,
  );
  assert.equal(
    (env.handlers.resize || []).length,
    0,
    "All detail/table resize listeners are released",
  );
}
run();
console.log(
  "PASS combat view: current facts and native refs, PC " +
    "filters, safe literal child priority, inherited controls without " +
    "parameter banners, actor/location reward projections and lazy groups, " +
    "current pair query/history, source pagination, lazy shared native " +
    "comparison with clear/remount/route/dispose listener release, four " +
    "complete static branch columns, player-only monster information, " +
    "native monster choice, held item effects and item reuse, " +
    "inactive/disposed lifecycle. No browser layout claim.",
);
