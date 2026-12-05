/* Combat view metadata and semantic columns. Pure, shared by state and model. */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.CombatDefinitions = api;
  }
})(typeof window === "undefined" ? globalThis : window, () => {
  "use strict";
  const equipment = Object.freeze(
    [
      ["melee", "近战武器"],
      ["ranged", "远程武器"],
      ["shields", "盾牌"],
      ["armor", "护甲"],
      ["boots", "鞋子"],
      ["clothing", "衣物"],
      ["hats", "帽子"],
      ["rings", "戒指"],
      ["trinkets", "饰品"],
    ].map(([id, label]) => Object.freeze({ id, label })),
  );
  const targetKindLabels = Object.freeze({
    ...Object.fromEntries(
      equipment.map((category) => [category.id, category.label]),
    ),
    tools: "工具",
  });
  const forging = Object.freeze(
    [
      ["forge", "武器锻造与升级"],
      ["enchant", "附魔"],
      ["rings", "戒指组合"],
      ["reforge", "饰品重铸"],
      ["workshop", "专用工坊工艺"],
    ].map(([id, label]) => Object.freeze({ id, label })),
  );
  const roles = Object.freeze([
    { id: "equipment", label: "装备", categories: equipment },
    {
      id: "locations",
      label: "地点",
      categories: [{ id: "catalogue", label: "战斗地点" }],
    },
    { id: "forging", label: "锻造", categories: forging },
    {
      id: "monsters",
      label: "怪物",
      categories: [
        { id: "catalogue", label: "怪物图鉴" },
        { id: "slayer", label: "讨伐奖励" },
      ],
    },
    {
      id: "skills",
      label: "职业与技能",
      categories: [{ id: "catalogue", label: "独立技能" }],
    },
    { id: "info", label: "数据说明", categories: [] },
  ]);
  const tableIds = Object.freeze(
    roles.flatMap((role) =>
      role.categories.map((category) => role.id + ":" + category.id),
    ),
  );
  const statLabels = Object.freeze({
    minDamage: "最低基础伤害",
    maxDamage: "最高基础伤害",
    speed: "速度",
    critChance: "暴击率",
    critMultiplier: "暴击倍率",
    knockback: "击退",
    defense: "防御",
    immunity: "免疫",
    armorValue: "护甲容量",
    health: "生命值",
    damage: "基础伤害",
    experience: "经验",
    missChance: "未命中率",
    jitteriness: "行动随机性",
    MiningLevel: "采矿等级",
    LuckLevel: "幸运等级",
    Speed: "速度",
    MagneticRadius: "磁吸范围",
    FarmingLevel: "耕种等级",
    FishingLevel: "钓鱼等级",
    ForagingLevel: "采集等级",
    Attack: "攻击",
    Defense: "防御",
    MaxStamina: "体力上限",
  });
  const statUnits = Object.freeze({
    minDamage: "damage",
    maxDamage: "damage",
    speed: "number",
    critChance: "ratio",
    critMultiplier: "multiplier",
    knockback: "number",
    defense: "defense",
    immunity: "immunity",
    armorValue: "armor",
    health: "health",
    damage: "damage",
    experience: "xp",
    jitteriness: "ratio",
  });
  const equipmentStatLabel = (id) =>
    id === "speed" ? "攻击速度" : statLabels[id] || id;
  const effectStatLabels = Object.freeze({
    ...statLabels,
    speed: "攻击速度",
    Speed: "移动速度",
    CombatLevel: "战斗等级",
    AttackMultiplier: "伤害倍率加成",
    KnockbackMultiplier: "击退倍率加成",
    WeaponSpeedMultiplier: "武器速度倍率加成",
    CriticalChanceMultiplier: "暴击概率倍率加成",
    CriticalPowerMultiplier: "暴击威力倍率加成",
    WeaponPrecisionMultiplier: "武器精准倍率加成",
    ammoDamageMultiplier: "弹药伤害倍率",
    songLimitAddition: "歌曲上限",
    shockwaveChance: "冲击波概率",
  });
  const weaponTypes = Object.freeze(
    [
      { id: "3", label: "剑" },
      { id: "1", label: "匕首" },
      { id: "2", label: "锤／棍棒" },
    ].map(Object.freeze),
  );
  const weaponTypeId = (record) =>
    record.categoryId === "melee" && [0, 1, 2, 3].includes(record.weaponType)
      ? String(record.weaponType === 0 ? 3 : record.weaponType)
      : null;
  const slotLabels = Object.freeze({
    weapon: "武器",
    offhand: "副手",
    armor: "护甲",
    boots: "鞋子",
    shirt: "上衣",
    pants: "裤装",
    hat: "帽子",
    ring: "戒指",
    trinket: "饰品",
    "weapon-keychain": "武器钥饰",
    "held-or-tool-attachment": "持有物／工具附件",
  });
  function columns(tableId) {
    if (!tableIds.includes(tableId)) {
      throw new TypeError("Unknown combat table: " + tableId);
    }
    const [role, category] = tableId.split(":");
    const text = (id, label, width = 210) => ({
      id,
      label,
      kind: "text",
      unit: null,
      width,
    });
    const stat = (id) => ({
      id: "stat:" + id,
      label: role === "equipment" ? equipmentStatLabel(id) : statLabels[id],
      kind: "number",
      unit: statUnits[id],
      width: 120,
    });
    let values = [
      ...(role === "equipment"
        ? [
            {
              ...text("comparison", "对比", 52),
              fixed: true,
              fixedWidth: 52,
              sortable: false,
              getValue: () => null,
            },
          ]
        : []),
      text(
        "name",
        role === "forging" && category === "reforge" ? "饰品" : "名称",
        210,
      ),
    ];
    if (role === "equipment") {
      if (category === "melee") {
        values.push(
          stat("minDamage"),
          stat("maxDamage"),
          stat("speed"),
          stat("critChance"),
          stat("critMultiplier"),
          stat("knockback"),
          stat("defense"),
        );
      } else if (category === "shields") {
        values.push(
          stat("minDamage"),
          stat("maxDamage"),
          stat("defense"),
          { ...stat("armorValue"), label: "护甲容量" },
          stat("speed"),
          stat("knockback"),
          { ...stat("critChance"), defaultVisible: false },
          { ...stat("critMultiplier"), defaultVisible: false },
        );
      } else if (category === "boots") {
        values.push(stat("defense"), stat("immunity"));
      } else if (category === "armor") {
        values.push(stat("armorValue"));
      } else if (["clothing", "hats"].includes(category)) {
        values.push(text("slot", "部位", 100));
      } else if (category === "trinkets") {
        values.push(text("slot", "槽位／使用位置", 180));
      }
      if (category === "melee") {
        values.push(
          text("specialAction", "右键效果", 240),
          text("effects", "额外效果", 280),
        );
      } else if (category === "shields") {
        values.push(
          text("effects", "额外效果", 280),
          text("mechanism", "使用方式", 240),
        );
      } else {
        values.push(
          text("effects", category === "armor" ? "额外效果" : "完整效果", 360),
          {
            ...text("mechanism", "使用方式", 240),
            defaultVisible: ["ranged", "trinkets"].includes(category),
          },
        );
      }
      values.push(text("acquisition", "获取方式", 280));
    } else if (role === "locations") {
      values.push(
        {
          ...text("monster", "怪物", 200),
          getValue: (row) => row.monster?.name || row.monsterText || "",
        },
        text("areas", "区域与楼层", 220),
        text("drops", "掉落奖励", 300),
      );
    } else if (role === "forging" && category === "reforge") {
      values.push(
        text("reforgeStatus", "能否重铸", 180),
        text("reforgeChanges", "重铸变化", 320),
        { ...text("results", "可能结果", 320), fixedWidth: 320 },
        ...["inputs", "stage", "retention", "facilities"].map((id) => ({
          ...text(
            id,
            {
              inputs: "材料消耗",
              stage: "生成方式",
              retention: "保留与覆盖",
              facilities: "设施",
            }[id],
            240,
          ),
          defaultVisible: false,
        })),
      );
    } else if (role === "forging") {
      const hidden = (id, label, width) => ({
        ...text(id, label, width),
        defaultVisible: false,
      });
      if (category === "enchant") {
        values.push(
          text("effects", "效果", 420),
          text("targets", "适用对象", 220),
          text("method", "附魔方式", 210),
          text("conditions", "结果规则", 280),
          hidden("inputs", "材料消耗", 280),
          hidden("stage", "生成方式", 240),
          hidden("retention", "保留与覆盖", 280),
          hidden("facilities", "设施", 200),
        );
      } else {
        values.push(
          text("results", "结果与效果", 360),
          text("inputs", "材料消耗", 280),
          ...(category === "forge"
            ? [text("stage", "次数与上限", 260)]
            : [hidden("stage", "次数与上限", 260)]),
          text("retention", "保留与覆盖", 300),
          hidden("targets", "适用对象", 240),
          hidden("facilities", "设施", 200),
          hidden("conditions", "条件与限制", 300),
          ...(category === "workshop" ? [text("costs", "费用", 210)] : []),
        );
      }
    } else if (role === "monsters" && category === "slayer") {
      values.push(
        text("targets", "讨伐对象", 280),
        {
          id: "requiredCount",
          label: "所需击杀",
          kind: "number",
          unit: "count",
          width: 120,
        },
        text("results", "奖励", 330),
        text("conditions", "领取条件", 280),
      );
    } else if (role === "monsters") {
      values.push(
        text("locations", "刷新地点", 260),
        text("drops", "掉落奖励", 300),
        stat("health"),
        stat("damage"),
        stat("defense"),
        { ...stat("speed"), defaultVisible: false },
        { ...stat("experience"), defaultVisible: false },
        { ...text("mechanism", "机制与变体", 200), defaultVisible: false },
      );
    } else if (role === "skills") {
      values.push(
        text("levels", "等级与解锁", 220),
        text("branchFirst", "5级职业一", 260),
        text("branchFirstAdvanced", "10级职业一", 340),
        text("branchSecond", "5级职业二", 260),
        text("branchSecondAdvanced", "10级职业二", 340),
        text("leveling", "经验获取方式", 300),
        text("conditions", "解锁与适用条件", 280),
      );
    }
    values.push({
      ...text("source", "来源", 110),
      ...(role === "forging" ? { defaultVisible: false } : {}),
    });
    if (role === "monsters" && category === "catalogue") {
      values.push({
        ...text("spawnRules", "刷新规则", 280),
        getValue: (row) => row.spawnSummary,
      });
    }
    return values.map((column, index) =>
      Object.freeze({
        ...column,
        ...(role === "skills" &&
        [
          "branchFirst",
          "branchFirstAdvanced",
          "branchSecond",
          "branchSecondAdvanced",
        ].includes(column.id)
          ? { fixedWidth: column.width }
          : {}),
        label:
          role === "monsters" &&
          column.id.startsWith("stat:") &&
          column.id !== "stat:damage"
            ? "基础" + column.label
            : column.label,
        fixed: column.fixed === true || column.id === "name",
        defaultOrder: index,
        defaultVisible: column.defaultVisible !== false,
        getValue:
          column.getValue ||
          ((row) =>
            column.id.startsWith("stat:")
              ? (row.stats?.[column.id.slice(5)] ?? null)
              : (row[column.id] ?? null)),
      }),
    );
  }
  const tableId = (role, category) =>
    role === "info" ? null : role + ":" + category;
  function forgingTargetKinds(data, category) {
    return [
      ...new Set(
        data.operations
          .filter((operation) => operation.primaryView === category)
          .flatMap((operation) =>
            category === "enchant"
              ? operation.results.flatMap((result) => result.targetKinds)
              : operation.targetKinds,
          ),
      ),
    ];
  }
  function forgingSourceIds(data, category) {
    const operations = data.operations.filter(
      (operation) => operation.primaryView === category,
    );
    const items = new Map(data.items.map((item) => [item.id, item]));
    const ids = new Set(
      category === "reforge"
        ? operations.flatMap((operation) =>
            operation.reforge.targets.map(
              (target) => items.get(target.itemId).pack,
            ),
          )
        : operations.map((operation) => operation.pack),
    );
    return data.sources
      .filter((source) => ids.has(source.id))
      .map((source) => source.id);
  }
  function forgingEffectIds(data, category) {
    const operations = data.operations.filter(
      (operation) => operation.primaryView === category,
    );
    const equipmentByItem = new Map(
      data.equipment.map((equipment) => [equipment.itemId, equipment]),
    );
    if (category === "reforge") {
      return [
        ...new Set(
          operations.flatMap((operation) =>
            operation.reforge.targets.flatMap((target) => {
              const equipment = equipmentByItem.get(target.itemId);
              return [
                ...equipmentFilterIds(equipment),
                ...(equipment.vanilla
                  ? equipmentFilterIds({ ...equipment, ...equipment.vanilla })
                  : []),
              ];
            }),
          ),
        ),
      ];
    }
    return [
      ...new Set(
        operations.flatMap((operation) =>
          [
            ...operation.results.flatMap((result) => {
              const equipment = equipmentByItem.get(result.itemId);
              return [
                ...result.effects,
                ...(equipment?.effects || []),
                ...(equipment?.vanilla?.effects || []),
              ];
            }),
            ...(operation.inputGroups || []).flatMap((group) =>
              group.choices.flatMap((choice) => choice.effects),
            ),
          ].map((effect) => effect.stat || effect.id),
        ),
      ),
    ];
  }
  function forgingFilterPolicy(data, category) {
    return {
      sources:
        category !== "workshop" && forgingSourceIds(data, category).length > 1,
      effect:
        category !== "workshop" && forgingEffectIds(data, category).length > 1,
      targetKind:
        category !== "workshop" &&
        forgingTargetKinds(data, category).length > 1,
    };
  }
  const equipmentHasExtraAttributes = (record) =>
    (record.effects || []).some(
      (effect) =>
        effect.overview !== false &&
        (typeof effect.value !== "number" || effect.value !== 0),
    );
  const equipmentFilterIds = (record) => [
    ...new Set([
      ...(record.categoryId === "melee"
        ? []
        : Object.entries(record.stats || {})
            .filter(
              ([, value]) =>
                typeof value === "number" &&
                Number.isFinite(value) &&
                value !== 0,
            )
            .map(([id]) => "stat:" + id)),
      ...(["clothing", "hats"].includes(record.categoryId)
        ? [
            "attribute:" +
              (equipmentHasExtraAttributes(record) ? "present" : "none"),
          ]
        : []),
      ...(record.effects || [])
        .filter((effect) => effect.overview !== false)
        .map((effect) => effect.stat || effect.id),
    ]),
  ];
  return Object.freeze({
    equipment,
    targetKindLabels,
    forging,
    roles,
    tableIds,
    columns,
    tableId,
    forgingTargetKinds,
    forgingSourceIds,
    forgingEffectIds,
    forgingFilterPolicy,
    weaponTypes,
    weaponTypeId,
    statLabels,
    equipmentStatLabel,
    effectStatLabels,
    statUnits,
    slotLabels,
    equipmentFilterIds,
    equipmentHasExtraAttributes,
  });
});
