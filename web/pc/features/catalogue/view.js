// One table and the existing shared controls; facts and preferences stay explicit.
(() => {
  "use strict";
  const node = (tag, text) => {
    const value = document.createElement(tag);
    if (text !== undefined) {
      value.textContent = String(text);
    }
    return value;
  };
  function create({ host, page, getSnapshot, commit, onOpen }) {
    if (
      !host ||
      !page ||
      typeof page.isActive !== "function" ||
      typeof getSnapshot !== "function" ||
      typeof commit !== "function" ||
      typeof onOpen !== "function"
    ) {
      throw new TypeError(
        "Catalogue view requires its explicit host and runtime callbacks",
      );
    }
    const Model = window.GuideCatalogueModel;
    const State = window.GuideCatalogueState;
    const Search = window.GuideSearchText;
    const definitions = State.columnDefinitions();
    const title = node("h2", "综合图鉴");
    const controls = node("div");
    const sourceHost = node("div");
    const typeHost = node("div");
    const searchLabel = node("label");
    const search = node("input");
    const scroll = node("div");
    const table = node("table");
    const group = node("colgroup");
    const head = node("thead");
    const heading = node("tr");
    const body = node("tbody");
    const empty = node("p");
    const headers = new Map();
    const releases = [];
    let disposed = false;
    let sourcePicker = null;
    let typePicker = null;
    let sourceChoices = "";
    let typeChoices = "";
    let projection = [];
    let lastCatalogue = null;
    let lastQueryKey = null;
    let lastDrawKey = null;
    let lastDrawQueryKey = null;
    let currentSnapshot = null;
    title.id = "catalogue-title";
    title.tabIndex = -1;
    host.classList.add("catalogue-view");
    host.setAttribute("aria-labelledby", title.id);
    controls.className = "catalogue-controls";
    controls.id = "catalogue-controls";
    sourceHost.className = "catalogue-source-control";
    typeHost.className = "catalogue-type-control";
    searchLabel.className = "catalogue-search-control";
    search.id = "catalogue-search";
    search.type = "search";
    search.placeholder = "搜索名称、类型、来源或说明";
    search.setAttribute("aria-label", "搜索综合图鉴");
    search.autocomplete = "off";
    searchLabel.append(node("span", "搜索"), search);
    controls.append(sourceHost, typeHost, searchLabel);
    scroll.className = "scroll catalogue-scroll";
    table.id = "catalogue-table";
    table.className = "fixed-table catalogue-table";
    table.setAttribute("aria-label", "综合图鉴");
    empty.className = "catalogue-empty";
    empty.setAttribute("role", "status");
    empty.textContent = "没有符合条件的内容，请调整来源、类型或搜索。";
    empty.hidden = true;
    for (const definition of definitions) {
      const col = node("col");
      const cell = node("th");
      const button = node("button", definition.label);
      const icon = node("span", "↕");
      col.dataset.columnId = cell.dataset.columnId = definition.id;
      col.style.width = definition.width + "px";
      cell.scope = "col";
      cell.dataset.sortKind = definition.kind;
      cell.setAttribute("aria-sort", "none");
      button.type = "button";
      button.className = "sort-button";
      icon.className = "sort-icon";
      button.append(icon);
      cell.append(button);
      group.append(col);
      heading.append(cell);
      headers.set(definition.id, cell);
    }
    head.append(heading);
    table.append(group, head, body);
    scroll.append(table);
    host.replaceChildren(title, controls, scroll, empty);
    const usable = () =>
      !disposed && page.isActive() && !host.closest("[hidden]");
    const snapshot = () => getSnapshot();
    const preferences = () =>
      State.normalize(snapshot().catalogue, snapshot().preferences);
    const listen = (target, type, callback) => {
      target.addEventListener(type, callback);
      releases.push(() => target.removeEventListener(type, callback));
    };
    function change(value) {
      if (!usable()) {
        return false;
      }
      commit(value);
      refresh();
      return true;
    }
    function changeFilters(value) {
      if (!usable()) {
        return;
      }
      change({ filters: value });
    }
    function picker(hostNode, label, options, read, write) {
      const element = window.GuideDevicePicker.create({
        items: options,
        label,
        presentation: "filter",
      });
      hostNode.replaceChildren(element);
      return window.GuideDevicePicker.mount(element, {
        label,
        emptyLabel: "未选择",
        selectedUnit: "类",
        onChange(id, checked) {
          if (!usable()) {
            return;
          }
          const values = new Set(read());
          if (checked) {
            values.add(id);
          } else {
            values.delete(id);
          }
          write([...values]);
        },
        onAction(action) {
          if (usable()) {
            write(action === "all" ? options.map((option) => option.id) : []);
          }
        },
      });
    }
    function syncChoices(catalogue) {
      const sourceKey = JSON.stringify(catalogue.sources);
      const typeKey = JSON.stringify(catalogue.types);
      if (sourceKey !== sourceChoices) {
        sourcePicker?.dispose();
        sourcePicker = picker(
          sourceHost,
          "来源",
          catalogue.sources,
          () => preferences().filters.sources,
          (sources) => changeFilters({ sources }),
        );
        sourceChoices = sourceKey;
      }
      if (typeKey !== typeChoices) {
        typePicker?.dispose();
        typePicker = picker(
          typeHost,
          "类型",
          catalogue.types,
          () => preferences().filters.types,
          (types) => changeFilters({ types }),
        );
        typeChoices = typeKey;
      }
    }
    function syncControls() {
      if (disposed) {
        return;
      }
      const state = preferences();
      sourcePicker?.update(state.filters.sources);
      typePicker?.update(state.filters.types);
      if (search.value !== state.filters.search) {
        search.value = state.filters.search;
      }
    }
    window.initReportTableSort(table, {
      onSort: (header, direction) =>
        change({
          sort: {
            key: header.dataset.columnId,
            direction: direction === "ascending" ? 1 : -1,
          },
        }),
    });
    const columns = window.initSemanticTableColumns({
      tables: [table],
      definitions,
      getOrder: () => preferences().columns,
      getVisible: () => preferences().visibleColumns,
      onSettings: (value) =>
        change({
          ...(Object.hasOwn(value, "order") ? { columns: value.order } : {}),
          ...(Object.hasOwn(value, "visible")
            ? { visibleColumns: value.visible }
            : {}),
        }),
    });
    const pagination = window.GuideTablePagination.mount({
      table,
      isActive: usable,
      onPage: () => draw(),
    });
    const groups = window.GuidePcPresentation.controlGroups({
      host: controls,
      page,
      groups: [
        {
          id: "filters",
          nodes: [sourceHost, typeHost, searchLabel],
          resetId: "catalogue",
          reset() {
            if (!usable()) {
              return;
            }
            const next = State.resetFilters(
              snapshot().catalogue,
              preferences(),
            );
            change({ filters: next.filters });
          },
        },
      ],
    });
    groups.elements.filters.classList.add("catalogue-filter-group");
    listen(search, "input", () => changeFilters({ search: search.value }));
    listen(body, "click", (event) => {
      const button = event.target.closest("[data-catalogue-open]");
      if (!button || !body.contains(button) || !usable()) {
        return;
      }
      const row = projection.find(
        (row) => row.key === button.dataset.catalogueOpen,
      );
      if (row) {
        onOpen(row.detailReference, { trigger: button });
      }
    });
    function draw() {
      if (!usable() || !currentSnapshot) {
        return;
      }
      const state = State.normalize(
        currentSnapshot.catalogue,
        currentSnapshot.preferences,
      );
      const range = pagination.current();
      const drawKey = JSON.stringify([
        range.page,
        state.sort,
        state.columns,
        state.visibleColumns,
        state.filters.search,
      ]);
      if (lastDrawKey === drawKey && lastDrawQueryKey === lastQueryKey) {
        columns.refresh();
        window.checkReportTable?.(table);
        return;
      }
      const fragment = document.createDocumentFragment();
      for (const record of range.rows) {
        const row = node("tr");
        row.dataset.catalogueRow = record.key;
        row.dataset.catalogueNativeKind = record.nativeReference.kind;
        row.dataset.catalogueNativeId = record.nativeReference.id;
        for (const definition of definitions) {
          const cell = node("td");
          const value = definition.getValue(record);
          cell.dataset.columnId = definition.id;
          cell.dataset.sortValue = value;
          if (definition.id === "name") {
            const button = node("button");
            const label = node("span");
            button.type = "button";
            button.className = "catalogue-name";
            button.dataset.catalogueOpen = record.key;
            button.dataset.catalogueDetailReference = JSON.stringify(
              record.detailReference,
            );
            button.setAttribute("aria-haspopup", "dialog");
            label.dataset.guideNamePrimary = "";
            Search.append(label, value, state.filters.search);
            button.append(label);
            cell.append(button);
            const visibleTexts = definitions
              .filter((column) => state.visibleColumns.includes(column.id))
              .map((column) => column.getValue(record));
            const match = Search.matchContext(
              definitions.map((column) => column.getValue(record)),
              state.filters.search,
              visibleTexts,
            );
            Search.appendContext(cell, match, state.filters.search);
          } else {
            Search.append(cell, value, state.filters.search);
          }
          row.append(cell);
        }
        fragment.append(row);
      }
      body.replaceChildren(fragment);
      for (const [id, header] of headers) {
        const active = state.sort.key === id;
        header.setAttribute(
          "aria-sort",
          active
            ? state.sort.direction === 1
              ? "ascending"
              : "descending"
            : "none",
        );
        header.querySelector(".sort-icon").textContent = active
          ? state.sort.direction === 1
            ? "▲"
            : "▼"
          : "↕";
      }
      empty.hidden = projection.length > 0;
      pagination.refresh();
      columns.refresh();
      window.fitReportTable?.(table, { preserve: true });
      lastDrawKey = drawKey;
      lastDrawQueryKey = lastQueryKey;
    }
    function refresh() {
      if (!usable()) {
        return;
      }
      const current = snapshot();
      if (
        !current ||
        !current.catalogue ||
        !Number.isSafeInteger(current.revision) ||
        typeof current.contextKey !== "string"
      ) {
        throw new TypeError("Current catalogue runtime snapshot required");
      }
      currentSnapshot = current;
      syncChoices(current.catalogue);
      syncControls();
      const state = State.normalize(current.catalogue, current.preferences);
      const queryKey = JSON.stringify([current.contextKey, state.filters]);
      const sortKey = JSON.stringify(state.sort);
      if (
        current.catalogue !== lastCatalogue ||
        queryKey !== lastQueryKey ||
        sortKey !== JSON.stringify(lastSort)
      ) {
        projection = Model.query(current.catalogue, state);
        lastCatalogue = current.catalogue;
        lastQueryKey = queryKey;
        lastSort = state.sort;
        lastDrawKey = null;
      }
      pagination.update({ records: projection, queryKey, sort: state.sort });
      draw();
      groups.refresh();
    }
    let lastSort = null;
    return Object.freeze({
      refresh,
      deactivate() {
        if (disposed) {
          return;
        }
        sourcePicker?.close();
        typePicker?.close();
        columns.close();
        pagination.deactivate();
      },
      dispose() {
        if (disposed) {
          return;
        }
        disposed = true;
        groups.dispose();
        sourcePicker?.dispose();
        typePicker?.dispose();
        columns.dispose();
        pagination.dispose();
        window.ReportTableSort?.dispose(table);
        for (const release of releases) {
          release();
        }
        projection = [];
        currentSnapshot = lastCatalogue = null;
        host.replaceChildren();
        host.classList.remove("catalogue-view");
        host.removeAttribute("aria-labelledby");
      },
    });
  }
  window.GuideCatalogueView = Object.freeze({ create });
})();
