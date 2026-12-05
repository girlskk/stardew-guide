(() => {
  "use strict";
  const formatNumber = window.GuideSemanticColumns.formatNumber;
  const raw = JSON.parse(document.getElementById("animal-data").textContent);
  const input = window.GuideAnimalContentModel.resolve(
    raw,
    window.GuideEffectiveInput.create({
      environment: raw.profile,
      contentPacks: window.GUIDE_CONTENT_PACKS ?? null,
    }),
  );
  const D = input.facts.visibleData;
  const S = window.AnimalState;
  const application = window.AnimalApplication.create({ input });
  const $ = (id) => document.getElementById(id);
  const el = (tag, text) => {
    const e = document.createElement(tag);
    if (text !== undefined) {
      e.textContent = text;
    }
    return e;
  };
  const visibility = window.reportVisibility;
  const main = document.querySelector("main");
  const release = [];
  const views = Object.fromEntries(
    ["farming", "products", "slime"].map((kind) => [
      kind,
      { dirty: true, key: null, renderKey: null },
    ]),
  );
  const tables = new Map();
  const animalSources = new Map(D.animals.map((animal) => [animal.id, animal]));
  function bind(target, type, handler) {
    const callback = (event) => {
      if (!lifecycle.isDisposed()) {
        handler(event);
      }
    };
    target.addEventListener(type, callback);
    release.push(() => target.removeEventListener(type, callback));
  }
  const storage = window.AnimalStorage.create({
    storage: {
      getItem: (key) => localStorage.getItem(key),
      setItem: (key, value) => localStorage.setItem(key, value),
    },
    data: raw,
    state: S,
  });
  let preferences = S.defaults(raw);
  let conditions = window.GuideConditions.defaults();
  let sorts = preferences.sorts;
  let activeView = null;
  let productTarget = null;
  let detailReference = null;
  let detailReturn = null;
  let atlas = null;
  const controlGroups = [];
  const request = () => ({
    preferences,
    conditions,
    entity: productTarget ? { kind: "product", id: productTarget } : null,
  });
  function resetSection(kind, section) {
    if (!lifecycle.isActive()) {
      return;
    }
    const current = preferences;
    const next = (section === "filters" ? S.resetFilters : S.resetPlanning)(
      raw,
      current,
      kind,
    );
    const change = {};
    for (const group of ["filters", "devices", "planning"]) {
      const values = Object.fromEntries(
        Object.entries(next[group]).filter(
          ([field, value]) =>
            JSON.stringify(value) !== JSON.stringify(current[group][field]),
        ),
      );
      if (Object.keys(values).length) {
        change[group] = values;
      }
    }
    commit(change);
  }
  const entityStatus = el("p");
  entityStatus.id = "animal-entity-status";
  entityStatus.className = "note";
  entityStatus.hidden = true;
  main.prepend(entityStatus);
  const selected = {};
  const devices = S.deviceIds(D);
  const sourceCatalogues = input.view.sourceCatalogues;
  const sourcePickers = {};
  const controls = {
    planning: Object.fromEntries(
      S.planningControlIds.map((id) => [
        id,
        id === "slimeDays" ? "slime-days" : id,
      ]),
    ),
    filters: {
      house: "house",
      animalSearch: "animal-search",
      productQuality: "product-quality",
      productSearch: "product-search",
      slimeSearch: "slime-search",
    },
  };
  const devicePicker = window.GuideDevicePicker.create({
    items: devices.map((id) => ({ id, label: D.machines[id] })),
    presentation: "field",
    optionClass: "animal-device",
  });
  devicePicker.id = "animal-device-picker";
  devicePicker.querySelector("summary").id = "device-count";
  devicePicker.querySelector('[data-device-picker-action="all"]').id =
    "devices-all";
  devicePicker.querySelector('[data-device-picker-action="none"]').id =
    "devices-none";
  $("animal-device-picker").replaceWith(devicePicker);
  const devicePickerView = window.GuideDevicePicker.mount(devicePicker, {
    onChange: (id, checked) => commit({ devices: { [id]: checked } }),
    onAction: (action) =>
      commit({
        devices: Object.fromEntries(
          devices.map((id) => [id, action === "all"]),
        ),
      }),
  });
  for (const [kind, ids] of Object.entries(sourceCatalogues)) {
    const picker = window.GuideDevicePicker.create({
      items: ids.map((id) => ({
        id,
        label: window.GuideEffectiveInput.sourceLabel(id),
      })),
      label: "来源",
      presentation: "filter",
      optionClass: "animal-source",
    });
    picker.id = kind + "-source-picker";
    $(picker.id).replaceWith(picker);
    sourcePickers[kind] = window.GuideDevicePicker.mount(picker, {
      label: "来源",
      emptyLabel: "未选择",
      selectedUnit: "项",
      onChange: (id, checked) => {
        const selected = preferences.filters[kind + "Sources"];
        commit({
          filters: {
            [kind + "Sources"]: ids.filter((key) =>
              key === id ? checked : selected.includes(key),
            ),
          },
        });
      },
      onAction: (action) =>
        commit({
          filters: { [kind + "Sources"]: action === "all" ? [...ids] : [] },
        }),
    });
  }
  const settingPickers = ["animal-planning-picker", "animal-pig-picker"].map(
    (id) =>
      window.GuideDevicePicker.mount($(id), { onChange() {}, onAction() {} }),
  );
  function closePickers() {
    devicePickerView.close();
    for (const picker of [...settingPickers, ...Object.values(sourcePickers)]) {
      picker.close();
    }
  }
  const saveNote = el("p", "动物条件未能保存；本次页面仍使用当前选择。");
  saveNote.className = "note";
  saveNote.setAttribute("role", "status");
  saveNote.id = "animal-save-status";
  saveNote.hidden = true;
  main.prepend(saveNote);
  const readNote = el(
    "p",
    "动物条件未能读取；本次页面保留当前选择，首次使用采用默认值。",
  );
  readNote.className = "note";
  readNote.setAttribute("role", "status");
  readNote.id = "animal-read-status";
  readNote.hidden = true;
  main.prepend(readNote);
  function syncStorageStatus() {
    saveNote.hidden = !storage.isUnsaved();
    readNote.hidden = !storage.isReadFailed();
  }
  function readPreferences() {
    const value = storage.read();
    syncStorageStatus();
    return value;
  }
  function commit(change) {
    return lifecycle.updatePreferences((value) => S.patch(raw, value, change));
  }
  function syncControls() {
    for (const [group, fields] of Object.entries(controls)) {
      for (const [field, id] of Object.entries(fields)) {
        const input = $(id);
        const value = preferences[group][field];
        if (input.type === "checkbox") {
          input.checked = value;
        } else {
          input.value = String(value);
        }
      }
    }
    $("hayDays").setAttribute("max", String(preferences.planning.days));
    $("pigForageDaysPerSeason").setAttribute(
      "max",
      String(D.pigPlanning.seasonDays),
    );
    const planning = application.planning(request());
    const s = planning.conditions;
    devicePickerView.update(s.devices);
    for (const [kind, picker] of Object.entries(sourcePickers)) {
      picker.update(preferences.filters[kind + "Sources"]);
    }
    syncStorageStatus();
    $("truffle-quality-summary").textContent = s.botanist
      ? "植物学家：固定铱星；采集等级当前不影响品质。"
      : planning.truffleQualities
          .map(
            ([quality, probability]) =>
              ({ 0: "普通", 1: "银星", 2: "金星" })[quality] +
              " " +
              formatNumber(probability * 100) +
              "%",
          )
          .join(" · ");
    const pig = planning.pigPlanning;
    $("pig-forage-summary").textContent =
      "全年折合 " +
      formatNumber(pig.annualForageDays) +
      " 天；本计算周期按 " +
      formatNumber(pig.forageDays) +
      " 个有效觅食日估算；默认参考已考虑冬季与雨天。";
    $("truffle-reference-summary").textContent =
      "当前好感的理想参考：" +
      formatNumber(pig.friendshipReferenceTruffles) +
      " 个/有效天；实际受活动时间和空地影响，可自行调整。";
    const reference = {
      annual: D.pigPlanning.referenceAnnualWeatherDays,
      firstYear: D.pigPlanning.firstYearAnnualWeatherDays,
      average: D.pigPlanning.defaultForageDaysPerSeason,
      truffles: D.pigPlanning.defaultTrufflesPerForageDay,
    };
    for (const node of document.querySelectorAll("[data-pig-plan-value]")) {
      node.textContent = String(
        Math.round(reference[node.dataset.pigPlanValue] * 10) / 10,
      );
    }
  }
  function ensureTable(id, kind) {
    if (tables.has(kind)) {
      return tables.get(kind);
    }
    const table = $(id);
    const definitions = S.tableColumns[kind];
    const group = el("colgroup");
    const head = el("thead");
    const heading = el("tr");
    const body = el("tbody");
    const headers = new Map();
    const callbacks = [];
    const rows = new Map();
    const listen = (target, type, handler) => {
      const callback = (event) => {
        if (
          lifecycle.isActive() &&
          (!visibility || visibility.isVisible(table))
        ) {
          handler(event);
        }
      };
      target.addEventListener(type, callback);
      callbacks.push(() => target.removeEventListener(type, callback));
    };
    for (const column of definitions) {
      const col = el("col");
      col.dataset.columnId = column.id;
      col.style.width = column.width + "px";
      group.append(col);
      const header = el("th");
      const button = el("button", column.label + " ↕");
      header.scope = "col";
      header.dataset.columnId = column.id;
      header.dataset.sortKind = column.kind;
      if (column.unit) {
        header.dataset.columnUnit = column.unit;
      }
      header.setAttribute("aria-sort", "none");
      button.type = "button";
      button.className = "sort-button";
      listen(button, "click", () => {
        const [key, direction] = sorts[kind];
        commit({
          sorts: {
            [kind]: [
              column.id,
              key === column.id
                ? -direction
                : column.kind === "number"
                  ? -1
                  : 1,
            ],
          },
        });
      });
      header.append(button);
      heading.append(header);
      headers.set(column.id, { header, button, column });
    }
    head.append(heading);
    table.replaceChildren(group, head, body);
    table.classList.add("fixed-table");
    const empty = $(
      kind === "farming"
        ? "animal-empty"
        : kind === "products"
          ? "product-empty"
          : "slime-empty",
    );
    window.mountTableToolbar?.(table, empty);
    const columns = window.initSemanticTableColumns({
      tables: [table],
      definitions,
      getOrder: () => preferences.columns[kind],
      getVisible: () => preferences.visibleColumns[kind],
      onSettings: (change) =>
        commit({
          ...("order" in change ? { columns: { [kind]: change.order } } : {}),
          ...("visible" in change
            ? { visibleColumns: { [kind]: change.visible } }
            : {}),
        }),
    });
    function select(event) {
      const row = event.target.closest("tr");
      if (!row || !body.contains(row) || !rows.has(row.dataset.recordId)) {
        return;
      }
      if (event.type === "keydown" && !["Enter", " "].includes(event.key)) {
        return;
      }
      if (event.type === "keydown") {
        event.preventDefault();
      }
      selected[kind] =
        selected[kind] === row.dataset.recordId ? null : row.dataset.recordId;
      for (const item of rows.values()) {
        item.row.classList.toggle(
          "selected",
          selected[kind] === item.row.dataset.recordId,
        );
      }
    }
    listen(body, "click", select);
    listen(body, "keydown", select);
    listen(body, "click", (event) => {
      const route = event.target.closest("[data-animal-route]");
      if (route && body.contains(route)) {
        openRouteDetail(route.dataset.animalRoute, route);
        return;
      }
      const button = event.target.closest("[data-animal-detail]");
      if (button && body.contains(button)) {
        openDetail(kind, button.dataset.animalDetail, button);
      }
    });
    const pagination = window.GuideTablePagination.mount({
      table,
      isActive: () =>
        lifecycle.isActive() && (!visibility || visibility.isVisible(table)),
      onPage() {
        ({ farming, products, slime })[kind]();
      },
    });
    const controller = {
      table,
      definitions,
      headers,
      body,
      rows,
      columns,
      pagination,
      modelKey: null,
      dispose() {
        pagination.dispose();
        columns.dispose();
        while (callbacks.length) {
          callbacks.pop()();
        }
        rows.clear();
        body.replaceChildren();
      },
    };
    tables.set(kind, controller);
    return controller;
  }
  function table(id, records, kind, allRecords = records) {
    const controller = ensureTable(id, kind);
    const { definitions, body, headers } = controller;
    const [key, direction] = sorts[kind];
    if (controller.modelKey !== views[kind].key) {
      const live = new Set(allRecords.map((row) => row.id));
      for (const [id, item] of controller.rows) {
        if (!live.has(id)) {
          item.row.remove();
          controller.rows.delete(id);
        }
      }
      controller.modelKey = views[kind].key;
    }
    const fields = S.filterFields[kind];
    const queryKey = JSON.stringify([
      views[kind].key,
      fields.map((field) => preferences.filters[field]),
      kind === "products" ? productTarget : null,
    ]);
    const rows = controller.pagination.update({
      records,
      queryKey,
      sort: sorts[kind],
    }).rows;
    const searchQuery =
      preferences.filters[
        kind === "farming"
          ? "animalSearch"
          : kind === "products"
            ? "productSearch"
            : "slimeSearch"
      ];
    const shown = rows.map((record) => {
      let item = controller.rows.get(record.id);
      if (!item) {
        const row = el("tr");
        const cells = new Map();
        row.dataset.recordId = record.id;
        row.setAttribute("tabindex", "0");
        for (const definition of definitions) {
          const cell = el("td");
          cell.dataset.columnId = definition.id;
          cell.dataset.animalField = definition.id;
          cell.classList.toggle("number", definition.kind === "number");
          cell.classList.toggle(
            "hint",
            ["obtain", "paths", "products", "path"].includes(definition.id),
          );
          cells.set(definition.id, cell);
          row.append(cell);
        }
        item = { row, cells, record: null };
        controller.rows.set(record.id, item);
      }
      if (item.record !== record || item.searchQuery !== searchQuery) {
        for (const definition of definitions) {
          const value = definition.getValue(record);
          const cell = item.cells.get(definition.id);
          const formatted = definition.format(value, record);
          if (definition.id === "name") {
            const button = el("button");
            const source =
              kind === "farming" ? animalSources.get(record.id) : null;
            const primary = el("span");
            window.GuideSearchText.append(
              primary,
              source ? source.name : formatted,
              searchQuery,
            );
            primary.dataset.guideNamePrimary = "";
            button.append(primary);
            if (source) {
              const pack = el("span");
              window.GuideSearchText.append(
                pack,
                "（" + source.pack + "）",
                searchQuery,
              );
              pack.dataset.guideNameMeta = "";
              button.append(pack);
            }
            button.type = "button";
            button.className = "animal-detail-link";
            button.dataset.animalDetail = record.id;
            cell.replaceChildren(button);
            window.GuideSearchText.appendContext(
              cell,
              record.searchMatchText,
              searchQuery,
            );
          } else if (kind === "products" && definition.id === "path") {
            const button = el("button", formatted);
            button.type = "button";
            button.className = "animal-detail-link";
            button.dataset.animalRoute = record.id;
            button.title = "查看这条加工路线";
            cell.replaceChildren(button);
          } else {
            window.GuideSearchText.set(cell, formatted, searchQuery);
          }
          cell.dataset.sortValue = value == null ? "" : String(value);
          cell.classList.toggle(
            "good",
            ["gross", "net", "gain"].includes(definition.id) &&
              typeof value === "number" &&
              value > 0,
          );
          cell.classList.toggle(
            "loss",
            ["gross", "net", "gain"].includes(definition.id) &&
              typeof value === "number" &&
              value < 0,
          );
        }
        item.record = record;
        item.searchQuery = searchQuery;
      }
      item.row.classList.toggle("selected", selected[kind] === record.id);
      return item.row;
    });
    if (
      shown.length !== body.rows.length ||
      shown.some((row, index) => body.rows[index] !== row)
    ) {
      body.replaceChildren(...shown);
    }
    for (const { header, button, column } of headers.values()) {
      const active = column.id === key;
      const label =
        column.label + (active ? (direction > 0 ? " ▲" : " ▼") : " ↕");
      if (button.textContent !== label) {
        button.textContent = label;
      }
      header.setAttribute(
        "aria-sort",
        active ? (direction > 0 ? "ascending" : "descending") : "none",
      );
    }
    controller.columns.refresh();
    window.fitReportTable?.(controller.table, { preserve: true });
  }
  function farming() {
    const value = application.query("farming", request());
    views.farming.key = value.modelKey;
    $("animal-empty").hidden = value.records.length > 0;
    table("animal-table", value.records, "farming", value.allRecords);
  }
  function products() {
    const value = application.query("products", request());
    views.products.key = value.modelKey;
    $("product-empty").hidden = value.records.length > 0;
    table("product-table", value.records, "products", value.allRecords);
  }
  function slime() {
    const result = application.query("slime", request());
    views.slime.key = result.modelKey;
    $("slime-cards").replaceChildren();
    for (const [title, value, note] of result.cards) {
      const c = el("div");
      c.className = "card";
      c.append(el("span", title), el("strong", value), el("small", note));
      $("slime-cards").append(c);
    }
    $("slime-empty").hidden = result.records.length > 0;
    table("slime-eggs", result.records, "slime", result.allRecords);
  }
  function renderPending() {
    if (!lifecycle.isActive()) {
      return;
    }
    for (const [kind, draw] of [
      ["farming", farming],
      ["products", products],
      ["slime", slime],
    ]) {
      if (
        views[kind].dirty &&
        (!visibility || visibility.isVisible($("animal-" + kind)))
      ) {
        views[kind].dirty = false;
        draw();
      }
    }
  }
  function show(view, topic, entity) {
    const target = entity ? window.GuidePageContext.entity(entity) : null;
    const nextTarget =
      view === "products" && target?.kind === "product" ? target.id : null;
    if (productTarget !== nextTarget) {
      productTarget = nextTarget;
      views.products.dirty = true;
    }
    entityStatus.hidden = !productTarget;
    entityStatus.dataset.itemId = productTarget || "";
    if (productTarget) {
      entityStatus.replaceChildren(
        document.createTextNode(
          "已定位原料：" +
            (D.objects[productTarget]?.name || productTarget) +
            "。按当前品质、建筑和设备条件展示相关产物路线。",
        ),
      );
      const clear = el("a", "取消定位");
      clear.href = "#/animals/products";
      clear.onclick = (event) => {
        event.preventDefault();
        if (lifecycle.isActive()) {
          parent.postMessage(
            {
              type: "stardew-link",
              protocolVersion: 1,
              hash: "#/animals/products",
            },
            "*",
          );
        }
      };
      entityStatus.append(clear);
    }
    if (activeView !== view) {
      main.classList.remove("app-ready");
      for (const controller of tables.values()) {
        controller.columns.close();
        controller.pagination.deactivate();
      }
      atlas?.deactivate();
      closeDetail();
      closePickers();
      for (const section of document.querySelectorAll("main > section")) {
        section.hidden = section.id !== "animal-" + view;
      }
      $("animal-toolbar").hidden = !["farming", "products"].includes(view);
      $("farming-controls").hidden = view !== "farming";
      $("product-controls").hidden = view !== "products";
      $("product-quality-label").hidden = view !== "products";
      for (const [kind, picker] of Object.entries(sourcePickers)) {
        picker.setVisible(kind === view);
      }
      for (const picker of settingPickers) {
        picker.setVisible(view === "farming");
      }
      main.classList.add("app-ready");
      activeView = view;
      window.scrollTo(0, 0);
    }
    if (view === "info") {
      window.openGuideHelp?.(topic);
    }
  }
  function invalidateViews() {
    for (const [kind, view] of Object.entries(views)) {
      const key = application.key(kind, request());
      if (view.renderKey !== key) {
        view.renderKey = key;
        view.dirty = true;
      }
    }
  }
  function closeDetail() {
    if ($("animal-detail-dialog").open) {
      $("animal-detail-dialog").close();
    }
    detailReference = null;
    if (detailReturn?.isConnected && lifecycle.isActive()) {
      detailReturn.focus();
    }
    detailReturn = null;
  }

  const qualityLabels = { 0: "普通", 1: "银星", 2: "金星", 4: "铱星" };
  const money = (value) =>
    value == null ? "待补充" : formatNumber(value) + " g";
  function detailFacts(host, entries) {
    const list = el("dl");
    for (const [label, value] of entries) {
      list.append(
        el("dt", label),
        el("dd", value == null ? "待补充" : String(value)),
      );
    }
    host.append(list);
  }
  function detailSection(body, id, label) {
    const section = el("section");
    section.dataset.animalDetailSection = id;
    section.append(el("h3", label));
    body.append(section);
    return section;
  }
  function openItem(itemId, trigger, quality) {
    if (!lifecycle.isActive() || !window.GuideItemDetails) {
      return false;
    }
    const dialog = $("animal-detail-dialog");
    const session = detailReference;
    const context = JSON.stringify(lifecycle.current().context);
    const offset = window.GuideDialogChrome.scroller(dialog).scrollTop;
    dialog.close();
    const restore = () => {
      if (
        !lifecycle.isActive() ||
        detailReference !== session ||
        JSON.stringify(lifecycle.current().context) !== context
      ) {
        return false;
      }
      renderDetail();
      dialog.showModal();
      window.GuideDialogChrome.scroller(dialog).scrollTop = offset;
      const button = [
        ...$("animal-detail-body").querySelectorAll("[data-animal-item-id]"),
      ].find((node) => node.dataset.animalItemId === itemId);
      button?.focus({ preventScroll: true });
      return true;
    };
    const opened = window.GuideItemDetails.open(
      { id: "(O)" + itemId, quality: quality ?? 0, preserve: null },
      {
        trigger,
        onReturn: restore,
        resolveTrigger: () =>
          [
            ...$("animal-detail-body").querySelectorAll(
              "[data-animal-item-id]",
            ),
          ].find((node) => node.dataset.animalItemId === itemId) || null,
      },
    );
    if (!opened) {
      restore();
    }
    return opened;
  }
  function itemButton(itemId, name, quality) {
    const button = el("button", name);
    button.type = "button";
    button.className = "animal-detail-link";
    button.dataset.animalItemId = itemId;
    button.setAttribute("aria-haspopup", "dialog");
    button.onclick = () => openItem(itemId, button, quality);
    return button;
  }
  function renderAnimal(result, body) {
    const a = result.animal;
    $("animal-detail-title").textContent = a.name + " · 动物详情";
    $("animal-detail-dialog").dataset.animalId = a.id;
    const basic = detailSection(body, "animal", "动物资料");
    const harvest = result.production.harvestLabel;
    detailFacts(basic, [
      ["名称", a.name],
      ["来源", a.sourceLabel],
      ["饲养建筑", a.buildingLabel],
      ["成熟时间", formatNumber(a.matureDays) + " 天"],
      ["基础产出间隔", formatNumber(a.baseIntervalDays) + " 天"],
      ["购入价格", money(a.buy)],
      ["获取方式", a.obtain],
      ["收集方式", harvest],
      [
        "可怀孕",
        a.canGetPregnant === null ? "待补充" : a.canGetPregnant ? "是" : "否",
      ],
      ["金色动物饼干", a.canEatGoldenCrackers ? "可使用，产量翻倍" : "不适用"],
    ]);
    if (result.production.conditionText) {
      basic.append(el("p", result.production.conditionText));
    }
    if (a.incubationMinutes !== null) {
      detailFacts(basic, [
        ["基础孵化时间", formatNumber(a.incubationMinutes) + " 分钟"],
      ]);
    }
    if (a.fasterProduceFriendship >= 0) {
      basic.append(
        el(
          "p",
          "好感度达到 " +
            formatNumber(a.fasterProduceFriendship) +
            " 后，产出间隔减少 1 天，最低为 1 天。",
        ),
      );
    }
    const professionName = (id) =>
      window.GuideConditions.skills
        .flatMap((skill) =>
          skill.branches.flatMap((branch) => [
            [branch.id, branch.name],
            ...branch.children,
          ]),
        )
        .find(([key]) => key === String(id))?.[1];
    if (professionName(a.fasterProduceProfession)) {
      basic.append(
        el(
          "p",
          professionName(a.fasterProduceProfession) +
            "使产出间隔减少 1 天，最低为 1 天。",
        ),
      );
    }
    if (professionName(a.qualityProfession)) {
      basic.append(
        el(
          "p",
          professionName(a.qualityProfession) + "可提高适用产物的品质概率。",
        ),
      );
    }
    basic.append(
      el(
        "p",
        a.grassEatAmount === 0
          ? "此动物不消耗日常饲料。"
          : "饲养需要喂食；期间饲料成本在动物饲养规划中计算。",
      ),
    );
    const section = detailSection(body, "products", "全部普通与豪华产物");
    const list = el("ul");
    for (const product of result.products) {
      const item = el("li");
      item.dataset.produceRuleId = product.ruleId;
      item.dataset.productKind = product.kind;
      item.dataset.itemId = product.itemId;
      item.append(itemButton(product.itemId, product.name));
      const condition = [
        product.kind === "deluxe" ? "豪华产物" : "普通产物",
        "最低好感 " + formatNumber(product.minFriendship),
        product.conditionProbability === null
          ? "另有产出条件待补充"
          : product.conditionProbability < 1
            ? "候选判定概率 " +
              formatNumber(product.conditionProbability * 100) +
              "%"
            : "无额外随机判定",
      ];
      item.append(el("p", condition.join("；")));
      detailFacts(
        item,
        product.prices.map((price) => [
          qualityLabels[price.quality] + "品质售价",
          money(price.sale),
        ]),
      );
      list.append(item);
    }
    section.append(
      list,
      el(
        "p",
        "完整列出各产出规则；不因当前好感度、品质或所选设备隐藏候选产物。各品质售价应用当前全局职业与适用事件。",
      ),
    );
    if (result.products.some((product) => product.kind === "deluxe")) {
      const deluxe = detailSection(body, "deluxe", "豪华产物条件");
      detailFacts(deluxe, [
        ["豪华产物最低好感度", result.deluxe.minFriendship],
        ["好感与心情", "符合最低好感后，豪华产物概率还受好感度与心情影响"],
        [
          "平均运气影响",
          result.deluxe.luckMultiplier > 0
            ? "参与豪华产物判定"
            : "不参与豪华产物判定",
        ],
      ]);
      deluxe.append(
        el(
          "p",
          "候选随机判定不等同于最终产出概率；概率计算与期间收益请使用动物饲养规划。",
        ),
      );
    }
  }
  function renderRoute(record, body) {
    $("animal-detail-title").textContent =
      record.display.path + " · 加工路线详情";
    detailFacts(body, [
      ["投入物品", D.objects[record.itemId].name],
      ["投入品质", qualityLabels[record.quality]],
      [
        "设备组合",
        record.route
          ? record.route.machines.map((id) => D.machines[id]).join(" → ")
          : "无需设备",
      ],
      ["原料直卖", money(record.raw)],
      ["成品售价／份原料", money(record.gross)],
      ["扣辅料回款／份原料", money(record.net)],
      ["加工增值／份原料", money(record.gain)],
      ["设备天／份原料", formatNumber(record.work)],
    ]);
    if (record.route) {
      const steps = el("ol");
      for (const step of record.route.steps) {
        steps.append(
          el(
            "li",
            D.machines[step.machine] +
              "：投入 " +
              formatNumber(step.input) +
              " → 产出 " +
              formatNumber(step.count) +
              "；" +
              window.AnimalPresenter.stepTime(step),
          ),
        );
      }
      body.append(el("h3", "各步单批加工"), steps);
    }
  }
  function renderDetail() {
    if (!detailReference) {
      return;
    }
    const { kind, id, route, animalId } = detailReference;
    const body = $("animal-detail-body");
    const dialog = $("animal-detail-dialog");
    body.replaceChildren();
    dialog.dataset.detailKind = animalId
      ? "animal"
      : route
        ? "route"
        : "slime-scenario";
    $("animal-detail-close").textContent = "关闭";
    if (animalId) {
      const result = application.animalDetail(animalId, { conditions });
      if (result.status === "ready") {
        renderAnimal(result, body);
        return;
      }
    } else if (route) {
      const record = application.routeDetail(route, { conditions });
      if (record) {
        renderRoute(record, body);
        return;
      }
    } else {
      const record = application.lookup(kind, id, request());
      if (record) {
        $("animal-detail-title").textContent =
          record.display.name + " · 压蛋结果";
        detailFacts(body, [
          ["结果", record.display.name],
          ["压蛋概率", formatNumber(record.probability * 100) + "%"],
          ["售价", money(record.price)],
          ["相对直接出售100史莱姆的增值", money(record.gain)],
        ]);
        if (record.itemId) {
          body.append(itemButton(record.itemId, record.display.name));
        }
        return;
      }
    }
    $("animal-detail-title").textContent = "资料暂不可用";
    body.append(el("p", "当前内容环境未收录此实体或路线。"));
  }
  function showDetail(reference, button) {
    if (!lifecycle.isActive()) {
      return false;
    }
    detailReference = reference;
    detailReturn = button;
    renderDetail();
    if (!$("animal-detail-dialog").open) {
      $("animal-detail-dialog").showModal();
    }
    window.GuideDialogChrome.scroller($("animal-detail-dialog")).scrollTop = 0;
    return true;
  }
  function openAnimalDetail(id, button) {
    if (application.animalDetail(id, { conditions }).status !== "ready") {
      return false;
    }
    return showDetail({ animalId: id }, button);
  }
  function openDetail(kind, id, button) {
    if (kind === "farming") {
      return openAnimalDetail(id, button);
    }
    if (kind === "products") {
      const record = application.lookup(kind, id, request());
      return record
        ? openInputItem(
            {
              kind: "animal-product",
              itemId: record.itemId,
              quality: record.quality,
              preserve: null,
            },
            button,
          )
        : false;
    }
    return showDetail({ kind, id }, button);
  }
  function openInputItem(reference, button) {
    if (!lifecycle.isActive()) {
      return false;
    }
    const rowId = button?.closest("tr")?.dataset.recordId;
    const atlas = button?.hasAttribute("data-atlas-input-id");
    return window.GuideItemDetails.open(
      {
        id: "(O)" + reference.itemId,
        quality: reference.quality,
        preserve:
          reference.preserve === null ? null : "(O)" + reference.preserve,
      },
      {
        trigger: button,
        resolveTrigger: () =>
          [
            ...document.querySelectorAll(
              atlas
                ? "#animal-processing-atlas button[data-atlas-input-id]"
                : "#product-table button[data-animal-detail]",
            ),
          ].find(
            (node) =>
              node.closest("tr")?.dataset.recordId === rowId &&
              !node.closest("[hidden]"),
          ) || null,
      },
    );
  }
  function openRouteDetail(id, button) {
    const record = application.lookup("products", id, request());
    if (!record) {
      return false;
    }
    return showDetail(
      {
        route: {
          input: {
            kind: "animal-product",
            itemId: record.itemId,
            quality: record.quality,
          },
          id,
        },
      },
      button,
    );
  }
  function openProductDetail(product, record, button) {
    return (
      window.GuideItemDetails?.open(
        {
          id: "(O)" + product.itemId,
          quality: product.quality,
          preserve: product.preserve === null ? null : "(O)" + product.preserve,
        },
        {
          trigger: button,
          resolveTrigger: () =>
            [
              ...$("animal-processing-atlas").querySelectorAll(
                "button[data-atlas-product-id]",
              ),
            ].find(
              (node) =>
                node.closest("tr")?.dataset.recordId === record.id &&
                node.dataset.atlasProductId === product.itemId &&
                Number(node.dataset.productQuality) === product.quality &&
                (node.dataset.productPreserve || null) === product.preserve &&
                node.dataset.productRole === product.role,
            ) || null,
        },
      ) || false
    );
  }
  const lifecycle = window.GuidePageLifecycle.create({
    readPreferences,
    savePreferences: storage.write,
    readConditions: () => window.GuideConditionRuntime.current(),
    normalizeConditions: window.GuideConditions.normalize,
    subscribeConditions: (callback) =>
      window.GuideConditionRuntime.onChange(callback),
    render: (next, global, context) => {
      preferences = next;
      conditions = global;
      sorts = preferences.sorts;
      syncControls();
      show(context.view || "farming", context.topic, context.entity);
      invalidateViews();
      renderPending();
      renderDetail();
      for (const controller of tables.values()) {
        controller.columns.refresh();
      }
      for (const groups of controlGroups) {
        groups.refresh();
      }
      atlas?.refresh();
    },
    onDeactivate: () => {
      window.GuideItemDetails?.deactivate();
      atlas?.deactivate();
      closeDetail();
      closePickers();
      for (const controller of tables.values()) {
        controller.columns.close();
        controller.pagination.deactivate();
      }
    },
    onDispose: () => {
      window.GuideItemDetails?.dispose();
      atlas?.dispose();
      for (const groups of controlGroups) {
        groups.dispose();
      }
      application.dispose();
      entityStatus.onclick = null;
      entityStatus.remove();
      devicePickerView.dispose();
      for (const picker of [
        ...settingPickers,
        ...Object.values(sourcePickers),
      ]) {
        picker.dispose();
      }
      window.ReportTableSizing?.dispose();
      while (release.length) {
        release.pop()();
      }
      for (const controller of tables.values()) {
        controller.dispose();
      }
      tables.clear();
      for (const value of Object.values(views)) {
        value.key = null;
        value.renderKey = null;
      }
    },
  });
  const publicApi = Object.freeze({
    init: lifecycle.init,
    activate(context = {}) {
      if (window.frameElement?.hidden || lifecycle.isDisposed()) {
        return false;
      }
      const view = context.view || activeView || "farming";
      if (
        !["farming", "products", "slime", "catalogue", "info"].includes(view)
      ) {
        return false;
      }
      return lifecycle.activate({
        view,
        topic:
          view === "info" && typeof context.topic === "string"
            ? context.topic
            : undefined,
        ...(Object.hasOwn(context, "entity") ? { entity: context.entity } : {}),
        conditions: context.conditions,
      });
    },
    query: (kind) => application.query(kind, request()),
    processing: () => application.processing(request()),
    lookup: (kind, id) => application.lookup(kind, id, request()),
    animalDetail: (id) => application.animalDetail(id, { conditions }),
    change: commit,
    updateConditions: lifecycle.updateConditions,
    deactivate: lifecycle.deactivate,
    dispose: lifecycle.dispose,
    isActive: lifecycle.isActive,
    isDisposed: lifecycle.isDisposed,
    registerCleanup: lifecycle.registerCleanup,
    storageKey: storage.key,
    current: lifecycle.current,
  });
  window.GuidePage = publicApi;
  window.GuideItemFacet = Object.freeze({
    query: (reference, conditions) =>
      application.itemFacet(reference, conditions),
    entity: (reference, conditions) =>
      application.entityFacet(reference, conditions),
    describe: (reference) => application.describe(reference),
    entries: () => application.entries(),
  });
  atlas = window.GuideProcessingAtlas.mount({
    host: $("animal-processing-atlas"),
    id: "animal-processing-atlas",
    title: "动物产物加工图鉴",
    catalogue: application.processingCatalogue(),
    page: publicApi,
    getProjection: () => application.processing(request()),
    getPreferences: () => preferences.atlas,
    commit: (change) => commit({ atlas: change }),
    onInputDetail: openInputItem,
    onProductDetail: openProductDetail,
  });
  const toolbarGroups = window.GuidePcPresentation.controlGroups({
    host: $("animal-toolbar"),
    page: publicApi,
    groups: [
      {
        id: "filters",
        nodes: [
          $("farming-source-picker"),
          $("products-source-picker"),
          $("house").closest("label"),
          $("product-quality-label"),
          $("farming-controls"),
          $("product-controls"),
        ],
        resetId: "animals:query",
        reset: () => resetSection(activeView, "filters"),
      },
      {
        id: "planning",
        nodes: [
          devicePicker,
          $("animal-planning-picker"),
          $("animal-pig-picker"),
        ],
        resetId: "animals:query",
        reset: () => resetSection(activeView, "planning"),
      },
    ],
  });
  const slimeGroups = window.GuidePcPresentation.controlGroups({
    host: $("animal-slime-toolbar"),
    page: publicApi,
    groups: [
      {
        id: "filters",
        nodes: [$("slime-source-picker"), $("slime-search")],
        resetId: "animals:slime",
        reset: () => resetSection("slime", "filters"),
      },
      {
        id: "planning",
        nodes: [
          $("slimes").closest("label"),
          $("water").closest("label"),
          $("slime-days").closest("label"),
        ],
        resetId: "animals:slime",
        reset: () => resetSection("slime", "planning"),
      },
    ],
  });
  controlGroups.push(toolbarGroups, slimeGroups);
  toolbarGroups.buttons.filters.id = "animal-reset-filters";
  toolbarGroups.buttons.planning.id = "animal-reset-planning";
  slimeGroups.buttons.filters.id = "slime-reset-filters";
  slimeGroups.buttons.planning.id = "slime-reset-planning";
  for (const [group, fields] of Object.entries(controls)) {
    for (const [field, id] of Object.entries(fields)) {
      const input = $(id);
      bind(input, id.endsWith("-search") ? "input" : "change", () =>
        commit({
          [group]: {
            [field]: input.type === "checkbox" ? input.checked : input.value,
          },
        }),
      );
    }
  }
  bind($("animal-detail-close"), "click", closeDetail);
  bind($("animal-detail-dialog"), "cancel", (event) => {
    event.preventDefault();
    closeDetail();
  });
  if (visibility) {
    release.push(
      visibility.register(() => {
        if (window.frameElement?.hidden) {
          publicApi.deactivate();
        } else {
          renderPending();
        }
      }),
    );
  }
  window.GuidePageEntry = Object.freeze({
    kind: "animals",
    prepare() {
      return {
        page: publicApi,
        route: (packet) =>
          publicApi.activate({
            view: packet.view,
            topic: packet.topic,
            entity: packet.entity || null,
          }),
        initialContext: { view: "farming" },
      };
    },
  });
})();
