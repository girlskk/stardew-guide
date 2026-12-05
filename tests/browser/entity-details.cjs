// Actual artifact: independent entity facts, cross-domain item details and return lifecycle.
"use strict";

const { readSourceEntry } = require("../helpers/public-native-assets.cjs");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const {
  reportHandbookPaths,
  reportRelativePath,
  reportRequestPath,
  reportUrl,
} = require("../helpers/pc-report-path.cjs");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const Settings = require("../helpers/table-settings.cjs");
const SearchChoice = require("../helpers/cooking-search-choice.cjs");
const Cell = require("../helpers/item-detail-cell-oracle.cjs");
const args = {};
const legal = [
  "candidate",
  "build-root",
  "output",
  "temp",
  "visual-output",
  "visual-topics",
  "playwright",
  "chrome",
  "profiles",
  "protocols",
  "presentations",
  "cases",
  "retain-passed",
];
for (let n = 2; n < process.argv.length; n += 2) {
  const key = process.argv[n]?.slice(2);
  assert(
    process.argv[n]?.startsWith("--") &&
      legal.includes(key) &&
      process.argv[n + 1] &&
      !Object.hasOwn(args, key),
    "Explicit unique current argument required",
  );
  args[key] = process.argv[n + 1];
}
for (const key of [
  "candidate",
  "build-root",
  "output",
  "temp",
  "playwright",
  "chrome",
]) {
  assert(args[key], "Missing --" + key);
}
const candidate = path.resolve(args.candidate);
const build = path.resolve(args["build-root"]);
const output = path.resolve(args.output);
const temporary = path.resolve(args.temp);
const bytes = fs.readFileSync(candidate);
const book = readHandbook(candidate);
const packs = book.profiles.modded.contentPacks.map((row) => row.id);
const { chromium } = require(path.resolve(args.playwright));
process.env.TEMP = process.env.TMP = temporary;
const selection = {
  protocols: (args.protocols || "file,http").split(","),
  profiles: (args.profiles || "vanilla,modded").split(","),
  presentations: (args.presentations || "pc").split(","),
  cases: args.cases?.split(",") || null,
};
for (const [key, allowed] of Object.entries({
  protocols: ["file", "http"],
  profiles: ["vanilla", "modded"],
  presentations: ["pc"],
})) {
  assert(
    selection[key].length &&
      new Set(selection[key]).size === selection[key].length &&
      selection[key].every((value) => allowed.includes(value)),
  );
}
const truth = Object.fromEntries(
  selection.profiles.map((profile) => [
    profile,
    Object.fromEntries(
      ["cooking", "combat", "crop-page-model", "animal"].map((name) => [
        name,
        JSON.parse(
          fs.readFileSync(
            path.join(
              build,
              profile,
              "work",
              name.endsWith("model") ? name + ".json" : name + "-data.json",
            ),
            "utf8",
          ),
        ),
      ]),
    ),
  ]),
);
const existing = fs.existsSync(output)
  ? JSON.parse(fs.readFileSync(output, "utf8"))
  : null;
const prior = args["retain-passed"] ? existing : null;
const previousCandidates =
  existing && existing.artifact.path !== candidate
    ? [
        ...(existing.previousCandidates || []),
        {
          artifact: existing.artifact,
          buildRoot: existing.buildRoot,
          startedAt: existing.startedAt,
          finishedAt: existing.finishedAt,
          selection: existing.selection,
          counts: existing.counts,
          acceptance: existing.acceptance || null,
          visuals: existing.visuals || [],
          testCorrections: existing.testCorrections || [],
          attempts: (existing.attempts || []).filter(
            (attempt) => attempt.failures?.length || attempt.interrupted,
          ),
          notRun: existing.notRun || null,
          checks: existing.checks.map(
            ({ protocol, profile, presentation, id, status, error }) => ({
              protocol,
              profile,
              presentation,
              id,
              status,
              ...(error
                ? {
                    error: error.split("\n")[0],
                  }
                : {}),
            }),
          ),
          errors: existing.errors.map(({ type, message }) => ({
            type,
            message: message.split("\n")[0],
          })),
        },
      ]
    : existing?.previousCandidates || [];
if (prior) {
  assert.equal(args["retain-passed"], "yes");
  assert.equal(prior.artifact.path, candidate);
  assert.equal(prior.artifact.bytes, bytes.length);
  assert.equal(prior.buildRoot, build);
  assert.equal(
    prior.errors.length,
    0,
    "Cannot suppress unresolved runtime errors",
  );
}
const report = {
  schemaVersion: 1,
  batch: "entity-details",
  startedAt: new Date().toISOString(),
  artifact: {
    path: candidate,
    bytes: bytes.length,
    format: book.rawPayload.format,
  },
  buildRoot: build,
  selection,
  environment: {
    platform: process.platform,
    node: process.version,
    playwright: require(
      path.join(path.resolve(args.playwright), "package.json"),
    ).version,
    chromeExecutable: path.resolve(args.chrome),
    headless: true,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    viewports: {
      pc: {
        width: 1920,
        height: 1080,
      },
    },
  },
  previousCandidates,
  scope:
    "Real same-batch candidate; explicit protocol/profile/viewport " +
    "selection. Current maintenance acceptance is PC Windows Chrome. " +
    "Structured native-ID oracles, real name actions, no product source " +
    "overlay; historical touch results retain their original scope.",
  bindings: [],
  checks: prior
    ? prior.checks
        .filter((row) => row.status === "passed")
        .map((row) => ({
          ...row,
          evidenceOrigin: row.evidenceOrigin || {
            startedAt: prior.startedAt,
            artifact: prior.artifact,
          },
        }))
    : [],
  attempts: prior
    ? [
        ...(prior.attempts || []),
        {
          startedAt: prior.startedAt,
          counts: prior.counts,
          failures: prior.checks
            .filter((row) => row.status === "failed")
            .map(({ id, error, ...identity }) => ({
              id,
              ...identity,
              error: error.split("\n")[0],
            })),
        },
      ]
    : [],
  errors: [],
  visuals: prior ? [...(prior.visuals || [])] : [],
};
for (const dir of [
  temporary,
  path.dirname(output),
  ...(args["visual-output"] ? [path.resolve(args["visual-output"])] : []),
]) {
  fs.mkdirSync(dir, {
    recursive: true,
  });
}
const save = () => {
  report.visuals = [
    ...new Map(report.visuals.map((visual) => [visual.path, visual])).values(),
  ];
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
};
const attr = (name, value) => "[" + name + "=" + JSON.stringify(value) + "]";
const press = (locator, i) => Settings.press(locator);
const paint = (frame) =>
  frame.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
function binding() {
  for (const profile of selection.profiles) {
    const bundle = JSON.parse(
      fs.readFileSync(
        path.join(build, profile, "work/profile-bundle.json"),
        "utf8",
      ),
    );
    for (const kind of [
      "planting",
      "processing",
      "fish",
      "animals",
      "cooking",
      "combat",
    ]) {
      assert.equal(
        book.profiles[profile].pages[kind],
        bundle.pages[kind],
        profile + "/" + kind + " is the same-batch complete page",
      );
      report.bindings.push({
        profile,
        kind,
        candidateEqualsBundle: true,
      });
    }
  }
}
async function route(page, hash) {
  await page.evaluate((hash) => {
    location.hash = hash;
  }, hash);
  await page.waitForFunction(
    (hash) => {
      const h = document.querySelector("#app-content iframe:not([hidden])");
      const api = h?.contentWindow?.GuidePage;
      if (
        location.hash !== hash ||
        !api?.isActive() ||
        !document.getElementById("app-loading")?.hidden
      ) {
        return false;
      }
      const p = hash.split("?")[0].slice(2).split("/");
      const view =
        p[0] === "processing"
          ? p[1] === "animals"
            ? "catalogue"
            : p[1] === "fish"
              ? "processing"
              : p[1] === "crops"
                ? "processing"
                : p[1]
          : p[1];
      return api.current().context.view === view;
    },
    hash,
    {
      timeout: 120000,
    },
  );
  const h = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  try {
    const frame = await h.contentFrame();
    await paint(frame);
    return frame;
  } finally {
    await h.dispose();
  }
}
const itemDialog = (page) => page.locator("#item-detail-dialog");
async function query(page, reference) {
  return page.evaluate(async (reference) => {
    if (!window.GuideItemDetailService?.query) {
      throw new Error("Missing public item detail service");
    }
    return await window.GuideItemDetailService.query(reference);
  }, reference);
}
function itemResult(result, id) {
  assert.equal(result.status, "ready", "Known native item is available: " + id);
  assert.equal(result.item.id, id);
  assert(result.item.name);
  assert(Array.isArray(result.sections), "Independent item sections");
  assert(Array.isArray(result.variants));
  assert(Array.isArray(result.flavors));
  assert.equal(
    new Set(result.flavors.map((flavor) => flavor.preserve)).size,
    result.flavors.length,
    "Native preserves define unique flavor groups",
  );
  assert.equal(
    new Set(result.sections.map((section) => section.id)).size,
    result.sections.length,
    "Stable section identities",
  );
  return result;
}
async function waitItem(page, id) {
  await itemDialog(page).waitFor({
    state: "visible",
  });
  await page.waitForFunction(
    (id) => {
      const dialog = document.getElementById("item-detail-dialog");
      return (
        dialog?.dataset.itemId === id &&
        dialog.querySelector(".item-detail-summary")
      );
    },
    id,
    {
      timeout: 60000,
    },
  );
  assert.equal(await itemDialog(page).getAttribute("data-item-id"), id);
  return itemDialog(page);
}
const oneDecimal = new Intl.NumberFormat("zh-CN", {
  maximumFractionDigits: 1,
});
const displayedValue = (value) =>
  Cell.cellText(value, (primitive) =>
    primitive === null
      ? "待补充"
      : typeof primitive === "boolean"
        ? primitive
          ? "是"
          : "否"
        : typeof primitive === "number"
          ? oneDecimal.format(Math.abs(primitive) < 0.05 ? 0 : primitive)
          : String(primitive),
  );
async function renderedItem(page, result) {
  assert(
    !Object.hasOwn(result, "controls"),
    "Detail controls belong to their sections",
  );
  const expectedControls = result.sections.flatMap((section) =>
    (section.controls || []).map((control) => ({
      section: section.id,
      id: control.id,
      label: control.label,
      type: control.kind === "choice" ? "select" : "checkbox",
      ...(control.kind === "choice"
        ? {
            value: control.value,
          }
        : {
            checked: control.checked,
          }),
    })),
  );
  const actualControls = await itemDialog(page)
    .locator("[data-item-preview-control]")
    .evaluateAll((nodes) =>
      nodes.map((node) => ({
        section:
          node.closest("[data-item-section]")?.dataset.itemSection || null,
        id: node.dataset.itemPreviewControl,
        label: node.getAttribute("aria-label"),
        type: node.tagName === "SELECT" ? "select" : node.type,
        ...(node.tagName === "SELECT"
          ? {
              value: node.value,
            }
          : {
              checked: node.checked,
            }),
      })),
    );
  assert.deepEqual(
    actualControls,
    expectedControls,
    "Every control belongs to its exact native result section, including " +
      "same-ID controls at separate native locations",
  );
  const dialog = itemDialog(page);
  assert.deepEqual(
    await dialog
      .locator("[data-item-section]")
      .evaluateAll((nodes) => nodes.map((node) => node.dataset.itemSection)),
    [
      ...(result.acquisitions?.length ? ["acquisitions"] : []),
      ...result.sections.map((section) => section.id),
    ],
    "Every current provider section is rendered once",
  );
  assert.equal(
    await dialog.getAttribute("data-variant-id"),
    result.selectedVariantId || "",
    "The original native exact variant is retained",
  );
  assert.equal(
    await dialog.getAttribute("data-flavor-id"),
    result.selectedFlavorId || "",
  );
  assert.equal(
    await dialog.locator("[data-item-variant]").count(),
    0,
    "There is no quality selector",
  );
  const flavors = result.flavors;
  const showFlavor =
    flavors.length > 1 || (flavors.length && result.selectedFlavorId === null);
  const selector = dialog.locator("[data-item-flavor]");
  assert.equal(
    await selector.count(),
    showFlavor ? 1 : 0,
    "Only distinct native preserves require a flavor selector",
  );
  if (showFlavor) {
    const ids = flavors.map((flavor) => flavor.id);
    const unmatched = result.selectedFlavorId === null;
    assert.deepEqual(
      await selector
        .locator("option")
        .evaluateAll((nodes) => nodes.map((node) => node.value)),
      unmatched ? ["", ...ids] : ids,
    );
    assert.deepEqual(
      await selector
        .locator("option")
        .evaluateAll((nodes) =>
          nodes
            .filter((node) => node.value !== "")
            .map((node) => node.textContent),
        ),
      flavors.map((flavor) => flavor.label),
      "Flavor names come from the native ingredient, without repeated quality options",
    );
    assert.equal(
      await selector.inputValue(),
      unmatched ? "" : result.selectedFlavorId,
    );
    if (unmatched) {
      const placeholder = selector.locator('option[value=""]');
      assert.equal(
        await placeholder.evaluate((option) => option.disabled),
        true,
      );
      assert.equal(
        await placeholder.textContent(),
        "所选口味或变体未收录，请选择",
      );
    }
  }
  const rendered = new Map(
    await dialog.locator("[data-item-section]").evaluateAll((nodes) =>
      nodes.map((node) => [
        node.dataset.itemSection,
        {
          text: node.textContent,
          facts: [...node.querySelectorAll(":scope>dl>dt")].map((term) => ({
            label: term.textContent,
            value: term.nextElementSibling.textContent,
          })),
          rows: [...node.querySelectorAll("tbody>tr")].map((row) =>
            [...row.cells].map((cell) => cell.textContent),
          ),
        },
      ]),
    ),
  );
  if (result.acquisitions?.length) {
    assert.deepEqual(
      rendered.get("acquisitions").rows,
      result.acquisitions.map((row) => [
        Cell.sourceText(row),
        displayedValue(row.cost) || "—",
        displayedValue(row.quantity) || "—",
        displayedValue(row.condition) || "—",
      ]),
      "Typed acquisition cells render once without parsing domain tables",
    );
  }
  for (const section of result.sections) {
    const actual = rendered.get(section.id);
    assert(actual.text.includes(section.title));
    for (const value of section.paragraphs || []) {
      if (value) {
        assert(actual.text.includes(displayedValue(value)));
      }
    }
    assert.deepEqual(
      actual.facts,
      (section.facts || [])
        .filter((fact) => fact.value !== "" && fact.value !== "—")
        .map((fact) => ({
          label: fact.label,
          value: displayedValue(fact.value),
        })),
      "Facts render with at most one decimal and preserve the raw model",
    );
    assert.deepEqual(
      actual.rows,
      (section.rows?.values || []).map((row) => row.map(displayedValue)),
      "Every displayed current table row uses the same numeric presentation contract",
    );
  }
}
async function frameCorner(locator, i) {
  const geometry = await locator.evaluate((dialog) => {
    const close = dialog.querySelector(":scope>.guide-dialog-close");
    const scroll = GuideDialogChrome.scroller(dialog);
    const offset = scroll.scrollTop;
    scroll.scrollTop = scroll.scrollHeight;
    const box = dialog.getBoundingClientRect();
    const corner = close?.getBoundingClientRect();
    const symbol = close?.querySelector(".guide-dialog-close-symbol");
    const result = {
      id: dialog.id,
      directOwner: close?.parentElement === dialog,
      outsideContent: !scroll.contains(close),
      box: {
        top: box.top,
        left: box.left,
        right: box.right,
        bottom: box.bottom,
      },
      corner: corner
        ? {
            top: corner.top,
            left: corner.left,
            right: corner.right,
            bottom: corner.bottom,
            width: corner.width,
            height: corner.height,
          }
        : null,
      symbol: symbol?.textContent,
      symbolDisplay: symbol ? getComputedStyle(symbol).display : null,
      viewport: {
        width: innerWidth,
        height: innerHeight,
      },
      label: close?.getAttribute("aria-label"),
    };
    scroll.scrollTop = offset;
    return result;
  });
  assert(
    geometry.directOwner && geometry.outsideContent,
    "Dismissal belongs to the dialog frame",
  );
  assert(geometry.label);
  return geometry;
}
async function closeItem(page, i) {
  await frameCorner(itemDialog(page), i);
  await press(itemDialog(page).locator("[data-item-detail-close]"), i);
  await itemDialog(page).waitFor({
    state: "hidden",
  });
  await paint(page);
}
async function focused(frame, locator) {
  const handle = await locator.elementHandle();
  try {
    await frame.waitForFunction(
      (node) => node === document.activeElement,
      handle,
      {
        timeout: 5000,
      },
    );
  } finally {
    await handle.dispose();
  }
}
async function openClient(page, frame, reference) {
  const before = await page.evaluate(() => ({
    hash: location.hash,
    active: document.querySelector("#app-content iframe:not([hidden])")?.id,
  }));
  await frame.evaluate((reference) => {
    assertAvailable();
    window.GuideItemDetails.open(reference);
    function assertAvailable() {
      if (!window.GuideItemDetails?.open) {
        throw new Error("Missing current item client");
      }
    }
  }, reference);
  const canonical = await query(page, reference);
  await waitItem(
    page,
    canonical.status === "ready" ? canonical.reference.id : reference.id,
  );
  await renderedItem(page, canonical);
  const after = await page.evaluate(() => ({
    hash: location.hash,
    active: document.querySelector("#app-content iframe:not([hidden])")?.id,
  }));
  assert.deepEqual(
    after,
    before,
    "Item facts are opened in place without activating a provider",
  );
  const activeHidden = await page.evaluate(() =>
    [...document.querySelectorAll("#app-content iframe[hidden]")]
      .filter((frame) => frame.contentWindow?.GuidePage?.isActive())
      .map((frame) => frame.id),
  );
  assert.deepEqual(
    activeHidden,
    [],
    "Read-only providers do not activate hidden domain pages",
  );
  return before;
}
function sectionData(result) {
  return {
    item: result.item,
    variants: result.variants,
    selectedVariantId: result.selectedVariantId,
    flavors: result.flavors,
    selectedFlavorId: result.selectedFlavorId,
    sections: result.sections,
  };
}
async function nameItemReference(button, itemAttribute = "data-item-id") {
  const raw = await button.getAttribute(itemAttribute);
  const quality = await button.getAttribute("data-item-quality");
  const preserve = await button.getAttribute("data-item-preserve");
  assert(raw, "A real item name carries its native identity");
  assert.notEqual(quality, null, "A real item name carries explicit quality");
  assert.notEqual(
    preserve,
    null,
    "A real item name carries explicit preserve state",
  );
  // Shared animal/fish atlas markers store raw preserve IDs; crop name markers
  // carry the already qualified item reference supplied by their crop adapter.
  return {
    id: raw.startsWith("(") ? raw : "(O)" + raw,
    quality: Number(quality),
    preserve: preserve
      ? itemAttribute === "data-atlas-input-id"
        ? "(O)" + preserve
        : preserve
      : null,
  };
}
const nativeAcquisitionCache = new Map();
function nativeAcquisitionBounds(profile, data) {
  if (nativeAcquisitionCache.has(profile)) {
    return nativeAcquisitionCache.get(profile);
  }
  const root = path.resolve(__dirname, "../../data_sources");
  const manifest = JSON.parse(
    fs.readFileSync(path.join(root, "catalogues/cooking.json"), "utf8"),
  );
  const asset = (id) => {
    const entry = manifest.entries.find(
      (entry) =>
        entry.id === id &&
        entry.origin === (profile === "vanilla" ? "game" : "content"),
    );
    assert(entry, "Explicit source asset for " + profile + "/" + id);
    return readSourceEntry(entry);
  };
  const shops = asset("Data/Shops");
  const machines = asset("Data/Machines");
  const affected = [];
  for (const source of data.acquisition) {
    let native = null;
    let locator = null;
    if (source.kind === "shop" || source.kind === "recipe-shop") {
      const prefix =
        manifest.packageId +
        ":" +
        (profile === "vanilla" ? "game" : "content") +
        ":Data/Shops#" +
        source.shopId +
        "/";
      const reference = source.sourceRefs.find((value) =>
        value.startsWith(prefix),
      );
      if (!reference) {
        continue;
      }
      const offerId = reference.slice(prefix.length);
      native = shops[source.shopId]?.Items.find(
        (offer) => String(offer.Id) === offerId,
      );
      locator = reference;
    } else if (source.kind === "machine") {
      const rule = machines[source.machineId]?.OutputRules.find(
        (rule) => rule.Id === source.condition.ruleId,
      );
      native = rule?.OutputItem.find(
        (output) => output.Id === source.condition.outputId,
      );
      locator =
        manifest.packageId +
        ":" +
        (profile === "vanilla" ? "game" : "content") +
        ":Data/Machines#" +
        source.machineId +
        "/" +
        source.condition.ruleId;
    }
    if (!native) {
      continue;
    }
    // This regression class comes directly from ApplyItemFields: a specified
    // minimum greater than one with no random upper bound is a fixed stack.
    // It deliberately does not call the producer or the domain bounds function.
    if (
      native.MinStack > 1 &&
      native.MaxStack <= 1 &&
      !native.IsRecipe &&
      !(native.StackModifiers || []).length
    ) {
      affected.push({
        sourceId: source.id,
        itemId: source.itemId,
        variantId: source.variantIds[0],
        expected: native.MinStack,
        minStack: native.MinStack,
        maxStack: native.MaxStack,
        locator,
        kind: source.kind,
      });
    }
  }
  const result = {
    packageId: manifest.packageId,
    gameVersion: manifest.gameVersion,
    capturedAt: manifest.capturedAt,
    affected,
  };
  nativeAcquisitionCache.set(profile, result);
  return result;
}
async function acquisitionBounds(page, i) {
  const data = truth[i.profile].cooking;
  const oracle = nativeAcquisitionBounds(i.profile, data);
  assert.equal(
    oracle.affected.length,
    i.profile === "vanilla" ? 9 : 11,
    "All independently identified sentinel-bound records",
  );
  for (const source of data.acquisition) {
    if (source.count !== null && source.maxCount !== null) {
      assert(
        source.count <= source.maxCount,
        "Normalized bounds are ordered for " + source.id,
      );
    }
  }
  for (const fact of oracle.affected) {
    const source = data.acquisition.find((row) => row.id === fact.sourceId);
    assert.equal(source.count, fact.expected, "Native minimum retained");
    assert.equal(
      source.maxCount,
      fact.expected,
      "A missing native upper bound does not become one",
    );
    const result = itemResult(
      await query(page, {
        id: fact.itemId,
        variantId: fact.variantId,
      }),
      fact.itemId,
    );
    if (fact.kind === "shop") {
      const id = JSON.stringify([
        "shop-acquisition",
        fact.itemId,
        fact.sourceId,
      ]);
      const offer = result.acquisitions.find((row) => row.id === id);
      assert(offer, "The exact shop offer remains in the acquisition table");
      assert(
        offer.quantity.split("；").includes(`每次获得 ${fact.expected} 份`),
      );
      continue;
    }
    const section = result.sections.find((section) =>
      section.id.endsWith("cooking-acquisition:" + fact.sourceId),
    );
    assert(
      section,
      "Every repaired native acquisition remains in the common detail",
    );
    assert.equal(
      String(
        section.facts.find((field) => field.label === "每次获得（份）").value,
      ),
      String(fact.expected),
      "Current player quantity is fixed, not reversed",
    );
  }
  const sample = oracle.affected[0];
  const item = data.items.find((item) => item.id === sample.itemId);
  const frame = await route(page, "#/cooking/catalogue");
  await frame.locator("#cooking-search").fill(item.name);
  await paint(frame);
  const name = frame.locator(
    "#cooking-catalogue-table tr" +
      attr("data-item-id", sample.itemId) +
      attr("data-variant-id", sample.variantId) +
      " .cooking-item-button",
  );
  await press(name, i);
  await waitItem(page, sample.itemId);
  const result = await query(page, {
    id: sample.itemId,
    variantId: sample.variantId,
  });
  await renderedItem(page, result);
  const section = itemDialog(page).locator(
    sample.kind === "shop"
      ? attr(
          "data-acquisition-id",
          JSON.stringify(["shop-acquisition", sample.itemId, sample.sourceId]),
        )
      : attr(
          "data-item-section",
          "cooking:cooking-acquisition:" + sample.sourceId,
        ),
  );
  assert(await section.count());
  assert(
    !/\d+～1\s*份/.test(await section.textContent()),
    "No reversed stack range in the player view",
  );
  await closeItem(page, i);
  await frame.locator("#cooking-search").fill("");
  return {
    source: {
      packageId: oracle.packageId,
      gameVersion: oracle.gameVersion,
      capturedAt: oracle.capturedAt,
    },
    nativeSentinelRecords: oracle.affected,
    realNameSample: {
      itemId: sample.itemId,
      variantId: sample.variantId,
    },
    allNativeQuantitiesVerified: true,
  };
}
async function itemFacts(page, i) {
  const data = truth[i.profile].cooking;
  const checked = [];
  for (const id of ["(O)194", "(O)395", "(O)167"]) {
    const item = data.items.find((row) => row.id === id);
    assert(item, "Same-batch culinary evidence");
    const result = itemResult(
      await query(page, {
        id,
      }),
      id,
    );
    const encoded = JSON.stringify(result);
    assert(encoded.includes(item.name));
    assert(
      encoded.includes(item.description),
      "Independent description retained",
    );
    const playerText = Cell.resultText(result);
    assert(
      !/\bnumber\b|毫秒/.test(playerText),
      "Player facts use readable duration and units rather than implementation tokens",
    );
    const variant =
      item.variants.find((row) => row.qualityId === "0") || item.variants[0];
    assert(
      result.variants.some((row) => row.id === variant.id),
      "All valid quality/flavor candidates retained",
    );
    const consumption = result.sections.find((section) =>
      section.id.endsWith("cooking-consumption"),
    );
    assert(
      consumption,
      "Culinary effects are retained regardless of originating module",
    );
    assert.equal(
      String(consumption.rows.values.find((row) => row[0] === "普通")[3]),
      String(variant.price),
    );
    const sources = [];
    for (const sourceId of item.acquisitionIds) {
      const source = data.acquisition.find((row) => row.id === sourceId);
      if (!source.variantIds.includes(variant.id)) {
        continue;
      }
      if (source.kind === "recipe-shop") {
        const unlock = data.unlocks.find((row) =>
          row.acquisitionIds.includes(source.id),
        );
        assert(unlock);
        assert(
          result.sections.some((section) =>
            section.id.endsWith("cooking-recipe:" + unlock.recipeId),
          ),
          "A recipe offer remains a learning source",
        );
      } else if (source.kind === "shop") {
        assert(
          (result.acquisitions || []).some(
            (row) =>
              (row.identities || []).some(
                (identity) =>
                  identity.kind === "shop" &&
                  identity.shopId === source.shopId &&
                  identity.offerId === source.offerId,
              ) ||
              row.id === JSON.stringify(["shop-acquisition", id, source.id]),
          ),
          "Native shop offer remains in the common acquisition table: " +
            source.id,
        );
      } else {
        assert(
          result.sections.some((section) =>
            section.id.endsWith("cooking-acquisition:" + sourceId),
          ),
          "Applicable production/reward source retained: " + sourceId,
        );
      }
      sources.push({
        id: source.id,
        kind: source.kind,
      });
    }
    for (const recipeId of item.recipeIds) {
      const recipe = data.recipes.find((row) => row.id === recipeId);
      if (recipe.variantIds.includes(variant.id)) {
        assert(
          result.sections.some((section) =>
            section.id.endsWith("cooking-recipe:" + recipeId),
          ),
          "Existing recipe retained: " + recipeId,
        );
      }
    }
    checked.push({
      id,
      sectionIds: result.sections.map((row) => row.id),
      variants: result.variants.length,
      sources,
    });
  }
  const flavors = [];
  for (const item of data.items
    .filter((item) => item.variants.some((variant) => variant.preservedItemId))
    .slice(0, 3)) {
    const variant = item.variants.find((variant) => variant.preservedItemId);
    const reference = {
      id: item.id,
      quality: Number(variant.qualityId),
      preserve: variant.preservedItemId,
    };
    const result = itemResult(await query(page, reference), item.id);
    assert.equal(
      result.selectedVariantId,
      variant.id,
      "Explicit flavor and quality cannot silently select a different variant",
    );
    flavors.push(reference);
  }
  assert.equal(
    (
      await query(page, {
        id: "(O)__unknown_entity__",
      })
    ).status,
    "unavailable",
  );
  return {
    checked,
    flavors,
    unknownUnavailable: true,
  };
}
async function clientOrigins(page, i) {
  const reference = {
    id: "(O)395",
  };
  const baseline = sectionData(
    itemResult(await query(page, reference), reference.id),
  );
  const origins = [];
  for (const hash of [
    "#/cooking/catalogue",
    "#/combat/equipment/melee",
    "#/processing/crops/all",
    "#/animals/farming",
    "#/fish/prices",
  ]) {
    const frame = await route(page, hash);
    const before = await openClient(page, frame, reference);
    const actual = sectionData(
      itemResult(await query(page, reference), reference.id),
    );
    assert.deepEqual(
      actual,
      baseline,
      "Same complete coffee facts from " + hash,
    );
    await closeItem(page, i);
    assert.equal(await page.evaluate(() => location.hash), before.hash);
    origins.push(hash);
  }
  return {
    id: reference.id,
    origins,
    identicalFacts: true,
    providerNotActivated: true,
  };
}
async function realNames(page, i) {
  let frame = await route(page, "#/cooking/catalogue");
  const cooking = frame.locator("#cooking-catalogue-table");
  const row = cooking.locator("tbody tr[data-item-id]").first();
  await row.waitFor({
    state: "visible",
  });
  const id = await row.getAttribute("data-item-id");
  const variantId = await row.getAttribute("data-variant-id");
  const name = row.locator('[data-column-id="name"] .cooking-item-button');
  await press(name, i);
  await waitItem(page, id);
  const current = await query(page, {
    id,
    variantId,
  });
  itemResult(current, id);
  await closeItem(page, i);
  frame = await route(page, "#/processing/crops/all");
  await press(
    frame.locator('#priority-all button[data-processing-view="routes"]'),
    i,
  );
  const product = frame
    .locator("#priority-all .processing-product-link:visible")
    .first();
  await product.waitFor({
    state: "visible",
  });
  const raw = await product.getAttribute("data-product-id");
  const productId = raw.startsWith("(") ? raw : "(O)" + raw;
  await press(product, i);
  await waitItem(page, productId);
  const text = await itemDialog(page).textContent();
  assert(
    !text.includes("总设备天／原料："),
    "An item name is not merely a route steps dialog",
  );
  await closeItem(page, i);
  frame = await route(page, "#/crops/aging/all");
  const material = frame
    .locator('table[data-planting-table-role="aging"] button[data-item-id]')
    .first();
  await material.waitFor({
    state: "visible",
  });
  const materialId = "(O)" + (await material.getAttribute("data-item-id"));
  await press(material, i);
  await waitItem(page, materialId);
  await closeItem(page, i);
  const aging = frame
    .locator(
      'table[data-planting-table-role="aging"] button[data-crop-detail-kind="aging"]',
    )
    .first();
  await press(aging, i);
  await frame.locator("#crop-detail-dialog[open]").waitFor({
    state: "visible",
  });
  assert.equal(
    await frame.locator("#crop-detail-dialog").getAttribute("data-detail-kind"),
    "aging",
    "Explicit route retains the real aging scenario",
  );
  await press(frame.locator("#crop-detail-dialog [data-crop-detail-close]"), i);
  const rawInputs = [];
  for (const hash of ["#/processing/animals", "#/processing/fish"]) {
    frame = await route(page, hash);
    const input = frame.locator(".atlas-input-link:visible").first();
    await input.waitFor({
      state: "visible",
    });
    const raw = await input.getAttribute("data-atlas-input-id");
    const inputId = raw.startsWith("(") ? raw : "(O)" + raw;
    await press(input, i);
    await waitItem(page, inputId);
    await closeItem(page, i);
    rawInputs.push({
      hash,
      id: inputId,
    });
  }
  return {
    cooking: {
      id,
      variantId,
    },
    processing: {
      id: productId,
    },
    aging: {
      materialId,
      itemAndRouteAreSeparate: true,
    },
    rawInputs,
    nameMeansEntity: true,
  };
}
async function tableIsolation(page, i) {
  const frame = await route(page, "#/cooking/catalogue");
  const id = "(O)395";
  const before = sectionData(
    itemResult(
      await query(page, {
        id,
      }),
      id,
    ),
  );
  const search = frame.locator("#cooking-search");
  await search.fill("__no_entity_detail_match__");
  await paint(frame);
  assert.equal(
    await frame.locator("#cooking-catalogue-table tbody tr:visible").count(),
    0,
  );
  assert.deepEqual(
    sectionData(
      await query(page, {
        id,
      }),
    ),
    before,
    "An entity remains complete while absent from current table results",
  );
  await search.fill("");
  await paint(frame);
  const table = frame.locator("#cooking-catalogue-table");
  const header = table.locator('thead th[data-column-id="name"] button');
  await press(header, i);
  const settings = await Settings.openSettings(frame, table);
  const toggle = settings.panel
    .locator("[data-guide-column-visible]:not([disabled])")
    .first();
  await press(toggle, i);
  await Settings.closeSettings(settings);
  assert.deepEqual(
    sectionData(
      await query(page, {
        id,
      }),
    ),
    before,
    "Sort, hidden column and pagination cannot trim item facts",
  );
  return {
    id,
    absentFromTableButAvailable: true,
    sortAndHiddenColumnsIndependent: true,
  };
}
async function plantIsolation(page, i) {
  const frame = await route(page, "#/crops/planting/all");
  const first = frame
    .locator(
      'table[data-planting-table-role="seasonal"] button[data-crop-item-name]:visible',
    )
    .first();
  const plantingId = await first
    .locator("xpath=ancestor::tr")
    .getAttribute("data-plant-id");
  const reference = {
    kind: "plant",
    plantingId,
  };
  const itemReference = await nameItemReference(first);
  const before = await frame.evaluate(
    (ref) => window.CropPage.detail(ref),
    reference,
  );
  const commonBefore = await query(page, itemReference);
  assert.equal(before.status, "ready");
  const snapshot = await frame.evaluate(() =>
    structuredClone(window.CropPage.current().preferences),
  );
  await frame.evaluate(() => {
    const page = window.CropPage;
    const previous = page.current().preferences;
    const choices = page.methodCatalogue?.fertilizers || [];
    const fertilizer = choices.find(
      (row) => row.id !== previous.planning.fertilizer,
    )?.id;
    page.commit({
      devices: Object.fromEntries(
        Object.keys(previous.devices).map((id) => [id, false]),
      ),
      planning: {
        ...previous.planning,
        ...(fertilizer
          ? {
              fertilizer,
            }
          : {}),
        startDay: 20,
      },
      filters: {},
    });
  });
  assert.deepEqual(
    await frame.evaluate((ref) => window.CropPage.detail(ref), reference),
    before,
    "Plant facts do not inherit local devices, fertilizer or start day",
  );
  assert.deepEqual(
    sectionData(await query(page, itemReference)),
    sectionData(commonBefore),
    "The common item retains the same independent plant facts",
  );
  const label = truth[i.profile]["crop-page-model"].unlocks.find(
    (plant) => plant.seed === plantingId,
  ).name;
  const search = frame.locator(
    "#season-all-panel-all input.planting-search:visible,#season-all-panel-all input.filter:visible",
  );
  await search.fill(label);
  await paint(frame);
  const button = frame
    .locator(
      'table[data-planting-table-role="seasonal"] tr' +
        attr("data-plant-id", plantingId) +
        " button[data-crop-item-name]",
    )
    .first();
  await press(button, i);
  await waitItem(page, itemReference.id);
  await renderedItem(page, commonBefore);
  assert.equal(
    await frame.locator("#crop-detail-dialog[open]").count(),
    0,
    "Harvest names open the common item view",
  );
  assert.equal(
    await frame.locator('[data-crop-detail-kind="plant"]').count(),
    0,
    "No replacement plant-details action is introduced",
  );
  await closeItem(page, i);
  await focused(frame, button);
  await frame.evaluate(
    (preferences) => window.CropPage.commit(preferences),
    snapshot,
  );
  return {
    plantingId,
    reference: itemReference,
    allPlantFactsUnchanged: true,
    commonFactsUnchanged: true,
    realHarvestNameOpened: true,
    focusRestored: true,
  };
}
async function animalIsolation(page, i) {
  const frame = await route(page, "#/animals/farming");
  const id = "White Chicken";
  const before = await frame.evaluate(
    (id) => window.GuidePage.animalDetail(id),
    id,
  );
  assert.equal(before.status, "ready");
  assert.equal(
    await frame.evaluate(() => typeof window.GuidePage.inputDetail),
    "undefined",
    "The replaced standalone raw-input detail API is retired",
  );
  const snapshot = await frame.evaluate(() =>
    structuredClone(window.GuidePage.current().preferences),
  );
  await frame.evaluate(() => {
    const page = window.GuidePage;
    const p = page.current().preferences;
    page.change({
      planning: {
        ...p.planning,
        days: 1,
        friendship: 0,
        hayDays: 0,
        quality: "4",
      },
      devices: Object.fromEntries(
        Object.keys(p.devices).map((id) => [id, false]),
      ),
      filters: {
        ...p.filters,
        house: "Barn",
        animalSearch: "__not_this_entity__",
      },
    });
  });
  assert.deepEqual(
    await frame.evaluate((id) => window.GuidePage.animalDetail(id), id),
    before,
    "Animal entity facts do not inherit local planning or table rows",
  );
  await frame.evaluate(
    (preferences) => window.GuidePage.change(preferences),
    snapshot,
  );
  const button = frame
    .locator('button[data-animal-detail="White Chicken"]')
    .first();
  await press(button, i);
  await frame.locator("#animal-detail-dialog[open]").waitFor({
    state: "visible",
  });
  const text = await frame.locator("#animal-detail-body").textContent();
  for (const product of truth[i.profile].animal.products.filter((row) =>
    row.animalIds.includes(id),
  )) {
    assert(
      text.includes(product.name),
      "Animal retains all associated product facts",
    );
  }
  await press(frame.locator("#animal-detail-close"), i);
  return {
    id,
    allProductsPresent: true,
    preferencesIndependent: true,
    replacedRawInputApiRetired: true,
  };
}
async function catalogues(page, i) {
  const model = truth[i.profile]["crop-page-model"];
  const frame = await route(page, "#/crops/planting/all");
  const references = [
    ...Object.keys(model.views.plants).map((plantingId) => ({
      kind: "plant",
      plantingId,
    })),
    ...Object.keys(model.views.honey).map((plantingId) => ({
      kind: "honey",
      plantingId,
    })),
    ...Object.entries(model.views.aging).map(([routeId, value]) => ({
      kind: "aging",
      plantingId: value.plantingId,
      routeId,
    })),
  ];
  const results = await frame.evaluate(
    (refs) => refs.map((ref) => window.CropPage.detail(ref)),
    references,
  );
  assert.equal(results.length, references.length);
  for (let index = 0; index < references.length; index++) {
    const reference = references[index];
    const result = results[index];
    assert.equal(result.status, "ready");
    assert.equal(result.plant.id, reference.plantingId);
    assert.deepEqual(
      result.outputs,
      model.methods.professions.none.selectionPlans[reference.plantingId].map(
        (row) => ({
          itemId: row.item,
          name: row.name,
          amount: row.amount,
          price: row.raw,
        }),
      ),
    );
    assert(
      !Object.hasOwn(result, "selected"),
      "No table-selected recommendation in canonical plant facts",
    );
    if (reference.kind === "honey") {
      assert.equal(
        result.honey.sale,
        model.views.honey[reference.plantingId].values.none.sale,
      );
    }
    if (reference.kind === "aging") {
      assert.equal(result.aging.routeId, reference.routeId);
    }
  }
  const fish = itemResult(
    await query(page, {
      id: "(O)698",
    }),
    "(O)698",
  );
  assert(
    fish.sections.some((section) => section.owner === "fish"),
    "Unified fish items retain their fishing and pond facts",
  );
  return {
    plants: Object.keys(model.views.plants).length,
    honey: Object.keys(model.views.honey).length,
    aging: Object.keys(model.views.aging).length,
    allCanonicalOutputsVerified: true,
    fishFacetRetained: true,
  };
}
async function fishComplete(page, i) {
  const frame = await route(page, "#/fish/prices");
  const raw = JSON.parse(
    fs.readFileSync(
      path.join(build, i.profile, "work/fish-prices.json"),
      "utf8",
    ),
  );
  const ponds = JSON.parse(
    fs.readFileSync(
      path.join(build, i.profile, "work/fish-ponds.json"),
      "utf8",
    ),
  );
  const results = await frame.evaluate(
    (ids) =>
      ids.map((id) =>
        GuideFishPage.application().fishDetail(id, GuideFishPage.conditions()),
      ),
    raw.map((fish) => fish.id),
  );
  for (let index = 0; index < raw.length; index++) {
    const fish = raw[index];
    const result = results[index];
    const pond = ponds.fish.find((value) => value.id === fish.id);
    assert.equal(result.status, "ready");
    assert.equal(result.fishId, fish.id);
    assert.deepEqual(
      result.prices.map((value) => value.raw),
      fish.prices[0],
    );
    assert.deepEqual(
      result.prices.map((value) => value.smoked),
      fish.smoked[0][0],
    );
    assert.deepEqual(
      result.habitats.map((value) => value.habitatId || value.rowId),
      fish.habitats.map((value) => value.habitatId),
      "All seasons and magic-only records retained for " + fish.id,
    );
    if (!pond.canPond) {
      assert.equal(result.pond.status, "unavailable");
    } else {
      assert.equal(result.pond.population, pond.maxPopulation);
      assert.equal(result.pond.rows.length, pond.rewards.length);
      assert.equal(result.pond.gates.length, pond.gates.length);
    }
  }
  const checked = [];
  for (const id of [...new Set([raw[0].id, "698", "800"])]) {
    const original = results[raw.findIndex((fish) => fish.id === id)];
    if (!original) {
      continue;
    }
    const result = itemResult(
      await query(page, {
        id: "(O)" + id,
      }),
      "(O)" + id,
    );
    const prices = result.sections.find((section) =>
      section.id.endsWith("fish-prices"),
    );
    const habitats = result.sections.find((section) =>
      section.id.endsWith("fish-habitats"),
    );
    assert.equal(prices.rows.values.length, 4);
    assert.deepEqual(
      prices.rows.values.map((row) => row.slice(1)),
      original.prices.map((row) => [row.raw]),
      "Same-flavor prices contain all four native qualities",
    );
    assert.equal(habitats.rows.values.length, original.habitats.length);
    checked.push(id);
  }
  const button = frame
    .locator("#raw-fish-table button[data-fish-detail]")
    .first();
  const id = await button.getAttribute("data-fish-detail");
  await press(button, i);
  await waitItem(page, "(O)" + id);
  await renderedItem(
    page,
    await query(page, {
      id: "(O)" + id,
    }),
  );
  await closeItem(page, i);
  await focused(
    frame,
    frame.locator(
      "#raw-fish-table button[data-fish-detail=" + JSON.stringify(id) + "]",
    ),
  );
  return {
    nativeFish: raw.length,
    pureModelAllFourQualities: true,
    itemShowsSameFlavorAllQualities: true,
    allCaptureRecords: true,
    allPondRules: true,
    mergedFacetSamples: checked,
    realFishNameUsesCommonDetails: true,
    focusRestored: true,
  };
}
async function combatRelations(page, i) {
  let frame = await route(page, "#/combat/monsters/catalogue");
  let button = frame
    .locator("#combat-tables>section:not([hidden]) tbody [data-combat-open]")
    .first();
  await press(button, i);
  await frame.locator("#combat-detail-dialog[open]").waitFor({
    state: "visible",
  });
  const body = frame.locator("#combat-detail-body");
  assert(
    (await body
      .locator(
        [
          '[data-combat-detail-subview="monster-locations"]',
          '[data-combat-detail-subview="monster-drops"]',
          '[data-combat-detail-subview="monster-spawn-rules"]',
        ].join(","),
      )
      .count()) >= 2,
    "Monster full detail exposes relationships",
  );
  await press(frame.locator("#combat-detail-close"), i);
  frame = await route(page, "#/combat/locations/catalogue");
  button = frame
    .locator("#combat-tables>section:not([hidden]) tbody [data-combat-open]")
    .first();
  await press(button, i);
  await frame.locator("#combat-detail-dialog[open]").waitFor({
    state: "visible",
  });
  assert(
    (await frame
      .locator(
        [
          '#combat-detail-body [data-combat-detail-subview="location-monsters"]',
          '#combat-detail-body [data-combat-detail-subview="location-drops"]',
        ].join(","),
      )
      .count()) >= 2,
    "Location full detail exposes all relations",
  );
  await press(frame.locator("#combat-detail-close"), i);
  const skills = truth[i.profile].combat.skills;
  if (!skills.length) {
    return {
      monsterAndLocationRelations: true,
      skills: "not applicable: no standalone skills in vanilla evidence",
    };
  }
  frame = await route(page, "#/combat/skills/catalogue");
  button = frame
    .locator("#combat-tables>section:not([hidden]) tbody [data-combat-open]")
    .first();
  await press(button, i);
  await frame.locator("#combat-detail-dialog[open]").waitFor({
    state: "visible",
  });
  assert(
    (await frame
      .locator("#combat-detail-body [data-combat-skill-branch]")
      .count()) > 0,
    "Existing skill profession branches are in the full detail",
  );
  await press(frame.locator("#combat-detail-close"), i);
  return {
    monsterAndLocationRelations: true,
    skillNameClickable: true,
    skillBranchesPresent: true,
  };
}
async function lifecycle(page, i) {
  let frame = await route(page, "#/cooking/catalogue");
  let reference = {
    id: "(O)348",
  };
  await openClient(page, frame, reference);
  await itemDialog(page).press("Escape");
  await itemDialog(page).waitFor({
    state: "hidden",
  });
  await openClient(page, frame, reference);
  const before = await query(page, reference);
  await page.evaluate(() => {
    const runtime = window.GuideConditionRuntime;
    const value = runtime.selection();
    value.professions.farming = {
      level5: "1",
      level10: "4",
    };
    runtime.update(value);
  });
  await paint(page);
  const after = await query(page, reference);
  itemResult(after, reference.id);
  assert.equal(after.item.id, before.item.id);
  assert.equal(
    after.variants.length,
    before.variants.length,
    "Global conditions do not remove valid variants",
  );
  const price = (result) =>
    result.sections
      .find((section) => section.id.endsWith("cooking-consumption"))
      .rows.values.find((row) => row[0] === "普通")[3];
  assert.notEqual(
    price(after),
    price(before),
    "A legal global artisan choice updates the canonical price",
  );
  await page.waitForFunction(
    (expected) =>
      [
        ...document.querySelectorAll(
          '#item-detail-dialog [data-item-section="cooking:cooking-consumption"] tbody tr',
        ),
      ].some(
        (row) =>
          row.cells[0].textContent === "普通" &&
          row.cells[3].textContent === expected,
      ),
    displayedValue(price(after)),
  );
  await renderedItem(page, after);
  await closeItem(page, i);
  await openClient(page, frame, reference);
  frame = await route(page, "#/fish/prices");
  await itemDialog(page).waitFor({
    state: "hidden",
  });
  await route(page, "#/cooking/catalogue");
  assert.equal(
    await itemDialog(page).isVisible(),
    false,
    "Cached return cannot revive a closed item detail",
  );
  await page.evaluate(() => {
    const runtime = window.GuideConditionRuntime;
    const value = runtime.selection();
    value.professions.farming = {
      level5: null,
      level10: null,
    };
    runtime.update(value);
  });
  return {
    escape: true,
    globalUpdatePreservesEntityAndVariants: true,
    leaveCloses: true,
    cachedReturnDoesNotRevive: true,
  };
}
async function detailHistory(page, i) {
  let frame = await route(page, "#/crops/aging/all");
  const routeButton = frame
    .locator(
      'table[data-planting-table-role="aging"] button[data-crop-detail-kind="aging"]:visible',
    )
    .first();
  await press(routeButton, i);
  const parent = frame.locator("#crop-detail-dialog");
  await parent.waitFor({
    state: "visible",
  });
  const input = parent.locator("[data-crop-route-input]");
  const id = "(O)" + (await input.getAttribute("data-crop-route-input"));
  await press(input, i);
  await waitItem(page, id);
  assert.equal(await parent.isVisible(), false);
  await renderedItem(
    page,
    await query(page, {
      id,
      quality: 0,
      preserve: null,
    }),
  );
  await closeItem(page, i);
  await parent.waitFor({
    state: "visible",
  });
  await focused(frame, parent.locator("[data-crop-route-input]"));
  await press(parent.locator("[data-crop-detail-close]"), i);
  await parent.waitFor({
    state: "hidden",
  });
  await focused(frame, routeButton);
  frame = await route(page, "#/cooking/catalogue");
  await openClient(page, frame, {
    id: "(O)194",
  });
  const link = itemDialog(page).locator('[data-item-link-kind="item"]').first();
  assert(
    await link.count(),
    "A retained own recipe has a native ingredient link",
  );
  const child = await link.getAttribute("data-item-link-id");
  await link.scrollIntoViewIfNeeded();
  const scroll = await itemDialog(page).evaluate(
    (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
  );
  await press(link, i);
  await waitItem(page, child);
  await press(itemDialog(page).locator("[data-item-detail-back]"), i);
  await waitItem(page, "(O)194");
  assert.equal(
    await itemDialog(page).evaluate(
      (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
    ),
    scroll,
  );
  await closeItem(page, i);
  return {
    agingRouteChildId: id,
    oneModalAcrossFrames: true,
    routeParentRestored: true,
    parentFocusRestored: true,
    entityHistoryChild: child,
    historyScrollRestored: true,
  };
}
async function setPacks(page, i, all) {
  const picker = page.locator("#app-mod-picker");
  if (!(await picker.evaluate((node) => node.open))) {
    await press(picker.locator(":scope>summary"), i);
  }
  await press(page.locator(all ? "#app-mod-all" : "#app-mod-none"), i);
  if (!all) {
    await page.locator('[data-content-pack="SVE"]').check();
  }
  await press(page.locator("#app-mod-apply"), i);
  await paint(page);
}
async function partialContent(page, i) {
  if (i.profile === "vanilla") {
    return {
      applicable: false,
      reason: "No Mod content selection in vanilla identity",
    };
  }
  const excluded = truth[i.profile].cooking.items.find(
    (item) => item.contentPack === "MC",
  );
  assert(excluded, "Independent item owned by disabled content pack");
  const full = itemResult(
    await query(page, {
      id: excluded.id,
    }),
    excluded.id,
  );
  await setPacks(page, i, false);
  await route(page, "#/cooking/catalogue");
  const partial = await query(page, {
    id: excluded.id,
  });
  assert.equal(
    partial.status,
    "unavailable",
    "Disabled owner cannot leak through old provider facts",
  );
  itemResult(
    await query(page, {
      id: "(O)395",
    }),
    "(O)395",
  );
  await setPacks(page, i, true);
  await route(page, "#/cooking/catalogue");
  const restored = itemResult(
    await query(page, {
      id: excluded.id,
    }),
    excluded.id,
  );
  assert.deepEqual(
    sectionData(restored),
    sectionData(full),
    "Returning to full current content restores the same entity facts",
  );
  return {
    applicable: true,
    selectedPacks: ["SVE"],
    disabledOwner: "MC",
    itemId: excluded.id,
    unavailableWhenExcluded: true,
    restoredCurrentFacts: true,
  };
}
async function providerRecovery(page, i) {
  const frame = await route(page, "#/fish/prices");
  itemResult(
    await query(page, {
      id: "(O)395",
    }),
    "(O)395",
  );
  const host = await page
    .locator('#app-content iframe[data-guide-frame-kind="cooking"]')
    .first()
    .elementHandle();
  assert(host);
  const provider = await host.contentFrame();
  const errorsBefore = report.errors.length;
  try {
    await provider.evaluate(() =>
      window.parent.postMessage(
        {
          type: "stardew-bootstrap-error",
          protocolVersion: 1,
          kind: "cooking",
        },
        "*",
      ),
    );
    await paint(page);
    await openClient(page, frame, {
      id: "(O)395",
    });
    assert.equal(
      await host.evaluate((node) => node.isConnected),
      false,
      "The registered failed provider is replaced",
    );
    assert.equal(
      report.errors.length,
      errorsBefore,
      "Controlled protocol failure does not become a normal runtime error",
    );
    await closeItem(page, i);
    return {
      controlledFailure: {
        protocol: "stardew-bootstrap-error",
        kind: "cooking",
        fromRegisteredProvider: true,
      },
      automaticProviderReplacement: true,
      currentHashAndActiveFramePreserved: true,
      normalRuntimeErrorsAdded: 0,
    };
  } finally {
    await host.dispose();
  }
}
async function crossKindHistory(page, i) {
  const nativeReward = truth[i.profile].combat.slayerRewards.find(
    (reward) => reward.rewardItemId === "(O)520" && reward.monsterIds.length,
  );
  assert(
    nativeReward,
    "A native slayer reward provides a real retained item-to-monster relation",
  );
  const frame = await route(page, "#/fish/prices");
  const reference = {
    id: nativeReward.rewardItemId,
  };
  const initial = itemResult(await query(page, reference), reference.id);
  const related = Cell.resultLinks(initial).find(
    (link) =>
      link.kind === "combat-monster" &&
      nativeReward.monsterIds.includes(link.id),
  );
  assert(
    related,
    "The native slayer reward links to its actual target monster",
  );
  await openClient(page, frame, reference);
  const hash = page.url();
  const link = itemDialog(page)
    .locator(
      attr("data-item-link-kind", related.kind) +
        attr("data-item-link-id", related.id),
    )
    .first();
  await link.scrollIntoViewIfNeeded();
  const scroll = await itemDialog(page).evaluate(
    (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
  );
  await press(link, i);
  await waitItem(page, related.id);
  const result = itemResult(
    await query(page, {
      kind: related.kind,
      id: related.id,
    }),
    related.id,
  );
  await renderedItem(page, result);
  assert.equal(page.url(), hash);
  assert(
    Cell.resultLinks(result).some(
      (link) => link.kind === "item" && link.id === reference.id,
    ),
    "The monster slayer facts link to the same native reward",
  );
  await press(
    itemDialog(page)
      .locator(
        attr("data-item-link-kind", "item") +
          attr("data-item-link-id", reference.id),
      )
      .first(),
    i,
  );
  await waitItem(page, reference.id);
  await press(itemDialog(page).locator("[data-item-detail-back]"), i);
  await waitItem(page, related.id);
  await press(itemDialog(page).locator("[data-item-detail-back]"), i);
  await waitItem(page, reference.id);
  assert.equal(
    await itemDialog(page).evaluate(
      (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
    ),
    scroll,
  );
  assert.equal(page.url(), hash);
  await closeItem(page, i);
  return {
    itemId: reference.id,
    slayerRewardId: nativeReward.id,
    related: {
      kind: related.kind,
      id: related.id,
    },
    nativeRoundTrip: true,
    hashUnchanged: true,
    originalItemScrollRestored: true,
    usesRetainedSlayerRelation: true,
  };
}
async function visuals(page, i) {
  if (
    !args["visual-output"] ||
    i.protocol !== "http" ||
    i.profile !== "modded"
  ) {
    return {
      selected: false,
    };
  }
  const frame = await route(page, "#/cooking/catalogue");
  await openClient(page, frame, {
    id: "(O)395",
  });
  await paint(page);
  const geometry = await itemDialog(page).evaluate((dialog) => {
    const b = dialog.getBoundingClientRect();
    return {
      dialog: {
        x: b.x,
        y: b.y,
        width: b.width,
        height: b.height,
      },
      viewport: {
        width: innerWidth,
        height: innerHeight,
      },
      scrollWidth: dialog.scrollWidth,
      clientWidth: dialog.clientWidth,
    };
  });
  assert(
    geometry.dialog.width <= geometry.viewport.width + 1 &&
      geometry.dialog.height <= geometry.viewport.height + 1,
    "Detail stays within current viewport",
  );
  const file = path.join(
    path.resolve(args["visual-output"]),
    i.presentation + "-coffee.png",
  );
  await page.screenshot({
    path: file,
  });
  report.visuals.push({
    ...i,
    path: file,
    inspection: "pending",
  });
  await closeItem(page, i);
  return {
    selected: true,
    path: file,
    geometry,
  };
}
async function standalone(page, i) {
  await page.context().addInitScript(() => {
    if (
      !location.pathname.endsWith("/index.html") ||
      new URLSearchParams(location.search).get("item-detail-provider") !==
        "1" ||
      window.__itemReadonlyAuditInstalled
    ) {
      return;
    }
    window.__itemReadonlyAuditInstalled = true;
    window.__itemReadonlyAudit = [];
    for (const operation of ["getItem", "setItem", "removeItem", "clear"]) {
      const original = Storage.prototype[operation];
      Storage.prototype[operation] = function (...args) {
        if (
          operation === "clear" ||
          [
            "stardew-guide-environment-v3",
            "stardew-guide-conditions-v1",
          ].includes(args[0])
        ) {
          window.__itemReadonlyAudit.push({
            operation,
            key: args[0] || null,
          });
        }
        return Reflect.apply(original, this, args);
      };
    }
  });
  const evidence = [];
  for (const [kind, name] of [
    ["processing", "星露谷四季加工优先级.html"],
    ["fish", "星露谷Mod鱼类价格.html"],
  ]) {
    const separate = await page.context().newPage();
    separate.on("pageerror", (error) =>
      report.errors.push({
        ...i,
        standalone: kind,
        type: "page",
        message: error.message,
      }),
    );
    separate.on("console", (message) => {
      if (message.type() === "error") {
        report.errors.push({
          ...i,
          standalone: kind,
          type: "console",
          message: message.text(),
        });
      }
    });
    separate.on("requestfailed", (request) =>
      report.errors.push({
        ...i,
        standalone: kind,
        type: "request",
        message: request.failure()?.errorText,
      }),
    );
    try {
      const entry = reportUrl(build, i.profile, name, page.url());
      if (kind === "processing") {
        entry.hash = "priority-all";
      }
      const url = entry.href;
      await separate.goto(url, {
        waitUntil: "domcontentloaded",
        timeout: 120000,
      });
      await separate.waitForFunction(() => window.GuidePage?.isActive(), null, {
        timeout: 120000,
      });
      if (kind === "processing") {
        await press(
          separate.locator(
            '#priority-all button[data-processing-view="routes"]',
          ),
          i,
        );
      }
      const button =
        kind === "processing"
          ? separate
              .locator("#priority-all .processing-product-link:visible")
              .first()
          : separate
              .locator("#raw-fish-table button[data-fish-detail]")
              .first();
      await button.waitFor({
        state: "visible",
      });
      const raw = await button.getAttribute(
        kind === "processing" ? "data-product-id" : "data-fish-detail",
      );
      const id = raw.startsWith("(") ? raw : "(O)" + raw;
      await press(button, i);
      await waitItem(separate, id);
      assert.equal(
        separate.url(),
        url,
        "Standalone item details never navigate away",
      );
      const hidden = await separate
        .locator("iframe")
        .evaluateAll((nodes) => nodes.filter((node) => node.hidden).length);
      assert(hidden > 0, "A hidden current provider owns data");
      const provider = separate
        .frames()
        .find(
          (frame) =>
            new URLSearchParams(frame.url().split("?")[1] || "").get(
              "item-detail-provider",
            ) === "1",
        );
      assert(provider, "The explicit root provider is present");
      const before = await provider.evaluate(() => ({
        audit: window.__itemReadonlyAudit,
        hash: location.hash,
        active: [...document.querySelectorAll("#app-content iframe")]
          .filter(
            (frame) =>
              !frame.hidden || frame.contentWindow?.GuidePage?.isActive(),
          )
          .map((frame) => frame.id),
      }));
      assert.deepEqual(
        before.audit,
        [],
        "Hidden provider never reads or writes the global environment/conditions keys",
      );
      assert.equal(before.hash, "");
      assert.deepEqual(
        before.active,
        [],
        "Provider queries do not activate hidden pages",
      );
      await provider.evaluate(() => {
        window.dispatchEvent(
          new PageTransitionEvent("pageshow", {
            persisted: true,
          }),
        );
      });
      assert.deepEqual(
        await provider.evaluate(() => window.__itemReadonlyAudit),
        [],
        "The persisted pageshow handler stays read-only",
      );
      await closeItem(separate, i);
      evidence.push({
        kind,
        relative: reportRelativePath(i.profile, name),
        id,
        urlUnchanged: true,
        sameFactsProvider: true,
        hiddenGlobalStorageReadsWrites: 0,
        hiddenActiveFrames: 0,
        persistedPageshowEventReadonly: true,
        bfcacheScope:
          "Persisted pageshow handler event simulation; not a physical BFCache navigation claim.",
      });
    } finally {
      await separate.close();
    }
  }
  return evidence;
}
const processingQualityNames = {
  0: "普通",
  1: "银星",
  2: "金星",
  4: "铱星",
};
const processingSpecs = [
  {
    domain: "crops",
    hash: "#/processing/crops/all",
    host: "#priority-all",
    table: "#priority-all-routes",
    view: "data-processing-view",
    product: "data-product-id",
    route: "data-processing-route",
    detail: "#priority-all-route-detail",
  },
  {
    domain: "animals",
    hash: "#/processing/animals",
    host: "#animal-processing-atlas",
    table: "#animal-processing-atlas-routes",
    view: "data-atlas-view",
    product: "data-atlas-product-id",
    route: "data-atlas-route",
    detail: "#animal-processing-atlas-detail",
  },
  {
    domain: "fish",
    hash: "#/processing/fish",
    host: "#fish-processing-atlas",
    table: "#fish-processing-atlas-routes",
    view: "data-atlas-view",
    product: "data-atlas-product-id",
    route: "data-atlas-route",
    detail: "#fish-processing-atlas-detail",
  },
];
async function processingSetup(
  page,
  i,
  spec,
  { view = "routes", all = false } = {},
) {
  const frame = await route(page, spec.hash);
  const host = frame.locator(spec.host);
  await press(host.locator("button" + attr(spec.view, view)), i);
  await paint(frame);
  if (all) {
    const picker = frame
      .locator(spec.domain === "crops" ? ".machine-picker" : ".atlas-devices")
      .filter({
        visible: true,
      })
      .first();
    await press(picker.locator(":scope>summary"), i);
    await press(picker.locator('[data-device-picker-action="all"]'), i);
    await press(picker.locator(":scope>summary"), i);
    if (spec.domain !== "crops") {
      await frame
        .locator("[data-atlas-quality]")
        .filter({
          visible: true,
        })
        .selectOption("all");
    }
    await paint(frame);
  }
  return {
    frame,
    host,
    table: frame.locator(spec.table),
  };
}
async function processingRows(frame, spec) {
  return frame.evaluate((domain) => {
    let result;
    let app;
    if (domain === "crops") {
      app = window.ProcessingApplication.create({
        input: window.GuideCropInput,
      });
      const s = window.GuidePage.current();
      result = app.query({
        sectionId: "priority-all",
        preferences: s.preferences,
        conditions: s.conditions,
      });
    } else {
      result = window.GuidePage.processing();
    }
    try {
      return result.routes.map((row) => ({
        id: row.id,
        products: row.products.map((product) => ({
          ...product,
          countText: window.GuideSemanticColumns.formatNumber(product.count),
        })),
        steps:
          domain === "crops"
            ? row.timings.map((step) => ({
                outputLabel: step.outputName,
                quality: step.quality,
              }))
            : row.steps.map((step) => ({
                outputLabel: step.outputLabel,
                quality: step.quality,
              })),
      }));
    } finally {
      app?.dispose();
    }
  }, spec.domain);
}
async function processingPage(frame, table, pageNumber, i) {
  const id = await table.getAttribute("id");
  const pager = frame.locator(
    "[data-guide-table-pagination=" + JSON.stringify(id) + "]",
  );
  if (pageNumber !== 1 || (await pager.isVisible())) {
    if (await pager.isVisible()) {
      await pager
        .getByRole("spinbutton", {
          name: "跳转页码",
        })
        .fill(String(pageNumber));
      await press(
        pager.getByRole("button", {
          name: "跳转",
          exact: true,
        }),
        i,
      );
    }
  }
  await paint(frame);
  return frame.locator("[data-guide-table-result=" + JSON.stringify(id) + "]");
}
async function processingProductQuality(page, i) {
  const evidence = [];
  for (const spec of processingSpecs) {
    const { frame, table } = await processingSetup(page, i, spec, {
      all: true,
    });
    const rows = await processingRows(frame, spec);
    assert(rows.length, "Current full processing routes are available");
    const map = new Map(rows.map((row) => [row.id, row]));
    const qualities = [
      ...new Set(
        rows.flatMap((row) => row.products.map((product) => product.quality)),
      ),
    ].sort((a, b) => a - b);
    const pages = new Set([1]);
    for (const quality of qualities) {
      const index = rows.findIndex((row) =>
        row.products.some((product) => product.quality === quality),
      );
      pages.add(Math.floor(index / 40) + 1);
    }
    const coproductIndex = rows.findIndex((row) =>
      row.products.some((product) => product.role === "coproduct"),
    );
    if (coproductIndex >= 0) {
      pages.add(Math.floor(coproductIndex / 40) + 1);
    }
    const seen = new Set();
    let checkedProducts = 0;
    let publicDetail = null;
    let routeDetail = null;
    for (const pageNumber of pages) {
      const result = await processingPage(frame, table, pageNumber, i);
      const actual = await table.locator("tbody tr:visible").evaluateAll(
        (nodes, attribute) =>
          nodes.map((row) => ({
            id: row.dataset.recordId,
            products: [
              ...row.querySelectorAll("button[" + attribute + "]"),
            ].map((button) => ({
              itemId: button.getAttribute(attribute),
              quality: Number(button.dataset.productQuality),
              count: Number(button.dataset.productCount),
              preserve: button.dataset.productPreserve || null,
              role: button.dataset.productRole,
              text: button.textContent,
              meta: button.nextElementSibling?.textContent || "",
            })),
            text: row.querySelector('[data-column-id="products"]').textContent,
          })),
        spec.product,
      );
      assert(actual.length <= 40);
      for (const row of actual) {
        const expected = map.get(row.id);
        assert(expected, "Rendered row has a native current route ID");
        assert.equal(row.products.length, expected.products.length);
        assert(
          !row.text.includes("成品品质："),
          "Quality is not repeated in the product footnote",
        );
        for (let index = 0; index < row.products.length; index++) {
          const a = row.products[index];
          const p = expected.products[index];
          assert.deepEqual(
            {
              itemId: a.itemId,
              quality: a.quality,
              count: a.count,
              preserve: a.preserve,
              role: a.role,
            },
            {
              itemId: p.itemId,
              quality: p.quality,
              count: p.count,
              preserve: p.preserve ?? null,
              role: p.role,
            },
          );
          assert.equal(
            a.text,
            p.label + "（" + processingQualityNames[p.quality] + "）",
            "Every product name includes its explicit native quality",
          );
          assert.equal(
            a.meta,
            "每份原料 " +
              p.countText +
              " 份" +
              (p.role === "coproduct" ? "；副产物" : ""),
            "The separate product footnote retains quantity and coproduct role",
          );
          seen.add(p.quality);
          checkedProducts++;
        }
      }
      if (!publicDetail) {
        const row = actual[0];
        const p = map.get(row.id).products[0];
        const reference = {
          id: "(O)" + p.itemId,
          quality: p.quality,
          preserve: p.preserve == null ? null : "(O)" + p.preserve,
        };
        const button = table
          .locator(
            "tr" +
              attr("data-record-id", row.id) +
              " button[" +
              spec.product +
              "]",
          )
          .first();
        const before = await frame.evaluate(() =>
          structuredClone(window.GuidePage.current().preferences),
        );
        const range = await result.textContent();
        const url = page.url();
        const canonical = itemResult(
          await query(page, reference),
          reference.id,
        );
        await press(button, i);
        await waitItem(page, reference.id);
        await renderedItem(page, canonical);
        const selected = canonical.variants.find(
          (value) => value.id === canonical.selectedVariantId,
        );
        if (canonical.selectedVariantId === null) {
          assert.equal(
            await itemDialog(page).locator("[data-item-flavor]").inputValue(),
            "",
            "An unlisted explicit product variant does not silently select the first legal alternative",
          );
        } else {
          assert(
            selected,
            "The explicit product selects its existing native item variant",
          );
          assert.equal(selected.quality, p.quality);
          assert.equal(selected.preserve, reference.preserve);
        }
        await closeItem(page, i);
        await focused(frame, button);
        assert.deepEqual(
          await frame.evaluate(() => window.GuidePage.current().preferences),
          before,
        );
        assert.equal(await result.textContent(), range);
        assert.equal(page.url(), url);
        publicDetail = {
          reference,
          selectedVariantId: canonical.selectedVariantId,
          inPlace: true,
          pageAndPreferencesRetained: true,
        };
        const action = table
          .locator(
            "tr" +
              attr("data-record-id", row.id) +
              " button[" +
              spec.route +
              "]",
          )
          .first();
        await press(action, i);
        const modal = frame.locator(spec.detail);
        await modal.waitFor({
          state: "visible",
        });
        assert.equal(
          await itemDialog(page).isVisible(),
          false,
          "A route action keeps its explicit route topic",
        );
        const expected = map.get(row.id);
        const products = await modal
          .locator("[data-product-id]")
          .evaluateAll((nodes) =>
            nodes.map((node) => ({
              name: node.querySelector(":scope>span")?.textContent,
              meta: node.querySelector("small")?.textContent,
            })),
          );
        assert.deepEqual(
          products,
          expected.products.map((product) => ({
            name:
              product.label +
              "（" +
              processingQualityNames[product.quality] +
              "）",
            meta:
              "每份原料 " +
              product.countText +
              " 份" +
              (product.role === "coproduct" ? "；副产物" : ""),
          })),
        );
        const text = await modal.textContent();
        assert(!text.includes("成品品质："));
        for (const step of expected.steps) {
          assert(
            text.includes(
              step.outputLabel +
                "（" +
                processingQualityNames[step.quality] +
                "）",
            ),
            "Each route step puts quality after the native output label",
          );
        }
        await press(modal.locator(":scope>.guide-dialog-close"), i);
        await modal.waitFor({
          state: "hidden",
        });
        assert.equal(await result.textContent(), range);
        routeDetail = {
          id: row.id,
          products: expected.products.length,
          steps: expected.steps.length,
          explicitRouteTopic: true,
        };
      }
    }
    assert.deepEqual(
      [...seen].sort((a, b) => a - b),
      qualities,
      "Every currently legal product quality is exercised",
    );
    evidence.push({
      domain: spec.domain,
      routeCount: rows.length,
      qualities,
      pages: [...pages],
      checkedProducts,
      publicDetail,
      routeDetail,
    });
  }
  return evidence;
}
async function processingComparisonPresentation(page, i) {
  const samples = [];
  const specs = processingSpecs.slice(0, 2);
  for (const spec of specs) {
    const { frame, host } = await processingSetup(page, i, spec, {
      view: "compare",
      all: true,
    });
    const table = host.locator("table.atlas-matrix:visible");
    await table.waitFor({
      state: "visible",
    });
    const measurements = await table
      .locator("button.atlas-recipe.processing-matrix-recipe")
      .evaluateAll((nodes) => {
        const style = (node) => {
          const s = getComputedStyle(node);
          return {
            border: [
              s.borderTopWidth,
              s.borderRightWidth,
              s.borderBottomWidth,
              s.borderLeftWidth,
            ],
            borderStyle: [
              s.borderTopStyle,
              s.borderRightStyle,
              s.borderBottomStyle,
              s.borderLeftStyle,
            ],
            background: s.backgroundColor,
            color: s.color,
            display: s.display,
            widthMode: node.computedStyleMap().get("width").toString(),
            heightMode: node.computedStyleMap().get("height").toString(),
            fontFamily: s.fontFamily,
            fontSize: s.fontSize,
            fontWeight: s.fontWeight,
            lineHeight: s.lineHeight,
            padding: [
              s.paddingTop,
              s.paddingRight,
              s.paddingBottom,
              s.paddingLeft,
            ],
            margin: [s.marginTop, s.marginRight, s.marginBottom, s.marginLeft],
            textAlign: s.textAlign,
            boxSizing: s.boxSizing,
            borderRadius: s.borderRadius,
            minHeight: s.minHeight,
          };
        };
        const sample = (best) => {
          const node =
            nodes.find(
              (node) =>
                node.classList.contains("is-best") === best &&
                node.parentElement.firstElementChild === node,
            ) ||
            nodes.find((node) => node.classList.contains("is-best") === best);
          if (!node) {
            return null;
          }
          const s = getComputedStyle(node.parentElement);
          const box = node.getBoundingClientRect();
          const cell = node.parentElement.getBoundingClientRect();
          const available =
            node.parentElement.clientWidth -
            parseFloat(s.paddingLeft) -
            parseFloat(s.paddingRight);
          return {
            best,
            first: node.parentElement.firstElementChild === node,
            style: style(node),
            primary: style(node.querySelector("[data-guide-number-primary]")),
            secondary: style(node.querySelector(".processing-matrix-time")),
            fillRatio: box.width / available,
            box: {
              width: box.width,
              height: box.height,
            },
            cellWidth: cell.width,
          };
        };
        return {
          normal: sample(false),
          recommended: sample(true),
          count: nodes.length,
        };
      });
    assert(
      measurements.count > 0,
      "The real comparison contains actionable amount buttons",
    );
    const id = await table.getAttribute("id");
    const pager = frame.locator(
      "[data-guide-table-pagination=" + JSON.stringify(id) + "]",
    );
    const result = frame.locator(
      "[data-guide-table-result=" + JSON.stringify(id) + "]",
    );
    let page2 = false;
    if (await pager.isVisible()) {
      await press(
        pager.getByRole("button", {
          name: "下一页",
          exact: true,
        }),
        i,
      );
      await paint(frame);
      assert((await result.textContent()).includes("41–"));
      page2 = true;
    }
    const range = await result.textContent();
    const settings = await Settings.openSettings(frame, table);
    const toggle = settings.panel
      .locator("[data-guide-column-visible]:not([disabled])")
      .first();
    const column = await toggle.getAttribute("data-guide-column-visible");
    await press(toggle, i);
    await Settings.closeSettings(settings);
    assert.equal(
      await result.textContent(),
      range,
      "Matrix column visibility retains the current page",
    );
    const restored = await Settings.openSettings(frame, table);
    await press(
      restored.panel.locator(
        "[data-guide-column-visible=" + JSON.stringify(column) + "]",
      ),
      i,
    );
    await Settings.closeSettings(restored);
    assert.equal(await result.textContent(), range);
    const button = table
      .locator("button.atlas-recipe.processing-matrix-recipe:visible")
      .first();
    const preferences = await frame.evaluate(() =>
      structuredClone(window.GuidePage.current().preferences),
    );
    const url = page.url();
    await press(button, i);
    const dialog = frame.locator(spec.detail);
    await dialog.waitFor({
      state: "visible",
    });
    assert.equal(await itemDialog(page).isVisible(), false);
    assert((await dialog.textContent()).includes("产物"));
    assert((await dialog.locator("[data-product-id]").count()) > 0);
    await press(dialog.locator(":scope>.guide-dialog-close"), i);
    await dialog.waitFor({
      state: "hidden",
    });
    await focused(frame, button);
    assert.deepEqual(
      await frame.evaluate(() => window.GuidePage.current().preferences),
      preferences,
    );
    assert.equal(await result.textContent(), range);
    assert.equal(page.url(), url);
    samples.push({
      domain: spec.domain,
      measurements,
      page2,
      range,
      settingsRetainsPage: true,
      amountOpensRoute: true,
      preferencesAndFocusRetained: true,
    });
    if (
      args["visual-output"] &&
      i.protocol === "http" &&
      i.profile === "modded" &&
      spec.domain === "crops"
    ) {
      await frame.evaluate(() => scrollTo(0, 0));
      const file = path.join(
        path.resolve(args["visual-output"]),
        i.presentation + "-processing-matrix.png",
      );
      await page.screenshot({
        path: file,
      });
      report.visuals.push({
        ...i,
        path: file,
        inspection: "pending",
      });
    }
  }
  report.processingMatrixMeasurements ??= [];
  report.processingMatrixMeasurements.push({
    ...i,
    samples,
  });
  save();
  const crop = samples[0].measurements;
  const animal = samples[1].measurements;
  for (const kind of ["normal", "recommended"]) {
    assert(
      crop[kind] && animal[kind],
      "Both comparison owners expose " + kind + " native route amounts",
    );
    for (const part of ["style", "primary", "secondary"]) {
      const a = {
        ...crop[kind][part],
      };
      const b = {
        ...animal[kind][part],
      };
      if (part === "style") {
        delete a.color;
        delete b.color;
      }
      if (part === "style" && crop[kind].first !== animal[kind].first) {
        for (const sample of [crop[kind], animal[kind]]) {
          assert.deepEqual(sample.style.margin, [
            sample.first ? "0px" : "4px",
            "0px",
            "0px",
            "0px",
          ]);
          assert.deepEqual(sample.style.border, [
            sample.first ? "0px" : "1px",
            "0px",
            "0px",
            "0px",
          ]);
          assert.deepEqual(sample.style.borderStyle, [
            sample.first ? "none" : "dashed",
            "none",
            "none",
            "none",
          ]);
        }
        delete a.margin;
        delete b.margin;
        delete a.border;
        delete b.border;
        delete a.borderStyle;
        delete b.borderStyle;
      }
      if (part !== "style" && a.boxSizing !== b.boxSizing) {
        for (const style of [a, b]) {
          assert.equal(
            a.display,
            b.display,
            "Both amount text nodes have the same actual display",
          );
          assert.equal(style.widthMode, "auto");
          assert.equal(style.heightMode, "auto");
          assert.deepEqual(style.padding, ["0px", "0px", "0px", "0px"]);
          assert.deepEqual(style.border, ["0px", "0px", "0px", "0px"]);
        }
        delete a.boxSizing;
        delete b.boxSizing;
      }
      assert.deepEqual(
        a,
        b,
        "Crop " +
          kind +
          " " +
          part +
          " reuses the actual animal comparison presentation",
      );
    }
    assert(Math.abs(crop[kind].fillRatio - 1) < 0.02);
    assert(Math.abs(animal[kind].fillRatio - 1) < 0.02);
  }
  return samples;
}
async function processingRouteColumns(page, i) {
  // The scoped CLI already creates a fresh context for each identity. The full
  // suite deliberately edits legal processing preferences in earlier cases.
  if (selection.cases?.length === 1) {
    return processingRouteColumnScenario(page, i);
  }
  const context = await page.context().browser().newContext({
    viewport: report.environment.viewports[i.presentation],
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  });
  await context.addInitScript(
    (contentPacks) => {
      if (window === top) {
        localStorage.setItem(
          "stardew-guide-environment-v3",
          JSON.stringify({
            contentPacks,
          }),
        );
      }
    },
    i.profile === "vanilla" ? [] : packs,
  );
  const isolated = await context.newPage();
  isolated.setDefaultTimeout(30000);
  isolated.on("pageerror", (error) =>
    report.errors.push({
      ...i,
      scenario: "processing-route-columns",
      type: "page",
      message: error.message,
    }),
  );
  isolated.on("console", (message) => {
    if (message.type() === "error") {
      report.errors.push({
        ...i,
        scenario: "processing-route-columns",
        type: "console",
        message: message.text(),
      });
    }
  });
  isolated.on("requestfailed", (request) =>
    report.errors.push({
      ...i,
      scenario: "processing-route-columns",
      type: "request",
      message: request.failure()?.errorText,
    }),
  );
  try {
    await isolated.goto(page.url().split("#")[0] + "#/processing/crops/all", {
      waitUntil: "domcontentloaded",
      timeout: 120000,
    });
    return await processingRouteColumnScenario(isolated, i);
  } finally {
    await context.close();
  }
}
async function processingRouteColumnScenario(page, i) {
  const order = [
    "name",
    "products",
    "source",
    "device",
    "raw",
    "sale",
    "gain",
    "efficiency",
    "recipe",
    "batch-input",
    "batch-output",
    "duration",
    "device-acquisition",
  ];
  const expected = order.map((id) => ({
    id,
    hidden: id === "device-acquisition",
  }));
  const fresh = [];
  const enter = async (season) => {
    const frame = await route(page, "#/processing/crops/" + season);
    await frame.waitForFunction(
      (season) => window.GuidePage.current().context.season === season,
      season,
    );
    const table = frame.locator("#priority-" + season + "-routes");
    await table.waitFor({
      state: "visible",
    });
    return {
      frame,
      table,
    };
  };
  let { frame, table } = await enter("all");
  assert.equal(
    await frame.evaluate(
      () => window.GuidePage.current().preferences.schemaVersion,
    ),
    8,
  );
  assert.equal(
    await frame.evaluate(() => window.GuidePage.storageKey),
    "stardew-guide-processing-v8:" + i.profile,
  );
  await Settings.assertColumnSnapshot(table, expected);
  for (const spec of processingSpecs.slice(1)) {
    const other = await route(page, spec.hash);
    const otherTable = other.locator(spec.table);
    await otherTable.waitFor({
      state: "visible",
    });
    const first = (await Settings.columnSnapshot(otherTable)).slice(0, 4);
    assert.deepEqual(
      first.map((column) => column.id),
      order.slice(0, 4),
      "The three fresh route tables share the first four semantic columns",
    );
    assert(first.every((column) => !column.hidden));
    fresh.push({
      domain: spec.domain,
      firstFour: first,
    });
  }
  const inspect = async (season) => {
    ({ frame, table } = await enter(season));
    await Settings.assertColumnSnapshot(table, expected);
    const shape = await table.evaluate((table) => {
      const headers = [...table.tHead.rows[0].cells].map(
        (cell) => cell.dataset.columnId,
      );
      const cols = [...table.querySelectorAll("colgroup>col")].map(
        (col) => col.dataset.columnId,
      );
      const catalogue = window.GuideCropInput.facts.catalogue;
      const plants = new Map(
        catalogue.plants.map((plant) => [plant.id, plant]),
      );
      const sources = new Map(
        catalogue.sources.map((source) => [source.id, source.label]),
      );
      const packs = {};
      for (const row of table.tBodies[0].rows) {
        const ids = [...row.cells].map((cell) => cell.dataset.columnId);
        if (JSON.stringify(ids) !== JSON.stringify(headers)) {
          throw Error(
            "Route body columns differ from their declared header: " +
              row.dataset.recordId,
          );
        }
        const source = window.processingReportData.readRecord(
          row.querySelector(".priority-record"),
        );
        const plant = plants.get(source.plantingId);
        const label = plant && sources.get(plant.pack);
        const cell = row.querySelector('[data-column-id="source"]');
        if (
          typeof label !== "string" ||
          !label ||
          cell?.textContent.trim() !== label ||
          cell?.dataset.sortValue !== label
        ) {
          throw Error(
            "Native planting content source differs: " +
              source.plantingId +
              "/" +
              plant?.pack,
          );
        }
        packs[plant.pack] = (packs[plant.pack] || 0) + 1;
      }
      return {
        headers,
        cols,
        rows: table.tBodies[0].rows.length,
        packs,
      };
    });
    assert.deepEqual(shape.headers, order);
    assert.deepEqual(
      shape.cols,
      order,
      "Route colgroup and all body rows share the exact semantic header order",
    );
    assert(shape.rows > 0);
    const settings = await Settings.openSettings(frame, table);
    const ids = await settings.panel
      .locator("[data-guide-column-visible]")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.dataset.guideColumnVisible),
      );
    assert.deepEqual(ids, order);
    assert(!ids.includes("acquisition"));
    await Settings.closeSettings(settings);
    return {
      season,
      ...shape,
      settingsIds: ids,
    };
  };
  const seasons = [];
  for (const season of ["spring", "summer", "fall", "winter", "all"]) {
    seasons.push(await inspect(season));
  }
  const native = await frame.evaluate(() => {
    const app = window.ProcessingApplication.create({
      input: window.GuideCropInput,
    });
    try {
      const snapshot = window.GuidePage.current();
      const catalogue = window.GuideCropInput.facts.catalogue;
      const plants = new Map(
        catalogue.plants.map((plant) => [plant.id, plant]),
      );
      const labels = new Map(
        catalogue.sources.map((source) => [source.id, source.label]),
      );
      const result = app.query({
        sectionId: "priority-all",
        preferences: snapshot.preferences,
        conditions: snapshot.conditions,
      });
      const counts = {};
      for (const row of result.records) {
        const plant = plants.get(row.data.plantingId);
        const expected = labels.get(plant.pack);
        if (row.sourceLabel !== expected) {
          throw Error(
            "Processing source projection did not use native pack " +
              plant.pack,
          );
        }
        counts[plant.pack] = (counts[plant.pack] || 0) + 1;
      }
      return {
        counts,
        sources: catalogue.sources,
      };
    } finally {
      app.dispose();
    }
  });
  assert(Object.keys(native.counts).length >= (i.profile === "modded" ? 2 : 1));
  const selectSources = async (pack) => {
    const picker = frame
      .locator(".priority-source-picker")
      .filter({
        visible: true,
      })
      .first();
    await press(picker.locator(":scope>summary"), i);
    await press(
      picker.locator(
        '[data-device-picker-action="' +
          (pack === null ? "all" : "none") +
          '"]',
      ),
      i,
    );
    if (pack !== null) {
      await press(picker.locator("input" + attr("value", pack)), i);
    }
    await press(picker.locator(":scope>summary"), i);
    await paint(frame);
  };
  const pack =
    Object.entries(native.counts)
      .sort((a, b) => b[1] - a[1])
      .find(([id]) => id !== "V")?.[0] || Object.keys(native.counts)[0];
  await selectSources(pack);
  const filtered = await table
    .locator("tbody tr:visible")
    .evaluateAll((rows) => {
      const plants = new Map(
        window.GuideCropInput.facts.catalogue.plants.map((plant) => [
          plant.id,
          plant,
        ]),
      );
      return rows.map((row) => {
        const source = window.processingReportData.readRecord(
          row.querySelector(".priority-record"),
        );
        return {
          pack: plants.get(source.plantingId).pack,
          label: row
            .querySelector('[data-column-id="source"]')
            .textContent.trim(),
        };
      });
    });
  assert(filtered.length > 0);
  assert(
    filtered.every(
      (row) =>
        row.pack === pack &&
        row.label === native.sources.find((source) => source.id === pack).label,
    ),
    "The real native source filter and visible source labels agree",
  );
  await selectSources(null);
  if (
    args["visual-output"] &&
    i.protocol === "http" &&
    i.profile === "modded"
  ) {
    await frame.evaluate(() => scrollTo(0, 0));
    const file = path.join(
      path.resolve(args["visual-output"]),
      i.presentation + "-processing-columns.png",
    );
    await page.screenshot({
      path: file,
    });
    report.visuals.push({
      ...i,
      path: file,
      inspection: "pending",
    });
  }
  await Settings.moveColumn(frame, table, "source", {
    direction: "up",
  });
  let settings = await Settings.openSettings(frame, table);
  for (const id of ["gain", "device-acquisition"]) {
    await press(
      settings.panel.locator(
        "[data-guide-column-visible=" + JSON.stringify(id) + "]",
      ),
      i,
    );
  }
  await Settings.closeSettings(settings);
  const custom = await Settings.columnSnapshot(table);
  const saved = await frame.evaluate(() =>
    JSON.parse(localStorage.getItem(window.GuidePage.storageKey)),
  );
  assert.equal(saved.schemaVersion, 8);
  assert.deepEqual(
    saved.routeOrder,
    custom.map((column) => column.id),
  );
  assert(
    !saved.visibleColumns.routes.includes("gain") &&
      saved.visibleColumns.routes.includes("device-acquisition"),
  );
  await page.reload({
    waitUntil: "domcontentloaded",
    timeout: 120000,
  });
  ({ frame, table } = await enter("all"));
  await Settings.assertColumnSnapshot(table, custom);
  assert.deepEqual(
    await frame.evaluate(
      () => window.GuidePage.current().preferences.routeOrder,
    ),
    saved.routeOrder,
    "Current legal column order is restored from the v8 key",
  );
  assert.deepEqual(
    await frame.evaluate(
      () => window.GuidePage.current().preferences.visibleColumns.routes,
    ),
    saved.visibleColumns.routes,
    "Current legal shown columns survive a full reload",
  );
  await Settings.resetSettings(frame, table);
  await Settings.assertColumnSnapshot(table, expected);
  const reset = await frame.evaluate(
    () => window.GuidePage.current().preferences,
  );
  assert.deepEqual(reset.routeOrder, order);
  assert(
    !reset.visibleColumns.routes.includes("device-acquisition") &&
      reset.visibleColumns.routes.includes("gain"),
  );
  const sourceHeader = table.locator('th[data-column-id="source"]');
  await press(sourceHeader.locator("button"), i);
  await paint(frame);
  assert.equal(
    await frame.evaluate(
      () => window.GuidePage.current().preferences.sorts.routes.key,
    ),
    "source",
  );
  const sorted = await frame.evaluate(() => {
    const app = window.ProcessingApplication.create({
      input: window.GuideCropInput,
    });
    try {
      const state = window.GuidePage.current();
      return {
        direction: state.preferences.sorts.routes.direction,
        labels: app
          .query({
            sectionId: "priority-all",
            preferences: state.preferences,
            conditions: state.conditions,
          })
          .routes.map((row) => row.sourceLabel),
      };
    } finally {
      app.dispose();
    }
  });
  for (let index = 1; index < sorted.labels.length; index++) {
    assert(
      sorted.labels[index - 1].localeCompare(sorted.labels[index], "zh-CN") *
        sorted.direction <=
        0,
      "Source sorting uses the explicit source label over the complete result",
    );
  }
  const id = await table.getAttribute("id");
  const pager = frame.locator(
    "[data-guide-table-pagination=" + JSON.stringify(id) + "]",
  );
  const result = frame.locator(
    "[data-guide-table-result=" + JSON.stringify(id) + "]",
  );
  assert(await pager.isVisible());
  await press(
    pager.getByRole("button", {
      name: "下一页",
      exact: true,
    }),
    i,
  );
  await paint(frame);
  assert((await result.textContent()).includes("41–"));
  const range = await result.textContent();
  const before = await frame.evaluate(() =>
    structuredClone(window.GuidePage.current().preferences),
  );
  const url = page.url();
  const button = table
    .locator("tbody tr:visible .processing-ingredient-link")
    .first();
  const reference = await nameItemReference(button);
  await press(button, i);
  await waitItem(page, reference.id);
  await renderedItem(
    page,
    itemResult(await query(page, reference), reference.id),
  );
  await closeItem(page, i);
  await focused(frame, button);
  assert.equal(await result.textContent(), range);
  assert.deepEqual(
    await frame.evaluate(() => window.GuidePage.current().preferences),
    before,
  );
  assert.equal(page.url(), url);
  await press(
    frame.locator('#priority-all [data-processing-view="compare"]'),
    i,
  );
  const matrix = frame.locator("#priority-all-matrix");
  await matrix.waitFor({
    state: "visible",
  });
  assert.equal(
    await matrix.locator('th[data-column-id="acquisition"]').count(),
    1,
  );
  assert(
    (await matrix
      .locator('tbody td[data-column-id="acquisition"] button[data-seed]')
      .count()) > 0,
  );
  settings = await Settings.openSettings(frame, matrix);
  assert.equal(
    await settings.panel
      .locator('[data-guide-column-visible="acquisition"]')
      .count(),
    1,
  );
  await Settings.closeSettings(settings);
  await press(
    frame.locator('#priority-all [data-processing-view="routes"]'),
    i,
  );
  await Settings.assertColumnSnapshot(table, expected);
  return {
    schemaVersion: 8,
    key: "stardew-guide-processing-v8:" + i.profile,
    defaultOrder: order,
    freshOtherDomains: fresh,
    seasons,
    nativeSources: native,
    filteredPack: pack,
    filteredRows: filtered.length,
    customColumns: custom,
    reloadRestored: true,
    resetRestored: true,
    completeSourceSort: true,
    page2: range,
    itemReference: reference,
    itemFocusAndPreferencesRetained: true,
    matrixAcquisitionRetained: true,
    finalView: "routes",
  };
}
async function standaloneCrops(page, i) {
  const filename = "星露谷Mod收益全表.html";
  const frame = await route(page, "#/crops/planting/all");
  const separate = await page.context().newPage();
  separate.on("pageerror", (error) =>
    report.errors.push({
      ...i,
      standalone: "planting",
      type: "page",
      message: error.message,
    }),
  );
  separate.on("console", (message) => {
    if (message.type() === "error") {
      report.errors.push({
        ...i,
        standalone: "planting",
        type: "console",
        message: message.text(),
      });
    }
  });
  separate.on("requestfailed", (request) =>
    report.errors.push({
      ...i,
      standalone: "planting",
      type: "request",
      message: request.failure()?.errorText,
    }),
  );
  try {
    const url = reportUrl(build, i.profile, filename, page.url()).href;
    await separate.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 120000,
    });
    await separate.waitForFunction(
      () => window.CropPage?.detail && window.GuidePage?.isActive(),
      null,
      {
        timeout: 120000,
      },
    );
    const panel = separate.locator(
      '#season-spring details[data-role="planting-panel"][data-panel="all"]',
    );
    const initialPanelState = await panel.evaluate((node) => ({
      open: node.open,
      staticRows: node.querySelectorAll("tbody tr").length,
      itemNames: node.querySelectorAll("[data-crop-item-name]").length,
    }));
    if (!initialPanelState.open) {
      await press(panel.locator(":scope>summary"), i);
    }
    assert.equal(await panel.evaluate((node) => node.open), true);
    const name = panel
      .locator(
        'table[data-planting-table-role="seasonal"] button[data-crop-item-name]:visible',
      )
      .first();
    await name.waitFor({
      state: "visible",
    });
    const plantingId = await name
      .locator("xpath=ancestor::tr")
      .getAttribute("data-plant-id");
    const plantReference = {
      kind: "plant",
      plantingId,
    };
    const expected = await frame.evaluate(
      (ref) => window.CropPage.detail(ref),
      plantReference,
    );
    const actual = await separate.evaluate(
      (ref) => window.CropPage.detail(ref),
      plantReference,
    );
    assert.deepEqual(
      actual,
      expected,
      "The independent report preserves the same pure plant facts",
    );
    const reference = await nameItemReference(name);
    const canonical = itemResult(await query(page, reference), reference.id);
    assert(
      canonical.sections.some((section) => section.owner === "planting"),
      "Harvest item facts retain their plant provider",
    );
    await press(name, i);
    await waitItem(separate, reference.id);
    await renderedItem(separate, canonical);
    assert.equal(
      await separate.locator("#crop-detail-dialog[open]").count(),
      0,
    );
    const provider = separate
      .frames()
      .find(
        (child) =>
          new URLSearchParams(child.url().split("?")[1] || "").get(
            "item-detail-provider",
          ) === "1",
      );
    assert(provider);
    assert.deepEqual(
      sectionData(itemResult(await query(provider, reference), reference.id)),
      sectionData(canonical),
    );
    assert.equal(separate.url(), url);
    await closeItem(separate, i);
    await focused(separate, name);
    assert.equal(separate.url(), url);
    return {
      relative: reportRelativePath(i.profile, filename),
      initialPanelState,
      expandedWithRealSummaryClick: !initialPanelState.open,
      plantingId,
      reference,
      allPlantOutputs: expected.outputs.length,
      currentMaturity: expected.maturity,
      samePurePlantFacts: true,
      sameCompleteItemFacts: true,
      realHarvestNameOpenedCommon: true,
      returnedToTableName: true,
      urlUnchanged: true,
    };
  } finally {
    await separate.close();
  }
}
async function detailWithoutCookingUses(page, i) {
  const data = truth[i.profile].cooking;
  const ingredientId = "(O)176";
  const foodId = "(O)194";
  const indirectFoodId = "(O)201";
  const food = data.items.find((item) => item.id === foodId);
  const variant = food.variants.find((variant) => variant.qualityId === "0");
  const direct = data.recipes.find(
    (recipe) =>
      recipe.outputItemId === foodId &&
      recipe.ingredients.some((slot) =>
        slot.candidateItemIds.includes(ingredientId),
      ),
  );
  const indirect = data.recipes.find(
    (recipe) =>
      recipe.outputItemId === indirectFoodId &&
      recipe.ingredients.some((slot) => slot.candidateItemIds.includes(foodId)),
  );
  assert(
    direct && indirect,
    "Independent native recipe evidence has both the egg-to-food and food-to-breakfast relationships",
  );
  const withoutUses = (result) => {
    assert(
      !result.sections.some(
        (section) =>
          section.id.endsWith("cooking-uses") ||
          section.title === "料理与制作用途",
      ),
      "Entity detail excludes reverse cooking-use results",
    );
    return result;
  };
  const queried = [];
  for (const id of [ingredientId, foodId, "(O)395"]) {
    const result = withoutUses(
      itemResult(
        await query(page, {
          id,
        }),
        id,
      ),
    );
    queried.push({
      id,
      sectionIds: result.sections.map((section) => section.id),
    });
    if (id === foodId) {
      assert(
        result.sections.some((section) =>
          section.id.endsWith("cooking-consumption"),
        ),
      );
      assert(
        result.sections.some((section) =>
          section.id.endsWith("cooking-recipe:" + direct.id),
        ),
        "The item own production recipe remains available",
      );
    }
    if (id === ingredientId) {
      assert(
        result.acquisitions.some((source) => source.kind === "animal"),
        "The ingredient own native animal acquisition remains available in the canonical list",
      );
      assert(
        !result.sections.some((section) =>
          section.id.includes("cooking-ingredient-source:"),
        ),
        "Retired source cards are not restored",
      );
    }
  }
  let frame = await route(page, "#/cooking/catalogue");
  await frame.locator("#cooking-search").fill(food.name);
  await paint(frame);
  const name = frame.locator(
    "#cooking-catalogue-table tr" +
      attr("data-item-id", foodId) +
      attr("data-variant-id", variant.id) +
      " .cooking-item-button",
  );
  await press(name, i);
  await waitItem(page, foodId);
  const parent = withoutUses(
    itemResult(
      await query(page, {
        id: foodId,
        variantId: variant.id,
      }),
      foodId,
    ),
  );
  await renderedItem(page, parent);
  const recipeSection = itemDialog(page).locator(
    attr("data-item-section", "cooking:cooking-recipe:" + direct.id),
  );
  assert.equal(await recipeSection.count(), 1);
  assert.equal(
    await itemDialog(page)
      .locator('[data-item-section$="cooking-uses"]')
      .count(),
    0,
  );
  assert.equal(
    await recipeSection
      .locator(
        '[data-item-link-kind="item"]' +
          attr("data-item-link-id", ingredientId),
      )
      .count(),
    0,
    "A generic egg requirement does not become a specific chicken-egg link",
  );
  await closeItem(page, i);
  await focused(frame, name);
  const exactFoodId = "(O)223";
  const exactIngredientId = "(O)246";
  const exactRecipe = data.recipes.find(
    (recipe) =>
      recipe.outputItemId === exactFoodId &&
      recipe.ingredients.some(
        (slot) => slot.requiredItemId === exactIngredientId,
      ),
  );
  assert(exactRecipe, "A native recipe explicitly requires wheat flour");
  await openClient(page, frame, {
    id: exactFoodId,
  });
  const exactSection = itemDialog(page).locator(
    attr("data-item-section", "cooking:cooking-recipe:" + exactRecipe.id),
  );
  const ingredient = exactSection.locator(
    '[data-item-link-kind="item"]' +
      attr("data-item-link-id", exactIngredientId),
  );
  assert.equal(
    await ingredient.count(),
    1,
    "An explicit native material has one inline link",
  );
  await press(ingredient, i);
  await waitItem(page, exactIngredientId);
  await renderedItem(
    page,
    withoutUses(
      itemResult(
        await query(page, {
          id: exactIngredientId,
        }),
        exactIngredientId,
      ),
    ),
  );
  assert.equal(
    await itemDialog(page)
      .locator('[data-item-section$="cooking-uses"]')
      .count(),
    0,
  );
  await press(itemDialog(page).locator("[data-item-detail-back]"), i);
  await waitItem(page, exactFoodId);
  await closeItem(page, i);
  await frame.locator("#cooking-search").fill("");
  frame = await route(page, "#/cooking/ingredients");
  await SearchChoice.choose(frame, "ingredient", ingredientId);
  await paint(frame);
  assert.equal(
    await frame
      .locator("#cooking-ingredient-selected")
      .getAttribute("data-cooking-selected-ingredient-id"),
    ingredientId,
    "The real ingredient reverse-query choice remains available",
  );
  const projection = await frame.evaluate(() => {
    const current = window.GuidePage.current();
    const view = window.GuidePage.application().project(
      current.preferences,
      current.conditions,
    );
    return view.ingredientRows.map((row) => ({
      id: row.id,
      itemId: row.item.id,
      variantId: row.variant.id,
      recipeId: row.recipe?.id || null,
      direct: row.direct,
    }));
  });
  for (const variantId of direct.variantIds) {
    assert(
      projection.some(
        (row) =>
          row.recipeId === direct.id &&
          row.itemId === foodId &&
          row.variantId === variantId &&
          row.direct === true,
      ),
      "The retained reverse query contains every native direct recipe variant",
    );
  }
  for (const variantId of indirect.variantIds) {
    assert(
      projection.some(
        (row) =>
          row.recipeId === indirect.id &&
          row.itemId === indirectFoodId &&
          row.variantId === variantId &&
          row.direct === false,
      ),
      "The retained reverse query contains every native indirect recipe variant",
    );
  }
  const rows = frame.locator("#cooking-ingredients-table tbody tr");
  assert.deepEqual(
    await rows.evaluateAll((nodes) =>
      nodes.map((node) => node.dataset.recordId),
    ),
    projection.slice(0, 40).map((row) => row.id),
    "The actual ingredient table renders its complete first result page",
  );
  const first = projection[0];
  const button = rows.first().locator(".cooking-item-button");
  const before = await frame.evaluate(() =>
    structuredClone(window.GuidePage.current().preferences),
  );
  const hash = page.url();
  assert(first);
  await press(button, i);
  await waitItem(page, first.itemId);
  await renderedItem(
    page,
    withoutUses(
      itemResult(
        await query(page, {
          id: first.itemId,
          variantId: first.variantId,
        }),
        first.itemId,
      ),
    ),
  );
  assert.equal(
    await itemDialog(page)
      .locator('[data-item-section$="cooking-uses"]')
      .count(),
    0,
  );
  await closeItem(page, i);
  await focused(frame, button);
  assert.deepEqual(
    await frame.evaluate(() => window.GuidePage.current().preferences),
    before,
    "Opening an item never changes the retained reverse ingredient query",
  );
  assert.equal(page.url(), hash);
  await SearchChoice.clearIngredient(frame);
  return {
    queried,
    realRecipeNameAndIngredientActions: true,
    ownRecipeAndAcquisitionRetained: true,
    reverseQuery: {
      ingredientId,
      rows: projection.length,
      directRecipeId: direct.id,
      directVariants: direct.variantIds.length,
      indirectRecipeId: indirect.id,
      indirectVariants: indirect.variantIds.length,
      realResultNameOpened: true,
      selectionPreservedOnReturn: true,
    },
    cookingUseSectionsAbsent: true,
  };
}
async function equipmentAndProcessingCleanup(page, i) {
  const data = truth[i.profile].combat;
  const absent = (result) => {
    assert(
      !result.sections.some(
        (section) =>
          section.id.endsWith("combat-operations") ||
          section.title === "制作、工艺与用途",
      ),
      "Item facts exclude the repetitive operation catalogue",
    );
    assert(
      !result.sections.some((section) => section.id.endsWith("cooking-uses")),
      "The preceding cooking-use removal remains in effect",
    );
    return result;
  };
  const statLabels = {
    minDamage: "最低基础伤害",
    maxDamage: "最高基础伤害",
    speed: "攻击速度",
    critChance: "暴击率",
    critMultiplier: "暴击倍率",
    knockback: "击退",
    defense: "防御",
    immunity: "免疫",
    armorValue: "护甲容量",
  };
  const equipment = [];
  const searchCombat = async (frame, text) => {
    await frame.locator("#combat-search").fill(text);
    await paint(frame);
  };
  for (const id of ["(W)56", "(H)46", "(O)527"]) {
    const gear = data.equipment.find((record) => record.itemId === id);
    const item = data.items.find((record) => record.id === id);
    assert(gear && item, "Native equipment fixture " + id);
    const result = absent(
      itemResult(
        await query(page, {
          id,
        }),
        id,
      ),
    );
    const section = result.sections.find((section) =>
      section.id.endsWith("combat-equipment"),
    );
    assert(section, "Equipment facts remain available");
    for (const [key, value] of Object.entries(gear.stats)) {
      if (value !== null) {
        const fact = section.facts.find(
          (fact) => fact.label === statLabels[key],
        );
        const expected =
          key === "critChance" ? String(value * 100) + "%" : String(value);
        assert(fact, "All non-null native equipment attributes remain");
        assert.equal(fact.value, expected, "Native equipment attribute " + key);
      }
    }
    for (const text of [
      gear.specialAction?.text,
      gear.mechanismText,
      gear.usageSummary,
      gear.effectSummary,
      gear.effectStatusText,
      ...gear.effects.flatMap((effect) => [effect.text, effect.conditionText]),
    ].filter(Boolean)) {
      assert(
        JSON.stringify(section).includes(text),
        "Special actions and all existing equipment effects remain",
      );
    }
    for (const source of gear.acquisitions) {
      if (source.kind === "shop") {
        assert(
          result.acquisitions.some((row) =>
            (row.identities || []).some(
              (identity) =>
                identity.shopId === source.shopId &&
                identity.offerId === source.offerId,
            ),
          ),
          "Native equipment shop offer survives in the canonical acquisition list",
        );
        continue;
      }
      const acquisition = result.sections.find(
        (section) =>
          section.id.endsWith("combat-acquisition:" + source.id) ||
          (source.nativeRecipeId &&
            section.nativeRecipeId === source.nativeRecipeId),
      );
      assert(
        acquisition,
        "Existing direct equipment acquisition is retained by native source or recipe identity",
      );
      const links = Cell.resultLinks({
        sections: [acquisition],
        acquisitions: [],
      });
      for (const material of source.materials || []) {
        for (const id of material.itemIds || [material.itemId]) {
          if (id) {
            assert(
              links.some((link) => link.id === id),
              "Every native equipment material remains inline",
            );
          }
        }
      }
      if (source.outputCount !== undefined) {
        assert(
          acquisition.facts?.some((fact) => fact.value === source.outputCount),
          "The native equipment output count remains visible",
        );
      }
    }
    const frame = await route(page, "#/combat/equipment/" + gear.categoryId);
    await searchCombat(frame, item.name);
    const button = frame
      .locator(
        "#combat-equipment-" +
          gear.categoryId +
          "-table tr" +
          attr("data-entity-id", id) +
          " [data-combat-open]",
      )
      .first();
    await press(button, i);
    await waitItem(page, id);
    await renderedItem(page, result);
    assert.equal(
      await itemDialog(page)
        .locator('[data-item-section$="combat-operations"]')
        .count(),
      0,
    );
    await closeItem(page, i);
    await focused(frame, button);
    await searchCombat(frame, "");
    equipment.push({
      id,
      nativeStats: Object.fromEntries(
        Object.entries(gear.stats).filter(([, value]) => value !== null),
      ),
      effects: gear.effects.length,
      directAcquisitionIds: gear.acquisitions.map((source) => source.id),
      realNameOpened: true,
    });
  }
  const sourceBoundaries = [];
  for (const id of ["(W)56", "(O)528", "(O)860"]) {
    const gear = data.equipment.find((record) => record.itemId === id);
    const item = data.items.find((record) => record.id === id);
    const direct = gear ? gear.acquisitions : item.acquisitions;
    const actualSources =
      direct.length +
      data.drops.filter((rule) => rule.rolls.some((roll) => roll.itemId === id))
        .length +
      data.operations.filter((operation) =>
        operation.results.some((result) => result.itemId === id),
      ).length +
      data.slayerRewards.filter((reward) => reward.rewardItemId === id).length;
    assert.equal(
      actualSources,
      0,
      "The unknown-source fixture has no native acquisition, drop, output or slayer reward",
    );
    const result = absent(
      itemResult(
        await query(page, {
          id,
        }),
        id,
      ),
    );
    const status = result.sections.find((section) =>
      section.id.endsWith("combat-acquisition-status"),
    );
    assert(
      status,
      "A merely applicable/input operation cannot suppress unknown acquisition status",
    );
    assert(
      status.paragraphs.includes(
        gear?.acquisitionStatusText || item.acquisitionStatusText,
      ),
    );
    sourceBoundaries.push({
      id,
      unknownAcquisitionStatusShown: true,
    });
  }
  const galaxy = data.operations.find(
    (operation) => operation.id === "StardewValley.Tool.Forge:(W)4:GalaxySoul",
  );
  const galaxyOutput = galaxy.results.find((result) => result.itemId).itemId;
  const output = absent(
    itemResult(
      await query(page, {
        id: galaxyOutput,
      }),
      galaxyOutput,
    ),
  );
  assert(
    !output.sections.some((section) =>
      section.id.endsWith("combat-acquisition-status"),
    ),
    "An actual operation output is known, even when the operation catalogue is omitted",
  );
  const unknown = await query(page, {
    id: "(W)__unknown_equipment__",
  });
  assert.equal(unknown.status, "unavailable");
  const frame = await route(page, "#/combat/forging/forge");
  const operations = data.operations.filter(
    (operation) => operation.primaryView === "forge",
  );
  const forge = frame.locator("#combat-forging-forge-table");
  assert.equal(operations.length, 12);
  assert.deepEqual(
    new Set(
      await forge
        .locator("tbody tr")
        .evaluateAll((rows) => rows.map((row) => row.dataset.recordId)),
    ),
    new Set(operations.map((operation) => operation.id)),
    "Every native forge operation remains in its dedicated catalogue",
  );
  const operation = data.operations.find(
    (operation) => operation.id === "StardewValley.Tool.Forge:(O)64",
  );
  const operationButton = forge.locator(
    "tr" + attr("data-record-id", operation.id) + " [data-combat-open]",
  );
  await press(operationButton, i);
  const dialog = frame.locator("#combat-detail-dialog");
  await dialog.waitFor({
    state: "visible",
  });
  const body = dialog.locator("#combat-detail-body");
  const text = await body.innerText();
  assert.deepEqual(
    await body
      .locator("[data-combat-operation-result]")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.dataset.combatOperationResult),
      ),
    operation.results.map((result) => result.id),
  );
  // Generic forge/enchant details list facility names; entry prerequisites stay
  // with facility guidance. Preserve this existing display contract here.
  for (const part of [
    operation.description,
    operation.conditionText,
    operation.stageText,
    operation.retentionText,
    ...operation.costs.map((cost) => cost.text),
    ...operation.inputs.flatMap((input) => [
      input.text,
      input.conditionText,
      input.itemId
        ? data.items.find((item) => item.id === input.itemId).name
        : null,
    ]),
    ...operation.facilities.map((facility) => facility.name),
    ...operation.results.flatMap((result) => [
      result.text,
      result.conditionText,
      ...result.effects.flatMap((effect) => [
        effect.text,
        effect.conditionText,
      ]),
    ]),
  ].filter(Boolean)) {
    assert(
      text.includes(part),
      "Dedicated forge detail retains native wording: " + JSON.stringify(part),
    );
  }
  await press(dialog.locator("#combat-detail-close"), i);
  await dialog.waitFor({
    state: "hidden",
  });
  await focused(frame, operationButton);
  const processing = [];
  let cropFrame = await route(page, "#/processing/crops/all");
  const seasons = await cropFrame.locator("section").evaluateAll((nodes) =>
    nodes
      .map((node) => node.id)
      .filter((id) => /^priority-(spring|summer|fall|winter|all)$/.test(id))
      .map((id) => id.slice("priority-".length)),
  );
  assert(seasons.includes("all") && seasons.includes("spring"));
  for (const season of seasons) {
    cropFrame = await route(page, "#/processing/crops/" + season);
    await cropFrame.waitForFunction(
      (season) => window.GuidePage.current().context.season === season,
      season,
    );
    const section = cropFrame.locator("#priority-" + season);
    for (const view of ["routes", "compare"]) {
      await press(
        section.locator("button" + attr("data-processing-view", view)),
        i,
      );
      await cropFrame.waitForFunction(
        (view) => window.GuidePage.current().preferences.view === view,
        view,
      );
      await paint(cropFrame);
      const table = section.locator("table:visible").first();
      await table.waitFor({
        state: "visible",
      });
      assert.equal(
        await cropFrame.locator("[data-processing-plant-detail]").count(),
        0,
        "No retired planting-detail action remains in any current raw-material table",
      );
      assert.equal(
        await section
          .getByRole("button", {
            name: "种植资料",
            exact: true,
          })
          .count(),
        0,
      );
      const names = table.locator(".processing-ingredient-link");
      const sources = table.locator("button.plant-acquisition-link[data-seed]");
      assert((await names.count()) > 0, "Raw material names remain actionable");
      assert.equal(
        (await sources.count()) > 0,
        view === "compare",
        "Acquisition has one current entry in the comparison column; route names retain the common item detail",
      );
      let sample = null;
      if (season === "all") {
        const name = names.first();
        const raw = await name.getAttribute("data-item-id");
        const id = raw.startsWith("(") ? raw : "(O)" + raw;
        const hash = page.url();
        const result = absent(
          itemResult(
            await query(page, {
              id,
            }),
            id,
          ),
        );
        await press(name, i);
        await waitItem(page, id);
        await renderedItem(page, result);
        await closeItem(page, i);
        await focused(cropFrame, name);
        assert.equal(page.url(), hash);
        const seed = await name.getAttribute("data-planting-id");
        const entry = await cropFrame.evaluate(
          (seed) => GuidePlantAcquisition.readEntry(seed),
          seed,
        );
        assert(
          entry && entry.summary,
          "Native raw material acquisition data remains available",
        );
        if (view === "compare") {
          const source = sources.first();
          const sourceSeed = await source.getAttribute("data-seed");
          await press(source, i);
          const acquisition = cropFrame.locator("#plant-acquisition-dialog");
          await acquisition.waitFor({
            state: "visible",
          });
          assert.equal(
            await acquisition.getAttribute("data-planting-id"),
            sourceSeed,
          );
          await press(acquisition.locator(":scope>.guide-dialog-close"), i);
          await acquisition.waitFor({
            state: "hidden",
          });
          await focused(cropFrame, source);
          assert.equal(page.url(), hash);
        }
        sample = {
          itemId: id,
          plantingId: seed,
          realCommonDetails: true,
          realAcquisitionData: true,
          realAcquisitionDetails: view === "compare",
          focusAndUrlRestored: true,
        };
      }
      processing.push({
        season,
        view,
        rawNames: await names.count(),
        acquisitionEntries: await sources.count(),
        plantingDetailActions: 0,
        ...(sample
          ? {
              sample,
            }
          : {}),
      });
    }
  }
  const coffee = absent(
    itemResult(
      await query(page, {
        id: "(O)395",
      }),
      "(O)395",
    ),
  );
  assert(
    !coffee.sections.some((section) => section.id.endsWith("cooking-uses")),
  );
  return {
    equipment,
    sourceBoundaries,
    operationOnlyOutput: {
      operationId: galaxy.id,
      itemId: galaxyOutput,
      falseUnknownStatus: false,
    },
    unknownIdUnavailable: true,
    dedicatedForge: {
      operations: operations.length,
      realOperationId: operation.id,
      allInputsCostsResultsEffectsRetained: true,
    },
    processing,
    cookingUseRemovalRetained: true,
  };
}
// The scoped processing fixtures follow all existing functional scenarios; only
// the cooking-only visual capture follows them. Each declares its own view,
// device scope and legal input qualities.
function currentItemScope(result) {
  const retired = [
    "animal-product-processing",
    "animal-processed-sources",
    "fish-production-routes",
    "combat-drop-sources",
    "combat-operations",
    "cooking-uses",
  ];
  assert(
    !result.sections.some((section) =>
      retired.some((id) => section.id.endsWith(id)),
    ),
    "Item details exclude retired production, operation and drop catalogues",
  );
  const unknown = result.sections.filter(
    (section) => section.acquisitionStatus === "unknown",
  );
  assert(unknown.length <= 1);
  if (
    result.sections.some((section) => section.acquisitionStatus === "known")
  ) {
    assert.equal(
      unknown.length,
      0,
      "Known acquisition facts suppress a stale unknown-source placeholder",
    );
  }
  for (const section of result.sections) {
    assert(
      !Object.hasOwn(section, "acquisitionIdentity") &&
        !Object.hasOwn(section, "acquisitionIdentities"),
      "Retired section acquisition identities are absent",
    );
  }
  const nativeShopKey = (identity) =>
    JSON.stringify([identity.kind, identity.shopId, identity.offerId]);
  const cookingOffers = new Set(
    (result.acquisitions || [])
      .filter((row) => row.owner === "cooking")
      .flatMap((row) => row.identities || [])
      .map(nativeShopKey),
  );
  assert(
    !(result.acquisitions || []).some(
      (row) =>
        row.owner === "combat" &&
        (row.identities || []).some((identity) =>
          cookingOffers.has(nativeShopKey(identity)),
        ),
    ),
    "A native shop offer is not repeated by the combat mirror; independent rows within one owner remain intact",
  );
  return result;
}
async function refinementShot(page, i, topic) {
  const presentation = i.presentation;
  if (
    !args["visual-output"] ||
    i.protocol !== "http" ||
    i.profile !== "modded"
  ) {
    return null;
  }
  if (
    args["visual-topics"] &&
    !args["visual-topics"].split(",").includes(topic)
  ) {
    return null;
  }
  await paint(page);
  const file = path.join(
    path.resolve(args["visual-output"]),
    presentation + "-" + topic + ".png",
  );
  await page.screenshot({
    path: file,
  });
  report.visuals.push({
    ...i,
    topic,
    path: file,
    viewport: page.viewportSize(),
    inspection: "pending",
  });
  if (["magic-bait-content", "paddy-local-growth"].includes(topic)) {
    const original = page.viewportSize();
    const large = path.join(
      path.resolve(args["visual-output"]),
      "pc-4k-" + topic + ".png",
    );
    await page.setViewportSize({
      width: 3840,
      height: 2160,
    });
    await paint(page);
    await page.screenshot({
      path: large,
    });
    report.visuals.push({
      ...i,
      topic,
      path: large,
      viewport: page.viewportSize(),
      inspection: "pending",
    });
    await page.setViewportSize(original);
    await paint(page);
  }
  return file;
}
async function matrixNativeRows(frame, spec) {
  return frame.evaluate((domain) => {
    let result;
    let app;
    if (domain === "crops") {
      app = window.ProcessingApplication.create({
        input: window.GuideCropInput,
      });
      const current = window.GuidePage.current();
      result = app.query({
        sectionId: "priority-all",
        preferences: current.preferences,
        conditions: current.conditions,
      });
    } else {
      result = window.GuidePage.processing();
    }
    try {
      return result.matrixRows.map((row) =>
        domain === "crops"
          ? {
              id: row.key,
              reference: {
                id: "(O)" + row.itemId,
                quality: 0,
                preserve: null,
              },
              raw: row.raw,
            }
          : {
              id: row.id,
              reference: {
                id: "(O)" + row.inputId,
                quality: row.inputDetail.quality,
                preserve:
                  row.inputDetail.preserve == null
                    ? null
                    : "(O)" + row.inputDetail.preserve,
              },
              raw: row.raw,
            },
      );
    } finally {
      app?.dispose();
    }
  }, spec.domain);
}
async function canonicalRawEntries(page, i) {
  const ancient =
    truth[i.profile].cooking.ingredientItems.find(
      (item) => item.id === "(O)454",
    ) || truth[i.profile].cooking.items.find((item) => item.id === "(O)454");
  assert(ancient);
  const expectedReference = {
    id: ancient.id,
    quality: 0,
    preserve: null,
  };
  const expected = currentItemScope(
    itemResult(await query(page, expectedReference), ancient.id),
  );
  const cropEntries = [];
  for (const [hash, role] of [
    ["#/crops/planting/all", "seasonal"],
    ["#/crops/year/all", "year-round"],
    ["#/crops/aging/all", "aging"],
  ]) {
    const frame = await route(page, hash);
    const search = frame
      .locator("input.filter:visible,input.planting-search:visible")
      .first();
    await search.fill(ancient.name);
    await paint(frame);
    const table = frame.locator(
      "table[data-planting-table-role=" + JSON.stringify(role) + "]",
    );
    const button = table
      .locator("button[data-crop-item-name]" + attr("data-item-id", "454"))
      .first();
    await button.waitFor({
      state: "visible",
    });
    assert.deepEqual(await nameItemReference(button), expectedReference);
    const hashBefore = page.url();
    const before = await frame.evaluate(() =>
      structuredClone(window.CropPage.current().preferences),
    );
    await press(button, i);
    await waitItem(page, ancient.id);
    await renderedItem(page, expected);
    assert.deepEqual(
      sectionData(await query(page, expectedReference)),
      sectionData(expected),
      "Planting, year-round and aging names identify the same item state",
    );
    assert.equal(await frame.locator("#crop-detail-dialog[open]").count(), 0);
    await closeItem(page, i);
    await focused(frame, button);
    assert.deepEqual(
      await frame.evaluate(() => window.CropPage.current().preferences),
      before,
    );
    assert.equal(page.url(), hashBefore);
    assert.equal(
      await frame
        .locator(
          '[data-crop-detail-kind="plant"],[data-crop-detail-kind="honey"]',
        )
        .count(),
      0,
    );
    await search.fill("");
    cropEntries.push({
      hash,
      role,
      reference: expectedReference,
      commonFactsEqual: true,
      focusAndStateRestored: true,
    });
  }
  const routeHistory = await detailHistory(page, i);
  const matrices = [];
  for (const spec of processingSpecs) {
    const { frame, host } = await processingSetup(page, i, spec, {
      view: "compare",
      all: true,
    });
    const search = host.locator(
      spec.domain === "crops" ? ".priority-search" : "[data-atlas-search]",
    );
    await search.fill("");
    await paint(frame);
    const rows = await matrixNativeRows(frame, spec);
    const table = frame.locator(
      spec.domain === "crops" ? "#priority-all-matrix" : spec.host + "-matrix",
    );
    const button = table
      .locator(
        spec.domain === "crops"
          ? ".processing-ingredient-link:visible"
          : "button[data-atlas-input-id]:visible",
      )
      .first();
    await button.waitFor({
      state: "visible",
    });
    const native = await nameItemReference(
      button,
      spec.domain === "crops" ? "data-item-id" : "data-atlas-input-id",
    );
    const recordId = await button
      .locator("xpath=ancestor::tr")
      .getAttribute(
        spec.domain === "crops" ? "data-crop-key" : "data-record-id",
      );
    const record = rows.find((row) => row.id === recordId);
    assert(
      record,
      "The real matrix row has its current native application identity",
    );
    assert.deepEqual(
      native,
      record.reference,
      "The raw name carries its exact native quality and preserve identity",
    );
    const before = await frame.evaluate(() =>
      structuredClone(window.GuidePage.current().preferences),
    );
    const url = page.url();
    const style = await button.evaluate((node) => {
      const row = node.closest("tr");
      const cell = node.closest("td");
      const computed = getComputedStyle(cell);
      return {
        rowCells: row.cells.length,
        fontSize: computed.fontSize,
        padding: computed.padding,
        fontFamily: computed.fontFamily,
      };
    });
    const result = currentItemScope(
      itemResult(await query(page, native), native.id),
    );
    await press(button, i);
    await waitItem(page, native.id);
    await renderedItem(page, result);
    assert.equal(
      await frame
        .locator(
          "#animal-detail-dialog[open],#fish-detail-dialog[open],#crop-detail-dialog[open]",
        )
        .count(),
      0,
    );
    await closeItem(page, i);
    await focused(frame, button);
    assert.deepEqual(
      await frame.evaluate(() => window.GuidePage.current().preferences),
      before,
    );
    assert.equal(page.url(), url);
    assert.deepEqual(
      await button.evaluate((node) => {
        const row = node.closest("tr");
        const cell = node.closest("td");
        const computed = getComputedStyle(cell);
        return {
          rowCells: row.cells.length,
          fontSize: computed.fontSize,
          padding: computed.padding,
          fontFamily: computed.fontFamily,
        };
      }),
      style,
      "Returning preserves the existing matrix presentation",
    );
    matrices.push({
      domain: spec.domain,
      recordId,
      reference: native,
      commonFactsEqual: true,
      nativeStatePreserved: true,
      matrixStyleAndFocusPreserved: true,
    });
  }
  const standalone = await standaloneCrops(page, i);
  return {
    cropEntries,
    routeHistory,
    matrices,
    standalone,
  };
}
const qualityLabels = {
  0: "普通",
  1: "银星",
  2: "金星",
  4: "铱星",
};
function assertFlavorGroups(result) {
  const preserves = new Set(result.variants.map((variant) => variant.preserve));
  assert.equal(result.flavors.length, preserves.size);
  for (const flavor of result.flavors) {
    assert.equal(
      flavor.id,
      JSON.stringify(["item-flavor", result.item.id, flavor.preserve]),
    );
    const members = result.variants.filter(
      (variant) => variant.preserve === flavor.preserve,
    );
    assert.deepEqual(
      flavor.variantIds,
      members.map((variant) => variant.id),
    );
    assert(members.every((variant) => variant.flavorLabel === flavor.label));
    assert.equal(flavor.preserve === null ? flavor.label : "原味", "原味");
  }
  const exact = result.variants.find(
    (variant) => variant.id === result.selectedVariantId,
  );
  assert.equal(
    result.selectedFlavorId,
    exact
      ? JSON.stringify(["item-flavor", result.item.id, exact.preserve])
      : null,
  );
  return exact;
}
function compactSources(result) {
  assert(
    result.acquisitions.length,
    "Retained raw sources have one typed acquisition list",
  );
  assert(
    !result.sections.some(
      (section) =>
        section.id === "cooking:cooking-ingredient-sources" ||
        section.id.startsWith("cooking:cooking-ingredient-source:"),
    ),
    "Former source tables and per-source cards are retired",
  );
  return result.acquisitions;
}
async function compactItemAcquisition(page, i) {
  const cropReference = {
    id: "(O)454",
    quality: 0,
    preserve: null,
  };
  const crop = currentItemScope(
    itemResult(await query(page, cropReference), cropReference.id),
  );
  const sourceRecords =
    truth[i.profile].cooking.ingredientSources[cropReference.id] || [];
  assert(
    sourceRecords.some((source) => source.kind === "planting"),
    "The real crop has a native planting source in the reverse-query data",
  );
  assert(
    crop.sections.some((section) => section.owner === "planting"),
    "Crop-owned growth, harvest and acquisition facts remain",
  );
  assert(
    !crop.sections.some(
      (section) =>
        section.owner === "cooking" &&
        section.id.startsWith("cooking:cooking-ingredient-source:"),
    ),
    "Cooking does not repeat the planting source as another item block",
  );
  const frame = await route(page, "#/crops/planting/all");
  const search = frame
    .locator("input.filter:visible,input.planting-search:visible")
    .first();
  const nativeName = truth[i.profile].cooking.ingredientItems.find(
    (item) => item.id === cropReference.id,
  ).name;
  await search.fill(nativeName);
  await paint(frame);
  const name = frame
    .locator('button[data-crop-item-name][data-item-id="454"]')
    .first();
  await press(name, i);
  await waitItem(page, cropReference.id);
  await renderedItem(page, crop);
  await closeItem(page, i);
  await focused(frame, name);
  await search.fill("");
  const reference = {
    id: i.profile === "modded" ? "(O)Cornucopia_Buckwheat" : "(O)128",
    quality: 0,
    preserve: null,
  };
  const result = currentItemScope(
    itemResult(await query(page, reference), reference.id),
  );
  const section = compactSources(result);
  const sources = (
    truth[i.profile].cooking.ingredientSources[reference.id] || []
  ).filter(
    (source) =>
      source.kind === "shop" &&
      source.itemVariant?.preserve === reference.preserve,
  );
  const identities = section.flatMap((row) => row.identities || []);
  const key = (value) => JSON.stringify([value.shopId, value.offerId]);
  for (const source of sources) {
    if (source.offerId) {
      assert(
        identities.some((identity) => key(identity) === key(source)),
        "Every declared native shop offer remains represented",
      );
    }
  }
  const shops = new Map();
  for (const source of sources) {
    let group = shops.get(source.shopId);
    if (!group) {
      group = {
        label: source.label,
        qualities: new Set(),
      };
      shops.set(source.shopId, group);
    }
    group.qualities.add(source.itemVariant.quality);
  }
  const shopLabels = new Map(
    [...shops].map(([id, group]) => [
      id,
      group.label +
        (group.qualities.size === 1 && ![...group.qualities].includes(0)
          ? "（" + qualityLabels[[...group.qualities][0]] + "）"
          : ""),
    ]),
  );
  for (const label of new Set(shopLabels.values())) {
    assert.equal(
      section.filter((row) => row.label === label).length,
      [...shopLabels.values()].filter((value) => value === label).length,
      "Same-name shops retain native identity; each native shop has one row: " +
        JSON.stringify({
          rows: section,
          expectedShops: [...shopLabels],
        }),
    );
  }
  const traveler = sources.filter((source) => source.shopId === "Traveler");
  const label = shopLabels.get("Traveler");
  const travelerRows = section.filter((row) => row.label === label);
  assert.equal(travelerRows.length, 1);
  let probabilities = [];
  if (i.profile === "modded") {
    const root = path.resolve(__dirname, "../../data_sources");
    const manifest = JSON.parse(
      fs.readFileSync(path.join(root, "catalogues/cooking.json"), "utf8"),
    );
    const asset = manifest.entries.find(
      (entry) => entry.id === "Data/Shops" && entry.origin === "content",
    );
    const native = readSourceEntry(asset);
    const offers = [
      "Cornucopia.MoreCrops_Produce1",
      "Cornucopia.MoreCrops_Produce2",
      "Cornucopia.MoreCrops_Produce3",
    ];
    const rates = [0.7, 0.3, 0.2];
    const text = Cell.cellText(travelerRows[0].condition);
    probabilities = offers.map((offerId, index) => {
      const offer = native.Traveler.Items.find((offer) => offer.Id === offerId);
      const match = offer.Condition.match(
        /^SYNCED_RANDOM day (\S+) ([0-9.]+)$/,
      );
      assert(match);
      assert.equal(Number(match[2]), rates[index]);
      assert(traveler.some((source) => source.offerId === offerId));
      assert(
        text
          .split("\n")
          .some((line) => line.includes(String(rates[index] * 100) + "%")),
        "Each original slot activation rate remains independently visible",
      );
      return {
        shopId: "Traveler",
        offerId,
        randomKey: match[1],
        rate: Number(match[2]),
      };
    });
    assert.equal(traveler.length, 3);
    assert.equal(text.split("\n").filter(Boolean).length, 3);
    assert(
      !/120%|83\.2%|物品出现概率|荞麦出现概率/.test(text),
      "Slot activation conditions are not added or presented as an item occurrence probability",
    );
    assert(
      result.acquisitionNotes.some(
        (note) =>
          note.id === "shop-random-supply" && note.text.includes("独立判定"),
      ),
      "The shared random-slot explanation is shown once after the native acquisition table",
    );
  }
  await openClient(page, frame, reference);
  await renderedItem(page, result);
  const table = itemDialog(page).locator('[data-item-section="acquisitions"]');
  assert.equal(await table.locator("dl").count(), 0);
  await table.scrollIntoViewIfNeeded();
  await refinementShot(page, i, "compact-shop-acquisition");
  await closeItem(page, i);
  return {
    cropReference,
    cropPlantingFactsRetained: true,
    cookingPlantingMirrorRemoved: true,
    shopReference: reference,
    nativeShops: [...shops.keys()],
    nativeOffers: identities,
    compactRows: section.length,
    travelerRows: travelerRows.length,
    probabilities,
    independentRatesNotCombined: true,
  };
}
function cookingFamily(result, item, preserve) {
  const section = result.sections.find(
    (section) => section.id === "cooking:cooking-consumption",
  );
  assert(section?.rows);
  const variants = item.variants
    .filter((variant) => (variant.preservedItemId || null) === preserve)
    .sort((a, b) => Number(a.qualityId) - Number(b.qualityId));
  assert.deepEqual(section.rows.columns.slice(0, 4), [
    "品质",
    "恢复体力",
    "恢复生命",
    "售价（g）",
  ]);
  assert.deepEqual(
    section.rows.values.map((row) => row.slice(0, 4)),
    variants.map((variant) => [
      qualityLabels[variant.qualityId],
      variant.energy,
      variant.health,
      variant.price,
    ]),
    "Every existing same-flavor quality is shown once with its native values",
  );
  return {
    qualities: variants.map((variant) => Number(variant.qualityId)),
    variantIds: variants.map((variant) => variant.id),
  };
}
async function sameFlavorQualities(page, i) {
  const data = truth[i.profile].cooking;
  const frame = await route(page, "#/cooking/catalogue");
  const families = [];
  for (const reference of [
    {
      id: "(O)348",
      quality: 2,
      preserve: "(O)454",
    },
    {
      id: "(O)350",
      quality: 0,
      preserve: "(O)24",
    },
  ]) {
    const item = data.items.find((item) => item.id === reference.id);
    const result = currentItemScope(
      itemResult(await query(page, reference), reference.id),
    );
    const exact = assertFlavorGroups(result);
    assert.equal(exact.quality, reference.quality);
    assert.equal(exact.preserve, reference.preserve);
    families.push({
      reference,
      ...cookingFamily(result, item, reference.preserve),
    });
    await openClient(page, frame, reference);
    await renderedItem(page, result);
    if (reference.id === "(O)348") {
      await refinementShot(page, i, "wine-flavor-all-qualities");
    }
    await closeItem(page, i);
  }
  const raw = JSON.parse(
    fs.readFileSync(
      path.join(build, i.profile, "work/fish-prices.json"),
      "utf8",
    ),
  );
  const fish = raw.find((fish) => fish.id === "698");
  const fishRef = {
    id: "(O)698",
    quality: 2,
    preserve: null,
  };
  const fishResult = await query(page, fishRef);
  const fishPrices = fishResult.sections.find(
    (section) => section.id === "fish:fish-prices",
  );
  assert.deepEqual(
    fishPrices.rows.values,
    [0, 1, 2, 4].map((quality, index) => [
      qualityLabels[quality],
      fish.prices[0][index],
    ]),
  );
  assertFlavorGroups(fishResult);
  await openClient(page, frame, fishRef);
  assert.equal(
    await itemDialog(page).locator("[data-item-flavor]").count(),
    0,
    "One raw fish flavor needs neither star nor flavor selection",
  );
  await refinementShot(page, i, "all-qualities-one-decimal");
  await closeItem(page, i);
  const animalRef = {
    id: "(O)176",
    quality: 4,
    preserve: null,
  };
  const animal = await query(page, animalRef);
  const animalPrices = animal.sections.find(
    (section) => section.id === "animals:animal-product-prices",
  );
  const base = truth[i.profile].animal.objects["176"].price;
  const food = animal.sections.find(
    (section) => section.id === "cooking:cooking-consumption",
  );
  const prices = food
    ? food.rows.values.map((row) => [row[0], row[3]])
    : animalPrices.rows.values;
  assert.deepEqual(
    prices,
    [0, 1, 2, 4].map((quality) => [
      qualityLabels[quality],
      Math.floor(base * (1 + quality * 0.25)),
    ]),
  );
  assert(
    !food || !animalPrices,
    "New edible facts replace the redundant animal price table",
  );
  assertFlavorGroups(animal);
  await openClient(page, frame, animalRef);
  assert.equal(await itemDialog(page).locator("[data-item-flavor]").count(), 0);
  await closeItem(page, i);
  const entries = await canonicalRawEntries(page, i);
  return {
    families,
    rawFishQualities: [0, 1, 2, 4],
    animalQualities: [0, 1, 2, 4],
    noStarSelector: true,
    canonicalNativeEntries: entries,
  };
}
async function flavorIsolationHistory(page, i) {
  let frame = await route(page, "#/cooking/catalogue");
  const data = truth[i.profile].cooking;
  const item = data.items.find((item) => item.id === "(O)348");
  const gold = item.variants.find(
    (variant) =>
      variant.qualityId === "2" && variant.preservedItemId === "(O)454",
  );
  await frame.locator("#cooking-search").fill(gold.name || item.name);
  await paint(frame);
  const origin = frame.locator(
    "#cooking-catalogue-table tr" +
      attr("data-item-id", item.id) +
      attr("data-variant-id", gold.id) +
      " .cooking-item-button",
  );
  await press(origin, i);
  await waitItem(page, item.id);
  let result = await query(page, {
    id: item.id,
    variantId: gold.id,
  });
  await renderedItem(page, result);
  const alternative = result.flavors.find(
    (flavor) =>
      flavor.preserve &&
      flavor.preserve !== "(O)454" &&
      flavor.variantIds.some(
        (id) =>
          result.variants.find((variant) => variant.id === id).quality === 2,
      ),
  );
  assert(alternative);
  const exact = result.variants.find(
    (variant) =>
      alternative.variantIds.includes(variant.id) && variant.quality === 2,
  );
  await itemDialog(page)
    .locator("[data-item-flavor]")
    .selectOption(alternative.id);
  await page.waitForFunction(
    (id) =>
      document.getElementById("item-detail-dialog").dataset.variantId === id,
    exact.id,
  );
  result = await query(page, {
    id: item.id,
    variantId: exact.id,
  });
  await renderedItem(page, result);
  cookingFamily(result, item, alternative.preserve);
  const link = itemDialog(page)
    .locator(
      '[data-item-link-kind="item"]' +
        attr("data-item-link-id", alternative.preserve),
    )
    .first();
  await link.scrollIntoViewIfNeeded();
  const scroll = await itemDialog(page).evaluate(
    (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
  );
  await press(link, i);
  await waitItem(page, alternative.preserve);
  await press(itemDialog(page).locator("[data-item-detail-back]"), i);
  await waitItem(page, item.id);
  assert.equal(
    await itemDialog(page).getAttribute("data-variant-id"),
    exact.id,
  );
  assert.equal(
    await itemDialog(page).getAttribute("data-flavor-id"),
    alternative.id,
  );
  assert.equal(
    await itemDialog(page).evaluate(
      (dialog) => GuideDialogChrome.scroller(dialog).scrollTop,
    ),
    scroll,
  );
  await closeItem(page, i);
  await focused(frame, origin);
  await frame.locator("#cooking-search").fill("");
  const spec = processingSpecs.find((spec) => spec.domain === "fish");
  const setup = await processingSetup(page, i, spec, {
    view: "compare",
    all: true,
  });
  frame = setup.frame;
  await setup.host.locator("[data-atlas-search]").fill("");
  await paint(frame);
  const rows = await matrixNativeRows(frame, spec);
  const ponds = JSON.parse(
    fs.readFileSync(
      path.join(build, i.profile, "work/fish-ponds.json"),
      "utf8",
    ),
  );
  const samples = ["698", "160"].map((id) =>
    rows.find(
      (row) =>
        row.reference.id === "(O)812" &&
        row.reference.preserve === "(O)" + id &&
        row.reference.quality === 0,
    ),
  );
  assert(samples.every(Boolean));
  const table = frame.locator("#fish-processing-atlas-matrix");
  const evidence = [];
  const checkRoe = (result) => {
    const selected = assertFlavorGroups(result);
    const fish = ponds.fish.find(
      (fish) => "(O)" + fish.id === selected.preserve,
    );
    const sources = result.acquisitions.filter((row) => row.kind === "pond");
    const price = result.sections.find(
      (section) => section.id === "cooking:cooking-consumption",
    );
    const minimum = Math.min(
      ...fish.rewards
        .filter((reward) => reward.id === "812" && reward.reachable)
        .map((reward) => reward.population),
    );
    assert.deepEqual(
      sources.map((row) => [row.label, Cell.cellText(row.quantity)]),
      [[fish.name + "鱼塘", "鱼群至少 " + minimum + " 条"]],
    );
    assert(
      price?.rows?.values.some((row) => row.at(-1) === fish.roePrice),
      "Authoritative current-flavor roe price remains",
    );
    assert(
      !result.sections.some(
        (section) => section.id === "fish:pond-product-price",
      ),
      "Covered fish-pond price chapter is deduplicated",
    );
    assert(sources.every((row) => row.reference.id === selected.preserve));
    return {
      preserve: selected.preserve,
      price: fish.roePrice,
      minimumPopulation: minimum,
    };
  };
  for (const [index, sample] of samples.entries()) {
    await processingPage(
      frame,
      table,
      Math.floor(rows.findIndex((row) => row.id === sample.id) / 40) + 1,
      i,
    );
    const button = table.locator(
      "tr" + attr("data-record-id", sample.id) + ' [data-atlas-input-id="812"]',
    );
    const before = await frame.evaluate(() =>
      structuredClone(GuidePage.current().preferences),
    );
    const url = page.url();
    assert.deepEqual(
      await nameItemReference(button, "data-atlas-input-id"),
      sample.reference,
    );
    await press(button, i);
    await waitItem(page, "(O)812");
    const initial = await query(page, sample.reference);
    const native = checkRoe(initial);
    await renderedItem(page, initial);
    if (index === 0) {
      await refinementShot(page, i, "roe-flavor-only");
    }
    const target = initial.flavors.find(
      (flavor) => flavor.preserve === samples[1 - index].reference.preserve,
    );
    await itemDialog(page)
      .locator("[data-item-flavor]")
      .selectOption(target.id);
    await page.waitForFunction(
      (id) =>
        document.getElementById("item-detail-dialog").dataset.flavorId === id,
      target.id,
    );
    const current = await query(page, {
      id: "(O)812",
      variantId: initial.variants.find(
        (variant) =>
          target.variantIds.includes(variant.id) && variant.quality === 0,
      ).id,
    });
    checkRoe(current);
    await renderedItem(page, current);
    await closeItem(page, i);
    await focused(frame, button);
    assert.deepEqual(
      await frame.evaluate(() => GuidePage.current().preferences),
      before,
    );
    assert.equal(page.url(), url);
    evidence.push({
      recordId: sample.id,
      reference: sample.reference,
      ...native,
      selectedOtherFlavor: target.preserve,
    });
  }
  const unsupported = {
    id: "(O)812",
    quality: 4,
    preserve: "(O)698",
  };
  const missing = await query(page, unsupported);
  assert.equal(missing.selectedVariantId, null);
  assert.equal(missing.selectedFlavorId, null);
  await openClient(page, frame, unsupported);
  await renderedItem(page, missing);
  assert.equal(
    await itemDialog(page).locator("[data-item-flavor]").inputValue(),
    "",
  );
  const sturgeon = missing.flavors.find(
    (flavor) => flavor.preserve === "(O)698",
  );
  await itemDialog(page)
    .locator("[data-item-flavor]")
    .selectOption(sturgeon.id);
  await page.waitForFunction(
    (id) =>
      document.getElementById("item-detail-dialog").dataset.flavorId === id,
    sturgeon.id,
  );
  const restored = await query(page, {
    id: "(O)812",
    variantId: missing.variants.find(
      (variant) =>
        sturgeon.variantIds.includes(variant.id) && variant.quality === 0,
    ).id,
  });
  checkRoe(restored);
  await renderedItem(page, restored);
  await closeItem(page, i);
  return {
    wineOriginalVariant: gold.id,
    wineChangedExactVariant: exact.id,
    wineChangedFlavor: alternative.preserve,
    historyExactVariantAndScrollPreserved: true,
    roe: evidence,
    unmatchedReference: unsupported,
    noImplicitFlavorFallback: true,
    manualFallbackToLegalNormalQuality: true,
  };
}
function assertOneDecimal(text, label) {
  const matches = [
    ...text.matchAll(
      /(?<![A-Za-z0-9_.])[-+]?\d+(?:,\d{3})*\.(\d+)(?![A-Za-z0-9_.])/g,
    ),
  ];
  assert(
    matches.every((match) => match[1].length <= 1),
    label +
      " exposes more than one decimal: " +
      matches
        .filter((match) => match[1].length > 1)
        .map((match) => match[0])
        .join(", "),
  );
  return matches.length;
}
async function oneDecimalDisplay(page, i) {
  const frame = await route(page, "#/crops/planting/all");
  const reference = {
    id: "(O)400",
    quality: 0,
    preserve: null,
  };
  const result = await query(page, reference);
  const rawAmount = truth[i.profile][
    "crop-page-model"
  ].methods.professions.none.selectionPlans["745"].find(
    (output) => output.item === "400",
  ).amount;
  assert(
    rawAmount !== Number(rawAmount.toFixed(1)),
    "The real expected yield is a non-terminating value",
  );
  assert(
    result.sections.some((section) =>
      section.rows?.values.some((row) =>
        row.some((value) => value === rawAmount),
      ),
    ),
    "The item model retains native unrounded expected yield",
  );
  const before = JSON.stringify(result);
  await openClient(page, frame, reference);
  await renderedItem(page, result);
  const itemStrings = await itemDialog(page)
    .locator("section")
    .allTextContents();
  for (const text of itemStrings) {
    assertOneDecimal(text, "Crop item");
  }
  await closeItem(page, i);
  assert.equal(
    JSON.stringify(await query(page, reference)),
    before,
    "Rendering never truncates raw provider facts",
  );
  let elderberry = null;
  if (i.profile === "modded") {
    const id = "DN.SnS_ancientelderberry";
    const entry = truth[i.profile][
      "crop-page-model"
    ].methods.professions.none.selectionPlans[
      "DN.SnS_ancientelderberry.seed"
    ].find((output) => output.item === id);
    const reference = {
      id: "(O)" + id,
      quality: 0,
      preserve: null,
    };
    const facts = await query(page, reference);
    const section = facts.sections.find((section) =>
      section.rows?.values.some((row) =>
        row.some((value) => value === entry.amount),
      ),
    );
    assert(
      section,
      "The actual Elderberry expected yield remains typed and unrounded",
    );
    const row = section.rows.values.findIndex((row) =>
      row.some((value) => value === entry.amount),
    );
    const column = section.rows.values[row].findIndex(
      (value) => value === entry.amount,
    );
    const before = JSON.stringify(facts);
    await openClient(page, frame, reference);
    await renderedItem(page, facts);
    const shown = await itemDialog(page)
      .locator(attr("data-item-section", section.id) + " tbody tr")
      .nth(row)
      .locator("td")
      .nth(column)
      .textContent();
    assert.equal(shown, "2");
    await closeItem(page, i);
    assert.equal(JSON.stringify(await query(page, reference)), before);
    elderberry = {
      reference,
      rawAmount: entry.amount,
      displayedAmount: shown,
    };
  }
  const details = [];
  for (const ref of [
    {
      id: "(O)194",
    },
    {
      kind: "combat-monster",
      id: "Green Slime",
    },
    {
      id: "(O)395",
    },
  ]) {
    const current = await query(page, ref);
    await openClient(page, frame, ref);
    for (const text of await itemDialog(page)
      .locator("section")
      .allTextContents()) {
      assertOneDecimal(text, "Item/related data");
    }
    await renderedItem(page, current);
    await closeItem(page, i);
    details.push({
      reference: ref,
      sections: current.sections.length,
    });
  }
  const tables = [];
  for (const [hash, selector, explicitNumeric = []] of [
    [
      "#/crops/planting/all",
      'table[data-planting-table-role="seasonal"]:visible',
    ],
    ["#/processing/crops/all", "#priority-all-routes"],
    [
      "#/fish/prices",
      "#raw-fish-table",
      ["price-normal", "price-silver", "price-gold", "price-iridium"],
    ],
    ["#/animals/farming", "#animal-table"],
    ["#/cooking/catalogue", "#cooking-catalogue-table"],
    ["#/combat/equipment/melee", "#combat-equipment-melee-table"],
  ]) {
    const current = await route(page, hash);
    if (hash === "#/processing/crops/all") {
      await press(
        current.locator('#priority-all button[data-processing-view="routes"]'),
        i,
      );
      await paint(current);
    }
    const table = current.locator(selector).first();
    await table.waitFor({
      state: "visible",
    });
    const cells = await table.evaluate((table, explicit) => {
      const numeric = new Set([
        ...explicit,
        ...[...table.querySelectorAll("thead th")]
          .filter(
            (cell) =>
              cell.dataset.sortKind === "number" ||
              cell.dataset.columnKind === "number",
          )
          .map((cell) => cell.dataset.columnId),
      ]);
      return [...table.querySelectorAll("tbody td")]
        .filter(
          (cell) =>
            numeric.has(cell.dataset.columnId) &&
            cell.getClientRects().length &&
            !cell.closest("[hidden]"),
        )
        .map((cell) => ({
          columnId: cell.dataset.columnId,
          text: cell.textContent,
          raw: cell.dataset.sortValue ?? null,
        }));
    }, explicitNumeric);
    assert(
      cells.length,
      "The real domain table has visible numeric data: " +
        hash +
        " " +
        JSON.stringify(
          await table.locator("thead th").evaluateAll((nodes) =>
            nodes.map((node) => ({
              column: node.dataset.columnId,
              sort: node.dataset.sortKind,
              kind: node.dataset.columnKind,
              hidden: node.hidden,
            })),
          ),
        ),
    );
    let decimalCells = 0;
    for (const cell of cells) {
      decimalCells += assertOneDecimal(cell.text, hash + "/" + cell.columnId);
    }
    tables.push({
      hash,
      numericCells: cells.length,
      decimalTokens: decimalCells,
      rawHighPrecisionCells: cells.filter(
        (cell) => cell.raw !== null && /\d\.\d{2,}/.test(cell.raw),
      ).length,
    });
  }
  const shadow = truth[i.profile].cooking.acquisition.find(
    (source) =>
      source.shopId === "ShadowShop" &&
      source.condition?.query?.includes("krobus_bread"),
  );
  assert(
    shadow.condition.query.includes("0.0196078431"),
    "The native random threshold keeps its original precision",
  );
  return {
    unroundedYield: rawAmount,
    displayedYield: displayedValue(rawAmount),
    elderberry,
    rawProviderFactsPreserved: true,
    details,
    tables,
    nativeRandomThresholdUnchanged: true,
  };
}
function playerText(result) {
  return Cell.resultText(result);
}
async function readableRepairs(page, i) {
  const frame = await route(page, "#/cooking/catalogue");
  const samples = [];
  for (const id of [
    "(O)186",
    "(O)771",
    "(TR)MagicHairDye",
    "(O)888",
    "(S)1191",
  ]) {
    const result = await query(page, {
      id,
    });
    assert.equal(result.status, "ready", id);
    assert(
      !/PLAYER_[A-Z_]+|MINE_LOWEST_LEVEL_REACHED|\bitem_[a-z_]+|arrow_item|GetAmmoDamage|Rafseazz\.RSVCC|CustomCompanions/.test(
        playerText(result),
      ),
      "No implementation tokens " + id,
    );
    await openClient(page, frame, {
      id,
    });
    await renderedItem(page, result);
    if (id === "(O)186") {
      const food = result.sections.find(
        (section) => section.id === "cooking:cooking-consumption",
      );
      assert(
        food && food.rows.values.length === 4,
        "All milk qualities have consumption and price",
      );
      assert.equal(
        result.acquisitions.filter((row) => row.kind === "animal").length,
        2,
      );
      assert(
        !result.sections.some(
          (section) => section.id === "animals:animal-product-sources",
        ),
      );
      for (const quality of [0, 1, 2, 4]) {
        assert(
          (
            await query(page, {
              id,
              quality,
              preserve: null,
            })
          ).selectedVariantId,
          "Legal quality " + quality,
        );
      }
    }
    if (id === "(TR)MagicHairDye") {
      assert(
        result.acquisitions.some(
          (row) =>
            Cell.cellText(row.cost).includes("100") &&
            Cell.cellText(row.cost).includes("卡利科"),
        ),
      );
    }
    if (id === "(O)888") {
      assert(
        !result.acquisitions.some((row) =>
          /1000\s*g/.test(Cell.cellText(row.cost)),
        ),
      );
    }
    if (id === "(O)186") {
      await refinementShot(page, i, "milk-unified");
    }
    if (id === "(TR)MagicHairDye") {
      await refinementShot(page, i, "barter-cost");
    }
    if (id === "(O)771") {
      await refinementShot(page, i, "pond-unified");
    }
    if (id === "(S)1191") {
      await itemDialog(page)
        .locator('[data-item-section="combat:combat-equipment-attributes"]')
        .count();
      await refinementShot(page, i, "tailoring-readable");
    }
    samples.push({
      id,
      acquisitions: result.acquisitions.length,
    });
    await closeItem(page, i);
  }
  if (i.profile === "modded") {
    for (const id of [
      "Cornucopia_Olive",
      "Cornucopia_Peppercorn",
      "Cornucopia_BayLeaves",
    ]) {
      const result = await query(page, {
        id: "(O)" + id,
      });
      assert(playerText(result).includes("每日"));
      assert(!/1、2、3、4、5/.test(playerText(result)));
    }
    const fiber = await query(page, {
      id: "(O)771",
    });
    assert(
      fiber.acquisitions.some(
        (row) =>
          row.kind === "pond" &&
          row.reference?.id ===
            "(O)FlashShifter.StardewValleyExpandedCP_Fiber_Goby" &&
          Cell.cellText(row.quantity).includes("8"),
      ),
    );
    for (const id of [
      "(W)DN.SnS_Bow",
      "(O)Rafseazz.RSVCP_The_Fairy_Doe_Fox_s_Ring",
      "(T)DN.SnS_StygiumAxe",
    ]) {
      const result = await query(page, {
        id,
      });
      assert.equal(result.status, "ready");
      assert(
        !/arrow_item|GetAmmoDamage|Rafseazz\.RSVCC|CustomCompanions|PLAYER_[A-Z_]+|HasMod/.test(
          playerText(result),
        ),
      );
      if (id.includes("Fairy_Doe")) {
        assert(
          result.acquisitions.some(
            (row) =>
              Cell.cellText(row.cost).includes("250") &&
              Cell.cellText(row.cost).includes("灵魂精华"),
          ),
        );
      }
    }
  }
  return {
    samples,
    allMilkQualities: true,
    unifiedSources: true,
    dates: true,
    noRawCodes: true,
  };
}
async function fishNameRepairs(page, i) {
  const frame = await route(page, "#/fish/smoking");
  await frame.locator("#smoke-search").fill("鲟鱼");
  const button = frame.locator(
    '#smoking tbody tr[data-quality="2"] button[data-smoking-fish-open="698"]',
  );
  await button.waitFor({
    state: "visible",
  });
  const rowId = await button.evaluate(
    (node) => node.closest("tr").dataset.recordId,
  );
  await press(button, i);
  await waitItem(page, "(O)698");
  const selected = await itemDialog(page).getAttribute("data-variant-id");
  const detail = await query(page, {
    id: "(O)698",
    quality: 2,
  });
  assert.equal(selected, detail.selectedVariantId);
  assert.equal(
    detail.variants.find((variant) => variant.id === selected)?.quality,
    2,
  );
  await closeItem(page, i);
  await focused(frame, button);
  const sites = await route(page, "#/fish/sites");
  await press(
    sites.locator("#fishing-sites-table button[data-site-detail]").first(),
    i,
  );
  await sites.locator("#site-dialog[open]").waitFor({
    state: "visible",
  });
  const fish = sites
    .locator("#site-detail-body button[data-site-fish-open]")
    .first();
  const id = await fish.getAttribute("data-site-fish-open");
  await press(fish, i);
  await waitItem(page, "(O)" + id);
  await closeItem(page, i);
  await sites.locator("#site-dialog[open]").waitFor({
    state: "visible",
  });
  await press(sites.locator('#site-dialog [aria-label="关闭地点详情"]'), i);
  return {
    smokingQuality: 2,
    rowId,
    focusPreserved: true,
    siteFish: id,
    siteReturn: true,
  };
}
async function catalogueSweep(page, i) {
  await route(page, "#/cooking/catalogue");
  const data = truth[i.profile];
  const ids = [
    ...new Set([
      ...data.combat.equipment.map((row) => row.itemId),
      ...data.cooking.ingredientItems.map((row) => row.id),
    ]),
  ];
  const evidence = await page.evaluate(async (ids) => {
    const forbidden =
      /PLAYER_[A-Z_]+|MINE_LOWEST_LEVEL_REACHED|\bitem_[a-z_]+|arrow_item|bullet_item|GetAmmoDamage|Rafseazz\.RSVCC|CustomCompanions|\bHasMod\b|DN\.SnS|\b[A-Z]+_[A-Z_]+\b/;
    const errors = [];
    const unknown = [];
    const duplicates = [];
    let checked = 0;
    let animal = 0;
    let pond = 0;
    const cell = (value) =>
      value && typeof value === "object"
        ? value.tokens
            .map((token) => (typeof token === "string" ? token : token.label))
            .join("")
        : value === null
          ? "待补充"
          : String(value);
    const text = (result) =>
      [
        result.item.name,
        result.item.description,
        ...result.sections.flatMap((section) => [
          section.title,
          ...(section.paragraphs || []).map(cell),
          ...(section.facts || []).map((row) => cell(row.value)),
          ...(section.rows?.values || []).flat().map(cell),
          ...(section.links || []).map((row) => row.label),
        ]),
        ...(result.acquisitions || []).flatMap((row) => [
          row.label,
          cell(row.cost),
          cell(row.quantity),
          cell(row.condition),
        ]),
      ].join(" ");
    for (let offset = 0; offset < ids.length; offset += 8) {
      for (const result of await Promise.all(
        ids.slice(offset, offset + 8).map((id) =>
          GuideItemDetailService.query({
            id,
          }),
        ),
      )) {
        checked++;
        if (result.status !== "ready") {
          unknown.push(result.reference?.id || ids[offset]);
          continue;
        }
        const match = text(result).match(forbidden);
        if (match) {
          errors.push({
            id: result.item.id,
            token: match[0],
            text: text(result).slice(
              Math.max(0, match.index - 80),
              match.index + 160,
            ),
          });
        }
        const keys = result.acquisitions.map((row) =>
          JSON.stringify([row.kind, row.id]),
        );
        if (keys.length !== new Set(keys).size) {
          duplicates.push(result.item.id);
        }
        animal += result.acquisitions.filter(
          (row) => row.kind === "animal",
        ).length;
        pond += result.acquisitions.filter((row) => row.kind === "pond").length;
      }
    }
    return {
      checked,
      errors,
      unknown,
      duplicates,
      animal,
      pond,
    };
  }, ids);
  assert.deepEqual(
    evidence.errors,
    [],
    "All current equipment and ingredients use readable player text",
  );
  assert.deepEqual(evidence.duplicates, []);
  assert.deepEqual(
    evidence.unknown,
    [],
    "Every current native entry is queryable",
  );
  return evidence;
}
async function factoryNativeMetadata(page, i) {
  const frame = await route(page, "#/cooking/catalogue");
  const facts = truth[i.profile].cooking;
  const checked = [];
  for (const id of ["(O)DriedFruit", "(O)DriedMushrooms", "(O)SmokedFish"]) {
    const item = facts.detailItems.find((item) => item.id === id);
    assert(item);
    const generic = await query(page, {
      id,
    });
    assert.equal(generic.status, "ready");
    const initial = item.variants.find(
      (variant) => variant.id === generic.selectedVariantId,
    );
    assert(initial, "Implicit factory open selects a legal native flavor");
    assert.equal(generic.item.name, initial.name);
    assert(
      !/\b(?:Dried|Smoked)\b|\{[0-9]+\}/.test(
        generic.item.name + " " + generic.item.description,
      ),
      "Initial native factory flavor metadata is readable",
    );
    const variant = item.variants.find(
      (variant) => variant.qualityId === "0" && variant.preservedItemId,
    );
    assert(variant);
    const reference = {
      id,
      variantId: variant.id,
    };
    const result = await query(page, reference);
    assert.equal(
      result.item.name,
      variant.name,
      "A selected native flavor owns its displayed item name",
    );
    if (variant.description !== undefined) {
      assert.equal(result.item.description, variant.description);
    }
    assert(
      !/\b(?:Dried|Smoked)\b|\{[0-9]+\}/.test(
        result.item.name + " " + result.item.description,
      ),
    );
    if (id === "(O)SmokedFish") {
      await openClient(page, frame, reference);
      await renderedItem(page, result);
      assert.equal(
        await itemDialog(page).locator("h2").textContent(),
        variant.name + " · 物品详情",
      );
      await refinementShot(page, i, "native-factory-metadata");
      await closeItem(page, i);
    }
    checked.push({
      id,
      reference,
      genericName: generic.item.name,
      instanceName: result.item.name,
      descriptionInstantiated: variant.description !== undefined,
    });
  }
  return {
    checked,
  };
}
const repairCases = require("../helpers/player-query-repair-cases.cjs")({
  assert,
  fs,
  path,
  build,
  truth,
  route,
  query,
  openClient,
  waitItem,
  itemDialog,
  closeItem,
  renderedItem,
  press,
  focused,
  paint,
  frameCorner,
  refinementShot,
  attr,
});
repairCases.unshift(
  ...require("../helpers/detail-completeness-cases.cjs")({
    assert,
    truth,
    route,
    query,
    openClient,
    itemDialog,
    closeItem,
    press,
    paint,
    attr,
    refinementShot,
  }),
);
repairCases.unshift(
  ...require("../helpers/comprehensive-catalogue-cases.cjs")({
    assert,
    fs,
    path,
    build,
    candidate,
    truth,
    route,
    query,
    waitItem,
    itemDialog,
    closeItem,
    renderedItem,
    press,
    focused,
    paint,
    attr,
    refinementShot,
  }),
);
repairCases.unshift(
  ...require("../helpers/self-seed-planting-cases.cjs")({
    assert,
    fs,
    path,
    truth,
    route,
    query,
    waitItem,
    itemDialog,
    closeItem,
    renderedItem,
    press,
    focused,
    paint,
    attr,
    refinementShot,
  }),
);
repairCases.unshift(
  ...require("../helpers/catalogue-preparation-cases.cjs")({
    assert,
    fs,
    path,
    build,
    truth,
    route,
    query,
    openClient,
    waitItem,
    itemDialog,
    closeItem,
    renderedItem,
    press,
    focused,
    paint,
    attr,
    refinementShot,
    recordError: (error) => report.errors.push(error),
  }),
);
repairCases.unshift(
  ...require("../helpers/entity-contract-repair-cases.cjs")({
    assert,
    fs,
    path,
    build,
    truth,
    route,
    query,
    openClient,
    waitItem,
    itemDialog,
    closeItem,
    renderedItem,
    press,
    focused,
    paint,
    attr,
    processingSetup,
    processingPage,
    processingSpecs,
    refinementShot,
  }),
);
repairCases.unshift(
  ...require("../helpers/entity-readiness-cases.cjs")({
    assert,
    fs,
    path,
    build,
    truth,
    route,
    query,
    openClient,
    waitItem,
    itemDialog,
    closeItem,
    renderedItem,
    press,
    focused,
    paint,
    attr,
    refinementShot,
    recordError: (error) => report.errors.push(error),
  }),
);
repairCases.unshift(
  ...require("../helpers/catalogue-prerequisite-cases.cjs")({
    assert,
    fs,
    path,
    build,
    truth,
    route,
    query,
    openClient,
    waitItem,
    itemDialog,
    closeItem,
    renderedItem,
    press,
    focused,
    paint,
    attr,
    refinementShot,
    recordError: (error) => report.errors.push(error),
  }),
);
repairCases.unshift(
  ...require("../helpers/detail-links-repair-cases.cjs")({
    assert,
    fs,
    path,
    build,
    truth,
    route,
    query,
    openClient,
    waitItem,
    itemDialog,
    closeItem,
    renderedItem,
    press,
    focused,
    paint,
    attr,
    refinementShot,
    recordError: (error) => report.errors.push(error),
  }),
);
repairCases.unshift(
  ...require("../helpers/entity-coverage-repair-cases.cjs")({
    assert,
    fs,
    path,
    build,
    truth,
    route,
    query,
    openClient,
    waitItem,
    itemDialog,
    closeItem,
    renderedItem,
    press,
    focused,
    paint,
    attr,
    refinementShot,
  }),
);
const dialogCases = require("../helpers/dialog-frame-browser.cjs")({
  assert,
  route,
  openClient,
  itemDialog,
  closeItem,
  press,
  focused,
  paint,
  frameCorner,
  refinementShot,
});
const cases = [
  ...repairCases,
  ...dialogCases,
  ["factory-native-metadata", factoryNativeMetadata],
  ["player-catalogue-sweep", catalogueSweep],
  ["player-readable-repairs", readableRepairs],
  ["fish-name-repairs", fishNameRepairs],
  ["canonical-item-facts", itemFacts],
  ["cross-module-origins", clientOrigins],
  ["real-name-actions", realNames],
  ["acquisition-bounds", acquisitionBounds],
  ["table-independence", tableIsolation],
  ["plant-independence", plantIsolation],
  ["animal-independence", animalIsolation],
  ["domain-detail-catalogues", catalogues],
  ["fish-completeness", fishComplete],
  ["combat-completeness", combatRelations],
  ["conditions-lifecycle", lifecycle],
  ["detail-history", detailHistory],
  ["partial-content", partialContent],
  ["provider-recovery", providerRecovery],
  ["cross-kind-history", crossKindHistory],
  ["standalone-provider", standalone],
  ["standalone-crops", standaloneCrops],
  ["detail-without-cooking-uses", detailWithoutCookingUses],
  ["equipment-and-processing-cleanup", equipmentAndProcessingCleanup],
  ["processing-product-quality", processingProductQuality],
  ["processing-comparison-presentation", processingComparisonPresentation],
  ["canonical-raw-entries", canonicalRawEntries],
  ["processing-route-columns", processingRouteColumns],
  ["compact-item-acquisition", compactItemAcquisition],
  ["same-flavor-qualities", sameFlavorQualities],
  ["flavor-isolation-history", flavorIsolationHistory],
  ["one-decimal-display", oneDecimalDisplay],
  ["visual-capture", visuals],
];
if (selection.cases) {
  assert(
    selection.cases.length &&
      selection.cases.every((id) => cases.some(([name]) => name === id)),
  );
}
async function main() {
  assert.equal(process.platform, "win32");
  binding();
  const handbookPaths = reportHandbookPaths(build, candidate);
  const server = http.createServer((req, res) => {
    const pathname = req.url?.split("?")[0];
    const target = reportRequestPath(build, pathname);
    if (handbookPaths.has(pathname)) {
      res.setHeader("Content-Type", "text/html;charset=utf-8");
      res.end(bytes);
    } else if (target && fs.existsSync(target)) {
      res.setHeader("Content-Type", "text/html;charset=utf-8");
      res.end(fs.readFileSync(target));
    } else {
      res.statusCode = req.url === "/favicon.ico" ? 204 : 404;
      res.end();
    }
  });
  await listenHttp(server);
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: path.resolve(args.chrome),
      headless: true,
      env: {
        ...process.env,
        TEMP: temporary,
        TMP: temporary,
      },
    });
    report.environment.chrome = browser.version();
    for (const protocol of selection.protocols) {
      for (const profile of selection.profiles) {
        for (const presentation of selection.presentations) {
          const identity = {
            protocol,
            profile,
            presentation,
          };
          const context = await browser.newContext({
            viewport: report.environment.viewports[presentation],
            locale: "zh-CN",
            timezoneId: "Asia/Shanghai",
          });
          await context.addInitScript(
            (packs) => {
              if (window === top) {
                localStorage.setItem(
                  "stardew-guide-environment-v3",
                  JSON.stringify({
                    contentPacks: packs,
                  }),
                );
              }
            },
            profile === "vanilla" ? [] : packs,
          );
          const page = await context.newPage();
          page.setDefaultTimeout(30000);
          page.on("pageerror", (error) =>
            report.errors.push({
              ...identity,
              type: "page",
              message: error.message,
            }),
          );
          page.on("console", (message) => {
            if (message.type() === "error") {
              report.errors.push({
                ...identity,
                type: "console",
                message: message.text(),
              });
            }
          });
          page.on("requestfailed", (request) =>
            report.errors.push({
              ...identity,
              type: "request",
              message: request.failure()?.errorText,
            }),
          );
          try {
            await page.goto(
              (protocol === "file"
                ? pathToFileURL(candidate).href
                : "http://127.0.0.1:" + server.address().port + "/index.html") +
                "#/cooking/catalogue",
              {
                waitUntil: "domcontentloaded",
                timeout: 120000,
              },
            );
            await route(page, "#/cooking/catalogue");
            for (const [id, action] of cases) {
              if (
                (!selection.cases || selection.cases.includes(id)) &&
                !report.checks.some(
                  (row) =>
                    row.protocol === protocol &&
                    row.profile === profile &&
                    row.presentation === presentation &&
                    row.id === id &&
                    row.status === "passed",
                )
              ) {
                try {
                  report.checks.push({
                    ...identity,
                    id,
                    status: "passed",
                    evidence: await action(page, identity),
                  });
                } catch (error) {
                  report.checks.push({
                    ...identity,
                    id,
                    status: "failed",
                    error: error.stack,
                  });
                  for (const frame of page.frames()) {
                    try {
                      await frame.evaluate(() => {
                        for (const dialog of document.querySelectorAll(
                          "dialog[open]",
                        )) {
                          dialog.close();
                        }
                      });
                    } catch {}
                  }
                }
                save();
                console.log(
                  JSON.stringify({
                    ...identity,
                    id,
                    status: report.checks.at(-1).status,
                    error: report.checks.at(-1).error?.split("\n")[0],
                  }),
                );
              }
            }
          } finally {
            await context.close();
          }
        }
      }
    }
  } finally {
    if (browser) {
      await browser.close();
    }
    await new Promise((resolve) => server.close(resolve));
  }
  report.finishedAt = new Date().toISOString();
  const selected = report.checks.filter(
    (row) =>
      selection.protocols.includes(row.protocol) &&
      selection.profiles.includes(row.profile) &&
      selection.presentations.includes(row.presentation) &&
      (!selection.cases || selection.cases.includes(row.id)),
  );
  report.counts = {
    expected:
      selection.protocols.length *
      selection.profiles.length *
      selection.presentations.length *
      (selection.cases?.length || cases.length),
    passed: selected.filter((row) => row.status === "passed").length,
    failed: selected.filter((row) => row.status === "failed").length,
    errors: report.errors.length,
  };
  report.passed =
    report.counts.expected === report.counts.passed &&
    !report.counts.failed &&
    !report.counts.errors;
  save();
  console.log(
    JSON.stringify({
      passed: report.passed,
      counts: report.counts,
      output,
    }),
  );
  if (!report.passed) {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.errors.push({
    type: "fatal",
    message: error.stack,
  });
  report.passed = false;
  save();
  console.error(error);
  process.exitCode = 1;
});
