import { writeCatalogueCounts } from "./mobile-catalogue-counts.mjs";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeCatalogueIcons } from "./mobile-catalogue-icons.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const app = path.join(root, "web/mobile");
const output = path.join(root, ".build/mobile");
const [command, target] = process.argv.slice(2);

function run(binary, args, cwd = root, env = {}) {
  const result = spawnSync(binary, args, {
    cwd,
    stdio: "inherit",
    env: { ...process.env, ...env },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
const node = (args, cwd = root, env = {}) =>
  run(process.execPath, args, cwd, env);

if (command === "build") {
  if (target !== "h5" && target !== "weapp")
    throw new Error("Target must be h5 or weapp");
  if (
    ![
      "catalogue.json",
      "crops.json",
      "forage.json",
      "equipment.json",
      "artisan.json",
      "artisan.packed.json",
      "plants.json",
      "devices.json",
      "animals.json",
    ].every((file) => existsSync(path.join(output, "data", file)))
  ) {
    throw new Error("Generate current facts first: npm run mobile:data");
  }
  await writeCatalogueCounts(root);
  node([
    "node_modules/typescript/bin/tsc",
    "-p",
    "web/mobile/tsconfig.json",
    "--noEmit",
  ]);
  const cli = path.join(root, "node_modules/@tarojs/cli/bin/taro");
  node([cli, "build", "--type", target], app, { NODE_ENV: "production" });
  await writeCatalogueIcons(root, path.join(output, target));
  if (target === "h5") {
    await mkdir(path.join(output, target, "static/data"), { recursive: true });
    for (const file of [
      "crops.json",
      "forage.json",
      "equipment.json",
      "artisan.packed.json",
      "plants.json",
      "devices.json",
      "animals.json",
    ])
      await copyFile(
        path.join(output, "data", file),
        path.join(output, target, "static/data", file),
      );
  }
  // Copy only the native image paths declared by this build's data producer.
  const facts = JSON.parse(
    readFileSync(path.join(output, "data/catalogue.json"), "utf8"),
  );
  const crops = JSON.parse(
    readFileSync(path.join(output, "data/crops.json"), "utf8"),
  );
  const forage = JSON.parse(
    readFileSync(path.join(output, "data/forage.json"), "utf8"),
  );
  const equipment = JSON.parse(
    readFileSync(path.join(output, "data/equipment.json"), "utf8"),
  );
  const artisan = JSON.parse(
    readFileSync(path.join(output, "data/artisan.json"), "utf8"),
  );
  const plants = JSON.parse(
    readFileSync(path.join(output, "data/plants.json"), "utf8"),
  );
  const devices = JSON.parse(
    readFileSync(path.join(output, "data/devices.json"), "utf8"),
  );
  const animals = JSON.parse(
    readFileSync(path.join(output, "data/animals.json"), "utf8"),
  );
  const icons = new Set(
    Object.values(facts.profiles).flatMap((profile) =>
      profile.fish.map((fish) => fish.icon),
    ),
  );
  for (const profile of Object.values(crops.profiles)) {
    for (const crop of profile.crops) {
      if (crop.icon) icons.add(crop.icon);
      for (const planting of crop.plantings)
        if (planting.seed.icon) icons.add(planting.seed.icon);
    }
  }
  for (const profile of Object.values(forage.profiles))
    for (const item of profile.items) if (item.icon) icons.add(item.icon);
  for (const profile of Object.values(equipment.profiles))
    for (const item of profile.items) if (item.icon) icons.add(item.icon);
  for (const profile of Object.values(artisan.profiles)) {
    for (const item of profile.items) if (item.icon) icons.add(item.icon);
    for (const item of profile.references) if (item.icon) icons.add(item.icon);
  }
  for (const profile of Object.values(plants.profiles))
    for (const item of [...profile.items, ...profile.plants])
      if (item.icon) icons.add(item.icon);
  for (const profile of Object.values(devices.profiles))
    for (const device of profile.devices)
      if (device.icon) icons.add(device.icon);
  for (const profile of Object.values(animals.profiles))
    for (const item of [...profile.animals, ...profile.products])
      if (item.icon) icons.add(item.icon);
  for (const icon of icons) {
    if (
      typeof icon !== "string" ||
      !/^(fish|crops|forage|equipment|artisan|plants|devices|animals)\/(vanilla|modded)\/[A-Za-z0-9_.%~-]+\.png$/.test(
        icon,
      ) ||
      icon.includes("..")
    )
      throw new Error("Invalid current image path");
    const domainRoot = icon.startsWith("crops/")
      ? "crop/"
      : icon.startsWith("forage/")
        ? "forage/"
        : icon.startsWith("equipment/")
          ? "equipment/"
          : icon.startsWith("artisan/")
            ? "artisan/"
            : icon.startsWith("plants/")
              ? "plants/"
              : icon.startsWith("devices/")
                ? "devices/"
                : icon.startsWith("animals/")
                  ? "animals/"
                  : "";
    const assetRoot = `${target === "weapp" ? domainRoot : ""}static/assets`;
    const destination = path.join(output, target, assetRoot, icon);
    await mkdir(path.dirname(destination), { recursive: true });
    await copyFile(path.join(output, "static/assets", icon), destination);
  }
  const codecLicense = path.join(
    output,
    target,
    target === "weapp" ? "artisan" : "static/licenses",
    "fflate.txt",
  );
  await mkdir(path.dirname(codecLicense), { recursive: true });
  await copyFile(path.join(root, "node_modules/fflate/LICENSE"), codecLicense);
  // Details share these six evidenced UI sprites in the main package.
  const detailIcons = JSON.parse(
    readFileSync(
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
  if (
    detailIcons.schemaVersion !== 1 ||
    detailIcons.sourceId !== "mobile-detail-icons" ||
    detailIcons.gameVersion !== "1.6.15.24356" ||
    Object.keys(detailIcons.icons).sort().join() !==
      Object.keys(detailSizes).sort().join()
  )
    throw new Error("Current native detail UI icon evidence required");
  for (const [identity, size] of Object.entries(detailSizes)) {
    const entry = detailIcons.icons[identity];
    if (
      entry.icon !== `ui/detail/${identity}.png` ||
      !entry.sourceRefs?.length ||
      !entry.dataUrl.startsWith("data:image/png;base64,") ||
      entry.sourceRect[2] !== size ||
      entry.sourceRect[3] !== size
    )
      throw new Error(`Invalid native detail icon: ${identity}`);
    const bytes = Buffer.from(
      entry.dataUrl.slice("data:image/png;base64,".length),
      "base64",
    );
    if (
      bytes.length < 24 ||
      bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
      bytes.readUInt32BE(16) !== size ||
      bytes.readUInt32BE(20) !== size
    )
      throw new Error(`Invalid native detail PNG: ${identity}`);
    const destination = path.join(output, target, "static/assets", entry.icon);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, bytes);
  }
  if (target === "weapp") {
    await writeFile(
      path.join(output, "weapp/project.config.json"),
      JSON.stringify(
        {
          description: "星露谷独立手机端",
          projectname: "stardew-guide-mobile",
          appid: process.env.WECHAT_APP_ID || "touristappid",
          compileType: "miniprogram",
          miniprogramRoot: "./",
          setting: { es6: false, minified: false, urlCheck: true },
        },
        null,
        2,
      ),
    );
  }
} else if (command === "check") {
  await writeCatalogueCounts(root);
  node([
    "node_modules/typescript/bin/tsc",
    "-p",
    "web/mobile/tsconfig.json",
    "--noEmit",
  ]);
  node([
    "node_modules/eslint/bin/eslint.js",
    "--config",
    "tools/mobile-eslint.config.mjs",
    "web/core",
    "web/mobile/src",
    "web/mobile/config",
  ]);
  node([
    "node_modules/prettier/bin/prettier.cjs",
    "--check",
    "web/core/**/*.ts",
    "web/mobile/**/*.{ts,tsx,scss,json}",
    "tools/mobile.mjs",
    "tools/mobile-catalogue-icons.mjs",
    "tools/mobile-catalogue-counts.mjs",
    "tools/mobile-catalogue-counts.ts",
    "tools/mobile-eslint.config.mjs",
  ]);
  const { build } = await import("esbuild");
  const tests = path.join(output, "tests/core.test.cjs");
  await build({
    entryPoints: [path.join(root, "tests/mobile/core.test.ts")],
    outfile: tests,
    bundle: true,
    platform: "node",
    format: "cjs",
  });
  node(["--test", tests]);
  node(["tests/model/check-mobile-preferences.cjs"]);
  const receipt = path.join(root, "outputs/checks/current/mobile-quality.json");
  await mkdir(path.dirname(receipt), { recursive: true });
  await writeFile(
    receipt,
    JSON.stringify(
      {
        runId: randomUUID(),
        status: "passed",
        checks: ["typescript", "eslint", "prettier", "core", "preferences"],
        data: [
          ".build/mobile/data/catalogue.json",
          ".build/mobile/data/crops.json",
          ".build/mobile/data/forage.json",
          ".build/mobile/data/equipment.json",
          ".build/mobile/data/artisan.json",
          ".build/mobile/data/artisan.packed.json",
          ".build/mobile/data/plants.json",
          ".build/mobile/data/devices.json",
          ".build/mobile/data/animals.json",
        ],
      },
      null,
      2,
    ),
  );
} else if (command === "preview") {
  const base = path.join(output, "h5");
  if (!existsSync(path.join(base, "index.html")))
    throw new Error("Build H5 before preview");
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
      if (file !== base && !file.startsWith(base + path.sep))
        throw new Error("outside root");
      if (statSync(file).isDirectory()) file = path.join(file, "index.html");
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
  await mkdir(path.join(root, "outputs/checks/current"), { recursive: true });
  await writeFile(
    path.join(root, "outputs/checks/current/mobile-toolchain.json"),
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
    "Usage: node tools/mobile.mjs build h5|weapp / check / preview / versions",
  );
}
