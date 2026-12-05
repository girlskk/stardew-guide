// Lightweight domain descriptions and native enumeration, without I/O or UI state.
(function (root, factory) {
  "use strict";
  const api = factory(
    typeof module === "object" && module.exports
      ? require("./model.js")
      : root.GuideItemDetailModel,
  );
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuideEntityDescriptor = api;
  }
})(typeof window === "undefined" ? globalThis : window, (Model) => {
  "use strict";
  const record = (x) =>
    x !== null && typeof x === "object" && !Array.isArray(x);
  const valid = (x) =>
    typeof x === "string" &&
    x.trim() === x &&
    x.length > 0 &&
    !/[\u0000-\u001f\u007f]/.test(x);
  const unique = (xs) => [...new Set(xs)].sort();
  const constructed = new WeakSet();
  const kinds = new Set([
    "item",
    "plant",
    "animal",
    "building",
    "fishing-site",
    "combat-monster",
    "combat-location",
    "combat-operation",
    "combat-skill",
    "profession",
  ]);
  const methodLabels = Object.freeze({
    planting: "种植",
    animal: "动物产出",
    fishing: "捕获",
    pond: "鱼塘",
    purchase: "购买／兑换",
    crafting: "制作",
    machine: "设备加工",
    drop: "掉落",
    reward: "奖励",
    forage: "采集",
    event: "事件",
    collection: "领取",
    incubation: "孵化",
    spawn: "区域刷新",
    level: "技能等级选择",
    other: "其他已收录途径",
  });
  const labels = Object.freeze({
    "ordinary-object": "普通物品",
    "world-object": "场景对象",
    fish: "鱼类",
    seed: "种苗",
    cooking: "料理",
    drink: "饮品",
    medicine: "药剂",
    book: "书籍",
    "animal-product": "动物产物",
    "artisan-good": "工匠物品",
    mineral: "矿物",
    artifact: "古物",
    fertilizer: "肥料",
    bait: "鱼饵",
    tackle: "钓具",
    fruit: "水果",
    vegetable: "蔬菜",
    flower: "花",
    forage: "采集物",
    resource: "资源",
    trash: "垃圾",
    quest: "任务物品",
    ring: "戒指",
    equipment: "装备",
    tool: "工具",
    "big-craftable": "大型物件",
    "production-machine": "生产设备",
    animal: "动物",
    building: "建筑",
    plant: "植物定义",
    monster: "怪物",
    "combat-area": "战斗区域",
    "fishing-site": "钓点／鱼区",
    operation: "工艺",
    skill: "技能",
    profession: "职业",
    "special-object": "特殊物件",
  });
  const rolePrimary = [
    ["world-object", "world-object"],
    ["production-machine", "production-machine"],
    ["building", "building"],
    ["animal", "animal"],
    ["monster", "monster"],
    ["combat-area", "combat-area"],
    ["fishing-site", "fishing-site"],
    ["combat-operation", "operation"],
    ["skill", "skill"],
    ["profession", "profession"],
    ["plant", "plant"],
    ["equipment", "equipment"],
    ["crop-seed", "seed"],
    ["fruit-sapling", "seed"],
    ["bush-seed", "seed"],
    ["fish", "fish"],
    ["animal-product", "animal-product"],
  ];
  const categoryPrimary = {
    "-74": "seed",
    "-4": "fish",
    "-7": "cooking",
    "-26": "artisan-good",
    "-12": "mineral",
    "-2": "mineral",
    "-19": "fertilizer",
    "-21": "bait",
    "-22": "tackle",
    "-79": "fruit",
    "-75": "vegetable",
    "-80": "flower",
    "-81": "forage",
    "-20": "trash",
    "-96": "ring",
    "-15": "resource",
    "-16": "resource",
    "-102": "book",
  };
  function nativeReference(value) {
    if (
      !record(value) ||
      Object.keys(value).sort().join("|") !== "id|kind" ||
      !kinds.has(value.kind) ||
      !valid(value.id)
    ) {
      throw new TypeError("Explicit descriptor native identity required");
    }
    if (value.kind === "item") {
      Model.reference({ id: value.id });
    }
    return { kind: value.kind, id: value.id };
  }
  function classify({
    nativeReference: ref,
    roles = [],
    nativeType = null,
    nativeCategory = null,
  }) {
    nativeReference(ref);
    if (
      !Array.isArray(roles) ||
      roles.some((x) => !valid(x)) ||
      (nativeType !== null && typeof nativeType !== "string") ||
      (nativeCategory !== null && !Number.isInteger(nativeCategory))
    ) {
      throw new TypeError("Explicit native classification facts required");
    }
    const roleIds = unique(roles);
    const declaredRoles = new Set(roleIds);
    const tags = new Set(roleIds);
    let primaryId = null;
    let ruleId = "unresolved";
    if (Object.hasOwn(categoryPrimary, String(nativeCategory))) {
      tags.add(categoryPrimary[String(nativeCategory)]);
    }
    if (nativeType === "Arch") {
      tags.add("artifact");
    }
    if (nativeType === "Quest") {
      tags.add("quest");
    }
    if (nativeType === "Minerals") {
      tags.add("mineral");
    }
    const role = rolePrimary.find(([id]) => declaredRoles.has(id));
    if (role) {
      primaryId = role[1];
      ruleId = "domain-role:" + role[0];
    } else if (ref.kind === "item") {
      const namespace = ref.id.slice(1, ref.id.indexOf(")"));
      if (["W", "H", "S", "P", "TR"].includes(namespace)) {
        primaryId = "equipment";
        ruleId = "native-namespace:" + namespace;
      } else if (namespace === "T") {
        primaryId = "tool";
        ruleId = "native-namespace:T";
      } else if (namespace === "BC") {
        primaryId = "big-craftable";
        ruleId = "native-namespace:BC";
      } else if (namespace === "M") {
        primaryId = "special-object";
        ruleId = "native-namespace:M";
      } else if (namespace === "O") {
        if (tags.has("drink") && [0, -20, -7].includes(nativeCategory)) {
          primaryId = "drink";
          ruleId = "domain-role:drink";
        } else if (tags.has("medicine") && [0, -7].includes(nativeCategory)) {
          primaryId = "medicine";
          ruleId = "domain-role:medicine";
        } else if (Object.hasOwn(categoryPrimary, String(nativeCategory))) {
          primaryId = categoryPrimary[String(nativeCategory)];
          ruleId = "native-category:" + nativeCategory;
        } else if (nativeType === "Arch") {
          primaryId = "artifact";
          ruleId = "native-type:Arch";
        } else if (nativeType === "Quest") {
          primaryId = "quest";
          ruleId = "native-type:Quest";
        } else if (nativeType === "Minerals") {
          primaryId = "mineral";
          ruleId = "native-type:Minerals";
        } else if (tags.has("medicine")) {
          primaryId = "medicine";
          ruleId = "domain-role:medicine";
        } else if (tags.has("drink")) {
          primaryId = "drink";
          ruleId = "domain-role:drink";
        } else if (tags.has("cooking")) {
          primaryId = "cooking";
          ruleId = "domain-role:cooking";
        } else {
          primaryId = "ordinary-object";
          ruleId = "native-namespace:O";
        }
      }
    }
    if (primaryId && primaryId !== "ordinary-object") {
      tags.delete("ordinary-object");
    }
    if (["drink", "medicine"].includes(primaryId)) {
      tags.delete("trash");
    }
    if (primaryId) {
      tags.add(primaryId);
    }
    return {
      primaryId,
      tagIds: unique([...tags]),
      roleIds,
      nativeType,
      nativeCategory,
      ruleId,
    };
  }
  function unavailable() {
    return { status: "unavailable" };
  }
  function methodSummary(ids, semantic = "acquire") {
    if (
      !Array.isArray(ids) ||
      ids.some((id) => !Object.hasOwn(methodLabels, id))
    ) {
      throw new TypeError("Explicit acquisition methods required");
    }
    return (
      unique(ids)
        .map((id) => methodLabels[id])
        .join("、") ||
      {
        acquire: "获取资料暂未收录",
        appear: "出现资料暂未收录",
        enter: "进入条件暂未收录",
        learn: "学习条件暂未收录",
        "not-applicable": "不适用获取或出现方式",
      }[semantic] ||
      "资料暂未收录"
    );
  }
  function make({
    owner,
    nativeReference: ref,
    item,
    brief,
    detailReference = null,
    roles = [],
    nativeType = null,
    nativeCategory = null,
    acquisition,
    coreFacts = "unassessed",
    evidenceSelectors = [],
  }) {
    nativeReference(ref);
    if (
      !valid(owner) ||
      !record(item) ||
      item.id !== ref.id ||
      !valid(item.name) ||
      typeof item.description !== "string" ||
      !valid(item.contentPack) ||
      typeof item.sourceLabel !== "string" ||
      !["basic", "domain", "unassessed"].includes(coreFacts) ||
      !Array.isArray(evidenceSelectors) ||
      evidenceSelectors.some((x) => !valid(x))
    ) {
      throw new TypeError("Explicit descriptor item facts required");
    }
    if (!valid(brief) || brief.length > 160) {
      throw new TypeError("Explicit concise entity brief required");
    }
    if (detailReference !== null) {
      Model.reference(detailReference);
    }
    if (
      !record(acquisition) ||
      !["acquire", "appear", "enter", "learn", "not-applicable"].includes(
        acquisition.semantic,
      ) ||
      !Array.isArray(acquisition.methodIds) ||
      acquisition.methodIds.some((id) => !Object.hasOwn(methodLabels, id)) ||
      !["known", "partial", "unknown", "not-assessed"].includes(
        acquisition.coverage,
      ) ||
      (acquisition.semantic === "not-applicable" &&
        acquisition.methodIds.length)
    ) {
      throw new TypeError("Explicit acquisition description required");
    }
    if (!valid(acquisition.summary) || acquisition.summary.length > 500) {
      throw new TypeError("Explicit concise acquisition summary required");
    }
    const methods = Object.freeze(unique(acquisition.methodIds));
    const classification = classify({
      nativeReference: ref,
      roles,
      nativeType,
      nativeCategory,
    });
    Object.freeze(classification.tagIds);
    Object.freeze(classification.roleIds);
    const result = Object.freeze({
      status: "ready",
      owner,
      nativeReference: Object.freeze({ ...ref }),
      item: Object.freeze({ ...item }),
      brief,
      detailReference:
        detailReference === null ? null : Object.freeze({ ...detailReference }),
      classification: Object.freeze(classification),
      acquisition: Object.freeze({
        semantic: acquisition.semantic,
        methodIds: methods,
        factsStatus: methods.length
          ? "positive"
          : acquisition.semantic === "not-applicable"
            ? "not-applicable"
            : "unrecorded",
        coverage: acquisition.coverage,
        summary: acquisition.summary,
      }),
      coreFacts,
      evidenceSelectors: Object.freeze(unique(evidenceSelectors)),
    });
    constructed.add(result);
    return result;
  }
  function validate(value) {
    if (constructed.has(value)) {
      return value;
    }
    if (!record(value) || !["ready", "unavailable"].includes(value.status)) {
      throw new TypeError("Current native detail descriptor required");
    }
    if (value.status === "unavailable") {
      if (Object.keys(value).length !== 1) {
        throw new TypeError("Invalid unavailable detail descriptor");
      }
      return value;
    }
    if (!record(value.classification)) {
      throw new TypeError("Explicit classification required");
    }
    const current = make({
      ...value,
      roles: value.classification.roleIds,
      nativeType: value.classification.nativeType,
      nativeCategory: value.classification.nativeCategory,
    });
    if (
      Object.keys(value).sort().join("|") !==
      Object.keys(current).sort().join("|")
    ) {
      throw new TypeError("Unexpected native detail descriptor fields");
    }
    for (const key of [
      "semantic",
      "methodIds",
      "factsStatus",
      "coverage",
      "summary",
    ]) {
      if (
        JSON.stringify(current.acquisition[key]) !==
        JSON.stringify(value.acquisition[key])
      ) {
        throw new TypeError("Invalid acquisition status");
      }
    }
    for (const key of [
      "primaryId",
      "tagIds",
      "roleIds",
      "nativeType",
      "nativeCategory",
      "ruleId",
    ]) {
      if (
        JSON.stringify(current.classification[key]) !==
        JSON.stringify(value.classification[key])
      ) {
        throw new TypeError("Invalid classification rule");
      }
    }
    return value;
  }
  function combine(values) {
    if (!Array.isArray(values)) {
      throw new TypeError("Explicit owner descriptions required");
    }
    const ready = values.map(validate).filter((x) => x.status === "ready");
    if (!ready.length) {
      return unavailable();
    }
    const first = ready[0];
    const key = JSON.stringify([
      first.nativeReference.kind,
      first.nativeReference.id,
    ]);
    if (
      ready.some(
        (x) =>
          JSON.stringify([x.nativeReference.kind, x.nativeReference.id]) !==
            key || x.item.contentPack !== first.item.contentPack,
      )
    ) {
      throw new TypeError("Conflicting entity identity or content ownership");
    }
    const fact = (field) => {
      const all = unique(
        ready.map((x) => x.classification[field]).filter((x) => x !== null),
      );
      if (all.length > 1) {
        throw new TypeError("Conflicting native classification facts");
      }
      return all[0] ?? null;
    };
    const refs = unique(
      ready
        .filter((x) => x.detailReference !== null)
        .map((x) =>
          JSON.stringify(
            Object.fromEntries(
              Object.entries(Model.reference(x.detailReference)).sort(
                ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0),
              ),
            ),
          ),
        ),
    );
    if (refs.length > 1) {
      throw new TypeError("Conflicting detail targets");
    }
    const order = Model.metadataOwnerOrder(first.nativeReference);
    const ordered = [...ready].sort((a, b) => {
      const rank = (x) =>
        order.includes(x.owner) ? order.indexOf(x.owner) : order.length;
      return rank(a) - rank(b) || a.owner.localeCompare(b.owner);
    });
    const preferred = ordered[0];
    const scene = ready.some((x) =>
      x.classification.roleIds.includes("world-object"),
    );
    const acquisitionClaims = scene
      ? ordered.filter((x) => x.acquisition.semantic === "appear")
      : ordered;
    if (!acquisitionClaims.length) {
      throw new TypeError("World objects require explicit appearance facts");
    }
    const methods = unique(
      acquisitionClaims.flatMap((x) => x.acquisition.methodIds),
    );
    const coverage = acquisitionClaims.some(
      (x) => x.acquisition.coverage === "partial",
    )
      ? "partial"
      : methods.length &&
          acquisitionClaims.some((x) => x.acquisition.coverage === "known")
        ? "known"
        : acquisitionClaims.every(
              (x) => x.acquisition.coverage === "not-assessed",
            )
          ? "not-assessed"
          : "unknown";
    const semantic =
      acquisitionClaims.find((x) => x.acquisition.semantic !== "not-applicable")
        ?.acquisition.semantic || "not-applicable";
    const positive = acquisitionClaims.filter(
      (x) => x.acquisition.factsStatus === "positive",
    );
    const summary = [
      ...new Set(
        (positive.length ? positive : acquisitionClaims).map(
          (x) => x.acquisition.summary,
        ),
      ),
    ].join("；");
    return make({
      owner: "combined",
      nativeReference: first.nativeReference,
      item: Model.preferredItem(
        ready.map((x) => ({ owner: x.owner, item: x.item })),
        first.nativeReference,
      ),
      brief: preferred.brief,
      detailReference: refs.length ? JSON.parse(refs[0]) : null,
      roles: ready.flatMap((x) => x.classification.roleIds),
      nativeType: fact("nativeType"),
      nativeCategory: fact("nativeCategory"),
      acquisition: { semantic, methodIds: methods, coverage, summary },
      coreFacts: ready.some((x) => x.coreFacts === "domain")
        ? "domain"
        : ready.some((x) => x.coreFacts === "basic")
          ? "basic"
          : "unassessed",
      evidenceSelectors: ready.flatMap((x) => x.evidenceSelectors),
    });
  }
  function enumerate(references, describe) {
    if (!Array.isArray(references) || typeof describe !== "function") {
      throw new TypeError("Native references and public describe required");
    }
    const seen = new Set();
    const descriptions = [];
    for (const value of references) {
      const ref = nativeReference(value);
      const key = JSON.stringify([ref.kind, ref.id]);
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      const result = describe(ref.kind === "item" ? { id: ref.id } : ref);
      validate(result);
      if (result.status === "unavailable") {
        continue;
      }
      if (
        result.nativeReference.kind !== ref.kind ||
        result.nativeReference.id !== ref.id
      ) {
        throw new TypeError(
          "Directory description changed its native identity",
        );
      }
      descriptions.push(result);
    }
    return descriptions;
  }
  return Object.freeze({
    make,
    unavailable,
    validate,
    combine,
    classify,
    nativeReference,
    labels,
    methodLabels,
    methodSummary,
    enumerate,
  });
});
