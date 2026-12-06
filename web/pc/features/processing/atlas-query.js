// 使用原生身份、明确设备选择和现有价值字段查加工路线。
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuideProcessingAtlasQuery = api;
  }
})(globalThis, () => {
  "use strict";
  function query(catalogue, allRows, filters, deviceIds) {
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
    const sources = new Set(filters.sources);
    const selected = new Set(deviceIds);
    const text = filters.search.trim().toLowerCase();
    const groups = new Map();
    const routeRows = [];
    const matches = (row) =>
      sources.has(row.contentPack) &&
      (filters.quality === "all" || String(row.quality) === filters.quality) &&
      (filters.kind === "all" || row.kindIds.includes(filters.kind)) &&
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
      const baseline = filters.criterion === "sale" ? group.raw : 0;
      const values = group.routes
        .map((row) => row[filters.criterion])
        .filter((value) => value != null);
      const best = Math.max(baseline, ...values);
      for (const row of group.routes) {
        row.recommended =
          row.gain > 0 &&
          row[filters.criterion] != null &&
          Math.abs(row[filters.criterion] - best) < 1e-8;
        if (!filters.bestOnly || row.recommended) {
          routeRows.push(row);
        }
      }
    }
    return { groups, routeRows, text };
  }

  return Object.freeze({ query });
});
