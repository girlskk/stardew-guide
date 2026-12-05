/* Verify visible catalogue sprites in the delivered WeChat simulator. */
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { setTimeout: wait } = require("node:timers/promises");

const {
  currentWeappDirectory,
  readWeappBuildId,
} = require("../../tools/mobile-output.mjs");

const root = path.resolve(__dirname, "../..");
const qa = path.join(root, ".build/dependencies/wechat-qa/node_modules");
const automator = require(path.join(qa, "miniprogram-automator"));
const { PNG } = require(path.join(qa, "pngjs"));
const jpeg = require(path.join(qa, "jpeg-js"));
const endpoint = process.argv[2];
assert.match(
  endpoint ?? "",
  /^ws:\/\/127\.0\.0\.1:\d+$/,
  "Provide the local DevTools automation endpoint",
);

const artifact = currentWeappDirectory(root);
const home = "/pages/catalogue/index";
const mainButton = "button[class*=catalogue-card-module__main]";
const heroImage = "view[class*=mobile-module__heroIcon] image";
const samples = [
  {
    domain: "equipment",
    collection: "items",
    list: "list",
    detail: "item",
    vanilla: "(W)11",
    modded: "(O)FlashShifter.StardewValleyExpandedCP_Mermaid's_Bracelet",
  },
  {
    domain: "devices",
    collection: "devices",
    list: "list",
    detail: "item",
    vanilla: "(BC)10",
    modded: "(BC)FlashShifter.StardewValleyExpandedCP_Yarn_Spooler",
  },
  {
    domain: "animals",
    collection: "animals",
    list: "list",
    detail: "animal",
    vanilla: "White Chicken",
    modded: "FlashShifter.StardewValleyExpandedCP_Camel",
  },
  {
    domain: "animals",
    collection: "products",
    list: "products",
    detail: "product",
    vanilla: "(O)442",
    modded: "(O)FlashShifter.StardewValleyExpandedCP_Goose_Egg",
  },
];
const report = {
  runId: process.argv[3] || randomUUID(),
  artifact: path
    .relative(root, path.join(artifact, "app.json"))
    .split(path.sep)
    .join("/"),
  artifactBuildId: readWeappBuildId(artifact),
  startedAt: new Date().toISOString(),
  scope:
    "Simulator list and detail sprites for equipment, devices, animals and " +
    "animal products, using vanilla and SVE native IDs",
  checks: [],
  errors: [],
};

function readData(domain) {
  return JSON.parse(
    fs.readFileSync(
      path.join(root, ".build/mobile/inputs/current/data", domain + ".json"),
      "utf8",
    ),
  );
}

async function until(label, action) {
  const deadline = Date.now() + 10000;
  do {
    try {
      const value = await action();
      if (value) {
        return value;
      }
    } catch (error) {
      if (!/getPageMetaByWebviewId|page node not found/.test(String(error))) {
        throw error;
      }
    }
    await wait(200);
  } while (Date.now() < deadline);
  throw new Error("DevTools page did not settle: " + label);
}

async function setModSelection(app, packs, selected) {
  await app.reLaunch(home);
  await app.navigateTo("/pages/mods/index");
  const controls = await until("Mod switches", async () => {
    const page = await app.currentPage();
    const switches = await page.$$("switch");
    return switches.length === packs.length && switches;
  });
  const readSelected = () =>
    app.evaluate(
      () =>
        wx.getStorageSync("stardew-mobile-preferences-v19")?.selectedMods ?? [],
    );
  for (const [index, pack] of packs.entries()) {
    const enable = selected.has(pack.id);
    if ((await readSelected()).includes(pack.id) === enable) {
      continue;
    }
    await controls[index].tap();
    await until(
      "persist Mod " + pack.id,
      async () => (await readSelected()).includes(pack.id) === enable,
    );
  }
  assert.deepEqual((await readSelected()).sort(), [...selected].sort());
}

function decodeScreenshot(base64) {
  assert.equal(
    typeof base64,
    "string",
    "DevTools must provide the rendered screenshot",
  );
  const data = Buffer.from(
    base64.replace(/^data:image\/\w+;base64,/, ""),
    "base64",
  );
  if (data[0] === 0xff && data[1] === 0xd8) {
    return jpeg.decode(data);
  }
  return PNG.sync.read(data);
}

function spriteMatch(sprite, screenshot, box, fit, viewport) {
  // Ignore transparent pixels and colors close to the two empty icon frames.
  // This makes a successfully decoded but unpainted image fail the check.
  const blank = [
    [241, 245, 235],
    [232, 239, 223],
  ];
  const samples = [];
  for (let y = 0; y < sprite.height; y++) {
    for (let x = 0; x < sprite.width; x++) {
      const i = (y * sprite.width + x) * 4;
      const color = sprite.data.subarray(i, i + 3);
      if (
        sprite.data[i + 3] < 250 ||
        blank.some((back) =>
          color.every((value, channel) => Math.abs(value - back[channel]) < 32),
        )
      ) {
        continue;
      }
      samples.push({ x, y, color });
    }
  }
  assert(samples.length >= 8, "Choose a sprite with visible opaque pixels");
  const scale = screenshot.width / viewport.screenWidth;
  const fitted = Math.min(box.width / sprite.width, box.height / sprite.height);
  const width = fit === "aspectFit" ? sprite.width * fitted : box.width;
  const height = fit === "aspectFit" ? sprite.height * fitted : box.height;
  const left = box.left + (box.width - width) / 2;
  const top = box.top + (box.height - height) / 2;
  // Screenshot and element APIs can use page or screen origins. Allow only a
  // vertical shift within the device chrome and minor pixel rounding at left.
  const chrome = Math.ceil(
    (viewport.screenHeight - viewport.windowHeight + 4) * scale,
  );
  // At fractional simulator zoom, narrow sprites may be only a pixel wide
  // per native column. Allow one screenshot pixel for resampling and rounding.
  const offsets =
    Math.min(width / sprite.width, height / sprite.height) * scale < 2
      ? [
          [0, 0],
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ]
      : [[0, 0]];
  let best = 0;
  for (let dy = -chrome; dy <= chrome; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      let count = 0;
      for (const { x, y, color } of samples) {
        const px =
          Math.floor((left + ((x + 0.5) / sprite.width) * width) * scale) + dx;
        const py =
          Math.floor((top + ((y + 0.5) / sprite.height) * height) * scale) + dy;
        const painted = offsets.some(([ox, oy]) => {
          const x = px + ox;
          const y = py + oy;
          if (
            x < 0 ||
            y < 0 ||
            x >= screenshot.width ||
            y >= screenshot.height
          ) {
            return false;
          }
          const offset = (y * screenshot.width + x) * 4;
          return color.every(
            (value, channel) =>
              Math.abs(value - screenshot.data[offset + channel]) <= 26,
          );
        });
        if (painted) {
          count++;
        }
      }
      best = Math.max(best, count);
      if (best === samples.length) {
        return 1;
      }
    }
  }
  return best / samples.length;
}

async function checkImage(app, element, src, viewport) {
  assert(element, "The rendered entity must have an image element");
  assert.equal(await element.attribute("src"), src);
  const sprite = PNG.sync.read(
    fs.readFileSync(path.join(artifact, src.slice(1))),
  );
  const native = await app.callWxMethod("getImageInfo", { src });
  assert.equal(native.errMsg, "getImageInfo:ok");
  assert.deepEqual(
    [native.width, native.height],
    [sprite.width, sprite.height],
  );
  const fit = await element.attribute("mode");
  const box = { ...(await element.offset()), ...(await element.size()) };
  assert(
    box.width > 0 && box.height > 0,
    "The image must occupy visible space",
  );
  let match = 0;
  let captureSize;
  for (let attempt = 0; attempt < 4 && match < 0.65; attempt++) {
    if (attempt) {
      await wait(250);
    }
    const screenshot = decodeScreenshot(await app.screenshot());
    captureSize = [screenshot.width, screenshot.height];
    match = spriteMatch(sprite, screenshot, box, fit, viewport);
  }
  assert(
    match >= 0.65,
    `Screenshot did not paint ${src}: ${Math.round(match * 100)}% sprite pixel match, ` +
      `image box ${JSON.stringify(box)}, capture ${captureSize.join("×")}, mode ${fit}`,
  );
  return {
    src,
    size: [sprite.width, sprite.height],
    paintedPixelMatch: Math.round(match * 100) / 100,
  };
}

async function checkSample(app, sample, profile, viewport) {
  const domain = sample.domain;
  const id = sample[profile];
  const record = readData(domain).profiles[profile][sample.collection].find(
    (item) => item.id === id,
  );
  assert(record?.icon, "Missing built sprite for " + id);
  assert.match(record.icon, /\/[A-Za-z0-9_-]+\.png$/);
  const src = `/${domain}/static/assets/${record.icon}`;
  const route = `/${domain}/pages/${sample.list}/index`;
  report.current = { route, id, profile };
  await app.reLaunch(route);
  const page = await app.currentPage();
  assert.equal(page.path.replace(/^\//, ""), route.slice(1));
  await until("list cards " + route, () => page.$(mainButton));
  const search = await until("search " + route, () => page.$("input"));
  await search.input(id);
  const card = await until("list icon " + id, async () => {
    const buttons = await page.$$(mainButton);
    if (buttons.length > 10) {
      return null;
    }
    report.current.listImageSources = [];
    for (const button of buttons) {
      const image = await button.$("image");
      const actualSrc = await image?.attribute("src");
      if (actualSrc === src) {
        return { button, image };
      }
      if (actualSrc) {
        report.current.listImageSources.push(actualSrc);
      }
    }
    return null;
  });
  const list = await checkImage(app, card.image, src, viewport);
  await card.button.tap();
  const detailRoute = `${domain}/pages/${sample.detail}/index`;
  report.current.route = "/" + detailRoute;
  const detailIcon = await until("detail " + id, async () => {
    const detail = await app.currentPage();
    if (detail.path.replace(/^\//, "") !== detailRoute) {
      return null;
    }
    const image = await detail.$(heroImage);
    return (await image?.attribute("src")) === src ? image : null;
  });
  const detail = await checkImage(app, detailIcon, src, viewport);
  report.checks.push({
    domain,
    collection: sample.collection,
    profile,
    id,
    list,
    detail,
  });
}

async function main() {
  const app = await automator.connect({ wsEndpoint: endpoint });
  app.on("exception", (error) => report.errors.push(JSON.stringify(error)));
  app.on("console", (entry) => {
    const event = JSON.stringify(entry);
    if (/failed to load image|渲染层网络层错误/i.test(event)) {
      report.errors.push(event);
    }
  });
  try {
    const viewport = await app.systemInfo();
    const { model, screenWidth, screenHeight, SDKVersion, version } = viewport;
    report.simulator = {
      model,
      screenWidth,
      screenHeight,
      SDKVersion,
      version,
      automationVersion: require(
        path.join(qa, "miniprogram-automator/package.json"),
      ).version,
    };
    assert.deepEqual(
      [model, screenWidth, screenHeight],
      ["iPhone 16", 393, 852],
    );
    const packs = readData("catalogue").profiles.modded.contentPacks.filter(
      (pack) => pack.id !== "V",
    );
    const previous = new Set(
      await app.evaluate(
        () =>
          wx.getStorageSync("stardew-mobile-preferences-v19")?.selectedMods ??
          [],
      ),
    );
    try {
      for (const [profile, selected] of [
        ["vanilla", []],
        ["modded", ["SVE"]],
      ]) {
        await setModSelection(app, packs, new Set(selected));
        for (const sample of samples) {
          await checkSample(app, sample, profile, viewport);
        }
      }
    } finally {
      await setModSelection(app, packs, previous);
      await app.reLaunch(home);
    }
    delete report.current;
    assert.deepEqual(report.errors, []);
  } finally {
    await app.disconnect();
  }
}

main()
  .then(() => {
    report.status = "passed";
  })
  .catch((error) => {
    report.status = "failed";
    report.errors.push(error.stack || String(error));
    process.exitCode = 1;
  })
  .finally(() => {
    report.completedAt = new Date().toISOString();
    fs.writeFileSync(
      path.join(
        root,
        ".build/mobile/weapp/validation/mobile-catalogue-icons-wechat.json",
      ),
      JSON.stringify(report, null, 2) + "\n",
    );
    console.log(JSON.stringify(report));
  });
