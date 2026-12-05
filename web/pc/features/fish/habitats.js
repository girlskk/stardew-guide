const habitatDialog = document.querySelector("#habitat-dialog");
const habitatSeason = document.querySelector("#habitat-season");
const habitatSearch = document.querySelector("#habitat-search");
const habitatMagic = document.querySelector("#habitat-magic");
const habitatControls = habitatDialog.querySelector(".tools");
const habitatDefaults = () => ({ season: "", magic: false, search: "" });
let habitatFish = null;
let habitatFilters = habitatDefaults();
let habitatReturn = null;
let habitatInitial = habitatDefaults();
function restoreHabitatFilters() {
  const value = habitatFilters;
  habitatSeason.value = value.season;
  habitatSearch.value = value.search;
  habitatMagic.checked = value.magic;
}
function changeHabitatFilter(field, value) {
  habitatFilters = { ...habitatFilters, [field]: value };
  renderHabitat();
}
function habitatCells(row, r, season, searchQuery = "") {
  const s = row.insertCell();
  s.dataset.columnId = "habitatSeasonText";
  window.GuideSearchText.set(s, r.habitatSeasonText, searchQuery);
  s.className = "habitat-season-cell";
  if (r.habitatVaries) {
    const note = document.createElement("small");
    note.textContent = "分钓点查看";
    s.append(note);
  }
  const t = row.insertCell();
  t.dataset.columnId = "habitatTimeText";
  window.GuideSearchText.set(t, r.habitatTimeText, searchQuery);
  t.className = "habitat-time-cell";
  const l = row.insertCell();
  l.dataset.columnId = "habitatLocationText";
  l.className = "habitat-location-cell";
  const names = r.locationNames;
  const text = document.createElement("div");
  window.GuideSearchText.set(
    text,
    names.slice(0, 2).join("；") + (names.length > 2 ? " 等" : ""),
    searchQuery,
  );
  l.append(text);
  const button = document.createElement("button");
  button.type = "button";
  button.className = "habitat-open";
  button.textContent = "查看钓点／获取方式";
  button.setAttribute("aria-label", r.name + "的季节、时间和钓点详情");
  button.onclick = () => {
    if (window.GuideFishPage.visible(button)) {
      openHabitat(r, season);
    }
  };
  l.append(button);
}
function openHabitat(
  r,
  season = "",
  onReturn = null,
  returnLabel = "返回鱼塘详情",
  magic = false,
) {
  if (!window.GuideFishPage.isActive()) {
    return;
  }
  habitatFish = r;
  habitatReturn = onReturn;
  habitatDialog.dataset.fishId = r.id;
  habitatFilters = { season, magic, search: "" };
  habitatInitial = { ...habitatFilters };
  restoreHabitatFilters();
  const close = document.getElementById("habitat-detail-close");
  close.querySelector(".guide-dialog-close-caption").textContent = onReturn
    ? returnLabel
    : "关闭 ×";
  close.setAttribute("aria-label", onReturn ? returnLabel : "关闭钓点详情");
  document.querySelector("#habitat-title").textContent = r.name + " · 钓点详情";
  document.querySelector("#habitat-subtitle").textContent =
    r.pack + " / " + r.en;
  renderHabitat();
  habitatDialog.showModal();
}
function renderHabitat() {
  if (!habitatFish || !window.GuideFishPage.isActive()) {
    return;
  }
  const { season, magic } = habitatFilters;
  const query = habitatFilters.search.trim().toLowerCase();
  const rows = window.GuideFishPage.application().habitatDetail(
    habitatFish.id,
    { season, magic, search: query },
  ).rows;
  const body = document.querySelector("#habitat-body");
  body.replaceChildren();
  rows.forEach((h) => {
    const tr = body.insertRow();
    tr.dataset.recordId = h.rowId;
    [
      h.location,
      h.season,
      h.time,
      h.weather,
      h.method,
      [h.magic ? "魔法鱼饵专属" : "", h.notes].filter(Boolean).join("；"),
    ].forEach((v) => window.GuideSearchText.set(tr.insertCell(), v, query));
  });
  document.querySelector("#habitat-empty").hidden = rows.length > 0;
}
window.GuideFishPage.bind(habitatSeason, "change", () =>
  changeHabitatFilter("season", habitatSeason.value),
);
window.GuideFishPage.bind(habitatSearch, "input", () =>
  changeHabitatFilter("search", habitatSearch.value),
);
window.GuideFishPage.bind(habitatMagic, "change", () =>
  changeHabitatFilter("magic", habitatMagic.checked),
);
window.GuideFishPage.controlGroups(habitatControls, [
  {
    id: "filters",
    nodes: [
      habitatSeason.closest("label"),
      habitatMagic.closest("label"),
      habitatSearch.closest("label"),
    ],
    resetId: "fish:habitat",
    reset() {
      habitatFilters = { ...habitatInitial };
      restoreHabitatFilters();
      renderHabitat();
    },
  },
]);
window.GuideFishPage.bind(habitatDialog, "click", (e) => {
  if (e.target === habitatDialog) {
    const r = habitatDialog.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    ) {
      habitatDialog.close();
    }
  }
});
window.GuideFishPage.bind(habitatDialog, "close", () => {
  const back = habitatReturn;
  habitatReturn = null;
  if (back && window.GuideFishPage.isActive()) {
    back();
  }
});
window.GuideFishHabitats = Object.freeze({
  open(
    fishId,
    {
      season = "",
      magic = false,
      onReturn = null,
      returnLabel = "返回鱼塘详情",
    } = {},
  ) {
    if (!window.GuideFishPage.isActive()) {
      return false;
    }
    const fish = window.GuideFishPage.application().entity({
      kind: "fish",
      id: fishId,
    });
    if (!fish) {
      return false;
    }
    openHabitat(fish, season, onReturn, returnLabel, magic);
    return true;
  },
});
window.GuideFishPage.register({
  deactivate() {
    habitatFish = null;
    habitatReturn = null;
  },
  dispose() {
    habitatFish = null;
    habitatReturn = null;
    document.querySelector("#habitat-body").replaceChildren();
  },
});
