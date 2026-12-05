// DOM adapter for the captured-content projection; route bodies stay inert until opened.
(() => {
  "use strict";
  const input = window.GuideEffectiveInput.validate(window.GuideCropInput);
  const projection = input.facts;
  const { context, view } = input;

  const money = (n) => window.GuideSemanticColumns.formatNumber(n, "g");
  const node = (tag, text) => {
    const value = document.createElement(tag);
    if (text !== undefined) {
      value.textContent = text;
    }
    return value;
  };
  function fallbackRow(fallback) {
    const record = projection.registry[fallback.recordId];
    const row = node("tr");
    const pack = projection.catalogue.plants.find(
      (plant) => plant.id === record.plantingId,
    )?.pack;
    const sourceLabel = projection.catalogue.sources.find(
      (source) => source.id === pack,
    )?.label;
    if (typeof sourceLabel !== "string" || !sourceLabel.trim()) {
      throw new Error("Missing processing fallback native source " + pack);
    }
    const values = [
      ["name", fallback.name],
      ["products", "—"],
      ["source", sourceLabel],
      ["device", "无加工路线"],
      ["raw", money(record.rawPrices.artisan)],
      ["sale", "—"],
      ["gain", "—"],
      ["efficiency", "—"],
      ["recipe", "未选择可显示的加工路线"],
      ["batch-input", "—"],
      ["batch-output", "—"],
      ["duration", "—"],
      ["device-acquisition", "无需设备"],
    ];
    for (const [column, value] of values) {
      const cell = node("td", value);
      cell.dataset.columnId = column;
      if (column === "name") {
        const marker = node("span");
        marker.className = "priority-record";
        marker.dataset.recordId = String(fallback.recordId);
        cell.prepend(marker);
      }
      row.append(cell);
    }
    return row;
  }
  function projectRouteRows(sectionId, body) {
    if (!context.partial) {
      return;
    }
    const instructions = view.routeRows[sectionId];
    if (!instructions) {
      throw new Error(
        "Missing explicit content route projection: " + sectionId,
      );
    }
    const kept = new Set(instructions.recordIds);
    const fallbacks = new Map(
      instructions.fallbacks.map((value) => [value.sourceRecordId, value]),
    );
    const seen = [];
    for (const row of [...body.rows]) {
      const marker = row.querySelector(".priority-record[data-record-id]");
      const value = marker?.dataset.recordId;
      if (!/^(0|[1-9][0-9]*)$/.test(value || "")) {
        throw new Error("Missing explicit processing content row identity");
      }
      const id = Number(value);
      if (kept.has(id)) {
        seen.push(id);
        continue;
      }
      const fallback = fallbacks.get(id);
      if (fallback) {
        const replacement = fallbackRow(fallback);
        body.insertBefore(replacement, row);
        seen.push(fallback.recordId);
      }
      row.remove();
    }
    if (
      seen.length !== instructions.recordIds.length ||
      seen.some((id, index) => id !== instructions.recordIds[index])
    ) {
      throw new Error(
        "Processing content rows differ from explicit route index: " +
          sectionId,
      );
    }
  }
  window.GuideCropContent = Object.freeze({ projectRouteRows });
  if (!context.partial) {
    return;
  }
  function filterNodes(root = document) {
    for (const value of root.querySelectorAll("[data-plant-id]")) {
      if (!view.plantIds.has(value.dataset.plantId)) {
        value.remove();
      }
    }
    for (const value of root.querySelectorAll("[data-content-packs]")) {
      if (
        !context.requires(value.dataset.contentPacks.split(",").filter(Boolean))
      ) {
        value.remove();
      }
    }
  }
  if (projection.methods) {
    const allowedMethods = new Set([
      "best",
      ...projection.methods.selectionDevices.map((device) => device.id),
    ]);
    for (const table of document.querySelectorAll("table[data-machine-ids]")) {
      const ids = JSON.parse(table.dataset.machineIds);
      const remove = new Set(ids.filter((id) => !allowedMethods.has(id)));
      for (const cell of table.querySelectorAll("[data-column-id]")) {
        if (remove.has(cell.dataset.columnId)) {
          cell.remove();
        }
      }
      table.dataset.machineIds = JSON.stringify(
        ids.filter((id) => allowedMethods.has(id)),
      );
    }
  }
  if (projection.registry && projection.index) {
    for (const option of document.querySelectorAll(
      ".priority-machine-option",
    )) {
      if (!view.machineIds.has(option.value)) {
        option.closest("label").remove();
      }
    }
  }
  filterNodes();
})();
