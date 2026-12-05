// Actual common atlas preferences and query projection. Domain owners supply
// all prices, quantities, recipe steps and native identities explicitly.
(function (root, factory) {
  "use strict";
  const api = factory(
    typeof module === "object" && module.exports
      ? require("./semantic-columns.js")
      : root.GuideSemanticColumns,
    typeof module === "object" && module.exports
      ? require("./search-text.js")
      : root.GuideSearchText,
  );
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuideProcessingAtlasState = api;
  }
})(globalThis, (Columns, Search) => {
  "use strict";
  const record = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const one = (value, values, fallback) =>
    values.includes(value) ? value : fallback;
  const filters = Object.freeze({
    search: "",
    quality: "0",
    criterion: "sale",
    bestOnly: false,
    kind: "all",
  });
  const labels = {
    name: "原料",
    products: "产物",
    source: "来源",
    device: "设备组合",
    raw: "直卖收益 g/原料",
    sale: "加工后收益 g/原料",
    gain: "加工增值 g/原料",
    efficiency: "每设备日增值",
    recipe: "产物明细",
    inputCount: "首步每批投入",
    outputCount: "最终每份原料产量",
    duration: "各步单批耗时",
    auxiliaries: "每份原料辅料",
  };
  const routeKeys = Object.freeze(Object.keys(labels));
  const numbers = new Set([
    "raw",
    "sale",
    "gain",
    "efficiency",
    "inputCount",
    "outputCount",
    "duration",
  ]);
  const units = {
    raw: "g/input",
    sale: "g/input",
    gain: "g/input",
    efficiency: "g/device-day",
    inputCount: "item/batch",
    outputCount: "item/input",
    duration: "game-minute/route-batch",
  };
  function routeDefinitions() {
    return routeKeys.map((id, index) => ({
      id,
      label: labels[id],
      kind: numbers.has(id) ? "number" : "text",
      unit: units[id] || null,
      fixed: id === "name",
      defaultOrder: index,
      defaultVisible: !["efficiency", "inputCount", "outputCount"].includes(id),
      getValue: (row) =>
        id === "duration"
          ? row.batchMinutes
          : id === "products"
            ? row.products.map((product) => product.label).join("、")
            : row[id],
      format: (value, row) =>
        id === "duration"
          ? row.duration
          : typeof value === "number"
            ? Columns.formatNumber(value, units[id])
            : String(value ?? "—"),
    }));
  }
  function matrixDefinitions(catalogue) {
    return [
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
        unit: "g/input",
        getValue: (row) => row.raw,
      },
      ...catalogue.devices.map((device) => ({
        id: device.id,
        label: device.label,
        kind: "number",
        unit: "criterion",
        device: true,
        getValue: (row, { criterion = "sale" } = {}) => {
          const values = (row.byDevice.get(device.id) || [])
            .map((recipe) => recipe[criterion])
            .filter((value) => value != null);
          return values.length ? Math.max(...values) : null;
        },
      })),
      {
        id: "source",
        label: "来源与适用说明",
        kind: "text",
        unit: null,
        getValue: (row) => row.sourceText,
      },
    ].map((definition, index) => ({
      ...definition,
      fixed: definition.fixed === true,
      defaultOrder: index,
      defaultVisible: true,
      format: (value) =>
        typeof value === "number"
          ? Columns.formatNumber(value)
          : String(value ?? "—"),
    }));
  }
  function defaultScope(catalogue) {
    const value = catalogue.defaultScope;
    const ids = new Set(catalogue.devices.map((device) => device.id));
    const kinds = ["all", ...(catalogue.kinds || []).map((kind) => kind.id)];
    if (
      !record(value) ||
      Object.keys(value).sort().join("|") !==
        "defaultDeviceIdsByKind|environmentKey|supportedDeviceIdsByKind" ||
      (value.environmentKey !== null &&
        (typeof value.environmentKey !== "string" || !value.environmentKey)) ||
      !record(value.defaultDeviceIdsByKind) ||
      !record(value.supportedDeviceIdsByKind)
    ) {
      throw new TypeError("Atlas requires an explicit current default scope");
    }
    for (const map of [
      value.defaultDeviceIdsByKind,
      value.supportedDeviceIdsByKind,
    ]) {
      if (
        Object.keys(map).sort().join("|") !== [...kinds].sort().join("|") ||
        Object.values(map).some(
          (entries) =>
            !Array.isArray(entries) ||
            new Set(entries).size !== entries.length ||
            entries.some((id) => typeof id !== "string" || !ids.has(id)),
        )
      ) {
        throw new TypeError(
          "Atlas default scope requires complete native kind/device maps",
        );
      }
    }
    for (const kind of kinds) {
      if (
        value.defaultDeviceIdsByKind[kind].some(
          (id) => !value.supportedDeviceIdsByKind[kind].includes(id),
        )
      ) {
        throw new TypeError(
          "Atlas defaults must be supported in the complete current scope",
        );
      }
    }
    return value;
  }
  function normalize(catalogue, value) {
    const input = record(value) ? value : {};
    const f = record(input.filters) ? input.filters : {};
    const devices = record(input.devices) ? input.devices : {};
    const sourceIds = catalogue.sources.map((source) => source.id);
    const ids = catalogue.devices.map((device) => device.id);
    const scope = defaultScope(catalogue);
    const kindId = one(
      f.kind,
      ["all", ...(catalogue.kinds || []).map((kind) => kind.id)],
      "all",
    );
    const effective = scope.environmentKey !== null;
    const contextId = effective
      ? JSON.stringify([scope.environmentKey, kindId])
      : input.contextKind === kindId &&
          typeof input.contextId === "string" &&
          input.contextId
        ? input.contextId
        : null;
    const reset =
      input.contextKind !== kindId ||
      (effective && input.contextId !== contextId);
    const defaults = scope.defaultDeviceIdsByKind[kindId];
    const definitions = {
      routes: routeDefinitions(),
      matrix: matrixDefinitions(catalogue),
    };
    const sorts = {};
    const columns = {};
    const visibleColumns = {};
    for (const kind of ["routes", "matrix"]) {
      const sort = input.sorts?.[kind];
      const keys = definitions[kind].map((column) => column.id);
      const matrix = kind === "matrix";
      const defaultOrder = matrix
        ? [
            "name",
            "raw",
            ...defaults,
            ...ids.filter((id) => !defaults.includes(id)),
            "source",
          ]
        : undefined;
      const defaultVisible = matrix
        ? ["name", "raw", ...defaults, "source"]
        : Columns.defaultVisible(definitions[kind]);
      sorts[kind] =
        record(sort) &&
        keys.includes(sort.key) &&
        [1, -1].includes(sort.direction)
          ? { key: sort.key, direction: sort.direction }
          : {
              key: kind === "routes" ? "sale" : "name",
              direction: kind === "routes" ? -1 : 1,
            };
      columns[kind] = Columns.normalizeOrder(
        definitions[kind],
        matrix && reset ? defaultOrder : input.columns?.[kind] || defaultOrder,
      );
      const shown =
        matrix && reset
          ? defaultVisible
          : Array.isArray(input.visibleColumns?.[kind])
            ? input.visibleColumns[kind]
            : defaultVisible;
      visibleColumns[kind] = definitions[kind]
        .filter((column) => column.fixed || shown.includes(column.id))
        .map((column) => column.id);
    }
    return {
      contextId,
      contextKind: kindId,
      filters: {
        sources: Array.isArray(f.sources)
          ? sourceIds.filter((id) => f.sources.includes(id))
          : [...sourceIds],
        search: typeof f.search === "string" ? f.search : "",
        quality: one(f.quality, ["all", "0", "1", "2", "4"], "0"),
        criterion: one(f.criterion, ["sale", "gain", "efficiency"], "sale"),
        bestOnly: f.bestOnly === true,
        kind: kindId,
      },
      devices: Object.fromEntries(
        ids.map((id) => [
          id,
          !reset && typeof devices[id] === "boolean"
            ? devices[id]
            : defaults.includes(id),
        ]),
      ),
      view: one(input.view, ["routes", "compare"], "routes"),
      sorts,
      columns,
      visibleColumns,
    };
  }
  function patch(catalogue, current, change) {
    const previous = normalize(catalogue, current);
    const merged = {
      ...previous,
      ...change,
      filters: { ...previous.filters, ...change.filters },
      devices: { ...previous.devices, ...change.devices },
      sorts: { ...previous.sorts, ...change.sorts },
      columns: { ...previous.columns, ...change.columns },
      visibleColumns: { ...previous.visibleColumns, ...change.visibleColumns },
    };
    if (
      change.filters?.kind !== undefined &&
      change.filters.kind !== previous.filters.kind &&
      !Object.hasOwn(change, "contextId")
    ) {
      merged.contextId = null;
    }
    const next = normalize(catalogue, merged);
    if (
      change.devices &&
      !Object.hasOwn(change.visibleColumns || {}, "matrix")
    ) {
      const shown = new Set(next.visibleColumns.matrix);
      for (const [id, selected] of Object.entries(change.devices)) {
        if (selected === true && previous.devices[id] === false) {
          shown.add(id);
        }
      }
      next.visibleColumns.matrix = matrixDefinitions(catalogue)
        .filter((column) => column.fixed || shown.has(column.id))
        .map((column) => column.id);
    }
    return next;
  }
  function deviceSelection(catalogue, action) {
    if (!["all", "none", "single", "multi"].includes(action)) {
      throw new TypeError("Unknown atlas device action");
    }
    return Object.fromEntries(
      catalogue.devices.map((device) => [
        device.id,
        action === "all" ||
          (action === "single" && !device.chain) ||
          (action === "multi" && device.chain),
      ]),
    );
  }
  function visibility(catalogue, current, used, action) {
    const state = normalize(catalogue, current);
    const shown = new Set(state.visibleColumns.matrix);
    const usedIds = new Set(used);
    for (const device of catalogue.devices) {
      if (state.devices[device.id]) {
        if (action === "show-selected-devices") {
          shown.add(device.id);
        } else if (
          action === "hide-unused-devices" &&
          !usedIds.has(device.id)
        ) {
          shown.delete(device.id);
        }
      }
    }
    return matrixDefinitions(catalogue)
      .filter((column) => column.fixed || shown.has(column.id))
      .map((column) => column.id);
  }
  function project(catalogue, allRows, preferences) {
    const kinds = new Set((catalogue.kinds || []).map((value) => value.id));
    if (
      allRows.some(
        (row) =>
          !Array.isArray(row.kindIds) ||
          !row.kindIds.length ||
          new Set(row.kindIds).size !== row.kindIds.length ||
          row.kindIds.some((id) => typeof id !== "string" || !kinds.has(id)),
      )
    ) {
      throw new TypeError("Atlas records require current native kindIds");
    }
    const state = normalize(catalogue, preferences);
    const f = state.filters;
    const sources = new Set(f.sources);
    const selected = new Set(
      catalogue.devices
        .filter((device) => state.devices[device.id])
        .map((device) => device.id),
    );
    const text = f.search.trim().toLowerCase();
    const groups = new Map();
    const routeRows = [];
    const matches = (row) =>
      sources.has(row.contentPack) &&
      (f.quality === "all" || String(row.quality) === f.quality) &&
      (f.kind === "all" || row.kindIds.includes(f.kind)) &&
      row.searchText.includes(text);
    for (const row of allRows) {
      if (!matches(row)) {
        continue;
      }
      let group = groups.get(row.inputIdentity);
      if (!group) {
        group = {
          id: row.inputIdentity,
          inputId: row.inputId,
          inputDetail: row.inputDetail,
          name: row.name,
          raw: row.raw,
          quality: row.quality,
          sourceText: row.sourceText,
          searchTexts: [],
          byDevice: new Map(),
          routes: [],
        };
        groups.set(row.inputIdentity, group);
      }
      group.searchTexts.push(
        [
          row.name,
          row.sourceText,
          row.device,
          row.recipe,
          row.auxiliaries,
          row.searchText,
        ]
          .filter(Boolean)
          .join(" "),
      );
      if (!row.deviceId || !selected.has(row.deviceId)) {
        continue;
      }
      const recipe = { ...row, recommended: false };
      group.routes.push(recipe);
      if (!group.byDevice.has(row.deviceId)) {
        group.byDevice.set(row.deviceId, []);
      }
      group.byDevice.get(row.deviceId).push(recipe);
    }
    for (const group of groups.values()) {
      const baseline = f.criterion === "sale" ? group.raw : 0;
      const values = group.routes
        .map((row) => row[f.criterion])
        .filter((value) => value != null);
      const best = Math.max(baseline, ...values);
      for (const row of group.routes) {
        row.recommended =
          row.gain > 0 &&
          row[f.criterion] != null &&
          Math.abs(row[f.criterion] - best) < 1e-8;
        if (!f.bestOnly || row.recommended) {
          routeRows.push(row);
        }
      }
    }
    const sort = (rows, kind) => {
      const definitions =
        kind === "routes" ? routeDefinitions() : matrixDefinitions(catalogue);
      const s = state.sorts[kind];
      const column = definitions.find((value) => value.id === s.key);
      return [...rows].sort((a, b) => {
        const x = column.getValue(a, { criterion: f.criterion });
        const y = column.getValue(b, { criterion: f.criterion });
        if (x == null || y == null) {
          return x == null ? (y == null ? a.id.localeCompare(b.id) : 1) : -1;
        }
        return (
          (typeof x === "number"
            ? x - y
            : String(x).localeCompare(String(y), "zh-CN")) * s.direction ||
          a.id.localeCompare(b.id)
        );
      });
    };
    const present = (rows, kind) =>
      !text
        ? rows
        : rows.map((row) => {
            const definitions =
              kind === "matrix"
                ? matrixDefinitions(catalogue)
                : routeDefinitions();
            const shown = definitions
              .filter((column) =>
                state.visibleColumns[kind].includes(column.id),
              )
              .map((column) =>
                column.format(
                  column.getValue(row, { criterion: f.criterion }),
                  row,
                ),
              );
            const candidates =
              kind === "matrix"
                ? row.searchTexts
                : [
                    [
                      row.name,
                      row.sourceText,
                      row.device,
                      row.recipe,
                      row.auxiliaries,
                      row.searchText,
                    ]
                      .filter(Boolean)
                      .join(" "),
                  ];
            return {
              ...row,
              searchMatchText: Search.matchContext(candidates, text, shown),
            };
          });
    const used = new Set(
      [...groups.values()].flatMap((group) => [...group.byDevice.keys()]),
    );
    return {
      state,
      criterion: f.criterion,
      selectedDevices: catalogue.devices.filter((device) =>
        selected.has(device.id),
      ),
      usedDeviceIds: [...used],
      matrixRows: present(sort([...groups.values()], "matrix"), "matrix"),
      routes: present(sort(routeRows, "routes"), "routes"),
      matrixDefinitions: matrixDefinitions(catalogue),
      routeDefinitions: routeDefinitions(),
      allRows,
    };
  }
  return Object.freeze({
    filters,
    normalize,
    patch,
    deviceSelection,
    visibility,
    project,
    routeDefinitions,
    matrixDefinitions,
  });
});
