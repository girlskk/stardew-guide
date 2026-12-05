// Explicit page input adapter. Rules and projections belong to the application.
(() => {
  "use strict";
  const read = (id) => JSON.parse(document.getElementById(id).textContent);
  const P = window.GuideFishPage;
  const facts = {
    fish: read("fish-data"),
    ponds: read("pond-data"),
    sites: read("fishing-sites-data"),
    sources: read("fish-source-data"),
    processing: read("fish-processing-data"),
  };
  const context = window.GuideEffectiveInput.create({
    environment: facts.ponds.snapshot.profile,
    contentPacks: window.GUIDE_CONTENT_PACKS ?? null,
  });
  P.configureApplication({
    input: window.GuideFishContentModel.resolve(facts, context),
  });
  const application = P.application();
  window.GuideFishContent = Object.freeze({
    allows: application.allows,
    partial: application.partial,
    get allFish() {
      return application.datasets().allFish;
    },
    get projectedFish() {
      return application.datasets().projectedFish;
    },
  });
})();
