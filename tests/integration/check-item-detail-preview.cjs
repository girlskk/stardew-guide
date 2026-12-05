// Real item view and pure model, with explicit domain-query boundary fixtures.
// Geometry and native browser delivery remain frozen-artifact browser checks.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { environment } = require("../helpers/dom-environment.cjs");
const root = path.resolve(__dirname, "../..");
const script = (file) =>
  "<script>" +
  fs.readFileSync(path.join(root, "web/pc", file), "utf8") +
  "</script>";
const tick = () => new Promise((resolve) => setImmediate(resolve));
const plain = (value) => JSON.parse(JSON.stringify(value));
const control = (kind, id, label, more) => ({ kind, id, label, ...more });
function shellFixture(hidden) {
  const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
  const files = [
    "ui/dialog-chrome.js",
    "ui/semantic-columns.js",
    "ui/presentation.js",
    "../../.build/pc/browser-runtime/professions.js",
    "contracts/global-conditions.js",
    "shell/conditions-runtime.js",
    "shell/conditions-panel.js",
    "shell/page-reader.js",
    "contracts/effective-input.js",
    "contracts/page-context.js",
    "features/items/model.js",
    "features/items/descriptor.js",
    "ui/search-text.js",
    "ui/device-picker.js",
    "ui/table-toolbar.js",
    "ui/table-pagination.js",
    "ui/table-sort.js",
    "ui/column-order.js",
    "ui/table-autowidth.js",
    "features/items/directory.js",
    "features/catalogue/model.js",
    "features/catalogue/state.js",
    "features/catalogue/storage.js",
    "features/catalogue/view.js",
    "features/catalogue/runtime.js",
    "features/professions/model.js",
    "features/items/view.js",
  ];
  const modules = [
    "catalogue",
    "crops",
    "processing",
    "fish",
    "animals",
    "cooking",
    "combat",
  ];
  const values = {
    theme_style: "",
    base_style: "",
    global_style: "",
    layout_style: "",
    global_controls: read(
      "pipeline/src/stardew_guide/render/templates/global-controls.html",
    ),
    module_navigation: modules
      .map((id) => '<button data-domain="' + id + '">' + id + "</button>")
      .join(""),
    module_cards: modules
      .map(
        (id) =>
          '<button data-home-domain="' +
          id +
          '" disabled>' +
          id +
          "<span data-home-status></span></button>",
      )
      .join(""),
    ...require("../helpers/item-shell-pages.cjs")(),
    scripts: files.map((file) => read("web/pc/" + file)).join("\n"),
  };
  const html = read(
    "pipeline/src/stardew_guide/render/templates/unified-shell.html",
  ).replace(/\$\{([^}]+)\}/g, (_, key) => {
    assert(Object.hasOwn(values, key), key);
    return values[key];
  });
  const e = environment(html, new Map(), { initialHash: "#/animals/farming" });
  e.context.URL = URL;
  e.context.location.href =
    "file:///C:/Handbook/index.html" +
    (hidden ? "?item-detail-provider=1" : "");
  vm.runInContext(read("web/pc/shell/app.js"), e.context);
  return e;
}
const packet = (e, data, source = e.context.parent) => {
  for (const callback of e.handlers.message || []) {
    callback({ source, data });
  }
};
async function ready(e, kind, profile, seen) {
  await tick();
  const frame = e.doc.getElementById("frame-" + profile + "-" + kind);
  assert(frame, "Current " + kind + " provider");
  const value = (reference) => ({
    status: "ready",
    item: {
      id: reference.id,
      contentPack: "V",
      name: "原生资料",
      description: "明确说明",
    },
    variants: [],
    selectedVariantId: null,
    sections: [],
  });
  frame.contentWindow.GuideItemFacet = {
    describe: (reference) => ({
      status: "ready",
      nativeReference: { kind: "item", id: reference.id },
      detailReference: { kind: "processing-device", id: "12" },
    }),
    query(reference, conditions, preview) {
      seen.push({
        method: "query",
        kind,
        reference: plain(reference),
        conditions: plain(conditions),
        preview: plain(preview),
      });
      return value(reference);
    },
    entity(reference, conditions, preview) {
      seen.push({
        method: "entity",
        kind,
        reference: plain(reference),
        conditions: plain(conditions),
        preview: plain(preview),
      });
      return value(reference);
    },
  };
  packet(
    e,
    { type: "stardew-ready", protocolVersion: 1, kind },
    frame.contentWindow,
  );
  await tick();
  return frame;
}
(async () => {
  {
    const files = [
      "ui/dialog-chrome.js",
      "ui/semantic-columns.js",
      "../../.build/pc/browser-runtime/professions.js",
      "contracts/global-conditions.js",
      "features/items/model.js",
      "features/items/view.js",
    ];
    const e = environment(
      '<html><body><button id="origin">原入口</button>' +
        files.map(script).join("") +
        "</body></html>",
      new Map(),
      { bubbleClicks: true },
    );
    const w = e.context;
    const doc = e.doc;
    const M = w.GuideItemDetailModel;
    const origin = doc.getElementById("origin");
    let focused = origin;
    let writes = 0;
    let active = true;
    let closed = 0;
    let failNext = false;
    let global = w.GuideConditions.defaults();
    const make = doc.createElement.bind(doc);
    const queries = [];
    Object.defineProperty(doc, "activeElement", {
      configurable: true,
      get: () => focused,
    });
    doc.createElement = (...args) => {
      const element = make(...args);
      Object.defineProperty(element, "focus", {
        configurable: true,
        value() {
          focused = this;
        },
      });
      return element;
    };
    w.localStorage = {
      getItem() {
        return null;
      },
      setItem() {
        writes++;
      },
    };
    const variants = [
      {
        id: "pear0",
        label: "原生普通梨",
        quality: 0,
        preserve: "(O)pear",
        flavorLabel: "相同口味名",
      },
      {
        id: "pear2",
        label: "原生金星梨",
        quality: 2,
        preserve: "(O)pear",
        flavorLabel: "相同口味名",
      },
      {
        id: "apple0",
        label: "原生普通苹果",
        quality: 0,
        preserve: "(O)apple",
        flavorLabel: "相同口味名",
      },
    ];
    const view = w.GuideItemDetailView.create({
      isActive: () => active,
      onClose() {
        closed++;
        focused = origin;
      },
      query: async (reference, preview) => {
        const local = M.preview(preview);
        queries.push({
          reference: plain(reference),
          preview: plain(local),
          global: plain(global),
        });
        if (failNext) {
          failNext = false;
          throw new Error("controlled current query failure");
        }
        const parent = reference.id === "(O)parent";
        const selected =
          variants.find((value) => value.id === reference.variantId) ||
          variants[1];
        const controls = parent
          ? [
              control("choice", "preview:growthFertilizerId", "生长肥料", {
                previewKey: "growthFertilizerId",
                value: local.growthFertilizerId,
                options: [
                  { id: "none", label: "无" },
                  { id: "465", label: "生长激素" },
                  { id: "918", label: "顶级生长激素" },
                ],
              }),
              control("profession", "profession:5", "农业学家", {
                professionId: "5",
                checked: local.agriculturist ?? false,
              }),
              ...[
                "morganAnimalGoods",
                "morganAnimalGoodsCurrent",
                "marnieCheese",
              ].map((id) =>
                control("event", "event:" + id, id, {
                  eventId: id,
                  checked: local.events[id] === true,
                }),
              ),
              ...["susanCrafting", "sveBalancedCrafting"].map((key) =>
                control("mechanism", "preview:" + key, key, {
                  previewKey: key,
                  checked: local[key],
                }),
              ),
            ]
          : [];
        const value = {
          status: "ready",
          item: {
            id: reference.id,
            contentPack: "V",
            name: "同名实体",
            description: "原生事实",
          },
          variants: parent ? variants : [],
          selectedVariantId: parent ? selected.id : null,
          sections: [
            {
              id: "native-materials",
              controls,
              title: "真实规则槽位的组件替身",
              facts: [{ label: "原始小数", value: 2.0309 }],
              rows: {
                columns: ["条件", "材料"],
                values: [
                  [
                    "独立规则一",
                    {
                      type: "inline",
                      tokens: [
                        {
                          type: "link",
                          label: "相同材料",
                          reference: {
                            id: "(O)child",
                            quality: 0,
                            preserve: null,
                          },
                        },
                      ],
                    },
                  ],
                  [
                    "独立规则二",
                    {
                      type: "inline",
                      tokens: [
                        {
                          type: "link",
                          label: "相同材料",
                          reference: {
                            id: "(O)child",
                            quality: 0,
                            preserve: null,
                          },
                        },
                      ],
                    },
                  ],
                ],
              },
            },
            ...(parent
              ? [
                  {
                    id: "second-native-rule",
                    title: "另一个原生来源",
                    controls: controls.slice(0, 2),
                    facts: [{ label: "成熟（天）", value: 1 }],
                  },
                ]
              : []),
          ],
        };
        return M.combine(reference, [{ owner: "fixture-domain", value }]);
      },
    });
    const dialog = doc.getElementById("item-detail-dialog");
    const scroller = () => w.GuideDialogChrome.scroller(dialog);
    const input = (id, section = "fixture-domain:native-materials") =>
      doc.querySelector(
        '[data-item-section="' +
          section +
          '"] [data-item-preview-control="' +
          id +
          '"]',
      );
    const change = async (
      id,
      value,
      section = "fixture-domain:native-materials",
    ) => {
      const element = input(id, section);
      assert(element, id);
      element.focus();
      if (element.tagName === "SELECT") {
        element.value = value;
      } else {
        element.checked = value;
      }
      element.dispatchEvent({ type: "change" });
      await tick();
      assert.strictEqual(
        focused,
        input(id, section),
        "Rerender restores the exact section and control occurrence",
      );
    };
    const globalBefore = JSON.stringify(global);
    const hash = w.location.hash;
    assert.equal(
      await view.open({ id: "(O)parent", variantId: "pear2" }),
      true,
    );
    assert.deepEqual(queries.at(-1).preview, plain(M.preview()));
    assert.equal(dialog.dataset.variantId, "pear2");
    assert.equal(input("profession:5").checked, false);
    assert.equal(input("preview:susanCrafting").checked, false);
    assert.equal(
      dialog.querySelector("dd").textContent,
      "2",
      "The actual semantic formatter renders the unchanged raw 2.0309 with at most one decimal",
    );
    for (const element of dialog.querySelectorAll(
      "[data-item-preview-control]",
    )) {
      assert(
        element.closest("[data-item-section]"),
        "Controls belong to the same native result section",
      );
      assert(
        element.closest("[data-item-section]").querySelector("dl,table"),
        "The same section contains the actual result",
      );
    }
    assert.equal(dialog.querySelector("fieldset"), null);
    assert.equal(dialog.querySelector("legend"), null);
    assert(
      !/详情试算条件|仅用于本次详情试算|当前试算：|当前生长效果/.test(
        dialog.textContent,
      ),
    );
    assert.equal(
      doc.querySelectorAll(
        '[data-item-preview-control="preview:growthFertilizerId"]',
      ).length,
      2,
      "Two native sources retain separate control positions",
    );
    scroller().scrollTop = 83;
    await change("preview:growthFertilizerId", "465");
    assert.equal(scroller().scrollTop, 83);
    await change("profession:5", true);
    await change("preview:susanCrafting", true);
    await change("preview:sveBalancedCrafting", true);
    await change("event:morganAnimalGoodsCurrent", true);
    assert.equal(input("event:morganAnimalGoods").checked, true);
    assert.deepEqual(queries.at(-1).preview.events, {
      morganAnimalGoodsCurrent: true,
      morganAnimalGoods: true,
    });
    await change("event:morganAnimalGoods", false);
    assert.equal(input("event:morganAnimalGoodsCurrent").checked, false);
    await change("event:marnieCheese", true);
    await change(
      "preview:growthFertilizerId",
      "918",
      "fixture-domain:second-native-rule",
    );
    assert.equal(input("preview:growthFertilizerId").value, "918");
    assert.equal(
      focused.closest("[data-item-section]").dataset.itemSection,
      "fixture-domain:second-native-rule",
    );
    await change("profession:5", false, "fixture-domain:second-native-rule");
    assert.equal(input("profession:5").checked, false);
    assert.equal(
      focused.closest("[data-item-section]").dataset.itemSection,
      "fixture-domain:second-native-rule",
    );
    const selectedPreview = plain(queries.at(-1).preview);
    const flavor = doc.querySelector("[data-item-flavor]");
    assert.equal(
      flavor.options.length,
      2,
      "Only native flavors, never qualities, are selector options",
    );
    flavor.value = JSON.stringify(["item-flavor", "(O)parent", "(O)apple"]);
    flavor.dispatchEvent({ type: "change" });
    await tick();
    assert.equal(dialog.dataset.variantId, "apple0");
    assert.deepEqual(queries.at(-1).reference, {
      id: "(O)parent",
      variantId: "apple0",
    });
    assert.deepEqual(
      queries.at(-1).preview,
      selectedPreview,
      "Flavor replacement preserves every local preview field",
    );
    const materials = doc.querySelectorAll('[data-item-link-id="(O)child"]');
    assert.equal(materials.length, 2);
    materials[1].focus();
    const location = materials[1].dataset.itemLinkLocation;
    scroller().scrollTop = 61;
    materials[1].click();
    await tick();
    assert.equal(dialog.dataset.itemId, "(O)child");
    assert.deepEqual(
      queries.at(-1).preview,
      plain(M.preview()),
      "A separate child detail starts with explicit local defaults",
    );
    doc.querySelector("[data-item-detail-back]").click();
    await tick();
    assert.equal(dialog.dataset.variantId, "apple0");
    assert.deepEqual(queries.at(-1).preview, selectedPreview);
    assert.equal(scroller().scrollTop, 61);
    assert.equal(
      focused.dataset.itemLinkLocation,
      location,
      "Second native-reference occurrence is not collapsed",
    );
    global = {
      ...global,
      revision: global.revision + 1,
      events: { ...global.events, bearKnowledge: true },
    };
    const conditionBefore = JSON.stringify(global);
    assert.equal(await view.refresh(), true);
    assert.deepEqual(queries.at(-1).preview, selectedPreview);
    assert.equal(
      queries.at(-1).global.events.bearKnowledge,
      true,
      "Refresh obtains the current global snapshot without erasing local choices",
    );
    assert.equal(scroller().scrollTop, 61);
    assert.equal(focused.dataset.itemLinkLocation, location);
    failNext = true;
    assert.equal(await view.refresh(), false);
    assert.equal(
      doc.getElementById("item-detail-title").textContent,
      "资料暂时无法读取",
    );
    const retry = [...dialog.querySelectorAll("button")].find(
      (button) => button.textContent === "重试",
    );
    assert(retry);
    retry.click();
    await tick();
    assert.equal(dialog.dataset.variantId, "apple0");
    assert.deepEqual(
      queries.at(-1).preview,
      selectedPreview,
      "Retry preserves local trial and exact variant",
    );
    assert.equal(scroller().scrollTop, 61);
    assert.equal(JSON.stringify(global), conditionBefore);
    assert.notEqual(
      conditionBefore,
      globalBefore,
      "The fixture explicitly advanced global conditions",
    );
    assert.equal(writes, 0, "No preview action writes global or table storage");
    assert.equal(w.location.hash, hash);
    doc.querySelector("[data-item-detail-close]").click();
    assert.equal(closed, 1);
    assert.strictEqual(focused, origin);
    assert.equal(
      await view.open({ id: "(O)parent", variantId: "pear2" }),
      true,
    );
    assert.deepEqual(
      queries.at(-1).preview,
      plain(M.preview()),
      "Reopening after close starts a new independent session",
    );
    active = false;
    view.deactivate();
    assert.equal(dialog.open, false);
    assert.equal(
      closed,
      1,
      "Deactivation does not invoke an obsolete return callback",
    );
    view.dispose();
    assert.equal(doc.getElementById("item-detail-dialog"), null);
    assert.equal(writes, 0);
  }
  // The actual shell Service forwards local preview separately to every owner.
  {
    const e = shellFixture(false);
    const C = e.context.GuideConditions;
    const M = e.context.GuideItemDetailModel;
    const conditions = C.defaults();
    const local = {
      ...M.preview(),
      growthFertilizerId: "918",
      agriculturist: false,
      susanCrafting: true,
      sveBalancedCrafting: true,
      events: {
        susan: true,
        morganAnimalGoods: true,
        morganAnimalGoodsCurrent: true,
        marnieCheese: true,
      },
    };
    const before = JSON.stringify(e.context.GuideConditionRuntime.selection());
    const seen = [];
    try {
      const pending = e.context.GuideItemDetailService.query(
        { id: "(O)fixture" },
        conditions,
        local,
      );
      for (const kind of ["cooking", "combat", "fish", "animals", "planting"]) {
        await ready(e, kind, "vanilla", seen);
      }
      assert.equal((await pending).status, "ready");
      assert.equal(seen.length, 5);
      for (const call of seen) {
        assert.deepEqual(call.preview, plain(local));
        assert.equal(call.conditions.events.susan, true);
        assert.equal(
          call.conditions.professions.farming.level5,
          null,
          "Growth-only trial does not select a global profession",
        );
      }
      const canonical = e.context.GuideItemDetailService.query(
        { id: "(BC)12" },
        conditions,
        local,
      );
      await ready(e, "processing", "vanilla", seen);
      assert.deepEqual(plain((await canonical).reference), {
        kind: "processing-device",
        id: "12",
      });
      assert.deepEqual(seen.at(-1).preview, plain(local));
      assert.equal(seen.at(-1).method, "entity");
      assert.equal(
        JSON.stringify(e.context.GuideConditionRuntime.selection()),
        before,
      );
      const frameCount = e.doc.querySelectorAll("iframe").length;
      await assert.rejects(
        e.context.GuideItemDetailService.query(
          { id: "(O)fixture" },
          conditions,
          { ...local, events: { morganAnimalGoodsCurrent: true } },
        ),
        /detail preview/,
      );
      assert.equal(e.doc.querySelectorAll("iframe").length, frameCount);
      assert.equal(
        JSON.stringify(conditions),
        JSON.stringify(C.defaults()),
        "The caller global snapshot is not mutated",
      );
    } finally {
      for (const callback of e.handlers.pagehide || []) {
        callback({ persisted: false });
      }
    }
  }
  // The real hidden-host message boundary requires the new preview field.
  {
    const e = shellFixture(true);
    const M = e.context.GuideItemDetailModel;
    const C = e.context.GuideConditions;
    const base = {
      type: "stardew-item-detail-query",
      protocolVersion: 1,
      requestId: "preview",
      reference: { id: "(O)fixture" },
      environment: "modded",
      contentPacks: ["SVE"],
      conditions: C.defaults(),
    };
    const invalid = [
      {},
      { preview: undefined },
      { preview: { growthFertilizerId: "none" } },
      {
        preview: { ...M.preview(), events: { morganAnimalGoodsCurrent: true } },
      },
      { preview: { ...M.preview(), oldEvents: {} } },
    ];
    try {
      for (const [index, shape] of invalid.entries()) {
        const requestId = "invalid:" + index;
        packet(e, { ...base, requestId, ...shape });
        await tick();
        const reply = e.messages.find(
          (message) => message.requestId === requestId,
        );
        assert(reply);
        assert.equal(reply.status, "error");
        assert.equal(reply.result, null);
        assert.match(reply.error, /detail preview/);
      }
      assert.equal(
        e.doc.querySelectorAll("iframe").length,
        0,
        "Old/invalid packet shapes fail before starting a provider",
      );
      const local = {
        ...M.preview(),
        events: {
          morganAnimalGoods: true,
          morganAnimalGoodsCurrent: true,
          marnieCheese: true,
        },
      };
      const seen = [];
      packet(e, { ...base, requestId: "valid-local", preview: local });
      for (const kind of ["cooking", "combat", "fish", "animals", "planting"]) {
        await ready(e, kind, "modded", seen);
      }
      await tick();
      const reply = e.messages.find(
        (message) => message.requestId === "valid-local",
      );
      assert.equal(reply.status, "ready");
      assert.equal(seen.length, 5);
      for (const call of seen) {
        assert.deepEqual(call.preview, plain(local));
      }
      assert(e.doc.body.hidden);
      assert.equal(
        e.doc.getElementById("item-detail-dialog").open,
        false,
        "A hidden query host never opens a second dialog",
      );
    } finally {
      for (const callback of e.handlers.pagehide || []) {
        callback({ persisted: false });
      }
    }
  }
  console.log(
    "PASS item detail preview: PC inline section controls, " +
      "second-source focus and exact lifecycle, real shell query/entity " +
      "transport, strict hidden-host packets, Morgan dependency, no global " +
      "storage or navigation mutation.",
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
