// Processing data transport and matrix presentation. Querying belongs to ProcessingApplication.
(() => {
  "use strict";
  const { registry, index, deviceAcquisition } =
    window.GuideEffectiveInput.validate(window.GuideCropInput).facts;
  const readRecord = (node) => {
    const ref = node?.dataset.recordId;
    if (!/^(0|[1-9][0-9]*)$/.test(ref || "") || !registry[Number(ref)]) {
      throw new Error("Missing processing record reference");
    }
    return registry[Number(ref)];
  };
  window.processingReportData = Object.freeze({
    registry,
    index,
    deviceAcquisition,
    readRecord,
  });
  const node = (tag, text, cls) => {
    const element = document.createElement(tag);
    if (text !== undefined) {
      element.textContent = text;
    }
    if (cls) {
      element.className = cls;
    }
    return element;
  };
  const money = (value) => window.GuideSemanticColumns.formatNumber(value, "g");
  const number = (value) => window.GuideSemanticColumns.formatNumber(value);
  window.createProcessingIngredientName = (
    plantingId,
    text,
    searchQuery = "",
    itemId,
  ) => {
    if (typeof itemId !== "string" || !itemId) {
      throw new TypeError(
        "Processing ingredient requires its native item identity",
      );
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = "processing-ingredient-link";
    button.dataset.plantingId = plantingId;
    button.dataset.itemId = itemId;
    button.dataset.itemQuality = "0";
    button.dataset.itemPreserve = "";
    button.dataset.guideNamePrimary = "";
    button.setAttribute("aria-haspopup", "dialog");
    button.title = "查看" + text + "的物品详情";
    window.GuideSearchText.append(button, text, searchQuery);
    button.addEventListener("click", () => {
      const table = button.closest("table");
      const recordId = button.closest("tr")?.dataset.recordId;
      window.GuideItemDetails.open(
        { id: "(O)" + itemId, quality: 0, preserve: null },
        {
          trigger: button,
          resolveTrigger() {
            return (
              [
                ...table.querySelectorAll("button.processing-ingredient-link"),
              ].find(
                (value) =>
                  value.dataset.itemId === itemId &&
                  value.dataset.plantingId === plantingId &&
                  (!recordId ||
                    value.closest("tr")?.dataset.recordId === recordId) &&
                  !value.closest("[hidden]"),
              ) || null
            );
          },
        },
      );
    });
    return button;
  };
  function timingText(record) {
    return (record.timings || [])
      .map(
        (step) =>
          window.GuideSemanticColumns.formatDeviceDays(
            step.days > 0
              ? step.days
              : step.minutes == null
                ? null
                : step.minutes / 1600,
          ) + (step.bulk ? "（次晨批量）" : step.days === 1 ? "（次晨）" : ""),
      )
      .join(" → ");
  }
  function detailText(record) {
    const data = record.data;
    const aux =
      (data.auxiliaries || [])
        .map((item) => item.name + " × " + number(item.count))
        .join("、") || "无";
    const batches = (record.timings || [])
      .map(
        (step) =>
          step.name +
          "：每批 " +
          number(step.input) +
          " 份投入 → " +
          number(step.output) +
          " 份产出",
      )
      .join("；");
    return (
      record.recipeText +
      "；" +
      batches +
      "；" +
      timingText(record) +
      "；成品售价 " +
      money(record.sale) +
      "g/原料；每份原料另耗 " +
      aux +
      "（" +
      money(record.auxiliaryCost) +
      "g，计入加工增值）；加工增值 " +
      money(record.gain) +
      "g/原料；每设备日增值 " +
      (record.efficiency == null
        ? "不适用"
        : money(record.efficiency) + "g/设备日") +
      ((record.timings || []).some(
        (step) => step.machine === "Cornucopia_DryingRack",
      )
        ? "；晾晒架室内耗时翻倍，室外雨天停机"
        : "")
    );
  }
  function routeDetail(record) {
    const data = record.data;
    return {
      id: record.id,
      name: record.cropName,
      device: record.deviceLabel,
      inputId: data.itemId,
      conditionLabel: data.conditionLabel,
      sourceText:
        "主原料 " + record.cropName + "；金额与产物均按每份主原料折算",
      raw: record.raw,
      sale: record.sale,
      gain: record.gain,
      work: record.work,
      products: record.products,
      timingNote:
        "各步显示单批设备耗时；总设备天按每份主原料累计，实际还受凑批、取货与并行安排影响。",
      steps: record.timings.map((step) => ({
        machineLabel: step.name,
        inputLabel: step.inputName,
        inputCount: step.input,
        outputLabel: step.outputName,
        outputCount: step.output,
        outputMin: step.output,
        outputMax: step.output,
        quality: step.quality,
        durationText:
          window.GuideSemanticColumns.formatDeviceDays(
            step.days > 0
              ? step.days
              : step.minutes == null
                ? null
                : step.minutes / 1600,
          ) + (step.bulk ? "（次晨批量）" : step.days === 1 ? "（次晨）" : ""),
        ruleId: step.ruleId,
      })),
      auxiliaries:
        data.auxiliaries
          .map((item) => item.name + " × " + number(item.count))
          .join("、") || "无",
      sourceRefs: [],
    };
  }
  window.createProcessingComparison = ({
    section,
    table,
    getProjection,
    getPreferences,
    getColumnSettings,
    commit,
    onViewChange,
  }) => {
    const releases = [];
    const listen = (target, type, handler) => {
      target.addEventListener(type, handler);
      releases.push(() => target.removeEventListener(type, handler));
    };
    const tabs = node(
      "nav",
      undefined,
      "app-planting-tabs processing-view-tabs guide-view-tabs",
    );
    tabs.setAttribute("aria-label", "作物加工图鉴视图");
    const host = node("div", undefined, "processing-comparison");
    host.id = section.id + "-comparison";
    const routeScroll = table.closest(".scroll");
    const routeStatus = section.querySelector(".priority-status");
    const bestOnly = section.querySelector(".priority-best-only");
    const status = node("output", "", "processing-comparison-status");
    const scroll = node(
      "div",
      undefined,
      "scroll processing-comparison-scroll",
    );
    status.setAttribute("aria-live", "polite");
    host.append(status, scroll);
    routeScroll.after(host);
    section.querySelector(".priority-controls").before(tabs);
    const routeToolbar = window.mountTableToolbar?.(routeScroll, routeStatus);
    window.mountTableToolbar?.(scroll, status);
    const buttons = [];
    for (const [key, label] of [
      ["routes", "加工路线明细"],
      ["compare", "加工方式对照"],
    ]) {
      const button = node("button", label);
      button.type = "button";
      button.dataset.processingView = key;
      listen(button, "click", () => {
        commit({ view: key });
      });
      tabs.append(button);
      buttons.push(button);
    }
    let cache;
    let dirty = true;
    let productDetail = null;
    function openRoute(record, trigger) {
      if (!productDetail) {
        productDetail = window.GuideProcessingAtlas.createDetail({
          id: section.id + "-route-detail",
          page: { isActive: () => window.GuidePage?.isActive() === true },
          search: () => getPreferences().filters.search,
          resolve: (id) => {
            const current = getProjection().records.find(
              (row) => row.id === id,
            );
            return current ? routeDetail(current) : null;
          },
          visible: () => !section.hidden,
        });
      }
      return productDetail.open(routeDetail(record), trigger, {
        title: record.cropName + " · 当前加工路线",
      });
    }
    function openProduct(record, product, trigger) {
      const table = trigger.closest("table");
      return window.GuideItemDetails.open(
        {
          id: "(O)" + product.itemId,
          quality: product.quality,
          preserve:
            product.preserve === null || product.preserve === undefined
              ? null
              : "(O)" + product.preserve,
        },
        {
          trigger,
          resolveTrigger() {
            return (
              [...table.querySelectorAll("button[data-product-id]")].find(
                (value) =>
                  value.dataset.productId === product.itemId &&
                  Number(value.dataset.productQuality) === product.quality &&
                  (value.dataset.productPreserve || null) ===
                    (product.preserve ?? null) &&
                  value.dataset.productRole === product.role &&
                  value.closest("tr")?.dataset.recordId === record.id &&
                  !value.closest("[hidden]"),
              ) || null
            );
          },
        },
      );
    }
    function show(notify = true) {
      const view = getPreferences().view;
      const compare = view === "compare";
      section.dataset.processingView = view;
      host.hidden = !compare;
      routeScroll.hidden = compare;
      routeStatus.hidden = compare;
      if (routeToolbar) {
        routeToolbar.hidden = compare;
      }
      const routePager = section.querySelector(
        '[data-guide-table-pagination="' + table.id + '"]',
      );
      if (routePager) {
        routePager.hidden =
          compare || Number(table.dataset.processingTotal || 0) <= 40;
      }
      bestOnly.closest("label").hidden = compare;
      for (const button of buttons) {
        const active = button.dataset.processingView === view;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
      }
      productDetail?.refresh();
      if (notify) {
        onViewChange?.();
      }
    }
    function build(result) {
      const matrix = node("table", undefined, "processing-matrix atlas-matrix");
      const colgroup = node("colgroup");
      const head = node("thead");
      const header = node("tr");
      const body = node("tbody");
      const rows = new Map();
      const headers = new Map();
      let members = new Set();
      let lastRows = null;
      let lastSort;
      let lastSearch;
      let pagination;
      const selectedIds = new Set([
        "name",
        "raw",
        ...result.selectedDevices.map((device) => device.id),
        "acquisition",
      ]);
      const definitions = result.matrixDefinitions.filter((column) =>
        selectedIds.has(column.id),
      );
      matrix.id = section.id + "-matrix";
      matrix.style.minWidth =
        220 + 135 + result.selectedDevices.length * 140 + 360 + "px";
      head.append(header);
      matrix.append(colgroup, head, body);
      for (const definition of definitions) {
        const col = node("col");
        col.dataset.columnId = definition.id;
        col.style.width =
          (definition.id === "name"
            ? 220
            : definition.id === "acquisition"
              ? 360
              : 140) + "px";
        colgroup.append(col);
        const th = node("th");
        const button = node("button", definition.label + " ↕", "sort-button");
        th.scope = "col";
        th.dataset.columnId = definition.id;
        th.dataset.sortKind = definition.kind;
        button.type = "button";
        button.addEventListener("click", () => {
          const sort = getProjection().matrixSort;
          commit({
            sorts: {
              matrix: {
                key: definition.id,
                direction:
                  sort.key === definition.id
                    ? -sort.direction
                    : definition.kind === "text"
                      ? 1
                      : -1,
              },
            },
          });
        });
        th.append(button);
        const cost = result.costs.get(definition.id);
        if (cost?.hasCosts) {
          const extra = node(
            "small",
            "默认辅料 " + money(cost.cost) + "g/原料",
            "processing-matrix-auxiliary",
          );
          extra.title =
            "每份主原料折算：" +
            [...cost.materials].join("；") +
            "。采用本环境全年作物配方最常见成本，不随季节或搜索变化；成品售价未扣辅料，增值与效率已扣辅料。";
          th.append(extra);
        }
        header.append(th);
        headers.set(definition.id, { th, button, definition });
      }
      let columns;
      const mountColumns = () =>
        (columns ??= window.initSemanticTableColumns({
          tables: [matrix],
          definitions: result.matrixDefinitions,
          getOrder: () => getPreferences().matrixOrder,
          getVisible: () => getPreferences().visibleColumns.matrix,
          onSettings: (change) =>
            commit({
              ...("order" in change ? { matrixOrder: change.order } : {}),
              ...("visible" in change
                ? { visibleColumns: { matrix: change.visible } }
                : {}),
            }),
          settingsActions: [
            {
              id: "show-selected-devices",
              label: "显示已选设备",
              getSettings: () => getColumnSettings("show-selected-devices"),
            },
            {
              id: "hide-unused-devices",
              label: "隐藏无用设备",
              getSettings: () => getColumnSettings("hide-unused-devices"),
            },
          ],
        }));
      function createRow(group) {
        const searchQuery = getPreferences().filters.search;
        const row = node("tr");
        row.dataset.cropKey = group.key;
        row.dataset.plantingId = group.plantingId;
        row.dataset.itemId = group.itemId;
        for (const definition of definitions) {
          const cell = node("td");
          cell.dataset.columnId = definition.id;
          cell.dataset.device = definition.id;
          if (definition.id === "name") {
            cell.append(
              window.createProcessingIngredientName(
                group.plantingId,
                group.name,
                searchQuery,
                group.itemId,
              ),
            );
            window.GuideSearchText.appendContext(
              cell,
              group.searchMatchText,
              searchQuery,
            );
          } else if (definition.id === "raw") {
            const primary = node("span", money(group.raw));
            primary.dataset.guideNumberPrimary = "";
            cell.append(primary);
            cell.dataset.sortValue = String(group.raw);
          } else if (definition.id === "acquisition") {
            const notes = [];
            if (section.id === "priority-all") {
              notes.push(
                "季节：" +
                  group.seasons
                    .map(
                      (id) =>
                        ({
                          spring: "春",
                          summer: "夏",
                          fall: "秋",
                          winter: "冬",
                        })[id],
                    )
                    .join("／"),
              );
            }
            if (!group.routes.length) {
              notes.push(
                result.selectedDevices.length
                  ? "所选设备无符合条件的配方"
                  : "未选设备，展示直卖",
              );
            } else if (
              result.criterion === "efficiency" &&
              group.routes.every((route) => route.efficiency == null)
            ) {
              notes.push("所选方式不适用每设备日比较");
            }
            cell.append(
              window.GuidePlantAcquisition.createCell(
                group.plantingId,
                group.acquisition,
                notes,
                searchQuery,
              ),
            );
          } else {
            cell.dataset.machine = definition.id;
            for (const record of window.GuideSearchText.prioritize(
              group.byDevice.get(definition.id) || [],
              searchQuery,
              (record) => record.title + " " + record.deviceLabel,
            )) {
              const recipe = node(
                "button",
                undefined,
                "atlas-recipe processing-matrix-recipe",
              );
              recipe.type = "button";
              recipe.dataset.processingRoute = record.id;
              recipe.addEventListener("click", () => openRoute(record, recipe));
              recipe.dataset.tableMeasureInset = "";
              recipe.classList.toggle("is-best", record.recommended);
              Object.assign(recipe.dataset, {
                recordId: record.id,
                gain: String(record.gain),
                efficiency: String(record.efficiency),
                sale: String(record.sale),
                auxiliaryCost: String(record.auxiliaryCost),
              });
              const summary = node(
                "span",
                undefined,
                "processing-matrix-summary",
              );
              const amount =
                result.criterion === "efficiency"
                  ? record.efficiency == null
                    ? "—"
                    : money(record.efficiency) + "g/设备日"
                  : result.criterion === "gain"
                    ? money(record.gain) + "g/原料"
                    : money(record.sale) + "g";
              const primary = node("strong", amount);
              const time = node("small", undefined, "processing-matrix-time");
              primary.dataset.guideNumberPrimary = "";
              primary.dataset.tableMeasureNowrap = "";
              time.dataset.guideNumberSecondary = "";
              time.append(
                node("span", " · ", "processing-matrix-time-separator"),
                document.createTextNode(timingText(record)),
              );
              summary.append(primary, time);
              recipe.append(summary);
              if (record.data.conditionLabel) {
                const condition = node(
                  "small",
                  record.data.conditionLabel,
                  "processing-matrix-status",
                );
                condition.dataset.processingCondition =
                  record.data.conditionStatus;
                recipe.append(condition);
              }
              if (
                result.criterion === "efficiency" &&
                record.efficiency == null
              ) {
                recipe.append(
                  node(
                    "small",
                    (record.timings || []).some((step) => step.bulk)
                      ? "批量加工，不适用"
                      : "效率未计算",
                    "processing-matrix-status",
                  ),
                );
              }
              if (record.auxiliaryException) {
                const cost = node(
                  "small",
                  "辅料例外 " + money(record.auxiliaryCost) + "g/原料",
                  "processing-matrix-cost is-exception",
                );
                cost.dataset.guideNumberSecondary = "";
                recipe.append(cost);
              }
              recipe.title = detailText(record);
              cell.append(recipe);
            }
            if (!cell.childNodes.length) {
              cell.textContent = "—";
            }
          }
          row.append(cell);
        }
        rows.set(group.key, row);
        return row;
      }
      function present(projection) {
        pagination ??= window.GuideTablePagination.mount({
          table: matrix,
          isActive: () => window.GuidePage?.isActive() === true,
          onPage() {
            lastRows = null;
            present(getProjection());
          },
        });
        const { bestOnly: unused, ...filters } = getPreferences().filters;
        const range = pagination.update({
          records: projection.matrixRows,
          queryKey: JSON.stringify([section.id, filters, projection.renderKey]),
          sort: projection.matrixSort,
        });
        const searchQuery = getPreferences().filters.search;
        const sortKey = JSON.stringify(projection.matrixSort);
        if (
          lastRows === projection.matrixRows &&
          lastSort === sortKey &&
          lastSearch === searchQuery
        ) {
          mountColumns().refresh();
          return;
        }
        if (lastSearch !== searchQuery) {
          for (const row of rows.values()) {
            row.remove();
          }
          rows.clear();
        }
        const visible = new Set(range.rows.map((group) => group.key));
        for (const [id, row] of rows) {
          if (!visible.has(id)) {
            row.remove();
          }
        }
        const next = range.rows.map(
          (group) => rows.get(group.key) || createRow(group),
        );
        let anchor = body.firstChild;
        for (const row of next) {
          if (row === anchor) {
            anchor = anchor.nextSibling;
          } else {
            body.insertBefore(row, anchor);
          }
        }
        for (const { th, button, definition } of headers.values()) {
          const active = projection.matrixSort.key === definition.id;
          const direction = active
            ? projection.matrixSort.direction === 1
              ? "ascending"
              : "descending"
            : "none";
          const label =
            definition.label +
            (active
              ? projection.matrixSort.direction === 1
                ? " ▲"
                : " ▼"
              : " ↕");
          if (th.getAttribute("aria-sort") !== direction) {
            th.setAttribute("aria-sort", direction);
          }
          window.GuideSearchText.set(button, label, searchQuery);
        }
        mountColumns().refresh();
        if (
          visible.size !== members.size ||
          [...visible].some((id) => !members.has(id))
        ) {
          window.refreshCropRowHighlight?.(matrix);
        }
        members = visible;
        lastRows = projection.matrixRows;
        lastSort = sortKey;
        lastSearch = searchQuery;
        status.textContent = [
          projection.emptyMatrix
            ? "没有符合当前条件的作物，请调整筛选或搜索。"
            : "",
          projection.conditionNote,
        ]
          .filter(Boolean)
          .join(" ");
      }
      return {
        matrix,
        present,
        close: () => columns?.close(),
        dispose: () => {
          columns?.dispose();
          pagination?.dispose();
          rows.clear();
        },
      };
    }
    function refresh() {
      if (
        !dirty ||
        getPreferences().view !== "compare" ||
        (window.reportVisibility && !window.reportVisibility.isVisible(host))
      ) {
        return;
      }
      const result = getProjection();
      if (!cache || cache.key !== result.renderKey) {
        cache?.dispose();
        cache = { key: result.renderKey, ...build(result) };
        scroll.replaceChildren(cache.matrix);
      }
      cache.present(result);
      dirty = false;
    }
    const api = {
      show,
      openProduct,
      openRoute,
      invalidate: () => (dirty = true),
      refresh,
      isCompare: () => getPreferences().view === "compare",
      deactivate() {
        cache?.close();
        productDetail?.deactivate();
      },
      dispose() {
        cache?.dispose();
        cache = null;
        productDetail?.dispose();
        productDetail = null;
        for (const release of releases) {
          release();
        }
        host.remove();
        tabs.remove();
      },
    };
    show(false);
    return Object.freeze(api);
  };
})();
