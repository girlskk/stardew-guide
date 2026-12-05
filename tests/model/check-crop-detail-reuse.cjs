// Explicit aging scenario and all crop/processing item-name adapters use real current views.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { environment } = require("../helpers/dom-environment.cjs");
const read = (relative) =>
  fs.readFileSync(path.resolve(__dirname, "../..", relative), "utf8");
const script = (relative) => "<script>" + read(relative) + "</script>";
const template = read(
  "pipeline/src/stardew_guide/render/templates/crop-detail-dialog.html",
);
const result = {
  status: "ready",
  reference: {
    kind: "aging",
    plantingId: "native-seed",
    routeId: "native-route",
  },
  plant: { id: "native-seed", itemId: "different-primary-output" },
  aging: {
    routeId: "native-route",
    itemId: "actual-raw",
    name: "同名原料",
    path: "明确陈酿路线",
    input: 2,
    days: 14,
    sale: 80,
    net: 30,
    efficiency: 2,
  },
  conditions: { coalPrice: 15 },
};
(async () => {
  const e = environment(
    "<html><body>" +
      template +
      '<button id="origin">陈酿路线</button>' +
      script("web/pc/ui/semantic-columns.js") +
      script("web/pc/ui/search-text.js") +
      script("web/pc/ui/dialog-chrome.js") +
      script("web/pc/features/crops/detail-view.js") +
      "</body></html>",
  );
  let active = true;
  const requests = [];
  const dialog = e.doc.getElementById("crop-detail-dialog");
  const button = e.doc.getElementById("origin");
  const manager = e.context.GuideCropDetailView.create({
    dialog,
    isActive: () => active,
    context: () => "aging:all",
    query: (reference) =>
      new Promise((resolve) => requests.push({ reference, resolve })),
  });
  const originalHref = e.context.location.href;
  const routeReference = {
    kind: "aging",
    plantingId: "native-seed",
    routeId: "native-route",
  };
  assert.equal(
    manager.open({ kind: "plant", plantingId: "native-seed" }, button),
    false,
    "The name-only plant modal is retired",
  );
  const opened = manager.open(routeReference, button);
  assert.deepEqual(
    JSON.parse(JSON.stringify(requests[0].reference)),
    routeReference,
  );
  requests[0].resolve(result);
  assert.equal(await opened, true);
  assert(dialog.open);
  assert.equal(dialog.dataset.plantingId, "native-seed");
  assert.equal(
    dialog.dataset.itemId,
    "actual-raw",
    "The route retains its actual native raw material, not the primary crop output",
  );
  assert.equal(dialog.dataset.routeId, "native-route");
  assert.equal(
    e.doc.querySelectorAll(
      [
        '[data-detail-section="plant"]',
        '[data-detail-section="maturity"]',
        '[data-detail-section="outputs"]',
        '[data-detail-section="honey"]',
      ].join(","),
    ).length,
    0,
  );
  assert.equal(
    e.doc.querySelector('[data-detail-section="aging"]').dataset.sale,
    "80",
  );
  dialog.scrollTop = 77;
  const refresh = manager.refresh();
  requests.at(-1).resolve({ ...result, aging: { ...result.aging, sale: 100 } });
  assert.equal(await refresh, true);
  assert.equal(dialog.scrollTop, 77);
  assert.equal(
    e.doc.querySelector('[data-detail-section="aging"]').dataset.sale,
    "100",
  );
  let itemReference;
  let itemOptions;
  e.context.GuideItemDetails = {
    open(reference, options) {
      itemReference = reference;
      itemOptions = options;
      return true;
    },
  };
  dialog.scrollTop = 67;
  e.doc.querySelector("[data-crop-route-input]").click();
  dialog.dispatchEvent({ type: "close" });
  assert.equal(dialog.open, false);
  assert.deepEqual(JSON.parse(JSON.stringify(itemReference)), {
    id: "(O)actual-raw",
    quality: 0,
    preserve: null,
  });
  assert.equal(itemOptions.onReturn(), true);
  requests.at(-1).resolve(result);
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  assert(dialog.open);
  assert.equal(dialog.scrollTop, 67);
  assert.equal(
    itemOptions.resolveTrigger(),
    e.doc.querySelector("[data-crop-route-input]"),
  );
  const late = manager.refresh();
  manager.deactivate();
  requests.at(-1).resolve(result);
  await late;
  assert.equal(dialog.open, false);
  assert.equal(itemOptions.onReturn(), false);
  const count = requests.length;
  manager.refresh();
  assert.equal(requests.length, count);
  active = false;
  assert.equal(manager.open(routeReference, button), false);
  manager.dispose();
  assert.equal(e.context.location.href, originalHref);
  const processing = environment(
    '<html><body><table><tbody><tr data-record-id="route-a"><td id="name">' +
      '</td></tr><tr data-record-id="route-b"><td id="other"></td></tr>' +
      "</tbody></table>" +
      script("web/pc/ui/semantic-columns.js") +
      script("web/pc/ui/search-text.js") +
      `<script>
        window.GuideCropInput = {
          facts: { registry: [], index: {}, deviceAcquisition: {} },
        };
        window.GuideEffectiveInput = { validate: (value) => value };
      </script>` +
      script("web/pc/features/processing/comparison.js") +
      "</body></html>",
  );
  let reference;
  let options;
  processing.context.GuideItemDetails = {
    open(ref, opts) {
      reference = ref;
      options = opts;
      return true;
    },
  };
  const create = processing.context.createProcessingIngredientName;
  const name = processing.doc.getElementById("name");
  const other = processing.doc.getElementById("other");
  const source = create("seed-a", "相同显示名", "", "item-a");
  name.append(source);
  other.append(create("seed-a", "相同显示名", "", "item-a"));
  source.click();
  assert.deepEqual(JSON.parse(JSON.stringify(reference)), {
    id: "(O)item-a",
    quality: 0,
    preserve: null,
  });
  assert.equal(options.trigger, source);
  const replacement = create("seed-a", "相同显示名", "", "item-a");
  name.replaceChildren(replacement);
  assert.equal(
    options.resolveTrigger(),
    replacement,
    "Return focus binds the same native item, seed and route after redraw",
  );
  name.replaceChildren(create("seed-b", "相同显示名", "", "item-b"));
  assert.equal(
    options.resolveTrigger(),
    null,
    "A different item with the same display label is never substituted",
  );
  assert.equal(
    processing.doc.querySelectorAll(
      "[data-processing-plant-detail],#crop-detail-dialog",
    ).length,
    0,
  );
  assert.equal(processing.context.GuideProcessingCropDetails, undefined);
  assert.throws(() => create("seed-a", "无身份"), /native item identity/);

  const crop = environment(
    "<html><body>" +
      template +
      ('<table><tbody><tr data-entity-id="native-seed">' +
        '<td data-column-id="name" id="crop-name"></td></tr></tbody></table>') +
      script("web/pc/ui/semantic-columns.js") +
      script("web/pc/ui/search-text.js") +
      script("web/pc/ui/dialog-chrome.js") +
      script("web/pc/features/crops/detail-view.js") +
      `<script>
        window.CropPage = {
          isActive: () => true,
          visible: () => true,
          current: () => ({ context: {} }),
          detail: () => ({ status: "unavailable" }),
          bind: (node, type, handler) => node.addEventListener(type, handler),
          register: () => {},
        };
      </script>` +
      script("web/pc/features/crops/details.js") +
      "</body></html>",
  );
  let cropRef;
  let cropOptions;
  crop.context.GuideItemDetails = {
    open(ref, opts) {
      cropRef = ref;
      cropOptions = opts;
      return true;
    },
  };
  const make = crop.context.GuideCropDetails.createItemName;
  const cell = crop.doc.getElementById("crop-name");
  const raw = { id: "(O)454", quality: 0, preserve: null };
  const rawName = make(raw, "相同显示名");
  cell.append(rawName);
  rawName.click();
  assert.deepEqual(JSON.parse(JSON.stringify(cropRef)), raw);
  assert.equal(rawName.hasAttribute("data-crop-detail-kind"), false);
  assert.equal(rawName.dataset.itemId, "454");
  const renewed = make(raw, "不同译名");
  cell.replaceChildren(renewed);
  assert.equal(cropOptions.resolveTrigger(), renewed);
  const honey = { id: "(O)340", quality: 0, preserve: "(O)flower-native" };
  const honeyName = make(honey, "相同显示名");
  cell.replaceChildren(honeyName);
  assert.equal(
    cropOptions.resolveTrigger(),
    null,
    "Return focus never substitutes a different item or flavor",
  );
  honeyName.click();
  assert.deepEqual(JSON.parse(JSON.stringify(cropRef)), honey);
  assert.throws(
    () => make({ id: "(O)454" }, "missing quality"),
    /explicit native item state/,
  );
  assert.equal(
    crop.context.GuideCropDetails.createName,
    undefined,
    "No name-only plant/honey modal factory remains",
  );
  console.log(
    "PASS crop aging scenario and public names: explicit route identity, " +
      "selected native raw item, refresh/return/cancel; qualified full item " +
      "state for harvest/honey/processing, redraw-safe identity, no legacy " +
      "plant modal",
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
