import assert from "node:assert/strict";
import test from "node:test";
import {
  attributes,
  attributeValueText,
  damageText,
  levelText,
  purchaseText,
  rowAttributes,
  rowMetric,
  saleText,
} from "../../../web/mobile/src/features/equipment/presentation";
import {
  equipmentFixtureItem as equipment,
  equipmentFixture as fixture,
} from "../../fixtures/mobile-equipment";

test("presentation uses producer tooltip points and category applicability, never screenshot or name inference", () => {
  const base = equipment("(W)65");
  const boots = fixture().profiles.vanilla.items[1];
  assert(boots);
  const unknown = {
    ...base,
    sale: { status: "unknown" as const, price: null },
  };
  assert.equal(
    saleText({ ...base, sale: { status: "known", price: 0 } }),
    "0 g",
  );
  assert.equal(saleText(unknown), "尚未明确");
  assert.equal(
    saleText({ ...unknown, sale: { status: "not-sellable", price: null } }),
    "不可出售",
  );
  assert.equal(
    attributes(base).find((field) => field.key === "speed")?.value,
    4,
    "Raw speed 8 is not the UI tooltip point value",
  );
  assert.match(
    rowAttributes({
      ...base,
      displayStats: { ...base.displayStats, critChanceBonus: 5 },
    }),
    /暴击率加成（\+5）/,
  );
  assert.doesNotMatch(
    rowAttributes({
      ...base,
      displayStats: { ...base.displayStats, critChanceBonus: 5 },
    }),
    /5%/,
  );
  for (const value of [1, 2]) {
    const weighted = {
      ...base,
      displayStats: { ...base.displayStats, weight: value },
    };
    const weight = attributes(weighted).find((field) => field.key === "weight");
    assert(weight);
    assert.equal(weight.label, "重量");
    assert.equal(attributeValueText(weight), String(value));
    assert(rowAttributes(weighted).includes(`重量（${value}）`));
    assert(!rowAttributes(weighted).includes(`重量（+${value}）`));
  }
  assert.equal(levelText(boots), "不适用");
  assert.equal(damageText(boots), "不适用");
  assert.match(rowMetric(boots), /免疫 0/);
  assert.equal(
    purchaseText(base),
    "尚未收录",
    "Missing acquisition evidence does not prove no purchase",
  );
  const trade = fixture().profiles.modded.items[0];
  assert(trade);
  assert.equal(purchaseText(trade), "100 g");
  assert.equal(
    purchaseText({
      ...trade,
      acquisition: {
        coverage: "partial",
        entries: trade.acquisition.entries.filter(
          (entry) => entry.priceGold === null,
        ),
      },
    }),
    "依获取方式",
  );
});
