// Season controls delegate changes to the owning route or domain.
(() => {
  "use strict";
  const seasons = [
    ["spring", "春季"],
    ["summer", "夏季"],
    ["fall", "秋季"],
    ["winter", "冬季"],
    ["all", "全部季节"],
  ];
  const ids = seasons.map(([id]) => id);
  function mount({ bar, kind, view, read, onChange, isActive }) {
    const route = kind === "route";
    if (
      !bar ||
      !["route", "object"].includes(kind) ||
      !(
        route
          ? ["planting", "woody", "processing"]
          : ["year-round", "honey", "aging"]
      ).includes(view) ||
      typeof read !== "function" ||
      typeof onChange !== "function" ||
      typeof isActive !== "function"
    ) {
      throw new TypeError("Expected an explicit crop season control contract");
    }
    const label = document.createElement("label");
    const select = document.createElement("select");
    let disposed = false;
    label.className = route
      ? "guide-season-filter"
      : "guide-object-season-filter";
    label.append("季节 ");
    select.className = route
      ? "guide-season-select"
      : "guide-object-season-select planting-object-season";
    select.setAttribute("aria-label", route ? "选择季节" : "筛选对象适应季节");
    for (const [id, text] of route
      ? seasons
      : [seasons.at(-1), ...seasons.slice(0, -1)]) {
      select.add(new Option(text, id));
    }
    label.append(select);
    const source = bar.querySelector(
      '[data-query-field="sources"],.priority-source-picker',
    );
    if (source) {
      source.after(label);
    } else {
      bar.prepend(label);
    }
    const device = bar.querySelector(".planting-device-picker,.machine-picker");
    if (device) {
      label.after(device);
    }
    function refresh() {
      if (disposed) {
        return;
      }
      const value = read();
      if (!ids.includes(value)) {
        throw new Error("Invalid explicit crop season value");
      }
      select.value = value;
    }
    function change() {
      if (disposed || !isActive()) {
        return;
      }
      const value = select.value;
      if (!ids.includes(value)) {
        throw new Error("Invalid crop season selection");
      }
      if (value !== read()) {
        onChange(value);
      }
      refresh();
    }
    select.addEventListener("change", change);
    refresh();
    return Object.freeze({
      refresh,
      navigate(season) {
        if (disposed || !route || !isActive()) {
          return false;
        }
        if (!ids.includes(season)) {
          throw new Error("Invalid crop season route");
        }
        parent.postMessage(
          {
            type: "stardew-link",
            protocolVersion: 1,
            hash:
              (view === "processing"
                ? "#/processing/crops/"
                : "#/crops/" + view + "/") + season,
          },
          "*",
        );
        return true;
      },
      dispose() {
        if (disposed) {
          return;
        }
        disposed = true;
        select.removeEventListener("change", change);
        label.remove();
      },
    });
  }
  window.GuideCropSeasonFilters = Object.freeze({ mount });
})();
