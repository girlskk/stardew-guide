// Common matrix/route atlas presentation for real animal and fish consumers.
// The application supplies complete computed records. Only the current view's
// current 40-row page is mounted; query coverage stays in the domain application.
(() => {
  "use strict";
  const S = window.GuideProcessingAtlasState;
  const F = window.GuideSemanticColumns;
  const make = (tag, text) => {
    const node = document.createElement(tag);
    if (text !== undefined) {
      node.textContent = text;
    }
    return node;
  };
  const money = (value) => (value == null ? "—" : F.formatNumber(value, "g"));
  const qualityNames = { 0: "普通", 1: "银星", 2: "金星", 4: "铱星" };
  // Presentation only; keep the native product quality and identity unchanged.
  const productLabel = (product) =>
    product.label + "（" + qualityNames[product.quality] + "）";
  const productMeta = (product) =>
    "每份原料 " +
    F.formatNumber(product.count) +
    " 份" +
    (product.role === "coproduct" ? "；副产物" : "");
  // One route/finished-product renderer, consumed by all three processing owners.
  function createDetail({
    id,
    page,
    search = () => "",
    getActions = () => [],
    resolve,
    visible = () => true,
    onClose,
  }) {
    const dialog = make("dialog");
    const heading = make("h2");
    const body = make("div");
    const header = make("header");
    const close = make("button", "关闭");
    let disposed = false;
    let active = null;
    let skipNextClose = false;
    dialog.id = id;
    dialog.className = "atlas-detail-dialog";
    heading.id = id + "-title";
    dialog.setAttribute("aria-labelledby", heading.id);
    close.type = "button";
    header.append(heading, close);
    dialog.append(header, body);
    document.body.append(dialog);
    window.GuideDialogChrome.mount({
      dialog,
      closeButton: close,
      label: "关闭加工路线详情",
    });
    function draw() {
      const recipe = active.recipe;
      const query = search();
      window.GuideSearchText.set(
        heading,
        active.focusProduct
          ? productLabel(active.focusProduct) + " · 当前加工路线"
          : active.title || recipe.name + " · " + recipe.device + " · 加工路线",
        query,
      );
      body.replaceChildren();
      const paragraph = make("p");
      const steps = make("ol");
      const auxiliaries = make("p");
      window.GuideSearchText.append(
        paragraph,
        recipe.sourceText +
          "。原料直售价 " +
          money(recipe.raw) +
          "g/原料；成品售价 " +
          money(recipe.sale) +
          "g/原料；加工增值 " +
          money(recipe.gain) +
          "g/原料。",
        query,
      );
      body.append(paragraph);
      if (recipe.conditionLabel) {
        const condition = make("p", recipe.conditionLabel);
        condition.dataset.processingCondition = "";
        body.append(condition);
      }
      const products = make("ul");
      for (const product of recipe.products) {
        const item = make("li");
        item.dataset.productId = product.itemId;
        item.dataset.productQuality = String(product.quality);
        item.dataset.productCount = String(product.count);
        item.dataset.productPreserve = product.preserve || "";
        item.dataset.productRole = product.role;
        item.tabIndex = -1;
        const name = make("span");
        const meta = make("small");
        const metaLine = make("div");
        window.GuideSearchText.append(name, productLabel(product), query);
        window.GuideSearchText.append(meta, productMeta(product), query);
        metaLine.append(meta);
        item.append(name, metaLine);
        products.append(item);
      }
      body.append(make("h3", "产物"), products, make("p", recipe.timingNote));
      for (const step of recipe.steps) {
        const quantity =
          step.outputMin !== step.outputMax
            ? F.formatNumber(step.outputMin) +
              "–" +
              F.formatNumber(step.outputMax) +
              "（期望 " +
              F.formatNumber(step.outputCount) +
              "）"
            : F.formatNumber(step.outputCount);
        const item = make("li");
        item.dataset.ruleId = step.ruleId;
        window.GuideSearchText.append(
          item,
          step.machineLabel +
            "：" +
            step.inputLabel +
            " × " +
            F.formatNumber(step.inputCount) +
            " → " +
            productLabel({ label: step.outputLabel, quality: step.quality }) +
            " × " +
            quantity +
            "；" +
            step.durationText,
          query,
        );
        steps.append(item);
      }
      window.GuideSearchText.append(
        auxiliaries,
        "每份主原料辅料：" + recipe.auxiliaries,
        query,
      );
      body.append(
        make("h3", "各步单批投料与产出"),
        steps,
        auxiliaries,
        make("p", "总设备天／原料：" + F.formatNumber(recipe.work)),
      );
      const actions = getActions(recipe.inputDetail);
      if (actions.length) {
        const section = make("section");
        section.append(make("h3", "原料资料与来源"));
        for (const action of actions) {
          const button = make("button", action.label);
          button.type = "button";
          button.dataset.atlasDetailAction = action.id;
          button.onclick = () => {
            if (disposed || !page.isActive()) {
              return;
            }
            const session = active;
            const offset = window.GuideDialogChrome.scroller(dialog).scrollTop;
            skipNextClose = true;
            dialog.close();
            const restore = () => {
              if (
                disposed ||
                !page.isActive() ||
                !visible() ||
                active !== session
              ) {
                return false;
              }
              const current = resolve
                ? resolve(session.recipe.id)
                : session.recipe;
              if (!current) {
                return false;
              }
              session.recipe = current;
              draw();
              dialog.showModal();
              window.GuideDialogChrome.scroller(dialog).scrollTop = offset;
              return true;
            };
            if (
              action.open({
                trigger: session.trigger,
                onReturn: restore,
                returnLabel: "返回加工详情",
              }) === false
            ) {
              restore();
            }
          };
          section.append(button);
        }
        body.append(section);
      }
      dialog.dataset.inputId = recipe.inputId;
      dialog.dataset.recordId = recipe.id;
    }
    function finish() {
      if (!active) {
        return;
      }
      const trigger = active.trigger;
      active = null;
      if (page.isActive() && visible()) {
        if (onClose) {
          onClose();
        } else if (trigger?.isConnected) {
          trigger.focus();
        }
      }
    }
    const clickClose = () => {
      dialog.close();
      finish();
    };
    const cancel = () => finish();
    const closed = () => {
      if (skipNextClose) {
        skipNextClose = false;
        return;
      }
      finish();
    };
    close.addEventListener("click", clickClose);
    dialog.addEventListener("cancel", cancel);
    dialog.addEventListener("close", closed);
    function deactivate() {
      active = null;
      if (dialog.open) {
        dialog.close();
      }
    }
    return Object.freeze({
      open(recipe, trigger, { title = "", focusProduct = null } = {}) {
        if (disposed || !page.isActive() || !visible()) {
          return false;
        }
        active = { recipe, trigger, title, focusProduct };
        draw();
        if (!dialog.open) {
          dialog.showModal();
        }
        window.GuideDialogChrome.scroller(dialog).scrollTop = 0;
        if (focusProduct) {
          const item = [...body.querySelectorAll("[data-product-id]")].find(
            (item) =>
              item.dataset.productId === focusProduct.itemId &&
              Number(item.dataset.productQuality) === focusProduct.quality &&
              item.dataset.productRole === focusProduct.role &&
              (item.dataset.productPreserve || null) ===
                (focusProduct.preserve || null),
          );
          item?.focus({ preventScroll: true });
        }
        return true;
      },
      refresh() {
        if (disposed || !active || !resolve) {
          return;
        }
        const recipe = resolve(active.recipe.id);
        if (!recipe) {
          deactivate();
          return;
        }
        if (recipe === active.recipe) {
          return;
        }
        active.recipe = recipe;
        if (dialog.open) {
          const offset = window.GuideDialogChrome.scroller(dialog).scrollTop;
          draw();
          window.GuideDialogChrome.scroller(dialog).scrollTop = offset;
        }
      },
      close: clickClose,
      deactivate,
      dispose() {
        if (disposed) {
          return;
        }
        disposed = true;
        deactivate();
        close.removeEventListener("click", clickClose);
        dialog.removeEventListener("cancel", cancel);
        dialog.removeEventListener("close", closed);
        dialog.remove();
      },
    });
  }
  function createView({
    host,
    id,
    title,
    catalogue,
    page,
    getProjection,
    getPreferences,
    commit,
    onInputDetail,
    onProductDetail,
    getDetailActions,
  }) {
    const releases = [];
    const listen = (target, type, handler) => {
      target.addEventListener(type, handler);
      releases.push(() => target.removeEventListener(type, handler));
    };
    const controls = make("div");
    const tabs = make("nav");
    const status = make("output");
    const scroll = make("div");
    host.id = id;
    host.classList.add("processing-atlas");
    controls.className = "controls tools atlas-controls";
    tabs.className = "guide-view-tabs processing-view-tabs guide-table-tabs";
    tabs.setAttribute("aria-label", title + "视图");
    status.setAttribute("aria-live", "polite");
    scroll.className = "scroll atlas-scroll";
    let disposed = false;
    let projection = null;
    let last = null;
    let lastQuery = null;
    let tableColumns = null;
    let groups = null;
    let pagination = null;
    let definitionKey = null;
    let table = make("table");
    let returnFocus = null;
    let returnTarget = null;
    const current = () => S.normalize(catalogue, getPreferences());
    const sourceIds = new Set(catalogue.sources.map((source) => source.id));
    const persist = (state) => {
      const hidden = getPreferences().filters.sources.filter(
        (id) => !sourceIds.has(id),
      );
      commit({
        ...state,
        filters: {
          ...state.filters,
          sources: [...hidden, ...state.filters.sources],
        },
      });
    };
    const update = (change) => {
      const next = S.patch(catalogue, current(), change);
      persist(next);
    };
    const select = (label, attribute, options) => {
      const wrapper = make("label", label);
      const input = make("select");
      input.setAttribute(attribute, "");
      for (const [value, text] of options) {
        const option = make("option", text);
        option.value = value;
        input.append(option);
      }
      wrapper.append(input);
      controls.append(wrapper);
      return input;
    };
    const source = window.GuideDevicePicker.create({
      items: catalogue.sources,
      label: "来源",
      presentation: "filter",
      className: "atlas-source",
    });
    const devices = window.GuideDevicePicker.create({
      items: catalogue.devices,
      actions: [
        ["all", "全选"],
        ["none", "清空"],
        ["single", "仅单步"],
        ["multi", "仅多步"],
      ].map(([id, label]) => ({ id, label })),
      presentation: "field",
      className: "atlas-devices",
    });
    controls.append(source, devices);
    const quality = select("原料品质", "data-atlas-quality", [
      ["0", "普通"],
      ["1", "银星"],
      ["2", "金星"],
      ["4", "铱星"],
      ["all", "全部品质"],
    ]);
    const kind = select("原料类型", "data-atlas-kind", [
      ["all", "全部"],
      ...(catalogue.kinds || []).map((value) => [value.id, value.label]),
    ]);
    const criterion = select("比较依据", "data-atlas-criterion", [
      ["sale", "成品售价"],
      ["gain", "加工增值"],
      ["efficiency", "每设备日增值"],
    ]);
    const bestLabel = make("label");
    const best = make("input");
    const search = make("input");
    const searchLabel = make("label", "搜索");
    best.type = "checkbox";
    best.dataset.atlasBest = "";
    bestLabel.append(best, document.createTextNode("仅推荐"));
    search.type = "search";
    search.placeholder = "搜索原料、产物、设备或路线";
    search.setAttribute("aria-label", "搜索" + title);
    search.dataset.atlasSearch = "";
    searchLabel.append(search);
    controls.append(searchLabel, bestLabel);
    host.append(tabs, controls, status, scroll);
    table.id = id + "-routes";
    scroll.append(table);
    const scopeNote = make(
      "p",
      "查询每份原料的加工售价、增值、配方与单批耗时。",
    );
    scopeNote.className = "guide-table-intro";
    host.prepend(scopeNote);
    const sourcePicker = window.GuideDevicePicker.mount(source, {
      label: "来源",
      emptyLabel: "未选择",
      selectedUnit: "项",
      onChange(value, checked) {
        const values = new Set(current().filters.sources);
        if (checked) {
          values.add(value);
        } else {
          values.delete(value);
        }
        update({ filters: { sources: [...values] } });
      },
      onAction: (action) =>
        update({
          filters: {
            sources:
              action === "all"
                ? catalogue.sources.map((value) => value.id)
                : [],
          },
        }),
    });
    const devicePicker = window.GuideDevicePicker.mount(devices, {
      onChange: (id, checked) => update({ devices: { [id]: checked } }),
      onAction: (action) =>
        update({ devices: S.deviceSelection(catalogue, action) }),
    });
    for (const [input, key] of [
      [quality, "quality"],
      [kind, "kind"],
      [criterion, "criterion"],
      [best, "bestOnly"],
      [search, "search"],
    ]) {
      listen(input, input === search ? "input" : "change", () =>
        update({
          filters: { [key]: input === best ? best.checked : input.value },
        }),
      );
    }
    const viewButtons = [];
    for (const [view, label] of [
      ["routes", "加工路线明细"],
      ["compare", "加工方式对照"],
    ]) {
      const button = make("button", label);
      button.type = "button";
      button.dataset.atlasView = view;
      listen(button, "click", () => update({ view }));
      tabs.append(button);
      viewButtons.push(button);
    }
    function restore() {
      const state = current();
      sourcePicker.update(state.filters.sources);
      devicePicker.update(
        catalogue.devices
          .filter((device) => state.devices[device.id])
          .map((device) => device.id),
      );
      quality.value = state.filters.quality;
      kind.value = state.filters.kind;
      criterion.value = state.filters.criterion;
      best.checked = state.filters.bestOnly;
      if (search !== document.activeElement) {
        search.value = state.filters.search;
      }
      kind.closest("label").hidden = !catalogue.kinds?.length;
    }
    function shut() {
      sourcePicker.close();
      devicePicker.close();
      tableColumns?.close();
      detailController.deactivate();
      returnFocus = null;
      returnTarget = null;
    }
    const detailController = createDetail({
      id: id + "-detail",
      page,
      search: () => getPreferences().filters.search,
      getActions: getDetailActions,
      resolve: (recordId) =>
        projection?.allRows.find((row) => row.id === recordId),
      visible: () => !host.closest("[hidden]"),
      onClose: restoreFocus,
    });
    function detail(recipe, button, options) {
      returnFocus = button;
      if (button?.isConnected) {
        returnTarget = {
          rowId: button.closest("tr")?.dataset.recordId,
          input: button.hasAttribute("data-atlas-input-id"),
          deviceId: button.dataset.deviceId,
          productId: button.dataset.atlasProductId,
          quality: button.dataset.productQuality,
          preserve: button.dataset.productPreserve,
          role: button.dataset.productRole,
        };
      }
      return detailController.open(recipe, button, options);
    }
    function restoreFocus() {
      let button = returnFocus;
      if (!button?.isConnected && returnTarget) {
        const row = [...table.querySelectorAll("tbody tr")].find(
          (row) => row.dataset.recordId === returnTarget.rowId,
        );
        button = row
          ? [...row.querySelectorAll("button")].find((button) =>
              returnTarget.input
                ? button.hasAttribute("data-atlas-input-id")
                : returnTarget.deviceId
                  ? button.dataset.deviceId === returnTarget.deviceId
                  : button.dataset.atlasProductId === returnTarget.productId &&
                    button.dataset.productQuality === returnTarget.quality &&
                    button.dataset.productPreserve === returnTarget.preserve &&
                    button.dataset.productRole === returnTarget.role,
            )
          : null;
      }
      if (button?.isConnected) {
        button.focus();
      }
      returnFocus = null;
      returnTarget = null;
    }
    function recipeButton(recipe, criterion) {
      const button = make("button");
      const amount = recipe[criterion];
      const summary = make("span");
      const primary = make(
        "strong",
        amount == null
          ? "—"
          : money(amount) +
              (criterion === "efficiency"
                ? "g/设备日"
                : criterion === "gain"
                  ? "g/原料"
                  : "g"),
      );
      const time = make("small");
      const separator = make("span", " · ");
      button.type = "button";
      button.className = "atlas-recipe processing-matrix-recipe";
      button.dataset.tableMeasureInset = "";
      button.dataset.deviceId = recipe.deviceId;
      button.dataset.recordId = recipe.id;
      button.classList.toggle("is-best", recipe.recommended);
      summary.className = "processing-matrix-summary";
      primary.dataset.guideNumberPrimary = "";
      primary.dataset.tableMeasureNowrap = "";
      time.className = "processing-matrix-time";
      time.dataset.guideNumberSecondary = "";
      separator.className = "processing-matrix-time-separator";
      time.append(separator, document.createTextNode(recipe.duration));
      summary.append(primary, time);
      button.append(summary);
      button.title = recipe.recipe;
      button.onclick = () => detail(recipe, button);
      return button;
    }
    function inputButton(record, query) {
      const button = make("button");
      button.type = "button";
      button.className = "atlas-input-link atlas-detail-link";
      button.dataset.atlasInputId = record.inputId;
      if (record.inputDetail) {
        button.dataset.itemQuality = String(record.inputDetail.quality);
        button.dataset.itemPreserve = record.inputDetail.preserve ?? "";
      }
      button.dataset.guideNamePrimary = "";
      button.setAttribute("aria-haspopup", "dialog");
      button.title = "查看原料详情";
      window.GuideSearchText.append(button, record.name, query);
      button.onclick = () => {
        if (disposed || !page.isActive()) {
          return;
        }
        const actions = {
          openRoutes() {
            const recipe = record.routes
              ? record.routes[0] ||
                projection.allRows.find(
                  (row) => row.inputIdentity === record.id && !row.deviceId,
                )
              : record;
            if (recipe) {
              detail(recipe, button);
            }
          },
        };
        if (onInputDetail) {
          onInputDetail(record.inputDetail, button, actions);
        } else {
          actions.openRoutes();
        }
      };
      return button;
    }
    function productButton(product, record, query) {
      const button = make("button");
      button.type = "button";
      button.className = "atlas-detail-link";
      button.dataset.atlasProductId = product.itemId;
      button.dataset.productQuality = String(product.quality);
      button.dataset.productCount = String(product.count);
      button.dataset.productPreserve = product.preserve || "";
      button.dataset.productRole = product.role;
      button.title = "查看产物详情";
      window.GuideSearchText.append(button, productLabel(product), query);
      button.onclick = () => {
        if (disposed || !page.isActive()) {
          return;
        }
        const actions = {
          openRoute: () => detail(record, button, { focusProduct: product }),
        };
        if (onProductDetail) {
          onProductDetail(product, record, button, actions);
        } else {
          actions.openRoute();
        }
      };
      return button;
    }
    function draw() {
      if (disposed || !projection) {
        return;
      }
      const state = current();
      const searchQuery = state.filters.search;
      const compare = state.view === "compare";
      table.id = id + (compare ? "-matrix" : "-routes");
      const rows = compare ? projection.matrixRows : projection.routes;
      const sort = state.sorts[compare ? "matrix" : "routes"];
      const shown = pagination.update({
        records: rows,
        queryKey: JSON.stringify([
          state.contextId,
          state.view,
          state.filters,
          state.devices,
        ]),
        sort,
      }).rows;
      const chosen = new Set([
        "name",
        "raw",
        "source",
        ...projection.selectedDevices.map((device) => device.id),
      ]);
      const allDefinitions = compare
        ? projection.matrixDefinitions
        : projection.routeDefinitions;
      const definitions = allDefinitions.filter(
        (column) => !compare || chosen.has(column.id),
      );
      const nextDefinitionKey = JSON.stringify([
        compare,
        definitions.map((column) => column.id),
      ]);
      if (definitionKey !== nextDefinitionKey) {
        tableColumns?.dispose();
        tableColumns = null;
        definitionKey = nextDefinitionKey;
      }
      table.id = id + (compare ? "-matrix" : "-routes");
      table.className = compare
        ? "processing-matrix atlas-matrix"
        : "fixed-table atlas-routes";
      let head = table.tHead;
      let heading = head?.rows[0];
      let body = table.tBodies[0];
      if (!head || !tableColumns) {
        head = make("thead");
        heading = make("tr");
        body = make("tbody");
        head.append(heading);
        table.replaceChildren(head, body);
      } else {
        body.replaceChildren();
      }
      for (const definition of definitions) {
        const existing = [...heading.cells].find(
          (cell) => cell.dataset.columnId === definition.id,
        );
        const cell = existing || make("th");
        const button = existing?.querySelector("button") || make("button");
        button.replaceChildren();
        window.GuideSearchText.append(
          button,
          definition.label +
            (sort.key === definition.id
              ? sort.direction > 0
                ? " ▲"
                : " ▼"
              : " ↕"),
          searchQuery,
        );
        cell.scope = "col";
        cell.dataset.columnId = definition.id;
        cell.dataset.sortKind = definition.kind;
        cell.setAttribute(
          "aria-sort",
          sort.key === definition.id
            ? sort.direction > 0
              ? "ascending"
              : "descending"
            : "none",
        );
        button.type = "button";
        button.className = "sort-button";
        button.onclick = () =>
          update({
            sorts: {
              [compare ? "matrix" : "routes"]: {
                key: definition.id,
                direction:
                  sort.key === definition.id
                    ? -sort.direction
                    : definition.kind === "number"
                      ? -1
                      : 1,
              },
            },
          });
        cell.append(button);
        heading.append(cell);
      }
      for (const record of shown) {
        const row = make("tr");
        row.dataset.recordId = record.id;
        row.dataset.inputId = record.inputId;
        for (const definition of definitions) {
          const cell = make("td");
          cell.dataset.columnId = definition.id;
          const value = definition.getValue(record, {
            criterion: projection.criterion,
          });
          cell.dataset.sortValue = value == null ? "" : String(value);
          if (definition.id === "name") {
            cell.append(inputButton(record, searchQuery));
            window.GuideSearchText.appendContext(
              cell,
              record.searchMatchText,
              searchQuery,
            );
          } else if (!compare && definition.id === "products") {
            for (const product of record.products) {
              const line = make("div");
              const metaLine = make("div");
              const meta = make("small", productMeta(product));
              metaLine.append(meta);
              line.append(
                productButton(product, record, searchQuery),
                metaLine,
              );
              cell.append(line);
            }
          } else if (compare && definition.device) {
            for (const recipe of window.GuideSearchText.prioritize(
              record.byDevice.get(definition.id) || [],
              searchQuery,
              (recipe) => recipe.recipe,
            )) {
              cell.append(recipeButton(recipe, projection.criterion));
            }
            if (!cell.childNodes.length) {
              cell.textContent = "—";
            }
          } else if (compare && definition.id === "raw") {
            const primary = make("span");
            window.GuideSearchText.append(
              primary,
              money(record.raw),
              searchQuery,
            );
            primary.dataset.guideNumberPrimary = "";
            cell.append(primary);
          } else if (!compare && definition.id === "recipe") {
            const action = make("button");
            action.type = "button";
            action.className = "atlas-detail-link";
            action.dataset.atlasRoute = record.id;
            window.GuideSearchText.append(
              action,
              definition.format(value, record),
              searchQuery,
            );
            action.onclick = () => detail(record, action);
            cell.append(action);
          } else if (!compare && definition.id === "device") {
            const names = record.steps.map((step) => step.machineLabel);
            window.GuideSearchText.set(
              cell,
              names.length ? names.join(" → ") : record.device,
              searchQuery,
            );
          } else {
            window.GuideSearchText.set(
              cell,
              definition.format(value, record),
              searchQuery,
            );
          }
          row.append(cell);
        }
        body.append(row);
      }
      const tableKind = compare ? "matrix" : "routes";
      const actions = compare
        ? [
            {
              id: "show-selected-devices",
              label: "显示已选设备",
              getSettings: () => ({
                visible: S.visibility(
                  catalogue,
                  current(),
                  projection.usedDeviceIds,
                  "show-selected-devices",
                ),
              }),
            },
            {
              id: "hide-unused-devices",
              label: "隐藏无用设备",
              getSettings: () => ({
                visible: S.visibility(
                  catalogue,
                  current(),
                  projection.usedDeviceIds,
                  "hide-unused-devices",
                ),
              }),
            },
          ]
        : [];
      const applySettings = (change) => {
        const previous = current();
        const scope = new Set(definitions.map((column) => column.id));
        const next = {};
        if ("order" in change) {
          const selected = change.order.filter((id) => scope.has(id));
          let index = 0;
          next.columns = {
            [tableKind]: previous.columns[tableKind].map((id) =>
              scope.has(id) ? selected[index++] : id,
            ),
          };
        }
        if ("visible" in change) {
          next.visibleColumns = {
            [tableKind]: [
              ...previous.visibleColumns[tableKind].filter(
                (id) => !scope.has(id),
              ),
              ...change.visible.filter((id) => scope.has(id)),
            ],
          };
        }
        update(next);
      };
      if (!tableColumns) {
        tableColumns = window.initSemanticTableColumns({
          tables: [table],
          definitions,
          getOrder: () => current().columns[tableKind],
          getVisible: () => current().visibleColumns[tableKind],
          onSettings: applySettings,
          settingsActions: actions,
        });
      }
      tableColumns.refresh();
      window.fitReportTable?.(table, { preserve: true });
      status.textContent = rows.length
        ? ""
        : "没有符合条件的加工记录，请调整来源、品质、设备或搜索。";
      bestLabel.hidden = compare;
      for (const button of viewButtons) {
        const active = button.dataset.atlasView === state.view;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
      }
    }
    window.mountTableToolbar?.(scroll, status);
    pagination = window.GuideTablePagination.mount({
      table,
      isActive: () => page.isActive() && !host.closest("[hidden]"),
      onPage: () => draw(),
    });
    groups = window.GuidePcPresentation.controlGroups({
      host: controls,
      page,
      groups: [
        {
          id: "filters",
          nodes: [
            source,
            devices,
            quality.closest("label"),
            kind.closest("label"),
            criterion.closest("label"),
            searchLabel,
            bestLabel,
          ],
          resetId: id,
          reset() {
            const initial = S.normalize(catalogue, null);
            update({ filters: initial.filters, devices: initial.devices });
            restore();
          },
        },
      ],
    });
    return Object.freeze({
      refresh() {
        if (disposed || !page.isActive() || host.closest("[hidden]")) {
          return;
        }
        const state = current();
        const saved = getPreferences();
        if (
          saved.contextId !== state.contextId ||
          saved.contextKind !== state.contextKind
        ) {
          persist(state);
          return;
        }
        restore();
        const next = getProjection();
        projection = next;
        const query = JSON.stringify([
          state.contextId,
          state.view,
          state.filters,
          state.devices,
          state.sorts,
          state.filters.search.trim() ? state.visibleColumns : null,
        ]);
        if (!last || next.allRows !== last.allRows || query !== lastQuery) {
          draw();
        } else {
          tableColumns?.refresh();
        }
        detailController.refresh();
        last = next;
        lastQuery = query;
        groups.refresh();
      },
      deactivate() {
        pagination.deactivate();
        shut();
      },
      dispose() {
        if (disposed) {
          return;
        }
        disposed = true;
        groups.dispose();
        sourcePicker.dispose();
        devicePicker.dispose();
        pagination.dispose();
        tableColumns?.dispose();
        shut();
        for (const release of releases) {
          release();
        }
        detailController.dispose();
        scopeNote.remove();
        host.replaceChildren();
        projection = null;
        last = null;
      },
    });
  }
  function mount(options) {
    let view = null;
    let disposed = false;
    return Object.freeze({
      refresh() {
        if (
          disposed ||
          !options.page.isActive() ||
          options.host.closest("[hidden]")
        ) {
          return;
        }
        if (!view) {
          view = createView(options);
        }
        view.refresh();
      },
      deactivate() {
        if (!disposed) {
          view?.deactivate();
        }
      },
      dispose() {
        if (disposed) {
          return;
        }
        disposed = true;
        view?.dispose();
        view = null;
      },
    });
  }
  window.GuideProcessingAtlas = Object.freeze({
    mount,
    createDetail,
    productLabel,
  });
})();
