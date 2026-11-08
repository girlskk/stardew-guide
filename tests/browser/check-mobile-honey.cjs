/* Reads the actual independent H5 honey product at iPhone 16 dimensions. */
"use strict";
const {
  selectMods: selectSettingsMods,
  setSettingsSwitch,
} = require("../helpers/mobile-settings.cjs");
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  http = require("node:http");
const { randomUUID } = require("node:crypto");
const options = {};
for (let i = 2; i < process.argv.length; i += 2)
  options[process.argv[i]] = process.argv[i + 1];
const { chromium, devices } = require(options["--playwright"] || "playwright");
const root = path.resolve(__dirname, "../.."),
  artifact = path.join(root, ".build/mobile/h5");
const report = {
  runId: randomUUID(),
  artifact: ".build/mobile/h5/index.html",
  viewport: { width: 393, height: 852 },
  startedAt: new Date().toISOString(),
  checks: [],
  errors: [],
  status: "running",
};
const retained = options["--resume"]
  ? JSON.parse(fs.readFileSync(options["--resume"], "utf8"))
  : null;
if (retained) {
  assert.equal(retained.artifact, report.artifact);
  assert(
    fs.statSync(path.join(artifact, "index.html")).mtimeMs <=
      Date.parse(retained.startedAt),
  );
  assert(
    fs.statSync(path.join(artifact, "static/data/artisan.packed.json"))
      .mtimeMs <= Date.parse(retained.startedAt),
  );
}
const visible = (l) => l.filter({ visible: true }),
  label = (p, name) => visible(p.getByLabel(name, { exact: true }));
const rows = (p) => visible(p.locator('[role="listitem"][data-honey-id]'));
const entry = (p, id) =>
  visible(
    p.locator('[role="listitem"][data-honey-id=' + JSON.stringify(id) + "]"),
  );
const id = (item, preserve) => JSON.stringify(["honey", item, preserve]);
const wild = id("(O)340", null),
  rose = id("(O)340", "(O)595"),
  peach = id("(O)MadDog.HashtagBearFam_FerskenPeach_Honey", null);
const list = "#/artisan/pages/honey-list/index",
  detail = (value) =>
    "#/artisan/pages/honey/index?id=" + encodeURIComponent(value),
  settings = "#/pages/settings/index";
const requests = [];
let failed = false;
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost");
  requests.push(u.pathname);
  if (u.pathname === "/favicon.ico") {
    res.writeHead(204);
    res.end();
    return;
  }
  if (failed && u.pathname === "/static/data/artisan.packed.json") {
    res.writeHead(503);
    res.end("expected isolated503");
    return;
  }
  const file = path.resolve(
    artifact,
    "." + decodeURIComponent(u.pathname === "/" ? "/index.html" : u.pathname),
  );
  if (!file.startsWith(artifact + path.sep) || !fs.existsSync(file)) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.setHeader(
    "Content-Type",
    {
      ".html": "text/html; charset=utf-8",
      ".js": "text/javascript",
      ".css": "text/css",
      ".json": "application/json",
      ".png": "image/png",
    }[path.extname(file)] || "application/octet-stream",
  );
  fs.createReadStream(file).pipe(res);
});
const count = () =>
  requests.filter((x) => x === "/static/data/artisan.packed.json").length;
async function choose(page, name, index) {
  const picker = visible(
    page
      .locator("taro-picker-core")
      .filter({ has: page.locator(`[aria-label="${name}"]`) }),
  );
  await picker.locator(`[aria-label="${name}"]`).click();
  const group = visible(page.locator(".weui-picker__group"));
  await group.waitFor();
  await group.hover();
  let selected = Number(
    await picker.locator('input[type="hidden"]').first().inputValue(),
  );
  const bounds = await group.boundingBox();
  assert(bounds);
  const x = bounds.x + bounds.width / 2,
    y = bounds.y + bounds.height / 2;
  while (selected !== index) {
    const difference = Math.max(-2, Math.min(2, index - selected));
    selected += difference;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - difference * 34, {
      steps: Math.max(2, Math.abs(difference) * 3),
    });
    await page.mouse.up();
    await page.waitForFunction(
      (target) => {
        const active = [
          ...document.querySelectorAll(".weui-picker__content"),
        ].find((node) => node.getBoundingClientRect().width > 0);
        return (
          active &&
          Math.abs(
            new DOMMatrix(getComputedStyle(active).transform).m42 - target,
          ) < 1
        );
      },
      102 - selected * 34,
    );
  }
  await visible(page.getByText("确定", { exact: true })).click();
  await group.waitFor({ state: "hidden" });
  assert.equal(
    await picker.locator('input[type="hidden"]').first().inputValue(),
    String(index),
  );
}

async function main() {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({
    executablePath:
      options["--chrome"] ||
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
  });
  report.chrome = browser.version();
  async function check(name, action) {
    const previous = retained?.checks.find(
      (c) => c.name === name && c.status === "passed",
    );
    if (previous) {
      report.checks.push({ ...previous, retainedFrom: retained.runId });
      return;
    }
    const context = await browser.newContext({
      ...devices["iPhone 16"],
      viewport: report.viewport,
    });
    const page = await context.newPage();
    page.on("pageerror", (e) => report.errors.push(e.message));
    try {
      const result = await action(page);
      report.checks.push({ name, status: "passed", result });
    } finally {
      await context.close();
    }
  }
  const open = async (p, value) => {
    await p.goto(base + detail(value));
    await visible(p.locator("[data-honey-detail-id]")).waitFor();
  };
  const price = async (p, value) => {
    await visible(
      p.getByRole("cell", { name: `普通品质售价 ${value} g`, exact: true }),
    )
      .first()
      .waitFor();
  };
  const packs = JSON.parse(
    fs.readFileSync(path.join(root, ".build/mobile/data/artisan.json"), "utf8"),
  ).profiles.modded.contentPacks.filter((p) => p.id !== "V");
  try {
    await check("cold-honey-directory-and-native-seven-flavors", async (p) => {
      const before = count();
      await p.goto(base);
      await label(p, "打开花蜜图鉴").waitFor();
      assert.equal(count(), before);
      await label(p, "打开花蜜图鉴").click();
      await rows(p).first().waitFor();
      assert.equal(await rows(p).count(), 7);
      assert.equal(count() - before, 1);
      assert.equal(await rows(p).locator('[class*="footer"]').count(), 7);
      await entry(p, wild).getByLabel("售价 100 g", { exact: true }).waitFor();
      await entry(p, rose).getByLabel("售价 680 g", { exact: true }).waitFor();
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      return { flavors: 7, sharedRequests: 1, cardFooters: 7 };
    });
    await check(
      "real-flower-detail-device-and-source-round-trips",
      async (p) => {
        await open(p, rose);
        await price(p, 680);
        assert(
          (
            await visible(p.locator("[data-artisan-branch-id]"))
              .first()
              .innerText()
          ).includes("环境，不消耗"),
        );
        assert(
          (
            await visible(p.locator("[data-artisan-branch-id]"))
              .first()
              .innerText()
          ).includes("4日"),
        );
        await label(p, "查看原料玫瑰仙子详情").first().click();
        await visible(p.getByText("收获经验", { exact: true })).waitFor();
        assert(p.url().includes("id=595"));
        await label(p, "返回上页").click();
        await visible(p.locator("[data-honey-detail-id]")).waitFor();
        await label(p, "查看蜂房设备详情").first().click();
        await visible(p.locator('[data-device-detail-id="(BC)10"]')).waitFor();
        return { nativeFlower: "(O)595", device: "(BC)10", price: 680 };
      },
    );
    await check(
      "global-artisan-price-and-single-quality-production",
      async (p) => {
        await p.goto(base + settings);
        await choose(p, "耕种5级职业", 2);
        await choose(p, "耕种10级职业", 1);
        await open(p, rose);
        await price(p, 952);
        await open(p, wild);
        await price(p, 140);
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        return { fairyRoseArtisan: 952, wildArtisan: 140 };
      },
    );
    await check(
      "all-mod-native-catalogue-and-peach-event-production",
      async (p) => {
        await p.goto(base + settings);
        await selectSettingsMods(
          p,
          packs,
          packs.map((pack) => pack.id),
        );
        await p.goto(base + list);
        await rows(p).first().waitFor();
        assert.equal(await rows(p).count(), 54);
        await entry(p, peach)
          .getByLabel("售价 350 g", { exact: true })
          .waitFor();
        await p.goto(base + settings);
        await setSettingsSwitch(p, "events", "蜂蜜加工邮件（Sig）", true);
        await open(p, peach);
        await price(p, 350);
        const body = await visible(p.locator("[data-artisan-branch-id]"))
          .first()
          .innerText();
        assert(body.includes("90"));
        assert(body.includes("煤炭"));
        assert(body.includes("3") && body.includes("6"));
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        return {
          fullModFlavors: 54,
          peachPrice: 350,
          nativeMinutes: 90,
          coal: true,
          batch: "3-6",
        };
      },
    );
    await check("independent-flavor-pins-query-and-cold-restore", async (p) => {
      await p.goto(base + list);
      await rows(p).first().waitFor();
      await entry(p, rose)
        .getByLabel("置顶玫瑰仙子蜂蜜", { exact: true })
        .click();
      await label(p, "搜索花蜜").locator("input").fill("玫瑰");
      assert.equal(await rows(p).count(), 1);
      await p.reload();
      await rows(p).first().waitFor();
      assert.equal(
        await label(p, "搜索花蜜").locator("input").inputValue(),
        "玫瑰",
      );
      let saved = await p.evaluate(
        () =>
          JSON.parse(localStorage.getItem("stardew-mobile-preferences-v14"))
            .data,
      );
      assert(saved.pinnedIds.includes(rose));
      assert(!saved.pinnedIds.includes(wild));
      assert.equal(saved.artisanQuery.search, "");
      await p.goto(base + "#/artisan/pages/list/index");
      await visible(p.locator("[data-artisan-id]")).first().waitFor();
      saved = await p.evaluate(
        () =>
          JSON.parse(localStorage.getItem("stardew-mobile-preferences-v14"))
            .data,
      );
      assert.equal(saved.honeyQuery.search, "玫瑰");
      return { pin: rose, independentQuery: true, coldRestore: true };
    });
    await check(
      "isolated-load-failure-manual-retry-and-unknown-flavor",
      async (p) => {
        const before = count();
        failed = true;
        await p.goto(base + list);
        await visible(p.getByText("重新加载", { exact: true })).waitFor();
        failed = false;
        await visible(p.getByText("重新加载", { exact: true })).click();
        await rows(p).first().waitFor();
        assert.equal(count() - before, 2);
        await p.goto(base + detail(id("(O)340", "(O)missing")));
        await visible(
          p.getByText("当前资料中没有这种花蜜", { exact: true }),
        ).waitFor();
        return { expected503: true, requests: 2, unknownFlavor: true };
      },
    );
    await check(
      "source-picker-hidden-pin-and-return-restoration",
      async (p) => {
        await p.goto(base + settings);
        await selectSettingsMods(
          p,
          packs,
          packs.map((pack) => pack.id),
        );
        await p.goto(base + list);
        await rows(p).first().waitFor();
        await label(p, "展开花蜜筛选").click();
        await choose(p, "花蜜内容来源", 1);
        assert.equal(await rows(p).count(), 7);
        await choose(p, "花蜜结果排序", 1);
        await rows(p)
          .first()
          .getByLabel("售价 680 g", { exact: true })
          .waitFor();
        await choose(p, "花蜜内容来源", 0);
        assert.equal(await rows(p).count(), 54);
        const native = await entry(p, peach).getAttribute("data-honey-id");
        await entry(p, peach)
          .getByLabel("置顶费什肯桃子蜂蜜", { exact: true })
          .click();
        await p.goto(base + settings);
        await selectSettingsMods(p, packs, []);
        await p.goto(base + list);
        await rows(p).first().waitFor();
        assert.equal(await rows(p).count(), 7);
        assert.equal(await entry(p, native).count(), 0);
        const saved = await p.evaluate(
          () =>
            JSON.parse(localStorage.getItem("stardew-mobile-preferences-v14"))
              .data,
        );
        assert(saved.pinnedIds.includes(native));
        return {
          sourcePicker: true,
          priceSort: true,
          hiddenModPinPreserved: true,
        };
      },
    );
    await check("actual-honey-list-scroll-back", async (p) => {
      await p.goto(base + settings);
      await selectSettingsMods(
        p,
        packs,
        packs.map((pack) => pack.id),
      );
      await p.goto(base + list);
      await rows(p).first().waitFor();
      const scroller = visible(
        p
          .locator(".taro_page")
          .filter({ has: p.getByLabel("搜索花蜜", { exact: true }) }),
      );
      const box = await scroller.boundingBox();
      assert(box);
      await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await p.mouse.wheel(0, 900);
      await p.waitForFunction(() =>
        [...document.querySelectorAll(".taro_page")].some(
          (n) => n.getBoundingClientRect().width > 0 && n.scrollTop > 200,
        ),
      );
      const before = await scroller.evaluate((n) => n.scrollTop);
      const index = await rows(p).evaluateAll((ns) =>
        ns.findIndex((n) => {
          const r = n.getBoundingClientRect();
          return r.top > 100 && r.bottom < 760;
        }),
      );
      assert(index >= 0);
      await rows(p)
        .nth(index)
        .getByLabel(/^查看.+花蜜详情$/)
        .click();
      await visible(p.locator("[data-honey-detail-id]")).waitFor();
      await label(p, "返回上页").click();
      await p.waitForFunction(
        (value) =>
          [...document.querySelectorAll(".taro_page")].some(
            (n) =>
              n.getBoundingClientRect().width > 0 &&
              Math.abs(n.scrollTop - value) <= 2,
          ),
        before,
      );
      return { before, after: await scroller.evaluate((n) => n.scrollTop) };
    });
    assert.deepEqual(report.errors, []);
    report.status = "passed";
  } catch (e) {
    report.status = "failed";
    report.failure = e.stack;
    throw e;
  } finally {
    failed = false;
    await browser.close();
    await new Promise((r) => server.close(r));
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(
      options["--output"] ||
        path.join(root, "outputs/checks/current/mobile-honey-browser.json"),
      JSON.stringify(report, null, 2),
    );
    console.log(JSON.stringify(report));
  }
}
main().catch(() => {
  process.exitCode = 1;
});
