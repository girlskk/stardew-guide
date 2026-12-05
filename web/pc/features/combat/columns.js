/* PC table DOM adapter. Shared controls own sorting, settings and sizing. */
(() => {
  "use strict";
  const node = (tag, text) => {
    const value = document.createElement(tag);
    if (text !== undefined) {
      value.textContent = text;
    }
    return value;
  };
  function format(value, definition) {
    if (value == null || value === "") {
      return "—";
    }
    if (typeof value !== "number") {
      return String(value);
    }
    if (["ratio", "probability"].includes(definition.unit)) {
      return window.CombatModel.statText(value, definition.unit);
    }
    return window.GuideSemanticColumns.formatNumber(value);
  }
  function skillProfession(cell, value, query) {
    const entries = Array.isArray(value) ? value : value ? [value] : [];
    cell.classList.add("combat-profession-cell");
    if (!entries.length) {
      window.GuideSearchText.set(cell, "当前资料中未收录此分支", query);
      return;
    }
    for (const entry of entries) {
      const group = node("div");
      const title = node("strong");
      const description = node("span");
      group.className = "combat-profession-entry";
      group.dataset.combatSkillBranch = entry.id;
      window.GuideSearchText.append(title, entry.name, query);
      window.GuideSearchText.append(
        description,
        entry.description || "",
        query,
      );
      group.append(title, description);
      for (const text of [
        entry.conditionText,
        ...(entry.effects || []).flatMap((effect) => [
          effect.text,
          effect.conditionText,
        ]),
      ].filter(Boolean)) {
        const line = node("span");
        window.GuideSearchText.append(line, text, query);
        group.append(line);
      }
      cell.append(group);
    }
  }
  function create({
    table,
    definitions,
    preferences,
    getQueryKey,
    onSort,
    onSettings,
    onOpen,
    isActive,
    empty,
    comparison = () => null,
    onCompare = () => {},
    searchText = () => "",
  }) {
    const group = node("colgroup");
    const head = node("thead");
    const header = node("tr");
    const body = node("tbody");
    const headers = new Map();
    const releases = [];
    let disposed = false;
    let records = [];
    let lastDrawValues = null;
    let lastDrawKey = null;
    for (const definition of definitions) {
      const col = node("col");
      const th = node("th");
      const button = node("button", definition.label);
      const icon = node("span", "↕");
      col.dataset.columnId = th.dataset.columnId = definition.id;
      col.style.width = definition.width + "px";
      th.scope = "col";
      th.dataset.sortKind = definition.kind;
      th.setAttribute("aria-sort", "none");
      if (definition.unit) {
        th.dataset.columnUnit = definition.unit;
      }
      button.type = "button";
      button.className = "sort-button";
      icon.className = "sort-icon";
      if (definition.sortable === false) {
        button.disabled = true;
        button.tabIndex = -1;
        button.classList.add("combat-action-heading");
        icon.hidden = true;
      }
      button.append(icon);
      th.append(button);
      header.append(th);
      group.append(col);
      headers.set(definition.id, th);
    }
    head.append(header);
    table.replaceChildren(group, head, body);
    table.classList.add("fixed-table", "combat-table");
    const comparisonColumn = definitions.find(
      (column) => column.id === "comparison",
    );
    table.classList.toggle("combat-equipment-table", !!comparisonColumn);
    if (comparisonColumn) {
      table.style.setProperty(
        "--combat-comparison-width",
        comparisonColumn.fixedWidth + "px",
      );
    }
    window.mountTableToolbar(table, empty);
    window.initReportTableSort(table, {
      onSort: (header, direction) => {
        if (isActive()) {
          onSort([header.dataset.columnId, direction === "ascending" ? 1 : -1]);
        }
      },
    });
    const columns = window.initSemanticTableColumns({
      tables: [table],
      definitions,
      getOrder: () => preferences().order,
      getVisible: () => preferences().visible,
      onSettings,
    });
    const pagination = window.GuideTablePagination.mount({
      table,
      isActive,
      onPage: () => draw(),
    });
    const listen = (element, type, callback) => {
      element.addEventListener(type, callback);
      releases.push(() => element.removeEventListener(type, callback));
    };
    function draw() {
      if (disposed || !isActive() || table.closest("[hidden]")) {
        return;
      }
      const selection = comparison();
      const query = selection?.active ? "" : searchText();
      const key = JSON.stringify([
        pagination.current().page,
        query,
        preferences(),
        selection?.selectedIds,
        selection?.active,
        selection?.highlightDifferences,
        selection?.differingColumnIds,
      ]);
      if (lastDrawValues === records && lastDrawKey === key) {
        columns.refresh();
        window.checkReportTable?.(table);
        return;
      }
      const selected = pagination.current().rows;
      const fragment = document.createDocumentFragment();
      for (const record of selected) {
        const tr = node("tr");
        tr.dataset.recordId = record.id;
        tr.dataset.entityId = record.entityId;
        if (record.resultId) {
          tr.dataset.resultId = record.resultId;
        }
        if (record.reforgeItemId) {
          tr.dataset.reforgeItemId = record.reforgeItemId;
        }
        if (record.locationId) {
          tr.dataset.locationId = record.locationId;
        }
        if (record.monsterId) {
          tr.dataset.monsterId = record.monsterId;
        }
        if (record.sourceKind) {
          tr.dataset.sourceKind = record.sourceKind;
        }
        for (const definition of definitions) {
          const cell = node("td");
          const value = definition.getValue(record);
          cell.dataset.columnId = definition.id;
          if (
            selection?.active &&
            selection.highlightDifferences &&
            selection.differingColumnIds.includes(definition.id)
          ) {
            cell.dataset.combatDifferent = "true";
          }
          cell.dataset.sortValue = value == null ? "" : String(value);
          if (definition.id === "comparison") {
            const chosen = selection?.selectedIds.includes(record.entityId);
            const button = node("button", chosen ? "✓" : "+");
            button.type = "button";
            button.className = "combat-compare-toggle";
            button.dataset.combatCompareToggle = record.entityId;
            button.setAttribute("aria-pressed", String(!!chosen));
            button.setAttribute(
              "aria-label",
              (chosen ? "移出对比：" : "加入对比：") + record.name,
            );
            button.title = chosen ? "移出对比" : "加入对比";
            button.disabled =
              !chosen && selection?.selectedIds.length >= selection?.limit;
            cell.append(button);
          } else if (
            definition.id === "results" &&
            record.resultItems?.length
          ) {
            const targets = node("div");
            targets.className = "combat-detail-links";
            for (const item of record.resultItems) {
              const button = node("button");
              button.type = "button";
              button.className = "atlas-detail-link";
              button.dataset.combatResultItem = item.id;
              button.dataset.combatInlineRecord = record.id;
              window.GuideSearchText.append(
                button,
                item.name + (item.quantity > 1 ? " × " + item.quantity : ""),
                query,
              );
              targets.append(button);
            }
            cell.append(targets);
            if (record.resultSummary) {
              const summary = node("p");
              window.GuideSearchText.append(
                summary,
                record.resultSummary,
                query,
              );
              cell.append(summary);
            }
          } else if (
            record.kind === "monster" &&
            definition.id === "locations"
          ) {
            if (record.locationId) {
              const button = node("button");
              button.type = "button";
              button.className = "atlas-detail-link";
              button.dataset.combatPairLocationOpen = record.locationId;
              button.dataset.combatInlineRecord = record.id;
              window.GuideSearchText.append(
                button,
                format(value, definition),
                query,
              );
              cell.append(button);
            } else {
              window.GuideSearchText.set(
                cell,
                format(value, definition),
                query,
              );
            }
          } else if (
            record.kind === "monster" &&
            definition.id === "spawnRules"
          ) {
            window.GuideSearchText.append(
              cell,
              format(value, definition),
              query,
            );
            if (record.hasSpawnRuleDetails) {
              const line = node("div");
              const button = node("button", "规则详情");
              button.type = "button";
              button.className = "atlas-detail-link";
              button.dataset.combatSpawnRuleOpen = record.monsterId;
              button.dataset.combatInlineRecord = record.id;
              line.append(button);
              cell.append(line);
            }
          } else if (
            record.kind === "skill" &&
            definition.id === "leveling" &&
            record.hasExperienceDetails
          ) {
            const summary = node("p");
            const button = node("button", "经验获取明细");
            window.GuideSearchText.append(
              summary,
              format(value, definition),
              query,
            );
            button.type = "button";
            button.className = "atlas-detail-link";
            button.dataset.combatRelationOpen = record.id;
            button.dataset.combatRelationSection = "skill-experience";
            button.dataset.combatSkillExperienceOpen = record.entityId;
            button.setAttribute(
              "aria-label",
              "查看" + record.name + "的经验获取明细",
            );
            cell.append(summary, button);
          } else if (definition.id === "results" && record.reforgeItemId) {
            const button = node("button");
            button.type = "button";
            button.className = "atlas-detail-link";
            button.dataset.combatOpen = record.id;
            button.dataset.combatReforgeOpen = record.id;
            button.setAttribute(
              "aria-label",
              "查看" + record.name + "的重铸结果",
            );
            window.GuideSearchText.append(
              button,
              format(value, definition),
              query,
            );
            cell.append(button);
          } else if (definition.id === "name") {
            const button = node("button");
            button.type = "button";
            button.className = "atlas-detail-link combat-name";
            button.dataset.combatOpen = record.id;
            if (record.icon) {
              const img = node("img");
              img.src = record.icon;
              img.alt = "";
              img.width = img.height = 24;
              img.className = "combat-item-icon";
              button.append(img);
            }
            const label = node("span");
            window.GuideSearchText.append(
              label,
              format(value, definition),
              query,
            );
            label.dataset.guideNamePrimary = "";
            button.append(label);
            cell.append(button);
            if (record.searchMatchText) {
              const context = node("small");
              context.className = "guide-search-match-context";
              window.GuideSearchText.append(
                context,
                record.searchMatchText,
                query,
              );
              cell.append(context);
            }
          } else if (
            record.kind === "location" &&
            definition.id === "monster"
          ) {
            if (record.monsterId) {
              const button = node("button");
              window.GuideSearchText.append(
                button,
                format(value, definition),
                query,
              );
              button.type = "button";
              button.className = "atlas-detail-link";
              button.dataset.combatPairMonsterOpen = record.id;
              cell.append(button);
            } else {
              window.GuideSearchText.set(
                cell,
                format(value, definition),
                query,
              );
            }
          } else if (
            definition.id === "acquisition" &&
            record.kind === "item" &&
            record.acquisitionInfo
          ) {
            const button = node("button");
            window.GuideSearchText.append(
              button,
              format(value, definition),
              query,
            );
            button.type = "button";
            button.className = "atlas-detail-link";
            button.dataset.combatAcquisitionOpen = record.id;
            button.setAttribute(
              "aria-label",
              "查看" + record.name + "的获取方式：" + format(value, definition),
            );
            button.title = "查看获取方式详情";
            cell.append(button);
          } else if (
            record.kind === "skill" &&
            [
              "branchFirst",
              "branchFirstAdvanced",
              "branchSecond",
              "branchSecondAdvanced",
            ].includes(definition.id)
          ) {
            skillProfession(cell, record.branchColumns[definition.id], query);
          } else if (
            (record.kind === "monster" &&
              ["locations", "drops"].includes(definition.id)) ||
            (record.kind === "location" &&
              ["monsters", "drops"].includes(definition.id)) ||
            (record.kind === "skill" && definition.id === "levels")
          ) {
            const section =
              record.kind === "skill"
                ? "skill-levels"
                : record.kind === "location"
                  ? "location-" + definition.id
                  : definition.id === "locations"
                    ? "monster-locations"
                    : "monster-drops";
            const button = node("button");
            window.GuideSearchText.append(
              button,
              format(value, definition),
              query,
            );
            button.type = "button";
            button.className = "atlas-detail-link";
            button.dataset.combatRelationOpen = record.id;
            button.dataset.combatRelationSection = section;
            button.setAttribute(
              "aria-label",
              "查看" + record.name + "的" + definition.label + "详情",
            );
            cell.append(button);
          } else {
            window.GuideSearchText.set(cell, format(value, definition), query);
          }
          tr.append(cell);
        }
        fragment.append(tr);
      }
      body.replaceChildren(fragment);
      const [sortId, direction] = preferences().sort;
      for (const [id, header] of headers) {
        if (
          selection?.active &&
          selection.highlightDifferences &&
          selection.differingColumnIds.includes(id)
        ) {
          header.dataset.combatDifferent = "true";
        } else {
          delete header.dataset.combatDifferent;
        }
        header.setAttribute(
          "aria-sort",
          sortId === id
            ? direction === 1
              ? "ascending"
              : "descending"
            : "none",
        );
        header.querySelector(".sort-icon").textContent =
          sortId === id ? (direction === 1 ? "▲" : "▼") : "↕";
      }
      pagination.refresh();
      empty.hidden = records.length > 0;
      columns.refresh();
      window.fitReportTable?.(table, { preserve: true });
      lastDrawValues = records;
      lastDrawKey = key;
    }
    const actionSelector = [
      "[data-combat-open]",
      "[data-combat-acquisition-open]",
      "[data-combat-relation-open]",
      "[data-combat-pair-monster-open]",
      "[data-combat-compare-toggle]",
      "[data-combat-inline-record]",
    ].join(",");
    listen(body, "click", (event) => {
      const button = event.target.closest(actionSelector);
      if (!button || !isActive()) {
        return;
      }
      if (button.hasAttribute("data-combat-inline-record")) {
        const record = records.find(
          (row) => row.id === button.dataset.combatInlineRecord,
        );
        if (record) {
          if (button.hasAttribute("data-combat-result-item")) {
            onOpen(record, button, {
              targetKind: "item",
              targetId: button.dataset.combatResultItem,
            });
          } else if (button.hasAttribute("data-combat-pair-location-open")) {
            onOpen(record, button, {
              targetKind: "location",
              targetId: button.dataset.combatPairLocationOpen,
            });
          } else if (button.hasAttribute("data-combat-spawn-rule-open")) {
            onOpen(record, button, { section: "monster-spawn-rules" });
          }
        }
        return;
      }
      if (button.hasAttribute("data-combat-compare-toggle")) {
        onCompare(button.dataset.combatCompareToggle, button);
        return;
      }
      const pairMonster = button.hasAttribute("data-combat-pair-monster-open");
      if (pairMonster) {
        const record = records.find(
          (row) => row.id === button.dataset.combatPairMonsterOpen,
        );
        if (record) {
          onOpen(record, button, { targetKind: "monster" });
        }
        return;
      }
      const acquisition = button.hasAttribute("data-combat-acquisition-open");
      const relation = button.hasAttribute("data-combat-relation-open");
      const id = acquisition
        ? button.dataset.combatAcquisitionOpen
        : relation
          ? button.dataset.combatRelationOpen
          : button.dataset.combatOpen;
      const record = records.find((row) => row.id === id);
      if (record) {
        onOpen(
          record,
          button,
          acquisition
            ? { section: "acquisition" }
            : relation
              ? { section: button.dataset.combatRelationSection }
              : button.hasAttribute("data-combat-reforge-open")
                ? { section: "item-reforge" }
                : {},
        );
      }
    });
    return Object.freeze({
      render(values) {
        if (disposed) {
          return;
        }
        records = values;
        pagination.update({
          records: values,
          queryKey: getQueryKey(),
          sort: preferences().sort,
        });
        draw();
      },
      refresh: draw,
      close() {
        columns.close();
        pagination.deactivate();
      },
      dispose() {
        if (disposed) {
          return;
        }
        disposed = true;
        columns.dispose();
        window.ReportTableSort?.dispose(table);
        while (releases.length) {
          releases.pop()();
        }
        records = [];
        headers.clear();
        pagination.dispose();
        body.replaceChildren();
      },
    });
  }
  window.CombatColumns = Object.freeze({ create, format });
})();
