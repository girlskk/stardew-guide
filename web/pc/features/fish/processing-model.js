// 鱼类领域为明确的原生配方提供计算值。
// 熏鱼和鱼籽售价仍分别由其现有公开规则统一计算。
(function (root, factory) {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const api = factory(
    node
      ? require("../../../core/domains/fish/smoking.mjs")
      : root.FishSmokingModel,
    node ? require("../../../core/domains/fish/pond.mjs") : root.FishPondModel,
    node
      ? require("../../../core/domains/items/sale-price.mjs")
      : root.GuideItemSalePrice,
    node ? require("../../ui/semantic-columns.js") : root.GuideSemanticColumns,
    node
      ? require("../../contracts/effective-input.js")
      : root.GuideEffectiveInput,
  );
  if (node) {
    module.exports = api;
  } else {
    root.FishProcessingModel = api;
  }
})(globalThis, (Smoking, Pond, ObjectPrice, Columns, Input) => {
  "use strict";
  const names = { 0: "普通", 1: "银星", 2: "金星", 4: "铱星" };
  const qualityIndex = { 0: 0, 1: 1, 2: 2, 4: 3 };
  function requireFacts(data) {
    if (
      !Array.isArray(data?.inputs) ||
      !Array.isArray(data.devices) ||
      !data.objects ||
      typeof data.objects !== "object" ||
      Array.isArray(data.objects) ||
      !data.machines ||
      typeof data.machines !== "object" ||
      Array.isArray(data.machines)
    ) {
      throw new TypeError(
        "Fish processing requires current native object and machine facts",
      );
    }
  }
  function validate(data) {
    requireFacts(data);
    const knownItem = (id) =>
      typeof id === "string" &&
      id.length > 0 &&
      id.trim() === id &&
      Object.hasOwn(data.objects, id);
    const quality = (value) => [0, 1, 2, 4].includes(value);
    const state = (value, itemKey, qualityKey, preserveKey) =>
      value &&
      knownItem(value[itemKey]) &&
      quality(value[qualityKey]) &&
      Object.hasOwn(value, preserveKey) &&
      (value[preserveKey] === null || knownItem(value[preserveKey]));
    const inputIds = new Set();
    for (const input of data.inputs) {
      if (
        !state(input, "item", "quality", "preserve") ||
        typeof input.id !== "string" ||
        !input.id ||
        inputIds.has(input.id) ||
        !Array.isArray(input.routes)
      ) {
        throw new TypeError(
          "Fish processing requires complete current input native state",
        );
      }
      inputIds.add(input.id);
      for (const route of input.routes) {
        if (
          !state(route, "outputId", "quality", "preserve") ||
          !Array.isArray(route.steps) ||
          !route.steps.length
        ) {
          throw new TypeError(
            "Fish processing requires complete current route native state",
          );
        }
        let previous = {
          item: input.item,
          quality: input.quality,
          preserve: input.preserve,
        };
        for (const step of route.steps) {
          if (
            !state(step, "inputId", "inputQuality", "inputPreserve") ||
            !state(step, "outputId", "quality", "preserve") ||
            typeof step.ruleId !== "string" ||
            !step.ruleId ||
            typeof step.machineId !== "string" ||
            !Object.hasOwn(data.machines, step.machineId) ||
            data.machines[step.machineId].id !== step.machineId
          ) {
            throw new TypeError(
              "Fish processing requires complete current step native state",
            );
          }
          if (
            previous.item !== step.inputId ||
            previous.quality !== step.inputQuality ||
            previous.preserve !== step.inputPreserve
          ) {
            throw new TypeError(
              "Fish steps must form one continuous native state",
            );
          }
          previous = {
            item: step.outputId,
            quality: step.quality,
            preserve: step.preserve,
          };
        }
        if (
          previous.item !== route.outputId ||
          previous.quality !== route.quality ||
          previous.preserve !== route.preserve
        ) {
          throw new TypeError(
            "Fish route must retain its final native step state",
          );
        }
      }
    }
    return data;
  }
  function objectName(data, itemId, preserve) {
    const item = data.objects[itemId];
    if (!item || !Object.hasOwn(item, "flavorName")) {
      throw new TypeError(
        "Missing current native object name facts: " + itemId,
      );
    }
    if (preserve === null) {
      return item.name;
    }
    if (typeof preserve !== "string" || !data.objects[preserve]) {
      throw new TypeError("Missing preserved native object name: " + preserve);
    }
    const spec = item.flavorName;
    if (spec === null) {
      return item.name;
    }
    if (
      !spec ||
      typeof spec.template !== "string" ||
      typeof spec.trimFishSuffix !== "boolean" ||
      !spec.overrides ||
      typeof spec.overrides !== "object"
    ) {
      throw new TypeError("Invalid current native flavored name template");
    }
    const override = Object.hasOwn(spec.overrides, preserve);
    const source = data.objects[preserve].name;
    const ingredient =
      !override && spec.trimFishSuffix ? source.replace(/鱼+$/, "") : source;
    const template = override ? spec.overrides[preserve] : spec.template;
    return template.replace(/\{[01]\}/g, (token) =>
      token === "{0}" ? ingredient : ingredient.toLowerCase(),
    );
  }
  function catalogue(data, { environmentKey = null } = {}) {
    validate(data);
    const kinds = [
      { id: "fish", label: "鱼" },
      { id: "roe", label: "鱼卵" },
      { id: "pond-product", label: "鱼塘副产物" },
    ];
    const ids = new Set(data.devices.map((device) => device.id));
    const supported = new Map(
      ["all", ...kinds.map((kind) => kind.id)].map((id) => [id, new Set()]),
    );
    for (const input of data.inputs) {
      for (const route of input.routes) {
        if (ids.has(route.deviceId)) {
          supported.get(input.kind).add(route.deviceId);
          supported.get("all").add(route.deviceId);
        }
      }
    }
    const preferred = {
      fish: ["FishSmoker", "Cornucopia_DeluxeSmoker", "BaitMaker", "19", "15"],
      roe: ["15"],
      "pond-product": [
        "15",
        "Cornucopia_DeluxeSmoker",
        "Cornucopia_CompactMill",
      ],
    };
    preferred.all = [
      ...new Set([
        ...preferred.fish,
        ...preferred.roe,
        ...preferred["pond-product"],
      ]),
    ];
    const defaultDeviceIdsByKind = Object.fromEntries(
      [...supported].map(([kind, entries]) => [
        kind,
        preferred[kind].filter((id) => entries.has(id)),
      ]),
    );
    const supportedDeviceIdsByKind = Object.fromEntries(
      [...supported].map(([kind, entries]) => [
        kind,
        data.devices
          .filter((device) => entries.has(device.id))
          .map((device) => device.id),
      ]),
    );
    return {
      scope: data.scope,
      devices: data.devices,
      sources: [...new Set(data.inputs.map((input) => input.contentPack))].map(
        (id) => ({ id, label: Input.sourceLabel(id) }),
      ),
      kinds,
      defaultScope: {
        environmentKey,
        defaultDeviceIdsByKind,
        supportedDeviceIdsByKind,
      },
    };
  }
  const identityJSON = (value) =>
    JSON.stringify(value).replace(
      /[\u007f-\uffff]/g,
      (ch) => "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0"),
    );
  function recipeIdentity(inputId, steps, fuelDetails) {
    const fuels = fuelDetails.map((fuel) => {
      if (
        typeof fuel.quantity !== "number" ||
        !Number.isFinite(fuel.quantity) ||
        fuel.quantity <= 0
      ) {
        throw new TypeError(
          "Fish recipe identity requires finite positive fuel quantities",
        );
      }
      const quantity = Number.isInteger(fuel.quantity)
        ? String(fuel.quantity) + ".0"
        : String(fuel.quantity);
      return (
        '{"item":' +
        identityJSON(fuel.item) +
        ',"quantity":' +
        quantity +
        ',"quality":' +
        identityJSON(fuel.quality) +
        "}"
      );
    });
    return (
      "[" +
      identityJSON(inputId) +
      "," +
      identityJSON(
        steps.map((step) => [
          step.machineId,
          step.ruleId,
          step.outputId,
          step.quality,
        ]),
      ) +
      ",[" +
      fuels.join(",") +
      "]]"
    );
  }
  function projectSteps(data, steps) {
    return steps.map((step, index) => {
      const machine = data.machines[step.machineId];
      const input = data.objects[step.inputId];
      const output = data.objects[step.outputId];
      if (!machine || machine.id !== step.machineId || !input || !output) {
        throw new Error("Missing current fish processing native entity");
      }
      if (
        ![0, 1, 2, 4].includes(step.inputQuality) ||
        !Object.hasOwn(step, "inputPreserve") ||
        !Object.hasOwn(step, "preserve")
      ) {
        throw new TypeError("Fish step requires both current preserve states");
      }
      const previous = steps[index - 1];
      if (
        previous &&
        (previous.outputId !== step.inputId ||
          previous.quality !== step.inputQuality ||
          previous.preserve !== step.inputPreserve)
      ) {
        throw new TypeError("Fish steps must form one continuous native state");
      }
      return {
        ...step,
        machineLabel: machine.name,
        inputLabel: objectName(data, step.inputId, step.inputPreserve),
        outputLabel: objectName(data, step.outputId, step.preserve),
        timing: machine.timing,
      };
    });
  }

  function timingProjection(steps) {
    let quantity = 1;
    let indoorWork = 0;
    let constrained = false;
    const projected = steps.map((step) => {
      const timing = step.timing;
      if (
        !timing ||
        !["unconditional", "outdoors-dry"].includes(timing.basis) ||
        typeof timing.indoorMultiplier !== "number" ||
        !Number.isFinite(timing.indoorMultiplier) ||
        timing.indoorMultiplier <= 0 ||
        !Array.isArray(timing.pausedDuring) ||
        timing.pausedDuring.some((value) => value !== "rain")
      ) {
        throw new TypeError(
          "Fish processing requires explicit current step time conditions",
        );
      }
      const days = step.calendarDays ?? step.minutes / 1600;
      const indoorDays = days * timing.indoorMultiplier;
      const batches = quantity / step.inputCount;
      indoorWork += batches * indoorDays;
      quantity = batches * step.outputCount;
      const restricted = timing.basis === "outdoors-dry";
      constrained = constrained || restricted;
      const baseTime =
        step.calendarDays != null
          ? Columns.formatNumber(step.calendarDays) + " 日历天"
          : Columns.formatNumber(step.minutes) + " 游戏分钟";
      const indoorTime =
        step.calendarDays != null
          ? Columns.formatNumber(step.calendarDays * timing.indoorMultiplier) +
            " 日历天"
          : Columns.formatNumber(step.minutes * timing.indoorMultiplier) +
            " 游戏分钟";
      const durationText = restricted
        ? "室外无雨基准 " +
          baseTime +
          "；室内 " +
          indoorTime +
          (timing.indoorMultiplier !== 1
            ? "（×" + Columns.formatNumber(timing.indoorMultiplier) + "）"
            : "") +
          (timing.pausedDuring.includes("rain") ? "；室外雨天暂停" : "")
        : baseTime;
      return {
        ...step,
        baseDays: days,
        indoorDays,
        indoorMinutes:
          step.minutes == null ? null : step.minutes * timing.indoorMultiplier,
        indoorCalendarDays:
          step.calendarDays == null
            ? null
            : step.calendarDays * timing.indoorMultiplier,
        durationText,
      };
    });
    return {
      steps: projected,
      indoorWork,
      timingBasis: constrained ? "outdoors-dry" : "unconditional",
      timingNote: constrained
        ? "单批耗时、总设备天和每设备日增值采用室外无雨运行时间；室内按各步明确倍数调整，室外雨天暂停，未假定固定天气或折算日历等待。"
        : "",
      duration: projected.map((step) => step.durationText).join(" → "),
    };
  }
  function salePrice(data, conditions, item, base, quality = 0) {
    const value = data.objects[item];
    if (!value) {
      throw new Error("Missing current fish processing object " + item);
    }
    const event = data.priceEvents?.susan?.prices?.[item];
    const price =
      conditions.susan && event && base === event.base ? event.active : base;
    return ObjectPrice.itemSalePrice(
      {
        ...value,
        id: item,
        salePrice: Math.floor(price * (1 + quality * 0.25)),
      },
      conditions.pond,
    );
  }
  function routeSalePrice(data, fishMap, conditions, input, route) {
    if (route.price === null) {
      return null;
    }
    if (route.outputId === "SmokedFish" && fishMap.has(route.preserve)) {
      const origin = fishMap.get(route.preserve);
      return Smoking.project([origin], [qualityIndex[route.quality]], {
        ...conditions.price,
        coalPrice: conditions.coalPrice,
      })[0].smoked;
    }
    if (
      input.kind === "roe" &&
      route.steps.length === 1 &&
      ["445", "447"].includes(route.outputId)
    ) {
      return Pond.roePrices(input, conditions.pond).aged;
    }
    return salePrice(
      data,
      conditions,
      route.outputId,
      route.price,
      route.quality,
    );
  }
  function itemPrices(data, fish, conditions, allows, { itemId, preserve }) {
    requireFacts(data);
    const fishMap = new Map(fish.map((row) => [row.id, row]));
    const prices = new Map();
    for (const input of data.inputs) {
      if (
        !allows(input.contentPack) ||
        (input.kind === "roe" && !fishMap.has(input.fishId)) ||
        (input.kind === "fish" && !fishMap.has(input.item)) ||
        (input.kind === "pond-product" &&
          !input.fishIds.some((id) => fishMap.has(id)))
      ) {
        continue;
      }
      for (const route of input.routes) {
        if (
          route.outputId !== itemId ||
          route.preserve !== preserve ||
          !route.contentPacks.every(allows) ||
          !route.steps.every((step) =>
            allows(data.machines[step.machineId].contentPack),
          )
        ) {
          continue;
        }
        const value = routeSalePrice(data, fishMap, conditions, input, route);
        if (
          value !== null &&
          (typeof value !== "number" || !Number.isFinite(value) || value < 0)
        ) {
          throw new TypeError(
            "Finite current fish product unit price required",
          );
        }
        if (!prices.has(route.quality)) {
          prices.set(route.quality, new Set());
        }
        prices.get(route.quality).add(value);
      }
    }
    return [...prices]
      .sort((a, b) => a[0] - b[0])
      .map(([quality, values]) => {
        const variable = values.size > 1;
        if (
          variable &&
          !(
            itemId === "Cornucopia_SmokedCheese" &&
            preserve === "Cornucopia_NutCheese"
          )
        ) {
          throw new Error(
            "Conflicting native fish product price " +
              JSON.stringify([itemId, quality, preserve]),
          );
        }
        return {
          quality,
          amount: values.size === 1 ? [...values][0] : null,
          variable,
        };
      });
  }
  function rows(data, fish, conditions, allows) {
    requireFacts(data);
    const fishMap = new Map(fish.map((row) => [row.id, row]));
    const objects = data.objects;
    const records = [];
    const sale = (item, base, quality = 0) =>
      salePrice(data, conditions, item, base, quality);
    const fuelCost = (route) =>
      route.fuelDetails.reduce(
        (sum, fuel) =>
          sum +
          fuel.quantity *
            (fuel.item === "382"
              ? conditions.coalPrice
              : sale(fuel.item, objects[fuel.item].price, fuel.quality)),
        0,
      );
    for (const input of data.inputs) {
      if (
        !allows(input.contentPack) ||
        (input.kind === "roe" && !fishMap.has(input.fishId)) ||
        (input.kind === "fish" && !fishMap.has(input.item)) ||
        (input.kind === "pond-product" &&
          !input.fishIds.some((id) => fishMap.has(id)))
      ) {
        continue;
      }
      const source = fishMap.get(input.fishId);
      const smoke = source
        ? Smoking.project([source], [qualityIndex[input.quality]], {
            ...conditions.price,
            coalPrice: conditions.coalPrice,
          })[0]
        : null;
      const raw =
        input.kind === "fish"
          ? smoke.raw
          : input.kind === "roe"
            ? input.price
            : sale(input.item, input.price, input.quality);
      const name = input.label + "（" + names[input.quality] + "）";
      const sourceText =
        input.kind === "fish"
          ? "鱼；加工以每份现有原料为单位"
          : input.kind === "roe"
            ? "鱼卵；来源 " + source.name
            : "鱼塘副产物；来源 " +
              input.fishIds
                .filter((id) => fishMap.has(id))
                .map((id) => fishMap.get(id).name)
                .join("、");
      const inputDetail = {
        kind: input.kind,
        itemId: input.item,
        quality: input.quality,
        preserve: input.preserve,
        label: input.label,
        fishIds: [
          ...new Set(
            (input.kind === "fish"
              ? [input.item]
              : input.kind === "roe"
                ? [input.fishId]
                : input.fishIds
            ).filter((id) => fishMap.has(id)),
          ),
        ],
      };
      const common = {
        inputIdentity: input.id,
        inputId: input.item,
        inputDetail,
        fishId: input.fishId ?? null,
        fishIds: input.fishIds ?? [],
        preserve: input.preserve,
        quality: input.quality,
        qualityLabel: names[input.quality],
        kindIds: [input.kind],
        contentPack: input.contentPack,
        name,
        source: input.contentPack === "V" ? "原版" : input.contentPack,
        sourceText,
        raw,
      };
      records.push({
        ...common,
        id: JSON.stringify([input.id, "direct"]),
        deviceId: null,
        device: "直接出售",
        outputId: input.item,
        outputQuality: input.quality,
        products: [
          {
            itemId: input.item,
            quality: input.quality,
            label: input.label,
            count: 1,
            role: "direct",
            preserve: input.preserve,
          },
        ],
        sale: raw,
        net: raw,
        gain: 0,
        work: 0,
        efficiency: null,
        batchMinutes: null,
        inputCount: null,
        outputCount: 1,
        duration: "—",
        timingBasis: "unconditional",
        timingNote: "",
        indoorWork: 0,
        recipe: "直接出售",
        auxiliaries: "无",
        steps: [],
        sourceRefs: ["Data/Objects:" + input.item],
        searchText: (name + " " + sourceText).toLowerCase(),
      });
      for (const route of input.routes) {
        if (
          !route.contentPacks.every(allows) ||
          !route.steps.every((step) =>
            allows(data.machines[step.machineId].contentPack),
          )
        ) {
          continue;
        }
        const unit = routeSalePrice(data, fishMap, conditions, input, route);
        const steps = projectSteps(data, route.steps);
        const gross = unit * route.amount;
        const cost = fuelCost(route);
        const net = gross - cost;
        const gain = net - raw;
        const device = steps.map((step) => step.machineLabel).join(" → ");
        const time = timingProjection(steps);
        const auxiliaries =
          route.fuelDetails
            .map(
              (fuel) =>
                objects[fuel.item].name +
                (fuel.quality ? "（" + names[fuel.quality] + "）" : "") +
                " × " +
                Columns.formatNumber(fuel.quantity),
            )
            .join("、") || "无";
        const recipe = [
          steps[0].inputLabel,
          ...steps.map((step) => step.outputLabel),
        ].join(" → ");
        records.push({
          ...common,
          id: recipeIdentity(input.id, route.steps, route.fuelDetails),
          deviceId: route.deviceId,
          device,
          outputId: route.outputId,
          outputQuality: route.quality,
          products: [
            {
              itemId: route.outputId,
              quality: route.quality,
              label: objectName(data, route.outputId, route.preserve),
              count: route.amount,
              role: "final",
              preserve: route.preserve,
            },
          ],
          sale: gross,
          net,
          gain,
          work: route.work,
          efficiency: route.work > 0 ? gain / route.work : null,
          batchMinutes: route.steps.reduce(
            (sum, step) =>
              sum +
              (step.calendarDays != null
                ? step.calendarDays * 1600
                : step.minutes),
            0,
          ),
          inputCount: route.steps[0].inputCount,
          outputCount: route.amount,
          ...time,
          recipe,
          auxiliaries,
          sourceRefs: route.steps.map((step) => step.sourceRef),
          searchText: (
            name +
            " " +
            sourceText +
            " " +
            device +
            " " +
            recipe +
            " " +
            auxiliaries
          ).toLowerCase(),
        });
      }
    }
    return records;
  }
  return Object.freeze({
    validate,
    catalogue,
    rows,
    itemPrices,
    timingProjection,
    recipeIdentity,
    objectName,
  });
});
