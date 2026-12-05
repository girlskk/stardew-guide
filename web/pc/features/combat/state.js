/* Current combat preferences only. Hidden legal choices survive projection. */
(function (root, factory) {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const api = factory(
    node ? require("./definitions.js") : root.CombatDefinitions,
    node ? require("../../ui/semantic-columns.js") : root.GuideSemanticColumns,
  );
  if (node) {
    module.exports = api;
  } else {
    root.CombatState = api;
  }
})(typeof window === "undefined" ? globalThis : window, (D, Columns) => {
  "use strict";
  const schemaVersion = 11;
  const record = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  const one = (v, ids, fallback) => (ids.includes(v) ? v : fallback);
  const sources = (data, tableId) =>
    tableId?.startsWith("forging:")
      ? D.forgingSourceIds(data, tableId.split(":")[1])
      : data.sources.map((source) => source.id);
  const forgingPolicy = (data, tableId) =>
    tableId.startsWith("forging:")
      ? D.forgingFilterPolicy(data, tableId.split(":")[1])
      : null;
  function effectIds(data, tableId) {
    const [role, category] = tableId.split(":");
    let ids = [];
    if (role === "equipment") {
      ids = data.equipment
        .filter((row) => row.categoryId === category)
        .flatMap((row) => [
          ...D.equipmentFilterIds(row),
          ...(row.vanilla
            ? D.equipmentFilterIds({ ...row, ...row.vanilla })
            : []),
        ]);
      if (["clothing", "hats"].includes(category)) {
        ids.push("attribute:none", "attribute:present");
      }
    } else if (role === "forging") {
      ids = forgingPolicy(data, tableId).effect
        ? D.forgingEffectIds(data, category)
        : [];
    }
    return [...new Set(ids)];
  }
  function defaultFilters(data, tableId) {
    const policy = forgingPolicy(data, tableId);
    return {
      sources: sources(data, tableId),
      search: "",
      ...(tableId === "skills:catalogue" || (policy && !policy.effect)
        ? {}
        : { effect: "all" }),
      slotId: "all",
      ...(tableId === "equipment:melee" ? { weaponTypeId: "all" } : {}),
      locationId: "all",
      targetKind: "all",
    };
  }
  function normalize(data, value) {
    const input =
      record(value) && value.schemaVersion === schemaVersion ? value : {};
    const groups = {};
    const sorts = {};
    const columns = {};
    const visibleColumns = {};
    const locations = data.locations.map((row) => row.id);
    const weaponTypeIds = [
      ...new Set(
        data.equipment.flatMap((row) =>
          [
            D.weaponTypeId(row),
            ...(row.vanilla
              ? [D.weaponTypeId({ ...row, ...row.vanilla })]
              : []),
          ].filter((value) => value !== null),
        ),
      ),
    ];
    for (const id of D.tableIds) {
      const f = input.groups?.[id] || {};
      const definitions = D.columns(id);
      const ids = definitions.map((column) => column.id);
      const sort = input.sorts?.[id];
      const kinds = id.startsWith("forging:")
        ? D.forgingTargetKinds(data, id.split(":")[1])
        : [];
      const policy = forgingPolicy(data, id);
      const sourceIds = sources(data, id);
      groups[id] = {
        sources:
          Array.isArray(f.sources) && (!policy || policy.sources)
            ? sourceIds.filter((source) => f.sources.includes(source))
            : [...sourceIds],
        search: typeof f.search === "string" ? f.search : "",
        ...(id === "skills:catalogue" || (policy && !policy.effect)
          ? {}
          : { effect: one(f.effect, ["all", ...effectIds(data, id)], "all") }),
        slotId:
          id === "equipment:clothing"
            ? one(f.slotId, ["all", "shirt", "pants"], "all")
            : "all",
        ...(id === "equipment:melee"
          ? {
              weaponTypeId: one(
                f.weaponTypeId,
                ["all", ...weaponTypeIds],
                "all",
              ),
            }
          : {}),
        locationId: id.startsWith("forging:")
          ? "all"
          : one(f.locationId, ["all", ...locations], "all"),
        targetKind:
          policy && !policy.targetKind
            ? "all"
            : one(f.targetKind, ["all", ...kinds], "all"),
      };
      sorts[id] =
        Array.isArray(sort) &&
        definitions.some(
          (column) => column.id === sort[0] && column.sortable !== false,
        ) &&
        [1, -1].includes(sort[1])
          ? [...sort]
          : ["equipment:shields", "equipment:armor"].includes(id)
            ? ["stat:armorValue", -1]
            : ["name", 1];
      columns[id] = Columns.normalizeOrder(definitions, input.columns?.[id]);
      visibleColumns[id] = Array.isArray(input.visibleColumns?.[id])
        ? ids.filter(
            (column) =>
              definitions.find((definition) => definition.id === column)
                .fixed || input.visibleColumns[id].includes(column),
          )
        : Columns.defaultVisible(definitions);
    }
    const categories = {};
    for (const role of D.roles) {
      if (role.categories.length) {
        categories[role.id] = one(
          input.categories?.[role.id],
          role.categories.map((row) => row.id),
          role.categories[0].id,
        );
      }
    }
    return {
      schemaVersion,
      role: one(
        input.role,
        D.roles.map((row) => row.id),
        "equipment",
      ),
      categories,
      groups,
      sorts,
      columns,
      visibleColumns,
    };
  }
  function patch(data, current, change = {}) {
    const previous = normalize(data, current);
    const groups = { ...previous.groups };
    for (const [id, value] of Object.entries(change.groups || {})) {
      if (groups[id]) {
        groups[id] = { ...groups[id], ...value };
      }
    }
    return normalize(data, {
      ...previous,
      ...change,
      categories: { ...previous.categories, ...change.categories },
      groups,
      sorts: { ...previous.sorts, ...change.sorts },
      columns: { ...previous.columns, ...change.columns },
      visibleColumns: { ...previous.visibleColumns, ...change.visibleColumns },
    });
  }
  const defaults = (data) => normalize(data, null);
  const resetFilters = (data, current, tableId) => {
    if (!D.tableIds.includes(tableId)) {
      throw new TypeError("Unknown combat filter group");
    }
    return patch(data, current, {
      groups: { [tableId]: defaultFilters(data, tableId) },
    });
  };
  return Object.freeze({
    schemaVersion,
    tableIds: D.tableIds,
    normalize,
    defaults,
    patch,
    resetFilters,
    effectIds,
  });
});
