// Current public entry/lifecycle, unchanged source and explicit facts. No layout claims.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { environment } = require("../helpers/dom-environment.cjs");
const { catalogue } = require("../helpers/combat-fixture.cjs");
const State = require("../../web/pc/features/combat/state.js");
const { gzipSync } = require("node:zlib");
const work = path.resolve(__dirname, "../..");
const data = catalogue();
const key = "stardew-guide-combat-v11:modded";
const storage = new Map([
  [
    key,
    JSON.stringify(
      State.patch(data, State.defaults(data), {
        categories: { equipment: "shields" },
      }),
    ),
  ],
]);
const scripts = [
  "ui/dialog-chrome.js",
  "../../.build/pc/browser-runtime/professions.js",
  "contracts/global-conditions.js",
  "contracts/page-context.js",
  "contracts/effective-input.js",
  "shell/conditions-runtime.js",
  "ui/search-text.js",
  "ui/comparison-panel.js",
  "ui/semantic-columns.js",
  "ui/device-picker.js",
  "ui/search-choice.js",
  "ui/presentation.js",
  "platform/report-visibility.js",
  "platform/page-lifecycle.js",
  "ui/table-toolbar.js",
  "ui/table-pagination.js",
  "ui/table-sort.js",
  "ui/column-order.js",
  "features/combat/definitions.js",
  "features/combat/state.js",
  "features/combat/content-model.js",
  "features/combat/probability.js",
  "../core/domains/equipment/comparison.js",
  "features/combat/model.js",
  "features/items/model.js",
  "features/items/descriptor.js",
  "features/combat/application.js",
  "features/combat/storage.js",
  "features/combat/columns.js",
  "features/combat/view.js",
  "features/combat/runtime.js",
];
assert.equal(State.defaults(data).schemaVersion, 11);
scripts.unshift("platform/json-payload.js");
const template = fs
  .readFileSync(
    path.join(work, "pipeline/src/stardew_guide/render/templates/combat.html"),
    "utf8",
  )
  .replace("${help}", '<section id="guide-data-info" hidden></section>')
  .replace(/\$\{[^}]+\}/g, "");
const source =
  `<script>
    window.GUIDE_CONTENT_PACKS = ["BF"];
  </script>` +
  scripts
    .map(
      (name) =>
        "<script>" +
        fs.readFileSync(path.join(work, "web/pc", name), "utf8") +
        "</script>",
    )
    .join("");
const decodedText = JSON.stringify(data);
const wrapper = {
  format: "stardew-combat-data-gzip",
  bytes: Buffer.byteLength(decodedText),
  data: gzipSync(decodedText).toString("base64"),
};
async function main() {
  const cancelled = environment(
    template.replace("</body>", source + "</body>"),
    new Map(),
    { bubbleClicks: true, jsonValues: { "combat-data": wrapper } },
  );
  cancelled.context.btoa = btoa;
  const carrier = cancelled.doc.getElementById("combat-data").textContent;
  assert.equal(
    await cancelled.context.GuidePageEntry.prepare({ isCurrent: () => false }),
    null,
  );
  assert.equal(cancelled.context.GuidePage, undefined);
  assert.equal(
    cancelled.doc.getElementById("combat-data").textContent,
    carrier,
    "Late decode cannot overwrite an abandoned combat carrier",
  );
  const failed = environment(
    template.replace("</body>", source + "</body>"),
    new Map(),
    {
      bubbleClicks: true,
      jsonValues: { "combat-data": { ...wrapper, bytes: wrapper.bytes + 1 } },
    },
  );
  failed.context.btoa = btoa;
  const brokenCarrier = failed.doc.getElementById("combat-data").textContent;
  await assert.rejects(
    failed.context.GuidePageEntry.prepare({ isCurrent: () => true }),
    /byte count mismatch/,
  );
  assert.equal(failed.context.GuidePage, undefined);
  assert.equal(
    failed.doc.getElementById("combat-data").textContent,
    brokenCarrier,
    "Asynchronous bad-wrapper failure cannot publish state or replace the transport",
  );
  const env = environment(
    template.replace("</body>", source + "</body>"),
    storage,
    { bubbleClicks: true, jsonValues: { "combat-data": wrapper } },
  );
  const w = env.context;
  w.btoa = btoa;
  const prepared = await w.GuidePageEntry.prepare({ isCurrent: () => true });
  const api = prepared.page;
  const uninitializedStorage = storage.get(key);
  const uninitializedBody = env.doc.getElementById("combat-tables").innerHTML;
  assert.equal(api.isActive(), false);
  assert.equal(
    w.GuideItemFacet.query({ id: "(W)4" }, w.GuideConditions.defaults()).status,
    "ready",
  );
  assert.equal(
    w.GuideItemFacet.entity(
      { kind: "combat-location", id: "fixture:location" },
      w.GuideConditions.defaults(),
    ).status,
    "ready",
  );
  assert.equal(
    w.GuideItemFacet.entity(
      { kind: "combat-skill", id: "fixture:skill" },
      w.GuideConditions.defaults(),
    ).status,
    "unavailable",
  );
  assert.equal(
    api.isActive(),
    false,
    "Related entity facets also remain callable before lifecycle initialization",
  );
  assert.equal(storage.get(key), uninitializedStorage);
  assert.equal(
    env.doc.getElementById("combat-tables").innerHTML,
    uninitializedBody,
    "Hidden ready provider does not activate, draw or save preferences",
  );
  api.init();
  const initial = JSON.stringify(api.current().preferences);
  let result = api.route({ view: "equipment", category: "shields" });
  assert.equal(result.replace, true);
  assert.equal(api.current().context.category, "melee");
  assert.equal(
    JSON.stringify(api.current().preferences),
    initial,
    "Fallback does not save effective selection",
  );
  assert.equal(
    env.messages.filter((message) => message.type === "stardew-link").length,
    1,
  );
  api.route({ view: "equipment", category: "shields" });
  assert.equal(
    env.messages.filter((message) => message.type === "stardew-link").length,
    1,
    "Same rejected route notifies once",
  );
  api.route({ view: "equipment", category: "melee", preserveSelection: true });
  assert.equal(api.current().preferences.categories.equipment, "shields");
  api.route({ view: "forging", category: "forge" });
  assert.equal(
    api.current().preferences.role,
    "forging",
    "A real external role selection is saved",
  );
  const revision = api.current().revision;
  api.route({ view: "forging", category: "forge" });
  assert.equal(
    api.current().revision,
    revision,
    "Equal route activation does not redraw or write",
  );
  w.GuideConditionRuntime.update(
    w.GuideConditions.selectAssumption(
      w.GuideConditionRuntime.current(),
      "coalPrice",
      300,
    ),
  );
  assert.equal(
    api.current().revision,
    revision + 1,
    "Only one global-condition subscription is installed",
  );
  api.navigate({
    role: "equipment",
    entity: { kind: "combat-item", id: "(W)4" },
  });
  assert.equal(
    env.messages.at(-1).hash,
    "#/combat/equipment?entity=combat-item&id=(W)4",
  );
  assert.equal(
    env.doc.getElementById("combat-data").textContent,
    decodedText,
    "Successful shared decoding restores complete public combat JSON text",
  );
  const before = storage.get(key);
  const body = env.doc.getElementById("combat-forging-forge-table").innerHTML;
  api.deactivate();
  api.updateConditions({
    ...api.current().conditions,
    revision: api.current().conditions.revision + 1,
  });
  assert.equal(storage.get(key), before);
  assert.equal(
    env.doc.getElementById("combat-forging-forge-table").innerHTML,
    body,
  );
  api.activate({ view: "forging", category: "forge" });
  api.dispose();
  assert(api.isDisposed());
  assert.equal(api.activate({ view: "equipment", category: "melee" }), false);
  assert.equal(
    env.doc.querySelectorAll(".guide-column-tools,[data-guide-control-group]")
      .length,
    0,
  );
  console.log(
    "PASS combat runtime: strict compressed entry, complete public JSON, " +
      "late/bad-wrapper guards, persisted real routes, temporary fallback " +
      "preservation, one notification/subscription, idempotent activation, " +
      "public entity hash, inactive draw/write rejection and disposal.",
  );
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
