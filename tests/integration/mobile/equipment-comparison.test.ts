import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  parseComparisons,
  equipmentComparisonItems,
} from "../../../web/core/domains/equipment/comparison-data";
import { parseMobileEquipmentData } from "../../../web/core/domains/equipment/validation";
import { selectEquipmentProfile } from "../../../web/core/domains/equipment/content";

const read = (id: string): unknown =>
  JSON.parse(
    readFileSync(".build/mobile/inputs/current/data/" + id + ".json", "utf8"),
  ) as unknown;

test("熊家族武器的内建投射物具有显式依赖，错误载荷在渲染前退出", () => {
  const data = parseComparisons(read("equipment-comparison"));
  const actual = selectEquipmentProfile(
    parseMobileEquipmentData(read("equipment")),
    ["BF"],
  );
  const weaponId = "(W)MadDog.HashtagBearFam_TentacularSpectacular";
  const row = equipmentComparisonItems(data, actual.items, ["BF"]).find(
    (item) => item.item.id === weaponId,
  );
  const projectile = row?.record.effects.find(
    (e) => e.stat === "projectileDamage",
  );
  assert.ok(projectile);
  assert.equal(projectile.value, 15);
  assert.deepEqual(projectile.requires, []);
  const record = data.profiles.modded.items.find(
    (item) => item.itemId === weaponId,
  );
  const effect = record?.effects.find((e) => e.id === projectile.id);
  assert.ok(effect);
  Reflect.deleteProperty(effect, "requires");
  assert.throws(() => parseComparisons(data), /装备对比资料不完整/);
});
