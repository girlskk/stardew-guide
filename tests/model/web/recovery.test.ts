import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  parseRecovery,
  queryRecovery,
  type RecoveryQuery,
} from "../../../web/core/domains/meals/recovery";
import { normalizeProfessions } from "../../../web/core/domains/professions/catalogue";
import { defaultProductionEvents } from "../../../web/core/domains/processing/events";

const data = parseRecovery(
  JSON.parse(
    readFileSync(
      ".build/mobile/inputs/current/data/recovery-planning.json",
      "utf8",
    ),
  ),
);
const defaults: RecoveryQuery = {
  selectedMods: [],
  professions: normalizeProfessions(null),
  artisanEvents: defaultProductionEvents,
  rivera: false,
  bearKnowledge: false,
  artifactBook: false,
  preserveBuffs: false,
  search: "",
  basis: "purchase",
  target: "health",
  sort: "health",
};
function select(
  itemId: string,
  quality = 0,
  query: Partial<RecoveryQuery> = {},
) {
  return queryRecovery(data, { ...defaults, ...query }).find(
    (row) => row.itemId === itemId && row.quality === quality,
  );
}
test("恢复补给用匹配品质的金币报价和当前职业售价分别计算每100g恢复", () => {
  const salad = select("(O)196");
  assert.ok(salad);
  assert.deepEqual(
    [salad.health, salad.energy, salad.salePrice, salad.unitPurchase],
    [50, 113, 110, 220],
  );
  assert.equal(salad.efficiency, (50 * 100) / 220);
  assert.equal(
    select("(O)196", 0, { basis: "sale", target: "energy" })?.efficiency,
    (113 * 100) / 110,
  );
  assert.equal(select("(O)196", 2)?.unitPurchase, null);
  const cheese = select("(O)424");
  assert.ok(cheese);
  assert.deepEqual(
    [cheese.health, cheese.energy, cheese.salePrice, cheese.unitPurchase],
    [56, 125, 230, null],
  );
  assert.ok(
    cheese.offers.some(
      (o) =>
        o.tradeItemId === "(O)60" &&
        o.tradeCount === 1 &&
        o.condition.includes("星期五"),
    ),
  );
  assert.equal(select("(O)424", 0, { sort: "efficiency" }), undefined);
  const professions = normalizeProfessions({
    farming: { level5: "1", level10: "4" },
  });
  assert.equal(select("(O)424", 0, { professions })?.salePrice, 322);
  assert.equal(
    select("(O)424", 2, {
      selectedMods: ["SVE"],
      artisanEvents: { ...defaults.artisanEvents, marnieCheese: true },
    })?.health,
    202,
  );
});
test("单份恢复保留回满、不占普通槽的物品，品质追踪到实际获取来源", () => {
  assert.ok(select("(O)773")?.fullHealth);
  assert.equal(select("(O)773", 0, { sort: "efficiency" }), undefined);
  const stardrop = select("(O)434", 0, { sort: "energy" });
  assert.ok(stardrop?.fullEnergy && stardrop.energy === null);
  assert.ok(stardrop.impacts.some((text) => text.includes("+34")));
  assert.equal(
    select("(O)434", 0, {
      sort: "efficiency",
      basis: "sale",
      target: "energy",
    }),
    undefined,
  );
  assert.ok(select("(O)829", 0, { preserveBuffs: true }));
  assert.equal(select("(O)226", 0, { preserveBuffs: true }), undefined);
  assert.ok(select("(O)889"));
  assert.equal(select("(O)889", 4), undefined);
  assert.ok(select("(O)613", 4));
  assert.equal(select("(O)296", 4, { bearKnowledge: true })?.salePrice, 30);
  assert.equal(select("(O)188", 0, { selectedMods: ["ES"] })?.unitPurchase, 0);
});
test("确定的购入份数按单价比较，非金币、兑换、未知数量保留为来源", () => {
  const p = data.profiles.vanilla;
  const salad = p.rows.find((r) => r.itemId === "(O)196" && r.quality === 0);
  assert.ok(salad);
  const original = salad.offers
    .map((i) => p.offers[i])
    .find((o) => o?.shop === "星之果实酒吧");
  assert.ok(original);
  const offers = [
    { ...original, id: "fixture-pack", amount: 300, minCount: 3, maxCount: 3 },
    { ...original, id: "fixture-range", amount: 1, minCount: 1, maxCount: 3 },
    {
      ...original,
      id: "fixture-exchange",
      amount: 0,
      tradeItemId: "(O)60",
      tradeItemName: "绿宝石",
      tradeCount: 1,
    },
    {
      ...original,
      id: "fixture-currency",
      amount: 2,
      currency: 1,
      currencyLabel: "星星币",
    },
  ];
  const fixture = {
    ...data,
    profiles: {
      ...data.profiles,
      vanilla: { ...p, offers, rows: [{ ...salad, offers: [0, 1, 2, 3] }] },
    },
  };
  const row = queryRecovery(parseRecovery(fixture), {
    ...defaults,
    sort: "efficiency",
  })[0];
  assert.ok(row);
  assert.equal(row.offers.length, 4);
  assert.equal(row.unitPurchase, 100);
  assert.equal(row.efficiency, 50);
});
