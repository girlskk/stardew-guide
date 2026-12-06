import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  countMonsters,
  defaultsMonsterQuery,
  getMonster,
  monsterDropChoices,
  monsterEntityId,
  monsterLocationChoices,
  parseMobileMonsterData,
  queryMonsters,
  selectMonsterCatalogue,
  type MonsterCatalogueView,
} from "../../../web/core/domains/monsters/catalogue";
import { parseMobileMonsterRewards } from "../../../web/core/domains/monsters/rewards";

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

const vanilla = selectMonsterCatalogue(data, []);

const full = selectMonsterCatalogue(
  data,
  data.contentPacks.map((pack) => pack.id),
);

const mummyId = monsterEntityId("Mummy");

const stygiumId = monsterEntityId("Stygium Golem (Blue)");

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
