// Full current item view/client scripts with independent transport and DOM surfaces.
// Browser geometry, native focus and file/HTTP delivery remain actual-artifact checks.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { environment } = require("../helpers/dom-environment.cjs");
const root = path.resolve(__dirname, "../..");
const source = (file) => fs.readFileSync(path.join(root, file), "utf8");
const script = (file) => "<script>" + source(file) + "</script>";
const tick = () => new Promise((resolve) => setImmediate(resolve));
const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));
// Native dispatch may checkpoint microtasks between callbacks. Run the real
// registered listeners in order, without advancing timers until bubbling ends.
async function clickWithListenerCheckpoints(e, target) {
  const path = [];
  for (let current = target; current; current = current.parentNode) {
    path.push(current);
  }
  if (path.at(-1) === e.doc) {
    path.push(e.context.window);
  }
  let stopped = false;
  const event = {
    type: "click",
    target,
    bubbles: true,
    preventDefault() {},
    stopPropagation() {
      stopped = true;
    },
    composedPath: () => [...path],
  };
  for (const current of path) {
    for (const callback of [
      ...((current === e.context.window
        ? e.handlers.click
        : current._events?.click) || []),
    ]) {
      callback.call(current, event);
      await Promise.resolve();
      if (stopped) {
        return;
      }
    }
  }
}
const scripts = [
  "web/pc/ui/dialog-chrome.js",
  "web/pc/ui/semantic-columns.js",
  ".build/pc/browser-runtime/professions.js",
  "web/pc/contracts/global-conditions.js",
  "web/pc/features/items/model.js",
  "web/pc/features/items/view.js",
  "web/pc/features/items/client.js",
];
function fixture({ standalone = false } = {}) {
  const e = environment(
    '<html data-guide-profile="modded"><head>' +
      (standalone
        ? '<meta name="guide-handbook" content="../../../../../index.html">'
        : "") +
      '</head><body><button id="origin">相同译名</button><button id="current">当前名称</button>' +
      scripts.slice(0, -1).map(script).join("") +
      `<script>
        window.__active = true;
        window.GuidePage = { isActive: () => window.__active };
        window.GuideConditionRuntime = {
          current: () => window.GuideConditions.defaults(),
        };
        window.GUIDE_CONTENT_PACKS = ["SVE"];
      ` +
      (standalone ? "window.parent=window;" : "") +
      "</script>" +
      script(scripts.at(-1)) +
      "</body></html>",
  );
  e.context.URL = URL;
  e.context.location.href =
    "file:///C:/Handbook/.build/pc/current/modded/outputs/report.html";
  return e;
}
function clock(e) {
  const timers = new Map();
  let next = 0;
  e.context.setTimeout = (callback, delay) => {
    const id = ++next;
    timers.set(id, { callback, delay });
    return id;
  };
  e.context.clearTimeout = (id) => timers.delete(id);
  return {
    timers,
    fire(id) {
      const timer = timers.get(id);
      assert(timer, "A scheduled current timer is required");
      timers.delete(id);
      timer.callback();
    },
  };
}
const packet = (e, source, data) => {
  for (const callback of [...(e.handlers.message || [])]) {
    callback({ source, data });
  }
};
const result = (id, name = id) => ({
  status: "ready",
  reference: { id },
  item: {
    contentPack: "V",
    id,
    name,
    description: "独立事实",
    sourceLabel: "原版",
  },
  variants: [],
  selectedVariantId: null,
  flavors: [],
  selectedFlavorId: null,
  sections: [
    {
      id: "fixture:base",
      title: "基础资料",
      facts: [{ label: "数量", value: 0 }],
    },
  ],
});
function shellFixture(providerMode = false, bubbleClicks = false) {
  const modules = [
    ["catalogue", "综合图鉴"],
    ["crops", "作物"],
    ["processing", "加工"],
    ["fish", "鱼类"],
    ["animals", "动物"],
    ["cooking", "料理"],
    ["combat", "战斗"],
  ];
  const files = [
    "web/pc/ui/dialog-chrome.js",
    "web/pc/ui/semantic-columns.js",
    "web/pc/ui/presentation.js",
    ".build/pc/browser-runtime/professions.js",
    "web/pc/contracts/global-conditions.js",
    "web/pc/shell/conditions-runtime.js",
    "web/pc/shell/conditions-panel.js",
    "web/pc/shell/page-reader.js",
    "web/pc/contracts/effective-input.js",
    "web/pc/contracts/page-context.js",
    "web/pc/features/items/model.js",
    "web/pc/features/items/descriptor.js",
    "web/pc/ui/search-text.js",
    "web/pc/ui/device-picker.js",
    "web/pc/ui/table-toolbar.js",
    "web/pc/ui/table-pagination.js",
    "web/pc/ui/table-sort.js",
    "web/pc/ui/column-order.js",
    "web/pc/ui/table-autowidth.js",
    "web/pc/features/items/directory.js",
    "web/pc/features/catalogue/model.js",
    "web/pc/features/catalogue/state.js",
    "web/pc/features/catalogue/storage.js",
    "web/pc/features/catalogue/view.js",
    "web/pc/features/catalogue/runtime.js",
    "web/pc/features/professions/model.js",
    "web/pc/features/items/view.js",
  ];
  const values = {
    theme_style: "",
    base_style: "",
    global_style: "",
    layout_style: "",
    global_controls: source(
      "pipeline/src/stardew_guide/render/templates/global-controls.html",
    ),
    module_navigation: modules
      .map(
        ([id, label]) =>
          '<button data-domain="' + id + '">' + label + "</button>",
      )
      .join(""),
    module_cards: modules
      .map(
        ([id, label]) =>
          '<button data-home-domain="' +
          id +
          '" disabled>' +
          label +
          "<span data-home-status></span></button>",
      )
      .join(""),
    ...require("../helpers/item-shell-pages.cjs")(),
    scripts: files.map(source).join("\n"),
  };
  const html = source(
    "pipeline/src/stardew_guide/render/templates/unified-shell.html",
  ).replace(/\$\{([^}]+)\}/g, (_, key) => {
    assert(Object.hasOwn(values, key), "Current shell fixture slot " + key);
    return values[key];
  });
  const e = environment(html, new Map(), {
    initialHash: "#/animals/farming",
    bubbleClicks,
  });
  e.context.URL = URL;
  e.context.location.href =
    "file:///C:/Handbook/index.html" +
    (providerMode ? "?item-detail-provider=1" : "");
  vm.runInContext(source("web/pc/shell/app.js"), e.context);
  return e;
}
function standalonePanelFixture() {
  const files = [
    "web/pc/ui/dialog-chrome.js",
    "web/pc/ui/semantic-columns.js",
    ".build/pc/browser-runtime/professions.js",
    "web/pc/contracts/global-conditions.js",
    "web/pc/features/items/model.js",
    "web/pc/features/items/view.js",
  ];
  const html =
    '<html data-guide-profile="vanilla"><head>' +
    '<meta name="guide-handbook" content="../../../candidate/index.html">' +
    "</head><body>" +
    source("pipeline/src/stardew_guide/render/templates/global-controls.html") +
    files.map(script).join("") +
    `<script>
      window.parent = window;
      window.__active = true;
      window.GuidePage = { isActive: () => window.__active };
      window.GUIDE_CONDITION_CONTEXT = {
        mode: "standalone",
        profile: "vanilla",
      };
    </script>` +
    script("web/pc/shell/conditions-runtime.js") +
    script("web/pc/features/items/client.js") +
    script("web/pc/shell/conditions-panel.js") +
    "</body></html>";
  const e = environment(html, new Map(), { bubbleClicks: true });
  e.context.URL = URL;
  e.context.queueMicrotask = queueMicrotask;
  e.context.location.href =
    "file:///C:/Handbook/.build/pc/tmp/fixture/build/vanilla/outputs/report.html";
  return e;
}
async function readyProviders(
  e,
  profile = "vanilla",
  { unavailableBC = false } = {},
) {
  await tick();
  const providers = ["cooking", "combat", "fish", "animals", "planting"].map(
    (kind) => {
      const frame = e.doc.getElementById("frame-" + profile + "-" + kind);
      assert(frame, "Registered " + kind + " provider");
      const sent = frame.__itemTestSent || [];
      if (!frame.__itemTestSent) {
        frame.__itemTestSent = sent;
        frame.contentWindow.postMessage = (value) => sent.push(value);
      }
      frame.contentWindow.GuideItemFacet = {
        query: (reference) =>
          unavailableBC && reference.id.startsWith("(BC)")
            ? { status: "unavailable" }
            : {
                status: "ready",
                item: {
                  contentPack: "V",
                  id: reference.id,
                  name: "相同译名",
                  description: "完整来源",
                  sourceLabel: "原版",
                },
                variants: [],
                selectedVariantId: null,
                flavors: [],
                selectedFlavorId: null,
                sections: [
                  { id: "facts", title: kind, paragraphs: [kind + "关系"] },
                ],
              },
        entity: (reference) => ({
          status: "ready",
          item: {
            contentPack: "V",
            id: reference.id,
            name: "关联实体",
            description: reference.kind,
            sourceLabel: "原版",
          },
          variants: [],
          selectedVariantId: null,
          flavors: [],
          selectedFlavorId: null,
          sections: [
            {
              id: "entity-facts",
              title: reference.kind,
              paragraphs: [reference.id],
            },
          ],
        }),
      };
      packet(e, frame.contentWindow, {
        type: "stardew-ready",
        protocolVersion: 1,
        kind,
      });
      return { frame, sent };
    },
  );
  await tick();
  return providers;
}
async function readyProcessing(e, profile = "vanilla") {
  await tick();
  const frame = e.doc.getElementById("frame-" + profile + "-processing");
  assert(frame, "Registered processing descriptor provider");
  const seen = [];
  const sent = [];
  frame.contentWindow.postMessage = (value) => sent.push(value);
  frame.contentWindow.GuideItemFacet = {
    describe: (reference) => {
      seen.push({
        method: "describe",
        reference: JSON.parse(JSON.stringify(reference)),
      });
      return ["(BC)13", "(BC)154"].includes(reference.id)
        ? {
            status: "ready",
            nativeReference: { kind: "item", id: reference.id },
            detailReference: {
              kind: "processing-device",
              id: reference.id === "(BC)13" ? "13" : "154",
            },
          }
        : { status: "unavailable" };
    },
    entity: (reference) => {
      seen.push({
        method: "entity",
        reference: JSON.parse(JSON.stringify(reference)),
      });
      assert(
        ["13", "154", "Mill"].includes(reference.id),
        "Only exact raw device identities reach entity",
      );
      return {
        status: "ready",
        item: {
          contentPack: "V",
          id: reference.id,
          name: "同名设备",
          sourceLabel: "原版",
        },
        variants: [],
        selectedVariantId: null,
        sections: [
          {
            id: "device",
            title: "设备事实",
            facts: [
              {
                label: "材料",
                value: {
                  type: "inline",
                  tokens: [
                    {
                      type: "link",
                      label: "同名设备",
                      reference: { id: "(BC)13" },
                    },
                  ],
                },
              },
            ],
          },
        ],
      };
    },
  };
  packet(e, frame.contentWindow, {
    type: "stardew-ready",
    protocolVersion: 1,
    kind: "processing",
  });
  await tick();
  return { frame, seen, sent };
}
(async () => {
  // Execute the real condition runtime with current read-only host configuration.
  // Saved values deliberately differ from defaults so a hidden read is observable.
  for (const configuration of [
    { mode: "shell", profile: "vanilla", readOnly: true },
    { mode: "shell", profile: "vanilla", readOnly: false },
    { mode: "standalone", profile: "vanilla", readOnly: false },
  ]) {
    const e = environment(
      "<html><body>" +
        script(".build/pc/browser-runtime/professions.js") +
        "\n" +
        script("web/pc/contracts/global-conditions.js") +
        "</body></html>",
    );
    const C = e.context.GuideConditions;
    const saved = C.selectProfession(
      C.selectProfession(C.defaults(), "farming", 5, "1"),
      "farming",
      10,
      "4",
    );
    saved.revision = 7;
    let value = JSON.stringify(saved);
    let reads = 0;
    let writes = 0;
    let notifications = 0;
    e.context.GUIDE_CONDITION_CONTEXT = configuration;
    e.context.localStorage = {
      getItem(key) {
        assert.equal(key, "stardew-guide-conditions-v1");
        reads++;
        return value;
      },
      setItem(key, next) {
        assert.equal(key, "stardew-guide-conditions-v1");
        writes++;
        value = next;
      },
    };
    vm.runInContext(source("web/pc/shell/conditions-runtime.js"), e.context);
    const runtime = e.context.GuideConditionRuntime;
    runtime.onChange(() => notifications++);
    if (configuration.readOnly) {
      const initial = JSON.stringify(runtime.selection());
      assert.equal(
        reads,
        0,
        "A read-only host does not read the global selection",
      );
      assert.equal(initial, JSON.stringify(C.defaults()));
      assert.equal(
        runtime.update(C.selectAssumption(saved, "coalPrice", 19)),
        false,
      );
      runtime.setContext(["SVE"]);
      for (const callback of e.handlers.pageshow || []) {
        callback({ persisted: true });
      }
      assert.equal(JSON.stringify(runtime.selection()), initial);
      assert.equal(reads, 0);
      assert.equal(writes, 0);
      assert.equal(notifications, 0);
      assert.equal(
        e.handlers.pageshow?.length || 0,
        0,
        "A read-only host registers no persistent BFCache restore callback",
      );
      assert.equal(value, JSON.stringify(saved));
      assert.equal(runtime.isUnsaved(), false);
    } else {
      assert.equal(reads, 1);
      assert.equal(runtime.selection().revision, 7);
      assert.equal(runtime.selection().professions.farming.level10, "4");
      assert.equal(
        runtime.update(
          C.selectAssumption(runtime.selection(), "coalPrice", 19),
        ),
        true,
      );
      assert.equal(writes, 1);
      assert.equal(runtime.selection().revision, 8);
      runtime.setContext(["SVE"]);
      assert.equal(writes, 2);
      assert.equal(runtime.selection().revision, 9);
      for (const callback of e.handlers.pageshow || []) {
        callback({ persisted: false });
      }
      assert.equal(writes, 2);
      for (const callback of e.handlers.pageshow || []) {
        callback({ persisted: true });
      }
      assert.equal(reads, 2);
      assert.equal(writes, 3);
      assert.equal(runtime.selection().revision, 10);
      assert.equal(
        notifications,
        3,
        "Normal shell/report update, context and BFCache behavior is preserved",
      );
    }
  }
  {
    const e = fixture();
    const seen = [];
    const view = e.context.GuideItemDetailView.create({
      query: async (ref) => {
        seen.push(ref);
        return {
          ...result(ref.id),
          acquisitions:
            ref.id === "(O)source"
              ? [
                  {
                    id: "source-native",
                    kind: "machine",
                    label: "同名来源",
                    cost: {
                      type: "inline",
                      tokens: [
                        "已知消耗 ",
                        {
                          type: "link",
                          label: "木材",
                          reference: { id: "(O)388" },
                        },
                      ],
                    },
                    quantity: "1份",
                    condition: "已知条件",
                    links: [
                      {
                        kind: "processing-device",
                        id: "native:A",
                        label: "设备说明",
                      },
                      {
                        kind: "processing-device",
                        id: "native:B",
                        label: "同名来源",
                      },
                    ],
                  },
                ]
              : [],
        };
      },
    });
    await view.open({ id: "(O)source" });
    const row = e.doc.querySelector('[data-acquisition-id="source-native"]');
    const cell = row.cells[0];
    assert.equal(
      cell.querySelectorAll("button").length,
      2,
      "The source name itself links once, while a distinct native device with the same label remains",
    );
    assert.equal(
      cell.querySelector("span"),
      null,
      "No duplicate plain source label is appended",
    );
    assert.equal(
      row.cells[1].querySelector("button").dataset.itemLinkId,
      "(O)388",
    );
    cell.querySelector('[data-item-link-id="native:A"]').click();
    await tick();
    assert.deepEqual(JSON.parse(JSON.stringify(seen.at(-1))), {
      kind: "processing-device",
      id: "native:A",
    });
    view.dispose();
  }
  // Two real requirements may reference one item; returning restores its exact occurrence.
  {
    const e = fixture();
    const make = e.doc.createElement.bind(e.doc);
    let focus = null;
    Object.defineProperty(e.doc, "activeElement", {
      configurable: true,
      get: () => focus,
    });
    e.doc.createElement = (...args) => {
      const node = make(...args);
      Object.defineProperty(node, "focus", {
        configurable: true,
        value: () => {
          focus = node;
        },
      });
      return node;
    };
    const linked = {
      type: "inline",
      tokens: [
        { type: "link", label: "相同材料", reference: { id: "(O)388" } },
        " × 2",
      ],
    };
    const view = e.context.GuideItemDetailView.create({
      query: async (ref) => ({
        ...result(ref.id),
        sections:
          ref.id === "(O)requirements"
            ? [
                {
                  id: "requirements",
                  title: "不同条件",
                  rows: {
                    columns: ["材料", "条件"],
                    values: [
                      [linked, "普通条件"],
                      [linked, "另一条件"],
                    ],
                  },
                },
              ]
            : [{ id: "leaf", title: "材料本体" }],
      }),
    });
    await view.open({ id: "(O)requirements" });
    const buttons = e.doc.querySelectorAll('[data-item-link-id="(O)388"]');
    assert.equal(buttons.length, 2);
    assert.notEqual(
      buttons[0].dataset.itemLinkLocation,
      buttons[1].dataset.itemLinkLocation,
    );
    const location = buttons[1].dataset.itemLinkLocation;
    buttons[1].focus();
    buttons[1].click();
    await tick();
    await tick();
    assert.equal(
      e.doc.getElementById("item-detail-dialog").dataset.itemId,
      "(O)388",
    );
    e.doc.querySelector("[data-item-detail-back]").click();
    await tick();
    await tick();
    assert.equal(
      e.doc.getElementById("item-detail-dialog").dataset.itemId,
      "(O)requirements",
    );
    assert.equal(focus.dataset.itemLinkLocation, location);
    assert.equal(
      e.doc.querySelectorAll('[data-item-link-id="(O)388"]').length,
      2,
    );
    view.dispose();
  }
  // Related entities share the same history; section and full reference disambiguate focus.
  for (const related of [
    { kind: "combat-monster", id: "native:monster" },
    { kind: "fishing-site", id: "Town|River" },
    { kind: "profession", id: "24" },
  ]) {
    const e = fixture();
    const pending = [];
    const origin = e.doc.getElementById("origin");
    const originalHash = e.context.location.hash;
    const make = e.doc.createElement.bind(e.doc);
    let focused = null;
    let closed = 0;
    Object.defineProperty(e.doc, "activeElement", {
      configurable: true,
      get: () => focused,
    });
    Object.defineProperty(origin, "focus", {
      configurable: true,
      value: () => {
        focused = origin;
      },
    });
    e.doc.createElement = (...args) => {
      const node = make(...args);
      Object.defineProperty(node, "focus", {
        configurable: true,
        value: () => {
          focused = node;
        },
      });
      return node;
    };
    const child = { id: "(O)linked", quality: 4 };
    const sectionsA = [
      {
        id: "a:left",
        title: "左关系",
        links: [{ ...related, label: "相同名字" }],
      },
      {
        id: "a:right",
        title: "右关系",
        links: [{ ...related, label: "相同名字" }],
      },
    ];
    const sectionsRelated = [
      {
        id: "r:left",
        title: "左产物",
        links: [
          {
            kind: "item",
            id: child.id,
            label: "同名产物",
            reference: { id: child.id, quality: 4 },
          },
        ],
      },
      {
        id: "r:right",
        title: "右产物",
        links: [
          {
            kind: "item",
            id: child.id,
            label: "同名产物",
            reference: { id: child.id, quality: 0 },
          },
          { kind: "item", id: child.id, label: "同名产物", reference: child },
        ],
      },
    ];
    const graph = (ref) => ({
      ...result(ref.id),
      reference: ref,
      sections: ref.kind
        ? sectionsRelated
        : ref.id === "(O)origin"
          ? sectionsA
          : [
              {
                id: "leaf",
                title: "物品本体",
                facts: [{ label: "明确品质", value: ref.quality }],
              },
            ],
    });
    const view = e.context.GuideItemDetailView.create({
      query: (reference) =>
        new Promise((resolve) => pending.push({ reference, resolve })),
      isActive: () => e.context.__active,
      onClose: () => {
        closed++;
        origin.focus();
      },
    });
    const dialog = e.doc.getElementById("item-detail-dialog");
    const settle = async () => {
      const request = pending.shift();
      assert(request);
      request.resolve(graph(request.reference));
      await tick();
      return JSON.parse(JSON.stringify(request.reference));
    };
    const first = view.open({ id: "(O)origin" });
    await settle();
    await first;
    const relatedButton = e.doc.querySelector(
      '[data-item-section="a:right"] [data-item-link-id]',
    );
    e.context.GuideDialogChrome.scroller(dialog).scrollTop = 81;
    relatedButton.focus();
    relatedButton.click();
    assert.deepEqual(await settle(), related);
    assert.equal(dialog.dataset.entityKind, related.kind);
    assert.equal(e.doc.querySelectorAll("dialog[open]").length, 1);
    const childButton = [
      ...e.doc.querySelectorAll(
        '[data-item-section="r:right"] [data-item-link-id]',
      ),
    ].find(
      (button) => JSON.parse(button.dataset.itemLinkReference).quality === 4,
    );
    e.context.GuideDialogChrome.scroller(dialog).scrollTop = 47;
    childButton.focus();
    childButton.click();
    assert.deepEqual(await settle(), child);
    assert.equal(dialog.dataset.entityKind, "item");
    assert.equal(
      e.context.location.hash,
      originalHash,
      "Related details do not navigate the underlying page",
    );
    e.doc.querySelector("[data-item-detail-back]").click();
    assert.deepEqual(await settle(), related);
    assert.equal(e.context.GuideDialogChrome.scroller(dialog).scrollTop, 47);
    assert.equal(
      focused.closest("[data-item-section]").dataset.itemSection,
      "r:right",
    );
    assert.equal(
      JSON.parse(focused.dataset.itemLinkReference).quality,
      4,
      "Full reference chooses the intended quality, not a same-ID sibling",
    );
    e.doc.querySelector("[data-item-detail-back]").click();
    assert.deepEqual(await settle(), { id: "(O)origin" });
    assert.equal(e.context.GuideDialogChrome.scroller(dialog).scrollTop, 81);
    assert.equal(
      focused.closest("[data-item-section]").dataset.itemSection,
      "a:right",
      "The return chooses the original section among duplicate native links",
    );
    assert.equal(focused.dataset.itemLinkKind, related.kind);
    e.doc.querySelector("[data-item-detail-close]").click();
    assert.equal(closed, 1);
    assert.strictEqual(focused, origin);
    const reopened = view.open({ id: "(O)origin" });
    await settle();
    await reopened;
    e.doc
      .querySelector('[data-item-section="a:right"] [data-item-link-id]')
      .click();
    view.deactivate();
    assert.deepEqual(await settle(), related);
    assert.equal(
      dialog.open,
      false,
      "A late related entity cannot revive canceled history",
    );
    assert.equal(closed, 1);
    view.dispose();
    e.context.GuideItemDetails.dispose();
  }
  // Native BC materials resolve to a canonical device, while the clicked occurrence keeps its original reference.
  {
    const e = fixture();
    const seen = [];
    const origin = e.doc.getElementById("origin");
    const make = e.doc.createElement.bind(e.doc);
    let focused = origin;
    let returned = 0;
    Object.defineProperty(e.doc, "activeElement", {
      configurable: true,
      get: () => focused,
    });
    e.doc.createElement = (...args) => {
      const value = make(...args);
      Object.defineProperty(value, "focus", {
        configurable: true,
        value: () => {
          focused = value;
        },
      });
      return value;
    };
    const raw = { id: "(BC)13" };
    const target = { kind: "processing-device", id: "13" };
    const M = e.context.GuideItemDetailModel;
    const descriptor = {
      status: "ready",
      nativeReference: { kind: "item", id: raw.id },
      detailReference: target,
    };
    const view = e.context.GuideItemDetailView.create({
      query: async (ref) => {
        seen.push(JSON.parse(JSON.stringify(ref)));
        const canonical =
          ref.id === raw.id ? M.resolveReference(ref, descriptor) : ref;
        const sections =
          canonical.id === "(O)origin"
            ? [
                {
                  id: "same-section",
                  title: "两个独立材料条件",
                  rows: {
                    columns: ["材料"],
                    values: [
                      [
                        {
                          type: "inline",
                          tokens: [
                            "条件一 ",
                            { type: "link", label: "熔炉", reference: raw },
                          ],
                        },
                      ],
                      [
                        {
                          type: "inline",
                          tokens: [
                            "条件二 ",
                            { type: "link", label: "熔炉", reference: raw },
                          ],
                        },
                      ],
                    ],
                  },
                },
              ]
            : canonical.kind
              ? [
                  {
                    id: "device-material",
                    title: "材料",
                    rows: {
                      columns: ["材料"],
                      values: [
                        [
                          {
                            type: "inline",
                            tokens: [
                              {
                                type: "link",
                                label: "木材",
                                reference: { id: "(O)388" },
                              },
                            ],
                          },
                        ],
                      ],
                    },
                  },
                ]
              : [];
        return M.combine(canonical, [
          {
            owner: canonical.kind ? "processing" : "cooking",
            value: {
              status: "ready",
              item: { contentPack: "V", id: canonical.id, name: "原生实体" },
              variants: [],
              selectedVariantId: null,
              sections,
            },
          },
        ]);
      },
      onClose: () => {
        returned++;
        focused = origin;
      },
    });
    const dialog = e.doc.getElementById("item-detail-dialog");
    await view.open({ id: "(O)origin" });
    const clicked = e.doc.querySelectorAll('[data-item-link-id="(BC)13"]')[1];
    clicked.focus();
    e.context.GuideDialogChrome.scroller(dialog).scrollTop = 91;
    clicked.click();
    await tick();
    assert.equal(dialog.dataset.entityKind, "processing-device");
    assert.equal(dialog.dataset.itemId, "13");
    assert.deepEqual(seen.at(-1), raw);
    await view.refresh();
    assert.deepEqual(
      seen.at(-1),
      target,
      "Refresh uses the resolved current detail target",
    );
    const material = e.doc.querySelector('[data-item-link-id="(O)388"]');
    material.focus();
    e.context.GuideDialogChrome.scroller(dialog).scrollTop = 37;
    material.click();
    await tick();
    assert.equal(dialog.dataset.entityKind, "item");
    e.doc.querySelector("[data-item-detail-back]").click();
    await tick();
    assert.deepEqual(seen.at(-1), target);
    assert.equal(e.context.GuideDialogChrome.scroller(dialog).scrollTop, 37);
    assert.equal(focused.dataset.itemLinkId, "(O)388");
    e.doc.querySelector("[data-item-detail-back]").click();
    await tick();
    assert.equal(e.context.GuideDialogChrome.scroller(dialog).scrollTop, 91);
    assert.equal(
      focused.dataset.itemLinkLocation,
      "cooking:same-section:row:1:cell:0:token:1",
    );
    assert.deepEqual(JSON.parse(focused.dataset.itemLinkReference), raw);
    e.doc.querySelector("[data-item-detail-close]").click();
    assert.equal(returned, 1);
    assert.strictEqual(focused, origin);
    view.dispose();
    e.context.GuideItemDetails.dispose();
  }
  // The embedded client accepts only its parent and exact request/protocol identity.
  {
    const e = fixture();
    const client = e.context.GuideItemDetails;
    const origin = e.doc.getElementById("origin");
    const current = e.doc.getElementById("current");
    let returned = 0;
    let focused = 0;
    Object.defineProperty(current, "focus", {
      configurable: true,
      value: () => focused++,
    });
    for (const reference of [
      { id: "name" },
      { id: "(O)x", quality: 3 },
      { id: "(O)x", preserve: "raw-id" },
    ]) {
      assert.equal(client.open(reference), false);
    }
    assert.equal(e.messages.length, 0);
    assert(
      client.open(
        { id: "(O)x" },
        { trigger: origin, onReturn: () => returned++ },
      ),
    );
    const first = e.messages.at(-1);
    assert.equal(first.type, "stardew-item-detail-open");
    packet(
      e,
      {},
      {
        type: "stardew-item-detail-closed",
        protocolVersion: 1,
        requestId: first.requestId,
      },
    );
    packet(e, e.context.parent, {
      type: "stardew-item-detail-closed",
      protocolVersion: 2,
      requestId: first.requestId,
    });
    packet(e, e.context.parent, {
      type: "stardew-item-detail-closed",
      protocolVersion: 1,
      requestId: "not-current",
    });
    assert.equal(returned, 0);
    packet(e, e.context.parent, {
      type: "stardew-item-detail-closed",
      protocolVersion: 1,
      requestId: first.requestId,
    });
    assert.equal(returned, 1);
    packet(e, e.context.parent, {
      type: "stardew-item-detail-closed",
      protocolVersion: 1,
      requestId: first.requestId,
    });
    assert.equal(returned, 1, "One request returns once");
    assert(
      client.open(
        { id: "(O)x" },
        { trigger: origin, resolveTrigger: () => current },
      ),
    );
    const second = e.messages.at(-1);
    packet(e, e.context.parent, {
      type: "stardew-item-detail-closed",
      protocolVersion: 1,
      requestId: second.requestId,
    });
    assert.equal(
      focused,
      1,
      "The domain resolves its current native-ID button",
    );
    let oldFocus = 0;
    Object.defineProperty(origin, "focus", {
      configurable: true,
      value: () => oldFocus++,
    });
    assert(
      client.open(
        { id: "(O)x" },
        { trigger: origin, resolveTrigger: () => null },
      ),
    );
    const hidden = e.messages.at(-1);
    packet(e, e.context.parent, {
      type: "stardew-item-detail-closed",
      protocolVersion: 1,
      requestId: hidden.requestId,
    });
    assert.equal(
      oldFocus,
      0,
      "An explicit null resolver cannot focus a hidden obsolete trigger",
    );
    assert(client.open({ id: "(O)x" }, { onReturn: () => returned++ }));
    const canceled = e.messages.at(-1);
    client.deactivate();
    assert.equal(e.messages.at(-1).type, "stardew-item-detail-cancel");
    packet(e, e.context.parent, {
      type: "stardew-item-detail-closed",
      protocolVersion: 1,
      requestId: canceled.requestId,
    });
    assert.equal(returned, 1);
    assert(client.open({ id: "(O)y" }, { onReturn: () => returned++ }));
    const inactive = e.messages.at(-1);
    e.context.__active = false;
    packet(e, e.context.parent, {
      type: "stardew-item-detail-closed",
      protocolVersion: 1,
      requestId: inactive.requestId,
    });
    assert.equal(returned, 1);
    assert.equal(client.open({ id: "(O)z" }), false);
    client.dispose();
    assert.equal(e.handlers.message.length, 0);
    assert.equal(e.handlers.pagehide.length, 0);
    assert.equal(client.open({ id: "(O)x" }), false);
  }
  // A real iframe load failure can be retried with a new host, without navigation.
  {
    const e = fixture({ standalone: true });
    const client = e.context.GuideItemDetails;
    client.open({ id: "(O)retry" });
    const failed = e.doc.querySelector("iframe");
    failed.dispatchEvent({ type: "error" });
    await tick();
    assert.equal(e.doc.querySelector("iframe"), null);
    const retry = [...e.doc.querySelectorAll("#item-detail-body button")].find(
      (button) => button.textContent === "重试",
    );
    assert(retry);
    retry.click();
    const replacement = e.doc.querySelector("iframe");
    assert(replacement && replacement !== failed);
    const sent = [];
    replacement.contentWindow.postMessage = (value) => sent.push(value);
    replacement.dispatchEvent({ type: "load" });
    await tick();
    const query = sent.find(
      (value) => value.type === "stardew-item-detail-query",
    );
    assert.equal(query.reference.id, "(O)retry");
    packet(e, replacement.contentWindow, {
      type: "stardew-item-detail-result",
      protocolVersion: 1,
      requestId: query.requestId,
      status: "unavailable",
      result: { status: "unavailable", reference: query.reference },
    });
    await tick();
    assert.equal(
      e.doc.getElementById("item-detail-title").textContent,
      "资料待补充",
    );
    client.dispose();
  }
  // Standalone reports use the real declared profile and one current session after iframe load.
  {
    const e = fixture({ standalone: true });
    const client = e.context.GuideItemDetails;
    const sent = [];
    let returned = 0;
    assert(client.open({ id: "(O)old" }, { onReturn: () => returned++ }));
    const previous = e.doc.querySelector("iframe");
    assert(previous && previous.hidden);
    previous.contentWindow.postMessage = (value) => sent.push(value);
    assert(client.open({ id: "(O)current" }, { onReturn: () => returned++ }));
    const provider = e.doc.querySelector("iframe");
    assert(provider && provider !== previous);
    assert(!previous.isConnected);
    provider.contentWindow.postMessage = (value) => sent.push(value);
    previous.dispatchEvent({ type: "load" });
    provider.dispatchEvent({ type: "load" });
    await tick();
    const queries = sent.filter(
      (value) => value.type === "stardew-item-detail-query",
    );
    assert.equal(
      queries.length,
      1,
      "A canceled pre-load reference cannot borrow a newer session ID",
    );
    const current = queries[0];
    assert.equal(current.reference.id, "(O)current");
    assert.equal(current.environment, "modded");
    assert.deepEqual(JSON.parse(JSON.stringify(current.contentPacks)), ["SVE"]);
    assert.equal(
      provider.src,
      "file:///C:/Handbook/index.html?item-detail-provider=1",
    );
    packet(
      e,
      {},
      {
        type: "stardew-item-detail-result",
        protocolVersion: 1,
        requestId: current.requestId,
        status: "ready",
        result: result("(O)wrong"),
      },
    );
    await tick();
    assert(
      !e.doc
        .getElementById("item-detail-body")
        .textContent.includes("(O)wrong"),
    );
    packet(e, provider.contentWindow, {
      type: "stardew-item-detail-result",
      protocolVersion: 1,
      requestId: current.requestId,
      status: "ready",
      result: result("(O)current", "当前物品"),
    });
    await tick();
    assert.equal(
      e.doc.getElementById("item-detail-dialog").dataset.itemId,
      "(O)current",
    );
    assert(
      e.doc.getElementById("item-detail-body").textContent.includes("独立事实"),
    );
    e.doc.querySelector("[data-item-detail-close]").click();
    assert.equal(returned, 1);
    assert.equal(e.doc.getElementById("item-detail-dialog").open, false);
    assert(client.open({ id: "(O)late" }, { onReturn: () => returned++ }));
    await tick();
    const late = sent
      .filter((value) => value.type === "stardew-item-detail-query")
      .at(-1);
    client.deactivate();
    packet(e, provider.contentWindow, {
      type: "stardew-item-detail-result",
      protocolVersion: 1,
      requestId: late.requestId,
      status: "ready",
      result: result("(O)late"),
    });
    await tick();
    assert.equal(e.doc.getElementById("item-detail-dialog").open, false);
    assert.equal(returned, 1);
    client.dispose();
    assert.equal(e.doc.querySelector("iframe"), null);
    assert.equal(e.doc.getElementById("item-detail-dialog"), null);
  }
  // A superseded child query cannot tear down the host used by Back or refresh.
  {
    const e = fixture({ standalone: true });
    const client = e.context.GuideItemDetails;
    const time = clock(e);
    const sent = [];
    let conditions = e.context.GuideConditions.defaults();
    e.context.GuideConditionRuntime.current = () => conditions;
    client.open({ id: "(O)388" });
    const host = e.doc.querySelector("iframe");
    host.contentWindow.postMessage = (value) => sent.push(value);
    host.dispatchEvent({ type: "load" });
    await tick();
    const first = sent.at(-1);
    assert.deepEqual(
      JSON.parse(JSON.stringify(first.preview)),
      JSON.parse(JSON.stringify(e.context.GuideItemDetailModel.preview())),
    );
    packet(e, host.contentWindow, {
      type: "stardew-item-detail-result",
      protocolVersion: 1,
      requestId: first.requestId,
      status: "ready",
      result: {
        ...result("(O)388"),
        sections: [
          {
            id: "native-links",
            title: "材料",
            links: [{ kind: "item", id: "(O)390", label: "石头" }],
          },
        ],
      },
    });
    await tick();
    e.doc.querySelector('[data-item-link-id="(O)390"]').click();
    await tick();
    const child = sent.at(-1);
    const childTimer = [...time.timers.entries()][0];
    assert.equal(child.reference.id, "(O)390");
    e.doc.querySelector("[data-item-detail-back]").click();
    await tick();
    const returned = sent.at(-1);
    assert.equal(returned.reference.id, "(O)388");
    assert(
      !time.timers.has(childTimer[0]),
      "Back clears the superseded query timer",
    );
    assert.equal(time.timers.size, 1);
    assert(sent.some((value) => value.type === "stardew-item-detail-cancel"));
    childTimer[1].callback();
    packet(e, host.contentWindow, {
      type: "stardew-item-detail-result",
      protocolVersion: 1,
      requestId: child.requestId,
      status: "ready",
      result: result("(O)390"),
    });
    await tick();
    assert.equal(
      e.doc.querySelector("iframe"),
      host,
      "A queued old timeout cannot remove the current host",
    );
    assert.equal(time.timers.size, 1);
    packet(e, host.contentWindow, {
      type: "stardew-item-detail-result",
      protocolVersion: 1,
      requestId: returned.requestId,
      status: "ready",
      result: result("(O)388", "返回的原物品"),
    });
    await tick();
    assert.equal(
      e.doc.getElementById("item-detail-title").textContent,
      "返回的原物品 · 物品详情",
    );
    assert.equal(time.timers.size, 0);
    const beforeRefresh = client.refresh();
    await tick();
    const oldRefresh = sent.at(-1);
    const oldRefreshTimer = [...time.timers.entries()][0];
    conditions = { ...conditions, revision: conditions.revision + 1 };
    const currentRefresh = client.refresh();
    await tick();
    const current = sent.at(-1);
    assert.equal(current.conditions.revision, conditions.revision);
    assert.notEqual(current.requestId, oldRefresh.requestId);
    assert(!time.timers.has(oldRefreshTimer[0]));
    assert.equal(await beforeRefresh, false);
    oldRefreshTimer[1].callback();
    packet(e, host.contentWindow, {
      type: "stardew-item-detail-result",
      protocolVersion: 1,
      requestId: oldRefresh.requestId,
      status: "ready",
      result: result("(O)388", "旧条件"),
    });
    await tick();
    assert.equal(e.doc.querySelector("iframe"), host);
    assert.equal(time.timers.size, 1);
    packet(e, host.contentWindow, {
      type: "stardew-item-detail-result",
      protocolVersion: 1,
      requestId: current.requestId,
      status: "ready",
      result: result("(O)388", "新条件"),
    });
    assert.equal(await currentRefresh, true);
    assert.equal(
      e.doc.getElementById("item-detail-title").textContent,
      "新条件 · 物品详情",
    );
    assert.equal(time.timers.size, 0);
    client.dispose();
  }
  // Refresh during the shared preparation sends only the latest query and snapshot.
  {
    const e = fixture({ standalone: true });
    const client = e.context.GuideItemDetails;
    const time = clock(e);
    const sent = [];
    let conditions = e.context.GuideConditions.defaults();
    e.context.GuideConditionRuntime.current = () => conditions;
    client.open({ id: "(O)388" });
    const host = e.doc.querySelector("iframe");
    host.contentWindow.postMessage = (value) => sent.push(value);
    conditions = { ...conditions, revision: conditions.revision + 1 };
    const latest = client.refresh();
    assert.equal(e.doc.querySelector("iframe"), host);
    assert.equal(time.timers.size, 1);
    host.dispatchEvent({ type: "load" });
    await tick();
    const queries = sent.filter(
      (value) => value.type === "stardew-item-detail-query",
    );
    assert.equal(queries.length, 1);
    assert.equal(queries[0].conditions.revision, conditions.revision);
    packet(e, host.contentWindow, {
      type: "stardew-item-detail-result",
      protocolVersion: 1,
      requestId: queries[0].requestId,
      status: "ready",
      result: result("(O)388"),
    });
    assert.equal(await latest, true);
    assert.equal(time.timers.size, 0);
    client.dispose();
  }
  // Closing or leaving invalidates an already-running query, including queued callbacks.
  for (const action of ["close", "deactivate", "pagehide", "dispose"]) {
    const e = fixture({ standalone: true });
    const client = e.context.GuideItemDetails;
    const time = clock(e);
    const sent = [];
    let returned = 0;
    client.open({ id: "(O)old-query" }, { onReturn: () => returned++ });
    const host = e.doc.querySelector("iframe");
    host.contentWindow.postMessage = (value) => sent.push(value);
    host.dispatchEvent({ type: "load" });
    await tick();
    const previous = sent.at(-1);
    const lateTimeout = [...time.timers.values()][0].callback;
    if (action === "close") {
      e.doc.querySelector("[data-item-detail-close]").click();
    } else if (action === "pagehide") {
      for (const callback of e.handlers.pagehide) {
        callback({ persisted: true });
      }
    } else {
      client[action]();
    }
    await tick();
    assert.equal(time.timers.size, 0);
    assert.equal(returned, action === "close" ? 1 : 0);
    if (action !== "dispose") {
      client.open({ id: "(O)current-query" });
      await tick();
      const current = sent.at(-1);
      assert.equal(
        e.doc.querySelector("iframe"),
        host,
        "A successfully prepared host remains reusable",
      );
      lateTimeout();
      packet(e, host.contentWindow, {
        type: "stardew-item-detail-result",
        protocolVersion: 1,
        requestId: previous.requestId,
        status: "ready",
        result: result("(O)old-query"),
      });
      await tick();
      assert.equal(e.doc.querySelector("iframe"), host);
      assert.equal(time.timers.size, 1);
      packet(e, host.contentWindow, {
        type: "stardew-item-detail-result",
        protocolVersion: 1,
        requestId: current.requestId,
        status: "ready",
        result: result("(O)current-query"),
      });
      await tick();
      assert.equal(
        e.doc.getElementById("item-detail-dialog").dataset.itemId,
        "(O)current-query",
      );
      client.dispose();
    } else {
      lateTimeout();
      assert.equal(e.doc.querySelector("iframe"), null);
      assert.equal(client.open({ id: "(O)disposed" }), false);
    }
    assert.equal(time.timers.size, 0);
  }
  // A never-loading host and a nonresponding ready host have separate bounded waits.
  {
    const e = fixture({ standalone: true });
    const client = e.context.GuideItemDetails;
    const time = clock(e);
    client.open({ id: "(O)bounded" });
    const first = e.doc.querySelector("iframe");
    const lateLoad = first._events.load[0];
    const lateError = first._events.error[0];
    const preparing = [...time.timers.entries()];
    assert.equal(preparing.length, 1);
    assert.equal(preparing[0][1].delay, 20000);
    assert.equal(
      e.doc.getElementById("item-detail-title").textContent,
      "正在读取资料…",
    );
    time.fire(preparing[0][0]);
    await tick();
    assert.equal(e.doc.querySelector("iframe"), null);
    assert.equal(time.timers.size, 0);
    assert.equal(first._events.load.length, 0);
    assert.equal(first._events.error.length, 0);
    assert.equal(
      e.doc.getElementById("item-detail-title").textContent,
      "资料暂时无法读取",
    );
    [...e.doc.querySelectorAll("#item-detail-body button")]
      .find((button) => button.textContent === "重试")
      .click();
    const replacement = e.doc.querySelector("iframe");
    const sent = [];
    assert(replacement && replacement !== first);
    replacement.contentWindow.postMessage = (value) => sent.push(value);
    lateLoad();
    lateError();
    assert.equal(
      e.doc.querySelector("iframe"),
      replacement,
      "Late events from the retired host cannot remove its replacement",
    );
    replacement.dispatchEvent({ type: "load" });
    await tick();
    assert.equal(replacement._events.load.length, 0);
    assert.equal(replacement._events.error.length, 0);
    const querying = [...time.timers.entries()];
    assert.equal(querying.length, 1);
    assert.equal(querying[0][1].delay, 20000);
    assert(sent.some((value) => value.type === "stardew-item-detail-query"));
    time.fire(querying[0][0]);
    await tick();
    assert.equal(e.doc.querySelector("iframe"), null);
    assert.equal(time.timers.size, 0);
    assert.equal(
      e.doc.getElementById("item-detail-title").textContent,
      "资料暂时无法读取",
    );
    client.dispose();
  }
  // Closing, deactivating, page hiding and releasing cancel a pending preparation once.
  for (const action of ["close", "deactivate", "pagehide", "dispose"]) {
    const e = fixture({ standalone: true });
    const client = e.context.GuideItemDetails;
    const time = clock(e);
    const sent = [];
    let returned = 0;
    client.open({ id: "(O)cancel-loading" }, { onReturn: () => returned++ });
    const previous = e.doc.querySelector("iframe");
    const lateLoad = previous._events.load[0];
    const lateError = previous._events.error[0];
    const lateTimeout = [...time.timers.values()][0].callback;
    previous.contentWindow.postMessage = (value) => sent.push(value);
    if (action === "close") {
      e.doc.querySelector("[data-item-detail-close]").click();
    } else if (action === "pagehide") {
      for (const listener of e.handlers.pagehide) {
        listener({ persisted: true });
      }
    } else {
      if (action === "deactivate") {
        e.context.__active = false;
      }
      client[action]();
    }
    await tick();
    assert.equal(e.doc.querySelector("iframe"), null);
    assert.equal(time.timers.size, 0);
    assert.equal(previous._events.load.length, 0);
    assert.equal(previous._events.error.length, 0);
    assert.equal(returned, action === "close" ? 1 : 0);
    if (action !== "dispose") {
      e.context.__active = true;
      client.open({ id: "(O)replacement" });
      const replacement = e.doc.querySelector("iframe");
      lateLoad();
      lateError();
      lateTimeout();
      await tick();
      assert.equal(e.doc.querySelector("iframe"), replacement);
      assert.equal(time.timers.size, 1);
      assert.equal(
        sent.filter((value) => value.type === "stardew-item-detail-query")
          .length,
        0,
      );
      client.dispose();
    } else {
      lateLoad();
      lateError();
      lateTimeout();
      assert.equal(client.open({ id: "(O)disposed" }), false);
    }
    assert.equal(time.timers.size, 0);
  }
  // View promises may finish in any order; clear/leave/dispose never revive an old entity.
  {
    const e = fixture();
    const pending = [];
    const view = e.context.GuideItemDetailView.create({
      query: (reference) =>
        new Promise((resolve) => pending.push({ reference, resolve })),
      isActive: () => e.context.__active,
    });
    const old = view.open({ id: "(O)first" });
    const current = view.open({ id: "(O)second" });
    pending[1].resolve(result("(O)second", "相同译名"));
    await current;
    pending[0].resolve(result("(O)first", "相同译名"));
    assert.equal(await old, false);
    assert.equal(
      e.doc.getElementById("item-detail-dialog").dataset.itemId,
      "(O)second",
    );
    const variants = [
      {
        id: "q0",
        label: "普通",
        flavorLabel: "原味",
        quality: 0,
        preserve: null,
      },
      {
        id: "q4",
        label: "铱星",
        flavorLabel: "原味",
        quality: 4,
        preserve: null,
      },
    ];
    const unknown = view.open({ id: "(O)unknown", quality: 2 });
    pending.at(-1).resolve({
      ...result("(O)unknown"),
      variants,
      selectedVariantId: null,
      flavors: [
        {
          id: "native:flavor",
          label: "原味",
          preserve: null,
          variantIds: ["q0", "q4"],
        },
      ],
      selectedFlavorId: null,
    });
    await unknown;
    const select = e.doc.querySelector("[data-item-flavor]");
    assert.equal(
      select.value,
      "",
      "Unmatched variants have an explicit empty selection, not first-candidate fallback",
    );
    const late = view.open({ id: "(O)late" });
    view.deactivate();
    pending.at(-1).resolve(result("(O)late"));
    assert.equal(await late, false);
    assert.equal(view.isOpen(), false);
    assert.equal(e.doc.getElementById("item-detail-dialog").open, false);
    const disposed = view.open({ id: "(O)disposed" });
    view.dispose();
    pending.at(-1).resolve(result("(O)disposed"));
    assert.equal(await disposed, false);
    assert.equal(e.doc.getElementById("item-detail-dialog"), null);
    assert.equal(await view.open({ id: "(O)no" }), false);
    e.context.GuideItemDetails.dispose();
  }
  // Same-flavor stars share one option; numeric presentation never changes source values or arbitrary strings.
  {
    const e = fixture();
    const id = "(O)flavored";
    const values = [
      {
        id: "pear0",
        label: "梨普通",
        flavorLabel: "梨",
        quality: 0,
        preserve: "(O)pear",
      },
      {
        id: "pear2",
        label: "梨金星",
        flavorLabel: "梨",
        quality: 2,
        preserve: "(O)pear",
      },
      {
        id: "apple0",
        label: "苹果普通",
        flavorLabel: "苹果",
        quality: 0,
        preserve: "(O)apple",
      },
    ];
    const seen = [];
    const M = e.context.GuideItemDetailModel;
    const facet = {
      status: "ready",
      item: { contentPack: "V", id, name: "果汁", sourceLabel: "原版" },
      variants: values,
      selectedVariantId: "pear0",
      sections: [
        {
          id: "numeric",
          title: "本体",
          facts: [
            { label: "数量", value: 2.0309278350515463 },
            { label: "很小", value: 0.04 },
            { label: "标识", value: "native.123456" },
          ],
          rows: { columns: ["原始数值"], values: [[12.34567], [-0.001]] },
        },
      ],
    };
    const before = JSON.stringify(facet);
    const view = e.context.GuideItemDetailView.create({
      query: async (ref) => {
        seen.push(ref);
        return M.combine(ref, [{ owner: "cooking", value: facet }]);
      },
    });
    await view.open({ id, variantId: "pear2" });
    const select = e.doc.querySelector("[data-item-flavor]");
    assert.equal(select.querySelectorAll("option").length, 2);
    assert.deepEqual(
      [...select.querySelectorAll("option")].map((n) => n.textContent),
      ["梨", "苹果"],
    );
    assert.equal(e.doc.querySelector("[data-item-variant]"), null);
    assert(e.doc.getElementById("item-detail-body").textContent.includes("2"));
    assert.equal(e.doc.querySelector("td").textContent, "12.3");
    assert.equal(e.doc.querySelectorAll("td")[1].textContent, "0");
    assert(
      e.doc
        .getElementById("item-detail-body")
        .textContent.includes("native.123456"),
      "Non-numeric IDs and strings are untouched",
    );
    select.value = JSON.stringify(["item-flavor", id, "(O)apple"]);
    select.dispatchEvent({ type: "change" });
    await tick();
    assert.equal(seen.at(-1).variantId, "apple0");
    assert.equal(JSON.stringify(facet), before);
    view.dispose();
    e.context.GuideItemDetails.dispose();
  }
  // The actual shell resolves registered BC identities through one read-only
  // descriptor and preserves unknown/variant requests.
  // Professions are real shell-owned pure facts and work without an active domain or hidden provider iframe.
  {
    const e = standalonePanelFixture();
    const button = e.doc.querySelector(
      '[data-guide-profession-skill="farming"]',
    );
    const picker = button.closest("details");
    const snapshot = JSON.stringify(
      e.context.GuideConditionRuntime.selection(),
    );
    let focused = 0;
    Object.defineProperty(button, "focus", {
      configurable: true,
      value: () => {
        assert(
          picker.open,
          "Focus is restored only after its original picker is open",
        );
        focused++;
      },
    });
    picker.open = true;
    button.click();
    const host = e.doc.querySelector("iframe");
    assert.equal(
      host.src,
      "file:///C:/Handbook/.build/pc/tmp/fixture/candidate/index.html?item-detail-provider=1",
    );
    const sent = [];
    host.contentWindow.postMessage = (value) => sent.push(value);
    host.dispatchEvent({ type: "load" });
    await tick();
    const query = sent.find(
      (value) => value.type === "stardew-item-detail-query",
    );
    assert.deepEqual(JSON.parse(JSON.stringify(query.reference)), {
      kind: "profession",
      id: "0",
    });
    packet(e, host.contentWindow, {
      type: "stardew-item-detail-result",
      protocolVersion: 1,
      requestId: query.requestId,
      status: "ready",
      result: { ...result("0"), reference: query.reference },
    });
    await tick();
    const dialog = e.doc.getElementById("item-detail-dialog");
    assert(dialog.open);
    await clickWithListenerCheckpoints(
      e,
      e.doc.querySelector("[data-item-detail-close]"),
    );
    assert.equal(
      picker.open,
      false,
      "The native listener checkpoints leave the outside handler after the close callback",
    );
    await nextTask();
    assert.equal(picker.open, true);
    assert.equal(focused, 1);
    assert.equal(
      JSON.stringify(e.context.GuideConditionRuntime.selection()),
      snapshot,
    );
    button.click();
    await tick();
    const next = sent.at(-1);
    packet(e, host.contentWindow, {
      type: "stardew-item-detail-result",
      protocolVersion: 1,
      requestId: next.requestId,
      status: "ready",
      result: { ...result("0"), reference: next.reference },
    });
    await tick();
    await clickWithListenerCheckpoints(
      e,
      e.doc.querySelector("[data-item-detail-close]"),
    );
    e.context.__active = false;
    for (const callback of e.handlers.pagehide || []) {
      callback({ persisted: false });
    }
    await nextTask();
    assert.equal(
      picker.open,
      false,
      "A released report cannot reopen its profession picker",
    );
    assert.equal(focused, 1);
    e.context.GuideItemDetails.dispose();
  }
  {
    const e = shellFixture(false, true);
    const button = e.doc.querySelector(
      '[data-guide-profession-skill="farming"]',
    );
    const picker = button.closest("details");
    const runtime = e.context.GuideConditionRuntime;
    const initial = JSON.stringify(runtime.selection());
    const hash = e.context.location.hash;
    let focused = 0;
    Object.defineProperty(button, "focus", {
      configurable: true,
      value: () => focused++,
    });
    assert(button, "Current profession panel owns a natural details action");
    picker.open = true;
    button.click();
    await tick();
    const dialog = e.doc.getElementById("item-detail-dialog");
    assert.equal(dialog.dataset.entityKind, "profession");
    assert.equal(dialog.dataset.itemId, "0");
    assert.equal(
      JSON.stringify(runtime.selection()),
      initial,
      "Opening profession facts does not select a profession",
    );
    const branch = e.doc.querySelector('[data-item-link-kind="profession"]');
    assert(branch);
    e.context.GuideDialogChrome.scroller(dialog).scrollTop = 46;
    branch.click();
    await tick();
    assert.equal(
      picker.open,
      false,
      "A real modal branch click bubbles to the document outside handler",
    );
    assert.equal(dialog.dataset.entityKind, "profession");
    assert.notEqual(dialog.dataset.itemId, "0");
    e.doc.querySelector("[data-item-detail-back]").click();
    await tick();
    assert.equal(dialog.dataset.itemId, "0");
    assert.equal(e.context.GuideDialogChrome.scroller(dialog).scrollTop, 46);
    await clickWithListenerCheckpoints(
      e,
      e.doc.querySelector("[data-item-detail-close]"),
    );
    assert.equal(
      picker.open,
      false,
      "No microtask may restore the picker before the document outside handler finishes",
    );
    await nextTask();
    assert.equal(
      picker.open,
      true,
      "The original picker is restored after the close event finishes bubbling",
    );
    assert.equal(
      focused,
      1,
      "Closing a shell-owned detail returns to its original panel action",
    );
    assert.equal(e.context.location.hash, hash);
    assert.equal(JSON.stringify(runtime.selection()), initial);
    const C = e.context.GuideConditions;
    runtime.update(
      C.selectProfession(
        C.selectProfession(runtime.selection(), "farming", 5, "1"),
        "farming",
        10,
        "4",
      ),
    );
    const selected = JSON.stringify(runtime.selection());
    assert.equal(button.dataset.guideProfessionDetails, "4");
    button.click();
    await tick();
    assert.equal(dialog.dataset.itemId, "4");
    await clickWithListenerCheckpoints(
      e,
      e.doc.querySelector("[data-item-detail-close]"),
    );
    assert.equal(picker.open, false);
    await nextTask();
    assert.equal(picker.open, true);
    assert.equal(focused, 2);
    assert.equal(JSON.stringify(runtime.selection()), selected);
    button.click();
    await tick();
    await clickWithListenerCheckpoints(
      e,
      e.doc.querySelector("[data-item-detail-close]"),
    );
    for (const callback of e.handlers.pagehide || []) {
      callback({ persisted: true });
    }
    for (const callback of e.handlers.pageshow || []) {
      callback({ persisted: true });
    }
    await nextTask();
    assert.equal(dialog.open, false);
    assert.equal(picker.open, false);
    assert.equal(
      focused,
      2,
      "A queued return from before pagehide cannot revive the picker even after BFCache reactivation",
    );
    for (const callback of e.handlers.pagehide || []) {
      callback({ persisted: false });
    }
  }
  {
    const e = shellFixture();
    const service = e.context.GuideItemDetailService;
    const selection = JSON.stringify(
      e.context.GuideConditionRuntime.selection(),
    );
    const frames = e.doc.querySelectorAll("iframe").length;
    const hash = e.context.location.hash;
    for (let id = 0; id < 30; id++) {
      const ref = { kind: "profession", id: String(id) };
      const value = await service.query(ref);
      assert.deepEqual(JSON.parse(JSON.stringify(value.reference)), ref);
      assert.equal(value.status, "ready");
      assert(
        value.sections.every((section) => section.owner === "professions"),
      );
      assert.equal(value.item.contentPack, "V");
    }
    for (const ref of [
      { kind: "profession", id: "30" },
      { kind: "profession", id: "00" },
      { kind: "profession", id: "1", quality: 0 },
    ]) {
      await assert.rejects(service.query(ref));
    }
    assert.equal(
      JSON.stringify(e.context.GuideConditionRuntime.selection()),
      selection,
    );
    assert.equal(e.doc.querySelectorAll("iframe").length, frames);
    assert.equal(e.context.location.hash, hash);
    for (const callback of e.handlers.pagehide || []) {
      callback({ persisted: false });
    }
    const hidden = shellFixture(true);
    const query = {
      type: "stardew-item-detail-query",
      protocolVersion: 1,
      requestId: "profession-report",
      reference: { kind: "profession", id: "24" },
      environment: "modded",
      contentPacks: ["SVE"],
      conditions: hidden.context.GuideConditions.defaults(),
      preview: hidden.context.GuideItemDetailModel.preview(),
    };
    packet(hidden, hidden.context.parent, query);
    await tick();
    const reply = hidden.messages.find(
      (value) =>
        value.type === "stardew-item-detail-result" &&
        value.requestId === query.requestId,
    );
    assert.equal(reply.status, "ready");
    assert.equal(reply.result.item.name, "战士");
    assert.equal(reply.result.reference.kind, "profession");
    assert.equal(hidden.doc.querySelectorAll("iframe").length, 0);
    assert(hidden.doc.body.hidden);
    for (const callback of hidden.handlers.pagehide || []) {
      callback({ persisted: false });
    }
  }
  {
    const e = shellFixture();
    const service = e.context.GuideItemDetailService;
    const hash = e.context.location.hash;
    const pending = service.query({ id: "(BC)13" });
    const processing = await readyProcessing(e);
    const first = await pending;
    assert.deepEqual(JSON.parse(JSON.stringify(first.reference)), {
      kind: "processing-device",
      id: "13",
    });
    assert.equal(first.sections[0].owner, "processing");
    assert.equal(
      e.doc.getElementById("frame-vanilla-cooking"),
      null,
      "A known device does not query the five ordinary item providers",
    );
    assert.equal(processing.frame.hidden, true);
    assert.equal(
      processing.sent.filter((value) => value.type === "stardew-route").length,
      0,
    );
    for (const input of [
      { id: "(BC)154" },
      { id: "(BC)13", quality: 0, preserve: null },
    ]) {
      assert.equal(
        (await service.query(input)).reference.kind,
        "processing-device",
      );
    }
    assert.deepEqual(
      processing.seen
        .filter((value) => value.method === "entity")
        .map((value) => value.reference.id),
      ["13", "154", "13"],
    );
    const missing = service.query({ id: "(BC)non-production" });
    await readyProviders(e, "vanilla", { unavailableBC: true });
    assert.equal((await missing).status, "unavailable");
    for (const input of [
      { id: "(BC)Mill" },
      { id: "(BC)13", quality: 1 },
      { id: "(BC)13", quality: 2 },
      { id: "(BC)13", quality: 4 },
      { id: "(BC)13", preserve: "(O)388" },
      { id: "(BC)13", variantId: "invented" },
    ]) {
      const value = await service.query(input);
      assert.equal(value.status, "unavailable");
      assert.deepEqual(JSON.parse(JSON.stringify(value.reference)), input);
    }
    assert.equal(
      processing.seen.filter((value) => value.method === "entity").length,
      3,
      "No invalid variant or unknown BC becomes a device",
    );
    assert.equal(
      (await service.query({ id: "(O)13" })).reference.kind,
      undefined,
    );
    assert.equal(
      (await service.query({ kind: "processing-device", id: "Mill" })).reference
        .id,
      "Mill",
    );
    assert.equal(e.context.location.hash, hash);
    for (const callback of e.handlers.pagehide || []) {
      callback({ persisted: false });
    }
  }
  // Shell preparation timeout invalidates the exact unready frame; retry really loads anew.
  {
    const e = shellFixture();
    const service = e.context.GuideItemDetailService;
    const time = clock(e);
    const ref = { kind: "processing-device", id: "13" };
    let processingLoads = 0;
    let completeOldLoad;
    e.context.readGuidePage = (kind) =>
      kind === "processing" && ++processingLoads === 1
        ? new Promise((resolve) => {
            completeOldLoad = resolve;
          })
        : "<main data-current-provider></main>";
    const first = service.query(ref);
    const firstRejected = assert.rejects(first, /提供页准备超时/);
    const second = service.query(ref);
    const secondRejected = assert.rejects(second, /提供页暂不可用/);
    await tick();
    const retired = e.doc.getElementById("frame-vanilla-processing");
    const waiting = [...time.timers.entries()].filter(
      ([, value]) => value.delay === 20000,
    );
    assert.equal(waiting.length, 2);
    assert.equal(processingLoads, 1);
    time.fire(waiting[0][0]);
    await Promise.all([firstRejected, secondRejected]);
    assert.equal(
      [...time.timers.values()].filter((value) => value.delay === 20000).length,
      0,
      "Every waiter for the failed frame is settled",
    );
    const retry = service.query(ref);
    let resolved = false;
    retry.then(() => {
      resolved = true;
    });
    await tick();
    const replacement = e.doc.getElementById("frame-vanilla-processing");
    assert(replacement && replacement !== retired);
    assert(!retired.isConnected);
    assert.equal(
      processingLoads,
      2,
      "Retry performs a new public-provider preparation",
    );
    packet(e, retired.contentWindow, {
      type: "stardew-ready",
      protocolVersion: 1,
      kind: "processing",
    });
    await tick();
    assert.equal(
      resolved,
      false,
      "Ready from the retired frame cannot settle the replacement",
    );
    await readyProcessing(e);
    assert.equal((await retry).status, "ready");
    const entity = replacement.contentWindow.GuideItemFacet.entity;
    waiting[0][1].callback();
    waiting[1][1].callback();
    completeOldLoad("<main data-retired-provider></main>");
    await tick();
    assert.equal(e.doc.getElementById("frame-vanilla-processing"), replacement);
    assert(!replacement.srcdoc.includes("data-retired-provider"));
    assert.equal((await service.query(ref)).status, "ready");
    delete replacement.contentWindow.GuideItemFacet.entity;
    const missing = service.query(ref);
    const missingRejected = assert.rejects(missing, /提供页准备超时/);
    const missingTimer = [...time.timers.entries()].find(
      ([, value]) => value.delay === 20000,
    );
    time.fire(missingTimer[0]);
    await missingRejected;
    replacement.contentWindow.GuideItemFacet.entity = entity;
    assert.equal((await service.query(ref)).status, "ready");
    assert.equal(
      e.doc.getElementById("frame-vanilla-processing"),
      replacement,
      "A method timeout must not discard an already-ready provider",
    );
    assert.equal(processingLoads, 2);
    for (const callback of e.handlers.pagehide || []) {
      callback({ persisted: false });
    }
  }
  // Both standalone transports use the same canonical resolution and cancel a
  // pending descriptor without resurrecting the modal.
  {
    const e = fixture({ standalone: true });
    const client = e.context.GuideItemDetails;
    const original = { id: "(BC)13", quality: 0, preserve: null };
    const origin = e.doc.getElementById("origin");
    const seen = [];
    const sent = [];
    let focused = 0;
    Object.defineProperty(origin, "focus", {
      configurable: true,
      value: () => focused++,
    });
    client.open(original, {
      trigger: origin,
      resolveTrigger: (reference) => {
        seen.push(JSON.parse(JSON.stringify(reference)));
        return origin;
      },
    });
    const host = e.doc.querySelector("iframe");
    host.contentWindow.postMessage = (value) => sent.push(value);
    host.dispatchEvent({ type: "load" });
    await tick();
    const query = sent.find(
      (value) => value.type === "stardew-item-detail-query",
    );
    const canonical = { kind: "processing-device", id: "13" };
    assert.deepEqual(JSON.parse(JSON.stringify(query.reference)), original);
    packet(e, host.contentWindow, {
      type: "stardew-item-detail-result",
      protocolVersion: 1,
      requestId: query.requestId,
      status: "ready",
      result: { ...result("13"), reference: canonical },
    });
    await tick();
    assert.equal(
      e.doc.getElementById("item-detail-dialog").dataset.entityKind,
      "processing-device",
    );
    e.doc.querySelector("[data-item-detail-close]").click();
    assert.deepEqual(seen, [original]);
    assert.equal(focused, 1);
    client.dispose();
    const hidden = shellFixture(true);
    const request = {
      type: "stardew-item-detail-query",
      protocolVersion: 1,
      requestId: "native-bc-report",
      reference: { id: "(BC)154" },
      environment: "modded",
      contentPacks: ["SVE"],
      conditions: hidden.context.GuideConditions.defaults(),
      preview: hidden.context.GuideItemDetailModel.preview(),
    };
    packet(hidden, hidden.context.parent, request);
    const provider = await readyProcessing(hidden, "modded");
    const reply = hidden.messages.find(
      (value) =>
        value.type === "stardew-item-detail-result" &&
        value.requestId === request.requestId,
    );
    assert(reply);
    assert.deepEqual(JSON.parse(JSON.stringify(reply.result.reference)), {
      kind: "processing-device",
      id: "154",
    });
    assert(provider.frame.hidden);
    assert(hidden.doc.body.hidden);
    for (const callback of hidden.handlers.pagehide || []) {
      callback({ persisted: false });
    }
    const canceled = shellFixture(true);
    const late = {
      ...request,
      requestId: "late-bc-report",
      environment: "vanilla",
      contentPacks: null,
    };
    packet(canceled, canceled.context.parent, late);
    packet(canceled, canceled.context.parent, {
      type: "stardew-item-detail-cancel",
      protocolVersion: 1,
      requestId: late.requestId,
    });
    await readyProcessing(canceled);
    assert.equal(
      canceled.messages.filter(
        (value) =>
          value.type === "stardew-item-detail-result" &&
          value.requestId === late.requestId,
      ).length,
      0,
    );
    for (const callback of canceled.handlers.pagehide || []) {
      callback({ persisted: false });
    }
  }
  // The actual shell prepares only public providers; no hidden page activation or DOM reading.
  {
    const e = shellFixture();
    await tick();
    const origin = e.doc.getElementById("frame-vanilla-animals");
    const sent = [];
    origin.__itemTestSent = sent;
    origin.contentWindow.postMessage = (value) => sent.push(value);
    packet(e, origin.contentWindow, {
      type: "stardew-ready",
      protocolVersion: 1,
      kind: "animals",
    });
    packet(
      e,
      {},
      {
        type: "stardew-item-detail-open",
        protocolVersion: 1,
        requestId: "spoof",
        reference: { id: "(O)x" },
      },
    );
    assert.equal(e.doc.getElementById("item-detail-dialog").open, false);
    packet(e, origin.contentWindow, {
      type: "stardew-item-detail-open",
      protocolVersion: 1,
      requestId: "owned",
      reference: { id: "(O)x" },
    });
    const providers = await readyProviders(e);
    assert(e.doc.getElementById("item-detail-dialog").open);
    assert.deepEqual(
      [...e.doc.querySelectorAll("[data-item-section]")].map(
        (node) => node.dataset.itemSection,
      ),
      [
        "cooking:facts",
        "combat:facts",
        "fish:facts",
        "animals:facts",
        "planting:facts",
      ],
    );
    for (const { frame, sent: messages } of providers) {
      if (frame !== origin) {
        assert(frame.hidden);
        assert.equal(
          messages.filter((value) => value.type === "stardew-route").length,
          0,
          "A hidden provider never receives navigation",
        );
      }
    }
    for (const kind of [
      "combat-monster",
      "combat-location",
      "combat-operation",
      "combat-skill",
    ]) {
      const related = await e.context.GuideItemDetailService.query({
        kind,
        id: "native:related",
      });
      assert.equal(related.sections.length, 1);
      assert.equal(related.sections[0].owner, "combat");
      assert.equal(related.sections[0].title, kind);
      assert.equal(e.context.location.hash, "#/animals/farming");
    }
    const animal = await e.context.GuideItemDetailService.query({
      kind: "animal",
      id: "native:animal",
    });
    assert.equal(animal.sections[0].owner, "animals");
    assert.equal(animal.sections[0].title, "animal");
    const site = await e.context.GuideItemDetailService.query({
      kind: "fishing-site",
      id: "Town|River",
    });
    assert.equal(site.sections[0].owner, "fish");
    assert.equal(site.sections[0].title, "fishing-site");
    assert.equal(e.context.location.hash, "#/animals/farming");
    await assert.rejects(
      e.context.GuideItemDetailService.query({
        kind: "fishing-site",
        id: "Town|River",
        quality: 0,
      }),
    );
    const pendingDevice = e.context.GuideItemDetailService.query({
      kind: "processing-device",
      id: "native-device",
    });
    await tick();
    const deviceFrame = e.doc.getElementById("frame-vanilla-processing");
    assert(deviceFrame?.hidden, "An entity-only provider remains inactive");
    deviceFrame.contentWindow.GuideItemFacet = {
      entity: (reference) => ({
        status: "ready",
        item: {
          contentPack: "V",
          id: reference.id,
          name: "独立设备",
          description: "",
          sourceLabel: "原版",
        },
        variants: [],
        selectedVariantId: null,
        sections: [{ id: "device", title: "设备事实" }],
      }),
    };
    packet(e, deviceFrame.contentWindow, {
      type: "stardew-ready",
      protocolVersion: 1,
      kind: "processing",
    });
    const device = await pendingDevice;
    assert.equal(device.sections[0].owner, "processing");
    assert.equal(device.sections[0].title, "设备事实");
    assert.equal(e.context.location.hash, "#/animals/farming");

    e.doc.querySelector("[data-item-detail-close]").click();
    assert.equal(
      sent.filter((value) => value.type === "stardew-item-detail-closed")
        .length,
      1,
    );
    packet(e, origin.contentWindow, {
      type: "stardew-item-detail-open",
      protocolVersion: 1,
      requestId: "leave",
      reference: { id: "(O)x" },
    });
    for (const callback of e.handlers.pagehide || []) {
      callback({ persisted: true });
    }
    assert.equal(
      e.doc.getElementById("item-detail-dialog").open,
      false,
      "BFCache pagehide deactivates the top-level item view",
    );
    for (const callback of e.handlers.pagehide || []) {
      callback({ persisted: false });
    }
    assert.equal(
      e.doc.getElementById("item-detail-dialog"),
      null,
      "Final pagehide releases the item view",
    );
  }
  {
    const e = shellFixture(true);
    const query = {
      type: "stardew-item-detail-query",
      protocolVersion: 1,
      requestId: "report",
      reference: { id: "(O)x" },
      environment: "modded",
      contentPacks: ["SVE"],
      conditions: e.context.GuideConditions.defaults(),
      preview: e.context.GuideItemDetailModel.preview(),
    };
    packet(e, {}, query);
    assert.equal(e.doc.querySelectorAll("iframe").length, 0);
    packet(e, e.context.parent, query);
    const providers = await readyProviders(e, "modded");
    assert.equal(
      e.messages
        .filter((value) => value.type === "stardew-item-detail-result")
        .at(-1).requestId,
      "report",
    );
    assert.equal(e.messages.at(-1).result.sections.length, 5);
    assert(providers.every(({ frame }) => frame.hidden));
    assert(
      e.doc.body.hidden,
      "Standalone item hosts do not display a navigation page",
    );
    for (const callback of e.handlers.pagehide || []) {
      callback({ persisted: false });
    }
  }
  {
    const e = shellFixture();
    const pending = e.context.GuideItemDetailService.query({
      id: "(O)pending",
    });
    let rejected = false;
    pending.catch(() => {
      rejected = true;
    });
    for (const callback of e.handlers.pagehide || []) {
      callback({ persisted: true });
    }
    await tick();
    assert(
      rejected,
      "Provider waiters reject immediately on BFCache deactivation",
    );
    for (const callback of e.handlers.pagehide || []) {
      callback({ persisted: false });
    }
  }
  {
    const e = shellFixture();
    const pending = e.context.GuideItemDetailService.query({ id: "(BC)13" });
    let rejected = false;
    pending.catch(() => {
      rejected = true;
    });
    for (const callback of e.handlers.pagehide || []) {
      callback({ persisted: true });
    }
    await tick();
    assert(
      rejected,
      "A pending native descriptor also rejects on BFCache deactivation",
    );
    assert.equal(e.doc.getElementById("item-detail-dialog").open, false);
    for (const callback of e.handlers.pagehide || []) {
      callback({ persisted: false });
    }
  }
  {
    const e = shellFixture(true);
    const query = {
      type: "stardew-item-detail-query",
      protocolVersion: 1,
      requestId: "canceled-report",
      reference: { id: "(O)pending" },
      environment: "vanilla",
      contentPacks: null,
      conditions: e.context.GuideConditions.defaults(),
      preview: e.context.GuideItemDetailModel.preview(),
    };
    packet(e, e.context.parent, query);
    packet(e, e.context.parent, {
      type: "stardew-item-detail-cancel",
      protocolVersion: 1,
      requestId: query.requestId,
    });
    await readyProviders(e);
    assert.equal(
      e.messages.filter(
        (value) =>
          value.type === "stardew-item-detail-result" &&
          value.requestId === query.requestId,
      ).length,
      0,
      "A canceled report request receives no late public-provider result",
    );
    for (const callback of e.handlers.pagehide || []) {
      callback({ persisted: false });
    }
  }
  console.log(
    "PASS item view/client/shell: source and protocol validation, " +
      "qualified native IDs, complete public providers, stale query " +
      "cancellation, standalone environment, explicit variants, owned focus " +
      "resolution, single modal return, inactive/disposed/BFCache rejection.",
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
