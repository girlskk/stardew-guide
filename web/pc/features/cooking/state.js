(function (root, factory) {
  "use strict";
  const C =
    typeof module === "object" && module.exports
      ? require("../../ui/semantic-columns.js")
      : root.GuideSemanticColumns;
  const Contract =
    typeof module === "object" && module.exports
      ? require("../../contracts/cooking.js")
      : root.GuideCookingContract;
  const api = factory(C, Contract);
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.CookingState = api;
  }
})(typeof window === "undefined" ? globalThis : window, (Columns, Contract) => {
  "use strict";
  const schemaVersion = 8;
  const durationMillisecondsPerHour = 42000;
  const tableIds = Object.freeze([
    "catalogue",
    "ingredients",
    "pairingCandidates",
  ]);
  const record = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  const one = (v, values, fallback) => (values.includes(v) ? v : fallback);
  const text = (v) => (typeof v === "string" ? v : "");
  const selection = (value, ids, fallback = []) =>
    Array.isArray(value)
      ? ids.filter((id) => value.includes(id))
      : [...fallback];
  const attributeOrder = [
    "LuckLevel",
    "Speed",
    "Attack",
    "Defense",
    "Immunity",
    "FarmingLevel",
    "FishingLevel",
    "MiningLevel",
    "ForagingLevel",
    "MaxStamina",
    "MagneticRadius",
    "AttackMultiplier",
    "WeaponSpeedMultiplier",
    "CriticalChanceMultiplier",
    "CriticalPowerMultiplier",
    "KnockbackMultiplier",
  ];
  const pairingPresets = Object.freeze(
    [
      ["fishing", "钓鱼", { FishingLevel: 5 }],
      ["combat", "战斗", { Attack: 5, Speed: 2 }],
      ["mining", "采矿", { LuckLevel: 5, Speed: 3 }],
      ["farming", "耕种", { FarmingLevel: 5, Speed: 2 }],
      ["foraging", "采集", { ForagingLevel: 2, Speed: 5 }],
    ].map(([id, label, attributeWeights]) =>
      Object.freeze({
        id,
        label,
        attributeWeights: Object.freeze(attributeWeights),
      }),
    ),
  );
  function pairingPresetChange(id) {
    const preset = pairingPresets.find((preset) => preset.id === id);
    if (!preset) {
      throw new Error("Unknown cooking pairing preset: " + id);
    }
    return {
      pairing: {
        attributeIds: Object.keys(preset.attributeWeights),
        attributeWeights: { ...preset.attributeWeights },
      },
      sorts: { pairingCandidates: ["weightedScore", -1] },
    };
  }
  const columnDefaults = {
    catalogue: {
      order: [
        "comparison",
        "name",
        "recipes",
        "kind",
        "effects",
        "price",
        "health",
        "regenHealth",
        "energy",
        "regenEnergy",
        "ordinaryDuration",
        "attr:LuckLevel",
        "attr:Speed",
        "attr:Attack",
        "attr:Defense",
        "attr:FarmingLevel",
        "attr:FishingLevel",
        "attr:MiningLevel",
        "attr:ForagingLevel",
        "attr:MaxStamina",
        "attr:MagneticRadius",
        "attr:Immunity",
        "attr:AttackMultiplier",
        "attr:WeaponSpeedMultiplier",
        "attr:CriticalChanceMultiplier",
        "attr:CriticalPowerMultiplier",
        "attr:KnockbackMultiplier",
        "source",
        "acquisition",
        "notes",
      ],
      hidden: [
        "regenHealth",
        "regenEnergy",
        "attr:Immunity",
        "attr:AttackMultiplier",
        "attr:WeaponSpeedMultiplier",
        "attr:CriticalChanceMultiplier",
        "attr:CriticalPowerMultiplier",
        "attr:KnockbackMultiplier",
      ],
    },
    ingredients: {
      order: [
        "name",
        "ingredients",
        "outputCount",
        "kind",
        "productionKindLabel",
        "source",
        "relation",
        "matchedIngredient",
        "notes",
      ],
      hidden: [],
    },
    pairingCandidates: {
      order: [
        "name",
        "weightedScore",
        "attr:LuckLevel",
        "attr:Speed",
        "attr:Attack",
        "attr:Defense",
        "attr:Immunity",
        "attr:FarmingLevel",
        "attr:FishingLevel",
        "attr:MiningLevel",
        "attr:ForagingLevel",
        "attr:MaxStamina",
        "attr:MagneticRadius",
        "attr:AttackMultiplier",
        "attr:WeaponSpeedMultiplier",
        "attr:CriticalChanceMultiplier",
        "attr:CriticalPowerMultiplier",
        "attr:KnockbackMultiplier",
        "regenHealth",
        "regenEnergy",
        "ordinaryDuration",
        "source",
        "notes",
      ],
      hidden: [],
    },
  };
  function orderedAttributes(data) {
    return [...data.attributes].sort((a, b) => {
      const x = attributeOrder.indexOf(a.id);
      const y = attributeOrder.indexOf(b.id);
      return (
        (x < 0 ? attributeOrder.length : x) -
        (y < 0 ? attributeOrder.length : y)
      );
    });
  }
  const targetAttributes = (data) => [
    ...orderedAttributes(data),
    ...Contract.targetAttributes(data).filter(
      (attribute) =>
        !data.attributes.some((value) => value.id === attribute.id),
    ),
  ];
  function columnDefinitions(data, tableId) {
    if (!tableIds.includes(tableId)) {
      throw new Error("Unknown cooking semantic table: " + tableId);
    }
    const attributes = orderedAttributes(data).map((attribute) => [
      "attr:" + attribute.id,
      attribute.label,
      "number",
      attribute.unit,
      110,
    ]);
    const name = ["name", "名称", "text", null, 220];
    const source = ["source", "来源", "text", null, 110];
    const kind = ["kind", "类型", "text", null, 90];
    const notes = ["notes", "备注", "text", null, 330];
    let rows;
    if (tableId === "ingredients") {
      rows = [
        name,
        ["ingredients", "原料", "text", null, 400],
        ["outputCount", "每次产出", "number", "item/craft", 110],
        kind,
        ["productionKindLabel", "获取方式", "text", null, 130],
        source,
        ["relation", "原料用法", "text", null, 190],
        ["matchedIngredient", "配方中使用的原料", "text", null, 300],
        notes,
      ];
    } else if (tableId === "pairingCandidates") {
      rows = [
        ["name", "名称（食物+饮品）", "text", null, 220],
        ["weightedScore", "加权得分", "number", "score", 120],
        ...attributes,
        ["regenHealth", data.labels.healthRegen, "number", "health/s", 140],
        ["regenEnergy", data.labels.energyRegen, "number", "energy/s", 140],
        ["ordinaryDuration", "持续时间", "number", "ms", 130],
        source,
        notes,
      ];
    } else {
      rows = [
        name,
        ["recipes", "配方", "text", null, 260],
        kind,
        ["effects", "效果", "text", null, 180],
        ["price", "售价", "number", "g/item", 100],
        ["health", "恢复生命", "number", "health", 110],
        ["energy", "恢复体力", "number", "energy", 110],
        ["ordinaryDuration", "持续时间", "number", "ms", 125],
        ...attributes,
        ["regenHealth", data.labels.healthRegen, "number", "health/s", 140],
        ["regenEnergy", data.labels.energyRegen, "number", "energy/s", 140],
        source,
        ["acquisition", "成品获取", "text", null, 280],
        notes,
      ];
    }
    if (tableId === "catalogue") {
      rows.unshift(["comparison", "对比", "text", null, 52]);
    }
    return Columns.applyDefaults(
      rows.map(([id, label, kind, unit, width], defaultOrder) => ({
        id,
        label,
        kind,
        unit,
        width,
        defaultOrder,
        fixed: ["comparison", "name"].includes(id),
        ...(id === "comparison" ? { sortable: false, fixedWidth: 52 } : {}),
        getValue: (row) =>
          id.startsWith("attr:")
            ? (row.attributes?.[id.slice(5)] ?? null)
            : id === "source"
              ? row.sourceLabel
              : id === "kind"
                ? row.kindLabel
                : id === "effects"
                  ? row.effectSummary
                  : id === "regenHealth"
                    ? row.regen?.healthPerSecond
                    : id === "regenEnergy"
                      ? row.regen?.energyPerSecond
                      : row[id],
        format: (value, row) =>
          ["energy", "health"].includes(id) &&
          (row?.actions || []).some(
            (action) =>
              action.kind === "restore-full" && action.resource === id,
          )
            ? "恢复至上限"
            : value == null
              ? "—"
              : typeof value === "number"
                ? Columns.formatNumber(value, unit)
                : String(value),
      })),
      columnDefaults[tableId],
    );
  }
  function normalize(data, value) {
    const input =
      record(value) && value.schemaVersion === schemaVersion ? value : {};
    const f = record(input.filters) ? input.filters : {};
    const r = record(input.recipe) ? input.recipe : {};
    const p = record(input.pairing) ? input.pairing : {};
    const sources = data.sources.map((row) => row.id);
    const kinds = data.kinds.map((row) => row.id);
    const attributes = Contract.targetAttributes(data).map((row) => row.id);
    const itemIds = data.items.map((row) => row.id);
    const variants = data.items.flatMap((item) =>
      item.variants.map((variant) => variant.id),
    );
    const ingredientIds = Contract.ingredientIds(data);
    const filters = {
      sources: selection(f.sources, sources, sources),
      kinds: selection(f.kinds, kinds, kinds),
      buffMode: one(f.buffMode, ["all", "any", "none"], "all"),
      attributeIds: selection(f.attributeIds, attributes, attributes),
      search: text(f.search),
    };
    const attributeIds = selection(p.attributeIds, attributes);
    const weights = record(p.attributeWeights) ? p.attributeWeights : {};
    const attributeWeights = Object.fromEntries(
      attributeIds.map((id) => [
        id,
        Object.hasOwn(weights, id) &&
        Number.isSafeInteger(weights[id]) &&
        weights[id] >= 1
          ? weights[id]
          : 1,
      ]),
    );
    const minimumDurationHours =
      Number.isFinite(p.minimumDurationHours) &&
      p.minimumDurationHours >= 0 &&
      p.minimumDurationHours <=
        Number.MAX_SAFE_INTEGER / durationMillisecondsPerHour
        ? p.minimumDurationHours
        : 0;
    const pairing = {
      attributeIds,
      attributeWeights,
      minimumDurationHours,
      excludedItemIds: selection(p.excludedItemIds, itemIds),
      excludedVariantIds: selection(p.excludedVariantIds, variants),
    };
    const sorts = {};
    const columns = {};
    const visibleColumns = {};
    for (const tableId of tableIds) {
      const definitions = columnDefinitions(data, tableId);
      const ids = definitions.map((column) => column.id);
      const sort = input.sorts?.[tableId];
      sorts[tableId] =
        Array.isArray(sort) &&
        ids.includes(sort[0]) &&
        sort[0] !== "comparison" &&
        [1, -1].includes(sort[1])
          ? [...sort]
          : tableId === "pairingCandidates"
            ? ["weightedScore", -1]
            : ["name", 1];
      columns[tableId] = Columns.normalizeOrder(
        definitions,
        input.columns?.[tableId],
      );
      visibleColumns[tableId] = Array.isArray(input.visibleColumns?.[tableId])
        ? ids.filter(
            (id) =>
              ["comparison", "name"].includes(id) ||
              input.visibleColumns[tableId].includes(id),
          )
        : Columns.defaultVisible(definitions);
    }
    return {
      schemaVersion,
      filters,
      sorts,
      columns,
      visibleColumns,
      recipe: { ingredientId: one(r.ingredientId, ingredientIds, "") },
      pairing,
    };
  }
  const defaults = (data) => normalize(data, null);
  function patch(data, current, change = {}) {
    const previous = normalize(data, current);
    return normalize(data, {
      ...previous,
      ...change,
      filters: {
        ...previous.filters,
        ...(record(change.filters) ? change.filters : {}),
      },
      recipe: {
        ...previous.recipe,
        ...(record(change.recipe) ? change.recipe : {}),
      },
      pairing: {
        ...previous.pairing,
        ...(record(change.pairing) ? change.pairing : {}),
      },
      sorts: {
        ...previous.sorts,
        ...(record(change.sorts) ? change.sorts : {}),
      },
      columns: {
        ...previous.columns,
        ...(record(change.columns) ? change.columns : {}),
      },
      visibleColumns: {
        ...previous.visibleColumns,
        ...(record(change.visibleColumns) ? change.visibleColumns : {}),
      },
    });
  }
  function resetGroup(data, current, view, group) {
    const initial = defaults(data);
    if (group === "planning" && view === "pairing") {
      return patch(data, current, {
        pairing: {
          attributeIds: initial.pairing.attributeIds,
          attributeWeights: initial.pairing.attributeWeights,
        },
      });
    }
    if (
      group !== "filters" ||
      !["catalogue", "ingredients", "pairing"].includes(view)
    ) {
      throw new Error("Unknown cooking control group");
    }
    if (view === "pairing") {
      return patch(data, current, {
        filters: {
          sources: initial.filters.sources,
          kinds: initial.filters.kinds,
        },
        pairing: {
          minimumDurationHours: initial.pairing.minimumDurationHours,
          excludedItemIds: initial.pairing.excludedItemIds,
          excludedVariantIds: initial.pairing.excludedVariantIds,
        },
      });
    }
    return patch(data, current, {
      filters: initial.filters,
      ...(view === "ingredients" ? { recipe: initial.recipe } : {}),
    });
  }
  const setColumns = (data, current, tableId, order) =>
    patch(data, current, { columns: { [tableId]: order } });
  return Object.freeze({
    schemaVersion,
    durationMillisecondsPerHour,
    tableIds,
    columnDefinitions,
    orderedAttributes,
    targetAttributes,
    pairingPresets,
    pairingPresetChange,
    normalize,
    defaults,
    patch,
    resetGroup,
    setColumns,
  });
});
