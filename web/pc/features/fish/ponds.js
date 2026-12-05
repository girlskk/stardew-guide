(() => {
  "use strict";
  const P = window.GuideFishPage;
  const visibility = window.reportVisibility;
  let economyDirty = true;
  let materialsDirty = true;
  const el = (id) => document.querySelector("#pond-" + id);
  const pack = el("pack");
  const population = el("pop");
  const search = el("search");
  const body = el("body");
  const definitions = new Map(
    window.FishState.columnDefinitions("pond-table").map((column) => [
      column.id,
      column,
    ]),
  );
  const materialDefinitions = new Map(
    window.FishState.columnDefinitions("pond-material-table").map((column) => [
      column.id,
      column,
    ]),
  );
  let displaySearch = "";
  let sort = "income";
  let direction = -1;
  let materialSort = "product";
  let materialDirection = 1;
  let active = null;
  let activeMode = "economy";
  let economyRenderKey = null;
  let materialRenderKey = null;
  let detailConditionKey = null;
  const rowReleases = { economy: [], materials: [] };
  function releaseRows(mode) {
    while (rowReleases[mode].length) {
      rowReleases[mode].pop()();
    }
  }
  function productButton(label, reference, recordId) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "fish-detail-open";
    button.dataset.pondProductId = reference.id;
    button.dataset.pondProductReference = JSON.stringify(reference);
    button.dataset.pondProductRecord = recordId;
    window.GuideSearchText.append(button, label, displaySearch);
    return button;
  }
  function openProduct(button) {
    if (!P.isActive()) {
      return;
    }
    const reference = JSON.parse(button.dataset.pondProductReference);
    const recordId = button.dataset.pondProductRecord;
    const dialog = el("dialog");
    const inside = dialog.contains(button);
    const fishId = active?.id;
    const mode = activeMode;
    const scroll = inside
      ? window.GuideDialogChrome.scroller(dialog).scrollTop
      : 0;
    const view = P.current().context.view;
    if (inside) {
      dialog.close();
    }
    window.GuideItemDetails.open(reference, {
      trigger: button,
      resolveTrigger() {
        return (
          [...document.querySelectorAll("[data-pond-product-record]")].find(
            (node) =>
              node.dataset.pondProductRecord === recordId && P.visible(node),
          ) || null
        );
      },
      ...(inside
        ? {
            onReturn() {
              if (
                !P.isActive() ||
                P.current().context.view !== view ||
                active?.id !== fishId
              ) {
                return;
              }
              show({ id: fishId }, mode);
              window.GuideDialogChrome.scroller(dialog).scrollTop = scroll;
              [
                ...el("detail-body").querySelectorAll(
                  "[data-pond-product-record]",
                ),
              ]
                .find((node) => node.dataset.pondProductRecord === recordId)
                ?.focus({ preventScroll: true });
            },
          }
        : {}),
    });
  }
  P.bind(el("detail-body"), "click", (event) => {
    const button = event.target.closest("[data-pond-product-reference]");
    if (button) {
      openProduct(button);
    }
  });
  P.bind(el("material-body"), "click", (event) => {
    const button = event.target.closest("[data-pond-product-reference]");
    if (button) {
      openProduct(button);
    }
  });

  function listenRow(button, mode, callback) {
    const handler = () => {
      if (P.visible(button)) {
        callback();
      }
    };
    button.addEventListener("click", handler);
    rowReleases[mode].push(() => button.removeEventListener("click", handler));
  }
  const seasonControls = [el("season"), el("material-season")];
  let objectSeason = "all";
  function syncSeason(value) {
    const next = value;
    const changed =
      objectSeason !== next ||
      seasonControls.some((control) => control.value !== next);
    objectSeason = next;
    for (const control of seasonControls) {
      control.value = next;
    }
    if (changed) {
      economyDirty = true;
      materialsDirty = true;
    }
    return changed;
  }
  function restoreSeason() {
    return syncSeason(P.pondSeason());
  }
  function changeSeason(event) {
    P.setPondSeason(event.target.value);
  }
  for (const control of seasonControls) {
    P.bind(control, "change", changeSeason);
  }
  const number = (n) => window.GuideSemanticColumns.formatNumber(n);
  const money = (n) => window.GuideSemanticColumns.formatNumber(n, "g");
  const pct = (n) => number(n * 100) + "%";
  const economyState = P.group("pond-economy", { population, search });
  const materialControls = Object.fromEntries(
    ["pop", "search"].map((key) => [key, el("material-" + key)]),
  );
  const materialsState = P.group("pond-materials", materialControls);
  const materialChoices = [
    { id: "special", label: "全部非鱼卵材料", available: true },
    { id: "all", label: "全部产物（含鱼卵）", available: true },
    { id: "roe", label: "鱼卵", available: true },
    ...P.application().catalogue().materialChoices,
  ];
  function materialChoiceRecords(selectedId) {
    const choices = materialChoices.filter(
      (choice) => choice.available || choice.id === selectedId,
    );
    const counts = new Map();
    for (const choice of choices) {
      counts.set(choice.label, (counts.get(choice.label) || 0) + 1);
    }
    return choices.map((choice) => ({
      ...choice,
      ...(!choice.available ? { description: "所选内容未包含此产出" } : {}),
      ...(counts.get(choice.label) > 1 ? { disambiguationId: choice.id } : {}),
    }));
  }
  const materialChooser = window.GuideSearchChoice.create({
    host: el("material-item-control"),
    input: el("material-item"),
    popup: el("material-item-popup"),
    list: el("material-item-options"),
    status: el("material-item-status"),
    empty: el("material-item-empty"),
    isActive: () => P.visible(el("material-item-control")),
    retainSelectedLabel: true,
    onChoose(id) {
      materialsState.update({ item: id });
      restoreControls();
    },
    onInputClear() {
      materialsState.update({ item: "special" });
      restoreControls();
    },
  });
  P.registerCleanup(() => materialChooser.dispose());
  const economyPicker = P.sourcePicker(pack, {
    read: () => economyState.read().contentPacks,
    onChange: (contentPacks) => economyState.update({ contentPacks }),
  });
  const materialsPicker = P.sourcePicker(el("material-pack"), {
    read: () => materialsState.read().contentPacks,
    onChange: (contentPacks) => materialsState.update({ contentPacks }),
  });
  function restoreControls() {
    restoreSeason();
    const economyChanged = economyState.restore();
    const materialsChanged = materialsState.restore();
    const saved = economyState.read();
    const materialSaved = materialsState.read();
    economyPicker.restore();
    materialsPicker.restore();
    materialChooser.update(
      materialChoiceRecords(materialSaved.item),
      materialSaved.item,
    );
    const nextSort = saved.sort;
    const nextDirection = saved.direction;
    const nextMaterialSort = materialSaved.sort;
    const nextMaterialDirection = materialSaved.direction;
    if (economyChanged || sort !== nextSort || direction !== nextDirection) {
      economyDirty = true;
    }
    if (
      materialsChanged ||
      materialSort !== nextMaterialSort ||
      materialDirection !== nextMaterialDirection
    ) {
      materialsDirty = true;
    }
    sort = nextSort;
    direction = nextDirection;
    materialSort = nextMaterialSort;
    materialDirection = nextMaterialDirection;
    let view = saved.view;
    setView(["economy", "materials"].includes(view) ? view : "economy");
  }
  function textCell(row, s, key, value) {
    const c = row.insertCell();
    window.GuideSearchText.set(c, s, displaySearch);
    if (key) {
      c.dataset.columnId = key;
      c.dataset.key = key;
      c.dataset.value = String(value ?? s);
    }
    return c;
  }
  function small(c, s) {
    const e = document.createElement("small");
    e.dataset.guideNameMeta = "";
    window.GuideSearchText.set(e, s, displaySearch);
    c.append(e);
  }
  function fishCell(row, r, mode) {
    row.dataset.fishId = r.id;
    const c = row.insertCell();
    const b = document.createElement("button");
    c.dataset.columnId = "name";
    b.dataset.guideNamePrimary = "";
    window.GuideSearchText.set(b, r.name, displaySearch);
    listenRow(b, mode, () => {
      el("detail-search").value = "";
      show(r, mode);
    });
    c.append(b);
    small(c, r.en);
    window.GuideSearchText.appendContext(c, r.searchMatchText, displaySearch);
    if (!r.applicableSeasons.length) {
      small(c, "未标注适用季节");
    }
    if (r.notes.length) {
      small(c, "有配置限制，点击查看");
    }
  }
  function headers(table, key, dir) {
    table.querySelectorAll("th button[data-key]").forEach((b) => {
      const label = b.textContent.replace(/[↕▲▼]/g, "").trim();
      const on = b.dataset.key === key;
      b.textContent = label + " " + (on ? (dir === -1 ? "▼" : "▲") : "↕");
      b.parentElement.setAttribute(
        "aria-sort",
        on ? (dir === -1 ? "descending" : "ascending") : "none",
      );
    });
  }
  function detailResult() {
    if (!active) {
      return null;
    }
    const request =
      activeMode === "materials"
        ? P.preferences().groups["pond-materials"].pop
        : P.preferences().groups["pond-economy"].population;
    return P.application().pondDetail(
      active.id,
      { population: Number(request), search: el("detail-search").value },
      P.conditions(),
    );
  }
  function show(r, mode = "economy") {
    if (!P.isActive()) {
      return;
    }
    active = r;
    activeMode = mode;
    const result = detailResult();
    if (result.status === "unavailable") {
      return;
    }
    const { fish, income, conditions: current, processing } = result;
    el("title").textContent = fish.name + " · 鱼塘详情";
    el("subtitle").textContent =
      fish.pack +
      " · 当前按 " +
      result.population +
      " / " +
      fish.maxPopulation +
      " 条 · " +
      (fish.breeds
        ? "每 " + fish.spawnDays + " 天繁殖1条（有空位且已扩容）"
        : "不自然繁殖") +
      " · " +
      (current.goldenCracker ? "金色动物饼干已计入数量" : "无金色动物饼干");
    el("note").textContent =
      fish.notes.join(" ") +
      " 每日概率按当前鱼群计算，满塘概率用于比较；未达到最低鱼群时标为鱼群不足。" +
      (current.goldenCracker
        ? " 金色动物饼干已计入数量，不增加产出概率。"
        : " 产出数量按未使用金色动物饼干计算。") +
      (fish.rewards.some((reward) => reward.extraRoe)
        ? " 鱼卵数量列不含随机额外鱼卵；日均数量已计入平均额外约" +
          number(0.25) +
          "份，并应用饼干倍率。"
        : "");
    drawDetailRows(result);
    el("gates").replaceChildren();
    if (!result.gates.length) {
      const p = document.createElement("p");
      p.textContent = "无需扩容，初始容量 " + fish.initialPopulation + " 条。";
      el("gates").append(p);
    }
    for (const gate of result.gates) {
      const p = document.createElement("p");
      p.textContent =
        "容量 " +
        gate.fromPopulation +
        "→" +
        gate.toPopulation +
        " 条：" +
        gate.choices.join(" 或 ");
      el("gates").append(p);
    }
    el("processing").textContent = processing.hasRoe
      ? "鱼卵 " +
        money(processing.roePrice) +
        "g/份 → 罐头瓶 → " +
        processing.agedType +
        " " +
        money(processing.agedPrice) +
        "g/份；加工 " +
        window.GuideSemanticColumns.formatDeviceDays(
          processing.minutes / 1600,
        ) +
        "。" +
        (processing.artisan ? "已计工匠。" : "未计工匠。")
      : "该鱼塘不产鱼卵。";
    el("acquisition").textContent = result.acquisition.summary;
    el("acquisition-open").hidden = !result.acquisition.available;
    el("acquisition-open").dataset.fishId = fish.id;
    el("dialog").showModal();
  }
  P.bind(el("acquisition-open"), "click", () => {
    if (!P.isActive() || !active) {
      return;
    }
    const fishId = active.id;
    const mode = activeMode;
    const scroll = window.GuideDialogChrome.scroller(el("dialog")).scrollTop;
    const context = P.current().context;
    const returnContext = JSON.stringify([
      context.view,
      context.entity || null,
    ]);
    el("dialog").close();
    const restore = () => {
      const current = P.current().context;
      if (
        !P.isActive() ||
        active?.id !== fishId ||
        JSON.stringify([current.view, current.entity || null]) !== returnContext
      ) {
        return;
      }
      show({ id: fishId }, mode);
      window.GuideDialogChrome.scroller(el("dialog")).scrollTop = scroll;
      el("acquisition-open").focus({ preventScroll: true });
    };
    if (
      !window.GuideFishHabitats.open(fishId, {
        season: P.pondSeason() === "all" ? "" : P.pondSeason(),
        onReturn: restore,
      })
    ) {
      restore();
    }
  });
  function drawDetailRows(result = detailResult()) {
    if (!active) {
      return;
    }
    displaySearch = el("detail-search").value;
    if (!result || result.status === "unavailable") {
      el("dialog").close();
      return;
    }
    const detail = el("detail-body");
    detail.replaceChildren();
    for (const value of result.rows) {
      const reward = value.reward;
      const tr = detail.insertRow();
      tr.dataset.rewardId = reward.id;
      tr.dataset.recordId = value.rowId;
      const product = tr.insertCell();
      product.append(
        productButton(
          reward.name,
          {
            id: "(O)" + reward.id,
            quality: 0,
            preserve: reward.roe ? "(O)" + active.id : null,
          },
          value.rowId,
        ),
      );
      textCell(tr, reward.population + " 条");
      textCell(
        tr,
        (value.min === value.max
          ? number(value.min)
          : number(value.min) + "–" + number(value.max)) +
          (reward.extraRoe ? "＋随机额外" : ""),
      );
      textCell(tr, money(value.salePrice) + " g", "salePrice", value.salePrice);
      textCell(tr, pct(value.chance));
      textCell(tr, pct(value.fullChance));
      textCell(
        tr,
        {
          unreachable: "不可触发：超过容量",
          waiting: "当前鱼群不足",
          ready: "可产出",
        }[value.statusCode],
      );
    }
  }
  P.bind(el("detail-search"), "input", () => drawDetailRows());
  P.controlGroups(el("dialog").querySelector(".tools"), [
    {
      id: "filters",
      nodes: [el("detail-search").closest("label")],
      resetId: "fish:pond-detail",
      reset() {
        el("detail-search").value = "";
        drawDetailRows();
      },
    },
  ]);
  function renderPending() {
    if (economyDirty && P.visible(el("table"))) {
      economyDirty = false;
      renderEconomy();
      window.refreshFishTable?.(el("table"));
    }
    if (materialsDirty && P.visible(el("material-table"))) {
      materialsDirty = false;
      drawMaterials();
    }
  }
  window.mountTableToolbar(el("table"), el("empty"));
  window.mountTableToolbar(el("material-table"), el("material-empty"));
  const economyPagination = window.GuideTablePagination.mount({
    table: el("table"),
    isActive: () => P.visible(el("table")),
    onPage() {
      renderEconomy();
      window.refreshFishTable?.(el("table"));
    },
  });
  const materialsPagination = window.GuideTablePagination.mount({
    table: el("material-table"),
    isActive: () => P.visible(el("material-table")),
    onPage: drawMaterials,
  });
  function paging(mode, records, pagination) {
    const { sort, direction, view, ...query } =
      P.preferences().groups["pond-" + mode];
    const conditions = P.application().conditions(P.conditions()).pond;
    return pagination.update({
      records,
      queryKey: JSON.stringify([query, objectSeason, conditions]),
      sort: [sort, direction],
    }).rows;
  }
  function renderEconomy() {
    displaySearch = P.preferences().groups["pond-economy"].search;
    releaseRows("economy");
    const projected = P.application().pondEconomy(
      P.preferences(),
      P.conditions(),
    );
    body.replaceChildren();
    for (const r of paging("economy", projected, economyPagination)) {
      const row = body.insertRow();
      row.dataset.recordId = r.rowId;
      fishCell(row, r, "economy");
      textCell(row, r.pack, "pack");
      textCell(
        row,
        r.population + " / " + r.maxPopulation,
        "population",
        r.population,
      );
      for (const key of [
        "roeMean",
        "roeRawIncome",
        "roeIncome",
        "materialIncome",
        "rawIncome",
        "income",
        "gain",
        "processing",
      ]) {
        const definition = definitions.get(key);
        const v = definition.getValue(r);
        const c = textCell(row, definition.format(v, r), key, v);
        if (key === "materialIncome") {
          c.title =
            r.materialValues
              .map((p) => p.name + " " + money(p.value) + "g/日")
              .join("；") || "当前无可出售的非鱼卵产物收入";
        }
      }
      textCell(
        row,
        r.breeds ? r.spawnDays + " 天" : "不繁殖",
        "spawn",
        r.spawn,
      );
    }
    el("empty").hidden = projected.length > 0;
    headers(el("table"), sort, direction);
  }
  function drawMaterials() {
    displaySearch = P.preferences().groups["pond-materials"].search;
    releaseRows("materials");
    const selected = P.application().pondMaterials(
      P.preferences(),
      P.conditions(),
    );
    const tbody = el("material-body");
    tbody.replaceChildren();
    for (const g of paging("materials", selected, materialsPagination)) {
      const row = tbody.insertRow();
      row.dataset.materialId = g.id;
      row.dataset.recordId = g.rowId;
      fishCell(
        row,
        {
          ...g.fish,
          applicableSeasons: g.applicableSeasons,
          searchMatchText: g.searchMatchText,
        },
        "materials",
      );
      for (const key of [
        "product",
        "pack",
        "population",
        "minimum",
        "quantity",
        "chance",
        "mean",
        "wait",
        "fullMean",
        "status",
      ]) {
        let text = g[key];
        if (key === "population") {
          text += " / " + g.fish.maxPopulation;
        } else if (key === "chance") {
          text = pct(text);
        } else if (["mean", "fullMean"].includes(key)) {
          text = number(text);
        } else if (key === "wait") {
          text = Number.isFinite(text) ? number(text) : "—";
        }
        const cell = textCell(
          row,
          text,
          key,
          key === "quantity" ? g.quantityMean : g[key],
        );
        if (key === "product") {
          cell.replaceChildren(
            productButton(
              g.product,
              {
                id: "(O)" + g.id,
                quality: 0,
                preserve: g.roe ? "(O)" + g.fish.id : null,
              },
              g.rowId,
            ),
          );
        }
        if (key === "quantity" && g.quantityMean != null) {
          cell.title =
            "单次平均 " +
            number(g.quantityMean) +
            " 份（含随机额外产出与饼干），按此数值排序。";
        }
      }
    }
    el("material-empty").hidden = selected.length > 0;
    headers(el("material-table"), materialSort, materialDirection);
    window.refreshFishTable?.(el("material-table"));
  }
  function economyChange(event) {
    economyState.save(event.target);
  }
  function materialsChange(event) {
    materialsState.save(event.target);
  }
  P.bind(population, "change", economyChange);
  P.bind(search, "input", economyChange);
  P.bind(el("material-pop"), "change", materialsChange);
  P.bind(el("material-search"), "input", materialsChange);
  el("table")
    .querySelectorAll("th button[data-key]")
    .forEach((b) =>
      P.bind(b, "click", () => {
        direction =
          sort === b.dataset.key
            ? -direction
            : ["name", "pack", "spawn"].includes(b.dataset.key)
              ? 1
              : -1;
        sort = b.dataset.key;
        economyState.update({ sort, direction });
      }),
    );
  el("material-table")
    .querySelectorAll("th button[data-key]")
    .forEach((b) =>
      P.bind(b, "click", () => {
        materialDirection =
          materialSort === b.dataset.key
            ? -materialDirection
            : ["name", "product", "pack", "minimum", "wait", "status"].includes(
                  b.dataset.key,
                )
              ? 1
              : -1;
        materialSort = b.dataset.key;
        materialsState.update({
          sort: materialSort,
          direction: materialDirection,
        });
      }),
    );
  function setView(view) {
    for (const mode of ["economy", "materials"]) {
      el(mode + "-panel").hidden = mode !== view;
      el(mode + "-tab").setAttribute("aria-selected", String(mode === view));
    }
  }
  function switchView(view) {
    economyState.update({ view });
    if (visibility) {
      visibility.refresh();
    } else {
      renderPending();
      window.fitReportTable?.(
        el(view === "economy" ? "table" : "material-table"),
      );
    }
  }
  for (const mode of ["economy", "materials"]) {
    P.bind(el(mode + "-tab"), "click", () => switchView(mode));
  }
  for (const [mode, state] of [
    ["economy", economyState],
    ["materials", materialsState],
  ]) {
    const isEconomy = mode === "economy";
    const searchControl = isEconomy ? search : materialControls.search;
    const packControl = isEconomy ? pack : el("material-pack");
    const seasonControl = isEconomy ? el("season") : el("material-season");
    const populationControl = isEconomy ? population : materialControls.pop;
    P.controlGroups(el(mode + "-panel").querySelector(".tools"), [
      {
        id: "filters",
        nodes: [
          packControl,
          seasonControl.closest("label"),
          ...(!isEconomy ? [el("material-item-control")] : []),
          searchControl.closest("label"),
        ],
        resetId: "fish:pond-" + mode,
        reset() {
          const initial = window.FishState.defaults(
            P.application().catalogue(),
          ).pondSeason;
          state.reset("filters", { pondSeason: initial });
          restoreControls();
        },
      },
      {
        id: "planning",
        nodes: [populationControl.closest("label")],
        resetId: "fish:pond-" + mode,
        reset() {
          state.reset("planning");
          restoreControls();
        },
      },
    ]);
  }
  P.register({
    restore: restoreControls,
    render() {
      const current = P.application().conditions(P.conditions()).pond;
      const { view: unused, ...economy } = economyState.read();
      const materials = materialsState.read();
      // Price and quantity inputs are explicit; the object season only filters
      // records. Column order and empty-query visibility keep existing rows; a
      // nonempty query refreshes its visible match excerpt when columns change.
      const valueConditions = [
        "rancher",
        "artisan",
        "fishingProfession",
        "tiller",
        "tapper",
        "blacksmith",
        "gemologist",
        "bearKnowledge",
        "artifactGuide",
        "goldenCracker",
      ].map((key) => current[key]);
      const nextEconomy = JSON.stringify([
        economy,
        objectSeason,
        valueConditions,
        economy.search.trim() ? P.visibleColumns("pond-table") : null,
      ]);
      const nextMaterials = JSON.stringify([
        materials,
        objectSeason,
        current.goldenCracker,
        materials.search.trim()
          ? P.visibleColumns("pond-material-table")
          : null,
      ]);
      const nextDetail = JSON.stringify([
        valueConditions,
        economy.population,
        materials.pop,
      ]);
      if (economyRenderKey !== nextEconomy) {
        economyRenderKey = nextEconomy;
        economyDirty = true;
      }
      if (materialRenderKey !== nextMaterials) {
        materialRenderKey = nextMaterials;
        materialsDirty = true;
      }
      const detailChanged = detailConditionKey !== nextDetail;
      detailConditionKey = nextDetail;
      renderPending();
      if (detailChanged && active && el("dialog").open) {
        show(active, activeMode);
      }
    },
    deactivate() {
      active = null;
      economyPagination.deactivate();
      materialsPagination.deactivate();
      economyPicker.close();
      materialsPicker.close();
      materialChooser.close();
    },
    dispose() {
      active = null;
      economyPagination.dispose();
      materialsPagination.dispose();
      economyRenderKey = null;
      materialRenderKey = null;
      detailConditionKey = null;
      releaseRows("economy");
      releaseRows("materials");
      body.replaceChildren();
      el("material-body").replaceChildren();
      el("detail-body").replaceChildren();
    },
  });
  P.watch(renderPending);
})();
