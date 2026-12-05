(function (root, factory) {
  "use strict";
  const Contract =
    typeof module === "object" && module.exports
      ? require("../../contracts/cooking.js")
      : root.GuideCookingContract;
  const State =
    typeof module === "object" && module.exports
      ? require("./state.js")
      : root.CookingState;
  const Search =
    typeof module === "object" && module.exports
      ? require("../../ui/search-text.js")
      : root.GuideSearchText;
  const Meal =
    typeof module === "object" && module.exports
      ? require("../../../core/domains/meals/pairing.js")
      : root.GuideMealPlanning;
  const api = factory(Contract, State, Search, Meal);
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuideCookingModel = api;
  }
})(
  typeof window === "undefined" ? globalThis : window,
  (Contract, State, Search, Meal) => {
    "use strict";
    const cache = new WeakMap();
    const eventCache = new WeakMap();
    const detailEventCache = new WeakMap();
    const searchDefinitions = new WeakMap();
    const copy = (value) => JSON.parse(JSON.stringify(value));
    const emptyRegen = () => ({ healthPerSecond: 0, energyPerSecond: 0 });
    const {
      variantName,
      primaryDuration,
      scenarioEffects,
      evaluateSequence,
      effectTime,
      resultNotes,
      findCombinations,
    } = Meal.create({
      index,
      variant,
      targetAttributes: Contract.targetAttributes,
      targetValue: Contract.targetValue,
      sortRows,
    });
    function index(data) {
      if (cache.has(data)) {
        return cache.get(data);
      }
      Contract.validate(data);
      const result = {
        items: new Map(data.items.map((item) => [item.id, item])),
        detailItems: new Map(data.detailItems.map((item) => [item.id, item])),
        ingredients: new Map(
          data.ingredientItems.map((item) => [item.id, item]),
        ),
        recipes: new Map(data.recipes.map((recipe) => [recipe.id, recipe])),
        unlocks: new Map(data.unlocks.map((row) => [row.id, row])),
        acquisition: new Map(data.acquisition.map((row) => [row.id, row])),
        sources: new Map(data.sources.map((row) => [row.id, row])),
        kinds: new Map(data.kinds.map((row) => [row.id, row])),
      };
      cache.set(data, result);
      return result;
    }
    function variant(data, itemId, variantId) {
      const facts = index(data);
      const item = facts.items.get(itemId) || facts.detailItems.get(itemId);
      if (!item) {
        throw new Error("Unknown cooking item ID: " + itemId);
      }
      const selected = variantId
        ? item.variants.find((value) => value.id === variantId)
        : item.variants.find((value) => value.qualityId === "0") ||
          item.variants[0];
      if (!selected) {
        throw new Error("Unknown cooking variant ID: " + variantId);
      }
      return { item, variant: selected };
    }
    function eventBase(data, input) {
      const rule = data.itemEventRules.susan;
      return rule?.prices[input.itemId.slice(3)]?.active;
    }
    function professionPrices(input, base) {
      const prices = {};
      const quality = Math.floor(
        base * (1 + Number(input.qualityId) * 0.25) + 1e-8,
      );
      for (const mode of ["none", "nonartisan", "artisan", "rancher"]) {
        let multiplier = 1;
        if (
          ["nonartisan", "artisan"].includes(mode) &&
          [-75, -79, -80].includes(input.category)
        ) {
          multiplier = Math.fround(multiplier * Math.fround(1.1));
        }
        if (mode === "rancher" && input.rancherEligible) {
          multiplier = Math.fround(multiplier * Math.fround(1.2));
        }
        if (
          mode === "artisan" &&
          input.category === -26 &&
          input.itemId !== "(O)247"
        ) {
          multiplier = Math.fround(multiplier * Math.fround(1.4));
        }
        const price = Math.floor(Math.fround(quality * multiplier));
        prices[mode] = {
          0: price,
          1:
            input.category === -27
              ? Math.trunc(Math.fround(price * Math.fround(1.25)))
              : price,
        };
      }
      return prices;
    }
    function constantCondition(query) {
      if (query == null || query === "") {
        return true;
      }
      const terms = query
        .split(
          /,(?=(?:[^"\\]*(?:\\.[^"\\]*)*"[^"\\]*(?:\\.[^"\\]*)*")*[^"\\]*(?:\\.[^"\\]*)*$)/,
        )
        .map((term) => term.trim().toLowerCase())
        .filter(Boolean);
      return terms.some((term) => ["false", "!true"].includes(term))
        ? false
        : terms.every((term) => ["true", "!false"].includes(term))
          ? true
          : null;
    }
    function modifiedPrice(value, modifiers, mode) {
      if (value === null) {
        return null;
      }
      const active = [];
      let conditional = false;
      for (const modifier of modifiers || []) {
        const condition = constantCondition(modifier.Condition);
        if (condition === false) {
          continue;
        }
        if (condition === null) {
          conditional = true;
          continue;
        }
        if (modifier.RandomAmount?.length) {
          return null;
        }
        active.push(modifier);
      }
      if (conditional && !active.length) {
        return null;
      }
      mode =
        { 0: "Stack", 1: "Minimum", 2: "Maximum" }[mode] || mode || "Stack";
      if (!["Stack", "Minimum", "Maximum"].includes(mode)) {
        return null;
      }
      const values = [];
      let current = value;
      for (const modifier of active) {
        const original = mode === "Stack" ? current : value;
        const amount = modifier.Amount ?? 0;
        const operation = modifier.Modification;
        current =
          operation === 2 || operation === "Multiply"
            ? original * amount
            : operation === 0 || operation === "Add"
              ? original + amount
              : operation === 1 || operation === "Subtract"
                ? original - amount
                : operation === 3 || operation === "Divide"
                  ? amount
                    ? original / amount
                    : null
                  : operation === 4 || operation === "Set"
                    ? amount
                    : null;
        if (current === null) {
          return null;
        }
        values.push(current);
      }
      return Math.trunc(
        values.length
          ? mode === "Minimum"
            ? Math.min(...values)
            : mode === "Maximum"
              ? Math.max(...values)
              : current
          : value,
      );
    }
    function offerPrice(data, input) {
      let price = modifiedPrice(
        eventBase(data, input) * input.multiplier,
        input.entry.PriceModifiers,
        input.entry.PriceModifierMode,
      );
      if (input.entry.IgnoreShopPriceModifiers !== true) {
        price = modifiedPrice(
          price,
          input.shop.PriceModifiers,
          input.shop.PriceModifierMode,
        );
      }
      return price;
    }
    function withEvents(data, events) {
      index(data);
      if (!Contract.record(events) || typeof events.susan !== "boolean") {
        throw new TypeError(
          "Cooking events require an explicit Susan condition",
        );
      }
      const rule = data.itemEventRules.susan;
      if (
        !events.susan ||
        !rule ||
        !data.sources.some((source) => source.id === rule.contentPack)
      ) {
        return data;
      }
      if (eventCache.has(data)) {
        return eventCache.get(data);
      }
      const priceItem = (item) => ({
        ...item,
        variants: item.variants.map((facts) => {
          let value = facts;
          if (facts.priceInput && !facts.priceCases) {
            const salePrices = professionPrices(
              facts.priceInput,
              eventBase(data, facts.priceInput),
            );
            value = { ...value, price: salePrices.none["0"], salePrices };
          }
          const consumption = rule.consumption.find(
            (entry) =>
              entry.itemId === item.id &&
              (facts.preservedItemId ?? null) === entry.preserve,
          );
          if (consumption) {
            const current = consumption.variants.find(
              (entry) =>
                entry.variantId === facts.id &&
                entry.qualityId === facts.qualityId,
            );
            if (!current) {
              throw new TypeError("Missing exact native consumption variant");
            }
            value = { ...value, ...current.active };
          }
          return value;
        }),
      });
      const items = data.items.map(priceItem);
      const detailItems = data.detailItems.map(priceItem);
      const acquisition = data.acquisition.map((fact) =>
        fact.priceInput
          ? { ...fact, price: offerPrice(data, fact.priceInput) }
          : fact,
      );
      const ingredientSources = Object.fromEntries(
        Object.entries(data.ingredientSources).map(([id, sources]) => [
          id,
          sources.map((source) =>
            source.details.some(
              (detail) => detail.id === "price" && detail.priceInput,
            )
              ? {
                  ...source,
                  details: source.details.map((detail) =>
                    detail.id === "price" && detail.priceInput
                      ? {
                          ...detail,
                          amount: offerPrice(data, detail.priceInput),
                        }
                      : detail,
                  ),
                }
              : source,
          ),
        ]),
      );
      const result = {
        ...data,
        items,
        detailItems,
        acquisition,
        ingredientSources,
      };
      eventCache.set(data, result);
      return result;
    }
    function detailEvents(data, reference, preview = { events: {} }) {
      const directory = index(data);
      if (!Contract.record(preview) || !Contract.record(preview.events)) {
        throw new TypeError("Explicit local cooking event preview required");
      }
      const ids = [
        "morganAnimalGoods",
        "morganAnimalGoodsCurrent",
        "marnieCheese",
      ];
      const events = Object.fromEntries(
        ids.map((id) => [
          id,
          Object.hasOwn(preview.events, id) ? preview.events[id] : false,
        ]),
      );
      if (
        Object.values(events).some((value) => typeof value !== "boolean") ||
        (events.morganAnimalGoodsCurrent && !events.morganAnimalGoods)
      ) {
        throw new TypeError(
          "Current-player Morgan requires the any-player event",
        );
      }
      const rule = data.detailEventRules.items.find(
        (item) => item.id === reference.id,
      );
      if (!rule) {
        return { data, controls: [] };
      }
      const selected = rule.variantOverrides.find((value) =>
        Object.entries(value.when).every(
          ([id, enabled]) => events[id] === enabled,
        ),
      );
      if (!selected) {
        throw new TypeError("Missing legal local native event combination");
      }
      let versions = detailEventCache.get(data);
      if (!versions) {
        versions = new Map();
        detailEventCache.set(data, versions);
      }
      let value = versions.get(selected);
      if (!value) {
        const previous =
          directory.items.get(rule.id) || directory.detailItems.get(rule.id);
        const native = directory.ingredients.get(rule.id);
        const item = previous
          ? {
              ...previous,
              name: selected.name,
              description: selected.description,
              variants: selected.variants,
            }
          : {
              ...native,
              name: selected.name,
              description: selected.description,
              isDrink: false,
              kindId: "food",
              priceSource: "cooking",
              variants: selected.variants,
              recipeIds: [],
              acquisitionIds: [],
            };
        value = {
          ...data,
          items: data.items.map((current) =>
            current.id === rule.id ? item : current,
          ),
          detailItems: directory.detailItems.has(rule.id)
            ? data.detailItems.map((current) =>
                current.id === rule.id ? item : current,
              )
            : previous
              ? data.detailItems
              : [...data.detailItems, item],
          ingredientItems: data.ingredientItems.map((current) =>
            current.id === rule.id
              ? {
                  ...current,
                  name: selected.name,
                  description: selected.description,
                }
              : current,
          ),
        };
        versions.set(selected, value);
      }
      return {
        data: value,
        controls: data.detailEventRules.events
          .filter((event) => rule.eventIds.includes(event.id))
          .map((event) => ({
            id: "event:" + event.id,
            kind: "event",
            eventId: event.id,
            label: event.label,
            checked: events[event.id],
          })),
      };
    }
    function salePrice(facts, conditions = null) {
      if (
        conditions !== null &&
        (!Contract.record(conditions) ||
          !["none", "nonartisan", "artisan"].includes(conditions.farmingMode) ||
          typeof conditions.rancher !== "boolean" ||
          typeof conditions.tapper !== "boolean")
      ) {
        throw new TypeError(
          "Cooking price requires explicit derived global conditions",
        );
      }
      const mode = conditions?.rancher
        ? "rancher"
        : conditions?.farmingMode || "none";
      return (
        conditions?.bearKnowledge && facts.bearSalePrices
          ? facts.bearSalePrices
          : facts.salePrices
      )[mode][conditions?.tapper ? "1" : "0"];
    }
    function row(data, item, variantId = null, conditions = null) {
      const facts = variant(data, item.id, variantId).variant;
      const result = evaluateSequence(data, [
        { itemId: item.id, variantId: facts.id },
      ]);
      const i = index(data);
      const recipeIds = item.recipeIds.filter((id) =>
        i.recipes.get(id).variantIds.includes(facts.id),
      );
      const acquisitionIds = item.acquisitionIds.filter(
        (id) =>
          i.acquisition.get(id).kind !== "recipe-shop" &&
          i.acquisition.get(id).variantIds.includes(facts.id),
      );
      const effectGroups = result.activeBuffs.map((buff) => ({
        id: buff.id,
        label:
          buff.id === "food"
            ? "食物增益"
            : buff.id === "drink"
              ? "饮品增益"
              : buff.label.trim() || "未命名效果（ID：" + buff.id + "）",
      }));
      const effectSummary = effectGroups.length
        ? effectGroups.map((group) => group.label).join("；")
        : "无持续效果";
      return {
        id: "cooking-variant:" + JSON.stringify([item.id, facts.id]),
        item,
        variant: facts,
        hasBuff: result.activeBuffs.length > 0,
        effectGroups,
        effectSummary,
        name: variantName(data, item, facts),
        description: item.description,
        contentPack: item.contentPack,
        kindId: item.kindId,
        sourceLabel: i.sources.get(item.contentPack).label,
        kindLabel: i.kinds.get(item.kindId).label,
        price: salePrice(facts, conditions),
        energy: facts.energy,
        health: facts.health,
        attributes: result.attributes,
        regen: result.regen,
        ordinaryDuration: result.ordinaryDuration,
        durationStatus: result.durationStatus,
        ordinaryDurations: result.ordinaryDurations,
        specialEffects: result.specialEffects,
        actions: result.actions,
        notes: resultNotes(result),
        recipeIds,
        acquisitionIds,
        recipes: recipeIds
          .map((id) =>
            recipeSlots(i.recipes.get(id), data, facts)
              .map(ingredientText)
              .join("、"),
          )
          .join("；"),
        acquisition: acquisitionIds
          .map((id) => i.acquisition.get(id).label)
          .join("；"),
        searchText:
          (typeof item.searchText === "string"
            ? item.searchText
            : item.name + " " + item.description) +
          " " +
          (facts.name || "") +
          " " +
          facts.label +
          " " +
          effectSummary +
          " " +
          effectGroups.map((group) => group.id).join(" "),
      };
    }
    function matches(row, filters, data) {
      const ids = filters.attributeIds;
      const all =
        ids === undefined ||
        Contract.targetAttributes(data).every((attribute) =>
          ids.includes(attribute.id),
        );
      return (
        (!filters.sources || filters.sources.includes(row.contentPack)) &&
        (!filters.kinds || filters.kinds.includes(row.kindId)) &&
        (filters.buffMode !== "any" || row.hasBuff) &&
        (filters.buffMode !== "none" || !row.hasBuff) &&
        (all || ids.some((id) => Contract.targetValue(row, id) !== 0)) &&
        row.searchText
          .toLocaleLowerCase()
          .includes((filters.search || "").trim().toLocaleLowerCase())
      );
    }
    function comparisonDifferences(rows, definitions) {
      const excluded = new Set([
        "comparison",
        "name",
        "source",
        "acquisition",
        "recipes",
        "notes",
      ]);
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
      const signature = (row, definition) => {
        if (!row.variant?.id) {
          throw new TypeError(
            "Cooking variant projection required for comparison",
          );
        }
        if (definition.id === "kind") {
          return row.kindId;
        }
        if (definition.id === "effects") {
          return {
            groups: row.effectGroups.map((group) => group.id).sort(),
            special: row.specialEffects
              .map((buff) => ({
                id: buff.id,
                attributes: buff.attributes,
                regen: buff.regen,
                duration: buff.duration,
              }))
              .sort((a, b) => a.id.localeCompare(b.id)),
            actions: row.actions
              .map(
                ({
                  kind,
                  buffId,
                  resource,
                  destinationId,
                  amount,
                  permanent,
                }) => ({
                  kind,
                  buffId,
                  resource,
                  destinationId,
                  amount,
                  permanent,
                }),
              )
              .sort((a, b) => encode(a).localeCompare(encode(b))),
          };
        }
        if (definition.id === "ordinaryDuration") {
          return row.ordinaryDurations
            .map(({ buffId, duration }) => ({ buffId, duration }))
            .sort((a, b) => a.buffId.localeCompare(b.buffId));
        }
        if (["health", "energy"].includes(definition.id)) {
          return {
            value: definition.getValue(row),
            full: row.actions.some(
              (action) =>
                action.kind === "restore-full" &&
                action.resource === definition.id,
            ),
          };
        }
        return definition.getValue(row);
      };
      return rows.length < 2
        ? []
        : definitions
            .filter(
              (definition) =>
                !excluded.has(definition.id) &&
                new Set(rows.map((row) => encode(signature(row, definition))))
                  .size > 1,
            )
            .map((definition) => definition.id);
    }
    function sortRows(data, rows, tableId, sort = ["name", 1]) {
      const definition = State.columnDefinitions(data, tableId).find(
        (column) => column.id === sort[0],
      );
      if (!definition || definition.sortable === false) {
        throw new Error("Unknown cooking sort column");
      }
      const direction = sort[1] === -1 ? -1 : 1;
      const tie = (a, b) =>
        tableId === "pairingCandidates"
          ? a.row.id < b.row.id
            ? -1
            : a.row.id > b.row.id
              ? 1
              : 0
          : a.index - b.index;
      return rows
        .map((row, index) => ({ row, index, value: definition.getValue(row) }))
        .sort((a, b) => {
          const emptyA =
            a.value == null ||
            (typeof a.value === "number" && !Number.isFinite(a.value));
          const emptyB =
            b.value == null ||
            (typeof b.value === "number" && !Number.isFinite(b.value));
          if (emptyA !== emptyB) {
            return emptyA ? 1 : -1;
          }
          if (emptyA) {
            return tie(a, b);
          }
          const result =
            typeof a.value === "number" && typeof b.value === "number"
              ? a.value - b.value
              : String(a.value).localeCompare(String(b.value), "zh-CN");
          return result * direction || tie(a, b);
        })
        .map((value) => value.row);
    }
    function catalogueRows(data, conditions = null) {
      return data.items.flatMap((item) =>
        item.variants.map((facts) => row(data, item, facts.id, conditions)),
      );
    }
    function filterRows(data, rows, filters = {}) {
      return rows.filter((value) => matches(value, filters, data));
    }
    function query(data, filters = {}, sort = ["name", 1], conditions = null) {
      return sortRows(
        data,
        filterRows(data, catalogueRows(data, conditions), filters),
        "catalogue",
        sort,
      ).map((row) => searchPresentation(data, row, filters.search));
    }
    function recipeSlots(recipe, data = null, facts = null) {
      let slots = [
        ...recipe.ingredients,
        ...recipe.missingIngredients.map((ingredient) => ({
          predicateId: JSON.stringify([
            recipe.id,
            "missing-ingredient-quantity",
            ingredient.itemId,
          ]),
          count: null,
          requiredItemId: ingredient.itemId,
          label: ingredient.label,
          candidateItemIds: [ingredient.itemId],
          notCountable: true,
        })),
      ].map((slot) => ({
        ...slot,
        candidateItemIds: [...slot.candidateItemIds],
      }));
      if (data && facts) {
        const i = index(data);
        for (const itemId of facts.ingredientItemIds || []) {
          const slot = slots.find((slot) =>
            slot.candidateItemIds.includes(itemId),
          );
          if (slot) {
            slot.candidateItemIds = [itemId];
            slot.requiredItemId = itemId;
            slot.label = (
              i.ingredients.get(itemId) || i.items.get(itemId)
            ).name;
          }
        }
        if (
          facts.qualityId === "2" &&
          facts.qualitySource.ruleId === "game.CraftingPage.qi-seasoning"
        ) {
          const source = facts.qualitySource;
          const ingredient =
            i.ingredients.get(source.ingredientItemId) ||
            i.items.get(source.ingredientItemId);
          if (!ingredient) {
            throw new TypeError(
              "Unknown quality ingredient: " + source.ingredientItemId,
            );
          }
          slots.push({
            predicateId: JSON.stringify([
              recipe.id,
              source.ruleId,
              source.ingredientItemId,
            ]),
            count: source.ingredientCount,
            requiredItemId: source.ingredientItemId,
            label: ingredient.name,
            candidateItemIds: [ingredient.id],
            countUnit: source.countUnit,
            qualityInput: true,
          });
        }
      }
      return slots;
    }
    const ingredientQuantity = (ingredient) =>
      ingredient.count === null
        ? "（原始配方未提供数量）"
        : " ×" + ingredient.count;
    const ingredientText = (ingredient) =>
      ingredient.label + ingredientQuantity(ingredient);
    function productionIngredientText(data, ingredient) {
      const { qualityIds, copyQualityInput, candidateReferences } = ingredient;
      // Machine output matching also records possible main-input qualities.
      // Only copied quality or an explicit slot restriction qualifies the label.
      if (!qualityIds?.length || (candidateReferences && !copyQualityInput)) {
        return ingredientText(ingredient);
      }
      const qualities = qualityIds
        .map((id) => data.labels.qualities[id])
        .join("／");
      const suffix = "（" + qualities + "）";
      return copyQualityInput
        ? ingredientText(ingredient) + suffix
        : ingredient.label + suffix + ingredientQuantity(ingredient);
    }
    function recipeRow(data, recipe, variantId = null) {
      const i = index(data);
      const item = i.items.get(recipe.outputItemId);
      const facts = variant(
        data,
        item.id,
        variantId || recipe.variantIds[0],
      ).variant;
      if (!recipe.variantIds.includes(facts.id)) {
        throw new TypeError("Recipe does not produce variant: " + facts.id);
      }
      const slots = recipeSlots(recipe, data, facts);
      return {
        id: JSON.stringify(["cooking-production", recipe.id, facts.id]),
        recipe,
        item,
        variant: facts,
        name: variantName(data, item, facts),
        contentPack: item.contentPack,
        kindId: item.kindId,
        sourceLabel: i.sources.get(item.contentPack).label,
        kindLabel: i.kinds.get(item.kindId).label,
        productionKind: "cooking",
        productionKindLabel: "烹饪配方",
        outputCount: recipe.outputCount,
        notCountable: !recipe.isValid,
        ingredientFacts: slots,
        ingredients: slots.map(ingredientText).join("、"),
        unlock: recipe.unlockIds
          .map((id) => i.unlocks.get(id).label)
          .join("；"),
        acquisition: item.acquisitionIds
          .map((id) => i.acquisition.get(id))
          .filter(
            (fact) =>
              fact.kind !== "recipe-shop" && fact.variantIds.includes(facts.id),
          )
          .map((fact) => fact.label)
          .join("；"),
        notes: slots.some((slot) => slot.qualityInput)
          ? "额外调味原料按每次制作计，不乘每次产出数量。"
          : "",
      };
    }
    const productionLabels = Object.freeze({
      machine: "设备加工",
      crafting: "制作配方",
      shop: "购买成品",
      "recipe-shop": "购买配方",
      reward: "奖励获取",
    });
    function acquisitionRow(data, fact, variantId = null) {
      const i = index(data);
      const item = i.items.get(fact.itemId);
      const facts = variant(
        data,
        item.id,
        variantId || fact.variantIds[0],
      ).variant;
      if (!fact.variantIds.includes(facts.id)) {
        throw new TypeError(
          "Acquisition does not produce variant: " + facts.id,
        );
      }
      const ingredients = (fact.ingredients || []).map((slot) => ({
        ...slot,
        candidateItemIds: [...slot.candidateItemIds],
      }));
      const count =
        typeof fact.count === "number" &&
        (fact.maxCount == null || fact.maxCount === fact.count)
          ? fact.count
          : null;
      const cases = (fact.condition?.machineCases || []).filter(
        (value) =>
          String(value.outputQualityId) === facts.qualityId &&
          value.outputPreserve === (facts.preservedItemId || null),
      );
      const copyQuality =
        fact.kind === "machine" && fact.condition?.output?.CopyQuality === true;
      const cask =
        fact.kind === "machine" &&
        fact.condition?.locationRuleId === "game.cask.Cellar-or-CanCaskHere";
      if (
        facts.preservedItemId &&
        fact.condition?.nativeFlavor &&
        ingredients.length
      ) {
        const input =
          i.ingredients.get(facts.preservedItemId) ||
          i.items.get(facts.preservedItemId);
        if (!input || !ingredients[0].candidateItemIds.includes(input.id)) {
          throw new TypeError(
            "Flavored acquisition requires its exact native input: " + facts.id,
          );
        }
        ingredients[0] = {
          ...ingredients[0],
          requiredItemId: input.id,
          label: input.name,
          candidateItemIds: [input.id],
        };
      }
      if (cases.length && ingredients.length) {
        const references = [
          ...new Map(
            cases
              .filter((value) => value.inputItemId !== null)
              .map((value) => {
                const reference = {
                  id: value.inputItemId,
                  quality: value.inputQualityId,
                  preserve: value.inputPreserve,
                };
                return [JSON.stringify(reference), reference];
              }),
          ).values(),
        ];
        const bound =
          facts.preservedItemId &&
          fact.condition.output.PreserveId === "DROP_IN" &&
          cases.every(
            (value) =>
              value.inputItemId === facts.preservedItemId &&
              value.outputPreserve === facts.preservedItemId,
          );
        const input = bound
          ? i.ingredients.get(facts.preservedItemId) ||
            i.items.get(facts.preservedItemId)
          : null;
        if (bound && !input) {
          throw new TypeError("Current preserved machine input must exist");
        }
        ingredients[0] = {
          ...ingredients[0],
          ...(bound
            ? {
                requiredItemId: input.id,
                label: input.name,
                candidateItemIds: [input.id],
              }
            : {}),
          qualityIds: [
            ...new Set(references.map((value) => String(value.quality))),
          ].sort((a, b) => Number(a) - Number(b)),
          candidateReferences: references,
          ...(copyQuality ? { copyQualityInput: true } : {}),
        };
      }
      return {
        id: JSON.stringify(["cooking-acquisition", fact.id, facts.id]),
        recipe: null,
        acquisitionFact: fact,
        item,
        variant: facts,
        name: variantName(data, item, facts),
        contentPack: item.contentPack,
        kindId: item.kindId,
        sourceLabel: i.sources.get(item.contentPack).label,
        kindLabel: i.kinds.get(item.kindId).label,
        productionKind: fact.kind,
        productionKindLabel: productionLabels[fact.kind] || fact.kind,
        outputCount: fact.kind === "recipe-shop" ? null : count,
        notCountable: ingredients.some((slot) => slot.count === null),
        ingredientFacts: ingredients,
        ingredients: ingredients.length
          ? ingredients
              .map((slot) => productionIngredientText(data, slot))
              .join("、")
          : null,
        unlock: null,
        acquisition: fact.label,
        notes: [
          copyQuality
            ? "复制主投入物品质；辅助原料品质不参与复制。"
            : cask
              ? "熟成保持投入物的原料口味。"
              : "",
          fact.conditionLabel || "",
        ]
          .filter(Boolean)
          .join("；"),
      };
    }
    function itemDetailFamily(data, item, selected, conditions) {
      return item.variants
        .filter(
          (value) =>
            (value.preservedItemId || null) ===
            (selected.preservedItemId || null),
        )
        .map((value) => row(data, item, value.id, conditions))
        .sort(
          (a, b) => Number(a.variant.qualityId) - Number(b.variant.qualityId),
        );
    }
    function itemDetailIngredients(productions) {
      const groups = new Map();
      for (const production of productions) {
        for (const [position, slot] of production.ingredientFacts.entries()) {
          const identity = JSON.stringify([
            position,
            slot.predicateId ?? null,
            slot.requiredItemId,
            slot.candidateItemIds,
            slot.candidateVariantIds ?? null,
            slot.candidateReferences ?? null,
            slot.count,
            slot.countUnit ?? null,
            slot.qualityIds ?? null,
            slot.copyQualityInput === true,
            slot.qualityInput === true,
          ]);
          let group = groups.get(identity);
          if (!group) {
            group = { slot, qualityIds: [], variantIds: [] };
            groups.set(identity, group);
          }
          if (!group.qualityIds.includes(production.variant.qualityId)) {
            group.qualityIds.push(production.variant.qualityId);
          }
          group.variantIds.push(production.variant.id);
        }
      }
      return [...groups.values()];
    }
    function ingredientSourceGroups(sources) {
      const groups = new Map();
      for (const source of sources) {
        const id = JSON.stringify(
          source.kind === "shop"
            ? ["ingredient-source-group", "shop", source.shopId]
            : source.kind === "machine" && source.production
              ? [
                  "ingredient-source-group",
                  "machine",
                  source.production.identity,
                ]
              : ["ingredient-source-group", source.kind, source.id],
        );
        let group = groups.get(id);
        if (!group) {
          group = {
            id,
            kind: source.kind,
            label: source.label,
            shopId: source.shopId,
            sources: [],
          };
          groups.set(id, group);
        }
        group.sources.push(source);
      }
      return [...groups.values()];
    }
    function productionRows(data) {
      return [
        ...data.recipes.flatMap((recipe) =>
          recipe.variantIds.map((id) => recipeRow(data, recipe, id)),
        ),
        ...data.acquisition
          .filter((fact) => fact.kind !== "recipe-shop")
          .flatMap((fact) =>
            fact.variantIds.map((id) => acquisitionRow(data, fact, id)),
          ),
      ];
    }
    function ingredientUses(data, itemId, productions = productionRows(data)) {
      const i = index(data);
      if (!i.ingredients.has(itemId) && !i.items.has(itemId)) {
        throw new Error("Unknown cooking ingredient ID: " + itemId);
      }
      const rules = productions
        .filter(
          (row) =>
            row.recipe || ["crafting", "machine"].includes(row.productionKind),
        )
        .map((row) => ({
          row,
          slots: row.ingredientFacts,
          outputItemId: row.item.id,
        }));
      const direct = new Map();
      const reachable = new Set([itemId]);
      for (const rule of rules) {
        const slots = rule.slots.filter((slot) =>
          slot.candidateItemIds.includes(itemId),
        );
        if (slots.length) {
          direct.set(rule, slots);
        }
      }
      let changed = true;
      while (changed) {
        changed = false;
        for (const rule of rules) {
          if (
            !reachable.has(rule.outputItemId) &&
            rule.slots.some((slot) =>
              slot.candidateItemIds.some((id) => reachable.has(id)),
            )
          ) {
            reachable.add(rule.outputItemId);
            changed = true;
          }
        }
      }
      return rules
        .filter((rule) =>
          rule.slots.some((slot) =>
            slot.candidateItemIds.some((id) => reachable.has(id)),
          ),
        )
        .map((rule) => {
          const isDirect = direct.has(rule);
          const matches = (slot) =>
            isDirect
              ? slot.candidateItemIds.includes(itemId)
              : slot.candidateItemIds.some((id) => reachable.has(id));
          const slots = rule.slots.filter(matches);
          const previewSlots = [
            ...slots,
            ...rule.slots.filter((slot) => !matches(slot)),
          ];
          return {
            ...rule.row,
            ingredientDisplayFacts: previewSlots,
            ingredients: previewSlots
              .map((slot) => productionIngredientText(data, slot))
              .join("、"),
            relation: isDirect ? "配方直接需要此原料" : "需先做成其他原料",
            direct: isDirect,
            matchedIngredient: slots
              .map((slot) => productionIngredientText(data, slot))
              .join("、"),
          };
        });
    }
    function searchPresentation(
      data,
      record,
      query,
      visibleColumnIds = null,
      tableId = record.recipe || record.acquisitionFact
        ? "ingredients"
        : "catalogue",
      searchSource = null,
    ) {
      if (!Search.normalize(query)) {
        return record;
      }
      const facts = index(data);
      const result = { ...record };
      if (record.recipeIds) {
        const recipes = record.recipeIds.map((id) => facts.recipes.get(id));
        const shown = Search.prioritize(recipes, query, (recipe) =>
          recipeSlots(recipe, data, record.variant)
            .map(ingredientText)
            .join("、"),
        );
        result.recipes = shown
          .map((recipe) =>
            Search.prioritize(
              recipeSlots(recipe, data, record.variant),
              query,
              ingredientText,
            )
              .map(ingredientText)
              .join("、"),
          )
          .join("；");
      }
      if (record.acquisitionIds) {
        result.acquisition = Search.prioritize(
          record.acquisitionIds.map((id) => facts.acquisition.get(id)),
          query,
          (fact) => fact.label,
        )
          .map((fact) => fact.label)
          .join("；");
      }
      const slots = record.ingredientDisplayFacts || record.ingredientFacts;
      if (slots) {
        result.ingredients = Search.prioritize(slots, query, (slot) =>
          productionIngredientText(data, slot),
        )
          .map((slot) => productionIngredientText(data, slot))
          .join("、");
      }
      let definitions = searchDefinitions.get(data);
      if (!definitions) {
        definitions = new Map();
        searchDefinitions.set(data, definitions);
      }
      if (!definitions.has(tableId)) {
        definitions.set(tableId, State.columnDefinitions(data, tableId));
      }
      const fields = definitions.get(tableId);
      const visible = new Set(
        visibleColumnIds || fields.map((column) => column.id),
      );
      const source =
        searchSource ||
        record.searchText ||
        [
          record.item?.searchText,
          record.item?.name,
          record.item?.description,
          record.variant?.name,
          record.variant?.label,
        ]
          .filter(Boolean)
          .join(" ");
      const candidates = [
        record.item?.searchText,
        record.item?.description,
        record.variant?.name,
        record.variant?.label,
        record.effectSummary,
        source,
      ];
      result.searchMatchText = Search.matchContext(
        candidates,
        query,
        fields
          .filter((column) => visible.has(column.id))
          .map((column) => column.getValue(result)),
      );
      return result;
    }
    function selectionCatalogue(data, items) {
      const sources = index(data).sources;
      const groupKey = (item) =>
        JSON.stringify([item.name, item.contentPack, item.description]);
      const counts = new Map();
      // Same display metadata only determines a visible disambiguation hint. Every
      // record and selection still keeps its independent native item ID.
      for (const item of items) {
        const key = groupKey(item);
        counts.set(key, (counts.get(key) || 0) + 1);
      }
      return items.map((item) => ({
        id: item.id,
        label: item.name,
        description: item.description,
        sourceLabel: sources.get(item.contentPack).label,
        disambiguationId: counts.get(groupKey(item)) > 1 ? item.id : null,
      }));
    }
    function catalogue(data) {
      const i = index(data);
      const ingredientItems = Contract.ingredientIds(data)
        .map((id) => i.ingredients.get(id) || i.items.get(id))
        .filter(Boolean);
      return {
        sources: data.sources,
        kinds: data.kinds,
        ingredientItems: selectionCatalogue(data, ingredientItems),
        exclusionItems: selectionCatalogue(
          data,
          data.items.filter((item) =>
            item.variants.some((variant) =>
              variant.buffs.some((buff) => buff.duration.kind !== "none"),
            ),
          ),
        ),
        attributes: data.attributes,
      };
    }
    function project(data, preferences, conditions) {
      const state = State.normalize(data, preferences);
      const visible = withEvents(data, { susan: conditions?.susan === true });
      const base = sortRows(
        visible,
        filterRows(visible, catalogueRows(visible, conditions), state.filters),
        "catalogue",
        state.sorts.catalogue,
      );
      const rows = base.map((row) =>
        searchPresentation(
          visible,
          row,
          state.filters.search,
          state.visibleColumns.catalogue,
          "catalogue",
        ),
      );
      const allowed = new Set(base.map((row) => row.variant.id));
      const searchSources = new Map(
        base.map((row) => [row.variant.id, row.searchText]),
      );
      const choices = catalogue(visible);
      const ingredientRows =
        state.recipe.ingredientId &&
        choices.ingredientItems.some(
          (item) => item.id === state.recipe.ingredientId,
        )
          ? ingredientUses(visible, state.recipe.ingredientId).filter((row) =>
              allowed.has(row.variant.id),
            )
          : [];
      return {
        data: visible,
        rows,
        ingredientRows: sortRows(
          visible,
          ingredientRows,
          "ingredients",
          state.sorts.ingredients,
        ).map((row) =>
          searchPresentation(
            visible,
            row,
            state.filters.search,
            state.visibleColumns.ingredients,
            "ingredients",
            searchSources.get(row.variant.id),
          ),
        ),
        catalogue: choices,
      };
    }
    return Object.freeze({
      searchPresentation,
      validate: Contract.validate,
      index,
      variant,
      variantName,
      effectTime,
      primaryDuration,
      scenarioEffects,
      evaluateSequence,
      withEvents,
      detailEvents,
      row,
      catalogueRows,
      filterRows,
      catalogue,
      query,
      sortRows,
      comparisonDifferences,
      recipeSlots,
      recipeRow,
      acquisitionRow,
      productionRows,
      itemDetailFamily,
      itemDetailIngredients,
      ingredientSourceGroups,
      ingredientUses,
      findCombinations,
      project,
    });
  },
);
