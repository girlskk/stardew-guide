"use strict";
const assert = require("node:assert/strict");
const { modules } = require("../../tools/checks/entity_descriptions.cjs");
const bundle = (fragments) => ({
  assemblies: {
    one: { definition: { fragments } },
    two: { definition: { fragments: {} } },
  },
});
const resource = (id, text) => ({
  identity: "resource:web/pc/" + id,
  kind: "script",
  text,
});
let checks = 0;
function test(run) {
  run();
  checks++;
}
test(() => {
  const reader = modules(
    bundle({
      a: resource(
        "domain/a.js",
        "module.exports={value:require('./b.js').value+1}",
      ),
      b: resource("domain/b.js", "module.exports={value:6}"),
    }),
  );
  assert.equal(reader.load("web/pc/domain/a.js").value, 7);
  assert.equal(
    reader.load("web/pc/domain/a.js"),
    reader.load("web/pc/domain/a.js"),
  );
  assert.deepEqual(reader.identities(), [
    "web/pc/domain/a.js",
    "web/pc/domain/b.js",
  ]);
});
test(() =>
  assert.throws(
    () =>
      modules(
        bundle({
          a: resource("a.js", "module.exports=1"),
          b: resource("a.js", "module.exports=2"),
        }),
      ),
    /Conflicting/,
  ),
);
test(() =>
  assert.throws(
    () =>
      modules(bundle({ a: resource("a.js", "require('node:fs')") })).load(
        "web/pc/a.js",
      ),
    /Only declared/,
  ),
);
test(() =>
  assert.throws(
    () =>
      modules(
        bundle({ a: resource("a.js", "require('../../outside.js')") }),
      ).load("web/pc/a.js"),
    /escapes/,
  ),
);
test(() =>
  assert.throws(
    () => modules(bundle({})).load("web/pc/undeclared.js"),
    /Missing declared/,
  ),
);
test(() => {
  const reader = modules(
    bundle({
      app: resource(
        "features/fish/application.js",
        "module.exports=require('../../../core/domains/fish/prices.ts')",
      ),
      core: {
        identity: "resource:.build/pc/browser-runtime/fish-prices.js",
        kind: "script",
        text: "var GuideFishPrices={fixturePrice:45};",
      },
    }),
  );
  assert.equal(
    reader.load("web/pc/features/fish/application.js").fixturePrice,
    45,
  );
  assert.deepEqual(reader.identities(), [
    ".build/pc/browser-runtime/fish-prices.js",
    "web/pc/features/fish/application.js",
  ]);
});
test(() => {
  const reader = modules(
    bundle({
      a: resource(
        "a.js",
        "module.exports={document:typeof document,window:typeof window,storage:typeof localStorage}",
      ),
      html: {
        identity: "template:ignored",
        kind: "html",
        text: "<script>throw new Error()</script>",
      },
    }),
  );
  assert.equal(reader.load("web/pc/a.js").document, "undefined");
  assert.equal(reader.load("web/pc/a.js").window, "undefined");
  assert.equal(reader.load("web/pc/a.js").storage, "undefined");
});
process.stdout.write(JSON.stringify({ status: "passed", checks }));
