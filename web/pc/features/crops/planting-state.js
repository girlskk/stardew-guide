(function (root, factory) {
  "use strict";
  const columns =
    typeof module === "object" && module.exports
      ? require("./columns.js")
      : root.CropColumns;
  const shared =
    typeof module === "object" && module.exports
      ? require("../../ui/semantic-columns.js")
      : root.GuideSemanticColumns;
  const api = factory(columns, shared);
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.CropPlantingState = api;
  }
})(typeof window === "undefined" ? globalThis : window, (Columns, Shared) => {
  "use strict";
  const schemaVersion = 10;
  const plantingModes = Object.freeze([
    "new-each-season",
    "continuous-regrowth",
  ]);
  const objectSeasonViews = Object.freeze(["year-round", "honey", "aging"]);
  const seasons = Object.freeze(["all", "spring", "summer", "fall", "winter"]);
  const roles = Object.freeze([
    "seasonal",
    "comparison",
    "woody",
    "year-round",
    "honey",
    "aging",
    "transition",
  ]);
  const groupRoles = Object.freeze({
    crops: "seasonal",
    machines: "comparison",
    woody: "woody",
    "year-round": "year-round",
    honey: "honey",
    aging: "aging",
  });
  const record = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const one = (value, allowed, fallback) =>
    allowed.includes(value) ? value : fallback;
  function startDay(value) {
    const number =
      typeof value === "number"
        ? value
        : typeof value === "string" && value.trim() !== ""
          ? Number(value)
          : NaN;
    return Number.isFinite(number)
      ? Math.floor(Math.max(1, Math.min(28, number)))
      : 1;
  }
  const definitions = (data, role) =>
    Columns.definitions(role, { devices: data.devices || [] });
  const queryFields = Object.freeze(["sources", "kinds", "produceTypes"]);
  function queryChoices(data, field) {
    return data[field] || [];
  }
  function normalizeQuery(data, value = {}) {
    return Object.fromEntries(
      queryFields.map((field) => {
        const ids = queryChoices(data, field).map((item) => item.id);
        const selected = Array.isArray(value[field])
          ? new Set(value[field])
          : new Set(ids);
        return [field, ids.filter((id) => selected.has(id))];
      }),
    );
  }
  function matchesPlant(plant, query) {
    if (!plant) {
      throw new Error("Missing explicit query planting identity");
    }
    return (
      query.sources.includes(plant.pack) &&
      query.kinds.includes(plant.kindId) &&
      plant.produceTypeIds.some((id) => query.produceTypes.includes(id))
    );
  }
  function normalizeSort(data, role, value) {
    const fallback = Columns.defaultSort(role);
    const keys = definitions(data, role).map((column) => column.id);
    return record(value) &&
      keys.includes(value.key) &&
      ["ascending", "descending"].includes(value.direction)
      ? { key: value.key, direction: value.direction }
      : fallback
        ? { ...fallback }
        : null;
  }
  function normalize(data, value) {
    const input =
      record(value) && value.schemaVersion === schemaVersion ? value : {};
    const planning = record(input.planning) ? input.planning : {};
    const groups = {};
    const devices = {};
    const columns = {};
    const visibleColumns = {};
    for (const [key, role] of Object.entries(groupRoles)) {
      const group = record(input.groups?.[key]) ? input.groups[key] : {};
      groups[key] = {
        ...normalizeQuery(data, group),
        search: typeof group.search === "string" ? group.search : "",
        sort: normalizeSort(data, role, group.sort),
      };
    }
    for (const device of data.devices || []) {
      devices[device.id] =
        typeof input.devices?.[device.id] === "boolean"
          ? input.devices[device.id]
          : true;
    }
    for (const role of roles) {
      const fields = definitions(data, role);
      columns[role] = Shared.normalizeOrder(fields, input.columns?.[role]);
      visibleColumns[role] = fields
        .filter(
          (column) =>
            column.fixed ||
            (Array.isArray(input.visibleColumns?.[role])
              ? input.visibleColumns[role].includes(column.id)
              : column.defaultVisible !== false),
        )
        .map((column) => column.id);
    }
    const transition = record(input.transition) ? input.transition : {};
    return {
      schemaVersion,
      planning: {
        plantingMode: one(
          planning.plantingMode,
          plantingModes,
          "continuous-regrowth",
        ),
        startDay: startDay(planning.startDay),
        fertilizer: one(
          planning.fertilizer,
          (data.fertilizers || []).map((fertilizer) => fertilizer.id),
          "none",
        ),
      },
      groups,
      devices,
      panel: one(input.panel, ["all", "machines", "transition"], "all"),
      transition: {
        ...normalizeQuery(data, transition),
        search: typeof transition.search === "string" ? transition.search : "",
        sort: normalizeSort(data, "transition", transition.sort),
      },
      objectSeasons: Object.fromEntries(
        objectSeasonViews.map((view) => [
          view,
          one(input.objectSeasons?.[view], seasons, "all"),
        ]),
      ),
      columns,
      visibleColumns,
    };
  }
  const defaults = (data) => normalize(data, null);
  function patch(data, current, change = {}) {
    const previous = normalize(data, current);
    const groups = { ...previous.groups };
    for (const [key, value] of Object.entries(
      record(change.groups) ? change.groups : {},
    )) {
      if (Object.hasOwn(groupRoles, key)) {
        groups[key] = { ...groups[key], ...(record(value) ? value : {}) };
      }
    }
    const next = normalize(data, {
      ...previous,
      ...change,
      groups,
      planning: {
        ...previous.planning,
        ...(record(change.planning) ? change.planning : {}),
      },
      devices: {
        ...previous.devices,
        ...(record(change.devices) ? change.devices : {}),
      },
      transition: {
        ...previous.transition,
        ...(record(change.transition) ? change.transition : {}),
      },
      objectSeasons: {
        ...previous.objectSeasons,
        ...(record(change.objectSeasons) ? change.objectSeasons : {}),
      },
      columns: {
        ...previous.columns,
        ...(record(change.columns) ? change.columns : {}),
      },
      visibleColumns: {
        ...previous.visibleColumns,
        ...(record(change.visibleColumns) ? change.visibleColumns : {}),
      },
    });
    if (
      change.devices &&
      !Object.hasOwn(change.visibleColumns || {}, "comparison")
    ) {
      const shown = new Set(next.visibleColumns.comparison);
      for (const device of data.devices || []) {
        if (
          device.id !== "raw" &&
          change.devices[device.id] === true &&
          previous.devices[device.id] === false
        ) {
          shown.add(device.id);
        }
      }
      next.visibleColumns.comparison = definitions(data, "comparison")
        .filter((column) => column.fixed || shown.has(column.id))
        .map((column) => column.id);
    }
    return next;
  }
  function selectedDevices(preferences, visibleIds) {
    return new Set(
      Object.entries(preferences.devices)
        .filter(([id, selected]) => selected && visibleIds.has(id))
        .map(([id]) => id),
    );
  }
  function deviceSelection(data, scopeIds, action) {
    if (!["all", "none", "single", "multi"].includes(action)) {
      throw new TypeError("Unknown planting device action");
    }
    const scope = new Set(scopeIds);
    return Object.fromEntries(
      (data.devices || [])
        .filter((device) => scope.has(device.id))
        .map((device) => [
          device.id,
          action === "all" ||
            (action === "single" &&
              !device.chain &&
              device.machines.length === 1) ||
            (action === "multi" && device.chain),
        ]),
    );
  }
  function matrixVisibility(data, current, selectedIds, usedIds, action) {
    if (!["show-selected-devices", "hide-unused-devices"].includes(action)) {
      throw new TypeError("Unknown crop comparison visibility action");
    }
    const ids = new Set((data.devices || []).map((device) => device.id));
    const selected = new Set(selectedIds);
    const used = new Set(usedIds);
    if (
      [...selected, ...used].some((id) => !ids.has(id)) ||
      [...used].some((id) => !selected.has(id))
    ) {
      throw new TypeError(
        "Crop comparison requires explicit selected/used native device IDs",
      );
    }
    const shown = new Set(normalize(data, current).visibleColumns.comparison);
    for (const id of selected) {
      if (id !== "raw") {
        if (action === "show-selected-devices") {
          shown.add(id);
        } else if (!used.has(id)) {
          shown.delete(id);
        }
      }
    }
    return definitions(data, "comparison")
      .filter((column) => column.fixed || shown.has(column.id))
      .map((column) => column.id);
  }
  return Object.freeze({
    schemaVersion,
    plantingModes,
    roles,
    groupRoles,
    objectSeasonViews,
    seasons,
    queryFields,
    queryChoices,
    normalizeQuery,
    matchesPlant,
    definitions,
    startDay,
    normalizeSort,
    normalize,
    defaults,
    patch,
    selectedDevices,
    deviceSelection,
    matrixVisibility,
  });
});
