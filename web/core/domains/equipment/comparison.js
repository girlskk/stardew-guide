/* 按字段标识、原始值和单位比较所选装备记录。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuideEquipmentComparison = api;
  }
})(globalThis, function () {
  function comparisonDifferences(rows, columns) {
    if (!Array.isArray(rows) || !Array.isArray(columns)) {
      throw new TypeError(
        "Structured equipment rows and semantic columns required",
      );
    }
    if (rows.length < 2) {
      return [];
    }
    const excluded = new Set(["comparison", "name", "source", "acquisition"]);
    const canonical = (value) =>
      Array.isArray(value)
        ? value.map(canonical)
        : value && typeof value === "object"
          ? Object.fromEntries(
              Object.keys(value)
                .sort()
                .map((key) => [key, canonical(value[key])]),
            )
          : value;
    const encode = (value) => JSON.stringify(canonical(value));
    const ordered = (values) => values.map(encode).sort();
    const signature = (row, id) => {
      const record = row.record;
      if (!record || row.kind !== "item") {
        throw new TypeError("Equipment projection required for comparison");
      }
      if (id.startsWith("stat:")) {
        const key = id.slice(5);
        return [record.stats?.[key] ?? null, record.statsUnits?.[key] ?? null];
      }
      if (id === "slot") {
        return record.slot ?? null;
      }
      // 部分已采集的效果仅在源文本中提供概率或持续时间。
      // 展示层按该文本事实比较，保留原文，标识仍使用原生 ID。
      if (id === "effects") {
        return [
          ordered(
            (record.effects || [])
              .filter((effect) => effect.overview !== false)
              .map((effect) => [
                effect.stat || null,
                effect.value ?? null,
                effect.unit ?? null,
                effect.conditions ?? null,
                [...(effect.requires || [])].sort(),
                effect.conditionText || "",
                effect.stat ? null : effect.id,
                effect.text,
              ]),
          ),
          (record.variantRules || []).map((rule) => [
            rule.id,
            rule.text,
            rule.conditionText || "",
          ]),
        ];
      }
      if (id === "specialAction") {
        const action = record.specialAction;
        return action ? [action.id, action.cooldownSeconds, action.text] : null;
      }
      if (id === "mechanism") {
        return [
          record.slot ?? null,
          record.usageSummary || "",
          record.mechanismText || "",
          record.conditionText || "",
          record.ammoRules || null,
        ];
      }
      return null;
    };
    return columns
      .filter(
        (column) =>
          !excluded.has(column.id) &&
          new Set(rows.map((row) => encode(signature(row, column.id)))).size >
            1,
      )
      .map((column) => column.id);
  }
  return { comparisonDifferences };
});
