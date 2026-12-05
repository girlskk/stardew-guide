// Only current directory preferences; row/page/detail state belongs elsewhere.
(function (root, factory) {
  "use strict";
  const api = factory(
    typeof module === "object" && module.exports
      ? require("./model.js")
      : root.GuideCatalogueModel,
    typeof module === "object" && module.exports
      ? require("../../ui/semantic-columns.js")
      : root.GuideSemanticColumns,
  );
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuideCatalogueState = api;
  }
})(typeof window === "undefined" ? globalThis : window, (Model, Columns) => {
  "use strict";
  const schemaVersion = 1;
  const record = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const labels = {
    name: "名称",
    type: "类型",
    source: "来源",
    acquisition: "获取／出现",
    brief: "简要说明",
  };
  const widths = {
    name: 210,
    type: 110,
    source: 150,
    acquisition: 210,
    brief: 340,
  };
  function columnDefinitions() {
    return Model.columnIds.map((id, index) => ({
      id,
      label: labels[id],
      kind: "text",
      unit: null,
      width: widths[id],
      fixed: id === "name",
      defaultOrder: index,
      defaultVisible: true,
      getValue: (row) => Model.value(row, id),
      format: (value) => String(value),
    }));
  }
  function normalize(catalogue, value) {
    if (
      !catalogue ||
      !Array.isArray(catalogue.sources) ||
      !Array.isArray(catalogue.types)
    ) {
      throw new TypeError("Explicit complete catalogue choices required");
    }
    const input =
      record(value) && value.schemaVersion === schemaVersion ? value : {};
    const filters = record(input.filters) ? input.filters : {};
    const definitions = columnDefinitions();
    const sourceIds = catalogue.sources.map((source) => source.id);
    const typeIds = catalogue.types.map((type) => type.id);
    const selection = (saved, ids) =>
      Array.isArray(saved) ? ids.filter((id) => saved.includes(id)) : [...ids];
    const sort =
      record(input.sort) &&
      Model.columnIds.includes(input.sort.key) &&
      [1, -1].includes(input.sort.direction)
        ? { key: input.sort.key, direction: input.sort.direction }
        : { key: "name", direction: 1 };
    return {
      schemaVersion,
      filters: {
        sources: selection(filters.sources, sourceIds),
        types: selection(filters.types, typeIds),
        search: typeof filters.search === "string" ? filters.search : "",
      },
      sort,
      columns: Columns.normalizeOrder(definitions, input.columns),
      visibleColumns: Array.isArray(input.visibleColumns)
        ? Model.columnIds.filter(
            (id) => id === "name" || input.visibleColumns.includes(id),
          )
        : Columns.defaultVisible(definitions),
    };
  }
  const defaults = (catalogue) => normalize(catalogue, null);
  function patch(catalogue, current, change) {
    if (!record(change)) {
      throw new TypeError("Explicit catalogue preference change required");
    }
    const previous = normalize(catalogue, current);
    return normalize(catalogue, {
      ...previous,
      ...change,
      schemaVersion,
      filters: {
        ...previous.filters,
        ...(record(change.filters) ? change.filters : {}),
      },
    });
  }
  function resetFilters(catalogue, current) {
    return patch(catalogue, current, { filters: defaults(catalogue).filters });
  }
  return Object.freeze({
    schemaVersion,
    columnDefinitions,
    defaults,
    normalize,
    patch,
    resetFilters,
  });
});
