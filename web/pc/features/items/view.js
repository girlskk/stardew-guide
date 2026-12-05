// Item-domain view. Domain providers own all facts and calculated values.
(() => {
  "use strict";
  const node = (tag, text) => {
    const value = document.createElement(tag);
    if (text !== undefined) {
      value.textContent = String(text);
    }
    return value;
  };
  function create({
    query,
    isActive = () => true,
    onClose = () => {},
    host = document.body,
  }) {
    const dialog = node("dialog");
    const header = node("header");
    const title = node("h2");
    const actions = node("div");
    const back = node("button", "返回上一项");
    const close = node("button", "关闭");
    const body = node("div");
    dialog.id = "item-detail-dialog";
    dialog.className = "item-detail-dialog";
    dialog.setAttribute("aria-labelledby", "item-detail-title");
    title.id = "item-detail-title";
    title.tabIndex = -1;
    back.type = close.type = "button";
    back.dataset.itemDetailBack = "";
    close.dataset.itemDetailClose = "";
    body.id = "item-detail-body";
    actions.append(back, close);
    header.append(title, actions);
    dialog.append(header, body);
    host.append(dialog);
    window.GuideDialogChrome.mount({
      dialog,
      closeButton: close,
      label: "关闭详情",
    });
    let active = null;
    let history = [];
    let sequence = 0;
    let disposed = false;
    let closing = false;
    const usable = () => !disposed && isActive();
    const text = (value) =>
      value === null
        ? "待补充"
        : typeof value === "boolean"
          ? value
            ? "是"
            : "否"
          : typeof value === "number"
            ? window.GuideSemanticColumns.formatNumber(value)
            : String(value);
    const referenceKey = (ref) =>
      JSON.stringify([
        ref.kind || "item",
        ref.id,
        Object.hasOwn(ref, "variantId"),
        ref.variantId ?? null,
        Object.hasOwn(ref, "quality"),
        ref.quality ?? null,
        Object.hasOwn(ref, "preserve"),
        ref.preserve ?? null,
      ]);
    function snapshot() {
      if (active) {
        active.scroll = window.GuideDialogChrome.scroller(dialog).scrollTop;
        const focused = document.activeElement;
        active.controlFocus = focused?.dataset.itemPreviewControl
          ? {
              id: focused.dataset.itemPreviewControl,
              section: focused.closest("[data-item-section]").dataset
                .itemSection,
            }
          : null;
        active.focus = focused?.dataset.itemLinkId
          ? {
              kind: focused.dataset.itemLinkKind,
              id: focused.dataset.itemLinkId,
              section: focused.closest("[data-item-section]")?.dataset
                .itemSection,
              reference: focused.dataset.itemLinkReferenceKey,
              location: focused.dataset.itemLinkLocation,
            }
          : null;
      }
    }
    function paragraph(parent, value, location = "message") {
      const p = node("p");
      appendCell(p, value, location);
      parent.append(p);
    }
    function relationButton(link, location) {
      const ref =
        link.kind === "item"
          ? link.reference || { id: link.id }
          : { kind: link.kind, id: link.id };
      const button = node("button", link.label);
      button.type = "button";
      button.dataset.itemLinkKind = link.kind;
      button.dataset.itemLinkId = link.id;
      button.dataset.itemLinkReference = JSON.stringify(ref);
      button.dataset.itemLinkReferenceKey = referenceKey(ref);
      button.dataset.itemLinkLocation = location;
      button.addEventListener("click", () => {
        if (usable() && dialog.open && body.contains(button)) {
          load(ref);
        }
      });
      return button;
    }
    function appendCell(parent, value, location) {
      window.GuideItemDetailModel.cell(value);
      if (value && typeof value === "object") {
        value.tokens.forEach((token, index) => {
          if (typeof token === "string") {
            parent.append(document.createTextNode(token));
          } else {
            const reference = token.reference;
            const button = relationButton(
              {
                kind: reference.kind || "item",
                id: reference.id,
                label: token.label,
                reference,
              },
              location + ":token:" + index,
            );
            button.className = "item-detail-inline-reference";
            parent.append(button);
          }
        });
      } else {
        parent.append(document.createTextNode(text(value)));
      }
    }
    function dataTable(columns, rows, location, columnKinds) {
      const scroll = node("div");
      const table = node("table");
      const head = node("thead");
      const heading = node("tr");
      const tbody = node("tbody");
      scroll.className = "item-detail-table";
      for (const [index, label] of columns.entries()) {
        const cell = node("th", label);
        if (columnKinds) {
          cell.dataset.detailSemantic = columnKinds[index];
        }
        heading.append(cell);
      }
      head.append(heading);
      rows.forEach((values, rowIndex) => {
        const row = node("tr");
        values.forEach((value, columnIndex) => {
          const cell = node("td");
          if (columnKinds) {
            cell.dataset.detailSemantic = columnKinds[columnIndex];
          }
          appendCell(
            cell,
            value,
            location + ":row:" + rowIndex + ":cell:" + columnIndex,
          );
          row.append(cell);
        });
        tbody.append(row);
      });
      table.append(head, tbody);
      scroll.append(table);
      return scroll;
    }
    function sectionControls(parent, values) {
      if (!values?.length) {
        return;
      }
      const group = node("div");
      group.className = "item-detail-controls";
      for (const value of values) {
        const control = window.GuideItemDetailModel.control(value);
        const label = node("label");
        const input = node(control.kind === "choice" ? "select" : "input");
        input.dataset.itemPreviewControl = control.id;
        input.setAttribute("aria-label", control.label);
        if (control.kind === "choice") {
          for (const option of control.options) {
            const entry = node("option", option.label);
            entry.value = option.id;
            input.append(entry);
          }
          input.value = control.value;
          label.append(node("span", control.label), input);
        } else {
          input.type = "checkbox";
          input.checked = control.checked;
          label.append(input, node("span", control.label));
        }
        input.addEventListener("change", () => {
          if (!usable() || !active) {
            return;
          }
          snapshot();
          active.preview = window.GuideItemDetailModel.selectPreview(
            active.preview,
            control,
            control.kind === "choice" ? input.value : input.checked,
          );
          load(active.reference, { replace: true, restore: active });
        });
        group.append(label);
      }
      parent.append(group);
    }
    function draw(result) {
      dialog.dataset.itemId = active.reference.id;
      dialog.dataset.entityKind = active.reference.kind || "item";
      dialog.dataset.variantId = result.selectedVariantId || "";
      dialog.dataset.flavorId = result.selectedFlavorId || "";
      title.textContent =
        result.item.name + (active.reference.kind ? " · 详情" : " · 物品详情");
      body.replaceChildren();
      back.hidden = history.length === 0;
      const meta = node(
        "p",
        [result.item.sourceLabel, result.item.description]
          .filter(Boolean)
          .join(" · "),
      );
      meta.className = "item-detail-summary";
      body.append(meta);
      if (
        result.flavors.length > 1 ||
        (result.flavors.length && !result.selectedFlavorId)
      ) {
        const label = node("label", "口味 ");
        const select = node("select");
        select.dataset.itemFlavor = "";
        select.setAttribute("aria-label", "口味");
        if (!result.selectedFlavorId) {
          const option = node("option", "所选口味或变体未收录，请选择");
          option.value = "";
          option.disabled = true;
          select.append(option);
        }
        for (const flavor of result.flavors) {
          const option = node("option", flavor.label);
          option.value = flavor.id;
          select.append(option);
        }
        select.value = result.selectedFlavorId || "";
        select.addEventListener("change", () =>
          load(
            window.GuideItemDetailModel.flavorReference(result, select.value),
            { replace: true },
          ),
        );
        label.append(select);
        body.append(label);
      }
      if (result.acquisitions?.length) {
        const section = node("section");
        section.dataset.itemSection = "acquisitions";
        section.append(node("h3", "获取途径"));
        const scroll = node("div");
        const table = node("table");
        const head = node("thead");
        const heading = node("tr");
        const tbody = node("tbody");
        scroll.className = "item-detail-table";
        for (const label of [
          "获取途径",
          "费用／兑换",
          "数量与库存",
          "条件与说明",
        ]) {
          heading.append(node("th", label));
        }
        head.append(heading);
        result.acquisitions.forEach((entry, index) => {
          const row = node("tr");
          const source = node("td");
          row.dataset.acquisitionId = entry.id;
          row.dataset.acquisitionKind = entry.kind;
          const primaryLink =
            entry.reference ||
            (entry.kind === "machine"
              ? (entry.links || []).find(
                  (link) => link.kind === "processing-device",
                )
              : null);
          const primary = primaryLink
            ? window.GuideItemDetailModel.reference(
                primaryLink.kind
                  ? { kind: primaryLink.kind, id: primaryLink.id }
                  : primaryLink,
              )
            : null;
          if (primary) {
            source.append(
              relationButton(
                {
                  kind: primary.kind || "item",
                  id: primary.id,
                  label: entry.label,
                  reference: primary,
                },
                "acquisition:" + index + ":source",
              ),
            );
          } else {
            source.append(node("span", entry.label));
          }
          for (const [linkIndex, link] of (entry.links || []).entries()) {
            const ref =
              link.kind === "item"
                ? link.reference || { id: link.id }
                : { kind: link.kind, id: link.id };
            if (primary && referenceKey(ref) === referenceKey(primary)) {
              continue;
            }
            source.append(
              document.createTextNode(" · "),
              relationButton(
                link,
                "acquisition:" + index + ":relation:" + linkIndex,
              ),
            );
          }
          row.append(source);
          for (const key of ["cost", "quantity", "condition"]) {
            const cell = node("td");
            appendCell(
              cell,
              entry[key] === "" ? "—" : entry[key],
              "acquisition:" + index + ":" + key,
            );
            row.append(cell);
          }
          tbody.append(row);
        });
        table.append(head, tbody);
        scroll.append(table);
        section.append(scroll);
        for (const note of result.acquisitionNotes || []) {
          const explanation = node("p", note.text);
          explanation.dataset.acquisitionNote = note.id;
          section.append(explanation);
        }
        body.append(section);
      }
      for (const section of result.sections) {
        const element = node("section");
        element.dataset.itemSection = section.id;
        element.append(node("h3", section.title));
        for (const [index, value] of (section.paragraphs || []).entries()) {
          paragraph(element, value, section.id + ":paragraph:" + index);
        }
        sectionControls(element, section.controls);
        if (section.facts?.length) {
          const list = node("dl");
          section.facts.forEach((fact, index) => {
            if (fact.value === "" || fact.value === "—") {
              return;
            }
            const detail = node("dd");
            appendCell(detail, fact.value, section.id + ":fact:" + index);
            list.append(node("dt", fact.label), detail);
          });
          element.append(list);
        }
        if (section.rows?.values.length) {
          element.append(
            dataTable(
              section.rows.columns,
              section.rows.values,
              section.id,
              section.rows.columnKinds,
            ),
          );
        }
        if (section.links?.length) {
          const links = node("div");
          links.className = "item-detail-links";
          section.links.forEach((link, index) =>
            links.append(
              relationButton(link, section.id + ":relation:" + index),
            ),
          );
          element.append(links);
        }
        body.append(element);
      }
    }
    async function load(reference, { replace = false, restore = null } = {}) {
      if (!usable()) {
        return false;
      }
      const ref = window.GuideItemDetailModel.reference(reference);
      snapshot();
      if (active && !replace) {
        history.push({ ...active });
      }
      active = restore || {
        reference: ref,
        scroll: 0,
        preview:
          replace && active
            ? window.GuideItemDetailModel.preview(active.preview)
            : window.GuideItemDetailModel.preview(),
      };
      active.reference = ref;
      const token = ++sequence;
      dialog.dataset.itemId = ref.id;
      dialog.dataset.variantId = "";
      dialog.dataset.flavorId = "";
      title.textContent = "正在读取资料…";
      body.replaceChildren();
      back.hidden = history.length === 0;
      if (!dialog.open) {
        dialog.showModal();
      }
      try {
        const result = await query(
          ref,
          window.GuideItemDetailModel.preview(active.preview),
        );
        if (!usable() || token !== sequence || !active) {
          return false;
        }
        active.reference = window.GuideItemDetailModel.reference(
          result.reference,
        );
        if (result.status !== "ready") {
          title.textContent = "资料待补充";
          paragraph(body, "暂未收录该物品的详细资料。");
          return false;
        }
        draw(result);
        window.GuideDialogChrome.scroller(dialog).scrollTop =
          active.scroll || 0;
        if (restore && active.controlFocus) {
          [...body.querySelectorAll("[data-item-preview-control]")]
            .find(
              (control) =>
                control.dataset.itemPreviewControl === active.controlFocus.id &&
                control.closest("[data-item-section]").dataset.itemSection ===
                  active.controlFocus.section,
            )
            ?.focus({ preventScroll: true });
        } else if (restore && active.focus) {
          const button = [...body.querySelectorAll("[data-item-link-id]")].find(
            (value) =>
              value.dataset.itemLinkKind === active.focus.kind &&
              value.dataset.itemLinkId === active.focus.id &&
              value.closest("[data-item-section]")?.dataset.itemSection ===
                active.focus.section &&
              value.dataset.itemLinkReferenceKey === active.focus.reference &&
              value.dataset.itemLinkLocation === active.focus.location,
          );
          button?.focus({ preventScroll: true });
        } else if (!restore) {
          title.focus({ preventScroll: true });
        }
        return true;
      } catch (error) {
        if (usable() && token === sequence && active) {
          title.textContent = "资料暂时无法读取";
          paragraph(body, "资料暂时无法读取，请稍后重试。");
          const retry = node("button", "重试");
          retry.type = "button";
          retry.addEventListener("click", () =>
            load(ref, { replace: true, restore: active }),
          );
          body.append(retry);
        }
        return false;
      }
    }
    function finish(notify = true) {
      if (closing) {
        return;
      }
      closing = true;
      const had = !!active;
      sequence++;
      active = null;
      history = [];
      if (dialog.open) {
        dialog.close();
      }
      closing = false;
      if (had && notify) {
        onClose();
      }
    }
    const cancel = (event) => {
      event.preventDefault();
      finish();
    };
    const closed = () => {
      if (active && !dialog.open) {
        finish();
      }
    };
    const clicked = () => finish();
    const backdrop = (event) => {
      if (event.target !== dialog) {
        return;
      }
      const box = dialog.getBoundingClientRect();
      if (
        event.clientX < box.left ||
        event.clientX > box.right ||
        event.clientY < box.top ||
        event.clientY > box.bottom
      ) {
        finish();
      }
    };
    const backed = () => {
      if (!history.length || !usable()) {
        return;
      }
      const previous = history.pop();
      load(previous.reference, { replace: true, restore: previous });
    };
    close.addEventListener("click", clicked);
    back.addEventListener("click", backed);
    dialog.addEventListener("cancel", cancel);
    dialog.addEventListener("close", closed);
    dialog.addEventListener("click", backdrop);
    return Object.freeze({
      open(reference) {
        history = [];
        active = null;
        return load(reference);
      },
      refresh() {
        if (active) {
          snapshot();
          return load(active.reference, { replace: true, restore: active });
        }
      },
      close: () => finish(),
      deactivate: () => finish(false),
      isOpen: () => !!active,
      dispose() {
        if (disposed) {
          return;
        }
        finish(false);
        disposed = true;
        close.removeEventListener("click", clicked);
        back.removeEventListener("click", backed);
        dialog.removeEventListener("cancel", cancel);
        dialog.removeEventListener("close", closed);
        dialog.removeEventListener("click", backdrop);
        dialog.remove();
      },
    });
  }
  window.GuideItemDetailView = Object.freeze({ create });
})();
