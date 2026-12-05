(() => {
  const S = window.FishState;
  const V = window.FishingSitePresenter;
  const P = window.GuideFishPage;
  const visibility = window.reportVisibility;
  const root = document.querySelector("#fishing-sites");
  const $ = (id) => document.getElementById(id);
  const el = (tag, text) => {
    const e = document.createElement(tag);
    if (text != null) {
      e.textContent = text;
    }
    return e;
  };
  const inputIds = [
    "season",
    "day",
    "start",
    "end",
    "weather",
    "level",
    "depth",
    "perfect",
    "bobbers",
    "rod",
    "search",
  ];
  for (let minutes = 360; minutes <= 1560; minutes += 30) {
    const time = Math.floor(minutes / 60) * 100 + (minutes % 60);
    for (const id of ["start", "end"]) {
      if (id === "start" ? minutes < 1560 : minutes > 360) {
        const option = el("option", V.timeLabel(time));
        option.value = String(time);
        $("site-" + id).append(option);
      }
    }
  }
  $("site-start").value = "600";
  $("site-end").value = "2600";
  $("site-season").value = "all";
  $("site-level").value = "10";
  let sort = "best";
  let direction = -1;
  let active = null;
  let pagination = null;
  let rowsCache = [];
  let result = null;
  let pending = true;
  let conditionKey = null;
  let preferenceKey = null;
  let columnKey = null;
  const tableReleases = new Map();
  const rowNodes = new Map();
  function clearListeners(list) {
    while (list.length) {
      list.pop()();
    }
  }
  function listenDynamic(target, type, callback, releases) {
    const handler = (event) => {
      if (P.visible(target)) {
        callback(event);
      }
    };
    target.addEventListener(type, handler);
    releases.push(() => target.removeEventListener(type, handler));
  }
  const userState = P.group(
    "sites",
    Object.fromEntries(inputIds.map((id) => [id, $("site-" + id)])),
  );
  const sourcePicker = P.sourcePicker($("site-pack"), {
    read: () => userState.read().contentPacks,
    onChange: (contentPacks) => userState.update({ contentPacks }),
  });
  function restoreControls() {
    const changed = userState.restore();
    const saved = userState.read();
    const next = JSON.stringify(saved);
    sourcePicker.restore();
    if (changed || preferenceKey !== next) {
      pending = true;
    }
    preferenceKey = next;
    sort = saved.sort;
    direction = saved.direction;
    syncRod();
    return changed;
  }
  function openDetail(site) {
    if (!P.visible(root)) {
      return;
    }
    active = site.id;
    $("site-detail-search").value = "";
    renderDetail();
    $("site-dialog").showModal();
    window.GuideDialogChrome.scroller($("site-dialog")).scrollTop = 0;
    $("site-dialog-title").focus({ preventScroll: true });
  }
  function columnTitle(definition) {
    const descriptions = {
      raw: "按预计品质、捕获占比及持续时长加权的直卖期望收益",
      smoked:
        "加工后收益：熏鱼售价扣煤成本后，按预计品质、捕获占比及持续时长加权；未扣鱼的直卖收益",
      best: "择优收益：每条鱼的每种品质先择优采用直卖收益或扣煤后的加工后收益，再按捕获占比与持续时长加权",
      timeLabel: "本行计算的起止时间",
      depth: "本行计算使用的水深",
      count: "当前来源范围的当季潜在鱼种数",
      fish: "当前来源范围的当季潜在鱼种",
      coverage: "计入模型的鱼种数 / 当季潜在鱼种数",
      notes: "未计入的规则、未覆盖时段及其他钓点备注",
    };
    return (
      (descriptions[definition.id] || definition.label) +
      (definition.unit ? "；单位：" + definition.unit : "")
    );
  }
  function table(id, columns, rows, key, dir, onSort) {
    const searchQuery = P.preferences().groups.sites.search;
    const t = $(id);
    const definitions = new Map(
      S.columnDefinitions(id).map((column) => [column.id, column]),
    );
    const headingBreaks = { raw: 2, smoked: 3, best: 2 };
    let body = t.tBodies[0];
    let heading = t.tHead.rows[0];
    if (!heading) {
      const listeners = [];
      tableReleases.set(id, listeners);
      heading = el("tr");
      t.tHead.append(heading);
      for (const [k] of columns) {
        const th = el("th");
        const button = el("button");
        th.dataset.columnId = k;
        button.dataset.key = k;
        button.className = "sort-button";
        button.title = columnTitle(definitions.get(k));
        listenDynamic(button, "click", () => onSort(k), listeners);
        th.append(button);
        heading.append(th);
      }
      listenDynamic(
        body,
        "click",
        (event) => {
          const button = event.target.closest("[data-site-detail]");
          if (button) {
            const record = rowsCache.find(
              (row) => row.rowId === button.closest("tr").dataset.recordId,
            );
            if (record) {
              openDetail(record.site);
            }
          }
        },
        listeners,
      );
      window.FishColumns.attach(t);
      window.mountTableToolbar(t, $("site-status"));
    }
    for (const [k, label] of columns) {
      const th = [...heading.cells].find((cell) => cell.dataset.columnId === k);
      const button = th.querySelector("button");
      const arrow = key === k ? (dir < 0 ? "▼" : "▲") : "↕";
      const split = headingBreaks[k];
      button.replaceChildren();
      if (split) {
        for (const [index, text] of [
          label.slice(0, split),
          label.slice(split),
        ].entries()) {
          const line = el("span", text + (index === 1 ? arrow : ""));
          line.className = "site-column-heading-line";
          line.dataset.tableMeasureNowrap = "";
          button.append(line);
        }
      } else {
        button.textContent = label + " " + arrow;
      }
      th.setAttribute(
        "aria-sort",
        key === k ? (dir < 0 ? "descending" : "ascending") : "none",
      );
    }
    const shown = [];
    for (const record of rows) {
      let item = rowNodes.get(record.rowId);
      if (!item) {
        const row = el("tr");
        row.dataset.recordId = record.rowId;
        row.dataset.siteId = record.site.id;
        item = { row, record: null, query: null };
        rowNodes.set(record.rowId, item);
      }
      if (item.record !== record || item.query !== searchQuery) {
        item.row.replaceChildren();
        for (const [k] of columns) {
          const td = el("td");
          const definition = definitions.get(k);
          const value = definition.getValue(record);
          td.dataset.columnId = k;
          td.dataset.siteColumn = k;
          if (k === "name") {
            const button = el("button");
            window.GuideSearchText.append(button, record.name, searchQuery);
            button.type = "button";
            button.className = "site-open";
            button.dataset.siteDetail = record.site.id;
            button.dataset.guideNamePrimary = "";
            td.append(button);
            window.GuideSearchText.appendContext(
              td,
              record.searchMatchText,
              searchQuery,
            );
          } else {
            window.GuideSearchText.set(
              td,
              definition.format(value, record),
              searchQuery,
            );
            if (definition.kind === "number") {
              td.classList.add("number");
            }
          }
          item.row.append(td);
        }
        item.record = record;
        item.query = searchQuery;
      }
      shown.push(item.row);
    }
    body.replaceChildren(...shown);
    window.refreshFishTable?.(t);
  }
  function renderDetail() {
    if (!P.isActive() || !active) {
      return;
    }
    const search = $("site-detail-search").value;
    const detail = P.application().siteDetail(active, { search });
    const rows = detail.rows;
    if (detail.status === "unavailable") {
      $("site-dialog").close();
      return;
    }
    const dialog = $("site-dialog");
    dialog.dataset.siteId = detail.site.id;
    dialog.dataset.locationId = detail.site.locationId;
    dialog.dataset.locationAreaId = detail.site.locationAreaId ?? "";
    $("site-dialog-title").textContent = detail.site.name + " · 钓鱼资料";
    $("site-dialog-note").textContent =
      detail.site.sourceLabel + " · 全部季节的鱼竿捕获记录";
    const body = $("site-detail-body");
    body.replaceChildren();
    for (const record of rows) {
      const tr = body.insertRow();
      tr.dataset.recordId = record.rowId;
      tr.dataset.fishId = record.fishId;
      tr.dataset.habitatId = record.habitatId;
      for (const field of [
        "name",
        "season",
        "time",
        "weather",
        "method",
        "notes",
      ]) {
        const td = tr.insertCell();
        td.dataset.siteField = field;
        if (field === "name") {
          const button = el("button");
          button.type = "button";
          button.className = "fish-detail-open";
          button.dataset.siteFishOpen = record.fishId;
          window.GuideSearchText.append(button, record.name, search);
          td.append(button);
        } else {
          window.GuideSearchText.set(td, record[field], search);
        }
        if (field === "name") {
          const meta = el("small");
          window.GuideSearchText.set(
            meta,
            [record.en, record.pack].filter(Boolean).join(" · "),
            search,
          );
          td.append(meta);
        }
      }
    }
    $("site-detail-empty").hidden = rows.length > 0;
  }
  const columns = S.columnDefinitions("fishing-sites-table").map((column) => [
    column.id,
    column.label,
  ]);
  function draw() {
    if (!P.visible(root)) {
      pending = true;
      return;
    }
    const t = $("fishing-sites-table");
    if (!pagination) {
      table(t.id, columns, [], sort, direction, changeSort);
      pagination = window.GuideTablePagination.mount({
        table: t,
        isActive: () => P.visible(root),
        onPage: draw,
      });
    }
    const {
      sort: unusedSort,
      direction: unusedDirection,
      ...query
    } = P.preferences().groups.sites;
    const shown = pagination.update({
      records: rowsCache,
      queryKey: JSON.stringify([
        query,
        P.application().conditions(P.conditions()).site,
      ]),
      sort: [sort, direction],
    }).rows;
    table(t.id, columns, shown, sort, direction, changeSort);
    const status = $("site-status");
    const invalid = result?.status === "invalid-range";
    status.textContent = invalid
      ? "结束时间必须晚于开始时间，请调整时间范围。"
      : rowsCache.length
        ? ""
        : "没有符合条件的钓点，请调整筛选或搜索。";
    status.hidden = !!rowsCache.length && !invalid;
  }
  function changeSort(key) {
    userState.update({
      sort: key,
      direction:
        key === sort
          ? -direction
          : [
                "name",
                "seasonLabel",
                "timeLabel",
                "weatherLabel",
                "depth",
              ].includes(key)
            ? 1
            : -1,
    });
  }
  function userChange() {
    syncRod();
    const change = {};
    for (const id of inputIds) {
      change[id] = $("site-" + id).value;
    }
    userState.update(change);
  }
  function renderPending() {
    if (!pending || !P.visible(root)) {
      return;
    }
    pending = false;
    renderRows();
  }
  function syncRod() {
    const advanced = $("site-rod").value === "advanced";
    $("site-bobbers").querySelector('option[value="2"]').disabled = !advanced;
    if (!advanced && Number($("site-bobbers").value) > 1) {
      $("site-bobbers").value = "1";
    }
  }
  function renderRows() {
    syncRod();
    result = P.application().sites(P.preferences(), P.conditions());
    rowsCache = result.rows;
    $("site-quality-summary").textContent = result.quality
      ? "预计品质：" +
        V.qualityLabel(result.quality) +
        "（自动计算，已计入收益）"
      : "鱼品质按各行水深分别计算，并已计入主表收益。";
    const live = new Set(rowsCache.map((row) => row.rowId));
    for (const id of rowNodes.keys()) {
      if (!live.has(id)) {
        rowNodes.delete(id);
      }
    }
    draw();
  }
  for (const id of inputIds) {
    P.bind($("site-" + id), id === "search" ? "input" : "change", userChange);
  }
  P.bind($("site-detail-search"), "input", renderDetail);
  P.bind($("site-detail-body"), "click", (event) => {
    const button = event.target.closest("[data-site-fish-open]");
    if (!button || !P.isActive() || !active) {
      return;
    }
    const siteId = active;
    const scroll = window.GuideDialogChrome.scroller(
      $("site-dialog"),
    ).scrollTop;
    const rowId = button.closest("tr")?.dataset.recordId;
    const view = P.current().context.view;
    $("site-dialog").close();
    window.GuideFishDetails.open(button.dataset.siteFishOpen, {
      trigger: button,
      onReturn() {
        if (!P.isActive() || P.current().context.view !== view) {
          return;
        }
        active = siteId;
        renderDetail();
        $("site-dialog").showModal();
        window.GuideDialogChrome.scroller($("site-dialog")).scrollTop = scroll;
        [...$("site-detail-body").querySelectorAll("[data-site-fish-open]")]
          .find((node) => node.closest("tr")?.dataset.recordId === rowId)
          ?.focus({ preventScroll: true });
      },
    });
  });
  P.bind($("site-dialog"), "close", () => {
    if (!$("site-dialog").open) {
      active = null;
    }
  });
  P.bind($("site-full-day"), "click", () =>
    userState.update({ start: 600, end: 2600 }),
  );
  const more = $("site-more-conditions");
  const moreMenu = more.querySelector(".site-more-menu");
  function positionMoreMenu() {
    if (!more.open) {
      return;
    }
    const gap = 8;
    const edge = 12;
    const anchor = more.querySelector("summary").getBoundingClientRect();
    const origin = more.getBoundingClientRect();
    const width = document.documentElement.clientWidth || window.innerWidth;
    const height = window.innerHeight;
    Object.assign(moreMenu.style, {
      left: "0px",
      right: "auto",
      top: "calc(100% + 8px)",
      bottom: "auto",
      maxHeight: "65vh",
    });
    const menu = moreMenu.getBoundingClientRect();
    // Expand rightward by default. Flip left only when the available right side is too narrow.
    let left = anchor.left;
    if (left + menu.width > width - edge) {
      left = anchor.right - menu.width;
    }
    left = Math.max(edge, Math.min(left, width - edge - menu.width));
    moreMenu.style.left = left - origin.left + "px";
    const below = height - edge - anchor.bottom - gap;
    const above = anchor.top - edge - gap;
    const upwards = below < menu.height && above > below;
    moreMenu.style.maxHeight =
      Math.max(0, Math.min(height * 0.65, upwards ? above : below)) + "px";
    if (upwards) {
      moreMenu.style.top = "auto";
      moreMenu.style.bottom = "calc(100% + 8px)";
    }
  }
  P.bind(more, "toggle", positionMoreMenu);
  P.bind(window, "resize", positionMoreMenu);
  P.bind(
    document,
    "scroll",
    (event) => {
      if (!moreMenu.contains(event.target)) {
        positionMoreMenu();
      }
    },
    true,
  );

  P.bind(document, "click", (event) => {
    if (!more.contains(event.target)) {
      more.open = false;
    }
  });
  P.bind(document, "keydown", (event) => {
    if (event.key === "Escape" && more.open) {
      more.open = false;
      more.querySelector("summary").focus();
    }
  });
  P.register({
    restore: restoreControls,
    render() {
      // Reordering a semantic column changes neither the query nor its model.
      // Keep the current table/handle so consecutive keyboard moves retain focus.
      const nextConditions = JSON.stringify(
        P.application().conditions(P.conditions()).site,
      );
      const conditionsChanged = conditionKey !== nextConditions;
      conditionKey = nextConditions;
      const nextColumns = JSON.stringify(
        P.preferences().groups.sites.search.trim()
          ? P.visibleColumns("fishing-sites-table")
          : null,
      );
      if (columnKey !== nextColumns) {
        columnKey = nextColumns;
        pending = true;
      }
      if (conditionsChanged) {
        pending = true;
      }
      renderPending();
    },
    deactivate() {
      active = null;
      pagination?.deactivate();
      more.open = false;
      sourcePicker.close();
    },
    dispose() {
      active = null;
      rowsCache = [];
      result = null;
      conditionKey = null;
      preferenceKey = null;
      columnKey = null;
      for (const listeners of tableReleases.values()) {
        clearListeners(listeners);
      }
      tableReleases.clear();
      pagination?.dispose();
      rowNodes.clear();
      $("fishing-sites-table").replaceChildren();
      $("site-detail-body").replaceChildren();
    },
  });
  P.watch(renderPending);
  P.controlGroups(root.querySelector(".site-filter-panel"), [
    {
      id: "filters",
      nodes: [
        $("site-pack"),
        $("site-season").closest("label"),
        $("site-weather").closest("label"),
        $("site-search"),
      ],
      resetId: "fish:sites",
      reset() {
        userState.reset("filters");
        restoreControls();
      },
    },
    {
      id: "planning",
      nodes: [
        $("site-day").closest("label"),
        root.querySelector(".site-time-range"),
        more,
        $("site-quality-summary"),
      ],
      resetId: "fish:sites",
      reset() {
        userState.reset("planning");
        restoreControls();
      },
    },
  ]);
})();
