/* Cooking page controller: injected state/storage/model, one shared lifecycle. */
(() => {
  "use strict";
  window.GuidePageEntry = Object.freeze({
    kind: "cooking",
    async prepare({ isCurrent }) {
      const dataNode = document.getElementById("cooking-data");
      const { data, text } = await window.GuideJsonPayload.decode(
        JSON.parse(dataNode.textContent),
        "stardew-cooking-data-gzip",
      );
      if (!isCurrent()) {
        return null;
      }
      // The public active-page input remains complete JSON for actual DOM consumers.
      dataNode.textContent = text;
      const State = window.CookingState;
      const Model = window.GuideCookingModel;
      const release = [];
      const views = ["catalogue", "ingredients", "pairing", "info"];
      // Read the current bootstrap context now. A rejected context must not become all content.
      const input = window.GuideCookingContentModel.resolve(
        data,
        window.GuideEffectiveInput.create({
          environment: data.profile,
          contentPacks: window.GUIDE_CONTENT_PACKS ?? null,
        }),
      );
      const storage = window.CookingStorage.create({
        storage: {
          getItem: (key) => localStorage.getItem(key),
          setItem: (key, value) => localStorage.setItem(key, value),
        },
        data,
        state: State,
      });
      let view;
      const application = window.GuideCookingApplication.create({ input });
      window.GuideItemFacet = Object.freeze({
        query: (reference, conditions, preview) =>
          application.itemFacet(reference, conditions, preview),
        describe: (reference) => application.describe(reference),
        entries: () => application.entries(),
      });
      const syncStorage = () => {
        document.getElementById("cooking-read-status").hidden =
          !storage.isReadFailed();
        document.getElementById("cooking-save-status").hidden =
          !storage.isUnsaved();
      };
      const lifecycle = window.GuidePageLifecycle.create({
        readPreferences() {
          const preferences = storage.read();
          syncStorage();
          return preferences;
        },
        savePreferences(value) {
          const saved = storage.write(value);
          syncStorage();
          return saved;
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
          queries.cancelAll();
          view.deactivate();
        },
        onDispose() {
          view.dispose();
          application.dispose();
          window.ReportTableSizing?.dispose();
          while (release.length) {
            release.pop()();
          }
        },
      });
      const requests = new Map();
      const queries = Object.freeze({
        run(id, calculate, { result, error, status }) {
          queries.cancel(id);
          const snapshot = lifecycle.current();
          const request = { status: "running", timer: null, notify: status };
          requests.set(id, request);
          status?.(request.status);
          request.timer = setTimeout(() => {
            request.timer = null;
            if (
              requests.get(id) !== request ||
              !lifecycle.isActive() ||
              lifecycle.current().revision !== snapshot.revision
            ) {
              request.status = "cancelled";
              status?.(request.status);
              return;
            }
            try {
              const value = calculate();
              if (
                requests.get(id) !== request ||
                !lifecycle.isActive() ||
                lifecycle.current().revision !== snapshot.revision
              ) {
                return;
              }
              request.status = value.rows.length ? "complete" : "empty";
              result(value);
              status?.(request.status);
            } catch (reason) {
              request.status = "error";
              request.error = String(reason.message || reason);
              error(reason);
              status?.(request.status);
            }
          }, 0);
        },
        cancel(id) {
          const request = requests.get(id);
          if (!request) {
            return;
          }
          if (request.timer !== null) {
            clearTimeout(request.timer);
          }
          requests.set(id, { status: "cancelled", timer: null });
          if (request.status === "running") {
            request.notify?.("cancelled");
          }
        },
        cancelAll() {
          for (const id of [...requests.keys()]) {
            queries.cancel(id);
          }
        },
        current(id) {
          const request = requests.get(id);
          return request
            ? { status: request.status, error: request.error || null }
            : { status: "idle", error: null };
        },
      });
      const api = Object.freeze({
        init: lifecycle.init,
        activate(context = {}) {
          if (window.frameElement?.hidden || lifecycle.isDisposed()) {
            return false;
          }
          const target =
            context.view || lifecycle.current().context.view || "catalogue";
          if (!views.includes(target)) {
            return false;
          }
          return lifecycle.activate({ ...context, view: target });
        },
        updateConditions: lifecycle.updateConditions,
        deactivate: lifecycle.deactivate,
        dispose: lifecycle.dispose,
        isActive: lifecycle.isActive,
        isDisposed: lifecycle.isDisposed,
        registerCleanup: lifecycle.registerCleanup,
        current: lifecycle.current,
        application: () => application,
        queries,
        storageKey: storage.key,
      });
      window.GuidePage = api;
      window.GuideCookingPage = api;
      function bind(target, type, callback, options) {
        const handler = (event) => {
          if (!lifecycle.isDisposed() && lifecycle.isActive()) {
            callback(event);
          }
        };
        target.addEventListener(type, handler, options);
        release.push(() => target.removeEventListener(type, handler, options));
      }
      view = window.GuideCookingView.create({
        data,
        application,
        queries,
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
        registerCleanup: lifecycle.registerCleanup,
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
        route: (packet) =>
          api.activate({ view: packet.view, topic: packet.topic }),
        initialContext: { view: "catalogue" },
      };
    },
  });
})();
