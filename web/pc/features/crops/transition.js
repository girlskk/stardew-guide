// Lazy crop transition presentation; membership/query/order come from CropApplication.
(() => {
  "use strict";
  const P = window.CropPage;
  const definitions = window.CropColumns.definitions("transition");
  const el = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text !== undefined) {
      node.textContent = text;
    }
    if (cls) {
      node.className = cls;
    }
    return node;
  };
  window.mountSeasonTransition = (host, season) => {
    if (
      !host ||
      host.dataset.role !== "transition-host" ||
      host.dataset.season !== season ||
      !["spring", "summer", "fall", "winter", "all"].includes(season) ||
      host.children.length ||
      P.isDisposed()
    ) {
      throw new Error("Expected a current empty transition host");
    }
    host.classList.add("season-transition");
    const bar = el("div", undefined, "planting-controls transition-controls");
    bar.dataset.role = "planting-controls";
    bar.dataset.tableRole = "transition";
    const searchHost = el("span");
    searchHost.dataset.role = "planting-search-host";
    const search = el("input", undefined, "transition-search");
    search.type = "search";
    search.placeholder = "搜索作物、种子获取方式";
    search.setAttribute("aria-label", "搜索换季作物");
    searchHost.append(search);
    bar.append(searchHost);
    host.append(bar);
    const rows = new Map();
    const pickers = P.createQueryPickers(bar, {
      onChange: (field, ids) => P.commit({ transition: { [field]: ids } }),
    });
    const status = el("output", "", "transition-filter-status");
    status.setAttribute("aria-live", "polite");
    host.append(status);
    const seasonControl = window.GuideCropSeasonFilters.mount({
      bar,
      kind: "route",
      view: "planting",
      read: () => season,
      onChange: (value) => {
        seasonControl.navigate(value);
      },
      isActive: P.isActive,
    });
    const fields = [...window.CropPlantingState.queryFields, "search"];
    const filterChange = (value) =>
      Object.fromEntries(fields.map((field) => [field, value[field]]));
    const controlGroups = window.GuidePcPresentation.controlGroups({
      host: bar,
      page: P,
      groups: [
        {
          id: "filters",
          nodes: [...bar.children],
          resetId: "crops:transition",
          reset() {
            if (!P.isActive()) {
              return;
            }
            const change = filterChange(
              window.CropPlantingState.defaults(P.catalogue).transition,
            );
            P.commit({ transition: change });
            if (season !== "all") {
              seasonControl.navigate("all");
            }
          },
        },
      ],
    });
    const scroll = el("div", undefined, "scroll");
    const table = el("table", undefined, "fixed-table transition-table");
    const colgroup = el("colgroup");
    const head = el("thead");
    const header = el("tr");
    const body = el("tbody");
    table.id = "transition-table-" + season;
    table.dataset.columnGroup = "transition";
    table.dataset.plantingTableRole = "transition";
    for (const column of definitions) {
      const col = el("col");
      col.dataset.columnId = column.id;
      col.style.width = column.width + "px";
      colgroup.append(col);
      const th = el("th");
      th.scope = "col";
      th.dataset.columnId = column.id;
      th.dataset.columnKind = column.kind;
      th.dataset.columnUnit = column.unit || "";
      th.dataset.columnFixed = String(column.fixed);
      th.dataset.sortKind = column.kind;
      th.setAttribute("aria-sort", "none");
      const button = el("button", undefined, "sort-button");
      button.type = "button";
      button.append(
        document.createTextNode(column.label + " "),
        el("span", "↕", "sort-icon"),
      );
      th.append(button);
      header.append(th);
    }
    head.append(header);
    table.append(colgroup, head, body);
    table.style.minWidth =
      definitions.reduce((sum, column) => sum + column.width, 0) + "px";
    scroll.append(table);
    host.append(scroll);
    let dirty = true;
    const pagination = window.GuideTablePagination.mount({
      table,
      isActive: P.isActive,
      onPage() {
        dirty = true;
        renderPending();
      },
    });
    function restore(value) {
      pickers.update(value);
      search.value = value.search;
      seasonControl.refresh();
    }
    function renderPending() {
      if (!dirty || !P.visible(table)) {
        return;
      }
      const result = P.query("transition", season);
      const { sort: unused, ...filters } = P.preferences().transition;
      const range = pagination.update({
        records: result.rows,
        queryKey: JSON.stringify([season, filters, P.conditions()]),
        sort: result.sort,
      });
      const searchQuery = filters.search;
      const shown = new Set();
      const ordered = [];
      for (const record of range.rows) {
        let item = rows.get(record.id);
        if (!item) {
          const row = el("tr");
          const cells = new Map();
          row.dataset.plantId = record.plantingId;
          row.dataset.originalOrder = String(record.originalOrder);
          for (const column of definitions) {
            const cell = el("td");
            cell.dataset.columnId = column.id;
            cells.set(column.id, cell);
            row.append(cell);
          }
          item = { row, cells };
          rows.set(record.id, item);
        }
        for (const column of definitions) {
          const cell = item.cells.get(column.id);
          const value = column.getValue(record);
          cell.dataset.sortValue = value == null ? "" : String(value);
          if (column.id === "acquisition") {
            cell.className = "transition-source";
            cell.replaceChildren(
              window.GuidePlantAcquisition.createCell(
                record.plantingId,
                record.acquisitionEntry,
                [],
                searchQuery,
              ),
            );
          } else {
            const text =
              record.display[column.id] ?? column.format(value, record);
            if (column.id === "name") {
              const primary = window.GuideCropDetails.createItemName(
                { id: "(O)" + record.itemId, quality: 0, preserve: null },
                text,
                searchQuery,
              );
              primary.dataset.guideNamePrimary = "";
              const label = el("small", undefined, "crop-unlock-label");
              window.GuideSearchText.append(
                label,
                record.unlockLabel,
                searchQuery,
              );
              label.dataset.guideNameMeta = "";
              label.title = record.purchaseSummary;
              cell.replaceChildren(primary, label);
              window.GuideSearchText.appendContext(
                cell,
                record.searchMatchText,
                searchQuery,
              );
            } else {
              window.GuideSearchText.set(cell, text, searchQuery);
            }
          }
        }
        item.row.hidden = false;
        shown.add(record.id);
        ordered.push(item.row);
      }
      for (const [id, item] of rows) {
        if (!shown.has(id)) {
          item.row.hidden = true;
        }
      }
      body.append(
        ...ordered,
        ...[...rows]
          .filter(([id]) => !shown.has(id))
          .map(([, item]) => item.row),
      );
      for (const [id, th] of window.GuideSemanticColumns.cellMap(header)) {
        const active = id === result.sort.key;
        th.setAttribute("aria-sort", active ? result.sort.direction : "none");
        th.querySelector(".sort-icon").textContent = active
          ? result.sort.direction === "ascending"
            ? "▲"
            : "▼"
          : "↕";
      }
      status.textContent = result.empty
        ? "没有符合当前筛选条件的换季作物，请调整筛选或搜索。"
        : "";
      dirty = false;
      window.initCropTableColumns([table]);
      window.refreshCropRowHighlight?.(table);
    }
    P.bind(search, "input", () =>
      P.commit({ transition: { search: search.value } }),
    );
    window.initReportTableSort(table, {
      onSort: (th, direction) => {
        if (P.isActive()) {
          P.commit({
            transition: { sort: { key: th.dataset.columnId, direction } },
          });
        }
      },
    });
    window.initCropTableColumns([table]);
    P.register({
      render() {
        restore(P.preferences().transition);
        dirty = true;
        renderPending();
      },
      deactivate() {
        pagination.deactivate();
        pickers.close();
      },
      dispose() {
        pagination.dispose();
        controlGroups.dispose();
        seasonControl.dispose();
        pickers.dispose();
        rows.clear();
        window.ReportTableSort?.dispose(table);
      },
    });
    P.watch(renderPending);
    return Object.freeze({ table });
  };
})();
