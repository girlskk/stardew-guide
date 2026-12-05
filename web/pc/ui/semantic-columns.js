(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuideSemanticColumns = api;
  }
})(typeof window === "undefined" ? globalThis : window, () => {
  "use strict";
  const moneyFormat = new Intl.NumberFormat("zh-CN", {
    maximumFractionDigits: 0,
  });
  const quantityFormat = new Intl.NumberFormat("zh-CN", {
    maximumFractionDigits: 1,
  });
  function formatNumber(value, unit = null) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      return "—";
    }
    const money =
      typeof unit === "string" && (unit === "g" || unit.startsWith("g/"));
    return (money ? moneyFormat : quantityFormat).format(
      Math.abs(value) < (money ? 0.5 : 0.05) ? 0 : value,
    );
  }
  function formatDeviceDays(days) {
    if (typeof days !== "number" || !Number.isFinite(days)) {
      return "—";
    }
    return (days > 0 && days < 0.1 ? "<0.1" : formatNumber(days)) + " 天";
  }
  function ordered(definitions) {
    const ids = new Set();
    for (const definition of definitions) {
      if (
        !definition ||
        typeof definition.id !== "string" ||
        !definition.id ||
        ids.has(definition.id)
      ) {
        throw new Error("Invalid semantic column definition");
      }
      ids.add(definition.id);
    }
    return [...definitions].sort(
      (a, b) => (a.defaultOrder ?? 0) - (b.defaultOrder ?? 0),
    );
  }
  function normalizeOrder(definitions, saved) {
    const columns = ordered(definitions);
    const defaults = columns.map((column) => column.id);
    const known = new Set(defaults);
    const valid =
      Array.isArray(saved) &&
      saved.every((id) => typeof id === "string") &&
      new Set(saved).size === saved.length;
    const order = valid ? saved.filter((id) => known.has(id)) : [];
    for (const id of defaults) {
      if (!order.includes(id)) {
        order.push(id);
      }
    }
    const fixed = columns
      .filter((column) => column.fixed)
      .map((column) => column.id);
    return [...fixed, ...order.filter((id) => !fixed.includes(id))];
  }
  function applyDefaults(definitions, { order, hidden = [] } = {}) {
    const ranks = new Map(
      normalizeOrder(definitions, order).map((id, index) => [id, index]),
    );
    const hiddenIds = new Set(hidden);
    return definitions.map((column) => ({
      ...column,
      defaultOrder: ranks.get(column.id),
      defaultVisible: column.fixed === true || !hiddenIds.has(column.id),
    }));
  }
  function defaultVisible(definitions) {
    return definitions
      .filter((column) => column.fixed || column.defaultVisible !== false)
      .map((column) => column.id);
  }
  function projectVisible(definitions, order, visible) {
    const allowed = new Set(visible);
    return normalizeOrder(definitions, order).filter((id) => allowed.has(id));
  }
  function moveOrder(definitions, order, from, to, { after = false } = {}) {
    const next = normalizeOrder(definitions, order);
    const fixed = new Set(
      definitions.filter((column) => column.fixed).map((column) => column.id),
    );
    if (
      from === to ||
      fixed.has(from) ||
      !next.includes(from) ||
      !next.includes(to)
    ) {
      return next;
    }
    const rest = next.filter((id) => id !== from);
    rest.splice(rest.indexOf(to) + (after ? 1 : 0), 0, from);
    return normalizeOrder(definitions, rest);
  }
  function cellMap(row) {
    const cells = new Map();
    for (const cell of row.cells) {
      const id = cell.dataset.columnId;
      if (!id || cells.has(id)) {
        throw new Error("Missing or duplicate semantic cell ID");
      }
      cells.set(id, cell);
    }
    return cells;
  }
  function reorder(row, order) {
    const cells = cellMap(row);
    if (cells.size !== order.length || order.some((id) => !cells.has(id))) {
      throw new Error("Semantic table column mismatch");
    }
    if (order.some((id, index) => row.cells[index] !== cells.get(id))) {
      row.append(...order.map((id) => cells.get(id)));
    }
  }
  return Object.freeze({
    formatNumber,
    formatDeviceDays,
    normalizeOrder,
    applyDefaults,
    defaultVisible,
    projectVisible,
    moveOrder,
    cellMap,
    reorder,
  });
});
