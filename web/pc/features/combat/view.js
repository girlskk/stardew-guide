/* Combat presentation owns DOM and detail history, never rule evaluation. */
(() => {
  "use strict";
  const node = (tag, text) => {
    const value = document.createElement(tag);
    if (text !== undefined) {
      value.textContent = text;
    }
    return value;
  };
  function create({
    data,
    application,
    state,
    getSnapshot,
    commit,
    bind,
    isActive,
    navigate,
  }) {
    const D = window.CombatDefinitions;
    const M = window.CombatModel;
    const SearchText = window.GuideSearchText;
    const $ = (id) => document.getElementById(id);
    const tables = new Map();
    const optionKeys = new Map();
    const rewardDisclosureContents = new WeakMap();
    const searchWidgets = new Set();
    const choices = application.choices();
    const release = [];
    const detailReleases = [];
    const categoryNav = $("combat-category-control");
    const filters = $("combat-filters");
    const search = $("combat-search");
    const effect = $("combat-effect");
    const slot = $("combat-slot");
    const weaponType = $("combat-weapon-type");
    const location = $("combat-location");
    const target = $("combat-target");
    const dialog = $("combat-detail-dialog");
    const body = $("combat-detail-body");
    const title = $("combat-detail-title");
    const back = $("combat-detail-back");
    const forgingOverview = node("section");
    const forgingReleases = [];
    const workshopHost = node("section");
    const workshopReleases = [];
    forgingOverview.id = "combat-forging-overview";
    forgingOverview.hidden = true;
    workshopHost.id = "combat-workshop";
    workshopHost.hidden = true;
    $("combat-tables").append(forgingOverview, workshopHost);
    let suspendedDetail = null;
    let route = { role: "equipment", category: "melee" };
    let currentTable = null;
    let history = [];
    let opener = null;
    let detailRouteKey = null;
    let lastRevision = -1;
    let rewardItemId = "";
    let lastConditions = {};
    let lastContext = null;
    let mainRewardSearch = null;
    let mainMonsterSearch = null;
    let monsterId = "";
    let disposed = false;
    let comparisonNotice = "";
    let comparisonSnapshot = {
      rows: [],
      active: false,
      highlightDifferences: false,
      limit: 4,
      canStart: false,
      notice: "",
      visible: false,
    };
    function selected() {
      return getSnapshot().preferences;
    }
    function setFilters(change) {
      if (!isActive() || !currentTable) {
        return;
      }
      commit({ groups: { [currentTable]: change } });
    }
    let sourcePicker = null;
    let sourceKey = "";
    let sourceIds = [];
    function sourceOptions(entries) {
      const key = JSON.stringify(entries);
      if (key === sourceKey) {
        return;
      }
      sourcePicker?.dispose();
      sourceKey = key;
      sourceIds = entries.map((row) => row.id);
      const element = window.GuideDevicePicker.create({
        items: entries,
        label: "来源",
        presentation: "filter",
      });
      $("combat-source-picker").replaceChildren(element);
      sourcePicker = window.GuideDevicePicker.mount(element, {
        label: "来源",
        emptyLabel: "未选择",
        selectedUnit: "项",
        onChange(id, checked) {
          const group = selected().groups[currentTable];
          if (!group || !isActive()) {
            return;
          }
          const values = new Set(group.sources);
          if (checked) {
            values.add(id);
          } else {
            values.delete(id);
          }
          setFilters({ sources: [...values] });
        },
        onAction(action) {
          if (isActive()) {
            setFilters({ sources: action === "all" ? [...sourceIds] : [] });
          }
        },
      });
    }
    sourceOptions(choices.sources);
    const addOptions = (select, values) => {
      for (const entry of values) {
        const option = node("option", entry.label);
        option.value = entry.id;
        if (entry.title) {
          option.title = entry.title;
        }
        select.append(option);
      }
    };
    addOptions(location, choices.locations);
    function entitySearch(
      host,
      prefix,
      { active = isActive, onChange, labelText = "掉落奖励" },
    ) {
      host.classList.add("guide-search-choice");
      const label = node("label", labelText);
      const input = node("input");
      const popup = node("div");
      const status = node("p");
      const list = node("div");
      const empty = node("p", "没有匹配的" + labelText + "，请调整搜索文字。");
      input.id = prefix + "-search";
      input.type = "search";
      input.autocomplete = "off";
      input.placeholder = "搜索" + labelText;
      label.setAttribute("for", input.id);
      input.setAttribute("role", "combobox");
      input.setAttribute("aria-label", "选择" + labelText);
      input.setAttribute("aria-autocomplete", "list");
      input.setAttribute("aria-expanded", "false");
      input.setAttribute("aria-controls", prefix + "-options");
      popup.id = prefix + "-popup";
      popup.className = "guide-search-popup";
      popup.hidden = true;
      status.id = prefix + "-status";
      status.className = "guide-choice-status";
      status.setAttribute("role", "status");
      list.id = prefix + "-options";
      list.className = "guide-choice-options";
      list.setAttribute("role", "listbox");
      list.setAttribute("aria-label", "可选" + labelText);
      empty.id = prefix + "-empty";
      empty.className = "guide-choice-empty";
      empty.hidden = true;
      popup.append(status, list, empty);
      host.append(label, input, popup);
      const choice = window.GuideSearchChoice.create({
        host,
        input,
        popup,
        list,
        status,
        empty,
        isActive: active,
        retainSelectedLabel: true,
        onChoose: onChange,
        onInputClear: () => onChange(""),
        onOpen(opened) {
          sourcePicker.close();
          for (const other of searchWidgets) {
            if (other !== opened) {
              other.close();
            }
          }
        },
      });
      searchWidgets.add(choice);
      return Object.freeze({
        update: choice.update,
        close: choice.close,
        focus: choice.focus,
        dispose() {
          searchWidgets.delete(choice);
          choice.dispose();
        },
      });
    }
    function selectedSearchChoices(
      entityData,
      entries,
      id,
      collection,
      description,
    ) {
      const selected = id && M.index(entityData)[collection].get(id);
      return selected && !entries.some((entry) => entry.id === id)
        ? [...entries, { id, label: selected.name, description }]
        : entries;
    }
    function refreshCurrent() {
      if (lastContext && isActive()) {
        render(getSnapshot().preferences, lastConditions, lastContext);
      }
    }
    function comparisonActive() {
      return (
        route.role === "equipment" &&
        application.comparison(route.category).active
      );
    }
    const comparisonPanel = window.GuideComparisonPanel.create({
      before: $("combat-tables"),
      id: "combat-comparison",
      title: "装备对比",
      unit: "件",
      idleText: "点击名称左侧的加号，选择2–4件同类装备进行对比。",
      activeText: "正在对比已选装备；返回全部后恢复原筛选。",
      isActive,
      onAction({ action, id, enabled }) {
        changeComparison(action, id, enabled);
        if (action !== "highlight") {
          focusComparison(id);
        }
      },
    });
    function renderComparison(visible = route.role === "equipment") {
      if (route.role === "equipment") {
        const selected = application.comparison(route.category);
        comparisonSnapshot = {
          rows: selected.items.map((item) => ({
            id: item.id,
            label: item.name,
            icon: item.icon,
          })),
          active: selected.active,
          highlightDifferences: selected.highlightDifferences,
          limit: selected.limit,
          canStart: selected.canCompare,
          notice: comparisonNotice,
          visible,
        };
      } else {
        comparisonSnapshot = {
          ...comparisonSnapshot,
          active: false,
          visible: false,
        };
      }
      comparisonPanel.render(comparisonSnapshot);
    }
    function focusComparison(itemId = null) {
      const toggles = [
        ...document.querySelectorAll("[data-combat-compare-toggle]"),
      ].filter((value) => !value.disabled && !value.closest("[hidden]"));
      const preferred = itemId
        ? toggles.find((value) => value.dataset.combatCompareToggle === itemId)
        : null;
      if (preferred) {
        preferred.focus({ preventScroll: true });
      } else if (!comparisonPanel.focus()) {
        toggles[0]?.focus({ preventScroll: true });
      }
    }
    function changeComparison(action, itemId = null, enabled = undefined) {
      if (!isActive() || route.role !== "equipment") {
        return;
      }
      const result = application.changeComparison({
        category: route.category,
        action,
        ...(itemId ? { itemId } : {}),
        ...(enabled !== undefined ? { enabled } : {}),
      });
      comparisonNotice =
        {
          limit: "最多选择4件同类装备。",
          "not-enough": "请至少选择2件同类装备。",
          "wrong-category": "请选择同一分类的装备。",
          "not-found": "未收录这件装备。",
        }[result.status] || "";
      refreshCurrent();
      return result;
    }
    mainRewardSearch = entitySearch(
      $("combat-reward-control"),
      "combat-reward",
      {
        active: () =>
          isActive() &&
          ["monsters", "locations"].includes(route.role) &&
          route.category === "catalogue",
        onChange(id) {
          rewardItemId = id;
          refreshCurrent();
        },
      },
    );
    mainMonsterSearch = entitySearch(
      $("combat-monster-control"),
      "combat-monster",
      {
        labelText: "怪物",
        active: () =>
          isActive() &&
          ["monsters", "locations"].includes(route.role) &&
          route.category === "catalogue",
        onChange(id) {
          monsterId = id;
          refreshCurrent();
        },
      },
    );
    const page = { isActive };
    const controlGroups = window.GuidePcPresentation.controlGroups({
      host: $("combat-control-groups"),
      page,
      groups: [
        {
          id: "filters",
          nodes: [filters],
          available: () => route.role !== "info" && !comparisonActive(),
          reset() {
            rewardItemId = "";
            monsterId = "";
            commit((current) =>
              state.resetFilters(data, current, currentTable),
            );
          },
        },
      ],
    });
    function filterOptions(select, entries, allLabel, value) {
      const key = JSON.stringify([allLabel, entries]);
      if (optionKeys.get(select) !== key) {
        select.replaceChildren();
        const all = node("option", allLabel);
        all.value = "all";
        select.append(all);
        for (const entry of entries) {
          const option = node(
            "option",
            entry.label +
              (entry.unavailable || entry.count === undefined
                ? ""
                : "（" + entry.count + "）"),
          );
          option.value = entry.id;
          option.disabled = !!entry.unavailable;
          if (entry.title) {
            option.title = entry.title;
          }
          select.append(option);
        }
        optionKeys.set(select, key);
      }
      select.value = value;
    }
    function syncControls() {
      if (!currentTable) {
        return;
      }
      const values = selected().groups[currentTable];
      if (!values) {
        return;
      }
      const role = route.role;
      const scoped = application.choices({
        role,
        category: route.category,
        preferences: selected(),
      });
      const policy = role === "forging" ? scoped.filterPolicy : null;
      const label =
        role === "equipment"
          ? route.category === "melee"
            ? "额外效果"
            : "属性与效果"
          : "效果";
      sourceOptions(scoped.sources);
      sourcePicker.update(values.sources);
      sourcePicker.setVisible(policy === null || policy.sources);
      $("combat-source-picker").hidden = policy !== null && !policy.sources;
      if (search.value !== values.search) {
        search.value = values.search;
      }
      if (role !== "skills") {
        filterOptions(
          effect,
          scoped.effects,
          "全部" + label,
          values.effect || "all",
        );
      }
      filterOptions(slot, scoped.slots, "全部部位", values.slotId);
      $("combat-effect-label").textContent = label;
      mainRewardSearch.update(scoped.rewards, rewardItemId);
      mainMonsterSearch.update(scoped.monsters, monsterId);
      $("combat-reward-control").hidden =
        !["monsters", "locations"].includes(role) ||
        route.category !== "catalogue";
      $("combat-monster-control").hidden =
        !["monsters", "locations"].includes(role) ||
        route.category !== "catalogue";
      if (role === "equipment" && route.category === "melee") {
        filterOptions(
          weaponType,
          scoped.weaponTypes,
          "全部武器类型",
          values.weaponTypeId,
        );
      }
      $("combat-weapon-type-control").hidden =
        role !== "equipment" || route.category !== "melee";
      location.value = values.locationId;
      if (role === "forging") {
        filterOptions(
          target,
          scoped.targetKinds,
          "全部适用对象",
          values.targetKind || "all",
        );
      }
      $("combat-slot-control").hidden =
        role !== "equipment" || route.category !== "clothing";
      $("combat-effect-control").hidden =
        role === "forging" ? !policy.effect : role !== "equipment";
      $("combat-location-control").hidden =
        !["monsters", "locations"].includes(role) ||
        route.category === "slayer";
      $("combat-target-control").hidden =
        role !== "forging" || !policy.targetKind;
    }
    function selectedCategory() {
      return (
        categoryNav.querySelector('button[aria-pressed="true"]') ||
        categoryNav.querySelector("button")
      );
    }
    function updateCategory() {
      const metadata = application
        .navigation()
        .roles.find((value) => value.id === route.role);
      const entries = metadata?.categories || [];
      categoryNav.replaceChildren();
      categoryNav.setAttribute(
        "aria-label",
        (metadata?.label || "战斗") + "分类",
      );
      for (const entry of entries) {
        const button = node("button", entry.label);
        const active = entry.id === route.category;
        button.type = "button";
        button.dataset.combatCategory = entry.id;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
        categoryNav.append(button);
      }
      categoryNav.hidden = route.role === "info" || entries.length < 2;
      if (!categoryNav.hidden) {
        selectedCategory()?.scrollIntoView?.({
          block: "nearest",
          inline: "nearest",
        });
      }
    }
    bind(categoryNav, "click", (event) => {
      const button = event.target.closest("button[data-combat-category]");
      if (!button || !categoryNav.contains(button)) {
        return;
      }
      const next = {
        role: route.role,
        category: button.dataset.combatCategory,
      };
      const saved = getSnapshot().preferences;
      if (
        next.category === route.category &&
        saved.role === next.role &&
        saved.categories[next.role] === next.category
      ) {
        return;
      }
      commit({ role: next.role, categories: { [next.role]: next.category } });
      navigate(next);
    });
    bind(search, "input", () => setFilters({ search: search.value }));
    bind(effect, "change", () => setFilters({ effect: effect.value }));
    bind(slot, "change", () => setFilters({ slotId: slot.value }));
    bind(weaponType, "change", () =>
      setFilters({ weaponTypeId: weaponType.value }),
    );
    bind(location, "change", () => setFilters({ locationId: location.value }));
    bind(target, "change", () => setFilters({ targetKind: target.value }));
    function openTableDetail(row, button, options = {}) {
      if (row.reforgeItemId) {
        return open("item", row.reforgeItemId, button, {
          section: options.section || null,
          searchText:
            getSnapshot().preferences.groups[currentTable]?.search || "",
        });
      }
      const kind = options.targetKind || row.kind;
      const id =
        options.targetId ||
        (options.targetKind === "monster"
          ? row.monsterId
          : options.targetKind === "location"
            ? row.locationId
            : row.entityId);
      return open(kind, id, button, {
        section: options.section || null,
        resultId: row.resultId || null,
        sourceKind: row.sourceKind || "range",
        locationId: row.locationId ?? null,
        monsterId: row.monsterId || "",
        rewardItemId,
        searchText: comparisonActive()
          ? ""
          : getSnapshot().preferences.groups[currentTable]?.search || "",
      });
    }
    function ensureTable(result) {
      document.querySelector("main").classList.add("app-ready");
      let entry = tables.get(result.tableId);
      if (entry) {
        return entry;
      }
      const section = node("section");
      const scroll = node("div");
      const table = node("table");
      const empty = node("p");
      section.id = "combat-" + result.tableId.replace(":", "-");
      section.setAttribute(
        "aria-label",
        D.roles
          .find((role) => role.id === result.role)
          ?.categories.find((category) => category.id === result.category)
          ?.label || "战斗图鉴",
      );
      table.id = section.id + "-table";
      scroll.className = "scroll";
      empty.className = "combat-status";
      empty.setAttribute("role", "status");
      scroll.append(table);
      section.append(scroll, empty);
      $("combat-tables").append(section);
      entry = { section, table, empty };
      entry.controller = window.CombatColumns.create({
        table,
        empty,
        definitions: result.columns,
        preferences: () => {
          const preferences = getSnapshot().preferences;
          return {
            sort: preferences.sorts[result.tableId],
            order: preferences.columns[result.tableId],
            visible: preferences.visibleColumns[result.tableId],
          };
        },
        getQueryKey: () =>
          JSON.stringify([
            result.tableId,
            getSnapshot().preferences.groups[result.tableId],
            getSnapshot().conditions,
          ]),
        isActive,
        searchText: () =>
          getSnapshot().preferences.groups[result.tableId]?.search || "",
        onSort: (sort) => commit({ sorts: { [result.tableId]: sort } }),
        onSettings: (settings) =>
          commit({
            ...(settings.order
              ? { columns: { [result.tableId]: settings.order } }
              : {}),
            ...(settings.visible
              ? { visibleColumns: { [result.tableId]: settings.visible } }
              : {}),
          }),
        comparison: () =>
          result.role === "equipment"
            ? application.comparison(result.category)
            : null,
        onCompare: (id, button) => {
          const selected = application.comparison(result.category);
          changeComparison(
            selected.selectedIds.includes(id) ? "remove" : "add",
            id,
          );
          focusComparison(id);
        },
        onOpen: (row, button, options) => openTableDetail(row, button, options),
      });
      tables.set(result.tableId, entry);
      return entry;
    }
    function message(text) {
      const status = $("combat-route-status");
      status.textContent = text || "";
      status.hidden = !text;
    }
    function link(
      kind,
      id,
      label,
      section = null,
      locationId = undefined,
      rewardId = undefined,
      monsterId = undefined,
      sourceKind = undefined,
    ) {
      const button = node("button");
      SearchText.append(button, label, history.at(-1)?.searchText || "");
      button.type = "button";
      button.className = "atlas-detail-link";
      button.dataset.combatEntityKind = kind;
      button.dataset.combatEntityId = id;
      button.dataset.combatSourceKind =
        sourceKind ||
        ((kind === "monster" && typeof locationId === "string") ||
        (kind === "location" && monsterId)
          ? "monster"
          : "range");
      if (section) {
        button.dataset.combatDetailSubview = section;
      }
      if (rewardId !== undefined) {
        button.dataset.combatDetailRewardId = rewardId;
      }
      if (monsterId !== undefined) {
        button.dataset.combatDetailMonsterId = monsterId;
      }
      if (locationId !== undefined) {
        button.dataset.combatDetailLocationId =
          locationId === null ? "" : locationId;
      }
      return button;
    }
    function validLink(kind, id, label) {
      const entity = application.entity(kind, id);
      return entity.status === "found"
        ? link(kind, id, label || entity.record.name)
        : node("span", label || "资料待补充");
    }
    function paragraph(text, parent = body) {
      if (text) {
        const p = node("p");
        SearchText.append(p, text, history.at(-1)?.searchText || "");
        parent.append(p);
      }
      return parent;
    }
    function detailTitle(text) {
      SearchText.set(title, text, history.at(-1)?.searchText || "");
    }
    function heading(text, parent = body) {
      const value = node("h3", text);
      parent.append(value);
      return value;
    }
    function list(entries, parent = body) {
      if (!entries.length) {
        return;
      }
      const ul = node("ul");
      ul.className = "combat-detail-list";
      for (const entry of entries) {
        const li = node("li");
        if (typeof entry === "string") {
          SearchText.append(li, entry, history.at(-1)?.searchText || "");
        } else {
          li.append(entry);
        }
        ul.append(li);
      }
      parent.append(ul);
    }
    function effects(values, parent = body) {
      list(
        (values || []).map((value) =>
          M.join([
            value.text,
            value.conditionText ? "条件：" + value.conditionText : "",
          ]),
        ),
        parent,
      );
    }
    function infoPairs(values, parent = body) {
      const dl = node("dl");
      for (const [label, value] of values) {
        if (value !== null && value !== undefined && value !== "") {
          {
            const content = node("dd");
            SearchText.append(
              content,
              String(value),
              history.at(-1)?.searchText || "",
            );
            dl.append(node("dt", label), content);
          }
        }
      }
      parent.append(dl);
    }
    function quantity(entry) {
      const fragment = document.createDocumentFragment();
      if (entry.itemId) {
        fragment.append(validLink("item", entry.itemId));
        if (entry.quantity != null) {
          fragment.append(" × " + entry.quantity);
        }
      } else if (entry.text) {
        fragment.append(entry.text);
      } else if (entry.quantity != null) {
        fragment.append("数量 " + entry.quantity);
      }
      if (entry.itemId && entry.text) {
        fragment.append("：" + entry.text);
      }
      if (entry.conditionText) {
        fragment.append("（" + entry.conditionText + "）");
      }
      return fragment;
    }
    function acquisitions(info, currentId, parent = body) {
      heading("获取方式", parent).dataset.combatDetailSection = "acquisition";
      if (!info.direct.length) {
        paragraph(info.statusText, parent);
        return;
      }
      for (const acquisition of info.direct) {
        const group = node("div");
        const display = M.acquisitionPresentation(acquisition);
        group.className = "combat-detail-group";
        group.dataset.combatAcquisitionId = acquisition.id;
        paragraph(
          M.join([
            display.label,
            display.costText,
            display.quantityText,
            display.conditionText,
          ]),
          group,
        );
        if (acquisition.outputCount != null) {
          paragraph("每次制作产出 " + acquisition.outputCount + " 件", group);
        }
        for (const material of acquisition.materials || []) {
          const p = node("p");
          const candidates = material.itemIds?.length
            ? material.itemIds
            : material.itemId
              ? [material.itemId]
              : [];
          p.append(
            acquisition.kind === "tailoring"
              ? material.slot === "left"
                ? "左槽："
                : "右槽："
              : "材料：",
          );
          if (candidates.length) {
            for (const [index, id] of candidates.entries()) {
              if (index) {
                p.append("／");
              }
              p.append(validLink("item", id));
            }
          } else {
            p.append(material.text || "所需材料");
          }
          p.append(" × " + material.count);
          if (material.consumed === false) {
            p.append("（使用后保留）");
          } else if (material.consumed === true) {
            p.append("（使用后消耗）");
          }
          group.append(p);
        }
        const materials = new Set(
          (acquisition.materials || []).flatMap((material) => [
            material.itemId,
            ...(material.itemIds || []),
          ]),
        );
        const refs = node("div");
        refs.className = "combat-detail-links";
        for (const id of acquisition.itemIds || []) {
          if (id !== currentId && !materials.has(id)) {
            refs.append(validLink("item", id));
          }
        }
        group.append(refs);
        parent.append(group);
      }
    }
    function result(facts, entry, parent = body) {
      const projection = M.resultProjection(facts, entry);
      const group = node("div");
      group.className = "combat-detail-group";
      group.dataset.combatResultId = entry.id;
      group.dataset.combatOperationResult = entry.id;
      if (history.at(-1)?.resultId === entry.id) {
        group.dataset.combatSelectedResult = "true";
      }
      if (entry.name) {
        group.append(node("h4", entry.name));
      }
      if (entry.itemId) {
        group.append(
          quantity({
            itemId: entry.itemId,
            quantity: entry.quantity,
            conditionText: "",
          }),
        );
      }
      paragraph(entry.text, group);
      if (projection.equipment) {
        effects(entry.effects, group);
        if (entry.conditionText) {
          paragraph("条件：" + entry.conditionText, group);
        }
        parent.append(group);
        return;
      }
      const stats = Object.entries(projection.stats).filter(
        ([, value]) => value != null,
      );
      if (stats.length || projection.usageSummary) {
        const values = node("dl");
        if (stats.length) {
          group.append(node("h4", "产出基础属性"));
        }
        for (const [id, value] of stats) {
          values.append(
            node("dt", D.equipmentStatLabel(id)),
            node("dd", M.statText(value, projection.statsUnits[id])),
          );
        }
        if (projection.usageSummary) {
          values.append(
            node("dt", "使用方式"),
            node("dd", projection.usageSummary),
          );
        }
        group.append(values);
      }
      effects(projection.effects, group);
      if (!projection.effects.length) {
        paragraph(projection.effectSummary, group);
      }
      paragraph(projection.specialAction?.text, group);
      paragraph(projection.mechanismText, group);
      paragraph(projection.equipmentConditionText, group);
      paragraph(projection.variantText, group);
      if (entry.conditionText) {
        paragraph("条件：" + entry.conditionText, group);
      }
      parent.append(group);
    }
    function relationLinks(
      label,
      entities,
      kind,
      { monsterId = undefined, rewardItemId = undefined, parent = body } = {},
    ) {
      if (!entities.length) {
        return;
      }
      heading(label, parent);
      const container = node("div");
      container.className = "combat-detail-links";
      for (const entry of entities) {
        container.append(
          link(
            kind,
            entry.id,
            entry.name,
            null,
            undefined,
            rewardItemId,
            monsterId,
          ),
        );
      }
      parent.append(container);
    }
    function acquisitionDrops(entity, parent = body) {
      const rows = M.itemDropSourceRows(entity.data, entity.record.id);
      if (!rows.length) {
        return;
      }
      heading("怪物与区域掉落", parent);
      paragraph(
        "每行表示一个怪物在一个地点的掉落；区域独立奖励与地点待补充的来源单独标明。",
        parent,
      );
      const owner = history.at(-1);
      const pageOwners = [];
      const relation = relationTable(
        "item-drop-sources",
        [
          { label: "怪物", width: 180 },
          { label: "地点", width: 220 },
          { label: "数量", width: 110 },
          { label: "概率", width: 190 },
          { label: "条件与特殊规则", width: 360 },
        ],
        parent,
      );
      const clear = () => {
        while (pageOwners.length) {
          pageOwners.pop()();
        }
      };
      relation.table.id = "combat-item-drop-sources-table";
      const pagination = window.GuideTablePagination.mount({
        table: relation.table,
        isActive: () => isActive() && history.at(-1) === owner,
        onPage: () => draw(),
      });
      detailReleases.push(() => {
        clear();
        pagination.dispose();
      });
      pagination.update({
        records: rows,
        queryKey: entity.record.id,
        sort: null,
      });
      // History retains the page in the same presentation owner, never in saved business preferences.
      pagination.restorePage(owner.itemSourcePage);
      function draw() {
        clear();
        relation.tbody.replaceChildren();
        owner.itemSourcePage = pagination.current().page;
        for (const row of pagination.current().rows) {
          const tr = node("tr");
          const monster = node("td");
          const place = node("td");
          const quantity = node("td");
          const chance = node("td");
          const notes = node("td");
          tr.dataset.combatRelationRow = row.id;
          tr.dataset.sourceKind = row.sourceKind;
          if (row.monsterId !== null) {
            tr.dataset.monsterId = row.monsterId;
          }
          if (row.locationId !== null) {
            tr.dataset.locationId = row.locationId;
          }
          monster.dataset.columnFixed = "1";
          monster.append(
            row.monster
              ? link(
                  "monster",
                  row.monsterId,
                  row.monster.name,
                  null,
                  row.locationId,
                  entity.record.id,
                  undefined,
                  row.sourceKind,
                )
              : node("span", "区域独立奖励"),
          );
          place.append(
            row.location
              ? link(
                  "location",
                  row.locationId,
                  row.location.name,
                  null,
                  undefined,
                  entity.record.id,
                  row.monsterId || "",
                  row.sourceKind,
                )
              : node("span", "地点资料待补充"),
          );
          rewardCells(
            entity,
            row,
            quantity,
            chance,
            notes,
            pageOwners,
            relation,
          );
          paragraph(row.statusText, notes);
          tr.append(monster, place, quantity, chance, notes);
          relation.tbody.append(tr);
        }
        pagination.refresh();
        relation.refresh();
      }
      draw();
    }

    function releaseDetailTables() {
      while (detailReleases.length) {
        detailReleases.pop()();
      }
    }
    function clearForgingOverview() {
      while (forgingReleases.length) {
        forgingReleases.pop()();
      }
      forgingOverview.replaceChildren();
      forgingOverview.hidden = true;
    }
    function renderForgingOverview(result) {
      clearForgingOverview();
      const overview = result.overview;
      if (
        !overview ||
        ["workshop", "reforge"].includes(result.category) ||
        (!overview.facilities.length && !overview.methods.length)
      ) {
        return;
      }
      const query =
        getSnapshot().preferences.groups[result.tableId]?.search || "";
      forgingOverview.hidden = false;
      forgingOverview.setAttribute("aria-label", "工艺说明");
      if (overview.facilities.length) {
        const facilities = node("p");
        facilities.className = "combat-forging-facilities";
        facilities.dataset.combatForgingFacilities = "";
        facilities.append(node("strong", "设施："));
        SearchText.append(
          facilities,
          overview.facilities.map((value) => value.name).join("、"),
          query,
        );
        forgingOverview.append(facilities);
      }
      if (!overview.methods.length) {
        return;
      }
      const relation = relationTable(
        "forging-methods:" + result.category,
        [
          { label: "附魔方式", width: 180 },
          { label: "单次消耗", width: 260 },
          { label: "结果与原装备变化", width: 360 },
          { label: "适用条件", width: 340 },
        ],
        forgingOverview,
        forgingReleases,
      );
      relation.table.setAttribute("aria-label", "附魔方式与消耗");
      for (const method of overview.methods) {
        const row = node("tr");
        const name = node("td");
        const inputs = node("td");
        const changes = node("td");
        const conditions = node("td");
        row.dataset.combatForgingMethod = method.id;
        name.dataset.columnFixed = "1";
        SearchText.append(name, method.name, query);
        for (const input of method.inputs) {
          const line = node("p");
          if (input.item) {
            const button = validLink("item", input.item.id, input.item.name);
            SearchText.set(button, input.item.name, query);
            line.append(button);
            if (input.quantity !== null && input.quantity !== undefined) {
              SearchText.append(line, " × " + input.quantity, query);
            }
            if (input.conditionText) {
              const note = node("span");
              SearchText.append(note, input.conditionText, query);
              line.append(node("br"), note);
            }
          } else {
            SearchText.append(line, input.displayText, query);
          }
          inputs.append(line);
        }
        for (const cost of method.costs || []) {
          const line = node("p");
          SearchText.append(line, cost.text, query);
          inputs.append(line);
        }
        for (const value of [method.stageText, method.retentionText]) {
          if (value) {
            const line = node("p");
            SearchText.append(line, value, query);
            changes.append(line);
          }
        }
        if (method.conditionText) {
          SearchText.append(conditions, method.conditionText, query);
        }
        row.append(name, inputs, changes, conditions);
        relation.tbody.append(row);
      }
      relation.refresh();
    }
    bind(forgingOverview, "click", (event) => {
      const button = event.target.closest("[data-combat-entity-id]");
      if (button && isActive()) {
        open(
          button.dataset.combatEntityKind,
          button.dataset.combatEntityId,
          button,
          {
            searchText:
              getSnapshot().preferences.groups[currentTable]?.search || "",
          },
        );
      }
    });
    function clearWorkshop() {
      while (workshopReleases.length) {
        workshopReleases.pop()();
      }
      workshopHost.replaceChildren();
      workshopHost.hidden = true;
    }
    function workshopOperation(presentation, parent, owners, query = "") {
      const article = node("article");
      article.className = "combat-workshop-operation";
      article.dataset.combatWorkshopKind = presentation.kind;
      article.dataset.combatWorkshopOperation = presentation.id;
      article.tabIndex = -1;
      parent.append(article);
      const text = (tag, value, host) => {
        if (value) {
          const element = node(tag);
          SearchText.append(element, value, query);
          host.append(element);
          return element;
        }
      };
      const itemLink = (item, label) => {
        const button = validLink("item", item.id, label || item.name);
        SearchText.set(button, label || item.name, query);
        return button;
      };
      const pairs = [];
      text("h2", presentation.name, article);
      text("p", presentation.common.description, article);
      const common = presentation.common;
      if (presentation.kind === "shield-conversion") {
        pairs.push([
          "交付物",
          M.join(
            common.inputs.map((input) =>
              M.join([
                input.text,
                input.conditionText,
                input.quantity != null ? "交付 " + input.quantity + " 面" : "",
              ]),
            ),
          ),
        ]);
      } else {
        pairs.push(["放入装备", common.targets]);
      }
      pairs.push(
        ["消耗费用", M.join(common.costs.map((cost) => cost.text))],
        ["原装备变化", common.retentionText],
        [
          "选择规则",
          presentation.kind === "shield-conversion"
            ? M.join([
                common.stageText,
                ...presentation.groups.map((group) => group.text),
              ])
            : common.stageText,
        ],
        ["条件与限制", M.join([common.conditionText, common.variantText])],
        [
          "使用地点",
          M.join(
            common.facilities.map((facility) =>
              M.join([facility.name, facility.conditionText]),
            ),
          ),
        ],
      );
      const facts = node("dl");
      facts.className = "combat-workshop-facts";
      for (const [label, value] of pairs) {
        if (value) {
          text("dt", label, facts);
          text("dd", value, facts);
        }
      }
      article.append(facts);
      for (const group of presentation.groups) {
        const section = node("section");
        section.className = "combat-workshop-group";
        section.dataset.combatWorkshopGroup = group.id;
        article.append(section);
        text("h3", group.name, section);
        if (group.choiceRole === "material") {
          text("p", group.text, section);
        }
        const status = (value, host) => {
          if (value) {
            const note = text("p", value.text, host);
            note.className = "combat-workshop-warning";
            note.dataset.combatWorkshopEffectStatus = value.kind;
          }
        };
        status(group.effectStatus, section);
        const destination = group.choiceRole === "destination";
        const columns = destination
          ? [
              { label: "转换目标", width: 180 },
              { label: "所需圣骑士等级", width: 150 },
              { label: "装备资料", width: 230 },
            ]
          : [
              { label: "材料", width: 180 },
              { label: "消耗数量", width: 110 },
              { label: "实际效果", width: 360 },
              { label: "条件／限制", width: 240 },
            ];
        const relation = relationTable(
          "workshop:" + presentation.id + ":" + group.id,
          columns,
          section,
          owners,
        );
        relation.table.setAttribute(
          "aria-label",
          presentation.name + " · " + group.name,
        );
        for (const choice of group.choices) {
          const row = node("tr");
          row.dataset.combatWorkshopChoice = choice.id;
          row.dataset.combatSearchMatch = String(choice.searchMatch);
          row.tabIndex = -1;
          if (choice.itemId) {
            row.dataset.combatWorkshopItem = choice.itemId;
          }
          const name = node("td");
          name.dataset.columnFixed = "1";
          if (choice.item) {
            name.append(itemLink(choice.item));
          } else {
            text("span", choice.name, name);
          }
          row.append(name);
          if (destination) {
            const level = node("td");
            const details = node("td");
            text(
              "span",
              choice.unlockRequirement
                ? choice.unlockRequirement.level + "级"
                : "无额外等级要求",
              level,
            );
            if (choice.item) {
              details.append(itemLink(choice.item, "基础属性、完整效果"));
            }
            row.append(level, details);
          } else {
            const amount = node(
              "td",
              choice.quantity == null ? "—" : String(choice.quantity),
            );
            const effect = node("td");
            const condition = node("td");
            status(choice.effectStatus, effect);
            text("p", choice.text, effect);
            for (const entry of choice.effects) {
              text("p", entry.text, effect);
              text("p", entry.conditionText, condition);
            }
            text("p", choice.conditionText, condition);
            row.append(amount, effect, condition);
          }
          relation.tbody.append(row);
        }
        if (!destination) {
          for (const value of group.results) {
            text("p", "操作结果：" + value.result.text, section);
          }
        }
        relation.refresh();
      }
      for (const value of presentation.unlinkedResults) {
        text("p", value.result.text, article);
      }
      return article;
    }
    function renderWorkshop(result) {
      clearWorkshop();
      workshopHost.hidden = false;
      const query =
        getSnapshot().preferences.groups[result.tableId]?.search || "";
      const searching = !!SearchText.normalize(query);
      const presentations = [];
      for (const row of result.rows) {
        const entity = application.entity("operation", row.entityId);
        if (entity.status !== "found") {
          continue;
        }
        const presentation = M.workshopPresentation(entity.data, row.entityId, {
          search: query,
        });
        if (presentation) {
          presentations.push(presentation);
        }
      }
      if (!presentations.length) {
        workshopHost.append(
          node("p", "没有符合搜索条件的工艺，请调整搜索文字。"),
        );
        return;
      }
      const navigation = node("nav");
      navigation.id = "combat-workshop-nav";
      navigation.className = "combat-detail-links combat-workshop-nav";
      navigation.setAttribute(
        "aria-label",
        searching ? "匹配候选定位" : "工艺定位",
      );
      workshopHost.append(navigation);
      for (const presentation of presentations) {
        const entries = searching
          ? presentation.searchMatches.map((value) => ({
              ...value,
              operationId: presentation.id,
            }))
          : [{ operationId: presentation.id, name: presentation.name }];
        for (const entry of entries) {
          const button = node("button");
          button.type = "button";
          button.className = "atlas-detail-link";
          button.dataset.combatWorkshopJumpOperation = entry.operationId;
          if (entry.groupId) {
            button.dataset.combatWorkshopJumpGroup = entry.groupId;
          }
          if (entry.choiceId) {
            button.dataset.combatWorkshopJumpChoice = entry.choiceId;
          }
          SearchText.append(button, entry.name, query);
          navigation.append(button);
        }
        workshopOperation(presentation, workshopHost, workshopReleases, query);
      }
      navigation.hidden = !navigation.childElementCount;
    }
    bind(workshopHost, "click", (event) => {
      if (!isActive()) {
        return;
      }
      const jump = event.target.closest(
        "[data-combat-workshop-jump-operation]",
      );
      if (jump) {
        const article = [
          ...workshopHost.querySelectorAll("[data-combat-workshop-operation]"),
        ].find(
          (element) =>
            element.dataset.combatWorkshopOperation ===
            jump.dataset.combatWorkshopJumpOperation,
        );
        const group = jump.dataset.combatWorkshopJumpGroup
          ? [
              ...(article?.querySelectorAll("[data-combat-workshop-group]") ||
                []),
            ].find(
              (element) =>
                element.dataset.combatWorkshopGroup ===
                jump.dataset.combatWorkshopJumpGroup,
            )
          : article;
        const target = jump.dataset.combatWorkshopJumpChoice
          ? [
              ...(group?.querySelectorAll("[data-combat-workshop-choice]") ||
                []),
            ].find(
              (element) =>
                element.dataset.combatWorkshopChoice ===
                jump.dataset.combatWorkshopJumpChoice,
            )
          : article;
        if (target) {
          target.scrollIntoView({ block: "center", inline: "nearest" });
          target.focus({ preventScroll: true });
        }
        return;
      }
      const button = event.target.closest("[data-combat-entity-id]");
      if (button) {
        open(
          button.dataset.combatEntityKind,
          button.dataset.combatEntityId,
          button,
          {
            searchText:
              getSnapshot().preferences.groups[currentTable]?.search || "",
          },
        );
      }
    });
    function relationTable(
      section,
      columns,
      parent = body,
      owners = detailReleases,
      { columnGroup = true } = {},
    ) {
      const scroll = node("div");
      const table = node("table");
      const colgroup = node("colgroup");
      const thead = node("thead");
      const header = node("tr");
      const tbody = node("tbody");
      scroll.className = "scroll combat-relation-scroll";
      table.className = "fixed-table combat-table combat-relation-table";
      table.dataset.combatRelationTable = section;
      table.dataset.guideTableDensity = "standard";
      table.setAttribute("aria-label", title.textContent);
      table.style.minWidth =
        "calc(var(--combat-relation-name-width,180px) + " +
        columns.slice(1).reduce((sum, column) => sum + column.width, 0) +
        "px)";
      for (const [index, column] of columns.entries()) {
        const th = node("th", column.label);
        th.scope = "col";
        if (index === 0) {
          th.dataset.columnFixed = "1";
        }
        if (columnGroup) {
          const col = node("col");
          col.style.width =
            index === 0
              ? "var(--combat-relation-name-width,180px)"
              : column.width + "px";
          colgroup.append(col);
        } else {
          th.style.width =
            index === 0
              ? "var(--combat-relation-name-width,180px)"
              : column.width + "px";
        }
        header.append(th);
      }
      thead.append(header);
      if (columnGroup) {
        table.append(colgroup);
      }
      table.append(thead, tbody);
      scroll.append(table);
      parent.append(scroll);
      let live = true;
      let pending = null;
      function refresh() {
        if (!live) {
          return;
        }
        if (pending !== null) {
          window.cancelAnimationFrame(pending);
        }
        const cells = [
          ...table.querySelectorAll('[data-column-fixed="1"]'),
        ].filter((cell) => cell.closest("table") === table);
        const target = 180;
        const style = window.getComputedStyle?.(cells[0]);
        const inset = [
          "paddingLeft",
          "paddingRight",
          "borderLeftWidth",
          "borderRightWidth",
        ].reduce((sum, key) => sum + (parseFloat(style?.[key]) || 0), 0);
        for (const cell of cells) {
          cell.setAttribute(
            "data-table-measure-width",
            String(Math.max(1, target - inset)),
          );
        }
        window.fitReportTable?.(table);
        pending = window.requestAnimationFrame(() => {
          pending = null;
          if (
            !live ||
            !table.isConnected ||
            !table.classList.contains("auto-width-table")
          ) {
            return;
          }
          const correction = target - cells[0].getBoundingClientRect().width;
          if (Math.abs(correction) > 0.5) {
            const width = Math.max(
              1,
              Number(cells[0].getAttribute("data-table-measure-width")) +
                correction,
            );
            for (const cell of cells) {
              cell.setAttribute("data-table-measure-width", String(width));
            }
            window.fitReportTable?.(table);
          }
        });
      }
      window.addEventListener("resize", refresh);
      owners.push(() => {
        live = false;
        if (pending !== null) {
          window.cancelAnimationFrame(pending);
        }
        window.removeEventListener("resize", refresh);
      });
      return { table, tbody, refresh };
    }
    function rewardCasePart(parent, entry, showLabel = false) {
      const group = node("div");
      group.className = "combat-relation-rule";
      group.dataset.combatRelationRule = entry.id;
      if (showLabel) {
        group.append(node("strong", entry.playerLabel));
      }
      parent.append(group);
      return group;
    }
    function sourceLine(entity) {
      const source = node(
        "p",
        "来源：" + M.sourceText(entity.data, entity.equipment || entity.record),
      );
      source.className = "combat-detail-source";
      body.append(source);
    }
    function relatedRewardEntities(entity, records, kind, parent, rewardId) {
      const owner = history.at(-1);
      const selected = kind === "monster" ? owner.monsterId : owner.locationId;
      const prioritized = SearchText.prioritize(
        records,
        owner.searchText || "",
        (record) => record.name,
      );
      const entries = selected
        ? [
            ...prioritized.filter((record) => record.id === selected),
            ...prioritized.filter((record) => record.id !== selected),
          ]
        : prioritized;
      const holder = node("div");
      holder.className = "combat-detail-links combat-reward-entities";
      const append = (record) =>
        holder.append(
          kind === "monster"
            ? link(
                "monster",
                record.id,
                record.name,
                null,
                entity.kind === "location"
                  ? entity.record.id
                  : owner.locationId,
                rewardId,
              )
            : link(
                "location",
                record.id,
                record.name,
                null,
                undefined,
                rewardId,
                entity.kind === "monster" ? entity.record.id : owner.monsterId,
              ),
        );
      if (entries.length <= 3) {
        for (const entry of entries) {
          append(entry);
        }
        parent.append(holder);
        return;
      }
      const details = node("details");
      const summary = node("summary");
      SearchText.append(
        summary,
        entries
          .slice(0, 3)
          .map((entry) => entry.name)
          .join("、") +
          " 等" +
          entries.length +
          (kind === "monster" ? "种怪物" : "处"),
        owner.searchText || "",
      );
      details.className = "combat-reward-entity-list";
      details.dataset.combatRewardEntityList = JSON.stringify([
        kind,
        records.map((record) => record.id),
      ]);
      details.append(summary, holder);
      for (const entry of entries) {
        append(entry);
      }
      parent.append(details);
    }
    function rewardTableRows(entity, rows, parent, key, owners) {
      if (!rows.length) {
        paragraph("当前没有匹配的已收录奖励。", parent);
        return null;
      }
      const owner = history.at(-1);
      const placeView = entity.kind === "location";
      const relation = relationTable(
        key,
        [
          { label: "掉落奖励", width: 180 },
          { label: placeView ? "掉落怪物" : "掉落地点", width: 230 },
          { label: "数量", width: 120 },
          { label: "概率", width: 190 },
          { label: "条件与特殊规则", width: 340 },
        ],
        parent,
        owners,
      );
      for (const row of SearchText.prioritize(
        rows,
        owner.searchText || "",
        (row) => row.name,
      )) {
        const projection = M.rewardTablePresentation(entity.data, row, {
          kind: entity.kind,
          monsterId:
            entity.kind === "monster"
              ? entity.record.id
              : owner.monsterId || "",
          locationId: placeView ? entity.record.id : owner.locationId,
          search: owner.searchText || "",
        });
        const tr = node("tr");
        const name = node("td");
        const related = node("td");
        const quantities = node("td");
        const probabilities = node("td");
        const notes = node("td");
        tr.dataset.combatRelationRow = row.id;
        name.dataset.columnFixed = "1";
        if (row.itemId) {
          tr.dataset.itemId = row.itemId;
        }
        name.append(
          row.kind === "item" && row.item
            ? validLink("item", row.itemId, row.name)
            : node("span", row.name),
        );
        relatedRewardEntities(
          entity,
          placeView ? projection.dropMonsters : projection.dropLocations,
          placeView ? "monster" : "location",
          related,
          row.itemId || owner.rewardItemId,
        );
        if (placeView && projection.hasRegional) {
          paragraph("区域独立奖励", related);
        }
        if (!placeView && projection.hasUnlocated) {
          paragraph(
            projection.dropLocations.length
              ? "部分地点资料待补充"
              : "地点资料待补充",
            related,
          );
        }
        if (!related.textContent) {
          paragraph(placeView ? "未指定怪物" : "地点资料待补充", related);
        }
        paragraph(projection.quantitySummary, quantities);
        paragraph(projection.probabilitySummary, probabilities);
        if (
          placeView &&
          (projection.actorProbabilitySummaries.length > 1 ||
            projection.caseGroups.length > 1)
        ) {
          const list = node("ul");
          list.className = "combat-reward-probabilities";
          for (const actor of projection.actorProbabilitySummaries) {
            const li = node("li");
            li.dataset.combatRewardActorSummary = actor.id;
            li.append(
              actor.monster
                ? link(
                    "monster",
                    actor.monsterId,
                    actor.monster.name,
                    null,
                    entity.record.id,
                    row.itemId || owner.rewardItemId,
                  )
                : node("span", "区域奖励"),
            );
            li.append("：");
            SearchText.append(
              li,
              actor.probabilityTexts.join("／") +
                (actor.hasDifferentConditions ? "（条件不同）" : ""),
              owner.searchText || "",
            );
            list.append(li);
          }
          notes.append(list);
        }
        for (const text of [
          ...projection.inlineConditionParts,
          ...projection.inlineNoteParts,
        ]) {
          paragraph(text, notes);
        }
        rewardProjectionDetails(entity, projection, notes, owners, relation);
        tr.append(name, related, quantities, probabilities, notes);
        relation.tbody.append(tr);
      }
      relation.refresh();
      return relation;
    }
    function rewardProjectionDetails(
      entity,
      projection,
      parent,
      owners,
      relation,
    ) {
      if (!projection.detailGroups.length) {
        return;
      }
      const details = node("details");
      details.className = "combat-reward-cases";
      details.dataset.combatRewardCases = projection.id;
      details.append(
        node(
          "summary",
          "查看不同条件（" + projection.detailGroups.length + "组）",
        ),
      );
      parent.append(details);
      let built = false;
      let live = true;
      const ensure = () => {
        if (!live) {
          return null;
        }
        if (!built) {
          built = true;
          for (const group of projection.detailGroups) {
            const card = node("article");
            card.className = "combat-reward-case-card";
            card.dataset.combatRelationRule = group.id;
            card.append(node("h4", group.label));
            if (group.quantityText !== null || group.probabilityText !== null) {
              infoPairs(
                [
                  ["数量", group.quantityText],
                  ["概率", group.probabilityText],
                ],
                card,
              );
            }
            for (const text of [...group.conditionParts, ...group.noteParts]) {
              paragraph(text, card);
            }
            paragraph(group.mechanismText, card);
            for (const [kind, label, records] of [
              ["monster", "适用怪物", group.dropMonsters],
              ["location", "适用地点", group.dropLocations],
            ]) {
              if (records.length) {
                const links = node("div");
                links.className = "combat-detail-links";
                links.append(node("span", label + "："));
                relatedRewardEntities(
                  entity,
                  records,
                  kind,
                  links,
                  projection.itemId || "",
                );
                card.append(links);
              }
            }
            if (group.hasRegional) {
              paragraph("区域独立奖励", card);
            }
            if (group.hasUnlocated) {
              paragraph("部分地点资料待补充", card);
            }
            if (group.variantGroups.length > 1) {
              const variants = node("details");
              variants.dataset.combatRewardVariants = group.id;
              variants.append(
                node(
                  "summary",
                  "查看变体差异（" + group.variantGroups.length + "组）",
                ),
              );
              card.append(variants);
              let variantTable = null;
              const buildVariants = () => {
                if (!live) {
                  return null;
                }
                if (variantTable) {
                  return variantTable;
                }
                const hasPlaces = group.variantGroups.some(
                  (variant) => variant.locations.length,
                );
                const hasQuantity = group.variantGroups.some(
                  (variant) => variant.quantityText !== null,
                );
                const hasProbability = group.variantGroups.some(
                  (variant) => variant.probabilityText !== null,
                );
                const columns = [
                  ...(hasPlaces ? [{ label: "适用地点", width: 180 }] : []),
                  ...(hasQuantity ? [{ label: "数量", width: 130 }] : []),
                  ...(hasProbability ? [{ label: "概率", width: 190 }] : []),
                  { label: "不同条件与说明", width: 375 },
                ];
                variantTable = relationTable(
                  "reward-variant-groups:" + group.id,
                  columns,
                  variants,
                  owners,
                  { columnGroup: false },
                );
                for (const variant of group.variantGroups) {
                  const tr = node("tr");
                  tr.dataset.combatRewardVariant = variant.id;
                  if (hasPlaces) {
                    const scope = node("td");
                    scope.dataset.columnFixed = "1";
                    if (variant.locations.length) {
                      relatedRewardEntities(
                        entity,
                        variant.locations,
                        "location",
                        scope,
                        projection.itemId || "",
                      );
                    } else {
                      paragraph("地点资料待补充", scope);
                    }
                    tr.append(scope);
                  }
                  if (hasQuantity) {
                    tr.append(node("td", variant.quantityText || ""));
                  }
                  if (hasProbability) {
                    tr.append(node("td", variant.probabilityText || ""));
                  }
                  const note = node("td");
                  if (!hasPlaces && !hasQuantity && !hasProbability) {
                    note.dataset.columnFixed = "1";
                  }
                  for (const text of [
                    ...variant.conditionParts,
                    ...variant.noteParts,
                  ]) {
                    paragraph(text, note);
                  }
                  paragraph(variant.mechanismText, note);
                  tr.append(note);
                  variantTable.tbody.append(tr);
                }
                return variantTable;
              };
              const toggle = () => {
                if (variants.open) {
                  buildVariants()?.refresh();
                }
              };
              rewardDisclosureContents.set(variants, buildVariants);
              variants.addEventListener("toggle", toggle);
              owners.push(() => {
                variants.removeEventListener("toggle", toggle);
                rewardDisclosureContents.delete(variants);
              });
            }
            details.append(card);
          }
        }
        return relation;
      };
      const toggle = () => {
        if (details.open) {
          ensure()?.refresh();
        }
      };
      rewardDisclosureContents.set(details, ensure);
      details.addEventListener("toggle", toggle);
      owners.push(() => {
        live = false;
        details.removeEventListener("toggle", toggle);
        rewardDisclosureContents.delete(details);
      });
    }
    function rewardCells(
      entity,
      row,
      quantities,
      probabilities,
      notes,
      owners,
      relation,
    ) {
      const owner = history[history.length - 1];
      const query = {
        rewardItemId: row.itemId || owner.rewardItemId || "",
        monsterId:
          row.monsterId ||
          (entity.kind === "monster"
            ? entity.record.id
            : owner.monsterId || ""),
        locationId: row.sourceKind
          ? row.locationId
          : entity.kind === "location"
            ? entity.record.id
            : owner.locationId,
        sourceKind: row.sourceKind || owner.sourceKind,
      };
      if (row.displayCases.length === 1) {
        const entry = row.displayCases[0];
        const quantity = rewardCasePart(quantities, entry);
        const probability = rewardCasePart(probabilities, entry);
        const note = rewardCasePart(notes, entry, true);
        rewardCaseContent(
          entity,
          entry,
          quantity,
          probability,
          note,
          owners,
          query,
        );
      } else {
        quantities.textContent = "分情况（" + row.displayCases.length + "种）";
        probabilities.textContent = "分情况计算";
        const details = node("details");
        details.dataset.combatRewardCases = row.id;
        details.className = "combat-reward-cases";
        details.append(
          node("summary", "查看" + row.displayCases.length + "种掉落情况"),
        );
        notes.append(details);
        let built = false;
        let live = true;
        const ensure = () => {
          if (!live) {
            return null;
          }
          if (!built) {
            built = true;
            paragraph(
              "不同来源或条件分别列示，各情况的概率不可直接相加。",
              details,
            );
            for (const entry of row.displayCases) {
              const card = rewardCasePart(details, entry, true);
              const values = node("dl");
              const quantity = node("dd");
              const probability = node("dd");
              const note = node("div");
              card.classList.add("combat-reward-case-card");
              if (entity.kind !== "monster") {
                const actors = [
                  ...new Map(
                    entry.sourceRows.flatMap((source) =>
                      source.monsters.map((monster) => [monster.id, monster]),
                    ),
                  ).values(),
                ];
                if (actors.length) {
                  const links = node("div");
                  links.className = "combat-detail-links";
                  links.append(node("span", "适用怪物："));
                  for (const monster of actors.slice(0, 3)) {
                    links.append(
                      link(
                        "monster",
                        monster.id,
                        monster.name,
                        null,
                        query.locationId,
                        query.rewardItemId,
                        undefined,
                        query.sourceKind,
                      ),
                    );
                  }
                  if (actors.length > 3) {
                    links.append(node("span", "等 " + actors.length + " 种"));
                  }
                  card.append(links);
                }
              }
              values.append(
                node("dt", "数量"),
                quantity,
                node("dt", "概率"),
                probability,
              );
              card.append(values, note);
              rewardCaseContent(
                entity,
                entry,
                quantity,
                probability,
                note,
                owners,
                query,
              );
            }
          }
          return relation;
        };
        const toggle = () => {
          if (details.open) {
            ensure()?.refresh();
          }
        };
        rewardDisclosureContents.set(details, ensure);
        details.addEventListener("toggle", toggle);
        owners.push(() => {
          live = false;
          details.removeEventListener("toggle", toggle);
          rewardDisclosureContents.delete(details);
        });
      }
    }
    function rewardCaseContent(
      entity,
      entry,
      quantity,
      probability,
      note,
      owners,
      query,
    ) {
      const noteParts = [entry.conditionText, entry.noteText];
      entry.displayRolls.forEach((line, index) => {
        const prefix =
          entry.displayRolls.length > 1 ? "第" + (index + 1) + "项：" : "";
        paragraph(prefix + line.quantityText, quantity);
        paragraph(prefix + line.probabilityText, probability);
        noteParts.push(line.conditionText, line.noteText);
      });
      paragraph(M.join([...new Set(noteParts.filter(Boolean))]), note);
      if (entry.locationRestricted && entry.locations.length) {
        const links = node("div");
        links.className = "combat-detail-links";
        links.title = entry.locationText;
        links.append(node("span", "适用地点："));
        for (const location of entry.locations.slice(0, 3)) {
          links.append(
            link(
              "location",
              location.id,
              location.name,
              null,
              undefined,
              query.rewardItemId,
              query.monsterId,
              query.sourceKind === "regional"
                ? "regional"
                : query.monsterId
                  ? "monster"
                  : "range",
            ),
          );
        }
        if (entry.locations.length > 3) {
          links.append(node("span", "等 " + entry.locations.length + " 处"));
        }
        note.append(links);
      }
      if (entry.hasVariantDetails) {
        const details = node("details");
        details.dataset.combatRewardVariants = entry.id;
        details.append(
          node("summary", "查看各变体条件（" + entry.variants.length + " 种）"),
        );
        for (const variant of entry.variants) {
          const group = node("div");
          group.className = "combat-relation-rule";
          group.dataset.combatRewardVariant = variant.id;
          paragraph(variant.conditionText, group);
          paragraph(variant.noteText, group);
          for (const line of variant.displayRolls) {
            paragraph(
              M.join([
                line.quantityText,
                line.probabilityText,
                line.conditionText,
                line.noteText,
              ]),
              group,
            );
          }
          const links = node("div");
          links.className = "combat-detail-links";
          for (const location of variant.locations) {
            links.append(
              link(
                "location",
                location.id,
                location.name,
                null,
                undefined,
                query.rewardItemId,
                query.monsterId,
                query.sourceKind === "regional"
                  ? "regional"
                  : query.monsterId
                    ? "monster"
                    : "range",
              ),
            );
          }
          group.append(links);
          details.append(group);
        }
        note.append(details);
      }
    }
    function spawnRuleLink(monsterId, locationId, count) {
      const button = link(
        "monster",
        monsterId,
        "查看" + count + "条规则",
        "monster-spawn-rules",
        locationId,
        history[history.length - 1].rewardItemId,
      );
      button.dataset.combatSpawnRuleOpen = monsterId;
      return button;
    }
    function localRewards(
      entityData,
      monsterId,
      locationId,
      parent,
      rewardId = "",
    ) {
      const sourceKind = locationId === null ? "unlocated" : "monster";
      const row =
        locationId === null
          ? M.monsterDetailQuery(entityData, monsterId, {
              locationId: null,
              rewardItemId: "",
              sourceKind,
            })
          : M.monsterLocationRewardSummary(entityData, monsterId, locationId);
      const summary = row?.rewardSummary;
      if (
        summary &&
        (summary.all.itemCount ||
          summary.all.queryCount ||
          summary.all.specialRuleCount)
      ) {
        const button = link(
          "monster",
          monsterId,
          summary.countText,
          "monster-drops",
          locationId,
          rewardId,
          undefined,
          sourceKind,
        );
        button.dataset.combatLocalMonsterRewards = monsterId;
        button.setAttribute("aria-label", "查看掉落奖励：" + summary.countText);
        parent.append(button);
      } else {
        paragraph(
          row?.rewardStatusText ||
            row?.dropStatusText ||
            "当前资料中未收录该范围的奖励。",
          parent,
        );
      }
    }
    function rewardSection(
      entity,
      { key, specificLabel, scope, parent = body, owners = detailReleases },
    ) {
      const owner = history.at(-1);
      const specific = scope.specificRewardRows;
      const common = scope.commonRewardRows;
      owner.rewardSectionOpen = true;
      heading(
        specificLabel +
          "（" +
          M.rewardScopeCountText(scope.rewardSummary.specific) +
          "）",
        parent,
      );
      rewardTableRows(entity, specific, parent, key, owners);
      const details = node("details");
      details.dataset.combatCommonRewards = entity.record.id;
      details.open =
        !!owner.commonRewardsOpen ||
        (!!owner.rewardItemId && common.length > 0);
      details.append(
        node(
          "summary",
          "通用条件掉落（" +
            M.rewardScopeCountText(scope.rewardSummary.common) +
            "）",
        ),
      );
      parent.append(details);
      let table = null;
      let built = false;
      let live = true;
      const ensure = () => {
        if (!live) {
          return null;
        }
        if (!built) {
          built = true;
          table = rewardTableRows(
            entity,
            common,
            details,
            key + "-common",
            owners,
          );
        }
        return table;
      };
      const toggle = () => {
        if (details.open) {
          ensure()?.refresh();
        }
      };
      rewardDisclosureContents.set(details, ensure);
      details.addEventListener("toggle", toggle);
      owners.push(() => {
        live = false;
        details.removeEventListener("toggle", toggle);
        rewardDisclosureContents.delete(details);
      });
      if (details.open) {
        ensure()?.refresh();
      }
    }
    function monsterFullRelations(entity) {
      relationLinks("出现地点", entity.relations.locations, "location");
      heading("出现与掉落资料");
      const actions = node("div");
      actions.className = "combat-detail-links";
      actions.append(
        link(
          "monster",
          entity.id,
          "查看全部掉落奖励",
          "monster-drops",
          null,
          "",
          undefined,
          "range",
        ),
      );
      for (const place of entity.relations.locations) {
        actions.append(
          link(
            "monster",
            entity.id,
            "查看 " + place.name + " 的刷新规则",
            "monster-spawn-rules",
            place.id,
            "",
          ),
        );
      }
      body.append(actions);
    }
    function locationFullRelations(entity) {
      relationLinks("已收录怪物", entity.relations.monsters, "monster");
      heading("完整地点关系");
      const actions = node("div");
      actions.className = "combat-detail-links";
      actions.append(
        link(
          "location",
          entity.id,
          "查看全部怪物与刷新",
          "location-monsters",
          undefined,
          "",
          "",
          "range",
        ),
        link(
          "location",
          entity.id,
          "查看全部掉落奖励",
          "location-drops",
          undefined,
          "",
          "",
          "range",
        ),
      );
      body.append(actions);
    }
    function monsterDetailContent(entity, section = null) {
      if (section === null) {
        const information = entity.information;
        const statPairs = (stats) =>
          stats.map(({ id, value, unit }) => [
            D.statLabels[id] || id,
            typeof value === "boolean"
              ? value
                ? "是"
                : "否"
              : window.CombatColumns.format(value, { unit }),
          ]);
        if (entity.record.icon) {
          const image = node("img");
          image.src = entity.record.icon;
          image.alt = "";
          image.width = image.height = 48;
          image.className = "combat-detail-icon";
          body.append(image);
        }
        paragraph(information.description);
        heading("基础属性");
        infoPairs([
          ...statPairs(information.basicStats),
          ["飞行单位", information.isGlider ? "是" : "否"],
        ]);
        if (information.behaviorRules.length) {
          heading("行动与战斗机制");
          for (const rule of information.behaviorRules) {
            const group = node("section");
            group.dataset.combatMonsterBehavior = rule.id;
            paragraph(rule.label + "：" + rule.text, group);
            body.append(group);
          }
        }
        for (const note of information.notes) {
          paragraph(note);
        }
        if (information.variants.length) {
          heading("条件与变体");
          for (const variant of information.variants) {
            const group = node("section");
            group.className = "combat-detail-group";
            group.dataset.combatMonsterVariant = variant.id;
            group.append(node("h4", variant.conditionText || "属性变体"));
            paragraph(variant.text, group);
            if (variant.stats.length) {
              infoPairs(statPairs(variant.stats), group);
            }
            body.append(group);
          }
        }
        effects(information.effects);
        monsterSlayer(entity);
        monsterFullRelations(entity);
        return;
      }
      const owner = history.at(-1);
      const controls = node("div");
      const locationControl = node("div");
      const rewardControl = node("div");
      const holder = node("div");
      const owners = [];
      controls.className = "combat-detail-query-controls";
      locationControl.id = "combat-detail-location-control";
      rewardControl.id = "combat-detail-reward-control";
      controls.append(locationControl, rewardControl);
      body.append(controls, holder);
      const active = () =>
        isActive() && dialog.open && history.at(-1) === owner;
      const clear = () => {
        while (owners.length) {
          owners.pop()();
        }
      };
      detailReleases.push(clear);
      const locationSearch = entitySearch(
        locationControl,
        "combat-detail-location",
        {
          active,
          labelText: "地点",
          onChange(id) {
            owner.locationId = id && id !== "scope:unlocated" ? id : null;
            owner.sourceKind =
              id === "scope:unlocated" ? "unlocated" : id ? "monster" : "range";
            draw();
          },
        },
      );
      const rewardSearch = entitySearch(rewardControl, "combat-detail-reward", {
        active,
        onChange(id) {
          owner.rewardItemId = id;
          draw();
        },
      });
      detailReleases.push(
        () => locationSearch.dispose(),
        () => rewardSearch.dispose(),
      );
      function draw() {
        const common = holder.querySelector("[data-combat-common-rewards]");
        if (common) {
          owner.commonRewardsOpen = common.open;
        }
        clear();
        holder.replaceChildren();
        const scope = M.monsterDetailQuery(entity.data, entity.record.id, {
          locationId: owner.locationId,
          rewardItemId: owner.rewardItemId,
          sourceKind: owner.sourceKind,
        });
        if (!scope) {
          paragraph("当前查询范围没有已收录资料。", holder);
          return;
        }
        const placeId =
          owner.sourceKind === "unlocated"
            ? "scope:unlocated"
            : owner.locationId || "";
        const placeChoices =
          scope.hasUnlocated || owner.sourceKind === "unlocated"
            ? [
                ...scope.locationChoices,
                { id: "scope:unlocated", label: "地点资料待补充" },
              ]
            : scope.locationChoices;
        locationSearch.update(
          selectedSearchChoices(
            entity.data,
            placeChoices,
            placeId,
            "locations",
            "当前怪物未收录此地点",
          ),
          placeId,
        );
        rewardSearch.update(
          selectedSearchChoices(
            entity.data,
            scope.rewardChoices,
            owner.rewardItemId,
            "items",
            "当前范围未收录此奖励",
          ),
          owner.rewardItemId,
        );
        rewardSection(entity, {
          key: "monster-drops",
          specificLabel:
            owner.locationId === null ? "怪物专属掉落" : "本地点怪物掉落",
          scope,
          parent: holder,
          owners,
        });
      }
      draw();
    }
    function locationDetailContent(entity, section = null) {
      const owner = history[history.length - 1];
      const controls = node("div");
      const monsterControl = node("div");
      const rewardControl = node("div");
      const holder = node("div");
      const owners = [];
      controls.className = "combat-detail-query-controls";
      monsterControl.id = "combat-detail-monster-control";
      rewardControl.id = "combat-detail-reward-control";
      controls.append(monsterControl, rewardControl);
      body.append(controls, holder);
      const active = () =>
        isActive() && dialog.open && history[history.length - 1] === owner;
      const clear = () => {
        while (owners.length) {
          owners.pop()();
        }
      };
      detailReleases.push(clear);
      const monsterSearch = entitySearch(
        monsterControl,
        "combat-detail-monster",
        {
          active,
          labelText: "怪物",
          onChange(id) {
            owner.monsterId = id && !id.startsWith("scope:") ? id : "";
            owner.sourceKind =
              id === "scope:regional"
                ? "regional"
                : id === "scope:empty"
                  ? "empty"
                  : id
                    ? "monster"
                    : "range";
            draw();
          },
        },
      );
      const rewardSearch = entitySearch(rewardControl, "combat-detail-reward", {
        active,
        onChange(id) {
          owner.rewardItemId = id;
          draw();
        },
      });
      detailReleases.push(
        () => monsterSearch.dispose(),
        () => rewardSearch.dispose(),
      );
      function draw() {
        const common = holder.querySelector("[data-combat-common-rewards]");
        if (common) {
          owner.commonRewardsOpen = common.open;
        }
        clear();
        holder.replaceChildren();
        const scope = M.locationDetailRelations(
          entity.data,
          entity.record.id,
          owner.monsterId,
          owner.rewardItemId,
          owner.sourceKind,
        );
        if (!scope) {
          paragraph("当前查询范围没有已收录资料。", holder);
          return;
        }
        const actorId =
          owner.sourceKind === "regional"
            ? "scope:regional"
            : owner.sourceKind === "empty"
              ? "scope:empty"
              : owner.monsterId;
        const actorChoices = [
          ...scope.monsterChoices,
          ...(scope.hasRegional || owner.sourceKind === "regional"
            ? [{ id: "scope:regional", label: "区域独立奖励" }]
            : []),
          ...(scope.hasEmpty || owner.sourceKind === "empty"
            ? [{ id: "scope:empty", label: "怪物资料待补充" }]
            : []),
        ];
        monsterSearch.update(
          selectedSearchChoices(
            entity.data,
            actorChoices,
            actorId,
            "monsters",
            "本地点未收录此怪物",
          ),
          actorId,
        );
        rewardSearch.update(
          selectedSearchChoices(
            entity.data,
            scope.rewardChoices,
            owner.rewardItemId,
            "items",
            "当前范围未收录此奖励",
          ),
          owner.rewardItemId,
        );
        if (section !== "location-drops") {
          locationMonsters(
            entity,
            scope.monsterRows,
            holder,
            owners,
            owner.monsterId || owner.rewardItemId
              ? "当前条件没有匹配的已收录怪物。"
              : scope.spawnStatusText,
          );
        }
        if (section !== "location-monsters") {
          rewardSection(entity, {
            key: "location-drops",
            specificLabel: owner.monsterId
              ? "本地点怪物掉落"
              : "怪物与区域掉落",
            parent: holder,
            owners,
            scope,
          });
        }
      }
      draw();
    }
    function locationMonsters(
      entity,
      rows,
      parent = body,
      owners = detailReleases,
      emptyText = "当前条件没有匹配的已收录怪物。",
    ) {
      heading("已收录怪物", parent);
      if (!rows.length) {
        paragraph(emptyText, parent);
        return;
      }
      const owner = history[history.length - 1];
      const monsterColumns = D.columns("monsters:catalogue");
      const baseColumns = ["stat:health", "stat:damage", "stat:defense"].map(
        (id) => monsterColumns.find((column) => column.id === id),
      );
      const relation = relationTable(
        "location-monsters",
        [
          { label: "名称", width: 180 },
          ...baseColumns.map((column) => ({ label: column.label, width: 110 })),
          { label: "本地点刷新", width: 240 },
          { label: "本地点奖励", width: 180 },
        ],
        parent,
        owners,
      );
      for (const row of rows) {
        const tr = node("tr");
        const name = node("td");
        const spawn = node("td");
        const rewards = node("td");
        const monster = link(
          "monster",
          row.entityId,
          row.name,
          null,
          row.locationId,
          owner.rewardItemId,
        );
        tr.dataset.combatRelationRow = row.id;
        tr.dataset.monsterId = row.entityId;
        tr.dataset.locationId = row.locationId;
        name.dataset.columnFixed = "1";
        monster.classList.add("combat-name");
        if (row.icon) {
          monster.replaceChildren();
          const image = node("img");
          const label = node("span");
          SearchText.append(label, row.name, owner.searchText || "");
          image.src = row.icon;
          image.alt = "";
          image.width = image.height = 24;
          image.className = "combat-item-icon";
          label.dataset.guideNamePrimary = "";
          monster.append(image, label);
        }
        name.append(monster);
        tr.append(name);
        for (const column of baseColumns) {
          tr.append(
            node(
              "td",
              window.CombatColumns.format(column.getValue(row), column),
            ),
          );
        }
        if (row.spawnScope) {
          paragraph(row.spawnScope.summaryProbabilityText, spawn);
          spawn.append(
            spawnRuleLink(
              row.entityId,
              row.locationId,
              row.spawnScope.ruleCount,
            ),
          );
        } else {
          paragraph("当前资料中未收录具体刷新规则。", spawn);
        }
        localRewards(
          entity.data,
          row.entityId,
          row.locationId,
          rewards,
          owner.rewardItemId,
        );
        tr.append(spawn, rewards);
        relation.tbody.append(tr);
      }
      relation.refresh();
    }
    function monsterSlayer(entity) {
      heading("相关讨伐目标");
      const rows = M.monsterSlayerRows(entity.data, entity.record.id);
      if (!rows.length) {
        paragraph("已收录讨伐目标中没有包含此怪物的目标。");
        return;
      }
      const relation = relationTable("monster-slayer", [
        { label: "讨伐目标", width: 180 },
        { label: "目标要求", width: 170 },
        { label: "奖励", width: 260 },
        { label: "领取条件", width: 260 },
      ]);
      for (const row of rows) {
        const tr = node("tr");
        const name = node("td");
        const reward = node("td");
        tr.dataset.combatRelationRow = row.id;
        name.dataset.columnFixed = "1";
        name.append(link("slayer", row.entityId, row.name));
        paragraph(row.record.rewardText, reward);
        if (row.rewardItem) {
          reward.append(
            validLink("item", row.rewardItemId, row.rewardItem.name),
          );
        }
        tr.append(
          name,
          node("td", "击杀 " + row.requiredCount + " 只"),
          reward,
          node("td", row.conditions || "完成目标后领取"),
        );
        relation.tbody.append(tr);
      }
      relation.refresh();
    }
    function spawnProfiles(parent, row, groupId) {
      if (!row.profiles.length) {
        return;
      }
      const relation = relationTable(
        "monster-spawn-profiles:" + groupId + ":" + row.ruleId,
        [
          { label: "适用情况", width: 180 },
          { label: "刷新概率", width: 190 },
        ],
        parent,
      );
      relation.table.dataset.combatSpawnProfiles = row.ruleId;
      for (const profile of row.profiles) {
        const tr = node("tr");
        const condition = node("td", profile.conditionText);
        const chance = node("td", profile.probabilityText);
        condition.dataset.columnFixed = "1";
        tr.append(condition, chance);
        relation.tbody.append(tr);
      }
      relation.refresh();
      return relation;
    }
    function spawnAdditionalDetails(parent, row, groupId) {
      if (
        !row.regionDetails.length &&
        !row.variants.length &&
        !row.profiles.length
      ) {
        return;
      }
      const details = node("details");
      details.dataset.combatSpawnRuleDetails = row.ruleId;
      details.className = "combat-spawn-extra";
      details.append(node("summary", "查看规则细节"));
      for (const region of row.regionDetails) {
        paragraph(region.label + "：" + region.text, details);
      }
      for (const [position, variant] of row.variants.entries()) {
        const group = node("div");
        group.className = "combat-detail-group";
        group.append(node("h4", "生成变体 " + (position + 1)));
        paragraph(variant.appearanceText, group);
        if (variant.weight !== null) {
          paragraph("候选权重：" + variant.weight, group);
        }
        const stats = Object.entries(variant.stats)
          .filter(([, value]) => value !== null)
          .map(([id, value]) => [
            D.statLabels[id] || id,
            M.statText(value, variant.statsUnits[id]),
          ]);
        infoPairs(stats, group);
        details.append(group);
      }
      const profiles = spawnProfiles(details, row, groupId);
      if (profiles) {
        const refresh = () => {
          if (details.open) {
            profiles.refresh();
          }
        };
        details.addEventListener("toggle", refresh);
        detailReleases.push(() =>
          details.removeEventListener("toggle", refresh),
        );
      }
      parent.append(details);
    }
    function monsterSpawnRuleDetail(entity, locationId, rewardId) {
      const scope = M.monsterSpawnRules(
        entity.data,
        entity.record.id,
        locationId,
      );
      detailTitle(entity.record.name + "刷新规则详情");
      if (!scope) {
        paragraph("当前资料中未收录该怪物在指定地点的刷新规则。");
        return;
      }
      const host = node("section");
      host.className = "combat-spawn-rule-detail";
      host.dataset.combatSpawnRuleScope = scope.id;
      body.append(host);
      const place = node("p");
      place.append(
        node("strong", "地点："),
        scope.location
          ? link(
              "location",
              scope.locationId,
              scope.location.name,
              null,
              undefined,
              rewardId,
              entity.record.id,
            )
          : node("span", "地点资料待补充"),
      );
      host.append(place);
      paragraph(
        "已收录 " + scope.ruleCount + " 条规则。" + scope.noteText,
        host,
      );
      for (const group of scope.groups) {
        const section = node("section");
        const commonNote =
          group.layout === "table" &&
          group.rows.length > 1 &&
          group.rows.every((row) => row.noteText === group.rows[0].noteText)
            ? group.rows[0].noteText
            : "";
        section.className = "combat-spawn-rule-group";
        section.dataset.combatSpawnRuleGroup = group.id;
        section.dataset.combatSpawnRuleLayout = group.layout;
        section.append(node("h3", group.label));
        paragraph(
          M.join([...new Set([group.noteText, commonNote].filter(Boolean))]),
          section,
        );
        host.append(section);
        if (group.layout === "table") {
          const relation = relationTable(
            "monster-spawn-rules:" + group.id,
            [
              { label: "适用条件", width: 180 },
              { label: "刷新概率", width: 160 },
              { label: "数量与时机", width: 240 },
              { label: "区域与变体", width: 280 },
            ],
            section,
          );
          for (const row of group.rows) {
            const tr = node("tr");
            const condition = node("td", row.conditionText);
            const chance = node("td", row.probabilityText);
            const timing = node("td");
            const extra = node("td");
            tr.dataset.combatSpawnRuleId = row.ruleId;
            condition.dataset.columnFixed = "1";
            paragraph(row.quantityText, timing);
            paragraph(row.timingText, timing);
            paragraph(row.regionText, extra);
            if (!commonNote) {
              paragraph(row.noteText, extra);
            }
            spawnAdditionalDetails(extra, row, group.id);
            tr.append(condition, chance, timing, extra);
            relation.tbody.append(tr);
          }
          relation.refresh();
        } else {
          for (const row of group.rows) {
            const card = node("article");
            card.className = "combat-spawn-rule-card";
            card.dataset.combatSpawnRuleId = row.ruleId;
            card.append(node("h4", row.title));
            infoPairs(
              [
                ["适用条件", row.conditionText],
                ["数量与时机", M.join([row.quantityText, row.timingText])],
                ["刷新概率", row.profiles.length ? "" : row.probabilityText],
                ["说明", row.noteText],
              ],
              card,
            );
            spawnProfiles(card, row, group.id);
            spawnAdditionalDetails(card, { ...row, profiles: [] }, group.id);
            section.append(card);
          }
        }
      }
    }
    function skillExperienceDetail(entity) {
      const experience = entity.experience;
      const host = node("section");
      host.dataset.combatSkillExperience = entity.record.id;
      host.className = "combat-skill-experience";
      body.append(host);
      if (!experience) {
        paragraph("当前资料中未收录此技能的经验获取明细。", host);
        return;
      }
      paragraph(
        "经验按一次动作计算。成功额外经验在满足对应条件后追加，成功合计包含该次动作的基础经验和额外经验。",
        host,
      );
      const text = (value, parent) => {
        if (value) {
          const line = node("p");
          SearchText.append(line, value, history.at(-1)?.searchText || "");
          parent.append(line);
        }
      };
      const amount = (value, id) => {
        const cell = node(
          "td",
          window.CombatColumns.format(value, { unit: "xp" }),
        );
        cell.className = "combat-experience-number";
        cell.dataset.combatExperienceValue = id;
        return cell;
      };
      const sourceRow = (source) => {
        const row = node("tr");
        row.dataset.combatExperienceSource = source.id;
        row.dataset.nativeId = source.nativeId;
        row.dataset.combatExperienceKind = source.kind;
        return row;
      };
      const table = (key, columns) => {
        const relation = relationTable(key, columns, host);
        relation.table.classList.add("combat-experience-table");
        const headings = relation.table.querySelectorAll("thead th");
        columns.forEach((column, index) => {
          if (column.numeric) {
            headings[index].classList.add("combat-experience-number");
          }
        });
        return relation;
      };
      if (experience.spells.length) {
        heading("施放法术", host);
        const relation = table("skill-experience-spells", [
          { label: "法术", width: 180 },
          { label: "施放经验（XP）", width: 100, numeric: true },
          { label: "成功额外（XP）", width: 110, numeric: true },
          { label: "成功合计（XP）", width: 110, numeric: true },
          { label: "触发条件与说明", width: 460 },
        ]);
        for (const source of experience.spells) {
          const row = sourceRow(source);
          const name = node("td");
          const conditions = node("td");
          name.dataset.columnFixed = "1";
          text(source.name, name);
          text(source.conditionText, conditions);
          text(source.additionalConditionText, conditions);
          text(source.noteText, conditions);
          row.append(
            name,
            amount(source.experience, "base"),
            amount(source.additionalExperience, "additional"),
            amount(source.totalExperience, "total"),
            conditions,
          );
          relation.tbody.append(row);
        }
        relation.refresh();
      }
      const other = [...experience.books, ...experience.initial];
      if (other.length) {
        heading("阅读与起步", host);
        const relation = table("skill-experience-other", [
          { label: "经验来源", width: 180 },
          { label: "每次经验（XP）", width: 160, numeric: true },
          { label: "获得条件与说明", width: 620 },
        ]);
        for (const source of other) {
          const row = sourceRow(source);
          const name = node("td");
          const conditions = node("td");
          name.dataset.columnFixed = "1";
          text(source.name, name);
          text(source.conditionText, conditions);
          text(source.additionalConditionText, conditions);
          text(source.noteText, conditions);
          row.append(name, amount(source.experience, "base"), conditions);
          relation.tbody.append(row);
        }
        relation.refresh();
      }
      if (experience.exclusions.length) {
        heading("不提供本技能经验", host);
        const list = node("ul");
        list.className = "combat-detail-list";
        for (const entry of experience.exclusions) {
          const row = node("li");
          const name = node("strong");
          row.dataset.combatExperienceExclusion = entry.id;
          row.dataset.nativeId = entry.nativeId;
          SearchText.append(name, entry.name, history.at(-1)?.searchText || "");
          row.append(name);
          text(entry.text, row);
          list.append(row);
        }
        host.append(list);
      }
    }
    function skillProgression(entity) {
      const progression = entity.progression;
      const host = node("section");
      host.dataset.combatSkillProgression = entity.record.id;
      body.append(host);
      {
        heading("逐级解锁", host);
        const list = node("ol");
        list.className = "combat-skill-levels";
        for (const level of progression.levels) {
          const row = node("li");
          row.dataset.combatSkillLevel = level.id;
          row.dataset.level = String(level.level);
          row.append(node("h4", level.level + "级"));
          infoPairs(
            [
              [
                "累计经验（XP）",
                window.CombatColumns.format(level.totalExperience, {
                  unit: "xp",
                }),
              ],
              [
                "本级所需经验（XP）",
                window.CombatColumns.format(level.requiredExperience, {
                  unit: "xp",
                }),
              ],
            ],
            row,
          );
          paragraph(level.text, row);
          paragraph(level.conditionText, row);
          if (level.unlockRefs.length) {
            const links = node("div");
            links.className = "combat-detail-links";
            for (const ref of level.unlockRefs) {
              const target = validLink("item", ref.itemId);
              target.dataset.combatSkillUnlockRef = ref.id;
              links.append(target);
            }
            row.append(links);
          }
          list.append(row);
        }
        host.append(list);
        if (!progression.levels.length) {
          paragraph("当前资料中未收录逐级解锁资料。", host);
        }
      }
    }
    function skillBranches(entity) {
      heading("职业分支");
      const show = (branch, parent) => {
        const group = node("section");
        group.className = "combat-detail-group";
        group.dataset.combatSkillBranch = branch.id;
        group.append(node("h4", branch.level + "级 · " + branch.name));
        paragraph(branch.description, group);
        paragraph(branch.conditionText, group);
        effects(branch.effects || [], group);
        parent.append(group);
        for (const child of branch.children) {
          show(child, group);
        }
      };
      for (const branch of entity.progression.branches) {
        show(branch, body);
      }
      for (const branch of entity.progression.unlinkedBranches) {
        paragraph("以下分支的前置尚未收录：");
        show(branch, body);
      }
    }
    function itemReforgeDetail(entity) {
      const info = M.itemReforge(entity.data, entity.record.id);
      const host = node("section");
      const query = history.at(-1)?.searchText || "";
      const text = (tag, value, parent) => {
        if (!value) {
          return null;
        }
        const element = node(tag);
        SearchText.append(element, value, query);
        parent.append(element);
        return element;
      };
      host.dataset.combatReforgeItem = entity.record.id;
      body.append(host);
      detailTitle(entity.record.name + "重铸详情");
      if (!info) {
        paragraph("当前资料中未收录此物品的重铸规则。", host);
        return;
      }
      const facts = node("dl");
      const fields =
        info.status === "ineligible"
          ? [["能否重铸", info.statusText]]
          : [
              ["能否重铸", info.statusText],
              ["适用说明", info.reasonText],
              ["重铸条件", info.conditionText],
              ["重铸变化", info.changesText],
            ];
      for (const [label, value] of fields) {
        if (value) {
          text("dt", label, facts);
          text("dd", value, facts);
        }
      }
      host.append(facts);
      const links = node("div");
      links.className = "combat-detail-links";
      links.append(
        validLink("item", info.itemId, "查看" + info.item.name + "的完整资料"),
      );
      host.append(links);
      if (["eligible", "conditional"].includes(info.status)) {
        heading("消耗与操作", host);
        list(info.inputs.map(quantity), host);
        infoPairs(
          [
            ["耗时与规则", info.stageText],
            ["保留与替换", info.retentionText],
            [
              "使用设施",
              M.join(
                info.facilities.map((facility) =>
                  M.join([facility.name, facility.conditionText]),
                ),
              ),
            ],
          ],
          host,
        );
      }
      if (!info.outcomes.length) {
        return;
      }
      heading("可能结果", host);
      text("p", info.summaryText, host);
      const presentation = M.reforgeDetailPresentation(info, query);
      for (const note of presentation.sharedNotes) {
        text("p", note, host);
      }
      const resultTable = (outcomes, parent, key, grouped = false) => {
        const fields = presentation.columns.length
          ? presentation.columns
          : [{ id: null, label: "重铸后参数" }];
        const columns = [
          { label: "结果", width: 180 },
          { label: "重铸概率", width: 140 },
          ...fields.map((field) => ({ label: field.label, width: 220 })),
          { label: "说明", width: 240 },
        ];
        const relation = relationTable(key, columns, parent);
        for (const outcome of outcomes) {
          const row = node("tr");
          const name = node("td");
          const chance = node("td");
          const notes = node("td");
          row.dataset.combatReforgeOutcome = outcome.id;
          name.dataset.columnFixed = "1";
          if (outcome.appearance) {
            const preview = node("img");
            preview.className = "combat-reforge-appearance";
            preview.dataset.combatReforgeAppearance = String(
              outcome.appearance.variantId,
            );
            preview.src = outcome.appearance.imageUrl;
            preview.alt = outcome.parameters.color || outcome.name;
            preview.width = preview.height = 64;
            name.append(preview);
            const caption = text("small", outcome.appearance.previewText, name);
            if (caption) {
              caption.className = "combat-reforge-appearance-note";
            }
          }
          text("p", outcome.name, name);
          text(
            "p",
            outcome.probability === null
              ? "待补充"
              : window.CombatColumns.format(outcome.probability, {
                  unit: "probability",
                }),
            chance,
          );
          row.append(name, chance);
          for (const field of fields) {
            const cell = node("td");
            if (field.id) {
              cell.dataset.combatReforgeParameter = field.id;
            }
            text(
              "p",
              field.id ? outcome.parameters[field.id] : outcome.resultText,
              cell,
            );
            row.append(cell);
          }
          if (!grouped) {
            text("p", outcome.conditionText, notes);
          }
          text("p", presentation.outcomeNotes[outcome.id], notes);
          const shown = [
            outcome.name,
            ...fields.map((field) =>
              field.id ? outcome.parameters[field.id] : outcome.resultText,
            ),
            ...presentation.sharedNotes,
            ...(grouped
              ? []
              : [outcome.conditionText, presentation.outcomeNotes[outcome.id]]),
          ];
          const context = SearchText.matchContext(
            [outcome.resultText, outcome.conditionText, outcome.noteText],
            query,
            shown,
          );
          if (context) {
            text("small", context, notes);
          }
          row.append(notes);
          relation.tbody.append(row);
        }
        relation.refresh();
        return relation;
      };
      if (!presentation.groups.length) {
        resultTable(presentation.outcomes, host, "trinket-reforge-outcomes");
        return;
      }
      const relation = relationTable(
        "trinket-reforge-groups",
        [
          { label: "累计收入", width: 180 },
          { label: "可生成等级", width: 360 },
          { label: "各等级概率", width: 160 },
        ],
        host,
      );
      for (const group of presentation.groups) {
        const row = node("tr");
        const income = node("td");
        const levels = node("td");
        const chance = node("td");
        const toggle = node("button");
        const details = node("details");
        const summary = node("summary");
        const holder = node("div");
        row.dataset.combatReforgeGroup = group.id;
        income.dataset.columnFixed = "1";
        text("p", group.conditionText, income);
        toggle.type = "button";
        toggle.className = "atlas-detail-link";
        toggle.dataset.combatReforgeGroupToggle = group.id;
        text("span", group.levelText + " · 查看各级结果", toggle);
        levels.append(toggle);
        text(
          "p",
          group.sameProbability && group.probability !== null
            ? "各 " +
                window.CombatColumns.format(group.probability, {
                  unit: "probability",
                })
            : "见各级结果",
          chance,
        );
        row.append(income, levels, chance);
        relation.tbody.append(row);
        details.className = "combat-reforge-group-details";
        details.dataset.combatReforgeGroupDetails = group.id;
        details.id = "combat-reforge-group-" + encodeURIComponent(group.id);
        details.open = false;
        details.hidden = true;
        toggle.setAttribute("aria-controls", details.id);
        toggle.setAttribute("aria-expanded", String(details.open));
        text("span", group.conditionText + " · " + group.levelText, summary);
        details.append(summary, holder);
        host.append(details);
        const results = resultTable(
          group.outcomes,
          holder,
          "trinket-reforge-outcomes:" + group.id,
          true,
        );
        const refresh = () => {
          if (!details.open && details.contains(document.activeElement)) {
            toggle.focus({ preventScroll: true });
          }
          details.hidden = !details.open;
          toggle.setAttribute("aria-expanded", String(details.open));
          if (details.open) {
            results.refresh();
          }
          return results;
        };
        const choose = () => {
          details.open = !details.open;
          refresh();
          if (details.open) {
            details.scrollIntoView?.({ block: "nearest" });
          }
        };
        toggle.addEventListener("click", choose);
        details.addEventListener("toggle", refresh);
        detailReleases.push(() => {
          toggle.removeEventListener("click", choose);
          details.removeEventListener("toggle", refresh);
        });
        refresh();
      }
      relation.refresh();
    }
    function acquisitionOperations(info, parent = body) {
      if (!info.operationSources.length) {
        return;
      }
      heading("制作与锻造来源", parent);
      for (const source of info.operationSources) {
        const group = node("div");
        group.className = "combat-detail-group";
        group.dataset.combatAcquisitionOperation = source.operationId;
        group.append(
          validLink("operation", source.operationId, source.operation.name),
        );
        for (const result of source.results) {
          paragraph(result.conditionText, group);
        }
        parent.append(group);
      }
    }
    function itemAcquisitionDetail(entity) {
      const host = node("section");
      host.dataset.combatItemAcquisition = entity.record.id;
      body.append(host);
      paragraph(entity.record.description, host);
      acquisitions(entity.acquisition, entity.record.id, host);
      acquisitionDrops(entity, host);
      acquisitionOperations(entity.acquisition, host);
      relationLinks("讨伐奖励来源", entity.acquisition.rewards, "slayer", {
        parent: host,
      });
    }
    function detail(entity, section = null, locationId = null, rewardId = "") {
      const { record, kind, data: visible } = entity;
      releaseDetailTables();
      dialog.classList.toggle(
        "combat-rewards-dialog",
        (kind === "monster" && section === "monster-drops") ||
          (kind === "location" && section !== null) ||
          (kind === "item" && entity.acquisition.drops.length > 0),
      );
      dialog.classList.toggle(
        "combat-spawn-rules-dialog",
        kind === "monster" && section === "monster-spawn-rules",
      );
      dialog.classList.toggle("combat-skills-dialog", kind === "skill");
      dialog.classList.toggle(
        "combat-reforge-dialog",
        kind === "item" && section === "item-reforge",
      );
      detailTitle(record.name);
      body.replaceChildren();
      back.hidden = history.length < 2;
      if (kind === "item" && section === "acquisition") {
        itemAcquisitionDetail(entity);
        sourceLine(entity);
        return;
      }
      if (kind === "item" && section === "item-reforge") {
        itemReforgeDetail(entity);
        sourceLine(entity);
        return;
      }
      if (kind === "monster" && section === "monster-spawn-rules") {
        monsterSpawnRuleDetail(entity, locationId, rewardId);
        sourceLine(entity);
        return;
      }
      if (kind === "monster" && ["monster-drops", null].includes(section)) {
        detailTitle(
          record.name + (section === "monster-drops" ? "掉落奖励详情" : ""),
        );
        monsterDetailContent(entity, section);
        sourceLine(entity);
        return;
      }
      if (
        kind === "location" &&
        ["location-monsters", "location-drops"].includes(section)
      ) {
        detailTitle(
          record.name +
            (section === "location-monsters" ? "怪物详情" : "掉落奖励详情"),
        );
        locationDetailContent(entity, section);
        sourceLine(entity);
        return;
      }
      if (kind === "skill" && section === "skill-levels") {
        detailTitle(record.name + "逐级解锁");
        skillProgression(entity);
        sourceLine(entity);
        return;
      }
      if (kind === "skill" && section === "skill-experience") {
        detailTitle(record.name + "经验获取");
        skillExperienceDetail(entity);
        sourceLine(entity);
        return;
      }
      const icon = kind === "item" ? record.icon : record.icon || null;
      if (icon) {
        const image = node("img");
        image.src = icon;
        image.alt = "";
        image.width = image.height = 48;
        image.className = "combat-detail-icon";
        body.append(image);
      }
      if (kind !== "skill") {
        paragraph(record.description);
      }
      paragraph(record.conditionText);
      if (kind !== "item" || !entity.equipment) {
        paragraph(M.variantText(record));
      }
      if (kind === "operation") {
        const workshop = M.workshopPresentation(visible, record.id, {
          search: history.at(-1)?.searchText || "",
        });
        if (workshop) {
          workshopOperation(
            workshop,
            body,
            detailReleases,
            history.at(-1)?.searchText || "",
          );
        } else {
          const selected = record.results.find(
            (result) => result.id === history.at(-1)?.resultId,
          );
          if (selected) {
            detailTitle(selected.name + "附魔详情");
          }
          infoPairs([
            [
              "适用对象",
              selected
                ? selected.targetText
                : M.operationRow(visible, record).targets,
            ],
            [
              record.primaryView === "enchant" ? "生成方式" : "阶段",
              record.stageText,
            ],
            ["保留与替换", record.retentionText],
            ["设施", M.operationRow(visible, record).facilities],
          ]);
          const links = node("div");
          links.className = "combat-detail-links";
          for (const id of record.targetIds) {
            links.append(validLink("item", id));
          }
          body.append(links);
          heading("投入材料");
          list(record.inputs.map(quantity));
          for (const inputGroup of record.inputGroups || []) {
            const group = node("div");
            group.className = "combat-detail-group";
            group.append(
              node(
                "h4",
                inputGroup.name +
                  (inputGroup.optional
                    ? "（可留空，任选一项）"
                    : "（任选一项）"),
              ),
            );
            paragraph(inputGroup.text, group);
            for (const choice of inputGroup.choices) {
              const candidate = node("div");
              candidate.className = "combat-detail-group";
              candidate.append(quantity(choice));
              paragraph(choice.text, candidate);
              effects(choice.effects, candidate);
              group.append(candidate);
            }
            body.append(group);
          }
          if (record.costs.length) {
            heading("费用");
            list(record.costs.map((cost) => cost.text));
          }
          heading("完整结果");
          for (const entry of record.results) {
            result(visible, entry);
          }
        }
      } else if (kind === "location") {
        const information = entity.information;
        const host = node("section");
        host.dataset.combatLocationInformation = record.id;
        body.append(host);
        infoPairs(
          [
            ["进入条件", information.entryText],
            ["区域", information.areaText],
            ["楼层", information.floorText],
          ],
          host,
        );
        if (
          information.spawnContextText &&
          information.spawnContextText !== information.description
        ) {
          heading("地点说明", host);
          paragraph(information.spawnContextText, host);
        }
        locationFullRelations(entity);
      } else if (kind === "skill") {
        infoPairs([
          ["解锁", record.unlockText],
          ["升级方式", record.levelingText],
        ]);
        if (entity.experience) {
          const links = node("div");
          const button = link(
            "skill",
            record.id,
            "查看经验获取明细",
            "skill-experience",
          );
          links.className = "combat-detail-links";
          button.dataset.combatSkillExperienceOpen = record.id;
          links.append(button);
          body.append(links);
        }
        if (record.effects?.length) {
          heading("技能效果");
          effects(record.effects);
        }
        skillProgression(entity);
        skillBranches(entity);
        if (record.description) {
          const extra = node("details");
          extra.className = "combat-skill-notes";
          extra.append(node("summary", "技能说明"));
          paragraph(record.description, extra);
          body.append(extra);
        }
      } else if (kind === "slayer") {
        infoPairs([
          ["所需击杀", record.count],
          ["领取条件", record.unlockText],
        ]);
        relationLinks(
          "讨伐对象",
          record.monsterIds
            .map((id) => visible.monsters.find((row) => row.id === id))
            .filter(Boolean),
          "monster",
        );
        heading("奖励");
        paragraph(record.rewardText);
        if (record.rewardItemId) {
          body.append(validLink("item", record.rewardItemId));
        }
      }
      sourceLine(entity);
    }
    const focusScopes = [
      "data-combat-acquisition-id",
      "data-combat-relation-row",
      "data-combat-relation-rule",
      "data-combat-reward-actor-summary",
      "data-combat-reward-variant",
      "data-combat-spawn-rule-scope",
      "data-combat-spawn-rule-group",
      "data-combat-spawn-rule-id",
    ];
    function captureDetailFocus(source) {
      if (!source?.dataset.combatEntityId) {
        return null;
      }
      return {
        kind: source.dataset.combatEntityKind,
        id: source.dataset.combatEntityId,
        section: source.dataset.combatDetailSubview || null,
        locationId: source.getAttribute("data-combat-detail-location-id"),
        rewardItemId: source.getAttribute("data-combat-detail-reward-id"),
        sourceKind: source.getAttribute("data-combat-source-kind"),
        monsterId: source.getAttribute("data-combat-detail-monster-id"),
        scopes: focusScopes.flatMap((attribute) => {
          const group = source.closest("[" + attribute + "]");
          return group ? [[attribute, group.getAttribute(attribute)]] : [];
        }),
      };
    }
    function restoreDetailFocus(focus) {
      if (!focus) {
        return;
      }
      const button = [...body.querySelectorAll("[data-combat-entity-id]")].find(
        (value) =>
          value.dataset.combatEntityKind === focus.kind &&
          value.dataset.combatEntityId === focus.id &&
          (value.dataset.combatDetailSubview || null) === focus.section &&
          value.getAttribute("data-combat-detail-location-id") ===
            focus.locationId &&
          value.getAttribute("data-combat-detail-reward-id") ===
            focus.rewardItemId &&
          value.getAttribute("data-combat-detail-monster-id") ===
            focus.monsterId &&
          value.getAttribute("data-combat-source-kind") === focus.sourceKind &&
          focus.scopes.every(
            ([attribute, id]) =>
              value.closest("[" + attribute + "]")?.getAttribute(attribute) ===
              id,
          ),
      );
      button?.focus({ preventScroll: true });
    }
    const disclosureScopes = [
      { rule: "data-combat-reward-cases", scope: "data-combat-relation-row" },
      {
        rule: "data-combat-reward-entity-list",
        scope: "data-combat-relation-row",
      },
      {
        rule: "data-combat-reward-variants",
        scope: "data-combat-relation-row",
      },
      {
        rule: "data-combat-spawn-rule-details",
        scope: "data-combat-spawn-rule-scope",
      },
    ];
    function detailDisclosureState() {
      return disclosureScopes.flatMap(({ rule, scope: defaultScope }) =>
        [...body.querySelectorAll("details[" + rule + "]")]
          .filter((value) => value.open)
          .map((value) => {
            const scope =
              rule === "data-combat-reward-entity-list"
                ? [
                    "data-combat-reward-variant",
                    "data-combat-relation-rule",
                    "data-combat-relation-row",
                  ].find((attribute) => value.closest("[" + attribute + "]")) ||
                  defaultScope
                : defaultScope;
            return {
              rule,
              ruleId: value.getAttribute(rule),
              scope,
              scopeId: value.closest("[" + scope + "]")?.getAttribute(scope),
            };
          }),
      );
    }
    function openDetailDisclosure(details) {
      details.open = true;
      rewardDisclosureContents.get(details)?.()?.refresh();
    }
    function restoreDetailDisclosures(values) {
      for (const value of values) {
        for (const details of body.querySelectorAll(
          "details[" + value.rule + "]",
        )) {
          if (
            details.getAttribute(value.rule) === value.ruleId &&
            details
              .closest("[" + value.scope + "]")
              ?.getAttribute(value.scope) === value.scopeId
          ) {
            openDetailDisclosure(details);
          }
        }
      }
    }
    function detailScrollState() {
      return [...body.querySelectorAll("[data-combat-relation-table]")].map(
        (table) => {
          const scroll = table.closest(".scroll");
          return {
            section: table.dataset.combatRelationTable,
            left: scroll.scrollLeft,
            top: scroll.scrollTop,
          };
        },
      );
    }
    function restoreDetailViewport(entry) {
      const apply = () => {
        if (
          !dialog.open ||
          !isActive() ||
          history[history.length - 1] !== entry
        ) {
          return;
        }
        for (const value of entry.innerScrolls) {
          const table = [
            ...body.querySelectorAll("[data-combat-relation-table]"),
          ].find(
            (table) => table.dataset.combatRelationTable === value.section,
          );
          const scroll = table?.closest(".scroll");
          if (scroll) {
            scroll.scrollLeft = value.left;
            scroll.scrollTop = value.top;
          }
        }
        restoreDetailFocus(entry.focus);
        window.GuideDialogChrome.scroller(dialog).scrollTop = entry.scroll;
      };
      apply();
      if (entry.innerScrolls.length) {
        let first = window.requestAnimationFrame(() => {
          first = null;
          second = window.requestAnimationFrame(() => {
            second = null;
            apply();
          });
        });
        let second = null;
        detailReleases.push(() => {
          if (first !== null) {
            window.cancelAnimationFrame(first);
          }
          if (second !== null) {
            window.cancelAnimationFrame(second);
          }
        });
      }
    }
    function resolveItemTrigger(reference, original) {
      if (original?.isConnected && !original.closest("[hidden]")) {
        return original;
      }
      const rowId = original?.closest("tr")?.dataset.recordId;
      const rows = [...document.querySelectorAll("tr[data-record-id]")];
      const row =
        rows.find((row) => row.dataset.recordId === rowId) ||
        rows.find(
          (row) =>
            row.dataset.entityId === reference.id ||
            row.dataset.reforgeItemId === reference.id,
        );
      return (
        row?.querySelector("td[data-column-id=name] [data-combat-open]") ||
        [...body.querySelectorAll("[data-combat-entity-kind=item]")].find(
          (button) => button.dataset.combatEntityId === reference.id,
        ) ||
        $("combat-search")
      );
    }
    function openItem(reference, trigger) {
      const entry = history.at(-1);
      const contextKey = JSON.stringify(getSnapshot().context);
      const snapshot =
        dialog.open && entry
          ? {
              scroll: window.GuideDialogChrome.scroller(dialog).scrollTop,
              focus: captureDetailFocus(trigger),
              expandedRules: detailDisclosureState(),
              innerScrolls: detailScrollState(),
              commonRewardsOpen: !!body.querySelector(
                "[data-combat-common-rewards]",
              )?.open,
            }
          : null;
      if (snapshot) {
        Object.assign(entry, snapshot);
        suspendedDetail = { entry, contextKey };
        dialog.close();
      }
      const resume = () => {
        const suspended = suspendedDetail;
        suspendedDetail = null;
        if (
          disposed ||
          !isActive() ||
          JSON.stringify(getSnapshot().context) !== contextKey
        ) {
          return;
        }
        if (suspended && history.at(-1) === entry) {
          const entity = application.entity(entry.kind, entry.id);
          if (entity.status === "found") {
            detail(entity, entry.section, entry.locationId, entry.rewardItemId);
            dialog.showModal();
            if (entry.commonRewardsOpen) {
              const common = body.querySelector("[data-combat-common-rewards]");
              if (common) {
                openDetailDisclosure(common);
              }
            }
            restoreDetailDisclosures(entry.expandedRules);
            restoreDetailViewport(entry);
          }
        }
        resolveItemTrigger(reference, trigger)?.focus({ preventScroll: true });
      };
      const initiated = window.GuideItemDetails.open(reference, {
        trigger,
        onReturn: resume,
        resolveTrigger: resolveItemTrigger,
      });
      if (!initiated) {
        resume();
      }
      return initiated;
    }
    function open(
      kind,
      id,
      source = null,
      {
        replace = false,
        section = null,
        resultId = null,
        locationId = null,
        rewardItemId = "",
        monsterId = "",
        sourceKind = "range",
        searchText = undefined,
      } = {},
    ) {
      if (!isActive()) {
        return false;
      }
      if (kind === "item" && section === null) {
        return openItem({ id }, source || document.activeElement);
      }
      const entity = application.entity(kind, id);
      if (entity.status !== "found") {
        closeDetails();
        message(
          entity.status === "excluded"
            ? "当前显示内容不包含此资料。"
            : "未找到此资料。",
        );
        return false;
      }
      if (!dialog.open) {
        opener = source || document.activeElement;
        history = [];
      }
      if (history.length) {
        history[history.length - 1].scroll =
          window.GuideDialogChrome.scroller(dialog).scrollTop;
        history[history.length - 1].focus = captureDetailFocus(source);
        history[history.length - 1].expandedRules = detailDisclosureState();
        history[history.length - 1].innerScrolls = detailScrollState();
        history[history.length - 1].commonRewardsOpen = !!body.querySelector(
          "[data-combat-common-rewards]",
        )?.open;
      }
      const entry = {
        kind,
        id,
        section,
        resultId,
        locationId,
        rewardItemId,
        monsterId,
        sourceKind,
        searchText:
          searchText === undefined
            ? history.at(-1)?.searchText || ""
            : searchText,
        itemSourcePage: 1,
        rewardSectionOpen: false,
        scroll: 0,
        focus: null,
        expandedRules: [],
        innerScrolls: [],
        commonRewardsOpen: false,
      };
      if (replace && history.length) {
        history[history.length - 1] = entry;
      } else {
        history.push(entry);
      }
      detail(entity, section, locationId, rewardItemId);
      if (!dialog.open) {
        dialog.showModal();
      }
      window.GuideDialogChrome.scroller(dialog).scrollTop = 0;
      if (resultId) {
        const target = [
          ...body.querySelectorAll("[data-combat-operation-result]"),
        ].find((node) => node.dataset.combatOperationResult === resultId);
        target?.scrollIntoView?.({ block: "start" });
      }
      if (section === "acquisition") {
        body
          .querySelector('[data-combat-detail-section="acquisition"]')
          ?.scrollIntoView?.({ block: "start" });
      }
      message("");
      return true;
    }
    function closeDetails() {
      suspendedDetail = null;
      const hadDetail = dialog.open || opener;
      releaseDetailTables();
      if (dialog.open) {
        dialog.close();
      }
      history = [];
      const focus =
        opener?.isConnected && !opener.closest("[hidden]")
          ? opener
          : !categoryNav.hidden
            ? selectedCategory()
            : $("combat-search");
      if (
        hadDetail &&
        isActive() &&
        focus?.isConnected &&
        !focus.closest("[hidden]")
      ) {
        focus.focus({ preventScroll: true });
      }
      opener = null;
    }
    bind(body, "click", (event) => {
      const navigation = event.target.closest("[data-combat-forging-category]");
      if (navigation) {
        const next = {
          role: "forging",
          category: navigation.dataset.combatForgingCategory,
        };
        closeDetails();
        commit({ role: next.role, categories: { [next.role]: next.category } });
        navigate(next);
        return;
      }
      const button = event.target.closest("[data-combat-entity-id]");
      if (button) {
        open(
          button.dataset.combatEntityKind,
          button.dataset.combatEntityId,
          button,
          {
            section: button.dataset.combatDetailSubview || null,
            locationId:
              button.getAttribute("data-combat-detail-location-id") || null,
            rewardItemId:
              button.getAttribute("data-combat-detail-reward-id") || "",
            monsterId:
              button.getAttribute("data-combat-detail-monster-id") || "",
            sourceKind:
              button.getAttribute("data-combat-source-kind") || "range",
          },
        );
      }
    });
    bind($("combat-detail-close"), "click", closeDetails);
    bind(back, "click", () => {
      if (history.length < 2) {
        return;
      }
      history.pop();
      const entry = history[history.length - 1];
      const entity = application.entity(entry.kind, entry.id);
      if (entity.status === "found") {
        detail(entity, entry.section, entry.locationId, entry.rewardItemId);
        if (entry.commonRewardsOpen) {
          const common = body.querySelector("[data-combat-common-rewards]");
          if (common) {
            openDetailDisclosure(common);
          }
        }
        restoreDetailDisclosures(entry.expandedRules);
        restoreDetailViewport(entry);
      }
    });
    const closed = () => {
      if (!dialog.open && !suspendedDetail) {
        releaseDetailTables();
        history = [];
        if (isActive() && opener?.isConnected && !opener.closest("[hidden]")) {
          opener.focus({ preventScroll: true });
        }
        opener = null;
      }
    };
    dialog.addEventListener("close", closed);
    release.push(() => dialog.removeEventListener("close", closed));
    function render(preferences, conditions, context) {
      if (disposed || !isActive()) {
        return;
      }
      lastConditions = conditions;
      lastContext = context;
      const next = {
        role: context.view || "equipment",
        category: context.category || null,
      };
      const changed = JSON.stringify(route) !== JSON.stringify(next);
      if (changed || lastRevision < 0) {
        if (changed) {
          window.GuideItemDetails?.deactivate();
          application.endComparisons();
          comparisonNotice = "";
          rewardItemId = "";
          monsterId = "";
          mainRewardSearch.close();
          mainMonsterSearch.close();
        }
        closeDetails();
        detailRouteKey = null;
        for (const entry of tables.values()) {
          entry.controller.close();
        }
        route = next;
        updateCategory();
      }
      currentTable = D.tableId(route.role, route.category);
      const info = route.role === "info";
      const forging = route.role === "forging";
      $("combat-scope-note").textContent =
        forging && route.category === "reforge"
          ? M.reforgeCommonText(data)
          : route.role === "locations" ||
              (route.role === "monsters" && route.category === "catalogue")
            ? "每行是一种怪物在一个地点的记录，奖励仅对应本行组合；地点名称查看地点资料，奖励与刷新规则分别查看。"
            : "展示基础图鉴和完整条件规则。人物职业不覆盖基础数值；未解锁的资料仍可查询。";
      $("guide-data-info").hidden = !info;
      $("combat-control-groups").hidden = info;
      $("combat-scope-note").hidden =
        info || (forging && route.category !== "reforge");
      $("combat-tables").hidden = info;
      renderComparison();
      controlGroups.refresh();
      syncControls();
      clearForgingOverview();
      clearWorkshop();
      for (const entry of tables.values()) {
        entry.section.hidden = true;
      }
      if (!info) {
        const result = application.query({
          ...route,
          preferences,
          rewardItemId,
          monsterId,
        });
        if (forging) {
          renderForgingOverview(result);
        }
        if (forging && route.category === "workshop") {
          renderWorkshop(result);
        } else {
          const entry = ensureTable(result);
          entry.section.hidden = false;
          entry.empty.textContent =
            result.emptyReason === "not-included"
              ? "当前内容中未纳入此类资料。"
              : "没有符合条件的资料，请调整筛选或搜索。";
          entry.controller.render(result.rows);
        }
      } else {
        window.openGuideHelp?.(context.topic);
      }
      document.querySelector("main").classList.add("app-ready");
      if (context.entity) {
        const key = JSON.stringify(context.entity);
        if (key !== detailRouteKey) {
          const entity = application.publicEntity(context.entity);
          detailRouteKey = key;
          if (entity.status === "found") {
            open(entity.kind, entity.id);
          } else {
            closeDetails();
            message(
              entity.status === "excluded"
                ? "当前显示内容不包含此资料。"
                : "未找到此资料。",
            );
          }
        }
      } else {
        detailRouteKey = null;
      }
      lastRevision = getSnapshot().revision;
      window.reportVisibility?.refresh();
    }
    return Object.freeze({
      render,
      openEntity: (entity) => {
        const result = application.publicEntity(entity);
        return result.status === "found" ? open(result.kind, result.id) : false;
      },
      message,
      deactivate() {
        window.GuideItemDetails?.deactivate();
        clearForgingOverview();
        clearWorkshop();
        application.endComparisons();
        comparisonNotice = "";
        renderComparison(false);
        rewardItemId = "";
        monsterId = "";
        mainMonsterSearch.update(choices.monsters, "");
        mainMonsterSearch.close();
        mainRewardSearch.update(choices.rewards, "");
        mainRewardSearch.close();
        sourcePicker.close();
        for (const entry of tables.values()) {
          entry.controller.close();
        }
        closeDetails();
      },
      dispose() {
        if (disposed) {
          return;
        }
        window.GuideItemDetails?.dispose();
        clearForgingOverview();
        clearWorkshop();
        comparisonPanel.dispose();
        mainRewardSearch.dispose();
        mainMonsterSearch.dispose();
        sourcePicker.dispose();
        controlGroups.dispose();
        for (const entry of tables.values()) {
          entry.controller.dispose();
        }
        tables.clear();
        optionKeys.clear();
        while (release.length) {
          release.pop()();
        }
        closeDetails();
        disposed = true;
      },
    });
  }
  window.CombatView = Object.freeze({ create });
})();
