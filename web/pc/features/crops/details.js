// Crop item names use public item details; only the explicit aging action owns a local scenario dialog.
(() => {
  "use strict";
  const P = window.CropPage;
  const dialog = document.getElementById("crop-detail-dialog");
  const reference = (button) => ({
    kind: "aging",
    plantingId: button.dataset.plantingId,
    routeId: button.dataset.routeId,
  });
  const view = window.GuideCropDetailView.create({
    dialog,
    isActive: P.isActive,
    query: P.detail,
    visible: P.visible,
    context: () => JSON.stringify(P.current().context || {}),
    resolveTrigger: (ref, origin) => {
      const scope = origin?.table;
      return scope?.isConnected
        ? [
            ...scope.querySelectorAll('button[data-crop-detail-kind="aging"]'),
          ].find(
            (button) =>
              button.dataset.plantingId === ref.plantingId &&
              button.dataset.routeId === ref.routeId &&
              (!origin.column ||
                button.closest("[data-column-id]")?.dataset.columnId ===
                  origin.column) &&
              P.visible(button),
          ) || null
        : null;
    },
  });
  function createItemName(ref, text, searchQuery = "") {
    if (
      !ref ||
      typeof ref.id !== "string" ||
      !ref.id.startsWith("(O)") ||
      ![0, 1, 2, 4].includes(ref.quality) ||
      !(
        ref.preserve === null ||
        (typeof ref.preserve === "string" && ref.preserve.startsWith("(O)"))
      )
    ) {
      throw new TypeError(
        "Crop item name requires its explicit native item state",
      );
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = "crop-detail-link";
    button.dataset.cropItemName = "";
    button.dataset.itemId = ref.id.slice(3);
    button.dataset.itemQuality = String(ref.quality);
    button.dataset.itemPreserve = ref.preserve || "";
    button.setAttribute("aria-haspopup", "dialog");
    button.title = "查看" + text + "的物品详情";
    window.GuideSearchText.append(button, text, searchQuery);
    button.addEventListener("click", () => {
      if (!P.isActive()) {
        return;
      }
      const table = button.closest("table");
      const row = button.closest("tr");
      const entityId = row?.dataset.entityId || row?.dataset.plantId;
      const column = button.closest("[data-column-id]")?.dataset.columnId;
      window.GuideItemDetails.open(ref, {
        trigger: button,
        resolveTrigger: () =>
          table?.isConnected
            ? [...table.querySelectorAll("button[data-crop-item-name]")].find(
                (node) =>
                  node.dataset.itemId === ref.id.slice(3) &&
                  node.dataset.itemQuality === String(ref.quality) &&
                  (node.dataset.itemPreserve || null) === ref.preserve &&
                  (node.closest("tr")?.dataset.entityId ||
                    node.closest("tr")?.dataset.plantId) === entityId &&
                  node.closest("[data-column-id]")?.dataset.columnId ===
                    column &&
                  P.visible(node),
              ) || null
            : null,
      });
    });
    return button;
  }
  function createRoute(ref, text, searchQuery = "") {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "crop-detail-link";
    button.dataset.cropDetailKind = "aging";
    button.dataset.plantingId = ref.plantingId;
    button.dataset.routeId = ref.routeId;
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-controls", "crop-detail-dialog");
    button.title = "查看这条陈酿路线";
    window.GuideSearchText.append(button, text, searchQuery);
    return button;
  }
  P.bind(document, "click", (event) => {
    const button = event.target.closest(
      'button[data-crop-detail-kind="aging"]',
    );
    if (button && P.visible(button)) {
      view.open(reference(button), button);
    }
  });
  P.register({
    render: () => view.refresh(),
    deactivate: () => view.deactivate(),
    dispose: view.dispose,
  });
  window.GuideCropDetails = Object.freeze({ createItemName, createRoute });
})();
