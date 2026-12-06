/* 核对现役战斗事实的原生身份、关联和结构。 */
(function (root, factory) {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const api = factory(
    node ? require("./definitions.js") : root.CombatDefinitions,
    node ? require("./probability.js") : root.CombatProbability,
  );
  if (node) {
    module.exports = api;
  } else {
    root.CombatValidation = api;
  }
})(globalThis, (D, Probability) => {
  "use strict";
  const collections = [
    "items",
    "equipment",
    "monsters",
    "locations",
    "spawns",
    "drops",
    "operations",
    "skills",
    "slayerRewards",
  ];
  function validate(data) {
    if (
      !data ||
      typeof data !== "object" ||
      Array.isArray(data) ||
      !["vanilla", "modded"].includes(data.profile) ||
      !Array.isArray(data.sources)
    ) {
      throw new TypeError(
        "Current combat catalogue requires a valid profile and sources",
      );
    }
    if (
      data.sources.some(
        (source) =>
          typeof source.id !== "string" || typeof source.name !== "string",
      )
    ) {
      throw new TypeError("Combat sources require current id/name fields");
    }
    for (const key of collections) {
      if (!Array.isArray(data[key])) {
        throw new TypeError("Missing combat facts: " + key);
      }
      const ids = new Set();
      for (const row of data[key]) {
        if (
          typeof row.id !== "string" ||
          !row.id ||
          ids.has(row.id) ||
          typeof row.name !== "string" ||
          typeof row.pack !== "string" ||
          !Array.isArray(row.requires) ||
          !Array.isArray(row.sourceRefs)
        ) {
          throw new TypeError("Invalid combat identity/dependencies: " + key);
        }
        ids.add(row.id);
      }
    }
    for (const monster of data.monsters) {
      if (
        typeof monster.isGlider !== "boolean" ||
        !Array.isArray(monster.behaviorRules)
      ) {
        throw new TypeError(
          "Current explicit native monster movement and behavior rules required: " +
            monster.id,
        );
      }
      const ids = new Set();
      for (const rule of monster.behaviorRules) {
        if (
          !rule ||
          typeof rule.id !== "string" ||
          !rule.id ||
          ids.has(rule.id) ||
          !["movement", "attack", "protection", "defeat"].includes(rule.kind) ||
          typeof rule.text !== "string" ||
          !rule.text.trim() ||
          !Array.isArray(rule.sourceRefs) ||
          !rule.sourceRefs.length ||
          rule.sourceRefs.some((id) => typeof id !== "string" || !id)
        ) {
          throw new TypeError(
            "Unique evidenced monster behavior required: " + monster.id,
          );
        }
        ids.add(rule.id);
      }
    }
    for (const item of data.items) {
      const effect = item.placementEffect;
      if (
        !Object.hasOwn(item, "placementEffect") ||
        (effect !== null &&
          (!["BC", "M"].includes(item.nativeType) ||
            !effect ||
            Object.keys(effect).sort().join("|") !== "id|sourceRefs|text" ||
            typeof effect.id !== "string" ||
            !effect.id.startsWith(item.id + ":") ||
            typeof effect.text !== "string" ||
            !effect.text.trim() ||
            !Array.isArray(effect.sourceRefs) ||
            !effect.sourceRefs.length ||
            effect.sourceRefs.some((id) => typeof id !== "string" || !id)))
      ) {
        throw new TypeError(
          "Explicit nullable native placement effect required: " + item.id,
        );
      }
    }
    for (const gear of data.equipment) {
      if (
        ["S", "P"].includes(gear.nativeType) &&
        (!gear.nativeFields ||
          [
            "CanBeDyed",
            "IsPrismatic",
            "CanChooseDuringCharacterCustomization",
            "HasSleeves",
          ].some(
            (key) =>
              !Object.hasOwn(gear.nativeFields, key) ||
              (gear.nativeFields[key] !== null &&
                typeof gear.nativeFields[key] !== "boolean"),
          ))
      ) {
        throw new TypeError(
          "Explicit boolean or inapplicable clothing traits required: " +
            gear.id,
        );
      }
    }
    for (const skill of data.skills) {
      const curve = skill.experienceCurve;
      if (
        !Array.isArray(curve) ||
        !curve.length ||
        curve.some(
          (value, index) =>
            !Number.isInteger(value) ||
            value <= 0 ||
            (index > 0 && value <= curve[index - 1]),
        ) ||
        skill.levels.some((level) => level.level > curve.length)
      ) {
        throw new TypeError(
          "Increasing native cumulative skill experience thresholds required: " +
            skill.id,
        );
      }
    }
    for (const skill of data.skills) {
      const details = skill.experienceDetails;
      const object = (value) =>
        value && typeof value === "object" && !Array.isArray(value);
      const refs = (value) =>
        Array.isArray(value) &&
        value.length > 0 &&
        value.every((id) => typeof id === "string" && id.trim());
      const text = (value) => typeof value === "string";
      if (
        !Object.hasOwn(skill, "experienceDetails") ||
        (details !== null &&
          (!object(details) ||
            Object.keys(details).sort().join("|") !== "exclusions|sources" ||
            !Array.isArray(details.sources) ||
            !Array.isArray(details.exclusions)))
      ) {
        throw new TypeError(
          "Explicit nullable skill experience details required: " + skill.id,
        );
      }
      if (details === null) {
        continue;
      }
      const ids = new Set();
      const nativeIds = new Set();
      for (const source of details.sources) {
        if (
          !object(source) ||
          Object.keys(source).sort().join("|") !==
            "additionalConditionText|additionalExperience|conditionText|experience|id|kind|name|nativeId|noteText|sourceRefs" ||
          !["spell", "book", "initial"].includes(source.kind) ||
          !text(source.nativeId) ||
          !source.nativeId.trim() ||
          source.id !==
            JSON.stringify([
              "skill-experience",
              skill.id,
              source.kind,
              source.nativeId,
            ]) ||
          ids.has(source.id) ||
          nativeIds.has(source.nativeId) ||
          !text(source.name) ||
          !source.name.trim() ||
          ![source.experience, source.additionalExperience].every(
            (value) => Number.isInteger(value) && value >= 0,
          ) ||
          !["conditionText", "additionalConditionText", "noteText"].every(
            (key) => text(source[key]),
          ) ||
          (source.additionalExperience > 0
            ? !source.additionalConditionText.trim()
            : source.additionalConditionText !== "") ||
          !refs(source.sourceRefs)
        ) {
          throw new TypeError(
            "Unique native skill experience source with explicit XP and conditions required: " +
              skill.id,
          );
        }
        ids.add(source.id);
        nativeIds.add(source.nativeId);
      }
      for (const entry of details.exclusions) {
        if (
          !object(entry) ||
          Object.keys(entry).sort().join("|") !==
            "id|name|nativeId|sourceRefs|text" ||
          !text(entry.nativeId) ||
          !entry.nativeId.trim() ||
          entry.id !==
            JSON.stringify([
              "skill-experience-exclusion",
              skill.id,
              entry.nativeId,
            ]) ||
          ids.has(entry.id) ||
          nativeIds.has(entry.nativeId) ||
          !text(entry.name) ||
          !entry.name.trim() ||
          !text(entry.text) ||
          !entry.text.trim() ||
          !refs(entry.sourceRefs)
        ) {
          throw new TypeError(
            "Unique evidenced skill experience exclusion required: " + skill.id,
          );
        }
        ids.add(entry.id);
        nativeIds.add(entry.nativeId);
      }
    }
    for (const row of data.locations) {
      if (
        typeof row.spawnContextText !== "string" ||
        typeof row.entryText !== "string" ||
        !row.entryText.trim() ||
        !Array.isArray(row.entrySourceRefs) ||
        row.entrySourceRefs.some((id) => typeof id !== "string" || !id) ||
        Object.hasOwn(row, "accessText")
      ) {
        throw new TypeError(
          "Current explicit combat entry and spawn context fields required: " +
            row.id,
        );
      }
    }
    for (const row of data.equipment) {
      if (
        !D.equipment.some((category) => category.id === row.categoryId) ||
        typeof row.itemId !== "string" ||
        !Array.isArray(row.effects) ||
        !Array.isArray(row.acquisitions) ||
        !row.stats
      ) {
        throw new TypeError("Invalid combat equipment: " + row.id);
      }
    }
    for (const row of data.equipment) {
      if (
        typeof row.usageSummary !== "string" ||
        typeof row.effectSummary !== "string"
      ) {
        throw new TypeError(
          "Combat equipment requires explicit overview summaries: " + row.id,
        );
      }
    }
    for (const gear of data.equipment) {
      if (gear.categoryId === "trinkets") {
        const item = data.items.find((item) => item.id === gear.itemId);
        if (
          !item ||
          gear.nativeType !== item.nativeType ||
          !(
            item.nativeType === "TR" ||
            (item.nativeType === "O" &&
              gear.slot === "weapon-keychain" &&
              Array.isArray(item.contextTags) &&
              item.contextTags.includes("keychain_item"))
          )
        ) {
          throw new TypeError(
            "Trinkets require native TR or an explicit keychain object: " +
              gear.id,
          );
        }
      }
    }
    for (const row of data.equipment) {
      if (
        row.specialAction !== null &&
        (!row.specialAction ||
          !["id", "name", "summary", "text"].every(
            (key) =>
              typeof row.specialAction[key] === "string" &&
              row.specialAction[key].trim(),
          ) ||
          !Array.isArray(row.specialAction.sourceRefs) ||
          (row.specialAction.cooldownSeconds !== null &&
            (typeof row.specialAction.cooldownSeconds !== "number" ||
              !Number.isFinite(row.specialAction.cooldownSeconds) ||
              row.specialAction.cooldownSeconds < 0)))
      ) {
        throw new TypeError("Invalid combat special action: " + row.id);
      }
    }
    for (const row of [...data.items, ...data.equipment]) {
      if (
        typeof row.acquisitionStatusText !== "string" ||
        !row.acquisitionStatusText.trim()
      ) {
        throw new TypeError(
          "Combat item acquisition status required: " + row.id,
        );
      }
    }
    for (const row of [...data.items, ...data.equipment]) {
      for (const source of row.acquisitions || []) {
        if (
          !source.player ||
          Object.keys(source.player).sort().join("|") !==
            "conditionText|costText|label|quantityText" ||
          Object.values(source.player).some(
            (value) => typeof value !== "string",
          ) ||
          !source.player.label.trim()
        ) {
          throw new TypeError(
            "Current player acquisition presentation required: " + source.id,
          );
        }
        if (source.kind === "shop" || source.kind === "recipe-shop") {
          const value = source.purchase;
          if (
            !value ||
            Object.keys(value).sort().join("|") !==
              "currency|price|quotedPrice|tradeAmount|tradeItemId" ||
            !Number.isInteger(value.currency) ||
            !(
              value.price === null ||
              (typeof value.price === "number" &&
                Number.isFinite(value.price) &&
                value.price >= 0)
            ) ||
            !(
              value.quotedPrice === null ||
              (typeof value.quotedPrice === "number" &&
                Number.isFinite(value.quotedPrice) &&
                value.quotedPrice >= 0)
            ) ||
            !(
              (value.tradeItemId === null && value.tradeAmount === null) ||
              (typeof value.tradeItemId === "string" &&
                data.items.some((item) => item.id === value.tradeItemId) &&
                Number.isInteger(value.tradeAmount) &&
                value.tradeAmount > 0)
            )
          ) {
            throw new TypeError(
              "Current native purchase currency/trade facts required: " +
                source.id,
            );
          }
        }
      }
    }
    for (const item of data.items) {
      if (
        item.nativeType === "T" &&
        (typeof item.toolTypeLabel !== "string" || !item.toolTypeLabel.trim())
      ) {
        throw new TypeError("Player tool type label required: " + item.id);
      }
    }
    for (const item of data.items) {
      const held = item.heldEffect;
      if (
        held !== null &&
        (!held ||
          typeof held !== "object" ||
          Array.isArray(held) ||
          Object.keys(held).sort().join("|") !==
            "effects|sourceRefs|usageText" ||
          !Array.isArray(held.effects) ||
          !held.effects.length ||
          typeof held.usageText !== "string" ||
          !held.usageText.trim() ||
          !Array.isArray(held.sourceRefs) ||
          !held.sourceRefs.length ||
          held.sourceRefs.some((id) => typeof id !== "string" || !id) ||
          held.effects.some(
            (effect) =>
              !effect ||
              typeof effect.id !== "string" ||
              !effect.id ||
              typeof effect.text !== "string" ||
              typeof effect.conditionText !== "string" ||
              (effect.stat !== null &&
                (typeof effect.stat !== "string" || !effect.stat)) ||
              (effect.value !== null &&
                (typeof effect.value !== "number" ||
                  !Number.isFinite(effect.value))) ||
              (effect.unit !== null &&
                (typeof effect.unit !== "string" || !effect.unit)) ||
              !Array.isArray(effect.requires) ||
              new Set(effect.requires).size !== effect.requires.length ||
              effect.requires.some((id) => typeof id !== "string" || !id) ||
              !Array.isArray(effect.sourceRefs) ||
              !effect.sourceRefs.length ||
              effect.sourceRefs.some((id) => typeof id !== "string" || !id),
          ))
      ) {
        throw new TypeError("Current explicit heldEffect required: " + item.id);
      }
    }
    for (const row of [...data.equipment, ...data.monsters]) {
      if (
        !row.stats ||
        typeof row.stats !== "object" ||
        Array.isArray(row.stats) ||
        Object.values(row.stats).some(
          (value) =>
            value !== null &&
            (typeof value !== "number" || !Number.isFinite(value)),
        )
      ) {
        throw new TypeError(
          "Combat stats require raw finite numbers/null: " + row.id,
        );
      }
    }
    for (const monster of data.monsters) {
      for (const rule of monster.variantRules || []) {
        if (
          typeof rule.id !== "string" ||
          !rule.id ||
          (rule.stats &&
            (!rule.stats ||
              typeof rule.stats !== "object" ||
              Array.isArray(rule.stats) ||
              Object.values(rule.stats).some(
                (value) =>
                  value !== null &&
                  typeof value !== "boolean" &&
                  (typeof value !== "number" || !Number.isFinite(value)),
              )))
        ) {
          throw new TypeError(
            "Monster variants require native IDs and finite numeric/boolean stats: " +
              monster.id,
          );
        }
      }
    }
    for (const row of data.spawns) {
      if (
        !["monsterIds", "locationIds", "choices"].every((key) =>
          Array.isArray(row[key]),
        )
      ) {
        throw new TypeError("Invalid combat spawn relationships: " + row.id);
      }
    }
    for (const row of data.spawns) {
      Probability.validateSpawnFacts(row.probabilityFacts);
    }
    for (const row of data.drops) {
      if (
        !["monsterIds", "locationIds", "rolls"].every((key) =>
          Array.isArray(row[key]),
        )
      ) {
        throw new TypeError("Invalid combat drop relationships: " + row.id);
      }
    }
    for (const row of data.drops) {
      const player = row.player;
      if (
        !player ||
        typeof player.familyId !== "string" ||
        !player.familyId ||
        !["specific", "common"].includes(player.scope) ||
        !["ordinary", "replacement", "extra"].includes(player.kind) ||
        !["label", "conditionText", "noteText"].every(
          (key) => typeof player[key] === "string",
        )
      ) {
        throw new TypeError(
          "Explicit player-facing combat drop rule required: " + row.id,
        );
      }
      for (const roll of row.rolls) {
        const value = roll.player;
        if (
          !value ||
          !Array.isArray(value.monsterIds) ||
          (!value.monsterIds.length &&
            (row.monsterIds.length > 0 || !row.locationIds.length)) ||
          new Set(value.monsterIds).size !== value.monsterIds.length ||
          value.monsterIds.some(
            (id) =>
              typeof id !== "string" ||
              !row.monsterIds.includes(id) ||
              !data.monsters.some((monster) => monster.id === id),
          ) ||
          !["conditionText", "noteText"].every(
            (key) => typeof value[key] === "string",
          ) ||
          !(
            value.independenceGroupId === null ||
            (typeof value.independenceGroupId === "string" &&
              value.independenceGroupId)
          ) ||
          !(
            value.configuredOutcomeId === null ||
            (typeof value.configuredOutcomeId === "string" &&
              value.configuredOutcomeId)
          ) ||
          !(
            value.configuredQuantity === null ||
            (Number.isInteger(value.configuredQuantity) &&
              value.configuredQuantity > 0)
          ) ||
          (value.configuredOutcomeId === null) !==
            (value.configuredQuantity === null)
        ) {
          throw new TypeError(
            "Explicit player-facing combat roll required: " + row.id,
          );
        }
      }
    }
    const locationIds = new Set(data.locations.map((location) => location.id));
    for (const rule of data.drops) {
      for (const roll of rule.rolls) {
        const player = roll.player;
        const range = player.mineLevelRange;
        if (
          !["any", "only"].includes(player.locationScope) ||
          !Array.isArray(player.locationIds) ||
          new Set(player.locationIds).size !== player.locationIds.length ||
          player.locationIds.some(
            (id) =>
              typeof id !== "string" ||
              !locationIds.has(id) ||
              (rule.locationIds.length && !rule.locationIds.includes(id)),
          ) ||
          (player.locationScope === "any"
            ? player.locationIds.length !== 0
            : player.locationIds.length === 0) ||
          !(
            player.scopeRuleId === null ||
            (typeof player.scopeRuleId === "string" &&
              player.scopeRuleId.trim())
          ) ||
          !(
            range === null ||
            (range &&
              typeof range === "object" &&
              !Array.isArray(range) &&
              Object.keys(range).length === 2 &&
              Object.hasOwn(range, "min") &&
              Object.hasOwn(range, "max") &&
              player.locationScope === "only" &&
              player.scopeRuleId !== null &&
              Number.isInteger(range.min) &&
              range.min >= 0 &&
              (range.max === null ||
                (Number.isInteger(range.max) && range.max >= range.min)))
          )
        ) {
          throw new TypeError(
            "Explicit player-facing combat roll location scope required: " +
              rule.id,
          );
        }
      }
    }
    for (const row of data.operations) {
      if (
        !D.forging.some((category) => category.id === row.primaryView) ||
        ![
          "inputs",
          "costs",
          "results",
          "targetIds",
          "targetKinds",
          "facilities",
        ].every((key) => Array.isArray(row[key]))
      ) {
        throw new TypeError("Invalid combat operation: " + row.id);
      }
    }
    const validRefs = (refs) =>
      Array.isArray(refs) &&
      refs.length > 0 &&
      refs.every((id) => typeof id === "string" && id);
    const trinketIds = new Set(
      data.equipment
        .filter((gear) => gear.categoryId === "trinkets")
        .map((gear) => gear.itemId),
    );
    for (const operation of data.operations) {
      const value = operation.reforge;
      if (operation.primaryView !== "reforge") {
        if (value !== null) {
          throw new TypeError(
            "Explicit null reforge metadata required: " + operation.id,
          );
        }
        continue;
      }
      if (
        !value ||
        typeof value !== "object" ||
        Array.isArray(value) ||
        Object.keys(value).sort().join("|") !== "commonText|targets" ||
        typeof value.commonText !== "string" ||
        !value.commonText.trim() ||
        !Array.isArray(value.targets) ||
        new Set(value.targets.map((target) => target.itemId)).size !==
          value.targets.length ||
        value.targets.length !== trinketIds.size ||
        value.targets.some(
          (target) =>
            !trinketIds.has(target.itemId) ||
            !data.items.some((item) => item.id === target.itemId) ||
            !["eligible", "conditional", "ineligible", "unknown"].includes(
              target.status,
            ) ||
            !["reasonText", "conditionText", "changesText"].every(
              (key) => typeof target[key] === "string",
            ) ||
            (["ineligible", "unknown"].includes(target.status) &&
              !target.reasonText.trim()) ||
            (target.status === "conditional" && !target.conditionText.trim()) ||
            !validRefs(target.sourceRefs) ||
            !Array.isArray(target.outcomes) ||
            new Set(target.outcomes.map((outcome) => outcome.id)).size !==
              target.outcomes.length ||
            target.outcomes.some(
              (outcome) =>
                typeof outcome.id !== "string" ||
                !outcome.id ||
                !["name", "resultText", "conditionText", "noteText"].every(
                  (key) => typeof outcome[key] === "string",
                ) ||
                !outcome.name.trim() ||
                !(
                  outcome.probability === null ||
                  (typeof outcome.probability === "number" &&
                    Number.isFinite(outcome.probability) &&
                    outcome.probability >= 0 &&
                    outcome.probability <= 1)
                ) ||
                !validRefs(outcome.sourceRefs),
            ),
        )
      ) {
        throw new TypeError(
          "Explicit current native trinket reforge targets/outcomes required: " +
            operation.id,
        );
      }
      const supported = value.targets
        .filter((target) => ["eligible", "conditional"].includes(target.status))
        .map((target) => target.itemId);
      if (
        new Set(operation.targetIds).size !== operation.targetIds.length ||
        operation.targetIds.length !== supported.length ||
        operation.targetIds.some((id) => !supported.includes(id))
      ) {
        throw new TypeError(
          "Native reforge target IDs must match eligible and conditional facts: " +
            operation.id,
        );
      }
    }
    const validRequirement = (value) =>
      value === null ||
      (value &&
        typeof value === "object" &&
        !Array.isArray(value) &&
        Object.keys(value).sort().join("|") === "level|skillId" &&
        typeof value.skillId === "string" &&
        data.skills.some((skill) => skill.id === value.skillId) &&
        Number.isInteger(value.level) &&
        value.level >= 0);
    const validEffectStatus = (value) =>
      value === null ||
      (value &&
        typeof value === "object" &&
        !Array.isArray(value) &&
        Object.keys(value).sort().join("|") === "kind|text" &&
        value.kind === "inactive" &&
        typeof value.text === "string" &&
        !!value.text.trim());
    for (const operation of data.operations) {
      const workshop = operation.primaryView === "workshop";
      if (
        workshop
          ? !["weapon-modification", "shield-conversion"].includes(
              operation.workshopKind,
            )
          : operation.workshopKind !== null
      ) {
        throw new TypeError(
          "Explicit current workshop kind required: " + operation.id,
        );
      }
      if (!workshop) {
        continue;
      }
      if (
        !Array.isArray(operation.inputGroups) ||
        !operation.inputGroups.length ||
        new Set(operation.inputGroups.map((group) => group.id)).size !==
          operation.inputGroups.length ||
        operation.targetIds.some(
          (id) => !data.items.some((item) => item.id === id),
        )
      ) {
        throw new TypeError(
          "Explicit native workshop groups and targets required: " +
            operation.id,
        );
      }
      for (const group of operation.inputGroups) {
        if (
          typeof group.id !== "string" ||
          !group.id ||
          typeof group.name !== "string" ||
          typeof group.optional !== "boolean" ||
          group.selectionRole !==
            (operation.workshopKind === "shield-conversion"
              ? "destination"
              : "material") ||
          !validRequirement(group.unlockRequirement) ||
          !validEffectStatus(group.effectStatus) ||
          !Array.isArray(group.choices) ||
          new Set(group.choices.map((choice) => choice.id)).size !==
            group.choices.length
        ) {
          throw new TypeError(
            "Explicit current workshop group metadata required: " +
              operation.id,
          );
        }
        for (const choice of group.choices) {
          if (
            typeof choice.id !== "string" ||
            !choice.id ||
            typeof choice.itemId !== "string" ||
            !data.items.some((item) => item.id === choice.itemId) ||
            !validRequirement(choice.unlockRequirement) ||
            !validEffectStatus(choice.effectStatus) ||
            !Array.isArray(choice.effects) ||
            !Array.isArray(choice.resultIds) ||
            !choice.resultIds.length ||
            new Set(choice.resultIds).size !== choice.resultIds.length ||
            choice.resultIds.some(
              (id) => !operation.results.some((result) => result.id === id),
            )
          ) {
            throw new TypeError(
              "Explicit native workshop choice metadata/results required: " +
                operation.id,
            );
          }
        }
      }
    }
    for (const operation of data.operations) {
      if (operation.primaryView === "enchant") {
        for (const result of operation.results) {
          if (
            typeof result.name !== "string" ||
            !result.name.trim() ||
            typeof result.effectText !== "string" ||
            !result.effectText.trim() ||
            !Array.isArray(result.sourceRefs) ||
            !result.sourceRefs.length ||
            result.sourceRefs.some((id) => typeof id !== "string" || !id) ||
            !Array.isArray(result.targetKinds) ||
            !result.targetKinds.length ||
            new Set(result.targetKinds).size !== result.targetKinds.length ||
            result.targetKinds.some(
              (kind) => !operation.targetKinds.includes(kind),
            ) ||
            typeof result.targetText !== "string" ||
            !result.targetText.trim()
          ) {
            throw new TypeError(
              "Explicit native enchantment name/effect/source/targets required: " +
                result.id,
            );
          }
        }
      }
    }
    for (const skill of data.skills) {
      for (const level of skill.levels || []) {
        if (!Array.isArray(level.unlockRefs)) {
          throw new TypeError("Current skill unlockRefs required: " + skill.id);
        }
        const seen = new Set();
        for (const ref of level.unlockRefs) {
          const recipe = ref.kind === "recipe-output";
          const option = ref.kind === "equipment-option";
          const native = recipe ? ref.recipeId : ref.operationId;
          const expected = JSON.stringify([
            "skill-level-unlock",
            skill.id,
            level.level,
            ref.kind,
            native,
            ref.itemId,
          ]);
          if (
            !ref ||
            (!recipe && !option) ||
            ref.id !== expected ||
            seen.has(ref.id) ||
            typeof ref.itemId !== "string" ||
            !data.items.some((item) => item.id === ref.itemId) ||
            !Array.isArray(ref.sourceRefs) ||
            !ref.sourceRefs.length ||
            ref.sourceRefs.some((id) => typeof id !== "string" || !id) ||
            (recipe &&
              (typeof ref.recipeId !== "string" ||
                !ref.recipeId ||
                ref.operationId !== null)) ||
            (option &&
              (typeof ref.operationId !== "string" ||
                !data.operations.some(
                  (operation) => operation.id === ref.operationId,
                ) ||
                ref.recipeId !== null))
          ) {
            throw new TypeError(
              "Invalid native skill unlock reference: " + skill.id,
            );
          }
          seen.add(ref.id);
        }
      }
    }
    for (const operation of data.operations) {
      if (operation.reforge) {
        for (const target of operation.reforge.targets) {
          if (
            !["summaryText", "noteText"].every(
              (key) => typeof target[key] === "string",
            ) ||
            (["eligible", "conditional"].includes(target.status) &&
              !target.summaryText.trim()) ||
            !Array.isArray(target.parameterColumns) ||
            new Set(target.parameterColumns.map((column) => column.id)).size !==
              target.parameterColumns.length ||
            target.parameterColumns.some(
              (column) =>
                typeof column.id !== "string" ||
                !column.id ||
                typeof column.label !== "string" ||
                !column.label.trim(),
            ) ||
            !Array.isArray(target.groups)
          ) {
            throw new TypeError(
              "Explicit reforge summary, parameters and groups required",
            );
          }
          const columns = target.parameterColumns.map((column) => column.id);
          const ids = new Set(target.outcomes.map((outcome) => outcome.id));
          const groupIds = new Set();
          const grouped = new Set();
          for (const outcome of target.outcomes) {
            if (
              !outcome.parameters ||
              typeof outcome.parameters !== "object" ||
              Array.isArray(outcome.parameters) ||
              Object.keys(outcome.parameters).length !== columns.length ||
              columns.some(
                (id) =>
                  typeof outcome.parameters[id] !== "string" ||
                  !outcome.parameters[id].trim(),
              ) ||
              !Object.hasOwn(outcome, "appearance")
            ) {
              throw new TypeError(
                "Explicit reforge outcome parameter cells and appearance required",
              );
            }
          }
          for (const outcome of target.outcomes) {
            if (outcome.appearance !== null) {
              const value = outcome.appearance;
              const rect = value?.sourceRect;
              if (
                !value ||
                typeof value !== "object" ||
                !Number.isInteger(value.variantId) ||
                value.variantId < 0 ||
                value.variantId > 7 ||
                typeof value.textureAsset !== "string" ||
                !value.textureAsset.trim() ||
                !rect ||
                !["x", "y", "width", "height"].every(
                  (key) =>
                    Number.isInteger(rect[key]) &&
                    rect[key] >= (key === "x" || key === "y" ? 0 : 1),
                ) ||
                !["none", "prismatic"].includes(value.effect) ||
                typeof value.previewText !== "string" ||
                !value.previewText.trim() ||
                typeof value.imageUrl !== "string" ||
                !/^data:image\/(png|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(
                  value.imageUrl,
                ) ||
                !Array.isArray(value.sourceRefs) ||
                !value.sourceRefs.length ||
                value.sourceRefs.some((ref) => typeof ref !== "string" || !ref)
              ) {
                throw new TypeError(
                  "Explicit native reforge appearance image and source mapping required",
                );
              }
            }
          }
          for (const group of target.groups) {
            if (
              typeof group.id !== "string" ||
              !group.id ||
              groupIds.has(group.id) ||
              typeof group.conditionText !== "string" ||
              !group.conditionText.trim() ||
              !Array.isArray(group.outcomeIds) ||
              !group.outcomeIds.length ||
              new Set(group.outcomeIds).size !== group.outcomeIds.length ||
              group.outcomeIds.some((id) => !ids.has(id) || grouped.has(id))
            ) {
              throw new TypeError(
                "Explicit native reforge condition groups required",
              );
            }
            groupIds.add(group.id);
            for (const id of group.outcomeIds) {
              grouped.add(id);
            }
          }
          if (target.groups.length && grouped.size !== ids.size) {
            throw new TypeError("Complete reforge outcome grouping required");
          }
        }
      }
    }
    return data;
  }
  return Object.freeze({ collections, validate });
});
