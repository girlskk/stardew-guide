// Pure current context contract and the shared startup/context entry in an explicit host.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const work = path.resolve(__dirname, "../..");
const C = require("../../web/pc/contracts/page-context.js");
const current = (contentPacks) => ({ schemaVersion: 1, contentPacks });
const catalogue = ["MC", "MF", "AM", "SVE", "RSV", "ES", "SNS", "BF", "CR"];
for (const [kind, domain, view] of [
  ["fish", "fish", "prices"],
  ["product", "animals", "products"],
  ["combat-item", "combat", "equipment"],
  ["combat-monster", "combat", "monsters"],
  ["combat-location", "combat", "locations"],
  ["combat-operation", "combat", "forging"],
  ["combat-skill", "combat", "skills"],
]) {
  const target = { kind, id: "native id/中文?#%🌱" };
  const before = JSON.stringify(target);
  const hash = C.entityHash(target);
  assert.deepEqual(C.entityFromHash(hash, domain, view), target);
  assert.equal(JSON.stringify(target), before);
  assert(Object.isFrozen(C.entity(target)));
  assert.equal(C.entityFromHash(hash, "other", view), null);
  assert.equal(C.entityFromHash(hash, domain, "other"), null);
  for (const suffix of ["&id=duplicate", "&extra=1", "&id=%broken"]) {
    assert.equal(C.entityFromHash(hash + suffix, domain, view), null);
  }
}
for (const target of [
  undefined,
  [],
  {},
  { kind: "plant", id: "native-plant" },
  { kind: "fish", id: "" },
  { kind: "fish", id: " id" },
  { kind: "fish", id: "id\n" },
  { kind: "fish", id: 1 },
  { kind: "name", id: "145" },
  { kind: "fish", id: "145", name: "Display" },
  {
    kind: {
      toString() {
        return "fish";
      },
    },
    id: "145",
  },
]) {
  assert.throws(() => C.entity(target), /entity route/);
}
assert.equal(C.entity(null), null);
assert.equal(C.entityFromHash("#/fish/prices", "fish", "prices"), null);
assert.equal(
  C.entityFromHash("#/fish/prices?entity=fish&id=%broken", "fish", "prices"),
  null,
);
for (const packs of [null, [], ["SVE"], catalogue]) {
  const input = current(packs);
  const copy = JSON.stringify(input);
  const parsed = C.parse(C.serialize(input));
  assert.deepEqual(parsed, input);
  assert.equal(JSON.stringify(input), copy);
  assert(Object.isFrozen(parsed));
  if (packs !== null) {
    assert(Object.isFrozen(parsed.contentPacks));
    assert.notEqual(parsed.contentPacks, packs);
  }
}
assert.deepEqual(
  C.normalize(current(["BF", "MC", "SVE"]), catalogue),
  current(["MC", "SVE", "BF"]),
);
assert.deepEqual(C.normalize(current(null), catalogue), current(null));
const inherited = Object.assign(Object.create({ schemaVersion: 1 }), {
  contentPacks: null,
  extra: true,
});
const invalid = [
  null,
  [],
  true,
  "{}",
  {},
  current(undefined),
  { contentPacks: null },
  inherited,
  { schemaVersion: true, contentPacks: null },
  { schemaVersion: 1.1, contentPacks: null },
  { schemaVersion: 2, contentPacks: null },
  { ...current(null), extra: true },
  current("SVE"),
  current([null]),
  current([true]),
  current([1]),
  current([""]),
  current(["SVE", "SVE"]),
  current(["<script>"]),
  current(["SVE path"]),
  current(Array(1)),
];
for (const value of invalid) {
  assert.throws(() => C.validate(value), /Invalid current/);
}
for (const text of [
  undefined,
  null,
  "",
  "{broken",
  "null",
  '{"schemaVersion":2,"contentPacks":null}',
  '{"schemaVersion":1,"contentPacks":["SVE","SVE"]}',
]) {
  assert.throws(() => C.parse(text));
}
assert.throws(
  () => C.normalize(current(["unknown"]), catalogue),
  /Unknown current/,
);
for (const ids of [null, ["SVE", "SVE"], [""], [true], Array(1)]) {
  assert.throws(
    () => C.normalize(current(null), ids),
    /Invalid current content pack catalogue/,
  );
}
const contract = fs.readFileSync(
  path.join(work, "web/pc/contracts/page-context.js"),
  "utf8",
);
const bootstrap = fs.readFileSync(
  path.join(work, "web/pc/shell/page-bootstrap.js"),
  "utf8",
);
const startup = fs.readFileSync(
  path.join(work, "web/pc/shell/page-startup.js"),
  "utf8",
);
const plain = (value) => JSON.parse(JSON.stringify(value));
function eventTarget() {
  const handlers = new Map();
  return {
    addEventListener(type, callback, options) {
      const values = handlers.get(type) || [];
      values.push({ callback, once: options?.once === true });
      handlers.set(type, values);
    },
    removeEventListener(type, callback) {
      handlers.set(
        type,
        (handlers.get(type) || []).filter(
          (value) => value.callback !== callback,
        ),
      );
    },
    dispatch(type, event = {}) {
      for (const value of [...(handlers.get(type) || [])]) {
        if (value.once) {
          this.removeEventListener(type, value.callback);
        }
        value.callback(event);
      }
    },
    callbacks(type) {
      return (handlers.get(type) || []).map((value) => value.callback);
    },
  };
}
function boot(kind, text, { missingHost = false } = {}) {
  const messages = [];
  const reads = [];
  const events = eventTarget();
  const documentEvents = eventTarget();
  const document = {
    ...documentEvents,
    documentElement: { dataset: { appKind: kind } },
    readyState: "loading",
  };
  const context = vm.createContext({
    ...events,
    document,
    console: { error() {} },
    frameElement: missingHost
      ? null
      : {
          isConnected: true,
          hidden: true,
          getAttribute(name) {
            reads.push(name);
            return text;
          },
        },
    parent: {
      postMessage(value, target) {
        messages.push({ value, target });
      },
    },
  });
  context.window = context;
  vm.runInContext(contract, context);
  vm.runInContext(startup, context);
  let error;
  try {
    vm.runInContext(bootstrap, context);
  } catch (value) {
    error = value;
  }
  return { context, messages, reads, error, events, documentEvents };
}
for (const kind of [
  "planting",
  "processing",
  "fish",
  "animals",
  "cooking",
  "combat",
]) {
  for (const packs of [null, [], ["SVE"]]) {
    const result = boot(kind, JSON.stringify(current(packs)));
    assert.equal(result.error, undefined);
    assert.deepEqual(plain(result.context.GUIDE_CONTENT_PACKS), packs);
    assert.equal(
      typeof Object.getOwnPropertyDescriptor(
        result.context,
        "GUIDE_CONTENT_PACKS",
      ).get,
      "undefined",
      "Legal context is an ordinary public value",
    );
    assert.equal(result.messages.length, 0);
    assert.deepEqual(result.reads, ["data-guide-page-context"]);
    assert.equal(
      result.context.GuidePageStartup.current().phase,
      "configured",
      "Every embedded context configures the one shared startup before domain preparation",
    );
    result.context.GuidePageStartup.dispose();
  }
}
for (const kind of [
  "planting",
  "processing",
  "fish",
  "animals",
  "cooking",
  "combat",
]) {
  for (const text of [
    undefined,
    "{broken",
    JSON.stringify(current(["SVE", "SVE"])),
    JSON.stringify({ schemaVersion: 2, contentPacks: null }),
  ]) {
    const result = boot(kind, text);
    assert(result.error);
    assert.throws(
      () => result.context.GUIDE_CONTENT_PACKS,
      (error) => error === result.error,
      "Rejected context refuses a projection value instead of returning a fallback",
    );
    assert.equal(
      Object.getOwnPropertyDescriptor(result.context, "GUIDE_CONTENT_PACKS")
        .configurable,
      false,
    );
    assert.equal(result.context.GuidePageStartup.current().phase, "failed");
    assert.deepEqual(plain(result.messages), [
      {
        value: { type: "stardew-bootstrap-error", protocolVersion: 1, kind },
        target: "*",
      },
    ]);
    result.context.GuidePageStartup.fail(Error("late failure"));
    result.documentEvents.dispatch("DOMContentLoaded");
    assert.equal(
      result.messages.length,
      1,
      "Rejected context remains failed without entering a domain or duplicating its notification",
    );
    assert.equal(result.context.GuidePage, undefined);
  }
}
assert(boot("planting", null, { missingHost: true }).error);
const unknown = boot("undeclared", JSON.stringify(current(null)));
assert(unknown.error);
assert.equal(
  unknown.context.GUIDE_CONTENT_PACKS,
  undefined,
  "Rejected unknown kind never reads or publishes page content",
);
assert.equal(unknown.context.GuidePage, undefined);
assert.notEqual(
  unknown.context.GuidePageStartup.current().phase,
  "ready",
  "Unknown document identity cannot start",
);
console.log(
  "PASS current page context: pure native entity URL roundtrips; six " +
    "shared startup/context configurations; strict schema rejection, " +
    "failed projection ownership and one error notification.",
);
