/* 在真正的冷启动浏览器上下文中读取交付的图鉴图标。 */
"use strict";
const { h5DataRequest } = require("../../helpers/mobile-h5-data.cjs");
const {
  resolveChromeExecutable,
} = require("../../helpers/chrome-executable.cjs");
const { setSettingsSwitch } = require("./settings-controls.cjs");

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { listenHttp } = require("../../helpers/listen-http.cjs");
const args = {};
for (let index = 2; index < process.argv.length; index += 2) {
  assert(
    ["--chrome", "--playwright", "--output", "--run-id"].includes(
      process.argv[index],
    ),
  );
  assert(process.argv[index + 1]);
  args[process.argv[index]] = process.argv[index + 1];
}
const { chromium, devices } = require(args["--playwright"] || "playwright");
const {
  currentWeappDirectory,
  readWeappBuildId,
} = require("../../../tools/mobile-output.mjs");

const root = path.resolve(__dirname, "../../..");
const product = path.join(root, ".build/mobile/h5/current");
const weapp = currentWeappDirectory(root);
const output =
  args["--output"] ||
  path.join(
    root,
    ".build/mobile/h5/validation/mobile-catalogue-icons-browser.json",
  );
const chrome = resolveChromeExecutable(args["--chrome"]);
const categories = [
  "seeds",
  "crops",
  "flowers",
  "honey",
  "trees",
  "shrubs",
  "fish",
  "animals",
  "animal-products",
  "forage",
  "cooking",
  "artisan-goods",
  "devices",
  "sites",
  "equipment",
  "trinkets",
  "monsters",
];
const wine = JSON.stringify(["(O)348", "game-flavor", "wine", "(O)268", 0]);
const representatives = {
  forage: "(O)18",
  fish: "(O)900",
  crops: "(O)24",
  "artisan-goods": wine,
  equipment: "(W)65",
  monsters: "Mummy",
};
const groups = ["生产分类", "工艺分类", "探索分类"];
const domainFiles = [
  "crops.json",
  "forage.json",
  "equipment.json",
  "artisan-index.packed.json",
  "honey-index.packed.json",
  "plants.json",
];
const report = {
  runId: args["--run-id"] || randomUUID(),
  startedAt: new Date().toISOString(),
  target: "built H5 and structural WeChat main-package resource readback",
  artifact: ".build/mobile/h5/current/index.html",
  weappArtifact: path
    .relative(root, path.join(weapp, "app.json"))
    .split(path.sep)
    .join("/"),
  weappArtifactBuildId: readWeappBuildId(weapp),
  device: "iPhone 16",
  viewport: { width: 393, height: 852 },
  scope:
    "All 17 fixed navigation icons and six selected representatives, cold " +
    "startup without other domain JSON, return and failed-domain " +
    "isolation, Mod switches, category search and four-column layout. " +
    "WeChat checks the packaged resources.",
  node: process.version,
  status: "running",
  checks: [],
  errors: [],
};
fs.mkdirSync(path.dirname(output), { recursive: true });
const save = () => fs.writeFileSync(output, JSON.stringify(report, null, 2));
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const visible = (locator) => locator.filter({ visible: true });
const cards = (page) =>
  visible(page.locator('[role="listitem"][data-category-id]'));
const route = (page) =>
  new URL(page.url()).hash.replace(/^#/, "").split("?")[0];
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};
const server = http.createServer((request, response) => {
  try {
    const pathname = decodeURIComponent(
      new URL(request.url, "http://localhost").pathname,
    );
    if (pathname === "/favicon.ico") {
      return void response.writeHead(204).end();
    }
    const file = path.resolve(
      product,
      "." + (pathname === "/" ? "/index.html" : pathname),
    );
    if (
      !file.startsWith(product + path.sep) ||
      !fs.existsSync(file) ||
      !fs.statSync(file).isFile()
    ) {
      return void response.writeHead(404).end("Not found");
    }
    response.writeHead(200, {
      "Content-Type": mime[path.extname(file)] || "application/octet-stream",
    });
    fs.createReadStream(file).pipe(response);
  } catch {
    response.writeHead(400).end("Invalid path");
  }
});
function observe(page, expected503 = false) {
  page.setDefaultTimeout(20000);
  page.on("pageerror", (error) =>
    report.errors.push({ type: "pageerror", message: error.message }),
  );
  page.on("response", (response) => {
    if (
      response.status() >= 400 &&
      !(
        expected503 &&
        response.status() === 503 &&
        response.url().endsWith(h5DataRequest("crops.json"))
      )
    ) {
      report.errors.push({
        type: "http",
        status: response.status(),
        url: response.url(),
      });
    }
  });
  page.on("requestfailed", (request) => {
    if (request.failure()?.errorText !== "net::ERR_ABORTED") {
      report.errors.push({
        type: "requestfailed",
        url: request.url(),
        message: request.failure()?.errorText,
      });
    }
  });
}
async function check(id, action) {
  try {
    report.checks.push({ id, status: "passed", evidence: await action() });
    process.stdout.write("[passed] " + id + "\n");
  } catch (error) {
    report.checks.push({ id, status: "failed", message: error.stack });
    process.stderr.write("[failed] " + id + ": " + error.message + "\n");
    throw error;
  } finally {
    save();
  }
}
async function homeReady(page) {
  await visible(page.getByLabel("搜索图鉴分类", { exact: true })).waitFor();
  await page.waitForFunction(() => document.fonts.status === "loaded");
}
async function tab(page, name) {
  await visible(page.getByText(name, { exact: true }))
    .last()
    .click();
  if (name === "图鉴") {
    await homeReady(page);
  } else {
    await visible(page.getByLabel("耕种5级职业", { exact: true })).waitFor();
  }
}
async function back(page) {
  const before = page.url();
  await visible(page.getByLabel("返回上页", { exact: true }))
    .last()
    .click();
  await page.waitForFunction((previous) => location.href !== previous, before);
  await homeReady(page);
}
async function iconMap(page, expected = categories) {
  const entries = cards(page);
  await page.waitForFunction((wanted) => {
    const actual = [
      ...document.querySelectorAll('[role="listitem"][data-category-id]'),
    ].filter((node) => node.getBoundingClientRect().width > 0);
    return (
      actual.length === wanted.length &&
      actual.every(
        (node) =>
          wanted.includes(node.dataset.categoryId) && node.querySelector("img"),
      )
    );
  }, expected);
  const values = await entries.evaluateAll(async (nodes) => {
    const values = [];
    for (const node of nodes) {
      const images = node.querySelectorAll("img");
      if (images.length !== 1) {
        throw new Error(
          "Each category needs exactly one native image: " +
            node.dataset.categoryId,
        );
      }
      const image = images[0];
      await image.decode();
      values.push({
        id: node.dataset.categoryId,
        src: new URL(image.currentSrc || image.src, location.href).pathname,
        naturalWidth: image.naturalWidth,
        naturalHeight: image.naturalHeight,
      });
    }
    return values;
  });
  assert.deepEqual(
    values.map((value) => value.id).sort(),
    [...expected].sort(),
  );
  for (const value of values) {
    assert.equal(value.src, "/static/assets/ui/catalogue/" + value.id + ".png");
    assert(value.naturalWidth > 0 && value.naturalHeight > 0, value.id);
  }
  return values;
}
async function layout(page) {
  const overflow = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    scrollWidth: Math.max(
      document.documentElement.scrollWidth,
      document.body.scrollWidth,
    ),
  }));
  assert(overflow.scrollWidth <= overflow.width + 1, JSON.stringify(overflow));
  const shapes = [];
  for (const name of groups) {
    const entries = visible(
      page.getByRole("list", { name, exact: true }),
    ).locator('[role="listitem"][data-category-id]');
    const boxes = await entries.evaluateAll((nodes) =>
      nodes.map((node) => {
        const rect = node.getBoundingClientRect();
        return {
          id: node.dataset.categoryId,
          x: rect.x,
          y: rect.y,
          right: rect.right,
          width: rect.width,
        };
      }),
    );
    assert(boxes.length > 0);
    const columns = [...new Set(boxes.map((box) => Math.round(box.x)))];
    assert.equal(columns.length, Math.min(4, boxes.length), name);
    for (let offset = 0; offset < boxes.length; offset += 4) {
      const row = boxes.slice(offset, offset + 4);
      assert(
        row.every((box) => Math.abs(box.y - row[0].y) < 2),
        name + " row alignment",
      );
      assert(
        row.every((box) => box.x >= -1 && box.right <= overflow.width + 1),
        name + " row exceeds viewport",
      );
    }
    shapes.push({ name, entries: boxes.length, columns: columns.length });
  }
  return { ...overflow, groups: shapes };
}
function walk(directory) {
  return fs
    .readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) =>
      entry.isDirectory()
        ? walk(path.join(directory, entry.name))
        : [path.join(directory, entry.name)],
    );
}
const newContext = (browser) =>
  browser.newContext({
    ...devices[report.device],
    viewport: report.viewport,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  });
async function main() {
  let browser;
  let primary;
  try {
    assert.equal(process.platform, "win32");
    assert(fs.existsSync(chrome));
    const evidenceFile = path.join(root, "data_sources/icons/manifest.json");
    const { readPublicIcons } = require("../../helpers/public-icons.cjs");
    const nativeImages = readPublicIcons(root);
    const evidence = {
      ...nativeImages.document,
      icons: nativeImages.ui("catalogue"),
    };
    report.inputs = [path.join(product, "index.html"), evidenceFile].map(
      (file) => ({
        path: path.relative(root, file).split(path.sep).join("/"),
        bytes: fs.statSync(file).size,
        modifiedAt: fs.statSync(file).mtime.toISOString(),
      }),
    );
    await check(
      "catalogue-native-icons-are-shipped-in-each-target-main-resources",
      async () => {
        assert.equal(evidence.schemaVersion, 1);
        assert.equal(evidence.sourceId, "native-icons");
        assert.equal(evidence.gameVersion, "1.6.15.24356");
        assert.deepEqual(
          Object.keys(evidence.icons).sort(),
          [...categories].sort(),
        );
        for (const [id, identity] of Object.entries(representatives)) {
          assert.equal(evidence.icons[id].nativeId, identity, id);
        }
        assert.equal(evidence.icons["artisan-goods"].derivedId, wine);
        for (const [id, row] of Object.entries(evidence.icons)) {
          assert(row.nativeId && row.sourceRefs.length);
          const expected = Buffer.from(row.dataUrl.split(",")[1], "base64");
          for (const target of [product, weapp]) {
            const bytes = fs.readFileSync(
              path.join(target, "static/assets/ui/catalogue", id + ".png"),
            );
            assert.deepEqual(bytes, expected, id);
            assert.equal(bytes.readUInt32BE(16), row.sourceRect[2]);
            assert.equal(bytes.readUInt32BE(20), row.sourceRect[3]);
          }
        }
        const config = read(path.join(weapp, "app.json"));
        const subRoots = config.subPackages.map((pack) => pack.root + "/");
        for (const sub of subRoots) {
          assert(
            !fs.existsSync(path.join(weapp, sub, "static/assets/ui/catalogue")),
            "Catalogue icons belong to the main package",
          );
        }
        const mainFiles = walk(weapp).filter(
          (file) =>
            !subRoots.some((sub) =>
              path
                .relative(weapp, file)
                .split(path.sep)
                .join("/")
                .startsWith(sub),
            ),
        );
        const mainBytes = mainFiles.reduce(
          (sum, file) => sum + fs.statSync(file).size,
          0,
        );
        assert(mainBytes < 2 * 1024 * 1024, String(mainBytes));
        return {
          categories: categories.length,
          representatives,
          twoTargetsNativeBytesExact: true,
          mainPackageBytes: mainBytes,
          wechatRuntime: "not-run",
        };
      },
    );
    report.url = `http://127.0.0.1:${await listenHttp(server, { startPort: 26300 })}/`;
    browser = await chromium.launch({ executablePath: chrome, headless: true });
    report.chrome = browser.version();
    primary = await newContext(browser);
    const page = await primary.newPage();
    const requested = [];
    observe(page);
    page.on("request", (request) => {
      const pathname = new URL(request.url()).pathname;
      if (domainFiles.some((file) => pathname === h5DataRequest() + file)) {
        requested.push(pathname);
      }
    });
    let original;
    await check(
      "catalogue-cold-start-has-all-17-icons-and-four-columns-with-no-domain-json",
      async () => {
        await page.goto(report.url, { waitUntil: "networkidle" });
        await homeReady(page);
        original = await iconMap(page);
        for (const displayed of original) {
          const [, , width, height] = evidence.icons[displayed.id].sourceRect;
          assert.equal(displayed.naturalWidth, width, displayed.id);
          assert.equal(displayed.naturalHeight, height, displayed.id);
        }
        assert.deepEqual(requested, []);
        return {
          freshContexts: 1,
          icons: original.length,
          layout: await layout(page),
          domainJsonRequests: [],
        };
      },
    );
    await check(
      "catalogue-icons-stay-fixed-after-domain-visit-and-domain-failure",
      async () => {
        await visible(page.getByLabel("打开种子图鉴", { exact: true })).click();
        await visible(page.getByLabel("搜索种子", { exact: true })).waitFor();
        await visible(page.locator("[data-seed-id]")).first().waitFor();
        await back(page);
        assert.deepEqual(await iconMap(page), original);
        assert.deepEqual(requested, [h5DataRequest("crops.json")]);
        const failedContext = await newContext(browser);
        const failed = await failedContext.newPage();
        observe(failed, true);
        let failures = 0;
        await failed.route(
          `**${h5DataRequest("crops.json")}`,
          (interception) => {
            failures++;
            return interception.fulfill({
              status: 503,
              contentType: "text/plain",
              body: "Injected unavailable crop data",
            });
          },
        );
        await failed.goto(report.url, { waitUntil: "networkidle" });
        await homeReady(failed);
        const before = await iconMap(failed);
        await visible(
          failed.getByLabel("打开作物图鉴", { exact: true }),
        ).click();
        await visible(
          failed.getByText("作物资料加载失败", { exact: true }),
        ).waitFor();
        await back(failed);
        assert.deepEqual(await iconMap(failed), before);
        assert.equal(failures, 1);
        await failedContext.close();
        return {
          afterLoadedCropDomain: true,
          failedCropRequests: failures,
          failedDomainDidNotChangeIcons: true,
        };
      },
    );
    await check(
      "catalogue-icons-stay-fixed-through-individual-mod-selection-and-category-search",
      async () => {
        const data = read(
          path.join(root, ".build/mobile/inputs/current/data/catalogue.json"),
        );
        const sve = data.profiles.modded.contentPacks.find(
          (pack) => pack.id === "SVE",
        );
        assert(sve);
        for (const selected of [true, false]) {
          await tab(page, "我的");
          await setSettingsSwitch(page, "mods", "Mod：" + sve.label, selected);
          await tab(page, "图鉴");
          assert.equal(route(page), "/pages/catalogue/index");
          assert.deepEqual(await iconMap(page), original);
        }
        const search = visible(
          page.getByLabel("搜索图鉴分类", { exact: true }),
        ).locator("input");
        await search.fill("工匠");
        assert.deepEqual(
          (await iconMap(page, ["artisan-goods"])).map((value) => value.src),
          ["/static/assets/ui/catalogue/artisan-goods.png"],
        );
        await visible(page.getByText("清除", { exact: true })).click();
        assert.deepEqual(await iconMap(page), original);
        assert.deepEqual(requested, [h5DataRequest("crops.json")]);
        return {
          individualMod: "SVE",
          states: ["on", "off"],
          iconsUnchanged: 17,
          categorySearchRestoresAll: true,
          otherDomainJsonRequests: [],
        };
      },
    );
    assert.equal(report.checks.length, 4);
    assert.equal(report.errors.length, 0, JSON.stringify(report.errors));
    report.status = "passed";
  } catch (error) {
    report.status = "failed";
    report.message = error.stack;
    process.stderr.write(error.stack + "\n");
    process.exitCode = 1;
  } finally {
    report.completedAt = new Date().toISOString();
    save();
    if (primary) {
      await primary.close();
    }
    if (browser) {
      await browser.close();
    }
    if (server.listening) {
      await new Promise((resolve) => server.close(resolve));
    }
  }
}
void main();
