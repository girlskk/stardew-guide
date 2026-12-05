// Catalogue session: data loading and cancellable directory preparation.
(() => {
  "use strict";
  function create({
    host,
    load,
    profile,
    contextKey,
    sources,
    isCurrent,
    onOpen,
    storage,
  }) {
    const Model = window.GuideCatalogueModel;
    const State = window.GuideCatalogueState;
    const Storage = window.GuideCatalogueStorage;
    let active = false;
    let disposed = false;
    let sequence = 0;
    let snapshot = null;
    let view = null;
    let store = null;
    const stores = new Map();
    const content = document.createElement("div");
    const notice = document.createElement("p");
    const loading = document.createElement("div");
    notice.id = "catalogue-storage-status";
    notice.setAttribute("role", "status");
    loading.id = "catalogue-load-status";
    loading.setAttribute("role", "status");
    host.append(loading, notice, content);
    const page = Object.freeze({
      isActive: () => active && !disposed && isCurrent(),
    });
    function warning() {
      notice.hidden = !store || (!store.isUnsaved() && !store.isReadFailed());
      notice.textContent = store?.isUnsaved()
        ? "图鉴设置未保存；当前选择仍可在本次会话使用。"
        : store?.isReadFailed()
          ? "暂时无法读取图鉴设置；当前使用默认选择。"
          : "";
    }
    function commit(change) {
      if (
        !page.isActive() ||
        !snapshot ||
        snapshot.contextKey !== contextKey()
      ) {
        return false;
      }
      const next =
        typeof change === "function"
          ? State.normalize(snapshot.catalogue, change(snapshot.preferences))
          : State.patch(snapshot.catalogue, snapshot.preferences, change);
      snapshot = {
        ...snapshot,
        preferences: next,
        revision: snapshot.revision + 1,
      };
      store.write(next);
      warning();
      return true;
    }
    function releaseView() {
      view?.dispose();
      view = null;
      store = null;
      snapshot = null;
      content.replaceChildren();
      notice.hidden = true;
    }
    function status(message, retry = false) {
      loading.replaceChildren();
      const text = document.createElement("p");
      text.textContent = message;
      loading.append(text);
      if (retry) {
        const button = document.createElement("button");
        button.type = "button";
        button.id = "catalogue-load-retry";
        button.textContent = "重试";
        button.addEventListener(
          "click",
          () => {
            if (page.isActive()) {
              activate();
            }
          },
          { once: true },
        );
        loading.append(button);
      }
      loading.hidden = false;
      content.hidden = true;
      notice.hidden = true;
    }
    async function activate() {
      if (disposed || !isCurrent()) {
        return false;
      }
      active = true;
      const key = contextKey();
      if (snapshot?.contextKey === key && view) {
        loading.hidden = true;
        content.hidden = false;
        warning();
        view.refresh();
        return true;
      }
      const token = ++sequence;
      releaseView();
      status("正在载入图鉴…");
      try {
        const input = await load();
        if (
          disposed ||
          !active ||
          !isCurrent() ||
          sequence !== token ||
          key !== contextKey()
        ) {
          return false;
        }
        const catalogue = Model.prepare({ ...input, sources: sources() });
        const profileId = profile();
        if (!stores.has(profileId)) {
          stores.set(
            profileId,
            Storage.create({
              storage,
              profile: profileId,
              catalogue: { sources: catalogue.sources, types: catalogue.types },
              state: State,
            }),
          );
        }
        store = stores.get(profileId);
        snapshot = {
          catalogue,
          preferences: store.read(),
          revision: 0,
          contextKey: key,
        };
        loading.hidden = true;
        content.hidden = false;
        view = window.GuideCatalogueView.create({
          host: content,
          page,
          getSnapshot: () => snapshot,
          commit,
          onOpen: (reference, options) =>
            page.isActive() && onOpen(reference, options),
        });
        warning();
        view.refresh();
        return true;
      } catch (error) {
        if (
          !disposed &&
          active &&
          isCurrent() &&
          sequence === token &&
          key === contextKey()
        ) {
          releaseView();
          status("图鉴暂时无法载入，请重试。", true);
        }
        return false;
      }
    }
    function deactivate() {
      if (disposed) {
        return;
      }
      active = false;
      sequence++;
      view?.deactivate();
    }
    return Object.freeze({
      activate,
      deactivate,
      dispose() {
        if (disposed) {
          return;
        }
        deactivate();
        disposed = true;
        releaseView();
        stores.clear();
        host.replaceChildren();
      },
      current: () => snapshot,
    });
  }
  window.GuideCatalogueRuntime = Object.freeze({ create });
})();
