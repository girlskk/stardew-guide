// One DOM-free application for animal results, queries, ordering and details.
(function (root, factory) {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const api = factory(
    node
      ? require("../../../core/domains/animals/planning.js")
      : root.AnimalModel,
    node ? require("./presenter.js") : root.AnimalPresenter,
    node ? require("./state.js") : root.AnimalState,
    node ? require("./content-model.js") : root.GuideAnimalContentModel,
    node
      ? require("../../contracts/effective-input.js")
      : root.GuideEffectiveInput,
    node ? require("./processing-model.js") : root.AnimalProcessingModel,
    node
      ? require("../../ui/processing-atlas-state.js")
      : root.GuideProcessingAtlasState,
    node ? require("../../ui/search-text.js") : root.GuideSearchText,
    node
      ? require("../../contracts/global-conditions.js")
      : root.GuideConditions,
    node ? require("../../ui/semantic-columns.js") : root.GuideSemanticColumns,
    node ? require("../items/descriptor.js") : root.GuideEntityDescriptor,
  );
  if (node) {
    module.exports = api;
  } else {
    root.AnimalApplication = api;
  }
})(
  typeof window === "undefined" ? globalThis : window,
  (
    Model,
    Presenter,
    State,
    Content,
    Input,
    Processing,
    Atlas,
    Search,
    Conditions,
    Columns,
    Descriptor,
  ) => {
    "use strict";
    const qualityNames = Object.freeze({
      0: "普通",
      1: "银星",
      2: "金星",
      4: "铱星",
    });
    const number = Columns.formatNumber;
    function productionRequirements(animal) {
      const harvest =
        { 0: "DropOvernight", 1: "HarvestWithTool", 2: "DigUp" }[
          animal.HarvestType
        ] || animal.HarvestType;
      const harvestLabel =
        harvest === "DigUp"
          ? "室外觅食挖出"
          : harvest === "DropOvernight"
            ? "夜间产出后拾取"
            : harvest === "HarvestWithTool"
              ? animal.HarvestTool === "Milk Pail"
                ? "挤奶桶采集"
                : animal.HarvestTool === "Shears"
                  ? "剪刀采集"
                  : "使用对应工具采集"
              : "采集方式待核实";
      const conditionText = [
        "成年且达到生产间隔后，还需满足饱食、心情及对应产物条件；基础间隔不代表保证产出",
        harvest === "DigUp"
          ? "需能到室外活动，且当前地点非冬季、非雨天；脚下不能被物体或地形要素堵住，周围需有可放置产物的空地"
          : !["DropOvernight", "HarvestWithTool"].includes(harvest)
            ? "生产方式的额外限制待核实"
            : "",
      ]
        .filter(Boolean)
        .join("；");
      const qualityText =
        harvest === "DigUp"
          ? "挖出产物使用采集品质规则；采集等级与植物学家职业影响品质，不套用普通动物产物的品质概率。"
          : "动物产物品质受好感度、心情和适用职业影响；各品质售价应用当前全局职业与事件。";
      return { harvestLabel, conditionText, qualityText };
    }
    function produceCondition(animal, kind, entry) {
      const probability =
        entry.conditionProbability ?? (entry.Condition ? null : 1);
      const minimum = Math.max(
        0,
        entry.MinimumFriendship ?? 0,
        kind === "deluxe" ? (animal.DeluxeProduceMinimumFriendship ?? 0) : 0,
      );
      if (
        probability !== null &&
        (typeof probability !== "number" ||
          !Number.isFinite(probability) ||
          probability < 0 ||
          probability > 1)
      ) {
        throw new TypeError("Explicit animal candidate probability required");
      }
      return [
        kind === "deluxe" ? "豪华产物" : "普通产物",
        minimum ? "好感度至少 " + number(minimum) : "",
        probability === null
          ? "另有产出条件（具体要求待核实）"
          : probability < 1
            ? "候选判定概率 " +
              number(probability * 100) +
              "%（不是最终产出率）"
            : "无额外随机判定",
        kind === "deluxe" ? "还需通过豪华产物的照料判定" : "",
      ]
        .filter(Boolean)
        .join("；");
    }
    const kinds = Object.freeze(["farming", "products", "slime"]);
    const priceFields = Object.freeze([
      "artisan",
      "rancher",
      "artifact",
      "gemologist",
      "tiller",
      "tapper",
      "blacksmith",
      "bearKnowledge",
      "coal",
      "devices",
    ]);
    const farmingFields = Object.freeze([
      "days",
      "friendship",
      "hayPrice",
      "hayDays",
      "pigForageDaysPerSeason",
      "truffles",
      "foragingLevel",
      "luck",
      "quality",
      "coopmaster",
      "shepherd",
      "gatherer",
      "botanist",
      "cracker",
      ...priceFields,
    ]);
    const signature = (value, fields) =>
      JSON.stringify(fields.map((key) => value[key]));
    function order(kind, records, allRecords, sort) {
      const [id, direction] = sort;
      const column = State.tableColumns[kind].find((value) => value.id === id);
      const positions = new Map(
        allRecords.map((row, index) => [row.id, index]),
      );
      if (!column || ![1, -1].includes(direction)) {
        throw new TypeError("Invalid current animal sort");
      }
      return [...records].sort((a, b) => {
        if (a.summary !== b.summary) {
          return a.summary ? 1 : b.summary ? -1 : 0;
        }
        const x = column.getValue(a);
        const y = column.getValue(b);
        const stable = () => positions.get(a.id) - positions.get(b.id);
        if (x == null || y == null) {
          return x == null ? (y == null ? stable() : 1) : -1;
        }
        return (
          (typeof x === "number"
            ? x - y
            : typeof x === "boolean"
              ? Number(x) - Number(y)
              : String(x).localeCompare(String(y), "zh-CN")) * direction ||
          stable()
        );
      });
    }
    function create({ input }) {
      Input.validate(input);
      const {
        context,
        facts: { data, visibleData },
      } = input;
      const model = Model.create(visibleData);
      const presenter = Presenter.create(visibleData);
      const cache = new Map();
      let disposed = false;
      function prepare(kind, { preferences, conditions, entity = null }) {
        if (disposed) {
          throw new Error("Animal application is disposed");
        }
        if (!kinds.includes(kind)) {
          throw new TypeError("Unknown current animal query");
        }
        const current = State.normalize(data, preferences);
        const s = State.modelConditions(
          visibleData,
          current,
          context.conditions(conditions),
        );
        const f = current.filters;
        const target =
          kind === "products" && entity?.kind === "product" ? entity.id : null;
        if (
          target !== null &&
          (typeof target !== "string" || !target || target !== target.trim())
        ) {
          throw new TypeError("Animal query requires a stable product target");
        }
        const modelKey =
          kind === "farming"
            ? signature(s, farmingFields)
            : kind === "products"
              ? JSON.stringify([
                  f.productQuality,
                  f.house,
                  signature(s, priceFields),
                ])
              : JSON.stringify([
                  s.slimeDays,
                  signature(s, ["slimes", "water", ...priceFields]),
                ]);
        const sources = f[kind + "Sources"];
        const search =
          f[
            kind === "farming"
              ? "animalSearch"
              : kind === "products"
                ? "productSearch"
                : "slimeSearch"
          ];
        const house = kind === "farming" ? f.house : "all";
        const sort = current.sorts[kind];
        const queryKey = JSON.stringify([
          modelKey,
          sources,
          search,
          house,
          sort,
          target,
          Search.normalize(search) ? current.visibleColumns[kind] : null,
        ]);
        return {
          current,
          s,
          f,
          target,
          modelKey,
          sources,
          search,
          house,
          sort,
          queryKey,
        };
      }
      function query(kind, request) {
        const {
          current,
          s,
          f,
          target,
          modelKey,
          sources,
          search,
          house,
          sort,
          queryKey,
        } = prepare(kind, request);
        let value = cache.get(kind);
        if (!value || value.modelKey !== modelKey) {
          let allRecords;
          let slime = null;
          let cards = null;
          if (kind === "farming") {
            allRecords = visibleData.animals.map((animal) =>
              presenter.animal(model.animal(animal, s)),
            );
          } else if (kind === "products") {
            allRecords = presenter.products(
              model.productRows(Number(f.productQuality), f.house, s),
            );
          } else {
            slime = model.slime(s, s.slimeDays);
            allRecords = presenter.slimeEggs(slime);
            cards = presenter.slimeCards(slime);
          }
          value = {
            modelKey,
            allRecords,
            slime,
            cards,
            queryKey: null,
            result: null,
          };
          cache.set(kind, value);
        }
        if (value.queryKey !== queryKey) {
          const filtered = target
            ? value.allRecords.filter(
                (record) =>
                  record.itemId === target || record.route?.output === target,
              )
            : Content.filterRows(kind, value.allRecords, {
                sources,
                search,
                house,
              });
          value.result = Object.freeze({
            schemaVersion: 1,
            kind,
            modelKey,
            queryKey,
            allRecords: value.allRecords,
            records: order(kind, filtered, value.allRecords, sort).map(
              (row) => {
                const shown = presenter.searchPresentation(row, search);
                const visible = new Set(current.visibleColumns[kind]);
                const source =
                  kind === "products"
                    ? row.display.searchText
                    : row.display.name +
                      (kind === "farming" ? " " + row.display.products : "");
                if (!Search.normalize(search)) {
                  return shown;
                }
                return {
                  ...shown,
                  searchMatchText: Search.matchContext(
                    [source],
                    search,
                    State.tableColumns[kind]
                      .filter((column) => visible.has(column.id))
                      .map((column) =>
                        column.format(column.getValue(shown), shown),
                      ),
                  ),
                };
              },
            ),
            slime: value.slime,
            cards: value.cards,
          });
          value.queryKey = queryKey;
        }
        return value.result;
      }
      const key = (kind, request) => prepare(kind, request).queryKey;
      function planning({ preferences, conditions }) {
        if (disposed) {
          throw new Error("Animal application is disposed");
        }
        const s = State.modelConditions(
          visibleData,
          State.normalize(data, preferences),
          context.conditions(conditions),
        );
        return {
          conditions: s,
          truffleQualities: model.forageQualities(s),
          pigPlanning: model.pigPlanning(s),
        };
      }
      function lookup(kind, id, request) {
        if (typeof id !== "string" || !id) {
          throw new TypeError(
            "Animal detail requires a stable result identity",
          );
        }
        return (
          query(kind, request).allRecords.find((row) => row.id === id) || null
        );
      }
      function entityConditions(conditions) {
        const global = context.conditions(conditions ?? Conditions.defaults());
        const derived = Conditions.derive(global);
        return {
          ...derived,
          artifact: global.events.artifactGuide,
          bearKnowledge: global.events.bearKnowledge,
          coal: derived.assumptions.coalPrice,
          devices: State.deviceIds(visibleData),
        };
      }
      function animalDetail(animalId, { conditions } = {}) {
        if (disposed) {
          throw new Error("Animal application is disposed");
        }
        if (
          typeof animalId !== "string" ||
          !animalId ||
          animalId.trim() !== animalId
        ) {
          throw new TypeError("Animal entity requires a native ID");
        }
        const source = visibleData.animals.find(
          (animal) => animal.id === animalId,
        );
        if (!source) {
          return { status: "unavailable" };
        }
        const s = entityConditions(conditions);
        const production = productionRequirements(source);
        const products = ["normal", "deluxe"].flatMap((kind) =>
          (kind === "normal"
            ? source.ProduceItemIds
            : source.DeluxeProduceItemIds
          ).map((entry) => {
            const item = visibleData.objects[entry.ItemId];
            if (!item) {
              throw new Error("Missing animal entity product " + entry.ItemId);
            }
            return {
              kind,
              ruleId: JSON.stringify([
                "animal-produce",
                animalId,
                kind,
                entry.Id ?? null,
                entry.ItemId,
                entry.MinimumFriendship ?? 0,
                entry.Condition ?? null,
              ]),
              itemId: entry.ItemId,
              name: item.name,
              minFriendship: entry.MinimumFriendship ?? 0,
              condition: entry.Condition ?? null,
              conditionProbability:
                entry.conditionProbability ?? (entry.Condition ? null : 1),
              conditionText: produceCondition(source, kind, entry),
              prices: [0, 1, 2, 4].map((quality) => ({
                quality,
                sale: model.sale(entry.ItemId, quality, s),
              })),
            };
          }),
        );
        return {
          status: "ready",
          animal: {
            id: source.id,
            name: source.name,
            contentPack: source.contentPack,
            sourceLabel: source.pack,
            buildingId: source.House,
            buildingLabel: source.building,
            requiredBuildingId: source.RequiredBuilding ?? null,
            matureDays: source.DaysToMature,
            baseIntervalDays: source.DaysToProduce,
            buy: source.buy,
            obtain: source.acquisition.methodLabel,
            harvestToolId: source.HarvestTool ?? null,
            harvestMethod: source.HarvestType ?? null,
            canGetPregnant: source.CanGetPregnant ?? null,
            canEatGoldenCrackers: source.CanEatGoldenCrackers,
            grassEatAmount: source.GrassEatAmount,
            incubationMinutes:
              source.IncubationTime > 0 ? source.IncubationTime : null,
            fasterProduceFriendship: source.FriendshipForFasterProduce,
            fasterProduceProfession: source.ProfessionForFasterProduce,
            qualityProfession: source.ProfessionForQualityBoost ?? null,
          },
          production,
          products,
          deluxe: {
            minFriendship: source.DeluxeProduceMinimumFriendship ?? null,
            careDivisor: source.DeluxeProduceCareDivisor ?? null,
            luckMultiplier: source.DeluxeProduceLuckMultiplier ?? null,
          },
          conditions: {
            rancher: s.rancher,
            artisan: s.artisan,
            artifact: s.artifact,
            bearKnowledge: s.bearKnowledge,
          },
        };
      }
      function describe(reference) {
        if (disposed) {
          throw new Error("Animal application is disposed");
        }
        if (reference.kind === "animal") {
          const row = visibleData.animals.find(
            (value) => value.id === reference.id,
          );
          if (!row) {
            return Descriptor.unavailable();
          }
          const incubation = new Set([
            "Dinosaur",
            "Golden Chicken",
            "Ostrich",
            "Void Chicken",
          ]);
          const methodIds =
            row.buy !== null && row.buy !== undefined
              ? ["purchase"]
              : incubation.has(row.id)
                ? ["incubation"]
                : row.acquisition?.methodLabel
                  ? ["other"]
                  : [];
          const produce = [
            ...new Set(
              [...row.ProduceItemIds, ...row.DeluxeProduceItemIds].map(
                (value) => value.ItemId,
              ),
            ),
          ]
            .map((id) => visibleData.objects[id]?.name)
            .filter(Boolean);
          const brief =
            [
              row.building ? row.building + "饲养动物" : "农场动物",
              produce.length ? "产物：" + produce.join("、") : "",
            ]
              .filter(Boolean)
              .join("；") + "。";
          return Descriptor.make({
            owner: "animals",
            nativeReference: { kind: "animal", id: row.id },
            item: {
              id: row.id,
              name: row.name,
              description: "",
              contentPack: row.contentPack,
              sourceLabel: Input.sourceLabel(row.contentPack),
            },
            brief,
            detailReference: { kind: "animal", id: row.id },
            roles: ["animal"],
            acquisition: {
              semantic: "acquire",
              methodIds,
              coverage: methodIds.length ? "known" : "unknown",
              summary:
                row.acquisition?.methodLabel ||
                Descriptor.methodSummary(methodIds),
            },
            coreFacts: "domain",
            evidenceSelectors: ["animal-data.json#animals/" + row.id],
          });
        }
        if (
          (reference.kind && reference.kind !== "item") ||
          !reference.id?.startsWith("(O)")
        ) {
          return Descriptor.unavailable();
        }
        const native = reference.id.slice(3);
        const product = visibleData.products.find(
          (value) => value.id === native,
        );
        const output = Object.values(visibleData.routes).some((qualities) =>
          Object.values(qualities).some((routes) =>
            routes.some((route) => route.output === native),
          ),
        );
        if (!product && !output) {
          return Descriptor.unavailable();
        }
        const row = visibleData.objects[native];
        if (!row) {
          throw new TypeError("Missing animal output native record");
        }
        const methodIds = [
          ...(product ? ["animal"] : []),
          ...(output ? ["machine"] : []),
        ];
        return Descriptor.make({
          owner: "animals",
          nativeReference: { kind: "item", id: reference.id },
          item: {
            id: reference.id,
            name: row.name,
            description: "",
            contentPack: row.contentPack,
            sourceLabel: Input.sourceLabel(row.contentPack),
          },
          brief: product
            ? "动物产物：" + row.name + "。"
            : "由动物产物加工制成的" + row.name + "。",
          detailReference: { id: reference.id },
          roles: product ? ["animal-product"] : [],
          nativeType: row.type ?? null,
          nativeCategory: row.category ?? null,
          acquisition: {
            semantic: "acquire",
            methodIds,
            coverage: "known",
            summary: Descriptor.methodSummary(methodIds),
          },
          coreFacts: "domain",
          evidenceSelectors: ["animal-data.json#objects/" + native],
        });
      }
      function entityFacet(reference, conditions) {
        if (
          !reference ||
          Object.keys(reference).sort().join("|") !== "id|kind" ||
          reference.kind !== "animal"
        ) {
          throw new TypeError(
            "Explicit native animal entity reference required",
          );
        }
        const detail = animalDetail(reference.id, { conditions });
        if (detail.status !== "ready") {
          return { status: "unavailable" };
        }
        const a = detail.animal;
        const professionName = (id) =>
          Conditions.skills
            .flatMap((skill) =>
              skill.branches.flatMap((branch) => [
                [branch.id, branch.name],
                ...branch.children,
              ]),
            )
            .find(([key]) => key === String(id))?.[1];
        const paragraphs = [
          detail.production.conditionText,
          detail.production.qualityText,
          a.grassEatAmount === 0
            ? "此动物不消耗日常饲料。"
            : "饲养需要喂食；期间饲料成本在动物饲养规划中计算。",
        ];
        if (a.fasterProduceFriendship >= 0) {
          paragraphs.push(
            "好感度达到 " +
              number(a.fasterProduceFriendship) +
              " 后，生产间隔减少1天，最低1天。",
          );
        }
        if (professionName(a.fasterProduceProfession)) {
          paragraphs.push(
            professionName(a.fasterProduceProfession) +
              "使生产间隔减少1天，最低1天。",
          );
        }
        if (professionName(a.qualityProfession)) {
          paragraphs.push(
            professionName(a.qualityProfession) + "可提高适用产物的品质概率。",
          );
        }
        const sections = [
          {
            id: "animal-information",
            title: "动物资料",
            paragraphs,
            facts: [
              { label: "饲养建筑", value: a.buildingLabel },
              { label: "成年时间（天）", value: a.matureDays },
              { label: "基础生产间隔（天）", value: a.baseIntervalDays },
              {
                label: "购入价格（g）",
                value: a.buy ?? "无法直接购买或价格待补充",
              },
              { label: "获取方式", value: a.obtain },
              { label: "收集方式", value: detail.production.harvestLabel },
              {
                label: "可怀孕",
                value:
                  a.canGetPregnant === null
                    ? "待核实"
                    : a.canGetPregnant
                      ? "是"
                      : "否",
              },
              {
                label: "金色动物饼干",
                value:
                  a.canEatGoldenCrackers === undefined
                    ? "适用性待核实"
                    : a.canEatGoldenCrackers
                      ? "可使用，产量翻倍"
                      : "不适用",
              },
              ...(a.incubationMinutes !== null
                ? [
                    {
                      label: "基础孵化时间（分钟）",
                      value: a.incubationMinutes,
                    },
                  ]
                : []),
            ],
          },
        ];
        for (const product of detail.products) {
          sections.push({
            id: "animal-product:" + product.ruleId,
            title: product.kind === "deluxe" ? "豪华产物" : "普通产物",
            facts: [
              {
                label: "产物",
                value: {
                  type: "inline",
                  tokens: [
                    {
                      type: "link",
                      label: product.name,
                      reference: { id: "(O)" + product.itemId },
                    },
                  ],
                },
              },
            ],
            paragraphs: [
              product.conditionText,
              "候选通过条件后仍参与对应候选池抽取；候选判定概率不等于最终产出率，期间产量请使用动物饲养规划。",
            ],
            rows: {
              columns: ["成品品质", "售价（g/份）"],
              values: product.prices.map((price) => [
                qualityNames[price.quality],
                price.sale,
              ]),
            },
          });
        }
        if (detail.products.some((product) => product.kind === "deluxe")) {
          sections.push({
            id: "animal-deluxe",
            title: "豪华产物条件",
            facts: [
              {
                label: "豪华产物最低好感度",
                value: detail.deluxe.minFriendship ?? "待核实",
              },
              {
                label: "好感度与心情",
                value: "符合最低好感后，仍需通过照料判定",
              },
              {
                label: "平均每日运气",
                value:
                  detail.deluxe.luckMultiplier === null
                    ? "是否参与判定待核实"
                    : detail.deluxe.luckMultiplier !== 0
                      ? "参与豪华产物判定"
                      : "不参与豪华产物判定",
              },
            ],
          });
        }
        return {
          status: "ready",
          item: describe(reference).item,
          variants: [],
          selectedVariantId: null,
          sections,
        };
      }
      function routeDetail(reference, { conditions } = {}) {
        if (disposed) {
          throw new Error("Animal application is disposed");
        }
        const input = reference?.input;
        if (
          typeof reference?.id !== "string" ||
          !reference.id ||
          input?.kind !== "animal-product" ||
          typeof input.itemId !== "string" ||
          !input.itemId ||
          ![0, 1, 2, 4].includes(input.quality)
        ) {
          throw new TypeError(
            "Animal route detail requires its native input, quality and stable result ID",
          );
        }
        if (
          !visibleData.products.some((product) => product.id === input.itemId)
        ) {
          return null;
        }
        const s = entityConditions(conditions);
        return (
          presenter
            .products(
              model
                .productRows(input.quality, "all", s)
                .filter((row) => row.itemId === input.itemId),
            )
            .find((row) => row.id === reference.id) || null
        );
      }
      function itemFacet(reference, conditions) {
        if (disposed) {
          throw new Error("Animal application is disposed");
        }
        const id = reference.id;
        if (
          typeof id !== "string" ||
          !id.startsWith("(O)") ||
          id.length === 3
        ) {
          return { status: "unavailable" };
        }
        const itemId = id.slice(3);
        const sections = [];
        const acquisitions = [];
        const variants = new Map();
        const product = visibleData.products.find((row) => row.id === itemId);
        const outputs = [];
        for (const qualities of Object.values(visibleData.routes)) {
          for (const routes of Object.values(qualities)) {
            for (const route of routes) {
              if (route.output === itemId) {
                outputs.push({
                  quality: route.quality,
                  preserve:
                    route.preserve === null ? null : "(O)" + route.preserve,
                });
              }
            }
          }
        }
        if (!product && !outputs.length) {
          return { status: "unavailable" };
        }
        const object = visibleData.objects[itemId];
        if (!object) {
          throw new Error("Missing animal item entity " + itemId);
        }
        const addVariant = (quality, preserve) => {
          const variantId = JSON.stringify([
            "item-variant",
            id,
            quality,
            preserve,
          ]);
          const flavor =
            preserve === null ? null : visibleData.objects[preserve.slice(3)];
          if (preserve !== null && !flavor) {
            throw new Error("Missing animal product flavor " + preserve);
          }
          variants.set(variantId, {
            id: variantId,
            label: qualityNames[quality] + (flavor ? " · " + flavor.name : ""),
            flavorLabel: flavor ? flavor.name : "原味",
            quality,
            preserve,
          });
        };
        if (product) {
          for (const quality of [0, 1, 2, 4]) {
            addVariant(quality, null);
          }
        }
        for (const output of outputs) {
          addVariant(output.quality, output.preserve);
        }
        const candidates = [...variants.values()];
        const selected = candidates.find(
          (value) =>
            (reference.variantId === undefined ||
              value.id === reference.variantId) &&
            (reference.quality === undefined ||
              value.quality === reference.quality) &&
            (reference.preserve === undefined ||
              value.preserve === reference.preserve) &&
            (reference.variantId !== undefined ||
              reference.quality !== undefined ||
              reference.preserve !== undefined ||
              (value.quality === 0 && value.preserve === null)),
        );
        if (product && selected && selected.preserve === null) {
          const s = entityConditions(conditions);
          for (const animal of visibleData.animals.filter((animal) =>
            product.animalIds.includes(animal.id),
          )) {
            const obtain = animal.acquisition;
            if (
              !obtain ||
              typeof obtain.methodLabel !== "string" ||
              typeof obtain.buildingLabel !== "string" ||
              typeof obtain.requiredBuildingId !== "string"
            ) {
              throw new Error(
                "Missing structured animal acquisition " + animal.id,
              );
            }
            const detail = animalDetail(animal.id, { conditions });
            const rules = detail.products.filter(
              (entry) => entry.itemId === itemId,
            );
            acquisitions.push({
              id: JSON.stringify(["animal-source", animal.id, id]),
              kind: "animal",
              label: animal.name + "养殖",
              cost: "",
              quantity: "基础生产间隔 " + animal.DaysToProduce + " 天",
              condition: [
                "饲养建筑：" + obtain.buildingLabel,
                "动物获取：" + obtain.methodLabel,
                "成年需 " + animal.DaysToMature + " 天",
                detail.production.conditionText,
                rules.length
                  ? "对应产物规则：" +
                    rules.map((rule) => rule.conditionText).join("；或：")
                  : "对应产物的生产规则待核实",
              ]
                .filter(Boolean)
                .join("；"),
              reference: { kind: "animal", id: animal.id },
            });
          }
        }
        if (
          selected &&
          selected.preserve === null &&
          (product || (itemId === "428" && outputs.length))
        ) {
          const s = entityConditions(conditions);
          const qualities = product
            ? [0, 1, 2, 4]
            : [
                ...new Set(
                  candidates
                    .filter((value) => value.preserve === null)
                    .map((value) => value.quality),
                ),
              ].sort((a, b) => a - b);
          sections.push({
            id: "animal-product-prices",
            title: "各品质售价",
            priceItemIds: [id],
            paragraphs: ["售价应用当前全局职业与适用事件。"],
            rows: {
              columns: ["品质", "售价（g/份）"],
              values: qualities.map((quality) => [
                qualityNames[quality],
                model.sale(itemId, quality, s),
              ]),
            },
          });
        }
        if (
          selected &&
          !sections.some((section) => section.priceItemIds?.includes(id))
        ) {
          const prices = Processing.itemPrices(
            visibleData,
            entityConditions(conditions),
            {
              itemId,
              preserve:
                selected.preserve === null ? null : selected.preserve.slice(3),
            },
          );
          if (prices.length) {
            sections.push({
              id: "processing-product-price",
              title: "当前口味售价",
              priceItemIds: [id],
              facts: [{ label: "口味", value: selected.flavorLabel }],
              rows: {
                columns: ["品质", "售价（g/份）"],
                columnKinds: ["enum", "number"],
                values: prices.map((price) => [
                  qualityNames[price.quality],
                  {
                    type: "item-price",
                    itemId: id,
                    quality: price.quality,
                    preserve: selected.preserve,
                    amount: price.amount,
                  },
                ]),
              },
            });
          }
        }
        return {
          status: "ready",
          item: describe(reference).item,
          variants: candidates,
          selectedVariantId: selected?.id || null,
          sections,
          acquisitions,
        };
      }
      function entries() {
        if (disposed) {
          throw new Error("Animal application is disposed");
        }
        const references = visibleData.products.map((product) => ({
          kind: "item",
          id: "(O)" + product.id,
        }));
        for (const qualities of Object.values(visibleData.routes)) {
          for (const routes of Object.values(qualities)) {
            for (const route of routes) {
              references.push({ kind: "item", id: "(O)" + route.output });
            }
          }
        }
        references.push(
          ...visibleData.animals.map((animal) => ({
            kind: "animal",
            id: animal.id,
          })),
        );
        return Descriptor.enumerate(references, describe);
      }
      function processingCatalogue() {
        return Processing.catalogue(visibleData, {
          environmentKey: JSON.stringify([
            context.environment,
            context.contentPacks,
          ]),
        });
      }
      function processingStateCatalogue() {
        return Processing.catalogue(data, { environmentKey: null });
      }
      function processing({ preferences, conditions }) {
        if (disposed) {
          throw new Error("Animal application is disposed");
        }
        const current = State.normalize(data, preferences);
        const s = State.modelConditions(
          visibleData,
          current,
          context.conditions(conditions),
        );
        s.devices = State.deviceIds(visibleData);
        const numericKey = signature(
          s,
          priceFields.filter((id) => id !== "devices"),
        );
        let value = cache.get("atlas-values");
        if (!value || value.key !== numericKey) {
          value = { key: numericKey, rows: Processing.rows(visibleData, s) };
          cache.set("atlas-values", value);
        }
        const queryKey = JSON.stringify([numericKey, current.atlas]);
        let result = cache.get("atlas-result");
        if (!result || result.key !== queryKey) {
          result = {
            key: queryKey,
            value: Atlas.project(
              processingCatalogue(),
              value.rows,
              current.atlas,
            ),
          };
          cache.set("atlas-result", result);
        }
        return result.value;
      }
      function dispose() {
        if (disposed) {
          return false;
        }
        disposed = true;
        cache.clear();
        return true;
      }
      return Object.freeze({
        query,
        key,
        planning,
        lookup,
        animalDetail,
        describe,
        entries,
        entityFacet,
        routeDetail,
        itemFacet,
        processing,
        processingCatalogue,
        processingStateCatalogue,
        dispose,
      });
    }
    return Object.freeze({ create, order });
  },
);
