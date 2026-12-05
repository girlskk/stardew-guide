(() => {
  "use strict";
  const P = window.GuideFishPage;
  const table = document.querySelector("#raw-fish-table");
  const body = table.tBodies[0];
  const pack = document.querySelector("#pack");
  const kind = document.querySelector("#kind");
  const search = document.querySelector("#search");
  const season = document.querySelector("#season");
  const userState = P.group("raw", { kind, search, season });
  const sourcePicker = P.sourcePicker(pack, {
    read: () => userState.read().contentPacks,
    onChange: (contentPacks) => userState.update({ contentPacks }),
  });
  const qualityColumns = window.FishState.prices;
  const definitions = new Map(
    window.FishState.columnDefinitions("raw-fish-table").map((column) => [
      column.id,
      column,
    ]),
  );
  window.mountTableToolbar(table, document.querySelector("#empty"));
  const pagination = window.GuideTablePagination.mount({
    table,
    isActive: () => P.visible(table),
    onPage() {
      draw();
      window.refreshFishTable?.(table);
    },
  });
  let key = "price-normal";
  let direction = -1;
  let dirty = true;
  let renderKey = null;
  function restore() {
    const changed = userState.restore();
    const saved = userState.read();
    sourcePicker.restore();
    if (changed || key !== saved.sort || direction !== saved.direction) {
      dirty = true;
    }
    key = saved.sort;
    direction = saved.direction;
    return changed;
  }
  function cell(row, id, text, raw = text) {
    const node = row.insertCell();
    node.dataset.columnId = id;
    node.dataset.key = id;
    node.dataset.value = String(raw);
    window.GuideSearchText.set(node, text, P.preferences().groups.raw.search);
    return node;
  }
  function draw() {
    const rows = P.application().prices(P.preferences(), P.conditions());
    const {
      sort,
      direction: unusedDirection,
      ...query
    } = P.preferences().groups.raw;
    const shown = pagination.update({
      records: rows,
      queryKey: JSON.stringify([
        query,
        P.application().conditions(P.conditions()).price,
      ]),
      sort: [sort, unusedDirection],
    }).rows;
    body.replaceChildren();
    for (const record of shown) {
      const row = body.insertRow();
      row.dataset.fishId = record.id;
      row.dataset.recordId = record.rowId;
      const name = cell(row, "name", "", record.name);
      const primary = document.createElement("button");
      const en = document.createElement("small");
      primary.type = "button";
      primary.className = "fish-detail-open";
      primary.dataset.fishDetail = record.id;
      primary.setAttribute("aria-haspopup", "dialog");
      primary.setAttribute("aria-label", record.name + "的鱼类详情");
      primary.dataset.guideNamePrimary = "";
      window.GuideSearchText.append(
        primary,
        record.name,
        P.preferences().groups.raw.search,
      );
      en.dataset.guideNameMeta = "";
      window.GuideSearchText.append(
        en,
        record.en,
        P.preferences().groups.raw.search,
      );
      name.append(primary, en);
      window.GuideSearchText.appendContext(
        name,
        record.searchMatchText,
        P.preferences().groups.raw.search,
      );
      cell(row, "pack", record.pack);
      for (const id of Object.keys(qualityColumns)) {
        const price = record.priceValues[id];
        cell(row, id, definitions.get(id).format(price, record), price);
      }
      cell(
        row,
        "legendary",
        record.legendary ? "传说鱼" : "一般鱼类",
        record.legendary,
      );
      habitatCells(
        row,
        record,
        userState.read().season,
        P.preferences().groups.raw.search,
      );
    }
    document.querySelector("#empty").hidden = rows.length > 0;
    for (const button of table.querySelectorAll("th button[data-key]")) {
      const active = button.dataset.key === key;
      button.textContent =
        button.dataset.label +
        " " +
        (active ? (direction === -1 ? "▼" : "▲") : "↕");
      button.parentElement.setAttribute(
        "aria-sort",
        active ? (direction === -1 ? "descending" : "ascending") : "none",
      );
    }
  }
  function renderPending() {
    if (!dirty || !P.visible(table)) {
      return;
    }
    dirty = false;
    draw();
    window.refreshFishTable?.(table);
  }
  function render() {
    const conditions = P.application().conditions(P.conditions()).price;
    const query = P.preferences().groups.raw;
    const next = JSON.stringify([
      query,
      conditions.profession,
      conditions.rivera,
      query.search.trim() ? P.visibleColumns(table.id) : null,
    ]);
    if (renderKey !== next) {
      renderKey = next;
      dirty = true;
    }
    renderPending();
  }
  for (const button of table.querySelectorAll("th button[data-key]")) {
    button.dataset.label = button.textContent.replace(/[↕▼▲]/g, "").trim();
    P.bind(button, "click", () => {
      const next = button.dataset.key;
      userState.update({
        sort: next,
        direction:
          key === next
            ? -direction
            : Object.hasOwn(qualityColumns, next)
              ? -1
              : 1,
      });
    });
  }
  for (const control of [kind, season]) {
    P.bind(control, "change", () => userState.save(control));
  }
  P.bind(search, "input", () => userState.save(search));
  P.controlGroups(
    document.getElementById("app-fish-raw").querySelector(".tools"),
    [
      {
        id: "filters",
        nodes: [
          pack,
          season.closest("label"),
          kind.closest("label"),
          search.closest("label"),
        ],
        resetId: "fish:raw",
        reset() {
          userState.reset("filters");
          restore();
        },
      },
    ],
  );
  P.register({
    restore,
    render,
    deactivate() {
      sourcePicker.close();
      pagination.deactivate();
    },
    dispose() {
      pagination.dispose();
      dirty = false;
      renderKey = null;
      body.replaceChildren();
    },
  });
  P.watch(renderPending);
})();
