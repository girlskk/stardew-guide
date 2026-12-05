/* Single combat page lifecycle. Shell owns environment/navigation boundaries. */
(() => {
  "use strict";
  window.GuidePageEntry = Object.freeze({
    kind: "combat",
    async prepare({ isCurrent }) {
      const dataNode = document.getElementById("combat-data");
      const { data, text } = await window.GuideJsonPayload.decode(
        JSON.parse(dataNode.textContent),
        "stardew-combat-data-gzip",
      );
      if (!isCurrent()) {
        return null;
      }
      dataNode.textContent = text;
      window.CombatModel.validate(data);
      const State = window.CombatState;
      const input = window.CombatContent.resolve(
        data,
        window.GuideEffectiveInput.create({
          environment: data.profile,
          contentPacks: window.GUIDE_CONTENT_PACKS ?? null,
        }),
      );
      const application = window.CombatApplication.create({ input });
      const storage = window.CombatStorage.create({
        storage: {
          getItem: (key) => localStorage.getItem(key),
          setItem: (key, value) => localStorage.setItem(key, value),
        },
        data,
        state: State,
      });
      const release = [];
      let view;
      let lastFallback = null;
      const syncStorage = () => {
        document.getElementById("combat-read-status").hidden =
          !storage.isReadFailed();
        document.getElementById("combat-save-status").hidden =
          !storage.isUnsaved();
      };
      window.GuideItemFacet = Object.freeze({
        entries: () => application.entries(),
        query: (reference, conditions) =>
          application.itemFacet(reference, conditions),
        entity: (reference, conditions) =>
          application.entityFacet(reference, conditions),
        describe: (reference) => application.describe(reference),
      });
      const lifecycle = window.GuidePageLifecycle.create({
        readPreferences() {
          const value = storage.read();
          syncStorage();
          return value;
        },
        savePreferences(value) {
          const result = storage.write(value);
          syncStorage();
          return result;
        },
        readConditions: () => window.GuideConditionRuntime.current(),
        normalizeConditions: window.GuideConditions.normalize,
        subscribeConditions: (callback) =>
          window.GuideConditionRuntime.onChange(callback),
        render(preferences, conditions, context) {
          syncStorage();
          view.render(preferences, conditions, context);
        },
        onDeactivate() {
          view.deactivate();
        },
        onDispose() {
          view.dispose();
          application.dispose();
          window.ReportTableSizing?.dispose();
          window.ReportTableSort?.disposeAll();
          while (release.length) {
            release.pop()();
          }
        },
      });
      function navigate(target, { replace = false } = {}) {
        if (!lifecycle.isActive() || lifecycle.isDisposed()) {
          return false;
        }
        const resolved = application.resolveRoute(
          target,
          lifecycle.current().preferences,
        );
        const route = resolved.route;
        const hash = target.entity
          ? window.GuidePageContext.entityHash(target.entity)
          : "#/combat/" +
            route.role +
            (route.category ? "/" + route.category : "");
        if (window.parent === window) {
          api.route({ ...route, entity: target.entity || null });
          return true;
        }
        parent.postMessage(
          {
            type: "stardew-link",
            protocolVersion: 1,
            hash,
            replace: replace === true,
          },
          "*",
        );
        return true;
      }
      function route(packet = {}) {
        if (window.frameElement?.hidden || lifecycle.isDisposed()) {
          return false;
        }
        lifecycle.init();
        const resolved = application.resolveRoute(
          { role: packet.role || packet.view, category: packet.category },
          lifecycle.current().preferences,
        );
        const value = resolved.route;
        const result = lifecycle.activate({
          view: value.role,
          category: value.category,
          topic: packet.topic || null,
          entity: packet.entity || null,
        });
        if (resolved.replace) {
          const key = JSON.stringify([
            packet.role || packet.view,
            packet.category,
            value,
          ]);
          view.message(resolved.reason);
          if (lastFallback !== key) {
            lastFallback = key;
            navigate(value, { replace: true });
          }
        } else {
          lastFallback = null;
          const previous = lifecycle.current().preferences;
          if (
            !packet.preserveSelection &&
            (previous.role !== value.role ||
              (value.category &&
                previous.categories[value.role] !== value.category))
          ) {
            lifecycle.updatePreferences((current) =>
              State.patch(data, current, {
                role: value.role,
                ...(value.category
                  ? { categories: { [value.role]: value.category } }
                  : {}),
              }),
            );
          }
        }
        return { ...resolved, activated: result };
      }
      const api = Object.freeze({
        init: lifecycle.init,
        activate: route,
        route,
        navigate,
        navigation: application.navigation,
        updateConditions: lifecycle.updateConditions,
        deactivate: lifecycle.deactivate,
        dispose: lifecycle.dispose,
        isActive: lifecycle.isActive,
        isDisposed: lifecycle.isDisposed,
        registerCleanup: lifecycle.registerCleanup,
        current: lifecycle.current,
        application: () => application,
        storageKey: storage.key,
      });
      window.GuidePage = api;
      window.GuideCombatPage = api;
      function bind(target, type, callback, options) {
        const handler = (event) => {
          if (lifecycle.isActive() && !lifecycle.isDisposed()) {
            callback(event);
          }
        };
        target.addEventListener(type, handler, options);
        release.push(() => target.removeEventListener(type, handler, options));
      }
      view = window.CombatView.create({
        data,
        application,
        state: State,
        getSnapshot: lifecycle.current,
        commit: (change) =>
          lifecycle.updatePreferences((current) =>
            typeof change === "function"
              ? change(current)
              : State.patch(data, current, change),
          ),
        bind,
        isActive: lifecycle.isActive,
        navigate,
      });
      if (window.reportVisibility) {
        release.push(
          window.reportVisibility.register(() => {
            if (window.frameElement?.hidden) {
              api.deactivate();
            }
          }),
        );
      }
      return {
        page: api,
        route,
        initialContext: { view: "equipment", category: "melee" },
      };
    },
  });
})();
