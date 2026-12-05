// DOM transport boundary: read declared inputs once, then resolve pure facts.
(() => {
  "use strict";
  const read = (id) => {
    const element = document.getElementById(id);
    return element ? JSON.parse(element.textContent) : null;
  };
  const catalogue =
    read("planting-catalogue-data") || read("processing-catalogue-data");
  if (!catalogue) {
    throw new TypeError("Crop page requires an explicit current catalogue");
  }
  const context = window.GuideEffectiveInput.create({
    environment: catalogue.profile,
    contentPacks: window.GUIDE_CONTENT_PACKS ?? null,
  });
  window.GuideCropInput = window.GuideCropContentModel.resolve(
    {
      catalogue,
      content: read("crop-content-data"),
      methods: read("planting-method-data"),
      unlocks: read("planting-unlock-data"),
      views: read("crop-view-data"),
      transition: read("season-transition-data") || {},
      registry: read("priority-record-data"),
      index: read("priority-route-index"),
      acquisitions: read("plant-acquisition-data"),
      deviceAcquisition: read("device-acquisition-data"),
      equipment: read("processing-equipment-data"),
    },
    context,
  );
})();
