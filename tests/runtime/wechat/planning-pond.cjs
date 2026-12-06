"use strict";

const assert = require("node:assert/strict");

module.exports = function pondChecks({
  button,
  conditionKeys,
  content,
  eventually,
  nativeResultCount,
  report,
  resultCount,
  selectNativePicker,
  tapButton,
  verifyNativeConditionChange,
  withTestModSelections,
}) {
  async function openNativePondTarget(page) {
    await (await eventually(() => page.$("#pond-material-target"))).tap();
    return eventually(() => page.$("#pond-material-search"));
  }

  async function filteredNativeTarget(page, search, name, section) {
    await search.input(name);
    return eventually(async () => {
      if (
        (await search.property("value")) !== name ||
        (await page.$("#pond-target-scopes"))
      ) {
        return null;
      }
      const options = [];
      for (const area of ["priority", "other"]) {
        const container = await page.$("#pond-target-" + area);
        if (container) {
          for (const node of await container.$$("button")) {
            options.push({ area, node, text: await node.text() });
          }
        }
      }
      if (section === null) {
        const empty = await page.$(
          "text[class*=processing-selection-module__empty]",
        );
        return (
          !options.length && empty && (await empty.text()) === "没有匹配的材料"
        );
      }
      if (
        !options.length ||
        options.some((item) => !item.text.includes(name))
      ) {
        return null;
      }
      if (section === undefined && options.length !== 1) {
        return null;
      }
      const exact = options.filter(
        (item) => item.text === name && (!section || item.area === section),
      );
      return exact.length === 1 ? exact[0].node : null;
    });
  }

  async function verifyNativeTargetSections(page, samples) {
    const search = await openNativePondTarget(page);
    const priority = await eventually(() => page.$("#pond-target-priority"));
    const ordinary = await eventually(() => page.$("#pond-target-other"));
    assert((await priority.offset()).top < (await ordinary.offset()).top);
    for (const [name, section] of samples) {
      await filteredNativeTarget(page, search, name, section);
    }
    await (await eventually(() => page.$("#pond-target-close"))).tap();
    await eventually(async () => !(await page.$("#pond-material-search")));
  }

  async function verifyNativeDiamondGroups(page) {
    const search = await openNativePondTarget(page);
    const diamond = await filteredNativeTarget(page, search, "钻石");
    await diamond.tap();
    await eventually(async () => {
      if (await page.$("#pond-material-search")) {
        return false;
      }
      const trigger = await page.$("#pond-material-target");
      return trigger && (await trigger.text()).includes("钻石");
    });
    const readGroups = () =>
      page.$$("view[class*=results-module__resultGroup]");
    await eventually(async () => {
      const count = await resultCount(page);
      return count && (await count.text()) === "共 2 条结果";
    });
    const [material] = await eventually(async () => {
      const groups = await readGroups();
      return groups.length === 1 ? groups : null;
    });
    assert.match(await material.text(), /冰柱鱼/);
    assert.match(await material.text(), /石鱼/);
    const title = "text[class*=results-module__groupTitle]";
    assert.match(await (await material.$(title)).text(), /钻石/);
    await tapButton(page, /^按材料分组$/);
    const pondGroups = await eventually(async () => {
      const groups = await readGroups();
      return groups.length === 2 ? groups : null;
    });
    const names = [];
    for (const group of pondGroups) {
      const text = await group.text();
      names.push(await (await group.$(title)).text());
      assert.match(text, /钻石/);
      assert.match(text, /0\.73\s*%/);
      assert.match(text, /0\.0[12]\s*份[／/]塘[／/]日/);
    }
    assert(
      names.some((name) => name.includes("冰柱鱼")) &&
        names.some((name) => name.includes("石鱼")),
    );
    await tapButton(page, /^按鱼塘分组$/);
    return { materials: 1, ponds: 2, relationships: 2 };
  }

  async function verifyPondProfiles(app) {
    return withTestModSelections(app, async (packs, setSelection) => {
      const profiles = [
        {
          id: "vanilla",
          mods: [],
          samples: [
            ["五彩碎片", "priority"],
            ["洞穴凝胶", "priority"],
            ["垃圾", "other"],
            ["水之精华", null],
          ],
        },
        {
          id: "SNS",
          mods: ["SNS"],
          samples: [
            ["水之精华", "priority"],
            ["德鲁伊精华", "priority"],
            ["上古曼陀罗花", "other"],
            ["虚空水晶", null],
            ["黄油", null],
          ],
        },
        {
          id: "modded",
          mods: packs.map((pack) => pack.id),
          samples: [
            ["虚空水晶", "priority"],
            ["水之精华", "priority"],
            ["黄油", "other"],
          ],
        },
      ];
      const results = [];
      for (const { id, mods, samples } of profiles) {
        report.current = { title: "鱼塘材料来源", profile: id };
        await app.reLaunch("/pages/planning/index");
        await setSelection(new Set(mods));
        const menu = await app.reLaunch("/pages/planning/index");
        await tapButton(menu, "鱼塘得材料");
        const page = await eventually(async () => {
          const current = await app.currentPage();
          return current?.path.endsWith("waters/pages/pond-materials/index")
            ? current
            : null;
        });
        await verifyNativeTargetSections(page, samples);
        const groups =
          id === "vanilla" ? await verifyNativeDiamondGroups(page) : undefined;
        results.push({
          profile: id,
          targets: samples.map(([name, section]) => ({ name, section })),
          groups,
        });
      }
      return results;
    });
  }

  async function verifyPondSources(page, search, title) {
    assert.doesNotMatch(await content(page), /鱼苗获取季节/);
    await search.input(title === "鱼塘赚钱" ? "鲟鱼" : "岩浆鳗鱼");
    await eventually(async () =>
      (await content(page)).includes(
        title === "鱼塘赚钱" ? "鲟鱼" : "岩浆鳗鱼",
      ),
    );
    if (title === "鱼塘赚钱") {
      const available = await eventually(
        async () => (await nativeResultCount(page)) === 1,
      );
      assert(available);
      await selectNativePicker(page, "传说鱼", ["全部", "传说鱼", "非传说鱼"]);
      await eventually(async () => (await nativeResultCount(page)) === 0);
      await selectNativePicker(page, "非传说鱼");
      await eventually(async () => (await nativeResultCount(page)) === 1);
    }
    const key = conditionKeys[title];
    return verifyNativeConditionChange(
      page,
      key,
      async (panel) => {
        assert.doesNotMatch(await panel.text(), /鱼种来源/);
        await tapButton(panel, /^1 条$/);
        await eventually(() => button(panel, /^✓\s*1 条$/));
      },
      async () => (await page.$(`#planning-condition-${key}`))?.text() ?? null,
      (after) => after.includes("已筛 1 组"),
    );
  }

  return { verifyPondProfiles, verifyPondSources };
};
