import assert from "node:assert/strict";
import test from "node:test";
import {
  defaultsEquipmentQuery,
  equipmentEntityId,
  getEquipment,
  normalizeEquipmentQuery,
  queryEquipment,
} from "../../../web/core/domains/equipment/catalogue";
import type {
  Equipment,
  MobileEquipmentData,
} from "../../../web/core/domains/equipment/contracts";
import { selectEquipmentProfile } from "../../../web/core/domains/equipment/content";
import { parseMobileEquipmentData } from "../../../web/core/domains/equipment/validation";
import { weaponRating } from "../../../web/core/domains/equipment/rating";
import {
  equipmentFixtureItem as equipment,
  equipmentFixture as fixture,
} from "../../fixtures/mobile-equipment";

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
  // 伤害分布相同则伤害得分一致，即使只有其中一个为暴击。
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
