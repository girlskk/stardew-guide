/* Actual artifact: positive ingredient search changes display priority only. */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { readHandbook } = require("../helpers/read-handbook.cjs");
const { listenHttp } = require("../helpers/listen-http.cjs");
const Choices = require("../helpers/cooking-search-choice.cjs");
const args = {};
for (let n = 2; n < process.argv.length; n += 2) {
  const key = process.argv[n]?.slice(2);
  assert(
    process.argv[n]?.startsWith("--") &&
      process.argv[n + 1] &&
      !Object.hasOwn(args, key),
  );
  args[key] = process.argv[n + 1];
}
const allowed = [
  "candidate",
  "build-root",
  "output",
  "temp",
  "visual-output",
  "playwright",
  "chrome",
  "protocols",
  "profiles",
  "presentations",
];
for (const name of Object.keys(args)) {
  assert(allowed.includes(name));
}
for (const name of allowed.slice(0, 7)) {
  assert(args[name]);
}
const candidate = path.resolve(args.candidate);
const bytes = fs.readFileSync(candidate);
const book = readHandbook(candidate);
const packs = book.profiles.modded.contentPacks.map((row) => row.id);
const output = path.resolve(args.output);
const temporary = path.resolve(args.temp);
const visual = path.resolve(args["visual-output"]);
const { chromium } = require(path.resolve(args.playwright));
for (const folder of [path.dirname(output), temporary, visual]) {
  fs.mkdirSync(folder, {
    recursive: true,
  });
}
const selection = {
  protocols: (args.protocols || "file,http").split(","),
  profiles: (args.profiles || "vanilla,modded").split(","),
  presentations: (args.presentations || "pc").split(","),
};
for (const [key, allowed] of Object.entries({
  protocols: ["file", "http"],
  profiles: ["vanilla", "modded"],
  presentations: ["pc"],
})) {
  assert(
    selection[key].length &&
      new Set(selection[key]).size === selection[key].length &&
      selection[key].every((value) => allowed.includes(value)),
  );
}
const report = {
  schemaVersion: 1,
  batch: "cooking-ingredient-overview",
  startedAt: new Date().toISOString(),
  candidate,
  bytes: bytes.length,
  buildRoot: path.resolve(args["build-root"]),
  selection,
  scope:
    "Actual current file/HTTP x vanilla/Mod x PC1366. Two " +
    "native positive ingredient searches, direct category and indirect " +
    "intermediate display priority, complete original recipe/slot order " +
    "and row sort preserved. Does not reorder pairing, effects or " +
    "exclusions.",
  checks: [],
  errors: [],
  visuals: [],
};
const save = () =>
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
const paint = (f) =>
  f.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
async function route(page) {
  await page.evaluate(() => (location.hash = "#/cooking/ingredients"));
  await page.waitForFunction(
    () => {
      const frame = document.querySelector("#app-content iframe:not([hidden])");
      const api = frame?.contentWindow.GuidePage;
      return (
        frame?.dataset.guideFrameKind === "cooking" &&
        api?.isActive() &&
        api.current().context.view === "ingredients" &&
        frame.contentDocument.querySelector("#cooking-ingredients-table")
      );
    },
    null,
    {
      timeout: 120000,
    },
  );
  const handle = await page
    .locator("#app-content iframe:not([hidden])")
    .elementHandle();
  const f = await handle.contentFrame();
  await handle.dispose();
  await paint(f);
  return f;
}
const samples = [
  {
    ingredientId: "(O)176",
    rows: [
      {
        recipeId: "Pancakes",
        itemId: "(O)211",
        direct: true,
        ingredients: "鸡蛋（任意种类） ×1、大麦粉 ×1",
        matched: "鸡蛋（任意种类） ×1",
      },
      {
        recipeId: "Complete Breakfast",
        itemId: "(O)201",
        direct: false,
        ingredients: "煎鸡蛋 ×1、薄煎饼 ×1、牛奶（任意种类） ×1、薯饼 ×1",
        matched: "煎鸡蛋 ×1、薄煎饼 ×1",
      },
    ],
  },
  {
    ingredientId: "(O)246",
    rows: [
      {
        recipeId: "Baked Fish",
        itemId: "(O)198",
        direct: true,
        ingredients: "大麦粉 ×1、太阳鱼 ×1、鲷鱼 ×1",
        matched: "大麦粉 ×1",
      },
      {
        recipeId: "Complete Breakfast",
        itemId: "(O)201",
        direct: false,
        ingredients: "薄煎饼 ×1、煎鸡蛋 ×1、牛奶（任意种类） ×1、薯饼 ×1",
        matched: "薄煎饼 ×1",
      },
    ],
  },
];
async function verify(page, i) {
  const f = await route(page);
  const original = await f.evaluate(() => {
    const c = GuidePage.current();
    const v = GuidePage.application().project(c.preferences, c.conditions);
    return {
      recipes: JSON.stringify(v.data.recipes),
      sorts: JSON.stringify(c.preferences.sorts),
    };
  });
  const evidence = [];
  for (const sample of samples) {
    await f.locator("#cooking-search").fill("");
    await Choices.choose(f, "ingredient", sample.ingredientId);
    for (const expected of sample.rows) {
      await f.locator("#cooking-search").fill("");
      await paint(f);
      const target = await f.evaluate((expected) => {
        const c = GuidePage.current();
        const v = GuidePage.application().project(c.preferences, c.conditions);
        const row = v.ingredientRows.find(
          (row) =>
            row.recipe?.id === expected.recipeId &&
            row.item.id === expected.itemId &&
            row.variant.qualityId === "0",
        );
        if (!row) {
          throw Error(
            "Native current ingredient production missing " + expected.recipeId,
          );
        }
        const raw = GuideCookingModel.productionRows(v.data).find(
          (value) => value.id === row.id,
        );
        return {
          id: row.id,
          name: row.name,
          ingredients: row.ingredients,
          matched: row.matchedIngredient,
          direct: row.direct,
          rawIngredients: raw.ingredients,
          slotOrder: JSON.stringify(row.ingredientFacts),
          originalSlots: JSON.stringify(raw.ingredientFacts),
          recipeUnchanged: row.recipe === raw.recipe,
        };
      }, expected);
      assert.equal(target.ingredients, expected.ingredients);
      assert.equal(target.matched, expected.matched);
      assert.equal(target.direct, expected.direct);
      assert.equal(target.slotOrder, target.originalSlots);
      assert(target.recipeUnchanged);
      await f.locator("#cooking-search").fill(target.name);
      await paint(f);
      const row = f.locator(
        "#cooking-ingredients-table>tbody>tr[data-record-id=" +
          JSON.stringify(target.id) +
          "]",
      );
      await row.waitFor({
        state: "visible",
      });
      assert.equal(
        await row
          .locator("[data-column-id=ingredients]")
          .getAttribute("data-sort-value"),
        expected.ingredients,
      );
      assert.equal(
        await row
          .locator("[data-column-id=matchedIngredient]")
          .getAttribute("data-sort-value"),
        expected.matched,
      );
      const visible = await row
        .locator("[data-column-id=ingredients]")
        .evaluate((node) => node.textContent);
      assert(
        visible.startsWith(expected.ingredients.split("、")[0]),
        "The selected native ingredient or actual intermediate is first in the displayed overview",
      );
      evidence.push({
        ingredientId: sample.ingredientId,
        recipeId: expected.recipeId,
        productionId: target.id,
        direct: target.direct,
        display: visible,
        changedDisplayOnly: target.rawIngredients !== target.ingredients,
      });
    }
    assert.equal(
      await f.evaluate(() =>
        JSON.stringify(GuidePage.current().preferences.sorts),
      ),
      original.sorts,
    );
    assert.equal(
      await f.evaluate(() => {
        const c = GuidePage.current();
        return JSON.stringify(
          GuidePage.application().project(c.preferences, c.conditions).data
            .recipes,
        );
      }),
      original.recipes,
    );
  }
  assert(
    evidence.some((row) => row.changedDisplayOnly),
    "At least one real later ingredient moved to the first display position",
  );
  if (i.protocol === "file") {
    const file = path.join(
      visual,
      i.profile + "-" + i.presentation + "-ingredient-overview.png",
    );
    await page.screenshot({
      path: file,
    });
    report.visuals.push({
      ...i,
      path: file,
    });
  }
  return {
    samples: evidence,
    rawRecipeSlotsUnchanged: true,
    sortsUnchanged: true,
  };
}
async function main() {
  assert.equal(process.platform, "win32");
  const server = http.createServer((req, res) => {
    if (req.url?.split("?")[0] === "/index.html") {
      res.setHeader("Content-Type", "text/html;charset=utf-8");
      res.end(bytes);
    } else {
      res.statusCode = req.url === "/favicon.ico" ? 204 : 404;
      res.end();
    }
  });
  await listenHttp(server);
  const browser = await chromium.launch({
    headless: true,
    executablePath: path.resolve(args.chrome),
    env: {
      ...process.env,
      TEMP: temporary,
      TMP: temporary,
    },
  });
  report.chrome = browser.version();
  try {
    for (const protocol of selection.protocols) {
      for (const profile of selection.profiles) {
        for (const presentation of selection.presentations) {
          const i = {
            protocol,
            profile,
            presentation,
          };
          const context = await browser.newContext({
            viewport: {
              width: 1366,
              height: 900,
            },
            deviceScaleFactor: 1,
            locale: "zh-CN",
            timezoneId: "Asia/Shanghai",
          });
          await context.addInitScript(
            (p) => {
              if (window === top) {
                localStorage.setItem(
                  "stardew-guide-environment-v3",
                  JSON.stringify({
                    contentPacks: p,
                  }),
                );
              }
            },
            profile === "vanilla" ? [] : packs,
          );
          const page = await context.newPage();
          page.setDefaultTimeout(30000);
          page.on("pageerror", (e) =>
            report.errors.push({
              ...i,
              type: "page",
              message: e.message,
            }),
          );
          page.on("console", (m) => {
            if (m.type() === "error") {
              report.errors.push({
                ...i,
                type: "console",
                message: m.text(),
              });
            }
          });
          page.on("requestfailed", (r) =>
            report.errors.push({
              ...i,
              type: "request",
              message: r.failure()?.errorText,
            }),
          );
          try {
            await page.goto(
              protocol === "file"
                ? pathToFileURL(candidate).href
                : "http://127.0.0.1:" + server.address().port + "/index.html",
              {
                waitUntil: "domcontentloaded",
              },
            );
            report.checks.push({
              ...i,
              id: "positive-ingredient-overview",
              status: "passed",
              evidence: await verify(page, i),
            });
          } catch (error) {
            report.checks.push({
              ...i,
              id: "positive-ingredient-overview",
              status: "failed",
              error: error.stack,
            });
          } finally {
            save();
            console.log(
              JSON.stringify({
                ...i,
                status: report.checks.at(-1).status,
              }),
            );
            await context.close();
          }
        }
      }
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
  report.finishedAt = new Date().toISOString();
  report.passed =
    !report.errors.length &&
    report.checks.length > 0 &&
    report.checks.every((row) => row.status === "passed");
  save();
  console.log(
    JSON.stringify({
      passed: report.passed,
      cases: report.checks.length,
      errors: report.errors.length,
    }),
  );
  if (!report.passed) {
    process.exitCode = 1;
  }
}
main().catch((error) => {
  report.passed = false;
  report.errors.push({
    type: "fatal",
    message: error.stack,
  });
  save();
  console.error(error);
  process.exitCode = 1;
});
