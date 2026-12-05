const WORK = require("node:path").resolve(__dirname, "../..");
// Actual published plain HTML shell; no source overlays, browser or network.
const fs = require("fs");

const assert = require("assert");
const path = require("path");
const {
  readHandbook,
  extractTemplateHosts,
} = require("../helpers/read-handbook.cjs");
const { source, rawPayload, profiles } = readHandbook(
  process.env.GUIDE_CHECK_CANDIDATE || path.join(WORK, "index.html"),
);
const { createEnvironment } = require("../helpers/dom-environment.cjs");

const pointerLayoutQuery = /@media[^{}]*\(\s*(?:any-)?pointer\s*:/i;
const retiredPhoneHelp =
  /PC与手机共用结果|手机(?:通过筛选面板|在规划面板|中只修改当前筛选草稿)/;
assert(!pointerLayoutQuery.test(source), "PC shell layout uses width");
for (const [scene, profile] of Object.entries(profiles)) {
  for (const [name, html] of Object.entries(profile.pages)) {
    assert(
      !pointerLayoutQuery.test(html),
      `${scene}/${name} layout uses width`,
    );
    assert(!retiredPhoneHelp.test(html), `${scene}/${name} uses desktop help`);
  }
}

let reads = 0;
function makeEnvironment({
  failFirst = false,
  initialHash = "#/crops/planting/spring",
} = {}) {
  const app = createEnvironment({ initialHash })(source);
  const read = app.context.readGuidePage;
  let attempts = 0;
  const readHosts = [];
  app.context.readGuidePage = (kind, descriptor) => {
    reads++;
    attempts++;
    readHosts.push(
      Object.entries(rawPayload.profiles)
        .map(([scene, profile]) => [scene + "/" + kind, profile.inputs[kind]])
        .find(
          ([, page]) => JSON.stringify(page) === JSON.stringify(descriptor),
        )?.[0],
    );
    if (failFirst && attempts === 1) {
      throw new Error("Injected page read failure");
    }
    return read(kind, descriptor);
  };
  app.readAttempts = () => attempts;
  app.readHosts = () => [...readHosts];
  return app;
}
async function waitFor(test, label) {
  const deadline = Date.now() + 15000;
  while (!test()) {
    if (Date.now() > deadline) {
      throw new Error("Timed out waiting for " + label);
    }
    await new Promise((resolve) => setImmediate(resolve));
  }
}
function selectPacks(app, all) {
  app.doc.getElementById(all ? "app-mod-all" : "app-mod-none").click();
  app.doc.getElementById("app-mod-apply").click();
}
// Independent source fixture only. Compose the current declared template and
// complete controllers once; accepted page hosts are inert inputs, never a
// claim that the new source was tested as a newly generated artifact.
function currentSourceEnvironment() {
  const read = (relative) => fs.readFileSync(path.join(WORK, relative), "utf8");
  const scripts = [
    "web/pc/ui/dialog-chrome.js",
    "web/pc/ui/presentation.js",
    ".build/pc/browser-runtime/professions.js",
    "web/pc/contracts/global-conditions.js",
    "web/pc/shell/conditions-runtime.js",
    "web/pc/shell/conditions-panel.js",
    "web/pc/shell/page-reader.js",
    "web/pc/contracts/page-context.js",
    "web/pc/contracts/effective-input.js",
    "web/pc/features/items/model.js",
    "web/pc/features/items/descriptor.js",
    "web/pc/features/items/directory.js",
    "web/pc/features/professions/model.js",
    "web/pc/ui/search-text.js",
    "web/pc/ui/device-picker.js",
    "web/pc/ui/table-toolbar.js",
    "web/pc/ui/table-pagination.js",
    "web/pc/ui/table-sort.js",
    "web/pc/ui/column-order.js",
    "web/pc/ui/table-autowidth.js",
    "web/pc/features/catalogue/model.js",
    "web/pc/features/catalogue/state.js",
    "web/pc/features/catalogue/storage.js",
    "web/pc/features/catalogue/view.js",
    "web/pc/features/catalogue/runtime.js",
    "web/pc/features/items/view.js",
  ];
  const observe = `
    (() => {
      const original = window.GuidePageContext;
      window.__sourceRouteEntityCalls = [];
      window.GuidePageContext = Object.freeze({
        ...original,
        entityFromHash(hash, domain, view) {
          window.__sourceRouteEntityCalls.push({ hash, domain, view });
          return original.entityFromHash(hash, domain, view);
        },
      });
    })();
  `;
  const moduleEntries = [
    ["catalogue", "综合图鉴"],
    ["crops", "作物"],
    ["processing", "加工"],
    ["fish", "鱼类"],
    ["animals", "动物"],
    ["cooking", "料理"],
    ["combat", "战斗"],
  ];
  const fixtureIcon = "data:image/png;base64,iVBORw0KGgo=";
  const values = {
    theme_style: "",
    base_style: "",
    global_style: "",
    layout_style: "",
    global_controls: read(
      "pipeline/src/stardew_guide/render/templates/global-controls.html",
    ),
    module_navigation: moduleEntries
      .map(
        ([id, label]) =>
          '<button type="button" data-domain="' +
          id +
          '" aria-label="' +
          label +
          '"><img src="' +
          fixtureIcon +
          '" alt=""></button>',
      )
      .join(""),
    module_cards: moduleEntries
      .map(
        ([id, label]) =>
          '<button type="button" data-home-domain="' +
          id +
          '" data-load-state="waiting"><img src="' +
          fixtureIcon +
          '" alt=""><span>' +
          label +
          "</span><span data-home-status>等待加载</span></button>",
      )
      .join(""),
    catalogue_payload: JSON.stringify({
      profiles: { vanilla: [], modded: [] },
    }),
    payload: JSON.stringify(rawPayload).replace(/</g, "\\u003c"),
    initial_page_templates: extractTemplateHosts(source)
      .map((host) => host.markup)
      .join(""),
    page_templates: "",
    scripts: [...scripts.map(read), observe, read("web/pc/shell/app.js")].join(
      "\n",
    ),
  };
  const html = read(
    "pipeline/src/stardew_guide/render/templates/unified-shell.html",
  ).replace(/\$\{([^}]+)\}/g, (_, name) => {
    assert(Object.hasOwn(values, name), "Declared template slot " + name);
    return values[name];
  });
  return createEnvironment({
    initialHash: "#/crops/planting/spring",
  })(html);
}
// Exercise the real tab callbacks without dispatching a route change.
function tabTargets(app) {
  const original = app.context.location.hash;
  return [...app.doc.getElementById("app-tabs").querySelectorAll("button")].map(
    (button) => {
      button.click();
      const target = app.context.location.hash;
      app.context.location.hash = original;
      return target;
    },
  );
}
async function seasonNavigationChecks(app) {
  const d = app.doc;
  const get = (id) => d.getElementById(id);
  const packets = new Map();
  const hashchange = () => {
    for (const fn of app.handlers.hashchange || []) {
      fn();
    }
  };
  const expectTargets = (season) => {
    const targets = tabTargets(app);
    assert.equal(targets.length, 6);
    assert(
      targets.every((hash) => hash.endsWith("/" + season)),
      "Every explicit crop menu target uses remembered legal " + season,
    );
  };
  async function finish(kind, view, season = "spring", entity = null) {
    await waitFor(
      () =>
        get("frame-vanilla-" + kind)?.srcdoc === profiles.vanilla.pages[kind],
      "season navigation " + kind,
    );
    const frame = get("frame-vanilla-" + kind);
    if (!packets.has(frame)) {
      const sent = [];
      packets.set(frame, sent);
      frame.contentWindow.postMessage = (message) => sent.push(message);
      frame.contentWindow.GuidePage = {
        deactivate() {},
        dispose() {},
        activate() {
          assert.fail("Shell never directly activates its child");
        },
      };
    }
    for (const fn of app.handlers.message || []) {
      fn({
        source: frame.contentWindow,
        data: { type: "stardew-ready", protocolVersion: 1, kind },
      });
    }
    const last = packets
      .get(frame)
      .filter((message) => message.type === "stardew-route")
      .at(-1);
    assert.deepEqual(last, {
      type: "stardew-route",
      protocolVersion: 1,
      view,
      season,
      topic: "",
      entity,
    });
    assert(!frame.hidden);
    return last;
  }
  async function visit(hash, kind, view, season = "spring", entity = null) {
    app.context.location.hash = hash;
    hashchange();
    return finish(kind, view, season, entity);
  }
  expectTargets("spring");
  await finish("planting", "planting");
  await visit("#/processing", "processing", "devices");
  assert.equal(
    get("app-tabs").querySelector("button").textContent,
    "设备图鉴",
    "The first processing view is the default equipment catalogue",
  );
  for (const season of ["winter", "all"]) {
    for (const [domain, view, returnView] of [
      ["fish", "prices", "planting"],
      ["animals", "farming", "year"],
      ["cooking", "catalogue", "woody"],
    ]) {
      await visit("#/crops/planting/" + season, "planting", "planting", season);
      expectTargets(season);
      await visit("#/" + domain + "/" + view, domain, view);
      assert(
        tabTargets(app).every((hash) => hash.startsWith("#/" + domain + "/")),
        "A module offers only its own child routes",
      );
      get("app-home-link").click();
      app.context.location.hash = get("app-home-link").getAttribute("href");
      hashchange();
      assert(!get("app-home").hidden);
      d.querySelector('[data-home-domain="crops"]').click();
      hashchange();
      await finish("planting", "planting", season);
      expectTargets(season);
      const hash = "#/crops/" + returnView + "/" + season;
      const index = tabTargets(app).indexOf(hash);
      const target = get("app-tabs").querySelectorAll("button")[index];
      assert(target);
      target.click();
      assert.equal(app.context.location.hash, hash);
      hashchange();
      await finish("planting", returnView, season);
      await visit("#/" + domain + "/" + view, domain, view);
      d.querySelector('[data-domain="crops"]').click();
      assert.equal(
        app.context.location.hash,
        hash,
        "PC category return keeps its full existing route",
      );
      hashchange();
      await finish("planting", returnView, season);
    }
  }
  for (const season of ["winter", "all"]) {
    await visit(
      "#/processing/crops/" + season,
      "processing",
      "processing",
      season,
    );
    assert.deepEqual(
      [...get("app-tabs").querySelectorAll("button")].map(
        (node) => node.textContent,
      ),
      [
        "设备图鉴",
        "作物加工图鉴",
        "动物产物加工图鉴",
        "鱼类加工图鉴",
        "加工说明",
      ],
    );
    const processingTargets = tabTargets(app);
    assert.deepEqual(
      processingTargets,
      ["devices", "crops", "animals", "fish", "info"].map(
        (view) => "#/processing/" + view + "/" + season,
      ),
    );
    await visit(
      "#/processing/animals/" + season,
      "animals",
      "catalogue",
      season,
    );
    await visit("#/processing/fish/" + season, "fish", "processing", season);
    await visit(
      "#/processing/devices/" + season,
      "processing",
      "devices",
      season,
    );
    await visit("#/processing/info/" + season, "processing", "info", season);
    await visit("#/fish/prices", "fish", "prices");
    d.querySelector('[data-domain="processing"]').click();
    assert.equal(app.context.location.hash, "#/processing/info/" + season);
    hashchange();
    await finish("processing", "info", season);
  }
  const product = { kind: "product", id: "184" };
  const productHash = "#/animals/products?entity=product&id=184";
  await visit(productHash, "animals", "products", "spring", product);
  await visit("#/animals/products", "animals", "products", "spring", null);
  assert.equal(
    app.context.GuidePageContext.entityHash(product),
    productHash,
    "Native product links use the current animal module route",
  );
  assert.equal(
    app.context.GuidePageContext.entityFromHash(
      "#/processing/animals?entity=product&id=184",
      "processing",
      "animals",
    ),
    null,
    "Atlas navigation does not restore a product planner entity",
  );
  await visit("#/crops/planting/invalid-season", "planting", "planting");
  expectTargets("spring");
  await visit("#/fish/prices", "fish", "prices");
  assert(tabTargets(app).every((hash) => hash.startsWith("#/fish/")));
  const entity = { kind: "fish", id: "native id/中文?#%🐟" };
  const hash = "#/fish/prices?entity=fish&id=" + encodeURIComponent(entity.id);
  await visit(hash, "fish", "prices", "spring", entity);
  await visit("#/animals/farming", "animals", "farming");
  assert(tabTargets(app).every((hash) => hash.startsWith("#/animals/")));
  if (app.context.__sourceRouteEntityCalls) {
    const calls = app.context.__sourceRouteEntityCalls;
    assert(
      calls.some(
        (call) =>
          call.hash === hash &&
          call.domain === "fish" &&
          call.view === "prices",
      ),
      "The remembered explicit hash, not the current animal location, reaches entity parsing",
    );
    assert(
      calls.some(
        (call) =>
          call.hash === "#/crops/planting/winter" &&
          call.domain === "crops" &&
          call.view === "planting",
      ),
    );
  }
  d.querySelector('[data-domain="fish"]').click();
  assert.equal(
    app.context.location.hash,
    hash,
    "PC category return retains native entity query",
  );
  hashchange();
  await finish("fish", "prices", "spring", entity);
  for (const fn of app.handlers.pagehide || []) {
    fn({ persisted: false });
  }
}
async function main() {
  const app = makeEnvironment();
  const d = app.doc;
  const get = (id) => d.getElementById(id);
  const loaded = (profile, kind) =>
    waitFor(
      () =>
        get("frame-" + profile + "-" + kind)?.srcdoc ===
        profiles[profile].pages[kind],
      profile + "/" + kind,
    );
  assert(get("app-mod-picker"));
  assert(!get("app-environment"), "retired environment select remains absent");
  const initial = get("frame-vanilla-planting");
  assert(initial.hidden, "A new document remains hidden before ready");
  await loaded("vanilla", "planting");
  assert.equal(reads, 1, "initial requested frame only");
  assert(
    initial.hidden,
    "Installing srcdoc does not expose an unready document",
  );
  for (const fn of app.handlers.hashchange || []) {
    fn();
  }
  assert(initial.hidden, "Rendering the pending current route keeps it hidden");
  assert.equal(reads, 1);
  assert.deepEqual(
    JSON.parse(
      get("frame-vanilla-planting").getAttribute("data-guide-page-context"),
    ),
    { schemaVersion: 1, contentPacks: null },
    "Complete pages receive explicit inert context without changing their source",
  );
  for (const fn of app.handlers.message || []) {
    fn({
      source: initial.contentWindow,
      data: { type: "stardew-ready", protocolVersion: 1, kind: "planting" },
    });
  }
  assert(!initial.hidden);
  assert(get("app-loading").hidden);
  const vanillaInputs = Object.values(
    rawPayload.profiles.vanilla.inputs.planting.values,
  );
  const waitingHosts = Object.values(
    rawPayload.profiles.modded.inputs.planting.values,
  )
    .filter((id) => !vanillaInputs.includes(id))
    .slice(0, 2)
    .map(get);
  assert(waitingHosts.length);
  for (const node of waitingHosts) {
    node.remove();
  }
  d.readyState = "loading";
  const beforeMod = reads;
  selectPacks(app, true);
  selectPacks(app, true);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(reads, beforeMod, "Unparsed streamed hosts wait before reading");
  for (const node of waitingHosts) {
    d.body.append(node);
  }
  d.readyState = "interactive";
  for (const fn of d._events?.DOMContentLoaded || []) {
    fn({ type: "DOMContentLoaded", target: d });
  }
  assert(get("frame-vanilla-planting").hidden);
  const event = (id, value) => {
    const input = d.querySelector('[data-guide-event="' + id + '"]');
    input.checked = value;
    input.dispatchEvent({ type: "change" });
  };
  event("susan", true);
  const tier5 = d.querySelector('select[data-skill="farming"][data-tier="5"]');
  const tier10 = d.querySelector(
    'select[data-skill="farming"][data-tier="10"]',
  );
  app.change(tier5, "1");
  app.change(tier10, "4");
  event("bearKnowledge", true);
  await loaded("modded", "planting");
  assert(
    get("frame-modded-planting").hidden,
    "A newly installed current frame remains hidden until valid ready",
  );
  const stale = get("frame-vanilla-planting");
  const stalePackets = [];
  stale.contentWindow = {
    postMessage: (message) => stalePackets.push(message),
  };
  for (const fn of app.handlers.message || []) {
    fn({
      source: stale.contentWindow,
      data: { type: "stardew-ready", protocolVersion: 1, kind: "planting" },
    });
  }
  assert(stale.hidden);
  assert.equal(stalePackets.length, 0);
  assert(
    !get("app-loading").hidden,
    "A noncurrent ready frame remains hidden and cannot dismiss active loading",
  );
  const latest = get("frame-modded-planting");
  const sent = [];
  assert(latest.hidden);
  latest.contentWindow = {
    postMessage: (message) => {
      assert(
        !latest.hidden,
        "Only the ready current frame is shown before its ordered messages",
      );
      sent.push(message);
    },
    GuidePage: {
      activate() {
        assert.fail("The parent cannot activate a child directly");
      },
      updateConditions() {
        assert.fail("The parent cannot update a child directly");
      },
      deactivate() {},
      dispose() {},
    },
  };
  for (const fn of app.handlers.message || []) {
    fn({
      source: latest.contentWindow,
      data: { type: "stardew-ready", protocolVersion: 1, kind: "fish" },
    });
  }
  assert(
    !get("app-loading").hidden,
    "wrong ready kind cannot activate a frame",
  );
  for (const fn of app.handlers.message || []) {
    fn({
      source: latest.contentWindow,
      data: { type: "stardew-ready", kind: "planting" },
    });
  }
  assert(!get("app-loading").hidden, "unversioned ready is rejected");
  for (const fn of app.handlers.message || []) {
    fn({
      source: latest.contentWindow,
      data: { type: "stardew-ready", protocolVersion: 1, kind: "planting" },
    });
  }
  assert(!latest.hidden);
  assert.deepEqual(
    sent.map((message) => message.type),
    ["stardew-conditions", "stardew-route"],
  );
  const message = sent[0];
  assert.equal(
    message.schemaVersion,
    app.context.GuideConditions.schemaVersion,
  );
  assert.equal(message.revision, message.conditions.revision);
  assert.equal(
    message.revision,
    app.context.GuideConditionRuntime.current().revision,
  );
  assert.equal(message.conditions.professions.farming.level10, "4");
  assert.equal(message.conditions.events.bearKnowledge, true);
  assert.deepEqual(sent[1], {
    type: "stardew-route",
    protocolVersion: 1,
    view: "planting",
    season: "spring",
    topic: "",
    entity: null,
  });
  assert.equal(
    reads - beforeMod,
    1,
    "one read per base frame, in-flight reuse included",
  );
  const beforeEvent = reads;
  event("susan", false);
  event("susan", true);
  assert.equal(get("frame-modded-planting"), latest);
  assert.equal(
    reads,
    beforeEvent,
    "Event changes recompute in the current frame without reading another page",
  );
  assert.deepEqual(
    sent.slice(-2).map((message) => message.conditions.events.susan),
    [false, true],
  );
  assert(
    !get("frame-modded_susan-planting"),
    "No separate Susan frame is created",
  );
  for (const domain of ["fish", "animals", "cooking", "crops"]) {
    d.querySelector('[data-domain="' + domain + '"]').click();
    for (const fn of app.handlers.hashchange || []) {
      fn();
    }
    await loaded("modded", domain === "crops" ? "planting" : domain);
    if (domain === "cooking") {
      assert.deepEqual(
        [...get("app-tabs").querySelectorAll("button")].map(
          (node) => node.textContent,
        ),
        ["料理图鉴", "原料反查", "搭配查询", "数据说明"],
        "Cooking has exactly its four current PC entries",
      );
      assert.deepEqual(
        tabTargets(app),
        [
          "#/cooking/catalogue",
          "#/cooking/ingredients",
          "#/cooking/pairing",
          "#/cooking/info",
        ],
        "The desktop tabs use the current native cooking routes",
      );
    }
  }
  const cached = reads;
  selectPacks(app, false);
  await loaded("vanilla", "planting");
  assert.equal(reads, cached);
  assert(!get("frame-vanilla-planting").hidden);
  assert(
    get("app-profession-picker") &&
      get("app-event-picker") &&
      get("app-assumption-picker"),
  );
  assert.equal(
    JSON.parse(app.storage.get("stardew-guide-environment-v3")).contentPacks
      .length,
    0,
  );
  assert.equal(
    app.context.window.GuideConditionRuntime.selection().professions.farming
      .level10,
    "4",
    "environment switching keeps current legal global professions",
  );
  const professionPicker = get("app-profession-picker");
  const effect5 = professionPicker.querySelector(
    '[data-profession-effect="farming:5"]',
  );
  const effect10 = professionPicker.querySelector(
    '[data-profession-effect="farming:10"]',
  );
  assert(
    !get("app-profession-details") &&
      !app.context.GuideConditionsPanel.mountSummary,
    "External profession summary and its owner are retired",
  );
  assert.deepEqual(
    [...professionPicker.querySelectorAll("[data-selected-profession]")].map(
      (node) => node.dataset.selectedProfession,
    ),
    ["1", "4"],
  );
  assert.equal(
    effect5.textContent,
    app.context.GuideConditions.professionEffects["1"],
  );
  assert.equal(
    effect10.textContent,
    app.context.GuideConditions.professionEffects["4"],
  );
  assert(!effect5.hidden && !effect10.hidden);
  assert.equal(
    effect10.previousElementSibling.querySelector("select"),
    tier10,
    "Selected effect is directly below its own labelled control",
  );
  assert.equal(
    [...tier10.options].find((option) => option.value === "4").textContent,
    "工匠",
  );
  assert(!tier10.hasAttribute("title"));
  assert.equal(tier10.getAttribute("aria-describedby"), effect10.id);
  assert(
    professionPicker.querySelector('[data-profession-effect="fishing:5"]')
      .hidden,
  );
  await lifecycleChecks(app, loaded);
  await failureChecks();
  await bootstrapChecks();
  await seasonNavigationChecks(makeEnvironment());
  await homeChecks();
  console.log(
    "PASS: published plain shell lazy reads, explicit inert context, " +
      "in-flight reuse, global switching, source identity, cached frames, " +
      "lifecycle activation/deactivation/disposal, startup rejection, " +
      "fresh-frame retry, and remembered legal crop seasons/native entity/PC " +
      "return",
  );
}
async function lifecycleChecks(app, loaded) {
  const d = app.doc;
  const counts = {
    activate: 0,
    update: 0,
    deactivate: 0,
    dispose: 0,
    sizingDispose: 0,
  };
  const domain = (id) => {
    d.querySelector('[data-domain="' + id + '"]').click();
    for (const fn of app.handlers.hashchange || []) {
      fn();
    }
  };
  domain("animals");
  await loaded("vanilla", "animals");
  const frame = d.getElementById("frame-vanilla-animals");
  const packets = [];
  assert(frame.hidden);
  frame.contentWindow = {
    postMessage(message) {
      assert(!frame.hidden);
      packets.push(message);
    },
    GuidePage: {
      activate() {
        counts.activate++;
      },
      updateConditions() {
        counts.update++;
      },
      deactivate() {
        counts.deactivate++;
      },
      dispose() {
        assert.fail("The shell releases the whole startup instance");
      },
    },
    GuidePageStartup: {
      dispose() {
        counts.dispose++;
      },
    },
    ReportTableSizing: {
      dispose() {
        counts.sizingDispose++;
      },
    },
  };
  for (const fn of app.handlers.message || []) {
    fn({
      source: frame.contentWindow,
      data: { type: "stardew-ready", protocolVersion: 1, kind: "animals" },
    });
  }
  assert(!frame.hidden);
  assert.deepEqual(
    packets.map((message) => message.type),
    ["stardew-conditions", "stardew-route"],
  );
  assert.equal(packets[1].view, "farming");
  assert.equal(counts.activate, 0);
  assert.equal(counts.update, 0);
  domain("crops");
  assert.equal(counts.deactivate, 1);
  const R = app.context.GuideConditionRuntime;
  const C = app.context.GuideConditions;
  R.update(C.selectAssumption(R.selection(), "coalPrice", 37));
  assert.equal(
    packets.length,
    2,
    "Conditions are sent only to the current frame",
  );
  domain("animals");
  assert(!frame.hidden);
  assert.deepEqual(
    packets.slice(2).map((message) => message.type),
    ["stardew-conditions", "stardew-route"],
  );
  assert.equal(packets[2].conditions.assumptions.coalPrice, 37);
  assert.equal(packets[3].view, "farming");
  R.update(C.selectAssumption(R.selection(), "coalPrice", 42));
  assert.deepEqual(
    packets.slice(4).map((message) => message.type),
    ["stardew-conditions"],
  );
  assert.equal(packets[4].conditions.assumptions.coalPrice, 42);
  assert.equal(counts.activate, 0);
  assert.equal(
    counts.update,
    0,
    "Ready and cached frames use only the child message contract",
  );
  const previousDeactivations = counts.deactivate;
  const previousReads = app.readAttempts();
  for (let index = 0; index < 3; index++) {
    const previousPackets = packets.length;
    app.context.location.hash = "#/processing/animals";
    for (const fn of app.handlers.hashchange || []) {
      fn();
    }
    assert.equal(d.getElementById("frame-vanilla-animals"), frame);
    assert(!frame.hidden);
    assert.equal(
      counts.deactivate,
      previousDeactivations,
      "Changing the public module while retaining the same animal document does not deactivate it",
    );
    assert.deepEqual(
      packets.slice(previousPackets).map((message) => message.type),
      ["stardew-conditions", "stardew-route"],
    );
    assert.equal(packets.at(-1).view, "catalogue");
    const beforeCondition = packets.length;
    R.update(C.selectAssumption(R.selection(), "coalPrice", 43 + index));
    assert.equal(
      packets.length,
      beforeCondition + 1,
      "One global change sends one condition notification to the shared document",
    );
    domain("animals");
    assert.equal(packets.at(-1).view, "farming");
    assert.equal(d.getElementById("frame-vanilla-animals"), frame);
    assert.equal(counts.deactivate, previousDeactivations);
  }
  assert.equal(
    app.readAttempts(),
    previousReads,
    "Repeated cross-module animal visits do not re-read the document",
  );
  assert.equal(counts.activate, 0);
  assert.equal(counts.update, 0);
  for (const fn of app.handlers.pagehide || []) {
    fn({ persisted: true });
  }
  assert.equal(counts.dispose, 0, "BFCache retains resources");
  for (const fn of app.handlers.pagehide || []) {
    fn({ persisted: false });
  }
  assert.equal(counts.dispose, 1);
  assert.equal(counts.sizingDispose, 1);
  const effect = d.querySelector('[data-profession-effect="farming:5"]');
  const retainedText = effect.textContent;
  R.update(C.selectProfession(R.selection(), "farming", 5, "0"));
  assert.equal(
    effect.textContent,
    retainedText,
    "Released profession picker subscriber does not refresh retained nodes",
  );
  assert(!d.getElementById("app-profession-details"));
}
async function failureChecks() {
  const app = makeEnvironment({ failFirst: true });
  const get = (id) => app.doc.getElementById(id);
  await waitFor(
    () => !get("app-load-retry").hidden,
    "visible retry after page read failure",
  );
  assert.equal(
    get("app-loading-message").textContent,
    "页面加载失败，请重试。",
  );
  const failedFrame = get("frame-vanilla-planting");
  assert(!failedFrame.srcdoc);
  selectPacks(app, true);
  assert.equal(
    get("app-loading-message").textContent,
    "正在载入数据…",
    "an error belongs only to its original environment/frame",
  );
  await waitFor(
    () =>
      get("frame-modded-planting")?.srcdoc === profiles.modded.pages.planting,
    "other environment after failure",
  );
  selectPacks(app, false);
  assert.equal(
    get("app-loading-message").textContent,
    "页面加载失败，请重试。",
  );
  assert.equal(
    app.readAttempts(),
    2,
    "returning to a failed frame does not silently retry",
  );
  get("app-load-retry").click();
  await waitFor(
    () =>
      get("frame-vanilla-planting")?.srcdoc === profiles.vanilla.pages.planting,
    "explicit retry succeeds",
  );
  assert.notEqual(
    get("frame-vanilla-planting"),
    failedFrame,
    "Retry creates a new document identity and releases the failed frame",
  );
  assert(!failedFrame.parentElement);
  assert.equal(app.readAttempts(), 3);
}
async function bootstrapChecks() {
  const app = makeEnvironment();
  const get = (id) => app.doc.getElementById(id);
  const dispatch = (source, data) => {
    for (const fn of app.handlers.message || []) {
      fn({ source, data });
    }
  };
  await waitFor(
    () =>
      get("frame-vanilla-planting")?.srcdoc === profiles.vanilla.pages.planting,
    "bootstrap fixture source",
  );
  const frame = get("frame-vanilla-planting");
  const ready = { type: "stardew-ready", protocolVersion: 1, kind: "planting" };
  const failure = {
    type: "stardew-bootstrap-error",
    protocolVersion: 1,
    kind: "planting",
  };
  dispatch({}, failure);
  dispatch(frame.contentWindow, { ...failure, protocolVersion: 2 });
  dispatch(frame.contentWindow, { ...failure, kind: "fish" });
  assert(get("app-load-retry").hidden);
  assert(
    frame.hidden,
    "Unknown source, version and kind cannot expose an unready frame",
  );
  dispatch(frame.contentWindow, ready);
  assert(!frame.hidden);
  assert(get("app-loading").hidden);
  dispatch(frame.contentWindow, failure);
  assert(frame.hidden);
  assert(!get("app-load-retry").hidden);
  assert.equal(
    get("app-loading-message").textContent,
    "页面加载失败，请重试。",
  );
  dispatch(frame.contentWindow, ready);
  assert(frame.hidden);
  assert(
    !get("app-load-retry").hidden,
    "Late ready cannot revive a context-rejected frame",
  );
  get("app-load-retry").click();
  await waitFor(
    () =>
      get("frame-vanilla-planting")?.srcdoc === profiles.vanilla.pages.planting,
    "bootstrap retry source",
  );
  const fresh = get("frame-vanilla-planting");
  assert.notEqual(fresh, frame);
  assert(!frame.parentElement);
  assert(fresh.hidden);
  dispatch(frame.contentWindow, ready);
  dispatch(frame.contentWindow, failure);
  assert(fresh.hidden);
  assert(get("app-load-retry").hidden);
  assert(
    !get("app-loading").hidden,
    "Old frame messages cannot finish or reject a new document",
  );
  dispatch(fresh.contentWindow, ready);
  assert(!fresh.hidden);
  assert(get("app-loading").hidden);
  const pack = profiles.modded.contentPacks[0].id;
  const input = app.doc.querySelector('[data-content-pack="' + pack + '"]');
  input.checked = true;
  input.dispatchEvent({ type: "change" });
  get("app-mod-apply").click();
  await waitFor(
    () =>
      get("frame-modded-planting-packs-" + pack)?.srcdoc ===
      profiles.modded.pages.planting,
    "partial content source",
  );
  const partial = get("frame-modded-planting-packs-" + pack);
  assert(partial.hidden);
  assert.deepEqual(
    JSON.parse(partial.getAttribute("data-guide-page-context")),
    { schemaVersion: 1, contentPacks: [pack] },
  );
  selectPacks(app, false);
  assert(!fresh.hidden);
  assert(
    !partial.parentElement,
    "Changing partial content releases its contextual document",
  );
  dispatch(partial.contentWindow, ready);
  dispatch(partial.contentWindow, failure);
  assert(
    get("app-loading").hidden,
    "Disposed partial-page messages cannot affect the active cached full page",
  );
}
async function homeChecks() {
  for (const initialHash of ["", "#/home"]) {
    const app = makeEnvironment({ initialHash });
    const get = (id) => app.doc.getElementById(id);
    const cards = () => [...app.doc.querySelectorAll("[data-home-domain]")];
    const card = (domain) =>
      app.doc.querySelector('[data-home-domain="' + domain + '"]');
    const dispatch = (frame, type = "stardew-ready", extra = {}) => {
      for (const fn of app.handlers.message || []) {
        fn({
          source: frame.contentWindow,
          data: {
            type,
            protocolVersion: 1,
            kind: frame.dataset.guideFrameKind,
            ...extra,
          },
        });
      }
    };
    const visit = (hash) => {
      app.context.location.hash = hash;
      for (const fn of app.handlers.hashchange || []) {
        fn();
      }
    };
    const loaded = (kind) =>
      waitFor(
        () =>
          get("frame-vanilla-" + kind)?.srcdoc === profiles.vanilla.pages[kind],
        "home " + kind,
      );
    const sent = new Map();
    const watch = (frame) => {
      if (!sent.has(frame)) {
        const messages = [];
        sent.set(frame, messages);
        frame.contentWindow.postMessage = (value) => messages.push(value);
        frame.contentWindow.GuidePage = {
          activate() {
            assert.fail("Home must never activate preloaded pages");
          },
          updateConditions() {
            assert.fail("Home must use the route protocol");
          },
          deactivate() {},
          dispose() {},
        };
      }
      return frame;
    };
    assert(
      !get("app-home").hidden,
      "Both empty location and explicit home show the landing page",
    );
    assert(get("app-loading").hidden);
    assert.equal(get("app-home-progress").getAttribute("role"), "status");
    assert.deepEqual(
      cards().map((node) => node.dataset.homeDomain),
      [
        "catalogue",
        "crops",
        "processing",
        "fish",
        "animals",
        "cooking",
        "combat",
      ],
    );
    for (const node of cards()) {
      assert(
        node.dataset.homeDomain === "catalogue"
          ? node.querySelector("svg.app-catalogue-icon")
          : node.querySelector("img"),
        "Catalogue code SVG and six native module images remain explicit",
      );
      assert(node.querySelector("[data-home-status]"));
      assert(!node.disabled, "Waiting modules accept immediate user intent");
    }
    const intent = makeEnvironment({ initialHash });
    const intentCard = intent.doc.querySelector('[data-home-domain="combat"]');
    assert.equal(intentCard.dataset.loadState, "waiting");
    intentCard.click();
    for (const fn of intent.handlers.hashchange || []) {
      fn();
    }
    assert.equal(intent.context.location.hash, "#/combat/equipment/melee");
    await waitFor(
      () =>
        intent.doc.getElementById("frame-vanilla-combat")?.srcdoc ===
        profiles.vanilla.pages.combat,
      "an unready clicked route",
    );
    assert.deepEqual(
      intent.readHosts(),
      ["vanilla/combat"],
      "Immediate intent takes priority over background preload",
    );
    for (const fn of intent.handlers.pagehide || []) {
      fn({ persisted: false });
    }
    await loaded("planting");
    const planting = watch(get("frame-vanilla-planting"));
    assert(planting.hidden);
    assert.equal(
      app.doc.querySelectorAll("#app-content iframe").length,
      1,
      "Home starts one page at a time",
    );
    dispatch(planting, "stardew-ready", { kind: "fish" });
    assert.equal(
      card("crops").dataset.loadState,
      "loading",
      "Wrong kind cannot complete a module",
    );
    for (const fn of app.handlers.message || []) {
      fn({
        source: {},
        data: { type: "stardew-ready", protocolVersion: 1, kind: "planting" },
      });
    }
    assert.equal(
      app.doc.querySelectorAll("#app-content iframe").length,
      1,
      "Unknown message sources cannot advance preload",
    );
    dispatch(planting);
    await loaded("processing");
    const processing = watch(get("frame-vanilla-processing"));
    assert.equal(
      card("crops").dataset.loadState,
      "ready",
      "Crop planning is ready independently from the processing module",
    );
    assert(!card("crops").disabled);
    assert.equal(card("processing").dataset.loadState, "loading");
    assert.equal(sent.get(planting).length, 0);
    dispatch(processing);
    await loaded("animals");
    const animals = watch(get("frame-vanilla-animals"));
    assert.equal(
      card("processing").dataset.loadState,
      "loading",
      "Processing needs crop, animal and fish catalogues",
    );
    assert(!card("processing").disabled);
    assert.equal(card("animals").dataset.loadState, "loading");
    assert.equal(card("fish").dataset.loadState, "waiting");
    dispatch(animals);
    await loaded("fish");
    const fish = watch(get("frame-vanilla-fish"));
    assert.equal(card("processing").dataset.loadState, "loading");
    assert(!card("processing").disabled);
    assert.equal(
      card("animals").dataset.loadState,
      "ready",
      "Animal data is ready while processing still awaits fish facts",
    );
    assert.equal(card("fish").dataset.loadState, "loading");
    card("crops").click();
    for (const fn of app.handlers.hashchange || []) {
      fn();
    }
    assert(get("app-home").hidden);
    assert(!planting.hidden);
    assert.equal(sent.get(planting).at(-1).type, "stardew-route");
    dispatch(fish);
    assert.equal(
      card("processing").dataset.loadState,
      "ready",
      "All three owner pages ready the processing module",
    );
    await new Promise((resolve) => setTimeout(resolve, 15));
    assert(fish.hidden);
    assert.equal(sent.get(fish).length, 0);
    assert(
      !get("frame-vanilla-cooking"),
      "Leaving home pauses the next queued preload while the existing read may finish",
    );
    visit("#/home");
    assert(planting.hidden);
    await loaded("cooking");
    dispatch(watch(get("frame-vanilla-cooking")));
    await loaded("combat");
    dispatch(watch(get("frame-vanilla-combat")));
    await waitFor(
      () => cards().every((node) => node.dataset.loadState === "ready"),
      "seven entries ready from six actual providers",
    );
    assert.equal(
      app.doc.querySelectorAll("#app-content iframe").length,
      6,
      "The two public animal entries share one document",
    );
    assert.equal(
      app.readHosts().filter((id) => id === "vanilla/animals").length,
      1,
      "Shared animal data is read only once",
    );
    assert(cards().every((node) => !node.disabled));
    assert(
      cards().every((node) =>
        node.querySelector("[data-home-status]").textContent.trim(),
      ),
    );
    for (const frame of app.doc.querySelectorAll("#app-content iframe")) {
      assert(frame.hidden, "Home never reveals a preloaded iframe");
    }
    const before = sent.get(fish).length;
    const R = app.context.GuideConditionRuntime;
    const C = app.context.GuideConditions;
    R.update(C.selectAssumption(R.selection(), "coalPrice", 37));
    assert.equal(
      sent.get(fish).length,
      before,
      "Home condition changes do not activate hidden pages",
    );
    card("fish").click();
    for (const fn of app.handlers.hashchange || []) {
      fn();
    }
    assert.equal(sent.get(fish).at(-2).conditions.assumptions.coalPrice, 37);
    assert.equal(sent.get(fish).at(-1).view, "prices");
    visit("#/home");
    dispatch(fish, "stardew-bootstrap-error");
    assert.equal(card("fish").dataset.loadState, "error");
    assert(!card("fish").disabled, "A failed module offers an explicit retry");
    assert.equal(
      card("fish").querySelector("[data-home-status]").textContent,
      "加载失败 · 点击重试",
    );
    assert.equal(
      card("processing").querySelector("[data-home-status]").textContent,
      "部分资料加载失败 · 点击进入",
    );
    dispatch(fish);
    assert.equal(
      card("fish").dataset.loadState,
      "error",
      "Late ready cannot revive a rejected instance",
    );
    card("fish").click();
    visit(app.context.location.hash);
    await loaded("fish");
    const retried = watch(get("frame-vanilla-fish"));
    assert.notEqual(retried, fish);
    assert(!fish.parentElement);
    assert(get("app-home").hidden, "Retry enters the requested fish route");
    assert(!get("app-loading").hidden && retried.hidden);
    dispatch(fish);
    assert(
      !get("app-loading").hidden && retried.hidden,
      "Retired source cannot complete the replacement",
    );
    dispatch(retried);
    assert(get("app-loading").hidden && !retried.hidden);
    assert.equal(card("fish").dataset.loadState, "ready");
    visit("#/home");
    dispatch(animals, "stardew-bootstrap-error");
    assert.equal(card("processing").dataset.loadState, "error");
    assert.equal(
      card("animals").dataset.loadState,
      "error",
      "A failed shared animal page rejects both dependent modules",
    );
    const sharedReads = app.readAttempts();
    card("animals").click();
    visit(app.context.location.hash);
    await loaded("animals");
    const freshAnimals = watch(get("frame-vanilla-animals"));
    assert.notEqual(freshAnimals, animals);
    assert(!animals.parentElement);
    assert.equal(
      app.readAttempts(),
      sharedReads + 1,
      "Retrying the animal module reloads only its failed page",
    );
    dispatch(animals);
    assert(!get("app-loading").hidden && freshAnimals.hidden);
    dispatch(freshAnimals);
    assert.equal(card("processing").dataset.loadState, "ready");
    assert.equal(card("animals").dataset.loadState, "ready");
    assert.equal(app.doc.querySelectorAll("#app-content iframe").length, 6);
    visit("#/home");
    selectPacks(app, true);
    await waitFor(
      () =>
        get("frame-modded-planting")?.srcdoc === profiles.modded.pages.planting,
      "home profile switch",
    );
    assert.equal(card("crops").dataset.loadState, "loading");
    assert.equal(
      card("fish").dataset.loadState,
      "waiting",
      "A new profile does not reuse old readiness",
    );
    dispatch(retried);
    assert.equal(card("fish").dataset.loadState, "waiting");
    for (const fn of app.handlers.pagehide || []) {
      fn({ persisted: false });
    }
  }
  const app = makeEnvironment({ initialHash: "", failFirst: true });
  const card = app.doc.querySelector('[data-home-domain="crops"]');
  await waitFor(() => card.dataset.loadState === "error", "home reader error");
  assert(!card.disabled);
  card.click();
  for (const fn of app.handlers.hashchange || []) {
    fn();
  }
  const completed = new Set();
  await waitFor(() => {
    for (const frame of app.doc.querySelectorAll("#app-content iframe")) {
      if (
        frame.dataset.guideFrameKind !== "planting" &&
        frame.srcdoc &&
        !completed.has(frame)
      ) {
        completed.add(frame);
        for (const fn of app.handlers.message || []) {
          fn({
            source: frame.contentWindow,
            data: {
              type: "stardew-ready",
              protocolVersion: 1,
              kind: frame.dataset.guideFrameKind,
            },
          });
        }
      }
    }
    return (
      app.doc.getElementById("frame-vanilla-planting")?.srcdoc ===
      profiles.vanilla.pages.planting
    );
  }, "home read retry");
  assert(!app.doc.getElementById("app-loading").hidden);
  assert.equal(
    app.readHosts().filter((id) => id === "vanilla/planting").length,
    2,
    "Only an explicit retry re-reads the failed page while unrelated modules may continue",
  );
  for (const fn of app.handlers.pagehide || []) {
    fn({ persisted: false });
  }
}
assert(
  process.argv.length === 2 ||
    (process.argv.length === 3 && process.argv[2] === "--source-navigation"),
  "Only the explicit source-navigation fixture flag is supported",
);
(process.argv[2] === "--source-navigation"
  ? seasonNavigationChecks(currentSourceEnvironment()).then(() =>
      console.log(
        "PASS source-only shell navigation: current complete " +
          "template/controllers; winter/all via fish/animals/cooking; legal " +
          "default/invalid season; explicit native entity hash and PC return; " +
          "accepted page hosts are inert inputs, not new artifact acceptance",
      ),
    )
  : main()
).catch((error) => {
  console.error(error.stack);
  process.exitCode = 1;
});
