// 领域应用将规范化的事实与状态转换为已排序的作物记录，独立于 DOM 和 I/O。
(function (root, factory) {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const api = factory(
    node
      ? require("../../../core/domains/crops/planting-model.mjs")
      : root.CropPlantingModel,
    node
      ? require("../../../core/domains/crops/processing-costs.mjs")
      : root.CropProcessingCosts,
    node
      ? require("../../../core/domains/processing/route-costs.mjs")
      : root.ProcessingRouteCosts,
    node ? require("./planting-state.js") : root.CropPlantingState,
    node ? require("./columns.js") : root.CropColumns,
    node
      ? require("../../contracts/global-conditions.js")
      : root.GuideConditions,
    node
      ? require("../../contracts/effective-input.js")
      : root.GuideEffectiveInput,
    node ? require("../../ui/search-text.js") : root.GuideSearchText,
    node ? require("../items/descriptor.js") : root.GuideEntityDescriptor,
    node ? require("../items/model.js") : root.GuideItemDetailModel,
  );
  if (node) {
    module.exports = api;
  } else {
    root.CropApplication = api;
  }
})(
  typeof window === "undefined" ? globalThis : window,
  (
    Model,
    Costs,
    RouteCosts,
    State,
    Columns,
    Conditions,
    Input,
    Search,
    Descriptor,
    ItemDetails,
  ) => {
    "use strict";
    const seasons = ["spring", "summer", "fall", "winter"];
    const names = {
      spring: "春季",
      summer: "夏季",
      fall: "秋季",
      winter: "冬季",
    };
    const short = { spring: "春", summer: "夏", fall: "秋", winter: "冬" };
    const collator = new Intl.Collator("zh-CN", {
      numeric: true,
      sensitivity: "base",
    });
    const sourceText = (entry) =>
      [entry.summary, ...entry.inlineNotes].join(" ");
    function spans(allowed) {
      if (allowed.length === 4) {
        return { length: 4, sequences: [seasons], text: "四季均可存活" };
      }
      const sequences = [];
      for (let start = 0; start < 4; start++) {
        if (
          !allowed.includes(seasons[start]) ||
          allowed.includes(seasons[(start + 3) % 4])
        ) {
          continue;
        }
        const sequence = [];
        for (
          let offset = 0;
          offset < 4 && allowed.includes(seasons[(start + offset) % 4]);
          offset++
        ) {
          sequence.push(seasons[(start + offset) % 4]);
        }
        if (sequence.length > 1) {
          sequences.push(sequence);
        }
      }
      return {
        length: Math.max(0, ...sequences.map((sequence) => sequence.length)),
        sequences,
        text: sequences
          .map(
            (sequence) =>
              sequence
                .map(
                  (id, index) =>
                    (index && id === "spring" ? "次年" : "") + names[id],
                )
                .join(" → ") +
              "（连续" +
              sequence.length +
              "季）",
          )
          .join("；"),
      };
    }
    function sortRows(rows, definitions, sort) {
      if (!sort) {
        return [...rows].sort((a, b) => a.originalOrder - b.originalOrder);
      }
      const column = definitions.find((column) => column.id === sort.key);
      if (!column) {
        throw new Error("Unknown crop sort column");
      }
      const sign = sort.direction === "descending" ? -1 : 1;
      return [...rows].sort((a, b) => {
        const x = column.getValue(a);
        const y = column.getValue(b);
        if (x == null || y == null) {
          return x == null
            ? y == null
              ? a.originalOrder - b.originalOrder
              : 1
            : -1;
        }
        return (
          (column.kind === "number"
            ? x - y
            : collator.compare(String(x), String(y))) * sign ||
          a.originalOrder - b.originalOrder
        );
      });
    }
    function create({ input, embedded = true }) {
      Input.validate(input);
      const {
        context: environment,
        facts: {
          catalogue,
          methods: inputMethods,
          unlocks,
          acquisitions,
          views,
          transition,
        },
      } = input;
      if (!Array.isArray(catalogue?.plants)) {
        throw new Error("Explicit crop catalogue required");
      }
      Input.assertEnvironment(environment, catalogue.profile);
      if (
        !views ||
        Object.keys(views).sort().join("|") !==
          "aging|honey|memberships|plants" ||
        Object.values(views).some(
          (value) =>
            !value || typeof value !== "object" || Array.isArray(value),
        )
      ) {
        throw new Error("Explicit crop view facts required");
      }
      for (const [seed, facts] of Object.entries(views.plants)) {
        if (
          !catalogue.plants.some((plant) => plant.id === seed) ||
          typeof facts.nativeSeedId !== "string" ||
          !facts.nativeSeedId ||
          !["normal", "early-harvest"].includes(facts.harvestRuleId) ||
          (facts.harvestRuleId === "early-harvest" &&
            facts.nativeSeedId !== "Cornucopia_MungBeans") ||
          typeof facts.kindLabel !== "string" ||
          !facts.kindLabel.trim() ||
          typeof facts.itemId !== "string" ||
          !facts.itemId ||
          typeof facts.yield !== "number" ||
          !Number.isFinite(facts.yield) ||
          facts.yield < 0 ||
          !Array.isArray(facts.dates) ||
          facts.dates.some(
            (day) => !Number.isInteger(day) || day < 1 || day > 28,
          ) ||
          !facts.seedItem ||
          typeof facts.seedItem.id !== "string" ||
          facts.seedItem.id !== "(O)" + facts.nativeSeedId ||
          typeof facts.seedItem.name !== "string" ||
          !facts.seedItem.name.trim() ||
          typeof facts.seedItem.description !== "string" ||
          typeof facts.seedItem.contentPack !== "string"
        ) {
          throw new Error("Invalid crop view fact identity or units " + seed);
        }
      }
      for (const [seed, fact] of Object.entries(views.plants)) {
        const row = catalogue.plants.find((plant) => plant.id === seed);
        const meta = inputMethods.plantingMetadata[seed];
        if (
          row.nativeSeedId !== fact.nativeSeedId ||
          row.harvestRuleId !== fact.harvestRuleId ||
          meta?.nativeSeedId !== fact.nativeSeedId ||
          meta?.harvestRuleId !== fact.harvestRuleId
        ) {
          throw new Error("Conflicting crop native identity " + seed);
        }
      }
      for (const [seed, entry] of Object.entries(acquisitions)) {
        const policy = entry.cultivation;
        if (
          catalogue.plants.find((plant) => plant.id === seed)?.kindId !== "crop"
        ) {
          if (policy !== null) {
            throw new TypeError("Non-crop cultivation must be null");
          }
          continue;
        }
        if (
          !policy ||
          Object.keys(policy).sort().join("|") !==
            "earlyHarvest|isPaddy|locationPolicy|needsWatering|outdoorSeasonal|raised|yearRoundLocations" ||
          ![
            "unrestricted",
            "island-or-indoor",
            "no-garden-pots",
            "winter-outdoors",
            "indoor-except-greenhouse",
          ].includes(policy.locationPolicy) ||
          ["isPaddy", "needsWatering", "outdoorSeasonal", "raised"].some(
            (key) => typeof policy[key] !== "boolean",
          ) ||
          !Array.isArray(policy.yearRoundLocations) ||
          policy.yearRoundLocations.some(
            (id) => !["greenhouse", "gingerIsland"].includes(id),
          ) ||
          ![null, "selected", "available"].includes(policy.earlyHarvest)
        ) {
          throw new TypeError(
            "Complete current crop cultivation facts required",
          );
        }
      }
      if (!inputMethods.paddyGrowth || !inputMethods.paddyAgriculturistGrowth) {
        throw new TypeError("Current paddy growth scenarios required");
      }
      const fertilizerIds = inputMethods.fertilizers.map((value) => value.id);
      if (
        !fertilizerIds.length ||
        new Set(fertilizerIds).size !== fertilizerIds.length
      ) {
        throw new TypeError("Unique current growth fertilizers required");
      }
      for (const plant of catalogue.plants) {
        if (plant.kindId !== "crop") {
          continue;
        }
        const seed = plant.id;
        const tables = [
          "growth",
          "agriculturistGrowth",
          ...(acquisitions[seed].cultivation.isPaddy
            ? ["paddyGrowth", "paddyAgriculturistGrowth"]
            : []),
        ];
        for (const name of tables) {
          const table = inputMethods[name]?.[seed];
          if (
            !table ||
            Object.keys(table).length !== fertilizerIds.length ||
            fertilizerIds.some(
              (id) =>
                !Object.hasOwn(table, id) ||
                !table[id] ||
                !Number.isInteger(table[id].days) ||
                table[id].days < 1 ||
                !Number.isInteger(table[id].regrow) ||
                table[id].regrow !== inputMethods.plantingMetadata[seed].regrow,
            )
          ) {
            throw new TypeError(
              "Complete current crop growth scenarios required: " +
                seed +
                "/" +
                name,
            );
          }
        }
      }
      for (const [seed, fact] of Object.entries(views.honey)) {
        if (typeof fact.honeyName !== "string" || !fact.honeyName.trim()) {
          throw new Error("Missing honey display name " + seed);
        }
      }
      const plants = new Map(unlocks.map((plant) => [plant.seed, plant]));
      const queries = new Map(
        catalogue.plants.map((plant) => [plant.id, plant]),
      );
      const allowed = (seed) => {
        if (!queries.has(seed)) {
          throw new Error("Missing canonical planting " + seed);
        }
        return !embedded || plants.get(seed)?.unlock !== "disabled";
      };
      const visibleDeviceIds = new Set(
        inputMethods.selectionDevices.map((device) => device.id),
      );
      const comparisonDevices = catalogue.devices.filter((device) =>
        visibleDeviceIds.has(device.id),
      );
      let pricingKey;
      let growthKey;
      let deviceKey;
      let methods;
      let context;
      let disposed = false;
      const selectedMethod = Symbol();
      const methodCache = new Map();
      const growthCache = new Map();
      const stableCache = new Map();
      let stableKey;
      function detailConditions(conditions) {
        conditions = environment.conditions(conditions);
        const derived = Conditions.derive(conditions);
        return {
          farmingMode: derived.rancher ? "rancher" : derived.farmingMode,
          bearKnowledge: conditions.events.bearKnowledge,
          susan: conditions.events.susan,
          agriculturist: derived.agriculturist,
          coalPrice: derived.assumptions.coalPrice,
        };
      }
      function update(preferences, conditions) {
        context = detailConditions(conditions);
        const next = JSON.stringify([
          context.farmingMode,
          context.bearKnowledge,
          context.susan,
          context.coalPrice,
        ]);
        if (pricingKey !== next) {
          pricingKey = next;
          methods = Model.professionMethods(inputMethods, context);
          methodCache.clear();
        }
        const devices = JSON.stringify(preferences.devices);
        if (deviceKey !== devices) {
          deviceKey = devices;
          for (const values of methodCache.values()) {
            values.delete(selectedMethod);
            values.delete("best");
          }
        }
        return context;
      }
      function priced(seed, method, preferences) {
        let values = methodCache.get(seed);
        if (!values) {
          values = new Map();
          methodCache.set(seed, values);
        }
        if (!values.has(method)) {
          const selected =
            method === selectedMethod || method === "best"
              ? State.selectedDevices(preferences, visibleDeviceIds)
              : new Set([method]);
          values.set(
            method,
            Model.evaluateSelected(methods, seed, selected, {
              coalPrice: context.coalPrice,
            }),
          );
        }
        return values.get(method);
      }
      function growth(seed, preferences, stable = false, season = "all") {
        const key = stable
          ? JSON.stringify(context.agriculturist)
          : JSON.stringify([context.agriculturist, preferences.planning]);
        const cache = stable ? stableCache : growthCache;
        const identity = stable ? seed : JSON.stringify([seed, season]);
        if ((stable ? stableKey : growthKey) !== key) {
          cache.clear();
          if (stable) {
            stableKey = key;
          } else {
            growthKey = key;
          }
        }
        if (!cache.has(identity)) {
          const value = Model.growthCalendar(methods, seed, {
            agriculturist: context.agriculturist,
            ...(stable ? {} : { fertilizer: preferences.planning.fertilizer }),
          });
          cache.set(
            identity,
            stable
              ? value
              : Model.seasonalCalendar(value, plants.get(seed).seasons, {
                  season,
                  startDay: preferences.planning.startDay,
                  mode: preferences.planning.plantingMode,
                }),
          );
        }
        return cache.get(identity);
      }
      function conditionValue(values, current = context) {
        const key =
          (current.bearKnowledge ? "bear:" : "") + current.farmingMode;
        const value = values[key] || values[current.farmingMode];
        if (!value) {
          throw new Error("Missing crop condition facts " + key);
        }
        return current.susan && value.eventValues?.susan
          ? { ...value, ...value.eventValues.susan }
          : value;
      }
      function base(seed, originalOrder) {
        const plant = plants.get(seed);
        const facts = views.plants[seed];
        const meta = methods.plantingMetadata[seed];
        const acquisition = acquisitions[seed];
        if (!plant || !facts || !meta || !acquisition) {
          throw new Error("Missing complete crop facts " + seed);
        }
        const production =
          plant.kindId === "bush"
            ? "每月" + facts.dates.join(",") + "日"
            : meta.regrow > 0
              ? "每" + meta.regrow + "天"
              : "不复收";
        return {
          id: seed,
          plantingId: seed,
          itemId: facts.itemId,
          originalOrder,
          name: plant.label,
          kind: facts.kindLabel,
          kindId: plant.kindId,
          seasonIds: plant.seasons,
          unlockLabel: plant.unlockLabel,
          purchaseSummary: plant.purchaseSummary || "",
          growth: meta.growth,
          regrow: meta.regrow,
          production,
          yield: facts.yield,
          cost: meta.cost,
          "seed-cost": meta.seedCost,
          acquisition: sourceText(acquisition),
          acquisitionEntry: acquisition,
          display:
            plant.kindId === "bush"
              ? { production: Columns.productionDays(facts.dates) }
              : {},
          profitValues: {},
        };
      }
      function detail(
        reference,
        { conditions, preview = ItemDetails.preview() } = {},
      ) {
        preview = ItemDetails.preview(preview);
        conditions = {
          ...conditions,
          events: { ...conditions?.events, ...preview.events },
        };
        if (disposed) {
          throw new Error("Crop application disposed");
        }
        const nativeId = (value) =>
          typeof value === "string" &&
          value.length > 0 &&
          value.trim() === value;
        if (
          !reference ||
          typeof reference !== "object" ||
          Array.isArray(reference) ||
          !Object.hasOwn(reference, "kind") ||
          !Object.hasOwn(reference, "plantingId") ||
          Object.keys(reference).some(
            (key) => !["kind", "plantingId", "routeId"].includes(key),
          ) ||
          !["plant", "honey", "aging"].includes(reference.kind) ||
          !nativeId(reference.plantingId) ||
          (reference.kind === "aging"
            ? !nativeId(reference.routeId)
            : Object.hasOwn(reference, "routeId") && reference.routeId !== null)
        ) {
          throw new TypeError("Invalid crop detail reference");
        }
        const { kind, plantingId: seed } = reference;
        const routeId = kind === "aging" ? reference.routeId : null;
        const plant = plants.get(seed);
        const facts = views.plants[seed];
        if (
          !plant ||
          !facts ||
          (input.view.plantIds && !input.view.plantIds.has(seed))
        ) {
          return { status: "unavailable" };
        }
        const honeyFact = views.honey[seed];
        const agingFact = routeId === null ? null : views.aging[routeId];
        if (
          (kind === "honey" && !honeyFact) ||
          (kind === "aging" && (!agingFact || agingFact.plantingId !== seed))
        ) {
          return { status: "unavailable" };
        }
        const current = {
          ...detailConditions(conditions),
          ...(preview.agriculturist === null
            ? {}
            : { agriculturist: preview.agriculturist }),
        };
        const detailMethods = Model.professionMethods(inputMethods, current);
        const meta = detailMethods.plantingMetadata[seed];
        const plan = detailMethods.selectionPlans[seed];
        const acquisitionEntry = acquisitions[seed];
        if (!meta || !Array.isArray(plan) || !acquisitionEntry) {
          throw new Error("Missing complete crop detail facts " + seed);
        }
        const fertilizer = detailMethods.fertilizers.find(
          (value) => value.id === preview.growthFertilizerId,
        );
        if (!fertilizer) {
          throw new TypeError("Unsupported detail growth fertilizer");
        }
        const paddyWatered =
          acquisitionEntry.cultivation?.isPaddy === true &&
          preview.paddyWatered;
        const calendar = Model.growthCalendar(detailMethods, seed, {
          agriculturist: current.agriculturist,
          fertilizer: fertilizer.id,
          paddyWatered,
        });
        const maturity = calendar
          ? {
              fertilizerId: fertilizer.id,
              fertilizerName: fertilizer.name,
              agriculturist: current.agriculturist,
              paddyWatered,
              days: calendar.days,
              regrow: calendar.regrow,
            }
          : null;
        const honeyValue =
          kind === "honey" ? conditionValue(honeyFact.values, current) : null;
        const agingValue =
          kind === "aging" ? conditionValue(agingFact.values, current) : null;
        return {
          status: "ready",
          reference: { kind, plantingId: seed, routeId },
          plant: {
            id: seed,
            nativeSeedId: facts.nativeSeedId,
            harvestRuleId: facts.harvestRuleId,
            itemId: facts.itemId,
            name: plant.label,
            kindId: plant.kindId,
            kindLabel: facts.kindLabel,
            seasonIds: [...plant.seasons],
            baseGrowth: meta.growth,
            regrow: meta.regrow,
            dates: [...facts.dates],
            yield: facts.yield,
            seedCost: meta.seedCost,
            referenceCost: meta.cost,
          },
          outputs: plan.map((output) => ({
            itemId: output.item,
            name: output.name,
            amount: output.amount,
            price: output.raw,
          })),
          acquisitionEntry,
          maturity,
          honey: honeyValue
            ? {
                name: honeyFact.honeyName,
                flowerItemId: facts.itemId,
                sale: honeyValue.sale,
                daily: honeyValue.sale / 4,
                extra: honeyValue.extra,
                extraOutputs: honeyFact.extraOutputs,
              }
            : null,
          aging: agingValue
            ? {
                routeId,
                itemId: agingFact.itemId,
                name: agingFact.name,
                path: agingFact.path,
                input: agingFact.rawCount,
                days: agingFact.days,
                sale: agingValue.gross,
                net: RouteCosts.netAfterCoal(
                  agingFact,
                  agingValue.perRaw,
                  current.coalPrice,
                ),
                efficiency: agingValue.extraPerCaskDay,
              }
            : null,
          conditions: current,
        };
      }
      let itemDescriptions;
      function descriptionSources() {
        if (itemDescriptions) {
          return itemDescriptions;
        }
        const seeds = new Map();
        const harvests = new Map();
        const visible = (seed) =>
          !input.view.plantIds || input.view.plantIds.has(seed);
        function add(index, id, entry) {
          if (!index.has(id)) {
            index.set(id, []);
          }
          index.get(id).push(entry);
        }
        for (const entry of Object.entries(views.plants)) {
          if (visible(entry[0])) {
            add(seeds, entry[1].seedItem.id, entry);
          }
        }
        for (const entry of Object.entries(
          inputMethods.professions.none.selectionPlans,
        )) {
          if (visible(entry[0])) {
            for (const id of new Set(entry[1].map((output) => output.item))) {
              add(harvests, id, entry);
            }
          }
        }
        itemDescriptions = { seeds, harvests };
        return itemDescriptions;
      }
      function seedRecords(id) {
        return descriptionSources().seeds.get(id) || [];
      }
      function describe(reference) {
        if (disposed) {
          throw new Error("Crop application disposed");
        }
        if (!reference || typeof reference.id !== "string") {
          return Descriptor.unavailable();
        }
        if (reference.kind === "plant") {
          const record = Object.entries(views.plants).find(
            ([seed, fact]) =>
              fact.nativeSeedId === reference.id &&
              fact.harvestRuleId === "normal" &&
              (!input.view.plantIds || input.view.plantIds.has(seed)),
          );
          if (!record) {
            return Descriptor.unavailable();
          }
          const [seed, fact] = record;
          const plant = plants.get(seed);
          if (!plant) {
            return Descriptor.unavailable();
          }
          return Descriptor.make({
            owner: "planting",
            nativeReference: { kind: "plant", id: fact.nativeSeedId },
            item: {
              id: fact.nativeSeedId,
              name: plant.name || plant.label,
              description: "",
              contentPack: fact.seedItem.contentPack,
              sourceLabel: Input.sourceLabel(fact.seedItem.contentPack),
            },
            brief: fact.kindLabel + "；种苗：" + fact.seedItem.name + "。",
            detailReference: { id: fact.seedItem.id },
            roles: ["plant"],
            acquisition: {
              semantic: "appear",
              methodIds: ["planting"],
              coverage: "known",
              summary: "种植对应种苗后生长",
            },
            coreFacts: "domain",
            evidenceSelectors: ["crop-page-model.json#views/plants/" + seed],
          });
        }
        if (
          (reference.kind && reference.kind !== "item") ||
          !reference.id.startsWith("(O)")
        ) {
          return Descriptor.unavailable();
        }
        const id = reference.id;
        const itemId = id.slice(3);
        const contentPack = input.facts.content.items[itemId];
        if (typeof contentPack !== "string") {
          return Descriptor.unavailable();
        }
        const seeds = seedRecords(id);
        const harvests = descriptionSources().harvests.get(itemId) || [];
        const roles = [];
        const methods = new Set();
        const selectors = [];
        let item;
        let coverage = "not-assessed";
        if (seeds.length) {
          const first = seeds[0][1].seedItem;
          for (const [seed, fact] of seeds) {
            if (
              fact.seedItem.contentPack !== first.contentPack ||
              fact.seedItem.name !== first.name ||
              fact.seedItem.description !== first.description
            ) {
              throw new Error("Conflicting native crop seed metadata " + id);
            }
            const kind = queries.get(seed).kindId;
            const entry = acquisitions[seed];
            roles.push(
              kind === "fruit-tree"
                ? "fruit-sapling"
                : kind === "bush"
                  ? "bush-seed"
                  : "crop-seed",
            );
            selectors.push(
              "crop-page-model.json#views/plants/" + seed + "/seedItem",
              "crop-page-model.json#acquisitions/" + seed,
            );
            for (const method of entry.methodIds) {
              methods.add(method);
            }
            if (entry.coverage === "partial") {
              coverage = "partial";
            } else if (coverage !== "partial" && entry.coverage === "known") {
              coverage = "known";
            } else if (
              coverage === "not-assessed" &&
              entry.coverage === "unknown"
            ) {
              coverage = "unknown";
            }
          }
          item = {
            ...first,
            sourceLabel: Input.sourceLabel(first.contentPack),
          };
        }
        if (harvests.length) {
          if (!item) {
            const output = harvests[0][1].find(
              (output) => output.item === itemId,
            );
            item = {
              id,
              name: output.name,
              description: "",
              contentPack,
              sourceLabel: Input.sourceLabel(contentPack),
            };
          }
          roles.push("harvest");
          methods.add("planting");
          coverage = "known";
          for (const [seed] of harvests) {
            selectors.push(
              "crop-page-model.json#methods/professions/none/selectionPlans/" +
                seed,
            );
          }
        }
        if (
          itemId === "340" &&
          Object.keys(views.honey).some(
            (seed) => !input.view.plantIds || input.view.plantIds.has(seed),
          )
        ) {
          if (!item) {
            item = {
              id,
              name: "蜂蜜",
              description: "花蜜按花源区分；成熟花朵不被蜂房消耗。",
              contentPack,
              sourceLabel: Input.sourceLabel(contentPack),
            };
          }
          methods.add("machine");
          coverage = "known";
          selectors.push("crop-page-model.json#views/honey");
        }
        if (!item) {
          return Descriptor.unavailable();
        }
        const detailReference = Object.fromEntries(
          ["id", "variantId", "quality", "preserve"]
            .filter((key) => Object.hasOwn(reference, key))
            .map((key) => [key, reference[key]]),
        );
        return Descriptor.make({
          owner: "planting",
          nativeReference: { kind: "item", id },
          item,
          brief:
            item.description.replace(/\s+/g, " ").trim() ||
            (harvests.length
              ? "种植收获物：" + item.name + "。"
              : "种苗：" + item.name + "。"),
          detailReference,
          roles,
          acquisition: {
            semantic: "acquire",
            methodIds: [...methods],
            coverage,
            summary: Descriptor.methodSummary([...methods]),
          },
          coreFacts: "domain",
          evidenceSelectors: selectors,
        });
      }
      function itemFacet(
        reference,
        conditions,
        preview = ItemDetails.preview(),
      ) {
        preview = ItemDetails.preview(preview);
        if (disposed) {
          throw new Error("Crop application disposed");
        }
        const description = describe(reference);
        if (description.status !== "ready") {
          return { status: "unavailable" };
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
        const variants = new Map();
        const sources = [];
        const plantSections = new Set();
        const basePlans = inputMethods.professions.none.selectionPlans;
        const item = description.item;
        const contentPack = input.facts.content.items[itemId];
        if (typeof contentPack !== "string") {
          return { status: "unavailable" };
        }
        const growthDetails = (value) => ({
          fact: {
            label: "成熟（天）",
            value:
              value.maturity === null
                ? value.plant.baseGrowth
                : value.maturity.days,
          },
          controls:
            value.maturity === null
              ? []
              : [
                  {
                    id: "preview:growthFertilizerId",
                    kind: "choice",
                    previewKey: "growthFertilizerId",
                    label: "生长肥料",
                    value: preview.growthFertilizerId,
                    options: inputMethods.fertilizers.map((fertilizer) => ({
                      id: fertilizer.id,
                      label: fertilizer.name,
                    })),
                  },
                  {
                    id: "profession:5",
                    kind: "profession",
                    professionId: "5",
                    label: "农业学家",
                    checked: value.maturity.agriculturist,
                  },
                  ...(value.acquisitionEntry.cultivation?.isPaddy
                    ? [
                        {
                          id: "preview:paddyWatered",
                          kind: "mechanism",
                          previewKey: "paddyWatered",
                          label: "临水种植",
                          checked: value.maturity.paddyWatered,
                        },
                      ]
                    : []),
                ],
        });
        const cultivationFacts = (value) => {
          const policy = value.acquisitionEntry.cultivation;
          if (policy === null) {
            return [];
          }
          return [
            ...(policy.yearRoundLocations.length
              ? [
                  {
                    label: "全年种植环境",
                    value: policy.yearRoundLocations
                      .map(
                        (id) =>
                          ({ greenhouse: "温室", gingerIsland: "姜岛" })[id],
                      )
                      .join("、"),
                  },
                ]
              : []),
            ...(policy.isPaddy
              ? [
                  {
                    label: "浇水",
                    value: value.maturity.paddyWatered
                      ? "临水自动保持浇水"
                      : "需要浇水",
                  },
                ]
              : []),
          ];
        };
        const addPlant = (value, sectionId, title, outputId, showPrice) => {
          const plant = value.plant;
          if (plantSections.has(plant.id)) {
            return;
          }
          plantSections.add(plant.id);
          const source = value.acquisitionEntry;
          const seedItem = views.plants[plant.id].seedItem;
          const growth = growthDetails(value);
          const outputs =
            outputId === null
              ? value.outputs
              : value.outputs.filter((output) => output.itemId === outputId);
          sections.push({
            id: sectionId,
            title,
            acquisitionStatus: "known",
            ...(showPrice
              ? {
                  priceItemIds: [
                    ...new Set(outputs.map((output) => "(O)" + output.itemId)),
                  ],
                }
              : {}),
            controls: growth.controls,
            facts: [
              ...(seedItem.id === id
                ? []
                : [
                    {
                      label: "种苗",
                      value: {
                        type: "inline",
                        tokens: [
                          {
                            type: "link",
                            label: seedItem.name,
                            reference: {
                              id: seedItem.id,
                              quality: 0,
                              preserve: null,
                            },
                          },
                        ],
                      },
                    },
                  ]),
              { label: "植物类型", value: plant.kindLabel },
              {
                label: plant.kindId === "crop" ? "可种季节" : "产出季节",
                value: plant.seasonIds
                  .map((season) => names[season])
                  .join("、"),
              },
              growth.fact,
              ...cultivationFacts(value),
              {
                label: "复收间隔（天；非复收为不适用）",
                value: plant.regrow > 0 ? plant.regrow : "不适用",
              },
              { label: "种苗参考成本（g）", value: plant.referenceCost },
            ],
            paragraphs: [
              source.summary,
              ...new Set([
                ...source.notes,
                ...source.inlineNotes,
                ...source.plantingNotes,
              ]),
              ...(plant.dates.length
                ? ["产出日：" + Columns.productionDays(plant.dates)]
                : []),
            ],
            rows: {
              columns: [
                "当前收获物",
                "期望数量／次",
                ...(showPrice ? ["当前普通品质售价（g/份）"] : []),
              ],
              columnKinds: ["text", "number", ...(showPrice ? ["number"] : [])],
              values: outputs.map((output) => [
                outputId === null && output.itemId !== itemId
                  ? {
                      type: "inline",
                      tokens: [
                        {
                          type: "link",
                          label: output.name,
                          reference: {
                            id: "(O)" + output.itemId,
                            quality: 0,
                            preserve: null,
                          },
                        },
                      ],
                    }
                  : output.name,
                output.amount,
                ...(showPrice
                  ? [
                      {
                        type: "item-price",
                        itemId: "(O)" + output.itemId,
                        quality: 0,
                        preserve: null,
                        amount: output.price,
                      },
                    ]
                  : []),
              ]),
            },
          });
        };
        const seeds = seedRecords(id);
        if (seeds.length) {
          const canonical =
            seeds.find(([, fact]) => fact.harvestRuleId === "normal") ||
            seeds[0];
          const source = acquisitions[canonical[0]];
          const selfHarvest = new Set(
            seeds
              .filter(([seed]) =>
                basePlans[seed].some((output) => output.item === itemId),
              )
              .map(([seed]) => seed),
          );
          if (source.summary && !selfHarvest.has(canonical[0])) {
            sections.push({
              id: "crop-seed-acquisition",
              title: "种苗获取",
              ...(source.methodIds.length
                ? { acquisitionStatus: "known" }
                : {}),
              ...(source.methodIds.length === 1 &&
              source.methodIds[0] === "purchase"
                ? { acquisitionSummaryKind: "purchase" }
                : {}),
              paragraphs: [source.summary],
            });
          }
          for (const [seed] of seeds) {
            const value = detail(
              { kind: "plant", plantingId: seed },
              { conditions, preview },
            );
            if (value.status !== "ready") {
              continue;
            }
            if (selfHarvest.has(seed)) {
              addPlant(
                value,
                "crop-seed-plant:" + seed,
                "种植资料 · " + acquisitions[seed].name,
                null,
                true,
              );
              continue;
            }
            const plant = value.plant;
            const sectionId = "crop-seed-plant:" + seed;
            const growth = growthDetails(value);
            plantSections.add(seed);
            sections.push({
              id: sectionId,
              title: "种植资料 · " + acquisitions[seed].name,
              controls: growth.controls,
              paragraphs: [...new Set(value.acquisitionEntry.plantingNotes)],
              facts: [
                { label: "植物类型", value: plant.kindLabel },
                {
                  label: plant.kindId === "crop" ? "可种季节" : "产出季节",
                  value: plant.seasonIds
                    .map((season) => names[season])
                    .join("、"),
                },
                growth.fact,
                ...cultivationFacts(value),
                {
                  label: "复收间隔（天；非复收为不适用）",
                  value: plant.regrow > 0 ? plant.regrow : "不适用",
                },
                ...(plant.dates.length
                  ? [
                      {
                        label: "产出日",
                        value: Columns.productionDays(plant.dates),
                      },
                    ]
                  : []),
              ],
              rows: {
                columns: ["收获物", "期望数量／次"],
                values: value.outputs.map((output) => [
                  {
                    type: "inline",
                    tokens: [
                      {
                        type: "link",
                        label: output.name,
                        reference: {
                          id: "(O)" + output.itemId,
                          quality: 0,
                          preserve: null,
                        },
                      },
                    ],
                  },
                  output.amount,
                ]),
              },
            });
          }
        }
        for (const [seed, plan] of Object.entries(basePlans)) {
          if (!plan.some((output) => output.item === itemId)) {
            continue;
          }
          const value = detail(
            { kind: "plant", plantingId: seed },
            { conditions, preview },
          );
          if (value.status !== "ready") {
            continue;
          }
          if (reference.preserve === undefined || reference.preserve === null) {
            addPlant(
              value,
              "crop-plant:" + seed,
              "种植来源 · " + value.plant.name,
              itemId,
              true,
            );
          }
        }
        if (itemId === "340") {
          for (const seed of Object.keys(views.honey)) {
            if (input.view.plantIds && !input.view.plantIds.has(seed)) {
              continue;
            }
            const flowerId = views.plants[seed].itemId;
            const flower = basePlans[seed].find(
              (output) => output.item === flowerId,
            );
            if (!flower) {
              throw new Error("Missing explicit honey flower " + flowerId);
            }
            const preserve = "(O)" + flowerId;
            const label = "普通 · " + flower.name;
            const variantId = JSON.stringify(["item-variant", id, 0, preserve]);
            variants.set(variantId, {
              id: variantId,
              label,
              flavorLabel: flower.name,
              quality: 0,
              preserve,
            });
            sources.push({ seed, variantId });
          }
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
        for (const { seed, variantId } of sources) {
          if (selected?.id === variantId) {
            const value = detail(
              { kind: "honey", plantingId: seed },
              { conditions, preview },
            );
            if (value.status !== "ready") {
              continue;
            }
            sections.push({
              id: "crop-honey-sources:" + seed,
              title: "当前花蜜来源",
              acquisitionStatus: "known",
              priceItemIds: [id],
              paragraphs: [
                "每批约4天；山谷冬季和室内不产蜂蜜，姜岛可全年生产。",
              ],
              facts: [
                {
                  label: "花源",
                  value: value.outputs.find(
                    (output) => output.itemId === value.honey.flowerItemId,
                  ).name,
                },
                { label: "花蜜", value: value.honey.name },
                { label: "售价（g/批）", value: value.honey.sale },
              ],
            });
            addPlant(
              value,
              "crop-honey-plant:" + seed,
              "花源种植 · " + value.plant.name,
              value.honey.flowerItemId,
              false,
            );
          }
        }
        return {
          status: "ready",
          item,
          variants: candidates,
          selectedVariantId: selected?.id || null,
          sections,
        };
      }
      function records(role, season, preferences) {
        if (role === "transition") {
          const values =
            season === "all"
              ? [
                  ...new Map(
                    seasons
                      .flatMap((id) => transition[id] || [])
                      .map((plant) => [plant.seed, plant]),
                  ).values(),
                ]
              : transition[season] || [];
          return values
            .filter((plant) => allowed(plant.seed))
            .map((plant, originalOrder) => {
              const span =
                season === "all"
                  ? spans(plant.seasons)
                  : {
                      length: plant.consecutive,
                      sequences: [
                        Array.from(
                          { length: plant.consecutive },
                          (_, i) => seasons[(seasons.indexOf(season) + i) % 4],
                        ),
                      ],
                    };
              const spanText =
                season === "all"
                  ? span.text
                  : plant.seasons.length === 4
                    ? "四季均可存活"
                    : span.sequences[0].map((id) => names[id]).join(" → ") +
                      "（连续" +
                      plant.consecutive +
                      "季）";
              const care =
                (plant.watering ? "需浇水" : "无需浇水") +
                (plant.raised ? "；支架作物" : "");
              return {
                id: plant.seed,
                plantingId: plant.seed,
                itemId: views.plants[plant.seed].itemId,
                originalOrder,
                name: plant.label,
                unlockLabel: plant.unlockLabel,
                purchaseSummary: plant.purchaseSummary,
                seasonIds: plant.seasons,
                seasons: plant.seasons.length,
                span: span.length,
                seasonSpans: span.sequences,
                growth: plant.growth,
                growthText:
                  plant.growth +
                  "/" +
                  (plant.regrow > 0 ? plant.regrow : "单收"),
                cost: plant.cost,
                care,
                acquisition: sourceText(plant.acquisition),
                acquisitionEntry: plant.acquisition,
                display: {
                  seasons: plant.seasons.map((id) => names[id]).join("、"),
                  span: spanText,
                },
                profitValues: {},
              };
            });
        }
        const member = views.memberships[role];
        if (!member) {
          throw new Error("Missing crop view membership " + role);
        }
        const ids = Array.isArray(member) ? member : member[season];
        if (!Array.isArray(ids)) {
          throw new Error("Missing crop season membership " + season);
        }
        if (role === "aging") {
          return ids.map((id, originalOrder) => {
            const fact = views.aging[id];
            if (!fact) {
              throw new Error("Missing aging identity " + id);
            }
            const value = conditionValue(fact.values);
            return {
              id,
              routeId: id,
              plantingId: fact.plantingId,
              itemId: fact.itemId,
              originalOrder,
              name: fact.name,
              route: fact.path,
              input: fact.rawCount,
              days: fact.days,
              sale: value.gross,
              net: RouteCosts.netAfterCoal(
                fact,
                value.perRaw,
                context.coalPrice,
              ),
              efficiency: value.extraPerCaskDay,
              seasonIds: plants.get(fact.plantingId).seasons,
              display: {},
              profitValues: {},
            };
          });
        }
        const rows = ids
          .filter(allowed)
          .map((seed, index) => base(seed, index));
        for (const row of rows) {
          const seed = row.plantingId;
          if (role === "seasonal" || role === "comparison") {
            const calendar = growth(seed, preferences, false, season);
            const evaluate = (id) =>
              Model.seasonalResult(priced(seed, id, preferences), calendar);
            row.growth = calendar?.days ?? null;
            row.growthText = calendar
              ? calendar.days +
                "/" +
                (calendar.regrow > 0 ? calendar.regrow : "单收")
              : "—";
            row.harvests = calendar?.harvests ?? null;
            row.seasonPlan = calendar;
            if (role === "seasonal") {
              const value = evaluate(selectedMethod);
              const raw = evaluate("raw");
              Object.assign(row, {
                net: value?.net ?? null,
                daily: value?.daily ?? null,
                raw: raw?.net ?? null,
                method: value
                  ? calendar?.harvests === 0
                    ? "本期无收获"
                    : value.path
                  : "所选设备无适用方式",
                time:
                  value && calendar?.harvests === 0
                    ? "本期无收获，无需加工"
                    : value?.time || "—",
                selections: value?.selections || [],
                applicability: !value
                  ? "method-unavailable"
                  : value.net === null
                    ? "unknown-cost"
                    : calendar?.harvests === 0
                      ? "no-harvest"
                      : "applicable",
              });
              row.profitValues.net = value;
            } else {
              const ids = [
                "raw",
                ...comparisonDevices
                  .filter(
                    (device) =>
                      device.id !== "raw" && preferences.devices[device.id],
                  )
                  .map((device) => device.id),
                "best",
              ];
              row.profitValues = Object.fromEntries(
                ids.map((id) => [id, evaluate(id)]),
              );
              row.valuesByMethod = Object.fromEntries(
                ids.map((id) => [id, row.profitValues[id]?.net ?? null]),
              );
            }
          } else if (role === "woody" || role === "year-round") {
            const value = priced(seed, selectedMethod, preferences);
            const summary = value
              ? Costs.summary(value, methods.plantingMetadata[seed])
              : null;
            Object.assign(row, {
              method: summary?.bestPath ?? "所选设备无适用方式",
              gross: summary?.seasonGross ?? null,
              daily: summary?.seasonDaily ?? null,
              selections: value?.selections || [],
              applicability: value ? "applicable" : "method-unavailable",
            });
            if (role === "woody") {
              row.production =
                row.kindId === "fruit-tree" ? "每天" : row.production;
            } else {
              const stable = Model.stableGrowthResult(
                growth(seed, preferences, true),
                value,
              );
              row.growth = stable?.days ?? row.growth;
              row.growthText = stable
                ? stable.days +
                  "/" +
                  (stable.regrow > 0 ? stable.regrow : "单收")
                : "—";
              row.daily = stable?.stableNet ?? null;
              if (value && row.daily === null) {
                row.applicability = "unknown-cost";
              }
            }
          } else if (role === "honey") {
            row.growth = growth(seed, preferences, true)?.days ?? row.growth;
            const fact = views.honey[seed];
            if (!fact) {
              throw new Error("Missing honey facts " + seed);
            }
            const value = conditionValue(fact.values);
            Object.assign(row, {
              "honey-name": fact.honeyName,
              "base-price": fact.base,
              sale: value.sale,
              daily: value.sale / 4,
              extra: value.extra,
              extraOutputs: fact.extraOutputs,
              seasons: row.seasonIds.map((id) => short[id]).join(""),
            });
          }
        }
        return rows;
      }
      function query({ role, season = "all", preferences: input, conditions }) {
        if (!Columns.roles.includes(role)) {
          throw new Error("Unknown crop application role " + role);
        }
        const preferences = State.normalize(catalogue, input);
        update(preferences, conditions);
        const definitions = Columns.definitions(role, {
          devices:
            role === "comparison"
              ? comparisonDevices.filter(
                  (device) => preferences.devices[device.id],
                )
              : comparisonDevices,
        });
        const group =
          role === "transition"
            ? preferences.transition
            : preferences.groups[
                role === "seasonal"
                  ? "crops"
                  : role === "comparison"
                    ? "machines"
                    : role
              ];
        const text = group.search.trim().toLowerCase();
        const objectSeason = preferences.objectSeasons[role];
        const all = records(role, season, preferences);
        const filtered = all.filter(
          (row) =>
            State.matchesPlant(queries.get(row.plantingId), group) &&
            (objectSeason === undefined ||
              Model.matchesObjectSeason(row.seasonIds, objectSeason)) &&
            (!text ||
              [
                row.unlockLabel,
                row.purchaseSummary,
                ...definitions.map(
                  (column) =>
                    row.display[column.id] ??
                    column.format(column.getValue(row), row),
                ),
              ]
                .join(" ")
                .toLowerCase()
                .includes(text)),
        );
        const sort =
          role === "comparison" &&
          !definitions.some((column) => column.id === group.sort?.key)
            ? Columns.defaultSort(role)
            : group.sort;
        const sorted = sortRows(filtered, definitions, sort);
        const visible = new Set(
          preferences.visibleColumns[role].filter(
            (id) =>
              role !== "comparison" ||
              !comparisonDevices.some(
                (device) => device.id === id && id !== "raw",
              ) ||
              preferences.devices[id],
          ),
        );
        const rows = !text
          ? sorted
          : sorted.map((row) => {
              const shown = definitions
                .filter((column) => visible.has(column.id))
                .map(
                  (column) =>
                    row.display[column.id] ??
                    column.format(column.getValue(row), row),
                );
              if (role !== "aging") {
                shown.push(row.unlockLabel);
              }
              const candidates = [
                row.unlockLabel,
                row.purchaseSummary,
                ...definitions.map(
                  (column) =>
                    row.display[column.id] ??
                    column.format(column.getValue(row), row),
                ),
              ];
              const searchMatchText = Search.matchContext(
                [...candidates, candidates.join(" ")],
                text,
                shown,
              );
              return searchMatchText ? { ...row, searchMatchText } : row;
            });
        const selectedDeviceIds =
          role === "comparison"
            ? comparisonDevices
                .filter((device) => preferences.devices[device.id])
                .map((device) => device.id)
            : [];
        const usedDeviceIds = selectedDeviceIds.filter(
          (id) =>
            id !== "raw" && rows.some((row) => row.profitValues[id] != null),
        );
        return {
          role,
          season,
          rows,
          definitions,
          selectedDeviceIds,
          usedDeviceIds,
          sort,
          empty: rows.length === 0,
          status: rows.length ? "" : "no-results",
        };
      }
      function entries() {
        if (disposed) {
          throw new Error("Crop application disposed");
        }
        const references = [];
        for (const plant of catalogue.plants) {
          references.push({
            kind: "item",
            id: views.plants[plant.id].seedItem.id,
          });
          for (const itemId of Object.keys(plant.produceTypesByItem)) {
            references.push({ kind: "item", id: "(O)" + itemId });
          }
        }
        references.push({ kind: "item", id: "(O)340" });
        return Descriptor.enumerate(references, describe);
      }
      return Object.freeze({
        entries,
        query,
        detail,
        describe,
        itemFacet,
        dispose() {
          if (disposed) {
            return;
          }
          disposed = true;
          methodCache.clear();
          growthCache.clear();
          stableCache.clear();
          methods = context = null;
          pricingKey = growthKey = deviceKey = stableKey = undefined;
        },
      });
    }
    return Object.freeze({ create, spans, sortRows });
  },
);
