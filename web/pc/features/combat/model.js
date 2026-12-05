/* Combat catalogue projections. Explicit facts and relationships; no DOM/I/O. */
(function (root, factory) {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const api = factory(
    node ? require("./definitions.js") : root.CombatDefinitions,
    node ? require("./probability.js") : root.CombatProbability,
    node ? require("../../ui/search-text.js") : root.GuideSearchText,
    node ? require("../../ui/semantic-columns.js") : root.GuideSemanticColumns,
  );
  if (node) {
    module.exports = api;
  } else {
    root.CombatModel = api;
  }
})(
  typeof window === "undefined" ? globalThis : window,
  (D, Probability, Search, Columns) => {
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
    const collator = new Intl.Collator("zh-CN", {
      numeric: true,
      sensitivity: "base",
    });
    const indexes = new WeakMap();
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
            !["movement", "attack", "protection", "defeat"].includes(
              rule.kind,
            ) ||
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
              "Unique evidenced skill experience exclusion required: " +
                skill.id,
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
          throw new TypeError(
            "Current explicit heldEffect required: " + item.id,
          );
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
      const locationIds = new Set(
        data.locations.map((location) => location.id),
      );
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
              (target.status === "conditional" &&
                !target.conditionText.trim()) ||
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
          .filter((target) =>
            ["eligible", "conditional"].includes(target.status),
          )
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
            throw new TypeError(
              "Current skill unlockRefs required: " + skill.id,
            );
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
              new Set(target.parameterColumns.map((column) => column.id))
                .size !== target.parameterColumns.length ||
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
                  value.sourceRefs.some(
                    (ref) => typeof ref !== "string" || !ref,
                  )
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
    function index(data) {
      let value = indexes.get(data);
      if (!value) {
        value = {};
        for (const key of collections) {
          value[key] = new Map(data[key].map((row) => [row.id, row]));
        }
        value.equipmentByItem = new Map(
          data.equipment.map((row) => [row.itemId, row]),
        );
        value.sources = new Map(data.sources.map((row) => [row.id, row]));
        value.itemSources = new Map();
        value.itemDropSources = new Map();
        value.monsterLocationRewards = new Map();
        value.locationDetails = new Map();
        value.monsterUnlocatedRelations = new Map();
        value.locationScopes = new Map();
        value.monsterQueries = new Map();
        value.rewardPresentations = new WeakMap();
        value.monsterRelations = new Map();
        value.monsterLocationRelations = new Map();
        value.monsterDetailRelations = new Map();
        value.locationRelations = new Map();
        value.spawnRuleDetails = new Map();
        value.skillProgressions = new Map();
        indexes.set(data, value);
      }
      return value;
    }
    const join = (values) =>
      values
        .filter(
          (value) => value !== null && value !== undefined && value !== "",
        )
        .join("；");
    const joinDisplay = (values) =>
      join([
        ...new Set(
          values.filter(
            (value) => value !== null && value !== undefined && value !== "",
          ),
        ),
      ]);
    const condition = (row) => row.conditionText || "";
    const statText = (value, unit) =>
      value == null
        ? "—"
        : typeof value !== "number"
          ? String(value)
          : ["ratio", "probability"].includes(unit)
            ? value > 0 && value < 0.0005
              ? "<0.1%"
              : Columns.formatNumber(value * 100) + "%"
            : Columns.formatNumber(value);
    const effectText = (effects) =>
      join(
        (effects || []).map((effect) =>
          join([
            effect.text,
            effect.conditionText ? "条件：" + effect.conditionText : "",
          ]),
        ),
      );
    const variantText = (record) =>
      join((record.variantRules || []).map((rule) => rule.text));
    const sourceLabel = (data, pack) =>
      index(data).sources.get(pack)?.name || pack;
    function sourceText(data, row) {
      const modifiers = (row.modifiedBy || [])
        .filter((id) => index(data).sources.has(id))
        .map((id) => sourceLabel(data, id));
      return (
        sourceLabel(data, row.pack) +
        (modifiers.length ? "（" + modifiers.join("、") + "修改）" : "")
      );
    }
    const itemName = (data, id) =>
      index(data).items.get(id)?.name || "未纳入的物品";
    const dropAreaLabels = Object.freeze({
      "StardewValley.Locations.MineShaft:getMineArea:0": ["scope:mine", "矿井"],
      "StardewValley.Locations.MineShaft:getMineArea:40": [
        "scope:mine",
        "矿井",
      ],
      "StardewValley.Locations.MineShaft:getMineArea:80": [
        "scope:mine",
        "矿井",
      ],
      "StardewValley.Locations.MineShaft:getMineArea:121": [
        "scope:skull-cavern",
        "骷髅洞穴",
      ],
      "StardewValley.Locations.MineShaft:getMineArea:77377": [
        "scope:quarry-mine",
        "采石场矿井",
      ],
      "StardewValley.Locations.VolcanoDungeon": ["scope:volcano", "火山地牢"],
    });
    const targetNames = (data, operation) =>
      join([
        ...operation.targetIds.map(
          (id) =>
            index(data).items.get(id)?.name ||
            index(data).equipment.get(id)?.name ||
            id,
        ),
        ...operation.targetKinds.map((id) => D.targetKindLabels[id] || id),
      ]);
    function acquisitionCondition(entry) {
      return entry.player.conditionText;
    }
    function acquisitionPresentation(entry) {
      return {
        ...entry.player,
        id: entry.id,
        kind:
          entry.kind === "shop" || entry.kind === "recipe-shop"
            ? "shop"
            : "other",
        ...(entry.kind === "shop" || entry.kind === "recipe-shop"
          ? {
              identities: [
                { kind: "shop", shopId: entry.shopId, offerId: entry.offerId },
              ],
            }
          : {}),
      };
    }
    function itemQuantity(data, entry) {
      const quantity = entry.quantity == null ? "" : String(entry.quantity);
      return join([
        entry.text ||
          (entry.itemId
            ? (quantity ? quantity + " × " : "") + itemName(data, entry.itemId)
            : quantity
              ? "数量 " + quantity
              : ""),
        condition(entry),
      ]);
    }
    function resultProjection(data, result) {
      const item = result.itemId
        ? index(data).items.get(result.itemId) || null
        : null;
      const equipment = item
        ? index(data).equipmentByItem.get(item.id) || null
        : null;
      const effects = [];
      const seen = new Set();
      for (const effect of [
        ...(result.effects || []),
        ...(equipment?.effects || []),
      ]) {
        if (!seen.has(effect.id)) {
          seen.add(effect.id);
          effects.push(effect);
        }
      }
      return {
        result,
        item,
        equipment,
        stats: equipment?.stats || {},
        statsUnits: equipment?.statsUnits || {},
        effects,
        mechanismText: equipment?.mechanismText || "",
        specialAction: equipment?.specialAction || null,
        usageSummary: equipment?.usageSummary || "",
        effectSummary: equipment?.effectSummary || "",
        equipmentConditionText: equipment?.conditionText || "",
        variantText: equipment ? variantText(equipment) : "",
        effectStatusText: equipment?.effectStatusText || "",
      };
    }
    function forgingOverview(data, category) {
      const operations = data.operations.filter(
        (operation) => operation.primaryView === category,
      );
      const directory = index(data);
      const first = operations[0];
      const sharedFacilities =
        first &&
        operations.every(
          (operation) =>
            operation.facilities.length === first.facilities.length &&
            first.facilities.every((facility) =>
              operation.facilities.some(
                (value) =>
                  value.id === facility.id &&
                  value.name === facility.name &&
                  value.conditionText === facility.conditionText,
              ),
            ),
        );
      return {
        category,
        facilities: sharedFacilities
          ? first.facilities.map((facility) => ({ ...facility }))
          : [],
        methods:
          category === "enchant"
            ? operations.map((operation) => ({
                id: operation.id,
                name: operation.name,
                inputs: operation.inputs.map((input) => ({
                  ...input,
                  item: input.itemId ? directory.items.get(input.itemId) : null,
                  displayText: itemQuantity(data, input),
                })),
                costs: operation.costs.map((cost) => ({ ...cost })),
                stageText: operation.stageText,
                retentionText: operation.retentionText,
                conditionText: join([
                  operation.conditionText,
                  variantText(operation),
                ]),
              }))
            : [],
      };
    }
    function workshopPresentation(data, operationId, { search = "" } = {}) {
      if (typeof search !== "string") {
        throw new TypeError("Explicit workshop search text required");
      }
      const directory = index(data);
      const operation = directory.operations.get(operationId);
      if (
        !operation ||
        operation.primaryView !== "workshop" ||
        !["weapon-modification", "shield-conversion"].includes(
          operation.workshopKind,
        )
      ) {
        return null;
      }
      const query = Search.normalize(search);
      const results = new Map(
        operation.results.map((result) => [
          result.id,
          resultProjection(data, result),
        ]),
      );
      const resultChoiceCounts = new Map();
      const linked = new Set();
      const requirement = (value) => {
        if (value === null) {
          return null;
        }
        const skill = directory.skills.get(value.skillId);
        if (!skill) {
          throw new TypeError(
            "Native workshop skill required: " + value.skillId,
          );
        }
        return {
          ...value,
          skillName: skill.name,
          text: skill.name + " " + value.level + "级",
        };
      };
      for (const choice of operation.inputGroups.flatMap(
        (group) => group.choices,
      )) {
        for (const id of choice.resultIds) {
          resultChoiceCounts.set(id, (resultChoiceCounts.get(id) || 0) + 1);
        }
      }
      let groups = operation.inputGroups.map((group) => {
        const groupResultIds = [
          ...new Set(group.choices.flatMap((choice) => choice.resultIds)),
        ];
        const unlockRequirement = requirement(group.unlockRequirement);
        for (const id of groupResultIds) {
          linked.add(id);
        }
        const choices = group.choices.map((choice) => {
          const item = directory.items.get(choice.itemId);
          const choiceRequirement = requirement(choice.unlockRequirement);
          const choiceResults = choice.resultIds.map((id) => results.get(id));
          const searchTexts = [
            group.name,
            group.text,
            unlockRequirement?.text,
            group.effectStatus?.text,
            item.name,
            choice.text,
            choice.conditionText,
            choice.quantity == null ? "" : String(choice.quantity),
            effectText(choice.effects),
            choiceRequirement?.text,
            choice.effectStatus?.text,
            ...choiceResults
              .filter((value) => resultChoiceCounts.get(value.result.id) === 1)
              .map((value) => resultText(data, value.result)),
          ];
          return {
            id: choice.id,
            itemId: choice.itemId,
            item,
            name: item.name,
            quantity: choice.quantity,
            text: choice.text,
            conditionText: choice.conditionText,
            effects: choice.effects,
            unlockRequirement: choiceRequirement,
            effectStatus: choice.effectStatus,
            resultIds: [...choice.resultIds],
            results: choiceResults,
            searchMatch:
              !!query &&
              searchTexts.some(
                (text) =>
                  typeof text === "string" && Search.matches(text, query),
              ),
          };
        });
        return {
          id: group.id,
          name: group.name,
          choiceRole: group.selectionRole,
          optional: group.optional,
          text: group.text,
          unlockRequirement,
          effectStatus: group.effectStatus,
          choices: query
            ? [
                ...choices.filter((choice) => choice.searchMatch),
                ...choices.filter((choice) => !choice.searchMatch),
              ]
            : choices,
          results: groupResultIds.map((id) => results.get(id)),
        };
      });
      if (groups.every((group) => group.unlockRequirement !== null)) {
        groups = groups
          .map((group, position) => ({ group, position }))
          .sort(
            (a, b) =>
              a.group.unlockRequirement.level -
                b.group.unlockRequirement.level || a.position - b.position,
          )
          .map((value) => value.group);
      }
      return {
        id: operation.id,
        kind: operation.workshopKind,
        name: operation.name,
        common: {
          description: operation.description,
          conditionText: operation.conditionText,
          variantText: variantText(operation),
          targets: targetNames(data, operation),
          inputs: operation.inputs.map((input) => ({
            ...input,
            item: input.itemId ? directory.items.get(input.itemId) : null,
          })),
          deliveryItems:
            operation.workshopKind === "shield-conversion"
              ? operation.targetIds.map((id) => directory.items.get(id))
              : [],
          stageText: operation.stageText,
          retentionText: operation.retentionText,
          costs: operation.costs,
          facilities: operation.facilities,
        },
        groups,
        searchMatches: groups.flatMap((group) =>
          group.choices
            .filter((choice) => choice.searchMatch)
            .map((choice) => ({
              groupId: group.id,
              choiceId: choice.id,
              itemId: choice.itemId,
              name: choice.name,
            })),
        ),
        unlinkedResults: operation.results
          .filter((result) => !linked.has(result.id))
          .map((result) => results.get(result.id)),
      };
    }
    function resultText(data, result) {
      const projection = resultProjection(data, result);
      const stats = Object.entries(projection.stats)
        .filter(([, value]) => value != null)
        .map(
          ([id, value]) =>
            D.equipmentStatLabel(id) +
            " " +
            statText(value, projection.statsUnits[id]),
        );
      return join([
        result.text,
        result.itemId
          ? itemQuantity(data, {
              itemId: result.itemId,
              quantity: result.quantity,
              conditionText: "",
            })
          : "",
        stats.length ? "产出基础属性：" + join(stats) : "",
        effectText(projection.effects),
        projection.effectSummary,
        projection.specialAction?.text,
        projection.usageSummary,
        projection.mechanismText,
        projection.equipmentConditionText,
        projection.variantText,
        condition(result),
      ]);
    }
    function dropRollText(data, roll) {
      return join([
        roll.itemId ? itemName(data, roll.itemId) : null,
        rewardQuantityText(roll),
        rewardProbabilityText(roll),
        roll.player.conditionText,
        roll.player.noteText,
      ]);
    }
    function dropText(data, drop) {
      const display = dropPresentation(data, drop);
      return join([
        display.playerLabel,
        display.conditionText,
        display.noteText,
        ...display.displayRolls.map((roll) =>
          join([
            roll.itemId ? itemName(data, roll.itemId) : null,
            roll.quantityText,
            roll.probabilityText,
            roll.conditionText,
            roll.noteText,
          ]),
        ),
      ]);
    }
    function rollAllowsLocation(rule, roll, locationId) {
      return (
        (!rule.locationIds.length || rule.locationIds.includes(locationId)) &&
        (roll.player.locationScope === "any" ||
          roll.player.locationIds.includes(locationId))
      );
    }
    function actorLocations(data, monsterId) {
      const directory = index(data);
      return uniqueEntities(
        [
          ...data.spawns
            .filter((spawn) => spawn.monsterIds.includes(monsterId))
            .flatMap((spawn) => spawn.locationIds),
          ...data.locations
            .filter((location) =>
              (location.monsterIds || []).includes(monsterId),
            )
            .map((location) => location.id),
        ],
        directory.locations,
      );
    }
    function dropCohorts(
      data,
      rule,
      selectedRolls,
      targetMonsterIds = null,
      locationId = null,
    ) {
      const directory = index(data);
      const actors = [
        ...new Set(selectedRolls.flatMap((roll) => roll.player.monsterIds)),
      ].filter(
        (id) =>
          directory.monsters.has(id) &&
          (targetMonsterIds === null || targetMonsterIds.includes(id)),
      );
      const regional = !rule.monsterIds.length && rule.locationIds.length > 0;
      const groups = [];
      function add(rolls, monsterId, location) {
        if (!rolls.length) {
          return;
        }
        const branch = rolls[0].player.scopeRuleId;
        let group = groups.find(
          (value) =>
            value.scopeRuleId === branch &&
            value.rawRolls.length === rolls.length &&
            value.rawRolls.every((roll) => rolls.includes(roll)),
        );
        if (!group) {
          group = { scopeRuleId: branch, rawRolls: rolls, sourceRows: [] };
          groups.push(group);
        }
        const id = location?.id ?? null;
        let source = group.sourceRows.find((value) => value.locationId === id);
        if (!source) {
          source = {
            locationId: id,
            location,
            monsterIds: [],
            monsters: [],
            conditionText: location
              ? ""
              : join([
                  "未收录满足此掉落条件的刷新关联",
                  ...rolls.map((roll) => roll.player.conditionText),
                  "仍受上述条件限制",
                ]),
          };
          group.sourceRows.push(source);
        }
        if (monsterId && !source.monsterIds.includes(monsterId)) {
          source.monsterIds.push(monsterId);
          source.monsters.push(directory.monsters.get(monsterId));
        }
      }
      for (const monsterId of actors) {
        const rolls = selectedRolls.filter((roll) =>
          roll.player.monsterIds.includes(monsterId),
        );
        const branches = [
          ...new Set(rolls.map((roll) => roll.player.scopeRuleId)),
        ];
        const locations =
          locationId === null
            ? actorLocations(data, monsterId)
            : actorLocations(data, monsterId).filter(
                (location) => location.id === locationId,
              );
        for (const branch of branches) {
          const branchRolls = rolls.filter(
            (roll) => roll.player.scopeRuleId === branch,
          );
          const located = new Set();
          for (const location of locations) {
            const local = branchRolls.filter((roll) =>
              rollAllowsLocation(rule, roll, location.id),
            );
            for (const roll of local) {
              located.add(roll);
            }
            add(local, monsterId, location);
          }
          if (locationId === null) {
            add(
              branchRolls.filter((roll) => !located.has(roll)),
              monsterId,
              null,
            );
          }
        }
      }
      if (regional) {
        const rolls = selectedRolls.filter(
          (roll) => !roll.player.monsterIds.length,
        );
        for (const branch of new Set(
          rolls.map((roll) => roll.player.scopeRuleId),
        )) {
          for (const id of rule.locationIds) {
            if (locationId !== null && id !== locationId) {
              continue;
            }
            add(
              rolls.filter(
                (roll) =>
                  roll.player.scopeRuleId === branch &&
                  rollAllowsLocation(rule, roll, id),
              ),
              null,
              directory.locations.get(id),
            );
          }
        }
      }
      for (const group of groups) {
        for (const source of group.sourceRows) {
          source.monsterIds.sort();
          source.monsters.sort(
            (a, b) =>
              source.monsterIds.indexOf(a.id) - source.monsterIds.indexOf(b.id),
          );
          source.id = JSON.stringify([
            "drop-source",
            rule.id,
            group.scopeRuleId,
            source.locationId,
            source.monsterIds,
          ]);
        }
        group.sourceRows.sort((a, b) =>
          String(a.locationId).localeCompare(String(b.locationId)),
        );
        group.id = JSON.stringify([
          "drop-cohort",
          rule.id,
          group.scopeRuleId,
          group.sourceRows.map((source) => [
            source.locationId,
            source.monsterIds,
          ]),
        ]);
      }
      return groups;
    }
    function dropPresentation(
      data,
      rule,
      selectedRolls = rule.rolls,
      targetMonsterIds = null,
      locationId = null,
    ) {
      if (
        (targetMonsterIds !== null && !Array.isArray(targetMonsterIds)) ||
        (locationId !== null && typeof locationId !== "string")
      ) {
        throw new TypeError("Explicit native monster/location scope required");
      }
      const player = rule.player;
      const rolls = selectedRolls.map((roll) => ({
        roll,
        quantityText: rewardQuantityText(roll),
        probabilityText: rewardProbabilityText(roll),
        conditionText: roll.player.conditionText,
        noteText: roll.player.noteText,
      }));
      const displayRolls = [];
      for (const cohort of dropCohorts(
        data,
        rule,
        selectedRolls,
        targetMonsterIds,
        locationId,
      )) {
        const summaries = Probability.independentRewards(cohort.rawRolls);
        const seen = new Set();
        const entries = rolls.filter((entry) =>
          cohort.rawRolls.includes(entry.roll),
        );
        const monsterIds = [
          ...new Set(cohort.sourceRows.flatMap((source) => source.monsterIds)),
        ];
        function append(value) {
          displayRolls.push({
            ...value,
            monsterIds,
            sourceRows: cohort.sourceRows,
            scopeRuleId: cohort.scopeRuleId,
            cohortId: cohort.id,
            locationRestricted:
              rule.locationIds.length > 0 ||
              value.rawRolls.some(
                (roll) => roll.player.locationScope === "only",
              ),
          });
        }
        for (const entry of entries) {
          const raw = entry.roll;
          const independent = raw.player.independenceGroupId;
          const configured = raw.player.configuredOutcomeId;
          const itemId = raw.itemId || null;
          const item = itemId ? index(data).items.get(itemId) || null : null;
          const summary = independent
            ? summaries.find(
                (value) =>
                  value.groupId === independent && value.itemId === itemId,
              )
            : null;
          if (summary && summary.rollCount > 1) {
            const key = JSON.stringify(["independent", independent, itemId]);
            if (seen.has(key)) {
              continue;
            }
            seen.add(key);
            const members = entries.filter(
              (value) =>
                value.roll.itemId === itemId &&
                value.roll.player.independenceGroupId === independent,
            );
            append({
              itemId,
              item,
              mechanism: { kind: "independent", ...summary },
              quantityText:
                summary.maxQuantity == null
                  ? "数量不固定"
                  : "最多" + summary.maxQuantity + "个",
              probabilityText:
                summary.probabilityAtLeastOne == null
                  ? "概率不固定"
                  : "至少获得1个：" +
                    statText(summary.probabilityAtLeastOne, "probability"),
              conditionText: joinDisplay(
                members.map((value) => value.conditionText),
              ),
              noteText: joinDisplay([
                summary.rollCount + "次独立判定",
                ...members.map((value) => value.noteText),
              ]),
              rawRolls: members.map((value) => value.roll),
            });
            continue;
          }
          if (configured) {
            const key = JSON.stringify(["configured", configured, itemId]);
            if (seen.has(key)) {
              continue;
            }
            seen.add(key);
            const members = entries.filter(
              (value) =>
                value.roll.itemId === itemId &&
                value.roll.player.configuredOutcomeId === configured,
            );
            if (
              members.some(
                (value) =>
                  value.roll.player.configuredQuantity !==
                  raw.player.configuredQuantity,
              )
            ) {
              throw new TypeError(
                "Inconsistent native configured item quantity: " + configured,
              );
            }
            append({
              itemId,
              item,
              mechanism: {
                kind: "configured",
                quantity: raw.player.configuredQuantity,
              },
              quantityText: raw.player.configuredQuantity + "个（该候选配置）",
              probabilityText: "选中该候选时",
              conditionText: joinDisplay(
                members.map((value) => value.conditionText),
              ),
              noteText: joinDisplay(members.map((value) => value.noteText)),
              rawRolls: members.map((value) => value.roll),
            });
            continue;
          }
          if (
            rule.id === "MineShaft:monsterDrop:override" &&
            cohort.scopeRuleId?.startsWith(
              "MineShaft:getSpecialItemForThisMineLevel:",
            )
          ) {
            const key = JSON.stringify(["single-selection", itemId]);
            if (seen.has(key)) {
              continue;
            }
            seen.add(key);
            const members = entries.filter(
              (value) => value.roll.itemId === itemId,
            );
            append({
              itemId,
              item,
              mechanism: {
                kind: "native-pool",
                ruleId: rule.id,
                rawSlots: members.length,
              },
              quantityText: "1个",
              probabilityText: entry.probabilityText,
              conditionText: joinDisplay(
                members.map((value) => value.conditionText),
              ),
              noteText: joinDisplay([
                ...members.map((value) => value.noteText),
                members.length > 1
                  ? "候选池中有" +
                    members.length +
                    "个对应槽位，提高抽取权重；同次只获得1个"
                  : "同次只抽取1个候选物品",
              ]),
              rawRolls: members.map((value) => value.roll),
            });
            continue;
          }
          append({
            itemId,
            item,
            mechanism: { kind: "native", ruleId: rule.id },
            quantityText: entry.quantityText,
            probabilityText: entry.probabilityText,
            conditionText: entry.conditionText,
            noteText: entry.noteText,
            rawRolls: [raw],
          });
        }
      }
      return {
        id: rule.id,
        rule,
        scope: player.scope,
        kind: player.kind,
        playerLabel: player.label,
        conditionText: player.conditionText,
        noteText: player.noteText,
        ruleText: join([player.label, player.noteText]),
        rolls,
        displayRolls,
      };
    }
    function bindDropPresentation(data, rule, value, locationId = null) {
      let presentation = null;
      Object.defineProperty(value, "presentation", {
        get: () =>
          presentation ??
          (presentation = dropPresentation(
            data,
            rule,
            value.rolls,
            value.monsters.map((monster) => monster.id),
            locationId,
          )),
      });
      return value;
    }
    function spawnMatchesSources(spawn, sources) {
      return sources.some(
        (source) =>
          source.locationId !== null &&
          spawn.locationIds.includes(source.locationId) &&
          spawn.monsterIds.some((id) => source.monsterIds.includes(id)),
      );
    }
    function itemSources(data, itemId) {
      const directory = index(data);
      if (directory.itemSources.has(itemId)) {
        return directory.itemSources.get(itemId);
      }
      const item = directory.items.get(itemId);
      if (!item) {
        return null;
      }
      const equipment = directory.equipmentByItem.get(itemId);
      const direct = equipment
        ? equipment.acquisitions
        : item.acquisitions || [];
      const drops = data.drops.flatMap((rule) => {
        const rolls = rule.rolls.filter((roll) => roll.itemId === itemId);
        const cohorts = dropCohorts(data, rule, rolls);
        if (!cohorts.length) {
          return [];
        }
        const sourceRows = cohorts.flatMap((cohort) => cohort.sourceRows);
        const monsters = uniqueEntities(
          sourceRows.flatMap((source) => source.monsterIds),
          directory.monsters,
        );
        const locations = uniqueEntities(
          sourceRows.flatMap((source) =>
            source.locationId ? [source.locationId] : [],
          ),
          directory.locations,
        );
        const spawns = data.spawns.filter((spawn) =>
          spawnMatchesSources(spawn, sourceRows),
        );
        return [
          bindDropPresentation(data, rule, {
            rule,
            rolls,
            monsters,
            locations,
            spawns,
            cohorts,
          }),
        ];
      });
      const operations = data.operations.filter((operation) =>
        operation.results.some((result) => result.itemId === itemId),
      );
      const operationSources = operations.map((operation) => {
        const results = operation.results.filter(
          (result) => result.itemId === itemId,
        );
        const resultIds = new Set(results.map((result) => result.id));
        const requirements = new Map();
        for (const group of operation.inputGroups || []) {
          for (const choice of group.choices) {
            if (choice.resultIds.some((id) => resultIds.has(id))) {
              for (const requirement of [
                group.unlockRequirement,
                choice.unlockRequirement,
              ]) {
                if (requirement !== null) {
                  const skill = directory.skills.get(requirement.skillId);
                  requirements.set(
                    JSON.stringify([requirement.skillId, requirement.level]),
                    {
                      ...requirement,
                      skillName: skill.name,
                      text: skill.name + " " + requirement.level + "级",
                    },
                  );
                }
              }
            }
          }
        }
        return {
          operationId: operation.id,
          operation,
          results,
          unlockRequirements: [...requirements.values()],
        };
      });
      const rewards = data.slayerRewards.filter(
        (reward) => reward.rewardItemId === itemId,
      );
      const known =
        direct.length || drops.length || operations.length || rewards.length;
      const statusText = known
        ? ""
        : equipment
          ? equipment.acquisitionStatusText
          : item.acquisitionStatusText;
      const groups = new Map();
      for (const source of drops) {
        const locationIds = [
          ...new Set(
            source.cohorts.flatMap((cohort) =>
              cohort.sourceRows.map((row) => row.locationId),
            ),
          ),
        ];
        for (const locationId of locationIds) {
          const matching = source.cohorts.filter((cohort) =>
            cohort.sourceRows.some((row) => row.locationId === locationId),
          );
          const sourceRows = matching.flatMap((cohort) =>
            cohort.sourceRows.filter((row) => row.locationId === locationId),
          );
          const rolls = [
            ...new Set(matching.flatMap((cohort) => cohort.rawRolls)),
          ];
          const monsters = uniqueEntities(
            sourceRows.flatMap((row) => row.monsterIds),
            directory.monsters,
          );
          const location =
            locationId === null ? null : directory.locations.get(locationId);
          const id = location ? "location:" + location.id : "unlocated";
          if (!groups.has(id)) {
            groups.set(id, { id, location, sources: [] });
          }
          groups.get(id).sources.push(
            bindDropPresentation(
              data,
              source.rule,
              {
                rule: source.rule,
                rolls,
                monsters,
                spawns: source.spawns.filter(
                  (spawn) =>
                    locationId !== null &&
                    spawn.locationIds.includes(locationId),
                ),
                sourceRows,
              },
              locationId,
            ),
          );
        }
      }
      const dropGroups = [...groups.values()];
      const dropLocations = dropGroups.flatMap((group) =>
        group.location ? [group.location] : [],
      );
      const dropAreas = [
        ...new Map(
          dropLocations.map(
            (location) =>
              dropAreaLabels[location.id] || [location.id, location.name],
          ),
        ).values(),
      ];
      const kindLabels = {
        shop: "商店购买",
        crafting: "制作",
        tailoring: "裁缝",
        "fishing-treasure": "钓鱼宝箱",
        "hidden-interaction": "隐藏互动",
        "recipe-shop": "配方购买",
      };
      const directLabels = [
        ...new Set(
          direct.map((source) => kindLabels[source.kind] || "其他已收录渠道"),
        ),
      ];
      const dropSummary = !drops.length
        ? ""
        : dropAreas.length
          ? dropAreas.slice(0, 2).join("和") +
            (dropAreas.length > 2 ? "等地点" : "") +
            "怪物掉落"
          : "怪物掉落（地点待补充）";
      const summary =
        join([
          ...directLabels,
          dropSummary,
          ...new Set(operations.map((operation) => operation.name)),
          rewards.length ? "讨伐奖励" : "",
        ]) || statusText;
      const searchTerms = [
        ...direct.flatMap((source) => [
          ...factSearchTerms(source),
          ...(source.materials || []).flatMap((material) => [
            material.text,
            ...(material.itemIds || []).map((id) => itemName(data, id)),
          ]),
        ]),
        ...drops.flatMap((source) => [
          ...source.monsters.map((monster) => monster.name),
          ...source.locations.map((location) => location.name),
          ...factSearchTerms({ ...source.rule, rolls: source.rolls }),
          ...source.rolls.map((roll) => dropRollText(data, roll)),
          ...source.spawns.flatMap((spawn) =>
            factSearchTerms({
              ...spawn,
              choices: spawn.choices.filter((choice) =>
                source.monsters.some(
                  (monster) => monster.id === choice.monsterId,
                ),
              ),
            }),
          ),
        ]),
        ...operationSources.flatMap((source) => [
          ...factSearchTerms(source.operation),
          ...source.results.flatMap(factSearchTerms),
          ...source.unlockRequirements.map((requirement) => requirement.text),
        ]),
        ...rewards.flatMap((reward) => [
          reward.name,
          reward.rewardText,
          reward.unlockText,
          reward.conditionText,
        ]),
      ].filter(Boolean);
      const value = {
        direct,
        drops,
        dropGroups,
        operations,
        operationSources,
        rewards,
        statusText,
        summary,
        searchTerms,
      };
      let rewardRows = null;
      Object.defineProperty(value, "rewardRows", {
        enumerable: true,
        get: () =>
          rewardRows ??
          (rewardRows = rewardRowsFromLinks(
            data,
            ["item", itemId],
            drops.map((source) => ({
              id: source.rule.id,
              rule: source.rule,
              rolls: source.rolls,
              monsters: source.monsters,
            })),
          )),
      });
      directory.itemSources.set(itemId, value);
      return value;
    }
    function spawnText(data, spawn) {
      return join([
        join(spawn.monsterIds.map((id) => index(data).monsters.get(id)?.name)),
        spawn.methodText,
        spawn.countText,
        spawn.probabilityText,
        spawn.timingText,
        ...spawn.choices.map((choice) =>
          join([
            index(data).monsters.get(choice.monsterId)?.name,
            choice.weight == null ? null : "候选权重 " + choice.weight,
            choice.variantText,
            ...Object.entries(choice.stats || {})
              .filter(([, value]) => value != null)
              .map(
                ([id, value]) =>
                  (D.statLabels[id] || id) +
                  " " +
                  statText(value, choice.statsUnits?.[id]),
              ),
            choice.conditionText,
          ]),
        ),
        spawn.conditionText,
      ]);
    }
    function equipmentRow(data, equipment) {
      const item = index(data).items.get(equipment.itemId);
      const stats = equipment.stats;
      const min = stats.minDamage;
      const max = stats.maxDamage;
      const acquisitionInfo = itemSources(data, equipment.itemId);
      return {
        id: equipment.id,
        kind: "item",
        entityId: equipment.itemId,
        record: equipment,
        item,
        category: equipment.categoryId,
        name: item?.name || equipment.name,
        icon: item?.icon || null,
        pack: equipment.pack,
        source: sourceText(data, equipment),
        stats,
        weaponTypeId: D.weaponTypeId(equipment),
        slotId: equipment.slot,
        slot:
          equipment.slotText || D.slotLabels[equipment.slot] || equipment.slot,
        hasExtraAttributes: D.equipmentHasExtraAttributes(equipment),
        damageRange:
          min == null || max == null
            ? null
            : min === max
              ? String(min)
              : min + "–" + max,
        effects:
          join(
            equipment.effects
              .filter((effect) => effect.overview !== false)
              .map((effect) => effect.summary || effect.text),
          ) ||
          equipment.effectSummary ||
          "—",
        specialAction: equipment.specialAction?.summary || "—",
        mechanism: equipment.usageSummary || "—",
        acquisition: acquisitionInfo.summary,
        acquisitionInfo,
        effectIds: D.equipmentFilterIds(equipment),
        searchTerms: [
          ...factSearchTerms(equipment),
          ...(item ? factSearchTerms(item) : []),
          equipment.specialAction?.text,
          ...acquisitionInfo.searchTerms,
        ].filter(Boolean),
      };
    }
    const entityPreview = (records) => ({
      entries: records.slice(0, 3),
      total: records.length,
    });
    function promoteEntityPreview(records, selectedId = "", search = "") {
      if (!Array.isArray(records) || typeof selectedId !== "string") {
        throw new TypeError("Explicit records and native selected ID required");
      }
      const ordered = Search.prioritize(records, search, (record) =>
        [record.name, record.nativeName, record.description]
          .filter(Boolean)
          .join("\n"),
      );
      const selected = selectedId
        ? ordered.find((record) => record.id === selectedId)
        : null;
      return entityPreview(
        selected
          ? [selected, ...ordered.filter((record) => record.id !== selectedId)]
          : ordered,
      );
    }
    function searchMatchRow(row, search, columns) {
      const text = Search.matchContext(
        row.searchTerms || [],
        search,
        columns
          .map((column) => column.getValue(row))
          .filter((value) => typeof value === "string"),
      );
      return text ? { ...row, searchMatchText: text } : row;
    }
    function queryOverviewRow(
      data,
      row,
      {
        rewardItemId = "",
        monsterId = "",
        locationId = null,
        search = "",
        visibleColumns = null,
      } = {},
    ) {
      const tableId =
        row.kind === "item"
          ? "equipment:" + row.category
          : row.kind === "monster"
            ? "monsters:catalogue"
            : row.kind === "slayer"
              ? "monsters:slayer"
              : row.kind === "location"
                ? "locations:catalogue"
                : row.kind === "skill"
                  ? "skills:catalogue"
                  : row.kind === "operation"
                    ? "forging:" + row.record.primaryView
                    : null;
      const columns =
        visibleColumns ||
        (tableId
          ? D.columns(tableId).filter((column) => column.defaultVisible)
          : []);
      const complete = (value) => searchMatchRow(value, search, columns);
      if (row.reforge && Search.normalize(search)) {
        const preview = reforgeOutcomePreview(row.reforge, search);
        return complete({
          ...row,
          results: preview.text,
          resultPreview: preview,
        });
      }
      if (row.kind === "skill" && Search.normalize(search)) {
        const overview = skillBranchOverview(row.progression, search);
        return complete({
          ...row,
          branchOverview: overview,
          ...skillBranchColumns(overview),
        });
      }
      if (
        !["monster", "location"].includes(row.kind) ||
        (!rewardItemId &&
          !monsterId &&
          (locationId === null || locationId === "all") &&
          !Search.normalize(search))
      ) {
        return complete(row);
      }
      const result = Object.defineProperties(
        {},
        Object.getOwnPropertyDescriptors(row),
      );
      const locationSelected =
        locationId !== null && locationId !== "all" ? locationId : "";
      const relations =
        row.kind === "monster" && locationSelected
          ? monsterLocationRelations(data, row.entityId, locationSelected)
          : row.relations;
      if (
        row.kind === "monster" &&
        (locationSelected || Search.normalize(search))
      ) {
        result.locations = previewText(
          promoteEntityPreview(
            row.relations.locations,
            locationSelected,
            search,
          ),
          "处",
          "当前资料中未收录刷新地点",
        );
      }
      if (row.kind === "location" && (monsterId || Search.normalize(search))) {
        result.monsters = previewText(
          promoteEntityPreview(row.relations.monsters, monsterId, search),
          "种怪物",
          "当前资料中未收录出现规则",
        );
      }
      const rewardRelations =
        row.kind === "location" && monsterId
          ? monsterLocationRelations(data, monsterId, row.entityId)
          : relations;
      const selectedReward =
        rewardItemId &&
        rewardRelations?.dropItems.some((item) => item.id === rewardItemId);
      const matchedReward =
        Search.normalize(search) &&
        rewardRelations?.dropItems.some((item) =>
          Search.matches(
            [item.name, item.nativeName, item.description].join("\n"),
            search,
          ),
        );
      if (selectedReward || matchedReward) {
        const preview = {
          ...promoteEntityPreview(
            rewardRelations.dropItems,
            rewardItemId,
            search,
          ),
          ruleCount: rewardRelations.drops.length,
        };
        result.rewardPreview = preview;
        result.drops = join([
          preview.entries.map((item) => item.name).join("、"),
          rewardSummaryText(rewardRelations.rewardSummary),
        ]);
      }
      return complete(result);
    }
    const { comparisonDifferences } =
      typeof module === "object" && module.exports
        ? require("../../../core/domains/equipment/comparison.js")
        : globalThis.GuideEquipmentComparison;
    function uniqueEntities(ids, directory) {
      return [...new Set(ids)].map((id) => directory.get(id)).filter(Boolean);
    }
    function relationProjection(
      data,
      {
        spawns,
        monsters,
        locations,
        monsterDrops,
        regionalDrops,
        record,
        locationId = null,
        selectedDropLinks = null,
      },
    ) {
      const directory = index(data);
      const dropIds = new Set(
        [...monsterDrops, ...regionalDrops].map((drop) => drop.id),
      );
      const subjects = new Set(monsters.map((monster) => monster.id));
      const candidates = data.drops.filter((drop) => dropIds.has(drop.id));
      const dropLinks =
        selectedDropLinks === null
          ? candidates.flatMap((drop) => {
              const regional =
                !drop.monsterIds.length && drop.locationIds.length > 0;
              const rolls = drop.rolls.filter(
                (roll) =>
                  (roll.player.monsterIds.some((id) => subjects.has(id)) ||
                    (regional && !roll.player.monsterIds.length)) &&
                  (locationId === null ||
                    rollAllowsLocation(drop, roll, locationId)),
              );
              if (drop.rolls.length && !rolls.length) {
                return [];
              }
              const ids = rolls.length
                ? rolls.flatMap((roll) => roll.player.monsterIds)
                : drop.monsterIds;
              return [
                bindDropPresentation(
                  data,
                  drop,
                  {
                    id: drop.id,
                    rule: drop,
                    rolls,
                    monsters: uniqueEntities(
                      ids.filter((id) => subjects.has(id)),
                      directory.monsters,
                    ),
                    locations:
                      locationId === null
                        ? uniqueEntities(drop.locationIds, directory.locations)
                        : locations,
                  },
                  locationId,
                ),
              ];
            })
          : selectedDropLinks;
      const relevant = new Set(dropLinks.map((entry) => entry.id));
      const drops = candidates.filter((drop) => relevant.has(drop.id));
      const dropItems = uniqueEntities(
        dropLinks.flatMap((entry) =>
          entry.rolls.flatMap((roll) => (roll.itemId ? [roll.itemId] : [])),
        ),
        directory.items,
      );
      return {
        spawns,
        monsters,
        locations,
        locationId,
        monsterDrops: monsterDrops.filter((drop) => relevant.has(drop.id)),
        regionalDrops: regionalDrops.filter((drop) => relevant.has(drop.id)),
        drops,
        dropItems,
        dropLinks,
        rewardSummary: rewardSummaryFromLinks(data, dropLinks),
        previews: {
          monsters: entityPreview(monsters),
          locations: entityPreview(locations),
          drops: { ...entityPreview(dropItems), ruleCount: drops.length },
        },
        spawnStatusText: spawns.length
          ? ""
          : record.spawnStatusText || "当前资料中未收录出现规则",
        dropStatusText: drops.length
          ? ""
          : record.dropStatusText || "当前资料中未收录掉落规则",
      };
    }
    function attachMonsterRewards(data, id, result, owner) {
      let rewardRows = null;
      let specificRewardRows = null;
      let commonRewardRows = null;
      Object.defineProperties(result, {
        rewardRows: {
          enumerable: true,
          get: () =>
            rewardRows ??
            (rewardRows = rewardRowsProjection(data, id, result, owner)),
        },
        specificRewardRows: {
          enumerable: true,
          get: () =>
            specificRewardRows ??
            (specificRewardRows = scopeRewardRows(
              owner,
              result.rewardRows,
              "specific",
            )),
        },
        commonRewardRows: {
          enumerable: true,
          get: () =>
            commonRewardRows ??
            (commonRewardRows = scopeRewardRows(
              owner,
              result.rewardRows,
              "common",
            )),
        },
      });
      return result;
    }
    function monsterAppearance(data, id) {
      const directory = index(data);
      if (!directory.monsters.has(id)) {
        throw new TypeError("Unknown combat monster: " + id);
      }
      const spawns = data.spawns.filter(
        (row) =>
          row.monsterIds.includes(id) ||
          row.choices.some((choice) => choice.monsterId === id),
      );
      const ids = new Set(spawns.flatMap((row) => row.locationIds));
      const locations = data.locations.filter(
        (row) => row.monsterIds.includes(id) || ids.has(row.id),
      );
      return { monsterId: id, spawns, locations };
    }
    function monsterRelations(data, id) {
      const directory = index(data);
      if (directory.monsterRelations.has(id)) {
        return directory.monsterRelations.get(id);
      }
      const monster = directory.monsters.get(id);
      if (!monster) {
        throw new TypeError("Unknown combat monster: " + id);
      }
      const spawns = data.spawns.filter((spawn) =>
        spawn.monsterIds.includes(id),
      );
      const locations = actorLocations(data, id);
      const monsterDrops = data.drops.filter(
        (drop) =>
          drop.monsterIds.includes(id) &&
          (!drop.rolls.length ||
            drop.rolls.some((roll) => roll.player.monsterIds.includes(id))),
      );
      const result = attachMonsterRewards(
        data,
        id,
        relationProjection(data, {
          spawns,
          monsters: [monster],
          locations,
          monsterDrops,
          regionalDrops: [],
          record: monster,
        }),
        ["monster", id],
      );
      let spawnRows = null;
      Object.defineProperty(result, "spawnRows", {
        enumerable: true,
        get: () =>
          spawnRows ?? (spawnRows = spawnRowsProjection(data, id, result)),
      });
      directory.monsterRelations.set(id, result);
      return result;
    }
    function monsterLocationRelations(data, monsterId, locationId) {
      const directory = index(data);
      const key = JSON.stringify([monsterId, locationId]);
      if (directory.monsterLocationRelations.has(key)) {
        return directory.monsterLocationRelations.get(key);
      }
      const monster = directory.monsters.get(monsterId);
      const location = directory.locations.get(locationId);
      if (
        !monster ||
        !location ||
        !actorLocations(data, monsterId).some(
          (value) => value.id === locationId,
        )
      ) {
        return null;
      }
      const spawns = data.spawns.filter(
        (spawn) =>
          spawn.monsterIds.includes(monsterId) &&
          spawn.locationIds.includes(locationId),
      );
      const monsterDrops = data.drops.filter(
        (drop) =>
          drop.monsterIds.includes(monsterId) &&
          (!drop.locationIds.length || drop.locationIds.includes(locationId)),
      );
      const result = attachMonsterRewards(
        data,
        monsterId,
        relationProjection(data, {
          spawns,
          monsters: [monster],
          locations: [location],
          monsterDrops,
          regionalDrops: [],
          record: monster,
          locationId,
        }),
        ["monster", monsterId, "location", locationId],
      );
      directory.monsterLocationRelations.set(key, result);
      return result;
    }
    function monsterUnlocatedRelations(data, monsterId) {
      const directory = index(data);
      if (directory.monsterUnlocatedRelations.has(monsterId)) {
        return directory.monsterUnlocatedRelations.get(monsterId);
      }
      const monster = directory.monsters.get(monsterId);
      if (!monster) {
        return null;
      }
      const links = monsterRelations(data, monsterId).dropLinks.flatMap(
        (link) => {
          const rolls = [
            ...new Set(
              dropCohorts(data, link.rule, link.rolls, [monsterId])
                .filter((cohort) =>
                  cohort.sourceRows.some(
                    (source) =>
                      source.locationId === null &&
                      source.monsterIds.includes(monsterId),
                  ),
                )
                .flatMap((cohort) => cohort.rawRolls),
            ),
          ];
          return rolls.length
            ? [
                bindDropPresentation(data, link.rule, {
                  id: link.rule.id,
                  rule: link.rule,
                  rolls,
                  monsters: [monster],
                  locations: [],
                }),
              ]
            : [];
        },
      );
      const drops = links.map((link) => link.rule);
      const spawns = data.spawns.filter(
        (spawn) =>
          spawn.monsterIds.includes(monsterId) &&
          !spawn.locationIds.some((id) => directory.locations.has(id)),
      );
      const result = attachMonsterRewards(
        data,
        monsterId,
        relationProjection(data, {
          spawns,
          monsters: [monster],
          locations: [],
          monsterDrops: drops,
          regionalDrops: [],
          record: monster,
          selectedDropLinks: links,
        }),
        ["monster", monsterId, "unlocated"],
      );
      result.spawnStatusText = "当前资料中未收录满足这些规则的具体地点。";
      directory.monsterUnlocatedRelations.set(monsterId, result);
      return result;
    }
    function locationScopeRelations(
      data,
      locationId,
      monsterId = "",
      sourceKind = "range",
    ) {
      const directory = index(data);
      if (sourceKind === "range") {
        return monsterId
          ? monsterLocationRelations(data, monsterId, locationId)
          : locationRelations(data, locationId);
      }
      if (sourceKind === "monster") {
        return monsterId
          ? monsterLocationRelations(data, monsterId, locationId)
          : null;
      }
      if (!["regional", "empty"].includes(sourceKind)) {
        throw new TypeError("Explicit native location source kind required");
      }
      const key = JSON.stringify([locationId, sourceKind]);
      if (directory.locationScopes.has(key)) {
        return directory.locationScopes.get(key);
      }
      const location = directory.locations.get(locationId);
      if (!location) {
        return null;
      }
      const base = locationRelations(data, locationId);
      const drops = sourceKind === "regional" ? base.regionalDrops : [];
      const links =
        sourceKind === "regional"
          ? base.dropLinks.filter((link) => !link.rule.monsterIds.length)
          : [];
      const result = relationProjection(data, {
        spawns: [],
        monsters: [],
        locations: [location],
        monsterDrops: [],
        regionalDrops: drops,
        record: location,
        locationId,
        selectedDropLinks: links,
      });
      const owner = ["location", locationId, sourceKind];
      let all = null;
      let specific = null;
      let common = null;
      Object.defineProperties(result, {
        rewardRows: {
          enumerable: true,
          get: () =>
            all ?? (all = rewardRowsFromLinks(data, owner, links, locationId)),
        },
        specificRewardRows: {
          enumerable: true,
          get: () =>
            specific ??
            (specific = scopeRewardRows(owner, result.rewardRows, "specific")),
        },
        commonRewardRows: {
          enumerable: true,
          get: () =>
            common ??
            (common = scopeRewardRows(owner, result.rewardRows, "common")),
        },
      });
      directory.locationScopes.set(key, result);
      return result;
    }
    function monsterDetailRelations(data, monsterId, locationId = null) {
      if (
        typeof monsterId !== "string" ||
        (locationId !== null && typeof locationId !== "string")
      ) {
        throw new TypeError(
          "Native monster and optional location IDs required",
        );
      }
      const directory = index(data);
      if (
        !directory.monsters.has(monsterId) ||
        (locationId !== null && !directory.locations.has(locationId))
      ) {
        return null;
      }
      const key = JSON.stringify([monsterId, locationId]);
      if (directory.monsterDetailRelations.has(key)) {
        return directory.monsterDetailRelations.get(key);
      }
      const relations =
        locationId === null
          ? monsterRelations(data, monsterId)
          : monsterLocationRelations(data, monsterId, locationId);
      const result = {
        status: relations ? "found" : "empty",
        monsterId,
        locationId,
        location:
          locationId === null ? null : directory.locations.get(locationId),
        relations,
        locations: relations ? relations.locations : [],
        spawnStatusText: relations
          ? relations.spawnStatusText
          : "当前资料中未收录该怪物在此地点的刷新规则",
      };
      let spawnRows = null;
      Object.defineProperty(result, "spawnRows", {
        enumerable: true,
        get: () =>
          spawnRows ??
          (spawnRows = relations
            ? (locationId === null
                ? relations.spawnRows
                : spawnRowsProjection(data, monsterId, relations).filter(
                    (row) => row.locationId === locationId,
                  )
              ).map((row) => {
                const rewards =
                  row.locationId === null
                    ? monsterUnlocatedRelations(data, monsterId)
                    : monsterLocationRewardSummary(
                        data,
                        monsterId,
                        row.locationId,
                      );
                return {
                  ...row,
                  monsterId,
                  sourceKind: row.locationId === null ? "unlocated" : "monster",
                  rewardSummary: rewards.rewardSummary,
                  rewardStatusText:
                    rewards.rewardStatusText || rewards.dropStatusText,
                };
              })
            : []),
      });
      directory.monsterDetailRelations.set(key, result);
      return result;
    }
    function monsterSpawnRows(data, monsterId) {
      return monsterDetailRelations(data, monsterId)?.spawnRows ?? null;
    }
    function monsterDetailQuery(
      data,
      monsterId,
      { locationId = null, rewardItemId = "", sourceKind = "range" } = {},
    ) {
      if (
        typeof monsterId !== "string" ||
        (locationId !== null && typeof locationId !== "string") ||
        typeof rewardItemId !== "string" ||
        !["range", "monster", "unlocated"].includes(sourceKind)
      ) {
        throw new TypeError(
          "Native monster, explicit source scope, optional location and single reward required",
        );
      }
      const directory = index(data);
      if (
        !directory.monsters.has(monsterId) ||
        (locationId !== null && !directory.locations.has(locationId)) ||
        (rewardItemId && !directory.items.has(rewardItemId)) ||
        (sourceKind === "monster" && locationId === null) ||
        (sourceKind === "unlocated" && locationId !== null)
      ) {
        return null;
      }
      const key = JSON.stringify([
        monsterId,
        locationId,
        rewardItemId,
        sourceKind,
      ]);
      if (directory.monsterQueries.has(key)) {
        return directory.monsterQueries.get(key);
      }
      const full = monsterRelations(data, monsterId);
      const base =
        sourceKind === "unlocated"
          ? null
          : monsterDetailRelations(data, monsterId, locationId);
      const relations =
        sourceKind === "unlocated"
          ? monsterUnlocatedRelations(data, monsterId)
          : base.relations;
      const groups = relations
        ? rewardGroupsFromLinks(
            data,
            ["monster", monsterId, sourceKind, locationId],
            relations.dropLinks,
          )
        : [];
      const availableSpawns =
        sourceKind === "unlocated"
          ? spawnRowsProjection(data, monsterId, relations).map((row) => ({
              ...row,
              monsterId,
              sourceKind: "unlocated",
              rewardSummary: relations.rewardSummary,
              rewardStatusText: relations.dropStatusText,
            }))
          : base.spawnRows;
      const unlocated =
        rewardItemId && availableSpawns.some((row) => row.locationId === null)
          ? monsterUnlocatedRelations(data, monsterId).dropItems.some(
              (item) => item.id === rewardItemId,
            )
          : false;
      const spawnRows = availableSpawns.filter(
        (row) =>
          !rewardItemId ||
          (row.locationId === null
            ? unlocated
            : monsterLocationRewardSummary(
                data,
                monsterId,
                row.locationId,
              ).rewardItemIds.includes(rewardItemId)),
      );
      const result = {
        monsterId,
        monster: directory.monsters.get(monsterId),
        locationId,
        location:
          locationId === null ? null : directory.locations.get(locationId),
        rewardItemId,
        sourceKind,
        rewardSummary: rewardItemId
          ? summarizeRewardGroups(
              groups.filter(
                (row) => row.kind === "item" && row.itemId === rewardItemId,
              ),
            )
          : relations
            ? relations.rewardSummary
            : summarizeRewardGroups([]),
        hasUnlocated:
          !full.locations.length ||
          monsterUnlocatedRelations(data, monsterId).drops.length > 0 ||
          monsterUnlocatedRelations(data, monsterId).spawns.length > 0,
        locationChoices: monsterChoices(data, full.locations),
        rewardChoices: rewardChoices(data, groups),
        spawnRows,
        relations,
        spawnStatusText: spawnRows.length
          ? ""
          : sourceKind === "unlocated"
            ? "当前资料中未收录满足这些规则的具体地点。"
            : rewardItemId
              ? "当前条件没有匹配的已收录刷新地点。"
              : base.spawnStatusText,
        dropStatusText: relations
          ? relations.dropStatusText
          : "当前资料中未收录该怪物在此地点的奖励。",
      };
      const selected = (scope) => {
        const rows = relations
          ? scope === "specific"
            ? relations.specificRewardRows
            : scope === "common"
              ? relations.commonRewardRows
              : relations.rewardRows
          : [];
        return rewardItemId
          ? rows.filter(
              (row) => row.kind === "item" && row.itemId === rewardItemId,
            )
          : rows;
      };
      let all = null;
      let specific = null;
      let common = null;
      Object.defineProperties(result, {
        rewardRows: {
          enumerable: true,
          get: () => all ?? (all = selected(null)),
        },
        specificRewardRows: {
          enumerable: true,
          get: () => specific ?? (specific = selected("specific")),
        },
        commonRewardRows: {
          enumerable: true,
          get: () => common ?? (common = selected("common")),
        },
      });
      directory.monsterQueries.set(key, result);
      return result;
    }
    function nativeConditionsText(conditions) {
      const labels = {
        Seasons: "季节",
        WeatherYesterday: "前一日天气",
        WeatherToday: "当天天气",
        WeatherTomorrow: "次日天气",
        GameStateQueries: "原生游戏状态条件",
        CPConditions: "原生内容条件",
        LimitedNumberOfSpawns: "原生生成数量限制",
      };
      const seasons = {
        Spring: "春季",
        Summer: "夏季",
        Fall: "秋季",
        Winter: "冬季",
      };
      const weather = { Rain: "雨天", Storm: "雷雨", GreenRain: "绿雨" };
      const empty = (value) =>
        value == null ||
        (Array.isArray(value) && !value.length) ||
        (typeof value === "object" &&
          !Array.isArray(value) &&
          !Object.keys(value).length);
      const raw = (value) =>
        Array.isArray(value)
          ? value.map(raw).join("、")
          : value && typeof value === "object"
            ? Object.entries(value)
                .map(([key, entry]) => key + " = " + raw(entry))
                .join("；")
            : String(value);
      return join(
        Object.entries(conditions)
          .filter(([, value]) => !empty(value))
          .map(([key, value]) => {
            const enumeration =
              key === "Seasons"
                ? seasons
                : [
                      "WeatherYesterday",
                      "WeatherToday",
                      "WeatherTomorrow",
                    ].includes(key)
                  ? weather
                  : null;
            return (
              (labels[key] || "原生条件 " + key) +
              "：" +
              (enumeration && Array.isArray(value)
                ? value
                    .map((entry) => enumeration[entry] || "原生值 " + entry)
                    .join("、")
                : raw(value))
            );
          }),
      );
    }
    function relationConditionText(rule) {
      return rule.conditions &&
        rule.sourceRefs.includes(
          "combat.rules.semantic.FarmTypeManager.ModEntry+Utility",
        )
        ? nativeConditionsText(rule.conditions)
        : rule.conditionText ||
            (rule.conditions ? nativeConditionsText(rule.conditions) : "");
    }
    function spawnRowsProjection(data, monsterId, relations) {
      const directory = index(data);
      const rows = new Map();
      function group(location) {
        const key = location
          ? JSON.stringify([
              "monster-spawn-location",
              monsterId,
              "location",
              location.id,
            ])
          : JSON.stringify(["monster-spawn-location", monsterId, "unlocated"]);
        if (!rows.has(key)) {
          rows.set(key, {
            id: key,
            locationId: location?.id || null,
            location,
            unresolvedLocationIds: [],
            statusText: location ? "" : "该生成规则未提供已收录地点",
            rules: [],
          });
        }
        return rows.get(key);
      }
      for (const spawn of relations.spawns) {
        const choices = spawn.choices.filter(
          (choice) => choice.monsterId === monsterId,
        );
        const choiceConditions = choices.map((choice) =>
          join([
            choice.variantText,
            ...Object.entries(choice.stats || {})
              .filter(([, value]) => value != null)
              .map(
                ([id, value]) =>
                  (D.statLabels[id] || id) +
                  " " +
                  statText(value, choice.statsUnits?.[id]),
              ),
            choice.conditionText,
          ]),
        );
        const probability = Probability.spawn(
          spawn.probabilityFacts,
          monsterId,
        );
        const probabilityText =
          probability.kind === "weighted-pool"
            ? "单次抽取 " + statText(probability.probability, "probability")
            : probability.kind === "chance-profiles" &&
                probability.profiles.length
              ? join(
                  probability.profiles.map(
                    (profile) =>
                      "条件触发 " +
                      statText(profile.probability, "probability") +
                      (probability.profiles.length > 1 && profile.noteText
                        ? "（" + profile.noteText + "）"
                        : ""),
                  ),
                )
              : "不固定";
        const noteText = join([
          probability.noteText,
          ...(probability.kind === "chance-profiles" &&
          probability.profiles.length === 1
            ? [probability.profiles[0].noteText]
            : []),
        ]);
        const rule = {
          id: spawn.id,
          rule: spawn,
          choices,
          probability,
          probabilityText,
          noteText,
          methodText: join([spawn.name, spawn.methodText]),
          quantityText: spawn.countText || "未提供固定数量",
          conditionText: join([
            spawn.timingText,
            relationConditionText(spawn),
            spawn.description,
            spawn.variantText,
            variantText(spawn),
            ...choiceConditions,
          ]),
        };
        for (const location of uniqueEntities(
          spawn.locationIds,
          directory.locations,
        )) {
          group(location).rules.push(rule);
        }
        const unresolved = spawn.locationIds.filter(
          (id) => !directory.locations.has(id),
        );
        if (!spawn.locationIds.length || unresolved.length) {
          const target = group(null);
          target.rules.push(rule);
          target.unresolvedLocationIds.push(...unresolved);
        }
      }
      return [...rows.values()].map((row) => ({
        ...row,
        unresolvedLocationIds: [...new Set(row.unresolvedLocationIds)],
        ruleCount: row.rules.length,
        summaryProbabilityText: spawnSummaryProbability(row.rules),
        ruleSummaryText: "查看" + row.rules.length + "条规则",
      }));
    }
    function spawnSummaryProbability(rules) {
      if (!rules.length) {
        return "未收录固定概率";
      }
      const probabilities = rules.map((entry) => entry.probability);
      const weighted = probabilities.every(
        (value) => value.kind === "weighted-pool",
      );
      const range = (values, label, qualification) => {
        const unique = [...new Set(values)];
        if (unique.length === 1) {
          return label + statText(unique[0], "probability");
        }
        return (
          label +
          statText(Math.min(...unique), "probability") +
          "–" +
          statText(Math.max(...unique), "probability") +
          "（" +
          qualification +
          "）"
        );
      };
      if (weighted) {
        return range(
          probabilities.map((value) => value.probability),
          "单次抽取 ",
          "依规则",
        );
      }
      if (
        probabilities.length === 1 &&
        probabilities[0].kind === "chance-profiles" &&
        probabilities[0].profiles.length
      ) {
        return range(
          probabilities[0].profiles.map((value) => value.probability),
          "条件触发 ",
          "依条件",
        );
      }
      if (
        probabilities.every(
          (value) =>
            value.kind === "not-fixed" ||
            (value.kind === "chance-profiles" && !value.profiles.length),
        )
      ) {
        return "不固定";
      }
      return "按刷新方式变化";
    }
    function spawnRuleFamily(rule) {
      if (
        rule.sourceRefs.includes(
          "combat.rules.semantic.FarmTypeManager.ModEntry+Generation",
        )
      ) {
        return {
          id: "ftm",
          label: "区域追加生成",
          layout: "table",
          noteText:
            "每行对应一条原生区域规则；概率是该区域条件成立后的单次怪物候选抽取比例。",
        };
      }
      if (
        rule.sourceRefs.includes(
          "combat.rules.runtime.spacechase0.SpaceCore.SpawningGroups",
        )
      ) {
        return {
          id: "spacecore",
          label: "区域进入生成",
          layout: "table",
          noteText:
            "每行对应一个进入动作调用的生成组；各组按自己的候选池安排抽取，可用位置影响实际生成数。",
        };
      }
      if (rule.pack === "V") {
        return {
          id: "native",
          label: "原版地点规则",
          layout: "sections",
          noteText:
            "不同生成方式的条件与概率口径分别说明，不合并为整层或整张地图的遇到率。",
        };
      }
      if (
        rule.sourceRefs.includes(
          "combat.rules.semantic.ModSnS.MonsterLifecycle",
        )
      ) {
        return {
          id: "scripted",
          label: "剧情与挑战生成",
          layout: "sections",
          noteText: "按对应剧情或挑战条件生成，不属于普通怪物权重池。",
        };
      }
      return {
        id: "other",
        label: "其他已收录刷新方式",
        layout: "sections",
        noteText:
          "按每条规则的明确条件分别查看，不假定不同方式共享同一个概率口径。",
      };
    }
    function spawnRegionProjection(rule) {
      const region = rule.region;
      if (!region) {
        return { regionText: "未另列坐标范围", regionDetails: [] };
      }
      const include = region.include;
      const exclude = region.exclude;
      if (
        !Array.isArray(include) ||
        !Array.isArray(exclude) ||
        [...include, ...exclude].some((value) => typeof value !== "string")
      ) {
        throw new TypeError(
          "Explicit native spawn coordinate records required: " + rule.id,
        );
      }
      const regionText = include.length
        ? include.length +
          "组生成区域配置" +
          (exclude.length ? "（含" + exclude.length + "组排除配置）" : "")
        : exclude.length
          ? "地图可用位置，排除" + exclude.length + "组区域配置"
          : "地图内可用位置";
      // The captured author input uses several native coordinate grammars. Their
      // parser is not in this evidence cohort, so never guess endpoints or area.
      const regionDetails = [
        ...include.map((value) => ({
          label: "生成范围",
          text: "地图坐标配置：" + value,
        })),
        ...exclude.map((value) => ({
          label: "排除范围",
          text: "地图坐标配置：" + value,
        })),
      ];
      return { regionText, regionDetails };
    }
    function spawnRuleProjection(monsterId, locationId, entry) {
      const rule = entry.rule;
      const sharedNative =
        spawnRuleFamily(rule).id === "native" && rule.monsterIds.length > 1;
      const profiles = entry.probability.profiles.map((profile) => ({
        id: JSON.stringify([
          "monster-location-spawn-profile",
          monsterId,
          locationId,
          rule.id,
          profile.scopeId,
        ]),
        conditionText: profile.noteText || "满足此规则的生成条件时",
        probabilityText: statText(profile.probability, "probability"),
      }));
      const variants = entry.choices.map((choice) => ({
        monsterId,
        stats: { ...(choice.stats || {}) },
        statsUnits: { ...(choice.statsUnits || {}) },
        weight: choice.weight ?? null,
        appearanceText:
          choice.settings &&
          (typeof choice.settings.Sprite === "string" ||
            typeof choice.settings.Color === "string")
            ? "有独立外观配置"
            : "",
      }));
      return {
        id: JSON.stringify([
          "monster-location-spawn-rule",
          monsterId,
          locationId,
          rule.id,
        ]),
        ruleId: rule.id,
        rule,
        title: rule.methodText,
        conditionScope: sharedNative ? "shared-location-rule" : "targeted-rule",
        conditionText: rule.conditionText,
        methodText: rule.methodText,
        timingText: rule.timingText,
        quantityText: rule.countText || "未单独记录固定数量",
        probabilityText: entry.probabilityText,
        noteText: joinDisplay([
          entry.noteText,
          sharedNative
            ? "这是本地点整体的原生生成规则，说明可能包含其他怪物分支；下方仅列本怪物已证概率，未量化分支不提供固定率。"
            : "",
        ]),
        profiles,
        variants,
        ...spawnRegionProjection(rule),
      };
    }
    function monsterSpawnRules(data, monsterId, locationId) {
      if (
        typeof monsterId !== "string" ||
        (locationId !== null && typeof locationId !== "string")
      ) {
        throw new TypeError(
          "Explicit native monster and location IDs required",
        );
      }
      const directory = index(data);
      const monster = directory.monsters.get(monsterId);
      const location =
        locationId === null ? null : directory.locations.get(locationId);
      if (!monster || (locationId !== null && !location)) {
        return null;
      }
      const key = JSON.stringify([monsterId, locationId]);
      if (directory.spawnRuleDetails.has(key)) {
        return directory.spawnRuleDetails.get(key);
      }
      const relations =
        locationId === null
          ? monsterRelations(data, monsterId)
          : monsterLocationRelations(data, monsterId, locationId);
      const row = (
        relations
          ? locationId === null
            ? relations.spawnRows
            : spawnRowsProjection(data, monsterId, relations)
          : []
      ).find((entry) => entry.locationId === locationId);
      if (!row) {
        return null;
      }
      function projectGroups() {
        const groups = new Map();
        for (const entry of row.rules) {
          const family = spawnRuleFamily(entry.rule);
          const groupKey = JSON.stringify([family.id, entry.rule.pack]);
          if (!groups.has(groupKey)) {
            groups.set(groupKey, {
              kind: family.id,
              label: sourceLabel(data, entry.rule.pack) + " · " + family.label,
              layout: family.layout,
              noteText: family.noteText,
              rows: [],
            });
          }
          groups
            .get(groupKey)
            .rows.push(spawnRuleProjection(monsterId, locationId, entry));
        }
        return [...groups.values()].map((group) => ({
          ...group,
          id: JSON.stringify([
            "monster-location-spawn-group",
            monsterId,
            locationId,
            group.kind,
            ...group.rows.map((row) => row.ruleId).sort(),
          ]),
        }));
      }
      const result = {
        id: JSON.stringify([
          "monster-location-spawn-rules",
          monsterId,
          locationId,
        ]),
        monsterId,
        monster,
        locationId,
        location,
        ruleCount: row.ruleCount,
        summaryProbabilityText: row.summaryProbabilityText,
        noteText: joinDisplay([
          locationId === null
            ? "这些原生规则未提供当前已收录的具体地点；不会借用其他地点的规则。"
            : "",
          "按来源和生成方式分别列出；不同规则的比例不能相加为整张地图的遇到率。",
        ]),
      };
      let groups = null;
      Object.defineProperty(result, "groups", {
        enumerable: true,
        get: () => groups ?? (groups = projectGroups()),
      });
      directory.spawnRuleDetails.set(key, result);
      return result;
    }
    function monsterSpawnOverview(data, monsterId, locationId, relations) {
      const detail = monsterSpawnRules(data, monsterId, locationId);
      if (!detail) {
        return {
          spawnSummary: "当前资料中未收录刷新规则",
          spawnRuleCount: 0,
          hasSpawnRuleDetails: false,
        };
      }
      const methods = [
        ...new Set(
          relations.spawns.map((rule) => rule.methodText).filter(Boolean),
        ),
      ];
      const hasConditions = relations.spawns.some(
        (rule) =>
          rule.conditionText ||
          rule.timingText ||
          rule.choices.some((choice) => choice.conditionText),
      );
      const summary = join([
        methods.join("、"),
        detail.summaryProbabilityText,
        detail.ruleCount > 1
          ? detail.ruleCount + "条规则，按各自条件生效"
          : hasConditions
            ? "满足对应条件时生成"
            : "",
      ]);
      return {
        spawnSummary: summary,
        spawnRuleCount: detail.ruleCount,
        hasSpawnRuleDetails: true,
      };
    }

    function rewardQuantityText(roll) {
      return roll.player.configuredQuantity != null
        ? roll.player.configuredQuantity + "个（该候选配置）"
        : roll.quantity != null
          ? String(roll.quantity)
          : roll.minQuantity != null && roll.maxQuantity != null
            ? roll.minQuantity + "–" + roll.maxQuantity
            : roll.minQuantity != null
              ? "至少 " + roll.minQuantity
              : roll.maxQuantity != null
                ? "最多 " + roll.maxQuantity
                : "数量不固定";
    }
    function rewardProbabilityText(roll) {
      if (roll.probabilityKind === "configured-loot-entry") {
        return "选中该候选时";
      }
      if (roll.probability == null) {
        return roll.probabilityKind === "weight" ? "权重未确定" : "不固定";
      }
      if (roll.probabilityKind === "weight") {
        return "相对权重 " + roll.probability;
      }
      if (roll.probabilityKind === "independent-roll") {
        return "每次独立判定 " + statText(roll.probability, "probability");
      }
      if (roll.probabilityKind === "conditional-rule") {
        return "满足条件时 " + statText(roll.probability, "probability");
      }
      throw new TypeError(
        "Unknown combat drop probability kind: " + roll.probabilityKind,
      );
    }
    function monsterRewardRows(data, monsterId) {
      return monsterRelations(data, monsterId).rewardRows;
    }
    function rewardGroupsFromLinks(data, owner, links) {
      const directory = index(data);
      const rows = new Map();
      for (const link of links) {
        const rule = link.rule || directory.drops.get(link.id);
        for (const roll of link.rolls) {
          const kind = roll.itemId
            ? "item"
            : roll.specialToken != null
              ? "special-token"
              : "unresolved-item-query";
          const native =
            kind === "item"
              ? ["item", roll.itemId]
              : [
                  kind,
                  rule.id,
                  kind === "special-token"
                    ? roll.specialToken
                    : "unresolved-item-query",
                ];
          const key = JSON.stringify(["reward", ...owner, ...native]);
          if (!rows.has(key)) {
            const item = roll.itemId
              ? directory.items.get(roll.itemId) || null
              : null;
            rows.set(key, {
              id: key,
              kind,
              itemId: roll.itemId || null,
              item,
              specialToken: roll.specialToken ?? null,
              name:
                kind === "item"
                  ? item?.name || "物品资料未收录"
                  : kind === "special-token"
                    ? "特殊掉落规则"
                    : "随机物品查询（非固定物品）",
              rules: [],
            });
          }
          const row = rows.get(key);
          let target = row.rules.find((entry) => entry.id === rule.id);
          if (!target) {
            target = {
              id: rule.id,
              rule,
              monsterIds: link.monsters.map((monster) => monster.id),
              rawRolls: [],
            };
            row.rules.push(target);
          }
          target.rawRolls.push(roll);
        }
      }
      return [...rows.values()];
    }
    function summarizeRewardGroups(groups) {
      const summarize = (scope) => {
        const rows = scope
          ? groups.filter((row) =>
              row.rules.some((rule) => rule.rule.player.scope === scope),
            )
          : groups;
        const itemIds = [
          ...new Set(
            rows.flatMap((row) => (row.kind === "item" ? [row.itemId] : [])),
          ),
        ];
        return {
          itemIds,
          itemCount: itemIds.length,
          queryCount: rows.filter((row) => row.kind === "unresolved-item-query")
            .length,
          specialRuleCount: rows.filter((row) => row.kind === "special-token")
            .length,
        };
      };
      const specific = summarize("specific");
      const common = summarize("common");
      const all = summarize(null);
      const sharedItemIds = specific.itemIds.filter((id) =>
        common.itemIds.includes(id),
      );
      const countText = [
        specific.itemCount ? "直接" + specific.itemCount + "种" : "",
        common.itemCount ? "通用" + common.itemCount + "种" : "",
        all.queryCount ? "动态查询" + all.queryCount + "项" : "",
        all.specialRuleCount ? "特殊规则" + all.specialRuleCount + "项" : "",
      ]
        .filter(Boolean)
        .join(" · ");
      return {
        specific,
        common,
        all,
        sharedItemIds,
        countText: countText || "暂无已收录奖励",
      };
    }
    function rewardSummaryFromLinks(data, links) {
      return summarizeRewardGroups(
        rewardGroupsFromLinks(data, ["reward-summary"], links),
      );
    }
    function rewardSummaryText(summary) {
      return summary.countText;
    }
    function rewardScopeCountText(summary) {
      return (
        [
          summary.itemCount ? summary.itemCount + "种物品" : "",
          summary.queryCount ? summary.queryCount + "项动态物品查询" : "",
          summary.specialRuleCount
            ? summary.specialRuleCount + "项特殊规则"
            : "",
        ]
          .filter(Boolean)
          .join("，") || "无已收录奖励"
      );
    }
    function rewardRowsFromLinks(data, owner, links, locationId = null) {
      const directory = index(data);
      return rewardGroupsFromLinks(data, owner, links)
        .map((row) => {
          const rules = row.rules
            .map((entry) => {
              const presentation = dropPresentation(
                data,
                entry.rule,
                entry.rawRolls,
                entry.monsterIds,
                locationId,
              );
              const locations = uniqueEntities(
                presentation.displayRolls.flatMap((line) =>
                  line.sourceRows.flatMap((source) =>
                    source.locationId ? [source.locationId] : [],
                  ),
                ),
                directory.locations,
              );
              const spawns = data.spawns.filter((spawn) =>
                presentation.displayRolls.some((line) =>
                  line.sourceRows.some(
                    (source) =>
                      source.locationId !== null &&
                      spawn.locationIds.includes(source.locationId) &&
                      spawn.monsterIds.some((id) =>
                        source.monsterIds.includes(id),
                      ),
                  ),
                ),
              );
              return { ...presentation, locations, spawns };
            })
            .filter((rule) => rule.displayRolls.length);
          return {
            ...row,
            rules,
            displayCases: rewardDisplayCases(owner, row, rules),
          };
        })
        .filter((row) => row.rules.length);
    }
    function rewardRowsProjection(
      data,
      monsterId,
      relations,
      owner = ["monster", monsterId],
    ) {
      return rewardRowsFromLinks(
        data,
        owner,
        relations.dropLinks,
        relations.locationId,
      );
    }
    function scopeRewardRows(owner, rows, scope) {
      return rows.flatMap((row) => {
        const rules = row.rules.filter((rule) => rule.scope === scope);
        if (!rules.length) {
          return [];
        }
        const native =
          row.kind === "item"
            ? ["item", row.itemId]
            : [
                row.kind,
                rules[0].id,
                row.specialToken ?? "unresolved-item-query",
              ];
        return [
          {
            ...row,
            id: JSON.stringify(["reward", ...owner, scope, ...native]),
            rules,
            displayCases: rewardDisplayCases(owner, row, rules),
          },
        ];
      });
    }
    function caseSourceRows(group, owner, itemIdentity) {
      const rows = new Map();
      for (const line of group.displayRolls) {
        for (const source of line.sourceRows || []) {
          const key = JSON.stringify([
            source.locationId,
            source.monsterIds.length ? "monsters" : "regional",
          ]);
          if (!rows.has(key)) {
            rows.set(key, {
              locationId: source.locationId,
              location: source.location,
              monsterIds: [],
              monsters: [],
              conditionTexts: [],
            });
          }
          const row = rows.get(key);
          for (const monster of source.monsters) {
            if (!row.monsterIds.includes(monster.id)) {
              row.monsterIds.push(monster.id);
              row.monsters.push(monster);
            }
          }
          if (source.conditionText) {
            row.conditionTexts.push(source.conditionText);
          }
        }
      }
      return [...rows.values()]
        .map((row) => {
          row.monsterIds.sort();
          row.monsters.sort(
            (a, b) =>
              row.monsterIds.indexOf(a.id) - row.monsterIds.indexOf(b.id),
          );
          return {
            id: JSON.stringify([
              "reward-case-source",
              ...owner,
              ...itemIdentity,
              [...group.ruleIds].sort(),
              [...group.scopeRuleIds].sort(),
              row.locationId,
              row.monsterIds,
            ]),
            locationId: row.locationId,
            location: row.location,
            monsterIds: row.monsterIds,
            monsters: row.monsters,
            conditionText: joinDisplay(row.conditionTexts),
          };
        })
        .sort((a, b) =>
          a.locationId === null
            ? b.locationId === null
              ? 0
              : 1
            : b.locationId === null
              ? -1
              : a.locationId < b.locationId
                ? -1
                : a.locationId > b.locationId
                  ? 1
                  : 0,
        );
    }
    function rewardDisplayCases(owner, row, rules) {
      const groups = new Map();
      const itemIdentity =
        row.kind === "item"
          ? ["item", row.itemId]
          : [
              row.kind,
              row.rules[0].id,
              row.specialToken ?? "unresolved-item-query",
            ];
      for (const entry of rules) {
        for (const line of entry.displayRolls) {
          const configured = line.mechanism.kind === "configured";
          const locationRestricted = line.locationRestricted;
          const mechanism = configured
            ? ["configured", line.mechanism.quantity]
            : ["native-rule", entry.id, line.scopeRuleId, line.cohortId];
          const key = JSON.stringify([
            "reward-case",
            ...owner,
            entry.scope,
            ...itemIdentity,
            entry.rule.player.familyId,
            ...mechanism,
            "location-restricted",
            locationRestricted,
          ]);
          if (!groups.has(key)) {
            groups.set(key, {
              familyId: entry.rule.player.familyId,
              configuredOutcomeIds: [],
              scopeRuleIds: [],
              cohortIds: [],
              playerLabel: entry.playerLabel,
              scope: entry.scope,
              kind: entry.kind,
              locationRestricted,
              conditionText: configured
                ? "区域条件成立且抽到对应生成候选时"
                : entry.conditionText,
              noteText: entry.noteText,
              displayRolls: [],
              locations: [],
              variants: [],
              ruleIds: [],
              configured,
            });
          }
          const group = groups.get(key);
          if (!group.ruleIds.includes(entry.id)) {
            group.ruleIds.push(entry.id);
          }
          if (
            line.scopeRuleId &&
            !group.scopeRuleIds.includes(line.scopeRuleId)
          ) {
            group.scopeRuleIds.push(line.scopeRuleId);
          }
          if (!group.cohortIds.includes(line.cohortId)) {
            group.cohortIds.push(line.cohortId);
          }
          const lineLocations = line.sourceRows.flatMap((source) =>
            source.location ? [source.location] : [],
          );
          for (const location of lineLocations) {
            if (!group.locations.some((value) => value.id === location.id)) {
              group.locations.push(location);
            }
          }
          const outcomeIds = [
            ...new Set(
              line.rawRolls.flatMap((roll) =>
                roll.player.configuredOutcomeId
                  ? [roll.player.configuredOutcomeId]
                  : [],
              ),
            ),
          ].sort();
          for (const id of outcomeIds) {
            if (!group.configuredOutcomeIds.includes(id)) {
              group.configuredOutcomeIds.push(id);
            }
          }
          const variantId = JSON.stringify([
            "reward-case-variant",
            ...owner,
            entry.id,
            ...itemIdentity,
            line.scopeRuleId,
            ...outcomeIds,
            line.cohortId,
          ]);
          let variant = group.variants.find((value) => value.id === variantId);
          if (!variant) {
            variant = {
              id: variantId,
              ruleId: entry.id,
              locationRestricted,
              conditionText: entry.conditionText,
              noteText: entry.noteText,
              displayRolls: [],
              locations: lineLocations,
            };
            group.variants.push(variant);
          }
          variant.displayRolls.push(line);
          if (configured) {
            if (!group.displayRolls.length) {
              group.displayRolls.push({
                itemId: line.itemId,
                item: line.item,
                monsterIds: [],
                mechanism: line.mechanism,
                quantityText: line.mechanism.quantity + "个",
                probabilityText: "对应生成候选固定配置",
                conditionText: "",
                noteText: "不同候选的数量不叠加；具体区域与变体条件见详情。",
                rawRolls: [],
                sourceRows: [],
              });
            }
            const display = group.displayRolls[0];
            display.rawRolls.push(...line.rawRolls);
            display.sourceRows.push(...line.sourceRows);
            for (const id of line.monsterIds) {
              if (!display.monsterIds.includes(id)) {
                display.monsterIds.push(id);
              }
            }
          } else {
            group.displayRolls.push(line);
          }
        }
      }
      return [...groups.values()].map((group) => ({
        ...group,
        id: JSON.stringify([
          "reward-case",
          ...owner,
          group.scope,
          ...itemIdentity,
          group.familyId,
          group.configured ? "configured-item-outcomes" : "native-rule-case",
          [...group.ruleIds].sort(),
          [...group.configuredOutcomeIds].sort(),
          [...group.scopeRuleIds].sort(),
          group.configured ? [] : [...group.cohortIds].sort(),
        ]),
        sourceRows: caseSourceRows(group, owner, itemIdentity),
        locationText: group.locationRestricted
          ? group.locations
              .slice(0, 3)
              .map((location) => location.name)
              .join("、") +
            (group.locations.length > 3
              ? "等" + group.locations.length + "处"
              : "")
          : "",
        hasVariantDetails: group.configured,
      }));
    }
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
    const rewardCanonical = (value) =>
      Array.isArray(value)
        ? value.map(rewardCanonical)
        : value && typeof value === "object"
          ? Object.fromEntries(
              Object.keys(value)
                .sort()
                .map((key) => [key, rewardCanonical(value[key])]),
            )
          : value;
    const rewardSignature = (value) => JSON.stringify(rewardCanonical(value));
    const rewardCommonParts = (groups, key) =>
      groups.length
        ? groups[0][key].filter((part) =>
            groups.every((group) => group[key].includes(part)),
          )
        : [];
    function rewardQuantityFact(line) {
      if (line.mechanism.kind === "configured") {
        return { kind: "fixed", quantity: line.mechanism.quantity };
      }
      if (line.mechanism.kind === "native-pool") {
        return { kind: "fixed", quantity: 1 };
      }
      if (line.mechanism.kind === "independent") {
        return {
          kind: "independent-maximum",
          maxQuantity: line.mechanism.maxQuantity,
        };
      }
      const quantities = line.rawRolls.map((roll) =>
        roll.quantity != null
          ? { kind: "fixed", quantity: roll.quantity }
          : {
              kind: "range",
              min: roll.minQuantity ?? null,
              max: roll.maxQuantity ?? null,
            },
      );
      return quantities.length === 1
        ? quantities[0]
        : { kind: "native-quantity", rolls: quantities };
    }
    const rewardQuantityKey = (lines) =>
      rewardSignature(
        [
          ...new Set(
            lines.map((line) => rewardSignature(rewardQuantityFact(line))),
          ),
        ].sort(),
      );
    function rewardQuantitySummary(groups) {
      const values = new Map();
      for (const group of groups) {
        for (const entry of group.cases) {
          for (const line of entry.displayRolls) {
            const key = rewardSignature(rewardQuantityFact(line));
            if (!values.has(key)) {
              values.set(key, line.quantityText);
            }
          }
        }
      }
      return displaySummary([...values.values()], "数量未收录");
    }
    const rewardLineNote = (line) =>
      line.mechanism.kind === "configured"
        ? "不同候选的数量不叠加。"
        : line.noteText;
    function rewardVariantSemantics(data, variant) {
      const directory = index(data);
      const rule = directory.drops.get(variant.ruleId);
      const ordinary = rule?.player.familyId === "native:ordinary-drop-table";
      return {
        familyId: rule?.player.familyId,
        scope: rule?.player.scope,
        kind: rule?.player.kind,
        ruleId: ordinary ? null : variant.ruleId,
        conditions: rule?.conditions ?? null,
        ruleConditionText: rule?.conditionText || "",
        ruleText: rule?.ruleText || "",
        playerCondition: rule?.player.conditionText || "",
        playerNote: rule?.player.noteText || "",
        locationIds: [...(rule?.locationIds || [])].sort(),
        lines: variant.displayRolls.map((line) => ({
          mechanism: line.mechanism.kind,
          quantity:
            line.mechanism.kind === "configured"
              ? line.mechanism.quantity
              : null,
          independent:
            line.mechanism.kind === "independent"
              ? {
                  rollCount: line.mechanism.rollCount,
                  maxQuantity: line.mechanism.maxQuantity,
                  probabilityAtLeastOne: line.mechanism.probabilityAtLeastOne,
                }
              : null,
          rawSlots:
            line.mechanism.kind === "native-pool"
              ? line.mechanism.rawSlots
              : null,
          scopeRuleId: line.scopeRuleId,
          rolls: line.rawRolls.map((roll) => ({
            probability: roll.probability,
            probabilityKind: roll.probabilityKind,
            quantity: roll.quantity,
            minQuantity: roll.minQuantity,
            maxQuantity: roll.maxQuantity,
            conditions: roll.conditions ?? null,
            conditionText: roll.conditionText || "",
            playerCondition: roll.player.conditionText,
            playerNote: roll.player.noteText,
            locationScope: roll.player.locationScope,
            locationIds: [...roll.player.locationIds].sort(),
            mineLevelRange: roll.player.mineLevelRange,
            configuredQuantity: roll.player.configuredQuantity,
          })),
        })),
        conditionText: variant.conditionText,
        noteText: variant.noteText,
      };
    }
    function rewardMergedVariants(data, groups) {
      const merged = new Map();
      for (const group of groups) {
        const key = rewardSignature(
          [
            ...new Set(
              group.members.map((member) =>
                rewardSignature(rewardVariantSemantics(data, member)),
              ),
            ),
          ].sort(),
        );
        if (!merged.has(key)) {
          merged.set(key, {
            ...group,
            variantIds: [],
            ruleIds: [],
            members: [],
            locations: [],
            conditionParts: [],
            noteParts: [],
            quantityTexts: [],
            probabilityTexts: [],
          });
        }
        const target = merged.get(key);
        target.variantIds.push(...group.variantIds);
        target.ruleIds.push(...group.ruleIds);
        target.members.push(...group.members);
        for (const location of group.locations) {
          if (!target.locations.some((value) => value.id === location.id)) {
            target.locations.push(location);
          }
        }
        for (const field of [
          "conditionParts",
          "noteParts",
          "quantityTexts",
          "probabilityTexts",
        ]) {
          target[field] = displayParts([...target[field], ...group[field]]);
        }
      }
      return [...merged.values()].map((group) => ({
        ...group,
        id: JSON.stringify([
          "reward-display-variants",
          [...new Set(group.variantIds)].sort(),
        ]),
        variantIds: [...new Set(group.variantIds)],
        ruleIds: [...new Set(group.ruleIds)],
        quantityText: displaySummary(group.quantityTexts, "数量未收录"),
        probabilityText: displaySummary(group.probabilityTexts, "概率未收录"),
      }));
    }
    function rewardMergedCases(data, groups) {
      const merged = new Map();
      for (const group of groups) {
        const semantics = [
          ...new Set(
            group.variantGroups.flatMap((variant) =>
              variant.members.map((member) =>
                rewardSignature(rewardVariantSemantics(data, member)),
              ),
            ),
          ),
        ].sort();
        const key = rewardSignature({
          scope: group.scope,
          kind: group.kind,
          semantics,
        });
        if (!merged.has(key)) {
          merged.set(key, {
            ...group,
            caseIds: [],
            cases: [],
            variantGroups: [],
            quantityTexts: [],
            probabilityTexts: [],
            conditionParts: [],
            noteParts: [],
          });
        }
        const target = merged.get(key);
        target.caseIds.push(...group.caseIds);
        target.cases.push(...group.cases);
        target.variantGroups.push(...group.variantGroups);
        for (const field of [
          "quantityTexts",
          "probabilityTexts",
          "conditionParts",
          "noteParts",
        ]) {
          target[field] = displayParts([...target[field], ...group[field]]);
        }
      }
      return [...merged.values()].map((group) => {
        const variantGroups = rewardMergedVariants(data, group.variantGroups);
        const conditions = new Set([
          ...group.conditionParts,
          ...variantGroups.flatMap((variant) => variant.conditionParts),
        ]);
        return {
          ...group,
          id:
            group.caseIds.length === 1
              ? group.caseIds[0]
              : JSON.stringify([
                  "reward-display-cases",
                  [...group.caseIds].sort(),
                ]),
          quantityText: displaySummary(group.quantityTexts, "数量未收录"),
          probabilityText: displaySummary(group.probabilityTexts, "概率未收录"),
          noteParts: group.noteParts.filter((part) => !conditions.has(part)),
          variantGroups: variantGroups.map((variant) => ({
            ...variant,
            noteParts: variant.noteParts.filter(
              (part) => !conditions.has(part),
            ),
          })),
        };
      });
    }
    function rewardDetailProjection(
      data,
      groups,
      {
        probabilitySummary,
        inlineConditionParts,
        inlineNoteParts,
        dropMonsters,
        dropLocations,
      },
    ) {
      const directory = index(data);
      const sourceKey = (records) =>
        JSON.stringify(records.map((record) => record.id).sort());
      const quantityKey = rewardQuantityKey(
        groups.flatMap((group) =>
          group.cases.flatMap((entry) => entry.displayRolls),
        ),
      );
      const details = [];
      for (const group of groups) {
        const sourceRows = group.cases.flatMap((entry) => entry.sourceRows);
        const monsters = uniqueEntities(
          sourceRows.flatMap((source) => source.monsterIds),
          directory.monsters,
        );
        const locations = uniqueEntities(
          sourceRows.flatMap((source) =>
            source.locationId ? [source.locationId] : [],
          ),
          directory.locations,
        );
        const groupQuantityKey = rewardQuantityKey(
          group.cases.flatMap((entry) => entry.displayRolls),
        );
        const variantLocations = new Set(
          group.variantGroups.map((variant) => sourceKey(variant.locations)),
        );
        const variantGroups =
          group.variantGroups.length > 1
            ? group.variantGroups.map((variant) => {
                const quantityText =
                  rewardQuantityKey(
                    variant.members.flatMap((member) => member.displayRolls),
                  ) === groupQuantityKey
                    ? null
                    : variant.quantityText;
                const probabilityText =
                  variant.probabilityText === group.probabilityText
                    ? null
                    : variant.probabilityText;
                const locations =
                  variantLocations.size > 1 ? variant.locations : [];
                const mechanismText =
                  !quantityText &&
                  !probabilityText &&
                  !variant.conditionParts.length &&
                  !variant.noteParts.length &&
                  !locations.length
                    ? "这组情况采用不同的已收录条件，现有说明尚未完整区分。"
                    : "";
                return {
                  ...variant,
                  quantityText,
                  probabilityText,
                  locations,
                  mechanismText,
                };
              })
            : [];
        const conditionParts = group.conditionParts.filter(
          (part) => !inlineConditionParts.includes(part),
        );
        const noteParts = group.noteParts.filter(
          (part) => !inlineNoteParts.includes(part),
        );
        const quantityText =
          groupQuantityKey === quantityKey ? null : group.quantityText;
        const probabilityText =
          group.probabilityText === probabilitySummary
            ? null
            : group.probabilityText;
        const sourceDifference =
          groups.length > 1 &&
          (sourceKey(monsters) !== sourceKey(dropMonsters) ||
            sourceKey(locations) !== sourceKey(dropLocations));
        const hasVariantDifference = variantGroups.length > 1;
        const readableDifference =
          !!quantityText ||
          !!probabilityText ||
          conditionParts.length > 0 ||
          noteParts.length > 0 ||
          sourceDifference ||
          hasVariantDifference;
        const mechanismText =
          groups.length > 1 && !readableDifference
            ? "这些情况分别来自不同的已收录规则，现有说明尚未完整区分。"
            : "";
        if (!readableDifference && !mechanismText) {
          continue;
        }
        details.push({
          ...group,
          quantityText,
          probabilityText,
          conditionParts,
          noteParts,
          mechanismText,
          variantGroups,
          dropMonsters: sourceDifference ? monsters : [],
          dropLocations: sourceDifference ? locations : [],
          hasRegional:
            sourceDifference &&
            sourceRows.some((source) => !source.monsterIds.length),
          hasUnlocated:
            sourceDifference &&
            sourceRows.some((source) => source.locationId === null),
        });
      }
      return details;
    }
    function rewardCasePresentation(data, entry) {
      const directory = index(data);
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
        const rawRule = directory.drops.get(variant.ruleId);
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
          monsters: [
            ...new Set(lines.flatMap((line) => line.monsterIds)),
          ].sort(),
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
    function rewardTablePresentation(
      data,
      row,
      { kind, monsterId = "", locationId = null, search = "" } = {},
    ) {
      if (
        !["monster", "location"].includes(kind) ||
        typeof monsterId !== "string" ||
        (locationId !== null && typeof locationId !== "string")
      ) {
        throw new TypeError("Explicit native reward table scope required");
      }
      const directory = index(data);
      let cache = directory.rewardPresentations.get(row);
      if (!cache) {
        cache = new Map();
        directory.rewardPresentations.set(row, cache);
      }
      const key = JSON.stringify([
        kind,
        monsterId,
        locationId,
        Search.normalize(search),
      ]);
      if (cache.has(key)) {
        return cache.get(key);
      }
      const cases = row.displayCases;
      const sourceRows = cases.flatMap((entry) => entry.sourceRows);
      const dropMonsters = uniqueEntities(
        sourceRows.flatMap((source) => source.monsterIds),
        directory.monsters,
      );
      const dropLocations = uniqueEntities(
        sourceRows.flatMap((source) =>
          source.locationId ? [source.locationId] : [],
        ),
        directory.locations,
      );
      const originalGroups = cases.map((entry) =>
        rewardCasePresentation(data, entry),
      );
      const caseGroups = rewardMergedCases(data, originalGroups);
      const probabilityRows = [];
      for (const [position, entry] of cases.entries()) {
        const group = originalGroups[position];
        const actors = [
          ...new Set(entry.sourceRows.flatMap((source) => source.monsterIds)),
        ];
        if (entry.sourceRows.some((source) => !source.monsterIds.length)) {
          actors.push(null);
        }
        for (const actor of actors) {
          const origins = entry.sourceRows.filter((source) =>
            actor === null
              ? !source.monsterIds.length
              : source.monsterIds.includes(actor),
          );
          const variantGroups = group.variantGroups.filter((variant) =>
            variant.members.some((member) =>
              member.displayRolls.some((line) =>
                actor === null
                  ? !line.monsterIds.length
                  : line.monsterIds.includes(actor),
              ),
            ),
          );
          const conditions = displayParts([
            ...group.conditionParts,
            ...variantGroups.flatMap((variant) => variant.conditionParts),
          ]);
          const notes = displayParts([
            ...group.noteParts,
            ...variantGroups.flatMap((variant) => variant.noteParts),
          ]);
          probabilityRows.push({
            id: JSON.stringify(["reward-actor-case", row.id, entry.id, actor]),
            monsterId: actor,
            monster: actor === null ? null : directory.monsters.get(actor),
            locations: uniqueEntities(
              origins.flatMap((source) =>
                source.locationId ? [source.locationId] : [],
              ),
              directory.locations,
            ),
            hasUnlocated: origins.some((source) => source.locationId === null),
            quantityText: group.quantityText,
            probabilityText: group.probabilityText,
            quantityTexts: group.quantityTexts,
            probabilityTexts: group.probabilityTexts,
            conditionParts: conditions,
            noteParts: notes,
            caseIds: [entry.id],
            variantGroups,
            case: entry,
          });
        }
      }
      const actorSummaries = new Map();
      for (const line of probabilityRows) {
        if (!actorSummaries.has(line.monsterId)) {
          actorSummaries.set(line.monsterId, {
            id: JSON.stringify([
              "reward-actor-summary",
              row.id,
              line.monsterId,
            ]),
            monsterId: line.monsterId,
            monster: line.monster,
            probabilityTexts: [],
            quantityTexts: [],
            caseIds: [],
            conditions: new Set(),
            differentVariants: false,
          });
        }
        const summary = actorSummaries.get(line.monsterId);
        summary.probabilityTexts.push(...line.probabilityTexts);
        summary.quantityTexts.push(...line.quantityTexts);
        summary.caseIds.push(...line.caseIds);
        summary.conditions.add(
          JSON.stringify([line.conditionParts, line.noteParts]),
        );
        summary.differentVariants =
          summary.differentVariants || line.variantGroups.length > 1;
      }
      const conditionParts = displayParts(
        caseGroups.flatMap((group) => group.conditionParts),
      );
      const noteParts = displayParts(
        caseGroups.flatMap((group) => group.noteParts),
      );
      const quantitySummary = rewardQuantitySummary(caseGroups);
      const probabilitySummary = displaySummary(
        caseGroups.flatMap((group) => group.probabilityTexts),
        "概率未收录",
      );
      const inlineConditionParts = rewardCommonParts(
        caseGroups,
        "conditionParts",
      );
      const inlineNoteParts = rewardCommonParts(caseGroups, "noteParts");
      const detailGroups = rewardDetailProjection(data, caseGroups, {
        quantitySummary,
        probabilitySummary,
        inlineConditionParts,
        inlineNoteParts,
        dropMonsters,
        dropLocations,
      });
      const prioritize = (groups) =>
        Search.prioritize(groups, search, (group) =>
          [
            group.label,
            ...group.conditionParts,
            ...group.noteParts,
            ...group.variantGroups.flatMap((variant) => [
              ...variant.locations.map((location) => location.name),
              ...variant.conditionParts,
              ...variant.noteParts,
            ]),
          ].join("\n"),
        );
      const result = {
        id: row.id,
        row,
        itemId: row.itemId || null,
        dropMonsters: Search.prioritize(dropMonsters, search, (record) =>
          [record.name, record.nativeName, record.description].join("\n"),
        ),
        dropLocations: Search.prioritize(dropLocations, search, (record) =>
          [record.name, record.nativeName, record.description].join("\n"),
        ),
        hasRegional: sourceRows.some((source) => !source.monsterIds.length),
        hasUnlocated: sourceRows.some((source) => source.locationId === null),
        quantitySummary,
        probabilitySummary,
        conditionSummary: inlineConditionParts.length
          ? joinDisplay(inlineConditionParts)
          : detailGroups.length
            ? "按下方不同情况分别判定"
            : "按对应战利品规则判定",
        conditionParts,
        noteParts,
        inlineConditionParts,
        inlineNoteParts,
        caseGroups: prioritize(caseGroups),
        detailGroups: prioritize(detailGroups),
        probabilityRows,
        actorProbabilitySummaries: [...actorSummaries.values()].map(
          ({ conditions, differentVariants, ...summary }) => ({
            ...summary,
            probabilityTexts: displayParts(summary.probabilityTexts),
            quantityTexts: displayParts(summary.quantityTexts),
            caseIds: [...new Set(summary.caseIds)],
            hasDifferentConditions: differentVariants || conditions.size > 1,
          }),
        ),
      };
      cache.set(key, result);
      return result;
    }
    function rewardRowsFiltered(
      data,
      monsterId,
      rewardItemId = "",
      scope = null,
      locationId = null,
    ) {
      if (
        typeof rewardItemId !== "string" ||
        ![null, "specific", "common"].includes(scope) ||
        (locationId !== null && typeof locationId !== "string")
      ) {
        throw new TypeError(
          "Native single reward item ID and current scope required",
        );
      }
      if (!index(data).monsters.has(monsterId)) {
        return null;
      }
      const relations =
        locationId === null
          ? monsterRelations(data, monsterId)
          : monsterLocationRelations(data, monsterId, locationId);
      if (!relations) {
        return index(data).locations.has(locationId) ? [] : null;
      }
      const rows =
        scope === "specific"
          ? relations.specificRewardRows
          : scope === "common"
            ? relations.commonRewardRows
            : relations.rewardRows;
      return rewardItemId
        ? rows.filter(
            (row) => row.kind === "item" && row.itemId === rewardItemId,
          )
        : rows;
    }
    function itemRewardRows(data, itemId) {
      return itemSources(data, itemId)?.rewardRows ?? null;
    }
    function locationRewardRows(
      data,
      locationId,
      scope = null,
      rewardItemId = "",
    ) {
      if (
        ![null, "specific", "common"].includes(scope) ||
        typeof rewardItemId !== "string"
      ) {
        throw new TypeError(
          "Native single reward item ID and current scope required",
        );
      }
      if (!index(data).locations.has(locationId)) {
        return null;
      }
      const relations = locationRelations(data, locationId);
      const rows =
        scope === "specific"
          ? relations.specificRewardRows
          : scope === "common"
            ? relations.commonRewardRows
            : relations.rewardRows;
      return rewardItemId
        ? rows.filter(
            (row) => row.kind === "item" && row.itemId === rewardItemId,
          )
        : rows;
    }
    function locationMonsterRows(data, locationId) {
      return index(data).locations.has(locationId)
        ? locationRelations(data, locationId).monsterRows
        : null;
    }
    function monsterLocationRewardSummary(data, monsterId, locationId) {
      if (
        typeof monsterId !== "string" ||
        (locationId !== null && typeof locationId !== "string")
      ) {
        throw new TypeError(
          "Native monster and explicit local reward location required",
        );
      }
      const directory = index(data);
      if (
        !directory.monsters.has(monsterId) ||
        (locationId !== null && !directory.locations.has(locationId))
      ) {
        return null;
      }
      const key = JSON.stringify([monsterId, locationId]);
      if (directory.monsterLocationRewards.has(key)) {
        return directory.monsterLocationRewards.get(key);
      }
      const relations =
        locationId === null
          ? null
          : monsterLocationRelations(data, monsterId, locationId);
      const rewardSummary = relations
        ? relations.rewardSummary
        : summarizeRewardGroups([]);
      const result = {
        monsterId,
        locationId,
        rewardSummary,
        rewardStatusText:
          locationId === null
            ? "未收录具体地点，无法确定本地点奖励"
            : rewardSummary.all.itemCount ||
                rewardSummary.all.queryCount ||
                rewardSummary.all.specialRuleCount
              ? rewardSummary.countText
              : relations?.dropStatusText ||
                "当前资料中未收录该怪物在此地点的奖励",
        rewardItemIds: rewardSummary.all.itemIds,
      };
      let rows = null;
      Object.defineProperty(result, "rewardRows", {
        enumerable: true,
        get: () => rows ?? (rows = relations ? relations.rewardRows : []),
      });
      directory.monsterLocationRewards.set(key, result);
      return result;
    }
    function monsterSlayerRows(data, monsterId) {
      if (!index(data).monsters.has(monsterId)) {
        return null;
      }
      return data.slayerRewards
        .filter((reward) => reward.monsterIds.includes(monsterId))
        .map((reward) => ({
          ...slayerRow(data, reward),
          rewardItemId: reward.rewardItemId || null,
          rewardItem: reward.rewardItemId
            ? index(data).items.get(reward.rewardItemId) || null
            : null,
        }));
    }
    function itemDropSourceRows(data, itemId) {
      const directory = index(data);
      const info = itemSources(data, itemId);
      if (!info) {
        return null;
      }
      if (directory.itemDropSources.has(itemId)) {
        return directory.itemDropSources.get(itemId);
      }
      const pairs = new Map();
      for (const source of info.drops) {
        for (const cohort of source.cohorts) {
          for (const origin of cohort.sourceRows) {
            for (const monsterId of origin.monsterIds.length
              ? origin.monsterIds
              : [null]) {
              const locationId = origin.locationId;
              const sourceKind =
                monsterId === null
                  ? "regional"
                  : locationId === null
                    ? "unlocated"
                    : "monster";
              const key = JSON.stringify([
                "item-drop-source",
                itemId,
                sourceKind,
                monsterId,
                locationId,
              ]);
              if (!pairs.has(key)) {
                pairs.set(key, {
                  id: key,
                  itemId,
                  sourceKind,
                  monsterId,
                  monster:
                    monsterId === null
                      ? null
                      : directory.monsters.get(monsterId),
                  locationId,
                  location: origin.location,
                  statusText:
                    sourceKind === "regional"
                      ? "区域独立奖励，不指定怪物"
                      : sourceKind === "unlocated"
                        ? "未收录满足此掉落条件的具体刷新地点"
                        : "",
                  links: [],
                });
              }
              const pair = pairs.get(key);
              let link = pair.links.find(
                (value) => value.rule.id === source.rule.id,
              );
              if (!link) {
                link = {
                  rule: source.rule,
                  rolls: [],
                  monsters:
                    monsterId === null
                      ? []
                      : [directory.monsters.get(monsterId)],
                };
                pair.links.push(link);
              }
              for (const roll of cohort.rawRolls) {
                if (!link.rolls.includes(roll)) {
                  link.rolls.push(roll);
                }
              }
            }
          }
        }
      }
      const rows = [...pairs.values()].map((pair) => {
        const { links, ...result } = pair;
        let rewards = null;
        let cases = null;
        Object.defineProperties(result, {
          rewardRows: {
            enumerable: true,
            get: () =>
              rewards ??
              (rewards = rewardRowsFromLinks(
                data,
                [
                  "item-source",
                  itemId,
                  pair.sourceKind,
                  pair.monsterId,
                  pair.locationId,
                ],
                links,
                pair.locationId,
              )),
          },
          displayCases: {
            enumerable: true,
            get: () =>
              cases ??
              (cases = result.rewardRows.flatMap((row) => row.displayCases)),
          },
        });
        return result;
      });
      directory.itemDropSources.set(itemId, rows);
      return rows;
    }
    function monsterChoices(data, monsters) {
      const counts = new Map();
      for (const monster of monsters) {
        counts.set(monster.name, (counts.get(monster.name) || 0) + 1);
      }
      return monsters
        .map((monster) => ({
          id: monster.id,
          label: monster.name,
          ...(counts.get(monster.name) > 1
            ? {
                sourceLabel: sourceLabel(data, monster.pack),
                disambiguationId: monster.id,
              }
            : {}),
        }))
        .sort((a, b) => collator.compare(a.label, b.label));
    }
    function locationDetailRelations(
      data,
      locationId,
      monsterId = "",
      rewardItemId = "",
      sourceKind = "range",
    ) {
      if (
        typeof locationId !== "string" ||
        typeof monsterId !== "string" ||
        typeof rewardItemId !== "string" ||
        !["range", "monster", "regional", "empty"].includes(sourceKind)
      ) {
        throw new TypeError(
          "Native location, explicit source scope, monster and reward IDs required",
        );
      }
      const directory = index(data);
      if (
        !directory.locations.has(locationId) ||
        (monsterId && !directory.monsters.has(monsterId)) ||
        (rewardItemId && !directory.items.has(rewardItemId)) ||
        (sourceKind === "monster" && !monsterId) ||
        (["regional", "empty"].includes(sourceKind) && monsterId)
      ) {
        return null;
      }
      const key = JSON.stringify([
        locationId,
        monsterId,
        rewardItemId,
        sourceKind,
      ]);
      if (directory.locationDetails.has(key)) {
        return directory.locationDetails.get(key);
      }
      const relations = locationRelations(data, locationId);
      const scoped = locationScopeRelations(
        data,
        locationId,
        monsterId,
        sourceKind,
      );
      const links = scoped?.dropLinks || [];
      const groups = rewardGroupsFromLinks(
        data,
        ["location", locationId, "monster", monsterId],
        links,
      );
      const matches = (row) =>
        (!monsterId || row.entityId === monsterId) &&
        (!rewardItemId ||
          monsterLocationRewardSummary(
            data,
            row.entityId,
            locationId,
          ).rewardItemIds.includes(rewardItemId));
      const result = {
        locationId,
        location: directory.locations.get(locationId),
        monsterId,
        rewardItemId,
        sourceKind,
        rewardSummary: rewardItemId
          ? summarizeRewardGroups(
              groups.filter(
                (row) => row.kind === "item" && row.itemId === rewardItemId,
              ),
            )
          : scoped
            ? scoped.rewardSummary
            : summarizeRewardGroups([]),
        hasRegional: relations.regionalDrops.length > 0,
        hasEmpty: !relations.monsters.length && !relations.regionalDrops.length,
        relations: scoped,
        monsterRows: (["regional", "empty"].includes(sourceKind)
          ? []
          : relations.monsterRows.filter(matches)
        ).map((row) =>
          queryOverviewRow(data, row, { rewardItemId, locationId }),
        ),
        monsterChoices: monsterChoices(data, relations.monsters),
        rewardChoices: rewardChoices(data, groups),
        spawnStatusText: scoped
          ? scoped.spawnStatusText
          : "当前资料中未收录该怪物在此地点的刷新规则",
        dropStatusText: scoped
          ? scoped.dropStatusText
          : "当前资料中未收录该怪物在此地点的奖励",
      };
      let rows = null;
      let specific = null;
      let common = null;
      Object.defineProperties(result, {
        rewardRows: {
          enumerable: true,
          get: () =>
            rows ??
            (rows = (scoped?.rewardRows || []).filter(
              (row) =>
                !rewardItemId ||
                (row.kind === "item" && row.itemId === rewardItemId),
            )),
        },
        specificRewardRows: {
          enumerable: true,
          get: () =>
            specific ??
            (specific = scopeRewardRows(
              ["location", locationId, "monster", monsterId],
              result.rewardRows,
              "specific",
            )),
        },
        commonRewardRows: {
          enumerable: true,
          get: () =>
            common ??
            (common = scopeRewardRows(
              ["location", locationId, "monster", monsterId],
              result.rewardRows,
              "common",
            )),
        },
      });
      directory.locationDetails.set(key, result);
      return result;
    }
    function rewardChoices(data, rewardRows = null) {
      const directory = index(data);
      let ids;
      if (rewardRows === null) {
        ids = data.drops.flatMap((rule) =>
          rule.rolls.flatMap((roll) =>
            roll.itemId &&
            roll.player.monsterIds.some((id) => directory.monsters.has(id))
              ? [roll.itemId]
              : [],
          ),
        );
      } else {
        if (
          !Array.isArray(rewardRows) ||
          rewardRows.some(
            (row) =>
              !["item", "special-token", "unresolved-item-query"].includes(
                row.kind,
              ),
          )
        ) {
          throw new TypeError("Explicit current monster reward rows required");
        }
        ids = rewardRows.flatMap((row) =>
          row.kind === "item" ? [row.itemId] : [],
        );
      }
      const items = uniqueEntities(ids, directory.items);
      const labels = new Map();
      for (const item of items) {
        labels.set(item.name, (labels.get(item.name) || 0) + 1);
      }
      return items
        .map((item) => ({
          id: item.id,
          label: item.name,
          ...(labels.get(item.name) > 1
            ? {
                sourceLabel: sourceLabel(data, item.pack),
                disambiguationId: item.id,
              }
            : {}),
        }))
        .sort((a, b) => collator.compare(a.label, b.label));
    }
    function locationRelations(data, id) {
      const directory = index(data);
      if (directory.locationRelations.has(id)) {
        return directory.locationRelations.get(id);
      }
      const location = directory.locations.get(id);
      if (!location) {
        throw new TypeError("Unknown combat location: " + id);
      }
      const spawns = data.spawns.filter((spawn) =>
        spawn.locationIds.includes(id),
      );
      const monsters = uniqueEntities(
        [
          ...spawns.flatMap((spawn) => spawn.monsterIds),
          ...(location.monsterIds || []),
        ],
        directory.monsters,
      );
      const monsterIds = new Set(monsters.map((monster) => monster.id));
      const regionalDrops = data.drops.filter(
        (drop) => !drop.monsterIds.length && drop.locationIds.includes(id),
      );
      const monsterDrops = data.drops.filter(
        (drop) =>
          (!drop.locationIds.length || drop.locationIds.includes(id)) &&
          drop.monsterIds.some((monsterId) => monsterIds.has(monsterId)),
      );
      const result = relationProjection(data, {
        spawns,
        monsters,
        locations: [location],
        monsterDrops,
        regionalDrops,
        record: location,
        locationId: id,
      });
      const owner = ["location", id];
      let rewardRows = null;
      let specificRewardRows = null;
      let commonRewardRows = null;
      let monsterRows = null;
      Object.defineProperties(result, {
        rewardRows: {
          enumerable: true,
          get: () =>
            rewardRows ??
            (rewardRows = rewardRowsFromLinks(
              data,
              owner,
              result.dropLinks,
              id,
            )),
        },
        specificRewardRows: {
          enumerable: true,
          get: () =>
            specificRewardRows ??
            (specificRewardRows = scopeRewardRows(
              owner,
              result.rewardRows,
              "specific",
            )),
        },
        commonRewardRows: {
          enumerable: true,
          get: () =>
            commonRewardRows ??
            (commonRewardRows = scopeRewardRows(
              owner,
              result.rewardRows,
              "common",
            )),
        },
        monsterRows: {
          enumerable: true,
          get: () =>
            monsterRows ??
            (monsterRows = monsters.map((monster) => {
              const relations = monsterLocationRelations(data, monster.id, id);
              const row = monsterRowFromRelations(data, monster, relations);
              const spawnScope = monsterSpawnRules(data, monster.id, id);
              const rewards = monsterLocationRewardSummary(
                data,
                monster.id,
                id,
              );
              return Object.assign(
                Object.defineProperties(
                  {},
                  Object.getOwnPropertyDescriptors(row),
                ),
                {
                  id: JSON.stringify(["location-monster", id, monster.id]),
                  locationId: id,
                  location,
                  monsterId: monster.id,
                  monster,
                  sourceKind: "monster",
                  spawnScope,
                  rewardSummary: rewards.rewardSummary,
                  rewardStatusText: rewards.rewardStatusText,
                },
              );
            })),
        },
      });
      directory.locationRelations.set(id, result);
      return result;
    }
    const searchFields = [
      "name",
      "nativeName",
      "description",
      "conditionText",
      "mechanismText",
      "variantText",
      "ruleText",
      "methodText",
      "countText",
      "probabilityText",
      "timingText",
      "text",
      "entryText",
      "spawnContextText",
      "regionText",
      "spawnStatusText",
      "dropStatusText",
    ];
    function factSearchTerms(record) {
      const values = searchFields.flatMap((key) =>
        typeof record[key] === "string" && record[key] ? [record[key]] : [],
      );
      if (record.player) {
        values.push(
          ...["label", "conditionText", "noteText"].flatMap((key) =>
            typeof record.player[key] === "string" ? [record.player[key]] : [],
          ),
        );
      }
      if (record.probabilityFacts) {
        values.push(
          record.probabilityFacts.noteText,
          ...(record.probabilityFacts.profiles || []).map(
            (profile) => profile.noteText,
          ),
        );
      }
      if (record.heldEffect) {
        values.push(
          record.heldEffect.usageText,
          ...record.heldEffect.effects.flatMap(factSearchTerms),
        );
      }
      for (const key of ["variantRules", "effects", "choices", "rolls"]) {
        for (const entry of record[key] || []) {
          values.push(...factSearchTerms(entry));
        }
      }
      return values;
    }
    function relationSearchTerms(data, record, relations) {
      const targets = new Set(
        index(data).monsters.has(record.id)
          ? [record.id]
          : relations.monsters.map((monster) => monster.id),
      );
      const spawns = relations.spawns.map((spawn) => ({
        ...spawn,
        choices: spawn.choices.filter((choice) =>
          targets.has(choice.monsterId),
        ),
      }));
      return [
        ...factSearchTerms(record),
        ...relations.locations.map((location) => location.name),
        ...relations.monsters.map((monster) => monster.name),
        ...relations.dropItems.map((item) => item.name),
        ...spawns.flatMap(factSearchTerms),
        ...spawns.flatMap((spawn) =>
          spawn.choices.flatMap((choice) => [
            choice.weight == null ? "" : "候选权重 " + choice.weight,
            ...Object.entries(choice.stats || {})
              .filter(([, value]) => value != null)
              .map(
                ([id, value]) =>
                  (D.statLabels[id] || id) +
                  " " +
                  statText(value, choice.statsUnits?.[id]),
              ),
          ]),
        ),
        ...relations.dropLinks.flatMap((link) =>
          factSearchTerms({
            ...index(data).drops.get(link.id),
            rolls: link.rolls,
          }),
        ),
        ...relations.dropLinks.flatMap((link) =>
          link.rolls.map((roll) => dropRollText(data, roll)),
        ),
      ];
    }
    function previewText(preview, unit, empty) {
      return preview.total
        ? join([
            preview.entries.map((record) => record.name).join("、"),
            "共" + preview.total + unit,
          ])
        : empty;
    }
    function dropsPreviewText(preview) {
      return preview.total
        ? join([
            preview.entries.map((item) => item.name).join("、"),
            "已收录" +
              preview.total +
              "种物品，" +
              preview.ruleCount +
              "条规则",
          ])
        : preview.ruleCount
          ? "已收录" + preview.ruleCount + "条掉落规则，详见详情"
          : "当前资料中未收录掉落规则";
    }
    function floorRangeText(range) {
      return !range
        ? ""
        : range.max == null
          ? range.min + "起"
          : range.min === range.max
            ? String(range.min)
            : range.min + "–" + range.max;
    }
    function locationFloorText(location) {
      return location.id ===
        "StardewValley.Locations.MineShaft:getMineArea:77377"
        ? "独立洞穴，不按常规矿井楼层划分"
        : location.id === "StardewValley.Locations.MineShaft:getMineArea:121"
          ? "骷髅洞穴第1层起"
          : location.id === "StardewValley.Locations.VolcanoDungeon"
            ? "入口及第1–10层"
            : floorRangeText(location.floorRange);
    }
    function locationInformation(data, locationId) {
      const location = index(data).locations.get(locationId);
      if (!location) {
        return null;
      }
      return {
        locationId,
        name: location.name,
        description: location.description,
        entryText: location.entryText,
        areaText: location.regionText,
        floorText: locationFloorText(location),
        spawnContextText: location.spawnContextText,
        conditionText: location.conditionText,
        variantText: variantText(location),
        source: sourceLabel(data, location.pack),
        sourceRefs: [...location.sourceRefs],
        entrySourceRefs: [...location.entrySourceRefs],
      };
    }
    function monsterRow(data, monster) {
      return monsterRowFromRelations(
        data,
        monster,
        monsterRelations(data, monster.id),
      );
    }
    const behaviorKindLabels = Object.freeze({
      movement: "移动",
      attack: "攻击",
      protection: "防护",
      defeat: "击杀与变化",
    });
    function clothingInformation(gear) {
      if (!gear || !["S", "P"].includes(gear.nativeType)) {
        return null;
      }
      const traits = [
        ["CanBeDyed", "可染色"],
        ["IsPrismatic", "彩虹变色"],
        ["HasSleeves", "带袖子"],
        ["CanChooseDuringCharacterCustomization", "创建角色时可选"],
      ];
      return {
        itemId: gear.itemId,
        traits: traits.flatMap(([id, label]) =>
          gear.nativeFields[id] === null
            ? []
            : [
                {
                  id,
                  label,
                  value: gear.nativeFields[id],
                  text: gear.nativeFields[id] ? "是" : "否",
                },
              ],
        ),
      };
    }
    function monsterInformation(data, monsterId) {
      const monster = index(data).monsters.get(monsterId);
      if (!monster) {
        return null;
      }
      const attributes = new Set([
        "health",
        "damage",
        "defense",
        "speed",
        "experience",
        "missChance",
        "jitteriness",
      ]);
      const ratios = new Set(["missChance", "jitteriness"]);
      const stats = (record) =>
        Object.entries(record.stats || {}).flatMap(([id, value]) => {
          const unit = record.statsUnits?.[id] || D.statUnits[id] || null;
          return attributes.has(id) &&
            typeof value === "number" &&
            Number.isFinite(value) &&
            (!ratios.has(id) ||
              (["ratio", "probability"].includes(unit) &&
                value >= 0 &&
                value <= 1))
            ? [{ id, value, unit }]
            : [];
        });
      const variants = (monster.variantRules || []).map((rule) => ({
        id: rule.id,
        conditionText: rule.conditionText || "",
        text: rule.text || "",
        stats: stats(rule),
        sourceRefs: rule.sourceRefs,
      }));
      return {
        monsterId,
        description: monster.description || "",
        basicStats: stats(monster),
        isGlider: monster.isGlider,
        behaviorRules: monster.behaviorRules.map((rule) => ({
          ...rule,
          label: behaviorKindLabels[rule.kind],
        })),
        notes: [
          ...new Set(
            [
              monster.conditionText,
              monster.variantText,
              monster.mechanismText,
              monster.instanceText,
            ].filter(Boolean),
          ),
        ],
        variants,
        effects: monster.effects || [],
      };
    }
    function monsterRowFromRelations(data, monster, relations) {
      const specific = relations.dropLinks.filter(
        (link) => link.rule.player.scope === "specific",
      );
      const common = relations.dropLinks.some(
        (link) => link.rule.player.scope === "common",
      );
      const specificRewardPreview = {
        ...entityPreview(
          uniqueEntities(
            specific.flatMap((link) =>
              link.rolls.flatMap((roll) =>
                roll.itemId && roll.player.monsterIds.includes(monster.id)
                  ? [roll.itemId]
                  : [],
              ),
            ),
            index(data).items,
          ),
        ),
        ruleCount: specific.length,
      };
      const rewardOverview = join([
        specificRewardPreview.total
          ? join([
              specificRewardPreview.entries.map((item) => item.name).join("、"),
              rewardSummaryText(relations.rewardSummary),
            ])
          : specific.length
            ? "已收录直接奖励规则，查看详情"
            : "当前资料中未收录直接奖励",
        !specificRewardPreview.total
          ? rewardSummaryText(relations.rewardSummary)
          : "",
      ]);
      const rules =
        (monster.variantRules || []).length + (monster.effects || []).length;
      const mechanism = rules
        ? rules + "项变体／效果，查看详情"
        : [
              monster.variantText,
              monster.mechanismText,
              monster.conditionText,
            ].some(Boolean)
          ? "有条件说明，查看详情"
          : monster.description
            ? "有基础说明，查看详情"
            : "—";
      const result = {
        id: monster.id,
        kind: "monster",
        entityId: monster.id,
        record: monster,
        name: monster.name,
        icon: monster.icon || null,
        pack: monster.pack,
        source: sourceLabel(data, monster.pack),
        stats: monster.stats || {},
        mechanism,
        locations: previewText(
          relations.previews.locations,
          "处",
          "当前资料中未收录刷新地点",
        ),
        drops: rewardOverview,
        specificRewardPreview,
        rewardSummary: relations.rewardSummary,
        locationIds: relations.locations.map((location) => location.id),
        rewardItemIds: relations.dropItems.map((item) => item.id),
        effectIds: (monster.effects || []).map(
          (effect) => effect.stat || effect.id,
        ),
        relations,
      };
      let searchTerms = null;
      Object.defineProperty(result, "searchTerms", {
        enumerable: true,
        get: () =>
          searchTerms ??
          (searchTerms = relationSearchTerms(data, monster, relations)),
      });
      return result;
    }
    function locationRowFromRelations(data, location, relations) {
      const range = locationFloorText(location);
      return {
        id: location.id,
        kind: "location",
        entityId: location.id,
        record: location,
        name: location.name,
        pack: location.pack,
        source: sourceLabel(data, location.pack),
        conditions: location.entryText,
        areas: location.regionText || (range ? "楼层 " + range : ""),
        monsters: previewText(
          relations.previews.monsters,
          "种怪物",
          "当前资料中未收录出现规则",
        ),
        drops: join([
          relations.dropItems
            .filter((item) =>
              relations.rewardSummary.specific.itemIds.includes(item.id),
            )
            .slice(0, 3)
            .map((item) => item.name)
            .join("、"),
          rewardSummaryText(relations.rewardSummary),
        ]),
        rewardSummary: relations.rewardSummary,
        locationIds: [location.id],
        monsterIds: relations.monsters.map((monster) => monster.id),
        rewardItemIds: relations.dropItems.map((item) => item.id),
        effectIds: [],
        relations,
        searchTerms: relationSearchTerms(data, location, relations),
      };
    }
    function locationRow(data, location) {
      return locationRowFromRelations(
        data,
        location,
        locationRelations(data, location.id),
      );
    }
    function monsterPairRows(data, monster) {
      const full = monsterRelations(data, monster.id);
      const unknown = monsterUnlocatedRelations(data, monster.id);
      const values = full.locations.map((location) => {
        const relations = monsterLocationRelations(
          data,
          monster.id,
          location.id,
        );
        const row = monsterRowFromRelations(data, monster, relations);
        return Object.assign(
          Object.defineProperties({}, Object.getOwnPropertyDescriptors(row)),
          {
            id: JSON.stringify([
              "monster-pair",
              monster.id,
              "monster",
              location.id,
            ]),
            monsterId: monster.id,
            monster,
            locationId: location.id,
            location,
            sourceKind: "monster",
            locations: location.name,
            monsterIds: [monster.id],
            ...monsterSpawnOverview(data, monster.id, location.id, relations),
          },
        );
      });
      if (
        !full.locations.length ||
        unknown.drops.length ||
        unknown.spawns.length
      ) {
        const row = monsterRowFromRelations(data, monster, unknown);
        values.push(
          Object.assign(
            Object.defineProperties({}, Object.getOwnPropertyDescriptors(row)),
            {
              id: JSON.stringify([
                "monster-pair",
                monster.id,
                "unlocated",
                null,
              ]),
              monsterId: monster.id,
              monster,
              locationId: null,
              location: null,
              sourceKind: "unlocated",
              locations: "地点资料待补充",
              monsterIds: [monster.id],
              ...monsterSpawnOverview(data, monster.id, null, unknown),
            },
          ),
        );
      }
      return values;
    }
    function locationPairRows(data, location) {
      const full = locationRelations(data, location.id);
      const values = full.monsters.map((monster) => {
        const relations = locationScopeRelations(
          data,
          location.id,
          monster.id,
          "monster",
        );
        return {
          ...locationRowFromRelations(data, location, relations),
          id: JSON.stringify([
            "location-pair",
            location.id,
            "monster",
            monster.id,
          ]),
          locationId: location.id,
          location,
          monsterId: monster.id,
          monster,
          sourceKind: "monster",
          monsterText: monster.name,
          monsters: monster.name,
        };
      });
      if (full.regionalDrops.length) {
        const relations = locationScopeRelations(
          data,
          location.id,
          "",
          "regional",
        );
        values.push({
          ...locationRowFromRelations(data, location, relations),
          id: JSON.stringify(["location-pair", location.id, "regional", null]),
          locationId: location.id,
          location,
          monsterId: null,
          monster: null,
          sourceKind: "regional",
          monsterText: "区域独立奖励",
          monsters: "区域独立奖励",
        });
      }
      if (!values.length) {
        const relations = locationScopeRelations(
          data,
          location.id,
          "",
          "empty",
        );
        values.push({
          ...locationRowFromRelations(data, location, relations),
          id: JSON.stringify(["location-pair", location.id, "empty", null]),
          locationId: location.id,
          location,
          monsterId: null,
          monster: null,
          sourceKind: "empty",
          monsterText: "怪物资料待补充",
          monsters: "怪物资料待补充",
        });
      }
      return values;
    }
    function operationRow(data, operation) {
      const groups = operation.inputGroups || [];
      const results = operation.results.map((result) =>
        resultProjection(data, result),
      );
      const linkedResults =
        operation.primaryView === "forge"
          ? results.filter((result) => result.equipment)
          : [];
      const linkedIds = new Set(linkedResults.map((value) => value.result.id));
      const resultItems = linkedResults.map((value) => ({
        id: value.item.id,
        name: value.item.name,
        quantity: value.result.quantity,
      }));
      const resultSummary = join([
        ...operation.results.map((result) =>
          linkedIds.has(result.id)
            ? join([result.text, effectText(result.effects), condition(result)])
            : resultText(data, result),
        ),
        ...groups.map(
          (group) =>
            group.name +
            "按所选候选生效：" +
            join(
              group.choices.map(
                (choice) =>
                  choice.name +
                  "：" +
                  join([
                    choice.text,
                    effectText(choice.effects),
                    choice.conditionText,
                  ]),
              ),
            ),
        ),
      ]);
      return {
        id: operation.id,
        kind: "operation",
        entityId: operation.id,
        record: operation,
        name: operation.name,
        pack: operation.pack,
        source: sourceLabel(data, operation.pack),
        targets: targetNames(data, operation),
        inputs: join([
          ...operation.inputs.map((input) => itemQuantity(data, input)),
          ...groups.map(
            (group) =>
              group.name +
              "（" +
              (group.optional ? "可留空，" : "") +
              "任选一项）：" +
              join(group.choices.map((choice) => itemQuantity(data, choice))),
          ),
        ]),
        costs: join(operation.costs.map((cost) => cost.text)),
        results: join([
          ...resultItems.map(
            (item) =>
              (item.quantity == null ? "" : item.quantity + " × ") + item.name,
          ),
          resultSummary,
        ]),
        resultItems,
        resultSummary,
        stage: operation.stageText,
        retention: operation.retentionText,
        facilities: join(
          operation.facilities.map((facility) =>
            ["forge", "enchant"].includes(operation.primaryView)
              ? facility.name
              : join([facility.name, facility.conditionText]),
          ),
        ),
        conditions: join([operation.conditionText, variantText(operation)]),
        effectIds: [
          ...results.flatMap((result) =>
            result.effects.map((effect) => effect.stat || effect.id),
          ),
          ...groups.flatMap((group) =>
            group.choices.flatMap((choice) =>
              (choice.effects || []).map((effect) => effect.stat || effect.id),
            ),
          ),
        ],
        targetKinds: operation.targetKinds,
        searchTerms: [
          ...factSearchTerms(operation),
          ...linkedResults.flatMap((result) => [
            resultText(data, result.result),
            ...factSearchTerms(result.item),
            ...factSearchTerms(result.equipment),
          ]),
        ],
      };
    }
    function enchantmentResultRows(data, operation) {
      const {
        results: allResults,
        resultItems: allResultItems,
        resultSummary: allResultSummary,
        ...base
      } = operationRow(data, operation);
      return operation.results.map((result) => ({
        ...base,
        id: JSON.stringify(["enchantment-result", operation.id, result.id]),
        resultId: result.id,
        result,
        name: result.name,
        effects: result.effectText,
        method: operation.name,
        conditions: join([result.conditionText, result.text]),
        effectIds: result.effects.map((effect) => effect.stat || effect.id),
        targetKinds: result.targetKinds,
        targets: result.targetText,
        searchTerms: [
          result.name,
          result.effectText,
          result.text,
          result.conditionText,
          operation.name,
          ...factSearchTerms({ ...operation, results: [result] }),
        ],
      }));
    }
    function itemReforge(data, itemId) {
      const directory = index(data);
      const item = directory.items.get(itemId);
      const equipment = directory.equipmentByItem.get(itemId);
      if (!item || equipment?.categoryId !== "trinkets") {
        return null;
      }
      const operation = data.operations.find(
        (operation) =>
          operation.reforge !== null &&
          operation.reforge.targets.some((target) => target.itemId === itemId),
      );
      if (!operation) {
        return null;
      }
      const target = operation.reforge.targets.find(
        (target) => target.itemId === itemId,
      );
      const supported = ["eligible", "conditional"].includes(target.status);
      const labels = {
        eligible: "可以重铸",
        conditional: "满足条件后可重铸",
        ineligible: "不可重铸",
        unknown: "待补充",
      };
      return {
        id: JSON.stringify(["trinket-reforge", operation.id, itemId]),
        operationId: operation.id,
        itemId,
        item,
        equipment,
        operation,
        status: target.status,
        statusText: labels[target.status],
        reasonText: target.reasonText,
        conditionText: target.conditionText,
        changesText: target.changesText,
        summaryText: target.summaryText,
        parameterColumns: target.parameterColumns,
        noteText: target.noteText,
        groups: target.groups,
        outcomes: target.outcomes,
        sourceRefs: target.sourceRefs,
        inputs: supported
          ? operation.inputs.map((input) => ({
              ...input,
              item: input.itemId ? directory.items.get(input.itemId) : null,
            }))
          : [],
        costs: supported ? operation.costs : [],
        stageText: supported ? operation.stageText : "",
        retentionText: supported ? operation.retentionText : "",
        facilities: supported ? operation.facilities : [],
      };
    }
    function reforgeOutcomePreview(reforge, search = "") {
      const textFor = (outcome) =>
        [
          outcome.name,
          outcome.resultText,
          outcome.conditionText,
          outcome.noteText,
          ...Object.values(outcome.parameters),
        ].join("\n");
      const ordered = Search.prioritize(reforge.outcomes, search, textFor);
      const entries = Search.normalize(search)
        ? ordered
            .filter((outcome) => Search.matches(textFor(outcome), search))
            .slice(0, 3)
        : [];
      const summary =
        reforge.summaryText ||
        (reforge.status === "ineligible" ? "不适用" : "尚未收录结果规则");
      return {
        entries,
        total: ordered.length,
        conditional: reforge.groups.length > 0,
        text:
          summary +
          (entries.length
            ? "；" + entries.map((outcome) => outcome.name).join("、")
            : ""),
      };
    }
    function reforgeCommonText(data) {
      return (
        data.operations.find((operation) => operation.reforge !== null)?.reforge
          .commonText || ""
      );
    }
    function reforgeDetailPresentation(reforge, search = "") {
      const textFor = (outcome) =>
        [
          outcome.name,
          outcome.resultText,
          outcome.conditionText,
          outcome.noteText,
          ...Object.values(outcome.parameters),
        ].join("\n");
      const outcomes = Search.prioritize(reforge.outcomes, search, textFor);
      const groups = reforge.groups.map((group) => {
        const values = outcomes.filter((outcome) =>
          group.outcomeIds.includes(outcome.id),
        );
        const same = values.every(
          (outcome) => outcome.probability === values[0].probability,
        );
        return {
          ...group,
          outcomes: values,
          levelText: values.map((outcome) => outcome.name).join("、"),
          sameProbability: same,
          probability: same ? values[0].probability : null,
        };
      });
      const counts = new Map();
      for (const outcome of outcomes) {
        if (outcome.noteText) {
          counts.set(outcome.noteText, (counts.get(outcome.noteText) || 0) + 1);
        }
      }
      const sharedNotes = [
        ...new Set(
          [
            reforge.noteText,
            ...[...counts]
              .filter(([, count]) => count > 1)
              .map(([note]) => note),
          ].filter(Boolean),
        ),
      ];
      const outcomeNotes = Object.fromEntries(
        outcomes.map((outcome) => [
          outcome.id,
          sharedNotes.includes(outcome.noteText) ? "" : outcome.noteText,
        ]),
      );
      return {
        columns: reforge.parameterColumns,
        outcomes,
        sharedNotes,
        outcomeNotes,
        groups: Search.prioritize(
          groups,
          search,
          (group) =>
            group.conditionText + "\n" + group.outcomes.map(textFor).join("\n"),
        ),
      };
    }
    function trinketReforgeRows(data, operation) {
      return operation.reforge.targets.map((target) => {
        const reforge = itemReforge(data, target.itemId);
        const preview = reforgeOutcomePreview(reforge);
        return {
          id: reforge.id,
          kind: "operation",
          entityId: operation.id,
          record: operation,
          reforgeItemId: reforge.itemId,
          reforge,
          item: reforge.item,
          name: reforge.item.name,
          icon: reforge.item.icon || null,
          pack: reforge.item.pack,
          source: sourceText(data, reforge.equipment),
          reforgeStatus:
            reforge.status === "ineligible"
              ? reforge.statusText
              : join([
                  reforge.statusText,
                  reforge.conditionText,
                  ...(reforge.status === "unknown" ? [reforge.reasonText] : []),
                ]),
          reforgeChanges: reforge.changesText,
          results: preview.text,
          resultPreview: preview,
          inputs: join(
            reforge.inputs.map((input) => itemQuantity(data, input)),
          ),
          stage: reforge.stageText,
          retention: reforge.retentionText,
          facilities: join(
            reforge.facilities.map((facility) =>
              join([facility.name, facility.conditionText]),
            ),
          ),
          targetKinds: operation.targetKinds,
          effectIds: D.equipmentFilterIds(reforge.equipment),
          searchTerms: [
            ...factSearchTerms(reforge.item),
            ...factSearchTerms(reforge.equipment),
            operation.name,
            reforge.statusText,
            reforge.reasonText,
            reforge.conditionText,
            reforge.changesText,
            reforge.summaryText,
            reforge.noteText,
            ...reforge.groups.map((group) => group.conditionText),
            ...reforge.outcomes.flatMap((outcome) => [
              outcome.name,
              outcome.resultText,
              outcome.conditionText,
              outcome.noteText,
              ...Object.values(outcome.parameters),
            ]),
          ].filter(Boolean),
        };
      });
    }
    function skillBranchOverview(progression, search = "") {
      const text = (node) =>
        [
          node.name,
          node.description,
          node.conditionText,
          effectText(node.effects),
          ...(node.children || []).map(text),
        ]
          .filter(Boolean)
          .join("\n");
      const project = (node) => ({
        ...node,
        conditionText: node.conditionText || "",
        effects: node.effects || [],
        children: Search.prioritize(node.children || [], search, text).map(
          project,
        ),
      });
      const roots = Search.prioritize(progression.branches, search, text);
      const unlinked = Search.prioritize(
        progression.unlinkedBranches,
        search,
        text,
      );
      return {
        entries: roots.map(project),
        total: roots.length,
        unlinkedEntries: unlinked.map(project),
        unlinkedTotal: unlinked.length,
      };
    }
    const branchNodeText = (node) =>
      joinDisplay([
        node.name,
        node.description,
        node.conditionText,
        effectText(node.effects),
      ]);
    function branchOverviewText(overview) {
      return (
        join([
          ...overview.entries.map((root) =>
            join([branchNodeText(root), ...root.children.map(branchNodeText)]),
          ),
          ...overview.unlinkedEntries.map((node) =>
            join([branchNodeText(node), "前置未收录"]),
          ),
        ]) || "当前资料中未收录职业分支"
      );
    }
    function skillBranchColumns(overview) {
      const first = overview.entries[0] || null;
      const second = overview.entries[1] || null;
      const branchColumns = {
        branchFirst: first,
        branchFirstAdvanced: first?.children || [],
        branchSecond: second,
        branchSecondAdvanced: second?.children || [],
      };
      const text = (node) =>
        node ? branchNodeText(node) : "当前资料中未收录此分支";
      const advanced = (nodes) =>
        nodes.length
          ? nodes.map(branchNodeText).join("\n\n")
          : "当前资料中未收录进阶职业";
      return {
        branchFirst: text(first),
        branchFirstAdvanced: advanced(branchColumns.branchFirstAdvanced),
        branchSecond: text(second),
        branchSecondAdvanced: advanced(branchColumns.branchSecondAdvanced),
        branchColumns,
      };
    }
    function skillProgression(data, skillId) {
      const directory = index(data);
      if (directory.skillProgressions.has(skillId)) {
        return directory.skillProgressions.get(skillId);
      }
      const skill = directory.skills.get(skillId);
      if (!skill) {
        return null;
      }
      if (!Array.isArray(skill.levels) || !Array.isArray(skill.branches)) {
        throw new TypeError(
          "Explicit skill levels and branches required: " + skillId,
        );
      }
      const seenLevels = new Set();
      const levels = skill.levels
        .map((level) => {
          if (
            !Number.isInteger(level.level) ||
            level.level < 1 ||
            seenLevels.has(level.level) ||
            typeof level.text !== "string" ||
            typeof level.conditionText !== "string"
          ) {
            throw new TypeError("Invalid native skill level: " + skillId);
          }
          seenLevels.add(level.level);
          const totalExperience = skill.experienceCurve[level.level - 1];
          const requiredExperience =
            totalExperience -
            (level.level === 1 ? 0 : skill.experienceCurve[level.level - 2]);
          return {
            ...level,
            id: JSON.stringify(["skill-level", skillId, level.level]),
            totalExperience,
            requiredExperience,
          };
        })
        .sort((a, b) => a.level - b.level);
      const nodes = new Map();
      const branches = [];
      const unlinkedBranches = [];
      for (const branch of skill.branches) {
        if (
          typeof branch.id !== "string" ||
          !branch.id ||
          nodes.has(branch.id) ||
          !Number.isInteger(branch.level) ||
          branch.level < 1 ||
          !(
            branch.parentId === null ||
            (typeof branch.parentId === "string" && branch.parentId)
          )
        ) {
          throw new TypeError("Invalid native skill branch: " + skillId);
        }
        nodes.set(branch.id, { ...branch, children: [] });
      }
      for (const node of nodes.values()) {
        if (node.parentId === null) {
          branches.push(node);
        } else if (nodes.has(node.parentId)) {
          nodes.get(node.parentId).children.push(node);
        } else {
          unlinkedBranches.push(node);
        }
      }
      const visited = new Set();
      const visiting = new Set();
      const visit = (node) => {
        if (visiting.has(node.id)) {
          throw new TypeError("Cyclic native skill branch: " + skillId);
        }
        if (visited.has(node.id)) {
          return;
        }
        visiting.add(node.id);
        for (const child of node.children) {
          visit(child);
        }
        visiting.delete(node.id);
        visited.add(node.id);
      };
      for (const node of nodes.values()) {
        visit(node);
      }
      const levelSummary = levels.length
        ? "已收录" +
          levels.length +
          "个等级（" +
          (levels[0].level === levels.at(-1).level
            ? levels[0].level
            : levels[0].level + "–" + levels.at(-1).level) +
          "级）"
        : "当前资料中未收录逐级解锁";
      const branchOverview = skillBranchOverview({
        branches,
        unlinkedBranches,
      });
      const branchSummary = branchOverviewText(branchOverview);
      const result = {
        skillId,
        levels,
        branches,
        unlinkedBranches,
        levelSummary,
        branchSummary,
        branchOverview,
      };
      directory.skillProgressions.set(skillId, result);
      return result;
    }
    function skillExperience(data, skillId) {
      const skill = index(data).skills.get(skillId);
      const details = skill?.experienceDetails;
      if (!skill || details === null) {
        return null;
      }
      const sources = details.sources.map((source) => ({
        ...source,
        totalExperience: source.experience + source.additionalExperience,
      }));
      return {
        skillId,
        spells: sources.filter((source) => source.kind === "spell"),
        books: sources.filter((source) => source.kind === "book"),
        initial: sources.filter((source) => source.kind === "initial"),
        exclusions: details.exclusions.map((entry) => ({ ...entry })),
      };
    }
    function skillRow(data, skill) {
      const progression = skillProgression(data, skill.id);
      const experience = skillExperience(data, skill.id);
      return {
        id: skill.id,
        kind: "skill",
        entityId: skill.id,
        record: skill,
        name: skill.name,
        pack: skill.pack,
        source: sourceLabel(data, skill.pack),
        levels: progression.levelSummary,
        ...skillBranchColumns(progression.branchOverview),
        branchOverview: progression.branchOverview,
        leveling: skill.levelingText,
        hasExperienceDetails: experience !== null,
        conditions: join([skill.unlockText, skill.conditionText]),
        progression,
        searchTerms: [
          ...factSearchTerms(skill),
          skill.unlockText,
          skill.levelingText,
          ...(skill.experienceDetails === null
            ? []
            : [
                ...skill.experienceDetails.sources.flatMap((source) => [
                  source.name,
                  source.conditionText,
                  source.additionalConditionText,
                  source.noteText,
                ]),
                ...skill.experienceDetails.exclusions.flatMap((entry) => [
                  entry.name,
                  entry.text,
                ]),
              ]),
          ...skill.levels.flatMap((level) => [
            level.text,
            level.conditionText,
            ...level.unlockRefs
              .map((ref) => index(data).items.get(ref.itemId)?.name)
              .filter(Boolean),
          ]),
          ...skill.branches.flatMap((branch) => [
            branch.name,
            branch.description,
            branch.conditionText,
          ]),
        ].filter(Boolean),
      };
    }
    function slayerRow(data, reward) {
      return {
        id: reward.id,
        kind: "slayer",
        entityId: reward.id,
        record: reward,
        name: reward.name,
        pack: reward.pack,
        source: sourceLabel(data, reward.pack),
        targets: join(
          reward.monsterIds.map((id) => index(data).monsters.get(id)?.name),
        ),
        requiredCount: reward.count,
        results: join([
          reward.rewardText,
          reward.rewardItemId ? itemName(data, reward.rewardItemId) : null,
        ]),
        conditions: join([reward.unlockText, reward.conditionText]),
        effectIds: [],
      };
    }
    function rows(data, role, category) {
      let values = [];
      if (role === "equipment") {
        values = data.equipment
          .filter((row) => row.categoryId === category)
          .map((row) => equipmentRow(data, row));
      } else if (role === "locations") {
        values = data.locations.flatMap((row) => locationPairRows(data, row));
      } else if (role === "forging") {
        values = data.operations
          .filter((row) => row.primaryView === category)
          .flatMap((row) =>
            category === "enchant"
              ? enchantmentResultRows(data, row)
              : category === "reforge"
                ? trinketReforgeRows(data, row)
                : [operationRow(data, row)],
          );
      } else if (role === "monsters") {
        values =
          category === "slayer"
            ? data.slayerRewards.map((row) => slayerRow(data, row))
            : data.monsters.flatMap((row) => monsterPairRows(data, row));
      } else if (role === "skills") {
        values = data.skills.map((row) => skillRow(data, row));
      }
      return values.map((row) => ({
        ...row,
        variantRulesText: variantText(row.record),
      }));
    }
    function filter(values, filters) {
      if (
        filters.monsterId !== undefined &&
        typeof filters.monsterId !== "string"
      ) {
        throw new TypeError("Single native monster ID required");
      }
      if (
        filters.rewardItemId !== undefined &&
        typeof filters.rewardItemId !== "string"
      ) {
        throw new TypeError("Single native reward item ID required");
      }
      const query = Search.normalize(filters.search);
      return values.filter(
        (row) =>
          filters.sources.includes(row.pack) &&
          (filters.effect === undefined ||
            filters.effect === "all" ||
            row.effectIds?.includes(filters.effect)) &&
          (filters.weaponTypeId === undefined ||
            filters.weaponTypeId === "all" ||
            row.weaponTypeId === filters.weaponTypeId) &&
          (filters.slotId === "all" || row.slotId === filters.slotId) &&
          (filters.locationId === "all" ||
            row.locationIds?.includes(filters.locationId)) &&
          (filters.targetKind === "all" ||
            row.targetKinds?.includes(filters.targetKind)) &&
          (!filters.rewardItemId ||
            row.rewardItemIds?.includes(filters.rewardItemId)) &&
          (!filters.monsterId || row.monsterIds?.includes(filters.monsterId)) &&
          (!query ||
            Object.entries(row).some(
              ([key, value]) =>
                ![
                  "id",
                  "entityId",
                  "kind",
                  "pack",
                  "record",
                  "item",
                  "icon",
                  "monsterId",
                  "locationId",
                  "resultId",
                  "reforgeItemId",
                  "sourceKind",
                  "searchMatchText",
                ].includes(key) &&
                typeof value === "string" &&
                Search.matches(value, query),
            ) ||
            (row.searchTerms || []).some((value) =>
              Search.matches(value, query),
            )),
      );
    }
    function sort(values, definitions, sort) {
      const definition = definitions.find((column) => column.id === sort[0]);
      if (!definition || definition.sortable === false) {
        return [...values];
      }
      return values
        .map((row, position) => ({
          row,
          position,
          value: definition.getValue(row),
        }))
        .sort((a, b) => {
          if (a.value == null || b.value == null) {
            return a.value == null && b.value == null
              ? a.position - b.position
              : a.value == null
                ? 1
                : -1;
          }
          return (
            (definition.kind === "number"
              ? a.value - b.value
              : collator.compare(String(a.value), String(b.value))) * sort[1] ||
            a.position - b.position
          );
        })
        .map((value) => value.row);
    }
    return Object.freeze({
      validate,
      index,
      join,
      statText,
      effectText,
      variantText,
      sourceText,
      itemName,
      acquisitionCondition,
      acquisitionPresentation,
      itemQuantity,
      itemSources,
      monsterAppearance,
      monsterRelations,
      monsterDetailRelations,
      monsterDetailQuery,
      monsterSpawnRows,
      monsterSpawnRules,
      monsterRewardRows,
      itemRewardRows,
      locationRewardRows,
      locationMonsterRows,
      monsterLocationRewardSummary,
      monsterSlayerRows,
      itemDropSourceRows,
      locationDetailRelations,
      monsterChoices,
      rewardRowsFiltered,
      rewardChoices,
      rewardTablePresentation,
      rewardCasePresentation,
      rewardScopeCountText,
      dropPresentation,
      locationRelations,
      floorRangeText,
      locationFloorText,
      locationInformation,
      resultProjection,
      forgingOverview,
      workshopPresentation,
      itemReforge,
      reforgeCommonText,
      reforgeDetailPresentation,
      resultText,
      dropRollText,
      dropText,
      spawnText,
      equipmentRow,
      clothingInformation,
      monsterInformation,
      monsterRow,
      locationRow,
      operationRow,
      skillProgression,
      skillExperience,
      skillBranchOverview,
      skillRow,
      slayerRow,
      promoteEntityPreview,
      queryOverviewRow,
      comparisonDifferences,
      rows,
      filter,
      sort,
    });
  },
);
