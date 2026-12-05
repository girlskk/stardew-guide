import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  countMonsters,
  defaultsMonsterQuery,
  getMonster,
  hasMonsterCommonRewards,
  isMonsterIdentity,
  monsterDropChoices,
  monsterEntityId,
  monsterLocationChoices,
  parseMobileMonsterData,
  queryMonsters,
  selectMonsterCatalogue,
  type MonsterCatalogueView,
} from "../../web/core/domains/monsters/catalogue";
import {
  parseMobileMonsterRewards,
  selectMonsterRewardDetail,
} from "../../web/core/domains/monsters/rewards";

const raw = JSON.parse(
  readFileSync(".build/mobile/inputs/current/data/monsters.json", "utf8"),
);
const data = parseMobileMonsterData(raw);
const rawRewards = JSON.parse(
  readFileSync(
    ".build/mobile/inputs/current/data/monster-rewards.json",
    "utf8",
  ),
);
const rewards = parseMobileMonsterRewards(rawRewards);
const vanilla = selectMonsterCatalogue(data, []);
const full = selectMonsterCatalogue(
  data,
  data.contentPacks.map((pack) => pack.id),
);
const mummyId = monsterEntityId("Mummy");
const stygiumId = monsterEntityId("Stygium Golem (Blue)");

test("monster catalogue retains exact identity, independent loot, and sourced behavior", () => {
  assert(isMonsterIdentity(stygiumId));
  assert(!isMonsterIdentity("木乃伊"));
  assert(!isMonsterIdentity("(Monster)"));
  assert(!isMonsterIdentity("(Monster)Mummy "));
  const mummy = getMonster(vanilla, mummyId);
  assert(mummy);
  assert.equal(mummy.name, "木乃伊");
  assert.equal(mummy.stats.health, 260);
  assert.equal(mummy.stats.damage, 30);
  assert.equal(mummy.stats.experience, 20);
  assert(mummy.behaviors.some((row) => row.text.includes("复活")));
  assert(mummy.slayerGoals.some((row) => row.count === 100));
  const baseDrops = mummy.drops.find((row) => row.kind === "ordinary");
  assert(baseDrops);
  const cloth = baseDrops.rolls.filter((row) => row.itemId === "(O)428");
  assert.deepEqual(
    cloth.map((row) => [row.probabilityKind, row.probability]),
    [
      ["independent-roll", 0.2],
      ["independent-roll", 0.05],
    ],
  );
  assert.deepEqual(cloth[0]?.link, {
    kind: "artisan",
    id: "(O)428",
    requires: [],
  });
  assert.deepEqual(
    mummy.drops
      .flatMap((row) => row.rolls)
      .find((row) => row.itemId === "(O)485")?.link,
    { kind: "seed", id: "485", requires: [] },
  );
});

test("selected Mod projection scopes entities, variant stats, and location choices", () => {
  assert.equal(vanilla.items.length, 49);
  assert.equal(full.items.length, 67);
  assert(vanilla.items.every((monster) => monster.contentPack === "V"));
  assert.deepEqual(selectMonsterCatalogue(data, ["V"]), vanilla);
  assert.equal(new Set(data.items.map(({ id }) => id)).size, 67);
  for (const choices of [
    [],
    ["SVE"],
    ["ES"],
    ["SNS"],
    ["SNS", "ES"],
    ["SVE", "SNS", "ES", "RSV"],
    ["SVE", "SVE", "unknown"],
  ]) {
    assert.equal(
      countMonsters(data, choices),
      selectMonsterCatalogue(data, choices).items.length,
    );
  }
  assert(!getMonster(selectMonsterCatalogue(data, ["SNS"]), stygiumId));
  assert(!getMonster(selectMonsterCatalogue(data, ["ES"]), stygiumId));
  assert(getMonster(selectMonsterCatalogue(data, ["SNS", "ES"]), stygiumId));

  const sve = selectMonsterCatalogue(data, ["SVE"]);
  const mummy = getMonster(sve, mummyId);
  const baseMummy = getMonster(vanilla, mummyId);
  assert(mummy && baseMummy);
  assert.deepEqual(mummy.stats, baseMummy.stats);
  assert(mummy.variants.some((row) => row.stats.health === 350));
  assert(!mummy.variants.some((row) => row.requires.includes("SNS")));
  assert(
    monsterLocationChoices(sve).some(
      (row) => row.id === "Custom_CrimsonBadlands",
    ),
  );
  assert(
    !monsterLocationChoices(vanilla).some(
      (row) => row.id === "Custom_CrimsonBadlands",
    ),
  );
});

test("base entrances stay available and only selected mods supply entrance and item links", () => {
  const frostJellyId = monsterEntityId("Frost Jelly");
  function woods(catalogue: MonsterCatalogueView) {
    const location = getMonster(catalogue, frostJellyId)?.spawns.find(
      (row) => row.locationId === "Woods",
    );
    assert(location);
    return location;
  }

  const baseEntrance = woods(vanilla);
  assert.match(baseEntrance.entry, /钢斧/);
  assert.doesNotMatch(baseEntrance.entry, /西边煤矿森林/);
  assert.equal(baseEntrance.entryOverride, null);
  assert.deepEqual(woods(selectMonsterCatalogue(data, ["ES"])), baseEntrance);
  const sve = selectMonsterCatalogue(data, ["SVE"]);
  const moddedEntrance = woods(sve);
  assert.equal(moddedEntrance.id, baseEntrance.id);
  assert(moddedEntrance.entry.startsWith(baseEntrance.entry));
  assert.match(moddedEntrance.entry, /西边煤矿森林/);

  for (const [monsterId, itemId, mod, kind, probability] of [
    [frostJellyId, "(O)412", "SVE", "forage", 0.08],
    [monsterEntityId("Sludge"), "(O)797", "ES", "crop", 0.01],
  ] as const) {
    const roll = (catalogue: MonsterCatalogueView) =>
      getMonster(catalogue, monsterId)
        ?.drops.flatMap((group) => group.rolls)
        .find((row) => row.itemId === itemId);
    const baseRoll = roll(vanilla);
    assert(baseRoll);
    assert.equal(baseRoll.probability, probability);
    assert.equal(baseRoll.link, null);
    assert.deepEqual(roll(selectMonsterCatalogue(data, ["RSV"])), baseRoll);
    assert.deepEqual(roll(selectMonsterCatalogue(data, [mod])), {
      ...baseRoll,
      link: { kind, id: itemId.slice(3), requires: [mod] },
    });
  }
});

test("monster query preserves pins, source filtering, and exact drop choices", () => {
  const clothChoices = monsterDropChoices(full).filter(
    (row) => row.id === "(O)428",
  );
  assert.deepEqual(clothChoices, [{ id: "(O)428", label: "布料" }]);
  const result = queryMonsters(
    full,
    {
      ...defaultsMonsterQuery,
      search: "  MuMmY ",
      contentPack: "V",
      dropItemId: "(O)428",
    },
    [mummyId, mummyId],
  );
  assert.deepEqual(
    result.pinned.map((row) => row.id),
    [mummyId],
  );
  assert.equal(result.total, result.pinned.length + result.others.length);
  const ranked = queryMonsters(full, defaultsMonsterQuery, []);
  const damage = ranked.others.map((row) => row.stats.damage ?? -1);
  assert.deepEqual(
    damage,
    damage.slice().sort((a, b) => b - a),
  );
});

test("dropped items and selected locations must overlap on the same spawn floor", () => {
  const mummy = getMonster(vanilla, mummyId);
  const spawn = mummy?.spawns[0];
  const group = mummy?.drops.find((row) => row.kind === "ordinary");
  const cloth = group?.rolls.find((row) => row.itemId === "(O)428");
  assert(mummy && spawn && group && cloth);

  const within = (floor: typeof spawn.floorRange, common: boolean) => {
    const testRoll = {
      ...cloth,
      floorRange: floor,
      locationIds: [spawn.locationId],
    };
    const profile: MonsterCatalogueView = {
      ...vanilla,
      commonDropIndex: common
        ? [
            {
              id: testRoll.id,
              itemId: testRoll.itemId,
              name: testRoll.name,
              requires: testRoll.requires,
              monsterIds: [mummy.id],
              floorRange: testRoll.floorRange,
              locationIds: testRoll.locationIds,
            },
          ]
        : [],
      items: [
        {
          ...mummy,
          spawns: [
            { ...spawn, floorRange: { min: 10, max: 20 } },
            {
              ...spawn,
              id: "alternative-spawn",
              locationId: "alternative",
              floorRange: { min: 21, max: null },
            },
          ],
          drops: common ? [] : [{ ...group, rolls: [testRoll] }],
        },
      ],
    };
    return queryMonsters(
      profile,
      {
        ...defaultsMonsterQuery,
        locationId: spawn.locationId,
        dropItemId: "(O)428",
      },
      [],
    );
  };
  for (const common of [false, true]) {
    assert.equal(within({ min: 21, max: null }, common).total, 0);
    assert.equal(within({ min: null, max: 10 }, common).total, 1);
  }
});

test("shared reward detail and catalogue search keep the same scoped native rolls", () => {
  assert.deepEqual(rewards.provenance, data.provenance);
  assert.deepEqual(rewards.contentPacks, data.contentPacks);
  assert.deepEqual(
    rewards.items.map(({ id }) => id),
    data.items.map(({ id }) => id),
  );
  const allRolls = rewards.groups.flatMap(({ rolls }) => rolls);
  assert.equal(allRolls.length, 89);
  assert.equal(new Set(allRolls.map(({ id }) => id)).size, allRolls.length);
  for (const selected of [
    [],
    ["SNS"],
    ["ES", "SNS"],
    ["SVE", "RSV", "ES", "SNS"],
  ]) {
    const profile = selectMonsterCatalogue(data, selected);
    for (const monster of profile.items) {
      assert(monster.drops.every((group) => group.scope === "specific"));
      const detail = selectMonsterRewardDetail(rewards, selected, monster.id);
      assert(detail);
      const detailRolls = detail.groups.flatMap(({ rolls }) => rolls);
      const indexRolls = profile.commonDropIndex.filter((row) =>
        row.monsterIds.includes(monster.id),
      );
      assert.equal(
        hasMonsterCommonRewards(profile, monster.id),
        detailRolls.length > 0,
      );
      assert.deepEqual(
        indexRolls.map(({ id }) => id).sort(),
        detailRolls.map(({ id }) => id).sort(),
      );
    }
  }
  assert.equal(selectMonsterRewardDetail(rewards, ["SNS"], stygiumId), null);
  assert(selectMonsterRewardDetail(rewards, ["ES", "SNS"], stygiumId));
  assert.equal(selectMonsterRewardDetail(rewards, [], "木乃伊"), null);

  const rows = queryMonsters(
    vanilla,
    { ...defaultsMonsterQuery, search: "未读的秘密笔记" },
    [],
  );
  const notes = vanilla.commonDropIndex.find(
    (row) => row.id === '["GameLocation:monsterDrop:post-list","roll",11]',
  );
  assert(notes && notes.itemId === null);
  assert.deepEqual(
    rows.others.map(({ id }) => id).sort(),
    [...notes.monsterIds].sort(),
  );
});

test("monster contract rejects malformed facts and undeclared dependencies", () => {
  const corrupted = structuredClone(raw);
  const mummy = corrupted.items.find(
    (row: { id: string }) => row.id === mummyId,
  );
  const roll = mummy.drops[0].rolls[0];
  roll.probability = 1.1;
  assert.throws(
    () => parseMobileMonsterData(corrupted),
    /\.rolls\.0\.probability/,
  );
  roll.probability = 0.1;
  mummy.spawns[0].requires = ["undeclared"];
  assert.throws(
    () => parseMobileMonsterData(corrupted),
    /\.spawns\.0\.requires/,
  );
  mummy.spawns[0].requires = [];
  mummy.spawns[0].floorRange = { min: 20, max: 10 };
  assert.throws(
    () => parseMobileMonsterData(corrupted),
    /\.spawns\.0\.floorRange/,
  );
  mummy.spawns[0].floorRange = null;
  corrupted.commonDropIndex[0].monsterIds = ["(Monster)unknown"];
  assert.throws(
    () => parseMobileMonsterData(corrupted),
    /\.commonDropIndex\.0\.monsterIds/,
  );
});

test("reward contract rejects repeated roll IDs and dangling location scopes", () => {
  const corrupted = structuredClone(rawRewards);
  const [first, second] = corrupted.groups;
  second.rolls[0].id = first.rolls[0].id;
  assert.throws(
    () => parseMobileMonsterRewards(corrupted),
    /\.groups\.1\.rolls\.0\.id/,
  );
  second.rolls[0].id = "different-roll";
  second.rolls[0].locationIds = ["unknown"];
  assert.throws(
    () => parseMobileMonsterRewards(corrupted),
    /\.groups\.1\.rolls\.0\.locationIds/,
  );
});
