"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const PageLifecycle = require("../../web/pc/platform/page-lifecycle.js");
const source = fs.readFileSync(
  path.resolve(__dirname, "../../web/pc/shell/page-startup.js"),
  "utf8",
);
class Target {
  constructor() {
    this.listeners = new Map();
  }
  addEventListener(type, callback, options) {
    const entries = this.listeners.get(type) || [];
    entries.push({ callback, once: !!options?.once });
    this.listeners.set(type, entries);
  }
  removeEventListener(type, callback) {
    this.listeners.set(
      type,
      (this.listeners.get(type) || []).filter(
        (entry) => entry.callback !== callback,
      ),
    );
  }
  dispatch(type, event = {}) {
    for (const entry of [...(this.listeners.get(type) || [])]) {
      if (!(this.listeners.get(type) || []).includes(entry)) {
        continue;
      }
      if (entry.once) {
        this.removeEventListener(type, entry.callback);
      }
      entry.callback(event);
    }
  }
  count(type) {
    return (this.listeners.get(type) || []).length;
  }
  total() {
    return [...this.listeners.values()].reduce(
      (sum, entries) => sum + entries.length,
      0,
    );
  }
}
function environment({
  embedded = true,
  kind = "fish",
  readyState = "loading",
  initialPage,
} = {}) {
  const window = new Target();
  const document = new Target();
  const messages = [];
  const diagnostics = [];
  const frame = embedded ? { isConnected: true, hidden: false } : null;
  Object.assign(document, { readyState });
  Object.assign(window, {
    document,
    frameElement: frame,
    GuideConditionRuntime: { embedded },
    console: { error: (...value) => diagnostics.push(value) },
  });
  window.parent = embedded
    ? { postMessage: (value) => messages.push(value) }
    : window;
  if (initialPage) {
    window.GuidePage = initialPage;
  }
  vm.runInNewContext(
    source,
    { window, document, queueMicrotask },
    { filename: "page-startup.js" },
  );
  const startup = window.GuidePageStartup;
  function entry(prepare) {
    window.GuidePageEntry = { kind, prepare };
  }
  function parsed() {
    document.readyState = "interactive";
    document.dispatch("DOMContentLoaded");
  }
  return {
    window,
    document,
    frame,
    startup,
    messages,
    diagnostics,
    entry,
    parsed,
  };
}
function prepared({ route = null, initialContext = { view: "prices" } } = {}) {
  const calls = { init: 0, activate: [], deactivate: 0, dispose: 0 };
  const cleanup = [];
  let disposed = false;
  const page = {
    init() {
      calls.init++;
      return !disposed;
    },
    activate(value) {
      calls.activate.push(value);
      return !disposed;
    },
    deactivate() {
      calls.deactivate++;
    },
    dispose() {
      if (disposed) {
        return false;
      }
      disposed = true;
      calls.dispose++;
      for (const callback of cleanup.splice(0)) {
        callback();
      }
      return true;
    },
    isDisposed: () => disposed,
    registerCleanup(callback) {
      if (disposed) {
        callback();
      } else {
        cleanup.push(callback);
      }
    },
  };
  return { result: { page, route, initialContext }, calls };
}
function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((accept, fail) => {
    resolve = accept;
    reject = fail;
  });
  return { promise, resolve, reject };
}
const flush = () => new Promise((resolve) => setImmediate(resolve));
let cases = 0;
async function check(name, run) {
  await run();
  cases++;
  process.stdout.write("PASS " + name + "\n");
}
(async () => {
  await check(
    "synchronous entry waits for parsing and initializes in the DOMContentLoaded turn exactly once",
    async () => {
      const e = environment();
      const p = prepared();
      let prepares = 0;
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => {
        prepares++;
        return p.result;
      });
      assert.equal(prepares, 0);
      assert.equal(e.messages.length, 0);
      e.parsed();
      assert.equal(prepares, 1);
      assert.equal(p.calls.init, 1);
      assert.equal(e.startup.current().phase, "ready");
      assert.equal(e.messages.length, 1);
      await flush();
      e.parsed();
      await flush();
      assert.equal(prepares, 1);
      assert.equal(p.calls.init, 1);
      assert.equal(p.calls.activate.length, 0);
      assert.equal(e.messages.length, 1);
      assert.equal(e.messages[0].type, "stardew-ready");
      assert.equal(e.messages[0].kind, "fish");
      assert.equal(e.window.count("error"), 0);
    },
  );
  await check(
    "asynchronous preparation may complete after native load",
    async () => {
      const e = environment();
      const p = prepared();
      const d = deferred();
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => d.promise);
      e.parsed();
      e.window.dispatch("load");
      assert.equal(e.window.count("error"), 1);
      assert.equal(e.messages.length, 0);
      d.resolve(p.result);
      await flush();
      assert.equal(p.calls.init, 1);
      assert.equal(e.messages[0].type, "stardew-ready");
    },
  );
  await check("async failure after load reports a single failure", async () => {
    const e = environment();
    const d = deferred();
    e.startup.configure({ kind: "fish", embedded: true });
    e.entry(() => d.promise);
    e.parsed();
    e.window.dispatch("load");
    d.reject(new Error("decode rejected"));
    await flush();
    e.startup.fail(new Error("repeat"));
    assert.equal(e.messages.length, 1);
    assert.equal(e.messages[0].type, "stardew-bootstrap-error");
    assert.equal(e.diagnostics.length, 1);
    assert.equal(e.window.total(), 0);
    assert.equal(e.document.total(), 0);
  });
  await check("parser errors prevent preparation and late ready", async () => {
    const e = environment();
    const p = prepared();
    let called = 0;
    e.startup.configure({ kind: "fish", embedded: true });
    e.entry(() => {
      called++;
      return p.result;
    });
    e.window.dispatch("error", { error: new Error("tail controller") });
    e.parsed();
    await flush();
    assert.equal(called, 0);
    assert.equal(e.messages.length, 1);
    assert.equal(e.messages[0].type, "stardew-bootstrap-error");
  });
  await check(
    "native rejection and async rejection share one failed terminal",
    async () => {
      const e = environment();
      const d = deferred();
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => d.promise);
      e.parsed();
      e.window.dispatch("unhandledrejection", {
        reason: new Error("native rejection"),
      });
      d.reject(new Error("same rejection"));
      await flush();
      assert.equal(e.messages.length, 1);
      assert.equal(e.diagnostics.length, 1);
    },
  );
  await check(
    "explicit pending disposal suppresses completion and releases late page",
    async () => {
      const e = environment();
      const p = prepared();
      const d = deferred();
      let token;
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry((context) => {
        token = context.isCurrent;
        return d.promise;
      });
      e.parsed();
      assert.equal(token(), true);
      e.startup.dispose();
      assert.equal(token(), false);
      d.resolve(p.result);
      await flush();
      assert.equal(p.calls.init, 0);
      assert.equal(p.calls.dispose, 1);
      assert.equal(e.messages.length, 0);
      assert.equal(e.window.total(), 0);
      assert.equal(e.document.total(), 0);
    },
  );
  await check(
    "detached iframe releases a late result without notifying its former parent",
    async () => {
      const e = environment();
      const p = prepared();
      const d = deferred();
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => d.promise);
      e.parsed();
      e.frame.isConnected = false;
      d.resolve(p.result);
      await flush();
      assert.equal(p.calls.dispose, 1);
      assert.equal(p.calls.init, 0);
      assert.equal(e.messages.length, 0);
      assert.equal(e.startup.current().phase, "disposed");
      assert.equal(e.window.total(), 0);
    },
  );
  await check(
    "failed pending startup releases a late prepared page",
    async () => {
      const e = environment();
      const p = prepared();
      const d = deferred();
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => d.promise);
      e.parsed();
      e.startup.fail(new Error("failed elsewhere"));
      d.resolve(p.result);
      await flush();
      assert.equal(p.calls.dispose, 1);
      assert.equal(p.calls.init, 0);
      assert.equal(e.messages.length, 1);
    },
  );
  await check(
    "page disposal releases common handlers without recursive disposal",
    async () => {
      const e = environment();
      const p = prepared();
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => p.result);
      e.parsed();
      await flush();
      p.result.page.dispose();
      assert.equal(p.calls.dispose, 1);
      assert.equal(e.startup.current().phase, "disposed");
      assert.equal(e.window.total(), 0);
      assert.equal(e.document.total(), 0);
      e.startup.dispose();
      assert.equal(p.calls.dispose, 1);
    },
  );
  await check(
    "only trusted current parent protocol forwards routes",
    async () => {
      const seen = [];
      const e = environment();
      const p = prepared({ route: (packet) => seen.push(packet.view) });
      const packet = {
        type: "stardew-route",
        protocolVersion: 1,
        view: "ponds",
      };
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => p.result);
      e.window.dispatch("message", { source: e.window.parent, data: packet });
      e.parsed();
      await flush();
      for (const event of [
        { source: {}, data: packet },
        { source: e.window.parent, data: { ...packet, protocolVersion: 2 } },
        { source: e.window.parent, data: { ...packet, type: "other" } },
        { source: e.window.parent, data: null },
      ]) {
        e.window.dispatch("message", event);
      }
      assert.equal(seen.length, 0);
      e.window.dispatch("message", { source: e.window.parent, data: packet });
      assert.deepEqual(seen, ["ponds"]);
      p.result.page.dispose();
      e.window.dispatch("message", { source: e.window.parent, data: packet });
      assert.deepEqual(seen, ["ponds"]);
    },
  );
  await check(
    "bfcache deactivates and restores once without repeated ready",
    async () => {
      const e = environment();
      const p = prepared();
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => p.result);
      e.parsed();
      await flush();
      e.window.dispatch("pagehide", { persisted: true });
      e.window.dispatch("pageshow", { persisted: true });
      assert.equal(p.calls.deactivate, 1);
      assert.equal(p.calls.activate.length, 1);
      assert.equal(p.calls.init, 1);
      assert.equal(e.messages.length, 1);
      e.frame.hidden = true;
      e.window.dispatch("pageshow", { persisted: true });
      assert.equal(p.calls.activate.length, 1);
    },
  );
  await check(
    "nonpersisted pagehide cancels asynchronous startup",
    async () => {
      const e = environment();
      const p = prepared();
      const d = deferred();
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => d.promise);
      e.parsed();
      e.window.dispatch("pagehide", { persisted: false });
      d.resolve(p.result);
      await flush();
      assert.equal(p.calls.dispose, 1);
      assert.equal(p.calls.init, 0);
      assert.equal(e.messages.length, 0);
    },
  );
  await check(
    "standalone report initializes and activates its declared initial context",
    async () => {
      const e = environment({ embedded: false, kind: "planting" });
      const p = prepared({ initialContext: { view: "year", season: "all" } });
      e.entry(() => p.result);
      e.parsed();
      await flush();
      assert.equal(p.calls.init, 1);
      assert.deepEqual(p.calls.activate, [p.result.initialContext]);
      assert.equal(e.startup.current().embedded, false);
      assert.equal(e.messages.length, 0);
      e.window.dispatch("pageshow", { persisted: true });
      assert.equal(p.calls.activate.length, 2);
    },
  );
  await check(
    "already parsed document still accepts a same-turn entry",
    async () => {
      const e = environment({ embedded: false, readyState: "complete" });
      const p = prepared();
      e.entry(() => p.result);
      await flush();
      assert.equal(p.calls.init, 1);
      assert.equal(p.calls.activate.length, 1);
    },
  );
  await check(
    "context failure before entry registration is terminal",
    async () => {
      const e = environment();
      const p = prepared();
      e.startup.configure({ kind: "fish", embedded: true });
      e.startup.fail(new Error("invalid context"));
      e.entry(() => p.result);
      e.parsed();
      await flush();
      assert.equal(p.calls.init, 0);
      assert.equal(e.messages.length, 1);
    },
  );
  await check(
    "mode mismatch fails instead of silently using standalone defaults",
    async () => {
      const e = environment();
      const p = prepared();
      e.startup.configure({ kind: "fish", embedded: true });
      e.window.GuideConditionRuntime.embedded = false;
      e.entry(() => p.result);
      e.parsed();
      await flush();
      assert.equal(p.calls.init, 0);
      assert.equal(e.messages[0].type, "stardew-bootstrap-error");
    },
  );
  await check(
    "prepare throw and page initialization throw use the same failure path",
    async () => {
      for (const point of ["prepare", "init"]) {
        const e = environment();
        const p = prepared();
        e.startup.configure({ kind: "fish", embedded: true });
        if (point === "init") {
          p.result.page.init = () => {
            throw new Error("init failed");
          };
        }
        e.entry(() => {
          if (point === "prepare") {
            throw new Error("prepare failed");
          }
          return p.result;
        });
        e.parsed();
        await flush();
        assert.equal(e.messages.length, 1);
        assert.equal(e.messages[0].type, "stardew-bootstrap-error");
        assert.equal(p.calls.dispose, point === "init" ? 1 : 0);
        assert.equal(e.startup.current().phase, "failed");
      }
    },
  );
  await check(
    "standalone failure produces a visible diagnostic without parent messaging",
    async () => {
      const e = environment({ embedded: false });
      e.entry(() => {
        throw new Error("standalone failed");
      });
      e.parsed();
      await flush();
      assert.equal(e.diagnostics.length, 1);
      assert.equal(e.messages.length, 0);
      assert.equal(e.startup.current().phase, "failed");
    },
  );
  await check(
    "malformed route result fails and releases its already prepared page",
    async () => {
      const e = environment();
      const p = prepared();
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => ({ ...p.result, route: undefined }));
      e.parsed();
      await flush();
      assert.equal(p.calls.dispose, 1);
      assert.equal(p.calls.init, 0);
      assert.equal(e.startup.current().phase, "failed");
      assert.equal(e.messages.length, 1);
    },
  );
  await check(
    "help initialization failure releases the page and sends no ready",
    async () => {
      const e = environment();
      const p = prepared();
      e.window.initGuideHelp = () => {
        throw new Error("help failed");
      };
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => p.result);
      e.parsed();
      await flush();
      assert.equal(p.calls.dispose, 1);
      assert.equal(e.messages.length, 1);
      assert.equal(e.messages[0].type, "stardew-bootstrap-error");
      assert.equal(e.startup.current().phase, "failed");
      assert.equal(e.window.total(), 0);
    },
  );
  await check(
    "same configuration is idempotent and conflicting entry is rejected",
    async () => {
      const e = environment();
      const p = prepared();
      e.startup.configure({ kind: "fish", embedded: true });
      e.startup.configure({ kind: "fish", embedded: true });
      assert.equal(e.window.count("error"), 1);
      e.window.GuidePageEntry = { kind: "animals", prepare: () => p.result };
      e.parsed();
      await flush();
      assert.equal(p.calls.init, 0);
      assert.equal(e.messages.length, 1);
      assert.equal(e.messages[0].type, "stardew-bootstrap-error");
    },
  );
  await check(
    "ready is terminal for startup failures while later disposal remains available",
    async () => {
      const e = environment();
      const p = prepared();
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => p.result);
      e.parsed();
      await flush();
      assert.equal(e.startup.fail(new Error("late error")), false);
      assert.equal(e.messages.length, 1);
      assert.equal(e.diagnostics.length, 0);
      assert.equal(e.startup.isCurrent(), true);
      e.startup.dispose();
      assert.equal(p.calls.dispose, 1);
      assert.equal(e.startup.isCurrent(), false);
    },
  );
  await check("disposal before parsing prevents any preparation", async () => {
    const e = environment();
    const p = prepared();
    let prepares = 0;
    e.startup.configure({ kind: "fish", embedded: true });
    e.entry(() => {
      prepares++;
      return p.result;
    });
    e.startup.dispose();
    e.parsed();
    await flush();
    assert.equal(prepares, 0);
    assert.equal(e.messages.length, 0);
    assert.equal(e.window.total(), 0);
    assert.equal(e.document.total(), 0);
  });
  await check(
    "detached asynchronous rejection cleans up silently",
    async () => {
      const e = environment();
      const d = deferred();
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => d.promise);
      e.parsed();
      e.frame.isConnected = false;
      d.reject(new Error("decode failed after removal"));
      await flush();
      assert.equal(e.messages.length, 0);
      assert.equal(e.diagnostics.length, 0);
      assert.equal(e.startup.current().phase, "disposed");
      assert.equal(e.window.total(), 0);
    },
  );
  await check(
    "prepare failure releases its newly published public page before return",
    async () => {
      const e = environment();
      const p = prepared();
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => {
        e.window.GuidePage = p.result.page;
        throw new Error("view construction failed");
      });
      e.parsed();
      await flush();
      assert.equal(p.calls.dispose, 1);
      assert.equal(p.calls.init, 0);
      assert.equal(e.messages.length, 1);
      assert.equal(e.messages[0].type, "stardew-bootstrap-error");
      assert.equal(e.startup.current().phase, "failed");
      assert.equal(e.window.total(), 0);
    },
  );
  await check(
    "failed asynchronous preparation releases the public page before rejection",
    async () => {
      const e = environment();
      const p = prepared();
      const d = deferred();
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => {
        e.window.GuidePage = p.result.page;
        return d.promise;
      });
      e.parsed();
      d.reject(new Error("late view construction failed"));
      await flush();
      assert.equal(p.calls.dispose, 1);
      assert.equal(p.calls.init, 0);
      assert.equal(e.messages.length, 1);
      assert.equal(e.startup.current().phase, "failed");
    },
  );
  await check(
    "pending disposal releases the published page immediately and its late return once",
    async () => {
      const e = environment();
      const p = prepared();
      const d = deferred();
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => {
        e.window.GuidePage = p.result.page;
        return d.promise;
      });
      e.parsed();
      e.startup.dispose();
      assert.equal(p.calls.dispose, 1);
      d.resolve(p.result);
      await flush();
      assert.equal(p.calls.dispose, 1);
      assert.equal(p.calls.init, 0);
      assert.equal(e.messages.length, 0);
    },
  );
  await check(
    "native failure releases a published pending page without double disposing its result",
    async () => {
      const e = environment();
      const p = prepared();
      const d = deferred();
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => {
        e.window.GuidePage = p.result.page;
        return d.promise;
      });
      e.parsed();
      e.window.dispatch("error", { error: new Error("pending script failed") });
      assert.equal(p.calls.dispose, 1);
      d.resolve(p.result);
      await flush();
      assert.equal(p.calls.dispose, 1);
      assert.equal(e.messages.length, 1);
      assert.equal(e.startup.current().phase, "failed");
    },
  );
  await check(
    "prepare failure does not dispose an API predating the startup owner or in the parent",
    async () => {
      for (const placement of ["existing", "parent"]) {
        const p = prepared();
        const e = environment({
          initialPage: placement === "existing" ? p.result.page : undefined,
        });
        e.startup.configure({ kind: "fish", embedded: true });
        if (placement === "parent") {
          e.window.parent.GuidePage = p.result.page;
        }
        e.entry(() => {
          throw new Error("prepare never published a page");
        });
        e.parsed();
        await flush();
        assert.equal(p.calls.dispose, 0);
        assert.equal(e.messages.length, 1);
      }
    },
  );
  await check(
    "invalid partial public API is not treated as an owned page",
    async () => {
      const e = environment();
      let disposals = 0;
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => {
        e.window.GuidePage = {
          dispose() {
            disposals++;
          },
          isDisposed: () => false,
        };
        throw new Error("not a page API");
      });
      e.parsed();
      await flush();
      assert.equal(disposals, 0);
      assert.equal(e.messages.length, 1);
      assert.equal(e.startup.current().phase, "failed");
    },
  );
  await check(
    "ready iframe detachment disposes once and removes every common listener",
    async () => {
      const e = environment();
      const p = prepared();
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => {
        e.window.GuidePage = p.result.page;
        return p.result;
      });
      e.parsed();
      await flush();
      assert.equal(e.messages.length, 1);
      e.frame.isConnected = false;
      assert.equal(e.startup.isCurrent(), false);
      assert.equal(e.startup.isCurrent(), false);
      assert.equal(e.startup.dispose(), false);
      p.result.page.dispose();
      assert.equal(p.calls.dispose, 1);
      assert.equal(e.messages.length, 1);
      assert.equal(e.startup.current().phase, "disposed");
      assert.equal(e.window.total(), 0);
      assert.equal(e.document.total(), 0);
    },
  );
  await check(
    "configured parser error releases the API installed before DOM parsing completed",
    async () => {
      const e = environment();
      const p = prepared();
      let preparations = 0;
      e.startup.configure({ kind: "fish", embedded: true });
      e.window.GuidePage = p.result.page;
      e.entry(() => {
        preparations++;
        return p.result;
      });
      e.window.dispatch("error", { error: new Error("parser tail failed") });
      assert.equal(p.calls.dispose, 1);
      e.parsed();
      await flush();
      assert.equal(preparations, 0);
      assert.equal(e.messages.length, 1);
      assert.equal(e.messages[0].type, "stardew-bootstrap-error");
      assert.equal(e.startup.current().phase, "failed");
      assert.equal(e.window.total(), 0);
    },
  );
  await check(
    "prepare failure releases a page assembled by earlier parser scripts",
    async () => {
      for (const embedded of [true, false]) {
        const e = environment({ embedded });
        const p = prepared();
        if (embedded) {
          e.startup.configure({ kind: "fish", embedded: true });
        }
        e.window.GuidePage = p.result.page;
        e.entry(() => {
          throw new Error("prepare table registration failed");
        });
        e.parsed();
        await flush();
        assert.equal(p.calls.dispose, 1);
        assert.equal(p.calls.init, 0);
        assert.equal(e.startup.current().phase, "failed");
        assert.equal(e.messages.length, embedded ? 1 : 0);
        assert.equal(e.window.total(), 0);
      }
    },
  );
  await check(
    "parked pending embedded preparation waits for pageshow before ready",
    async () => {
      const seen = [];
      const e = environment();
      const p = prepared({ route: (packet) => seen.push(packet.view) });
      const d = deferred();
      let helps = 0;
      e.window.initGuideHelp = () => helps++;
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => d.promise);
      e.parsed();
      e.window.dispatch("pagehide", { persisted: true });
      d.resolve(p.result);
      await flush();
      assert.equal(p.calls.init, 1);
      assert.equal(helps, 1);
      assert.equal(p.calls.activate.length, 0);
      assert.equal(e.messages.length, 0);
      assert.equal(e.startup.current().phase, "starting");
      assert.equal(
        e.window.count("error"),
        1,
        "pending guards remain until the startup actually settles",
      );
      e.window.dispatch("message", {
        source: e.window.parent,
        data: { type: "stardew-route", protocolVersion: 1, view: "ponds" },
      });
      assert.deepEqual(seen, []);
      e.window.dispatch("pageshow", { persisted: true });
      assert.equal(e.startup.current().phase, "ready");
      assert.equal(e.messages.length, 1);
      assert.equal(e.messages[0].type, "stardew-ready");
      assert.equal(p.calls.init, 1);
      assert.equal(helps, 1);
      assert.equal(p.calls.activate.length, 0);
      e.window.dispatch("pageshow", { persisted: true });
      assert.equal(e.messages.length, 1);
    },
  );
  await check(
    "parked standalone preparation defers its initial activation and resumes existing context later",
    async () => {
      const e = environment({ embedded: false });
      const p = prepared({
        initialContext: { view: "sites", season: "winter" },
      });
      const d = deferred();
      e.entry(() => d.promise);
      e.parsed();
      e.window.dispatch("pagehide", { persisted: true });
      d.resolve(p.result);
      await flush();
      assert.equal(p.calls.init, 1);
      assert.equal(p.calls.activate.length, 0);
      assert.equal(e.startup.current().phase, "starting");
      e.window.dispatch("pageshow", { persisted: true });
      assert.equal(e.startup.current().phase, "ready");
      assert.deepEqual(p.calls.activate, [p.result.initialContext]);
      e.window.dispatch("pagehide", { persisted: true });
      e.window.dispatch("pageshow", { persisted: true });
      assert.equal(p.calls.init, 1);
      assert.equal(p.calls.deactivate, 1);
      assert.deepEqual(p.calls.activate, [p.result.initialContext, undefined]);
      assert.equal(e.messages.length, 0);
    },
  );
  await check(
    "pageshow before async preparation completes still permits exactly one startup",
    async () => {
      for (const embedded of [true, false]) {
        const e = environment({ embedded });
        const p = prepared();
        const d = deferred();
        if (embedded) {
          e.startup.configure({ kind: "fish", embedded: true });
        }
        e.entry(() => d.promise);
        e.parsed();
        e.window.dispatch("pagehide", { persisted: true });
        e.window.dispatch("pageshow", { persisted: true });
        assert.equal(p.calls.init, 0);
        assert.equal(e.messages.length, 0);
        d.resolve(p.result);
        await flush();
        assert.equal(p.calls.init, 1);
        assert.equal(e.startup.current().phase, "ready");
        assert.equal(e.messages.length, embedded ? 1 : 0);
        assert.equal(p.calls.activate.length, embedded ? 0 : 1);
      }
    },
  );
  await check(
    "ready parked page ignores routes and restores its existing context once",
    async () => {
      const seen = [];
      const e = environment();
      const p = prepared({ route: (packet) => seen.push(packet.view) });
      const packet = {
        type: "stardew-route",
        protocolVersion: 1,
        view: "sites",
      };
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => p.result);
      e.parsed();
      e.window.dispatch("message", { source: e.window.parent, data: packet });
      assert.deepEqual(seen, ["sites"]);
      e.window.dispatch("pagehide", { persisted: true });
      e.window.dispatch("message", { source: e.window.parent, data: packet });
      assert.deepEqual(seen, ["sites"]);
      assert.equal(p.calls.deactivate, 1);
      e.window.dispatch("pageshow", { persisted: true });
      assert.deepEqual(p.calls.activate, [undefined]);
      e.window.dispatch("message", { source: e.window.parent, data: packet });
      assert.deepEqual(seen, ["sites", "sites"]);
      assert.equal(e.messages.length, 1);
    },
  );
  await check(
    "nonpersisted leave releases an accepted parked page without later ready",
    async () => {
      const e = environment();
      const p = prepared();
      const d = deferred();
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => d.promise);
      e.parsed();
      e.window.dispatch("pagehide", { persisted: true });
      d.resolve(p.result);
      await flush();
      e.window.dispatch("pagehide", { persisted: false });
      e.window.dispatch("pageshow", { persisted: true });
      assert.equal(p.calls.dispose, 1);
      assert.equal(p.calls.activate.length, 0);
      assert.equal(e.messages.length, 0);
      assert.equal(e.startup.current().phase, "disposed");
      assert.equal(e.window.total(), 0);
    },
  );
  await check(
    "native failure of an accepted parked page stays failed across pageshow",
    async () => {
      const e = environment();
      const p = prepared();
      const d = deferred();
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => d.promise);
      e.parsed();
      e.window.dispatch("pagehide", { persisted: true });
      d.resolve(p.result);
      await flush();
      e.window.dispatch("error", { error: new Error("parked startup failed") });
      e.window.dispatch("pageshow", { persisted: true });
      assert.equal(p.calls.dispose, 1);
      assert.equal(p.calls.activate.length, 0);
      assert.equal(e.messages.length, 1);
      assert.equal(e.messages[0].type, "stardew-bootstrap-error");
      assert.equal(e.startup.current().phase, "failed");
      assert.equal(e.window.total(), 0);
    },
  );
  await check(
    "detached parked page is disposed when resumed without activation or ready",
    async () => {
      const e = environment();
      const p = prepared();
      const d = deferred();
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => d.promise);
      e.parsed();
      e.window.dispatch("pagehide", { persisted: true });
      d.resolve(p.result);
      await flush();
      e.frame.isConnected = false;
      e.window.dispatch("pageshow", { persisted: true });
      assert.equal(p.calls.dispose, 1);
      assert.equal(p.calls.activate.length, 0);
      assert.equal(e.messages.length, 0);
      assert.equal(e.startup.current().phase, "disposed");
      assert.equal(e.window.total(), 0);
    },
  );
  await check(
    "synchronous preparation during a parked parse waits for visible startup completion",
    async () => {
      const e = environment();
      const p = prepared();
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() => p.result);
      e.window.dispatch("pagehide", { persisted: true });
      e.parsed();
      assert.equal(p.calls.init, 1);
      assert.equal(e.messages.length, 0);
      assert.equal(e.startup.current().phase, "starting");
      e.window.dispatch("pageshow", { persisted: true });
      assert.equal(e.messages.length, 1);
      assert.equal(e.messages[0].type, "stardew-ready");
      assert.equal(p.calls.init, 1);
    },
  );
  await check(
    "standalone parser error before configuration blocks preparation and releases its public page",
    async () => {
      const e = environment({ embedded: false });
      const p = prepared();
      let preparations = 0;
      e.window.GuidePage = p.result.page;
      e.entry(() => {
        preparations++;
        return p.result;
      });
      assert.equal(e.startup.current().phase, "unconfigured");
      e.window.dispatch("error", {
        error: new Error("independent parser script failed"),
      });
      e.parsed();
      await flush();
      assert.equal(preparations, 0);
      assert.equal(p.calls.dispose, 1);
      assert.equal(p.calls.init, 0);
      assert.equal(e.diagnostics.length, 1);
      assert.equal(e.messages.length, 0);
      assert.equal(e.startup.current().phase, "failed");
      assert.equal(e.window.total(), 0);
      assert.equal(e.document.total(), 0);
    },
  );
  await check(
    "standalone parser rejection before configuration follows the same startup guard",
    async () => {
      const e = environment({ embedded: false });
      const p = prepared();
      e.window.GuidePage = p.result.page;
      e.entry(() => p.result);
      e.window.dispatch("unhandledrejection", {
        reason: new Error("independent parser rejected"),
      });
      e.parsed();
      await flush();
      assert.equal(p.calls.dispose, 1);
      assert.equal(p.calls.init, 0);
      assert.equal(e.diagnostics.length, 1);
      assert.equal(e.messages.length, 0);
      assert.equal(e.startup.current().phase, "failed");
    },
  );
  await check(
    "native startup guards are installed immediately and configuration never duplicates them",
    async () => {
      const e = environment();
      assert.equal(e.window.count("error"), 1);
      assert.equal(e.window.count("unhandledrejection"), 1);
      e.startup.configure({ kind: "fish", embedded: true });
      e.startup.configure({ kind: "fish", embedded: true });
      assert.equal(e.window.count("error"), 1);
      assert.equal(e.window.count("unhandledrejection"), 1);
      e.startup.dispose();
      assert.equal(e.window.total(), 0);
      assert.equal(e.document.total(), 0);
    },
  );
  await check(
    "repeat cancellation releases a public API exposed after a nonpersisted parser leave",
    async () => {
      const e = environment({ embedded: false });
      const p = prepared();
      e.window.dispatch("pagehide", { persisted: false });
      e.window.GuidePage = p.result.page;
      assert.equal(e.startup.dispose(), false);
      assert.equal(e.startup.dispose(), false);
      assert.equal(p.calls.dispose, 1);
      assert.equal(p.calls.init, 0);
      assert.equal(e.messages.length, 0);
      assert.equal(e.diagnostics.length, 0);
    },
  );
  await check(
    "cancelled async preparation releases a newly exposed late result",
    async () => {
      const e = environment();
      const p = prepared();
      const d = deferred();
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() =>
        d.promise.then(() => {
          e.window.GuidePage = p.result.page;
          return p.result;
        }),
      );
      e.parsed();
      e.window.dispatch("pagehide", { persisted: false });
      d.resolve();
      await flush();
      assert.equal(p.calls.dispose, 1);
      assert.equal(p.calls.init, 0);
      assert.equal(e.messages.length, 0);
      assert.equal(e.diagnostics.length, 0);
      assert.equal(e.window.total(), 0);
    },
  );
  await check(
    "cancelled async preparation releases a newly exposed page even when it rejects",
    async () => {
      const e = environment();
      const p = prepared();
      const d = deferred();
      e.startup.configure({ kind: "fish", embedded: true });
      e.entry(() =>
        d.promise.then(() => {
          e.window.GuidePage = p.result.page;
          throw new Error("late rejected partial preparation");
        }),
      );
      e.parsed();
      e.window.dispatch("pagehide", { persisted: false });
      d.resolve();
      await flush();
      assert.equal(p.calls.dispose, 1);
      assert.equal(p.calls.init, 0);
      assert.equal(e.messages.length, 0);
      assert.equal(e.diagnostics.length, 0);
      assert.equal(e.startup.current().phase, "disposed");
      assert.equal(e.window.total(), 0);
    },
  );
  await check(
    "real shared lifecycle stays inactive while preparation is parked and initializes and releases once",
    async () => {
      for (const embedded of [true, false]) {
        const e = environment({ embedded });
        const d = deferred();
        const subscriptions = new Set();
        const counts = {
          reads: 0,
          saves: 0,
          subscribes: 0,
          releases: 0,
          renders: 0,
          disposes: 0,
        };
        const preferences = { columns: ["name"] };
        const conditions = { revision: 0 };
        const page = PageLifecycle.create({
          readPreferences() {
            counts.reads++;
            return preferences;
          },
          savePreferences() {
            counts.saves++;
            return true;
          },
          readConditions: () => conditions,
          normalizeConditions: (value) => ({ ...value }),
          subscribeConditions(callback) {
            counts.subscribes++;
            subscriptions.add(callback);
            return () => {
              counts.releases++;
              subscriptions.delete(callback);
            };
          },
          render(value, current, context) {
            assert.equal(value, preferences);
            assert.equal(current.revision, 0);
            assert.equal(context.view, embedded ? "ponds" : "sites");
            counts.renders++;
          },
          onDispose() {
            counts.disposes++;
          },
        });
        const packet = {
          type: "stardew-route",
          protocolVersion: 1,
          view: "ponds",
        };
        if (embedded) {
          e.startup.configure({ kind: "fish", embedded: true });
        }
        e.entry(() => {
          e.window.GuidePage = page;
          return d.promise;
        });
        e.parsed();
        assert.equal(page.isActive(), false);
        assert.equal(counts.subscribes, 0);
        e.window.dispatch("pagehide", { persisted: true });
        d.resolve({
          page,
          route: embedded
            ? (message) => page.activate({ view: message.view })
            : null,
          initialContext: { view: "sites" },
        });
        await flush();
        if (embedded) {
          e.window.dispatch("message", {
            source: e.window.parent,
            data: packet,
          });
        }
        assert.equal(e.startup.current().phase, "starting");
        assert.equal(page.isActive(), false);
        assert.equal(counts.renders, 0);
        assert.equal(counts.reads, 1);
        assert.equal(counts.subscribes, 1);
        assert.equal(subscriptions.size, 1);
        assert.equal(e.messages.length, 0);
        e.window.dispatch("pageshow", { persisted: true });
        assert.equal(e.startup.current().phase, "ready");
        if (embedded) {
          assert.equal(page.isActive(), false);
          assert.equal(counts.renders, 0);
          assert.deepEqual(
            e.messages.map((message) => message.type),
            ["stardew-ready"],
          );
          e.window.dispatch("message", {
            source: e.window.parent,
            data: packet,
          });
        }
        assert.equal(page.isActive(), true);
        assert.equal(counts.renders, 1);
        assert.equal(counts.subscribes, 1);
        assert.equal(counts.saves, 0);
        e.startup.dispose();
        e.startup.dispose();
        assert.equal(page.isActive(), false);
        assert.equal(page.isDisposed(), true);
        assert.equal(counts.disposes, 1);
        assert.equal(counts.releases, 1);
        assert.equal(subscriptions.size, 0);
        assert.equal(e.window.total(), 0);
        assert.equal(e.document.total(), 0);
      }
    },
  );
  process.stdout.write(JSON.stringify({ status: "passed", cases }) + "\n");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
