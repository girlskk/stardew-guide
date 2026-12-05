// Apply declared semantic widths to currently projected crop columns.
(() => {
  const catalogue = window.GuideEffectiveInput.validate(window.GuideCropInput)
    .facts.catalogue;
  document
    .querySelectorAll(
      'table[data-planting-table-role="seasonal"],table[data-planting-table-role="comparison"]',
    )
    .forEach((table) => {
      const definitions = new Map(
        window.CropColumns.definitions(table.dataset.plantingTableRole, {
          devices: catalogue.devices,
        }).map((column) => [column.id, column]),
      );
      let total = 0;
      for (const col of table.querySelectorAll("colgroup > col")) {
        const definition = definitions.get(col.dataset.columnId);
        if (!definition) {
          throw new Error(
            "Missing crop semantic width: " + col.dataset.columnId,
          );
        }
        col.style.width = definition.width + "px";
        total += definition.width;
      }
      table.style.minWidth = total + "px";
    });
})();
