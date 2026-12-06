import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { comparisonDifferences } from "../../../web/core/domains/equipment/comparison";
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

test("鞋子按真实防御和免疫差异比较，品牌及获取来源不参与差异", () => {
  const d = parseComparisons(read("equipment-comparison"));
  const equipment = selectEquipmentProfile(
    parseMobileEquipmentData(read("equipment")),
    [],
  );
  const rows = equipmentComparisonItems(d, equipment.items, []).filter((r) =>
    ["(B)504", "(B)505"].includes(r.item.id),
  );
  assert.equal(rows.length, 2);
  assert(rows.every((r) => r.record.categoryId === "boots"));
  const differences = comparisonDifferences(
    rows.map(({ record }) => record),
    ["stat:defense", "stat:immunity", "source", "acquisition"],
  );
  assert.deepEqual(differences, ["stat:defense", "stat:immunity"]);
});
