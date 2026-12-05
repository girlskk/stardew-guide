import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  defaultsEquipmentQuery,
  equipmentEntityId,
  getEquipment,
  normalizeEquipmentQuery,
  queryEquipment,
} from "../../web/core/domains/equipment/catalogue";
import type {
  Equipment,
  MobileEquipmentData,
} from "../../web/core/domains/equipment/contracts";
import { selectEquipmentProfile } from "../../web/core/domains/equipment/content";
import { parseMobileEquipmentData } from "../../web/core/domains/equipment/validation";
import { weaponRating } from "../../web/core/domains/equipment/rating";
import {
  attributes,
  attributeValueText,
  damageText,
  levelText,
  purchaseText,
  rowAttributes,
  rowMetric,
  saleText,
} from "../../web/mobile/src/features/equipment/presentation";
const equipment = (
  id: string,
  kind: Equipment["kind"] = "sword",
  contentPack = "V",
): Equipment => ({
  id,
  name: "同名装备",
  en: "Shared display name",
  kind,
  trinket:
    kind === "trinket"
      ? {
          slot: "trinket",
          usage: [
            {
              id: id + ":usage:fixture",
              text: "装备后生效。",
              sourceRefs: ["fixture:usage"],
            },
          ],
          levelEffects: null,
          reforge: {
            status: "ineligible",
            reasonText: "原生规则不允许",
            conditionText: "",
            changesText: "",
            parameterColumns: [],
            outcomes: [],
            groups: [],
            sourceRefs: ["fixture:trinket"],
          },
        }
      : null,
  contentPack,
  requires: [],
  modifiedBy: [],
  icon: null,
  description: "说明中的剑和商店文字不作为规则输入。",
  level: 4,
  stats: {
    minDamage: 20,
    maxDamage: 20,
    speed: 8,
    critChance: 0.02,
    critMultiplier: 3,
    knockback: 1.5,
    defense: 0,
    immunity: null,
    armorValue: null,
  },
  displayStats: { speed: 4, weight: 2, critChanceBonus: 0, critPowerBonus: 0 },
  effects: [],
  acquisition: { coverage: "unknown", entries: [] },
  sale: { status: "known", price: 200 },
  notes: [],
  sourceRefs: ["fixture:native-record"],
});
function fixture(): MobileEquipmentData {
  const base = equipment("(W)65");
  const boots: Equipment = {
    ...equipment("(B)65", "boots"),
    level: null,
    stats: {
      minDamage: null,
      maxDamage: null,
      speed: null,
      critChance: null,
      critMultiplier: null,
      knockback: null,
      defense: 1,
      immunity: 0,
      armorValue: null,
    },
    displayStats: {
      speed: null,
      weight: null,
      critChanceBonus: null,
      critPowerBonus: null,
    },
    sale: { status: "known", price: 50 },
  };
  const ring: Equipment = {
    ...boots,
    id: "(O)65",
    kind: "ring",
    sale: { status: "unknown", price: null },
  };
  const provenance = { sourceId: "fixture", gameVersion: "1.6.15" };
  const coverage = {
    kind: "partial" as const,
    notes: ["明确限定当前资料覆盖。"],
    sourceRefs: ["fixture:native-methods"],
  };
  return {
    profiles: {
      vanilla: {
        profile: "vanilla",
        provenance,
        contentPacks: [{ id: "V", label: "原版" }],
        items: [base, boots, ring],
        coverage,
      },
      modded: {
        profile: "modded",
        provenance,
        contentPacks: [
          { id: "V", label: "原版" },
          { id: "SVE", label: "拓展A" },
          { id: "RSV", label: "拓展B" },
        ],
        items: [
          {
            ...base,
            name: "拓展修改名称",
            modifiedBy: ["SVE"],
            stats: { ...base.stats, minDamage: 90, maxDamage: 100 },
            displayStats: { ...base.displayStats, speed: 8 },
            effects: [
              {
                id: "native-rule",
                text: "独立效果",
                conditionText: "",
                stat: "native",
                value: 1,
                unit: null,
                requires: ["SVE"],
                sourceRefs: ["fixture:effect"],
              },
            ],
            acquisition: {
              coverage: "partial",
              entries: [
                {
                  id: "sve-shop",
                  label: "资料中的商店",
                  costText: "100 金",
                  quantityText: "",
                  conditionText: "拓展A条件",
                  priceGold: 100,
                  requires: ["SVE"],
                  sourceRefs: ["fixture:shop"],
                },
                {
                  id: "rsv-shop",
                  label: "另一渠道",
                  costText: "20 代币",
                  quantityText: "1件",
                  conditionText: "拓展B条件",
                  priceGold: null,
                  requires: ["RSV"],
                  sourceRefs: ["fixture:trade"],
                },
              ],
            },
          },
          boots,
          ring,
          { ...equipment("(W)Mod.Sword", "sword", "SVE"), requires: ["SVE"] },
          {
            ...equipment("(B)Mod.Boots", "boots", "RSV"),
            requires: ["SVE", "RSV"],
          },
        ],
        coverage,
      },
    },
  };
}
function replaceItem(item: Equipment): MobileEquipmentData {
  const data = fixture();
  return {
    ...data,
    profiles: {
      ...data.profiles,
      vanilla: { ...data.profiles.vanilla, items: [item] },
    },
  };
}

test("equipment parser keeps fully qualified native identities and genuinely separate kinds", () => {
  const data = parseMobileEquipmentData(fixture());
  assert.deepEqual(data.profiles.vanilla.items.map(equipmentEntityId), [
    "(W)65",
    "(B)65",
    "(O)65",
  ]);
  assert.equal(getEquipment(data.profiles.vanilla, "65"), undefined);
  const unnamed = parseMobileEquipmentData(
    replaceItem({ ...equipment("(TR)MagicHairDye", "trinket"), en: null }),
  );
  assert.equal(unnamed.profiles.vanilla.items[0]?.en, null);
  assert.equal(
    queryEquipment(
      unnamed.profiles.vanilla,
      { ...defaultsEquipmentQuery, kind: "all", search: "MagicHairDye" },
      [],
    ).total,
    1,
  );
  assert.equal(
    queryEquipment(
      unnamed.profiles.vanilla,
      { ...defaultsEquipmentQuery, kind: "all", search: "Shared display name" },
      [],
    ).total,
    0,
  );
  assert.equal(getEquipment(data.profiles.vanilla, "(B)65")?.kind, "boots");
  assert.deepEqual(
    normalizeEquipmentQuery({
      kind: "剑",
      search: 5,
      contentPack: "",
      sort: "wrong",
    }),
    defaultsEquipmentQuery,
  );
});

test("individual Mod selections restore base fields without losing independent acquisition scopes", () => {
  const data = parseMobileEquipmentData(fixture());
  const before = JSON.stringify(data);
  const rsv = selectEquipmentProfile(data, ["RSV"]);
  const base = getEquipment(rsv, "(W)65");
  assert(base);
  assert.equal(base.name, "同名装备");
  assert.equal(base.stats.minDamage, 20);
  assert.equal(base.displayStats.speed, 4);
  assert.equal(base.effects.length, 0);
  assert.deepEqual(
    base.acquisition.entries.map((entry) => entry.id),
    ["rsv-shop"],
  );
  assert.equal(getEquipment(rsv, "(W)Mod.Sword"), undefined);
  assert.equal(getEquipment(rsv, "(B)Mod.Boots"), undefined);
  const sve = selectEquipmentProfile(data, ["SVE"]);
  const modified = getEquipment(sve, "(W)65");
  assert(modified);
  assert.equal(modified.stats.minDamage, 90);
  assert.equal(modified.displayStats.speed, 8);
  assert.equal(modified.effects.length, 1);
  assert.deepEqual(
    modified.acquisition.entries.map((entry) => entry.id),
    ["sve-shop"],
  );
  assert(
    getEquipment(selectEquipmentProfile(data, ["SVE", "RSV"]), "(B)Mod.Boots"),
  );
  assert.deepEqual(
    selectEquipmentProfile(data, ["unknown"]).items,
    data.profiles.vanilla.items,
  );
  assert.equal(
    JSON.stringify(data),
    before,
    "Projection does not mutate validated snapshots",
  );
});

test("pins share native IDs across content visibility and respect active filters without duplicate rows", () => {
  const data = parseMobileEquipmentData(fixture());
  const pins = ["(W)65", "(B)65", "(W)Mod.Sword", "(W)65"];
  const all = { ...defaultsEquipmentQuery, kind: "all" as const };
  const vanilla = queryEquipment(selectEquipmentProfile(data, []), all, pins);
  assert.equal(vanilla.pinned.length, 2);
  assert.equal(vanilla.total, 3);
  assert.equal(vanilla.others[0]?.id, "(O)65");
  const sve = queryEquipment(selectEquipmentProfile(data, ["SVE"]), all, pins);
  assert.equal(sve.pinned.length, 3);
  const boots = queryEquipment(
    selectEquipmentProfile(data, ["SVE"]),
    { ...all, kind: "boots" },
    pins,
  );
  assert.deepEqual(boots.pinned.map(equipmentEntityId), ["(B)65"]);
  assert.equal(boots.total, 1);
  const searched = queryEquipment(
    data.profiles.vanilla,
    { ...all, search: "(O)65" },
    pins,
  );
  assert.equal(searched.total, 1);
  assert.equal(searched.pinned.length, 0);
  const sourced = queryEquipment(
    selectEquipmentProfile(data, ["SVE"]),
    { ...all, contentPack: "SVE" },
    pins,
  );
  assert.deepEqual(sourced.pinned.map(equipmentEntityId), ["(W)Mod.Sword"]);
});

test("sorts leave unknown values last and preserve deterministic identity ties", () => {
  const data = fixture();
  const low = {
    ...equipment("(W)B"),
    level: 1,
    sale: { status: "known" as const, price: 0 },
  };
  const high = {
    ...equipment("(W)A"),
    level: 7,
    stats: { ...equipment("(W)A").stats, maxDamage: 80 },
  };
  const unknown = {
    ...equipment("(W)C"),
    level: null,
    stats: { ...equipment("(W)C").stats, minDamage: null, maxDamage: null },
    sale: { status: "unknown" as const, price: null },
  };
  const profile = { ...data.profiles.vanilla, items: [unknown, high, low] };
  assert.deepEqual(
    queryEquipment(profile, defaultsEquipmentQuery, []).others.map(
      equipmentEntityId,
    ),
    ["(W)B", "(W)A", "(W)C"],
  );
  assert.deepEqual(
    queryEquipment(
      profile,
      { ...defaultsEquipmentQuery, sort: "damage-desc" },
      [],
    ).others.map(equipmentEntityId),
    ["(W)A", "(W)B", "(W)C"],
  );
  assert.deepEqual(
    queryEquipment(
      profile,
      { ...defaultsEquipmentQuery, sort: "name" },
      [],
    ).others.map(equipmentEntityId),
    ["(W)A", "(W)B", "(W)C"],
  );
  assert.equal(saleText(low), "0 g");
  assert.equal(saleText(unknown), "尚未明确");
  assert.equal(
    saleText({ ...unknown, sale: { status: "not-sellable", price: null } }),
    "不可出售",
  );
});

test("presentation uses producer tooltip points and category applicability, never screenshot or name inference", () => {
  const base = equipment("(W)65");
  const boots = fixture().profiles.vanilla.items[1];
  assert(boots);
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

test(
  "equipment validation rejects malformed identity, nested " +
    "dependencies, unsupported kind and invalid values",
  () => {
    const base = equipment("(W)65");
    const invalid: readonly Equipment[] = [
      { ...base, id: "65" },
      { ...base, id: "(INVALID)65" },
      { ...base, stats: { ...base.stats, minDamage: null } },
      { ...base, icon: "equipment/vanilla/../unsafe.png" },
      { ...base, kind: "spear" as Equipment["kind"] },
      { ...base, modifiedBy: ["UNKNOWN"] },
      { ...base, stats: { ...base.stats, minDamage: 30, maxDamage: 20 } },
      { ...base, stats: { ...base.stats, critChance: 1.1 } },
      { ...base, displayStats: { ...base.displayStats, speed: Infinity } },
      { ...base, sale: { status: "known", price: null } },
      { ...base, sale: { status: "not-sellable", price: 0 } },
      { ...base, level: -1 },
    ];
    for (const item of invalid) {
      assert.throws(
        () => parseMobileEquipmentData(replaceItem(item)),
        /装备资料合同不合法/,
      );
    }
    const data = fixture();
    assert.throws(
      () => parseMobileEquipmentData({ ...data, obsolete: true }),
      /装备资料合同不合法/,
    );
    assert.throws(
      () =>
        parseMobileEquipmentData({
          ...data,
          profiles: {
            ...data.profiles,
            vanilla: { ...data.profiles.vanilla, items: [base, base] },
          },
        }),
      /duplicate/,
    );
    const modified = data.profiles.modded.items[0];
    assert(modified);
    assert.throws(
      () => parseMobileEquipmentData(replaceItem(modified)),
      /装备资料合同不合法/,
    );
    const { displayStats: omitted, ...missing } = base;
    void omitted;
    assert.throws(
      () => parseMobileEquipmentData(replaceItem(missing as Equipment)),
      /装备资料合同不合法/,
    );
  },
);

test("weapon reference rating is bounded, monotonic and independent of price, names and pool", () => {
  const base = equipment("(W)65");
  assert.equal(weaponRating(base)?.score, 21);
  const renamed = {
    ...base,
    name: "改名",
    sale: { status: "known", price: 99999 },
  };
  assert.equal(weaponRating(renamed)?.score, 21);
  for (const patch of [
    { minDamage: 30, maxDamage: 40 },
    { critChance: 0.2 },
    { critMultiplier: 7 },
    { speed: 16 },
    { defense: 10 },
  ]) {
    assert(
      weaponRating({ ...base, stats: { ...base.stats, ...patch } })!.score > 21,
    );
  }
  assert.equal(
    weaponRating({
      ...base,
      stats: {
        ...base.stats,
        minDamage: 0,
        maxDamage: 0,
        critChance: 0,
        speed: -8,
      },
    })?.score,
    1,
  );
  assert.equal(
    weaponRating({
      ...base,
      stats: {
        ...base.stats,
        minDamage: 1000,
        maxDamage: 1000,
        critChance: 1,
        critMultiplier: 10,
        speed: 100,
        defense: 100,
      },
    })?.score,
    100,
  );
  assert.equal(
    weaponRating({
      ...base,
      kind: "dagger",
      stats: {
        ...base.stats,
        minDamage: 50,
        maxDamage: 70,
        speed: 3,
        critChance: 0.06,
        defense: 3,
      },
    })?.score,
    53,
  );
  // Equal damage distributions have the same damage score even when only one is critical.
  const flatDamage = {
    ...base.stats,
    minDamage: 60,
    maxDamage: 60,
    critChance: 0,
  };
  assert.equal(
    weaponRating({ ...base, stats: flatDamage })?.score,
    weaponRating({
      ...base,
      stats: { ...flatDamage, minDamage: 20, maxDamage: 20, critChance: 1 },
    })?.score,
  );
  for (const kind of ["slingshot", "boots", "ring", "other"] as const) {
    assert.equal(weaponRating({ ...base, kind }), null);
  }
  for (const patch of [
    { minDamage: null },
    { minDamage: 1.5 },
    { maxDamage: Infinity },
    { speed: NaN },
    { critChance: -0.1 },
    { critChance: 1.1 },
    { critMultiplier: null },
    { defense: null },
    { minDamage: 30, maxDamage: 20 },
  ]) {
    assert.equal(
      weaponRating({ ...base, stats: { ...base.stats, ...patch } }),
      null,
    );
  }
});

test("actual equipment payload preserves native mixed IDs and source-native weapon/base sale values", () => {
  const data = parseMobileEquipmentData(
    JSON.parse(
      readFileSync(
        path.resolve(".build/mobile/inputs/current/data/equipment.json"),
        "utf8",
      ),
    ) as unknown,
  );
  assert(data.profiles.vanilla.items.length > 0);
  assert(
    data.profiles.modded.items.length > data.profiles.vanilla.items.length,
  );
  const blade = getEquipment(data.profiles.vanilla, "(W)62");
  assert(blade);
  assert.equal(blade.stats.minDamage, 80);
  assert.equal(blade.stats.maxDamage, 100);
  assert.equal(blade.stats.speed, 8);
  assert.equal(blade.displayStats.speed, 4);
  assert.equal(blade.level, 17);
  assert.equal(blade.sale.price, 850);
  const meowmere = getEquipment(data.profiles.vanilla, "(W)65");
  assert(meowmere);
  assert.equal(meowmere.level, 4);
  assert.equal(meowmere.sale.price, 200);
  assert(getEquipment(data.profiles.vanilla, "(B)504"));
  assert(getEquipment(data.profiles.vanilla, "(O)516"));
  assert.equal(
    getEquipment(data.profiles.vanilla, "(TR)MagicHairDye")?.en,
    "Magic Hair Gel",
  );
  assert.equal(
    new Set(data.profiles.modded.items.map(equipmentEntityId)).size,
    data.profiles.modded.items.length,
  );
});
