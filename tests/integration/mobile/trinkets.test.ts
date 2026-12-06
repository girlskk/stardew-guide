import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  defaultsTrinketQuery,
  queryTrinkets,
} from "../../../web/core/domains/equipment/trinkets";
import { getEquipment } from "../../../web/core/domains/equipment/catalogue";
import { parseMobileEquipmentData } from "../../../web/core/domains/equipment/validation";

test("actual trinket data contains every native branch and keeps the two Mod keychains in their real slots", () => {
  const data = parseMobileEquipmentData(
    JSON.parse(
      readFileSync(
        path.resolve(".build/mobile/inputs/current/data/equipment.json"),
        "utf8",
      ),
    ) as unknown,
  );
  const vanilla = queryTrinkets(
    data.profiles.vanilla,
    defaultsTrinketQuery,
    [],
  );
  const modded = queryTrinkets(data.profiles.modded, defaultsTrinketQuery, []);
  assert.equal(vanilla.total, 8);
  assert.equal(modded.total, 10);
  for (const [id, count] of [
    ["(TR)FrogEgg", 8],
    ["(TR)MagicQuiver", 4],
    ["(TR)FairyBox", 5],
    ["(TR)ParrotEgg", 9],
    ["(TR)IceRod", 2],
    ["(TR)IridiumSpur", 6],
  ] as const) {
    const item = getEquipment(data.profiles.vanilla, id);
    assert(item?.trinket);
    assert.equal(item.trinket.reforge.outcomes.length, count);
    assert.equal(item.trinket.slot, "trinket");
    assert.equal(item.level, null);
    assert.equal(item.stats.minDamage, null);
    assert.equal(item.stats.critChance, null);
  }
  const parrot = getEquipment(data.profiles.vanilla, "(TR)ParrotEgg");
  assert(parrot?.trinket?.levelEffects);
  assert.equal(parrot.trinket.reforge.groups.length, 3);
  const continuation = [0.1, 0.2, 0.3, 0.4];
  parrot.trinket.levelEffects.rows.forEach((row, index) =>
    assert(
      Math.abs(row.coinContinuationProbability - (continuation[index] ?? -1)) <
        1e-12,
    ),
  );
  const expected = [1 / 9, 0.25, 3 / 7, 2 / 3];
  parrot.trinket.levelEffects.rows.forEach((row, index) =>
    assert(Math.abs(row.expectedCoins - (expected[index] ?? -1)) < 1e-12),
  );
  assert.equal(parrot.trinket.levelEffects.coinValueGold, 250);
  assert(parrot.trinket.levelEffects.conditionText);
  assert(parrot.trinket.levelEffects.noteText);
  for (const id of ["(TR)MagicHairDye", "(TR)BasiliskPaw"]) {
    const detail = getEquipment(data.profiles.vanilla, id)?.trinket;
    assert(detail);
    assert.equal(detail.reforge.status, "ineligible");
    assert.equal(detail.reforge.outcomes.length, 0);
  }
  const keys = modded.others.filter((item) => item.id.startsWith("(O)"));
  assert.equal(keys.length, 2);
  for (const key of keys) {
    assert.equal(key.trinket?.slot, "weapon-keychain");
    assert.equal(key.trinket?.reforge.status, "ineligible");
    assert.equal(key.trinket?.reforge.outcomes.length, 0);
  }
});
