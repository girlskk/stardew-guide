(function (root, factory) {
  "use strict";
  const conditions =
    typeof module === "object" && module.exports
      ? require("../../contracts/global-conditions.js")
      : root.GuideConditions;
  const columns =
    typeof module === "object" && module.exports
      ? require("../../ui/semantic-columns.js")
      : root.GuideSemanticColumns;
  const content =
    typeof module === "object" && module.exports
      ? require("./content-model.js")
      : root.GuideAnimalContentModel;
  const atlas =
    typeof module === "object" && module.exports
      ? require("../../ui/processing-atlas-state.js")
      : root.GuideProcessingAtlasState;
  const processing =
    typeof module === "object" && module.exports
      ? require("./processing-model.js")
      : root.AnimalProcessingModel;
  const api = factory(conditions, columns, content, atlas, processing);
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.AnimalState = api;
  }
})(
  typeof window === "undefined" ? globalThis : window,
  (C, Columns, Content, Atlas, Processing) => {
    "use strict";
    const schemaVersion = 10;
    const record = (value) =>
      value !== null && typeof value === "object" && !Array.isArray(value);
    const filterDefaults = Object.freeze({
      house: "all",
      animalSearch: "",
      productQuality: "0",
      productSearch: "",
      slimeSearch: "",
    });
    const filterFields = Object.freeze({
      farming: ["house", "animalSearch", "farmingSources"],
      products: ["house", "productQuality", "productSearch", "productsSources"],
      slime: ["slimeSearch", "slimeSources"],
    });
    const planningFields = Object.freeze({
      farming: [
        "days",
        "friendship",
        "hayDays",
        "quality",
        "pigForageDaysPerSeason",
        "truffles",
        "foragingLevel",
      ],
      products: [],
      slime: ["slimes", "water", "slimeDays"],
    });
    const planningControlIds = Object.freeze([
      ...new Set(Object.values(planningFields).flat()),
    ]);
    const formatEquipment = (value) =>
      value > 0 && value < 0.1 ? "<0.1" : Columns.formatNumber(value);
    const text = (value) => (value == null ? "—" : String(value));
    const columnRows = {
      farming: [
        ["name", "动物", "text", null, 190],
        ["mature", "成熟天", "number", "day", 90],
        ["interval", "产出间隔/天", "number", "day/output", 115],
        ["products", "产物及概率", "text", null, 300],
        ["units", "周期产量/个", "number", "item/animal/period", 130],
        ["raw", "直卖净收益 g", "number", "g/animal/period", 145],
        ["net", "择优净收益 g", "number", "g/animal/period", 150],
        ["daily", "日均净收益 g/只", "number", "g/animal/day", 160],
        ["work", "加工总设备天", "number", "device-day/animal/period", 140],
        ["feed", "饲料成本 g", "number", "g/animal/period", 120],
        ["paths", "采用方式", "text", null, 300],
        ["equipment", "择优设备", "text", null, 270],
        ["buy", "购入价格 g", "number", "g/animal", 130],
        ["obtain", "获取条件", "text", null, 320],
      ],
      products: [
        ["name", "投入", "text", null, 280],
        ["animals", "来源动物", "text", null, 180],
        ["equipment", "设备组合", "text", null, 270],
        ["path", "产物路线", "text", null, 260],
        ["raw", "直卖收益 g/个", "number", "g/item", 130],
        ["gross", "加工后收益 g/原料", "number", "g/input", 160],
        ["gain", "加工增值 g/原料", "number", "g/input", 160],
        ["preferred", "推荐依据", "text", null, 100],
        ["batch", "各步单次耗时/天", "number", "game-minute/route-batch", 190],
        ["work", "总设备天/原料", "number", "device-day/input", 150],
        ["input", "各步投入→产量", "text", null, 160],
      ],
      slime: [
        ["name", "产物", "text", null, 190],
        ["probability", "概率", "number", "probability", 130],
        ["price", "售价 g", "number", "g/egg", 145],
        ["gain", "相对直接卖100史莱姆的增值 g", "number", "g/100-slime", 230],
      ],
    };
    const columnDefaults = {
      farming: {
        order: [
          "name",
          "mature",
          "interval",
          "products",
          "units",
          "raw",
          "net",
          "daily",
          "work",
          "feed",
          "paths",
          "equipment",
          "buy",
          "obtain",
        ],
        hidden: [],
      },
      products: {
        order: [
          "name",
          "animals",
          "equipment",
          "path",
          "raw",
          "gross",
          "gain",
          "batch",
          "work",
          "input",
          "preferred",
        ],
        hidden: ["work", "input", "preferred"],
      },
      slime: { order: ["name", "probability", "price", "gain"], hidden: [] },
    };
    const displayFields = new Set([
      "name",
      "products",
      "paths",
      "obtain",
      "animals",
      "equipment",
      "path",
      "input",
    ]);
    const tableColumns = Object.freeze(
      Object.fromEntries(
        Object.entries(columnRows).map(([kind, rows]) => [
          kind,
          Object.freeze(
            Columns.applyDefaults(
              rows.map(([id, label, type, unit, width], defaultOrder) => ({
                id,
                label,
                kind: type,
                unit,
                width,
                defaultOrder,
                fixed: id === "name",
                getValue: (row) =>
                  id === "batch"
                    ? row.batchMinutes
                    : displayFields.has(id)
                      ? row.display[id]
                      : row[id],
                format: (value, row) =>
                  id === "batch" || id === "preferred"
                    ? row.display[id]
                    : id === "work"
                      ? formatEquipment(value)
                      : id === "probability"
                        ? Columns.formatNumber(value * 100) + "%"
                        : type === "number"
                          ? Columns.formatNumber(value, unit)
                          : text(value),
              })),
              columnDefaults[kind],
            ).map((column) => Object.freeze(column)),
          ),
        ]),
      ),
    );
    const sortKeys = Object.freeze(
      Object.fromEntries(
        Object.entries(tableColumns).map(([kind, columns]) => [
          kind,
          columns.map((column) => column.id),
        ]),
      ),
    );
    const oneOf = (value, options, fallback) =>
      options.includes(value) ? value : fallback;
    function number(value, fallback, min, max, integer = true) {
      const parsed =
        typeof value === "number"
          ? value
          : typeof value === "string" && value.trim() !== ""
            ? Number(value)
            : NaN;
      const n = Number.isFinite(parsed)
        ? Math.max(min, Math.min(max, parsed))
        : fallback;
      return integer ? Math.floor(n) : n;
    }
    const deviceIds = (data) => [
      ...new Set(
        Object.values(data.routes || {}).flatMap((qualities) =>
          Object.values(qualities).flatMap((routes) =>
            routes.flatMap((route) => route.machines),
          ),
        ),
      ),
    ];
    function normalizeVisible(definitions, value) {
      const selected =
        Array.isArray(value) &&
        value.every((id) => typeof id === "string") &&
        new Set(value).size === value.length
          ? new Set(value)
          : null;
      return selected === null
        ? Columns.defaultVisible(definitions)
        : definitions
            .filter((column) => column.fixed || selected.has(column.id))
            .map((column) => column.id);
    }
    function normalize(data, value) {
      const input =
        record(value) && value.schemaVersion === schemaVersion ? value : {};
      const p = record(input.planning) ? input.planning : {};
      const f = record(input.filters) ? input.filters : {};
      const days = number(p.days, 28, 1, 112);
      const planning = {
        days,
        friendship: number(p.friendship, 1000, 0, 1000),
        hayDays: number(p.hayDays, Math.min(28, days), 0, days),
        pigForageDaysPerSeason: number(
          p.pigForageDaysPerSeason,
          data.pigPlanning.defaultForageDaysPerSeason,
          0,
          data.pigPlanning.seasonDays,
          false,
        ),
        truffles: number(
          p.truffles,
          data.pigPlanning.defaultTrufflesPerForageDay,
          0,
          1e9,
          false,
        ),
        foragingLevel: number(p.foragingLevel, 10, 0, 30),
        slimes: number(p.slimes, 20, 0, 20),
        water: number(p.water, 4, 0, 4),
        slimeDays: number(p.slimeDays, 28, 1, 112),
        quality: oneOf(p.quality, ["expected", "0", "1", "2", "4"], "expected"),
      };
      const filters = {
        house: oneOf(f.house, ["all", "Coop", "Barn"], "all"),
        animalSearch: typeof f.animalSearch === "string" ? f.animalSearch : "",
        productQuality: oneOf(f.productQuality, ["0", "1", "2", "4"], "0"),
        productSearch:
          typeof f.productSearch === "string" ? f.productSearch : "",
        slimeSearch: typeof f.slimeSearch === "string" ? f.slimeSearch : "",
      };
      for (const [kind, ids] of Object.entries(
        Content.sourceCatalogues(data),
      )) {
        filters[kind + "Sources"] = Array.isArray(f[kind + "Sources"])
          ? ids.filter((id) => f[kind + "Sources"].includes(id))
          : [...ids];
      }
      const catalogue = deviceIds(data);
      const choices = record(input.devices) ? input.devices : {};
      const devices = Object.fromEntries(
        catalogue.map((id) => [
          id,
          typeof choices[id] === "boolean" ? choices[id] : true,
        ]),
      );
      const sorts = {};
      const columns = {};
      const visibleColumns = {};
      for (const kind of Object.keys(sortKeys)) {
        const sort = input.sorts?.[kind];
        sorts[kind] =
          Array.isArray(sort) &&
          sortKeys[kind].includes(sort[0]) &&
          [1, -1].includes(sort[1])
            ? [sort[0], sort[1]]
            : kind === "farming"
              ? ["daily", -1]
              : kind === "products"
                ? ["gain", -1]
                : ["probability", -1];
        columns[kind] = Columns.normalizeOrder(
          tableColumns[kind],
          input.columns?.[kind],
        );
        visibleColumns[kind] = normalizeVisible(
          tableColumns[kind],
          input.visibleColumns?.[kind],
        );
      }
      return {
        schemaVersion,
        planning,
        filters,
        devices,
        sorts,
        columns,
        visibleColumns,
        atlas: Atlas.normalize(
          Processing.catalogue(data, { environmentKey: null }),
          input.atlas,
        ),
      };
    }
    const defaults = (data) => normalize(data, null);
    function patch(data, current, change = {}) {
      const previous = normalize(data, current);
      return normalize(data, {
        ...previous,
        atlas: change.atlas
          ? Atlas.patch(
              Processing.catalogue(data, { environmentKey: null }),
              previous.atlas,
              change.atlas,
            )
          : previous.atlas,
        planning: {
          ...previous.planning,
          ...(record(change.planning) ? change.planning : {}),
        },
        filters: {
          ...previous.filters,
          ...(record(change.filters) ? change.filters : {}),
        },
        sorts: {
          ...previous.sorts,
          ...(record(change.sorts) ? change.sorts : {}),
        },
        columns: {
          ...previous.columns,
          ...(record(change.columns) ? change.columns : {}),
        },
        visibleColumns: {
          ...previous.visibleColumns,
          ...(record(change.visibleColumns) ? change.visibleColumns : {}),
        },
        devices: {
          ...previous.devices,
          ...(record(change.devices) ? change.devices : {}),
        },
      });
    }
    function updateDevices(data, current, updates) {
      return patch(data, current, {
        devices: Object.fromEntries(updates || []),
      });
    }
    function resetFilters(data, current, kind) {
      const fields = filterFields[kind];
      if (!fields) {
        throw new TypeError("Unknown animal filter group");
      }
      const initial = defaults(data);
      return patch(data, current, {
        filters: Object.fromEntries(
          fields.map((id) => [id, initial.filters[id]]),
        ),
      });
    }
    function resetPlanning(data, current, kind) {
      const fields = planningFields[kind];
      if (!fields) {
        throw new TypeError("Unknown animal planning group");
      }
      const initial = defaults(data);
      return patch(data, current, {
        planning: Object.fromEntries(
          fields.map((id) => [id, initial.planning[id]]),
        ),
        ...(kind === "slime" ? {} : { devices: initial.devices }),
      });
    }

    function modelConditions(visibleData, preferences, globalConditions) {
      const snapshot = C.normalize(globalConditions);
      const derived = C.derive(snapshot);
      const visible = new Set(deviceIds(visibleData));
      return {
        ...preferences.planning,
        ...derived,
        devices: Object.keys(preferences.devices).filter(
          (id) => preferences.devices[id] && visible.has(id),
        ),
        coal: derived.assumptions.coalPrice,
        hayPrice: derived.assumptions.hayPrice,
        luck: derived.assumptions.dailyLuck,
        artifact: snapshot.events.artifactGuide,
        cracker: snapshot.events.goldenCracker,
        bearKnowledge: snapshot.events.bearKnowledge,
      };
    }
    return Object.freeze({
      schemaVersion,
      planningControlIds,
      filterDefaults,
      filterFields,
      planningFields,
      sortKeys,
      tableColumns,
      deviceIds,
      normalizeVisible,
      normalize,
      defaults,
      patch,
      updateDevices,
      resetFilters,
      resetPlanning,
      modelConditions,
    });
  },
);
