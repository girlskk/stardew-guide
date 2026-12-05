// Execute complete current help and lifecycle sources against explicit hosts.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { environment } = require("../helpers/dom-environment.cjs");
const W = path.resolve(__dirname, "../..");
const script = (relative) =>
  "<script>" + fs.readFileSync(path.join(W, relative), "utf8") + "</script>";
const boot = `<script>
    window.GUIDE_CONTENT_PACKS = ["MC"];
    window.helpSubscriptions = 0;
    window.GuidePage = window.GuidePageLifecycle.create({
      readPreferences: () => ({}),
      savePreferences: () => true,
      readConditions: () => ({ revision: 1 }),
      normalizeConditions: (value) => value,
      subscribeConditions: () => {
        window.helpSubscriptions++;
        return () => window.helpSubscriptions--;
      },
    });
    window.GuidePage.init();
  </script>`;
for (const kind of ["planting", "fish", "animals", "cooking", "processing"]) {
  const rootId = kind === "processing" ? "priority-help" : "guide-data-info";
  const root =
    '<section id="' +
    rootId +
    '" data-role="guide-help" data-guide-help-domain="' +
    kind +
    ('" aria-label="数据说明"><div class="guide-help-intro"><p>' +
      "Explicit reading priorities</p>" +
      '<a href="#guide-topic-costs" data-guide-help-overview-topic="costs">' +
      "查看说明</a></div>" +
      '<details data-help-topic="time" data-help-section="rules" ' +
      'data-help-label="耗时" data-help-description="设备占用与单批等待">' +
      "<summary>耗时</summary><p>timingterm</p></details>" +
      '<details data-help-topic="costs" data-help-section="rules" ' +
      'data-help-label="成本" data-help-description="主原料与辅料成本">' +
      '<summary>成本</summary><div id="rule-fragment">costterm' +
      '<span class="modded-only">profile-specific rule</span></div></details>' +
      "</section>");
  const page =
    '<html data-app-kind="' +
    kind +
    '"><body><main>' +
    (kind === "animals"
      ? '<section id="animal-info">' + root + "</section>"
      : root) +
    "</main>" +
    script("web/pc/platform/page-lifecycle.js") +
    boot +
    script("web/pc/ui/guide-help.js") +
    "</body></html>";
  const { doc, context: w } = environment(page);
  const help = doc.getElementById(rootId);
  const parent = help.parentElement;
  const fragment = doc.querySelector("#rule-fragment");
  const fragmentParent = fragment.parentElement;
  const first = w.initGuideHelp(kind);
  const second = w.initGuideHelp(kind);
  assert.equal(first, second, "Initialization is idempotent");
  assert.equal(
    help.parentElement,
    parent,
    "Help is already in its final parent",
  );
  assert.equal(
    fragment.parentElement,
    fragmentParent,
    "Explicit source nodes are never moved",
  );
  assert.equal(doc.querySelectorAll(".guide-help-tools").length, 1);
  assert.equal(doc.querySelectorAll(".guide-help-index").length, 1);
  assert.equal(help.querySelectorAll(".guide-help-topic-preview").length, 2);
  assert.equal(help.querySelectorAll(".guide-help-section-title").length, 1);
  assert.equal(
    help.querySelector(".guide-help-intro").parentElement,
    help,
    "Reading priorities share the same explicit root",
  );
  assert.equal(
    doc.querySelectorAll(".modded-only").length,
    1,
    "Help controller does not remove profile content",
  );
  const search = doc.querySelector(".guide-help-tools input");
  const links = [...doc.querySelectorAll(".guide-help-index a")];
  const cards = [...help.querySelectorAll("details[data-help-topic]")];
  const sources = cards.find((card) => card.dataset.helpTopic === "costs");
  const empty = doc.querySelector(".guide-help-empty");
  assert.equal(
    w.openGuideHelp("costs"),
    false,
    "Inactive help ignores public actions",
  );
  let prevented = false;
  links[0].dispatchEvent({
    type: "click",
    preventDefault() {
      prevented = true;
    },
  });
  assert(prevented, "Inactive retained links cannot navigate");
  w.GuidePage.activate({ view: "info" });
  assert.equal(w.openGuideHelp("costs"), true);
  assert(sources.open);
  search.value = "nothing-matches";
  search.dispatchEvent({ type: "input", preventDefault() {} });
  assert(cards.every((card) => card.hidden));
  assert.equal(empty.hidden, false);
  assert(help.querySelector(".guide-help-intro").hidden);
  assert(help.querySelector(".guide-help-section-title").hidden);
  assert.equal(w.openGuideHelp("costs"), true);
  assert.equal(search.value, "");
  assert.equal(empty.hidden, true);
  assert(sources.open);
  assert.equal(help.querySelector(".guide-help-intro").hidden, false);
  assert.equal(help.querySelector(".guide-help-section-title").hidden, false);
  help.querySelector('[data-guide-help-overview-topic="costs"]').click();
  assert(sources.open, "Priority links use the same public topic action");
  search.value = "timingterm";
  search.dispatchEvent({ type: "input", preventDefault() {} });
  assert(cards.find((card) => card.dataset.helpTopic === "time").open);
  assert(sources.hidden);
  const snapshot = cards.map((card) => ({
    hidden: card.hidden,
    open: card.open,
  }));
  w.GuidePage.deactivate();
  search.value = "costterm";
  search.dispatchEvent({ type: "input", preventDefault() {} });
  assert.deepEqual(
    cards.map((card) => ({ hidden: card.hidden, open: card.open })),
    snapshot,
    "Inactive search does not draw",
  );
  w.GuidePage.activate({ view: "info" });
  assert.equal(w.initGuideHelp(kind), first);
  assert.equal(doc.querySelectorAll(".guide-help-tools").length, 1);
  w.GuidePage.dispose();
  assert.equal(w.helpSubscriptions, 0);
  assert.equal(w.openGuideHelp("costs"), false);
  assert.equal(first.open("costs"), false);
  assert.equal(w.initGuideHelp(kind), null);
  assert(search.disabled);
  assert(links.every((link) => !link.hasAttribute("href")));
  assert.equal(search._events.input.length, 0);
  assert(links.every((link) => link._events.click.length === 0));
  const after = cards.map((card) => ({ hidden: card.hidden, open: card.open }));
  search.dispatchEvent({ type: "input", preventDefault() {} });
  for (const link of links) {
    link.click();
  }
  assert.deepEqual(
    cards.map((card) => ({ hidden: card.hidden, open: card.open })),
    after,
    "Disposed retained controls cannot draw",
  );
  assert.equal(help.parentElement, parent);
  assert.equal(fragment.parentElement, fragmentParent);
  assert.equal(doc.querySelectorAll(".guide-help-tools").length, 0);
  assert.equal(help.querySelectorAll(".guide-help-topic-preview").length, 0);
  assert.equal(help.querySelectorAll(".guide-help-section-title").length, 0);
  assert.equal(
    help.querySelector("[data-guide-help-overview-topic]").hasAttribute("href"),
    false,
    "Disposed reading-priority links cannot navigate",
  );
}
const absent = environment(
  "<html><body><main></main>" +
    script("web/pc/platform/page-lifecycle.js") +
    boot +
    script("web/pc/ui/guide-help.js") +
    "</body></html>",
);
assert.equal(
  absent.context.initGuideHelp("processing"),
  null,
  "An absent explicit help host is not fabricated",
);
assert.equal(absent.context.openGuideHelp("costs"), false);
console.log(
  "PASS help: five explicit domain hosts, reading priorities and short " +
    "topic metadata, rule identity, idempotent initialization, " +
    "search/topic actions, inactive guards and full lifecycle cleanup",
);
