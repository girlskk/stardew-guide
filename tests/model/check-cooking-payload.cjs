/* Fixed independent gzip bytes and actual runtime startup/cancellation contracts. */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Payload = require("../../web/pc/platform/json-payload.js");
const Input = require("../../web/pc/contracts/effective-input.js");
const format = "stardew-cooking-data-gzip";
// Fixed gzip fixture for the exact UTF-8 text "{}", independent of our encoder.
const fixed = { format, bytes: 2, data: "H4sIAAAAAAAAA6uuBQBDv6ajAgAAAA==" };
// Independent stored-DEFLATE fixture writer: no product encoder or gzip library.
function stored(bytes) {
  const input = Buffer.from(bytes);
  assert(input.length < 65536);
  let crc = 0xffffffff;
  for (const byte of input) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  const header = Buffer.from([
    31,
    139,
    8,
    0,
    0,
    0,
    0,
    0,
    0,
    255,
    1,
    input.length & 255,
    input.length >>> 8,
    ~input.length & 255,
    (~input.length >>> 8) & 255,
  ]);
  const trailer = Buffer.alloc(8);
  trailer.writeUInt32LE((crc ^ 0xffffffff) >>> 0, 0);
  trailer.writeUInt32LE(input.length, 4);
  return {
    format,
    bytes: input.length,
    data: Buffer.concat([header, input, trailer]).toString("base64"),
  };
}
const fromText = (text) => stored(Buffer.from(text, "utf8"));
const runtimeSource = fs.readFileSync(
  path.join(__dirname, "../../web/pc/features/cooking/runtime.js"),
  "utf8",
);
const startupSource = fs.readFileSync(
  path.join(__dirname, "../../web/pc/shell/page-startup.js"),
  "utf8",
);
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
function pendingRuntime() {
  let resolve;
  let reject;
  let disposed = false;
  const deferred = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  const events = eventTarget();
  const documentEvents = eventTarget();
  const messages = [];
  const calls = [];
  const ownerFrame = { isConnected: true, hidden: true };
  const cleanup = [];
  const data = { profile: "vanilla" };
  const text = JSON.stringify(data);
  const carrier = { textContent: JSON.stringify(fixed) };
  const status = { hidden: false };
  const lifecycle = {
    init() {
      calls.push("init");
    },
    activate() {
      return true;
    },
    deactivate() {},
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      while (cleanup.length) {
        cleanup.pop()();
      }
    },
    isActive() {
      return false;
    },
    isDisposed() {
      return disposed;
    },
    registerCleanup(callback) {
      cleanup.push(callback);
    },
    current() {
      return { context: { view: "catalogue" } };
    },
  };
  const window = {
    ...events,
    console: { error() {} },
    frameElement: ownerFrame,
    parent: {
      postMessage(message) {
        messages.push(message);
      },
    },
    GuideJsonPayload: {
      decode(wrapper, expectedFormat) {
        assert.equal(expectedFormat, format);
        assert.equal(wrapper.format, format);
        calls.push("decode");
        return deferred;
      },
    },
    CookingState: {},
    GuideCookingModel: {
      validate(value) {
        assert.equal(carrier.textContent, text);
        assert.deepEqual(value, data);
        calls.push("validate");
      },
    },
    CookingStorage: {
      create() {
        calls.push("storage");
        return {
          key: "fixture",
          isReadFailed() {
            return false;
          },
          isUnsaved() {
            return false;
          },
        };
      },
    },
    GuidePageLifecycle: {
      create() {
        calls.push("lifecycle");
        return lifecycle;
      },
    },
    GuideConditionRuntime: { embedded: true, current() {}, onChange() {} },
    GuideConditions: { normalize() {} },
    GuideCookingView: {
      create() {
        calls.push("view");
        return { render() {}, deactivate() {}, dispose() {} };
      },
    },
    GUIDE_CONTENT_PACKS: null,
    initGuideHelp() {
      calls.push("help");
    },
  };
  window.GuideEffectiveInput = Input;
  window.GuideCookingContentModel = {
    resolve(value, context) {
      window.GuideCookingModel.validate(value);
      assert.deepEqual(value, data);
      assert.equal(context.environment, "vanilla");
      calls.push("resolve");
      return Input.define(context, { data: value, visibleData: value });
    },
  };
  window.GuideCookingApplication = {
    create({ input }) {
      assert.equal(Input.validate(input), input);
      assert.deepEqual(input.facts.data, data);
      assert.equal(input.facts.visibleData, data);
      calls.push("application");
      return {
        dispose() {
          calls.push("dispose-application");
        },
      };
    },
  };
  const document = {
    ...documentEvents,
    documentElement: { dataset: { appKind: "cooking" } },
    readyState: "loading",
    getElementById(id) {
      return id === "cooking-data" ? carrier : status;
    },
  };
  const context = vm.createContext({
    window,
    document,
    parent: window.parent,
    localStorage: {},
    console,
  });
  vm.runInContext(startupSource, context);
  window.GuidePageStartup.configure({ kind: "cooking", embedded: true });
  vm.runInContext(runtimeSource, context);
  assert.deepEqual(
    calls,
    [],
    "Domain registers preparation without decoding or initializing before parser completion",
  );
  document.readyState = "interactive";
  documentEvents.dispatch("DOMContentLoaded");
  return {
    resolve,
    reject,
    data,
    text,
    window,
    carrier,
    calls,
    messages,
    ownerFrame,
    events,
    documentEvents,
    hide(persisted) {
      events.dispatch("pagehide", { persisted });
    },
    async settle() {
      for (let i = 0; i < 20; i++) {
        await Promise.resolve();
      }
      return window.GuidePageStartup.current();
    },
  };
}
(async () => {
  assert.deepEqual(await Payload.decode(fixed, format), {
    data: {},
    text: "{}",
  });
  const combatFormat = "stardew-combat-data-gzip";
  assert.deepEqual(
    await Payload.decode({ ...fixed, format: combatFormat }, combatFormat),
    { data: {}, text: "{}" },
  );
  await assert.rejects(Payload.decode(fixed, combatFormat));
  for (const expected of [undefined, null, "", " " + format, 123]) {
    await assert.rejects(
      Payload.decode(fixed, expected),
      /Explicit JSON payload format/,
    );
  }
  const text =
    '{"id":"(O)料理","name":"汤🍲","text":"\\u003c/script>","values":[null,false,-0.5]}';
  const unicode = await Payload.decode(fromText(text), format);
  assert.equal(unicode.text, text);
  assert.deepEqual(unicode.data, {
    id: "(O)料理",
    name: "汤🍲",
    text: "</script>",
    values: [null, false, -0.5],
  });
  const invalid = [
    null,
    [],
    {},
    Object.assign(Object.create(fixed), {}),
    { ...fixed, [Symbol("undeclared")]: true },
    { ...fixed, format: "stardew-cooking-data-gzip-v0" },
    { ...fixed, extra: true },
    { format, bytes: 2 },
    { ...fixed, bytes: 0 },
    { ...fixed, bytes: -1 },
    { ...fixed, bytes: 2.5 },
    { ...fixed, bytes: NaN },
    { ...fixed, bytes: Number.MAX_SAFE_INTEGER + 1 },
    { ...fixed, data: null },
    { ...fixed, data: "" },
    { ...fixed, data: " " + fixed.data },
    { ...fixed, data: fixed.data.replace(/A==$/, "B==") },
    { ...fixed, data: fixed.data.replace(/=+$/, "") },
    { ...fixed, data: "____" },
    { ...fixed, bytes: 1 },
    { ...fixed, bytes: 3 },
  ];
  for (const wrapper of invalid) {
    await assert.rejects(Payload.decode(wrapper, format));
  }
  const corrupt = Buffer.from(fixed.data, "base64");
  corrupt[corrupt.length - 8] ^= 1;
  for (const bytes of [
    corrupt,
    Buffer.from(fixed.data, "base64").subarray(0, 12),
    Buffer.from("{}"),
  ]) {
    await assert.rejects(
      Payload.decode({ ...fixed, data: bytes.toString("base64") }, format),
    );
  }
  for (const raw of ["[]", "null", '"text"', '{"n":NaN}', "{", "\ufeff{}"]) {
    await assert.rejects(Payload.decode(fromText(raw), format));
  }
  await assert.rejects(Payload.decode(stored([0xc3, 0x28]), format));
  const stream = globalThis.DecompressionStream;
  try {
    globalThis.DecompressionStream = undefined;
    await assert.rejects(
      Payload.decode(fixed, format),
      /decompression is unavailable/,
    );
  } finally {
    globalThis.DecompressionStream = stream;
  }
  const successful = pendingRuntime();
  assert.deepEqual(successful.calls, ["decode"]);
  assert.equal(successful.window.GuidePage, undefined);
  assert.deepEqual(successful.messages, []);
  successful.resolve({ data: successful.data, text: successful.text });
  assert.equal((await successful.settle()).phase, "ready");
  assert.deepEqual(successful.calls, [
    "decode",
    "validate",
    "resolve",
    "storage",
    "application",
    "lifecycle",
    "view",
    "init",
    "help",
  ]);
  assert.deepEqual(
    successful.messages.map((message) => message.type),
    ["stardew-ready"],
  );
  assert.equal(
    successful.events.callbacks("pagehide").length,
    1,
    "The common startup keeps the sole pagehide owner after asynchronous mount",
  );
  successful.window.GuidePageStartup.dispose();
  for (const mode of ["pagehide", "removed", "explicit-dispose"]) {
    const cancelled = pendingRuntime();
    if (mode === "pagehide") {
      cancelled.hide(false);
    } else if (mode === "removed") {
      cancelled.ownerFrame.isConnected = false;
    } else {
      cancelled.window.GuidePageStartup.dispose();
    }
    cancelled.resolve({ data: cancelled.data, text: cancelled.text });
    await cancelled.settle();
    assert.deepEqual(cancelled.calls, ["decode"]);
    assert.deepEqual(cancelled.messages, []);
    assert.equal(
      cancelled.window.GuidePage,
      undefined,
      "Late decoded data cannot publish a page or mount an application after cancellation",
    );
    assert.equal(
      cancelled.carrier.textContent,
      JSON.stringify(fixed),
      "Late data does not overwrite the current transport carrier",
    );
  }
  const persisted = pendingRuntime();
  persisted.hide(true);
  persisted.resolve({ data: persisted.data, text: persisted.text });
  assert.equal(
    (await persisted.settle()).phase,
    "starting",
    "A prepared cooking page remains pending while its document is parked in BFCache",
  );
  assert.deepEqual(persisted.calls, [
    "decode",
    "validate",
    "resolve",
    "storage",
    "application",
    "lifecycle",
    "view",
    "init",
    "help",
  ]);
  assert.deepEqual(
    persisted.messages,
    [],
    "A parked asynchronous preparation cannot announce readiness",
  );
  persisted.events.dispatch("pageshow", { persisted: true });
  assert.equal((await persisted.settle()).phase, "ready");
  assert.deepEqual(
    persisted.messages.map((message) => message.type),
    ["stardew-ready"],
  );
  persisted.events.dispatch("pageshow", { persisted: true });
  assert.deepEqual(
    persisted.messages.map((message) => message.type),
    ["stardew-ready"],
    "Resuming an already prepared page never repeats its readiness notification",
  );
  assert.deepEqual(
    persisted.calls,
    [
      "decode",
      "validate",
      "resolve",
      "storage",
      "application",
      "lifecycle",
      "view",
      "init",
      "help",
    ],
    "Resume uses the accepted page without decoding or initializing again",
  );
  persisted.window.GuidePageStartup.dispose();
  const cancelledFailure = pendingRuntime();
  cancelledFailure.hide(false);
  cancelledFailure.reject(Error("disposed pending failure"));
  await cancelledFailure.settle();
  assert.deepEqual(cancelledFailure.messages, []);
  assert.equal(cancelledFailure.window.GuidePage, undefined);
  const failed = pendingRuntime();
  failed.reject(new Error("fixed decode failure"));
  assert.equal((await failed.settle()).phase, "failed");
  assert.deepEqual(
    failed.messages.map((message) => [
      message.type,
      message.kind,
      message.protocolVersion,
    ]),
    [["stardew-bootstrap-error", "cooking", 1]],
  );
  assert.equal(failed.window.GuidePage, undefined);
  assert.equal(failed.events.callbacks("pagehide").length, 0);
  const invalidModel = pendingRuntime();
  invalidModel.window.GuideCookingModel.validate = () => {
    throw Error("invalid decoded schema");
  };
  invalidModel.resolve({ data: invalidModel.data, text: invalidModel.text });
  assert.equal((await invalidModel.settle()).phase, "failed");
  assert.deepEqual(
    invalidModel.messages.map((message) => message.type),
    ["stardew-bootstrap-error"],
  );
  assert.equal(invalidModel.window.GuidePage, undefined);
  console.log(
    "PASS: cooking fixed gzip/UTF-8/byte/format fixtures, strict transport " +
      "failures and asynchronous runtime cancellation/error contracts.",
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
