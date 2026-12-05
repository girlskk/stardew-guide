// Fish names use the common item view; fishDetail/itemFacet own the full facts.
(() => {
  "use strict";
  const P = window.GuideFishPage;
  let entityId = null;
  function open(
    fishId,
    { trigger = null, onReturn = null, reference = null } = {},
  ) {
    if (
      !P.isActive() ||
      !P.application().entity({ kind: "fish", id: fishId })
    ) {
      return false;
    }
    const table = trigger?.closest("table");
    const rowId = trigger?.closest("tr")?.dataset.recordId;
    const quality = trigger?.closest("tr")?.dataset.quality;
    return window.GuideItemDetails.open(reference || { id: "(O)" + fishId }, {
      trigger,
      onReturn,
      resolveTrigger() {
        const scope = table?.isConnected ? table : document;
        return (
          [
            ...scope.querySelectorAll(
              "button[data-fish-detail],button[data-smoking-fish-open]",
            ),
          ].find(
            (button) =>
              (button.dataset.fishDetail || button.dataset.smokingFishOpen) ===
                fishId &&
              (!rowId || button.closest("tr")?.dataset.recordId === rowId) &&
              (quality === undefined ||
                button.closest("tr")?.dataset.quality === quality) &&
              P.visible(button),
          ) || null
        );
      },
    });
  }
  P.bind(document, "click", (event) => {
    const button = event.target.closest("button[data-fish-detail]");
    if (button && P.visible(button)) {
      open(button.dataset.fishDetail, { trigger: button });
    }
  });
  P.register({
    render(snapshot) {
      const target = snapshot.context.entity;
      if (snapshot.context.view !== "prices" || !target) {
        entityId = null;
        return;
      }
      const entity = window.GuidePageContext.entity(target);
      if (entity.kind === "fish" && entity.id !== entityId && open(entity.id)) {
        entityId = entity.id;
      }
    },
    deactivate() {
      entityId = null;
    },
    dispose() {
      entityId = null;
    },
  });
  window.GuideFishDetails = Object.freeze({ open });
})();
