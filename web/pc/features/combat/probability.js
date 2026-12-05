/* Combat probability rules. Explicit numeric facts only; no I/O or display parsing. */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.CombatProbability = api;
  }
})(typeof window === "undefined" ? globalThis : window, () => {
  "use strict";
  const object = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const identity = (value) =>
    typeof value === "string" && value.trim() === value && value.length > 0;
  function finite(value, label) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new TypeError("Finite combat number required: " + label);
    }
    return value;
  }
  function chance(value, label) {
    finite(value, label);
    if (value < 0 || value > 1) {
      throw new RangeError("Combat probability outside 0..1: " + label);
    }
    return value;
  }
  function profileProbability(profile) {
    if (profile.ruleKind === "volcano-container-sentry") {
      const primary = chance(profile.primaryChance, "primaryChance");
      const loot = chance(profile.lootChance, "lootChance");
      const fallback = chance(profile.fallbackLootChance, "fallbackLootChance");
      if (
        !Number.isInteger(profile.outcomeCount) ||
        profile.outcomeCount <= 0
      ) {
        throw new RangeError("Positive native outcomeCount required");
      }
      return (
        (primary * loot) / profile.outcomeCount + (1 - primary) * (1 - fallback)
      );
    }
    if (profile.ruleKind !== undefined) {
      throw new TypeError(
        "Unknown native combat probability rule: " + profile.ruleKind,
      );
    }
    if (!Array.isArray(profile.factors) || !profile.factors.length) {
      throw new TypeError("Explicit probability factors required");
    }
    return profile.factors.reduce(
      (value, factor) => value * chance(factor, "profile factor"),
      1,
    );
  }
  function validateSpawnFacts(facts) {
    if (
      !object(facts) ||
      !["weighted-pool", "chance-profiles", "not-fixed"].includes(facts.kind) ||
      !identity(facts.scopeId) ||
      typeof facts.noteText !== "string" ||
      !Array.isArray(facts.sourceRefs) ||
      !facts.sourceRefs.length ||
      facts.sourceRefs.some((ref) => !identity(ref))
    ) {
      throw new TypeError("Explicit current spawn probability facts required");
    }
    if (facts.kind === "weighted-pool") {
      if (!Array.isArray(facts.pool) || !facts.pool.length) {
        throw new TypeError("Complete native weighted pool required");
      }
      for (const entry of facts.pool) {
        if (!object(entry) || !identity(entry.monsterId)) {
          throw new TypeError("Native weighted monster identity required");
        }
        if (finite(entry.weight, "candidate weight") < 0) {
          throw new RangeError("Negative combat candidate weight");
        }
      }
      const total = facts.pool.reduce(
        (value, entry) => value + entry.weight,
        0,
      );
      if (!Number.isFinite(total) || total <= 0) {
        throw new RangeError(
          "Positive finite native pool denominator required",
        );
      }
    }
    if (facts.kind === "chance-profiles") {
      if (!Array.isArray(facts.profiles) || !facts.profiles.length) {
        throw new TypeError("Explicit spawn chance profiles required");
      }
      for (const profile of facts.profiles) {
        if (
          !object(profile) ||
          !identity(profile.scopeId) ||
          typeof profile.noteText !== "string" ||
          !Array.isArray(profile.monsterIds) ||
          !profile.monsterIds.length ||
          profile.monsterIds.some((id) => !identity(id))
        ) {
          throw new TypeError("Native conditional chance profile required");
        }
        chance(profileProbability(profile), "native profile result");
      }
    }
    return facts;
  }
  function spawn(facts, monsterId) {
    validateSpawnFacts(facts);
    if (!identity(monsterId)) {
      throw new TypeError("Native monster identity required");
    }
    const common = {
      kind: facts.kind,
      scopeId: facts.scopeId,
      noteText: facts.noteText,
      sourceRefs: [...facts.sourceRefs],
    };
    if (facts.kind === "weighted-pool") {
      const totalWeight = facts.pool.reduce(
        (sum, entry) => sum + entry.weight,
        0,
      );
      const monsterWeight = facts.pool
        .filter((entry) => entry.monsterId === monsterId)
        .reduce((sum, entry) => sum + entry.weight, 0);
      return {
        ...common,
        probability: monsterWeight / totalWeight,
        totalWeight,
        monsterWeight,
        profiles: [],
      };
    }
    if (facts.kind === "chance-profiles") {
      return {
        ...common,
        probability: null,
        profiles: facts.profiles
          .filter((profile) => profile.monsterIds.includes(monsterId))
          .map((profile) => ({
            scopeId: profile.scopeId,
            probability: profileProbability(profile),
            noteText: profile.noteText,
          })),
      };
    }
    return { ...common, probability: null, profiles: [] };
  }
  function quantityBounds(roll) {
    const valid = (value) => Number.isInteger(value) && value >= 0;
    if (roll.quantity !== null && roll.quantity !== undefined) {
      if (!valid(roll.quantity)) {
        throw new RangeError("Nonnegative integer combat quantity required");
      }
      return { min: roll.quantity, max: roll.quantity };
    }
    if (
      (roll.minQuantity !== null &&
        roll.minQuantity !== undefined &&
        !valid(roll.minQuantity)) ||
      (roll.maxQuantity !== null &&
        roll.maxQuantity !== undefined &&
        !valid(roll.maxQuantity))
    ) {
      throw new RangeError(
        "Nonnegative integer combat quantity bounds required",
      );
    }
    const min = roll.minQuantity ?? null;
    const max = roll.maxQuantity ?? null;
    if (min !== null && max !== null && min > max) {
      throw new RangeError("Combat quantity bounds reversed");
    }
    return { min, max };
  }
  function independentRewards(rolls) {
    if (!Array.isArray(rolls)) {
      throw new TypeError("Explicit combat rolls required");
    }
    const groups = new Map();
    for (const roll of rolls) {
      const groupId = roll.player?.independenceGroupId;
      if (groupId === null) {
        continue;
      }
      if (
        !identity(groupId) ||
        !identity(roll.itemId) ||
        roll.probabilityKind !== "independent-roll"
      ) {
        throw new TypeError(
          "Proven same-scope independent item rolls required",
        );
      }
      const probability = chance(roll.probability, "independent item roll");
      const bounds = quantityBounds(roll);
      const key = JSON.stringify([groupId, roll.itemId]);
      if (!groups.has(key)) {
        groups.set(key, {
          groupId,
          itemId: roll.itemId,
          rollCount: 0,
          none: 1,
          maxQuantity: 0,
          positiveQuantitiesKnown: true,
        });
      }
      const group = groups.get(key);
      group.rollCount++;
      if (bounds.min === null || bounds.min < 1) {
        group.positiveQuantitiesKnown = false;
      }
      group.none *= 1 - probability;
      if (probability > 0) {
        group.maxQuantity =
          bounds.max === null || group.maxQuantity === null
            ? null
            : group.maxQuantity + bounds.max;
      }
    }
    return [...groups.values()].map((group) => ({
      groupId: group.groupId,
      itemId: group.itemId,
      rollCount: group.rollCount,
      probabilityAtLeastOne: group.positiveQuantitiesKnown
        ? 1 - group.none
        : null,
      maxQuantity: group.maxQuantity,
    }));
  }
  return Object.freeze({ validateSpawnFacts, spawn, independentRewards });
});
