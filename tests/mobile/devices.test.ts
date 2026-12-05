import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseMobileDeviceData } from "../../web/core/domains/devices/validation";
import { selectDeviceProfile } from "../../web/core/domains/devices/content";
import {
  defaultsDeviceQuery,
  getDevice,
  queryDevices,
  selectDeviceRecipes,
} from "../../web/core/domains/devices/catalogue";

const raw = JSON.parse(
  readFileSync(".build/mobile/inputs/current/data/devices.json", "utf8"),
) as unknown;
const data = parseMobileDeviceData(raw);

test("device catalogue filters the native skill that unlocks a recipe", () => {
  for (const [profile, totals] of [
    [data.profiles.vanilla, [8, 4, 4, 1, 2, 21]],
    [data.profiles.modded, [14, 5, 4, 1, 2, 27]],
  ] as const) {
    const groups = [
      ["farming", "(BC)12"],
      ["foraging", "(BC)MushroomLog"],
      ["fishing", "(BC)BaitMaker"],
      ["mining", "(BC)21"],
      ["combat", "(BC)156"],
      ["other", "Mill"],
    ] as const;
    const counts = [];
    for (const [unlock, sample] of groups) {
      const result = queryDevices(
        profile,
        { ...defaultsDeviceQuery, unlock },
        [],
      );
      assert(result.others.some((device) => device.id === sample));
      counts.push(result.total);
      if (unlock === "other") {
        for (const nonSkill of ["(BC)13", "(BC)Dehydrator", "(BC)Anvil"]) {
          assert(result.others.some((device) => device.id === nonSkill));
        }
      }
    }
    assert.deepEqual(counts, totals);
  }
});

test("production devices retain native machines, building, craft and acquisition facts", () => {
  const vanilla = data.profiles.vanilla;
  assert.equal(vanilla.devices.length, 40);
  assert.equal(data.profiles.modded.devices.length, 53);
  const keg = getDevice(vanilla, "(BC)12")!;
  assert.equal(keg.name, "小桶");
  assert(
    keg.recipes.some((recipe) =>
      recipe.materials.some(
        (item) => item.itemId === "(O)388" && item.count === 30,
      ),
    ),
  );
  assert(
    keg.acquisition.channels.some((channel) =>
      channel.notes.some((note) => note.includes("耕种8级")),
    ),
  );
  assert.equal(getDevice(vanilla, "Mill")!.construction!.priceG, 2500);
  assert.equal(getDevice(vanilla, "(BC)101")!.recipes.length, 0);
  assert(!JSON.stringify(vanilla).includes("[LocalizedText"));
});

test("equipment acquisition lists real channels without duplicating recipe sources", () => {
  for (const profile of Object.values(data.profiles)) {
    assert(
      profile.devices
        .flatMap((device) => device.recipes)
        .every((recipe) => recipe.count === 1),
    );
    for (const [id, starter] of [
      ["(BC)Dehydrator", "starter:FarmCave:Dehydrator"],
      ["(BC)FishSmoker", "starter:Riverland:FishSmoker"],
    ]) {
      const { channels } = getDevice(profile, id!)!.acquisition;
      assert.equal(
        channels.filter((channel) => channel.cost?.amount === 10000).length,
        1,
      );
      assert(
        channels.some(
          (channel) => channel.id === starter && channel.cost === null,
        ),
      );
      assert(!channels.some((channel) => channel.label === "获取条件"));
    }
  }
  const alternate = "mail:Cornucopia.ArtisanMachines_PierreDehydratorAlternate";
  for (const [packs, expected] of [
    [["SVE"], false],
    [["AM"], true],
  ] as const) {
    const profile = selectDeviceProfile(data, packs);
    assert.equal(
      getDevice(profile, "(BC)Dehydrator")!.acquisition.channels.some(
        (channel) => channel.id === alternate,
      ),
      expected,
    );
  }
  const { channels } = getDevice(data.profiles.vanilla, "(BC)246")!.acquisition;
  assert.equal(channels.length, 2);
  assert(channels.some((channel) => channel.cost?.amount === 10000));
});

test("device source selection preserves native identities, dependent branches and hidden pins", () => {
  const all = selectDeviceProfile(
    data,
    data.profiles.modded.contentPacks.map((pack) => pack.id),
  );
  assert.equal(all.devices.length, data.profiles.modded.devices.length);
  for (const pack of data.profiles.modded.contentPacks.filter(
    (pack) => pack.id !== "V",
  )) {
    const profile = selectDeviceProfile(data, [pack.id]);
    assert(
      profile.devices.every(
        (device) =>
          device.contentPack === "V" || device.contentPack === pack.id,
      ),
    );
    assert(
      profile.devices
        .flatMap((device) => [
          ...device.recipes,
          ...device.rules,
          ...device.artisan,
        ])
        .every((row) =>
          row.requires.every((id) => id === "V" || id === pack.id),
        ),
    );
  }
  const results = queryDevices(
    all,
    { ...defaultsDeviceQuery, search: "(BC)12" },
    ["(BC)12"],
  );
  assert.equal(results.pinned.length, 1);
  assert.equal(results.total, results.others.length + 1);
  assert(results.others.every((device) => device.id.includes("(BC)12")));
  assert.deepEqual(
    queryDevices(all, defaultsDeviceQuery, []).others.map(({ id }) => id),
    [...all.devices]
      .sort(
        (a, b) =>
          a.name.localeCompare(b.name, "zh-CN") || a.id.localeCompare(b.id),
      )
      .map(({ id }) => id),
  );
  const sveKeg = getDevice(selectDeviceProfile(data, ["SVE"]), "(BC)12")!;
  assert.equal(sveKeg.recipes.length, 4);
  assert(
    sveKeg.recipes.every(
      (recipe) => recipe.condition !== null && recipe.unlockSkill === "farming",
    ),
  );
  const otherKeg = getDevice(selectDeviceProfile(data, ["AM"]), "(BC)12")!;
  assert.equal(otherKeg.recipes.length, 1);
  assert.equal(otherKeg.recipes[0]!.condition, null);
  for (const susanCrafting of [false, true]) {
    for (const balancedCrafting of [false, true]) {
      const chosen = selectDeviceRecipes(sveKeg, {
        susanCrafting,
        balancedCrafting,
      });
      assert.equal(chosen.length, 1);
      assert.deepEqual(chosen[0]!.condition, {
        contentPack: "SVE",
        eventId: "1000083",
        susanCrafting,
        balancedCrafting,
      });
      assert.equal(
        chosen[0]!.materials.find((item) => item.itemId === "(O)388")!.count,
        susanCrafting
          ? balancedCrafting
            ? 30
            : 20
          : balancedCrafting
            ? 65
            : 30,
      );
    }
  }
  const beeHouse = getDevice(selectDeviceProfile(data, ["SVE"]), "(BC)10")!;
  assert.equal(
    selectDeviceRecipes(beeHouse, {
      susanCrafting: true,
      balancedCrafting: true,
    })[0]!.condition!.eventId,
    null,
  );
  assert(
    getDevice(data.profiles.vanilla, "Mill")!.operation.facts.some(
      (fact) => fact.id === "activation" && fact.label === "投料与收取",
    ),
  );
  assert(
    !getDevice(data.profiles.vanilla, "(BC)12")!.operation.facts.some(
      (fact) => fact.id === "activation",
    ),
  );
});

test("device rule rows retain native quality chances and one duration", () => {
  const loom = getDevice(data.profiles.vanilla, "(BC)17")!;
  const rule = loom.rules[0]!;
  assert.equal(rule.minutes, 240);
  assert.deepEqual(
    rule.steps.map((step) => step.input),
    [
      "动物毛（普通） ×1",
      "动物毛（银星） ×1",
      "动物毛（金星） ×1",
      "动物毛（铱星） ×1",
    ],
  );
  assert.deepEqual(
    rule.steps.map((step) => step.quantityBonus),
    [
      null,
      { chance: 0.15, multiplier: 2, baseCount: 1 },
      { chance: 0.5, multiplier: 2, baseCount: 1 },
      { chance: 1, multiplier: 2, baseCount: 1 },
    ],
  );
  assert.equal(rule.steps[0]!.output, "布料 ×1");
  assert.deepEqual(rule.notes, []);
  const hidden = getDevice(selectDeviceProfile(data, ["SVE"]), "(BC)17")!;
  assert.equal(hidden.rules.length, 1);
  const all = getDevice(data.profiles.modded, "(BC)17")!;
  assert.equal(all.rules.length, 3);
  assert.equal(all.rules.flatMap((branch) => branch.steps).length, 12);
});

test("daily production follows morning updates and bee houses show weather limits once", () => {
  for (const profile of Object.values(data.profiles)) {
    const coffeeMaker = getDevice(profile, "(BC)246")!;
    assert.equal(coffeeMaker.rules[0]!.steps[0]!.output, "咖啡");
    assert.equal(coffeeMaker.rules[0]!.minutes, 0);
    assert.equal(
      coffeeMaker.rules[0]!.schedule,
      "每天早上自动产出 1 杯咖啡，未收取时不会累积。",
    );
    assert(coffeeMaker.sourceRefs.includes("evidence:game.object#DayUpdate"));

    const fortuneStatue = getDevice(profile, "(BC)127")!;
    assert.equal(fortuneStatue.rules[0]!.schedule, "每天早上自动产出一次。");

    const anvil = getDevice(profile, "(BC)Anvil")!;
    assert.equal(anvil.rules[0]!.minutes, 10);
    assert.equal(anvil.rules[0]!.schedule, null);
    assert.deepEqual(anvil.rules[0]!.steps[0]!.notes, ["需要铱锭 ×3。"]);

    const beeHouse = getDevice(profile, "(BC)10")!;
    assert.deepEqual(beeHouse.operation.facts, []);
    assert.equal(beeHouse.rules[0]!.schedule, null);
    assert.equal(beeHouse.rules[0]!.days, 4);
    assert.deepEqual(beeHouse.rules[0]!.notes, [
      "室内、冬季不产生蜂蜜。季节以蜂房所在地点为准。",
    ]);
    assert(
      beeHouse.sourceRefs.includes(
        "evidence:game.object#ShouldTimePassForMachine",
      ),
    );
  }
});

test("mushroom logs show the harvest interval, rain acceleration and tree effects", () => {
  for (const profile of [data.profiles.vanilla, data.profiles.modded]) {
    const log = getDevice(profile, "(BC)MushroomLog")!;
    const [rule] = log.rules;
    assert(rule);
    assert.equal(rule.days, 3);
    assert.equal(rule.schedule, "通常每 4 天一批");
    const [step] = rule.steps;
    assert(step);
    assert.equal(step.input, "无需投料");
    assert.equal(step.output, "同一种蘑菇 ×1–5");
    assert.match(step.notes.join("\n"), /雨天额外推进 1 天/);
    assert.match(step.notes.join("\n"), /7×7.*非果树.*未成熟/);
    assert.match(step.notes.join("\n"), /10 棵树.*固定产出 5 个/);
    assert.match(
      step.notes.join("\n"),
      /橡树.*羊肚菌.*松树.*鸡油菌.*神秘树.*紫蘑菇.*枫树.*90%/,
    );
    assert.match(step.notes.join("\n"), /苔藓.*2\.5 个百分点/);
    assert(log.sourceRefs.some((source) => source.endsWith("#DayUpdate")));
    assert(
      log.sourceRefs.some((source) =>
        source.endsWith("#CalculateMinutesUntilMorning"),
      ),
    );
  }
});

test("device boundary rejects malformed native IDs, costs, duplicate rules and absent evidence", () => {
  assert.throws(
    () => parseMobileDeviceData({ ...(raw as object), obsolete: true }),
    /设备资料合同不合法/,
  );
  for (const mutate of [
    (row: Record<string, unknown>) => {
      row.id = "(O)12";
    },
    (row: Record<string, unknown>) => {
      row.sourceRefs = [];
    },
    (row: Record<string, unknown>) => {
      row.requires = ["UNKNOWN"];
    },
    (row: Record<string, unknown>) => {
      row.icon = "../../unsafe.png";
    },
    (row: Record<string, unknown>) => {
      row.rules = [
        {
          id: "invalid-chance",
          steps: [
            {
              id: "step",
              input: "原料",
              output: "产物",
              candidateChance: 1.01,
              quantityBonus: null,
              notes: [],
            },
          ],
          minutes: 10,
          days: null,
          notes: [],
          requires: [],
        },
      ];
    },
    (row: Record<string, unknown>) => {
      row.kind = "building";
    },
    (row: Record<string, unknown>) => {
      row.recipes = [
        { ...(row.recipes as object[])[0], unlockSkill: "artificer" },
      ];
    },
  ]) {
    const corrupt = structuredClone(raw) as {
      profiles: { vanilla: { devices: Record<string, unknown>[] } };
    };
    mutate(corrupt.profiles.vanilla.devices[0]!);
    assert.throws(() => parseMobileDeviceData(corrupt), /设备资料合同/);
  }
});
