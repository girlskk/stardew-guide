/* Ordered consumption and complete candidate calculation, shared by both clients. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.GuideMealPlanning = factory();
  }
})(globalThis, function () {
  "use strict";
  function create({
    index,
    variant,
    targetAttributes,
    targetValue,
    sortRows,
    jointDuration,
  }) {
    const copy = (value) => JSON.parse(JSON.stringify(value));
    const emptyRegen = () => ({ healthPerSecond: 0, energyPerSecond: 0 });
    const record = (value) =>
      value !== null && typeof value === "object" && !Array.isArray(value);
    function variantName(data, item, facts) {
      return (
        (facts.name || item.name) +
        (facts.qualityId === "0"
          ? ""
          : "（" + data.labels.qualities[facts.qualityId] + "）")
      );
    }
    function primaryDuration(buffs) {
      const ordinary = buffs.filter((buff) => buff.kind === "ordinary");
      if (!ordinary.length) {
        return {
          ordinaryDuration: null,
          durationStatus: "none",
          ordinaryDurations: [],
        };
      }
      const values = ordinary.map((buff) => ({
        buffId: buff.id,
        sourceItemId: buff.sourceItemId,
        sourceName: buff.sourceName,
        duration: { ...buff.duration },
      }));
      const signatures = new Set(
        ordinary.map(
          (buff) => buff.duration.kind + ":" + buff.duration.milliseconds,
        ),
      );
      return {
        ordinaryDuration:
          signatures.size === 1 && ordinary[0].duration.kind === "timed"
            ? ordinary[0].duration.milliseconds
            : null,
        durationStatus:
          signatures.size > 1 ? "multiple" : ordinary[0].duration.kind,
        ordinaryDurations: values,
      };
    }
    function scenarioEffects(
      activeBuffs,
      scenario = { location: "other", dangerous: false },
    ) {
      const has = (id) => activeBuffs.some((buff) => buff.id === id);
      const garlic = has("23");
      const musk = has("24");
      const garlicLabel = activeBuffs.find((buff) => buff.id === "23")?.label;
      const muskLabel = activeBuffs.find((buff) => buff.id === "24")?.label;
      const location = scenario.location || "other";
      const dangerous = scenario.dangerous === true;
      if (!garlic && !musk) {
        return [];
      }
      let spawnMultiplier = null;
      let ruleId = "monster-spawn-not-applicable";
      let label = "所选场景不应用矿井怪物生成概率规则。";
      if (location === "mine") {
        const garlicApplies = garlic && !dangerous;
        spawnMultiplier = garlicApplies ? (musk ? 1 : 0) : musk ? 2 : 1;
        ruleId = "mine-monster-spawn";
        label = garlicApplies
          ? musk
            ? "普通矿井中两种状态同时存在，此生成概率分支保持基础值。"
            : "普通矿井中“" + garlicLabel + "”将此怪物生成概率分支设为零。"
          : musk
            ? "此矿井怪物生成概率分支按“" + muskLabel + "”翻倍。"
            : "危险矿井中此分支不应用“" + garlicLabel + "”。";
      } else if (location === "skull-cavern" || location === "volcano") {
        spawnMultiplier = musk ? 2 : 1;
        ruleId = location + "-monster-spawn";
        label = musk
          ? "此场景的怪物生成概率分支按“" + muskLabel + "”翻倍。"
          : "此场景的怪物生成概率分支不应用“" + garlicLabel + "”。";
      }
      return [
        {
          id: ruleId,
          spawnMultiplier,
          label,
          scope: "适用于新层的怪物生成概率；其他遭遇、袭击或场景规则另计。",
          buffIds: ["23", "24"].filter(has),
        },
      ];
    }
    function evaluateSequence(
      data,
      steps = [],
      scenario = { location: "other", dangerous: false },
    ) {
      index(data);
      if (!Array.isArray(steps)) {
        throw new TypeError("Cooking sequence requires explicit ordered steps");
      }
      const active = new Map();
      const results = [];
      const actions = [];
      const nominalRecovery = {
        energy: 0,
        health: 0,
        energyFull: false,
        healthFull: false,
        energyUnknown: false,
        healthUnknown: false,
      };
      for (const [stepIndex, step] of steps.entries()) {
        if (!record(step)) {
          throw new TypeError("Invalid cooking step");
        }
        const selected = variant(data, step.itemId, step.variantId);
        const item = selected.item;
        const value = selected.variant;
        const stepId =
          "consumption:" + stepIndex + ":" + item.id + ":" + value.id;
        const changes = [];
        for (const resource of ["energy", "health"]) {
          const full = value.actions.some(
            (action) =>
              action.kind === "restore-full" && action.resource === resource,
          );
          if (full) {
            nominalRecovery[resource + "Full"] = true;
          }
          if (value[resource] === null) {
            if (!full) {
              nominalRecovery[resource + "Unknown"] = true;
            }
          } else {
            nominalRecovery[resource] += value[resource];
          }
        }
        const apply = (buff) => {
          if (buff.duration.kind === "none") {
            return;
          }
          const previous = active.get(buff.id);
          const next = {
            ...copy(buff),
            sourceItemId: item.id,
            sourceVariantId: value.id,
            sourceName: variantName(data, item, value),
            stepId,
          };
          active.delete(buff.id);
          active.set(buff.id, next);
          changes.push({
            kind: previous
              ? previous.sourceItemId === item.id &&
                previous.sourceVariantId === value.id
                ? "refreshed"
                : "replaced"
              : "added",
            buffId: buff.id,
            label: buff.label,
            previous: previous ? copy(previous) : null,
            current: copy(next),
          });
        };
        // Ginger removal is a consumer action, separate from whether a new ordinary buff exists.
        for (const action of value.actions.filter(
          (action) => action.kind === "remove-buff",
        )) {
          const previous = active.get(action.buffId);
          if (previous) {
            active.delete(action.buffId);
            changes.push({
              kind: "removed",
              buffId: action.buffId,
              label: previous.label,
              previous: copy(previous),
              current: null,
            });
          }
        }
        for (const buff of value.buffs) {
          apply(buff);
        }
        // An apply-buff action's explicit buff is already in this variant's ordered buff facts.
        for (const action of value.actions) {
          actions.push({
            ...copy(action),
            stepId,
            sourceItemId: item.id,
            sourceName: variantName(data, item, value),
          });
        }
        const changed = new Set(changes.map((change) => change.buffId));
        const retained = [...active.values()]
          .filter((buff) => !changed.has(buff.id))
          .map(copy);
        results.push({
          id: stepId,
          itemId: item.id,
          variantId: value.id,
          name: variantName(data, item, value),
          changes,
          retained,
          activeBuffs: [...active.values()].map(copy),
          actions: actions.filter((action) => action.stepId === stepId),
        });
      }
      const activeBuffs = [...active.values()];
      const attributes = Object.fromEntries(
        data.attributes.map((attribute) => [attribute.id, 0]),
      );
      const regen = emptyRegen();
      for (const buff of activeBuffs) {
        for (const [key, value] of Object.entries(buff.attributes)) {
          attributes[key] += value;
        }
        regen.healthPerSecond += buff.regen.healthPerSecond;
        regen.energyPerSecond += buff.regen.energyPerSecond;
      }
      for (const resource of ["energy", "health"]) {
        if (nominalRecovery[resource + "Unknown"]) {
          nominalRecovery[resource] = null;
        }
      }
      const specialEffects = activeBuffs.filter(
        (buff) => buff.kind === "special",
      );
      return {
        steps: results,
        activeBuffs: activeBuffs.map(copy),
        attributes,
        regen,
        nominalRecovery,
        ...primaryDuration(activeBuffs),
        specialEffects: specialEffects.map(copy),
        actions,
        scenarioEffects: scenarioEffects(activeBuffs, scenario),
      };
    }
    function effectTime(duration) {
      if (duration.kind === "day") {
        return "当天";
      }
      if (duration.kind === "unknown") {
        return "持续时间待补充";
      }
      if (duration.kind === "none") {
        return "无持续效果";
      }
      const seconds = Math.floor(duration.milliseconds / 1000);
      return (
        Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0")
      );
    }
    function resultNotes(result) {
      const notes = result.specialEffects.map(
        (buff) => buff.label + "（" + effectTime(buff.duration) + "）",
      );
      if (result.durationStatus === "multiple") {
        for (const group of result.ordinaryDurations) {
          notes.push(
            (group.sourceName || group.buffId) +
              "：" +
              effectTime(group.duration),
          );
        }
      }
      for (const action of result.actions) {
        if (action.label) {
          notes.push(action.label);
        }
      }
      return notes.join("；");
    }
    function findCombinations(data, options = {}) {
      index(data);
      const ids = options.attributeIds;
      const known = new Set(
        targetAttributes(data).map((attribute) => attribute.id),
      );
      if (
        !Array.isArray(ids) ||
        !ids.length ||
        new Set(ids).size !== ids.length ||
        ids.some((id) => !known.has(id))
      ) {
        throw new TypeError("Cooking combinations require selected attributes");
      }
      const supplied = options.attributeWeights;
      if (
        supplied !== undefined &&
        (!record(supplied) ||
          Object.keys(supplied).some(
            (id) =>
              !ids.includes(id) ||
              !Number.isSafeInteger(supplied[id]) ||
              supplied[id] < 1,
          ))
      ) {
        throw new TypeError(
          "Cooking attribute weights require selected target IDs and positive safe integers",
        );
      }
      const weights = Object.fromEntries(
        ids.map((id) => [
          id,
          supplied && Object.hasOwn(supplied, id) ? supplied[id] : 1,
        ]),
      );
      const minimumDurationHours =
        options.minimumDurationHours === undefined
          ? 0
          : options.minimumDurationHours;
      if (
        !Number.isFinite(minimumDurationHours) ||
        minimumDurationHours < 0 ||
        minimumDurationHours > Number.MAX_SAFE_INTEGER / 42000
      ) {
        throw new TypeError(
          "Cooking minimum duration requires finite nonnegative game hours within the supported range",
        );
      }
      const minimumDuration = minimumDurationHours * 42000;
      const excludedItems = new Set(options.excludedItemIds || []);
      const excludedVariants = new Set(options.excludedVariantIds || []);
      const filters = options.filters || {};
      const groups = new Map();
      for (const item of data.items) {
        if (
          excludedItems.has(item.id) ||
          (filters.sources && !filters.sources.includes(item.contentPack)) ||
          (filters.kinds && !filters.kinds.includes(item.kindId))
        ) {
          continue;
        }
        for (const facts of item.variants) {
          if (excludedVariants.has(facts.id)) {
            continue;
          }
          const search = [item.searchText, item.name, facts.name, facts.label]
            .filter(Boolean)
            .join(" ")
            .toLocaleLowerCase();
          if (
            !search.includes((filters.search || "").trim().toLocaleLowerCase())
          ) {
            continue;
          }
          const result = evaluateSequence(data, [
            { itemId: item.id, variantId: facts.id },
          ]);
          if (
            !result.activeBuffs.some((buff) =>
              ids.some((id) => targetValue(buff, id) > 0),
            )
          ) {
            continue;
          }
          const buffIds = result.activeBuffs.map((buff) => buff.id).sort();
          const groupKey = JSON.stringify(buffIds);
          const signature = JSON.stringify([
            result.activeBuffs.map((buff) => [
              buff.id,
              ids.map((id) => targetValue(buff, id)),
            ]),
            facts.actions
              .filter((action) => action.kind === "remove-buff")
              .map((action) => action.buffId),
          ]);
          if (!groups.has(groupKey)) {
            groups.set(groupKey, { buffIds, buckets: new Map() });
          }
          const group = groups.get(groupKey);
          if (!group.buckets.has(signature)) {
            group.buckets.set(signature, {
              signature,
              buffIds,
              result,
              parts: [],
            });
          }
          const sourceStep = { itemId: item.id, variantId: facts.id };
          group.buckets.get(signature).parts.push({
            item,
            facts,
            result,
            sourceStep,
            stepKey: JSON.stringify(sourceStep),
            name: result.steps[0].name,
          });
        }
      }
      const ordered = [...groups]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, group]) => group);
      const components = [];
      const remaining = new Set(ordered.map((_, index) => index));
      while (remaining.size) {
        const component = [remaining.values().next().value];
        remaining.delete(component[0]);
        for (let n = 0; n < component.length; n++) {
          for (const candidate of [...remaining]) {
            if (
              ordered[component[n]].buffIds.some((id) =>
                ordered[candidate].buffIds.includes(id),
              )
            ) {
              component.push(candidate);
              remaining.delete(candidate);
            }
          }
        }
        components.push(component);
      }
      const permutations = (values) =>
        values.length < 2
          ? [values]
          : values.flatMap((value, index) =>
              permutations(
                values.filter((_, position) => position !== index),
              ).map((rest) => [value, ...rest]),
            );
      let orders = [[]];
      for (const component of components) {
        orders = orders.flatMap((prefix) =>
          permutations(component).map((order) => [...prefix, ...order]),
        );
      }
      const matches = [];
      const chosen = [];
      function collect() {
        const seenOrders = new Set();
        const seenStates = new Set();
        for (const order of orders) {
          const buckets = order.map((index) => chosen[index]).filter(Boolean);
          if (!buckets.length) {
            continue;
          }
          const key = JSON.stringify(buckets.map((bucket) => bucket.signature));
          if (seenOrders.has(key)) {
            continue;
          }
          seenOrders.add(key);
          const active = new Map();
          for (const [position, bucket] of buckets.entries()) {
            for (const action of bucket.result.actions) {
              if (action.kind === "remove-buff") {
                active.delete(action.buffId);
              }
            }
            for (const buff of bucket.result.activeBuffs) {
              active.delete(buff.id);
              active.set(buff.id, { buff, position });
            }
          }
          const attributes = Object.fromEntries(ids.map((id) => [id, 0]));
          const contributions = buckets.map(() =>
            Object.fromEntries(ids.map((id) => [id, 0])),
          );
          for (const { buff, position } of active.values()) {
            for (const id of ids) {
              const amount = targetValue(buff, id);
              attributes[id] += amount;
              contributions[position][id] += amount;
            }
          }
          if (
            contributions.some((values) => !ids.some((id) => values[id] > 0)) ||
            !ids.every((id) => attributes[id] > 0)
          ) {
            continue;
          }
          // Independent Buff IDs commute. Overlapping orders are equivalent only when
          // every final Buff keeps the same contributing source bucket.
          const stateKey = JSON.stringify([
            buckets.map((bucket) => bucket.signature).sort(),
            [...active]
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([id, value]) => [id, buckets[value.position].signature]),
          ]);
          if (seenStates.has(stateKey)) {
            continue;
          }
          seenStates.add(stateKey);
          matches.push({ buckets });
        }
      }
      function enumerate(position) {
        if (position === ordered.length) {
          collect();
          return;
        }
        for (const bucket of [null, ...ordered[position].buckets.values()]) {
          chosen[position] = bucket;
          enumerate(position + 1);
        }
      }
      enumerate(0);
      const rows = [];
      const seen = new Set();
      const i = index(data);
      const zeroAttributes = Object.fromEntries(
        data.attributes.map((attribute) => [attribute.id, 0]),
      );
      for (const entry of matches) {
        const parts = [];
        function expand(position) {
          if (position < entry.buckets.length) {
            for (const part of entry.buckets[position].parts) {
              parts.push(part);
              expand(position + 1);
              parts.pop();
            }
            return;
          }
          const identity =
            "pair:[" + parts.map((part) => part.stepKey).join(",") + "]";
          if (seen.has(identity)) {
            return;
          }
          seen.add(identity);
          // Full ordered evaluation remains available for source details.
          const active = new Map();
          for (const part of parts) {
            for (const action of part.result.actions) {
              if (action.kind === "remove-buff") {
                active.delete(action.buffId);
              }
            }
            for (const buff of part.result.activeBuffs) {
              active.delete(buff.id);
              active.set(buff.id, buff);
            }
          }
          const activeBuffs = [...active.values()];
          // Only surviving Buffs with positive target contributions must cover the
          // requested interval. Check before building the result row.
          if (
            minimumDuration > 0 &&
            activeBuffs.some(
              (buff) =>
                ids.some((id) => targetValue(buff, id) > 0) &&
                (buff.duration.kind !== "timed" ||
                  buff.duration.milliseconds < minimumDuration),
            )
          ) {
            return;
          }
          const attributes = { ...zeroAttributes };
          const regen = emptyRegen();
          for (const buff of activeBuffs) {
            for (const [id, amount] of Object.entries(buff.attributes)) {
              attributes[id] += amount;
            }
            regen.healthPerSecond += buff.regen.healthPerSecond;
            regen.energyPerSecond += buff.regen.energyPerSecond;
          }
          const effects = { attributes, regen };
          const weightedScore = ids.reduce(
            (sum, id) => sum + targetValue(effects, id) * weights[id],
            0,
          );
          if (!Number.isFinite(weightedScore)) {
            throw new RangeError("Cooking weighted score must be finite");
          }
          const duration = primaryDuration(activeBuffs);
          const notes = resultNotes({
            ...duration,
            specialEffects: activeBuffs.filter(
              (buff) => buff.kind === "special",
            ),
            actions: parts.flatMap((part) => part.result.actions),
          });
          // Final native Buff ownership determines food/drink presentation order.
          // Consumption order and the pair identity stay intact.
          const owns = (part, buff) =>
            buff?.sourceItemId === part.item.id &&
            buff.sourceVariantId === part.facts.id;
          const displayRank = (part) =>
            owns(part, active.get("food"))
              ? 0
              : owns(part, active.get("drink"))
                ? 1
                : 2;
          const displayParts = [...parts].sort(
            (a, b) => displayRank(a) - displayRank(b),
          );
          const row = {
            id: identity,
            name: displayParts.map((part) => part.name).join(" ＋ "),
            sourceSteps: parts.map((part) => ({ ...part.sourceStep })),
            sourceLabel: [
              ...new Set(parts.map((part) => part.item.contentPack)),
            ]
              .map((id) => i.sources.get(id).label)
              .join("、"),
            kindLabel: "搭配",
            attributes,
            regen,
            ordinaryDuration: duration.ordinaryDuration,
            durationStatus: duration.durationStatus,
            notes,
            weightedScore,
          };
          if (jointDuration) {
            row.jointDuration = jointDuration(activeBuffs, ids);
          }
          rows.push(row);
        }
        expand(0);
      }
      return {
        rows: sortRows(
          data,
          rows,
          "pairingCandidates",
          options.sort || ["weightedScore", -1],
        ),
      };
    }

    return {
      variantName,
      primaryDuration,
      scenarioEffects,
      evaluateSequence,
      effectTime,
      resultNotes,
      findCombinations,
    };
  }
  return { create };
});
