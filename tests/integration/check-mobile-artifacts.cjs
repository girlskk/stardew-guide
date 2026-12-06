/* 读取实际目标，存在原生编译器时编译 WXSS。 */
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { parseArgs } = require("node:util");
const vm = require("node:vm");
const { gunzipSync } = require("node:zlib");
const {
  h5DataDirectory,
  readH5BuildId,
} = require("../helpers/mobile-h5-data.cjs");
const {
  currentWeappDirectory,
  h5TemporaryDirectory,
  readWeappBuildId,
  verifyWeappProject,
  weappTemporaryDirectory,
} = require("../../tools/mobile-output.mjs");
const datasets = require("../../web/mobile/datasets.json");
const {
  packArtisanDetail,
  unpackArtisanDetail,
} = require("../../web/core/domains/artisan/detail-data.ts");
const root = path.resolve(__dirname, "../..");
const base = path.join(root, ".build/mobile/inputs/current");
const {
  values: { "weapp-temp-build": weappBuild, "h5-temp-build": h5Build },
} = parseArgs({
  options: {
    "h5-temp-build": { type: "string" },
    "weapp-temp-build": { type: "string" },
  },
});
assert(
  h5Build === undefined || weappBuild === undefined,
  "Select one candidate",
);
const temporaryH5 =
  h5Build === undefined ? null : h5TemporaryDirectory(root, h5Build);
const temporaryWeapp =
  weappBuild === undefined ? null : weappTemporaryDirectory(root, weappBuild);
if (temporaryH5) {
  assert.equal(readH5BuildId(temporaryH5), h5Build);
}
if (temporaryWeapp) {
  assert.equal(verifyWeappProject(temporaryWeapp), weappBuild);
}
const data = JSON.parse(
  fs.readFileSync(path.join(base, "data/catalogue.json"), "utf8"),
);
const homeCounts = JSON.parse(
  fs.readFileSync(path.join(base, "data/catalogue-counts.json"), "utf8"),
);
assert.deepEqual(Object.keys(homeCounts).sort(), [
  "categoryIds",
  "contentPacks",
  "rows",
]);
assert.deepEqual(homeCounts.contentPacks, data.profiles.modded.contentPacks);
const fishCarrier = JSON.parse(
  fs.readFileSync(path.join(base, "data/catalogue.packed.json"), "utf8"),
);
const planning = Object.entries(
  require("../../web/mobile/planning-data.json"),
).map(([name, packageRoot]) => ({
  name,
  packageRoot,
  canonical: JSON.parse(
    fs.readFileSync(path.join(base, `data/${name}.json`), "utf8"),
  ),
  carrier: JSON.parse(
    fs.readFileSync(path.join(base, `data/${name}.packed.json`), "utf8"),
  ),
}));
const result = {
  targets: {},
  wechatRuntime: "not-checked: artifact inspection only",
};
function wechatPayloadContext() {
  return vm.createContext({
    require: () => ({
      createDeliveredLoader: () => () => {
        throw new Error("A package inspection must not start a runtime loader");
      },
    }),
    exports: {},
  });
}

function createWechatInspectionLoader(directory, registerPage) {
  const context = vm.createContext({
    Page: registerPage,
    getApp: () => undefined,
    getCurrentPages: () => [],
    wx: {},
    setTimeout,
    clearTimeout,
  });
  vm.runInContext(
    "globalThis.global = globalThis; delete globalThis.Intl;",
    context,
  );
  assert.equal(vm.runInContext("typeof Intl", context), "undefined");

  const modules = new Map();
  function load(file) {
    if (modules.has(file)) {
      return modules.get(file).exports;
    }
    const module = { exports: {} };
    modules.set(file, module);
    const initialize = vm.compileFunction(
      fs.readFileSync(file, "utf8"),
      ["require", "module", "exports"],
      { filename: path.relative(directory, file), parsingContext: context },
    );
    const requireLocal = (request) => {
      assert(request.startsWith("."), `Unexpected package import: ${request}`);
      return load(path.resolve(path.dirname(file), request));
    };
    initialize(requireLocal, module, module.exports);
    return module.exports;
  }
  return load;
}

function checkWechatPageRegistrationWithoutIntl(directory, pages) {
  let registrations = 0;
  const load = createWechatInspectionLoader(directory, (config) => {
    assert.equal(typeof config.onLoad, "function");
    registrations++;
  });
  const routes = pages.filter(
    (page) => page.startsWith("planting/") || page.startsWith("cooking/"),
  );
  for (const page of routes) {
    const previous = registrations;
    assert.doesNotThrow(
      () => load(path.join(directory, `${page}.js`)),
      `WeChat page load without Intl: ${page}`,
    );
    assert.equal(registrations, previous + 1, `Page did not register: ${page}`);
  }
  return {
    status: "passed",
    scope: "Node VM with host stubs and no global Intl; page registration only",
    pages: routes,
  };
}

const programFiles = process.env["ProgramFiles(x86)"];
const installedCompiler = programFiles
  ? path.join(
      programFiles,
      "Tencent/微信web开发者工具/resources/app.asar.unpacked/node_modules/wcc-exec/wcsc.exe",
    )
  : null;
const wxssCompiler = process.env.STARDEW_WXSS_COMPILER
  ? path.resolve(process.env.STARDEW_WXSS_COMPILER)
  : installedCompiler && fs.existsSync(installedCompiler)
    ? installedCompiler
    : null;

function reachableWechatStyles(directory, page) {
  const pending = ["app.wxss", `${page}.wxss`]
    .map((file) => path.join(directory, file))
    .filter((file) => fs.existsSync(file));
  const seen = new Set();
  const styles = [];
  while (pending.length) {
    const file = pending.pop();
    if (seen.has(file)) {
      continue;
    }
    seen.add(file);
    const source = fs
      .readFileSync(file, "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "");
    styles.push(source);
    for (const [, target] of source.matchAll(
      /@import\s+(?:url\(\s*)?["']([^"']+)["']/g,
    )) {
      pending.push(
        target.startsWith("/")
          ? path.resolve(directory, `.${target}`)
          : path.resolve(path.dirname(file), target),
      );
    }
  }
  return styles.join("\n");
}

function checkWechatHomeStyles(directory) {
  const catalogue = "pages/catalogue/index";
  const planningHome = "pages/planning/index";
  const pages = [catalogue, planningHome];
  const load = createWechatInspectionLoader(directory, () => {
    assert.fail("The common script must not register a page");
  });
  const commonExports = load(path.join(directory, "common.js"));
  for (const page of pages) {
    const script = fs.readFileSync(path.join(directory, `${page}.js`), "utf8");
    const styles = reachableWechatStyles(directory, page);
    const commonImport = script.match(
      /([\w$]+)\s*=\s*require\(["']\.\.\/\.\.\/common\.js["']\)/,
    );
    assert(commonImport, `${page} does not load the common script`);
    const namespace = commonImport[1].replace(/\$/g, "\\$");

    function checkRule(module, field, properties, parentClass) {
      let className;
      if (module === "mobile") {
        const reference = script.match(
          new RegExp(`(?:^|[^\\w$])${namespace}\\.([\\w$]+)\\.${field}\\b`),
        );
        assert(reference, `${page} does not use a common ${field} binding`);
        className = commonExports[reference[1]]?.[field];
      } else {
        className = script.match(
          new RegExp(`["'](${module}-module__${field}___[\\w-]+)["']`),
        )?.[1];
      }
      assert(
        typeof className === "string" && /^[\w-]+$/.test(className),
        `${page} does not ship the ${field} class binding`,
      );
      const selector = `${parentClass ? `\\.${parentClass}\\s+` : ""}\\.${className}`;
      const rule = styles.match(new RegExp(`${selector}\\s*\\{([^}]+)\\}`));
      assert(rule, `${page} cannot reach WXSS for ${className}`);
      for (const property of properties) {
        assert.match(rule[1], property, `${page}: ${className}`);
      }
      return className;
    }

    if (page === catalogue) {
      checkRule("mobile", "categoryGrid", [
        /\bdisplay:\s*grid\b/,
        /\bgrid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/,
      ]);
      const cardClass = checkRule("mobile", "categoryCard", [
        /\bdisplay:\s*flex\b/,
      ]);
      checkRule(
        "mobile",
        "iconFrame",
        [/\bwidth:\s*72rpx\b/, /\bheight:\s*72rpx\b/],
        cardClass,
      );
      checkRule(
        "mobile",
        "icon",
        [/\bwidth:\s*56rpx\b/, /\bheight:\s*56rpx\b/],
        cardClass,
      );
    } else {
      checkRule("mobile", "iconFrame", [
        /\bwidth:\s*84rpx\b/,
        /\bheight:\s*84rpx\b/,
      ]);
      checkRule("mobile", "icon", [
        /\bwidth:\s*62rpx\b/,
        /\bheight:\s*62rpx\b/,
      ]);
      checkRule("planning", "entry", [
        /\bdisplay:\s*flex\b/,
        /\balign-items:\s*center\b/,
      ]);
      checkRule("planning", "copy", [/\bmin-width:\s*0\b/]);
    }
  }
  return { status: "passed", pages };
}

function checkWechatProcessingStyles(directory) {
  const pages = [
    "processingplan/pages/routes/index",
    "processingplan/pages/animal/index",
  ];
  for (const page of pages) {
    const reachable = reachableWechatStyles(directory, page);
    assert(
      /\.results-module__line___[\w-]+\s*\{[^}]*\bdisplay:\s*flex\b/.test(
        reachable,
      ),
      `${page} must load the horizontal processing table row styles`,
    );
    assert(
      /\.results-module__anchor___[\w-]+\s*\{[^}]*\bposition:\s*sticky\b/.test(
        reachable,
      ),
      `${page} must load the sticky processing table first column styles`,
    );
  }
  return { status: "passed", pages };
}

function checkWechatSingleLineResults(directory) {
  const pages = [
    "planting/pages/aging/index",
    "processingplan/pages/routes/index",
    "processingplan/pages/animal/index",
    "waters/pages/sites/index",
    "waters/pages/pond/index",
    "waters/pages/pond-materials/index",
  ];
  for (const page of pages) {
    const reachable = reachableWechatStyles(directory, page);
    const fact = /\.mobile-module__factSingleLine___[\w-]+/;
    for (const name of ["factLabel", "factValue"]) {
      const child = `\\.mobile-module__${name}___[\\w-]+`;
      const rule = new RegExp(
        `${fact.source}\\s+${child}[^{}]*\\{[^}]*white-space:\\s*nowrap`,
      );
      assert.match(reachable, rule, `${page} card ${name} stays on one line`);
    }
    assert.match(
      reachable,
      /\.results-module__singleLineCell___[\w-]+\s*\{[^}]*white-space:\s*nowrap/,
      `${page} table column stays on one line`,
    );
  }
  return { status: "passed", pages };
}

function checkWechatPlantingStyles(directory) {
  const pages = plantingTaskPages.map((page) => `planting/${page}`);
  for (const page of pages) {
    const reachable = reachableWechatStyles(directory, page);
    const controls =
      page === "planting/pages/calendar/index"
        ? ["dateRow", "filterActions"]
        : [];
    for (const control of controls) {
      const rule = new RegExp(
        `\\.planting-module__${control}___[\\w-]+\\s*\\{[^}]*\\bdisplay:\\s*grid\\b`,
      );
      assert(
        rule.test(reachable),
        `${page} must load the ${control} grid styles`,
      );
    }
    if (/\/(calendar|aging)\//.test(page)) {
      assert.match(
        reachable,
        /\.filter-group-module__filterPanel___[\w-]+[^{]*\{[^}]*\bheight:\s*64%/,
        `${page} must load the shared three-group condition sheet styles`,
      );
    }
    if (page === "planting/pages/transition/index") {
      const colors = new Set();
      for (const season of ["spring", "summer", "fall", "winter"]) {
        const sharedTag = new RegExp(
          `\\.season-tags-module__${season}___[\\w-]+\\s*\\{[^}]*\\bbackground:\\s*(#[\\da-f]+)\\b`,
          "i",
        );
        const match = reachable.match(sharedTag);
        assert(match, `${page} must load the catalogue's ${season} tag color`);
        colors.add(match[1].toLowerCase());
      }
      assert.equal(
        colors.size,
        4,
        "Each season has a distinct catalogue color",
      );
    }
  }
  return { status: "passed", pages };
}

function checkWechatConditionStyles(directory) {
  const pages = [
    ...plantingTaskPages.map((page) => `planting/${page}`),
    "processingplan/pages/routes/index",
    "processingplan/pages/animal/index",
    "waters/pages/sites/index",
    "waters/pages/smoking/index",
    "waters/pages/pond/index",
    "waters/pages/pond-materials/index",
    "livestock/pages/farm/index",
    "meals/pages/pairing/index",
    "meals/pages/recovery/index",
    "equipment/pages/compare/index",
  ];
  for (const page of pages) {
    const reachable = reachableWechatStyles(directory, page);
    assert.match(
      reachable,
      /\.condition-panel-module__row___[\w-]+\s*\{[^}]*\bdisplay:\s*grid\b/,
      `${page} must load the planning condition row styles`,
    );
    assert.match(
      reachable,
      /\.processing-selection-module__panel___[\w-]+\s*\{[^}]*\bposition:\s*absolute\b/,
      `${page} must load the planning bottom panel styles`,
    );
    assert.match(
      reachable,
      /\.filter-group-module__filterOptions___[\w-]+\s*\{[^}]*\bdisplay:\s*grid\b/,
      `${page} must load the shared planning option grid`,
    );
  }
  return { status: "passed", pages };
}

function checkWechatCatalogueFilterStyles(directory) {
  const pages = [
    "crop/pages/crops/index",
    "crop/pages/seeds/index",
    "plants/pages/list/index",
    "forage/pages/list/index",
    "animals/pages/list/index",
    "animals/pages/products/index",
    "artisan/pages/list/index",
    "honey/pages/list/index",
    "devices/pages/list/index",
    "equipment/pages/list/index",
    "equipment/pages/trinkets/index",
    "pages/fish-list/index",
    "pages/sites/index",
    "cooking/pages/list/index",
    "monsters/pages/list/index",
  ];
  for (const page of pages) {
    const reachable = reachableWechatStyles(directory, page);
    assert.match(
      reachable,
      /\.result-toolbar-module__toolbar___[\w-]+\s*\{[^}]*\balign-items:\s*center\b/,
      page,
    );
    assert.match(
      reachable,
      /\.filter-group-module__filterOptions___[\w-]+\s*\{[^}]*\bdisplay:\s*grid\b/,
      page,
    );
  }
  return { status: "passed", pages };
}

function checkWechatMealStyles(directory) {
  const pairing = "meals/pages/pairing/index";
  const recovery = "meals/pages/recovery/index";
  const comparisons = reachableWechatStyles(directory, pairing);
  const rankings = reachableWechatStyles(directory, recovery);
  assert.match(
    comparisons,
    /\.pairing-module__matrixRow___[^{]+\{[^}]*display:\s*flex/,
  );
  assert.match(
    comparisons,
    /\.processing-selection-module__panel___[^{]+\{[^}]*position:\s*absolute/,
  );
  assert.match(
    comparisons,
    /\.processing-selection-module__list___[^{]+\{[^}]*min-height:\s*0/,
  );
  assert.match(
    rankings,
    /\.recovery-module__metric___[^{]+\{[^}]*font-weight:\s*700/,
  );
  return { status: "passed", pages: [pairing, recovery] };
}

function checkWechatStyles(directory, files, pages) {
  if (!wxssCompiler) {
    return { status: "not-checked", reason: "Compiler unavailable" };
  }
  const styles = files
    .filter((file) => file.endsWith(".wxss"))
    .map((file) => path.relative(directory, file).split(path.sep).join("/"));
  const entries = new Set(["app.wxss", ...pages.map((page) => `${page}.wxss`)]);
  const roots = styles.filter((file) => entries.has(file));
  const imports = styles.filter((file) => !entries.has(file));
  const compiled = spawnSync(
    wxssCompiler,
    ["-js", "-pc", String(roots.length), ...roots, ...imports],
    {
      cwd: directory,
      encoding: "utf8",
      maxBuffer: 8 * 1024 * 1024,
      timeout: 30000,
    },
  );
  if (compiled.error) {
    throw compiled.error;
  }
  assert.equal(
    compiled.status,
    0,
    `WeChat WXSS compilation failed:\n${compiled.stderr}`,
  );
  assert(compiled.stdout.trim(), "WeChat WXSS compiler produced no output");
  return { status: "passed", files: styles.length, compiler: wxssCompiler };
}

function assertNativeIconPath(entity, domain, profile) {
  const filename = Buffer.from(entity.id, "utf8").toString("base64url");
  assert.equal(entity.icon, `${domain}/${profile}/${filename}.png`, entity.id);
}

const { readPublicIcons } = require("../helpers/public-icons.cjs");
const nativeImages = readPublicIcons(root);
const catalogueIcons = {
  ...nativeImages.document,
  icons: nativeImages.ui("catalogue"),
};
const crops = JSON.parse(
  fs.readFileSync(path.join(base, "data/crops.json"), "utf8"),
);
assert.deepEqual(
  crops.cropAlternatives.map(({ withoutPack, crop }) => [withoutPack, crop.id]),
  [["MC", "398"]],
);
const forage = JSON.parse(
  fs.readFileSync(path.join(base, "data/forage.json"), "utf8"),
);
const equipment = JSON.parse(
  fs.readFileSync(path.join(base, "data/equipment.json"), "utf8"),
);
const compactArtisan = JSON.parse(
  fs.readFileSync(path.join(base, "data/artisan.json"), "utf8"),
);
const artisan = unpackArtisanDetail(compactArtisan);
assert.deepEqual(
  packArtisanDetail(artisan),
  compactArtisan,
  "The canonical Python export and the shared TypeScript codec agree on the complete artisan ID table",
);
for (const profile of Object.values(artisan.profiles)) {
  for (const item of profile.items) {
    assert.equal(typeof item.honey, "boolean");
  }
}
const artisanLists = ["artisan", "honey"].map((name) => [
  name,
  JSON.parse(
    fs.readFileSync(path.join(base, `data/${name}-index.packed.json`), "utf8"),
  ),
  JSON.parse(
    fs.readFileSync(path.join(base, `data/${name}-index.json`), "utf8"),
  ),
]);
const artisanDetailIndex = JSON.parse(
  fs.readFileSync(path.join(base, "data/artisan-detail-index.json"), "utf8"),
);
const artisanItemScopes = new Map(
  Object.values(artisan.profiles).flatMap(({ items }) =>
    items.map(({ id, honey }) => [
      id,
      honey ? "honey-detail" : "artisan-detail",
    ]),
  ),
);
assert.deepEqual(
  new Set(Object.keys(artisanDetailIndex)),
  new Set(artisanItemScopes.keys()),
);
const equipmentCarrier = JSON.parse(
  fs.readFileSync(path.join(base, "data/equipment.packed.json"), "utf8"),
);
const plants = JSON.parse(
  fs.readFileSync(path.join(base, "data/plants.json"), "utf8"),
);
const devices = JSON.parse(
  fs.readFileSync(path.join(base, "data/devices.json"), "utf8"),
);
const animals = JSON.parse(
  fs.readFileSync(path.join(base, "data/animals.json"), "utf8"),
);
const cooking = JSON.parse(
  fs.readFileSync(path.join(base, "data/cooking.json"), "utf8"),
);
const cookingCarrier = JSON.parse(
  fs.readFileSync(path.join(base, "data/cooking.packed.json"), "utf8"),
);
const monsters = JSON.parse(
  fs.readFileSync(path.join(base, "data/monsters.json"), "utf8"),
);
const monsterCarrier = JSON.parse(
  fs.readFileSync(path.join(base, "data/monsters.packed.json"), "utf8"),
);
const monsterRewards = JSON.parse(
  fs.readFileSync(path.join(base, "data/monster-rewards.json"), "utf8"),
);
const monsterRewardsCarrier = JSON.parse(
  fs.readFileSync(path.join(base, "data/monster-rewards.packed.json"), "utf8"),
);
for (const profile of Object.values(devices.profiles)) {
  const ids = new Set(profile.devices.map((device) => device.id));
  for (const branch of artisan.profiles[profile.profile].branches) {
    assert(
      ids.has(branch.machineId),
      "Linked artisan machine exists: " + branch.machineId,
    );
  }
}
function readPackedJson(carrier) {
  assert.deepEqual(Object.keys(carrier).sort(), [
    "data",
    "encoding",
    "jsonBytes",
  ]);
  assert.equal(carrier.encoding, "gzip-base64");
  const decoded = gunzipSync(Buffer.from(carrier.data, "base64"));
  assert.equal(decoded.length, carrier.jsonBytes);
  return JSON.parse(decoded.toString("utf8"));
}
for (const [kind, carrier, canonical] of artisanLists) {
  assert.equal(canonical.kind, kind);
  assert.deepEqual(readPackedJson(carrier), canonical);
}
const artisanDetails = Object.entries(artisanDetailIndex).map(([id, name]) => {
  const key = Buffer.from(id, "utf8").toString("base64url");
  assert.equal(name, `${artisanItemScopes.get(id)}/${key}`);
  const file = `${name}.packed.json`;
  const bytes = fs.readFileSync(path.join(base, "data", file));
  const carrier = JSON.parse(bytes.toString("utf8"));
  const facts = unpackArtisanDetail(readPackedJson(carrier));
  for (const profile of Object.values(artisan.profiles)) {
    const projected = facts.profiles[profile.profile];
    const target = profile.items.find((row) => row.id === id);
    assert.deepEqual(
      projected.items.find((row) => row.id === id),
      target,
    );
    assert.deepEqual(
      projected.variants.filter((row) => row.itemId === id),
      profile.variants.filter((row) => row.itemId === id),
    );
    assert.deepEqual(
      projected.branches.filter((row) => row.itemId === id),
      profile.branches.filter((row) => row.itemId === id),
    );
    if (target) {
      const reverseSources = (branches) =>
        branches
          .filter((branch) => branch.itemId !== id)
          .flatMap((branch) =>
            branch.cases
              .filter(
                (row) =>
                  row.status !== "unresolved" &&
                  row.byproducts.some((output) => output.itemId === id),
              )
              .map((row) => ({ branchId: branch.id, row })),
          );
      assert.deepEqual(
        reverseSources(projected.branches),
        reverseSources(profile.branches),
      );
    }
  }
  return { id, name, key, file, bytes, carrier };
});
const artisanVariantCounts = new Map();
for (const { variants } of Object.values(artisan.profiles)) {
  for (const { itemId } of variants) {
    artisanVariantCounts.set(
      itemId,
      (artisanVariantCounts.get(itemId) ?? 0) + 1,
    );
  }
}
const dedicatedArtisanPackages = Object.fromEntries(
  artisanDetails
    .filter(({ id }) => (artisanVariantCounts.get(id) ?? 0) >= 1000)
    .map(({ name, key }) => [name, `artisan-product-${key}`]),
);
const sharedArtisanPackage = "artisan-product-shared";
assert.deepEqual(readPackedJson(equipmentCarrier), equipment);
assert.deepEqual(readPackedJson(cookingCarrier), cooking);
assert.deepEqual(readPackedJson(monsterCarrier), monsters);
assert.deepEqual(readPackedJson(monsterRewardsCarrier), monsterRewards);
assert(!Object.hasOwn(monsters, "profiles"));
assert(!Object.hasOwn(monsterRewards, "profiles"));
assert.deepEqual(monsters.provenance, monsterRewards.provenance);
assert.deepEqual(monsters.contentPacks, monsterRewards.contentPacks);
assert.equal(monsters.contentPacks.filter(({ id }) => id === "V").length, 1);
const monsterIds = monsters.items.map(({ id }) => id);
assert.equal(new Set(monsterIds).size, monsterIds.length);
assert.deepEqual(
  monsterRewards.items.map(({ id }) => id),
  monsterIds,
);
assert(
  monsters.items.every((item) =>
    item.drops.every((group) => group.scope === "specific"),
  ),
  "The base monster carrier must not contain full common reward rules",
);
const detailIcons = { icons: nativeImages.ui("detail") };
const detailSizes = {
  silver: 8,
  gold: 8,
  iridium: 8,
  coin: 16,
  energy: 10,
  health: 10,
};
function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(file) : [file];
  });
}

function checkWechatArtisanDetails(directory, files) {
  const readerPath = "artisandetail/readers.js";
  const readerFile = path.join(directory, readerPath);
  const detailModules = new Map();
  const specifiers = new Map();
  const readerPaths = new Map();
  const dedicated = [];
  const sharedFiles = [];
  let sharedBytes = 0;
  for (const { id, name, key, carrier } of artisanDetails) {
    const root = dedicatedArtisanPackages[name];
    const modulePath = root
      ? `${root}/detail.js`
      : `${sharedArtisanPackage}/${key}.js`;
    const specifier = `../${modulePath}`;
    const file = path.join(directory, modulePath);
    const source = fs.readFileSync(file, "utf8");
    const payload = source.match(
      /^\s*module\.exports\s*=\s*(\{.*\})\s*;?\s*$/s,
    )?.[1];
    assert(payload, `Data-only CommonJS module: ${modulePath}`);
    const exported = JSON.parse(payload);
    assert.deepEqual(exported, carrier, id);
    detailModules.set(file, carrier.data);
    specifiers.set(specifier, exported);
    readerPaths.set(name, specifier);
    const bytes = fs.statSync(file).size;
    if (root) {
      assert.deepEqual(fs.readdirSync(path.join(directory, root)), [
        "detail.js",
      ]);
      dedicated.push({
        id,
        root,
        module: modulePath,
        variants: artisanVariantCounts.get(id),
        bytes,
      });
    } else {
      sharedFiles.push(`${key}.js`);
      sharedBytes += bytes;
    }
  }
  assert.deepEqual(
    fs.readdirSync(path.join(directory, sharedArtisanPackage)).sort(),
    sharedFiles.sort(),
  );

  const detailFrames = new Set(detailModules.values());
  const edges = new Map();
  for (const file of files.filter((file) => file.endsWith(".js"))) {
    const source = fs.readFileSync(file, "utf8");
    const frames = source.match(/[A-Za-z0-9+/]{100,}={0,2}/g) ?? [];
    const expected = detailModules.has(file) ? [detailModules.get(file)] : [];
    assert.deepEqual(
      frames.filter((frame) => detailFrames.has(frame)),
      expected,
      file,
    );
    for (const [, async, specifier] of source.matchAll(
      /\brequire(\.async)?\s*\(\s*["']([^"']+)["']/g,
    )) {
      const dependency = path.resolve(path.dirname(file), specifier);
      if (
        !detailModules.has(dependency) &&
        !dependency.startsWith(path.join(directory, "artisan-product-"))
      ) {
        continue;
      }
      assert.equal(file, readerFile, `Artisan detail dependency in ${file}`);
      assert.equal(
        async,
        ".async",
        `Native asynchronous detail import: ${specifier}`,
      );
      edges.set(specifier, (edges.get(specifier) ?? 0) + 1);
    }
  }
  assert.deepEqual(
    edges,
    new Map([...specifiers.keys()].map((specifier) => [specifier, 1])),
    "Each artisan detail has one literal loader dependency",
  );

  // Exercise the emitted mapping, recording each native asynchronous call.
  const reads = [];
  const context = vm.createContext(
    {
      exports: {},
      load(specifier) {
        reads.push(specifier);
        const entry = specifiers.get(specifier);
        assert(entry, specifier);
        return entry;
      },
    },
    { microtaskMode: "afterEvaluate" },
  );
  vm.runInContext(
    `globalThis.require = (specifier) => { throw new Error(specifier); };
     require.async = (specifier) => Promise.resolve(load(specifier));`,
    context,
  );
  new vm.Script(fs.readFileSync(readerFile, "utf8"), {
    filename: readerFile,
  }).runInContext(context, { timeout: 10000 });
  assert.deepEqual(reads, [], "Registering detail readers must not load data");
  assert.deepEqual(
    Object.keys(context.exports.artisanDetailReaders).sort(),
    artisanDetails.map(({ name }) => name).sort(),
  );
  const select = new vm.Script(`
    globalThis.value = undefined;
    globalThis.failure = undefined;
    exports.artisanDetailReaders[selected]().then(
      (carrier) => { globalThis.value = carrier; },
      (error) => { globalThis.failure = String(error); },
    );
  `);
  for (const { name, carrier } of artisanDetails) {
    context.selected = name;
    select.runInContext(context, { timeout: 10000 });
    assert.equal(context.failure, undefined, name);
    assert.deepEqual(reads.splice(0), [readerPaths.get(name)], name);
    assert.deepEqual(JSON.parse(JSON.stringify(context.value)), carrier, name);
  }
  dedicated.sort((left, right) => left.id.localeCompare(right.id));
  return {
    files: detailModules.size,
    bytes: sharedBytes + dedicated.reduce((sum, { bytes }) => sum + bytes, 0),
    shared: {
      root: sharedArtisanPackage,
      files: sharedFiles.length,
      bytes: sharedBytes,
    },
    dedicated,
  };
}

const retiredPlantingRoute = "planting/pages/profit/index";
const plantingTaskPages = [
  "pages/calendar/index",
  "pages/woody/index",
  "pages/transition/index",
  "pages/honey/index",
  "pages/aging/index",
];
const plantingPages = [...plantingTaskPages, "pages/settings/index"];
const targets = temporaryH5
  ? ["h5"]
  : temporaryWeapp
    ? ["weapp"]
    : ["h5", "weapp"];
for (const target of targets) {
  const directory =
    target === "weapp"
      ? (temporaryWeapp ?? currentWeappDirectory(root))
      : (temporaryH5 ?? path.join(root, ".build/mobile/h5/current"));
  assert(
    !fs.existsSync(
      path.join(directory, "static/assets/ui/catalogue/herbs.png"),
    ),
    "Retired herb navigation resource is not shipped",
  );
  const files = walk(directory);
  const embeddedCounts = files
    .filter(
      (file) =>
        file.endsWith(".js") &&
        (target !== "weapp" ||
          !/^(crop|forage|equipment|artisan|honey|artisandetail|plants|devices|animals|cooking|monsters)\//.test(
            path.relative(directory, file).replace(/\\/g, "/"),
          )),
    )
    .some((file) => {
      const source = fs.readFileSync(file, "utf8");
      return (
        source.includes(JSON.stringify(homeCounts.rows)) &&
        source.includes(JSON.stringify(homeCounts.categoryIds))
      );
    });
  assert(
    embeddedCounts,
    "The complete same-batch category count matrix belongs to the home/main package",
  );

  let catalogueIconBytes = 0;
  for (const [category, entry] of Object.entries(catalogueIcons.icons)) {
    assert(entry.sourceRefs.length > 0, category);
    const bytes = fs.readFileSync(
      path.join(directory, "static/assets/ui/catalogue", category + ".png"),
    );
    assert.deepEqual(
      bytes,
      Buffer.from(entry.dataUrl.split(",")[1], "base64"),
      category,
    );
    assert.equal(bytes.readUInt32BE(16), entry.sourceRect[2]);
    assert.equal(bytes.readUInt32BE(20), entry.sourceRect[3]);
    catalogueIconBytes += bytes.length;
  }
  assert.deepEqual(
    fs.readFileSync(
      path.join(
        directory,
        target === "weapp"
          ? "static/licenses/fflate.txt"
          : "static/licenses/fflate.txt",
      ),
    ),
    fs.readFileSync(path.join(root, "node_modules/fflate/LICENSE")),
  );
  let icons = 0;
  for (const profile of Object.values(data.profiles)) {
    for (const fish of profile.fish) {
      const file = path.join(directory, "static/assets", fish.icon);
      const bytes = fs.readFileSync(file);
      assert.equal(bytes.readUInt32BE(16), 16);
      assert.equal(bytes.readUInt32BE(20), 16);
      assert.deepEqual(
        bytes,
        Buffer.from(
          nativeImages.entity("(O)" + fish.id).dataUrl.split(",")[1],
          "base64",
        ),
        fish.id,
      );
      icons++;
    }
  }
  const cropIcons = new Map();
  for (const crop of [
    ...Object.values(crops.profiles).flatMap((profile) => profile.crops),
    ...crops.cropAlternatives.map(({ crop }) => crop),
  ]) {
    if (crop.icon) {
      cropIcons.set(crop.icon, "(O)" + crop.id);
    }
    for (const planting of crop.plantings) {
      if (planting.seed.icon) {
        cropIcons.set(planting.seed.icon, "(O)" + planting.seed.id);
      }
    }
  }
  for (const [icon, nativeId] of cropIcons) {
    const bytes = fs.readFileSync(
      path.join(
        directory,
        target === "weapp" ? "crop/static/assets" : "static/assets",
        icon,
      ),
    );
    assert.equal(bytes.readUInt32BE(16), 16);
    assert.equal(bytes.readUInt32BE(20), 16);
    assert.deepEqual(
      bytes,
      Buffer.from(
        nativeImages.entity(nativeId).dataUrl.split(",")[1],
        "base64",
      ),
      nativeId,
    );
  }
  const forageIcons = new Map();
  for (const profile of Object.values(forage.profiles)) {
    for (const item of profile.items) {
      if (item.icon) {
        forageIcons.set(item.icon, "(O)" + item.id);
      }
    }
  }
  for (const [icon, nativeId] of forageIcons) {
    const bytes = fs.readFileSync(
      path.join(
        directory,
        target === "weapp" ? "forage/static/assets" : "static/assets",
        icon,
      ),
    );
    assert.equal(bytes.readUInt32BE(16), 16);
    assert.equal(bytes.readUInt32BE(20), 16);
    assert.deepEqual(
      bytes,
      Buffer.from(
        nativeImages.entity(nativeId).dataUrl.split(",")[1],
        "base64",
      ),
      nativeId,
    );
  }
  const equipmentIcons = new Set(
    Object.values(equipment.profiles)
      .flatMap((profile) => profile.items.map((item) => item.icon))
      .filter(Boolean),
  );
  for (const profile of Object.values(equipment.profiles)) {
    for (const item of profile.items) {
      if (!item.icon) {
        continue;
      }
      assertNativeIconPath(item, "equipment", profile.profile);
      const entry = nativeImages.entity(item.id);
      assert(entry && entry.sourceRefs.length, item.id);
      const bytes = fs.readFileSync(
        path.join(
          directory,
          target === "weapp" ? "equipment/static/assets" : "static/assets",
          item.icon,
        ),
      );
      assert.equal(bytes.readUInt32BE(16), entry.sourceRect[2]);
      assert.equal(bytes.readUInt32BE(20), entry.sourceRect[3]);
      assert.deepEqual(
        bytes,
        Buffer.from(entry.dataUrl.split(",")[1], "base64"),
        item.id,
      );
    }
  }
  for (const [identity, size] of Object.entries(detailSizes)) {
    const entry = detailIcons.icons[identity];
    assert.equal(entry.icon, `ui/detail/${identity}.png`);
    const bytes = fs.readFileSync(
      path.join(directory, "static/assets", entry.icon),
    );
    assert.equal(bytes.readUInt32BE(16), size);
    assert.equal(bytes.readUInt32BE(20), size);
    assert.deepEqual(
      bytes,
      Buffer.from(entry.dataUrl.split(",")[1], "base64"),
      identity,
    );
  }
  const artisanIcons = new Map();
  for (const profile of Object.values(artisan.profiles)) {
    for (const item of [...profile.items, ...profile.references]) {
      if (item.icon) {
        artisanIcons.set(item.icon, item.id);
      }
    }
  }
  const plantIcons = new Set();
  const nativeWildTrees = JSON.parse(
    fs.readFileSync(
      path.join(root, "data_sources/assets/game/Data_WildTrees.json"),
      "utf8",
    ),
  );
  for (const profile of Object.values(plants.profiles)) {
    for (const entity of [...profile.items, ...profile.plants]) {
      if (!entity.icon) {
        continue;
      }
      plantIcons.add(entity.icon);
      assert(entity.icon.startsWith(`plants/${profile.profile}/`));
      const bytes = fs.readFileSync(
        path.join(
          directory,
          target === "weapp" ? "plants/static/assets" : "static/assets",
          entity.icon,
        ),
      );
      assert.deepEqual(
        bytes,
        fs.readFileSync(path.join(base, "assets", entity.icon)),
      );
      const iconItemId =
        "seedItemIds" in entity
          ? (entity.seedItemIds[0] ??
            (entity.kind === "wild-tree"
              ? nativeWildTrees[entity.nativeId]?.SeedItemId
              : undefined))
          : entity.id;
      assert(iconItemId, entity.id);
      const evidence = nativeImages.entity(iconItemId);
      assert(evidence && evidence.sourceRefs.length, entity.id);
      assert.deepEqual(
        bytes,
        Buffer.from(evidence.dataUrl.split(",")[1], "base64"),
        entity.id,
      );
    }
  }
  for (const [icon, nativeId] of artisanIcons) {
    assert(icon.startsWith("artisan/"));
    const bytes = fs.readFileSync(
      path.join(
        directory,
        target === "weapp" ? "artisandetail/static/assets" : "static/assets",
        icon,
      ),
    );
    assert.equal(bytes.readUInt32BE(16), 16);
    assert.equal(bytes.readUInt32BE(20), 16);
    assert.deepEqual(
      bytes,
      Buffer.from(
        nativeImages.entity(nativeId).dataUrl.split(",")[1],
        "base64",
      ),
      nativeId,
    );
    assert.deepEqual(bytes, fs.readFileSync(path.join(base, "assets", icon)));
  }
  if (target === "weapp") {
    for (const profile of Object.values(artisan.profiles)) {
      for (const item of profile.items) {
        if (!item.icon) {
          continue;
        }
        for (const packageRoot of item.honey
          ? ["artisan", "honey"]
          : ["artisan"]) {
          const relative = `static/assets/${item.icon}`;
          assert.deepEqual(
            fs.readFileSync(path.join(directory, packageRoot, relative)),
            fs.readFileSync(path.join(directory, "artisandetail", relative)),
          );
        }
      }
    }
  }
  for (const profile of Object.values(devices.profiles)) {
    for (const device of profile.devices) {
      assertNativeIconPath(device, "devices", profile.profile);
      const bytes = fs.readFileSync(
        path.join(
          directory,
          target === "weapp" ? "devices/static/assets" : "static/assets",
          device.icon,
        ),
      );
      const evidence = nativeImages.entity(
        device.id === "Mill" ? "(Building)Mill" : device.id,
      );
      assert(evidence?.sourceRefs.length, device.id);
      assert.deepEqual(
        bytes,
        Buffer.from(evidence.dataUrl.split(",")[1], "base64"),
      );
      assert.equal(bytes.readUInt32BE(16), evidence.sourceRect[2]);
      assert.equal(bytes.readUInt32BE(20), evidence.sourceRect[3]);
    }
  }
  for (const profile of Object.values(animals.profiles)) {
    for (const entity of [...profile.animals, ...profile.products]) {
      assertNativeIconPath(entity, "animals", profile.profile);
      const evidence = nativeImages.entity(
        entity.id.startsWith("(") ? entity.id : "(FarmAnimal)" + entity.id,
      );
      assert(evidence?.sourceRefs.length, entity.id);
      const bytes = fs.readFileSync(
        path.join(
          directory,
          target === "weapp" ? "animals/static/assets" : "static/assets",
          entity.icon,
        ),
      );
      assert.deepEqual(
        bytes,
        Buffer.from(evidence.dataUrl.split(",")[1], "base64"),
      );
      assert.equal(bytes.readUInt32BE(16), evidence.sourceRect[2]);
      assert.equal(bytes.readUInt32BE(20), evidence.sourceRect[3]);
    }
  }
  const checkedCookingIcons = new Set();
  for (const profile of Object.values(cooking.profiles)) {
    for (const entity of [...profile.items, ...profile.ingredients]) {
      if (!entity.icon || checkedCookingIcons.has(entity.icon)) {
        continue;
      }
      assert.match(entity.icon, /^cooking\/shared\/[A-Za-z0-9_-]+\.png$/);
      checkedCookingIcons.add(entity.icon);
      const evidence = nativeImages.entity(entity.id);
      assert(evidence?.sourceRefs.length, entity.id);
      const bytes = fs.readFileSync(
        path.join(
          directory,
          target === "weapp" ? "cooking/static/assets" : "static/assets",
          entity.icon,
        ),
      );
      assert.deepEqual(
        bytes,
        Buffer.from(evidence.dataUrl.split(",")[1], "base64"),
      );
      assert.equal(bytes.readUInt32BE(16), evidence.sourceRect[2]);
      assert.equal(bytes.readUInt32BE(20), evidence.sourceRect[3]);
    }
  }
  assert(cooking.profiles.vanilla.items.every((item) => item.icon));
  assert(cooking.profiles.modded.items.every((item) => item.icon));
  const checkedMonsterIcons = new Set();
  const monsterAppearances = nativeImages.ui("monster-catalogue");
  for (const item of monsters.items) {
    if (item.icon === null || checkedMonsterIcons.has(item.icon)) {
      continue;
    }
    assert.match(item.icon, /^monsters\/shared\/[A-Za-z0-9_-]+\.png$/);
    checkedMonsterIcons.add(item.icon);
    const evidence =
      monsterAppearances[item.id] ?? nativeImages.entity(item.id);
    assert(evidence?.sourceRefs.length, item.id);
    const bytes = fs.readFileSync(
      path.join(
        directory,
        target === "weapp" ? "monsters/static/assets" : "static/assets",
        item.icon,
      ),
    );
    assert.deepEqual(
      bytes,
      Buffer.from(evidence.dataUrl.split(",")[1], "base64"),
    );
  }
  assert(monsters.items.every((item) => item.icon));
  assert.equal(checkedMonsterIcons.size, 67);
  if (target === "weapp") {
    const config = JSON.parse(
      fs.readFileSync(path.join(directory, "app.json"), "utf8"),
    );
    const packageReceipt = JSON.parse(
      fs.readFileSync(
        path.join(base, "data/artisan-weapp-detail-packages.json"),
        "utf8",
      ),
    );
    assert.deepEqual(packageReceipt, dedicatedArtisanPackages);
    const detailRoots = new Set([
      sharedArtisanPackage,
      ...Object.values(dedicatedArtisanPackages),
    ]);
    const detailPackages = config.subPackages.filter(({ root }) =>
      detailRoots.has(root),
    );
    assert.deepEqual(
      detailPackages.sort((left, right) => left.root.localeCompare(right.root)),
      [...detailRoots]
        .sort((left, right) => left.localeCompare(right))
        .map((root) => ({ root, pages: [] })),
    );
    for (const rule of Object.values(config.preloadRule ?? {})) {
      assert(
        rule.packages.every(
          (root) => root !== "artisandetail" && !detailRoots.has(root),
        ),
        "Artisan detail packages must load on demand",
      );
    }
    assert.deepEqual([...config.pages].sort(), [
      "pages/catalogue/index",
      "pages/events/index",
      "pages/fish-list/index",
      "pages/fish/index",
      "pages/mods/index",
      "pages/planning/index",
      "pages/settings/index",
      "pages/site/index",
      "pages/sites/index",
    ]);
    assert.deepEqual(
      config.tabBar.list.map(({ pagePath, text }) => ({ pagePath, text })),
      [
        { pagePath: "pages/catalogue/index", text: "图鉴" },
        { pagePath: "pages/planning/index", text: "规划" },
        { pagePath: "pages/settings/index", text: "我的" },
      ],
    );
    assert.deepEqual(
      config.subPackages.filter(({ root }) => !detailRoots.has(root)),
      [
        {
          root: "crop",
          pages: [
            "pages/crops/index",
            "pages/seeds/index",
            "pages/crop/index",
            "pages/seed/index",
          ],
        },
        {
          root: "forage",
          pages: ["pages/list/index", "pages/item/index"],
        },
        {
          root: "equipment",
          pages: [
            "pages/list/index",
            "pages/item/index",
            "pages/trinkets/index",
            "pages/compare/index",
          ],
        },
        {
          root: "artisan",
          pages: ["pages/list/index"],
        },
        { root: "honey", pages: ["pages/list/index"] },
        {
          root: "artisandetail",
          pages: ["pages/item/index", "pages/honey/index"],
        },
        {
          root: "plants",
          pages: ["pages/list/index", "pages/plant/index", "pages/item/index"],
        },
        { root: "devices", pages: ["pages/list/index", "pages/item/index"] },
        {
          root: "animals",
          pages: [
            "pages/list/index",
            "pages/animal/index",
            "pages/products/index",
            "pages/product/index",
          ],
        },
        {
          root: "planting",
          pages: plantingPages,
        },
        {
          root: "waters",
          pages: [
            "pages/sites/index",
            "pages/smoking/index",
            "pages/pond/index",
            "pages/pond-materials/index",
          ],
        },
        {
          root: "processingplan",
          pages: ["pages/routes/index", "pages/animal/index"],
        },
        { root: "livestock", pages: ["pages/farm/index"] },
        {
          root: "meals",
          pages: ["pages/pairing/index", "pages/recovery/index"],
        },
        {
          root: "monsters",
          pages: ["pages/list/index", "pages/item/index"],
        },
        { root: "monsterrewards", pages: ["pages/item/index"] },
        {
          root: "cooking",
          pages: [
            "pages/list/index",
            "pages/item/index",
            "pages/ingredients/index",
          ],
        },
      ],
    );
    const pages = [
      ...config.pages,
      ...config.subPackages.flatMap((pack) =>
        pack.pages.map((page) => `${pack.root}/${page}`),
      ),
    ];
    result.wechatDelivery = {
      id: readWeappBuildId(directory),
      root: path.relative(root, directory).split(path.sep).join("/"),
    };
    result.wechatHomeStyles = checkWechatHomeStyles(directory);
    result.wechatProcessingStyles = checkWechatProcessingStyles(directory);
    result.wechatSingleLineResults = checkWechatSingleLineResults(directory);
    result.wechatPlantingStyles = checkWechatPlantingStyles(directory);
    result.wechatConditionStyles = checkWechatConditionStyles(directory);
    result.wechatCatalogueFilterStyles =
      checkWechatCatalogueFilterStyles(directory);
    result.wechatMealStyles = checkWechatMealStyles(directory);
    result.wechatStyles = checkWechatStyles(directory, files, pages);
    for (const page of pages) {
      for (const extension of [".js", ".json", ".wxml"]) {
        assert.ok(
          fs.existsSync(path.join(directory, page + extension)),
          page + extension,
        );
      }
    }
    for (const tab of config.tabBar.list) {
      assert.ok(config.pages.includes(tab.pagePath));
      for (const field of ["iconPath", "selectedIconPath"]) {
        assert.ok(fs.existsSync(path.join(directory, tab[field])), tab[field]);
      }
    }
    const pageEntries = new Set(pages.map((page) => `${page}.js`));
    const retiredPageDirectory =
      path.dirname(path.join(directory, retiredPlantingRoute)) + path.sep;
    assert(
      !files.some((file) => file.startsWith(retiredPageDirectory)),
      "WeChat ships no retired planting page files",
    );
    for (const file of files.filter((file) => file.endsWith(".js"))) {
      const source = fs.readFileSync(file, "utf8");
      const relative = path.relative(directory, file).split(path.sep).join("/");
      assert(
        !source.includes(retiredPlantingRoute),
        `Retired planting route in ${relative}`,
      );
      new vm.Script(source, { filename: file });
      const registered = [
        ...source.matchAll(/\.createPageConfig\([^,]+,["']([^"']+)["']/g),
      ].map((match) => match[1]);
      const expected = pageEntries.has(relative) ? [relative.slice(0, -3)] : [];
      assert.deepEqual(
        registered,
        expected,
        `Each route entry registers only itself: ${relative}`,
      );
      assert.equal(
        [...source.matchAll(/\bPage\(/g)].length,
        expected.length,
        `Only route entries register a page: ${relative}`,
      );
      for (const match of source.matchAll(/require\(["']([^"']+)["']\)/g)) {
        if (!match[1].startsWith(".")) {
          continue;
        }
        const dependency = path
          .relative(directory, path.resolve(path.dirname(file), match[1]))
          .split(path.sep)
          .join("/");
        assert(
          !pageEntries.has(dependency),
          `Module imports a route entry: ${relative} -> ${dependency}`,
        );
      }
    }
    result.wechatPageEntries = { count: pages.length, status: "passed" };
    result.wechatPageRegistrationWithoutIntl =
      checkWechatPageRegistrationWithoutIntl(directory, pages);
    const subRoots = config.subPackages.map((pack) => pack.root + "/");
    const sizes = Object.fromEntries([
      ["main", 0],
      ...config.subPackages.map(({ root }) => [root, 0]),
    ]);
    for (const file of files) {
      const relative = path.relative(directory, file).split(path.sep).join("/");
      const sub = subRoots.find((prefix) => relative.startsWith(prefix));
      sizes[sub ? sub.slice(0, -1) : "main"] += fs.statSync(file).size;
      if (!sub && file.endsWith(".js")) {
        const source = fs.readFileSync(file, "utf8");
        for (const match of source.matchAll(/require\(["']([^"']+)["']\)/g)) {
          const dependency = path
            .relative(directory, path.resolve(path.dirname(file), match[1]))
            .split(path.sep)
            .join("/");
          assert(
            !subRoots.some((prefix) => dependency.startsWith(prefix)),
            `Main package imports subpackage: ${relative} -> ${dependency}`,
          );
        }
      }
      if (sub && file.endsWith(".js")) {
        const source = fs.readFileSync(file, "utf8");
        for (const match of source.matchAll(/require\(["']([^"']+)["']\)/g)) {
          if (!match[1].startsWith(".")) {
            continue;
          }
          const dependency = path
            .relative(directory, path.resolve(path.dirname(file), match[1]))
            .split(path.sep)
            .join("/");
          assert(
            !subRoots.some(
              (prefix) => prefix !== sub && dependency.startsWith(prefix),
            ),
            `Ordinary subpackage imports another: ${relative} -> ${dependency}`,
          );
        }
      }
    }
    for (const [pack, size] of Object.entries(sizes)) {
      assert(size < 2 * 1024 * 1024, `${pack} package exceeds 2 MiB: ${size}`);
    }
    result.wechatPackageBytes = sizes;
    const fishModule = path.join(directory, "fish-catalogue.js");
    const fishContext = wechatPayloadContext();
    new vm.Script(fs.readFileSync(fishModule, "utf8")).runInContext(
      fishContext,
      { timeout: 10000 },
    );
    const shippedFish = JSON.parse(JSON.stringify(fishContext.exports.default));
    assert.match(
      fs.readFileSync(path.join(directory, "common.js"), "utf8"),
      /Promise\.resolve\(\)\.then\(\(\)=>require\("\.\/fish-catalogue\.js"\)\)/,
      "The WeChat loader imports the main-package fish module on demand",
    );
    assert.deepEqual(shippedFish, fishCarrier);
    assert.deepEqual(readPackedJson(shippedFish), data);
    assert(
      files
        .filter((file) => file.endsWith(".js") && file !== fishModule)
        .every(
          (file) => !fs.readFileSync(file, "utf8").includes(fishCarrier.data),
        ),
      "Only the lazy fish module carries these facts",
    );
    assert(!fs.existsSync(path.join(directory, "static/data/catalogue.json")));
    assert(
      !fs.existsSync(path.join(directory, "static/data/catalogue.packed.json")),
    );
    result.wechatFishDataDelivery = {
      status: "passed",
      module: path.basename(fishModule),
      moduleBytes: fs.statSync(fishModule).size,
      loader: "common.js",
      factsMatch: true,
    };
    // 求值交付的 JSON 模块时跳过其加载器，无需引入平台运行时。
    // 命名空间的默认绑定就是实际数据。
    const cropModule = fs.readFileSync(
      path.join(directory, "crop/data.js"),
      "utf8",
    );
    const cropBinding = cropModule.match(
      /Object\.freeze\(Object\.defineProperty\(\{__proto__:null,cropAlternatives:[\w$]+,default:([A-Za-z_$][\w$]*),profiles:/,
    )?.[1];
    assert(cropBinding, "Actual WeChat crop data namespace exists");
    const cropContext = wechatPayloadContext();
    new vm.Script(
      cropModule + `;globalThis.actualCropFacts=${cropBinding};`,
    ).runInContext(cropContext, { timeout: 10000 });
    assert.deepEqual(
      JSON.parse(JSON.stringify(cropContext.actualCropFacts)),
      crops,
    );
    const plantModule = fs.readFileSync(
      path.join(directory, "plants/data.js"),
      "utf8",
    );
    const plantBinding = plantModule.match(
      /Object\.freeze\(Object\.defineProperty\(\{__proto__:null,default:([A-Za-z_$][\w$]*),profiles:/,
    )?.[1];
    assert(plantBinding, "Actual WeChat plants data namespace exists");
    const plantContext = wechatPayloadContext();
    new vm.Script(
      plantModule + `;globalThis.actualPlantFacts=${plantBinding};`,
    ).runInContext(plantContext, { timeout: 10000 });
    assert.deepEqual(
      JSON.parse(JSON.stringify(plantContext.actualPlantFacts)),
      plants,
    );
    const deviceModule = fs.readFileSync(
      path.join(directory, "devices/data.js"),
      "utf8",
    );
    const deviceBinding = deviceModule.match(
      /Object\.freeze\(Object\.defineProperty\(\{__proto__:null,default:([A-Za-z_$][\w$]*),profiles:/,
    )?.[1];
    assert(deviceBinding, "Actual WeChat device namespace exists");
    const deviceContext = wechatPayloadContext();
    new vm.Script(
      deviceModule + `;globalThis.actualDeviceFacts=${deviceBinding};`,
    ).runInContext(deviceContext, { timeout: 10000 });
    assert.deepEqual(
      JSON.parse(JSON.stringify(deviceContext.actualDeviceFacts)),
      devices,
    );
    const animalModule = fs.readFileSync(
      path.join(directory, "animals/data.js"),
      "utf8",
    );
    const animalBinding = animalModule.match(
      /Object\.freeze\(Object\.defineProperty\(\{__proto__:null,default:([A-Za-z_$][\w$]*),profiles:/,
    )?.[1];
    assert(animalBinding, "Actual WeChat animal namespace exists");
    const animalContext = wechatPayloadContext();
    new vm.Script(
      animalModule + `;globalThis.actualAnimalFacts=${animalBinding};`,
    ).runInContext(animalContext, { timeout: 10000 });
    assert.deepEqual(
      JSON.parse(JSON.stringify(animalContext.actualAnimalFacts)),
      animals,
    );
    // 对照标准事实校验各交付分包中的子页。
    for (const [name, carrier, canonical] of [
      ...artisanLists,
      ["equipment", equipmentCarrier, equipment],
      ["cooking", cookingCarrier, cooking],
      ["monsters", monsterCarrier, monsters],
      ["monsterrewards", monsterRewardsCarrier, monsterRewards],
    ]) {
      const source = fs.readFileSync(
        path.join(directory, name, "data.js"),
        "utf8",
      );
      const frame = source
        .match(/[A-Za-z0-9+/]{100,}={0,2}/g)
        ?.find((value) => value === carrier.data);
      assert(
        frame,
        `Actual WeChat ${name} package carries the complete gzip frame`,
      );
      assert.deepEqual(readPackedJson({ ...carrier, data: frame }), canonical);
    }
    result.wechatArtisanDetails = checkWechatArtisanDetails(directory, files);
    for (const { name, packageRoot, carrier, canonical } of planning) {
      const source = fs.readFileSync(
        path.join(directory, packageRoot, name + ".js"),
        "utf8",
      );
      assert(
        source.includes(carrier.data),
        `WeChat ${name} carries the current complete frame`,
      );
      assert.deepEqual(readPackedJson(carrier), canonical);
    }
    const project = JSON.parse(
      fs.readFileSync(path.join(directory, "project.config.json"), "utf8"),
    );
    const sourceProject = JSON.parse(
      fs.readFileSync(
        path.join(root, "web/mobile/project.config.json"),
        "utf8",
      ),
    );
    assert.match(sourceProject.appid, /^wx[0-9a-fA-F]{16}$/);
    const expectedAppId = process.env.WECHAT_APP_ID ?? sourceProject.appid;
    assert.match(expectedAppId, /^wx[0-9a-fA-F]{16}$/);
    assert.deepEqual(
      project,
      { ...sourceProject, appid: expectedAppId },
      "WeChat project uses the declared source and explicit deployment AppID",
    );
    assert.equal(project.compileType, "miniprogram");
    assert.equal(project.miniprogramRoot, "./");
    assert.equal(project.setting.es6, false, "Taro owns syntax transformation");
    assert.equal(
      project.setting.minified,
      false,
      "Taro owns JavaScript minification",
    );
  } else {
    for (const file of files.filter((file) => file.endsWith(".js"))) {
      assert(
        !fs.readFileSync(file, "utf8").includes(retiredPlantingRoute),
        `Retired planting route in ${path.relative(directory, file)}`,
      );
    }
    const dataDirectory = path.join(directory, h5DataDirectory);
    const releaseId = readH5BuildId(directory);
    const deliveredFiles = Object.entries(datasets).map(
      ([name, contract]) =>
        name + (contract.h5 === "packed" ? ".packed.json" : ".json"),
    );
    assert.deepEqual(
      walk(dataDirectory)
        .map((file) => path.relative(dataDirectory, file).replace(/\\/g, "/"))
        .sort(),
      [...deliveredFiles, ...artisanDetails.map(({ file }) => file)].sort(),
    );
    for (const { file, bytes } of artisanDetails) {
      assert.deepEqual(fs.readFileSync(path.join(dataDirectory, file)), bytes);
    }
    for (const [name, contract] of Object.entries(datasets)) {
      const standard = JSON.parse(
        fs.readFileSync(path.join(base, "data", name + ".json"), "utf8"),
      );
      const file = name + (contract.h5 === "packed" ? ".packed.json" : ".json");
      const shipped = JSON.parse(
        fs.readFileSync(path.join(dataDirectory, file), "utf8"),
      );
      const decoded =
        contract.h5 === "packed" ? readPackedJson(shipped) : shipped;
      assert(
        !Object.hasOwn(decoded, "schemaVersion"),
        `H5 ships a single current structure: ${name}`,
      );
      if (name === "livestock-planning") {
        for (const profile of Object.values(decoded.profiles)) {
          assert(!Object.hasOwn(profile.pigPlanning, "schemaVersion"));
        }
      }
      assert.deepEqual(decoded, standard, `H5 payload: ${name}`);
    }
    const javascript = files
      .filter((file) => file.endsWith(".js"))
      .map((file) => fs.readFileSync(file, "utf8"));
    assert(
      javascript.some((source) => source.includes("./static/data/")),
      "H5 JS fetches from the stable data directory",
    );
    assert(
      javascript.every((source) => !source.includes(releaseId)),
      "The H5 build identity is reserved for receipts",
    );
    assert(
      javascript.every((source) => !source.includes(fishCarrier.data)),
      "H5 fetches fish facts on demand",
    );
    result.h5Delivery = {
      releaseId,
      datasets: deliveredFiles.length,
      artisanDetails: artisanDetails.length,
    };
    const html = fs.readFileSync(path.join(directory, "index.html"), "utf8");
    const entry = html.match(/<script\b[^>]*\bsrc="\.\/([^"]+\.js)"/);
    assert(entry, "The H5 index loads its JavaScript entry");
    const entrySource = fs.readFileSync(path.join(directory, entry[1]), "utf8");
    for (const page of plantingPages) {
      assert(
        entrySource.includes(`"planting/${page}"`),
        `The H5 entry declares planting/${page}`,
      );
    }
    for (const match of html.matchAll(/(?:src|href)="\.\/([^"#]+)"/g)) {
      assert.ok(fs.existsSync(path.join(directory, match[1])), match[1]);
    }
  }
  result.targets[target] = {
    status: "passed",
    files: files.length,
    bytes: files.reduce((sum, file) => sum + fs.statSync(file).size, 0),
    icons,
    cropIcons: cropIcons.size,
    forageIcons: forageIcons.size,
    equipmentIcons: equipmentIcons.size,
    artisanIcons: artisanIcons.size,
    plantIcons: plantIcons.size,
    cookingIcons: checkedCookingIcons.size,
    monsterIcons: checkedMonsterIcons.size,
    animalIcons: new Set(
      Object.values(animals.profiles)
        .flatMap((profile) =>
          [...profile.animals, ...profile.products].map(
            (entity) => entity.icon,
          ),
        )
        .filter(Boolean),
    ).size,
    detailIcons: Object.keys(detailSizes).length,
    catalogueIcons: Object.keys(catalogueIcons.icons).length,
    catalogueIconBytes,
  };
}
const output = path.join(
  root,
  temporaryH5
    ? ".build/mobile/h5/validation/mobile-h5-temporary-acceptance.json"
    : temporaryWeapp
      ? ".build/mobile/weapp/validation/mobile-weapp-temporary-acceptance.json"
      : ".build/mobile/validation/mobile-artifacts.json",
);
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));
