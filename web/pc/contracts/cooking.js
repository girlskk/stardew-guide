(function (root, factory) {
  "use strict";
  const api = factory(
    typeof module === "object" && module.exports
      ? require("../features/items/facts.js")
      : root.GuideItemFacts,
  );
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuideCookingContract = api;
  }
})(typeof window === "undefined" ? globalThis : window, (ItemFacts) => {
  "use strict";
  const record = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  const finite = (v) => typeof v === "number" && Number.isFinite(v);
  const fail = (message) => {
    throw new TypeError("Cooking contract: " + message);
  };
  function id(value, where) {
    if (typeof value !== "string" || !value || value !== value.trim()) {
      fail("invalid " + where);
    }
    return value;
  }
  function machineIdentity(value) {
    id(value, "native machine identity");
    if (
      (value !== "Mill" &&
        (!/^\(BC\).+/.test(value) || value === "(BC)Mill")) ||
      /[\u0000-\u001f\u007f]/.test(value)
    ) {
      fail("machine identity must be native Mill or a qualified (BC) item");
    }
    return value;
  }
  function list(value, where) {
    if (!Array.isArray(value)) {
      fail("missing " + where);
    }
    return value;
  }
  function sceneObject(value) {
    if (value === null) {
      return;
    }
    if (
      !record(value) ||
      Object.keys(value).sort().join("|") !==
        "appearance|brief|kind|ruleId|sourceRefs" ||
      ![
        "stone-node",
        "weed",
        "twig",
        "artifact-spot",
        "seed-spot",
        "gold-pot",
        "unverified-litter",
      ].includes(value.kind)
    ) {
      fail("explicit scene object role required");
    }
    id(value.ruleId, "scene object rule");
    id(value.brief, "scene object brief");
    if (value.brief.length > 160) {
      fail("scene object brief too long");
    }
    const appearance = value.appearance;
    if (
      !record(appearance) ||
      Object.keys(appearance).sort().join("|") !==
        "coverage|methodIds|summary" ||
      !["known", "not-assessed"].includes(appearance.coverage)
    ) {
      fail("explicit scene appearance required");
    }
    const methods = list(appearance.methodIds, "scene appearance methods");
    if (
      methods.length > 1 ||
      methods.some((method) => method !== "spawn") ||
      methods.length > 0 !== (appearance.coverage === "known")
    ) {
      fail("scene appearance requires verified spawn facts");
    }
    id(appearance.summary, "scene appearance summary");
    if (appearance.summary.length > 500) {
      fail("scene appearance summary too long");
    }
    const refs = list(value.sourceRefs, "scene object sources");
    if (!refs.length) {
      fail("scene object sources required");
    }
    for (const ref of refs) {
      id(ref, "scene object source");
    }
  }
  function unique(values, where) {
    const ids = new Set();
    for (const value of values) {
      const key = id(value.id, where);
      if (ids.has(key)) {
        fail("duplicate " + where + ": " + key);
      }
      ids.add(key);
    }
    return ids;
  }
  function duration(value) {
    if (
      !record(value) ||
      !["timed", "day", "none", "unknown"].includes(value.kind)
    ) {
      fail("invalid duration");
    }
    if (
      value.kind === "timed" &&
      (!finite(value.milliseconds) || value.milliseconds <= 0)
    ) {
      fail("invalid timed duration");
    }
    if (value.kind !== "timed" && value.milliseconds !== null) {
      fail("non-timed duration requires null milliseconds");
    }
  }
  function ingredientIds(data) {
    const ids = new Set();
    const itemMap = new Map(data.items.map((item) => [item.id, item]));
    for (const recipe of data.recipes) {
      for (const slot of recipe.ingredients) {
        for (const key of slot.candidateItemIds) {
          ids.add(key);
        }
      }
      for (const slot of recipe.missingIngredients) {
        ids.add(slot.itemId);
      }
      const item = itemMap.get(recipe.outputItemId);
      for (const variant of item.variants) {
        if (
          recipe.variantIds.includes(variant.id) &&
          variant.qualitySource?.ruleId === "game.CraftingPage.qi-seasoning"
        ) {
          ids.add(variant.qualitySource.ingredientItemId);
        }
      }
    }
    for (const fact of data.acquisition) {
      if (["crafting", "machine"].includes(fact.kind)) {
        for (const slot of fact.ingredients || []) {
          for (const key of slot.candidateItemIds) {
            ids.add(key);
          }
        }
      }
    }
    return [...ids];
  }
  function targetAttributes(data) {
    return [
      ...data.attributes,
      { id: "regenHealth", label: data.labels.healthRegen, unit: "health/s" },
      { id: "regenEnergy", label: data.labels.energyRegen, unit: "energy/s" },
    ];
  }
  function targetValue(result, id) {
    return id === "regenHealth"
      ? result.regen.healthPerSecond
      : id === "regenEnergy"
        ? result.regen.energyPerSecond
        : result.attributes[id] || 0;
  }
  function slotRequirement(slot) {
    if (
      !Object.hasOwn(slot, "requiredItemId") ||
      (slot.requiredItemId !== null &&
        (typeof slot.requiredItemId !== "string" ||
          !/^\(O\).+/.test(slot.requiredItemId) ||
          !Array.isArray(slot.candidateItemIds) ||
          slot.candidateItemIds.some((id) => id !== slot.requiredItemId)))
    ) {
      fail("explicit native ingredient requirement identity required");
    }
  }
  function eventRules(value) {
    if (!record(value) || Object.keys(value).some((key) => key !== "susan")) {
      fail("invalid current item event rules");
    }
    for (const rule of Object.values(value)) {
      if (
        !record(rule) ||
        Object.keys(rule).sort().join("|") !==
          "consumption|contentPack|eventId|playerScope|prices|sourceRefs" ||
        rule.eventId !== "5407917" ||
        rule.playerScope !== "any-player" ||
        rule.contentPack !== "SVE" ||
        !record(rule.prices) ||
        Object.keys(rule.prices).sort().join("|") !== "303|346|459"
      ) {
        fail("invalid Susan native item rule");
      }
      for (const prices of Object.values(rule.prices)) {
        if (
          !record(prices) ||
          Object.keys(prices).sort().join("|") !== "active|base" ||
          Object.values(prices).some(
            (price) => !Number.isSafeInteger(price) || price < 0,
          )
        ) {
          fail("invalid event object price");
        }
      }
      const consumption = list(rule.consumption, "event consumption");
      if (consumption.length !== 1) {
        fail("explicit plain wine event rule required");
      }
      const entry = consumption[0];
      if (
        !record(entry) ||
        Object.keys(entry).sort().join("|") !==
          "activeEdibility|baseEdibility|itemId|preserve|sourceRefs|variants" ||
        entry.itemId !== "(O)348" ||
        entry.preserve !== null ||
        entry.baseEdibility !== 20 ||
        entry.activeEdibility !== 60
      ) {
        fail("explicit native plain wine scope required");
      }
      const variants = list(entry.variants, "event consumption variants");
      if (
        variants.length !== 4 ||
        new Set(variants.map((value) => value.qualityId)).size !== 4 ||
        new Set(variants.map((value) => value.variantId)).size !== 4
      ) {
        fail("complete unique plain wine qualities required");
      }
      for (const variant of variants) {
        if (
          !record(variant) ||
          Object.keys(variant).sort().join("|") !==
            "active|base|qualityId|variantId" ||
          !["0", "1", "2", "4"].includes(variant.qualityId)
        ) {
          fail("invalid consumption quality");
        }
        id(variant.variantId, "event consumption variant");
        for (const state of [variant.base, variant.active]) {
          if (
            !record(state) ||
            Object.keys(state).sort().join("|") !== "energy|health" ||
            Object.values(state).some(
              (value) => !Number.isSafeInteger(value) || value < 0,
            )
          ) {
            fail("invalid explicit recovery points");
          }
        }
      }
      for (const refs of [rule.sourceRefs, entry.sourceRefs]) {
        if (!list(refs, "item event sources").length) {
          fail("item event sources required");
        }
        for (const ref of refs) {
          id(ref, "item event source");
        }
      }
    }
  }
  function priceInput(value, kind, rules) {
    if (value === null) {
      return;
    }
    if (
      !record(value) ||
      value.kind !== kind ||
      typeof value.itemId !== "string" ||
      !value.itemId.startsWith("(O)") ||
      !rules.susan?.prices[value.itemId.slice(3)]
    ) {
      fail("invalid current event price input");
    }
    if (kind === "object-sale") {
      if (
        Object.keys(value).sort().join("|") !==
          "category|itemId|kind|qualityId|rancherEligible" ||
        !Number.isInteger(value.category) ||
        !["0", "1", "2", "4"].includes(value.qualityId) ||
        typeof value.rancherEligible !== "boolean"
      ) {
        fail("invalid event sale inputs");
      }
      return;
    }
    if (
      Object.keys(value).sort().join("|") !==
        "currency|currencyLabel|entry|itemId|kind|multiplier|shop" ||
      ![1, 2, 10].includes(value.multiplier) ||
      !record(value.entry) ||
      !record(value.shop) ||
      typeof value.currencyLabel !== "string"
    ) {
      fail("invalid event offer inputs");
    }
    if (
      Object.keys(value.entry).sort().join("|") !==
        "IgnoreShopPriceModifiers|PriceModifierMode|PriceModifiers" ||
      Object.keys(value.shop).sort().join("|") !==
        "PriceModifierMode|PriceModifiers" ||
      (value.entry.IgnoreShopPriceModifiers !== null &&
        typeof value.entry.IgnoreShopPriceModifiers !== "boolean")
    ) {
      fail("invalid event price layers");
    }
    for (const layer of [value.entry, value.shop]) {
      if (
        layer.PriceModifierMode !== null &&
        typeof layer.PriceModifierMode !== "string" &&
        !Number.isInteger(layer.PriceModifierMode)
      ) {
        fail("invalid event modifier mode");
      }
      if (
        layer.PriceModifiers !== null &&
        !Array.isArray(layer.PriceModifiers)
      ) {
        fail("invalid event modifiers");
      }
      for (const modifier of layer.PriceModifiers || []) {
        if (
          !record(modifier) ||
          (modifier.Condition != null &&
            typeof modifier.Condition !== "string") ||
          (modifier.Amount != null && !finite(modifier.Amount)) ||
          (modifier.RandomAmount != null &&
            (!Array.isArray(modifier.RandomAmount) ||
              modifier.RandomAmount.some((amount) => !finite(amount))))
        ) {
          fail("invalid event modifier");
        }
      }
    }
  }
  function validate(data) {
    if (!record(data) || !["vanilla", "modded"].includes(data.profile)) {
      fail("current cooking profile required");
    }
    if (Object.hasOwn(data, "eventPriceRules")) {
      fail("retired event price rules");
    }
    eventRules(data.itemEventRules);
    if (data.profile === "vanilla" && Object.keys(data.itemEventRules).length) {
      fail("vanilla event price rules must be empty");
    }
    if (
      !record(data.labels) ||
      typeof data.labels.healthRegen !== "string" ||
      typeof data.labels.energyRegen !== "string" ||
      !record(data.labels.qualities) ||
      typeof data.labels.qualities["0"] !== "string" ||
      typeof data.labels.qualities["2"] !== "string" ||
      typeof data.labels.qualities["1"] !== "string" ||
      typeof data.labels.qualities["4"] !== "string"
    ) {
      fail("configured current labels required");
    }
    const attributes = unique(
      list(data.attributes, "attributes"),
      "attribute ID",
    );
    const sources = unique(list(data.sources, "sources"), "source ID");
    const kinds = unique(list(data.kinds, "kinds"), "kind ID");
    const items = unique(list(data.items, "items"), "item ID");
    const itemMap = new Map(data.items.map((item) => [item.id, item]));
    const itemVariants = new Map();
    const variantIds = new Set();
    const detailItems = unique(
      list(data.detailItems, "detailItems"),
      "detail item ID",
    );
    for (const key of detailItems) {
      if (items.has(key)) {
        fail("detail item duplicates catalogue identity: " + key);
      }
    }
    function variantFacts(variant, itemId) {
      if (
        !["0", "1", "2", "4"].includes(variant.qualityId) ||
        typeof variant.label !== "string" ||
        (variant.name !== undefined && typeof variant.name !== "string")
      ) {
        fail("invalid quality/name: " + variant.id);
      }
      for (const pack of list(variant.contentPacks, "variant content packs")) {
        if (!sources.has(pack)) {
          fail("unknown variant content dependency");
        }
      }
      if (
        Object.hasOwn(variant, "isEdible") &&
        typeof variant.isEdible !== "boolean"
      ) {
        fail("invalid explicit consumption eligibility");
      }
      if (variant.qualityId === "0") {
        if (variant.qualitySource !== null) {
          fail("normal quality requires null quality source");
        }
      } else {
        const source = variant.qualitySource;
        if (!record(source)) {
          fail("nonordinary quality requires explicit source");
        }
        if (source.ruleId === "game.CraftingPage.qi-seasoning") {
          if (
            variant.qualityId !== "2" ||
            Object.keys(source).length !== 4 ||
            source.ingredientItemId !== "(O)917" ||
            source.ingredientCount !== 1 ||
            source.countUnit !== "craft"
          ) {
            fail("invalid Qi seasoning source");
          }
        } else if (source.ruleId === "game.Object.obtainable-quality") {
          if (
            Object.keys(source).sort().join("|") !==
              "qualityId|ruleId|sourceRefs" ||
            source.qualityId !== variant.qualityId ||
            !list(source.sourceRefs, "obtainable quality sources").length
          ) {
            fail("invalid obtainable quality source");
          }
          for (const reference of source.sourceRefs) {
            id(reference, "obtainable quality source");
          }
        } else if (source.ruleId === "game.FarmAnimal.product-quality") {
          if (
            Object.keys(source).sort().join("|") !==
              "animalIds|productItemId|ruleId" ||
            source.productItemId !== itemId ||
            !list(source.animalIds, "animal sources").length ||
            new Set(source.animalIds).size !== source.animalIds.length
          ) {
            fail("invalid animal product quality source");
          }
          for (const animalId of source.animalIds) {
            id(animalId, "animal source ID");
          }
        } else {
          fail("unknown quality source");
        }
      }
      if (
        Object.hasOwn(variant, "description") &&
        (typeof variant.description !== "string" ||
          /\{\d+\}/.test(variant.description))
      ) {
        fail("invalid native instance description");
      }
      for (const field of ["price", "energy", "health"]) {
        if (variant[field] !== null && !finite(variant[field])) {
          fail("invalid " + field + ": " + variant.id);
        }
      }
      if (
        variant.price !== null &&
        (variant.price < 0 || !Number.isInteger(variant.price))
      ) {
        fail("invalid sale price");
      }
      if (!record(variant.salePrices)) {
        fail("missing current profession sale prices");
      }
      for (const mode of ["none", "nonartisan", "artisan", "rancher"]) {
        if (!record(variant.salePrices[mode])) {
          fail("missing profession sale mode");
        }
        for (const tapper of ["0", "1"]) {
          const value = variant.salePrices[mode][tapper];
          if (
            value !== null &&
            (!finite(value) || value < 0 || !Number.isInteger(value))
          ) {
            fail("invalid profession sale price");
          }
        }
      }
      if (variant.salePrices.none["0"] !== variant.price) {
        fail("base sale price does not match no-profession fact");
      }
      if (Object.hasOwn(variant, "bearSalePrices")) {
        for (const mode of ["none", "nonartisan", "artisan", "rancher"]) {
          for (const tapper of ["0", "1"]) {
            const price = variant.bearSalePrices?.[mode]?.[tapper];
            if (price !== null && (!Number.isSafeInteger(price) || price < 0)) {
              fail("invalid explicit bear sale price");
            }
          }
        }
      }
      if (Object.hasOwn(variant, "priceCases")) {
        for (const value of list(variant.priceCases, "variable sale cases")) {
          if (
            !record(value) ||
            (value.basePrice !== null &&
              (!finite(value.basePrice) || value.basePrice < 0)) ||
            (value.inputItemId !== null &&
              !/^\(O\).+/.test(value.inputItemId)) ||
            (value.inputPreserve !== null &&
              !/^\(O\).+/.test(value.inputPreserve)) ||
            !list(value.sourceRefs, "variable sale provenance").length
          ) {
            fail("invalid variable sale case");
          }
        }
      }
      priceInput(variant.priceInput, "object-sale", data.itemEventRules);
      if (
        variant.priceInput &&
        (variant.priceInput.itemId !== itemId ||
          variant.priceInput.qualityId !== variant.qualityId)
      ) {
        fail("event sale input must match its native variant");
      }
      list(variant.buffs, "buffs");
      list(variant.actions, "actions");
      for (const buff of variant.buffs) {
        id(buff.id, "buff identity");
        id(buff.effectInstanceId, "buff source instance");
        if (
          typeof buff.label !== "string" ||
          !["ordinary", "special"].includes(buff.kind) ||
          !record(buff.attributes)
        ) {
          fail("invalid buff");
        }
        duration(buff.duration);
        for (const [key, value] of Object.entries(buff.attributes)) {
          if (!attributes.has(key) || !finite(value)) {
            fail("unknown/nonfinite attribute: " + key);
          }
        }
        if (
          !record(buff.regen) ||
          !finite(buff.regen.healthPerSecond) ||
          !finite(buff.regen.energyPerSecond)
        ) {
          fail("invalid regeneration");
        }
      }
      for (const action of variant.actions) {
        id(action.id, "action ID");
        if (
          ![
            "restore-full",
            "increase-maximum",
            "remove-buff",
            "clear-status",
            "warp",
            "apply-buff",
          ].includes(action.kind)
        ) {
          fail("unknown consumption action");
        }
        if (action.condition !== null) {
          fail("unsupported conditional consumption action");
        }
        if (
          action.kind === "restore-full" &&
          !["health", "energy"].includes(action.resource)
        ) {
          fail("invalid recovery resource");
        }
        if (
          action.kind === "increase-maximum" &&
          (action.resource !== "energy" ||
            !Number.isSafeInteger(action.amount) ||
            action.amount <= 0 ||
            action.permanent !== true)
        ) {
          fail("explicit permanent energy maximum increase required");
        }
        if (["remove-buff", "apply-buff"].includes(action.kind)) {
          id(action.buffId, "action buff ID");
        }
        if (
          action.kind === "apply-buff" &&
          !variant.buffs.some((buff) => buff.id === action.buffId)
        ) {
          fail("apply-buff action requires explicit buff facts");
        }
      }
    }
    for (const item of [...data.items, ...data.detailItems]) {
      if (
        typeof item.name !== "string" ||
        typeof item.description !== "string" ||
        !sources.has(item.contentPack) ||
        !kinds.has(item.kindId) ||
        typeof item.isDrink !== "boolean"
      ) {
        fail("invalid item metadata: " + item.id);
      }
      if (
        Object.hasOwn(item, "priceSource") &&
        !["cooking", "fish"].includes(item.priceSource)
      ) {
        fail("invalid explicit price source");
      }
      const variants = list(item.variants, "variants");
      if (!variants.length) {
        fail("item without variants: " + item.id);
      }
      unique(variants, "variant ID");
      itemVariants.set(
        item.id,
        new Map(variants.map((value) => [value.id, value])),
      );
      for (const variant of variants) {
        if (variantIds.has(variant.id)) {
          fail("duplicate global variant ID: " + variant.id);
        }
        variantIds.add(variant.id);
        variantFacts(variant, item.id);
      }
    }
    for (const rule of Object.values(data.itemEventRules)) {
      for (const entry of rule.consumption) {
        const target = [...data.items, ...data.detailItems].find(
          (item) => item.id === entry.itemId,
        );
        if (target) {
          const candidates = target.variants.filter(
            (value) => value.preservedItemId == null,
          );
          if (
            candidates.length !== entry.variants.length ||
            entry.variants.some(
              (value) =>
                !candidates.some(
                  (candidate) =>
                    candidate.id === value.variantId &&
                    candidate.qualityId === value.qualityId,
                ),
            )
          ) {
            fail("plain wine event must bind exact native variant scope");
          }
        }
      }
    }
    for (const item of data.detailItems) {
      if (
        list(item.recipeIds, "detail recipe IDs").length ||
        list(item.acquisitionIds, "detail acquisition IDs").length
      ) {
        fail("detail ingredients do not enter the main production catalogue");
      }
    }
    const recipes = unique(list(data.recipes, "recipes"), "recipe ID");
    const ingredientItemIds = unique(
      list(data.ingredientItems, "ingredientItems"),
      "ingredient item ID",
    );
    const internalIds = unique(
      list(data.internalItems, "internalItems"),
      "internal item ID",
    );
    ItemFacts.validate(data.itemFacts, {
      itemIds: new Set([...items, ...detailItems, ...ingredientItemIds]),
      sourceIds: sources,
      requiredItems: data.ingredientItems.map((item) => ({
        id: item.id,
        scene: item.sceneObject !== null,
        contentPack: item.contentPack,
      })),
    });
    for (const item of data.internalItems) {
      if (
        !/^\(O\).+/.test(item.id) ||
        items.has(item.id) ||
        detailItems.has(item.id) ||
        ingredientItemIds.has(item.id) ||
        item.kind !== "technical-placeholder" ||
        !id(item.contentPack, "internal content owner") ||
        !/^[A-Z][A-Z0-9_-]*$/.test(item.contentPack) ||
        !list(item.sourceRefs, "internal source references").length
      ) {
        fail("invalid internal technical object: " + item.id);
      }
      for (const reference of item.sourceRefs) {
        id(reference, "internal source reference");
      }
    }
    for (const ingredient of data.ingredientItems) {
      if (
        typeof ingredient.name !== "string" ||
        typeof ingredient.description !== "string" ||
        !sources.has(ingredient.contentPack)
      ) {
        fail(
          "configured ingredient name/description required: " + ingredient.id,
        );
      }
      if (
        !Object.hasOwn(ingredient, "nativeType") ||
        (ingredient.nativeType !== null &&
          typeof ingredient.nativeType !== "string") ||
        !Object.hasOwn(ingredient, "nativeCategory") ||
        (ingredient.nativeCategory !== null &&
          !Number.isInteger(ingredient.nativeCategory))
      ) {
        fail("native ingredient type/category required: " + ingredient.id);
      }
      sceneObject(ingredient.sceneObject);
      const refs = list(ingredient.sourceRefs, "ingredient source references");
      if (!refs.length) {
        fail("ingredient source references required: " + ingredient.id);
      }
      for (const reference of refs) {
        id(reference, "ingredient source reference");
      }
    }
    const detailEvents = data.detailEventRules;
    if (
      !record(detailEvents) ||
      Object.keys(detailEvents).sort().join("|") !== "events|items"
    ) {
      fail("current local detail event rules required");
    }
    const eventIds = unique(
      list(detailEvents.events, "detail events"),
      "detail event",
    );
    const eventItems = unique(
      list(detailEvents.items, "detail event items"),
      "detail event native item",
    );
    if (
      (detailEvents.events.length && !sources.has("SVE")) ||
      (data.profile === "vanilla" &&
        (detailEvents.events.length || detailEvents.items.length))
    ) {
      fail("local detail events require enabled SVE facts");
    }
    const eventKinds = {
      morganAnimalGoods: ["5978939", "any-player"],
      morganAnimalGoodsCurrent: ["5978939", "current-player"],
      marnieCheese: ["1000026", "any-player"],
    };
    for (const event of detailEvents.events) {
      if (
        Object.keys(event).sort().join("|") !==
          "description|id|itemIds|label|nativeEventId|playerScope|sourceRefs" ||
        !Object.hasOwn(eventKinds, event.id) ||
        event.nativeEventId !== eventKinds[event.id][0] ||
        event.playerScope !== eventKinds[event.id][1] ||
        typeof event.description !== "string"
      ) {
        fail("invalid native local detail event");
      }
      id(event.label, "detail event label");
      const refs = list(event.sourceRefs, "detail event sources");
      if (!refs.length) {
        fail("detail event sources required");
      }
      for (const ref of refs) {
        id(ref, "detail event source");
      }
      const affected = list(event.itemIds, "detail event item scope");
      if (
        !affected.length ||
        new Set(affected).size !== affected.length ||
        affected.some((key) => !eventItems.has(key))
      ) {
        fail("invalid local detail event item scope");
      }
    }
    for (const item of detailEvents.items) {
      if (
        Object.keys(item).sort().join("|") !== "eventIds|id|variantOverrides" ||
        !ingredientItemIds.has(item.id)
      ) {
        fail("invalid local detail native item");
      }
      const scoped = list(item.eventIds, "local item events");
      if (
        !scoped.length ||
        new Set(scoped).size !== scoped.length ||
        scoped.some((key) => !eventIds.has(key))
      ) {
        fail("invalid local item event scope");
      }
      for (const event of detailEvents.events) {
        if (event.itemIds.includes(item.id) !== scoped.includes(event.id)) {
          fail("inconsistent native detail event scope");
        }
      }
      const cases = list(item.variantOverrides, "local native variants");
      const signatures = new Set();
      let candidates = null;
      const related =
        scoped.includes("morganAnimalGoods") &&
        scoped.includes("morganAnimalGoodsCurrent");
      const expected =
        2 ** scoped.length - (related ? 2 ** (scoped.length - 2) : 0);
      if (cases.length !== expected) {
        fail("incomplete legal detail event combinations");
      }
      for (const entry of cases) {
        if (
          Object.keys(entry).sort().join("|") !==
            "description|name|sourceRefs|variants|when" ||
          !record(entry.when) ||
          Object.keys(entry.when).sort().join("|") !==
            [...scoped].sort().join("|") ||
          Object.values(entry.when).some(
            (value) => typeof value !== "boolean",
          ) ||
          (related &&
            entry.when.morganAnimalGoodsCurrent &&
            !entry.when.morganAnimalGoods) ||
          typeof entry.description !== "string"
        ) {
          fail("invalid local detail event combination");
        }
        id(entry.name, "local event item name");
        const signature = JSON.stringify(
          [...scoped].sort().map((key) => entry.when[key]),
        );
        if (signatures.has(signature)) {
          fail("duplicate local detail event combination");
        }
        signatures.add(signature);
        const variants = list(entry.variants, "local detail variants");
        if (!variants.length) {
          fail("local detail variants required");
        }
        unique(variants, "local detail variant");
        for (const variant of variants) {
          if (
            typeof variant.isEdible !== "boolean" ||
            variant.preservedItemId != null
          ) {
            fail("explicit plain local variant eligibility required");
          }
          variantFacts(variant, item.id);
        }
        const current = JSON.stringify(
          variants.map((variant) => [variant.id, variant.qualityId]),
        );
        if (candidates !== null && candidates !== current) {
          fail("local event must not change legal native qualities");
        }
        candidates = current;
        const refs = list(entry.sourceRefs, "local event item sources");
        if (!refs.length) {
          fail("local event item sources required");
        }
        for (const ref of refs) {
          id(ref, "local event item source");
        }
      }
    }
    for (const recipe of data.recipes) {
      if (
        !itemMap.has(recipe.outputItemId) ||
        !Number.isInteger(recipe.outputCount) ||
        recipe.outputCount < 1 ||
        typeof recipe.isValid !== "boolean"
      ) {
        fail("invalid recipe output/status");
      }
      const outputVariants = itemVariants.get(recipe.outputItemId);
      if (!list(recipe.variantIds, "recipe output variant IDs").length) {
        fail("empty recipe variant IDs");
      }
      if (new Set(recipe.variantIds).size !== recipe.variantIds.length) {
        fail("duplicate recipe output variant");
      }
      for (const key of recipe.variantIds) {
        if (!outputVariants.has(key)) {
          fail("unknown recipe output variant: " + key);
        }
        const facts = outputVariants.get(key);
        if (
          facts.qualityId === "2" &&
          (facts.qualitySource.ruleId !== "game.CraftingPage.qi-seasoning" ||
            !ingredientItemIds.has(facts.qualitySource.ingredientItemId))
        ) {
          fail("recipe gold requires its explicit available seasoning input");
        }
      }
      for (const ingredient of list(recipe.ingredients, "ingredients")) {
        slotRequirement(ingredient);
        id(ingredient.predicateId, "ingredient predicate");
        if (
          !Number.isInteger(ingredient.count) ||
          ingredient.count < 1 ||
          typeof ingredient.label !== "string"
        ) {
          fail("invalid ingredient");
        }
        for (const key of list(
          ingredient.candidateItemIds,
          "candidate item IDs",
        )) {
          if (!ingredientItemIds.has(key) && !items.has(key)) {
            fail("unknown ingredient candidate: " + key);
          }
        }
      }
      for (const missing of list(
        recipe.missingIngredients,
        "missing ingredients",
      )) {
        if (
          (!ingredientItemIds.has(missing.itemId) &&
            !items.has(missing.itemId)) ||
          missing.count !== null ||
          typeof missing.label !== "string"
        ) {
          fail("invalid explicit missing ingredient quantity");
        }
      }
      if (recipe.isValid && recipe.missingIngredients.length) {
        fail("valid recipe has missing quantities");
      }
    }
    const unlocks = unique(list(data.unlocks, "unlocks"), "unlock ID");
    const acquisition = unique(
      list(data.acquisition, "acquisition"),
      "acquisition ID",
    );
    const acquisitionMap = new Map(
      data.acquisition.map((fact) => [fact.id, fact]),
    );
    for (const fact of data.acquisition) {
      if (
        !itemMap.has(fact.itemId) ||
        typeof fact.kind !== "string" ||
        typeof fact.label !== "string"
      ) {
        fail("invalid acquisition output/type");
      }
      const variants = itemVariants.get(fact.itemId);
      if (
        !list(fact.variantIds, "acquisition variant IDs").length &&
        !(
          fact.kind === "machine" &&
          Array.isArray(fact.condition?.machineCases) &&
          fact.condition.machineCases.every(
            (value) => value.status === "unresolved",
          )
        )
      ) {
        fail("empty acquisition variant IDs");
      }
      if (new Set(fact.variantIds).size !== fact.variantIds.length) {
        fail("duplicate acquisition output variant");
      }
      for (const key of fact.variantIds) {
        if (!variants.has(key)) {
          fail("unknown acquisition output variant: " + key);
        }
      }
      if (fact.ingredients !== undefined) {
        for (const ingredient of list(
          fact.ingredients,
          "acquisition ingredients",
        )) {
          slotRequirement(ingredient);
          if (
            (ingredient.count !== null &&
              (!finite(ingredient.count) || ingredient.count <= 0)) ||
            typeof ingredient.label !== "string"
          ) {
            fail("invalid acquisition ingredient");
          }
          for (const key of list(
            ingredient.candidateItemIds,
            "acquisition candidate item IDs",
          )) {
            if (!ingredientItemIds.has(key) && !items.has(key)) {
              fail("unknown acquisition ingredient candidate: " + key);
            }
          }
        }
      }
    }
    for (const fact of data.acquisition) {
      if (["shop", "recipe-shop"].includes(fact.kind)) {
        id(fact.shopId, "acquisition shop ID");
        if (
          !Object.hasOwn(fact, "offerId") ||
          (fact.offerId !== null &&
            (typeof fact.offerId !== "string" || !fact.offerId))
        ) {
          fail("explicit native acquisition offer ID or null required");
        }
        priceInput(fact.priceInput, "object-offer", data.itemEventRules);
        if (fact.priceInput && fact.priceInput.itemId !== fact.itemId) {
          fail("event quote must match its native offer output");
        }
      }
    }
    for (const fact of data.acquisition) {
      if (fact.kind === "machine") {
        machineIdentity(fact.machineId);
        const requirement = fact.condition?.inputRequirement;
        if (
          !record(requirement) ||
          Object.keys(requirement).sort().join("|") !== "itemId|tags" ||
          (requirement.itemId !== null &&
            (typeof requirement.itemId !== "string" ||
              !/^\(O\).+/.test(requirement.itemId))) ||
          !Array.isArray(requirement.tags) ||
          new Set(requirement.tags).size !== requirement.tags.length ||
          requirement.tags.some((tag) => typeof tag !== "string" || !tag.trim())
        ) {
          fail("explicit native machine input requirement required");
        }
        const cases = list(
          fact.condition?.machineCases,
          "native machine cases",
        );
        if (!cases.length) {
          fail("machine branch has no explicit cases");
        }
        for (const value of cases) {
          if (
            !record(value) ||
            !["exact", "conditional", "unresolved"].includes(value.status) ||
            (value.inputItemId !== null &&
              !ingredientItemIds.has(value.inputItemId)) ||
            (value.inputQualityId !== null &&
              ![0, 1, 2, 4].includes(value.inputQualityId)) ||
            (value.outputQualityId !== null &&
              ![0, 1, 2, 4].includes(value.outputQualityId))
          ) {
            fail("invalid native machine case");
          }
          for (const key of ["inputPreserve", "outputPreserve"]) {
            if (value[key] !== null && !/^\(O\).+/.test(value[key])) {
              fail("invalid machine case flavor");
            }
          }
        }
      }
    }
    for (const item of data.items) {
      for (const key of list(item.recipeIds, "recipe IDs")) {
        if (!recipes.has(key)) {
          fail("unknown recipe reference");
        }
      }
      for (const key of list(item.acquisitionIds, "acquisition IDs")) {
        if (!acquisition.has(key)) {
          fail("unknown acquisition reference");
        }
      }
    }
    for (const recipe of data.recipes) {
      for (const key of list(recipe.unlockIds, "unlock IDs")) {
        if (!unlocks.has(key)) {
          fail("unknown unlock reference");
        }
      }
    }
    for (const unlock of data.unlocks) {
      for (const key of list(
        unlock.acquisitionIds,
        "learning acquisition IDs",
      )) {
        const source = acquisitionMap.get(key);
        if (!source || source.kind !== "recipe-shop") {
          fail("learning costs require an explicit recipe purchase");
        }
      }
    }
    if (!record(data.ingredientSources)) {
      fail("current ingredient sources required");
    }
    const sourcePacks = list(
      data.ingredientSourcePacks,
      "ingredient source pack catalogue",
    );
    if (
      !sourcePacks.includes("V") ||
      new Set(sourcePacks).size !== sourcePacks.length
    ) {
      fail("invalid ingredient source pack catalogue");
    }
    for (const pack of sourcePacks) {
      id(pack, "ingredient source pack");
    }
    const expectedSources = ingredientIds(data).sort();
    const actualSources = Object.keys(data.ingredientSources).sort();
    if (
      expectedSources.length !== actualSources.length ||
      expectedSources.some((key, index) => key !== actualSources[index])
    ) {
      fail("ingredient source IDs must exactly match actual inputs");
    }
    const sourceIds = new Set();
    for (const [itemId, facts] of Object.entries(data.ingredientSources)) {
      for (const fact of list(facts, "ingredient sources")) {
        if (
          !record(fact) ||
          Object.keys(fact).sort().join("|") !==
            (fact.kind === "shop"
              ? "contentPacks|details|id|itemVariant|kind|label|offerId|shopId|sourceRefs|supplyKind|tradeItemCount|tradeItemId"
              : fact.kind === "animal"
                ? "animalId|contentPacks|details|id|kind|label|productItemId|shopId|sourceRefs"
                : fact.kind === "machine"
                  ? "contentPacks|details|id|kind|label|machineId|outputVariants|production|shopId|sourceRefs"
                  : "contentPacks|details|id|kind|label|shopId|sourceRefs")
        ) {
          fail("invalid ingredient source fields");
        }
        id(fact.id, "ingredient source ID");
        if (sourceIds.has(fact.id)) {
          fail("duplicate ingredient source ID");
        }
        sourceIds.add(fact.id);
        if (
          ![
            "planting",
            "fish",
            "animal",
            "recipe",
            "shop",
            "machine",
            "crafting",
            "reward",
          ].includes(fact.kind) ||
          typeof fact.label !== "string"
        ) {
          fail("invalid ingredient source kind/label");
        }
        if (fact.kind === "shop") {
          if (!["fixed", "conditional", "random"].includes(fact.supplyKind)) {
            fail("native shop supply kind required");
          }
          id(fact.shopId, "ingredient source shop ID");
          if (
            fact.offerId !== null &&
            (typeof fact.offerId !== "string" || !fact.offerId)
          ) {
            fail("native ingredient source offer ID or null required");
          }
          const scope = fact.itemVariant;
          if (
            scope !== null &&
            (!record(scope) ||
              Object.keys(scope).sort().join("|") !== "preserve|quality" ||
              ![0, 1, 2, 4].includes(scope.quality) ||
              (scope.preserve !== null &&
                (typeof scope.preserve !== "string" ||
                  !/^\(O\).+/.test(scope.preserve))))
          ) {
            fail("explicit native source item variant or null required");
          }
        } else if (fact.shopId !== null) {
          fail("nonshop ingredient source requires null shop ID");
        }
        if (fact.kind === "shop") {
          if (
            (fact.tradeItemId !== null &&
              (!ingredientItemIds.has(fact.tradeItemId) ||
                !finite(fact.tradeItemCount) ||
                fact.tradeItemCount <= 0)) ||
            (fact.tradeItemId === null && fact.tradeItemCount !== null)
          ) {
            fail("invalid native trade item/count");
          }
        }
        if (fact.kind === "animal") {
          id(fact.animalId, "animal acquisition ID");
          if (fact.productItemId !== itemId) {
            fail("animal acquisition product must match the current item");
          }
        }
        if (fact.kind === "machine") {
          machineIdentity(fact.machineId);
          if (fact.outputVariants !== null) {
            for (const value of list(
              fact.outputVariants,
              "machine output scopes",
            )) {
              if (
                !record(value) ||
                Object.keys(value).sort().join("|") !== "preserve|quality" ||
                ![0, 1, 2, 4].includes(value.quality) ||
                (value.preserve !== null && !/^\(O\).+/.test(value.preserve))
              ) {
                fail("invalid machine output scope");
              }
            }
          }
          if (fact.production !== null) {
            const p = fact.production;
            if (
              !record(p) ||
              !id(p.identity, "machine source equivalence") ||
              typeof p.inputName !== "string" ||
              typeof p.outputName !== "string" ||
              !["0", "1", "2", "4"].includes(p.outputQualityId) ||
              !Array.isArray(p.inputQualityIds) ||
              p.inputQualityIds.some(
                (q) => !["0", "1", "2", "4"].includes(q),
              ) ||
              (p.inputCount !== null &&
                (!finite(p.inputCount) || p.inputCount <= 0)) ||
              (p.outputCount !== null &&
                (!finite(p.outputCount) || p.outputCount <= 0))
            ) {
              fail("invalid explicit machine source production");
            }
            for (const key of [
              "machineId",
              "ruleId",
              "triggerId",
              "outputId",
              "inputItemId",
              "outputItemId",
            ]) {
              if (p[key] !== null) {
                id(p[key], "machine production " + key);
              }
            }
            if (
              !["exact", "conditional", "unresolved"].includes(p.status) ||
              p.outputItemId !== itemId
            ) {
              fail("invalid machine source status/output");
            }
            for (const key of ["inputPreserve", "outputPreserve"]) {
              if (p[key] !== null && !/^\(O\).+/.test(p[key])) {
                fail("invalid machine preserve");
              }
            }
            for (const key of ["minCount", "maxCount"]) {
              if (p[key] !== null && (!finite(p[key]) || p[key] <= 0)) {
                fail("invalid machine output bounds");
              }
            }
          }
        }
        const dependencies = list(
          fact.contentPacks,
          "ingredient source dependencies",
        );
        if (
          !dependencies.length ||
          new Set(dependencies).size !== dependencies.length ||
          dependencies.some((pack) => !sourcePacks.includes(pack))
        ) {
          fail("invalid ingredient source dependency");
        }
        const refs = list(fact.sourceRefs, "ingredient source provenance");
        if (!refs.length) {
          fail("ingredient source provenance required");
        }
        for (const reference of refs) {
          id(reference, "ingredient source provenance");
        }
        unique(
          list(fact.details, "ingredient source details"),
          "ingredient source detail ID",
        );
        for (const detail of fact.details) {
          if (typeof detail.label !== "string") {
            fail("invalid ingredient source detail");
          }
          if (detail.id === "price") {
            if (
              Object.keys(detail).sort().join("|") !==
                "amount|currency|currencyLabel|id|label|priceInput" ||
              (detail.amount !== null &&
                (!finite(detail.amount) || detail.amount < 0)) ||
              typeof detail.currencyLabel !== "string" ||
              !["gold", 1, 2, 4].includes(detail.currency)
            ) {
              fail("invalid numeric ingredient source price");
            }
            priceInput(detail.priceInput, "object-offer", data.itemEventRules);
            if (detail.priceInput && detail.priceInput.itemId !== itemId) {
              fail("ingredient quote must match its native item");
            }
          } else if (
            Object.keys(detail).sort().join("|") !== "id|label|value" ||
            typeof detail.value !== "string"
          ) {
            fail("invalid ingredient source detail");
          }
        }
      }
    }
    return data;
  }
  return Object.freeze({
    record,
    finite,
    id,
    validate,
    ingredientIds,
    targetAttributes,
    targetValue,
  });
});
