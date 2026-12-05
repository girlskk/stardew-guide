(function (root, factory) {
  "use strict";
  const columns =
    typeof module === "object" && module.exports
      ? require("../../ui/semantic-columns.js")
      : root.GuideSemanticColumns;
  const api = factory(columns);
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.ProcessingState = api;
  }
})(typeof window === "undefined" ? globalThis : window, (Columns) => {
  "use strict";
  const schemaVersion = 8;
  const record = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const routeFields = [
    ["name", "原料", "text", null, true],
    ["products", "产物", "text"],
    ["source", "来源", "text"],
    ["device", "设备", "text"],
    ["gain", "加工增值", "number", "g/item"],
    ["sale", "加工后收益", "number", "g/item"],
    ["raw", "直卖收益", "number", "g/item"],
    ["efficiency", "每设备日增值", "number", "g/device-day"],
    ["device-acquisition", "设备获取", "text"],
    ["batch-input", "每批主原料", "number", "item/batch"],
    ["batch-output", "每批产量", "number", "item/batch"],
    ["duration", "各步加工时间（天）", "number", "game-minute"],
    ["recipe", "产物明细", "text"],
  ];
  const columnDefaults = {
    routes: {
      order: [
        "name",
        "products",
        "source",
        "device",
        "raw",
        "sale",
        "gain",
        "efficiency",
        "recipe",
        "batch-input",
        "batch-output",
        "duration",
        "device-acquisition",
      ],
      hidden: ["device-acquisition"],
    },
    matrix: {
      order: [
        "name",
        "raw",
        "12",
        "15",
        "Dehydrator",
        "Cornucopia_Juicer",
        "Cornucopia_Alembic",
        "Cornucopia_DryingRack",
        "Cornucopia_WaxBarrel",
        "Cornucopia_YogurtJar",
        "chain:Cornucopia_Alembic|Cornucopia_WaxBarrel",
        "16",
        "17",
        "19",
        "24",
        "Cornucopia_ButterChurn",
        "Cornucopia_CompactMill",
        "Cornucopia_DeluxeSmoker",
        "Cornucopia_Extruder",
        "Cornucopia_VinegarKeg",
        "DN.SnS_oldfashionedfermenter",
        "Mill",
        "chain:16|15",
        "chain:16|24",
        "chain:16|Cornucopia_DeluxeSmoker",
        "chain:Mill|12",
        "chain:Mill|Cornucopia_Extruder",
        "chain:Mill|Cornucopia_VinegarKeg",
        "chain:Cornucopia_CompactMill|Cornucopia_Alembic",
        "chain:Cornucopia_CompactMill|Cornucopia_Alembic|Cornucopia_WaxBarrel",
        "chain:Cornucopia_CompactMill|Cornucopia_WaxBarrel",
        "chain:12|Cornucopia_WaxBarrel",
        "chain:12|Cornucopia_YogurtJar",
        "chain:19|Cornucopia_ButterChurn",
        "chain:12|16",
        "chain:12|16|Cornucopia_DeluxeSmoker",
        "chain:12|16|Cornucopia_WaxBarrel",
        "chain:19|24",
        "acquisition",
      ],
      hidden: [
        "16",
        "17",
        "19",
        "24",
        "Cornucopia_ButterChurn",
        "Cornucopia_CompactMill",
        "Cornucopia_DeluxeSmoker",
        "Cornucopia_Extruder",
        "Cornucopia_VinegarKeg",
        "DN.SnS_oldfashionedfermenter",
        "Mill",
        "chain:16|15",
        "chain:16|24",
        "chain:16|Cornucopia_DeluxeSmoker",
        "chain:Mill|12",
        "chain:Mill|Cornucopia_Extruder",
        "chain:Mill|Cornucopia_VinegarKeg",
        "chain:Cornucopia_CompactMill|Cornucopia_Alembic",
        "chain:Cornucopia_CompactMill|Cornucopia_Alembic|Cornucopia_WaxBarrel",
        "chain:Cornucopia_CompactMill|Cornucopia_WaxBarrel",
        "chain:12|Cornucopia_WaxBarrel",
        "chain:12|Cornucopia_YogurtJar",
        "chain:19|Cornucopia_ButterChurn",
        "chain:12|16",
        "chain:12|16|Cornucopia_DeluxeSmoker",
        "chain:12|16|Cornucopia_WaxBarrel",
        "chain:19|24",
      ],
    },
  };
  const format = (value, unit = null) =>
    value == null
      ? "—"
      : typeof value === "number"
        ? Columns.formatNumber(value, unit)
        : String(value);
  const routeGetters = {
    name: (row) => row.cropName,
    device: (row) => row.deviceLabel,
    products: (row) => row.products.map((product) => product.label).join("、"),
    source: (row) => row.sourceLabel,
    gain: (row) => row.gain,
    sale: (row) => row.sale,
    raw: (row) => row.raw,
    efficiency: (row) => row.efficiency,
    "device-acquisition": (row) => row.deviceAcquisition,
    "batch-input": (row) => row.data.batchInput ?? null,
    "batch-output": (row) => row.data.batchOutput ?? null,
    duration: (row) =>
      row.timings?.length
        ? row.timings.reduce(
            (sum, step) =>
              sum + (step.days > 0 ? step.days * 1600 : step.minutes || 0),
            0,
          )
        : null,
    recipe: (row) => row.recipeText,
  };
  const routeColumns = Object.freeze(
    Columns.applyDefaults(
      routeFields.map(
        ([id, label, kind, unit = null, fixed = false], defaultOrder) => ({
          id,
          label,
          kind,
          unit,
          fixed,
          defaultOrder,
          getValue: routeGetters[id],
          format: (value) =>
            id === "duration"
              ? Columns.formatDeviceDays(value == null ? null : value / 1600)
              : format(value, unit),
        }),
      ),
      columnDefaults.routes,
    ).map((definition) => Object.freeze(definition)),
  );
  const equipmentColumns = Object.freeze(
    [
      ["name", "设备", (row) => row.name, true],
      ["source", "来源", (row) => row.sourceLabel],
      ["materials", "制作／建造材料", (row) => row.materialsText],
      ["domains", "加工用途", (row) => row.domainText],
      ["description", "说明", (row) => row.description],
      ["recipes", "配方／建造", (row) => row.recipeText],
      ["acquisition", "获取与学习", (row) => row.acquisition.summary],
    ].map(([id, label, getValue, fixed = false], defaultOrder) =>
      Object.freeze({
        id,
        label,
        getValue,
        fixed,
        defaultOrder,
        defaultVisible: true,
        kind: "text",
        unit: null,
        format: (value) => format(value),
      }),
    ),
  );
  const catalogue = (data) =>
    data.devices.filter((device) => device.id !== "none");
  const visible = (definitions, value) => {
    const selected = Array.isArray(value)
      ? value
      : Columns.defaultVisible(definitions);
    return definitions
      .filter((column) => column.fixed || selected.includes(column.id))
      .map((column) => column.id);
  };
  const selectionFields = Object.freeze(["sources", "kinds", "produceTypes"]);
  function selection(data, field, value) {
    const entries = data[field];
    if (
      !Array.isArray(entries) ||
      entries.some((entry) => typeof entry?.id !== "string" || !entry.id) ||
      new Set(entries.map((entry) => entry.id)).size !== entries.length
    ) {
      throw new Error("Invalid processing " + field + " catalogue");
    }
    const selected = Array.isArray(value) ? new Set(value) : null;
    return entries
      .filter((entry) => selected === null || selected.has(entry.id))
      .map((entry) => entry.id);
  }
  function createPlantFilter(data, filters) {
    const plants = new Map(data.plants.map((plant) => [plant.id, plant]));
    const selected = Object.fromEntries(
      selectionFields.map((field) => [field, new Set(filters[field])]),
    );
    return (plantingId, itemId) => {
      const plant = plants.get(plantingId);
      if (!plant) {
        throw new Error("Missing processing planting identity " + plantingId);
      }
      const types = plant.produceTypesByItem?.[itemId];
      if (!Array.isArray(types) || !types.length) {
        throw new Error(
          "Missing processing input produce types for " +
            plantingId +
            "/" +
            itemId,
        );
      }
      return (
        selected.sources.has(plant.pack) &&
        selected.kinds.has(plant.kindId) &&
        types.some((id) => selected.produceTypes.has(id))
      );
    };
  }
  function matrixColumns(data) {
    return Columns.applyDefaults(
      [
        {
          id: "name",
          label: "原料",
          kind: "text",
          unit: null,
          fixed: true,
          getValue: (row) => row.name,
        },
        {
          id: "raw",
          label: "直卖收益",
          kind: "number",
          unit: "g/item",
          getValue: (row) => row.raw,
        },
        ...catalogue(data).map((device) => ({
          id: device.id,
          label: device.label,
          kind: "number",
          unit: "criterion",
          device: true,
          getValue: (row, { criterion = "sale" } = {}) => {
            const field =
              criterion === "efficiency"
                ? "efficiency"
                : criterion === "gain"
                  ? "gain"
                  : "sale";
            const values = (row.byDevice.get(device.id) || [])
              .map((route) => route[field])
              .filter((value) => value != null);
            return values.length ? Math.max(...values) : null;
          },
        })),
        {
          id: "acquisition",
          label: "种苗获取与备注",
          kind: "text",
          unit: null,
          getValue: (row) => row.sourceText,
        },
      ].map((definition, defaultOrder) => ({
        ...definition,
        fixed: definition.fixed === true,
        defaultOrder,
        format: (value) =>
          format(value, definition.device ? "g/item" : definition.unit),
      })),
      columnDefaults.matrix,
    );
  }
  function normalize(data, value) {
    const input =
      record(value) && value.schemaVersion === schemaVersion ? value : {};
    const filters = record(input.filters) ? input.filters : {};
    const devices = record(input.devices) ? input.devices : {};
    const ids = new Set(catalogue(data).map((device) => device.id));
    const sort = (value, allowed, fallback) =>
      record(value) &&
      allowed.has(value.key) &&
      [1, -1].includes(value.direction)
        ? { key: value.key, direction: value.direction }
        : { ...fallback };
    const equipment = record(input.equipment) ? input.equipment : {};
    return {
      schemaVersion,
      filters: {
        ...Object.fromEntries(
          selectionFields.map((field) => [
            field,
            selection(data, field, filters[field]),
          ]),
        ),
        criterion: ["sale", "gain", "efficiency"].includes(filters.criterion)
          ? filters.criterion
          : "sale",
        rack: ["outdoors", "indoors"].includes(filters.rack)
          ? filters.rack
          : "outdoors",
        search: typeof filters.search === "string" ? filters.search : "",
        bestOnly: filters.bestOnly === true,
      },
      view: ["routes", "compare"].includes(input.view) ? input.view : "routes",
      devices: Object.fromEntries(
        catalogue(data).map((device) => [
          device.id,
          typeof devices[device.id] === "boolean"
            ? devices[device.id]
            : !device.chain,
        ]),
      ),
      routeOrder: Columns.normalizeOrder(routeColumns, input.routeOrder),
      matrixOrder: Columns.normalizeOrder(
        matrixColumns(data),
        input.matrixOrder,
      ),
      visibleColumns: {
        routes: visible(routeColumns, input.visibleColumns?.routes),
        matrix: visible(matrixColumns(data), input.visibleColumns?.matrix),
      },
      sorts: {
        matrix: sort(
          input.sorts?.matrix,
          new Set(["best", "name", "raw", "acquisition", ...ids]),
          { key: "best", direction: -1 },
        ),
        routes: sort(
          input.sorts?.routes,
          new Set(routeColumns.map((column) => column.id)),
          { key: "sale", direction: -1 },
        ),
      },
      equipment: {
        sources: selection(data, "equipmentSources", equipment.sources),
        search: typeof equipment.search === "string" ? equipment.search : "",
        sort: sort(
          equipment.sort,
          new Set(equipmentColumns.map((column) => column.id)),
          { key: "name", direction: 1 },
        ),
        order: Columns.normalizeOrder(equipmentColumns, equipment.order),
        visibleColumns: visible(equipmentColumns, equipment.visibleColumns),
      },
    };
  }
  const defaults = (data) => normalize(data, null);
  function patch(data, current, change = {}) {
    const previous = normalize(data, current);
    return normalize(data, {
      ...previous,
      ...change,
      filters: {
        ...previous.filters,
        ...(record(change.filters) ? change.filters : {}),
      },
      devices: {
        ...previous.devices,
        ...(record(change.devices) ? change.devices : {}),
      },
      sorts: {
        ...previous.sorts,
        ...(record(change.sorts) ? change.sorts : {}),
      },
      visibleColumns: {
        ...previous.visibleColumns,
        ...(record(change.visibleColumns) ? change.visibleColumns : {}),
      },
      equipment: {
        ...previous.equipment,
        ...(record(change.equipment) ? change.equipment : {}),
      },
    });
  }
  function deviceScope(data, ids) {
    const devices = catalogue(data);
    const byId = new Map(devices.map((device) => [device.id, device]));
    if (
      byId.size !== devices.length ||
      devices.some(
        (device) =>
          typeof device.id !== "string" ||
          !device.id ||
          typeof device.chain !== "boolean",
      )
    ) {
      throw new TypeError("Invalid processing device catalogue");
    }
    if (
      !Array.isArray(ids) ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => typeof id !== "string" || !byId.has(id))
    ) {
      throw new TypeError("Invalid processing device scope");
    }
    return ids.map((id) => byId.get(id));
  }
  function deviceSelection(data, scopeIds, action) {
    if (!["all", "none", "single", "multi"].includes(action)) {
      throw new TypeError("Invalid processing device action");
    }
    return Object.fromEntries(
      deviceScope(data, scopeIds).map((device) => [
        device.id,
        action === "all" ||
          (action === "single" && device.chain === false) ||
          (action === "multi" && device.chain === true),
      ]),
    );
  }
  function matrixVisibility(data, current, selectedIds, usedIds, action) {
    if (!["show-selected-devices", "hide-unused-devices"].includes(action)) {
      throw new TypeError("Invalid processing matrix action");
    }
    const selected = new Set(
      deviceScope(data, selectedIds).map((device) => device.id),
    );
    const used = new Set(deviceScope(data, usedIds).map((device) => device.id));
    if ([...used].some((id) => !selected.has(id))) {
      throw new TypeError("Used processing device is outside selected scope");
    }
    const definitions = matrixColumns(data);
    const shown = new Set(normalize(data, current).visibleColumns.matrix);
    for (const id of selected) {
      if (action === "show-selected-devices") {
        shown.add(id);
      } else if (!used.has(id)) {
        shown.delete(id);
      }
    }
    return visible(definitions, [...shown]);
  }
  return Object.freeze({
    schemaVersion,
    routeColumns,
    equipmentColumns,
    matrixColumns,
    normalize,
    defaults,
    patch,
    createPlantFilter,
    deviceSelection,
    matrixVisibility,
  });
});
