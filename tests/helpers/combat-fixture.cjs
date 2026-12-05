// Small explicit current-contract facts. This is not source evidence or shipped data.
"use strict";
const common = (id, name, pack = "V", extra = {}) => ({
  id,
  name,
  pack,
  requires: [],
  description: "",
  conditionText: "",
  sourceRefs: ["fixture:current"],
  ...(extra.nativeType ? { placementEffect: null } : {}),
  ...(extra.stats && !extra.itemId
    ? { isGlider: false, behaviorRules: [] }
    : {}),
  ...(extra.levels
    ? {
        experienceCurve: [
          100, 380, 770, 1300, 2150, 3300, 4800, 6900, 10000, 15000,
        ],
        experienceDetails: null,
      }
    : {}),
  ...extra,
});
const spawnFacts = (scopeId, extra = {}) => ({
  kind: "not-fixed",
  scopeId,
  noteText: "依生成条件决定",
  sourceRefs: ["fixture:probability"],
  ...extra,
});
const dropPlayer = (familyId, extra = {}) => ({
  familyId,
  scope: "specific",
  kind: "ordinary",
  label: "测试掉落规则",
  conditionText: "",
  noteText: "独立规则完整保留",
  ...extra,
});
const rollPlayer = (extra = {}) => ({
  monsterIds: ["fixture:mod-monster"],
  locationScope: "any",
  locationIds: [],
  mineLevelRange: null,
  scopeRuleId: null,
  conditionText: "",
  noteText: "",
  independenceGroupId: null,
  configuredQuantity: null,
  configuredOutcomeId: null,
  ...extra,
});
function skillExperienceDetails(skillId) {
  const sources = [
    {
      kind: "spell",
      nativeId: "spell_fixed",
      name: "定量经验法术",
      experience: 9,
      additionalExperience: 0,
      conditionText: "触发施放时获得",
      additionalConditionText: "",
      noteText: "不要求命中",
    },
    {
      kind: "spell",
      nativeId: "spell_targeted",
      name: "额外奖励法术",
      experience: 24,
      additionalExperience: 24,
      conditionText: "施放时先获得基础经验",
      additionalConditionText: "作用于有效目标后追加经验",
      noteText: "未成功时保留基础经验",
    },
    {
      kind: "book",
      nativeId: "(O)fixture:skill-book",
      name: "测试技能书",
      experience: 250,
      additionalExperience: 0,
      conditionText: "阅读一本",
      additionalConditionText: "",
      noteText: "",
    },
    {
      kind: "initial",
      nativeId: "Native.SkillUpdate",
      name: "起步经验",
      experience: 100,
      additionalExperience: 0,
      conditionText: "已解锁且不足1级时",
      additionalConditionText: "",
      noteText: "达到1级后不再发放",
    },
  ].map((source) => ({
    ...source,
    id: JSON.stringify([
      "skill-experience",
      skillId,
      source.kind,
      source.nativeId,
    ]),
    sourceRefs: ["fixture:experience#" + source.nativeId],
  }));
  return {
    sources,
    exclusions: [
      {
        id: JSON.stringify([
          "skill-experience-exclusion",
          skillId,
          "spell_other_skill",
        ]),
        nativeId: "spell_other_skill",
        name: "其他技能法术",
        text: "提供另一个技能10点经验，不提供本技能经验。",
        sourceRefs: ["fixture:experience#other-skill"],
      },
    ],
  };
}
function catalogue() {
  const sword = common("(W)4", "同名装备", "V", {
    nativeType: "Weapon",
    nativeName: "fixture weapon",
    icon: null,
  });
  const shirt = common("(S)fixture:shirt", "同名装备", "BF", {
    nativeType: "Shirt",
    nativeName: "fixture shirt",
    icon: null,
  });
  const ore = common("(O)fixture:ore", "工艺材料", "SNS", {
    nativeType: "Object",
    nativeName: "fixture ore",
    icon: null,
  });
  const shield = common("(W)fixture:shield", "真实盾牌", "SNS", {
    nativeType: "Weapon",
    nativeName: "fixture shield",
    icon: null,
  });
  for (const item of [sword, shirt, ore, shield]) {
    item.heldEffect = null;
    item.acquisitions = [];
    item.acquisitionStatusText = "本期尚未收录获取渠道";
  }
  const equipment = (item, category, extra = {}) =>
    common(item.id, item.name, item.pack, {
      itemId: item.id,
      categoryId: category,
      slot:
        category === "clothing"
          ? "shirt"
          : category === "hats"
            ? "hat"
            : category,
      stats: {
        minDamage: null,
        maxDamage: null,
        speed: null,
        critChance: null,
        critMultiplier: null,
        knockback: null,
        defense: null,
        immunity: null,
        armorValue: null,
      },
      effects: [],
      specialAction: null,
      usageSummary: "",
      effectSummary: "",
      acquisitions: [],
      acquisitionStatusText: item.acquisitionStatusText,
      ...extra,
    });
  const buff = {
    id: "fixture:mining",
    stat: "MiningLevel",
    value: 2,
    unit: "level",
    text: "采矿等级＋2",
    conditionText: "穿戴时",
  };
  const speed = {
    id: "fixture:speed",
    stat: "Speed",
    value: -1,
    unit: "point",
    text: "速度－1",
    conditionText: "穿戴时",
  };
  const monsters = [
    common("fixture:monster", "测试怪物", "V", {
      stats: { health: 100, damage: 20, defense: 5, speed: 2, experience: 15 },
      mechanismText: "条件变体保留",
    }),
    common("fixture:mod-monster", "模组怪物", "SNS", {
      stats: { health: 200, damage: 30, defense: 7, speed: 1, experience: 25 },
    }),
  ];
  const locations = [
    common("fixture:location", "测试洞穴", "V", {
      regionText: "实际区域",
      floorRange: { min: 1, max: 5 },
      spawnContextText: "刷新机制明确说明",
      entryText: "测试进入规则",
      entrySourceRefs: ["fixture:entry"],
      monsterIds: [],
      spawnIds: [],
    }),
    common("fixture:location:2", "另一洞穴", "V", {
      regionText: "实际区域B",
      floorRange: null,
      spawnContextText: "无进度裁剪",
      entryText: "进入条件未收录",
      entrySourceRefs: [],
      monsterIds: [],
      spawnIds: [],
    }),
  ];
  const operations = [
    common("fixture:operation", "完整操作", "SNS", {
      primaryView: "workshop",
      reforge: null,
      workshopKind: "weapon-modification",
      targetIds: [sword.id],
      targetKinds: ["melee"],
      inputs: [{ itemId: ore.id, quantity: 3, conditionText: "品质不限" }],
      inputGroups: [
        {
          id: "fixture:slot",
          name: "可选合金槽",
          optional: true,
          selectionRole: "material",
          unlockRequirement: null,
          effectStatus: null,
          text: "同次确认处理全部合法槽",
          choices: [
            {
              id: "fixture:alloy",
              name: "完整合金",
              unlockRequirement: null,
              effectStatus: null,
              itemId: ore.id,
              quantity: 5,
              conditionText: "填槽时",
              text: "替换本槽效果",
              effects: [speed],
              resultIds: ["fixture:result"],
            },
          ],
        },
      ],
      costs: [{ id: "money", amount: 200, unit: "g", text: "200金" }],
      results: [
        {
          id: "fixture:result",
          text: "完整结果",
          itemId: null,
          quantity: null,
          effects: [buff, speed],
          conditionText: "本次操作一次生效",
        },
      ],
      stageText: "第1阶段",
      retentionText: "保留原有附魔",
      facilities: [
        { id: "fixture:workbench", name: "工坊", conditionText: "" },
      ],
    }),
  ];
  const data = {
    profile: "modded",
    sources: [
      { id: "V", name: "原版" },
      { id: "SVE", name: "星露谷扩展" },
      { id: "SNS", name: "剑与魔法" },
      { id: "BF", name: "熊家族" },
    ],
    items: [sword, shirt, ore, shield],
    equipment: [
      equipment(sword, "melee", {
        stats: {
          minDamage: 80,
          maxDamage: 105,
          speed: 0,
          critChance: 0.02,
          critMultiplier: 3,
          knockback: 1,
          defense: null,
          immunity: null,
          armorValue: null,
        },
        modifiedBy: ["SVE"],
        vanilla: {
          name: sword.name,
          description: "原版定义",
          stats: {
            minDamage: 10,
            maxDamage: 20,
            speed: 0,
            critChance: 0.02,
            critMultiplier: 3,
            knockback: 1,
            defense: null,
            immunity: null,
            armorValue: null,
          },
          effects: [],
          specialAction: null,
          usageSummary: "",
          effectSummary: "",
          sourceRefs: ["fixture:vanilla"],
        },
      }),
      equipment(shirt, "clothing", { effects: [buff, speed] }),
      equipment(shield, "shields", { requires: ["SNS"] }),
    ],
    monsters,
    locations,
    spawns: [
      common("fixture:spawn", "测试出现", "SNS", {
        monsterIds: monsters.map((row) => row.id),
        locationIds: locations.map((row) => row.id),
        methodText: "事件生成规则",
        countText: "每次生成1只",
        probabilityText: "生成权重3",
        timingText: "第2层检查",
        choices: monsters.map((row) => ({
          monsterId: row.id,
          weight: 3,
          conditionText: "真实候选",
          stats: {},
        })),
        conditionText: "需事件但图鉴仍可查",
      }),
    ],
    drops: [
      common("fixture:drop", "材料掉落", "SNS", {
        monsterIds: [monsters[1].id],
        locationIds: [],
        rolls: [
          {
            itemId: ore.id,
            specialToken: null,
            quantity: null,
            minQuantity: 1,
            maxQuantity: 3,
            probability: 0.2,
            probabilityKind: "independent-roll",
            conditionText: "额外路径",
            text: "第一次判定",
          },
          {
            itemId: ore.id,
            specialToken: null,
            quantity: 1,
            minQuantity: null,
            maxQuantity: null,
            probability: 0.3,
            probabilityKind: "independent-roll",
            conditionText: "第二条真实路径",
            text: "第二次判定",
          },
        ],
        ruleText: "独立判定，保留重复物品",
      }),
    ],
    operations,
    skills: [
      common("fixture:skill", "完整独立技能", "SNS", {
        effects: [buff],
        unlockText: "事件解锁",
        levelingText: "实际经验来源",
        levels: [
          {
            level: 1,
            text: "等级1完整规则",
            conditionText: "",
            unlockRefs: [],
            sourceRefs: ["fixture:level"],
          },
        ],
        branches: [
          {
            id: "fixture:branch",
            name: "后期分支",
            level: 10,
            parentId: null,
            description: "战斗与非战斗效果",
            conditionText: "尚未达到也可查询",
            sourceRefs: ["fixture:branch"],
          },
        ],
      }),
    ],
    slayerRewards: [
      common("fixture:slayer", "讨伐测试", "V", {
        monsterIds: [monsters[0].id],
        count: 10,
        rewardItemId: sword.id,
        rewardText: "领取奖励",
        unlockText: "达到目标领取",
      }),
    ],
    coverage: { summary: "测试资料" },
  };
  data.spawns[0].probabilityFacts = spawnFacts(data.spawns[0].id);
  data.drops[0].player = dropPlayer(data.drops[0].id);
  for (const roll of data.drops[0].rolls) {
    roll.player = rollPlayer({
      conditionText: roll.conditionText,
      noteText: roll.text,
    });
  }
  return data;
}
module.exports = {
  catalogue,
  spawnFacts,
  dropPlayer,
  rollPlayer,
  skillExperienceDetails,
};
