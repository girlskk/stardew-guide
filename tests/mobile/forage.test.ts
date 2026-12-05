import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  defaultsForageQuery,
  forageConditions,
  forageEntityId,
  getForage,
  normalizeForageQuery,
  queryForage,
  selectForagePrices,
} from "../../web/core/domains/forage/catalogue";
import { selectForageProfile } from "../../web/core/domains/forage/content";
import { parseMobileForageData } from "../../web/core/domains/forage/validation";
import type {
  Forage,
  ForageSource,
  MobileForageData,
} from "../../web/core/domains/forage/contracts";
import { normalizeProfessions } from "../../web/core/domains/professions/catalogue";

const none = normalizeProfessions({});
const tiller = normalizeProfessions({ farming: { level5: "1", level10: "4" } });
const botanist = normalizeProfessions({
  foraging: { level5: "13", level10: "16" },
});

test("forage season and location must match the same visible source rule", () => {
  const profile = selectForageProfile(fixture(), []);
  for (const [locationId, season, expected] of [
    ["Town", "spring", 1],
    ["Town", "winter", 0],
    ["Beach", "spring", 0],
    ["Beach", "winter", 1],
    ["Custom_A", "fall", 0],
  ] as const) {
    assert.equal(
      queryForage(
        profile,
        { ...defaultsForageQuery, locationId, season },
        none,
        [],
      ).total,
      expected,
    );
  }
});
const source = (
  id: string,
  locationId: string,
  seasons: ForageSource["seasons"],
  contentPacks: readonly string[] = ["V"],
): ForageSource => ({
  id,
  locationId,
  location: "同名地点",
  seasons,
  special: false,
  conditions: ["说明显示文本不参与季节筛选"],
  quality: "forage",
  contentPacks,
  sourceRefs: ["fixture:native-location-rule"],
});
const forage = (id: string, contentPack = "V"): Forage => ({
  id,
  name: "同名采集品",
  en: "Shared Display Name",
  contentPack,
  icon: null,
  base: 20,
  // Independent explicit values prove that TS selects, rather than recalculates.
  prices: {
    none: [20, 25, 30, 40],
    tiller: [22, 27, 33, 44],
    bear: [60, 75, 90, 120],
    tillerBear: [66, 82, 99, 132],
  },
  restoration: { energy: [25, 35, 45, 65], health: [11, 15, 20, 29] },
  buffs: [],
  description: "冬季只是显示说明，不是规则输入。",
  notes: [],
  sources: [source(`${id}:town-spring`, "Town", ["spring"])],
  uses: [],
  usesCoverage: "partial",
  sourceRefs: ["fixture:native-object"],
});
function fixture(): MobileForageData {
  const vanilla = {
    ...forage("20"),
    sources: [
      source("20:town-spring", "Town", ["spring"]),
      source("20:beach-winter", "Beach", ["winter"]),
    ],
  };
  const provenance = { sourceId: "fixture", gameVersion: "1.6.15" };
  const coverage = {
    kind: "partial" as const,
    notes: ["Partial by explicit input scope."],
  };
  return {
    profiles: {
      vanilla: {
        profile: "vanilla",
        provenance,
        contentPacks: [{ id: "V", label: "原版" }],
        items: [vanilla],
        coverage,
      },
      modded: {
        profile: "modded",
        provenance,
        contentPacks: [
          { id: "V", label: "原版" },
          { id: "SVE", label: "拓展 A" },
          { id: "RSV", label: "拓展 B" },
        ],
        items: [
          {
            ...vanilla,
            sources: [
              ...vanilla.sources,
              source("20:sve-fall", "Custom_A", ["fall"], ["SVE"]),
              source("20:rsv-summer", "Custom_B", ["summer"], ["RSV"]),
            ],
            uses: [
              {
                id: "20:recipe:sve",
                kind: "crafting",
                label: "依赖拓展 A 的配方",
                contentPacks: ["SVE"],
                sourceRefs: ["fixture:recipe"],
              },
            ],
          },
          {
            ...forage("mod.item", "SVE"),
            sources: [
              source("mod.item:summer", "Custom_A", ["summer"], ["SVE"]),
            ],
          },
          {
            ...forage("other.item", "RSV"),
            sources: [
              {
                ...source("other.item:special", "Custom_B", [], ["RSV"]),
                special: true,
              },
            ],
          },
        ],
        coverage,
      },
    },
  };
}

test("forage entry validation retains real payload native values and explicit source conditions", () => {
  const payload = JSON.parse(
    readFileSync(
      path.resolve(".build/mobile/inputs/current/data/forage.json"),
      "utf8",
    ),
  ) as unknown;
  const data = parseMobileForageData(payload);
  assert(data.profiles.vanilla.items.length > 0);
  assert(
    data.profiles.modded.items.length > data.profiles.vanilla.items.length,
  );
  const dewdrop = getForage(
    data.profiles.modded,
    "FlashShifter.StardewValleyExpandedCP_Dewdrop_Berry",
  );
  assert(dewdrop);
  assert.equal(dewdrop.base, 45);
  assert.deepEqual(dewdrop.prices.none, [45, 56, 67, 90]);
  assert.deepEqual(dewdrop.restoration, {
    energy: [225, 315, 405, 585],
    health: [101, 141, 182, 263],
  });
  assert(
    dewdrop.sources.some(
      (entry) => entry.locationId === "Custom_EnchantedGrove",
    ),
  );
  assert(
    dewdrop.buffs.some((entry) => entry.duration.milliseconds === 3600100),
  );
  assert.deepEqual(
    selectForagePrices(dewdrop, tiller),
    dewdrop.prices.none,
    "A foraged fruit uses the producer's explicit Tiller eligibility",
  );
  assert.equal(forageEntityId(dewdrop), `(O)${dewdrop.id}`);
  const blackberry = getForage(data.profiles.vanilla, "410");
  assert(blackberry);
  assert.deepEqual(
    selectForagePrices(blackberry, none, true),
    [60, 75, 90, 120],
  );
});

test("forage entry validation rejects unknown fields, bad identities and invalid dependencies", () => {
  const cases: readonly ((data: MobileForageData) => unknown)[] = [
    (data) => ({ ...data, obsolete: true }),
    (data) => ({
      ...data,
      profiles: {
        ...data.profiles,
        vanilla: { ...data.profiles.vanilla, profile: "modded" },
      },
    }),
    (data) => ({
      ...data,
      profiles: {
        ...data.profiles,
        vanilla: {
          ...data.profiles.vanilla,
          items: [{ ...data.profiles.vanilla.items[0]!, id: "(O)20" }],
        },
      },
    }),
    (data) => ({
      ...data,
      profiles: {
        ...data.profiles,
        vanilla: {
          ...data.profiles.vanilla,
          items: [
            { ...data.profiles.vanilla.items[0]!, contentPack: "UNKNOWN" },
          ],
        },
      },
    }),
    (data) => ({
      ...data,
      profiles: {
        ...data.profiles,
        vanilla: {
          ...data.profiles.vanilla,
          items: [
            {
              ...data.profiles.vanilla.items[0]!,
              sources: [
                source("unknown-pack", "Town", ["spring"], ["UNKNOWN"]),
              ],
            },
          ],
        },
      },
    }),
  ];
  for (const change of cases) {
    assert.throws(
      () => parseMobileForageData(change(fixture())),
      /采集品资料合同不合法/,
    );
  }
});

test("forage validation rejects duplicate entity/source/use IDs and invalid numerical values", () => {
  const base = fixture();
  const item = base.profiles.vanilla.items[0]!;
  const replace = (items: readonly Forage[]) => ({
    ...base,
    profiles: {
      ...base.profiles,
      vanilla: { ...base.profiles.vanilla, items },
    },
  });
  assert.throws(
    () => parseMobileForageData(replace([item, item])),
    /duplicate/,
  );
  assert.throws(
    () =>
      parseMobileForageData(
        replace([{ ...item, sources: [item.sources[0]!, item.sources[0]!] }]),
      ),
    /duplicate/,
  );
  const use = {
    id: "same-use",
    kind: "quest" as const,
    label: "同名用途",
    contentPacks: ["V"],
    sourceRefs: ["fixture:quest"],
  };
  assert.throws(
    () => parseMobileForageData(replace([{ ...item, uses: [use, use] }])),
    /duplicate/,
  );
  for (const value of [NaN, Infinity, -Infinity, 1.5, -1]) {
    assert.throws(
      () =>
        parseMobileForageData(
          replace([
            { ...item, prices: { ...item.prices, none: [value, 25, 30, 40] } },
          ]),
        ),
      /采集品资料合同不合法/,
    );
  }
  assert.throws(
    () =>
      parseMobileForageData(
        replace([
          {
            ...item,
            buffs: [
              {
                id: "bad-buff",
                attributes: { Speed: Infinity },
                duration: { kind: "timed", milliseconds: 1000 },
              },
            ],
          },
        ]),
      ),
    /采集品资料合同不合法/,
  );
  assert.throws(
    () =>
      parseMobileForageData(
        replace([
          {
            ...item,
            buffs: [
              {
                id: "bad-time",
                attributes: { Speed: 1 },
                duration: { kind: "timed", milliseconds: null },
              },
            ],
          },
        ]),
      ),
    /采集品资料合同不合法/,
  );
  assert.throws(
    () =>
      parseMobileForageData(
        replace([
          {
            ...item,
            restoration: {
              energy: [25, 35, Infinity, 65],
              health: [11, 15, 20, 29],
            },
          },
        ]),
      ),
    /采集品资料合同不合法/,
  );
  assert.doesNotThrow(
    () =>
      parseMobileForageData(
        replace([
          {
            ...item,
            restoration: {
              energy: [-25, -35, -45, -65],
              health: [-11, -15, -20, -29],
            },
          },
        ]),
      ),
    "Signed food effects remain valid",
  );
});

test("independent Mod selection preserves native source-season pairing and dependency ownership", () => {
  const data = parseMobileForageData(fixture());
  const before = JSON.stringify(data);
  const vanilla = selectForageProfile(data, []);
  const sve = selectForageProfile(data, ["SVE"]);
  assert.deepEqual(
    vanilla.items.map((item) => item.id),
    ["20"],
  );
  assert.deepEqual(
    sve.items.map((item) => item.id),
    ["20", "mod.item"],
  );
  assert.deepEqual(
    sve.items[0]!.sources.map((entry) => [entry.locationId, entry.seasons]),
    [
      ["Town", ["spring"]],
      ["Beach", ["winter"]],
      ["Custom_A", ["fall"]],
    ],
  );
  assert.deepEqual(
    queryForage(vanilla, { ...defaultsForageQuery, season: "fall" }, none, [])
      .others,
    [],
  );
  assert.deepEqual(
    queryForage(
      sve,
      { ...defaultsForageQuery, season: "fall" },
      none,
      [],
    ).others.map(({ item }) => item.id),
    ["20"],
  );
  assert.deepEqual(
    queryForage(
      sve,
      { ...defaultsForageQuery, season: "summer" },
      none,
      [],
    ).others.map(({ item }) => item.id),
    ["mod.item"],
  );
  const rsv = selectForageProfile(data, ["RSV"]);
  assert.equal(
    rsv.items[0]!.uses.length,
    0,
    "A disabled Mod's use does not remain in the base entity",
  );
  assert.deepEqual(
    queryForage(
      rsv,
      { ...defaultsForageQuery, season: "special" },
      none,
      [],
    ).others.map(({ item }) => item.id),
    ["other.item"],
  );
  assert.equal(
    JSON.stringify(data),
    before,
    "Selecting content and querying do not mutate the validated input",
  );
});

test("forage pins and same-name entities use native IDs without duplicate rows", () => {
  const data = parseMobileForageData(fixture());
  const sve = selectForageProfile(data, ["SVE"]);
  const pins = ["(O)20", "(O)20", "(O)mod.item"];
  const result = queryForage(sve, defaultsForageQuery, none, pins);
  assert.equal(result.total, 2);
  assert.equal(result.pinned.length, 2);
  assert.equal(result.others.length, 0);
  assert.deepEqual(
    new Set(result.pinned.map(({ item }) => item.id)),
    new Set(["20", "mod.item"]),
  );
  assert.equal(
    queryForage(selectForageProfile(data, []), defaultsForageQuery, none, pins)
      .pinned.length,
    1,
  );
  assert.equal(
    queryForage(
      selectForageProfile(data, ["SVE"]),
      defaultsForageQuery,
      none,
      pins,
    ).pinned.length,
    2,
    "The caller retains shared pins while content visibility changes",
  );
  assert.deepEqual(
    queryForage(
      sve,
      { ...defaultsForageQuery, search: "(O)mod.item" },
      none,
      [],
    ).others.map(({ item }) => item.id),
    ["mod.item"],
  );
  assert.deepEqual(
    queryForage(
      sve,
      { ...defaultsForageQuery, contentPack: "SVE" },
      none,
      [],
    ).others.map(({ item }) => item.id),
    ["mod.item"],
  );
});

test("explicit profession and event conditions select the producer's full four-quality matrix", () => {
  const item = forage("410");
  const before = JSON.stringify(item);
  assert.deepEqual(selectForagePrices(item, none), [20, 25, 30, 40]);
  assert.deepEqual(selectForagePrices(item, tiller), [22, 27, 33, 44]);
  assert.deepEqual(selectForagePrices(item, none, true), [60, 75, 90, 120]);
  assert.deepEqual(selectForagePrices(item, tiller, true), [66, 82, 99, 132]);
  assert.deepEqual(forageConditions(botanist), {
    tiller: false,
    botanist: true,
  });
  assert.deepEqual(
    selectForagePrices(item, botanist),
    item.prices.none,
    "Botanist changes collection quality, not the per-quality sale table",
  );
  assert.equal(JSON.stringify(item), before);
  assert.deepEqual(
    normalizeForageQuery({ search: 2, season: "春", sort: "default" }),
    defaultsForageQuery,
  );
});
