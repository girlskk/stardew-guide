// Actual equipment application, state, semantic settings presentation and view.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { environment } = require("../helpers/dom-environment.cjs");
const work = path.resolve(__dirname, "../..");
const read = (file) => fs.readFileSync(path.join(work, file), "utf8");
const source = (file) => "<script>" + read("web/pc/" + file) + "</script>";
{
  const html =
    "<html><body><main>" +
    read(
      "pipeline/src/stardew_guide/render/templates/processing-equipment.html",
    ) +
    "</main>" +
    [
      "ui/dialog-chrome.js",
      "ui/table-toolbar.js",
      "ui/table-pagination.js",
      "ui/search-text.js",
      "ui/semantic-columns.js",
      "../../.build/pc/browser-runtime/professions.js",
      "contracts/global-conditions.js",
      "contracts/effective-input.js",
      "ui/device-picker.js",
      "ui/presentation.js",
      "ui/column-order.js",
      "../../.build/pc/browser-runtime/processing-costs.js",
      "features/processing/model.js",
      "features/processing/state.js",
      "features/items/model.js",
      "features/items/descriptor.js",
      "features/processing/application.js",
      "features/processing/equipment-view.js",
    ]
      .map(source)
      .join("") +
    "</body></html>";
  const app = environment(html, new Map(), { bubbleClicks: true });
  const w = app.context;
  const doc = app.doc;
  vm.runInContext(
    `
      const catalogue = {
        conditionCoverage: {
          status: "complete",
          unresolved: [],
        },
        profile: "vanilla",
        plants: [],
        devices: [],
        sources: [],
        kinds: [],
        produceTypes: [],
        equipmentSources: [{ id: "V", label: "原版" }],
      };
      const equipment = {
        profile: "vanilla",
        devices: Array.from({ length: 85 }, (_, index) => ({
          id: "native:" + index,
          kind: "machine",
          name: "设备" + index,
          description: "明确生产用途",
          contentPack: "V",
          domains: ["resources"],
          craftingStatus: "recipe",
          recipes: [
            {
              id: "native-recipe:" + index,
              label: "制作配方",
              output: { itemId: "native:" + index, count: 1 },
              materials: [{ itemId: "(O)388", label: "木材", count: 40 }],
              unlock: { label: "耕种3级" },
            },
          ],
          recipeVariants: [],
          construction: null,
          offers: [],
          operation: {
            facts: [],
            consumables: [],
            sourceRefs: ["fixture:current-operation"],
          },
          acquisition: {
            coverage: "known",
            channels: [],
            summary: "达到耕种3级后学习。",
            detail: "制作后可放置使用。",
          },
        })),
      };
      const application = ProcessingApplication.create({
        input: GuideEffectiveInput.define(
          GuideEffectiveInput.create({
            environment: "vanilla",
            contentPacks: [],
          }),
          {
            catalogue,
            equipment,
            registry: [],
            index: {},
            acquisitions: {},
            deviceAcquisition: {},
          },
          { machineIds: new Set() },
        ),
      });
      let preferences = ProcessingState.defaults(catalogue);
      let active = true;
      const page = {
        isActive: () => active,
        current: () => ({ revision: 1 }),
      };
      const controller = GuideProcessingEquipment.mount({
        root: document.getElementById("processing-devices"),
        catalogue,
        application,
        read: () => preferences,
        page: () => page,
        commit(change) {
          preferences = ProcessingState.patch(catalogue, preferences, change);
          controller.update();
        },
      });
      controller.update();
    `,
    w,
  );
  const table = doc.getElementById("equipment-table");
  const settings = doc.querySelector(
    '[data-guide-table-settings="equipment-table"]',
  );
  const pager = doc.querySelector(
    '[data-guide-table-pagination="equipment-table"]',
  );
  const rows = () =>
    [...table.tBodies[0].rows].map((row) => row.dataset.equipmentId);
  const expected = () =>
    JSON.parse(
      vm.runInContext(
        "JSON.stringify(application.equipment(preferences).map(row=>row.id))",
        w,
      ),
    );
  assert.equal(rows().length, 40);
  assert.deepEqual(rows(), expected().slice(0, 40));
  assert.equal(
    settings
      .closest(".table-toolbar-right")
      .parentElement.querySelector("[data-guide-table-result]").textContent,
    "共 85 条，当前显示 1–40 条",
  );
  pager.querySelectorAll("button")[1].click();
  assert.deepEqual(rows(), expected().slice(40, 80));
  const retainedRow = table.tBodies[0].rows[0];
  vm.runInContext(
    `
      preferences = ProcessingState.patch(catalogue, preferences, {
        equipment: { visibleColumns: ["name", "materials"] },
      });
      controller.update();
    `,
    w,
  );
  assert.equal(
    doc.querySelector('[data-guide-table-settings="equipment-table"]'),
    settings,
  );
  assert.equal(table.tBodies[0].rows[0], retainedRow);
  assert.deepEqual(rows(), expected().slice(40, 80));
  const button = retainedRow.querySelector(".equipment-detail-link");
  button.click();
  assert(doc.getElementById("equipment-detail-dialog").open);
  assert.equal(
    doc.getElementById("equipment-detail-dialog").dataset.equipmentId,
    retainedRow.dataset.equipmentId,
  );
  assert(
    doc
      .getElementById("equipment-detail-content")
      .textContent.includes("木材 × 40"),
  );
  doc.getElementById("equipment-detail-close").click();
  vm.runInContext("controller.deactivate();controller.update()", w);
  assert.deepEqual(rows(), expected().slice(40, 80));
  const search = doc.getElementById("equipment-search");
  search.value = "设备";
  search.dispatchEvent({ type: "input" });
  assert.deepEqual(
    rows(),
    expected().slice(0, 40),
    "Search resets the instance page",
  );
  vm.runInContext(
    `
      preferences = ProcessingState.patch(catalogue, preferences, {
        equipment: { sort: { key: "name", direction: -1 } },
      });
      controller.update();
    `,
    w,
  );
  assert.deepEqual(rows(), expected().slice(0, 40));
  vm.runInContext("active=false;controller.deactivate()", w);
  pager.querySelectorAll("button")[1].click();
  assert.deepEqual(rows(), expected().slice(0, 40));
  vm.runInContext("controller.dispose();application.dispose()", w);
  button.click();
  assert.equal(doc.getElementById("equipment-detail-dialog"), null);
  assert.equal(doc.querySelector(".guide-table-pagination"), null);
}
console.log(
  "PASS equipment pagination: complete ordered native records, 40 rows, " +
    "real settings and row retention, detail identity, search/sort and " +
    "PC lifecycle",
);

// Execute both real modal owners. The adapter is only the public transport
// boundary; all modal navigation and every return-focus call are product code.
(async () => {
  const tick = () => new Promise((resolve) => setImmediate(resolve));
  {
    const files = [
      "ui/dialog-chrome.js",
      "ui/table-toolbar.js",
      "ui/table-pagination.js",
      "ui/search-text.js",
      "ui/semantic-columns.js",
      "../../.build/pc/browser-runtime/professions.js",
      "contracts/global-conditions.js",
      "contracts/effective-input.js",
      "ui/device-picker.js",
      "ui/presentation.js",
      "ui/column-order.js",
      "../../.build/pc/browser-runtime/processing-costs.js",
      "features/processing/model.js",
      "features/processing/state.js",
      "features/items/model.js",
      "features/items/descriptor.js",
      "features/items/view.js",
      "features/processing/application.js",
      "features/processing/equipment-view.js",
    ];
    const e = environment(
      "<html><body><main>" +
        read(
          "pipeline/src/stardew_guide/render/templates/processing-equipment.html",
        ) +
        "</main>" +
        files.map(source).join("") +
        "</body></html>",
      new Map(),
      { bubbleClicks: true },
    );
    const w = e.context;
    const doc = e.doc;
    // Supply the missing browser focus primitive, without adding any return action.
    let focused = doc.body;
    const make = doc.createElement.bind(doc);
    Object.defineProperty(doc, "activeElement", {
      configurable: true,
      get: () => focused,
    });
    doc.createElement = (...args) => {
      const element = make(...args);
      Object.defineProperty(element, "focus", {
        configurable: true,
        value() {
          focused = this;
        },
      });
      return element;
    };
    vm.runInContext(
      `
        const catalogue = {
          conditionCoverage: {
            status: "complete",
            unresolved: [],
          },
          profile: "modded",
          plants: [],
          devices: [],
          sources: [],
          kinds: [],
          produceTypes: [],
          equipmentSources: [{ id: "V", label: "原版" }],
        };
        const device = (id, name, materials) => ({
          id,
          kind: "machine",
          name,
          description: "明确设备说明",
          contentPack: "V",
          domains: ["resources"],
          craftingStatus: "recipe",
          recipes: [
            {
              id: "craft:" + id,
              label: "制作配方",
              output: { itemId: "(BC)" + id, count: 1 },
              materials,
              unlock: { label: "明确学习方式" },
            },
            ...(id === "12"
              ? [
                  {
                    id: "craft:12:alternate",
                    label: "独立替代配方",
                    output: { itemId: "(BC)12", count: 1 },
                    materials: structuredClone(materials),
                    unlock: { label: "另一个明确学习途径" },
                  },
                ]
              : []),
          ],
          recipeVariants:
            id === "12"
              ? ["craft:12", "craft:12:alternate"].flatMap((recipeId) =>
                  [false, true].flatMap((susan) =>
                    [false, true].map((balanced) => ({
                      id:
                        "SVE:1000083:" +
                        recipeId +
                        ":" +
                        susan +
                        ":" +
                        balanced,
                      recipeId,
                      contentPacks: ["SVE"],
                      condition: {
                        eventId: "1000083",
                        contentPack: "SVE",
                        susanCrafting: susan,
                        balancedCrafting: balanced,
                      },
                      conditionLabel: "本次苏珊试算",
                      materials: [
                        {
                          itemId: "(O)388",
                          label: "木材",
                          count: susan
                            ? balanced
                              ? 5
                              : 10
                            : balanced
                              ? 15
                              : 20,
                        },
                      ],
                    })),
                  ),
                )
              : [],
          construction: null,
          offers: [],
          operation: {
            facts: [],
            consumables: [],
            sourceRefs: ["fixture:current-operation"],
          },
          acquisition: {
            coverage: "known",
            channels: [],
            summary: "明确获取",
            detail: "明确获取说明",
          },
        });
        const equipment = {
          profile: "modded",
          devices: [
            device("HeavyFurnace", "重型熔炉", [
              { itemId: "(BC)13", label: "熔炉", count: 3 },
            ]),
            device("13", "熔炉", [
              { itemId: "(O)388", label: "木材", count: 20 },
            ]),
            device("12", "酿造桶", [
              { itemId: "(O)388", label: "木材", count: 20 },
            ]),
          ],
        };
        const application = ProcessingApplication.create({
          input: GuideEffectiveInput.define(
            GuideEffectiveInput.create({
              environment: "modded",
              contentPacks: null,
            }),
            {
              catalogue,
              equipment,
              registry: [],
              index: {},
              acquisitions: {},
              deviceAcquisition: {},
            },
            { machineIds: new Set() },
          ),
        });
        let active = true;
        let context = { view: "devices" };
        let preferences = ProcessingState.defaults(catalogue);
        let onChildReturn = null;
        const page = {
          isActive: () => active,
          current: () => ({ revision: 1, context }),
        };
        const common = GuideItemDetailView.create({
          isActive: () => active,
          query: async (input) => {
            const reference =
              !input.kind && input.id.startsWith("(BC)")
                ? GuideItemDetailModel.resolveReference(
                    input,
                    application.describe(input),
                  )
                : input;
            return GuideItemDetailModel.combine(reference, [
              {
                owner: reference.kind ? "processing" : "cooking",
                value: reference.kind
                  ? application.entityFacet(reference)
                  : {
                      status: "ready",
                      item: {
                        id: reference.id,
                        contentPack: "V",
                        name: "木材",
                        description: "明确物品事实",
                      },
                      variants: [],
                      selectedVariantId: null,
                      sections: [],
                    },
              },
            ]);
          },
          onClose() {
            const callback = onChildReturn;
            onChildReturn = null;
            callback?.();
          },
        });
        window.GuideItemDetails = {
          open(reference, options) {
            onChildReturn = options.onReturn;
            common.open(reference);
            return true;
          },
        };
        const controller = GuideProcessingEquipment.mount({
          root: document.getElementById("processing-devices"),
          catalogue,
          application,
          read: () => preferences,
          page: () => page,
          commit(change) {
            preferences = ProcessingState.patch(catalogue, preferences, change);
            controller.update();
          },
        });
        controller.update();
      `,
      w,
    );
    const table = doc.getElementById("equipment-table");
    const parent = doc.getElementById("equipment-detail-dialog");
    const child = doc.getElementById("item-detail-dialog");
    const tableButton = () =>
      [...table.querySelectorAll(".equipment-detail-link")].find(
        (button) => button.dataset.equipmentId === "HeavyFurnace",
      );
    const material = () =>
      parent.querySelector('[data-equipment-material-id="(BC)13"]');
    const openParent = () => {
      const button = tableButton();
      assert(button);
      button.focus();
      button.click();
      assert(parent.open);
      return button;
    };
    const handoff = async () => {
      material().focus();
      material().click();
      parent.dispatchEvent({ type: "close" });
      await tick();
      assert.equal(parent.open, false);
      assert.equal(child.dataset.entityKind, "processing-device");
      assert.equal(child.dataset.itemId, "13");
    };
    const origin = openParent();
    w.GuideDialogChrome.scroller(parent).scrollTop = 64;
    await handoff();
    const wood = child.querySelector('[data-item-link-id="(O)388"]');
    assert(wood);
    wood.focus();
    wood.click();
    await tick();
    assert.equal(child.dataset.itemId, "(O)388");
    child.querySelector("[data-item-detail-back]").click();
    await tick();
    assert.equal(child.dataset.itemId, "13");
    child.querySelector("[data-item-detail-close]").click();
    await tick();
    assert(parent.open);
    assert.equal(w.GuideDialogChrome.scroller(parent).scrollTop, 64);
    assert.strictEqual(
      doc.activeElement,
      material(),
      "The product restores the exact parent material",
    );
    doc.getElementById("equipment-detail-close").click();
    assert.strictEqual(
      doc.activeElement,
      origin,
      "Closing the restored parent returns to its original table trigger",
    );
    const originalPreferences = vm.runInContext(
      "JSON.stringify(preferences)",
      w,
    );
    const trialDevice = [
      ...table.querySelectorAll(".equipment-detail-link"),
    ].find((button) => button.dataset.equipmentId === "12");
    trialDevice.click();
    const previewControl = (key, recipe = "craft:12") =>
      parent.querySelector(
        '[data-equipment-recipe-id="' +
          recipe +
          '"][data-equipment-preview="' +
          key +
          '"]',
      );
    const materialCount = (recipe = "craft:12") =>
      Number(
        parent.querySelector(
          '[data-recipe-id="' + recipe + '"] [data-item-id="(O)388"]',
        ).dataset.count,
      );
    const toggle = (key, value, recipe = "craft:12") => {
      const input = previewControl(key, recipe);
      input.focus();
      input.checked = value;
      input.dispatchEvent({ type: "change" });
      assert.strictEqual(
        doc.activeElement,
        previewControl(key, recipe),
        "Natural recipe rerender restores the exact recipe and preview key",
      );
    };
    assert.equal(materialCount(), 20);
    assert.equal(parent.querySelectorAll("[data-recipe-id]").length, 2);
    assert.equal(previewControl("susanCrafting").checked, false);
    toggle("sveBalancedCrafting", true);
    assert.equal(
      materialCount(),
      15,
      "Balance alone changes its native base recipe without unlocking Susan",
    );
    toggle("susanCrafting", true, "craft:12:alternate");
    assert.equal(materialCount(), 5);
    assert.equal(materialCount("craft:12:alternate"), 5);
    toggle("sveBalancedCrafting", false, "craft:12:alternate");
    assert.equal(materialCount(), 10);
    assert.equal(
      parent.querySelectorAll("[data-recipe-id]").length,
      2,
      "Each independent recipe displays just its one current material set",
    );
    for (const input of parent.querySelectorAll("[data-equipment-preview]")) {
      assert.equal(
        input.closest("[data-recipe-id]").dataset.recipeId,
        input.dataset.equipmentRecipeId,
      );
    }
    assert.equal(parent.querySelector("fieldset"), null);
    assert.equal(parent.querySelector("legend"), null);
    assert(!/试算|当前生长效果/.test(parent.textContent));
    w.GuideDialogChrome.scroller(parent).scrollTop = 37;
    const trialWood = parent.querySelector(
      '[data-recipe-id="craft:12:alternate"] [data-equipment-material-id="(O)388"]',
    );
    trialWood.focus();
    trialWood.click();
    parent.dispatchEvent({ type: "close" });
    await tick();
    assert(child.open);
    child.querySelector("[data-item-detail-close]").click();
    await tick();
    assert(parent.open);
    assert.equal(materialCount(), 10);
    assert.equal(previewControl("susanCrafting").checked, true);
    assert.equal(previewControl("sveBalancedCrafting").checked, false);
    assert.equal(w.GuideDialogChrome.scroller(parent).scrollTop, 37);
    assert.strictEqual(
      doc.activeElement,
      parent.querySelector(
        '[data-recipe-id="craft:12:alternate"] [data-equipment-material-id="(O)388"]',
      ),
    );
    assert.equal(
      vm.runInContext("JSON.stringify(preferences)", w),
      originalPreferences,
      "Local trial never writes table or global preferences",
    );
    doc.getElementById("equipment-detail-close").click();
    trialDevice.click();
    assert.equal(materialCount(), 20);
    assert.equal(
      previewControl("susanCrafting").checked,
      false,
      "A new detail session uses explicit defaults",
    );
    doc.getElementById("equipment-detail-close").click();
    const oldTrigger = openParent();
    await handoff();
    const search = doc.getElementById("equipment-search");
    search.value = "重型";
    search.dispatchEvent({ type: "input" });
    const rebuilt = tableButton();
    assert(rebuilt && !oldTrigger.isConnected && rebuilt !== oldTrigger);
    child.querySelector("[data-item-detail-close]").click();
    await tick();
    assert(parent.open);
    doc.getElementById("equipment-detail-close").click();
    assert.strictEqual(
      doc.activeElement,
      rebuilt,
      "A rebuilt table returns by native device identity",
    );
    search.value = "";
    search.dispatchEvent({ type: "input" });
    for (const exit of ["cancel", "backdrop", "native-close"]) {
      const trigger = openParent();
      if (exit === "cancel") {
        parent.dispatchEvent({ type: "cancel", preventDefault() {} });
      } else if (exit === "backdrop") {
        parent.getBoundingClientRect = () => ({
          left: 10,
          top: 10,
          right: 100,
          bottom: 100,
        });
        parent.dispatchEvent({ type: "click", clientX: 0, clientY: 0 });
      } else {
        parent.close();
        parent.dispatchEvent({ type: "close" });
      }
      assert(!parent.open);
      assert.strictEqual(
        doc.activeElement,
        trigger,
        exit + " restores the original table trigger",
      );
    }
    openParent();
    await handoff();
    vm.runInContext('context={view:"processing"}', w);
    child.querySelector("[data-item-detail-close]").click();
    await tick();
    assert(!parent.open, "A changed module context cannot revive the parent");
    vm.runInContext('context={view:"devices"}', w);
    openParent();
    await handoff();
    vm.runInContext("controller.deactivate()", w);
    child.querySelector("[data-item-detail-close]").click();
    await tick();
    assert(
      !parent.open,
      "A deactivated controller discards the pending parent session",
    );
    openParent();
    await handoff();
    vm.runInContext("controller.dispose()", w);
    child.querySelector("[data-item-detail-close]").click();
    await tick();
    assert.equal(
      doc.getElementById("equipment-detail-dialog"),
      null,
      "A released parent cannot revive from a child callback",
    );
    vm.runInContext("common.dispose();application.dispose()", w);
  }
  console.log(
    "PASS equipment modal return: real common BC→device→item→back, " +
      "original and rebuilt table focus, cancel/backdrop/native close, " +
      "context/deactivate/dispose guards for PC.",
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
