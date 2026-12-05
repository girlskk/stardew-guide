(() => {
  const root = document.querySelector("#smoking");
  const table = root.querySelector("table");
  const body = table.tBodies[0];
  const P = window.GuideFishPage;
  let pending = true;
  let renderKey = null;
  const pack = root.querySelector("#smoke-pack");
  const kind = root.querySelector("#smoke-kind");
  const quality = root.querySelector("#smoke-quality");
  const search = root.querySelector("#smoke-search");
  const definitions = new Map(
    window.FishState.columnDefinitions("smoking-table").map((column) => [
      column.id,
      column,
    ]),
  );
  window.mountTableToolbar(table, root.querySelector("#smoke-empty"));
  const pagination = window.GuideTablePagination.mount({
    table,
    isActive: () => P.visible(table),
    onPage() {
      renderRows();
      window.refreshFishTable?.(table);
    },
  });
  let sort = "gain";
  let direction = -1;
  const season = document.querySelector("#smoke-season");
  const userState = P.group("smoking", { kind, quality, search, season });
  const sourcePicker = P.sourcePicker(pack, {
    read: () => userState.read().contentPacks,
    onChange: (contentPacks) => userState.update({ contentPacks }),
  });
  function restoreControls() {
    const controlsChanged = userState.restore();
    const saved = userState.read();
    sourcePicker.restore();
    const nextSort = saved.sort;
    const nextDirection = saved.direction;
    const changed =
      controlsChanged || sort !== nextSort || direction !== nextDirection;
    sort = nextSort;
    direction = nextDirection;
    if (changed) {
      pending = true;
    }
    return changed;
  }
  function userChange(event) {
    userState.save(event.target);
  }
  function render() {
    const c = P.application().conditions(P.conditions());
    const query = P.preferences().groups.smoking;
    const next = JSON.stringify([
      query,
      c.price,
      c.coalPrice,
      query.search.trim() ? P.visibleColumns(table.id) : null,
    ]);
    if (renderKey !== next) {
      renderKey = next;
      pending = true;
    }
    renderPending();
  }
  function renderPending() {
    if (!pending || !P.visible(root)) {
      return;
    }
    pending = false;
    renderRows();
    window.refreshFishTable?.(table);
  }
  function renderRows() {
    const rows = P.application().smoking(P.preferences(), P.conditions());
    const {
      sort: sortKey,
      direction: sortDirection,
      ...query
    } = P.preferences().groups.smoking;
    const c = P.application().conditions(P.conditions());
    const shown = pagination.update({
      records: rows,
      queryKey: JSON.stringify([query, c.price, c.coalPrice]),
      sort: [sortKey, sortDirection],
    }).rows;
    body.replaceChildren();
    shown.forEach((r) => {
      const row = body.insertRow();
      row.dataset.fishId = r.id;
      row.dataset.recordId = r.rowId;
      row.dataset.quality = String(r.quality);
      ["name", "quality", "pack", "raw", "smoked", "gain"].forEach((key) => {
        const cell = row.insertCell();
        cell.dataset.columnId = key;
        cell.dataset.key = key;
        const value = definitions.get(key).getValue(r);
        cell.dataset.value = value;
        window.GuideSearchText.set(
          cell,
          definitions.get(key).format(value, r),
          P.preferences().groups.smoking.search,
        );
        if (key === "gain") {
          cell.className =
            r.gain > 0
              ? "profit-positive"
              : r.gain < 0
                ? "profit-negative"
                : "profit-neutral";
        }
        if (key === "name") {
          const primary = document.createElement("button");
          const en = document.createElement("small");
          primary.type = "button";
          primary.className = "fish-detail-open";
          primary.dataset.smokingFishOpen = r.id;
          primary.setAttribute("aria-haspopup", "dialog");
          primary.dataset.guideNamePrimary = "";
          window.GuideSearchText.append(
            primary,
            r.name,
            P.preferences().groups.smoking.search,
          );
          en.dataset.guideNameMeta = "";
          window.GuideSearchText.append(
            en,
            r.en,
            P.preferences().groups.smoking.search,
          );
          cell.replaceChildren(primary, en);
          window.GuideSearchText.appendContext(
            cell,
            r.searchMatchText,
            P.preferences().groups.smoking.search,
          );
        }
      });
      habitatCells(
        row,
        r,
        userState.read().season,
        P.preferences().groups.smoking.search,
      );
    });
    root.querySelector("#smoke-empty").hidden = rows.length > 0;
    table.querySelectorAll("th button[data-key]").forEach((b) => {
      const active = b.dataset.key === sort;
      b.textContent =
        b.dataset.label + " " + (active ? (direction === -1 ? "▼" : "▲") : "↕");
      b.parentElement.setAttribute(
        "aria-sort",
        active ? (direction === -1 ? "descending" : "ascending") : "none",
      );
    });
  }
  P.bind(body, "click", (event) => {
    const button = event.target.closest("[data-smoking-fish-open]");
    if (!button) {
      return;
    }
    const record = P.application()
      .smoking(P.preferences(), P.conditions())
      .find((row) => row.rowId === button.closest("tr")?.dataset.recordId);
    if (record) {
      window.GuideFishDetails.open(record.fishId, {
        trigger: button,
        reference: record.itemReference,
      });
    }
  });
  table.querySelectorAll("th button[data-key]").forEach((b) => {
    b.dataset.label = b.textContent.replace(/[↕▼▲]/g, "").trim();
    P.bind(b, "click", () => {
      userState.update({
        sort: b.dataset.key,
        direction:
          sort === b.dataset.key
            ? -direction
            : [
                  "name",
                  "pack",
                  "habitatSeasonText",
                  "habitatTimeText",
                  "habitatLocationText",
                ].includes(b.dataset.key)
              ? 1
              : -1,
      });
    });
  });
  [kind, season, quality].forEach((e) => P.bind(e, "change", userChange));
  P.bind(search, "input", userChange);
  P.controlGroups(root.querySelector(".tools"), [
    {
      id: "filters",
      nodes: [
        pack,
        kind.closest("label"),
        season.closest("label"),
        quality.closest("label"),
        search.closest("label"),
      ],
      resetId: "fish:smoking",
      reset() {
        userState.reset("filters");
        restoreControls();
      },
    },
  ]);
  P.register({
    restore: restoreControls,
    render,
    deactivate() {
      sourcePicker.close();
      pagination.deactivate();
    },
    dispose() {
      pagination.dispose();
      pending = false;
      renderKey = null;
      body.replaceChildren();
    },
  });
  P.watch(renderPending);
})();
