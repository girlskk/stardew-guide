import { prepareMobileData } from "./mobile/prepare-data.mjs";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeCatalogueIcons } from "./mobile-catalogue-icons.mjs";
import { readPublicUiIcons } from "./public-icons.mjs";
import {
  h5TemporaryDirectory,
  publishMobileProduct,
  verifyWeappProject,
  weappTemporaryDirectory,
} from "./mobile-output.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const app = path.join(root, "web/mobile");
const inputs = path.join(root, ".build/mobile/inputs/current");
const [command, target, option, extra] = process.argv.slice(2);
const planningNames = Object.keys(
  JSON.parse(readFileSync(path.join(app, "planning-data.json"), "utf8")),
);
const planningCarriers = planningNames.map((name) => `${name}.packed.json`);
const datasets = JSON.parse(
  readFileSync(path.join(app, "datasets.json"), "utf8"),
);
const weappAssetRoots = Object.entries(
  JSON.parse(readFileSync(path.join(app, "weapp-asset-roots.json"), "utf8")),
);
const datasetFile = (name, format) =>
  `${name}${format === "packed" ? ".packed" : ""}.json`;
const weappArtisanPackages = "artisan-weapp-detail-packages.json";

function run(binary, args, cwd = root, env = {}) {
  const result = spawnSync(binary, args, {
    cwd,
    stdio: "inherit",
    env: { ...process.env, ...env },
  });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}
const node = (args, cwd = root, env = {}) =>
  run(process.execPath, args, cwd, env);

function wechatProjectConfiguration() {
  const source = path.join(app, "project.config.json");
  const project = JSON.parse(readFileSync(source, "utf8"));
  const validAppId = (value) =>
    typeof value === "string" && /^wx[0-9a-fA-F]{16}$/.test(value);
  if (
    !project ||
    typeof project !== "object" ||
    Array.isArray(project) ||
    !validAppId(project.appid) ||
    typeof project.description !== "string" ||
    !project.description.trim() ||
    typeof project.projectname !== "string" ||
    !project.projectname.trim() ||
    project.compileType !== "miniprogram" ||
    project.miniprogramRoot !== "./" ||
    project.setting?.es6 !== false ||
    project.setting?.minified !== false ||
    project.setting?.urlCheck !== true
  ) {
    throw new Error("Invalid WeChat source configuration: " + source);
  }
  const appid = process.env.WECHAT_APP_ID ?? project.appid;
  if (!validAppId(appid)) {
    throw new Error(
      "WECHAT_APP_ID must be wx followed by 16 hexadecimal digits",
    );
  }
  return { ...project, appid };
}

function requireBuildData() {
  const files = ["artisan.json"];
  for (const [name, definition] of Object.entries(datasets)) {
    if (name !== "artisan-index" && name !== "honey-index") {
      files.push(
        datasetFile(name, "json"),
        datasetFile(name, definition.h5),
        datasetFile(name, definition.weapp),
      );
    }
  }
  if (!files.every((file) => existsSync(path.join(inputs, "data", file)))) {
    throw new Error("Generate current facts first: npm run mobile:data");
  }
}

function checkTypes(args = []) {
  node([
    "node_modules/@typescript/native/bin/tsc",
    "-p",
    "web/mobile/tsconfig.json",
    "--noEmit",
    ...args,
  ]);
}

async function prepareMobile() {
  const catalogueIconIds = await prepareMobileData(root);
  checkTypes();
  return catalogueIconIds;
}

async function installWeappArtisanPackages(directory) {
  const data = path.join(inputs, "data");
  const dedicatedRoots = new Map(
    Object.entries(
      JSON.parse(readFileSync(path.join(data, weappArtisanPackages), "utf8")),
    ),
  );
  const detailPaths = JSON.parse(
    readFileSync(path.join(data, "artisan-detail-index.json"), "utf8"),
  );
  const appPath = path.join(directory, "app.json");
  const config = JSON.parse(readFileSync(appPath, "utf8"));
  const registered = new Set();
  for (const name of Object.values(detailPaths)) {
    const key = /^(?:artisan|honey)-detail\/([A-Za-z0-9_-]+)$/.exec(name)?.[1];
    const dedicated = dedicatedRoots.has(name);
    const root = dedicated
      ? dedicatedRoots.get(name)
      : "artisan-product-shared";
    if (!key || (dedicated && root !== `artisan-product-${key}`)) {
      throw new Error(`Invalid WeChat artisan detail package: ${name}`);
    }
    dedicatedRoots.delete(name);
    const moduleDirectory = path.join(directory, root);
    if (!registered.has(root)) {
      await mkdir(moduleDirectory);
      config.subPackages.push({ root, pages: [] });
      registered.add(root);
    }
    const carrier = readFileSync(
      path.join(data, `${name}.packed.json`),
      "utf8",
    );
    // Native require.async loads a CommonJS module from an ordinary subpackage.
    await writeFile(
      path.join(moduleDirectory, dedicated ? "detail.js" : `${key}.js`),
      `module.exports = ${carrier};\n`,
      { flag: "wx" },
    );
  }
  if (dedicatedRoots.size) {
    throw new Error("WeChat artisan detail package has no current product");
  }
  await writeFile(appPath, JSON.stringify(config, null, 2) + "\n");
}

async function buildTarget(
  target,
  project,
  catalogueIconIds,
  temporary = false,
) {
  const cli = path.join(root, "node_modules/@tarojs/cli/bin/taro");
  const h5 = target === "h5";
  const id = randomUUID();
  const directory = h5
    ? h5TemporaryDirectory(root, id)
    : weappTemporaryDirectory(root, id);
  await mkdir(path.dirname(directory), { recursive: true });
  await mkdir(directory);
  node([cli, "build", "--type", target], app, {
    NODE_ENV: "production",
    STARDEW_MOBILE_BUILD_ID: id,
  });
  await writeCatalogueIcons(root, directory, catalogueIconIds);
  if (h5) {
    const dataDirectory = path.join(directory, "static/data");
    await mkdir(dataDirectory, { recursive: true });
    for (const [name, definition] of Object.entries(datasets)) {
      const file = datasetFile(name, definition.h5);
      await copyFile(
        path.join(inputs, "data", file),
        path.join(dataDirectory, file),
      );
    }
    const detailIndex = JSON.parse(
      readFileSync(path.join(inputs, "data/artisan-detail-index.json"), "utf8"),
    );
    for (const name of Object.values(detailIndex)) {
      const file = `${name}.packed.json`;
      const destination = path.join(dataDirectory, file);
      await mkdir(path.dirname(destination), { recursive: true });
      await copyFile(path.join(inputs, "data", file), destination);
    }
    await writeFile(
      path.join(directory, "data-release.json"),
      JSON.stringify({ id }),
    );
  } else {
    await installWeappArtisanPackages(directory);
  }
  // 只复制本次构建的数据生产者声明的原生图像路径。
  const facts = JSON.parse(
    readFileSync(path.join(inputs, "data/catalogue.json"), "utf8"),
  );
  const crops = JSON.parse(
    readFileSync(path.join(inputs, "data/crops.json"), "utf8"),
  );
  const forage = JSON.parse(
    readFileSync(path.join(inputs, "data/forage.json"), "utf8"),
  );
  const equipment = JSON.parse(
    readFileSync(path.join(inputs, "data/equipment.json"), "utf8"),
  );
  // 图像路径和花蜜标记直接保存在已通过预检的索引资料中。
  const { profiles: artisanProfiles } = JSON.parse(
    readFileSync(path.join(inputs, "data/artisan.json"), "utf8"),
  );
  const plants = JSON.parse(
    readFileSync(path.join(inputs, "data/plants.json"), "utf8"),
  );
  const devices = JSON.parse(
    readFileSync(path.join(inputs, "data/devices.json"), "utf8"),
  );
  const animals = JSON.parse(
    readFileSync(path.join(inputs, "data/animals.json"), "utf8"),
  );
  const cooking = JSON.parse(
    readFileSync(path.join(inputs, "data/cooking.json"), "utf8"),
  );
  const monsters = JSON.parse(
    readFileSync(path.join(inputs, "data/monsters.json"), "utf8"),
  );
  const icons = new Set(
    Object.values(facts.profiles).flatMap((profile) =>
      profile.fish.map((fish) => fish.icon),
    ),
  );
  const cropRecords = [
    ...Object.values(crops.profiles).flatMap((profile) => profile.crops),
    ...crops.cropAlternatives.map(({ crop }) => crop),
  ];
  for (const crop of cropRecords) {
    if (crop.icon) {
      icons.add(crop.icon);
    }
    for (const planting of crop.plantings) {
      if (planting.seed.icon) {
        icons.add(planting.seed.icon);
      }
    }
  }
  for (const profile of Object.values(forage.profiles)) {
    for (const item of profile.items) {
      if (item.icon) {
        icons.add(item.icon);
      }
    }
  }
  for (const profile of Object.values(equipment.profiles)) {
    for (const item of profile.items) {
      if (item.icon) {
        icons.add(item.icon);
      }
    }
  }
  for (const profile of Object.values(artisanProfiles)) {
    for (const item of profile.items) {
      if (item.icon) {
        icons.add(item.icon);
      }
    }
    for (const item of profile.references) {
      if (item.icon) {
        icons.add(item.icon);
      }
    }
  }
  const artisanIconRoots = new Map();
  for (const profile of Object.values(artisanProfiles)) {
    for (const item of profile.items) {
      if (!item.icon) {
        continue;
      }
      const roots = artisanIconRoots.get(item.icon) ?? new Set();
      roots.add("artisan");
      if (item.honey) {
        roots.add("honey");
      }
      artisanIconRoots.set(item.icon, roots);
    }
  }
  for (const profile of Object.values(plants.profiles)) {
    for (const item of [...profile.items, ...profile.plants]) {
      if (item.icon) {
        icons.add(item.icon);
      }
    }
  }
  for (const profile of Object.values(devices.profiles)) {
    for (const device of profile.devices) {
      if (device.icon) {
        icons.add(device.icon);
      }
    }
  }
  for (const profile of Object.values(animals.profiles)) {
    for (const item of [...profile.animals, ...profile.products]) {
      if (item.icon) {
        icons.add(item.icon);
      }
    }
  }
  for (const profile of Object.values(cooking.profiles)) {
    for (const item of [...profile.items, ...profile.ingredients]) {
      if (item.icon) {
        icons.add(item.icon);
      }
    }
  }
  for (const item of monsters.items) {
    if (item.icon) {
      icons.add(item.icon);
    }
  }
  for (const icon of icons) {
    if (
      typeof icon !== "string" ||
      !(
        /^(?:(?:equipment|devices|animals)\/(?:vanilla|modded)|(?:cooking|monsters)\/shared)\/[A-Za-z0-9_-]+\.png$/.test(
          icon,
        ) ||
        /^(?:fish|crops|forage|artisan|plants)\/(?:vanilla|modded)\/[A-Za-z0-9_.%~-]+\.png$/.test(
          icon,
        )
      ) ||
      icon.includes("..")
    ) {
      throw new Error("Invalid current image path");
    }
    const domainRoot = weappAssetRoots.find(([prefix]) =>
      icon.startsWith(prefix),
    )?.[1];
    const assetRoots =
      target === "h5"
        ? ["static/assets"]
        : icon.startsWith("artisan/")
          ? ["artisandetail", ...(artisanIconRoots.get(icon) ?? [])].map(
              (name) => `${name}/static/assets`,
            )
          : [domainRoot ? `${domainRoot}/static/assets` : "static/assets"];
    for (const assetRoot of assetRoots) {
      const destination = path.join(directory, assetRoot, icon);
      await mkdir(path.dirname(destination), { recursive: true });
      await copyFile(path.join(inputs, "assets", icon), destination);
    }
  }
  const codecLicense = path.join(directory, "static/licenses", "fflate.txt");
  await mkdir(path.dirname(codecLicense), { recursive: true });
  await copyFile(path.join(root, "node_modules/fflate/LICENSE"), codecLicense);
  // 详情共用主包中这六个已有证据的界面精灵图。
  const detailIcons = { icons: readPublicUiIcons(root, "detail") };
  const detailSizes = {
    silver: 8,
    gold: 8,
    iridium: 8,
    coin: 16,
    energy: 10,
    health: 10,
  };
  if (
    Object.keys(detailIcons.icons).sort().join() !==
    Object.keys(detailSizes).sort().join()
  ) {
    throw new Error("Current native detail UI icon evidence required");
  }
  for (const [identity, size] of Object.entries(detailSizes)) {
    const entry = detailIcons.icons[identity];
    if (
      entry.icon !== `ui/detail/${identity}.png` ||
      !entry.sourceRefs?.length ||
      !entry.dataUrl.startsWith("data:image/png;base64,") ||
      entry.sourceRect[2] !== size ||
      entry.sourceRect[3] !== size
    ) {
      throw new Error(`Invalid native detail icon: ${identity}`);
    }
    const bytes = Buffer.from(
      entry.dataUrl.slice("data:image/png;base64,".length),
      "base64",
    );
    if (
      bytes.length < 24 ||
      bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
      bytes.readUInt32BE(16) !== size ||
      bytes.readUInt32BE(20) !== size
    ) {
      throw new Error(`Invalid native detail PNG: ${identity}`);
    }
    const destination = path.join(directory, "static/assets", entry.icon);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, bytes);
  }
  if (target === "weapp") {
    await writeFile(
      path.join(directory, "project.config.json"),
      JSON.stringify(project, null, 2),
    );
    await writeFile(
      path.join(directory, "weapp-build.json"),
      JSON.stringify({ id }) + "\n",
      {
        flag: "wx",
      },
    );
  }
  if (h5) {
    node([
      "tests/integration/check-mobile-artifacts.cjs",
      "--h5-temp-build",
      id,
    ]);
  } else if (temporary) {
    verifyWeappProject(directory);
  }
  const product = temporary
    ? directory
    : await publishMobileProduct(root, target, id);
  console.log(`${h5 ? "Mobile H5" : "WeChat project"}: ${product}`);
}

async function checkMobile() {
  node([
    "node_modules/eslint/bin/eslint.js",
    "--config",
    "tools/mobile-eslint.config.mjs",
    "web/core",
    "web/mobile/src",
    "web/mobile/config",
    "tools/mobile",
  ]);
  node([
    "node_modules/prettier/bin/prettier.cjs",
    "--check",
    "web/core/**/*.ts",
    "web/mobile/**/*.{ts,tsx,scss,json}",
    "tools/mobile.mjs",
    "tools/mobile-output.mjs",
    "tools/mobile-catalogue-icons.mjs",
    "tools/public-icons.mjs",
    "tools/mobile/*.{mjs,ts}",
    "tools/mobile-eslint.config.mjs",
  ]);
  const { build } = await import("esbuild");
  const tests = path.join(root, ".build/tests/mobile");
  const testEntries = {
    "model.test": "tests/model/mobile/suite.ts",
    "preferences.test": "tests/model/mobile/preferences.test.cjs",
    "generated-data.test": "tests/integration/mobile/suite.ts",
  };
  await build({
    absWorkingDir: root,
    entryPoints: testEntries,
    outdir: tests,
    outExtension: { ".js": ".cjs" },
    bundle: true,
    platform: "node",
    format: "cjs",
  });
  node([
    "--test",
    ...Object.keys(testEntries).map((name) => path.join(tests, name + ".cjs")),
  ]);
  const receipt = path.join(
    root,
    ".build/mobile/validation/mobile-quality.json",
  );
  await mkdir(path.dirname(receipt), { recursive: true });
  await writeFile(
    receipt,
    JSON.stringify(
      {
        runId: randomUUID(),
        status: "passed",
        checks: [
          "typescript",
          "eslint",
          "prettier",
          "model",
          "preferences",
          "generated-data",
        ],
        data: [
          ".build/mobile/inputs/current/data/catalogue.json",
          ".build/mobile/inputs/current/data/crops.json",
          ".build/mobile/inputs/current/data/forage.json",
          ".build/mobile/inputs/current/data/equipment.json",
          ".build/mobile/inputs/current/data/equipment.packed.json",
          ".build/mobile/inputs/current/data/artisan.json",
          ".build/mobile/inputs/current/data/artisan-index.packed.json",
          ".build/mobile/inputs/current/data/honey-index.packed.json",
          ".build/mobile/inputs/current/data/artisan-detail-index.json",
          `.build/mobile/inputs/current/data/${weappArtisanPackages}`,
          ".build/mobile/inputs/current/data/plants.json",
          ".build/mobile/inputs/current/data/devices.json",
          ".build/mobile/inputs/current/data/animals.json",
          ".build/mobile/inputs/current/data/cooking.json",
          ".build/mobile/inputs/current/data/monsters.json",
          ".build/mobile/inputs/current/data/monsters.packed.json",
          ".build/mobile/inputs/current/data/monster-rewards.json",
          ".build/mobile/inputs/current/data/monster-rewards.packed.json",
          ...planningCarriers.map(
            (file) => `.build/mobile/inputs/current/data/${file}`,
          ),
        ],
      },
      null,
      2,
    ),
  );
}

if (command === "build") {
  if (target !== "h5" && target !== "weapp") {
    throw new Error("Target must be h5 or weapp");
  }
  if (extra || (option && option !== "--tmp")) {
    throw new Error("Expected build h5|weapp [--tmp]");
  }
  const project = target === "weapp" ? wechatProjectConfiguration() : null;
  requireBuildData();
  const catalogueIconIds = await prepareMobile();
  await buildTarget(target, project, catalogueIconIds, option === "--tmp");
} else if (command === "batch") {
  const project = wechatProjectConfiguration();
  requireBuildData();
  const catalogueIconIds = await prepareMobile();
  await buildTarget("h5", null, catalogueIconIds);
  await buildTarget("weapp", project, catalogueIconIds);
  await checkMobile();
} else if (command === "typecheck") {
  checkTypes(process.argv.slice(3));
} else if (command === "check") {
  await prepareMobile();
  await checkMobile();
} else if (command === "preview") {
  const base = path.join(root, ".build/mobile/h5/current");
  if (!existsSync(path.join(base, "index.html"))) {
    throw new Error("Build H5 before preview");
  }
  const types = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript",
    ".css": "text/css",
    ".png": "image/png",
    ".json": "application/json",
    ".svg": "image/svg+xml",
  };
  createServer((request, response) => {
    let file;
    try {
      const relative = decodeURIComponent(
        new URL(request.url ?? "/", "http://localhost").pathname,
      );
      file = path.resolve(base, "." + relative);
      if (file !== base && !file.startsWith(base + path.sep)) {
        throw new Error("outside root");
      }
      if (statSync(file).isDirectory()) {
        file = path.join(file, "index.html");
      }
    } catch {
      response.writeHead(404).end("Not found");
      return;
    }
    if (!existsSync(file)) {
      response.writeHead(404).end("Not found");
      return;
    }
    response.writeHead(200, {
      "Content-Type": types[path.extname(file)] ?? "application/octet-stream",
    });
    createReadStream(file).pipe(response);
  }).listen(4173, "127.0.0.1", () =>
    console.log("Mobile H5: http://127.0.0.1:4173"),
  );
} else if (command === "versions") {
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  const validation = path.join(root, ".build/mobile/validation");
  await mkdir(validation, { recursive: true });
  await writeFile(
    path.join(validation, "mobile-toolchain.json"),
    JSON.stringify(
      {
        node: process.version,
        dependencies: pkg.dependencies,
        devDependencies: pkg.devDependencies,
      },
      null,
      2,
    ),
  );
} else {
  throw new Error(
    "Usage: node tools/mobile.mjs build h5|weapp [--tmp] / " +
      "batch / typecheck / check / preview / versions",
  );
}
