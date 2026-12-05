/* Compare real WeChat simulator navigation, query and animated scroll. */
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { setTimeout: pause } = require("node:timers/promises");

const {
  currentWeappDirectory,
  readWeappBuildId,
} = require("../../tools/mobile-output.mjs");

const root = path.resolve(__dirname, "../..");
const sdk = require(
  path.join(
    root,
    ".build/dependencies/wechat-qa/node_modules/miniprogram-automator",
  ),
);
const [endpoint, suite, phase, pattern, repetitions] = process.argv.slice(2);
assert.match(endpoint ?? "", /^ws:\/\/127\.0\.0\.1:\d+$/);
assert(["catalogues", "planning"].includes(suite));
assert.match(phase ?? "", /^(sweep|baseline|after)(?:-[a-z]+)*$/);
const filter = new RegExp(pattern || ".");
const repeat = Number(repetitions ?? 1);
assert(Number.isInteger(repeat) && repeat >= 1 && repeat <= 5);
const fixtures = require(`./wechat/performance-${suite}.cjs`).filter(({ id }) =>
  filter.test(id),
);
assert(fixtures.length, "No matching performance routes");
const directory = currentWeappDirectory(root);
const artifact = path.join(directory, "app.json");
const home =
  suite === "planning" ? "/pages/planning/index" : "/pages/catalogue/index";
const frame = "view[class*=mobile-module__page]";
const defaultRows = "button[class*=catalogue-card-module__main]";
const continuationDetails = {
  seeds: /crop\/pages\/seed\/index$/,
  crops: /crop\/pages\/crop\/index$/,
  honey: /artisan\/pages\/honey\/index$/,
  flowers:
    /(?:plants\/pages\/item|crop\/pages\/crop|forage\/pages\/item)\/index$/,
  trees: /plants\/pages\/plant\/index$/,
  fish: /^pages\/fish\/index$/,
  forage: /forage\/pages\/item\/index$/,
  "artisan-goods": /artisan\/pages\/item\/index$/,
};
const report = {
  runId: randomUUID(),
  startedAt: new Date().toISOString(),
  suite,
  phase,
  pattern: pattern ?? null,
  artifact: path.relative(root, artifact).split(path.sep).join("/"),
  artifactBuildId: readWeappBuildId(directory),
  artifactModifiedAt: fs.statSync(artifact).mtime.toISOString(),
  method:
    "Host wall time from navigateTo, input or native control RPC until " +
    "expected rendered content is observed. Draft filters start at Apply. " +
    "Includes DevTools and polling. " +
    "Scroll uses a 250 ms native pageScrollTo, monitoring actual viewport " +
    "movement in the simulator script context. Its samples are not frame " +
    "timings.",
  fixtureIds: fixtures.map(({ id }) => id),
  repeats: repeat,
  routes: [],
  runtimeErrors: [],
};
const destination = path.join(
  root,
  ".build/mobile/weapp/validation",
  `mobile-wechat-route-perf-${suite}-${phase}.json`,
);
const save = () =>
  fs.writeFileSync(destination, JSON.stringify(report, null, 2) + "\n");
const elapsed = (start) => Math.round(performance.now() - start);
const routePath = (route) => route.split("?")[0].replace(/^\//, "");
const matches = (pattern, value) =>
  pattern instanceof RegExp ? pattern.test(value) : pattern === value;

async function settle(label, read) {
  const deadline = Date.now() + 14000;
  do {
    try {
      const value = await read();
      if (value) {
        return value;
      }
    } catch (error) {
      if (
        !/getPageMetaByWebviewId|page node not found|page is not on top/i.test(
          String(error),
        )
      ) {
        throw error;
      }
    }
    await pause(65);
  } while (Date.now() < deadline);
  throw Error(`Timed out: ${label}`);
}

async function text(page) {
  const element = await page.$(frame);
  return element ? ((await element.text()) ?? "") : "";
}

async function getButton(scope, label) {
  for (const node of await scope.$$("button")) {
    if (matches(label, (await node.text())?.trim())) {
      return node;
    }
  }
  return null;
}

async function tap(page, label) {
  const target = await settle(`button ${label} on ${page.path}`, () =>
    getButton(page, label),
  );
  await target.tap();
}

async function locatePicker(scope, spec) {
  return settle(
    `picker ${spec.picker} on ${spec.panel ?? scope.path}`,
    async () => {
      const candidates = [];
      for (const picker of await scope.$$("picker")) {
        const range = (await picker.attribute("range"))?.split(",") ?? [];
        const index = range.findIndex((value) => matches(spec.picker, value));
        if (index < 0) {
          continue;
        }
        if (spec.label && !matches(spec.label, (await picker.text())?.trim())) {
          continue;
        }
        candidates.push({ picker, index, selected: range[index] });
      }
      assert(candidates.length <= 1, `Ambiguous option ${spec.picker}`);
      return candidates[0];
    },
  );
}

async function selectFilter(target) {
  if (target.picker) {
    await target.picker.trigger("change", { value: String(target.index) });
  } else {
    await target.tap();
  }
}

async function scroll(app, fixture) {
  return app.evaluate(async (distance) => {
    const read = () =>
      new Promise((resolve) => {
        wx.createSelectorQuery().selectViewport().scrollOffset(resolve).exec();
      });
    const before = await read();
    const maximum = Math.max(
      0,
      before.scrollHeight - wx.getWindowInfo().windowHeight,
    );
    const target = Math.min(distance, maximum);
    if (target - before.scrollTop < 15) {
      return {
        scrollable: false,
        contentHeight: before.scrollHeight,
        position: before.scrollTop,
      };
    }
    const start = Date.now();
    wx.pageScrollTo({ scrollTop: target, duration: 250 });
    const samples = [];
    do {
      const position = await read();
      samples.push({
        milliseconds: Date.now() - start,
        top: position.scrollTop,
      });
      if (Math.abs(position.scrollTop - target) <= 2) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 28));
    } while (Date.now() - start < 1400);
    await new Promise((resolve) =>
      wx.pageScrollTo({ scrollTop: 0, duration: 0, complete: resolve }),
    );
    const last = samples.at(-1);
    const changes = samples.filter(
      (sample, index) => !index || sample.top !== samples[index - 1].top,
    );
    return {
      scrollable: true,
      reached: Math.abs(last.top - target) <= 2,
      target,
      from: before.scrollTop,
      final: last.top,
      milliseconds: last.milliseconds,
      nonidenticalOffsets: new Set(samples.map((sample) => sample.top)).size,
      maximumObservedAdvanceGapMs: Math.max(
        0,
        ...changes
          .slice(1)
          .map(
            (sample, index) =>
              sample.milliseconds - changes[index].milliseconds,
          ),
      ),
    };
  }, fixture.distance ?? 1200);
}

async function at(app, route) {
  return settle(`active route ${route}`, async () => {
    const page = await app.currentPage();
    return page?.path === routePath(route) && (await page.$(frame)) && page;
  });
}

async function goHome(app) {
  const current = await app.currentPage();
  if (current?.path === routePath(home) && (await current.$(frame))) {
    return;
  }
  await app.callWxMethod("reLaunch", { url: home });
  await at(app, home);
  await pause(120);
}

async function measure(app, fixture, sample) {
  await goHome(app);
  const start = performance.now();
  await app.callWxMethod("navigateTo", { url: fixture.route });
  const page = await settle(`first usable content: ${fixture.id}`, async () => {
    const current = await app.currentPage();
    if (current?.path !== routePath(fixture.route)) {
      return null;
    }
    const visible = await text(current);
    return fixture.ready.test(visible) && current;
  });
  sample.openMs = elapsed(start);
  const rowSelector = fixture.rows ?? defaultRows;
  sample.initialRows = (await page.$$(rowSelector)).length;
  if (phase.startsWith("after") && continuationDetails[fixture.id]) {
    assert.equal(sample.initialRows, 36, `${fixture.id} first batch`);
  }
  if (fixture.prepare) {
    const since = performance.now();
    await tap(page, fixture.prepare.button);
    await settle(`${fixture.id} workload preparation`, async () =>
      fixture.prepare.expected.test(await text(page)),
    );
    sample.prepareMs = elapsed(since);
  }
  const full = await text(page);
  sample.countBefore =
    full.match(/(?:找到|共)\s*\d+\s*(?:种|件|条结果|处)/)?.[0] ?? null;
  sample.workloadRows = (await page.$$(rowSelector)).length;

  if (
    phase === "after-continuation" ||
    phase.startsWith("after-continuation-")
  ) {
    const detailPath = continuationDetails[fixture.id];
    assert(detailPath, `Missing continuation detail for ${fixture.id}`);
    await app.callWxMethod("pageScrollTo", { scrollTop: 50000, duration: 0 });
    const continued = await settle(
      `${fixture.id} appends on scroll`,
      async () => {
        const cards = await page.$$(rowSelector);
        return cards.length === Math.min(fixture.total, 72) && cards;
      },
    );
    const firstCardTop = (await continued[0].offset()).top;
    assert(firstCardTop < 0);
    const cardText = (await continued[36].text())?.trim();
    assert(cardText);
    await continued[36].tap();
    const detail = await settle(
      `${fixture.id} opens a later item`,
      async () => {
        const active = await app.currentPage();
        if (!detailPath.test(active?.path ?? "")) {
          return null;
        }
        return (await active.$("image")) && active;
      },
    );
    assert(detail.query.id);
    const itemId = decodeURIComponent(detail.query.id);
    await app.navigateBack();
    const restored = await settle(
      `${fixture.id} restores list position`,
      async () => {
        const list = await app.currentPage();
        if (list?.path !== page.path) {
          return null;
        }
        const cards = await list.$$(rowSelector);
        const top = (await cards[0]?.offset())?.top;
        return (
          cards.length === continued.length &&
          Math.abs(top - firstCardTop) <= 2 && {
            count: cards.length,
            firstCardTop: top,
          }
        );
      },
    );
    sample.continuation = {
      appended: continued.length,
      firstCardTop,
      itemId,
      detail: detail.path,
      restored,
    };
    await app.callWxMethod("navigateBack", { delta: 1 });
    await at(app, home);
    return;
  }
  if (fixture.scroll !== false) {
    sample.scroll = await scroll(app, fixture);
    if (phase.startsWith("after")) {
      assert.equal(sample.scroll.reached, true, `${fixture.id} scroll target`);
    }
  }
  if (fixture.search) {
    const input = await settle(`search input in ${fixture.id}`, () =>
      page.$("input"),
    );
    const since = performance.now();
    await input.input(fixture.search);
    const narrowed = await settle(`${fixture.id} rendered search`, async () => {
      const body = await text(page);
      return (
        body &&
        body !== full &&
        (!fixture.searched || fixture.searched.test(body)) &&
        body
      );
    });
    sample.searchMs = elapsed(since);
    sample.searchTerm = fixture.search;
    sample.countAfterSearch =
      narrowed.match(/(?:找到|共)\s*\d+\s*(?:种|件|条结果|处)/)?.[0] ?? null;
    const clear = performance.now();
    await input.input("");
    await settle(`${fixture.id} cleared search`, async () => {
      const body = await text(page);
      return (
        body &&
        body !== narrowed &&
        (!sample.countBefore || body.includes(sample.countBefore))
      );
    });
    sample.clearMs = elapsed(clear);
  }
  if (fixture.filter) {
    const spec = fixture.filter;
    if (spec.expand) {
      await tap(page, spec.expand);
    }
    const previous = await text(page);
    let scope = page;
    if (spec.panel) {
      assert(sample.countBefore, `${fixture.id} has an initial result count`);
      const trigger = await settle(spec.panel, () => page.$(spec.panel));
      await trigger.tap();
      scope = await settle(`open ${spec.panel}`, () =>
        page.$(spec.panel + "-panel"),
      );
    }
    const target = spec.picker
      ? await locatePicker(scope, spec)
      : await settle(`filter ${spec.button}`, () =>
          getButton(scope, spec.button),
        );
    let commit = target;
    if (spec.panel) {
      await selectFilter(target);
      await settle(`${fixture.id} draft selection`, async () => {
        if (spec.picker) {
          return matches(spec.draft, (await target.picker.text())?.trim());
        }
        return getButton(scope, spec.draft);
      });
      commit = await settle(`${fixture.id} apply`, () =>
        getButton(scope, "应用"),
      );
    }
    const since = performance.now();
    await selectFilter(commit);
    await settle(`${fixture.id} rendered filter`, async () => {
      const body = await text(page);
      // These panel workloads narrow the candidate set. A new summary
      // can render before the asynchronous meal calculation replaces its rows.
      if (
        spec.panel &&
        !spec.acceptSameCount &&
        body.includes(sample.countBefore)
      ) {
        return false;
      }
      return (
        body &&
        (!spec.expected || spec.expected.test(body)) &&
        (body !== previous || spec.acceptSame === true)
      );
    });
    sample.filterMs = elapsed(since);
    sample.filterChoice = target.selected ?? String(spec.button);
  }
  await app.callWxMethod("navigateBack", { delta: 1 });
  await at(app, home);
}

async function main() {
  const app = await sdk.connect({ wsEndpoint: endpoint });
  app.on("exception", (event) => report.runtimeErrors.push(event));
  try {
    const info = await app.systemInfo();
    report.simulator = {
      model: info.model,
      SDKVersion: info.SDKVersion,
      windowWidth: info.windowWidth,
      windowHeight: info.windowHeight,
    };
    const prefs = await app.evaluate(() =>
      wx.getStorageSync("stardew-mobile-preferences-v19"),
    );
    assert.equal(
      prefs.selectedMods.length,
      9,
      "Run from the all-Mod user scope",
    );
    report.selectedMods = prefs.selectedMods;
    for (const fixture of fixtures) {
      const result = { id: fixture.id, route: fixture.route, samples: [] };
      report.routes.push(result);
      for (let iteration = 0; iteration < repeat; iteration++) {
        const sample = { iteration: iteration + 1 };
        result.samples.push(sample);
        try {
          await measure(app, fixture, sample);
        } catch (error) {
          sample.error = error.message;
          await goHome(app).catch(() => {});
        }
        console.log(JSON.stringify({ route: fixture.id, ...sample }));
        save();
      }
    }
    const finalPreferences = await app.evaluate(() =>
      wx.getStorageSync("stardew-mobile-preferences-v19"),
    );
    assert.deepEqual(
      finalPreferences,
      prefs,
      "Benchmark must preserve preferences",
    );
    report.preferencesPreserved = true;
  } finally {
    await app.disconnect();
  }
}

main()
  .catch((error) => {
    report.failure = error.stack || String(error);
  })
  .finally(() => {
    report.completedAt = new Date().toISOString();
    report.status =
      report.failure ||
      report.runtimeErrors.length ||
      report.routes.some((route) =>
        route.samples.some((sample) => sample.error),
      )
        ? "partial"
        : "passed";
    save();
    if (report.status !== "passed") {
      process.exitCode = 1;
    }
  });
