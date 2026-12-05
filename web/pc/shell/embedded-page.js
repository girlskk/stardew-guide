(() => {
  "use strict";
  const kind = document.documentElement.dataset.appKind;
  const main = document.querySelector("main");
  // The renderer owns page structure; bind only its declared view hosts.
  let routeKey = null;
  function show(view, season, topic, entity) {
    if (window.frameElement?.hidden || window.GuidePage?.isDisposed?.()) {
      return;
    }
    const nextKey = JSON.stringify([
      view,
      season ?? null,
      topic ?? null,
      entity?.kind ?? null,
      entity?.id ?? null,
    ]);
    const changed = routeKey !== nextKey;
    routeKey = nextKey;
    if (changed) {
      main.classList.remove("app-ready");
      const ids =
        kind === "planting"
          ? {
              planting: ["season-" + season],
              woody: ["woody-" + season],
              year: ["year-round"],
              honey: ["honey"],
              aging: ["aging"],
              info: ["guide-data-info"],
            }[view] || ["season-spring"]
          : kind === "processing"
            ? view === "info"
              ? ["priority-help"]
              : view === "devices"
                ? ["processing-devices"]
                : ["priority-" + season]
            : {
                prices: ["app-fish-raw"],
                sites: ["fishing-sites"],
                smoking: ["smoking"],
                processing: ["fish-processing"],
                ponds: ["ponds"],
                info: ["guide-data-info"],
              }[view] || ["app-fish-raw"];
      for (const el of [...main.children]) {
        if (el.tagName === "SCRIPT") {
          continue;
        }
        el.hidden = !ids.includes(el.id);
      }
      document.querySelectorAll("dialog[open]").forEach((d) => d.close());
      main.classList.add("app-ready");
    }
    if (["planting", "fish", "processing"].includes(kind)) {
      window.GuidePage.activate({
        view,
        season,
        topic,
        entity: entity || null,
      });
    }
    window.reportVisibility?.refresh();
    if (changed) {
      window.scrollTo(0, 0);
    }
    if (changed && view === "info") {
      window.openGuideHelp?.(topic);
    }
  }
  window.GuideEmbeddedRoute = ({ view, season, topic, entity }) =>
    show(view, season, topic, entity);
  const onLink = (e) => {
    const a = e.target.closest("a");
    if (!a) {
      return;
    }
    const href = a.getAttribute("href") || "";
    const files = {
      "星露谷Mod收益全表.html": "#/crops/planting/summer",
      "星露谷四季加工优先级.html": "#/processing/crops/summer",
      "星露谷Mod鱼类价格.html": "#/fish/prices",
    };
    const decoded = decodeURI(href);
    if (files[decoded]) {
      e.preventDefault();
      parent.postMessage(
        { type: "stardew-link", protocolVersion: 1, hash: files[decoded] },
        "*",
      );
    }
    const internal = {
      "#processing-devices": "#/processing/devices",
      "#fish-processing": "#/processing/fish",
      "#ponds": "#/fish/ponds",
      "#smoking": "#/fish/smoking",
      "#raw-fish-table": "#/fish/prices",
      "#compare": "#/processing/crops/spring",
      "#year-round": "#/crops/year",
      "#honey": "#/crops/honey",
      "#aging": "#/crops/aging",
    };
    for (const s of ["spring", "summer", "fall", "winter", "all"]) {
      internal["#season-" + s] = "#/crops/planting/" + s;
      internal["#priority-" + s] = "#/processing/crops/" + s;
    }
    if (internal[href]) {
      e.preventDefault();
      parent.postMessage(
        { type: "stardew-link", protocolVersion: 1, hash: internal[href] },
        "*",
      );
    }
  };
  document.addEventListener("click", onLink);
  window.GuidePage.registerCleanup(() => {
    document.removeEventListener("click", onLink);
    window.ReportTableSort?.disposeAll();
  });
})();
