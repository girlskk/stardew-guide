"use strict";

const assert = require("node:assert/strict");
const {
  reportRelativePath,
  reportUrl,
} = require("../../../helpers/pc-report-path.cjs");

module.exports = ({
  build,
  closeItem,
  focused,
  itemResult,
  nameItemReference,
  press,
  query,
  renderedItem,
  report,
  route,
  sectionData,
  waitItem,
}) => {
  async function standalone(page, i) {
    await page.context().addInitScript(() => {
      if (
        !location.pathname.endsWith("/index.html") ||
        new URLSearchParams(location.search).get("item-detail-provider") !==
          "1" ||
        window.__itemReadonlyAuditInstalled
      ) {
        return;
      }
      window.__itemReadonlyAuditInstalled = true;
      window.__itemReadonlyAudit = [];
      for (const operation of ["getItem", "setItem", "removeItem", "clear"]) {
        const original = Storage.prototype[operation];
        Storage.prototype[operation] = function (...args) {
          if (
            operation === "clear" ||
            [
              "stardew-guide-environment-v3",
              "stardew-guide-conditions-v1",
            ].includes(args[0])
          ) {
            window.__itemReadonlyAudit.push({
              operation,
              key: args[0] || null,
            });
          }
          return Reflect.apply(original, this, args);
        };
      }
    });
    const evidence = [];
    for (const [kind, name] of [
      ["processing", "星露谷四季加工优先级.html"],
      ["fish", "星露谷Mod鱼类价格.html"],
    ]) {
      const separate = await page.context().newPage();
      separate.on("pageerror", (error) =>
        report.errors.push({
          ...i,
          standalone: kind,
          type: "page",
          message: error.message,
        }),
      );
      separate.on("console", (message) => {
        if (message.type() === "error") {
          report.errors.push({
            ...i,
            standalone: kind,
            type: "console",
            message: message.text(),
          });
        }
      });
      separate.on("requestfailed", (request) =>
        report.errors.push({
          ...i,
          standalone: kind,
          type: "request",
          message: request.failure()?.errorText,
        }),
      );
      try {
        const entry = reportUrl(build, i.profile, name, page.url());
        if (kind === "processing") {
          entry.hash = "priority-all";
        }
        const url = entry.href;
        await separate.goto(url, {
          waitUntil: "domcontentloaded",
          timeout: 120000,
        });
        await separate.waitForFunction(
          () => window.GuidePage?.isActive(),
          null,
          {
            timeout: 120000,
          },
        );
        if (kind === "processing") {
          await press(
            separate.locator(
              '#priority-all button[data-processing-view="routes"]',
            ),
            i,
          );
        }
        const button =
          kind === "processing"
            ? separate
                .locator("#priority-all .processing-product-link:visible")
                .first()
            : separate
                .locator("#raw-fish-table button[data-fish-detail]")
                .first();
        await button.waitFor({
          state: "visible",
        });
        const raw = await button.getAttribute(
          kind === "processing" ? "data-product-id" : "data-fish-detail",
        );
        const id = raw.startsWith("(") ? raw : "(O)" + raw;
        await press(button, i);
        await waitItem(separate, id);
        assert.equal(
          separate.url(),
          url,
          "Standalone item details never navigate away",
        );
        const hidden = await separate
          .locator("iframe")
          .evaluateAll((nodes) => nodes.filter((node) => node.hidden).length);
        assert(hidden > 0, "A hidden current provider owns data");
        const provider = separate
          .frames()
          .find(
            (frame) =>
              new URLSearchParams(frame.url().split("?")[1] || "").get(
                "item-detail-provider",
              ) === "1",
          );
        assert(provider, "The explicit root provider is present");
        const before = await provider.evaluate(() => ({
          audit: window.__itemReadonlyAudit,
          hash: location.hash,
          active: [...document.querySelectorAll("#app-content iframe")]
            .filter(
              (frame) =>
                !frame.hidden || frame.contentWindow?.GuidePage?.isActive(),
            )
            .map((frame) => frame.id),
        }));
        assert.deepEqual(
          before.audit,
          [],
          "Hidden provider never reads or writes the global environment/conditions keys",
        );
        assert.equal(before.hash, "");
        assert.deepEqual(
          before.active,
          [],
          "Provider queries do not activate hidden pages",
        );
        await provider.evaluate(() => {
          window.dispatchEvent(
            new PageTransitionEvent("pageshow", {
              persisted: true,
            }),
          );
        });
        assert.deepEqual(
          await provider.evaluate(() => window.__itemReadonlyAudit),
          [],
          "The persisted pageshow handler stays read-only",
        );
        await closeItem(separate, i);
        evidence.push({
          kind,
          relative: reportRelativePath(i.profile, name),
          id,
          urlUnchanged: true,
          sameFactsProvider: true,
          hiddenGlobalStorageReadsWrites: 0,
          hiddenActiveFrames: 0,
          persistedPageshowEventReadonly: true,
          bfcacheScope:
            "Persisted pageshow handler event simulation; not a physical BFCache navigation claim.",
        });
      } finally {
        await separate.close();
      }
    }
    return evidence;
  }

  async function standaloneCrops(page, i) {
    const filename = "星露谷Mod收益全表.html";
    const frame = await route(page, "#/crops/planting/all");
    const separate = await page.context().newPage();
    separate.on("pageerror", (error) =>
      report.errors.push({
        ...i,
        standalone: "planting",
        type: "page",
        message: error.message,
      }),
    );
    separate.on("console", (message) => {
      if (message.type() === "error") {
        report.errors.push({
          ...i,
          standalone: "planting",
          type: "console",
          message: message.text(),
        });
      }
    });
    separate.on("requestfailed", (request) =>
      report.errors.push({
        ...i,
        standalone: "planting",
        type: "request",
        message: request.failure()?.errorText,
      }),
    );
    try {
      const url = reportUrl(build, i.profile, filename, page.url()).href;
      await separate.goto(url, {
        waitUntil: "domcontentloaded",
        timeout: 120000,
      });
      await separate.waitForFunction(
        () => window.CropPage?.detail && window.GuidePage?.isActive(),
        null,
        {
          timeout: 120000,
        },
      );
      const panel = separate.locator(
        '#season-spring details[data-role="planting-panel"][data-panel="all"]',
      );
      const initialPanelState = await panel.evaluate((node) => ({
        open: node.open,
        staticRows: node.querySelectorAll("tbody tr").length,
        itemNames: node.querySelectorAll("[data-crop-item-name]").length,
      }));
      if (!initialPanelState.open) {
        await press(panel.locator(":scope>summary"), i);
      }
      assert.equal(await panel.evaluate((node) => node.open), true);
      const name = panel
        .locator(
          'table[data-planting-table-role="seasonal"] button[data-crop-item-name]:visible',
        )
        .first();
      await name.waitFor({
        state: "visible",
      });
      const plantingId = await name
        .locator("xpath=ancestor::tr")
        .getAttribute("data-plant-id");
      const plantReference = {
        kind: "plant",
        plantingId,
      };
      const expected = await frame.evaluate(
        (ref) => window.CropPage.detail(ref),
        plantReference,
      );
      const actual = await separate.evaluate(
        (ref) => window.CropPage.detail(ref),
        plantReference,
      );
      assert.deepEqual(
        actual,
        expected,
        "The independent report preserves the same pure plant facts",
      );
      const reference = await nameItemReference(name);
      const canonical = itemResult(await query(page, reference), reference.id);
      assert(
        canonical.sections.some((section) => section.owner === "planting"),
        "Harvest item facts retain their plant provider",
      );
      await press(name, i);
      await waitItem(separate, reference.id);
      await renderedItem(separate, canonical);
      assert.equal(
        await separate.locator("#crop-detail-dialog[open]").count(),
        0,
      );
      const provider = separate
        .frames()
        .find(
          (child) =>
            new URLSearchParams(child.url().split("?")[1] || "").get(
              "item-detail-provider",
            ) === "1",
        );
      assert(provider);
      assert.deepEqual(
        sectionData(itemResult(await query(provider, reference), reference.id)),
        sectionData(canonical),
      );
      assert.equal(separate.url(), url);
      await closeItem(separate, i);
      await focused(separate, name);
      assert.equal(separate.url(), url);
      return {
        relative: reportRelativePath(i.profile, filename),
        initialPanelState,
        expandedWithRealSummaryClick: !initialPanelState.open,
        plantingId,
        reference,
        allPlantOutputs: expected.outputs.length,
        currentMaturity: expected.maturity,
        samePurePlantFacts: true,
        sameCompleteItemFacts: true,
        realHarvestNameOpenedCommon: true,
        returnedToTableName: true,
        urlUnchanged: true,
      };
    } finally {
      await separate.close();
    }
  }

  return { standalone, standaloneCrops };
};
