(() => {
  "use strict";
  const input = window.GuideEffectiveInput.validate(window.GuideCropInput);
  const S = window.CropPlantingState;
  const { catalogue, methods: methodData } = input.facts;
  const main = document.querySelector("main");
  const releases = [];
  const choices = (items) =>
    Object.freeze(items.map(({ id, name }) => Object.freeze({ id, name })));
  const methodCatalogue = Object.freeze({
    selectionDevices: Object.freeze(
      methodData.selectionDevices.map(({ id, name, chain, machines }) =>
        Object.freeze({
          id,
          name,
          chain,
          machines: Object.freeze([...machines]),
        }),
      ),
    ),
    fertilizers: choices(methodData.fertilizers),
  });
  const storage = window.CropStorage.create({
    storage: {
      getItem: (key) => localStorage.getItem(key),
      setItem: (key, value) => localStorage.setItem(key, value),
    },
    data: catalogue,
    state: S,
  });
  const application = window.CropApplication.create({
    input,
    embedded: window.GuideConditionRuntime.embedded,
  });
  let preferences = S.defaults(catalogue);
  function syncStatus() {
    let status = document.getElementById("crop-preference-status");
    if (!status) {
      status = document.createElement("output");
      status.id = "crop-preference-status";
      status.setAttribute("role", "status");
      status.className = "planting-filter-status";
      main.before(status);
    }
    status.textContent = [
      storage.isReadFailed()
        ? "当前作物设置读取失败，继续使用本次会话的设置。"
        : "",
      storage.isUnsaved() ? "当前作物设置未保存，关闭页面后可能丢失。" : "",
    ]
      .filter(Boolean)
      .join(" ");
    status.hidden = !status.textContent;
  }
  const lifecycle = window.GuidePageLifecycle.create({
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
    render(next) {
      preferences = next;
      syncStatus();
    },
    onDeactivate() {
      window.GuideItemDetails?.deactivate();
      columnBinding?.close();
      for (const dialog of document.querySelectorAll("dialog[open]")) {
        dialog.close();
      }
    },
    onDispose() {
      window.GuideItemDetails?.dispose();
      while (releases.length) {
        releases.pop()();
      }
      window.GuidePlantAcquisition?.dispose();
      window.ReportTableSort?.disposeAll();
      window.ReportTableSizing?.dispose();
    },
  });
  function bind(target, type, callback, options) {
    const handler = (event) => {
      if (!lifecycle.isDisposed()) {
        callback(event);
      }
    };
    target.addEventListener(type, handler, options);
    const remove = () => target.removeEventListener(type, handler, options);
    releases.push(remove);
    return remove;
  }
  function register({ restore = () => {}, render, deactivate, dispose }) {
    return lifecycle.register({
      render(snapshot) {
        restore(snapshot.preferences);
        render?.(snapshot);
      },
      deactivate,
      dispose,
    });
  }
  const currentPreferences = () =>
    lifecycle.current().preferences || preferences;
  const comparisonDeviceIds = new Set(
    catalogue.devices
      .filter((device) => device.id !== "raw")
      .map((device) => device.id),
  );
  const availableComparisonIds = new Set(
    methodCatalogue.selectionDevices.map((device) => device.id),
  );
  const cellMaps = new WeakMap();
  const cellMap = (row) => {
    if (!cellMaps.has(row)) {
      cellMaps.set(row, window.GuideSemanticColumns.cellMap(row));
    }
    return cellMaps.get(row);
  };
  const tableDefinitions = (role) =>
    S.definitions(catalogue, role).filter(
      (column) =>
        role !== "comparison" ||
        !comparisonDeviceIds.has(column.id) ||
        (availableComparisonIds.has(column.id) &&
          currentPreferences().devices[column.id]),
    );
  function setTableSettings(role, settings) {
    const current = currentPreferences();
    const change = {};
    if (Object.hasOwn(settings, "order")) {
      let order = settings.order;
      if (role === "comparison") {
        const scope = new Set(
          tableDefinitions(role).map((column) => column.id),
        );
        const selected = order.filter((id) => scope.has(id));
        let index = 0;
        order = current.columns[role].map((id) =>
          scope.has(id) ? selected[index++] : id,
        );
      }
      change.columns = { [role]: order };
    }
    if (Object.hasOwn(settings, "visible")) {
      let visible = settings.visible;
      if (role === "comparison") {
        const scope = new Set(
          tableDefinitions(role).map((column) => column.id),
        );
        visible = [
          ...current.visibleColumns[role].filter((id) => !scope.has(id)),
          ...visible.filter((id) => scope.has(id)),
        ];
      }
      change.visibleColumns = { [role]: visible };
    }
    api.commit(change);
  }
  function watch(callback, priority = 0) {
    if (window.reportVisibility) {
      releases.push(
        window.reportVisibility.register(() => {
          if (window.frameElement?.hidden) {
            lifecycle.deactivate();
          } else if (lifecycle.isActive()) {
            callback();
          }
        }, priority),
      );
    }
  }
  function createQueryPickers(bar, { onChange }) {
    const labels = {
      sources: "来源",
      kinds: "种植类型",
      produceTypes: "果实类型",
    };
    const pickers = [];
    for (const field of S.queryFields) {
      const items = S.queryChoices(catalogue, field);
      const element = window.GuideDevicePicker.create({
        items,
        label: labels[field],
        presentation: "filter",
        className: "planting-query-picker planting-" + field + "-picker",
      });
      element.classList.remove("machine-picker");
      element.dataset.queryField = field;
      const host = bar.querySelector('[data-role="planting-search-host"]');
      bar.insertBefore(element, host || null);
      const change = (ids) => {
        onChange(field, ids);
        picker.update(ids);
      };
      const picker = window.GuideDevicePicker.mount(element, {
        label: labels[field],
        emptyLabel: "未选择",
        selectedUnit: "项",
        onChange: () => {
          if (api.isActive()) {
            change(
              picker.options
                .filter((input) => input.checked)
                .map((input) => input.value),
            );
          }
        },
        onAction: (action) => {
          if (api.isActive() && ["all", "none"].includes(action)) {
            change(action === "all" ? items.map((item) => item.id) : []);
          }
        },
      });
      pickers.push({ field, picker });
    }
    return Object.freeze({
      update(value) {
        for (const { field, picker } of pickers) {
          picker.update(value[field]);
        }
      },
      close() {
        for (const { picker } of pickers) {
          picker.close();
        }
      },
      dispose() {
        for (const { picker } of pickers) {
          picker.dispose();
        }
      },
    });
  }
  const api = Object.freeze({
    catalogue,
    methodCatalogue,
    bind,
    register,
    watch,
    createQueryPickers,
    cellMap,
    registerCleanup: lifecycle.registerCleanup,
    visible: (node) =>
      lifecycle.isActive() &&
      (!window.reportVisibility || window.reportVisibility.isVisible(node)),
    preferences: currentPreferences,
    conditions: () =>
      lifecycle.current().conditions || window.GuideConditionRuntime.current(),
    commit: (change) =>
      lifecycle.updatePreferences((value) => S.patch(catalogue, value, change)),
    query: (role, season = "all") =>
      application.query({
        role,
        season,
        preferences: currentPreferences(),
        conditions: api.conditions(),
      }),
    detail: (reference, conditions = api.conditions()) =>
      application.detail(reference, { conditions }),
    columns: (role) => [...currentPreferences().columns[role]],
    visibleColumns: (role) =>
      currentPreferences().visibleColumns[role].filter(
        (id) =>
          role !== "comparison" ||
          !comparisonDeviceIds.has(id) ||
          currentPreferences().devices[id],
      ),
    setTableSettings,
    objectSeason: (view) => currentPreferences().objectSeasons[view],
    setObjectSeason: (view, value) =>
      S.objectSeasonViews.includes(view) &&
      api.commit({ objectSeasons: { [view]: value } }),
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
    current: lifecycle.current,
    storageKey: storage.key,
  });
  window.CropPage = api;
  window.GuidePage = api;
  window.GuideItemFacet = Object.freeze({
    entries: () => application.entries(),
    query: (reference, conditions, preview) =>
      application.itemFacet(reference, conditions, preview),
    describe: (reference) => application.describe(reference),
  });
  api.registerCleanup(() => application.dispose());
  let columnBinding;
  window.initCropTableColumns = (tables) => {
    if (!columnBinding) {
      const members = new Set();
      const controllers = new Map();
      const scopes = new Map();
      const refresh = () => {
        if (!api.isActive()) {
          return;
        }
        for (const table of members) {
          if (!api.visible(table)) {
            continue;
          }
          const role = table.dataset.columnGroup;
          if (!S.roles.includes(role)) {
            throw new Error("Missing explicit crop column family");
          }
          const definitions = tableDefinitions(role);
          if (role === "comparison") {
            let scope = scopes.get(table);
            if (!scope) {
              const group = table.querySelector("colgroup");
              scope = {
                key: null,
                rows: [table.tHead.rows[0], ...table.tBodies[0].rows].map(
                  (row) => ({ row, cells: cellMap(row) }),
                ),
                group,
                cols: new Map(
                  [...table.querySelectorAll("colgroup > col")].map((col) => [
                    col.dataset.columnId,
                    col,
                  ]),
                ),
              };
              scopes.set(table, scope);
            }
            const ids = definitions.map((column) => column.id);
            const key = JSON.stringify(ids);
            if (key !== scope.key) {
              controllers.get(table)?.dispose();
              controllers.delete(table);
              for (const { row, cells } of scope.rows) {
                for (const cell of [...row.cells]) {
                  if (!ids.includes(cell.dataset.columnId)) {
                    cell.remove();
                  }
                }
                row.append(
                  ...ids.map((id) => {
                    const cell = cells.get(id);
                    if (!cell) {
                      throw new Error("Missing cached native crop cell " + id);
                    }
                    return cell;
                  }),
                );
              }
              if (scope.group) {
                for (const col of [...scope.group.children]) {
                  if (!ids.includes(col.dataset.columnId)) {
                    col.remove();
                  }
                }
                scope.group.append(...ids.map((id) => scope.cols.get(id)));
              }
              scope.key = key;
            }
          }
          if (!controllers.has(table)) {
            const scroll = table.closest(".scroll");
            const status = scroll.previousElementSibling?.matches(
              ".planting-filter-status,.transition-filter-status",
            )
              ? scroll.previousElementSibling
              : null;
            window.mountTableToolbar?.(table, status);
            const actions =
              role === "comparison"
                ? [
                    { id: "show-selected-devices", label: "显示已选设备" },
                    { id: "hide-unused-devices", label: "隐藏无用设备" },
                  ].map((action) => ({
                    ...action,
                    getSettings: () => {
                      const result = api.query(
                        "comparison",
                        table.closest("[data-season]")?.dataset.season || "all",
                      );
                      return {
                        visible: S.matrixVisibility(
                          catalogue,
                          currentPreferences(),
                          result.selectedDeviceIds,
                          result.usedDeviceIds,
                          action.id,
                        ),
                      };
                    },
                  }))
                : [];
            controllers.set(
              table,
              window.initSemanticTableColumns({
                tables: [table],
                definitions,
                getOrder: () => api.columns(role),
                getVisible: () => api.visibleColumns(role),
                onSettings: (settings) => api.setTableSettings(role, settings),
                settingsActions: actions,
              }),
            );
          }
          controllers.get(table).refresh();
        }
      };
      const dispose = () => {
        for (const controller of controllers.values()) {
          controller.dispose();
        }
        controllers.clear();
        scopes.clear();
        members.clear();
      };
      api.register({
        render: () => {
          if (!window.reportVisibility) {
            refresh();
          }
        },
        dispose,
      });
      api.watch(refresh, 20);
      columnBinding = Object.freeze({
        add: (table) => members.add(table),
        refresh,
        close() {
          for (const controller of controllers.values()) {
            controller.close?.();
          }
        },
        dispose,
      });
    }
    for (const table of tables) {
      columnBinding.add(table);
    }
    columnBinding.refresh();
    return columnBinding;
  };
  window.GuidePageEntry = Object.freeze({
    kind: "planting",
    prepare() {
      window.initCropTableColumns([
        ...document.querySelectorAll("table[data-column-group]"),
      ]);
      const embedded = window.GuideConditionRuntime.embedded;
      return {
        page: api,
        route: embedded ? window.GuideEmbeddedRoute : null,
        initialContext: embedded
          ? {}
          : {
              view: "planting",
              entity: window.GuidePageContext.entityFromHash(
                window.location.hash,
                "crops",
                "planting",
              ),
            },
      };
    },
  });
})();
