// Animal atlas projection over the existing animal rule owner. No second prices.
(function (root, factory) {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const api = factory(
    node
      ? require("../../../core/domains/animals/planning.js")
      : root.AnimalModel,
    node
      ? require("../../ui/processing-atlas-state.js")
      : root.GuideProcessingAtlasState,
    node ? require("../../ui/semantic-columns.js") : root.GuideSemanticColumns,
    node
      ? require("../../contracts/effective-input.js")
      : root.GuideEffectiveInput,
  );
  if (node) {
    module.exports = api;
  } else {
    root.AnimalProcessingModel = api;
  }
})(globalThis, (Model, Atlas, Columns, Input) => {
  "use strict";
  const sequenceId = (sequence) =>
    sequence.length === 1 ? sequence[0] : "chain:" + JSON.stringify(sequence);
  const qualityNames = { 0: "普通", 1: "银星", 2: "金星", 4: "铱星" };
  function catalogue(data, { environmentKey = null } = {}) {
    const devices = new Map();
    const animals = new Map(data.animals.map((animal) => [animal.id, animal]));
    const products = new Map(
      data.products.map((product) => [product.id, product]),
    );
    const kinds = [
      { id: "Coop", label: "鸡舍产物" },
      { id: "Barn", label: "畜棚产物" },
    ];
    const supported = new Map(
      ["all", ...kinds.map((kind) => kind.id)].map((id) => [id, new Set()]),
    );
    for (const [productId, qualities] of Object.entries(data.routes)) {
      for (const routes of Object.values(qualities)) {
        for (const route of routes) {
          const id = sequenceId(route.machines);
          if (!devices.has(id)) {
            devices.set(id, {
              id,
              label: route.machines.map((id) => data.machines[id]).join(" → "),
              chain: route.machines.length > 1,
              machineIds: route.machines,
            });
          }
          supported.get("all").add(id);
          for (const house of new Set(
            products
              .get(productId)
              .animalIds.map((animalId) => animals.get(animalId).House),
          )) {
            supported.get(house).add(id);
          }
        }
      }
    }
    const entries = [...devices.values()];
    const supportedDeviceIdsByKind = Object.fromEntries(
      [...supported].map(([kind, ids]) => [
        kind,
        entries
          .filter((device) => ids.has(device.id))
          .map((device) => device.id),
      ]),
    );
    const defaultDeviceIdsByKind = Object.fromEntries(
      [...supported].map(([kind, ids]) => [
        kind,
        entries
          .filter((device) => !device.chain && ids.has(device.id))
          .map((device) => device.id),
      ]),
    );
    return {
      scope: "查询动物产物的加工配方；动物产出周期与饲料成本在动物模块规划。",
      devices: entries,
      sources: [
        ...new Set(data.products.map((product) => product.contentPack)),
      ].map((id) => ({ id, label: Input.sourceLabel(id) })),
      kinds,
      defaultScope: {
        environmentKey,
        defaultDeviceIdsByKind,
        supportedDeviceIdsByKind,
      },
    };
  }
  function itemPrices(data, conditions, { itemId, preserve }) {
    const model = Model.create(data);
    const prices = new Map();
    for (const qualities of Object.values(data.routes)) {
      for (const routes of Object.values(qualities)) {
        for (const route of routes) {
          if (
            !Object.hasOwn(route, "preserve") ||
            (route.preserve !== null && typeof route.preserve !== "string")
          ) {
            throw new TypeError(
              "Current native animal route preserve required",
            );
          }
          if (route.output !== itemId || route.preserve !== preserve) {
            continue;
          }
          const value =
            route.price === null
              ? null
              : model.price(itemId, route.price, route.quality, conditions);
          if (
            value !== null &&
            (typeof value !== "number" || !Number.isFinite(value) || value < 0)
          ) {
            throw new TypeError(
              "Finite current animal product unit price required",
            );
          }
          if (!prices.has(route.quality)) {
            prices.set(route.quality, new Set());
          }
          prices.get(route.quality).add(value);
        }
      }
    }
    return [...prices]
      .sort((a, b) => a[0] - b[0])
      .map(([quality, values]) => {
        if (values.size > 1) {
          throw new Error(
            "Conflicting native animal product price " +
              JSON.stringify([itemId, quality, preserve]),
          );
        }
        return { quality, amount: [...values][0], variable: false };
      });
  }
  function rows(data, conditions) {
    const model = Model.create(data);
    const products = new Map(
      data.products.map((product) => [product.id, product]),
    );
    const animals = new Map(data.animals.map((animal) => [animal.id, animal]));
    const records = [];
    for (const quality of [0, 1, 2, 4]) {
      for (const row of model.productRows(quality, "all", conditions)) {
        const product = products.get(row.itemId);
        const route = row.route;
        const owners = row.animalIds.map((id) => animals.get(id));
        const steps = route
          ? route.steps.map((step) => ({
              machineId: step.machine,
              machineLabel: data.machines[step.machine],
              ruleId: step.rule,
              inputId: step.inputItemId,
              inputLabel: data.objects[step.inputItemId]?.name || product.name,
              inputCount: step.input,
              outputId: step.outputItemId,
              outputLabel:
                data.objects[step.outputItemId]?.name ||
                data.objects[route.output].name,
              outputCount: step.count,
              outputMin: step.count,
              outputMax: step.count,
              minutes: step.minutes,
              calendarDays: step.calendarDays,
              durationText:
                step.calendarDays != null
                  ? Columns.formatNumber(step.calendarDays) + " 日历天"
                  : Columns.formatNumber(step.minutes) + " 游戏分钟",
              quality: step.outputQuality,
              sourceRef: step.source + "/" + step.rule,
            }))
          : [];
        const auxiliaries =
          row.inputs
            .filter((input) => input.kind === "fuel")
            .map(
              (input) =>
                data.objects[input.itemId].name +
                " × " +
                Columns.formatNumber(input.quantity),
            )
            .join("、") || "无";
        const duration =
          steps
            .map((step) =>
              Columns.formatDeviceDays(
                step.calendarDays ??
                  (step.minutes == null ? null : step.minutes / 1600),
              ),
            )
            .join(" → ") || "—";
        const name = product.name + "（" + qualityNames[quality] + "）";
        const sourceText = owners.map((animal) => animal.name).join("、");
        const device = route
          ? route.machines.map((id) => data.machines[id]).join(" → ")
          : "直接出售";
        records.push({
          id: row.id,
          inputIdentity: JSON.stringify([row.itemId, quality]),
          inputId: row.itemId,
          products: [
            {
              itemId: route ? route.output : row.itemId,
              quality: route ? route.quality : quality,
              label: route ? data.objects[route.output].name : product.name,
              count: route ? route.amount : 1,
              role: route ? "final" : "direct",
              preserve: route ? route.preserve : null,
            },
          ],
          inputDetail: {
            kind: "animal-product",
            itemId: row.itemId,
            quality,
            preserve: null,
          },
          quality,
          qualityLabel: qualityNames[quality],
          kindIds: [...new Set(owners.map((animal) => animal.House))],
          contentPack: product.contentPack,
          name,
          source: Input.sourceLabel(product.contentPack),
          sourceText,
          deviceId: route ? sequenceId(route.machines) : null,
          device,
          outputId: route ? route.output : row.itemId,
          outputQuality: route ? route.quality : quality,
          raw: row.raw,
          sale: row.gross,
          net: row.net,
          gain: row.gain,
          work: row.work,
          efficiency: row.work > 0 ? row.gain / row.work : null,
          batchMinutes: row.batchMinutes,
          inputCount: steps[0]?.inputCount ?? null,
          outputCount: route?.amount ?? 1,
          duration,
          timingBasis: "unconditional",
          timingNote: "",
          indoorWork: row.work,
          recipe: route
            ? [
                steps[0].inputLabel,
                ...steps.map((step) => step.outputLabel),
              ].join(" → ")
            : "直接出售",
          auxiliaries,
          steps,
          sourceRefs: steps.map((step) => step.sourceRef),
          searchText: (
            name +
            " " +
            sourceText +
            " " +
            device +
            " " +
            (route?.path || "") +
            " " +
            auxiliaries
          ).toLowerCase(),
        });
      }
    }
    return records;
  }
  return Object.freeze({ catalogue, rows, itemPrices, sequenceId });
});
