// Equipment presentation consumes the processing application's current facts.
// Filter/sort/columns use the same preference snapshot and lifecycle as crops.
(() => {
  "use strict";
  const node = (tag, text, className) => {
    const element = document.createElement(tag);
    if (text !== undefined) {
      element.textContent = text;
    }
    if (className) {
      element.className = className;
    }
    return element;
  };
  const domainLabels = {
    crops: "作物",
    animals: "动物产物",
    fish: "鱼类与鱼塘产物",
    resources: "其他生产",
  };
  const money = (value) => window.GuideSemanticColumns.formatNumber(value, "g");
  const count = (value) => window.GuideSemanticColumns.formatNumber(value);
  function mount({
    root,
    application,
    catalogue,
    read,
    commit,
    page,
    visibility,
  }) {
    if (!root) {
      throw new Error("Missing declared equipment view");
    }
    const S = window.ProcessingState;
    const table = root.querySelector("#equipment-table");
    const head = table.tHead.rows[0];
    const body = table.tBodies[0];
    const search = root.querySelector("#equipment-search");
    const sourceHost = root.querySelector("#equipment-sources");
    const status = root.querySelector("#equipment-status");
    const empty = root.querySelector("#equipment-empty");
    const bar = root.querySelector(".equipment-controls");
    const releases = [];
    const headers = new Map();
    const rows = new Map();
    let controls;
    let renderKey;
    const listen = (target, type, handler) => {
      target.addEventListener(type, handler);
      releases.push(() => target.removeEventListener(type, handler));
    };
    const query = () => read().equipment;
    const change = (patch) => {
      if (!page().isActive()) {
        return;
      }
      commit({ equipment: patch });
    };
    const sourcePicker = window.GuideDevicePicker.create({
      items: catalogue.equipmentSources,
      label: "来源",
      presentation: "filter",
      className: "equipment-source-picker",
    });
    sourceHost.append(sourcePicker);
    const sourceView = window.GuideDevicePicker.mount(sourcePicker, {
      label: "来源",
      emptyLabel: "未选择",
      selectedUnit: "项",
      onChange: (id, checked) => {
        const selected = new Set(query().sources);
        if (checked) {
          selected.add(id);
        } else {
          selected.delete(id);
        }
        change({ sources: [...selected] });
      },
      onAction: (action) =>
        change({
          sources:
            action === "all"
              ? catalogue.equipmentSources.map((source) => source.id)
              : [],
        }),
    });
    for (const definition of S.equipmentColumns) {
      const th = node("th");
      const button = node("button", definition.label + " ↕", "sort-button");
      th.dataset.columnId = definition.id;
      th.dataset.sortKind = definition.kind;
      th.scope = "col";
      button.type = "button";
      listen(button, "click", () => {
        const sort = read().equipment.sort;
        commit({
          equipment: {
            sort: {
              key: definition.id,
              direction: sort.key === definition.id ? -sort.direction : 1,
            },
          },
        });
      });
      th.append(button);
      head.append(th);
      headers.set(definition.id, { th, button, definition });
    }
    const columns = window.initSemanticTableColumns({
      tables: [table],
      definitions: S.equipmentColumns,
      getOrder: () => read().equipment.order,
      getVisible: () => read().equipment.visibleColumns,
      onSettings: (value) =>
        commit({
          equipment: {
            ...("order" in value ? { order: value.order } : {}),
            ...("visible" in value ? { visibleColumns: value.visible } : {}),
          },
        }),
    });
    window.mountTableToolbar?.(table.closest(".scroll"), status);
    window.mountTableToolbar?.(table, empty);
    const dialog = node("dialog", undefined, "equipment-detail-dialog");
    const heading = node("h2");
    const detail = node("div");
    const close = node("button", "关闭");
    dialog.id = "equipment-detail-dialog";
    heading.id = "equipment-detail-heading";
    dialog.setAttribute("aria-labelledby", heading.id);
    detail.id = "equipment-detail-content";
    close.id = "equipment-detail-close";
    close.type = "button";
    dialog.append(heading, detail, close);
    document.body.append(dialog);
    window.GuideDialogChrome.mount({
      dialog,
      closeButton: close,
      label: "关闭设备详情",
    });
    let detailSession = null;
    let disposed = false;
    const detailContext = () =>
      JSON.stringify(page().current().context ?? null);
    const currentSession = (session) =>
      !disposed &&
      detailSession === session &&
      visible() &&
      detailContext() === session.context;
    function closeDetail(restore = true) {
      const previous = detailSession;
      detailSession = null;
      if (dialog.open) {
        dialog.close();
      }
      if (
        !restore ||
        !previous ||
        disposed ||
        !visible() ||
        detailContext() !== previous.context ||
        document.querySelector("dialog[open]")
      ) {
        return;
      }
      const trigger =
        previous.trigger?.isConnected &&
        previous.trigger.dataset.equipmentId === previous.id &&
        body.contains(previous.trigger)
          ? previous.trigger
          : [...body.querySelectorAll(".equipment-detail-link")].find(
              (button) => button.dataset.equipmentId === previous.id,
            );
      if (trigger?.isConnected && !trigger.closest("tr")?.hidden) {
        trigger.focus({ preventScroll: true });
      }
    }
    const paragraph = (parent, label, text) => {
      const p = node("p");
      const strong = node("strong", label);
      p.append(strong);
      window.GuideSearchText.append(p, text, read().equipment.search);
      parent.append(p);
    };
    const materials = (parent, items, contextIdentity) => {
      const list = node("ul");
      for (const item of window.GuideSearchText.prioritize(
        items,
        read().equipment.search,
        (item) => item.label,
      )) {
        const li = node("li");
        const link = node("button");
        link.type = "button";
        link.className = "equipment-material-link";
        link.dataset.equipmentMaterialId = item.itemId;
        link.dataset.equipmentMaterialContext = JSON.stringify(contextIdentity);
        window.GuideSearchText.append(
          link,
          item.label,
          read().equipment.search,
        );
        link.addEventListener("click", () => {
          const session = detailSession;
          if (
            !link.isConnected ||
            !detail.contains(link) ||
            !session ||
            !currentSession(session) ||
            !dialog.open
          ) {
            return;
          }
          const offset = window.GuideDialogChrome.scroller(dialog).scrollTop;
          const key = link.dataset.equipmentMaterialContext;
          session.suspended = true;
          dialog.close();
          const restore = () => {
            if (!currentSession(session) || !dialog.isConnected) {
              return false;
            }
            session.suspended = false;
            showDevice(session.id);
            window.GuideDialogChrome.scroller(dialog).scrollTop = offset;
            [...detail.querySelectorAll("[data-equipment-material-id]")]
              .find(
                (button) =>
                  button.dataset.equipmentMaterialId === item.itemId &&
                  button.dataset.equipmentMaterialContext === key,
              )
              ?.focus({ preventScroll: true });
            return true;
          };
          if (
            !window.GuideItemDetails.open(
              { id: item.itemId },
              { trigger: link, onReturn: restore },
            )
          ) {
            restore();
          }
        });
        li.append(link, node("span", " × " + count(item.count)));
        li.dataset.itemId = item.itemId;
        li.dataset.count = String(item.count);
        list.append(li);
      }
      parent.append(list);
    };
    function recipeControls(section, recipe, projection) {
      if (!recipe.controls.length) {
        return;
      }
      const host = node("div", undefined, "item-detail-controls");
      for (const control of recipe.controls) {
        const label = node("label");
        const input = node("input");
        input.type = "checkbox";
        input.checked = control.checked;
        input.dataset.equipmentPreview = control.previewKey;
        input.dataset.equipmentRecipeId = recipe.id;
        input.addEventListener("change", () => {
          const session = detailSession;
          if (!session || !currentSession(session) || !dialog.open) {
            return;
          }
          session.preview = {
            ...projection.preview,
            [control.previewKey]: input.checked,
          };
          const offset = window.GuideDialogChrome.scroller(dialog).scrollTop;
          showDevice(session.id);
          window.GuideDialogChrome.scroller(dialog).scrollTop = offset;
          [...detail.querySelectorAll("[data-equipment-preview]")]
            .find(
              (value) =>
                value.dataset.equipmentRecipeId === recipe.id &&
                value.dataset.equipmentPreview === control.previewKey,
            )
            ?.focus({ preventScroll: true });
        });
        label.append(input, node("span", control.label));
        host.append(label);
      }
      section.append(host);
    }
    function showDevice(id) {
      if (!page().isActive()) {
        return;
      }
      const projection = application.equipmentPreview(
        id,
        detailSession?.preview,
      );
      const row = projection?.row;
      if (!row) {
        throw new Error("Missing equipment detail identity");
      }
      heading.textContent = row.name;
      dialog.dataset.equipmentId = id;
      detail.replaceChildren();
      paragraph(
        detail,
        "用途：",
        row.domains.map((domain) => domainLabels[domain]).join("／"),
      );
      paragraph(detail, "说明：", row.description);
      paragraph(detail, "制作方式：", row.craftingText);
      if (row.construction) {
        const section = node("section");
        section.dataset.buildingId = row.construction.buildingId;
        section.append(node("h3", "建筑建造"));
        paragraph(
          section,
          "建造：",
          money(row.construction.priceG) +
            "g；" +
            count(row.construction.days) +
            "天；建造者 " +
            row.construction.builderLabel,
        );
        materials(section, row.construction.materials, [
          "building",
          row.construction.buildingId,
        ]);
        if (row.construction.conditionLabel) {
          paragraph(section, "条件：", row.construction.conditionLabel);
        }
        detail.append(section);
      }
      for (const recipe of projection.recipes) {
        const section = node("section");
        section.dataset.recipeId = recipe.id;
        section.append(
          node("h3", row.recipes.length > 1 ? recipe.label : "制作配方"),
        );
        paragraph(
          section,
          "每次产出：",
          row.name + " × " + count(recipe.output.count),
        );
        paragraph(section, "学习方式：", recipe.unlock.label);
        recipeControls(section, recipe, projection);
        materials(section, recipe.materials, ["recipe", recipe.id]);
        if (recipe.activeVariantId) {
          section.dataset.recipeVariantId = recipe.activeVariantId;
        }
        detail.append(section);
      }

      for (const offer of row.offers) {
        const section = node("section");
        section.dataset.shopId = offer.shopId;
        section.dataset.offerId = offer.id;
        section.append(node("h3", offer.recipe ? "购买配方" : "购买设备成品"));
        paragraph(section, "商店：", offer.shopLabel);
        paragraph(section, "费用：", offer.costText);
        paragraph(section, "出售条件：", offer.conditionLabel);
        detail.append(section);
      }
      if (
        row.acquisition.coverage !== "known" ||
        projection.acquisitionChannels.length
      ) {
        const more = node("section");
        more.append(node("h3", "获取与学习说明"));
        if (row.acquisition.coverage !== "known") {
          paragraph(more, "获取资料：", row.coverageText);
        }
        if (
          !row.acquisition.channels.length &&
          row.acquisition.coverage === "partial"
        ) {
          for (const text of row.acquisition.detail
            .split("\n")
            .filter(Boolean)) {
            more.append(node("p", text));
          }
        }
        for (const channel of projection.acquisitionChannels) {
          const section = node("section");
          section.dataset.acquisitionChannelId = channel.id;
          section.append(node("h4", channel.label));
          for (const text of [
            channel.conditionText,
            channel.costText,
            channel.movementText,
          ].filter(Boolean)) {
            section.append(node("p", text));
          }
          more.append(section);
        }
        detail.append(more);
      }
      if (!dialog.open) {
        dialog.showModal();
      }
      window.GuideDialogChrome.scroller(dialog).scrollTop = 0;
    }
    listen(close, "click", () => closeDetail());
    listen(dialog, "cancel", (event) => {
      event.preventDefault();
      closeDetail();
    });
    listen(dialog, "close", () => {
      if (!dialog.open && !detailSession?.suspended) {
        closeDetail();
      }
    });
    listen(dialog, "click", (event) => {
      if (event.target !== dialog || !dialog.open) {
        return;
      }
      const box = dialog.getBoundingClientRect();
      if (
        Number.isFinite(event.clientX) &&
        Number.isFinite(event.clientY) &&
        (event.clientX < box.left ||
          event.clientX > box.right ||
          event.clientY < box.top ||
          event.clientY > box.bottom)
      ) {
        closeDetail();
      }
    });
    listen(body, "click", (event) => {
      const button = event.target.closest(".equipment-detail-link");
      if (button && !disposed && visible()) {
        detailSession = {
          id: button.dataset.equipmentId,
          trigger: button,
          context: detailContext(),
          suspended: false,
          preview: application.equipmentPreview(button.dataset.equipmentId)
            .preview,
        };
        showDevice(detailSession.id);
      }
    });
    listen(search, "input", () => change({ search: search.value }));
    function sync() {
      const current = query();
      sourceView.update(current.sources);
      if (search.value !== current.search) {
        search.value = current.search;
      }
    }
    function mountControls() {
      if (controls) {
        return;
      }
      controls = window.GuidePcPresentation.controlGroups({
        host: bar,
        page: page(),
        groups: [
          {
            id: "filters",
            nodes: [sourceHost, search.closest("label")],
            resetId: "processing:equipment",
            reset() {
              const defaults = S.defaults(catalogue).equipment;
              change({ sources: defaults.sources, search: defaults.search });
            },
          },
        ],
      });
    }
    const visible = () =>
      page().isActive() &&
      !root.hidden &&
      (!visibility || visibility.isVisible(root));
    const pagination = window.GuideTablePagination.mount({
      table,
      isActive: visible,
      onPage: () => refreshVisible(true),
    });
    function deactivate() {
      closeDetail(false);
      pagination.deactivate();
      columns.close?.();
      sourceView.close();
    }
    function refreshVisible(force = false) {
      if (!visible()) {
        deactivate();
        return;
      }
      const current = read().equipment;
      const nextKey = JSON.stringify(current);
      if (!force && renderKey === nextKey) {
        columns.refresh();
        return;
      }
      const values = application.equipment(read());
      const ids = new Set(values.map((row) => row.id));
      for (const [id, row] of rows) {
        if (!ids.has(id)) {
          row.remove();
        }
      }
      const shown = pagination.update({
        records: values,
        queryKey: JSON.stringify([current.sources, current.search]),
        sort: current.sort,
      }).rows;
      const next = shown.map((value) => {
        let row = rows.get(value.id);
        if (row && row.dataset.searchQuery !== current.search) {
          row.remove();
          rows.delete(value.id);
          row = null;
        }
        if (!row) {
          row = node("tr");
          row.dataset.equipmentId = value.id;
          row.dataset.searchQuery = current.search;
          for (const definition of S.equipmentColumns) {
            const cell = node("td");
            cell.dataset.columnId = definition.id;
            const text = definition.getValue(value);
            cell.dataset.sortValue = String(text ?? "");
            if (definition.id === "name") {
              const button = node("button", undefined, "equipment-detail-link");
              window.GuideSearchText.append(button, value.name, current.search);
              button.type = "button";
              button.dataset.equipmentId = value.id;
              button.setAttribute(
                "aria-label",
                "查看" + value.name + "的配方、材料与获取方式",
              );
              button.dataset.guideNamePrimary = "";
              cell.append(button);
              window.GuideSearchText.appendContext(
                cell,
                value.searchMatchText,
                current.search,
              );
            } else {
              window.GuideSearchText.set(
                cell,
                definition.format(text),
                current.search,
              );
            }
            row.append(cell);
          }
          rows.set(value.id, row);
        }
        return row;
      });
      body.replaceChildren(...next);
      for (const { th, button, definition } of headers.values()) {
        const active = current.sort.key === definition.id;
        th.setAttribute(
          "aria-sort",
          active
            ? current.sort.direction === 1
              ? "ascending"
              : "descending"
            : "none",
        );
        button.textContent =
          definition.label +
          (active ? (current.sort.direction === 1 ? " ▲" : " ▼") : " ↕");
      }
      empty.hidden = values.length > 0;
      status.textContent = "点击设备名称查看详情。";
      renderKey = nextKey;
      columns.refresh();
    }
    return {
      update() {
        mountControls();
        if (!visible()) {
          deactivate();
          return;
        }
        sync();
        refreshVisible();
      },
      refreshVisible,
      deactivate,
      dispose() {
        if (disposed) {
          return;
        }
        disposed = true;
        closeDetail(false);
        controls?.dispose();
        sourceView.dispose();
        pagination.dispose();
        columns.dispose();
        while (releases.length) {
          releases.pop()();
        }
        dialog.remove();
        rows.clear();
      },
    };
  }
  window.GuideProcessingEquipment = Object.freeze({ mount });
})();
