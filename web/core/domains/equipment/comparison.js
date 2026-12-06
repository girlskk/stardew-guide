/* 按字段标识、原始值和单位比较所选装备记录。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuideEquipmentComparison = api;
  }
})(globalThis, function () {
  function comparisonDifferences(records, fieldIds) {
    if (!Array.isArray(records) || !Array.isArray(fieldIds)) {
      throw new TypeError(
        "Equipment records and comparison field IDs required",
      );
    }
    if (records.length < 2) {
      return [];
    }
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
    const signature = (record, id) => {
      if (!record || typeof record !== "object" || Array.isArray(record)) {
        throw new TypeError("Equipment record required for comparison");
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
    return fieldIds.filter(
      (id) =>
        new Set(records.map((record) => encode(signature(record, id)))).size >
        1,
    );
  }
  return { comparisonDifferences };
});
