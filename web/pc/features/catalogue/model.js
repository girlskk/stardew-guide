// Complete current entity descriptions become a single searchable directory.
(function (root, factory) {
  "use strict";
  const api = factory(
    typeof module === "object" && module.exports
      ? require("../items/descriptor.js")
      : root.GuideEntityDescriptor,
    typeof module === "object" && module.exports
      ? require("../items/model.js")
      : root.GuideItemDetailModel,
    typeof module === "object" && module.exports
      ? require("../../ui/search-text.js")
      : root.GuideSearchText,
  );
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuideCatalogueModel = api;
  }
})(
  typeof window === "undefined" ? globalThis : window,
  (Descriptor, Details, Search) => {
    "use strict";
    const record = (value) =>
      value !== null && typeof value === "object" && !Array.isArray(value);
    const native = (value) =>
      typeof value === "string" &&
      value.trim() === value &&
      value.length > 0 &&
      !/[\u0000-\u001f\u007f]/.test(value);
    const columnIds = Object.freeze([
      "name",
      "type",
      "source",
      "acquisition",
      "brief",
    ]);
    const collator = new Intl.Collator("zh-CN", {
      numeric: true,
      sensitivity: "base",
    });
    const orders = new WeakMap();
    function rowKey(reference) {
      const ref = Descriptor.nativeReference(reference);
      return JSON.stringify([ref.kind, ref.id]);
    }
    function value(row, id) {
      if (!columnIds.includes(id)) {
        throw new TypeError("Unknown catalogue column");
      }
      return id === "type"
        ? row.typeLabel
        : id === "source"
          ? row.sourceLabel
          : row[id];
    }
    function prepare({ descriptors, packedRows, sources }) {
      if (
        !Array.isArray(sources) ||
        Array.isArray(descriptors) === Array.isArray(packedRows)
      ) {
        throw new TypeError(
          "Complete current descriptions or packed rows and source options required",
        );
      }
      const sourceIds = new Set();
      const sourceOptions = sources.map((source) => {
        if (
          !record(source) ||
          Object.keys(source).sort().join("|") !== "id|label" ||
          !native(source.id) ||
          !native(source.label) ||
          sourceIds.has(source.id)
        ) {
          throw new TypeError(
            "Unique catalogue source identity and label required",
          );
        }
        sourceIds.add(source.id);
        return Object.freeze({ id: source.id, label: source.label });
      });
      const sourceLabels = new Map(
        sourceOptions.map((source) => [source.id, source.label]),
      );
      const types = Object.entries(Descriptor.labels)
        .filter(([id]) => id !== "plant")
        .map(([id, label]) => Object.freeze({ id, label }));
      const typeIds = new Set(types.map((type) => type.id));
      const keys = new Set();
      const rows = [];
      const projected =
        packedRows ??
        descriptors.flatMap((input) => {
          const description = Descriptor.validate(input);
          if (description.status !== "ready") {
            throw new TypeError("Catalogue requires ready descriptions");
          }
          const { kind, id } = description.nativeReference;
          if (kind === "plant") {
            return [];
          }
          const acquisition = description.acquisition.methodIds.length
            ? Descriptor.methodSummary(
                description.acquisition.methodIds,
                description.acquisition.semantic,
              )
            : description.acquisition.summary;
          return [
            [
              kind,
              id,
              description.detailReference,
              description.item.name,
              description.classification.primaryId,
              description.item.contentPack,
              acquisition,
              description.brief,
            ],
          ];
        });
      for (const input of projected) {
        if (!Array.isArray(input) || input.length !== 8) {
          throw new TypeError("Current packed catalogue row required");
        }
        const [kind, id, target, name, typeId, sourceId, acquisition, brief] =
          input;
        const nativeReference = Object.freeze({ kind, id });
        const key = rowKey(nativeReference);
        if (keys.has(key)) {
          throw new TypeError("Duplicate native catalogue identity: " + key);
        }
        keys.add(key);
        if (
          !typeIds.has(typeId) ||
          !sourceIds.has(sourceId) ||
          target === null ||
          ![name, acquisition, brief].every(native)
        ) {
          throw new TypeError(
            "Catalogue requires an explicit type, source and detail target: " +
              key,
          );
        }
        const detailReference = Details.reference(target);
        const row = {
          key,
          nativeReference,
          detailReference,
          name,
          typeId,
          typeLabel: Descriptor.labels[typeId],
          sourceId,
          sourceLabel: sourceLabels.get(sourceId),
          acquisition,
          brief,
        };
        row.searchText = Search.normalize(
          columnIds.map((id) => value(row, id)).join("\n"),
        );
        rows.push(Object.freeze(row));
      }
      return Object.freeze({
        rows: Object.freeze(rows),
        sources: Object.freeze(sourceOptions),
        types: Object.freeze(types),
      });
    }
    function pack(catalogue) {
      return catalogue.rows.map(
        ({
          nativeReference,
          detailReference,
          name,
          typeId,
          sourceId,
          acquisition,
          brief,
        }) => [
          nativeReference.kind,
          nativeReference.id,
          detailReference,
          name,
          typeId,
          sourceId,
          acquisition,
          brief,
        ],
      );
    }
    function query(catalogue, preferences) {
      if (
        !record(catalogue) ||
        !Array.isArray(catalogue.rows) ||
        !record(preferences) ||
        !record(preferences.filters) ||
        !Array.isArray(preferences.filters.sources) ||
        !Array.isArray(preferences.filters.types) ||
        typeof preferences.filters.search !== "string" ||
        !record(preferences.sort) ||
        !columnIds.includes(preferences.sort.key) ||
        ![1, -1].includes(preferences.sort.direction)
      ) {
        throw new TypeError(
          "Current catalogue and normalized preferences required",
        );
      }
      const selectedSources = new Set(preferences.filters.sources);
      const selectedTypes = new Set(preferences.filters.types);
      const search = Search.normalize(preferences.filters.search);
      const sort = preferences.sort;
      let sorted = orders.get(catalogue);
      if (!sorted) {
        sorted = new Map();
        orders.set(catalogue, sorted);
      }
      const key = sort.key + ":" + sort.direction;
      if (!sorted.has(key)) {
        sorted.set(
          key,
          [...catalogue.rows].sort(
            (a, b) =>
              collator.compare(value(a, sort.key), value(b, sort.key)) *
                sort.direction || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0),
          ),
        );
      }
      return sorted
        .get(key)
        .filter(
          (row) =>
            selectedSources.has(row.sourceId) &&
            selectedTypes.has(row.typeId) &&
            row.searchText.includes(search),
        );
    }
    return Object.freeze({ columnIds, rowKey, value, prepare, pack, query });
  },
);
