/* 从显式声明的渲染附属资源和数据槽加载 PC 纯应用模块。 */
"use strict";
const path = require("node:path");
const vm = require("node:vm");
const zlib = require("node:zlib");
const assert = require("node:assert/strict");

function modules(bundle, extra = {}) {
  const resources = new Map();
  const cache = new Map();
  const usedResources = new Set();
  const compiledModules = new Map([
    [
      "web/core/domains/items/sale-price.mjs",
      {
        resource: ".build/pc/browser-runtime/item-sale-price.js",
        global: "GuideItemSalePrice",
      },
    ],
    [
      "web/core/domains/fish/smoking.mjs",
      {
        resource: ".build/pc/browser-runtime/fish-smoking.js",
        global: "FishSmokingModel",
      },
    ],
    [
      "web/core/domains/fish/pond.mjs",
      {
        resource: ".build/pc/browser-runtime/fish-pond.js",
        global: "FishPondModel",
      },
    ],
    [
      "web/core/domains/fish/sites.mjs",
      {
        resource: ".build/pc/browser-runtime/fish-sites.js",
        global: "FishingSiteModel",
      },
    ],
    [
      "web/core/domains/crops/planting-model.mjs",
      {
        resource: ".build/pc/browser-runtime/planting-model.js",
        global: "CropPlantingModel",
      },
    ],
    [
      "web/core/domains/processing/route-costs.mjs",
      {
        resource: ".build/pc/browser-runtime/processing-route-costs.js",
        global: "ProcessingRouteCosts",
      },
    ],
    [
      "web/core/domains/crops/processing-costs.mjs",
      {
        resource: ".build/pc/browser-runtime/processing-costs.js",
        global: "CropProcessingCosts",
      },
    ],
    [
      "web/core/domains/crops/season-calendar.mjs",
      {
        resource: ".build/pc/browser-runtime/season-calendar.js",
        global: "CropSeasonCalendar",
      },
    ],
    [
      "web/core/domains/fish/prices.ts",
      {
        resource: ".build/pc/browser-runtime/fish-prices.js",
        global: "GuideFishPrices",
      },
    ],
    [
      "web/core/domains/professions/catalogue.ts",
      {
        resource: ".build/pc/browser-runtime/professions.js",
        global: "GuideProfessions",
      },
    ],
  ]);
  for (const assembly of Object.values(bundle.assemblies)) {
    for (const fragment of Object.values(assembly.definition.fragments)) {
      if (
        fragment.kind !== "script" ||
        !fragment.identity.startsWith("resource:")
      ) {
        continue;
      }
      const id = fragment.identity.slice("resource:".length);
      if (resources.has(id)) {
        assert.equal(
          resources.get(id),
          fragment.text,
          "Conflicting explicit resource " + id,
        );
      }
      resources.set(id, fragment.text);
    }
  }
  for (const [id, text] of Object.entries(extra)) {
    if (resources.has(id)) {
      assert.equal(
        resources.get(id),
        text,
        "Conflicting explicit resource " + id,
      );
    }
    resources.set(id, text);
  }
  const context = vm.createContext({
    console,
    TextDecoder,
    TextEncoder,
    URL,
    Intl,
    structuredClone,
  });
  function load(id) {
    if (cache.has(id)) {
      return cache.get(id).exports;
    }
    if (compiledModules.has(id)) {
      const binding = compiledModules.get(id);
      assert(
        resources.has(binding.resource),
        "Missing declared current compiled resource " + binding.resource,
      );
      assert(
        !Object.hasOwn(context, binding.global),
        "Conflicting compiled global " + binding.global,
      );
      new vm.Script(resources.get(binding.resource), {
        filename: binding.resource,
      }).runInContext(context);
      const exports = context[binding.global];
      assert(
        exports && typeof exports === "object",
        "Missing explicit compiled module export " + binding.global,
      );
      cache.set(id, { exports });
      usedResources.add(binding.resource);
      return exports;
    }
    assert(resources.has(id), "Missing declared model resource " + id);
    usedResources.add(id);
    const module = { exports: {} };
    cache.set(id, module);
    const requireCurrent = (request) => {
      assert(
        request.startsWith("."),
        "Only declared relative product dependencies are permitted",
      );
      const target = path.posix.normalize(
        path.posix.join(path.posix.dirname(id), request),
      );
      assert(
        target.startsWith("web/pc/") ||
          (target.startsWith("web/core/") && resources.has(target)) ||
          compiledModules.has(target),
        "Dependency escapes the declared web resources",
      );
      return load(target);
    };
    const run = new vm.Script(
      "(function(require,module,exports){\n" + resources.get(id) + "\n})",
      { filename: id },
    ).runInContext(context);
    run(requireCurrent, module, module.exports);
    return module.exports;
  }
  return { load, identities: () => [...usedResources].sort() };
}

function createApplications(
  bundle,
  { contentPacks = null, resources = {} } = {},
) {
  const current = modules(bundle, resources);
  const load = (name) => current.load("web/pc/" + name);
  const Input = load("contracts/effective-input.js");
  const Descriptor = load("features/items/descriptor.js");
  const Conditions = load("contracts/global-conditions.js");
  const read = (page, id) => {
    const slot = bundle.assemblies[page].inputs["data:" + id];
    assert(
      slot && slot.kind === "data",
      "Required explicit JSON slot " + page + "/" + id,
    );
    const value = JSON.parse(slot.text);
    if (id === "cooking-data" || id === "combat-data") {
      assert.equal(
        value.format,
        id === "cooking-data"
          ? "stardew-cooking-data-gzip"
          : "stardew-combat-data-gzip",
      );
      const bytes = zlib.gunzipSync(Buffer.from(value.data, "base64"));
      assert.equal(bytes.length, value.bytes, "Declared JSON byte count");
      return JSON.parse(bytes.toString("utf8"));
    }
    return value;
  };
  const cooking = read("cooking", "cooking-data");
  const combat = read("combat", "combat-data");
  const animal = read("animals", "animal-data");
  const context = Input.create({ environment: cooking.profile, contentPacks });
  assert.equal(combat.profile, cooking.profile);
  assert.equal(animal.profile, cooking.profile);
  const cropInput = (page) => ({
    catalogue: read(
      page,
      page === "planting"
        ? "planting-catalogue-data"
        : "processing-catalogue-data",
    ),
    content: read(page, "crop-content-data"),
    methods: page === "planting" ? read(page, "planting-method-data") : null,
    unlocks: page === "planting" ? read(page, "planting-unlock-data") : null,
    views: page === "planting" ? read(page, "crop-view-data") : null,
    transition: page === "planting" ? read(page, "season-transition-data") : {},
    registry: page === "processing" ? read(page, "priority-record-data") : null,
    index: page === "processing" ? read(page, "priority-route-index") : null,
    acquisitions: read(page, "plant-acquisition-data"),
    deviceAcquisition:
      page === "processing" ? read(page, "device-acquisition-data") : null,
    equipment:
      page === "processing" ? read(page, "processing-equipment-data") : null,
  });
  const cropFacts = cropInput("planting");
  const processingFacts = cropInput("processing");
  const fishFacts = {
    fish: read("fish", "fish-data"),
    ponds: read("fish", "pond-data"),
    sites: read("fish", "fishing-sites-data"),
    sources: read("fish", "fish-source-data"),
    processing: read("fish", "fish-processing-data"),
  };
  const CropContent = load("features/crops/content-model.js");
  const applications = {
    cooking: load("features/cooking/application.js").create({
      input: load("features/cooking/content-model.js").resolve(
        cooking,
        context,
      ),
    }),
    combat: load("features/combat/application.js").create({
      input: load("features/combat/content-model.js").resolve(combat, context),
    }),
    crops: load("features/crops/application.js").create({
      input: CropContent.resolve(cropFacts, context),
    }),
    processing: load("features/processing/application.js").create({
      input: CropContent.resolve(processingFacts, context),
    }),
    animals: load("features/animals/application.js").create({
      input: load("features/animals/content-model.js").resolve(animal, context),
    }),
    fish: load("features/fish/application.js").create({
      input: load("features/fish/content-model.js").resolve(fishFacts, context),
    }),
    professions: load("features/professions/model.js").create({
      skills: Conditions.skills,
      effects: Conditions.professionEffects,
      sourceLabel: "原版",
    }),
  };
  return {
    current,
    Descriptor,
    Conditions,
    applications,
    cooking,
    combat,
    animal,
    cropFacts,
    processingFacts,
    fishFacts,
  };
}

module.exports = { modules, createApplications };
