// Actual generated handbook in desktop Windows Chrome.
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const { settledRoute } = require("../helpers/route-target.cjs");
const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  const key = process.argv[i]?.slice(2);
  assert(
    process.argv[i]?.startsWith("--") &&
      [
        "candidate",
        "build-root",
        "output",
        "temp",
        "playwright",
        "chrome",
        "profiles",
        "protocols",
        "presentations",
        "visual-output",
      ].includes(key) &&
      process.argv[i + 1] &&
      !Object.hasOwn(args, key),
    "Explicit unique --name value required",
  );
  args[key] = process.argv[i + 1];
}
for (const key of [
  "candidate",
  "build-root",
  "output",
  "temp",
  "playwright",
  "chrome",
]) {
  assert(args[key], "Missing --" + key);
}
const candidate = path.resolve(args.candidate);
const bytes = fs.readFileSync(candidate);
const book = readHandbook(candidate);
const output = path.resolve(args.output);
const temporary = path.resolve(args.temp);
const profiles = (args.profiles || "vanilla,modded").split(",");
const protocols = (args.protocols || "file,http").split(",");
const presentations = (args.presentations || "desktop").split(",");
for (const value of profiles) {
  assert(["vanilla", "modded"].includes(value));
}
for (const value of protocols) {
  assert(["file", "http"].includes(value));
}
for (const value of presentations) {
  assert(["desktop"].includes(value));
}
const { chromium } = require(path.resolve(args.playwright));
const packs = book.profiles.modded.contentPacks.map((pack) => pack.id);
const views = ["devices", "crops", "animals", "fish", "info"];
const labels = [
  "设备图鉴",
  "作物加工图鉴",
  "动物产物加工图鉴",
  "鱼类加工图鉴",
  "加工说明",
];
const topics = [
  "processing",
  "time",
  "controls",
  "products",
  "fish-processing",
  "smoking",
  "environment",
  "events",
];
const viewports = {
  desktop: {
    width: 1440,
    height: 900,
  },
};
const previous = fs.existsSync(output)
  ? JSON.parse(fs.readFileSync(output, "utf8"))
  : null;
const priorAttempts = [...(previous?.previousAttempts || [])];
if (previous?.checks.some((row) => row.status === "failed")) {
  priorAttempts.push({
    artifact: previous.artifact,
    startedAt: previous.startedAt,
    finishedAt: previous.finishedAt,
    counts: previous.counts,
    failures: previous.checks
      .filter((row) => row.status === "failed")
      .map((row) => ({
        protocol: row.protocol,
        profile: row.profile,
        presentation: row.presentation,
        id: row.id,
        error: row.error.split("\n")[0],
      })),
  });
}
const report = {
  schemaVersion: 1,
  batch: "processing-navigation-help",
  startedAt: new Date().toISOString(),
  artifact: {
    path: candidate,
    bytes: bytes.length,
    format: book.rawPayload.format,
  },
  buildRoot: path.resolve(args["build-root"]),
  environment: {
    platform: process.platform,
    node: process.version,
    chromeExecutable: path.resolve(args.chrome),
    playwright: require(
      path.join(path.resolve(args.playwright), "package.json"),
    ).version,
    headless: true,
    viewports,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  },
  selection: {
    profiles,
    protocols,
    presentations,
  },
  scope:
    "Same-batch unmodified single-file handbook; processing equipment " +
    "default and native beehouse/slime/crafting equipment coverage, five " +
    "current views, unified complete help, native cached owners, crop " +
    "planning link and global event help in Windows Chrome over file and HTTP.",
  previousAttempts: priorAttempts,
  checks: [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
  visualFrames: [],
};
fs.mkdirSync(path.dirname(output), {
  recursive: true,
});
fs.mkdirSync(temporary, {
  recursive: true,
});
const save = () =>
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");

async function press(locator) {
  await locator.click();
}
async function route(page, hash) {
  await page.evaluate((hash) => {
    location.hash = hash;
  }, hash);
  return settledRoute(page);
}
async function select(page, view) {
  await page
    .locator("#app-tabs")
    .getByRole("button", {
      name: labels[views.indexOf(view)],
      exact: true,
    })
    .click();
  return settledRoute(page);
}
async function screenshot(page, identity, name) {
  if (
    !args["visual-output"] ||
    identity.protocol !== "http" ||
    identity.profile !== "modded"
  ) {
    return;
  }
  const directory = path.resolve(args["visual-output"]);
  fs.mkdirSync(directory, {
    recursive: true,
  });
  const filename = path.join(
    directory,
    identity.presentation + "-" + name + ".png",
  );
  await page.screenshot({
    path: filename,
    fullPage: false,
  });
  report.visualFrames.push({
    ...identity,
    name,
    path: filename,
  });
}
async function additionalEquipment(frame) {
  // Independent expectations from the captured native crafting records. These
  // do not derive an expected recipe or learning condition from the product.
  const expected = {
    10: {
      recipeId: "Bee House",
      materials: {
        "(O)388": 40,
        "(O)382": 8,
        "(O)335": 1,
        "(O)724": 1,
      },
      skillId: "Farming",
      level: 3,
    },
    158: {
      recipeId: "Slime Egg-Press",
      materials: {
        "(O)382": 25,
        "(O)82": 1,
        "(O)787": 1,
      },
      skillId: "Combat",
      level: 6,
    },
    156: {
      recipeId: "Slime Incubator",
      materials: {
        "(O)337": 2,
        "(O)766": 100,
      },
      skillId: "Combat",
      level: 8,
    },
  };
  const requiredIds = [
    "10",
    "158",
    "156",
    "25",
    "105",
    "13",
    "20",
    "101",
    "254",
  ];
  const facts = await frame.evaluate(
    () => window.GuideCropInput.facts.equipment.devices,
  );
  const evidence = [];
  const pager = frame.locator(
    '[data-guide-table-pagination="equipment-table"]',
  );
  const position = pager.locator('input[type="number"]');
  const pages = Number(await position.getAttribute("max"));
  assert(Number.isInteger(pages) && pages > 0);
  const displayedIds = [];
  for (let page = 1; page <= pages; page++) {
    assert.equal(await position.inputValue(), String(page));
    displayedIds.push(
      ...(await frame
        .locator("#equipment-table tbody tr:visible")
        .evaluateAll((rows) => rows.map((row) => row.dataset.equipmentId))),
    );
    if (page < pages) {
      await press(
        pager.getByRole("button", {
          name: "下一页",
        }),
      );
    }
  }
  assert.deepEqual(
    displayedIds.slice().sort(),
    facts.map((row) => row.id).sort(),
  );
  if (pages > 1) {
    await position.fill("1");
    await press(
      pager.getByRole("button", {
        name: "跳转",
      }),
    );
  }
  for (const id of requiredIds) {
    assert(
      facts.some((row) => row.id === id),
      "Complete production equipment facts include native " + id,
    );
    assert.equal(
      displayedIds.filter((value) => value === id).length,
      1,
      "Complete equipment table includes native " + id,
    );
  }
  for (const [id, fixture] of Object.entries(expected)) {
    const device = facts.find((row) => row.id === id);
    assert(device, "Equipment catalogue includes native device " + id);
    assert(
      device.description &&
        device.acquisition.summary &&
        device.acquisition.detail &&
        device.acquisition.sourceRefs.length,
      "Device " + id + " has description and sourced acquisition details",
    );
    assert(
      device.recipes.length,
      "Device " + id + " includes its native crafting recipe",
    );
    const native = device.recipes.find(
      (recipe) => recipe.id === fixture.recipeId,
    );
    assert(native, "Device " + id + " has its captured native recipe ID");
    assert.equal(native.output.itemId, "(BC)" + id);
    assert.equal(native.output.count, 1);
    assert.deepEqual(
      Object.fromEntries(
        native.materials.map((item) => [item.itemId, item.count]),
      ),
      fixture.materials,
      "Device " + id + " recipe matches the captured material quantities",
    );
    assert.equal(native.unlock.kind, "skill");
    assert.equal(native.unlock.skillId, fixture.skillId);
    assert.equal(native.unlock.level, fixture.level);
    assert.equal(
      native.unlock.native,
      "s " + fixture.skillId + " " + fixture.level,
    );
    await frame.locator("#equipment-search").fill(device.name);
    const row = frame.locator(
      '#equipment-table tr[data-equipment-id="' + id + '"]',
    );
    assert.equal(
      await row.isVisible(),
      true,
      "Device " + id + " is searchable by its displayed name",
    );
    await press(row.locator(".equipment-detail-link"));
    const dialog = frame.locator("#equipment-detail-dialog");
    await dialog.waitFor({
      state: "visible",
    });
    assert.equal(await dialog.getAttribute("data-equipment-id"), id);
    const body = frame.locator("#equipment-detail-content");
    const text = await body.textContent();
    assert.equal(device.acquisition.coverage, "known");
    assert(text.includes(device.acquisition.summary));
    assert(
      !text.includes("获取与学习说明"),
      "Known recipe unlocks are explained once",
    );
    for (const recipe of device.recipes) {
      const section = body.locator(
        "[data-recipe-id=" + JSON.stringify(recipe.id) + "]",
      );
      assert.equal(await section.count(), 1);
      assert(
        (await section.textContent()).includes(
          "学习方式：" + recipe.unlock.label,
        ),
        "Device " + id + " renders the declared learning requirement",
      );
      const materials = await section
        .locator("[data-item-id]")
        .evaluateAll((nodes) =>
          nodes.map((node) => ({
            itemId: node.dataset.itemId,
            count: Number(node.dataset.count),
          })),
        );
      assert.deepEqual(
        materials,
        recipe.materials.map((item) => ({
          itemId: item.itemId,
          count: item.count,
        })),
        "Device " +
          id +
          " renders every material with its native ID and quantity",
      );
    }
    evidence.push({
      id,
      name: device.name,
      recipes: device.recipes.map((recipe) => ({
        id: recipe.id,
        materials: recipe.materials.map(({ itemId, count }) => ({
          itemId,
          count,
        })),
        unlock: recipe.unlock,
      })),
      searchable: true,
      completeMaterialAndLearningDetails: true,
    });
    await press(frame.locator("#equipment-detail-close"));
  }
  await frame.locator("#equipment-search").fill("");
  return {
    requiredIds,
    detailChecks: evidence,
    rows: displayedIds.length,
    pages,
  };
}
async function equipmentSources(frame, identity) {
  const profile = identity.profile;
  const cases = [
    {
      id: "12",
      kind: "recipe",
      selector: "[data-recipe-id]",
      words: ["每次产出", "学习方式"],
    },
    {
      id: "Mill",
      kind: "building",
      selector: "[data-building-id]",
      words: ["建筑建造", "建造者"],
    },
    {
      id: "FishSmoker",
      kind: "shop",
      selector: "[data-shop-id]",
      words: ["购买配方", "商店", "出售条件"],
    },
    ...(profile === "modded"
      ? [
          {
            id: "12",
            kind: "variant",
            selector: "[data-recipe-variant-id]",
            words: ["苏珊制作技巧", "SVE平衡工艺品"],
          },
        ]
      : []),
  ];
  const evidence = [];
  const facts = await frame.evaluate(
    () => window.GuideCropInput.facts.equipment.devices,
  );
  for (const spec of cases) {
    const device = facts.find((row) => row.id === spec.id);
    assert(device);
    await frame.locator("#equipment-search").fill(device.name);
    await press(
      frame.locator(
        '#equipment-table tr[data-equipment-id="' +
          spec.id +
          '"] .equipment-detail-link',
      ),
    );
    await frame.locator("#equipment-detail-dialog").waitFor({
      state: "visible",
    });
    const body = frame.locator("#equipment-detail-content");
    const section = body.locator(spec.selector).first();
    assert.equal(await section.count(), 1);
    assert.equal(
      await body.locator(":scope > details").count(),
      0,
      "Retired source explanation is not generated",
    );
    const explanation = (await body.textContent()).trim();
    for (const word of spec.words) {
      assert(
        explanation.includes(word),
        "The " + spec.kind + " section retains " + word,
      );
    }
    if (spec.kind === "variant") {
      const initial = await section.getAttribute("data-recipe-variant-id");
      const wood = section.locator('[data-item-id="(O)388"]');
      const balanced = section.locator(
        '[data-equipment-preview="sveBalancedCrafting"]',
      );
      assert.equal(
        await section
          .locator('[data-equipment-preview="susanCrafting"]')
          .count(),
        1,
      );
      assert.equal(await wood.getAttribute("data-count"), "30");
      await press(balanced);
      assert.notEqual(
        await section.getAttribute("data-recipe-variant-id"),
        initial,
      );
      assert.equal(await wood.getAttribute("data-count"), "65");
      await press(balanced);
      assert.equal(
        await section.getAttribute("data-recipe-variant-id"),
        initial,
      );
      assert.equal(await wood.getAttribute("data-count"), "30");
    }
    const full = await body.textContent();
    const internalDetails = [
      /(?:runtime|vanilla)\/Data_|mods\/|Data\/(?:CraftingRecipes|Shops|Buildings)|#Recipe/,
      /(?:建筑|商店|条目|制作技巧事件)ID|原始(?:建造|出售)?条件|BalancedCrafting/,
    ];
    assert(
      !internalDetails.some((pattern) => pattern.test(full)),
      "Equipment detail presents readable evidence, without raw asset paths, native IDs or configuration keys",
    );
    for (const sourceRef of device.sourceRefs) {
      assert(
        !full.includes(sourceRef),
        "Internal source references remain outside displayed equipment details",
      );
    }
    evidence.push({
      id: spec.id,
      kind: spec.kind,
      provenanceAbsent: true,
      explanation,
      opened: true,
    });
    await press(frame.locator("#equipment-detail-close"));
  }
  await frame.locator("#equipment-search").fill("");
  return evidence;
}
async function defaultAndMenu(page, identity) {
  await press(page.locator("#app-home-link"));
  await page.locator("#app-home").waitFor({
    state: "visible",
  });
  await page.waitForFunction(
    () => {
      const card = document.querySelector('[data-home-domain="processing"]');
      return card?.dataset.loadState === "ready" && !card.disabled;
    },
    null,
    {
      timeout: 90000,
    },
  );
  await press(page.locator('[data-home-domain="processing"]'));
  const frame = await settledRoute(page);
  assert.equal(
    await page.evaluate(() => location.hash),
    "#/processing/devices",
    "A fresh processing home entry opens equipment",
  );
  assert.equal(await frame.locator("#processing-devices").isVisible(), true);
  assert((await frame.locator("#equipment-table tbody tr").count()) > 0);
  const desktopLabels = await page
    .locator("#app-tabs button")
    .allTextContents();
  assert.deepEqual(desktopLabels, labels);
  // Verify each actual sidebar action against its declared route.
  for (const view of views) {
    await select(page, view);
    const hash = await page.evaluate(() => location.hash);
    assert.equal(hash.split("/")[1], "processing");
    assert.equal(hash.split("/")[2], view);
  }
  await select(page, "devices");
  const completeEquipment = await additionalEquipment(frame);
  const readableEquipmentSources = await equipmentSources(frame, identity);
  return {
    hash: "#/processing/devices",
    views,
    labels,
    equipmentRows: completeEquipment.rows,
    completeEquipment,
    readableEquipmentSources,
  };
}
async function unifiedHelp(page, identity) {
  const frame = await select(page, "info");
  const root = frame.locator("#priority-help");
  assert.equal(await root.isVisible(), true);
  assert.deepEqual(
    await root
      .locator(":scope > details[data-help-topic]")
      .evaluateAll((nodes) => nodes.map((node) => node.dataset.helpTopic)),
    topics,
  );
  assert.equal(await root.locator(".guide-help-tools").count(), 1);
  assert.equal(await root.locator(".guide-help-index").count(), 1);
  const keys = await root
    .locator(".guide-help-index a")
    .evaluateAll((nodes) =>
      nodes.map((node) =>
        node.getAttribute("href").replace("#guide-topic-", ""),
      ),
    );
  assert.deepEqual(keys, topics);
  for (const topic of [
    "processing",
    "products",
    "fish-processing",
    "smoking",
    "events",
  ]) {
    await press(
      root.locator('.guide-help-index a[href="#guide-topic-' + topic + '"]'),
    );
    assert.equal(
      await root
        .locator('[data-help-topic="' + topic + '"]')
        .evaluate((node) => node.open),
      true,
    );
  }
  const crop = root.locator('[data-help-topic="processing"]');
  const text = await crop.textContent();
  assert(
    text.includes("每份") &&
      text.includes("成熟时间") &&
      text.includes("收获次数") &&
      text.includes("种植成本") &&
      text.includes("种植收益规划"),
    "Crop processing help explains per-input returns versus overall crop profit",
  );
  const search = root.locator(".guide-help-tools input");
  await search.fill("鱼卵");
  assert.equal(
    await root.locator('[data-help-topic="fish-processing"]').isVisible(),
    true,
  );
  assert.equal(
    await root
      .locator('[data-help-topic="fish-processing"]')
      .evaluate((node) => node.open),
    true,
  );
  await search.fill("");
  await frame.evaluate(() => scrollTo(0, 0));
  await screenshot(page, identity, "help");
  await press(
    root.locator('.guide-help-index a[href="#guide-topic-processing"]'),
  );
  const link = crop.locator('a[href="星露谷Mod收益全表.html"]');
  assert.equal(await link.count(), 1);
  await press(link);
  await page.waitForFunction(() => location.hash === "#/crops/planting/summer");
  const planting = await settledRoute(page);
  assert.equal(await planting.locator("#season-summer").isVisible(), true);
  const returned = await route(page, "#/processing/info/spring");
  assert.equal(
    returned,
    frame,
    "The unified help owner is reused after crop planning",
  );
  return {
    topics,
    oneSearch: true,
    searchFindsFishRoe: true,
    cropBasis: text.trim(),
    cropPlanningLink: "#/crops/planting/summer",
    cachedHelpOwner: true,
  };
}
async function catalogueCache(page) {
  const equipment = await select(page, "devices");
  await equipment.locator("#equipment-search").fill("酒桶");
  const preferences = await equipment.evaluate(
    () => window.GuidePage.current().preferences,
  );
  const owners = [];
  for (const [view, kind, host] of [
    ["crops", "processing", "#priority-spring"],
    ["animals", "animals", "#animal-catalogue"],
    ["fish", "fish", "#fish-processing"],
  ]) {
    const frame = await select(page, view);
    assert.equal(
      await frame.evaluate(() => document.documentElement.dataset.appKind),
      kind,
    );
    assert.equal(await frame.locator(host).isVisible(), true);
    const buttons = frame.locator(
      host +
        " " +
        (view === "crops" ? "[data-processing-view]" : "[data-atlas-view]"),
    );
    assert.deepEqual(
      await buttons.evaluateAll((nodes) =>
        nodes.map(
          (node) => node.dataset.processingView || node.dataset.atlasView,
        ),
      ),
      ["routes", "compare"],
    );
    assert.equal(
      await frame.evaluate((view) => {
        const preferences = window.GuidePage.current().preferences;
        return view === "crops" ? preferences.view : preferences.atlas.view;
      }, view),
      "routes",
      "Fresh atlases open processing route details",
    );
    if (view !== "crops") {
      const order = await frame
        .locator(host + " .processing-atlas")
        .evaluate((node) => {
          const tabs = node.querySelector(":scope > .guide-view-tabs");
          const controls = node.querySelector(":scope > .atlas-controls");
          const t = tabs.getBoundingClientRect();
          const c = controls.getBoundingClientRect();
          return {
            directChildren:
              [...node.children].indexOf(tabs) <
              [...node.children].indexOf(controls),
            tabBottom: t.bottom,
            controlsTop: c.top,
          };
        });
      assert(
        order.directChildren && order.tabBottom <= order.controlsTop + 1,
        "Actual child tabs precede filter controls on desktop: " +
          JSON.stringify(order),
      );
    }
    const best = await frame
      .locator(
        host +
          " " +
          (view === "crops" ? ".priority-best-only" : "[data-atlas-best]"),
      )
      .evaluate((input) => {
        const label = input.closest("label");
        return {
          last:
            [...label.parentElement.children]
              .filter(
                (node) =>
                  node.matches("input,select,details,label") ||
                  node.querySelector("input,select"),
              )
              .at(-1) === label,
          text: label.textContent.trim(),
          hidden: label.hidden,
        };
      });
    assert(
      best.last && best.text === "仅推荐" && !best.hidden,
      "The final route business filter is exactly 仅推荐: " +
        JSON.stringify(best),
    );
    owners.push({
      view,
      kind,
      defaultView: "routes",
      tabs: ["routes", "compare"],
      tabsBeforeFilters: true,
    });
  }
  const returned = await select(page, "devices");
  assert.equal(returned, equipment);
  assert.equal(
    await returned.locator("#equipment-search").inputValue(),
    "酒桶",
  );
  assert.deepEqual(
    await returned.evaluate(() => window.GuidePage.current().preferences),
    preferences,
  );
  await returned.locator("#equipment-search").fill("");
  return {
    owners,
    equipmentOwnerReused: true,
    queryPreserved: true,
    preferencesPreserved: true,
  };
}
async function eventHelp(page) {
  await select(page, "fish");
  await page.locator("#app-event-picker > summary").click();
  await page.locator("[data-event-help]").click();
  const frame = await settledRoute(page);
  assert.equal(
    await page.evaluate(() => location.hash),
    "#/processing/info/spring/events",
  );
  assert.equal(await frame.locator("#priority-help").isVisible(), true);
  assert.equal(
    await frame
      .locator('[data-help-topic="events"]')
      .evaluate((node) => node.open),
    true,
  );
  assert.equal(await frame.locator(".guide-help-index").count(), 1);
  return {
    hash: "#/processing/info/spring/events",
    owner: "processing",
    eventsOpened: true,
  };
}
async function ingredientDetails(page) {
  const evidence = {
    crops: [],
    animals: [],
    fish: [],
  };
  async function commonName(frame, button, reference) {
    const before = await frame.evaluate(
      () => window.GuidePage.current().preferences,
    );
    const hash = await page.evaluate(() => location.hash);
    await press(button);
    const dialog = page.locator("#item-detail-dialog");
    await dialog.waitFor({
      state: "visible",
    });
    await page.waitForFunction(
      (id) =>
        document.getElementById("item-detail-dialog")?.dataset.itemId === id &&
        document.querySelector("#item-detail-dialog [data-item-section]"),
      reference.id,
    );
    assert.equal(
      await frame.locator("dialog[open]").count(),
      0,
      "Names use the one outer item view",
    );
    assert.equal(await page.evaluate(() => location.hash), hash);
    await press(dialog.locator("[data-item-detail-close]"));
    await dialog.waitFor({
      state: "hidden",
    });
    assert.deepEqual(
      await frame.evaluate(() => window.GuidePage.current().preferences),
      before,
    );
    return {
      ...reference,
      hashAndPreferencesPreserved: true,
    };
  }
  for (const [domain, hash, hostId] of [
    ["crops", "#/processing/crops/spring", "#priority-spring"],
    ["animals", "#/processing/animals/spring", "#animal-processing-atlas"],
    ["fish", "#/processing/fish/spring", "#fish-processing-atlas"],
  ]) {
    const frame = await route(page, hash);
    const host = frame.locator(hostId);
    for (const view of ["routes", "compare"]) {
      await press(
        host.locator(
          "[" +
            (domain === "crops" ? "data-processing-view" : "data-atlas-view") +
            '="' +
            view +
            '"]',
        ),
      );
      const button = host
        .locator(
          domain === "crops"
            ? "button.processing-ingredient-link"
            : "button[data-atlas-input-id]",
        )
        .filter({
          visible: true,
        })
        .first();
      await button.waitFor({
        state: "visible",
      });
      const inputId = await button.getAttribute(
        domain === "crops" ? "data-item-id" : "data-atlas-input-id",
      );
      const quality = Number(await button.getAttribute("data-item-quality"));
      const preserve = await button.getAttribute("data-item-preserve");
      const reference = {
        id: "(O)" + inputId,
        quality,
        preserve: preserve
          ? domain === "crops"
            ? preserve
            : "(O)" + preserve
          : null,
      };
      assert([0, 1, 2, 4].includes(quality));
      evidence[domain].push({
        view,
        ...(await commonName(frame, button, reference)),
      });
      if (domain === "crops") {
        assert.equal(
          await frame
            .locator("[data-processing-plant-detail],#crop-detail-dialog")
            .count(),
          0,
        );
      }
    }
  }
  return evidence;
}
async function scenario(browser, url, identity) {
  const context = await browser.newContext({
    viewport: viewports[identity.presentation],
    deviceScaleFactor: 1,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  });
  await context.addInitScript(
    ({ profile, packs }) => {
      if (window !== top) {
        return;
      }
      localStorage.setItem(
        "stardew-guide-environment-v3",
        JSON.stringify({
          contentPacks: profile === "modded" ? packs : [],
        }),
      );
    },
    {
      ...identity,
      packs,
    },
  );
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (error) =>
    report.pageErrors.push({
      ...identity,
      error: error.message,
    }),
  );
  page.on("console", (message) => {
    if (message.type() === "error") {
      report.consoleErrors.push({
        ...identity,
        text: message.text(),
      });
    }
  });
  page.on("requestfailed", (request) =>
    report.failedRequests.push({
      ...identity,
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
  const check = async (id, action) => {
    report.running = {
      ...identity,
      id,
    };
    save();
    try {
      report.checks.push({
        ...identity,
        id,
        status: "passed",
        evidence: await action(),
      });
    } catch (error) {
      report.checks.push({
        ...identity,
        id,
        status: "failed",
        error: error.stack,
      });
      throw error;
    } finally {
      save();
    }
  };
  try {
    await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 90000,
    });
    await check("equipment-default-and-five-view-menu", () =>
      defaultAndMenu(page, identity),
    );
    await screenshot(page, identity, "equipment");
    await check("unified-help-and-crop-profit-context", () =>
      unifiedHelp(page, identity),
    );
    await check("three-catalogues-and-equipment-cache", () =>
      catalogueCache(page),
    );
    await check("global-events-help-unified-route", () => eventHelp(page));
    await check("shared-ingredient-details-and-return", () =>
      ingredientDetails(page),
    );
  } catch (error) {
    console.error(
      JSON.stringify({
        ...identity,
        error: error.message,
      }),
    );
    if (
      !report.checks.some(
        (row) =>
          row.protocol === identity.protocol &&
          row.profile === identity.profile &&
          row.presentation === identity.presentation &&
          row.status === "failed",
      )
    ) {
      report.checks.push({
        ...identity,
        id: "initialization",
        status: "failed",
        error: error.stack,
      });
    }
  } finally {
    await context.close();
    save();
  }
}
async function main() {
  assert.equal(process.platform, "win32");
  const server = http.createServer((request, response) => {
    if (request.url?.split("?")[0] === "/index.html") {
      response.writeHead(200, {
        "content-type": "text/html;charset=utf-8",
        "content-length": bytes.length,
      });
      response.end(bytes);
    } else {
      response.writeHead(request.url === "/favicon.ico" ? 204 : 404);
      response.end();
    }
  });
  await listenHttp(server);
  const urls = {
    file: pathToFileURL(candidate).href,
    http: "http://127.0.0.1:" + server.address().port + "/index.html",
  };
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: path.resolve(args.chrome),
      headless: true,
      env: {
        ...process.env,
        TEMP: temporary,
        TMP: temporary,
      },
    });
    report.environment.chromeVersion = browser.version();
    identities: for (const protocol of protocols) {
      for (const profile of profiles) {
        for (const presentation of presentations) {
          await scenario(browser, urls[protocol], {
            protocol,
            profile,
            presentation,
          });
          if (report.checks.some((row) => row.status === "failed")) {
            break identities;
          }
        }
      }
    }
  } finally {
    if (browser) {
      await browser.close();
    }
    await new Promise((resolve) => server.close(resolve));
  }
  delete report.running;
  report.finishedAt = new Date().toISOString();
  report.counts = {
    passed: report.checks.filter((row) => row.status === "passed").length,
    failed: report.checks.filter((row) => row.status === "failed").length,
    pageErrors: report.pageErrors.length,
    consoleErrors: report.consoleErrors.length,
    failedRequests: report.failedRequests.length,
    executed: report.checks.length,
  };
  report.status = Object.entries(report.counts).some(
    ([key, value]) => !["passed", "executed"].includes(key) && value,
  )
    ? "failed"
    : "passed";
  save();
  console.log(
    JSON.stringify({
      status: report.status,
      counts: report.counts,
      output,
    }),
  );
  if (report.status === "failed") {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.status = "failed";
  report.fatalError = error.stack;
  report.finishedAt = new Date().toISOString();
  save();
  console.error(error);
  process.exitCode = 1;
});
