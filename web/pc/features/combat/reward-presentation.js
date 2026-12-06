/* 将已判定的奖励分支投影成玩家可读的条件和变体组。 */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.CombatRewardPresentation = api;
  }
})(globalThis, () => {
  "use strict";
  const displayParts = (values) => [
    ...new Set(
      values.filter((value) => typeof value === "string" && value.trim()),
    ),
  ];
  const displaySummary = (values, fallback) => {
    const unique = displayParts(values);
    return unique.length === 1
      ? unique[0]
      : unique.length
        ? "按情况变化（" + unique.length + "种）"
        : fallback;
  };
  const rewardLineNote = (line) =>
    line.mechanism.kind === "configured"
      ? "不同候选的数量不叠加。"
      : line.noteText;
  function rewardCasePresentation(drops, entry) {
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
    const signature = (value) => JSON.stringify(canonical(value));
    const probabilityFor = (line) =>
      line.mechanism.kind === "configured"
        ? "指定变体固定掉落"
        : line.probabilityText;
    const quantityTexts = displayParts(
      entry.displayRolls.map((line) => line.quantityText),
    );
    const probabilityTexts = displayParts(
      entry.displayRolls.map(probabilityFor),
    );
    const variants = new Map();
    for (const variant of entry.variants) {
      const lines = variant.displayRolls;
      const conditionParts = displayParts([
        variant.conditionText,
        ...lines.map((line) => line.conditionText),
      ]);
      const noteParts = displayParts([
        variant.noteText,
        ...lines.map((line) => line.noteText),
      ]);
      const rawRule = drops.get(variant.ruleId);
      const payload = {
        conditions: rawRule?.conditions ?? null,
        scopeRuleIds: [
          ...new Set(
            lines.flatMap((line) =>
              line.rawRolls.map((roll) => roll.player.scopeRuleId),
            ),
          ),
        ].sort(),
        locations: variant.locations.map((location) => location.id).sort(),
        monsters: [...new Set(lines.flatMap((line) => line.monsterIds))].sort(),
        conditionParts,
        noteParts,
        mechanisms: lines.map((line) => ({
          kind: line.mechanism.kind,
          quantity:
            line.mechanism.kind === "configured"
              ? line.mechanism.quantity
              : null,
          rolls: line.rawRolls.map((roll) => ({
            probability: roll.probability,
            probabilityKind: roll.probabilityKind,
            quantity: roll.quantity,
            minQuantity: roll.minQuantity,
            maxQuantity: roll.maxQuantity,
            conditions: roll.conditions ?? null,
            conditionText: roll.conditionText || "",
            locationScope: roll.player.locationScope,
            locationIds: roll.player.locationIds,
            mineLevelRange: roll.player.mineLevelRange,
            configuredQuantity: roll.player.configuredQuantity,
          })),
        })),
      };
      const key = signature(payload);
      if (!variants.has(key)) {
        variants.set(key, {
          variantIds: [],
          ruleIds: [],
          members: [],
          locations: variant.locations,
          conditionParts,
          noteParts,
          quantityTexts: displayParts(lines.map((line) => line.quantityText)),
          probabilityTexts: displayParts(lines.map(probabilityFor)),
        });
      }
      const group = variants.get(key);
      group.variantIds.push(variant.id);
      if (!group.ruleIds.includes(variant.ruleId)) {
        group.ruleIds.push(variant.ruleId);
      }
      group.members.push(variant);
    }
    const groups = [...variants.values()];
    const common = (key) =>
      groups.length
        ? groups[0][key].filter((part) =>
            groups.every((group) => group[key].includes(part)),
          )
        : [];
    const conditionParts = displayParts([
      entry.conditionText,
      ...entry.displayRolls.map((line) => line.conditionText),
      ...common("conditionParts"),
    ]);
    const noteParts = displayParts([
      entry.noteText,
      ...entry.displayRolls.map(rewardLineNote),
      ...common("noteParts"),
    ]);
    const variantGroups = groups.map((group) => ({
      ...group,
      id: JSON.stringify([
        "reward-display-variants",
        entry.id,
        [...group.variantIds].sort(),
      ]),
      quantityText: displaySummary(group.quantityTexts, "数量未收录"),
      probabilityText: displaySummary(group.probabilityTexts, "概率未收录"),
      conditionParts: group.conditionParts.filter(
        (part) => !conditionParts.includes(part),
      ),
      noteParts: group.noteParts.filter((part) => !noteParts.includes(part)),
    }));
    return {
      id: entry.id,
      caseIds: [entry.id],
      label: entry.playerLabel,
      scope: entry.scope,
      kind: entry.kind,
      quantityText: displaySummary(quantityTexts, "数量未收录"),
      probabilityText: displaySummary(probabilityTexts, "概率未收录"),
      quantityTexts,
      probabilityTexts,
      conditionParts,
      noteParts,
      variantGroups,
      cases: [entry],
    };
  }
  return Object.freeze({
    displayParts,
    displaySummary,
    rewardCasePresentation,
    rewardLineNote,
  });
});
