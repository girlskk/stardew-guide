/* Structural readback of the actual targets; this does not emulate WeChat. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { gunzipSync } = require("node:zlib");
const root = path.resolve(__dirname, "../..");
const base = path.join(root, ".build/mobile");
const data = JSON.parse(
  fs.readFileSync(path.join(base, "data/catalogue.json"), "utf8"),
);
const homeCounts = JSON.parse(
  fs.readFileSync(path.join(base, "data/catalogue-counts.json"), "utf8"),
);
const result = {
  targets: {},
  wechatRuntime: "not-checked: structural readback only",
};
const catalogueIcons = JSON.parse(
  fs.readFileSync(
    path.join(root, "data_sources/mobile-catalogue-icons-2026-11-08.json"),
    "utf8",
  ),
);
assert.equal(catalogueIcons.schemaVersion, 1);
assert.equal(catalogueIcons.sourceId, "mobile-catalogue-icons");
assert.equal(catalogueIcons.gameVersion, "1.6.15.24356");
const crops = JSON.parse(
  fs.readFileSync(path.join(base, "data/crops.json"), "utf8"),
);
const forage = JSON.parse(
  fs.readFileSync(path.join(base, "data/forage.json"), "utf8"),
);
const equipment = JSON.parse(
  fs.readFileSync(path.join(base, "data/equipment.json"), "utf8"),
);
assert.equal(equipment.schemaVersion, 3);
const artisan = JSON.parse(
  fs.readFileSync(path.join(base, "data/artisan.json"), "utf8"),
);
assert.equal(artisan.schemaVersion, 2);
for (const profile of Object.values(artisan.profiles))
  for (const item of profile.items) assert.equal(typeof item.honey, "boolean");
const artisanCarrier = JSON.parse(
  fs.readFileSync(path.join(base, "data/artisan.packed.json"), "utf8"),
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
const animalEvidence = JSON.parse(
  fs.readFileSync(
    path.join(root, "data_sources/mobile-animal-icons-2026-11-08.json"),
    "utf8",
  ),
);
const deviceEvidence = JSON.parse(
  fs.readFileSync(
    path.join(root, "data_sources/mobile-device-icons-2026-11-08.json"),
    "utf8",
  ),
);
for (const profile of Object.values(devices.profiles)) {
  const ids = new Set(profile.devices.map((device) => device.id));
  for (const branch of artisan.profiles[profile.profile].branches)
    assert(
      ids.has(branch.machineId),
      "Linked artisan machine exists: " + branch.machineId,
    );
}
const plantEvidence = JSON.parse(
  fs.readFileSync(
    path.join(root, "data_sources/mobile-plants-icons-2026-11-08.json"),
    "utf8",
  ),
);
function readArtisanCarrier(carrier) {
  assert.deepEqual(Object.keys(carrier).sort(), [
    "data",
    "encoding",
    "jsonBytes",
    "schemaVersion",
  ]);
  assert.equal(carrier.schemaVersion, 1);
  assert.equal(carrier.encoding, "gzip-base64");
  const decoded = gunzipSync(Buffer.from(carrier.data, "base64"));
  assert.equal(decoded.length, carrier.jsonBytes);
  return JSON.parse(decoded.toString("utf8"));
}
assert.deepEqual(readArtisanCarrier(artisanCarrier), artisan);
const equipmentEvidence = JSON.parse(
  fs.readFileSync(
    path.join(root, "data_sources/mobile-equipment-icons-2026-11-08.json"),
    "utf8",
  ),
);
const detailIcons = JSON.parse(
  fs.readFileSync(
    path.join(root, "data_sources/mobile-detail-icons-2026-11-08.json"),
    "utf8",
  ),
);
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
for (const target of ["h5", "weapp"]) {
  const directory = path.join(base, target);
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
          !/^(crop|forage|equipment|artisan|plants|devices|animals)\//.test(
            path.relative(directory, file).replace(/\\/g, "/"),
          )),
    )
    .some((file) => {
      const source = fs.readFileSync(file, "utf8");
      return (
        source.includes(JSON.stringify(homeCounts.rows)) &&
        source.includes(JSON.stringify(homeCounts.modIds)) &&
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
          ? "artisan/fflate.txt"
          : "static/licenses/fflate.txt",
      ),
    ),
    fs.readFileSync(path.join(root, "node_modules/fflate/LICENSE")),
  );
  let icons = 0;
  for (const profile of Object.values(data.profiles))
    for (const fish of profile.fish) {
      const file = path.join(directory, "static/assets", fish.icon);
      const bytes = fs.readFileSync(file);
      assert.equal(bytes.readUInt32BE(16), 16);
      assert.equal(bytes.readUInt32BE(20), 16);
      icons++;
    }
  const cropIcons = new Set(
    Object.values(crops.profiles)
      .flatMap((profile) =>
        profile.crops.flatMap((crop) => [
          crop.icon,
          ...crop.plantings.map((planting) => planting.seed.icon),
        ]),
      )
      .filter(Boolean),
  );
  for (const icon of cropIcons) {
    const bytes = fs.readFileSync(
      path.join(
        directory,
        target === "weapp" ? "crop/static/assets" : "static/assets",
        icon,
      ),
    );
    assert.equal(bytes.readUInt32BE(16), 16);
    assert.equal(bytes.readUInt32BE(20), 16);
  }
  const forageIcons = new Set(
    Object.values(forage.profiles)
      .flatMap((profile) => profile.items.map((item) => item.icon))
      .filter(Boolean),
  );
  for (const icon of forageIcons) {
    const bytes = fs.readFileSync(
      path.join(
        directory,
        target === "weapp" ? "forage/static/assets" : "static/assets",
        icon,
      ),
    );
    assert.equal(bytes.readUInt32BE(16), 16);
    assert.equal(bytes.readUInt32BE(20), 16);
  }
  const equipmentIcons = new Set(
    Object.values(equipment.profiles)
      .flatMap((profile) => profile.items.map((item) => item.icon))
      .filter(Boolean),
  );
  for (const profile of Object.values(equipment.profiles))
    for (const item of profile.items) {
      if (!item.icon) continue;
      const entry = equipmentEvidence.profiles[profile.profile].items[item.id];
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
  const artisanIcons = new Set(
    Object.values(artisan.profiles)
      .flatMap((profile) =>
        [...profile.items, ...profile.references].map((item) => item.icon),
      )
      .filter(Boolean),
  );
  const plantIcons = new Set();
  for (const profile of Object.values(plants.profiles)) {
    for (const entity of [...profile.items, ...profile.plants]) {
      if (!entity.icon) continue;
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
        fs.readFileSync(path.join(base, "static/assets", entity.icon)),
      );
      const iconItemId =
        "seedItemIds" in entity ? entity.seedItemIds[0] : entity.id;
      assert(iconItemId, entity.id);
      const evidence =
        plantEvidence.profiles[profile.profile].items[iconItemId];
      assert(evidence && evidence.sourceRefs.length, entity.id);
      assert.deepEqual(
        bytes,
        Buffer.from(evidence.dataUrl.split(",")[1], "base64"),
        entity.id,
      );
    }
  }
  for (const icon of artisanIcons) {
    assert(icon.startsWith("artisan/"));
    const bytes = fs.readFileSync(
      path.join(
        directory,
        target === "weapp" ? "artisan/static/assets" : "static/assets",
        icon,
      ),
    );
    assert.equal(bytes.readUInt32BE(16), 16);
    assert.equal(bytes.readUInt32BE(20), 16);
    assert.deepEqual(
      bytes,
      fs.readFileSync(path.join(base, "static/assets", icon)),
    );
  }
  for (const profile of Object.values(devices.profiles)) {
    for (const device of profile.devices) {
      assert(device.icon, device.id);
      const bytes = fs.readFileSync(
        path.join(
          directory,
          target === "weapp" ? "devices/static/assets" : "static/assets",
          device.icon,
        ),
      );
      const evidence =
        deviceEvidence.profiles[profile.profile].items[device.id];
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
      assert(entity.icon, entity.id);
      const evidence =
        animalEvidence.profiles[profile.profile].items[entity.id];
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
  if (target === "weapp") {
    const config = JSON.parse(
      fs.readFileSync(path.join(directory, "app.json"), "utf8"),
    );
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
    assert.deepEqual(config.subPackages, [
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
        pages: ["pages/list/index", "pages/item/index", "pages/trinkets/index"],
      },
      {
        root: "artisan",
        pages: [
          "pages/list/index",
          "pages/item/index",
          "pages/honey-list/index",
          "pages/honey/index",
        ],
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
    ]);
    const pages = [
      ...config.pages,
      ...config.subPackages.flatMap((pack) =>
        pack.pages.map((page) => `${pack.root}/${page}`),
      ),
    ];
    for (const page of pages)
      for (const extension of [".js", ".json", ".wxml"]) {
        assert.ok(
          fs.existsSync(path.join(directory, page + extension)),
          page + extension,
        );
      }
    for (const tab of config.tabBar.list) {
      assert.ok(config.pages.includes(tab.pagePath));
      for (const field of ["iconPath", "selectedIconPath"])
        assert.ok(fs.existsSync(path.join(directory, tab[field])), tab[field]);
    }
    const pageEntries = new Set(pages.map((page) => `${page}.js`));
    for (const file of files.filter((file) => file.endsWith(".js"))) {
      const source = fs.readFileSync(file, "utf8");
      const relative = path.relative(directory, file).split(path.sep).join("/");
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
        if (!match[1].startsWith(".")) continue;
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
    const subRoots = config.subPackages.map((pack) => pack.root + "/");
    const sizes = {
      main: 0,
      crop: 0,
      forage: 0,
      equipment: 0,
      artisan: 0,
      plants: 0,
      devices: 0,
      animals: 0,
    };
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
          if (!match[1].startsWith(".")) continue;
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
    for (const [pack, size] of Object.entries(sizes))
      assert(size < 2 * 1024 * 1024, `${pack} package exceeds 2 MiB: ${size}`);
    result.wechatPackageBytes = sizes;
    // Evaluate the shipped JSON module without invoking its loader or importing
    // any platform runtime. The namespace's default binding is the actual data.
    const plantModule = fs.readFileSync(
      path.join(directory, "plants/data.js"),
      "utf8",
    );
    const plantBinding = plantModule.match(
      /Object\.freeze\(Object\.defineProperty\(\{__proto__:null,default:([A-Za-z_$][\w$]*),profiles:/,
    )?.[1];
    assert(plantBinding, "Actual WeChat plants data namespace exists");
    const plantContext = vm.createContext({ require: () => ({}), exports: {} });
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
    const deviceContext = vm.createContext({
      require: () => ({}),
      exports: {},
    });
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
    const animalContext = vm.createContext({
      require: () => ({}),
      exports: {},
    });
    new vm.Script(
      animalModule + `;globalThis.actualAnimalFacts=${animalBinding};`,
    ).runInContext(animalContext, { timeout: 10000 });
    assert.deepEqual(
      JSON.parse(JSON.stringify(animalContext.actualAnimalFacts)),
      animals,
    );
    // Read the actual carrier embedded in the ordinary subpackage, not the
    // producer's unshipped JSON. Minification can rename keys' local bindings.
    const artisanSources = files
      .filter(
        (file) =>
          file.endsWith(".js") &&
          path
            .relative(directory, file)
            .replace(/\\/g, "/")
            .startsWith("artisan/"),
      )
      .map((file) => fs.readFileSync(file, "utf8"));
    const embedded = artisanSources.find((source) =>
      source.includes(artisanCarrier.data),
    );
    assert(
      embedded,
      "Actual WeChat artisan package carries the complete gzip frame",
    );
    assert.deepEqual(
      JSON.parse(
        gunzipSync(
          Buffer.from(
            embedded
              .match(/[A-Za-z0-9+/]{100,}={0,2}/g)
              .find((value) => value === artisanCarrier.data),
            "base64",
          ),
        ).toString("utf8"),
      ),
      artisan,
    );
    const project = JSON.parse(
      fs.readFileSync(path.join(directory, "project.config.json"), "utf8"),
    );
    assert.equal(project.compileType, "miniprogram");
    assert.equal(project.setting.es6, false, "Taro owns syntax transformation");
    assert.equal(
      project.setting.minified,
      false,
      "Taro owns JavaScript minification",
    );
  } else {
    assert.deepEqual(
      JSON.parse(
        fs.readFileSync(
          path.join(directory, "static/data/animals.json"),
          "utf8",
        ),
      ),
      animals,
    );
    assert.deepEqual(
      JSON.parse(
        fs.readFileSync(
          path.join(directory, "static/data/devices.json"),
          "utf8",
        ),
      ),
      devices,
    );
    assert.deepEqual(
      JSON.parse(
        fs.readFileSync(
          path.join(directory, "static/data/plants.json"),
          "utf8",
        ),
      ),
      plants,
    );
    assert.deepEqual(
      readArtisanCarrier(
        JSON.parse(
          fs.readFileSync(
            path.join(directory, "static/data/artisan.packed.json"),
            "utf8",
          ),
        ),
      ),
      artisan,
    );
    assert(
      !fs.existsSync(path.join(directory, "static/data/artisan.json")),
      "H5 ships only the compressed carrier",
    );
    assert.deepEqual(
      JSON.parse(
        fs.readFileSync(
          path.join(directory, "static/data/equipment.json"),
          "utf8",
        ),
      ),
      equipment,
    );
    assert.deepEqual(
      JSON.parse(
        fs.readFileSync(
          path.join(directory, "static/data/forage.json"),
          "utf8",
        ),
      ),
      forage,
    );
    assert.deepEqual(
      JSON.parse(
        fs.readFileSync(path.join(directory, "static/data/crops.json"), "utf8"),
      ),
      crops,
    );
    const html = fs.readFileSync(path.join(directory, "index.html"), "utf8");
    for (const match of html.matchAll(/(?:src|href)="\.\/([^"#]+)"/g))
      assert.ok(fs.existsSync(path.join(directory, match[1])), match[1]);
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
const output = path.join(root, "outputs/checks/current/mobile-artifacts.json");
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));
