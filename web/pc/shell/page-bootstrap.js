(() => {
  "use strict";
  // 外壳在挂载此文档前提供无副作用的上下文。
  // 此入口仅用于嵌入页面，在各领域控制器之前运行。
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
    // 内联脚本抛错后，HTML 解析器仍会继续。
    // 拒绝现有公开投影读取请求，将本文档保持在失败状态，
    // 避免随后运行的领域控制器因上下文缺失而采用默认的全部内容。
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
