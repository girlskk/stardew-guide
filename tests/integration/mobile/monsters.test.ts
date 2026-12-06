import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  defaultsMonsterQuery,
  getMonster,
  hasMonsterCommonRewards,
  isMonsterIdentity,
  monsterEntityId,
  parseMobileMonsterData,
  queryMonsters,
  selectMonsterCatalogue,
  type MonsterCatalogueView,
} from "../../../web/core/domains/monsters/catalogue";
import {
  parseMobileMonsterRewards,
  selectMonsterRewardDetail,
} from "../../../web/core/domains/monsters/rewards";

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
