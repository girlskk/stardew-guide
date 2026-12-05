import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import type {
  Equipment,
  MobileEquipmentData,
  TrinketDetails,
} from "../../web/core/domains/equipment/contracts";
import {
  defaultsTrinketQuery,
  normalizeTrinketQuery,
  queryTrinkets,
} from "../../web/core/domains/equipment/trinkets";
import {
  defaultsEquipmentQuery,
  getEquipment,
  queryEquipment,
} from "../../web/core/domains/equipment/catalogue";
import { selectEquipmentProfile } from "../../web/core/domains/equipment/content";
import { parseMobileEquipmentData } from "../../web/core/domains/equipment/validation";
const anvil = "StardewValley.Object.OutputAnvil";
const outcomeId = (id: string, level: number) =>
  JSON.stringify(["trinket-reforge-outcome", anvil, id, "FixtureLevel", level]);
function details(id: string): TrinketDetails {
  const slot = id.startsWith("(TR)") ? "trinket" : "weapon-keychain";
  return {
    slot,
    usage: [
      {
        id: id + ":usage:fixture",
        text: "装备后生效。",
        sourceRefs: ["fixture:usage"],
      },
    ],
    levelEffects: null,
    reforge: {
      status: slot === "trinket" ? "eligible" : "ineligible",
      reasonText:
        slot === "weapon-keychain" ? "该武器钥饰不使用原生铁砧重铸。" : "",
      conditionText: "所有合法条件均可查询。",
      changesText: "等级",
      parameterColumns:
        slot === "trinket" ? [{ id: "level", label: "等级" }] : [],
      outcomes:
        slot === "trinket"
          ? [1, 2].map((level) => ({
              id: outcomeId(id, level),
              name: "同名结果",
              probability: 0.5,
              parameters: { level: String(level) },
              sourceRefs: ["fixture:rule"],
            }))
          : [],
      groups:
        slot === "trinket"
          ? [
              {
                id: JSON.stringify([
                  "trinket-reforge-group",
                  anvil,
                  id,
                  "Fixture",
                  0,
                ]),
                conditionText: "同一个条件分母",
                outcomeIds: [outcomeId(id, 1), outcomeId(id, 2)],
              },
            ]
          : [],
      sourceRefs: ["fixture:reforge"],
    },
  };
}
function item(
  id: string,
  contentPack = "V",
  kind: Equipment["kind"] = "trinket",
): Equipment {
  return {
    id,
    name: "同名饰品",
    en: null,
    contentPack,
    kind,
    trinket: kind === "trinket" ? details(id) : null,
    requires: contentPack === "V" ? [] : [contentPack],
    modifiedBy: [],
    icon: null,
    description: "说明不参与身份和资格判断。",
    level: null,
    stats: {
      minDamage: null,
      maxDamage: null,
      speed: null,
      critChance: null,
      critMultiplier: null,
      knockback: null,
      defense: null,
      immunity: null,
      armorValue: null,
    },
    displayStats: {
      speed: null,
      weight: null,
      critChanceBonus: null,
      critPowerBonus: null,
    },
    effects: [],
    acquisition: { coverage: "unknown", entries: [] },
    sale: { status: "known", price: 1000 },
    notes: [],
    sourceRefs: ["fixture:native-item"],
  };
}
function fixture(): MobileEquipmentData {
  const provenance = { sourceId: "fixture", gameVersion: "1.6.15" };
  const coverage = {
    kind: "partial" as const,
    notes: [],
    sourceRefs: ["fixture:methods"],
  };
  const vanilla = [
    item("(TR)FrogEgg"),
    item("(O)516", "V", "ring"),
    item("(W)65", "V", "sword"),
  ];
  return {
    profiles: {
      vanilla: {
        profile: "vanilla",
        provenance,
        coverage,
        contentPacks: [{ id: "V", label: "原版" }],
        items: vanilla,
      },
      modded: {
        profile: "modded",
        provenance,
        coverage,
        contentPacks: [
          { id: "V", label: "原版" },
          { id: "SNS", label: "拓展A" },
        ],
        items: [...vanilla, item("(O)Mod.Key", "SNS")],
      },
    },
  };
}
function withDetails(value: unknown): unknown {
  const data = fixture();
  return {
    ...data,
    profiles: {
      ...data.profiles,
      vanilla: {
        ...data.profiles.vanilla,
        items: [{ ...item("(TR)FrogEgg"), trinket: value }],
      },
    },
  };
}

test(
  "independent trinket query shares equipment identity, pins and " +
    "source projection without mutating equipment filters",
  () => {
    const data = parseMobileEquipmentData(fixture());
    const before = JSON.stringify(data);
    const equipmentQuery = {
      ...defaultsEquipmentQuery,
      kind: "ring" as const,
      search: "516",
    };
    const modded = selectEquipmentProfile(data, ["SNS"]);
    const pins = ["(TR)FrogEgg", "(O)Mod.Key", "(O)516"];
    const selected = queryTrinkets(modded, defaultsTrinketQuery, pins);
    assert.deepEqual(
      new Set(selected.pinned.map((item) => item.id)),
      new Set(["(TR)FrogEgg", "(O)Mod.Key"]),
    );
    assert.equal(selected.total, 2);
    assert.equal(selected.others.length, 0);
    assert.equal(
      queryTrinkets(
        selectEquipmentProfile(data, []),
        defaultsTrinketQuery,
        pins,
      ).pinned.length,
      1,
    );
    assert.deepEqual(
      queryEquipment(modded, equipmentQuery, pins).pinned.map(
        (item) => item.id,
      ),
      ["(O)516"],
    );
    assert.equal(
      queryTrinkets(
        modded,
        { ...defaultsTrinketQuery, contentPack: "SNS" },
        pins,
      ).pinned[0]?.id,
      "(O)Mod.Key",
    );
    assert.equal(
      queryTrinkets(
        modded,
        { ...defaultsTrinketQuery, search: "(TR)FrogEgg" },
        [],
      ).others[0]?.trinket?.reforge.outcomes.length,
      2,
    );
    assert.deepEqual(
      normalizeTrinketQuery({ search: 0, sort: "level-asc", contentPack: "" }),
      defaultsTrinketQuery,
    );
    assert.equal(JSON.stringify(data), before);
  },
);

test(
  "equipment data requires category-correct trinket structure and preserves " +
    "unknown English without manufacturing a name",
  () => {
    const data = fixture();
    const base = item("(TR)FrogEgg");
    const { trinket: missing, ...rest } = base;
    void missing;
    assert.throws(
      () =>
        parseMobileEquipmentData({
          ...data,
          profiles: {
            ...data.profiles,
            vanilla: { ...data.profiles.vanilla, items: [rest] },
          },
        }),
      /装备资料合同不合法/,
    );
    assert.throws(
      () => parseMobileEquipmentData(withDetails(null)),
      /装备资料合同不合法/,
    );
    const badSlot = { ...details(base.id), slot: "weapon-keychain" };
    assert.throws(
      () => parseMobileEquipmentData(withDetails(badSlot)),
      /slotIdentity/,
    );
    const parsed = parseMobileEquipmentData(data);
    assert.equal(getEquipment(parsed.profiles.vanilla, base.id)?.en, null);
  },
);

test(
  "reforge validation rejects impossible probabilities, column " +
    "mismatches and forged or duplicate native branches",
  () => {
    const detail = details("(TR)FrogEgg");
    const reforge = detail.reforge;
    const first = reforge.outcomes[0];
    assert(first);
    const invalid = [
      { ...reforge, status: "allowed" },
      { ...reforge, status: "ineligible" },
      { ...reforge, outcomes: [{ ...first, probability: NaN }] },
      { ...reforge, outcomes: [{ ...first, probability: 1.1 }] },
      { ...reforge, outcomes: [{ ...first, parameters: { wrong: "1" } }] },
      { ...reforge, outcomes: [{ ...first, id: outcomeId("(TR)Other", 1) }] },
      { ...reforge, outcomes: [first, first] },
      {
        ...reforge,
        parameterColumns: [
          ...reforge.parameterColumns,
          ...reforge.parameterColumns,
        ],
      },
    ];
    for (const value of invalid) {
      assert.throws(
        () =>
          parseMobileEquipmentData(withDetails({ ...detail, reforge: value })),
        /装备资料合同不合法/,
      );
    }
  },
);

test("native outcome identity supports one-component named branches and indexed Frog variants", () => {
  const detail = details("(TR)FrogEgg");
  const first = detail.reforge.outcomes[0];
  assert(first);
  for (const branch of [["Perfect"], ["Normal"], ["Variant", 0]]) {
    const id = JSON.stringify([
      "trinket-reforge-outcome",
      anvil,
      "(TR)FrogEgg",
      ...branch,
    ]);
    const candidate = {
      ...detail,
      reforge: {
        ...detail.reforge,
        outcomes: [{ ...first, id, probability: 1 }],
        groups: [],
      },
    };
    assert.equal(
      parseMobileEquipmentData(withDetails(candidate)).profiles.vanilla.items[0]
        ?.trinket?.reforge.outcomes[0]?.id,
      id,
    );
  }
});

test("group references partition every recorded outcome and validate probabilities within each condition only", () => {
  const detail = details("(TR)FrogEgg");
  const group = detail.reforge.groups[0];
  assert(group);
  const missing = {
    ...detail,
    reforge: {
      ...detail.reforge,
      groups: [{ ...group, outcomeIds: ["unknown"] }],
    },
  };
  assert.throws(
    () => parseMobileEquipmentData(withDetails(missing)),
    /outcomeReference/,
  );
  const doubled = {
    ...detail,
    reforge: {
      ...detail.reforge,
      groups: [
        group,
        {
          ...group,
          id: JSON.stringify([
            "trinket-reforge-group",
            anvil,
            "(TR)FrogEgg",
            "Fixture",
            1,
          ]),
        },
      ],
    },
  };
  assert.throws(
    () => parseMobileEquipmentData(withDetails(doubled)),
    /ungroupedOutcome/,
  );
  const wrongTotal = {
    ...detail,
    reforge: {
      ...detail.reforge,
      outcomes: detail.reforge.outcomes.map((row) => ({
        ...row,
        probability: 0.25,
      })),
    },
  };
  assert.throws(
    () => parseMobileEquipmentData(withDetails(wrongTotal)),
    /probabilityTotal/,
  );
  const unknown = {
    ...detail,
    reforge: {
      ...detail.reforge,
      outcomes: detail.reforge.outcomes.map((row) => ({
        ...row,
        probability: null,
      })),
    },
  };
  assert.equal(
    parseMobileEquipmentData(withDetails(unknown)).profiles.vanilla.items[0]
      ?.trinket?.reforge.outcomes.length,
    2,
  );
});

test("parrot level effects preserve explicit producer expectations, all four levels and truthful unknown gold", () => {
  const base = fixture();
  const parrotId = "(TR)ParrotEgg";
  const normal = details(parrotId);
  const rows = [1, 2, 3, 4].map((level, index) => ({
    id: JSON.stringify([
      "trinket-level-effect",
      parrotId,
      "TrinketEffect.OnDamageMonster",
      level,
    ]),
    level,
    coinContinuationProbability: [0.1, 0.2, 0.3, 0.4][index] ?? 0,
    expectedCoins: [1 / 9, 0.25, 3 / 7, 2 / 3][index] ?? 0,
    expectedGold: null,
  }));
  const full: TrinketDetails = {
    ...normal,
    levelEffects: {
      kind: "parrot",
      coinValueGold: null,
      conditionText: "通常拾取路径未核实单币金额",
      noteText: "保留未知",
      rows,
      sourceRefs: ["fixture:gold-while"],
    },
  };
  const replace = (trinket: unknown) => ({
    ...base,
    profiles: {
      ...base.profiles,
      vanilla: {
        ...base.profiles.vanilla,
        items: [{ ...item(parrotId), trinket }],
      },
    },
  });
  const parsed = parseMobileEquipmentData(replace(full));
  const effects = parsed.profiles.vanilla.items[0]?.trinket?.levelEffects;
  assert(effects);
  assert.equal(effects.coinValueGold, null);
  assert(effects.rows.every((row) => row.expectedGold === null));
  assert.equal(effects.rows.length, 4);
  assert.throws(
    () => parseMobileEquipmentData(replace({ ...full, levelEffects: null })),
    /levelEffects.missing/,
  );
  for (const levelEffects of [
    { ...full.levelEffects, rows: rows.slice(0, 3) },
    { ...full.levelEffects, rows: [...rows.slice(0, 3), rows[0]] },
    {
      ...full.levelEffects,
      rows: rows.map((row) => ({ ...row, coinContinuationProbability: 2 })),
    },
    {
      ...full.levelEffects,
      rows: rows.map((row) => ({ ...row, expectedCoins: NaN })),
    },
  ]) {
    assert.throws(
      () => parseMobileEquipmentData(replace({ ...full, levelEffects })),
      /装备资料合同不合法/,
    );
  }
});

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
