// Processing runtime and presentation; all querying/recommendations use ProcessingApplication.
(() => {
  "use strict";
  const input = window.GuideEffectiveInput.validate(window.GuideCropInput);
  const S = window.ProcessingState;
  const sharedData = window.processingReportData;
  const visibility = window.reportVisibility;
  const catalogue = input.facts.catalogue;
  const application = window.ProcessingApplication.create({ input });
  const storage = window.ProcessingStorage.create({
    storage: {
      getItem: (key) => localStorage.getItem(key),
      setItem: (key, value) => localStorage.setItem(key, value),
    },
    data: catalogue,
    state: S,
  });
  const releases = [];
  const controllers = [];
  const main = document.querySelector("main");
  let rowSources;
  function readRouteRows(template) {
    if (!rowSources) {
      const declaration = document.getElementById("priority-row-manifest");
      const carrier = document.getElementById("priority-row-sources");
      if (
        !declaration ||
        !carrier ||
        carrier.getAttribute("type") !== "text/plain"
      ) {
        throw new Error("Missing processing row sources");
      }
      const manifest = JSON.parse(declaration.textContent);
      const source = carrier.textContent;
      if (
        !manifest ||
        Object.keys(manifest).sort().join("|") !==
          "newline|ranges|sourceId|unit" ||
        manifest.sourceId !== "priority-row-sources" ||
        manifest.unit !== "utf16-code-unit" ||
        manifest.newline !== "LF" ||
        !Array.isArray(manifest.ranges) ||
        source.includes("\r")
      ) {
        throw new Error("Invalid processing row manifest");
      }
      let end = 0;
      for (const [index, range] of manifest.ranges.entries()) {
        if (
          !Array.isArray(range) ||
          range.length !== 2 ||
          !range.every(Number.isSafeInteger) ||
          range[0] !== end + (index ? 1 : 0) ||
          range[1] <= 0 ||
          range[0] + range[1] > source.length ||
          (index && source[end] !== "\n")
        ) {
          throw new Error("Invalid processing row range " + index);
        }
        end = range[0] + range[1];
      }
      if (end !== source.length) {
        throw new Error("Incomplete processing row sources");
      }
      rowSources = { source, ranges: manifest.ranges };
    }
    const ids = JSON.parse(template.textContent);
    if (!Array.isArray(ids)) {
      throw new Error("Invalid processing seasonal row IDs");
    }
    return ids
      .map((id) => {
        if (!Number.isSafeInteger(id) || id < 0 || !rowSources.ranges[id]) {
          throw new Error("Missing processing row source " + id);
        }
        const [start, length] = rowSources.ranges[id];
        return rowSources.source.slice(start, start + length);
      })
      .join("");
  }
  const bind = (target, type, callback) => {
    target.addEventListener(type, callback);
    releases.push(() => target.removeEventListener(type, callback));
  };
  let preferences = S.defaults(catalogue);
  let conditions = window.GuideConditions.defaults();
  let lifecycle;
  const commit = (change) =>
    lifecycle.updatePreferences((value) => S.patch(catalogue, value, change));
  const fmt = (value) => window.GuideSemanticColumns.formatNumber(value, "g");
  const saveNote = document.createElement("p");
  const readNote = document.createElement("p");
  for (const [note, id, text] of [
    [
      saveNote,
      "processing-save-status",
      "加工条件未能保存；本次页面仍使用当前选择。",
    ],
    [
      readNote,
      "processing-read-status",
      "加工条件未能读取；本次页面保留当前选择，首次使用采用默认值。",
    ],
  ]) {
    note.id = id;
    note.setAttribute("role", "status");
    note.className = "note";
    note.textContent = text;
    note.hidden = true;
    main.before(note);
  }
  const syncStatus = () => {
    saveNote.hidden = !storage.isUnsaved();
    readNote.hidden = !storage.isReadFailed();
  };
  for (const section of document.querySelectorAll(".priority-section")) {
    const table = section.querySelector("table");
    const body = table.tBodies[0];
    const heads = window.GuideSemanticColumns.cellMap(table.tHead.rows[0]);
    const rack = section.querySelector(".priority-rack");
    const search = section.querySelector(".priority-search");
    const criterion = section.querySelector(".priority-criterion");
    const bestOnly = section.querySelector(".priority-best-only");
    const picker = section.querySelector(".machine-picker");
    const filterPickers = [];
    const season = section.dataset.season;
    const bar = section.querySelector(".priority-controls");
    let seasonControl;
    let controlGroups;
    let bindings = null;
    let dirty = true;
    let projection;
    let projectionRevision;
    let renderedRoutes = null;
    let renderedCriterion;
    const getProjection = () => {
      if (projectionRevision !== lifecycle.current().revision) {
        projection = application.query({
          sectionId: section.id,
          preferences,
          conditions,
        });
        projectionRevision = lifecycle.current().revision;
      }
      return projection;
    };
    function syncFilterPickers() {
      if (!filterPickers.length) {
        const controls = section.querySelector(".priority-controls");
        for (const [field, label, className] of [
          ["sources", "来源", "priority-source-picker"],
          ["kinds", "种植类型", "priority-kind-picker"],
          ["produceTypes", "果实类型", "priority-produce-type-picker"],
        ]) {
          const element = window.GuideDevicePicker.create({
            items: catalogue[field],
            label,
            presentation: "filter",
            className,
          });
          element.classList.remove("machine-picker");
          element.dataset.processingFilter = field;
          if (field === "sources") {
            controls.prepend(element);
          } else {
            criterion.closest("label").before(element);
          }
          const view = window.GuideDevicePicker.mount(element, {
            label,
            emptyLabel: "未选择",
            selectedUnit: "项",
            onChange: (id, checked) => {
              const state = preferences;
              const ids = new Set(state.filters[field]);
              if (checked) {
                ids.add(id);
              } else {
                ids.delete(id);
              }
              commit({ filters: { [field]: [...ids] } });
            },
            onAction: (action) =>
              commit({
                filters: {
                  [field]:
                    action === "all"
                      ? catalogue[field].map((item) => item.id)
                      : [],
                },
              }),
          });
          filterPickers.push({ field, view });
        }
      }
      const state = preferences;
      for (const { field, view } of filterPickers) {
        view.update(state.filters[field]);
      }
    }
    const getColumnSettings = (action) => {
      const current = getProjection();
      return {
        visible: S.matrixVisibility(
          catalogue,
          preferences,
          current.selectedDevices.map((device) => device.id),
          current.usedDeviceIds,
          action,
        ),
      };
    };
    table.id ||= section.id + "-routes";
    const pagination = window.GuideTablePagination.mount({
      table,
      isActive: () => lifecycle?.isActive() === true,
      onPage() {
        dirty = true;
        refreshVisible();
      },
    });
    const comparison = window.createProcessingComparison({
      section,
      table,
      getProjection,
      getPreferences: () => preferences,
      getColumnSettings,
      commit,
      onViewChange: () => refreshVisible(),
    });
    function productCell(cell, record, query) {
      cell.replaceChildren();
      for (const product of record.products) {
        const line = document.createElement("div");
        const button = document.createElement("button");
        const metaLine = document.createElement("div");
        const meta = document.createElement("small");
        button.type = "button";
        button.className = "plant-acquisition-link processing-product-link";
        button.dataset.productId = product.itemId;
        button.dataset.productQuality = String(product.quality);
        button.dataset.productCount = String(product.count);
        button.dataset.productPreserve =
          product.preserve === null ? "" : product.preserve;
        button.dataset.productRole = product.role;
        button.title = "查看" + product.label + "的加工产物详情";
        window.GuideSearchText.append(
          button,
          window.GuideProcessingAtlas.productLabel(product),
          query,
        );
        window.GuideSearchText.append(
          meta,
          "每份原料 " +
            window.GuideSemanticColumns.formatNumber(product.count) +
            " 份" +
            (product.role === "coproduct" ? "；副产物" : ""),
          query,
        );
        button.addEventListener("click", () =>
          comparison.openProduct(record, product, button),
        );
        metaLine.append(meta);
        line.append(button, metaLine);
        cell.append(line);
      }
      if (!cell.childNodes.length) {
        cell.textContent = "—";
      }
    }
    const columnController = window.initSemanticTableColumns({
      tables: [table],
      definitions: S.routeColumns,
      getOrder: () => preferences.routeOrder,
      getVisible: () => preferences.visibleColumns.routes,
      onSettings: (change) =>
        commit({
          ...("order" in change ? { routeOrder: change.order } : {}),
          ...("visible" in change
            ? { visibleColumns: { routes: change.visible } }
            : {}),
        }),
    });
    window.initReportTableSort(table, {
      onSort: (header, direction) =>
        commit({
          sorts: {
            routes: {
              key: header.dataset.columnId,
              direction: direction === "ascending" ? 1 : -1,
            },
          },
        }),
    });
    function attachRows() {
      const pending = new Map();
      for (const record of getProjection().records) {
        const entries = pending.get(record.id) || [];
        entries.push(record);
        pending.set(record.id, entries);
      }
      bindings = [];
      for (const row of body.rows) {
        const source = sharedData.readRecord(
          row.querySelector(".priority-record"),
        );
        const record = pending.get(source.id)?.shift();
        if (!record) {
          throw new Error("Unmatched processing route " + source.id);
        }
        row.dataset.recordId = source.id;
        row.dataset.plantingId = source.plantingId;
        row.dataset.originalOrder = String(record.originalOrder);
        const cells = window.GuideSemanticColumns.cellMap(row);
        const name = cells.get("name");
        const primary = window.createProcessingIngredientName(
          source.plantingId,
          record.cropName,
          "",
          source.itemId,
        );
        const marker = name.querySelector(".priority-record");
        name.replaceChildren(primary, ...(marker ? [marker] : []));
        bindings.push({ row, cells, id: source.id });
      }
      if ([...pending.values()].some((values) => values.length)) {
        throw new Error("Processing route rows differ");
      }
    }
    function ensureRouteRows() {
      if (
        comparison.isCompare() ||
        (visibility && !visibility.isVisible(section))
      ) {
        return;
      }
      const template = document.getElementById("priority-route-" + section.id);
      if (template) {
        body.innerHTML = readRouteRows(template);
        window.GuideCropContent?.projectRouteRows(section.id, body);
        template.remove();
        table.dataset.routeRowsLoaded = "true";
        attachRows();
      } else if (!bindings) {
        attachRows();
      }
    }
    if (visibility) {
      releases.push(
        visibility.register(() => {
          if (lifecycle.isActive()) {
            ensureRouteRows();
          }
        }, -35),
      );
    }
    function restore() {
      const state = preferences;
      rack.value = state.filters.rack;
      criterion.value = state.filters.criterion;
      search.value = state.filters.search;
      bestOnly.checked = state.filters.bestOnly;
      deviceView.update(
        new Set(
          Object.entries(state.devices)
            .filter(([, value]) => value)
            .map(([id]) => id),
        ),
      );
      if (filterPickers.length) {
        syncFilterPickers();
      }
      seasonControl?.refresh();
    }
    function refreshVisible() {
      if (
        !lifecycle?.isActive() ||
        (visibility && !visibility.isVisible(section))
      ) {
        return;
      }
      syncFilterPickers();
      if (comparison.isCompare()) {
        comparison.refresh();
        return;
      }
      if (!dirty) {
        return;
      }
      ensureRouteRows();
      const result = getProjection();
      const range = pagination.update({
        records: result.routes,
        queryKey: JSON.stringify([
          section.id,
          preferences.filters,
          result.renderKey,
        ]),
        sort: result.routeSort,
      });
      const searchQuery = preferences.filters.search;
      if (
        result.routes === renderedRoutes &&
        result.criterion === renderedCriterion &&
        range.page === table.dataset.processingPage * 1
      ) {
        columnController.refresh();
        dirty = false;
        return;
      }
      const queues = new Map();
      for (const binding of bindings) {
        const queue = queues.get(binding.id) || [];
        queue.push(binding);
        queues.set(binding.id, queue);
      }
      const ordered = [];
      for (const record of range.rows) {
        const binding = queues.get(record.id)?.shift();
        if (!binding) {
          throw new Error("Missing processing row projection " + record.id);
        }
        const { row, cells } = binding;
        if (
          binding.record !== record ||
          binding.criterion !== result.criterion ||
          binding.searchQuery !== searchQuery
        ) {
          row.classList.toggle("priority-recommended", record.recommended);
          let badge = cells.get("name").querySelector(".priority-best-badge");
          if (!badge) {
            badge = document.createElement("span");
            badge.className = "priority-best-badge";
            badge.dataset.guideNameMeta = "";
            cells.get("name").append(badge);
            if (record.seasonText) {
              const label = document.createElement("small");
              label.className = "crop-season-label";
              label.dataset.guideNameMeta = "";
              label.textContent = record.seasonText;
              cells.get("name").append(label);
            }
          }
          badge.hidden = !record.recommended;
          badge.textContent =
            (result.criterion === "efficiency"
              ? "每设备日增值最高"
              : result.criterion === "gain"
                ? "加工增值最高"
                : "成品售价最高") +
            (record.recommendationTied ? "（并列）" : "");
          for (const definition of result.routeDefinitions) {
            const cell = cells.get(definition.id);
            const value = definition.getValue(record);
            cell.dataset.sortValue = value == null ? "" : String(value);
            if (definition.id === "name") {
              window.GuideSearchText.set(
                cell.querySelector("[data-guide-name-primary]"),
                record.cropName,
                searchQuery,
              );
              cell.querySelector(".guide-search-match-context")?.remove();
              window.GuideSearchText.appendContext(
                cell,
                record.searchMatchText,
                searchQuery,
              );
            } else if (definition.id === "products") {
              productCell(cell, record, searchQuery);
            } else if (definition.id === "recipe") {
              const action = document.createElement("button");
              action.type = "button";
              action.className = "plant-acquisition-link";
              action.dataset.processingRoute = record.id;
              window.GuideSearchText.append(
                action,
                definition.format(value, record),
                searchQuery,
              );
              action.addEventListener("click", () =>
                comparison.openRoute(record, action),
              );
              cell.replaceChildren(action);
            } else if (["device", "source"].includes(definition.id)) {
              window.GuideSearchText.set(
                cell,
                definition.format(value, record),
                searchQuery,
              );
            } else if (definition.id === "device-acquisition") {
              cell.replaceChildren(
                ...record.data.machineIds.flatMap((id, index) => {
                  const button = document.createElement("button");
                  button.type = "button";
                  button.className = "device-acquisition-link";
                  button.dataset.device = id;
                  window.GuideSearchText.append(
                    button,
                    sharedData.deviceAcquisition[id]?.summary || "待补充",
                    searchQuery,
                  );
                  return [
                    ...(index ? [document.createTextNode(" → ")] : []),
                    button,
                  ];
                }),
              );
              if (!record.data.machineIds.length) {
                cell.textContent = "无需设备";
              }
            }
            if (["raw", "sale", "gain", "efficiency"].includes(definition.id)) {
              const primary = document.createElement("span");
              primary.dataset.guideNumberPrimary = "";
              primary.textContent = definition.format(value);
              cell.replaceChildren(primary);
            }
            if (["batch-input", "batch-output"].includes(definition.id)) {
              cell.textContent = definition.format(value, record);
            }
            if (definition.id === "duration") {
              cell.textContent =
                record.timings
                  .map(
                    (step) =>
                      window.GuideSemanticColumns.formatDeviceDays(
                        step.days > 0
                          ? step.days
                          : step.minutes == null
                            ? null
                            : step.minutes / 1600,
                      ) +
                      (step.bulk
                        ? "（次晨批量完成，非每件一天）"
                        : step.days === 1
                          ? "（次晨，每批）"
                          : "") +
                      (step.machine === "Cornucopia_DryingRack"
                        ? "；室外雨天停机"
                        : ""),
                  )
                  .join(" → ") || "—";
            }
          }
          const sales = cells.get("sale");
          sales.title =
            "成品售价 " +
            fmt(record.sale) +
            "g/原料（未扣成本）；辅料成本 " +
            fmt(record.auxiliaryCost) +
            "g/原料；加工增值 " +
            fmt(record.gain) +
            "g/原料（已扣辅料与原料直售价）";
          if (record.auxiliaryCost > 0) {
            const label = document.createElement("small");
            label.className = "processing-matrix-cost";
            label.dataset.guideNumberSecondary = "";
            label.textContent =
              "辅料 " + fmt(record.auxiliaryCost) + "g/原料（计入增值）";
            sales.append(label);
          }
          binding.record = record;
          binding.criterion = result.criterion;
          binding.searchQuery = searchQuery;
        }
        ordered.push(row);
      }
      const shown = new Set(ordered);
      const next = [
        ...ordered,
        ...bindings
          .filter((binding) => !shown.has(binding.row))
          .map((binding) => binding.row),
      ];
      for (const binding of bindings) {
        const hidden = !shown.has(binding.row);
        if (binding.row.hidden !== hidden) {
          binding.row.hidden = hidden;
        }
      }
      if (next.some((row, index) => body.rows[index] !== row)) {
        body.append(...next);
      }
      for (const [id, header] of heads) {
        const active = id === result.routeSort.key;
        const direction = active
          ? result.routeSort.direction === 1
            ? "ascending"
            : "descending"
          : "none";
        if (header.getAttribute("aria-sort") !== direction) {
          header.setAttribute("aria-sort", direction);
        }
        const icon = header.querySelector(".sort-icon");
        const glyph = active
          ? result.routeSort.direction === 1
            ? "▲"
            : "▼"
          : "↕";
        if (icon && icon.textContent !== glyph) {
          icon.textContent = glyph;
        }
      }
      section.querySelector(".priority-status").textContent = [
        !result.selectedDevices.length
          ? "请勾选至少一种设备。"
          : !result.emptyRoutes
            ? ""
            : "没有符合当前条件的路线，请调整设备、筛选或搜索。",
        result.conditionNote,
      ]
        .filter(Boolean)
        .join(" ");
      renderedRoutes = result.routes;
      renderedCriterion = result.criterion;
      table.dataset.processingPage = String(range.page);
      table.dataset.processingTotal = String(range.total);
      columnController.refresh();
      dirty = false;
    }
    for (const [input, key, event] of [
      [rack, "rack", "change"],
      [criterion, "criterion", "change"],
      [bestOnly, "bestOnly", "change"],
      [search, "search", "input"],
    ]) {
      bind(input, event, () => {
        const patch = {
          filters: {
            [key]: input.type === "checkbox" ? input.checked : input.value,
          },
        };
        if (key === "criterion") {
          patch.sorts = {
            matrix: { key: "best", direction: -1 },
            routes: {
              key:
                input.value === "efficiency"
                  ? "efficiency"
                  : input.value === "gain"
                    ? "gain"
                    : "sale",
              direction: -1,
            },
          };
        }
        commit(patch);
      });
    }
    const deviceView = window.GuideDevicePicker.mount(picker, {
      onChange: (id, checked) => {
        if (lifecycle.isActive()) {
          commit({ devices: { [id]: checked } });
        }
      },
      onAction: (action) => {
        if (lifecycle.isActive()) {
          commit({
            devices: S.deviceSelection(
              catalogue,
              getProjection().availableDeviceIds,
              action,
            ),
          });
        }
      },
    });
    const filterFields = [
      "sources",
      "kinds",
      "produceTypes",
      "criterion",
      "bestOnly",
      "search",
    ];
    const changes = (scope, value) =>
      scope === "filters"
        ? {
            filters: Object.fromEntries(
              filterFields.map((field) => [field, value.filters[field]]),
            ),
          }
        : { filters: { rack: value.filters.rack }, devices: value.devices };
    function mountControls() {
      if (controlGroups) {
        return;
      }
      syncFilterPickers();
      if (window.GuideConditionRuntime.embedded && !seasonControl) {
        seasonControl = window.GuideCropSeasonFilters.mount({
          bar,
          kind: "route",
          view: "processing",
          read: () => season,
          onChange: (value) => {
            seasonControl.navigate(value);
          },
          isActive: () => lifecycle.isActive(),
        });
      }
      const planningNodes = [picker, rack.closest("label")];
      const filterNodes = [...bar.children].filter(
        (node) => !planningNodes.includes(node),
      );
      controlGroups = window.GuidePcPresentation.controlGroups({
        host: bar,
        page: lifecycle,
        groups: [
          { id: "filters", nodes: filterNodes },
          { id: "planning", nodes: planningNodes },
        ].map((spec) => ({
          ...spec,
          resetId: "processing",
          reset() {
            if (!lifecycle.isActive()) {
              return;
            }
            const patch = changes(spec.id, S.defaults(catalogue));
            commit(patch);
            if (spec.id === "filters" && seasonControl && season !== "all") {
              seasonControl.navigate("all");
            }
          },
        })),
      });
      controlGroups.buttons.filters.classList.add("priority-reset-filters");
    }
    controllers.push({
      update() {
        mountControls();
        restore();
        if (section.dataset.processingView !== preferences.view) {
          columnController.close();
          comparison.deactivate();
        }
        comparison.show(false);
        comparison.invalidate();
        dirty = true;
        refreshVisible();
      },
      refreshVisible,
      deactivate() {
        pagination.deactivate();
        columnController.close?.();
        comparison.deactivate();
        deviceView.close();
        for (const { view } of filterPickers) {
          view.close();
        }
      },
      dispose() {
        pagination.dispose();
        controlGroups?.dispose();
        seasonControl?.dispose();
        deviceView.dispose();
        for (const { view } of filterPickers) {
          view.dispose();
        }
        columnController.dispose();
        window.ReportTableSort?.dispose(table);
        comparison.dispose();
        bindings = null;
        projection = null;
        renderedRoutes = null;
      },
    });
  }
  controllers.push(
    window.GuideProcessingEquipment.mount({
      root: document.getElementById("processing-devices"),
      application,
      catalogue,
      read: () => preferences,
      commit,
      page: () => lifecycle,
      visibility,
    }),
  );
  lifecycle = window.GuidePageLifecycle.create({
    readPreferences() {
      const value = storage.read();
      syncStatus();
      return value;
    },
    savePreferences(value) {
      const saved = storage.write(value);
      syncStatus();
      return saved;
    },
    readConditions: () => window.GuideConditionRuntime.current(),
    normalizeConditions: window.GuideConditions.normalize,
    subscribeConditions: (callback) =>
      window.GuideConditionRuntime.onChange(callback),
    render(next, global) {
      preferences = next;
      conditions = global;
      syncStatus();
      for (const controller of controllers) {
        controller.update();
      }
    },
    onDeactivate() {
      window.GuideItemDetails.deactivate();
      for (const controller of controllers) {
        controller.deactivate();
      }
      for (const dialog of document.querySelectorAll("dialog[open]")) {
        dialog.close();
      }
    },
    onDispose() {
      window.GuideItemDetails.dispose();
      application.dispose();
      rowSources = null;
      while (releases.length) {
        releases.pop()();
      }
      for (const controller of controllers) {
        controller.dispose();
      }
      window.ReportTableSort?.disposeAll();
      window.ReportTableSizing?.dispose();
    },
  });
  const publicApi = Object.freeze({
    init: lifecycle.init,
    activate(context = {}) {
      if (window.frameElement?.hidden) {
        return false;
      }
      return lifecycle.activate(context);
    },
    updateConditions: lifecycle.updateConditions,
    deactivate: lifecycle.deactivate,
    dispose: lifecycle.dispose,
    isActive: lifecycle.isActive,
    isDisposed: lifecycle.isDisposed,
    registerCleanup: lifecycle.registerCleanup,
    current: lifecycle.current,
    storageKey: storage.key,
  });
  window.GuidePage = publicApi;
  window.GuideItemFacet = Object.freeze({
    entries: () => application.entries(),
    entity: (reference, conditions, preview) =>
      application.entityFacet(reference, conditions, preview),
    describe: (reference) => application.describe(reference),
  });
  publicApi.registerCleanup(() => window.GuidePlantAcquisition?.dispose());
  if (visibility) {
    releases.push(
      visibility.register(() => {
        if (window.frameElement?.hidden) {
          publicApi.deactivate();
        } else {
          for (const controller of controllers) {
            controller.refreshVisible();
          }
        }
      }),
    );
  }
  window.GuidePageEntry = Object.freeze({
    kind: "processing",
    prepare() {
      return {
        page: publicApi,
        route: window.GuideConditionRuntime.embedded
          ? window.GuideEmbeddedRoute
          : null,
        initialContext: {},
      };
    },
  });
})();
