/* Actual PC handbook: audited sorcery XP, separate detail and its lifecycle. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");

const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  const key = process.argv[i]?.slice(2);
  assert(
    process.argv[i]?.startsWith("--") &&
      process.argv[i + 1] &&
      !Object.hasOwn(args, key),
  );
  args[key] = process.argv[i + 1];
}
for (const key of Object.keys(args)) {
  assert(
    [
      "candidate",
      "build-root",
      "output",
      "temp",
      "playwright",
      "chrome",
      "protocols",
      "profiles",
      "viewports",
    ].includes(key),
  );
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
const build = path.resolve(args["build-root"]);
const output = path.resolve(args.output);
const temporary = path.resolve(args.temp);
const bytes = fs.readFileSync(candidate);
const book = readHandbook(candidate);
const packs = book.profiles.modded.contentPacks.map((pack) => pack.id);
const { chromium } = require(path.resolve(args.playwright));
const skillId = "DestyNova.SwordAndSorcery.Witchcraft";
const truth = Object.fromEntries(
  ["vanilla", "modded"].map((profile) => [
    profile,
    JSON.parse(
      fs.readFileSync(
        path.join(build, profile, "work", "combat-data.json"),
        "utf8",
      ),
    ),
  ]),
);
const viewports = {
  pc: { width: 1920, height: 1080 },
  "4k": { width: 3840, height: 2160 },
};
const selection = {
  protocols: (args.protocols || "file,http").split(","),
  profiles: (args.profiles || "vanilla,modded").split(","),
  viewports: (args.viewports || "pc,4k").split(","),
};
for (const [key, allowed] of Object.entries({
  protocols: ["file", "http"],
  profiles: ["vanilla", "modded"],
  viewports: Object.keys(viewports),
})) {
  assert(
    selection[key].length &&
      new Set(selection[key]).size === selection[key].length &&
      selection[key].every((id) => allowed.includes(id)),
  );
}
for (const dir of [path.dirname(output), temporary]) {
  fs.mkdirSync(dir, { recursive: true });
}
const report = {
  schemaVersion: 1,
  runId: randomUUID(),
  batch: "combat-skill-experience",
  status: "running",
  startedAt: new Date().toISOString(),
  artifact: { path: candidate, bytes: bytes.length, buildRoot: build },
  selection,
  environment: {
    platform: process.platform,
    node: process.version,
    playwright: require(
      path.join(path.resolve(args.playwright), "package.json"),
    ).version,
    chromeExecutable: path.resolve(args.chrome),
    headless: true,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    viewports,
  },
  methodology:
    "Actual same-batch handbook and build facts in fresh Windows " +
    "Chrome contexts; file/HTTP, vanilla/Mod, 1920×1080 and 4K. " +
    "Independent XP constants come from the audited native spell, " +
    "positioning and book rules. Real controls exercise source-table and " +
    "full-skill entries, search, return focus/scroll, repeated opening, " +
    "deactivation, content exclusion and disposal. No source overlays, " +
    "screenshots, touch presentation, game-runtime or performance claim.",
  checks: [],
  errors: [],
};
const save = () =>
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
const attr = (key, value) => "[" + key + "=" + JSON.stringify(value) + "]";
const spells = {
  spell_haste: [9, 0],
  spell_magearmor: [15, 0],
  spell_findfamiliar: [30, 0],
  spell_mirrorimage: [45, 0],
  spell_stasis: [30, 0],
  spell_ghostlyprojection: [21, 0],
  spell_magicmissle: [30, 0],
  spell_lightningbolt: [30, 0],
  spell_fireball: [30, 0],
  spell_icebolt: [30, 0],
  spell_polymorph: [15, 15],
  spell_banishment: [24, 24],
};
function auditedFacts() {
  for (const [profile, data] of Object.entries(truth)) {
    assert.equal(data.profile, profile);
  }
  assert.equal(truth.vanilla.skills.length, 0);
  const skill = truth.modded.skills.find((skill) => skill.id === skillId);
  assert(skill?.experienceDetails);
  assert(
    truth.modded.skills
      .filter((skill) => skill.id !== skillId)
      .every((skill) => skill.experienceDetails === null),
  );
  const { sources, exclusions } = skill.experienceDetails;
  const actual = sources.filter((source) => source.kind === "spell");
  assert.deepEqual(
    Object.fromEntries(
      actual.map((source) => [
        source.nativeId,
        [source.experience, source.additionalExperience],
      ]),
    ),
    spells,
    "All twelve audited spell grants, including conditional second grants and positioning",
  );
  const books = sources.filter((source) => source.kind === "book");
  assert.deepEqual(
    Object.fromEntries(
      books.map((source) => [
        source.nativeId,
        [source.experience, source.additionalExperience],
      ]),
    ),
    { "(O)DN.SnS_sorcerybook": [250, 0], "(O)PurpleBook": [250, 0] },
  );
  const initial = sources.filter((source) => source.kind === "initial");
  assert.equal(initial.length, 1);
  assert.equal(initial[0].experience, 100);
  assert.equal(initial[0].additionalExperience, 0);
  assert.deepEqual(
    new Set(exclusions.map((source) => source.nativeId)),
    new Set([
      "spell_pocketchest",
      "spell_pocketdimension",
      "spell_reviveplant",
    ]),
  );
  assert.equal(sources.length, 15);
  assert.equal(exclusions.length, 3);
  return skill;
}
async function paint(frame) {
  let timer;
  try {
    await Promise.race([
      frame.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ),
      ),
      new Promise((resolve, reject) => {
        timer = setTimeout(
          () => reject(Error("Actual two-paint deadline exceeded")),
          5000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
async function settle(page, role = null, category = null) {
  await page.waitForFunction(
    ({ role, category }) => {
      const host = document.querySelector("#app-content iframe:not([hidden])");
      const api = host?.contentWindow.GuidePage;
      return (
        document.getElementById("app-loading").hidden &&
        host?.dataset.guideFrameKind === "combat" &&
        api?.isActive() &&
        host.contentWindow.GuidePageStartup.current().phase === "ready" &&
        (!role || api.current().context.view === role) &&
        (!category || api.current().context.category === category)
      );
    },
    { role, category },
    { timeout: 60000 },
  );
  const handle = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  const frame = await handle.contentFrame();
  await handle.dispose();
  await paint(frame);
  return frame;
}
async function route(
  page,
  role,
  category,
  expectedRole = role,
  expectedCategory = category,
) {
  await page.evaluate(
    (hash) => (location.hash = hash),
    "#/combat/" + role + (category ? "/" + category : ""),
  );
  return settle(page, expectedRole, expectedCategory);
}
async function close(frame) {
  await frame.locator("#combat-detail-close").click();
  await frame.locator("#combat-detail-dialog").waitFor({ state: "hidden" });
  await paint(frame);
}
const experienceHost = (frame) =>
  frame.locator(attr("data-combat-skill-experience", skillId));
const tableEntry = (frame) =>
  frame.locator(
    "#combat-skills-catalogue-table " +
      attr("data-combat-relation-open", skillId) +
      '[data-combat-relation-section="skill-experience"]',
  );
async function openTableDetail(frame) {
  const entry = tableEntry(frame);
  assert.equal(await entry.count(), 1);
  await entry.click();
  await experienceHost(frame).waitFor({ state: "visible" });
  await paint(frame);
  assert.equal(
    await frame.locator("#combat-detail-title").textContent(),
    "法术之道经验获取",
  );
  assert.equal(
    await frame.locator("#combat-detail-back").isVisible(),
    false,
    "One table click opens one history entry",
  );
  return entry;
}
async function numeric(cell, value) {
  assert.equal(await cell.count(), 1);
  assert.match(
    (await cell.textContent()).trim(),
    new RegExp("^" + value + "(?:\\s*XP)?$"),
  );
  const style = await cell.evaluate((node) => {
    const style = getComputedStyle(node);
    return { align: style.textAlign, numeric: style.fontVariantNumeric };
  });
  assert.equal(style.align, "right");
  assert(style.numeric.includes("tabular-nums"));
  return style;
}
async function experienceTableTypography(host) {
  const tables = await host
    .locator(".combat-experience-table")
    .evaluateAll((nodes) =>
      nodes.map((table) => ({
        id: table.dataset.combatRelationTable,
        cells: [...table.querySelectorAll("thead th,tbody td")].map((cell) => {
          const style = getComputedStyle(cell);
          return {
            numeric: cell.classList.contains("combat-experience-number"),
            tag: cell.tagName,
            align: style.textAlign,
            numerals: style.fontVariantNumeric,
            padding: [
              style.paddingTop,
              style.paddingRight,
              style.paddingBottom,
              style.paddingLeft,
            ],
          };
        }),
        paragraphs: [
          ...table.querySelectorAll(
            "tbody td:not(.combat-experience-number) p",
          ),
        ].map((paragraph) => getComputedStyle(paragraph).textAlign),
      })),
    );
  assert.deepEqual(
    tables.map((table) => table.id),
    ["skill-experience-spells", "skill-experience-other"],
  );
  for (const table of tables) {
    assert(
      table.cells.length && table.paragraphs.length,
      "The actual table contains source names and condition paragraphs: " +
        table.id,
    );
    for (const cell of table.cells) {
      assert.equal(
        cell.align,
        cell.numeric ? "right" : "left",
        "Semantic cell/header alignment: " + table.id + " " + cell.tag,
      );
      assert.deepEqual(
        cell.padding,
        ["8px", "12px", "8px", "12px"],
        "Approved PC cell spacing: " + table.id + " " + cell.tag,
      );
      if (cell.numeric) {
        assert(
          cell.numerals.includes("tabular-nums"),
          "Numeric header/cell uses tabular numerals: " + table.id,
        );
      }
    }
    assert(
      table.paragraphs.every((align) => align === "left"),
      "Source names and complete condition paragraphs remain left-aligned: " +
        table.id,
    );
  }
  return tables.map((table) => ({
    tableId: table.id,
    numericCells: table.cells.filter((cell) => cell.numeric).length,
    textCells: table.cells.filter((cell) => !cell.numeric).length,
    leftAlignedParagraphs: table.paragraphs.length,
    cellPadding: ["8px", "12px", "8px", "12px"],
    textAlignment: "left",
    numericAlignment: "right",
    tabularNumerals: true,
  }));
}
async function detailContent(frame, skill, viewport) {
  const host = experienceHost(frame);
  const sources = skill.experienceDetails.sources;
  const exclusions = skill.experienceDetails.exclusions;
  const typography = await experienceTableTypography(host);
  assert.equal(
    await host.locator("[data-combat-experience-source]").count(),
    15,
  );
  const values = [];
  for (const source of sources) {
    const row = host.locator(attr("data-combat-experience-source", source.id));
    assert.equal(await row.count(), 1);
    assert.equal(await row.getAttribute("data-native-id"), source.nativeId);
    assert.equal(
      await row.getAttribute("data-combat-experience-kind"),
      source.kind,
    );
    const text = await row.textContent();
    for (const part of [
      source.name,
      source.conditionText,
      source.additionalConditionText,
      source.noteText,
    ].filter(Boolean)) {
      assert(text.includes(part), "Complete source rule: " + source.nativeId);
    }
    await numeric(
      row.locator('[data-combat-experience-value="base"]'),
      source.experience,
    );
    if (source.kind === "spell") {
      await numeric(
        row.locator('[data-combat-experience-value="additional"]'),
        source.additionalExperience,
      );
      await numeric(
        row.locator('[data-combat-experience-value="total"]'),
        source.experience + source.additionalExperience,
      );
    }
    values.push({
      nativeId: source.nativeId,
      kind: source.kind,
      experience: source.experience,
      additionalExperience: source.additionalExperience,
    });
  }
  assert.equal(
    await host.locator("[data-combat-experience-exclusion]").count(),
    3,
  );
  for (const source of exclusions) {
    const row = host.locator(
      attr("data-combat-experience-exclusion", source.id),
    );
    assert.equal(await row.count(), 1);
    assert.equal(await row.getAttribute("data-native-id"), source.nativeId);
    const text = await row.textContent();
    assert(text.includes(source.name));
    assert(text.includes(source.text));
  }
  const geometry = await frame
    .locator("#combat-detail-dialog")
    .evaluate((node) => {
      const box = node.getBoundingClientRect();
      return {
        left: box.left,
        right: box.right,
        top: box.top,
        bottom: box.bottom,
        width: box.width,
        height: box.height,
        viewport: { width: innerWidth, height: innerHeight },
      };
    });
  assert(
    geometry.left >= 0 &&
      geometry.right <= geometry.viewport.width + 1 &&
      geometry.top >= 0 &&
      geometry.bottom <= geometry.viewport.height + 1,
    "Detail remains inside its actual PC viewport",
  );
  const topViewport = frame.page().viewportSize();
  assert.deepEqual(
    topViewport,
    viewport,
    "The configured PC viewport belongs to the top-level handbook",
  );
  const hostHandle = await frame.frameElement();
  let frameHost;
  try {
    const box = await hostHandle.boundingBox();
    const dimensions = await hostHandle.evaluate((node) => ({
      clientWidth: node.clientWidth,
      clientHeight: node.clientHeight,
      offsetWidth: node.offsetWidth,
      offsetHeight: node.offsetHeight,
    }));
    assert(
      box && box.width > 0 && box.height > 0,
      "The actual visible combat iframe has a measurable host box",
    );
    assert(
      Math.abs(box.width - dimensions.offsetWidth) <= 1 &&
        Math.abs(box.height - dimensions.offsetHeight) <= 1,
      "Combat iframe bounding box matches its rendered host dimensions",
    );
    assert(
      Math.abs(geometry.viewport.width - dimensions.clientWidth) <= 1 &&
        Math.abs(geometry.viewport.height - dimensions.clientHeight) <= 1,
      "The detail viewport matches its iframe content area inside the handbook shell",
    );
    frameHost = { boundingBox: box, ...dimensions };
  } finally {
    await hostHandle.dispose();
  }
  geometry.topViewport = topViewport;
  geometry.frameHost = frameHost;
  return {
    values,
    exclusions: exclusions.map((source) => source.nativeId),
    geometry,
    typography,
  };
}
async function tableReturn(frame) {
  const entry = tableEntry(frame);
  await entry.scrollIntoViewIfNeeded();
  const before = await entry.evaluate((node) => {
    const scroll = node.closest(".scroll");
    return { left: scroll.scrollLeft, top: scroll.scrollTop, pageTop: scrollY };
  });
  await openTableDetail(frame);
  await close(frame);
  const after = await entry.evaluate((node) => {
    const scroll = node.closest(".scroll");
    return {
      left: scroll.scrollLeft,
      top: scroll.scrollTop,
      pageTop: scrollY,
      focused: document.activeElement === node,
    };
  });
  assert(
    after.focused,
    "Closing a table detail restores the actual source button",
  );
  for (const key of ["left", "top", "pageTop"]) {
    assert(
      Math.abs(before[key] - after[key]) <= 1,
      "Source viewport restored: " + key,
    );
  }
  for (let i = 0; i < 2; i++) {
    await openTableDetail(frame);
    await close(frame);
  }
  return { before, after, repeatedOpening: 3, singleHistoryEntry: true };
}
async function fullSkillEntry(page) {
  const hash = await page.evaluate(
    (entity) => GuidePageContext.entityHash(entity),
    { kind: "combat-skill", id: skillId },
  );
  await page.evaluate((hash) => (location.hash = hash), hash);
  const frame = await settle(page);
  await frame.locator("#combat-detail-dialog").waitFor({ state: "visible" });
  const entry = frame.locator(
    "#combat-detail-body " + attr("data-combat-skill-experience-open", skillId),
  );
  assert.equal(await entry.count(), 1);
  await entry.click();
  await experienceHost(frame).waitFor({ state: "visible" });
  assert(
    await frame.locator("#combat-detail-back").isVisible(),
    "Skill information and experience use the existing two-level detail history",
  );
  await frame.locator("#combat-detail-back").click();
  assert.equal(await experienceHost(frame).count(), 0);
  const returned = frame.locator(
    "#combat-detail-body " + attr("data-combat-skill-experience-open", skillId),
  );
  assert.equal(await returned.count(), 1);
  assert(
    await returned.evaluate((node) => document.activeElement === node),
    "Back restores the full-skill experience entry focus",
  );
  assert.equal(
    await frame.locator("#combat-detail-title").textContent(),
    "法术之道",
  );
  await close(frame);
  return {
    nativeEntityRoute: true,
    experienceEntry: true,
    backToSkillAndFocus: true,
  };
}
async function searchAndLifecycle(page) {
  let frame = await route(page, "skills", "catalogue");
  const search = frame.locator("#combat-search");
  const iceMatches = [skillId, "DestyNova.SwordAndSorcery.Rogue"];
  const waitSkillIds = (expected) =>
    frame.waitForFunction((expected) => {
      const actual = [
        ...document.querySelectorAll("#combat-skills-catalogue-table tbody tr"),
      ]
        .map((row) => row.dataset.entityId)
        .sort();
      return JSON.stringify(actual) === JSON.stringify([...expected].sort());
    }, expected);
  await search.fill("没有有效目标");
  await waitSkillIds([skillId]);
  await openTableDetail(frame);
  assert((await experienceHost(frame).textContent()).includes("没有有效目标"));
  await close(frame);
  await search.fill("寒冰箭");
  await waitSkillIds(iceMatches);
  await openTableDetail(frame);
  assert((await experienceHost(frame).textContent()).includes("寒冰箭"));
  const identity = await frame.evaluate(() => frameElement.id);
  await page.evaluate(() => (location.hash = "#/cooking/catalogue"));
  await page.waitForFunction(
    () => {
      const host = document.querySelector("#app-content iframe:not([hidden])");
      return (
        document.getElementById("app-loading").hidden &&
        host?.dataset.guideFrameKind === "cooking" &&
        host.contentWindow.GuidePage?.isActive() &&
        host.contentWindow.GuidePageStartup.current().phase === "ready"
      );
    },
    {},
    { timeout: 60000 },
  );
  assert.equal(await frame.evaluate(() => GuidePage.isActive()), false);
  assert.equal(
    await frame.locator("#combat-detail-dialog").evaluate((node) => node.open),
    false,
  );
  frame = await route(page, "skills", "catalogue");
  assert.equal(
    await frame.evaluate(() => frameElement.id),
    identity,
    "Unchanged combat input restores the existing page instance",
  );
  assert.equal(await frame.locator("#combat-search").inputValue(), "寒冰箭");
  assert.equal(
    await frame.locator("#combat-detail-dialog").evaluate((node) => node.open),
    false,
    "Deactivated detail does not reopen on return",
  );
  await openTableDetail(frame);
  await close(frame);
  await frame.locator("#combat-search").fill("");
  await paint(frame);
  return {
    nativeSpellSearch: "寒冰箭",
    matchingSkillIds: iceMatches,
    detailNoteSearch: { query: "没有有效目标", matchingSkillIds: [skillId] },
    sameFrameRestored: true,
    queryRestored: true,
    detailClosedDuringDeactivation: true,
  };
}
async function setPacks(page, selected) {
  const picker = page.locator("#app-mod-picker");
  if (!(await picker.evaluate((node) => node.open))) {
    await picker.locator(":scope > summary").click();
  }
  await page.locator("#app-mod-none").click();
  for (const id of selected) {
    await picker.locator(attr("data-content-pack", id)).check();
  }
  await page.locator("#app-mod-apply").click();
}
async function exclusionAndDisposal(page) {
  let frame = await route(page, "skills", "catalogue");
  await openTableDetail(frame);
  const previous = frame;
  await setPacks(
    page,
    packs.filter((id) => id !== "SNS"),
  );
  frame = await settle(page, "equipment", "melee");
  assert.equal(await previous.evaluate(() => GuidePage.isActive()), false);
  assert.equal(
    await previous
      .locator("#combat-detail-dialog")
      .evaluate((node) => node.open),
    false,
  );
  assert.equal(
    await frame.evaluate(() =>
      GuidePage.navigation().roles.some((role) => role.id === "skills"),
    ),
    false,
  );
  assert.equal(
    await experienceHost(frame).count(),
    0,
    "Excluded content does not expose the stale experience detail",
  );
  await setPacks(page, packs);
  frame = await route(page, "skills", "catalogue");
  assert.equal(await tableEntry(frame).count(), 1);
  await openTableDetail(frame);
  const disposed = await frame.evaluate(() => {
    const api = GuidePage;
    const input = document.getElementById("combat-search");
    const key = api.storageKey;
    const before = localStorage.getItem(key);
    const entry = document.querySelector(
      '[data-combat-relation-section="skill-experience"]',
    );
    api.dispose();
    input.value = "释放后";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    entry?.click();
    dispatchEvent(new Event("resize"));
    let cacheRejected = false;
    try {
      api.application().navigation();
    } catch {
      cacheRejected = true;
    }
    return {
      disposed: api.isDisposed(),
      active: api.isActive(),
      reactivate: api.activate({ view: "skills", category: "catalogue" }),
      sameStorage: localStorage.getItem(key) === before,
      dialogs: document.querySelectorAll("dialog[open]").length,
      cacheRejected,
    };
  });
  assert.deepEqual(disposed, {
    disposed: true,
    active: false,
    reactivate: false,
    sameStorage: true,
    dialogs: 0,
    cacheRejected: true,
  });
  return {
    excludedPack: "SNS",
    staleDetailClosed: true,
    reEnabledEntryCount: 1,
    disposed,
  };
}
async function scenario(page, identity, skill) {
  const data = truth[identity.profile];
  const initialFrame = await settle(page);
  const actualInput = await initialFrame.evaluate(() => {
    const data = JSON.parse(document.getElementById("combat-data").textContent);
    return {
      profile: data.profile,
      skills: data.skills.map(({ id, levelingText, experienceDetails }) => ({
        id,
        levelingText,
        experienceDetails,
      })),
    };
  });
  assert.deepEqual(
    actualInput,
    {
      profile: data.profile,
      skills: data.skills.map(({ id, levelingText, experienceDetails }) => ({
        id,
        levelingText,
        experienceDetails,
      })),
    },
    "The real browser consumes the exact same-batch skill facts",
  );
  if (!data.skills.length) {
    const frame = await route(
      page,
      "skills",
      "catalogue",
      "equipment",
      "melee",
    );
    assert.equal(
      await frame.evaluate(() =>
        GuidePage.navigation().roles.some((role) => role.id === "skills"),
      ),
      false,
    );
    assert.equal(
      await frame.locator("#combat-skills-catalogue-table").count(),
      0,
    );
    assert.equal(await experienceHost(frame).count(), 0);
    return {
      applicability: "vanilla-has-no-independent-mod-skills",
      fallback: "equipment/melee",
      experienceEntryAbsent: true,
    };
  }
  let frame = await route(page, "skills", "catalogue");
  assert.equal(
    await frame
      .locator('[data-combat-relation-section="skill-experience"]')
      .count(),
    1,
    "Only a skill with detailed evidence receives the new entry",
  );
  const sourceReturn = await tableReturn(frame);
  await openTableDetail(frame);
  const content = await detailContent(
    frame,
    skill,
    viewports[identity.viewport],
  );
  await close(frame);
  const fullSkill = await fullSkillEntry(page);
  const lifecycle = await searchAndLifecycle(page);
  const contentScope = await exclusionAndDisposal(page);
  return { sourceReturn, content, fullSkill, lifecycle, contentScope };
}
async function main() {
  assert.equal(
    process.platform,
    "win32",
    "Actual PC acceptance uses Windows Chrome",
  );
  const skill = auditedFacts();
  const server = http.createServer((request, response) => {
    if (request.url?.split("?")[0] === "/index.html") {
      response.setHeader("Content-Type", "text/html;charset=utf-8");
      return response.end(bytes);
    }
    response.statusCode = request.url === "/favicon.ico" ? 204 : 404;
    response.end();
  });
  const port = await listenHttp(server);
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: path.resolve(args.chrome),
      headless: true,
      env: { ...process.env, TEMP: temporary, TMP: temporary },
    });
    report.environment.chrome = browser.version();
    for (const protocol of selection.protocols) {
      for (const profile of selection.profiles) {
        for (const viewport of selection.viewports) {
          const identity = { protocol, profile, viewport };
          const context = await browser.newContext({
            viewport: viewports[viewport],
            isMobile: false,
            hasTouch: false,
            deviceScaleFactor: 1,
            locale: "zh-CN",
            timezoneId: "Asia/Shanghai",
          });
          const page = await context.newPage();
          page.setDefaultTimeout(30000);
          page.on("pageerror", (error) =>
            report.errors.push({
              ...identity,
              type: "page",
              message: error.message,
            }),
          );
          page.on("console", (message) => {
            if (message.type() === "error") {
              report.errors.push({
                ...identity,
                type: "console",
                message: message.text(),
              });
            }
          });
          page.on("requestfailed", (request) => {
            if (request.failure()?.errorText !== "net::ERR_ABORTED") {
              report.errors.push({
                ...identity,
                type: "request",
                message: request.failure()?.errorText,
              });
            }
          });
          report.running = identity;
          save();
          try {
            await context.addInitScript(
              (selected) => {
                if (window === top) {
                  localStorage.setItem(
                    "stardew-guide-environment-v3",
                    JSON.stringify({ contentPacks: selected }),
                  );
                }
              },
              profile === "vanilla" ? [] : packs,
            );
            await page.goto(
              (protocol === "file"
                ? pathToFileURL(candidate).href
                : `http://127.0.0.1:${port}/index.html`) +
                "#/combat/equipment/melee",
              { waitUntil: "domcontentloaded", timeout: 60000 },
            );
            await settle(page, "equipment", "melee");
            report.checks.push({
              ...identity,
              status: "passed",
              evidence: await scenario(page, identity, skill),
            });
          } catch (error) {
            report.checks.push({
              ...identity,
              status: "failed",
              error: error.stack,
            });
          } finally {
            await context.close();
            delete report.running;
            save();
            console.log(
              JSON.stringify({
                ...identity,
                status: report.checks.at(-1).status,
              }),
            );
          }
        }
      }
    }
  } finally {
    await browser?.close();
    await new Promise((resolve) => server.close(resolve));
  }
  report.finishedAt = new Date().toISOString();
  report.counts = {
    passed: report.checks.filter((check) => check.status === "passed").length,
    failed: report.checks.filter((check) => check.status === "failed").length,
    errors: report.errors.length,
  };
  report.status =
    report.checks.length ===
      selection.protocols.length *
        selection.profiles.length *
        selection.viewports.length &&
    !report.counts.failed &&
    !report.errors.length
      ? "passed"
      : "failed";
  save();
  console.log(JSON.stringify({ status: report.status, counts: report.counts }));
  if (report.status !== "passed") {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.status = "failed";
  report.failure = error.stack;
  save();
  console.error(error);
  process.exitCode = 1;
});
