// One indexed help area per domain; calculations and source-detail dialogs stay local.
(() => {
  "use strict";
  let controller = null;
  let disposed = false;
  const node = (tag, text) => {
    const element = document.createElement(tag);
    if (text) {
      element.textContent = text;
    }
    return element;
  };
  const active = () => !disposed && !!window.GuidePage?.isActive();
  window.initGuideHelp = (kind) => {
    if (disposed || window.GuidePage?.isDisposed()) {
      return null;
    }
    let root = document.getElementById(
      kind === "processing" ? "priority-help" : "guide-data-info",
    );
    if (!root) {
      return null;
    }
    if (
      root.dataset.role !== "guide-help" ||
      root.dataset.guideHelpDomain !== kind
    ) {
      throw new Error("Invalid explicit help host");
    }
    if (controller) {
      return controller;
    }
    if (!window.GuidePage) {
      throw new Error("Help requires the page lifecycle before initialization");
    }
    let cards = [...root.children].filter(
      (card) => card.tagName === "DETAILS" && card.dataset.helpTopic,
    );
    const topics = new Set();
    const releases = [];
    const links = [];
    const previews = [];
    const sectionHeadings = [];
    const sections = new Map();
    const sectionLabels = {
      rules: "使用与计算",
      conditions: "条件与操作",
      reference: "补充说明",
    };
    let intro = root.querySelector(".guide-help-intro");
    if (!intro) {
      throw new Error("Help requires explicit reading priorities");
    }
    let tools = node("div");
    tools.className = "guide-help-tools";
    let search = node("input");
    search.type = "search";
    search.placeholder = "搜索说明：成本、耗时、事件…";
    search.setAttribute("aria-label", "搜索数据说明");
    tools.append(search);
    let index = node("nav");
    index.className = "guide-help-index";
    index.setAttribute("aria-label", "数据说明目录");
    let empty = node("p", "没有找到相应说明，请换一个关键词。");
    empty.className = "guide-help-empty";
    empty.setAttribute("role", "status");
    empty.hidden = true;
    let terms = null;
    const bind = (target, type, callback) => {
      const handler = (event) => {
        if (active()) {
          callback(event);
        } else {
          event.preventDefault();
        }
      };
      target.addEventListener(type, handler);
      releases.push(() => target.removeEventListener(type, handler));
    };
    function filter() {
      terms ??= cards.map((card) => card.textContent.toLowerCase());
      const query = search.value.trim().toLowerCase();
      let shown = 0;
      cards.forEach((card, position) => {
        card.hidden = !!query && !terms[position].includes(query);
        card.open = !!query && !card.hidden;
        if (!card.hidden) {
          shown++;
        }
      });
      empty.hidden = shown > 0;
      intro.hidden = !!query;
      for (const [section, heading] of sections) {
        heading.hidden = !cards.some(
          (card) => card.dataset.helpSection === section && !card.hidden,
        );
      }
    }
    function open(topic) {
      if (!active()) {
        return false;
      }
      if (search.value) {
        search.value = "";
        filter();
      }
      const card = cards.find((value) => value.dataset.helpTopic === topic);
      if (!card) {
        return false;
      }
      card.hidden = false;
      card.open = true;
      card.querySelector("summary").focus();
      card.scrollIntoView?.({ block: "start" });
      return true;
    }
    for (const card of cards) {
      const topic = card.dataset.helpTopic;
      const section = card.dataset.helpSection;
      const label = card.dataset.helpLabel;
      const description = card.dataset.helpDescription;
      if (topics.has(topic)) {
        throw new Error("Duplicate explicit help topic: " + topic);
      }
      if (!Object.hasOwn(sectionLabels, section) || !label || !description) {
        throw new Error("Missing explicit help presentation: " + topic);
      }
      topics.add(topic);
      card.id = "guide-topic-" + topic;
      if (!sections.has(section)) {
        const heading = node("h3", sectionLabels[section]);
        heading.className = "guide-help-section-title";
        card.before(heading);
        sections.set(section, heading);
        sectionHeadings.push(heading);
      }
      const preview = node("span", description);
      preview.className = "guide-help-topic-preview";
      card.querySelector("summary").append(preview);
      previews.push(preview);
      const link = node("a", label);
      link.href = "#" + card.id;
      bind(link, "click", (event) => {
        event.preventDefault();
        open(topic);
      });
      index.append(link);
      links.push(link);
    }
    for (const link of intro.querySelectorAll(
      "[data-guide-help-overview-topic]",
    )) {
      const topic = link.dataset.guideHelpOverviewTopic;
      if (!topics.has(topic)) {
        throw new Error("Unknown help priority topic: " + topic);
      }
      bind(link, "click", (event) => {
        event.preventDefault();
        open(topic);
      });
      links.push(link);
    }
    bind(search, "input", filter);
    intro.after(tools, index, empty);
    function dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      while (releases.length) {
        releases.pop()();
      }
      search.disabled = true;
      for (const link of links) {
        link.removeAttribute("href");
      }
      tools.remove();
      index.remove();
      empty.remove();
      for (const preview of previews) {
        preview.remove();
      }
      for (const heading of sectionHeadings) {
        heading.remove();
      }
      links.length = 0;
      previews.length = 0;
      sectionHeadings.length = 0;
      sections.clear();
      cards.length = 0;
      topics.clear();
      terms = null;
      root = cards = search = tools = index = empty = intro = null;
      controller = null;
    }
    controller = Object.freeze({ open, dispose });
    window.GuidePage.registerCleanup(dispose);
    return controller;
  };
  window.openGuideHelp = (topic) => controller?.open(topic) ?? false;
})();
