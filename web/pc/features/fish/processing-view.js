// Fish atlas binds the common view to the one fish application/lifecycle.
(() => {
  "use strict";
  const P = window.GuideFishPage;
  const application = P.application();
  const fishById = new Map(
    application.datasets().projectedFish.map((fish) => [fish.id, fish]),
  );
  function openInput(reference, trigger) {
    if (!reference) {
      return false;
    }
    const table = trigger.closest("table");
    const recordId = trigger.closest("tr")?.dataset.recordId;
    return window.GuideItemDetails.open(
      {
        id: "(O)" + reference.itemId,
        quality: reference.quality,
        preserve:
          reference.preserve === null ? null : "(O)" + reference.preserve,
      },
      {
        trigger,
        resolveTrigger() {
          return (
            [...table.querySelectorAll("button[data-atlas-input-id]")].find(
              (value) =>
                value.dataset.atlasInputId === reference.itemId &&
                value.closest("tr")?.dataset.recordId === recordId &&
                !value.closest("[hidden]"),
            ) || null
          );
        },
      },
    );
  }
  function detailActions(reference) {
    if (!reference) {
      return [];
    }
    return reference.fishIds.map((id) => ({
      id,
      label: fishById.get(id).name + " · 来源鱼详情",
      open: (options) =>
        window.GuideFishDetails.open(id, {
          ...options,
          contextLabel:
            reference.label + "的鱼塘产出来源；产物与条件见下方“鱼塘养殖”。",
        }),
    }));
  }
  function openProduct(product, record, trigger) {
    const table = trigger.closest("table");
    return window.GuideItemDetails.open(
      {
        id: "(O)" + product.itemId,
        quality: product.quality,
        preserve: product.preserve === null ? null : "(O)" + product.preserve,
      },
      {
        trigger,
        resolveTrigger() {
          return (
            [...table.querySelectorAll("button[data-atlas-product-id]")].find(
              (value) =>
                value.dataset.atlasProductId === product.itemId &&
                Number(value.dataset.productQuality) === product.quality &&
                (value.dataset.productPreserve || null) === product.preserve &&
                value.dataset.productRole === product.role &&
                value.closest("tr")?.dataset.recordId === record.id &&
                !value.closest("[hidden]"),
            ) || null
          );
        },
      },
    );
  }
  const atlas = window.GuideProcessingAtlas.mount({
    host: document.getElementById("fish-processing-atlas"),
    id: "fish-processing-atlas",
    title: "鱼类加工图鉴",
    catalogue: application.processingCatalogue(),
    page: P,
    getProjection: () =>
      application.processing(P.preferences(), P.conditions()),
    getPreferences: () => P.preferences().atlas,
    commit: (change) => P.changeAtlas(change),
    onInputDetail: openInput,
    onProductDetail: openProduct,
    getDetailActions: detailActions,
  });
  const refresh = () => {
    if (document.getElementById("fish-processing").hidden) {
      atlas.deactivate();
    } else {
      atlas.refresh();
    }
  };
  P.register({
    render: refresh,
    deactivate() {
      atlas.deactivate();
    },
    dispose() {
      atlas.dispose();
    },
  });
  P.watch(refresh);
})();
