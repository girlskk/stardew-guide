/* PC cooking controls and results. */
(() => {
  "use strict";
  const node = (tag, text) => {
    const result = document.createElement(tag);
    if (text !== undefined) {
      result.textContent = text;
    }
    return result;
  };
  function create({
    data,
    application: Application,
    queries,
    state: State,
    getSnapshot,
    commit,
    bind,
    isActive,
  }) {
    const $ = (id) => document.getElementById(id);
    const N = window.GuideCookingColumns.number;
    const T = window.GuideCookingColumns.duration;
    const rawItems = new Map(data.items.map((item) => [item.id, item]));
    const rawIngredients = new Map(
      data.ingredientItems.map((item) => [item.id, item]),
    );
    const tables = new Map();
    const pickers = [];
    const searchChoices = [];
    const clickActions = new WeakMap();
    const changeActions = new WeakMap();
    let projection = null;
    let preferences = State.defaults(data);
    let detailSelection = null;
    let activeView = null;
    let disposed = false;
    let pickerOptionsKey = null;
    let candidateRows = [];
    let candidateResult = null;
    let pairingKey = null;
    let targetDraft = null;
    let findRequested = false;
    let ingredientSelection = null;
    let exclusionSelection = null;
    let exclusionChipsKey = null;
    let comparisonNotice = "";
    const advancedTargetIds = new Set([
      "Immunity",
      "AttackMultiplier",
      "WeaponSpeedMultiplier",
      "CriticalChanceMultiplier",
      "CriticalPowerMultiplier",
      "KnockbackMultiplier",
      "regenHealth",
      "regenEnergy",
    ]);
    const detailHistory = [];
    const presetButtons = new Map();
    let detailOrigin = null;
    let suspendedDetail = null;
    const current = () => getSnapshot().preferences || preferences;
    function button(label, action, className = "") {
      const result = node("button", label);
      result.type = "button";
      result.className = className;
      clickActions.set(result, action);
      return result;
    }
    bind(document, "click", (event) => {
      const target = event.target.closest("button");
      if (target) {
        clickActions.get(target)?.(event);
      }
    });
    bind(document, "change", (event) =>
      changeActions.get(event.target)?.(event),
    );
    const noTargets = "请选择目标属性与权重，点击应用后计算全部匹配搭配。";
    function clearCandidates(message = noTargets) {
      candidateRows = [];
      candidateResult = null;
      queries.cancel("combinations");
      if (activeView === "pairing") {
        $("cooking-candidates-status").textContent = message;
        $("cooking-pairingCandidates-empty").hidden = true;
      }
    }
    function queryStatus(status) {
      if (disposed || !isActive()) {
        return;
      }
      const output = $("cooking-candidates-status");
      output.dataset.queryStatus = status;
      if (status === "running") {
        output.textContent = "正在查找全部匹配搭配…";
      }
    }
    function labelledValue(parent, label, value) {
      const span = node("span");
      span.append(node("strong", label + "："), document.createTextNode(value));
      parent.append(span);
      return span;
    }
    function lookupName(id) {
      return rawItems.get(id)?.name || rawIngredients.get(id)?.name || id;
    }
    function variantName(item, variant) {
      return (
        (variant.name || item.name) +
        (variant.qualityId === "0"
          ? ""
          : "（" + data.labels.qualities[variant.qualityId] + "）")
      );
    }
    function fillSelect(
      select,
      items,
      selected,
      {
        empty = "全部",
        label = (item) => item.label || item.name,
        hiddenName = lookupName,
      } = {},
    ) {
      const entries = [
        ...(empty === null ? [] : [{ id: "", label: empty }]),
        ...items.map((item) => ({ id: item.id, label: label(item) })),
      ];
      if (selected && !entries.some((item) => item.id === selected)) {
        entries.push({
          id: selected,
          label: hiddenName(selected) + "（当前内容未显示）",
          disabled: true,
        });
      }
      const key = JSON.stringify(entries);
      if (select.dataset.optionsKey !== key) {
        select.replaceChildren(
          ...entries.map((item) => {
            const option = node("option", item.label);
            option.value = item.id;
            option.disabled = !!item.disabled;
            return option;
          }),
        );
        select.dataset.optionsKey = key;
      }
      select.value = selected;
    }
    const appendChoiceLabel = window.GuideSearchChoice.appendLabel;
    function searchChoice({
      hostId,
      inputId,
      popupId,
      listId,
      statusId,
      emptyId,
      onChoose,
    }) {
      const api = window.GuideSearchChoice.create({
        host: $(hostId),
        input: $(inputId),
        popup: $(popupId),
        list: $(listId),
        status: $(statusId),
        empty: $(emptyId),
        isActive,
        onChoose,
        renderLabel: appendChoiceLabel,
        optionAttribute: "data-cooking-choice-id",
        onOpen(choice) {
          for (const current of searchChoices) {
            if (current !== choice) {
              current.close();
            }
          }
          closeTargetConfiguration({ restoreFocus: false });
          for (const picker of pickers) {
            picker.close();
          }
        },
      });
      searchChoices.push(api);
      return api;
    }
    const ingredientSearch = searchChoice({
      hostId: "cooking-ingredient-filter",
      inputId: "cooking-ingredient-item",
      popupId: "cooking-ingredient-popup",
      listId: "cooking-ingredient-options",
      statusId: "cooking-ingredient-choice-status",
      emptyId: "cooking-ingredient-choice-empty",
      onChoose: (id) => commit({ recipe: { ingredientId: id } }),
    });
    const exclusionSearch = searchChoice({
      hostId: "cooking-pair-exclude-choice",
      inputId: "cooking-pair-exclude-item",
      popupId: "cooking-pair-exclude-popup",
      listId: "cooking-pair-exclude-options",
      statusId: "cooking-pair-exclude-choice-status",
      emptyId: "cooking-pair-exclude-choice-empty",
      onChoose: (id) =>
        changeAvailability({
          excludedItemIds: [
            ...new Set([...current().pairing.excludedItemIds, id]),
          ],
        }),
    });
    function picker(hostId, items, label, read, write) {
      const host = $(hostId);
      const element = window.GuideDevicePicker.create({
        items: items.map((item) => ({
          id: item.id,
          label: item.label || item.name,
        })),
        label,
        presentation: "filter",
        className: "cooking-picker",
      });
      host.replaceChildren(element);
      const ids = items.map((item) => item.id);
      const view = window.GuideDevicePicker.mount(element, {
        label,
        emptyLabel: "未选择",
        selectedUnit: "项",
        onChange(id, checked) {
          if (!isActive()) {
            return;
          }
          const selected = new Set(read());
          if (checked) {
            selected.add(id);
          } else {
            selected.delete(id);
          }
          write([...selected]);
        },
        onAction(action) {
          if (!isActive()) {
            return;
          }
          const selected = new Set(read());
          for (const id of ids) {
            if (action === "all") {
              selected.add(id);
            } else {
              selected.delete(id);
            }
          }
          write([...selected]);
        },
      });
      const result = {
        update: () => view.update(read()),
        close: () => view.close(),
        dispose: () => view.dispose(),
      };
      pickers.push(result);
    }
    function initializePickers() {
      const key = JSON.stringify(projection.catalogue.sources);
      if (pickerOptionsKey === key) {
        return;
      }
      pickerOptionsKey = key;
      for (const control of pickers) {
        control.dispose();
      }
      pickers.length = 0;
      picker(
        "cooking-source-picker",
        projection.catalogue.sources,
        "来源",
        () => current().filters.sources,
        (value) => commit({ filters: { sources: value } }),
      );
      picker(
        "cooking-kind-picker",
        data.kinds,
        "类型",
        () => current().filters.kinds,
        (value) => commit({ filters: { kinds: value } }),
      );
      picker(
        "cooking-attribute-picker",
        State.targetAttributes(data),
        "属性条件",
        () => current().filters.attributeIds,
        (value) => commit({ filters: { attributeIds: value } }),
      );
    }
    function ensureTable(id) {
      if (tables.has(id)) {
        return tables.get(id);
      }
      const element = $("cooking-" + id + "-table");
      const table = window.GuideCookingColumns.create({
        table: element,
        definitions: State.columnDefinitions(data, id),
        getPreferences: () => ({
          sort: current().sorts[id],
          order: current().columns[id],
          visible: current().visibleColumns[id],
          search: getSnapshot().preferences?.filters.search || "",
        }),
        getQueryKey: () => {
          const selection =
            id === "catalogue"
              ? Application.comparison(current(), getSnapshot().conditions)
              : null;
          return JSON.stringify([
            id,
            selection?.active ? selection.selectedIds : current().filters,
            id === "pairingCandidates" ? current().pairing : current().recipe,
            getSnapshot().conditions,
          ]);
        },
        onSort: (sort) => commit({ sorts: { [id]: sort } }),
        onSettings: (change) =>
          commit({
            ...(Object.hasOwn(change, "order")
              ? { columns: { [id]: change.order } }
              : {}),
            ...(Object.hasOwn(change, "visible")
              ? { visibleColumns: { [id]: change.visible } }
              : {}),
          }),
        onOpen: (record, trigger) =>
          id === "pairingCandidates"
            ? openCombination(record)
            : openItem(record.item.id, record.variant?.id, { trigger }),
        comparison: () =>
          id === "catalogue"
            ? Application.comparison(current(), getSnapshot().conditions)
            : null,
        onCompare: toggleComparison,
        isActive,
        empty: $("cooking-" + id + "-empty"),
      });
      tables.set(id, table);
      return table;
    }
    function syncExclusions() {
      const host = $("cooking-pair-exclusions");
      const p = current().pairing;
      const key = JSON.stringify([p.excludedItemIds, p.excludedVariantIds]);
      if (exclusionChipsKey === key) {
        return;
      }
      exclusionChipsKey = key;
      host.replaceChildren();
      for (const id of p.excludedItemIds) {
        const chip = node("span");
        chip.dataset.excludedItemId = id;
        chip.append(
          node("span", lookupName(id) + "（全部品质）"),
          button("恢复", () =>
            changeAvailability({
              excludedItemIds: current().pairing.excludedItemIds.filter(
                (value) => value !== id,
              ),
            }),
          ),
        );
        host.append(chip);
      }
      for (const id of p.excludedVariantIds) {
        const item = data.items.find((item) =>
          item.variants.some((variant) => variant.id === id),
        );
        const variant = item?.variants.find((variant) => variant.id === id);
        if (!variant) {
          continue;
        }
        const chip = node("span");
        chip.dataset.excludedVariantId = id;
        chip.append(
          node("span", variantName(item, variant)),
          button("恢复", () =>
            changeAvailability({
              excludedVariantIds: current().pairing.excludedVariantIds.filter(
                (value) => value !== id,
              ),
            }),
          ),
        );
        host.append(chip);
      }
      if (host.childNodes.length) {
        host.append(
          button("恢复全部", () =>
            changeAvailability({ excludedItemIds: [], excludedVariantIds: [] }),
          ),
        );
      }
    }
    function syncControls() {
      const p = current();
      initializePickers();
      for (const control of pickers) {
        control.update();
      }
      $("cooking-buff-mode").value = p.filters.buffMode;
      if (document.activeElement !== $("cooking-search")) {
        $("cooking-search").value = p.filters.search;
      }
      const ingredients = projection.catalogue.ingredientItems;
      const ingredientId = p.recipe.ingredientId;
      ingredientSearch.update(ingredients, ingredientId);
      if (
        !ingredientSelection ||
        ingredientSelection.records !== ingredients ||
        ingredientSelection.id !== ingredientId
      ) {
        ingredientSelection = { records: ingredients, id: ingredientId };
        const selectedIngredient = $("cooking-ingredient-selected");
        selectedIngredient.replaceChildren();
        $("cooking-ingredient-selection").hidden = !ingredientId;
        if (ingredientId) {
          selectedIngredient.dataset.cookingSelectedIngredientId = ingredientId;
          selectedIngredient.append(node("span", "当前原料："));
          const entry = ingredients.find((entry) => entry.id === ingredientId);
          if (entry) {
            appendChoiceLabel(selectedIngredient, entry);
          } else {
            selectedIngredient.append(
              node("strong", lookupName(ingredientId) + "（当前内容未显示）"),
            );
          }
        } else {
          delete selectedIngredient.dataset.cookingSelectedIngredientId;
        }
      }
      const hasIngredient = !!p.recipe.ingredientId;
      $("cooking-ingredient-prompt").hidden = hasIngredient;
      $("cooking-ingredient-results").hidden = !hasIngredient;
      $("cooking-ingredient-query").dataset.complete = String(hasIngredient);
      const targets = State.targetAttributes(data).filter((attribute) =>
        p.pairing.attributeIds.includes(attribute.id),
      );
      $("cooking-pair-target-summary").textContent = targets.length
        ? "当前目标：" +
          targets
            .map(
              (attribute) =>
                attribute.label +
                " × " +
                N(p.pairing.attributeWeights[attribute.id]),
            )
            .join("、")
        : "尚未选择目标属性。";
      $("cooking-pair-target-summary").hidden = !targets.length;
      $("cooking-pair-target-value").textContent = targets.length
        ? "已选 " + targets.length + " 项"
        : "请选择目标属性";
      $("cooking-pair-required-prompt").hidden = targets.length > 0;
      $("cooking-pair-target-panel").dataset.complete = String(
        targets.length > 0,
      );
      $("cooking-pairing-results").hidden = !targets.length;
      $("cooking-pair-min-duration").value = String(
        p.pairing.minimumDurationHours,
      );
      for (const preset of State.pairingPresets) {
        const weights = preset.attributeWeights;
        const selected =
          p.pairing.attributeIds.length === Object.keys(weights).length &&
          p.pairing.attributeIds.every(
            (id) =>
              Object.hasOwn(weights, id) &&
              p.pairing.attributeWeights[id] === weights[id],
          );
        presetButtons
          .get(preset.id)
          .setAttribute("aria-pressed", String(selected));
      }
      const exclusions = projection.catalogue.exclusionItems;
      const excludedKey = JSON.stringify(p.pairing.excludedItemIds);
      if (
        !exclusionSelection ||
        exclusionSelection.records !== exclusions ||
        exclusionSelection.key !== excludedKey
      ) {
        const excluded = new Set(p.pairing.excludedItemIds);
        exclusionSelection = {
          records: exclusions,
          key: excludedKey,
          choices: exclusions.filter((entry) => !excluded.has(entry.id)),
        };
      }
      exclusionSearch.update(exclusionSelection.choices);
      syncExclusions();
    }
    function closeTargetConfiguration({ restoreFocus = true } = {}) {
      const picker = $("cooking-pair-config-picker");
      const wasOpen = picker.open || targetDraft !== null;
      targetDraft = null;
      $("cooking-pair-config-options").replaceChildren();
      $("cooking-pair-config-advanced").replaceChildren();
      $("cooking-pair-config-advanced").hidden = true;
      $("cooking-pair-configure").setAttribute("aria-expanded", "false");
      picker.open = false;
      if (wasOpen && restoreFocus && isActive()) {
        $("cooking-pair-configure").focus({ preventScroll: true });
      }
    }
    function syncTargetOption(id) {
      if (!targetDraft) {
        return;
      }
      const controls = targetDraft.controls.get(id);
      const selected = targetDraft.attributeIds.has(id);
      const weight = targetDraft.weights.get(id);
      controls.check.checked = selected;
      controls.value.value = String(weight);
      controls.value.setAttribute("aria-disabled", String(!selected));
      controls.decrease.disabled = !selected || weight === 1;
      controls.increase.disabled =
        !selected || weight === Number.MAX_SAFE_INTEGER;
    }
    function syncAdvancedTargets() {
      if (!targetDraft) {
        return;
      }
      const advanced = $("cooking-pair-config-advanced");
      const count = [...targetDraft.attributeIds].filter((id) =>
        advancedTargetIds.has(id),
      ).length;
      const more = $("cooking-pair-config-more");
      more.textContent =
        (advanced.hidden ? "查看更多" : "收起") +
        (count ? "（已选 " + count + " 项）" : "");
      more.setAttribute("aria-expanded", String(!advanced.hidden));
    }
    function stepWeight(id, delta) {
      if (!targetDraft?.attributeIds.has(id)) {
        return;
      }
      const previous = targetDraft.weights.get(id);
      const next = previous + delta;
      if (Number.isSafeInteger(next) && next >= 1) {
        targetDraft.weights.set(id, next);
        syncTargetOption(id);
      }
    }
    function openTargetConfiguration() {
      closeDetail();
      closeTargetConfiguration({ restoreFocus: false });
      for (const choice of searchChoices) {
        choice.close();
      }
      for (const picker of pickers) {
        picker.close();
      }
      const p = current().pairing;
      targetDraft = {
        attributeIds: new Set(p.attributeIds),
        weights: new Map(),
        controls: new Map(),
        resetTargets: false,
      };
      for (const attribute of State.targetAttributes(data)) {
        const row = node("div");
        const label = node("label");
        const check = node("input");
        const weightGroup = node("div");
        const value = node("output");
        const decrease = button("−", () => stepWeight(attribute.id, -1));
        const increase = button("+", () => stepWeight(attribute.id, 1));
        row.className = "cooking-target-option";
        row.dataset.cookingTargetRow = attribute.id;
        label.className = "cooking-target-choice";
        check.type = "checkbox";
        check.dataset.cookingTargetId = attribute.id;
        label.append(check, node("span", attribute.label));
        value.dataset.cookingWeightId = attribute.id;
        value.setAttribute("aria-label", attribute.label + "权重");
        decrease.dataset.cookingWeightDecrease =
          increase.dataset.cookingWeightIncrease = attribute.id;
        decrease.setAttribute("aria-label", "减少" + attribute.label + "权重");
        increase.setAttribute("aria-label", "增加" + attribute.label + "权重");
        weightGroup.className = "cooking-target-weight";
        weightGroup.append(decrease, value, increase);
        row.append(label, weightGroup);
        $(
          advancedTargetIds.has(attribute.id)
            ? "cooking-pair-config-advanced"
            : "cooking-pair-config-options",
        ).append(row);
        targetDraft.weights.set(
          attribute.id,
          p.attributeWeights[attribute.id] || 1,
        );
        targetDraft.controls.set(attribute.id, {
          check,
          value,
          decrease,
          increase,
        });
        syncTargetOption(attribute.id);
        changeActions.set(check, () => {
          if (!targetDraft) {
            return;
          }
          if (check.checked) {
            targetDraft.attributeIds.add(attribute.id);
          } else {
            targetDraft.attributeIds.delete(attribute.id);
          }
          syncTargetOption(attribute.id);
          syncAdvancedTargets();
        });
      }
      syncAdvancedTargets();
      $("cooking-pair-configure").setAttribute("aria-expanded", "true");
      $("cooking-pair-config-picker").open = true;
      $("cooking-pair-config-panel").querySelector(
        ".cooking-target-list",
      ).scrollTop = 0;
    }
    function resetTargetConfiguration() {
      if (!targetDraft) {
        return;
      }
      const defaults = State.defaults(data).pairing;
      targetDraft.attributeIds = new Set(defaults.attributeIds);
      targetDraft.resetTargets = true;
      for (const attribute of State.targetAttributes(data)) {
        targetDraft.weights.set(
          attribute.id,
          defaults.attributeWeights[attribute.id] || 1,
        );
        syncTargetOption(attribute.id);
      }
      $("cooking-pair-config-advanced").hidden = true;
      syncAdvancedTargets();
      $("cooking-pair-config-panel").querySelector(
        ".cooking-target-list",
      ).scrollTop = 0;
    }
    function applyTargetConfiguration() {
      if (!targetDraft) {
        return;
      }
      const attributeIds = [];
      const attributeWeights = {};
      const resetTargets = targetDraft.resetTargets;
      for (const attribute of State.targetAttributes(data)) {
        if (!targetDraft.attributeIds.has(attribute.id)) {
          continue;
        }
        attributeIds.push(attribute.id);
        attributeWeights[attribute.id] = targetDraft.weights.get(attribute.id);
      }
      const pairing = { attributeIds, attributeWeights };
      closeTargetConfiguration();
      findRequested = attributeIds.length > 0;
      commit({
        pairing,
        ...(!resetTargets
          ? { sorts: { pairingCandidates: ["weightedScore", -1] } }
          : {}),
      });
    }
    function show(view, topic) {
      if (activeView !== view) {
        deactivate();
        for (const section of document.querySelectorAll("main > section")) {
          section.hidden =
            section.id !==
            (view === "info" ? "guide-data-info" : "cooking-" + view);
        }
        $("cooking-toolbar").hidden = view === "info";
        $("cooking-search-bar").hidden = ["info", "pairing"].includes(view);
        $("cooking-ingredient-query").hidden = view !== "ingredients";
        $("cooking-pair-target-panel").hidden = view !== "pairing";
        $("cooking-pair-exclude-panel").hidden = view !== "pairing";
        for (const control of document.querySelectorAll(
          "[data-cooking-item-filter]",
        )) {
          control.hidden = view === "pairing";
        }
        activeView = view;
        window.scrollTo(0, 0);
      }
      controlGroups.refresh();
      document.querySelector("main").classList.add("app-ready");
      if (view === "info" && topic) {
        window.openGuideHelp?.(topic);
      }
    }
    function recovery(value, full = false) {
      return full ? "恢复至上限" : value == null ? "待补充" : N(value);
    }
    function effectTime(value) {
      return value.kind === "timed"
        ? T(value.milliseconds)
        : value.kind === "day"
          ? "当天"
          : value.kind === "unknown"
            ? "待补充"
            : "—";
    }
    function ordinaryTime(result) {
      if (result.ordinaryDuration != null) {
        return T(result.ordinaryDuration);
      }
      if (!result.ordinaryDurations.length) {
        return "—";
      }
      return result.ordinaryDurations
        .map(
          (group) =>
            (group.sourceName || group.buffId) +
            " " +
            effectTime(group.duration),
        )
        .join("；");
    }
    function appendAttributes(parent, attributes) {
      for (const attribute of State.orderedAttributes(data)) {
        const value = attributes[attribute.id];
        if (value !== undefined && value !== 0) {
          const span = labelledValue(
            parent,
            attribute.label,
            (value > 0 ? "+" : "") + N(value),
          );
          span.dataset.cookingAttribute = attribute.id;
          span.dataset.sortValue = String(value);
        }
      }
    }
    function actionLabel(action) {
      return action.label || action.kind;
    }
    function regenerationLabel(resource) {
      return data.labels[resource === "health" ? "healthRegen" : "energyRegen"];
    }
    function renderPairing() {
      if (!current().pairing.attributeIds.length) {
        tables.get("pairingCandidates")?.render([]);
        return;
      }
      ensureTable("pairingCandidates").render(
        Application.sort(
          "pairingCandidates",
          candidateRows,
          current(),
          getSnapshot().conditions,
        ),
      );
      if (!candidateResult) {
        $("cooking-pairingCandidates-empty").hidden = true;
      }
    }
    function find() {
      const p = current().pairing;
      if (!p.attributeIds.length) {
        clearCandidates();
        return;
      }
      clearCandidates("正在查找全部匹配搭配…");
      const snapshot = getSnapshot();
      queries.run(
        "combinations",
        () =>
          Application.combinations(snapshot.preferences, snapshot.conditions),
        {
          status: queryStatus,
          result(result) {
            candidateResult = result;
            candidateRows = result.rows;
            $("cooking-candidates-status").textContent = result.rows.length
              ? "共 " +
                N(result.rows.length) +
                " 个匹配组合，均满足所选目标与持续时间条件；默认按加权得分从高到低排列，所有结果可分页查看。点击组合可查看来源或暂时排除拿不到的料理。"
              : "当前条件下没有匹配组合，请调整目标、持续时间或筛选。";
            renderPairing();
          },
          error(error) {
            $("cooking-candidates-status").textContent =
              "组合暂不能计算：" + error.message;
          },
        },
      );
    }
    function changeAvailability(change) {
      commit({ pairing: change });
    }
    function openCombination(record, options = {}) {
      const restore = beginDetail(
        { kind: "combination", id: record.id },
        options,
      );
      dialog(
        "搭配详情",
        (body) => {
          const summary = node("div");
          summary.className = "cooking-effect-summary";
          appendAttributes(summary, record.attributes);
          if (record.regen.healthPerSecond) {
            labelledValue(
              summary,
              regenerationLabel("health"),
              N(record.regen.healthPerSecond),
            );
          }
          if (record.regen.energyPerSecond) {
            labelledValue(
              summary,
              regenerationLabel("energy"),
              N(record.regen.energyPerSecond),
            );
          }
          labelledValue(summary, "加权得分", N(record.weightedScore));
          body.append(summary);
          paragraph(
            body,
            "按以下顺序使用，可得到上方合计属性。各料理下方列出其自身效果；发生覆盖时，以组合合计为准。",
          );
          for (const [index, step] of record.sourceSteps.entries()) {
            const item = rawItems.get(step.itemId);
            const variant = item?.variants.find(
              (variant) => variant.id === step.variantId,
            );
            if (!variant) {
              continue;
            }
            const block = node("div");
            block.className = "cooking-acquisition";
            block.dataset.combinationItemId = item.id;
            block.dataset.combinationVariantId = variant.id;
            block.append(node("span", String(index + 1) + "．"));
            const detail = button(
              variantName(item, variant),
              () => openItem(item.id, variant.id),
              "cooking-item-button",
            );
            detail.dataset.cookingOpenItemId = item.id;
            block.append(detail);
            const exclude = button("暂不使用此料理", () => {
              closeDetail();
              changeAvailability({
                excludedVariantIds: [
                  ...new Set([
                    ...current().pairing.excludedVariantIds,
                    variant.id,
                  ]),
                ],
              });
            });
            exclude.dataset.excludeVariantId = variant.id;
            block.append(exclude);
            const member = Application.item(
              item.id,
              variant.id,
              current(),
              getSnapshot().conditions,
            );
            const effects = node("div");
            effects.className =
              "cooking-effect-summary cooking-combination-member-effects";
            const group = labelledValue(effects, "效果", member.effectSummary);
            group.dataset.combinationEffects = "";
            appendAttributes(effects, member.attributes);
            if (member.regen.healthPerSecond) {
              labelledValue(
                effects,
                regenerationLabel("health"),
                N(member.regen.healthPerSecond),
              );
            }
            if (member.regen.energyPerSecond) {
              labelledValue(
                effects,
                regenerationLabel("energy"),
                N(member.regen.energyPerSecond),
              );
            }
            if (
              !Object.values(member.attributes).some((value) => value !== 0) &&
              !member.regen.healthPerSecond &&
              !member.regen.energyPerSecond
            ) {
              labelledValue(effects, "属性", "无数值属性");
            }
            const time = labelledValue(
              effects,
              "持续时间",
              ordinaryTime(member),
            );
            time.dataset.combinationDuration = "";
            for (const buff of member.specialEffects) {
              labelledValue(effects, buff.label, effectTime(buff.duration));
            }
            block.append(effects);
            for (const action of member.actions) {
              paragraph(block, actionLabel(action));
            }
            body.append(block);
          }
          paragraph(
            body,
            "组合按实际效果身份计算；同身份完整替换，不会逐属性取高。只保留对目标有贡献的成员。",
          );
        },
        restore,
      );
      return true;
    }
    function paragraph(parent, text, className = "") {
      if (!text) {
        return;
      }
      const p = node("p");
      window.GuideSearchText.append(
        p,
        text,
        getSnapshot().preferences?.filters.search || "",
      );
      p.className = className;
      parent.append(p);
    }
    function detailSnapshot() {
      const modal = $("cooking-detail-dialog");
      return {
        ...detailSelection,
        scrollTop: window.GuideDialogChrome.scroller(modal).scrollTop,
      };
    }
    function beginDetail(
      selection,
      { replace = false, preserveScroll = false, restore = null } = {},
    ) {
      const modal = $("cooking-detail-dialog");
      const snapshot = modal.open && detailSelection ? detailSnapshot() : null;
      if (!modal.open) {
        detailHistory.length = 0;
        const opener = document.activeElement;
        const scroll = opener?.closest?.(".scroll");
        detailOrigin = {
          opener,
          scroll,
          scrollTop: scroll?.scrollTop || 0,
          scrollLeft: scroll?.scrollLeft || 0,
          x: window.scrollX || 0,
          y: window.scrollY || 0,
        };
      } else if (
        snapshot &&
        !replace &&
        JSON.stringify(detailSelection) !== JSON.stringify(selection)
      ) {
        detailHistory.push(snapshot);
      }
      detailSelection = selection;
      modal.dataset.cookingDetailKind = selection.kind;
      return restore || (preserveScroll ? snapshot : null);
    }
    function closeDetail({ restoreOrigin = true } = {}) {
      const modal = $("cooking-detail-dialog");
      const origin = detailOrigin;
      suspendedDetail = null;
      detailHistory.length = 0;
      detailSelection = null;
      detailOrigin = null;
      delete modal.dataset.cookingDetailKind;
      $("cooking-detail-back").hidden = true;
      if (modal.open) {
        modal.close();
      }
      if (restoreOrigin && isActive() && origin) {
        if (origin.opener?.isConnected) {
          origin.opener.focus({ preventScroll: true });
        }
        if (origin.scroll?.isConnected) {
          origin.scroll.scrollTop = origin.scrollTop;
          origin.scroll.scrollLeft = origin.scrollLeft;
        }
        window.scrollTo(origin.x, origin.y);
      }
    }
    function restoreDetail(selection, options) {
      if (selection.kind === "combination") {
        const record = candidateRows.find((row) => row.id === selection.id);
        return record ? openCombination(record, options) : false;
      }
      return false;
    }
    function backDetail() {
      while (detailHistory.length) {
        const previous = detailHistory.pop();
        if (restoreDetail(previous, { replace: true, restore: previous })) {
          return;
        }
      }
      $("cooking-detail-back").hidden = true;
    }
    function dialog(title, fill, restore) {
      const body = $("cooking-detail-body");
      body.replaceChildren();
      window.GuideSearchText.set(
        $("cooking-detail-title"),
        title,
        getSnapshot().preferences?.filters.search || "",
      );
      fill(body);
      $("cooking-detail-back").hidden = detailHistory.length === 0;
      const modal = $("cooking-detail-dialog");
      if (!modal.open) {
        modal.showModal();
      }
      window.GuideDialogChrome.scroller(modal).scrollTop =
        restore?.scrollTop || 0;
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
            row.dataset.itemId === reference.id &&
            (!reference.variantId ||
              row.dataset.variantId === reference.variantId),
        );
      return (
        row?.querySelector("td[data-column-id=name] .cooking-item-button") ||
        [
          ...$("cooking-detail-body").querySelectorAll(
            "[data-cooking-open-item-id]",
          ),
        ].find((button) => button.dataset.cookingOpenItemId === reference.id) ||
        $("cooking-search")
      );
    }
    function openItem(
      id,
      variantId,
      { trigger = document.activeElement } = {},
    ) {
      const modal = $("cooking-detail-dialog");
      const selection = detailSelection;
      const snapshot = modal.open && selection ? detailSnapshot() : null;
      const contextKey = JSON.stringify(getSnapshot().context);
      if (snapshot) {
        suspendedDetail = { selection, snapshot, contextKey };
        modal.close();
      }
      const reference = { id, ...(variantId ? { variantId } : {}) };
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
        if (suspended && detailSelection === selection) {
          if (!restoreDetail(selection, { replace: true, restore: snapshot })) {
            closeDetail({ restoreOrigin: false });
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
    function render(next, conditions, context) {
      if (disposed) {
        return;
      }
      preferences = next;
      show(context.view || "catalogue", context.topic);
      if (activeView === "info") {
        return;
      }
      const nextProjection = Application.project(next, conditions);
      const changed = nextProjection !== projection;
      const nextPairingKey = JSON.stringify([
        next.filters.sources,
        next.filters.kinds,
        next.pairing,
      ]);
      const pairingChanged = nextPairingKey !== pairingKey;
      projection = nextProjection;
      if (pairingChanged) {
        clearCandidates();
        pairingKey = nextPairingKey;
      }
      syncControls();
      renderComparison();
      if (
        (changed ||
          (pairingChanged && detailSelection?.kind === "combination")) &&
        $("cooking-detail-dialog").open &&
        (!detailSelection ||
          !restoreDetail(detailSelection, {
            replace: true,
            preserveScroll: true,
          }))
      ) {
        closeDetail();
      }
      if (activeView === "catalogue") {
        ensureTable("catalogue").render(projection.rows);
      } else if (activeView === "ingredients") {
        if (next.recipe.ingredientId) {
          ensureTable("ingredients").render(projection.ingredientRows);
        } else {
          tables.get("ingredients")?.render([]);
        }
      } else if (activeView === "pairing") {
        if (!next.pairing.attributeIds.length) {
          findRequested = false;
          clearCandidates();
        } else if (
          findRequested ||
          pairingChanged ||
          !candidateResult ||
          queries.current("combinations").status === "running"
        ) {
          findRequested = false;
          find();
        }
        renderPairing();
      }
    }
    function renderComparison(visible = activeView === "catalogue") {
      const value = Application.comparison(current(), getSnapshot().conditions);
      comparisonPanel.render({
        rows: value.items.map((item) => ({
          id: item.id,
          label: item.name,
          icon: item.icon,
        })),
        active: value.active,
        highlightDifferences: value.highlightDifferences,
        limit: value.limit,
        canStart: value.canCompare,
        notice: comparisonNotice,
        visible,
      });
    }
    function comparisonAction(action, variantId, enabled) {
      const result = Application.changeComparison({
        action,
        variantId,
        enabled,
      });
      comparisonNotice =
        {
          limit: "最多同时对比4项料理。",
          "not-enough": "请先加入至少2项料理。",
          "not-found": "当前内容没有这项料理。",
          "already-selected": "这项料理已在待对比列表中。",
        }[result.status] || "";
      const snapshot = getSnapshot();
      render(snapshot.preferences, snapshot.conditions, snapshot.context);
    }
    function toggleComparison(variantId) {
      const selected = Application.comparison(
        current(),
        getSnapshot().conditions,
      ).selectedIds.includes(variantId);
      comparisonAction(selected ? "remove" : "add", variantId);
      if (!comparisonPanel.focus()) {
        $("cooking-catalogue-table")
          .querySelector("[data-cooking-compare-toggle]")
          ?.focus({ preventScroll: true });
      }
    }
    function deactivate() {
      window.GuideItemDetails?.deactivate();
      queries.cancelAll();
      Application.endComparison();
      comparisonNotice = "";
      renderComparison(false);
      closeTargetConfiguration({ restoreFocus: false });
      for (const choice of searchChoices) {
        choice.close();
      }
      for (const picker of pickers) {
        picker.close();
      }
      for (const table of tables.values()) {
        table.close();
      }
      closeDetail({ restoreOrigin: false });
    }
    bind($("cooking-buff-mode"), "change", () =>
      commit({ filters: { buffMode: $("cooking-buff-mode").value } }),
    );
    bind($("cooking-search"), "input", () =>
      commit({ filters: { search: $("cooking-search").value } }),
    );
    bind($("cooking-ingredient-clear"), "click", () => {
      ingredientSearch.close();
      commit({ recipe: { ingredientId: "" } });
      ingredientSearch.focus();
    });
    bind($("cooking-pair-min-duration"), "change", () =>
      commit({
        pairing: {
          minimumDurationHours: Number($("cooking-pair-min-duration").value),
        },
      }),
    );
    for (const preset of State.pairingPresets) {
      const control = button(preset.label, () => {
        closeTargetConfiguration({ restoreFocus: false });
        findRequested = true;
        commit(State.pairingPresetChange(preset.id));
      });
      control.dataset.cookingPairPreset = preset.id;
      control.setAttribute("aria-pressed", "false");
      const attributes = new Map(
        State.targetAttributes(data).map((attribute) => [
          attribute.id,
          attribute.label,
        ]),
      );
      control.title = Object.entries(preset.attributeWeights)
        .map(([id, weight]) => (attributes.get(id) || id) + " × " + N(weight))
        .join("、");
      presetButtons.set(preset.id, control);
      $("cooking-pair-presets").append(control);
    }
    bind($("cooking-pair-configure"), "click", (event) => {
      event.preventDefault();
      if ($("cooking-pair-config-picker").open) {
        closeTargetConfiguration();
      } else {
        openTargetConfiguration();
      }
    });
    bind($("cooking-pair-config-apply"), "click", applyTargetConfiguration);
    bind($("cooking-pair-config-reset"), "click", resetTargetConfiguration);
    bind($("cooking-pair-config-cancel"), "click", () =>
      closeTargetConfiguration(),
    );
    bind($("cooking-pair-config-more"), "click", () => {
      if (targetDraft) {
        $("cooking-pair-config-advanced").hidden = !$(
          "cooking-pair-config-advanced",
        ).hidden;
        syncAdvancedTargets();
      }
    });
    bind($("cooking-pair-config-picker"), "toggle", () => {
      if (!$("cooking-pair-config-picker").open && targetDraft) {
        closeTargetConfiguration({ restoreFocus: false });
      }
    });
    bind($("cooking-detail-close"), "click", () => closeDetail());
    bind($("cooking-detail-back"), "click", backDetail);
    bind($("cooking-detail-dialog"), "cancel", (event) => {
      event.preventDefault();
      closeDetail();
    });
    bind($("cooking-detail-dialog"), "close", () => {
      if (
        !$("cooking-detail-dialog").open &&
        detailSelection &&
        !suspendedDetail
      ) {
        closeDetail();
      }
    });
    const resetGroup = (group) => {
      closeTargetConfiguration({ restoreFocus: false });
      for (const choice of searchChoices) {
        choice.close();
      }
      commit((previous) => State.resetGroup(data, previous, activeView, group));
    };
    const controlGroups = window.GuidePcPresentation.controlGroups({
      host: $("cooking-control-groups"),
      page: { isActive },
      groups: [
        {
          id: "filters",
          nodes: [
            $("cooking-ingredient-query"),
            $("cooking-toolbar"),
            $("cooking-pair-exclude-panel"),
          ],
          reset: () => resetGroup("filters"),
          resetId: "cooking",
          available: () => activeView !== "info",
        },
        {
          id: "planning",
          nodes: [$("cooking-pair-target-panel")],
          reset: () => resetGroup("planning"),
          resetId: "cooking",
          available: () => activeView === "pairing",
        },
      ],
    });
    controlGroups.buttons.filters.id = "cooking-reset";
    controlGroups.buttons.planning.id = "cooking-plan-reset";
    let tableViewportWidth = window.innerWidth;
    bind(window, "resize", () => {
      if (window.innerWidth === tableViewportWidth) {
        return;
      }
      tableViewportWidth = window.innerWidth;
      for (const table of tables.values()) {
        table.refresh();
      }
    });
    const targetPicker = window.GuideDevicePicker.mount(
      $("cooking-pair-config-picker"),
      { label: "目标属性与权重", onChange() {}, onAction() {} },
    );
    const comparisonPanel = window.GuideComparisonPanel.create({
      before: $("cooking-catalogue"),
      id: "cooking-comparison",
      title: "料理对比",
      unit: "项",
      idleText: "加入2–4项料理后开始对比；不同品质与口味可分别加入。",
      activeText: "正在显示已选料理；返回全部可恢复原筛选。",
      isActive,
      onAction({ action, id, enabled }) {
        comparisonAction(action, id, enabled);
        if (!comparisonPanel.focus()) {
          $("cooking-catalogue-table")
            .querySelector("[data-cooking-compare-toggle]")
            ?.focus({ preventScroll: true });
        }
      },
    });
    function dispose() {
      if (disposed) {
        return;
      }
      deactivate();
      window.GuideItemDetails?.dispose();
      comparisonPanel.dispose();
      targetPicker.dispose();
      controlGroups.dispose();
      disposed = true;
      for (const choice of searchChoices) {
        choice.dispose();
      }
      searchChoices.length = 0;
      for (const picker of pickers) {
        picker.dispose();
      }
      for (const table of tables.values()) {
        table.dispose();
      }
      tables.clear();
      candidateRows = [];
      projection = null;
      detailSelection = null;
      pairingKey = null;
      ingredientSelection = exclusionSelection = exclusionChipsKey = null;
    }
    return Object.freeze({ render, deactivate, dispose, openItem });
  }
  window.GuideCookingView = Object.freeze({ create });
})();
