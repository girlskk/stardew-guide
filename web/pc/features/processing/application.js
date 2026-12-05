// Pure processing application: same registry and normalized state for every presentation.
(function (root, factory) {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const api = factory(
    node ? require("./model.js") : root.ProcessingModel,
    node ? require("./state.js") : root.ProcessingState,
    node
      ? require("../../../core/domains/crops/processing-costs.mjs")
      : root.CropProcessingCosts,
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
    root.ProcessingApplication = api;
  }
})(
  typeof window === "undefined" ? globalThis : window,
  (Model, State, Costs, Conditions, Input, Search, Descriptor, ItemDetails) => {
    "use strict";
    const collator = new Intl.Collator("zh-CN", {
      numeric: true,
      sensitivity: "base",
    });
    const names = { spring: "春", summer: "夏", fall: "秋", winter: "冬" };
    const recipeText = (timings) =>
      timings.length
        ? [
            timings[0].inputName,
            ...timings.map((step) => step.outputName),
          ].join(" → ")
        : "没有适用设备配方";
    function order(rows, getValue, direction, textTie = false) {
      return [...rows].sort((a, b) => {
        const x = getValue(a);
        const y = getValue(b);
        const tie = () =>
          textTie
            ? a.name.localeCompare(b.name, "zh-CN")
            : a.originalOrder - b.originalOrder;
        if (x == null || y == null) {
          return x == null ? (y == null ? tie() : 1) : -1;
        }
        return (
          (typeof x === "string"
            ? textTie
              ? x.localeCompare(y, "zh-CN")
              : collator.compare(x, String(y))
            : x - y) * direction || tie()
        );
      });
    }
    function create({ input }) {
      Input.validate(input);
      const {
        context: environment,
        facts: {
          catalogue,
          registry,
          index,
          acquisitions: plantAcquisition,
          deviceAcquisition,
          equipment,
        },
        view,
      } = input;
      if (!Array.isArray(catalogue?.equipmentSources)) {
        throw new TypeError("Explicit processing catalogue required");
      }
      Input.assertEnvironment(environment, catalogue.profile);
      const conditionCoverage = catalogue.conditionCoverage;
      if (
        !conditionCoverage ||
        Object.keys(conditionCoverage).sort().join("|") !==
          "status|unresolved" ||
        !Array.isArray(conditionCoverage.unresolved) ||
        conditionCoverage.status !==
          (conditionCoverage.unresolved.length ? "partial" : "complete")
      ) {
        throw new TypeError("Explicit processing condition coverage required");
      }
      const issueIds = new Set();
      for (const issue of conditionCoverage.unresolved) {
        if (
          !issue ||
          ["id", "machineId", "ruleId", "inputItemId", "query"].some(
            (key) => typeof issue[key] !== "string" || !issue[key],
          ) ||
          issueIds.has(issue.id) ||
          !["trigger", "output"].includes(issue.stage) ||
          issue.reasonId !== "unsupported-native-condition" ||
          !Array.isArray(issue.sourceRef) ||
          issue.sourceRef.length !== 2 ||
          issue.sourceRef[0] !== "machine" ||
          !Number.isInteger(issue.sourceRef[1]) ||
          issue.sourceRef[1] < 0
        ) {
          throw new TypeError("Explicit unresolved processing rule required");
        }
        issueIds.add(issue.id);
      }
      if (
        equipment?.profile !== catalogue.profile ||
        !Array.isArray(equipment?.devices)
      ) {
        throw new TypeError(
          "Processing requires its current equipment catalogue",
        );
      }
      const sourceNames = new Map(
        catalogue.equipmentSources.map((source) => [source.id, source.label]),
      );
      const domainNames = {
        crops: "作物",
        animals: "动物产物",
        fish: "鱼类与鱼塘产物",
        resources: "其他生产",
      };
      const materialText = (items) =>
        items.map((item) => item.label + " × " + item.count).join("、");
      const number = (value) =>
        new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 }).format(
          value,
        );
      const costText = (cost) =>
        cost?.amount == null
          ? "费用待补充"
          : number(cost.amount) +
            (cost.itemId
              ? " " + cost.itemLabel
              : { 0: "g", 2: "齐币", 4: "齐钻" }[cost.currencyId] ||
                "（货币类型待补充）");
      const craftingLabels = {
        recipe: "按制作配方制作",
        construction: "建筑建造",
        "not-craftable": "无普通制作配方",
      };
      const coverageLabels = {
        known: "获取方式已知",
        partial: "已知部分获取方式，仍有待核实条件",
        unknown: "获取方式待补充",
      };
      const equipmentRows = equipment.devices.map((device) => {
        if (!sourceNames.has(device.contentPack)) {
          throw new TypeError("Equipment requires a declared source identity");
        }
        if (
          !Object.hasOwn(craftingLabels, device.craftingStatus) ||
          !Object.hasOwn(coverageLabels, device.acquisition.coverage) ||
          !Array.isArray(device.acquisition.channels)
        ) {
          throw new TypeError(
            "Equipment requires current crafting and acquisition states",
          );
        }
        return {
          ...device,
          sourceLabel: sourceNames.get(device.contentPack),
          domainText: device.domains
            .map((domain) => domainNames[domain])
            .join("／"),
          craftingText: craftingLabels[device.craftingStatus],
          coverageText: coverageLabels[device.acquisition.coverage],
          offers: device.offers.map((offer) => ({
            ...offer,
            costText: costText(offer.cost),
          })),
          acquisition: {
            ...device.acquisition,
            channels: device.acquisition.channels.map((channel) => ({
              ...channel,
              costText: channel.cost ? costText(channel.cost) : null,
              movementText:
                channel.movable === true
                  ? "可移走后重新放置。"
                  : channel.movable === false
                    ? "此来源的设施不能移走。"
                    : null,
            })),
          },
          recipeText: device.construction
            ? "建筑建造"
            : device.recipes.length
              ? device.recipes
                  .map(
                    (recipe) =>
                      recipe.label + "（产出 " + recipe.output.count + "）",
                  )
                  .join("；")
              : craftingLabels[device.craftingStatus],
          materialsText: device.construction
            ? materialText(device.construction.materials)
            : device.recipes
                .map(
                  (recipe) =>
                    (device.recipes.length > 1 ? recipe.label + "：" : "") +
                    materialText(recipe.materials),
                )
                .join("；"),
        };
      });
      for (const row of equipmentRows) {
        const seen = new Map();
        for (const variant of row.recipeVariants) {
          const condition = variant.condition;
          if (
            !condition ||
            Object.keys(condition).sort().join("|") !==
              "balancedCrafting|contentPack|eventId|susanCrafting" ||
            ![null, "1000083"].includes(condition.eventId) ||
            condition.contentPack !== "SVE" ||
            typeof condition.susanCrafting !== "boolean" ||
            typeof condition.balancedCrafting !== "boolean" ||
            (condition.eventId === null && condition.susanCrafting) ||
            !row.recipes.some((recipe) => recipe.id === variant.recipeId)
          ) {
            throw new TypeError("Current equipment variant condition required");
          }
          if (!seen.has(variant.recipeId)) {
            seen.set(variant.recipeId, []);
          }
          seen.get(variant.recipeId).push(variant);
        }
        for (const [recipeId, variants] of seen) {
          const events = new Set(
            variants.map((variant) => variant.condition.eventId),
          );
          const states = new Set(
            variants.map((variant) =>
              JSON.stringify([
                variant.condition.susanCrafting,
                variant.condition.balancedCrafting,
              ]),
            ),
          );
          const expected = events.has("1000083")
            ? [
                [false, false],
                [false, true],
                [true, false],
                [true, true],
              ]
            : [
                [false, false],
                [false, true],
              ];
          if (
            events.size !== 1 ||
            states.size !== variants.length ||
            states.size !== expected.length ||
            expected.some((state) => !states.has(JSON.stringify(state)))
          ) {
            throw new TypeError(
              "Complete unique equipment recipe branches required",
            );
          }
          const base = variants.find(
            (variant) =>
              !variant.condition.susanCrafting &&
              !variant.condition.balancedCrafting,
          );
          const recipe = row.recipes.find((recipe) => recipe.id === recipeId);
          if (
            base.materials.length !== recipe.materials.length ||
            base.materials.some(
              (value, index) =>
                Object.keys(value).length !==
                  Object.keys(recipe.materials[index]).length ||
                Object.keys(value).some(
                  (key) => value[key] !== recipe.materials[index][key],
                ),
            )
          ) {
            throw new TypeError(
              "Equipment base preview must retain its native recipe",
            );
          }
        }
      }

      const plantSourceLabels = new Map(
        catalogue.sources.map((source) => [source.id, source.label]),
      );
      const plants = new Map(
        catalogue.plants.map((plant) => [plant.id, plant]),
      );
      const devices = new Map(
        catalogue.devices.map((device) => [device.id, device]),
      );
      const descriptors = new Map();
      const matrixDefinitions = State.matrixColumns(catalogue);
      const sections = new Map();
      let auxiliaryKey;
      let costs;
      let disposed = false;
      for (const row of equipmentRows) {
        const op = row.operation;
        if (
          !op ||
          Object.keys(op).sort().join("|") !== "consumables|facts|sourceRefs" ||
          !Array.isArray(op.facts) ||
          new Set(op.facts.map((fact) => fact.id)).size !== op.facts.length ||
          op.facts.some(
            (fact) =>
              Object.keys(fact).sort().join("|") !== "id|label|value" ||
              ["id", "label", "value"].some(
                (key) => typeof fact[key] !== "string" || !fact[key].trim(),
              ),
          ) ||
          !Array.isArray(op.consumables) ||
          op.consumables.some(
            (item) =>
              typeof item.itemId !== "string" ||
              !/^\((?:O|BC)\).+/.test(item.itemId) ||
              !Number.isInteger(item.count) ||
              item.count <= 0 ||
              typeof item.label !== "string" ||
              !item.label.trim(),
          ) ||
          !Array.isArray(op.sourceRefs) ||
          !op.sourceRefs.length ||
          op.sourceRefs.some((ref) => typeof ref !== "string" || !ref)
        ) {
          throw new TypeError(
            "Complete current native equipment operation required",
          );
        }
      }
      // Each section retains only its latest value at each explicit dependency
      // boundary. Layout and the other table's sort do not invalidate these facts.
      function memo(section, kind, key, calculate) {
        const previous = section.get(kind);
        if (previous?.key === key) {
          return previous.value;
        }
        const value = calculate();
        section.set(kind, { key, value });
        return value;
      }
      function sources(sectionId) {
        if (descriptors.has(sectionId)) {
          return descriptors.get(sectionId);
        }
        const entries = index[sectionId];
        if (!Array.isArray(entries)) {
          throw new Error("Missing processing route index " + sectionId);
        }
        const records = entries.map(([ref, cropName, title], originalOrder) => {
          const source = registry[ref];
          const plant = source && plants.get(source.plantingId);
          Model.conditionFacts(source);
          if (!source || typeof source.id !== "string" || !plant) {
            throw new Error("Missing processing route identity");
          }
          if (
            !Array.isArray(source.machineIds) ||
            !source.machineIds.every((id) => typeof id === "string") ||
            typeof source.selectionId !== "string"
          ) {
            throw new Error("Missing current processing selection identity");
          }
          if (!Array.isArray(source.products)) {
            throw new Error("Missing current processing products");
          }
          const sourceLabel = plantSourceLabels.get(plant.pack);
          if (typeof sourceLabel !== "string" || !sourceLabel.trim()) {
            throw new Error(
              "Missing processing native content source " + plant.pack,
            );
          }
          const seasonText =
            sectionId === "priority-all"
              ? "季节：" + source.seasons.map((id) => names[id]).join("／")
              : "";
          return {
            source,
            products: source.products,
            recipeText: [recipeText(source.timings), source.conditionLabel]
              .filter(Boolean)
              .join("；"),
            originalOrder,
            cropName,
            title,
            deviceLabel: devices.get(source.selectionId)?.label || "无需设备",
            deviceAcquisition:
              source.machineIds
                .map((id) => deviceAcquisition[id]?.summary || "待补充")
                .join(" → ") || "无需设备",
            sourceLabel,
            seasonText,
            searchDisplayText:
              cropName +
              " " +
              plant.label +
              " " +
              sourceLabel +
              " " +
              seasonText,
            searchText: (
              cropName +
              " " +
              plant.label +
              " " +
              sourceLabel +
              " " +
              seasonText +
              " " +
              source.conditionLabel
            ).toLowerCase(),
          };
        });
        descriptors.set(sectionId, records);
        return records;
      }
      function auxiliaryDefaults(context) {
        const key = JSON.stringify([
          context.profession,
          context.bearKnowledge,
          context.susan,
          context.coalPrice,
        ]);
        if (auxiliaryKey === key) {
          return costs;
        }
        auxiliaryKey = key;
        const records = sources("priority-all")
          .map((record) => record.source)
          .filter((record) => !record.none && Model.automatic(record));
        const variants = new Map();
        const add = (item, machine, source) => {
          const data = Model.valuesFor(
            source,
            context.bearKnowledge,
            context.susan,
          );
          const cost = Costs.auxiliaryCost(
            data,
            data.auxiliaryCosts[context.profession],
            context.coalPrice,
          );
          const key = cost.toPrecision(12);
          if (!variants.has(machine)) {
            variants.set(machine, new Map());
          }
          const group = variants.get(machine);
          if (!group.has(key)) {
            group.set(key, { cost, items: new Set(), materials: new Set() });
          }
          const value = group.get(key);
          value.items.add(item);
          value.materials.add(
            (data.auxiliaries || [])
              .map((item) => ({
                id: item.item,
                name: item.name,
                count: item.count,
              }))
              .map(
                (item) =>
                  item.name +
                  " × " +
                  item.count.toLocaleString("zh-CN", {
                    maximumFractionDigits: 1,
                  }),
              )
              .join("、") || "无",
          );
        };
        for (const data of records) {
          add(data.itemId, data.selectionId, data);
        }
        costs = new Map(
          [...variants].map(([machine, values]) => {
            const choices = [...values.values()].sort(
              (a, b) => b.items.size - a.items.size || b.cost - a.cost,
            );
            return [
              machine,
              {
                ...choices[0],
                hasCosts: choices.some((choice) => choice.cost > 0),
              },
            ];
          }),
        );
        return costs;
      }
      function query({ sectionId, preferences: input, conditions }) {
        conditions = environment.conditions(conditions);
        const preferences = State.normalize(catalogue, input);
        const filters = preferences.filters;
        const derived = Conditions.derive(conditions);
        const context = {
          profession: derived.rancher ? "rancher" : derived.farmingMode,
          bearKnowledge: conditions.events.bearKnowledge,
          susan: conditions.events.susan,
          coalPrice: derived.assumptions.coalPrice,
          rack: filters.rack,
        };
        const key = JSON.stringify(context);
        if (!Array.isArray(catalogue.sectionDevices?.[sectionId])) {
          throw new Error("Missing processing device membership " + sectionId);
        }
        let section = sections.get(sectionId);
        if (!section) {
          section = new Map();
          sections.set(sectionId, section);
        }
        const availableIds = catalogue.sectionDevices[sectionId].filter((id) =>
          devices
            .get(id)
            ?.machines.every((machine) => view.machineIds.has(machine)),
        );
        const selectedIds = availableIds.filter(
          (id) => preferences.devices[id],
        );
        const ids = new Set(selectedIds);
        const text = filters.search.trim().toLowerCase();
        const filterKey = JSON.stringify([
          filters.sources,
          filters.kinds,
          filters.produceTypes,
          text,
        ]);
        const modelKey = JSON.stringify([key, selectedIds, filters.criterion]);
        const matrixSort = { ...preferences.sorts.matrix };
        if (
          !["name", "raw", "best", "acquisition"].includes(matrixSort.key) &&
          !ids.has(matrixSort.key)
        ) {
          matrixSort.key = "best";
          matrixSort.direction = -1;
        }
        const matrixSortKey = JSON.stringify([modelKey, matrixSort]);
        const matrixFilterKey = JSON.stringify([matrixSortKey, filterKey]);
        const routeFilterKey = JSON.stringify([
          modelKey,
          filterKey,
          filters.bestOnly,
        ]);
        const routeSortKey = JSON.stringify([
          routeFilterKey,
          preferences.sorts.routes,
        ]);
        const resultKey = JSON.stringify([
          matrixFilterKey,
          routeSortKey,
          text ? preferences.visibleColumns : null,
        ]);
        return memo(section, "result", resultKey, () => {
          const records = memo(section, "numeric", key, () =>
            sources(sectionId).map((record) => ({
              ...record,
              ...Model.evaluate(record.source, context),
              rack: context.rack,
            })),
          );
          const selectedDevices = memo(
            section,
            "devices",
            JSON.stringify(selectedIds),
            () =>
              selectedIds.map((id) => {
                const device = devices.get(id);
                if (!device) {
                  throw new Error("Missing processing device identity " + id);
                }
                return device;
              }),
          );
          const score = (record) => Model.score(record, filters.criterion);
          const matches = memo(
            section,
            "plant-filter",
            JSON.stringify([
              filters.sources,
              filters.kinds,
              filters.produceTypes,
            ]),
            () => State.createPlantFilter(catalogue, filters),
          );
          const costs = auxiliaryDefaults(context);
          const groups = memo(section, "matrix-model", modelKey, () => {
            const groups = new Map();
            const bySale = filters.criterion === "sale";
            for (const record of records) {
              const data = record.data;
              let group = groups.get(data.cropKey);
              if (!group) {
                const acquisition = plantAcquisition[data.plantingId];
                group = {
                  id: data.cropKey,
                  key: data.cropKey,
                  plantingId: data.plantingId,
                  itemId: data.itemId,
                  acquisition,
                  sourceText: [
                    acquisition.summary,
                    ...acquisition.inlineNotes,
                  ].join(" "),
                  name: record.cropName,
                  searchDisplayText: record.searchDisplayText,
                  searchText: record.searchText,
                  seasons: data.seasons || [],
                  raw: record.raw,
                  routes: [],
                  byDevice: new Map(),
                  best: bySale ? record.raw : 0,
                };
                groups.set(group.id, group);
              }
              if (data.none || !ids.has(data.selectionId)) {
                continue;
              }
              const route = { ...record };
              group.routes.push(route);
              if (!group.byDevice.has(data.selectionId)) {
                group.byDevice.set(data.selectionId, []);
              }
              group.byDevice.get(data.selectionId).push(route);
              const value = score(route);
              if (
                Model.automatic(data) &&
                value != null &&
                (bySale || route.gain > 0)
              ) {
                group.best = Math.max(group.best, value);
              }
            }
            for (const group of groups.values()) {
              const recommendation = Math.max(
                -Infinity,
                ...group.routes
                  .filter(
                    (route) =>
                      Model.automatic(route.data) &&
                      route.gain > 0 &&
                      score(route) != null,
                  )
                  .map(score),
              );

              for (const [device, routes] of group.byDevice) {
                routes.sort(
                  (a, b) => (score(b) ?? -Infinity) - (score(a) ?? -Infinity),
                );
                for (const route of routes) {
                  route.recommended =
                    Model.automatic(route.data) &&
                    route.gain > 0 &&
                    score(route) != null &&
                    Math.abs(score(route) - recommendation) < 1e-8;
                  route.auxiliaryException =
                    route.auxiliaryCost !== null &&
                    costs.has(device) &&
                    Math.abs(route.auxiliaryCost - costs.get(device).cost) >
                      1e-8;
                }
              }
            }
            return [...groups.values()];
          });
          const sortedMatrix = memo(
            section,
            "matrix-sort",
            matrixSortKey,
            () => {
              const matrixColumn = matrixDefinitions.find(
                (column) => column.id === matrixSort.key,
              );
              const getMatrix = (group) =>
                matrixSort.key === "best"
                  ? filters.criterion === "efficiency" &&
                    !group.routes.some((route) => score(route) != null)
                    ? null
                    : group.best
                  : matrixColumn.getValue(group, {
                      criterion: filters.criterion,
                    });
              return order(groups, getMatrix, matrixSort.direction, true);
            },
          );
          const matrixRows = memo(
            section,
            "matrix-filter",
            matrixFilterKey,
            () =>
              sortedMatrix.filter(
                (group) =>
                  matches(group.plantingId, group.itemId) &&
                  group.searchText.includes(text),
              ),
          );
          const recommended = memo(section, "route-model", modelKey, () => {
            const best = new Map();
            for (const record of records) {
              const value = score(record);
              if (
                Model.automatic(record.data) &&
                ids.has(record.data.selectionId) &&
                !record.data.none &&
                record.gain > 0 &&
                value != null
              ) {
                const previous = best.get(record.data.cropKey);
                if (!previous || value > previous.score + 1e-8) {
                  best.set(record.data.cropKey, {
                    score: value,
                    ids: new Set([record.id]),
                  });
                } else if (Math.abs(value - previous.score) < 1e-8) {
                  previous.ids.add(record.id);
                }
              }
            }
            return records.map((record) => {
              const chosen = best.get(record.data.cropKey);
              return {
                ...record,
                eligible: ids.has(record.data.selectionId),
                recommended: chosen?.ids.has(record.id) === true,
                recommendationTied: (chosen?.ids.size || 0) > 1,
              };
            });
          });
          const routeRows = memo(section, "route-filter", routeFilterKey, () =>
            recommended.filter(
              (record) =>
                record.eligible &&
                matches(record.data.plantingId, record.data.itemId) &&
                record.searchText.includes(text) &&
                (!filters.bestOnly || record.recommended),
            ),
          );
          const orderedRoutes = memo(
            section,
            "route-sort",
            routeSortKey,
            () => {
              const routeColumn = State.routeColumns.find(
                (column) => column.id === preferences.sorts.routes.key,
              );
              return order(
                routeRows,
                (record) => routeColumn.getValue(record),
                preferences.sorts.routes.direction,
              );
            },
          );
          const currentItems = new Set(
            records.map((record) => record.data.itemId),
          );
          const currentMachines = new Set(
            selectedDevices.flatMap((device) => device.machines),
          );
          const unresolved = conditionCoverage.unresolved.filter(
            (issue) =>
              currentItems.has(issue.inputItemId) &&
              currentMachines.has(issue.machineId),
          );
          const conditionNote = unresolved.length
            ? "另有 " +
              unresolved.length +
              " 条加工规则的条件尚未核实，未计入收益推荐。"
            : "";
          const used = new Set();
          for (const group of matrixRows) {
            for (const [id, routes] of group.byDevice) {
              if (routes.length) {
                used.add(id);
              }
            }
          }
          const presentMatrix = !text
            ? matrixRows
            : matrixRows.map((row) => ({
                ...row,
                searchMatchText: Search.matchContext(
                  [row.searchDisplayText],
                  text,
                  [
                    row.name,
                    ...(preferences.visibleColumns.matrix.includes(
                      "acquisition",
                    )
                      ? [row.sourceText]
                      : []),
                  ],
                ),
              }));
          const presentRoutes = !text
            ? orderedRoutes
            : orderedRoutes.map((row) => ({
                ...row,
                searchMatchText: Search.matchContext(
                  [row.searchDisplayText],
                  text,
                  [
                    ...State.routeColumns
                      .filter((column) =>
                        preferences.visibleColumns.routes.includes(column.id),
                      )
                      .map((column) =>
                        column.format(column.getValue(row), row),
                      ),
                    row.seasonText,
                  ],
                ),
              }));
          return {
            records,
            conditionNote,
            routes: presentRoutes,
            matrixRows: presentMatrix,
            matrixDefinitions,
            routeDefinitions: State.routeColumns,
            availableDeviceIds: [...availableIds],
            usedDeviceIds: selectedIds.filter((id) => used.has(id)),
            selectedDevices,
            costs,
            matrixSort,
            routeSort: preferences.sorts.routes,
            criterion: filters.criterion,
            rack: filters.rack,
            emptyRoutes: orderedRoutes.length === 0,
            emptyMatrix: matrixRows.length === 0,
            renderKey: JSON.stringify([key, selectedIds, filters.criterion]),
          };
        });
      }
      function equipmentQuery(preferences) {
        const query = State.normalize(catalogue, preferences).equipment;
        const sources = new Set(query.sources);
        const search = query.search.trim().toLowerCase();
        const definition = State.equipmentColumns.find(
          (column) => column.id === query.sort.key,
        );
        const sourceText = (row) => [
          row.name,
          row.description,
          row.sourceLabel,
          row.domainText,
          row.recipeText,
          row.materialsText,
          row.acquisition.summary,
        ];
        const sorted = order(
          equipmentRows.filter(
            (row) =>
              sources.has(row.contentPack) &&
              sourceText(row).join(" ").toLowerCase().includes(search),
          ),
          definition.getValue,
          query.sort.direction,
          true,
        );
        if (!search) {
          return sorted;
        }
        return sorted.map((row) => {
          const shownMaterials = (items) =>
            materialText(
              Search.prioritize(items, search, (item) => item.label),
            );
          const shown = {
            ...row,
            materialsText: row.construction
              ? shownMaterials(row.construction.materials)
              : Search.prioritize(row.recipes, search, (recipe) =>
                  materialText(recipe.materials),
                )
                  .map(
                    (recipe) =>
                      (row.recipes.length > 1 ? recipe.label + "：" : "") +
                      shownMaterials(recipe.materials),
                  )
                  .join("；"),
          };
          return {
            ...shown,
            searchMatchText: Search.matchContext(
              [sourceText(row).join(" ")],
              search,
              State.equipmentColumns
                .filter((column) => query.visibleColumns.includes(column.id))
                .map((column) => column.format(column.getValue(shown), shown)),
            ),
          };
        });
      }

      function describe(reference) {
        if (disposed) {
          throw new Error("Processing application disposed");
        }
        let row;
        if (reference.kind === "processing-device") {
          row = equipmentRows.find((value) => value.id === reference.id);
        } else if (reference.kind === "building") {
          row = equipmentRows.find(
            (value) => value.kind === "building" && value.id === reference.id,
          );
        } else if (
          (!reference.kind || reference.kind === "item") &&
          reference.id?.startsWith("(BC)")
        ) {
          row = equipmentRows.find(
            (value) =>
              value.kind === "machine" && "(BC)" + value.id === reference.id,
          );
        }
        if (!row) {
          return Descriptor.unavailable();
        }
        const nativeReference = {
          kind: row.kind === "building" ? "building" : "item",
          id: row.kind === "building" ? row.id : "(BC)" + row.id,
        };
        const methodIds = [];
        if (row.recipes.length || row.recipeVariants.length) {
          methodIds.push("crafting");
        }
        if (row.construction) {
          methodIds.push("crafting");
        }
        if (row.offers.some((offer) => !offer.recipe)) {
          methodIds.push("purchase");
        }
        const channelMethods = {
          construction: "crafting",
          crafting: "crafting",
          "event-reward": "reward",
          interaction: "collection",
          "location-fixture": "event",
          purchase: "purchase",
          "quest-mail": "reward",
          replacement: "purchase",
        };
        for (const channel of row.acquisition.channels) {
          if (!Object.hasOwn(channelMethods, channel.kind)) {
            throw new TypeError("Unregistered equipment acquisition kind");
          }
          methodIds.push(channelMethods[channel.kind]);
        }
        return Descriptor.make({
          owner: "processing",
          nativeReference,
          item: {
            id: nativeReference.id,
            name: row.name,
            description: row.description,
            contentPack: row.contentPack,
            sourceLabel: row.sourceLabel,
          },
          brief:
            row.description.replace(/\s+/g, " ").trim() ||
            (row.kind === "building" ? "可建造的加工建筑：" : "生产设备：") +
              row.name +
              "。",
          detailReference: { kind: "processing-device", id: row.id },
          roles: [row.kind === "building" ? "building" : "production-machine"],
          acquisition: {
            semantic: "acquire",
            methodIds,
            coverage: row.acquisition.coverage,
            summary:
              row.acquisition.summary || Descriptor.methodSummary(methodIds),
          },
          coreFacts: "domain",
          evidenceSelectors: ["processing-equipment-data#devices/" + row.id],
        });
      }
      function equipmentPreview(id, preview) {
        if (disposed) {
          throw new Error("Processing application disposed");
        }
        const row = equipmentRows.find((value) => value.id === id);
        if (!row) {
          return null;
        }
        const current = ItemDetails.preview(preview);
        const variants = row.recipeVariants.filter((variant) =>
          environment.allows(variant.condition.contentPack),
        );
        const recipes = row.recipes.map((recipe) => {
          const choices = variants.filter(
            (variant) => variant.recipeId === recipe.id,
          );
          const controls = [];
          if (!choices.length) {
            return { ...recipe, activeVariantId: null, controls };
          }
          const eventApplies = choices[0].condition.eventId === "1000083";
          const selected = choices.filter(
            (variant) =>
              variant.condition.susanCrafting ===
                (eventApplies && current.susanCrafting) &&
              variant.condition.balancedCrafting ===
                current.sveBalancedCrafting,
          );
          if (selected.length !== 1) {
            throw new Error("Unique current equipment recipe branch required");
          }
          if (eventApplies) {
            controls.push({
              id: "preview:susanCrafting",
              kind: "mechanism",
              previewKey: "susanCrafting",
              label: "苏珊制作技巧",
              checked: current.susanCrafting,
            });
          }
          controls.push({
            id: "preview:sveBalancedCrafting",
            kind: "mechanism",
            previewKey: "sveBalancedCrafting",
            label: "SVE平衡工艺品",
            checked: current.sveBalancedCrafting,
          });
          return {
            ...recipe,
            materials: selected[0].materials,
            activeVariantId: selected[0].id,
            controls,
          };
        });
        const channels = row.acquisition.channels.filter((channel) => {
          const recipesShown =
            channel.kind === "crafting" &&
            row.recipes.length &&
            row.recipes.every((recipe) =>
              [
                "skill",
                "event",
                "house-upgrade",
                "special-order",
                "purchase",
                "mastery",
                "mail",
              ].includes(recipe.unlock.kind),
            ) &&
            channel.conditions.length === row.recipes.length &&
            channel.conditions.every((id) =>
              row.recipes.some((recipe) => recipe.id === id),
            );
          const constructionShown =
            channel.kind === "construction" &&
            row.construction &&
            channel.conditions.length === 0;
          return !(
            (row.acquisition.coverage === "known" &&
              (recipesShown || constructionShown)) ||
            (channel.shopId &&
              row.offers.some(
                (offer) =>
                  offer.shopId === channel.shopId &&
                  offer.id === channel.offerId,
              ))
          );
        });
        return {
          row,
          recipes,
          preview: current,
          acquisitionChannels: channels,
        };
      }
      function entityFacet(reference, conditions, preview) {
        if (reference.kind !== "processing-device") {
          return { status: "unavailable" };
        }
        const projection = equipmentPreview(reference.id, preview);
        const row = projection?.row;
        const description = describe(reference);
        if (!row || description.status !== "ready") {
          return { status: "unavailable" };
        }
        const linked = (label, id) => ({
          type: "link",
          label,
          reference: { id },
        });
        const inline = (tokens) => ({ type: "inline", tokens });
        const costCell = (cost, formatted) =>
          cost?.itemId
            ? inline([
                cost.amount === null ? "数量待补充" : number(cost.amount),
                " × ",
                linked(cost.itemLabel, cost.itemId),
              ])
            : formatted;
        const sections = [];
        const materials = (values) => ({
          columns: ["材料", "数量"],
          values: values.map((value) => [
            inline([linked(value.label, value.itemId)]),
            value.count,
          ]),
        });
        sections.push({
          id: "device-information",
          title: "设备资料",
          facts: [
            { label: "用途", value: row.domainText },
            { label: "制作方式", value: row.craftingText },
          ],
        });
        if (row.operation.facts.length || row.operation.consumables.length) {
          sections.push({
            id: "device-operation",
            title: "使用方法",
            facts: [
              ...row.operation.facts.map(({ label, value }) => ({
                label,
                value,
              })),
              ...(row.operation.consumables.length
                ? [
                    {
                      label: "每次额外消耗",
                      value: inline(
                        row.operation.consumables.flatMap((item, index) => [
                          ...(index ? ["；"] : []),
                          linked(item.label, item.itemId),
                          " × " + number(item.count),
                        ]),
                      ),
                    },
                  ]
                : []),
            ],
          });
        }
        if (row.construction) {
          sections.push({
            id: "device-building",
            title: "建筑建造",
            acquisitionStatus: "known",
            facts: [
              { label: "建造费用（g）", value: row.construction.priceG },
              { label: "建造天数", value: row.construction.days },
              { label: "建造者", value: row.construction.builderLabel },
            ],
            paragraphs: [row.construction.conditionLabel].filter(Boolean),
            rows: materials(row.construction.materials),
          });
        }
        for (const recipe of projection.recipes) {
          sections.push({
            id: "device-recipe:" + recipe.id,
            title: recipe.label,
            nativeRecipeId: recipe.id,
            acquisitionStatus: "known",
            facts: [
              { label: "每次产出", value: recipe.output.count },
              ...(recipe.unlock.kind === "purchase" &&
              row.offers.some((offer) => offer.recipe)
                ? []
                : [{ label: "学习方式", value: recipe.unlock.label }]),
            ],
            controls: recipe.controls,
            rows: materials(recipe.materials),
          });
        }

        for (const offer of row.offers) {
          sections.push({
            id: "device-offer:" + JSON.stringify([offer.shopId, offer.id]),
            title: offer.recipe ? "购买配方" : "购买设备成品",
            acquisitionStatus: "known",
            facts: [
              { label: "商店", value: offer.shopLabel },
              { label: "费用", value: costCell(offer.cost, offer.costText) },
            ],
            paragraphs: [offer.conditionLabel].filter(Boolean),
          });
        }
        if (row.acquisition.coverage !== "known") {
          sections.push({
            id: "device-acquisition",
            title: "获取与学习说明",
            acquisitionStatus:
              row.acquisition.coverage === "unknown" ? "unknown" : "known",
            facts: [{ label: "获取资料", value: row.coverageText }],
            paragraphs:
              row.acquisition.channels.length ||
              row.acquisition.coverage === "unknown"
                ? []
                : row.acquisition.detail.split("\n").filter(Boolean),
          });
        }
        for (const channel of projection.acquisitionChannels) {
          sections.push({
            id: "device-channel:" + channel.id,
            title: channel.label,
            acquisitionStatus: "known",
            paragraphs: [
              channel.conditionText,
              ...(channel.cost
                ? [costCell(channel.cost, channel.costText)]
                : []),
              channel.movementText,
            ].filter(Boolean),
          });
        }
        return {
          status: "ready",
          item: { ...description.item, id: reference.id },
          variants: [],
          selectedVariantId: null,
          sections,
        };
      }
      function entries() {
        if (disposed) {
          throw new Error("Processing application disposed");
        }
        return Descriptor.enumerate(
          equipmentRows.map((row) => ({
            kind: row.kind === "machine" ? "item" : "building",
            id:
              row.kind === "machine"
                ? "(BC)" + row.id
                : row.construction.buildingId,
          })),
          describe,
        );
      }
      return Object.freeze({
        entries,
        query,
        equipment: equipmentQuery,
        equipmentDetail: (id) =>
          equipmentRows.find((row) => row.id === id) || null,
        describe,
        equipmentPreview,
        entityFacet,
        dispose() {
          disposed = true;
          descriptors.clear();
          sections.clear();
          costs = null;
          auxiliaryKey = undefined;
        },
      });
    }
    return Object.freeze({ create, order });
  },
);
