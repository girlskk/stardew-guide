/* Actual H5 settings, shared pins and concise list presentation. No source overlay. */
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { listenHttp } = require("../helpers/listen-http.cjs");
const {
  withSettingsSection,
  selectMods,
  setSettingsSwitch,
} = require("../helpers/mobile-settings.cjs");

const options = {};
for (let index = 2; index < process.argv.length; index += 2) {
  const name = process.argv[index];
  assert(["--chrome", "--playwright", "--output", "--run-id"].includes(name));
  assert(process.argv[index + 1], `Missing value for ${name}`);
  options[name] = process.argv[index + 1];
}
const { chromium, devices } = require(options["--playwright"] || "playwright");
const root = path.resolve(__dirname, "../..");
const product = path.join(root, ".build/mobile/h5");
const output =
  options["--output"] ||
  path.join(
    root,
    "outputs/checks/current/mobile-settings-presentation-browser.json",
  );
const chrome =
  options["--chrome"] ||
  "C:/Program Files/Google/Chrome/Application/chrome.exe";
const storageKey = "stardew-mobile-preferences-v14";
const skills = [
  { id: "farming", native: "0", label: "耕种" },
  { id: "foraging", native: "2", label: "采集" },
  { id: "fishing", native: "1", label: "钓鱼" },
  { id: "mining", native: "3", label: "采矿" },
  { id: "combat", native: "4", label: "战斗" },
];
const eventLabels = [
  "古物鉴定指南",
  "苏珊加工奖励",
  "摩根畜产品奖励（任意玩家）",
  "摩根畜产品奖励（当前玩家）",
  "玛妮奶酪奖励",
  "蜂蜜加工邮件（Sig）",
  "熊的知识",
  "里维拉鱼价事件",
];
const eventSummaries = [
  "古物鉴定指南",
  "苏珊",
  "摩根（任意玩家）",
  "摩根（当前玩家）",
  "玛妮奶酪",
  "蜂蜜邮件",
  "熊的知识",
  "里维拉鱼价",
];
const report = {
  runId: options["--run-id"] || randomUUID(),
  startedAt: new Date().toISOString(),
  artifact: ".build/mobile/h5/index.html",
  viewport: { width: 393, height: 852 },
  device: "iPhone 16",
  scope: [
    "actual H5 catalogue/My selection summaries and dedicated Mod/event pages",
    "native Mod identities, eight existing event conditions and Morgan implication",
    "legal profession branches, return/reload persistence and vanilla bear prices",
    "shared fish/forage pin appearance, hit area, pin/unpin and detail navigation",
    "affected list copy and horizontal fit at the approved viewport",
  ],
  notChecked: [
    "WeChat runtime",
    "full domain acceptance",
    "performance budgets",
  ],
  node: process.version,
  checks: [],
  errors: [],
  status: "running",
};
const visible = (locator) => locator.filter({ visible: true });
const label = (page, value) => visible(page.getByLabel(value, { exact: true }));
const route = (page) =>
  new URL(page.url()).hash.replace(/^#/, "").split("?")[0];
const checkbox = (page, value) =>
  label(page, value).locator('input[type="checkbox"]');
const summary = (page, section) =>
  label(page, section === "mods" ? "选择 Mod" : "选择事件");
const rows = (page, domain) =>
  visible(page.locator(`[role="listitem"][data-${domain}-id]`));
const row = (page, domain, id) =>
  visible(
    page.locator(`[role="listitem"][data-${domain}-id=${JSON.stringify(id)}]`),
  );
const ordinaryPrice = (page, amount) =>
  visible(
    page.getByRole("table", { name: "售价与食用", exact: true }),
  ).getByRole("cell", { name: `普通品质售价 ${amount} g`, exact: true });
const save = () => {
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, JSON.stringify(report, null, 2));
};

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
    if (pathname === "/favicon.ico") return void response.writeHead(204).end();
    const file = path.resolve(
      product,
      "." + (pathname === "/" ? "/index.html" : pathname),
    );
    if (
      !file.startsWith(product + path.sep) ||
      !fs.existsSync(file) ||
      !fs.statSync(file).isFile()
    )
      return void response.writeHead(404).end("Not found");
    response.writeHead(200, {
      "Content-Type": mime[path.extname(file)] || "application/octet-stream",
    });
    fs.createReadStream(file).pipe(response);
  } catch {
    response.writeHead(400).end("Invalid path");
  }
});

async function check(id, action) {
  try {
    report.checks.push({ id, status: "passed", evidence: await action() });
  } catch (error) {
    report.checks.push({ id, status: "failed", message: error.stack });
    throw error;
  } finally {
    save();
  }
}

async function readPreferences(page) {
  return page.evaluate((key) => {
    const stored = JSON.parse(localStorage.getItem(key));
    return stored?.data;
  }, storageKey);
}

async function waitPreference(page, field, expected) {
  await page.waitForFunction(
    ({ key, field, expected }) => {
      const stored = JSON.parse(localStorage.getItem(key))?.data;
      return JSON.stringify(stored?.[field]) === JSON.stringify(expected);
    },
    { key: storageKey, field, expected },
  );
}

async function my(page) {
  if (route(page) !== "/pages/settings/index")
    await page.goto(report.url + "#/pages/settings/index");
  await label(page, "耕种5级职业").waitFor();
  await summary(page, "mods").waitFor();
  await summary(page, "events").waitFor();
}

async function selectionTags(page, section) {
  return summary(page, section)
    .locator("[data-selection-id]")
    .evaluateAll((elements) =>
      elements.map((element) => ({
        id: element.getAttribute("data-selection-id"),
        text: element.textContent.trim(),
      })),
    );
}

async function assertSummary(page, section, expectedLabels, showAdd) {
  const button = summary(page, section);
  const tags = await selectionTags(page, section);
  assert.deepEqual(
    tags.map((tag) => tag.text).sort(),
    [...expectedLabels].sort(),
  );
  assert.equal(new Set(tags.map((tag) => tag.id)).size, tags.length);
  assert(
    tags.every((tag) => tag.id),
    "Selection tags retain explicit identities",
  );
  assert.equal(await button.getByText(/^[＋+]$/).count(), showAdd ? 1 : 0);
  if (!expectedLabels.length)
    assert.equal(await button.getByText("未选择", { exact: true }).count(), 1);
  return tags;
}

async function noOverflow(page) {
  const size = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    scrollWidth: Math.max(
      document.documentElement.scrollWidth,
      document.body.scrollWidth,
    ),
  }));
  assert(size.scrollWidth <= size.width + 1, JSON.stringify(size));
  return size;
}

async function professionGeometry(page) {
  const evidence = [];
  for (const skill of skills) {
    const group = visible(
      page.locator(`[data-skill-id=${JSON.stringify(skill.id)}]`),
    );
    assert.equal(await group.count(), 1);
    assert.equal(
      await group.getAttribute("data-native-skill-id"),
      skill.native,
    );
    const name = await group
      .getByText(skill.label, { exact: true })
      .boundingBox();
    const pickers = [];
    for (const level of [5, 10]) {
      const control = group.getByLabel(`${skill.label}${level}级职业`, {
        exact: true,
      });
      if (await control.count())
        pickers.push({ level, ...(await control.boundingBox()) });
    }
    assert(name && pickers.length, `Visible profession row: ${skill.id}`);
    for (const picker of pickers) {
      assert(picker.width > 0 && picker.height > 0, JSON.stringify(picker));
      assert(
        name.x + name.width <= picker.x + 1,
        `${skill.id}: the name stays left of its choice`,
      );
      assert(
        Math.min(name.y + name.height, picker.y + picker.height) >
          Math.max(name.y, picker.y),
        `${skill.id}: name and choice occupy one horizontal row`,
      );
    }
    if (pickers.length === 2) {
      assert(
        pickers[0].x + pickers[0].width <= pickers[1].x + 1,
        `${skill.id}: 5/10 choices stay side by side`,
      );
      assert(
        Math.abs(pickers[0].y - pickers[1].y) <= 2,
        `${skill.id}: both choices share a row`,
      );
    }
    evidence.push({ id: skill.id, nativeSkillId: skill.native, name, pickers });
  }
  return { rows: evidence, fit: await noOverflow(page) };
}

async function choose(page, name, index) {
  const picker = visible(
    page
      .locator("taro-picker-core")
      .filter({ has: page.getByLabel(name, { exact: true }) }),
  );
  await picker.getByLabel(name, { exact: true }).click();
  const group = visible(page.locator(".weui-picker__group"));
  await group.waitFor();
  await group.hover();
  let selected = Number(
    await picker.locator('input[type="hidden"]').first().inputValue(),
  );
  const bounds = await group.boundingBox();
  assert(bounds);
  for (let attempt = 0; selected !== index && attempt < 5; attempt++) {
    const difference = Math.max(-2, Math.min(2, index - selected));
    selected += difference;
    await page.mouse.move(
      bounds.x + bounds.width / 2,
      bounds.y + bounds.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      bounds.x + bounds.width / 2,
      bounds.y + bounds.height / 2 - difference * 34,
      { steps: Math.max(2, Math.abs(difference) * 3) },
    );
    await page.mouse.up();
    await page.waitForFunction(
      (target) => {
        const active = [
          ...document.querySelectorAll(".weui-picker__content"),
        ].find((element) => element.getBoundingClientRect().width > 0);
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
  assert.equal(
    selected,
    index,
    "Bounded native picker interaction reaches the selected row",
  );
  await visible(page.getByText("确定", { exact: true })).click();
  await group.waitFor({ state: "hidden" });
  assert.equal(
    await picker.locator('input[type="hidden"]').first().inputValue(),
    String(index),
  );
}

async function pinStyle(button) {
  const style = await button.evaluate((element) => {
    const main = getComputedStyle(element);
    const after = getComputedStyle(element, "::after");
    const rect = element.getBoundingClientRect();
    return {
      width: rect.width,
      height: rect.height,
      expectedHit: (88 * innerWidth) / 750,
      border: [
        main.borderTopWidth,
        main.borderRightWidth,
        main.borderBottomWidth,
        main.borderLeftWidth,
      ],
      boxShadow: main.boxShadow,
      afterBorder: [
        after.borderTopWidth,
        after.borderRightWidth,
        after.borderBottomWidth,
        after.borderLeftWidth,
      ],
      afterShadow: after.boxShadow,
    };
  });
  assert(
    style.border.every((value) => parseFloat(value) === 0),
    JSON.stringify(style),
  );
  assert(
    style.afterBorder.every((value) => parseFloat(value) === 0),
    JSON.stringify(style),
  );
  assert.equal(style.boxShadow, "none");
  assert.equal(style.afterShadow, "none");
  assert(style.width >= 44 && style.height >= 44, JSON.stringify(style));
  assert(
    Math.abs(style.width - style.expectedHit) < 1 &&
      Math.abs(style.height - style.expectedHit) < 1,
    JSON.stringify(style),
  );
  return style;
}

async function pinJourney(page, domain, item) {
  const listRoute =
    domain === "fish" ? "/pages/fish-list/index" : "/forage/pages/list/index";
  const name = domain === "fish" ? "鱼类" : "采集品";
  await page.goto(report.url + "#" + listRoute);
  await rows(page, domain).first().waitFor();
  await label(page, "搜索" + name)
    .locator("input")
    .fill(item.name);
  const entry = row(page, domain, item.id);
  await entry.waitFor();
  const before = await pinStyle(
    entry.getByLabel("置顶" + item.name, { exact: true }),
  );
  await entry.getByLabel("置顶" + item.name, { exact: true }).click();
  await entry.getByLabel("取消置顶" + item.name, { exact: true }).waitFor();
  assert.equal(route(page), listRoute, "Pinning does not navigate to details");
  assert.equal(
    await visible(page.getByRole("list", { name: "置顶" + name, exact: true }))
      .locator(`[data-${domain}-id]`)
      .count(),
    1,
  );
  await page.waitForFunction(
    ({ key, id }) =>
      JSON.parse(localStorage.getItem(key))?.data?.pinnedIds.includes(id),
    { key: storageKey, id: "(O)" + item.id },
  );
  assert((await readPreferences(page)).pinnedIds.includes("(O)" + item.id));
  const pinned = await pinStyle(
    entry.getByLabel("取消置顶" + item.name, { exact: true }),
  );
  await entry.getByLabel("取消置顶" + item.name, { exact: true }).click();
  await entry.getByLabel("置顶" + item.name, { exact: true }).waitFor();
  assert.equal(
    route(page),
    listRoute,
    "Unpinning does not navigate to details",
  );
  await page.waitForFunction(
    ({ key, id }) =>
      !JSON.parse(localStorage.getItem(key))?.data?.pinnedIds.includes(id),
    { key: storageKey, id: "(O)" + item.id },
  );
  assert(!(await readPreferences(page)).pinnedIds.includes("(O)" + item.id));
  const detailLabel =
    domain === "fish" ? `查看${item.name}详情` : `查看${item.name}采集品详情`;
  await entry.getByLabel(detailLabel, { exact: true }).click();
  await page.waitForFunction(
    (expected) => location.hash.includes(expected),
    domain === "fish" ? "/pages/fish/index" : "/forage/pages/item/index",
  );
  await visible(
    page.getByRole("table", { name: "售价与食用", exact: true }),
  ).waitFor();
  assert.equal(
    new URLSearchParams(new URL(page.url()).hash.split("?")[1]).get("id"),
    item.id,
  );
  await label(page, "返回上页").last().waitFor();
  await label(page, "返回上页").last().click();
  await label(page, "搜索" + name)
    .locator("input")
    .waitFor();
  await entry.waitFor();
  assert.equal(
    await label(page, "搜索" + name)
      .locator("input")
      .inputValue(),
    item.name,
  );
  return {
    id: item.id,
    before,
    pinned,
    detailNavigation: true,
    fit: await noOverflow(page),
  };
}

async function main() {
  let browser, context, page;
  try {
    assert.equal(
      process.platform,
      "win32",
      "Acceptance target is Windows Chrome",
    );
    assert(fs.existsSync(chrome), `Chrome executable: ${chrome}`);
    const fishFile = path.join(root, ".build/mobile/data/catalogue.json");
    const forageFile = path.join(product, "static/data/forage.json");
    const fish = JSON.parse(fs.readFileSync(fishFile, "utf8"));
    const forage = JSON.parse(fs.readFileSync(forageFile, "utf8"));
    const packs = fish.profiles.modded.contentPacks.filter(
      (pack) => pack.id !== "V",
    );
    const allMods = packs.map((pack) => pack.id);
    const blackberry = forage.profiles.vanilla.items.find(
      (item) => item.id === "410",
    );
    const nativeFish = fish.profiles.vanilla.fish.find(
      (item) => item.id === "128",
    );
    assert(blackberry && nativeFish && allMods.includes("SVE"));
    assert.equal(blackberry.prices.none[0], 20);
    assert.equal(blackberry.prices.bear[0], 60);
    const entrypoint = path.join(product, "index.html");
    const entryAssets = [
      ...fs
        .readFileSync(entrypoint, "utf8")
        .matchAll(/(?:src|href)=["']\.\/([^"'#]+)["']/g),
    ]
      .map((match) => path.resolve(product, match[1]))
      .filter(
        (file) => file.startsWith(product + path.sep) && fs.existsSync(file),
      );
    report.inputs = [
      ...new Set([entrypoint, ...entryAssets, fishFile, forageFile]),
    ].map((file) => ({
      path: path.relative(root, file).replaceAll(path.sep, "/"),
      bytes: fs.statSync(file).size,
      modifiedAt: fs.statSync(file).mtime.toISOString(),
    }));
    report.provenance = {
      fish: fish.profiles.vanilla.provenance,
      forage: forage.profiles.vanilla.provenance,
    };
    const port = await listenHttp(server, { startPort: 25240 });
    report.url = `http://127.0.0.1:${port}/`;
    browser = await chromium.launch({ executablePath: chrome, headless: true });
    report.chrome = browser.version();
    context = await browser.newContext({
      ...devices["iPhone 16"],
      viewport: report.viewport,
      locale: "zh-CN",
      timezoneId: "Asia/Shanghai",
    });
    page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on("pageerror", (error) =>
      report.errors.push({ type: "pageerror", message: error.message }),
    );
    page.on("response", (response) => {
      if (response.status() >= 400)
        report.errors.push({
          type: "http",
          url: response.url(),
          status: response.status(),
        });
    });
    page.on("requestfailed", (request) => {
      if (request.failure()?.errorText !== "net::ERR_ABORTED")
        report.errors.push({
          type: "requestfailed",
          url: request.url(),
          message: request.failure()?.errorText,
        });
    });
    await page.goto(report.url + "#/pages/settings/index");
    await my(page);

    await check("my-summary-and-mod-selection-matrix", async () => {
      assert.equal(
        await visible(page.locator('input[type="checkbox"]')).count(),
        0,
      );
      for (const text of [
        "本地偏好",
        "资料说明",
        "拓展 Mod",
        "先选择 5 级职业，再选择该分支下的 10 级职业。各技能分别保存。",
        "原版内容始终保留，各个拓展 Mod 可以单独开启或关闭。",
        "当前资料基于已核实的 Mod 组合，不模拟任意安装组合下的补丁变化。",
      ])
        assert.equal(
          await visible(page.getByText(text, { exact: true })).count(),
          0,
        );
      const headings = [];
      for (const text of ["Mod", "事件", "职业"])
        headings.push({
          text,
          ...(await visible(
            page.getByText(text, { exact: true }),
          ).boundingBox()),
        });
      assert(
        headings[0].y < headings[1].y && headings[1].y < headings[2].y,
        "My sections appear as Mod, events, professions",
      );
      await assertSummary(page, "events", [], true);
      const states = [
        [],
        ["SVE"],
        allMods,
        allMods.filter((id) => id !== "SVE"),
      ];
      const evidence = [];
      for (const selected of states) {
        await selectMods(page, packs, selected);
        const tags = await assertSummary(
          page,
          "mods",
          ["原版", ...selected],
          selected.length !== allMods.length,
        );
        assert.deepEqual(
          tags.map((tag) => tag.id).sort(),
          ["V", ...selected].sort(),
        );
        evidence.push({ selected, tags });
      }
      await page.reload();
      await my(page);
      await assertSummary(page, "mods", ["原版", ...states[3]], true);
      await selectMods(page, packs, []);
      assert.equal((await readPreferences(page)).schemaVersion, 14);
      return {
        states: evidence,
        sectionOrder: headings.map((heading) => heading.text),
        reload: true,
        fullSelectionCanReopenAndDeselect: true,
        fit: await noOverflow(page),
      };
    });

    await check(
      "catalogue-mod-entry-returns-to-origin-and-keeps-query",
      async () => {
        await page.goto(report.url + "#/pages/catalogue/index");
        await label(page, "搜索图鉴分类").waitFor();
        const categories = () =>
          visible(page.locator('[role="listitem"][data-category-id]'));
        assert.equal(await categories().count(), 17);
        assert.equal(
          await visible(page.locator("[data-category-count]")).count(),
          15,
        );
        assert.equal(
          await visible(page.getByText("Mod", { exact: true })).count(),
          0,
          "Catalogue keeps the shared entry without a section heading",
        );
        assert.equal(
          await visible(page.getByText(/^(拓展 )?Mod · 已选/)).count(),
          0,
        );
        await assertSummary(page, "mods", ["原版"], true);
        await page.evaluate(() => window.scrollTo(0, 60));
        await summary(page, "mods").scrollIntoViewIfNeeded();
        const scrollBefore = await page.evaluate(() => scrollY);
        await selectMods(page, packs, ["SVE"]);
        assert.equal(route(page), "/pages/catalogue/index");
        await assertSummary(page, "mods", ["原版", "SVE"], true);
        await page.waitForFunction(
          (expected) => Math.abs(scrollY - expected) <= 2,
          scrollBefore,
        );
        const scrollAfter = await page.evaluate(() => scrollY);
        await label(page, "搜索图鉴分类").locator("input").fill("鱼");
        const filtered = await categories().evaluateAll((elements) =>
          elements.map((element) => element.getAttribute("data-category-id")),
        );
        assert(filtered.length > 0 && filtered.length < 17);
        await selectMods(page, packs, allMods);
        assert.equal(route(page), "/pages/catalogue/index");
        assert.equal(
          await label(page, "搜索图鉴分类").locator("input").inputValue(),
          "鱼",
        );
        await assertSummary(page, "mods", ["原版", ...allMods], false);
        assert.deepEqual(
          await categories().evaluateAll((elements) =>
            elements.map((element) => element.getAttribute("data-category-id")),
          ),
          filtered,
        );
        await selectMods(page, packs, []);
        assert.equal(route(page), "/pages/catalogue/index");
        await assertSummary(page, "mods", ["原版"], true);
        await label(page, "搜索图鉴分类").locator("input").fill("");
        await visible(page.getByText("我的", { exact: true }))
          .last()
          .click();
        await my(page);
        await assertSummary(page, "mods", ["原版"], true);
        return {
          categories: 17,
          openCategories: 15,
          sourceSelection: ["SVE"],
          fullSelectionStillEditable: true,
          filteredCategories: filtered,
          scrollBefore,
          scrollAfter,
          returnedToCatalogue: true,
          mySummarySynchronized: true,
        };
      },
    );

    await check(
      "eight-events-morgan-implication-and-retained-mod-choices",
      async () => {
        await selectMods(page, packs, allMods);
        await withSettingsSection(page, "events", async () => {
          assert.equal(
            await visible(page.locator("[data-event-id]")).count(),
            8,
          );
          const beforeInfo = await readPreferences(page);
          const description = /已阅读该书籍时开启/;
          assert.equal(
            await visible(page.getByText(description)).count(),
            0,
            "Event explanations are absent until requested",
          );
          await label(page, "查看古物鉴定指南说明").click();
          await visible(page.getByText(description)).last().waitFor();
          assert.deepEqual(
            await readPreferences(page),
            beforeInfo,
            "Opening event information does not toggle a condition",
          );
          await visible(page.getByText("知道了", { exact: true })).click();
          await visible(page.getByText("知道了", { exact: true })).waitFor({
            state: "hidden",
          });
          assert.equal(route(page), "/pages/events/index");
          assert.deepEqual(await readPreferences(page), beforeInfo);
          assert.equal(await visible(page.getByText(description)).count(), 0);
          for (const value of eventLabels)
            await checkbox(page, value).setChecked(true);
          const identities = await visible(
            page.locator("[data-event-id]"),
          ).evaluateAll((elements) =>
            elements.map((element) => element.getAttribute("data-event-id")),
          );
          assert.equal(new Set(identities).size, 8);
          assert(identities.every((id) => Array.isArray(JSON.parse(id))));
        });
        const allTags = await assertSummary(
          page,
          "events",
          eventSummaries,
          false,
        );
        await setSettingsSwitch(page, "events", "苏珊加工奖励", false);
        await assertSummary(
          page,
          "events",
          eventSummaries.filter((value) => value !== "苏珊"),
          true,
        );
        await withSettingsSection(page, "events", async () => {
          const any = checkbox(page, "摩根畜产品奖励（任意玩家）");
          const current = checkbox(page, "摩根畜产品奖励（当前玩家）");
          await any.setChecked(false);
          assert.equal(await current.isChecked(), false);
          await current.setChecked(true);
          assert.equal(await any.isChecked(), true);
          await current.setChecked(false);
          assert.equal(await any.isChecked(), true);
          await any.setChecked(false);
          assert.equal(await current.isChecked(), false);
          await current.setChecked(true);
        });
        const before = await readPreferences(page);
        await selectMods(page, packs, []);
        const after = await readPreferences(page);
        for (const key of [
          "artifactBook",
          "bearKnowledge",
          "rivera",
          "artisanEvents",
        ])
          assert.deepEqual(
            after[key],
            before[key],
            `Closing Mods preserves ${key}`,
          );
        await page.reload();
        await my(page);
        const reloaded = await readPreferences(page);
        assert.deepEqual(reloaded.artisanEvents, before.artisanEvents);
        assert.equal(reloaded.bearKnowledge, true);
        assert.deepEqual(reloaded.selectedMods, []);
        const reloadedTags = await assertSummary(
          page,
          "events",
          eventSummaries.filter((value) => value !== "苏珊"),
          true,
        );
        assert.deepEqual(
          reloadedTags,
          allTags.filter((tag) => tag.text !== "苏珊"),
          "Event tag identities and selected labels survive reload",
        );
        return {
          eventIdentities: allTags.map((tag) => tag.id),
          eventInformationModal: true,
          informationDoesNotToggleSelection: true,
          morganCurrentImpliesAny: true,
          anyOffClearsCurrent: true,
          closedModPreferencesRetained: true,
        };
      },
    );

    await check("vanilla-bear-knowledge-price-chain", async () => {
      await setSettingsSwitch(page, "events", "熊的知识", false);
      const itemUrl = report.url + "#/forage/pages/item/index?id=410";
      await page.goto(itemUrl);
      await ordinaryPrice(page, 20).waitFor();
      await my(page);
      await setSettingsSwitch(page, "events", "熊的知识", true);
      await page.goto(itemUrl);
      await ordinaryPrice(page, 60).waitFor();
      await page.reload();
      await ordinaryPrice(page, 60).waitFor();
      return {
        nativeItemId: "410",
        before: 20,
        after: 60,
        selectedMods: [],
        reload: true,
      };
    });

    await check("legal-profession-branches-and-reload", async () => {
      await my(page);
      const emptyGeometry = await professionGeometry(page);
      for (const skill of ["耕种", "采集", "钓鱼", "采矿", "战斗"])
        assert.equal(await label(page, skill + "10级职业").count(), 0);
      await choose(page, "耕种5级职业", 2);
      await choose(page, "耕种10级职业", 1);
      const selectedGeometry = await professionGeometry(page);
      assert.deepEqual((await readPreferences(page)).professions.farming, {
        level5: "1",
        level10: "4",
      });
      await choose(page, "耕种5级职业", 1);
      assert.deepEqual((await readPreferences(page)).professions.farming, {
        level5: "0",
        level10: null,
      });
      await choose(page, "耕种10级职业", 2);
      await page.reload();
      await my(page);
      assert.deepEqual((await readPreferences(page)).professions.farming, {
        level5: "0",
        level10: "3",
      });
      await choose(page, "耕种5级职业", 0);
      assert.equal(await label(page, "耕种10级职业").count(), 0);
      const saved = await readPreferences(page);
      assert(
        Object.values(saved.professions).every(
          (value) => value.level5 === null && value.level10 === null,
        ),
      );
      await waitPreference(page, "bearKnowledge", true);
      return {
        artisanBranch: ["1", "4"],
        changedBranch: ["0", "3"],
        incompatibleLevel10Cleared: true,
        otherSkillsUnchanged: true,
        reload: true,
        emptyGeometry,
        selectedGeometry,
      };
    });

    await check("shared-fish-and-forage-borderless-pins", async () => {
      const fishEvidence = await pinJourney(page, "fish", nativeFish);
      const forageEvidence = await pinJourney(page, "forage", blackberry);
      return { fish: fishEvidence, forage: forageEvidence };
    });

    await check("concise-list-copy-and-meaningful-price-basis", async () => {
      const targets = [
        [
          "/artisan/pages/list/index",
          "工匠物品图鉴",
          "按真实原料和生产分支查单件售价与食用效果。",
        ],
        [
          "/artisan/pages/honey-list/index",
          "花蜜图鉴",
          "按蜜源查看蜂蜜售价、生产条件与相关资料。",
        ],
        [
          "/plants/pages/list/index?kind=tree",
          "树图鉴",
          "查生长、产季、产物和获取方式。",
        ],
        [
          "/animals/pages/list/index",
          "动物图鉴",
          "查看动物的获取方式、饲养条件与产出。",
        ],
        [
          "/animals/pages/products/index",
          "畜产品图鉴",
          "查看动物产物、品质售价、食用效果与加工用途。",
        ],
        [
          "/devices/pages/list/index",
          "设备图鉴",
          "查看设备的获取方式、制作材料与加工规则。",
        ],
      ];
      const evidence = [];
      for (const [target, title, removedSubtitle] of targets) {
        await page.goto(report.url + "#" + target);
        await visible(page.getByText(title, { exact: true })).waitFor();
        await visible(page.locator('[role="listitem"]')).first().waitFor();
        assert.equal(
          await visible(
            page.getByText(removedSubtitle, { exact: true }),
          ).count(),
          0,
        );
        if (title === "动物图鉴")
          assert(
            await visible(page.getByText("购买参考", { exact: true })).count(),
          );
        if (title === "树图鉴")
          assert(await visible(page.getByText(/产物单价/)).count());
        evidence.push({
          route: target,
          removedSubtitle,
          fit: await noOverflow(page),
        });
      }
      return evidence;
    });
    assert.deepEqual(report.errors, []);
    report.status = "passed";
  } catch (error) {
    report.status = "failed";
    report.failure = {
      message: error.message,
      stack: error.stack,
      route: page && !page.isClosed() ? page.url() : null,
    };
    throw error;
  } finally {
    if (browser) await browser.close();
    if (server.listening) await new Promise((resolve) => server.close(resolve));
    report.finishedAt = new Date().toISOString();
    save();
    console.log(JSON.stringify(report));
  }
}
main().catch(() => {
  process.exitCode = 1;
});
