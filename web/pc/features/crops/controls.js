// Crop controls apply edits directly to the active PC page.
(() => {
  "use strict";
  const P = window.CropPage;
  const S = window.CropPlantingState;
  const methodCatalogue = P.methodCatalogue;
  const descriptors = [
    ...document.querySelectorAll(
      "main > section table[data-planting-table-role]",
    ),
  ]
    .filter((table) => table.dataset.plantingTableRole !== "transition")
    .map((table) => ({ table, group: null }));
  const groups = [];
  const roleGroup = (role) =>
    role === "seasonal" ? "crops" : role === "comparison" ? "machines" : role;
  const selectValue = (select, value, fallback) => {
    if (select) {
      select.value = [...select.options].some(
        (option) => option.value === String(value),
      )
        ? String(value)
        : fallback;
    }
  };
  function createControls(section, table, role) {
    const host = table.closest(
      '[data-role="planting-panel"],[data-role="woody-section"],section',
    );
    const bars = host.querySelectorAll(
      '[data-role="planting-controls"][data-table-role="' + role + '"]',
    );
    if (bars.length !== 1) {
      throw new Error("Expected one crop controls host");
    }
    const bar = bars[0];
    const searchHost = bar.querySelector('[data-role="planting-search-host"]');
    const searches = [
      ...bar.querySelectorAll("input.filter,input.planting-search"),
    ];
    const append = (node) =>
      searchHost ? bar.insertBefore(node, searchHost) : bar.append(node);
    const season = section.dataset.season;
    const routeView =
      document.documentElement.dataset.appKind === "planting"
        ? role === "woody"
          ? "woody"
          : ["seasonal", "comparison"].includes(role)
            ? "planting"
            : null
        : null;
    const objectView = S.objectSeasonViews.includes(role) ? role : null;
    const group = {
      section,
      table,
      role,
      key: roleGroup(role),
      bar,
      searches,
      rows: new Map(),
      dirty: true,
      picker: null,
    };
    const commit = (change) => P.commit({ groups: { [group.key]: change } });
    const usesDevices = [
      "seasonal",
      "comparison",
      "woody",
      "year-round",
    ].includes(role);
    const planningNodes = [];
    if (role === "woody") {
      for (const definition of S.definitions(P.catalogue, role)) {
        const split = { growth: 3, production: 3, yield: 4 }[definition.id];
        if (!split) {
          continue;
        }
        const header = table.querySelector(
          'th[data-column-id="' + definition.id + '"]',
        );
        if (!header) {
          continue;
        }
        const button = header.querySelector(".sort-button");
        const arrow = button.querySelector(".sort-icon");
        const parts = [
          definition.label.slice(0, split),
          definition.label.slice(split),
        ].filter(Boolean);
        const words = parts.map((text, index) => {
          const word = document.createElement("span");
          word.className = "crop-column-heading-word";
          word.dataset.tableMeasureNowrap = "";
          word.textContent = text;
          if (index === parts.length - 1 && arrow) {
            word.append(arrow);
          }
          return word;
        });
        button.replaceChildren(...words);
      }
    }
    group.queryPickers = P.createQueryPickers(bar, {
      onChange: (field, ids) => {
        commit({ [field]: ids });
      },
    });
    if (usesDevices) {
      const choices = methodCatalogue.selectionDevices;
      const picker = window.GuideDevicePicker.create({
        items: choices.map((device) => ({ id: device.id, label: device.name })),
        actions: [
          { id: "all", label: "全选" },
          { id: "single", label: "仅单步" },
          { id: "multi", label: "仅多步" },
          { id: "none", label: "清空" },
        ],
        presentation: "field",
        className: "planting-device-picker",
        optionClass: "planting-device-option",
      });
      append(picker);
      planningNodes.push(picker);
      const optionHost = picker.querySelector(".device-picker-options");
      const firstChain = choices.find((device) => device.chain);
      if (firstChain) {
        const heading = document.createElement("strong");
        heading.className = "device-picker-group";
        heading.textContent = "多步加工组合（按顺序加工）";
        optionHost.insertBefore(
          heading,
          [...optionHost.querySelectorAll("input")]
            .find((input) => input.value === firstChain.id)
            .closest("label"),
        );
      }
      const chainIds = new Set(
        choices.filter((device) => device.chain).map((device) => device.id),
      );
      for (const input of optionHost.querySelectorAll("input")) {
        if (chainIds.has(input.value)) {
          input.closest("label").setAttribute("data-device-picker-wide", "");
        }
      }
      const change = (devices) => {
        P.commit({ devices });
      };
      group.picker = window.GuideDevicePicker.mount(picker, {
        emptyLabel: "未选择（无适用收益）",
        selectedUnit: "种方式",
        onChange: (id, checked) => {
          if (P.isActive()) {
            change({ [id]: checked });
          }
        },
        onAction: (action) => {
          if (P.isActive()) {
            change(
              S.deviceSelection(
                P.catalogue,
                choices.map((device) => device.id),
                action,
              ),
            );
          }
        },
      });
    }
    if (["seasonal", "comparison"].includes(role)) {
      const modeLabel = document.createElement("label");
      const mode = document.createElement("select");
      const summary = document.createElement("p");
      modeLabel.append("种植模式 ");
      mode.className = "planting-mode";
      mode.dataset.planningField = "plantingMode";
      for (const [id, name] of [
        ["new-each-season", "每季新种"],
        ["continuous-regrowth", "跨季连续种植"],
      ]) {
        mode.add(new Option(name, id));
      }
      modeLabel.append(mode);
      append(modeLabel);
      planningNodes.push(modeLabel);
      summary.id = "crop-" + role + "-" + season + "-planting-mode-summary";
      summary.className = "crop-production-note planting-mode-summary";
      summary.setAttribute("aria-live", "polite");
      bar.after(summary);
      mode.setAttribute("aria-describedby", summary.id);
      group.mode = mode;
      group.modeSummary = summary;
      P.bind(mode, "change", () => {
        P.commit({ planning: { plantingMode: mode.value } });
      });
      const label = document.createElement("label");
      const fertilizer = document.createElement("select");
      label.textContent = "生长肥料 ";
      fertilizer.className = "planting-fertilizer";
      for (const item of methodCatalogue.fertilizers) {
        fertilizer.add(new Option(item.name, item.id));
      }
      label.append(fertilizer);
      append(label);
      planningNodes.push(label);
      group.fertilizer = fertilizer;
      P.bind(fertilizer, "change", () =>
        P.commit({ planning: { fertilizer: fertilizer.value } }),
      );
      const dateLabel = document.createElement("label");
      const dateCaption = document.createElement("span");
      const date = document.createElement("select");
      dateCaption.dataset.plantingDateLabel = "";
      dateCaption.textContent = "计算起始日";
      date.className = "planting-start-day";
      for (let day = 1; day <= 28; day++) {
        date.add(new Option(day + "日", String(day)));
      }
      dateLabel.append(dateCaption, date);
      append(dateLabel);
      planningNodes.push(dateLabel);
      group.startDay = date;
      group.dateCaption = dateCaption;
      P.bind(date, "change", () =>
        P.commit({ planning: { startDay: Number(date.value) } }),
      );
    }
    for (const input of searches) {
      input.type = "search";
      input.classList.add("planting-search");
      P.bind(input, "input", () => commit({ search: input.value }));
    }
    const source = bar.querySelector('[data-query-field="sources"]');
    if (source) {
      bar.prepend(source);
    }
    const device = bar.querySelector(".planting-device-picker");
    if (device && source) {
      source.after(device);
    }
    const status = document.createElement("output");
    status.className = "planting-filter-status";
    status.setAttribute("aria-live", "polite");
    table.closest(".scroll").before(status);
    group.status = status;
    for (const row of table.tBodies[0].rows) {
      const id = role === "aging" ? row.dataset.entityId : row.dataset.plantId;
      if (!id || group.rows.has(id)) {
        throw new Error("Missing or duplicate canonical crop row reference");
      }
      group.rows.set(id, { row, cells: P.cellMap(row), signature: null });
    }
    window.initReportTableSort(table, {
      onSort: (header, direction) => {
        if (P.isActive()) {
          commit({ sort: { key: header.dataset.columnId, direction } });
        }
      },
    });
    window.initCropTableColumns([table]);
    if (routeView || objectView) {
      group.season = window.GuideCropSeasonFilters.mount({
        bar,
        kind: routeView ? "route" : "object",
        view: routeView || objectView,
        isActive: P.isActive,
        read: () =>
          routeView ? season : P.preferences().objectSeasons[objectView],
        onChange: (value) => {
          if (routeView) {
            group.season.navigate(value);
          } else {
            P.setObjectSeason(objectView, value);
          }
        },
      });
    }
    const fields = [...S.queryFields, "search"];
    const changes = (scope, value) =>
      scope === "filters"
        ? {
            groups: {
              [group.key]: Object.fromEntries(
                fields.map((field) => [field, value.groups[group.key][field]]),
              ),
            },
            ...(objectView
              ? {
                  objectSeasons: {
                    [objectView]: value.objectSeasons[objectView],
                  },
                }
              : {}),
          }
        : {
            ...(usesDevices ? { devices: value.devices } : {}),
            ...(group.startDay ? { planning: value.planning } : {}),
          };
    const filterNodes = [...bar.children].filter(
      (node) => !planningNodes.includes(node),
    );
    const specs = [
      { id: "filters", nodes: filterNodes },
      ...(planningNodes.length
        ? [{ id: "planning", nodes: planningNodes }]
        : []),
    ];
    for (const spec of specs) {
      spec.resetId = "crops:" + role;
      spec.reset = () => {
        if (!P.isActive()) {
          return;
        }
        const change = changes(spec.id, S.defaults(P.catalogue));
        P.commit(change);
        if (spec.id === "filters" && routeView && season !== "all") {
          group.season.navigate("all");
        }
      };
    }
    group.controlGroups = window.GuidePcPresentation.controlGroups({
      host: bar,
      page: P,
      groups: specs,
    });
    table.id ||= "crop-" + role + "-" + (section.dataset.season || "all");
    group.pagination = window.GuideTablePagination.mount({
      table,
      isActive: P.isActive,
      onPage() {
        group.dirty = true;
        draw(group);
      },
    });
    groups.push(group);
    return group;
  }
  function restore(group, preferences) {
    const selected = preferences.groups[group.key];
    group.queryPickers.update(selected);
    selectValue(group.fertilizer, preferences.planning.fertilizer, "none");
    selectValue(group.startDay, preferences.planning.startDay, "1");
    selectValue(
      group.mode,
      preferences.planning.plantingMode,
      "continuous-regrowth",
    );
    if (group.mode) {
      const fresh = preferences.planning.plantingMode === "new-each-season";
      const all = group.section.dataset.season === "all";
      group.dateCaption.textContent = fresh
        ? all
          ? "每季播种日"
          : "播种日"
        : all
          ? "首季播种日"
          : "计算起始日";
      group.modeSummary.dataset.plantingMode =
        preferences.planning.plantingMode;
      group.modeSummary.textContent = fresh
        ? all
          ? "各适生季从所选日期重新种植，按适生季数计算季均收益。"
          : "本季从所选播种日重新种植，计算首次生长和种苗成本。"
        : all
          ? "每段首季从所选日期新种，后季按已成熟植株估算完整28天，不受前季是否成熟影响；非复收作物每季新种。"
          : "首季正常新种，承接季从所选日期按已成熟植株估算，不受前季是否成熟影响；非复收作物正常新种。";
    }
    for (const input of group.searches) {
      input.value = selected.search;
    }
    group.picker?.update(
      new Set(
        Object.entries(preferences.devices)
          .filter(([, value]) => value)
          .map(([id]) => id),
      ),
    );
    group.season?.refresh();
  }
  function draw(group) {
    const result = P.query(group.role, group.section.dataset.season || "all");
    const preferences = P.preferences();
    const { sort: unused, ...filters } = preferences.groups[group.key];
    const range = group.pagination.update({
      records: result.rows,
      queryKey: JSON.stringify([
        group.section.dataset.season || "all",
        filters,
        preferences.devices,
        preferences.planning,
        preferences.objectSeasons,
        P.conditions(),
      ]),
      sort: result.sort,
    });
    const searchQuery = filters.search;
    const ids = new Set(range.rows.map((record) => record.id));
    const ordered = [];
    for (const [id, item] of group.rows) {
      item.row.hidden = !ids.has(id);
    }
    for (const record of range.rows) {
      const item = group.rows.get(record.id);
      if (!item) {
        throw new Error("Crop view lacks canonical row " + record.id);
      }
      const signature = JSON.stringify([record, searchQuery]);
      if (signature !== item.signature) {
        for (const column of result.definitions) {
          const cell = item.cells.get(column.id);
          if (!cell) {
            continue;
          }
          const value = column.getValue(record);
          cell.dataset.sortValue = value == null ? "" : String(value);
          if (column.id === "acquisition") {
            cell.replaceChildren(
              window.GuidePlantAcquisition.createCell(
                record.plantingId,
                record.acquisitionEntry,
                [],
                searchQuery,
              ),
            );
            continue;
          }
          const text =
            record.display[column.id] ?? column.format(value, record);
          const profit = record.profitValues[column.id];
          if (group.role === "aging" && column.id === "route") {
            cell.replaceChildren(
              window.GuideCropDetails.createRoute(
                { plantingId: record.plantingId, routeId: record.routeId },
                text,
                searchQuery,
              ),
            );
            continue;
          }
          if (column.id === "name" || profit) {
            const primary =
              column.id === "name"
                ? window.GuideCropDetails.createItemName(
                    { id: "(O)" + record.itemId, quality: 0, preserve: null },
                    text,
                    searchQuery,
                  )
                : document.createElement("span");
            if (column.id !== "name") {
              window.GuideSearchText.append(primary, text, searchQuery);
            }
            if (profit?.bySeason) {
              const mode = profit.seasonPlan.mode;
              if (!S.plantingModes.includes(mode)) {
                throw new Error("Missing explicit planting mode result");
              }
              primary.title =
                {
                  "new-each-season": "每季新种",
                  "continuous-regrowth": "跨季连续种植",
                }[mode] +
                "；" +
                Object.entries(profit.bySeason)
                  .map(([season, plan]) => {
                    if (!["new", "regrowth"].includes(plan.calculation)) {
                      throw new Error(
                        "Missing explicit seasonal planting calculation",
                      );
                    }
                    return (
                      {
                        spring: "春季",
                        summer: "夏季",
                        fall: "秋季",
                        winter: "冬季",
                      }[season] +
                      "：" +
                      (plan.calculation === "regrowth"
                        ? "成熟复收估算"
                        : "新种") +
                      "，收获" +
                      plan.harvests +
                      "次，播种" +
                      plan.seeds +
                      "次，净利" +
                      (plan.net === null
                        ? "未知"
                        : window.GuideSemanticColumns.formatNumber(
                            plan.net,
                            "g",
                          ) + "g")
                    );
                  })
                  .join("；");
            }
            primary.dataset[
              column.id === "name" ? "guideNamePrimary" : "guideNumberPrimary"
            ] = "";
            cell.replaceChildren(primary);
          } else if (column.id === "honey-name") {
            cell.replaceChildren(
              window.GuideCropDetails.createItemName(
                { id: "(O)340", quality: 0, preserve: "(O)" + record.itemId },
                text,
                searchQuery,
              ),
            );
          } else {
            window.GuideSearchText.set(cell, text, searchQuery);
          }
          if (column.id === "name" && group.role !== "aging") {
            const label = document.createElement("small");
            label.className = "crop-unlock-label";
            label.dataset.guideNameMeta = "";
            window.GuideSearchText.append(
              label,
              record.unlockLabel,
              searchQuery,
            );
            label.title = record.purchaseSummary;
            cell.append(label);
            if (group.section.dataset.season === "all") {
              const seasons = document.createElement("small");
              seasons.className = "crop-season-label";
              seasons.dataset.guideNameMeta = "";
              seasons.textContent =
                (record.kindId === "crop" ? "可种季节：" : "产出季节：") +
                record.seasonIds
                  .map(
                    (id) =>
                      ({
                        spring: "春",
                        summer: "夏",
                        fall: "秋",
                        winter: "冬",
                      })[id],
                  )
                  .join("、") +
                (record.seasonPlan
                  ? "；" + record.seasonPlan.seasonCount + "季平均"
                  : "");
              cell.append(seasons);
            }
          }
          if (column.id === "name") {
            window.GuideSearchText.appendContext(
              cell,
              record.searchMatchText,
              searchQuery,
            );
          }
          if (profit) {
            cell.dataset.totalDays = String(profit.totalDays);
            const detail = document.createElement("small");
            detail.className = "processing-total-time";
            detail.dataset.guideNumberSecondary = "";
            const days = (value) =>
              window.GuideSemanticColumns.formatDeviceDays(value);
            detail.textContent = profit.hasBulkWork
              ? "总时长：取决于批量安排"
              : (profit.seasonPlan?.season === "all"
                  ? "季均加工："
                  : "总加工：") + days(profit.totalDays);
            detail.title =
              (profit.seasonPlan?.season === "all"
                ? "全部适生季累计设备量除以" +
                  profit.seasonPlan.seasonCount +
                  "季；"
                : "") +
              (profit.hasBulkWork
                ? "逐件工序累计" +
                  days(profit.totalDays) +
                  "设备工时；另含隔夜批量加工，总时长取决于投料安排。"
                : "所选季节每格收获物累计占用的设备工时；多步逐步累加，不等同于并行加工的日历等待天数。");
            cell.append(detail);
          }
        }
        item.signature = signature;
      }
      ordered.push(item.row);
    }
    const body = group.table.tBodies[0];
    const rest = [...group.rows.values()]
      .filter(
        (item) =>
          !ids.has(item.row.dataset.entityId || item.row.dataset.plantId),
      )
      .map((item) => item.row);
    const next = [...ordered, ...rest];
    if (next.some((row, index) => body.rows[index] !== row)) {
      body.append(...next);
    }
    for (const [id, header] of window.GuideSemanticColumns.cellMap(
      group.table.tHead.rows[0],
    )) {
      const active = result.sort?.key === id;
      header.setAttribute("aria-sort", active ? result.sort.direction : "none");
      const icon = header.querySelector(".sort-icon");
      if (icon) {
        icon.textContent = active
          ? result.sort.direction === "ascending"
            ? "▲"
            : "▼"
          : "↕";
      }
    }
    group.status.textContent = result.empty
      ? "没有符合当前筛选条件的作物，请调整筛选或搜索。"
      : "";
    group.dirty = false;
  }
  function renderPending() {
    if (!P.isActive()) {
      return;
    }
    for (const descriptor of descriptors) {
      if (P.visible(descriptor.table) && !descriptor.group) {
        descriptor.group = createControls(
          descriptor.table.closest("section"),
          descriptor.table,
          descriptor.table.dataset.plantingTableRole,
        );
      }
    }
    for (const group of groups) {
      if (P.visible(group.table)) {
        restore(group, P.preferences());
        if (group.dirty) {
          draw(group);
        }
      }
    }
  }
  P.register({
    render() {
      for (const group of groups) {
        group.dirty = true;
      }
      renderPending();
      window.reportVisibility?.refresh();
    },
    deactivate() {
      for (const group of groups) {
        group.pagination.deactivate();
        group.picker?.close();
        group.queryPickers.close();
      }
    },
    dispose() {
      for (const group of groups) {
        group.pagination.dispose();
        group.controlGroups?.dispose();
        group.season?.dispose();
        group.picker?.dispose();
        group.queryPickers.dispose();
        group.modeSummary?.remove();
        group.rows.clear();
      }
      groups.length = 0;
      descriptors.length = 0;
    },
  });
  P.watch(renderPending);
})();
