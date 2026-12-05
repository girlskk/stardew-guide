// Ordinary object facts. Explicit current evidence in; pure detail projections out.
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuideItemFacts = api;
  }
})(typeof window === "undefined" ? globalThis : window, () => {
  "use strict";
  const record = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const valid = (value) =>
    typeof value === "string" && value.length > 0 && value === value.trim();
  const finite = (value) => typeof value === "number" && Number.isFinite(value);
  const cache = new WeakMap();
  const fail = (message) => {
    throw new TypeError("Item facts: " + message);
  };
  const fields = (value, keys) =>
    record(value) &&
    Object.keys(value).sort().join("|") === [...keys].sort().join("|");
  const unique = (values, key) =>
    new Set(values.map((value) => value[key])).size === values.length;
  function validate(data, { itemIds, sourceIds, requiredItems }) {
    if (
      !fields(data, ["items"]) ||
      !Array.isArray(data.items) ||
      !unique(data.items, "id")
    ) {
      fail("current unique items required");
    }
    if (
      !Array.isArray(requiredItems) ||
      requiredItems.some(
        (item) =>
          !fields(item, ["id", "scene", "contentPack"]) ||
          !itemIds.has(item.id) ||
          typeof item.scene !== "boolean" ||
          !sourceIds.has(item.contentPack),
      )
    ) {
      fail("explicit current required native objects required");
    }
    const required = new Map(requiredItems.map((item) => [item.id, item]));
    const factsById = new Map(data.items.map((item) => [item.id, item]));
    for (const [id, requiredItem] of required) {
      if (!factsById.has(id)) {
        fail("missing own facts: " + id);
      }
      if (factsById.get(id).contentPack !== requiredItem.contentPack) {
        fail("native item content ownership mismatch: " + id);
      }
      if ((factsById.get(id).scene !== null) !== requiredItem.scene) {
        fail("native scene/own facts mismatch: " + id);
      }
    }
    const refs = (value) => {
      if (
        !Array.isArray(value) ||
        !value.length ||
        value.some((ref) => !valid(ref))
      ) {
        fail("explicit evidence references required");
      }
    };
    const packs = (value) => {
      if (
        !Array.isArray(value) ||
        !value.length ||
        value.some((id) => !sourceIds.has(id)) ||
        new Set(value).size !== value.length
      ) {
        fail("explicit current content dependencies required");
      }
    };
    for (const item of data.items) {
      if (
        !fields(item, [
          "id",
          "contentPack",
          "baseSalePrice",
          "effects",
          "crafting",
          "shops",
          "rewards",
          "scene",
          "sourceRefs",
        ]) ||
        !itemIds.has(item.id) ||
        !sourceIds.has(item.contentPack) ||
        (item.baseSalePrice !== null &&
          (!Number.isSafeInteger(item.baseSalePrice) || item.baseSalePrice < 0))
      ) {
        fail("native item/base sale required");
      }
      refs(item.sourceRefs);
      for (const key of ["effects", "crafting", "shops", "rewards"]) {
        if (!Array.isArray(item[key]) || !unique(item[key], "id")) {
          fail("unique own " + key + " required");
        }
      }
      for (const effect of item.effects) {
        if (
          !fields(effect, [
            "id",
            "title",
            "facts",
            "paragraphs",
            "sourceRefs",
            "scope",
          ]) ||
          !valid(effect.id) ||
          !valid(effect.title) ||
          !Array.isArray(effect.facts) ||
          !unique(effect.facts, "id") ||
          !Array.isArray(effect.paragraphs) ||
          effect.paragraphs.some((text) => !valid(text)) ||
          !fields(effect.scope, ["requires", "excludes"])
        ) {
          fail("explicit own effect required");
        }
        packs(effect.scope.requires);
        if (
          !Array.isArray(effect.scope.excludes) ||
          new Set(effect.scope.excludes).size !==
            effect.scope.excludes.length ||
          effect.scope.excludes.some(
            (id) => !sourceIds.has(id) || effect.scope.requires.includes(id),
          )
        ) {
          fail("explicit effect scope required");
        }
        refs(effect.sourceRefs);
        for (const fact of effect.facts) {
          if (
            !fields(fact, ["id", "label", "value", "unit", "itemId"]) ||
            !valid(fact.id) ||
            !valid(fact.label) ||
            (typeof fact.value !== "string" &&
              !finite(fact.value) &&
              typeof fact.value !== "boolean") ||
            (fact.unit !== null &&
              ![
                "percent",
                "percent-of-base",
                "percentage-points",
                "seconds",
                "pixels",
                "uses",
                "items",
                "experience",
                "level",
                "tiles",
              ].includes(fact.unit))
          ) {
            fail("explicit effect value/unit required");
          }
        }
        for (const fact of effect.facts) {
          if (
            fact.itemId !== null &&
            (!itemIds.has(fact.itemId) ||
              typeof fact.value !== "string" ||
              !valid(fact.value) ||
              fact.unit !== null)
          ) {
            fail("explicit known own-fact item reference required");
          }
        }
      }
      for (const recipe of item.crafting) {
        if (
          !fields(recipe, [
            "id",
            "nativeRecipeId",
            "outputCount",
            "ingredients",
            "learning",
            "contentPacks",
            "sourceRefs",
          ]) ||
          !valid(recipe.id) ||
          !valid(recipe.nativeRecipeId) ||
          !Number.isSafeInteger(recipe.outputCount) ||
          recipe.outputCount < 1 ||
          !Array.isArray(recipe.ingredients) ||
          !recipe.ingredients.length ||
          !unique(recipe.ingredients, "id") ||
          !Array.isArray(recipe.learning)
        ) {
          fail("explicit native crafting recipe required");
        }
        packs(recipe.contentPacks);
        refs(recipe.sourceRefs);
        for (const ingredient of recipe.ingredients) {
          if (
            !fields(ingredient, ["id", "itemIds", "label", "count"]) ||
            !valid(ingredient.id) ||
            !valid(ingredient.label) ||
            !Number.isSafeInteger(ingredient.count) ||
            ingredient.count < 1 ||
            !Array.isArray(ingredient.itemIds) ||
            ingredient.itemIds.some((id) => !itemIds.has(id)) ||
            new Set(ingredient.itemIds).size !== ingredient.itemIds.length
          ) {
            fail("native material candidates required");
          }
        }
        for (const grant of recipe.learning) {
          if (
            !fields(grant, ["id", "label", "condition", "sourceRefs"]) ||
            !valid(grant.id) ||
            !valid(grant.label) ||
            typeof grant.condition !== "string"
          ) {
            fail("explicit learning source required");
          }
          refs(grant.sourceRefs);
        }
      }
      for (const shop of item.shops) {
        if (
          !fields(shop, [
            "id",
            "shopId",
            "offerId",
            "isRecipe",
            "label",
            "price",
            "currency",
            "currencyLabel",
            "tradeItemId",
            "tradeItemCount",
            "minCount",
            "maxCount",
            "stock",
            "quality",
            "preserve",
            "supplyKind",
            "condition",
            "contentPacks",
            "sourceRefs",
          ]) ||
          !valid(shop.id) ||
          !valid(shop.shopId) ||
          !valid(shop.offerId) ||
          typeof shop.isRecipe !== "boolean" ||
          !valid(shop.label) ||
          (shop.price !== null && (!finite(shop.price) || shop.price < 0)) ||
          !["string", "number"].includes(typeof shop.currency) ||
          !valid(shop.currencyLabel) ||
          (shop.tradeItemId !== null && !itemIds.has(shop.tradeItemId)) ||
          (shop.tradeItemCount !== null &&
            (!Number.isSafeInteger(shop.tradeItemCount) ||
              shop.tradeItemCount < 1)) ||
          ![0, 1, 2, 4].includes(shop.quality) ||
          (shop.preserve !== null && !itemIds.has(shop.preserve)) ||
          !["fixed", "conditional", "random"].includes(shop.supplyKind) ||
          typeof shop.condition !== "string"
        ) {
          fail("explicit native shop offer required");
        }
        for (const key of ["minCount", "maxCount", "stock"]) {
          if (shop[key] !== null && !Number.isSafeInteger(shop[key])) {
            fail("explicit native shop quantity required");
          }
        }
        packs(shop.contentPacks);
        refs(shop.sourceRefs);
      }
      for (const reward of item.rewards) {
        if (
          !fields(reward, [
            "id",
            "label",
            "quantityOptions",
            "condition",
            "contentPacks",
            "sourceRefs",
          ]) ||
          !valid(reward.id) ||
          !valid(reward.label) ||
          !Array.isArray(reward.quantityOptions) ||
          !reward.quantityOptions.length ||
          reward.quantityOptions.some(
            (value) => !Number.isSafeInteger(value) || value < 0,
          ) ||
          !reward.quantityOptions.some((value) => value > 0) ||
          typeof reward.condition !== "string"
        ) {
          fail("explicit native reward quantity options required");
        }
        packs(reward.contentPacks);
        refs(reward.sourceRefs);
      }
      if (item.scene !== null) {
        const scene = item.scene;
        if (
          !fields(scene, [
            "toolIds",
            "toolLabel",
            "interaction",
            "appearance",
            "sourceRefs",
          ]) ||
          !Array.isArray(scene.toolIds) ||
          scene.toolIds.some((id) => !valid(id)) ||
          (scene.toolLabel !== null && !valid(scene.toolLabel)) ||
          !valid(scene.interaction) ||
          !fields(scene.appearance, ["coverage", "methodIds", "summary"]) ||
          !["known", "not-assessed"].includes(scene.appearance.coverage) ||
          !valid(scene.appearance.summary) ||
          !Array.isArray(scene.appearance.methodIds) ||
          scene.appearance.methodIds.length > 1 ||
          scene.appearance.methodIds.some((id) => id !== "spawn") ||
          Boolean(scene.appearance.methodIds.length) !==
            (scene.appearance.coverage === "known")
        ) {
          fail("explicit scene interaction required");
        }
        refs(scene.sourceRefs);
      }
    }
    return data;
  }
  function index(data) {
    let result = cache.get(data);
    if (!result) {
      result = new Map(data.items.map((item) => [item.id, item]));
      cache.set(data, result);
    }
    return result;
  }
  const get = (data, id) => index(data).get(id) || null;
  const sourceRuleMethods = new Map([
    ["game.Object.artifact-spot-candidates", "other"],
    ["game.GameLocation.breakStone", "other"],
    ["game.Utility.geode-candidates", "other"],
    ["game.Object.twig-wood", "other"],
    ["game.DesertFestival.golden-bobber", "other"],
    ["game.FishingRod.trout-derby-tag", "fishing"],
  ]);
  function describe(data, id) {
    const item = get(data, id);
    if (!item) {
      return { methodIds: [], evidenceSelectors: [], hasOwnFacts: false };
    }
    const methods = new Set();
    const refs = new Set(item.sourceRefs);
    if (item.crafting.length) {
      methods.add("crafting");
    }
    if (item.shops.some((value) => !value.isRecipe)) {
      methods.add("purchase");
    }
    if (item.rewards.length) {
      methods.add("reward");
    }
    for (const effect of item.effects) {
      if (sourceRuleMethods.has(effect.id)) {
        methods.add(sourceRuleMethods.get(effect.id));
      }
    }
    for (const effect of item.effects) {
      for (const ref of effect.sourceRefs) {
        refs.add(ref);
      }
    }
    for (const source of [...item.crafting, ...item.shops, ...item.rewards]) {
      for (const ref of source.sourceRefs) {
        refs.add(ref);
      }
    }
    return {
      methodIds: [...methods],
      evidenceSelectors: [...refs],
      hasOwnFacts:
        item.effects.length > 0 ||
        item.baseSalePrice !== null ||
        item.crafting.length > 0,
    };
  }
  const inline = (tokens) => ({ type: "inline", tokens });
  const link = (label, id) => ({ type: "link", label, reference: { id } });
  function project(
    data,
    id,
    {
      lookup,
      number,
      reference,
      showPrice = true,
      pricePreview = null,
      excludedRecipes = [],
      excludedShops = [],
    },
  ) {
    const item = get(data, id);
    const sections = [];
    const acquisitions = [];
    const acquisitionNotes = [];
    if (!item) {
      return { sections, acquisitions, acquisitionNotes };
    }
    const excludedRecipeIds = new Set(excludedRecipes);
    const shopKeys = new Set(
      excludedShops.map((value) =>
        JSON.stringify([value.shopId, value.offerId]),
      ),
    );
    const name = (id) => {
      const target = lookup(id);
      if (!target) {
        throw new TypeError("Missing native own-fact link target: " + id);
      }
      return target.name;
    };
    const value = (fact) => {
      if (fact.itemId !== null) {
        return inline([link(fact.value, fact.itemId)]);
      }
      if (typeof fact.value === "string" || typeof fact.value === "boolean") {
        return fact.value;
      }
      const amount = number(fact.value);
      return fact.unit === "percent"
        ? amount + "%"
        : fact.unit === "percent-of-base"
          ? "基础值的" + amount + "%"
          : fact.unit === "percentage-points"
            ? amount + "个百分点"
            : amount +
              ({
                seconds: "秒",
                pixels: "像素",
                uses: "次",
                items: "份",
                experience: "经验",
                level: "级",
                tiles: "格",
              }[fact.unit] || "");
    };
    if (
      showPrice &&
      item.baseSalePrice !== null &&
      !item.scene &&
      (reference.preserve ?? null) === null
    ) {
      sections.push({
        id: "item-base-sale-price",
        title: "基础售价",
        controls: pricePreview?.controls || [],
        facts: [
          {
            label: "普通品质基础售价（g；未计职业）",
            value: pricePreview?.value ?? item.baseSalePrice,
          },
        ],
      });
    }
    for (const effect of item.effects) {
      sections.push({
        id: "item-use:" + effect.id,
        title: effect.title,
        ...(sourceRuleMethods.has(effect.id)
          ? { acquisitionStatus: "known" }
          : {}),
        facts: effect.facts.map((fact) => ({
          label: fact.label,
          value: value(fact),
        })),
        paragraphs: [...effect.paragraphs],
      });
    }
    const cost = (shop) => {
      const tokens = [];
      if (
        shop.price !== null &&
        (shop.price !== 0 || shop.tradeItemId === null)
      ) {
        tokens.push(number(shop.price) + " " + shop.currencyLabel);
      }
      if (shop.tradeItemId !== null) {
        if (tokens.length) {
          tokens.push("；");
        }
        tokens.push(
          number(shop.tradeItemCount) + " × ",
          link(name(shop.tradeItemId), shop.tradeItemId),
        );
      }
      return tokens.length ? inline(tokens) : "按商店实际报价";
    };
    const recipeShops = item.shops.filter((shop) => shop.isRecipe);
    for (const recipe of item.crafting) {
      if (excludedRecipeIds.has(recipe.nativeRecipeId)) {
        continue;
      }
      const learning = recipe.learning.map((source) =>
        [source.label, source.condition].filter(Boolean).join("；"),
      );
      for (const shop of recipeShops) {
        learning.push(
          inline([
            shop.label,
            "：配方费用 ",
            ...(cost(shop).type ? cost(shop).tokens : [cost(shop)]),
            ...(shop.condition ? ["；" + shop.condition] : []),
          ]),
        );
      }
      sections.push({
        id: "item-crafting:" + recipe.nativeRecipeId,
        nativeRecipeId: recipe.nativeRecipeId,
        title: "制作配方",
        acquisitionStatus: "known",
        facts: [{ label: "每次产出（份）", value: recipe.outputCount }],
        paragraphs: learning.length ? learning : ["配方学习途径暂未收录。"],
        rows: {
          columns: ["材料", "数量"],
          columnKinds: ["text", "number"],
          values: recipe.ingredients.map((ingredient) => [
            ingredient.itemIds.length === 1
              ? inline([
                  link(name(ingredient.itemIds[0]), ingredient.itemIds[0]),
                ])
              : ingredient.label,
            ingredient.count,
          ]),
        },
      });
    }
    const scope = {
      quality: reference.quality ?? 0,
      preserve: reference.preserve ?? null,
    };
    const groups = new Map();
    for (const shop of item.shops) {
      if (
        shop.isRecipe ||
        shop.preserve !== scope.preserve ||
        shopKeys.has(JSON.stringify([shop.shopId, shop.offerId]))
      ) {
        continue;
      }
      const key = JSON.stringify([shop.shopId, shop.quality, shop.preserve]);
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key).push(shop);
    }
    const join = (values) => {
      const unique = [
        ...new Map(
          values.map((value) => [JSON.stringify(value), value]),
        ).values(),
      ];
      return inline(
        unique.flatMap((value, i) => [
          ...(i ? ["\n"] : []),
          ...(value?.type === "inline" ? value.tokens : [String(value)]),
        ]),
      );
    };
    for (const [key, shops] of groups) {
      const conditions = [
        ...new Set(shops.map((shop) => shop.condition).filter(Boolean)),
      ];
      const quantities = shops.map((shop) =>
        [
          shop.minCount !== null && shop.minCount !== 1
            ? "每次获得 " +
              number(shop.minCount) +
              (shop.maxCount !== null && shop.maxCount !== shop.minCount
                ? "～" + number(shop.maxCount)
                : "") +
              " 份"
            : "",
          shop.stock === -1
            ? "不限量"
            : shop.stock !== null
              ? "库存 " + number(shop.stock) + " 份"
              : "",
        ]
          .filter(Boolean)
          .join("；"),
      );
      acquisitions.push({
        id: JSON.stringify(["item-shop", id, key]),
        kind: "shop",
        label:
          shops[0].label +
          (shops[0].quality === 0
            ? ""
            : "（" +
              { 1: "银星", 2: "金星", 4: "铱星" }[shops[0].quality] +
              "）"),
        cost: join(shops.map(cost)),
        quantity: [...new Set(quantities)].join("\n"),
        condition: conditions.join("\n"),
        identities: [
          ...new Map(
            shops.map((shop) => [
              JSON.stringify([shop.shopId, shop.offerId]),
              { kind: "shop", shopId: shop.shopId, offerId: shop.offerId },
            ]),
          ).values(),
        ],
      });
      if (
        shops.some((shop) => shop.supplyKind === "random") &&
        !acquisitionNotes.length
      ) {
        acquisitionNotes.push({
          id: "shop-random-supply",
          text: "随机售卖，不保证每次出现。各供货方式独立判定，所列条件概率不是本物品的出现率。",
        });
      }
    }
    for (const reward of item.rewards) {
      const minimum = Math.min(...reward.quantityOptions);
      const maximum = Math.max(...reward.quantityOptions);
      acquisitions.push({
        id: reward.id,
        kind: "other",
        label: reward.label,
        cost: "",
        quantity:
          number(minimum) +
          (minimum !== maximum ? "～" + number(maximum) : "") +
          " 份",
        condition: [
          reward.condition,
          ...(reward.quantityOptions.includes(0) ? ["可能没有奖励"] : []),
        ]
          .filter(Boolean)
          .join("；"),
      });
    }
    return { sections, acquisitions, acquisitionNotes };
  }
  return Object.freeze({ validate, get, describe, project });
});
