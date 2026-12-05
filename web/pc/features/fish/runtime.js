(() => {
  "use strict";
  const S = window.FishState;
  const groups = new Map();
  const release = [];
  const main = document.querySelector("main");
  let storage;
  let preferences;
  let data;
  let application;
  let itemView = null;
  function ensureStorage() {
    if (storage) {
      return;
    }
    if (!application) {
      throw new Error("Fish application inputs have not been configured");
    }
    data = application.catalogue();
    // Parser-installed table controllers need a complete state after the facts
    // are bound. Saved choices still belong to lifecycle.init, before activation.
    preferences = S.defaults(data);
    storage = window.FishStorage.create({
      storage: {
        getItem: (key) => localStorage.getItem(key),
        setItem: (key, value) => localStorage.setItem(key, value),
      },
      data,
      state: S,
    });
  }
  function syncStatus() {
    let status = document.querySelector("#fish-preference-status");
    if (!status) {
      status = document.createElement("output");
      status.id = "fish-preference-status";
      status.setAttribute("role", "status");
      status.className = "app-short-note";
      main.before(status);
    }
    status.textContent = [
      storage?.isReadFailed()
        ? "当前鱼类设置读取失败，继续使用本次会话的设置。"
        : "",
      storage?.isUnsaved() ? "当前鱼类设置未保存，关闭页面后可能丢失。" : "",
    ]
      .filter(Boolean)
      .join(" ");
    status.hidden = !status.textContent;
  }
  const lifecycle = window.GuidePageLifecycle.create({
    readPreferences() {
      ensureStorage();
      const next = storage.read();
      syncStatus();
      return next;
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
    render(next, conditions, context) {
      if (itemView !== null && itemView !== context.view) {
        window.GuideItemDetails?.deactivate();
      }
      itemView = context.view;
      preferences = next;
      syncStatus();
      window.GuideItemDetails?.refresh();
    },
    onDeactivate() {
      itemView = null;
      window.GuideItemDetails?.deactivate();
      for (const dialog of document.querySelectorAll("dialog[open]")) {
        dialog.close();
      }
      const more = document.querySelector("#site-more-conditions");
      if (more) {
        more.open = false;
      }
    },
    onDispose() {
      window.GuideItemDetails?.dispose();
      while (release.length) {
        release.pop()();
      }
      groups.clear();
      application?.dispose();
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
    release.push(remove);
    return remove;
  }
  function group(name, controls) {
    if (groups.has(name)) {
      throw new Error("Duplicate fish preference group: " + name);
    }
    if (!Object.hasOwn(S.defaultsByGroup, name)) {
      throw new Error("Unknown fish preference group: " + name);
    }
    const defaults = S.defaultsByGroup[name];
    function read() {
      return {
        ...(lifecycle.current().preferences || preferences).groups[name],
      };
    }
    function update(change) {
      return lifecycle.updatePreferences((current) =>
        S.patch(data, current, name, change),
      );
    }
    function save(node) {
      const entry = Object.entries(controls).find(
        ([, control]) => control === node,
      );
      if (entry) {
        update({
          [entry[0]]: node.type === "checkbox" ? node.checked : node.value,
        });
      }
    }
    function restore() {
      let changed = false;
      const saved = read();
      for (const [field, node] of Object.entries(controls)) {
        let next = saved[field];
        if (
          node.tagName === "SELECT" &&
          ![...node.querySelectorAll("option")].some(
            (option) => option.value === String(next) && !option.disabled,
          )
        ) {
          next = defaults[field];
        }
        const previous = node.type === "checkbox" ? node.checked : node.value;
        if (previous !== (node.type === "checkbox" ? next : String(next))) {
          if (node.type === "checkbox") {
            node.checked = next;
          } else {
            node.value = String(next);
          }
          changed = true;
        }
      }
      return changed;
    }
    function reset(section, extra = {}) {
      const change = S.resetValues(data, name, section);
      return lifecycle.updatePreferences((current) => {
        const next = S.patch(data, current, name, change);
        return Object.hasOwn(extra, "pondSeason")
          ? S.patch(data, next, "pondSeason", extra.pondSeason)
          : next;
      });
    }
    const api = Object.freeze({
      read,
      update,
      save,
      restore,
      reset,
    });
    groups.set(name, api);
    return api;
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
  function visible(element) {
    return (
      lifecycle.isActive() &&
      (!window.reportVisibility || window.reportVisibility.isVisible(element))
    );
  }
  function sourcePicker(host, { read, onChange }) {
    ensureStorage();
    const items = data.sourceChoices
      .filter((choice) => window.GuideFishContent.allows(choice.id))
      .map((choice) => ({
        ...choice,
        label: window.GuideEffectiveInput.sourceLabel(choice.id),
      }));
    const element = window.GuideDevicePicker.create({
      items,
      label: "来源",
      presentation: "filter",
      className: "fish-source-picker",
    });
    host.replaceChildren(element);
    const change = (ids) => {
      onChange(ids);
      picker.update(read());
    };
    const picker = window.GuideDevicePicker.mount(element, {
      label: "来源",
      emptyLabel: "未选择",
      selectedUnit: "项",
      onChange(id, checked) {
        if (lifecycle.isDisposed()) {
          return;
        }
        const selected = new Set(read());
        if (checked) {
          selected.add(id);
        } else {
          selected.delete(id);
        }
        change(data.contentPacks.filter((value) => selected.has(value)));
      },
      onAction(action) {
        if (!lifecycle.isDisposed()) {
          change(action === "all" ? [...data.contentPacks] : []);
        }
      },
    });
    lifecycle.registerCleanup(() => picker.dispose());
    return Object.freeze({
      restore() {
        picker.update(read());
      },
      close: picker.close,
    });
  }
  function watch(callback, priority = 0) {
    if (window.reportVisibility) {
      release.push(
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
  function configureApplication(inputs) {
    if (application) {
      throw new Error("Fish application already configured");
    }
    application = window.GuideFishApplication.create(inputs);
    ensureStorage();
  }
  function controlGroups(host, groups) {
    const presentation = window.GuidePcPresentation.controlGroups({
      host,
      page: api,
      groups,
    });
    release.push(() => presentation.dispose());
    return presentation;
  }
  function setTableSettings(id, change) {
    if (!Object.hasOwn(S.columnKeys, id)) {
      throw new Error("Unknown fish column settings");
    }
    return lifecycle.updatePreferences((current) =>
      S.normalize(data, {
        ...current,
        columns: {
          ...current.columns,
          ...("order" in change ? { [id]: change.order } : {}),
        },
        visibleColumns: {
          ...current.visibleColumns,
          ...("visible" in change ? { [id]: change.visible } : {}),
        },
      }),
    );
  }
  const api = Object.freeze({
    configureApplication,
    application: () => application,
    processing: () =>
      application.processing(
        lifecycle.current().preferences || preferences,
        lifecycle.current().conditions ||
          window.GuideConditionRuntime.current(),
      ),
    changeAtlas: (change) =>
      lifecycle.updatePreferences((current) =>
        S.patch(data, current, "atlas", change),
      ),
    preferences: () => lifecycle.current().preferences || preferences,
    controlGroups,
    group,
    register,
    registerCleanup: lifecycle.registerCleanup,
    bind,
    watch,
    visible,
    sourcePicker,
    conditions: () =>
      lifecycle.current().conditions || window.GuideConditionRuntime.current(),
    pondSeason: () =>
      (lifecycle.current().preferences || preferences).pondSeason,
    setPondSeason: (value) =>
      lifecycle.updatePreferences((current) =>
        S.patch(data, current, "pondSeason", value),
      ),
    columns: (id) => [
      ...(lifecycle.current().preferences || preferences).columns[id],
    ],
    setTableSettings,
    visibleColumns: (id) => [
      ...(lifecycle.current().preferences || preferences).visibleColumns[id],
    ],
    init: lifecycle.init,
    activate(context = {}) {
      if (window.frameElement?.hidden || lifecycle.isDisposed()) {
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
    get storageKey() {
      ensureStorage();
      return storage.key;
    },
  });
  window.GuideFishPage = api;
  window.GuidePage = api;
  window.GuideItemFacet = Object.freeze({
    entries: () => application.entries(),
    query: (reference, conditions) =>
      application.itemFacet(reference, conditions),
    entity: (reference) => application.entityFacet(reference),
    describe: (reference) => application.describe(reference),
  });
  window.GuidePageEntry = Object.freeze({
    kind: "fish",
    prepare() {
      return {
        page: api,
        route: window.GuideConditionRuntime.embedded
          ? window.GuideEmbeddedRoute
          : null,
        initialContext: { view: "prices" },
      };
    },
  });
})();
