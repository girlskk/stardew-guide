(() => {
  "use strict";
  // The owning shell supplies inert context before assigning this document.
  // This entry runs before every embedded domain controller, never in reports.
  const kind = document.documentElement.dataset.appKind;
  window.GuidePageStartup.configure({ kind, embedded: true });
  try {
    if (
      ![
        "planting",
        "processing",
        "fish",
        "animals",
        "cooking",
        "combat",
      ].includes(kind)
    ) {
      throw new TypeError("Unknown embedded page kind");
    }
    const context = window.GuidePageContext.parse(
      window.frameElement?.getAttribute("data-guide-page-context"),
    );
    window.GUIDE_CONTENT_PACKS = context.contentPacks;
  } catch (error) {
    // A thrown inline script does not stop the HTML parser. Mark this failed
    // document by refusing the existing public projection read: no later domain
    // controller may turn missing context into its normal all-content default.
    Object.defineProperty(window, "GUIDE_CONTENT_PACKS", {
      configurable: false,
      get() {
        throw error;
      },
    });
    window.GuidePageStartup.fail(error);
    throw error;
  }
})();
