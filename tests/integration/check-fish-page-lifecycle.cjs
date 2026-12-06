"use strict";

const assert = require("node:assert/strict");
const S = require("../../web/pc/features/fish/state.js");
const L = require("../../web/pc/platform/page-lifecycle.js");
const { data } = require("../fixtures/fish-page-state.cjs");

const defaults = S.defaults(data);
let reads = 0;
let writes = 0;
let subscriptions = 0;
let releases = 0;
let draws = 0;
let participants = 0;
let deactivations = 0;
let disposed = 0;
let conditions = { revision: 1 };
let saved = defaults;
let reject = false;
let notify;
const page = L.create({
  readPreferences() {
    reads++;
    return saved;
  },
  savePreferences(value) {
    writes++;
    if (reject) {
      return false;
    }
    saved = value;
    return true;
  },
  readConditions: () => conditions,
  normalizeConditions: (value) => ({ ...value }),
  subscribeConditions(callback) {
    subscriptions++;
    notify = callback;
    return () => releases++;
  },
  render() {
    draws++;
  },
});
page.register({
  render(snapshot) {
    participants++;
    assert(snapshot.isCurrent());
  },
  deactivate() {
    deactivations++;
  },
  dispose() {
    disposed++;
  },
});
page.init();
page.init();
assert.equal(subscriptions, 1);
assert.equal(draws, 0);
page.activate({ view: "prices" });
assert.equal(draws, 1);
page.activate({ view: "prices" });
assert.equal(draws, 1);
assert.equal(participants, 1);
page.deactivate();
notify({ revision: 2 });
assert.equal(draws, 1);
assert.equal(page.current().conditions.revision, 2);
conditions = { revision: 2 };
page.activate({ view: "smoking" });
assert.equal(draws, 2);
assert.equal(page.current().conditions.revision, 2);
notify({ revision: 1 });
assert.equal(draws, 2, "Late conditions rejected");
reject = true;
page.updatePreferences((value) =>
  S.patch(data, value, "raw", { search: "session" }),
);
saved = defaults;
page.deactivate();
page.activate({ view: "prices" });
assert.equal(page.current().preferences.groups.raw.search, "session");
assert.equal(writes, 1);
let cleanup = 0;
page.registerCleanup(() => cleanup++);
page.dispose();
page.dispose();
assert.equal(releases, 1);
assert.equal(disposed, 1);
assert.equal(cleanup, 1);
assert.equal(page.activate(), false);
notify({ revision: 99 });
assert.equal(page.current().conditions.revision, 2);
assert(deactivations >= 2);
page.registerCleanup(() => cleanup++);
assert.equal(cleanup, 2);
// 直接执行当前 PC 页面所有者和鱼类子模块。共用客户端归页面所有，
// 子模块释放时避免再次取消客户端。
{
  const fs = require("node:fs");
  const path = require("node:path");
  const vm = require("node:vm");
  const sources = path.resolve(__dirname, "../../web/pc");
  for (const domain of ["crops", "fish"]) {
    const calls = { deactivate: 0, dispose: 0, refresh: 0, application: 0 };
    const nodes = new Map();
    const main = {
      before(node) {
        nodes.set("#" + node.id, node);
      },
    };
    const document = {
      querySelector(selector) {
        return selector === "main" ? main : nodes.get(selector) || null;
      },
      querySelectorAll() {
        return [];
      },
      getElementById() {
        return { hidden: false };
      },
      createElement() {
        return { setAttribute() {} };
      },
      addEventListener() {},
      removeEventListener() {},
    };
    const current = { revision: 1 };
    const saved = domain === "fish" ? S.defaults(data) : {};
    const store = {
      read: () => saved,
      write: () => true,
      isReadFailed: () => false,
      isUnsaved: () => false,
    };
    const application = {
      catalogue: () => data,
      datasets: () => ({ projectedFish: [] }),
      processingCatalogue: () => data.processing,
      dispose() {
        calls.application++;
      },
    };
    const context = vm.createContext({
      console,
      Map,
      Set,
      JSON,
      Object,
      structuredClone,
      document,
      localStorage: {},
      GuidePageLifecycle: L,
      GuideConditions: { normalize: (value) => value },
      GuideConditionRuntime: {
        current: () => current,
        onChange: () => () => {},
        embedded: true,
      },
      GuideItemDetails: {
        deactivate() {
          calls.deactivate++;
        },
        dispose() {
          calls.dispose++;
        },
        refresh() {
          calls.refresh++;
        },
      },
      GuideProcessingAtlas: {
        mount: () => ({ refresh() {}, deactivate() {}, dispose() {} }),
      },
    });
    context.window = context;
    if (domain === "fish") {
      context.FishState = S;
      context.FishStorage = { create: () => store };
      context.GuideFishApplication = { create: () => application };
    } else {
      context.GuideCropInput = {
        facts: {
          catalogue: { schemaVersion: 5, profile: "vanilla", devices: [] },
          methods: { selectionDevices: [], fertilizers: [] },
        },
      };
      context.GuideEffectiveInput = { validate: (value) => value };
      context.CropPlantingState = { defaults: () => saved };
      context.CropStorage = { create: () => store };
      context.CropApplication = { create: () => application };
    }
    const run = (file) =>
      vm.runInContext(
        fs.readFileSync(path.join(sources, "features", domain, file), "utf8"),
        context,
        { filename: domain + "/" + file },
      );
    run("runtime.js");
    const api = context.GuidePage;
    if (domain === "fish") {
      api.configureApplication({});
      run("details.js");
      run("processing-view.js");
    }
    api.activate({ view: "prices" });
    api.deactivate();
    api.deactivate();
    assert.equal(
      calls.deactivate,
      1,
      domain + " deactivation belongs to its page once",
    );
    api.activate({ view: "prices" });
    api.dispose();
    api.dispose();
    assert.equal(calls.deactivate, 2);
    assert.equal(calls.dispose, 1, domain + " disposes its shared client once");
    assert.equal(calls.application, 1);
    assert.equal(api.activate(), false);
  }
}
console.log(
  JSON.stringify({
    status: "passed",
    lifecycle: {
      reads,
      writes,
      subscriptions,
      releases,
      draws,
      participants,
      deactivations,
      disposed,
      lateConditionsRejected: true,
      cleanupIdempotent: true,
      pcItemClientSingleOwner: true,
    },
  }),
);
