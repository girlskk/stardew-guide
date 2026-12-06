"use strict";
const {
  selectCatalogueChoice,
  selectCatalogueSource,
} = require("../../helpers/mobile-catalogue-controls.cjs");
const {
  resolveChromeExecutable,
} = require("../../helpers/chrome-executable.cjs");
/* 在 iPhone 16 尺寸下读取实际独立 H5 的蜂蜜产物。 */
const {
  h5DataPath,
  h5DataRequest,
} = require("../../helpers/mobile-h5-data.cjs");
const {
  loadCatalogueRows,
  revealNextListBatch,
} = require("./list-controls.cjs");
function assertNoStoredQueries(value) {
  for (const key of [
    "query",
    "cropQuery",
    "seedQuery",
    "forageQuery",
    "equipmentQuery",
    "trinketQuery",
    "artisanQuery",
    "honeyQuery",
    "deviceQuery",
    "animalQuery",
    "animalProductQuery",
    "plantQueries",
  ]) {
    assert(
      !Object.hasOwn(value, key),
      `Transient query leaked into preferences: ${key}`,
    );
  }
}

const {
  selectMods: selectSettingsMods,
  setSettingsSwitch,
} = require("./settings-controls.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { randomUUID } = require("node:crypto");
const {
  unpackArtisanDetail,
} = require("../../../web/core/domains/artisan/detail-data.ts");
const options = {};
for (let i = 2; i < process.argv.length; i += 2) {
  options[process.argv[i]] = process.argv[i + 1];
}
const { chromium, devices } = require(options["--playwright"] || "playwright");
const chrome = resolveChromeExecutable(options["--chrome"]);
const root = path.resolve(__dirname, "../../..");
const artifact = path.join(root, ".build/mobile/h5/current");
const report = {
  runId: options["--run-id"] || randomUUID(),
  artifact: ".build/mobile/h5/current/index.html",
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
    fs.statSync(path.join(artifact, h5DataPath("honey-index.packed.json")))
      .mtimeMs <= Date.parse(retained.startedAt),
  );
}
const visible = (l) => l.filter({ visible: true });
const label = (p, name) => visible(p.getByLabel(name, { exact: true }));
const rows = (p) => visible(p.locator('[role="listitem"][data-honey-id]'));
const entry = (p, id) =>
  visible(
    p.locator('[role="listitem"][data-honey-id=' + JSON.stringify(id) + "]"),
  );
const id = (item, preserve) => JSON.stringify(["honey", item, preserve]);
const wild = id("(O)340", null);
const rose = id("(O)340", "(O)595");
const peach = id("(O)MadDog.HashtagBearFam_FerskenPeach_Honey", null);
const list = "#/honey/pages/list/index";
const detail = (value) =>
  "#/artisandetail/pages/honey/index?id=" + encodeURIComponent(value);
const settings = "#/pages/settings/index";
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
  if (failed && u.pathname === h5DataRequest("honey-index.packed.json")) {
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
  requests.filter((x) => x === h5DataRequest("honey-index.packed.json")).length;
async function choose(page, name, index) {
  if (name.includes("内容来源")) {
    return selectCatalogueSource(page, index);
  }
  const control = visible(page.getByLabel(name, { exact: true }));
  const picker = control.locator("xpath=ancestor::taro-picker-core[1]");
  if (!(await control.count())) {
    const expand = visible(page.getByLabel(/^展开.+筛选$/));
    if (await expand.count()) {
      await expand.first().click();
    }
  }
  await control.click();
  const group = visible(page.locator(".weui-picker__group"));
  await group.waitFor();
  await group.hover();
  let selected = Number(
    await picker.locator('input[type="hidden"]').first().inputValue(),
  );
  const bounds = await group.boundingBox();
  assert(bounds);
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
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
    executablePath: chrome,
    headless: true,
  });
  report.chrome = browser.version();
  async function check(name, action) {
    const previous = retained?.checks.find(
      (c) => c.name === name && c.status === "passed",
    );
    if (previous) {
      report.checks.push({
        ...previous,
        retainedFrom: previous.retainedFrom || retained.runId,
      });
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
  const packs = unpackArtisanDetail(
    JSON.parse(
      fs.readFileSync(
        path.join(root, ".build/mobile/inputs/current/data/artisan.json"),
        "utf8",
      ),
    ),
  ).profiles.modded.contentPacks.filter((p) => p.id !== "V");
  try {
    await check("cold-honey-directory-and-native-seven-flavors", async (p) => {
      const before = count();
      const offset = requests.length;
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
      const detailRequests = () =>
        requests
          .slice(offset)
          .filter(
            (request) =>
              request.startsWith(h5DataRequest("honey-detail/")) ||
              request.startsWith(h5DataRequest("artisan-detail/")),
          );
      assert.deepEqual(detailRequests(), []);
      assert(
        !requests
          .slice(offset)
          .includes(h5DataRequest("artisan-index.packed.json")),
      );
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await p.goto(base + detail(rose));
      await visible(p.getByText("玫瑰仙子蜂蜜", { exact: true }))
        .first()
        .waitFor();
      const key = Buffer.from("(O)340", "utf8").toString("base64url");
      assert.deepEqual(detailRequests(), [
        h5DataRequest(`honey-detail/${key}.packed.json`),
      ]);
      return { flavors: 7, honeyIndexRequests: 1, honeyDetailRequests: 1 };
    });
    await check(
      "nectar-flower-growth-season-filters-native-flavors",
      async (p) => {
        await p.goto(base + list);
        await rows(p).first().waitFor();
        const growthSeason = "蜜源花生长季节";
        assert.equal(await label(p, "其他筛选").count(), 0);
        const expected = {
          春季: [id("(O)340", "(O)591"), id("(O)340", "(O)597")],
          夏季: [
            id("(O)340", "(O)376"),
            id("(O)340", "(O)421"),
            id("(O)340", "(O)593"),
          ],
          秋季: [id("(O)340", "(O)421"), rose],
          冬季: [],
        };
        for (const [season, ids] of Object.entries(expected)) {
          await selectCatalogueChoice(p, growthSeason, season);
          if (ids.length) {
            await entry(p, ids[0]).waitFor();
          } else {
            await visible(
              p.getByText("没有符合条件的花蜜", { exact: true }),
            ).waitFor();
          }
          assert.deepEqual(
            await rows(p).evaluateAll((cards) =>
              cards.map((card) => card.dataset.honeyId).sort(),
            ),
            ids.sort(),
          );
        }
        await selectCatalogueChoice(p, growthSeason, "全部季节");
        await entry(p, wild).waitFor();
        assert.equal(await rows(p).count(), 7);
        await p.goto(base + settings);
        await selectSettingsMods(p, packs, ["SVE"]);
        await p.goto(base + list);
        await entry(p, wild).waitFor();
        assert.equal(await rows(p).count(), 7);
        assert.equal(await label(p, "其他筛选").count(), 0);
        return {
          spring: 2,
          summer: 3,
          fall: 2,
          winter: 0,
          all: 7,
          unrelatedModHidden: true,
        };
      },
    );
    await check(
      "real-flower-detail-device-and-source-round-trips",
      async (p) => {
        await open(p, rose);
        await price(p, 680);
        const production = await visible(p.locator("[data-artisan-branch-id]"))
          .first()
          .innerText();
        for (const label of [
          "副产物",
          "每批产量",
          "成品品质",
          "处理用时",
          "生产季节",
        ]) {
          assert(production.includes(label));
        }
        assert(production.includes("春、夏、秋"));
        assert(!production.includes("未产出仅指当前分支"));
        assert.equal(
          await visible(p.locator("[data-artisan-result-id]")).count(),
          0,
        );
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
          ).includes("4 日历日"),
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
        await visible(p.getByText("共 54 条结果", { exact: true })).waitFor();
        assert.equal(await rows(p).count(), 36);
        await loadCatalogueRows(p, rows(p), 54);
        assert.equal(await rows(p).count(), 54);
        await entry(p, peach)
          .getByLabel("售价 350 g", { exact: true })
          .waitFor();
        await selectCatalogueChoice(p, "蜜源花生长季节", "冬季");
        await entry(p, id("(O)340", "(O)Cornucopia_RoseWinter")).waitFor();
        assert.equal(await rows(p).count(), 5);
        assert.equal(await entry(p, peach).count(), 0);
        await p.goto(base + settings);
        await setSettingsSwitch(p, "events", "蜂蜜加工邮件（Sig）", true);
        await open(p, peach);
        await price(p, 350);
        assert.equal(await label(p, "投入品质").count(), 0);
        const body = await visible(p.locator("[data-artisan-branch-id]"))
          .first()
          .innerText();
        assert(body.includes("90"));
        assert(body.includes("煤炭"));
        assert(body.includes("3") && body.includes("6"));
        assert(
          body.includes("全年"),
          "Fersken peach honey uses furnace production in every season",
        );
        assert(!body.includes("4 日历日"));
        await open(p, rose);
        const roseProduction = await visible(
          p.locator("[data-artisan-branch-id]"),
        )
          .first()
          .innerText();
        assert(roseProduction.includes("蜂王浆"));
        assert(roseProduction.includes("1%"));
        assert(!roseProduction.includes("原料要求"));
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        return {
          fullModFlavors: 54,
          winterFlowerFlavors: 5,
          initialRows: 36,
          peachPrice: 350,
          nativeMinutes: 90,
          coal: true,
          batch: "3-6",
        };
      },
    );
    await check("quality-icons-align-with-uneven-column-notes", async (p) => {
      const cases = [
        [rose, detail(rose)],
        [
          "(O)306",
          "#/artisandetail/pages/item/index?id=" + encodeURIComponent("(O)306"),
        ],
        ["889", "#/crop/pages/crop/index?id=889"],
      ];
      const results = [];
      for (const [id, route] of cases) {
        await p.goto("about:blank");
        await p.goto(base + route);
        const table = visible(
          p.getByRole("table", { name: "售价与食用", exact: true }),
        );
        const headerColumns = table.getByRole("columnheader", {
          name: /品质$/,
        });
        await headerColumns.first().waitFor();
        const headers = await headerColumns.evaluateAll(async (columns) =>
          Promise.all(
            columns.map(async (column) => {
              const icon = column.querySelector("img");
              await icon.decode();
              const { top, width, height } = icon.getBoundingClientRect();
              return {
                src: icon.currentSrc,
                top,
                width,
                height,
                availability: column.getAttribute(
                  "data-production-availability",
                ),
              };
            }),
          ),
        );
        assert.equal(headers.length, 4);
        assert(headers.some((header) => header.availability === "produced"));
        assert(
          headers.some((header) => header.availability === "not-produced"),
        );
        const [first, ...rest] = headers;
        assert(first.width > 0 && first.height > 0);
        for (const header of rest) {
          assert.equal(header.src, first.src);
          for (const dimension of ["top", "width", "height"]) {
            assert(
              Math.abs(header[dimension] - first[dimension]) < 0.1,
              `${id} quality icon ${dimension}: ${first[dimension]} vs ${header[dimension]}`,
            );
          }
        }
        results.push({ id, width: first.width, height: first.height });
      }
      return results;
    });
    await check("independent-flavor-pins-and-transient-queries", async (p) => {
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
        "",
      );
      let saved = await p.evaluate(
        () =>
          JSON.parse(localStorage.getItem("stardew-mobile-preferences-v19"))
            .data,
      );
      assert(saved.pinnedIds.includes(rose));
      assert(!saved.pinnedIds.includes(wild));
      assertNoStoredQueries(saved);
      await p.goto(base + "#/artisan/pages/list/index");
      await visible(p.locator("[data-artisan-id]")).first().waitFor();
      saved = await p.evaluate(
        () =>
          JSON.parse(localStorage.getItem("stardew-mobile-preferences-v19"))
            .data,
      );
      assertNoStoredQueries(saved);
      assert.equal(
        await label(p, "搜索工匠物品").locator("input").inputValue(),
        "",
      );
      return { pin: rose, independentQuery: true, coldQueryCleared: true };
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
        await visible(p.getByLabel("其他筛选", { exact: true })).waitFor();
        await choose(p, "花蜜内容来源", 1);
        assert.equal(await rows(p).count(), 7);
        assert.equal(await p.getByLabel(/花蜜结果排序/).count(), 0);
        await rows(p)
          .first()
          .getByLabel("售价 680 g", { exact: true })
          .waitFor();
        await choose(p, "花蜜内容来源", 0);
        await visible(p.getByText("共 54 条结果", { exact: true })).waitFor();
        assert.equal(await rows(p).count(), 36);
        await loadCatalogueRows(p, rows(p), 54);
        const native = await entry(p, peach).getAttribute("data-honey-id");
        await entry(p, peach)
          .getByLabel("置顶费什肯桃子蜂蜜", { exact: true })
          .click();
        await p.goto(base + list, { waitUntil: "networkidle" });
        await rows(p).first().waitFor();
        assert.equal(await rows(p).count(), 36);
        const pinned = label(p, "置顶花蜜");
        assert.equal(await pinned.locator("[data-honey-id]").count(), 1);
        assert.equal(
          await pinned
            .locator("[data-honey-id]")
            .first()
            .getAttribute("data-honey-id"),
          native,
        );
        assert.equal(
          await label(p, "花蜜查询结果").locator("[data-honey-id]").count(),
          35,
        );
        await p.goto(base + settings);
        await selectSettingsMods(p, packs, []);
        await p.goto(base + list);
        await rows(p).first().waitFor();
        assert.equal(await rows(p).count(), 7);
        assert.equal(await entry(p, native).count(), 0);
        const saved = await p.evaluate(
          () =>
            JSON.parse(localStorage.getItem("stardew-mobile-preferences-v19"))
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
      await visible(p.getByText("共 54 条结果", { exact: true })).waitFor();
      assert.equal(await rows(p).count(), 36);
      const scroller = visible(
        p
          .locator(".taro_page")
          .filter({ has: p.getByLabel("搜索花蜜", { exact: true }) }),
      );
      await revealNextListBatch(p, rows(p));
      assert.equal(await rows(p).count(), 54);
      const laterEntry = rows(p).nth(40);
      const native = await laterEntry.getAttribute("data-honey-id");
      assert(native);
      await laterEntry.evaluate((row) =>
        row.scrollIntoView({ block: "center" }),
      );
      const before = await scroller.evaluate((n) => n.scrollTop);
      assert(before > 200);
      await laterEntry.getByLabel(/^查看.+花蜜详情$/).click();
      const detailView = visible(p.locator("[data-honey-detail-id]"));
      await detailView.waitFor();
      assert.equal(
        await detailView.getAttribute("data-honey-detail-id"),
        native,
      );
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
      const after = await scroller.evaluate((n) => n.scrollTop);
      assert.equal(await rows(p).count(), 54);
      await label(p, "搜索花蜜").locator("input").fill("费什肯桃子蜂蜜");
      await visible(p.getByText("共 1 条结果", { exact: true })).waitFor();
      assert.equal(await rows(p).count(), 1);
      assert(await entry(p, peach).count());
      await label(p, "清除花蜜搜索").click();
      await visible(p.getByText("共 54 条结果", { exact: true })).waitFor();
      assert.equal(await rows(p).count(), 36);
      return {
        before,
        after,
        returnedRows: 54,
        detailId: native,
        resetRows: 36,
      };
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
        path.join(
          root,
          ".build/mobile/h5/validation/mobile-honey-browser.json",
        ),
      JSON.stringify(report, null, 2),
    );
    console.log(JSON.stringify(report));
  }
}
main().catch(() => {
  process.exitCode = 1;
});
