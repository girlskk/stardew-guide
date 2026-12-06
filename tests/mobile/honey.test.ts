import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  defaultsHoneyQuery,
  getHoneyDetail,
  honeyEntityId,
  honeyEntries,
  isHoneyIdentity,
  normalizeHoneyQuery,
} from "../../web/core/domains/artisan/honey";
import type {
  ArtisanBranch,
  ArtisanCase,
  ArtisanConditions,
  ArtisanItem,
  ArtisanVariant,
  MobileArtisanProfile,
} from "../../web/core/domains/artisan/contracts";
import { normalizeArtisanEvents } from "../../web/core/domains/artisan/conditions";
import { selectArtisanProfile } from "../../web/core/domains/artisan/content";
import { unpackArtisanDetail } from "../../web/core/domains/artisan/detail-data";
import {
  createArtisanListData,
  honeyListEntries,
  queryHoneyList,
  selectArtisanListProfile,
} from "../../web/core/domains/artisan/list-data";
import { parseMobileArtisanData } from "../../web/core/domains/artisan/validation";
import { normalizeProfessions } from "../../web/core/domains/professions/catalogue";

function conditions(
  changes: Partial<ArtisanConditions> = {},
): ArtisanConditions {
  return {
    professions: normalizeProfessions({}),
    rivera: false,
    selectedMods: [],
    artisanEvents: normalizeArtisanEvents({}),
    ...changes,
  };
}

function item(id: string, changes: Partial<ArtisanItem> = {}): ArtisanItem {
  return {
    id,
    honey: true,
    name: "蜂蜜",
    en: "Honey",
    description: "原生物品",
    contentPack: "V",
    requires: [],
    icon: null,
    branchIds: [],
    variantIds: [],
    ...changes,
  };
}

function variant(
  id: string,
  itemId: string,
  preserve: string | null,
  price: number | null,
  artisan: number | null,
  changes: Partial<ArtisanVariant> = {},
): ArtisanVariant {
  return {
    id,
    itemId,
    preserve,
    name: "真实蜂蜜结果",
    description: "原生结果",
    groupId: JSON.stringify(["artisan-values", id]),
    quality: 0,
    contentPacks: [],
    sourceKind: "reference",
    when: {},
    sourceCaseIds: [],
    sourceRefs: ["fixture:honey-values"],
    base: price,
    priceOrigin: null,
    prices: {
      farming: {
        none: price,
        nonartisan: price,
        rancher: price,
        artisan,
      },
      fishing: null,
    },
    edibility: "inedible",
    restoration: null,
    buffs: [],
    actions: [],
    ...changes,
  };
}

function scenario(
  id: string,
  preserve: string | null,
  variantId: string,
  changes: Partial<ArtisanCase> = {},
): ArtisanCase {
  return {
    id,
    groupId: JSON.stringify(["artisan-values", id]),
    variantIds: [variantId],
    when: {},
    status: "conditional",
    input: {
      itemId: preserve,
      preserve: null,
      quality: null,
      count: 0,
      maxStack: null,
    },
    output: { preserve, quality: 0, minCount: 1, maxCount: 1 },
    time: {
      minutes: null,
      calendarDays: 4,
      agingDays: null,
      onlyOvernight: false,
      pausedDuring: [],
      seasons: ["spring", "summer", "fall", "winter"],
    },
    nectarFlowerSeasons: null,
    extraInputs: [],
    byproducts: [],
    conditions: ["环境条件保持明确"],
    notes: [],
    formulaText: "",
    native: {},
    ...changes,
  };
}

function branch(
  id: string,
  itemId: string,
  cases: readonly ArtisanCase[],
  changes: Partial<ArtisanBranch> = {},
): ArtisanBranch {
  return {
    id,
    itemId,
    machineId: "(BC)10",
    machineName: "蜂房",
    inputRole: "nearby-flower",
    contentPacks: [],
    providerStatus: "known",
    ruleId: "Default",
    triggerId: "DayUpdate",
    outputId: "Honey",
    cases,
    native: {},
    ...changes,
  };
}

function fixture(): MobileArtisanProfile {
  const flower = "(O)native-flower";
  const other = "(O)other-flower";
  const special = "(O)special-food";
  const when = { sigMansplainsHoney: true } as const;
  return {
    profile: "modded",
    provenance: { sourceId: "fixture", gameVersion: "fixture" },
    contentPacks: [
      { id: "V", label: "原版" },
      { id: "SVE", label: "拓展" },
      { id: "BF", label: "熊家族" },
    ],
    items: [
      item("(O)340"),
      item(special, {
        name: "果味甜蜜",
        en: "special-food",
        contentPack: "BF",
        requires: ["BF"],
      }),
      item("(O)HoneyButter", { name: "蜂蜜黄油", honey: false }),
      item("(O)unknown"),
    ],
    references: [flower, other].map((id) => ({
      id,
      name: "同名花",
      contentPack: id === flower ? "SVE" : "V",
      icon: null,
      detailKind: "crop",
    })),
    variants: [
      variant("wild-reference", "(O)340", null, 999, 1398, {
        name: "通用蜂蜜参考",
      }),
      variant("wild-silver-reference", "(O)340", null, 1248, 1747, {
        quality: 1,
      }),
      variant("wild", "(O)340", null, 100, 140, {
        name: "野蜂蜜",
        sourceKind: "production",
        sourceCaseIds: ["wild-case"],
      }),
      variant("flower", "(O)340", flower, 300, 420, {
        name: "同名花蜂蜜",
        sourceKind: "production",
        sourceCaseIds: ["flower-case", "alternative-flower-case"],
        contentPacks: ["SVE"],
      }),
      variant("other", "(O)340", other, 200, 280, {
        name: "同名花蜂蜜",
        sourceKind: "production",
        sourceCaseIds: ["other-case"],
      }),
      variant("special-reference", special, null, 300, 420, {
        name: "果味甜蜜",
        contentPacks: ["BF"],
      }),
      variant("special-silver-reference", special, null, 700, 980, {
        quality: 1,
        contentPacks: ["BF"],
      }),
      variant("special", special, null, 350, 490, {
        name: "果味甜蜜",
        sourceKind: "production",
        sourceCaseIds: ["special-case"],
        contentPacks: ["BF"],
        when,
        edibility: "edible",
        restoration: { energy: 25, health: 11 },
      }),
    ],
    branches: [
      branch("hive", "(O)340", [
        scenario("wild-case", null, "wild"),
        scenario("flower-case", flower, "flower", {
          nectarFlowerSeasons: ["spring"],
        }),
        scenario("other-case", other, "other", {
          nectarFlowerSeasons: ["fall"],
        }),
      ]),
      branch("alternative-hive", "(O)340", [
        scenario("alternative-flower-case", flower, "flower", {
          nectarFlowerSeasons: ["summer"],
        }),
      ]),
      branch(
        "special-machine",
        special,
        [
          scenario("special-case", null, "special", {
            when,
            input: {
              itemId: "(O)native-fruit",
              preserve: null,
              quality: 0,
              count: 1,
              maxStack: null,
            },
            output: { preserve: null, quality: 0, minCount: 3, maxCount: 6 },
            time: {
              minutes: 90,
              calendarDays: null,
              agingDays: null,
              onlyOvernight: false,
              pausedDuring: [],
              seasons: ["spring", "summer", "fall", "winter"],
            },
          }),
        ],
        {
          machineId: "(BC)13",
          inputRole: "drop-in",
          contentPacks: ["BF"],
        },
      ),
    ],
    coverage: {
      kind: "partial",
      notes: [],
      sourceRefs: ["fixture:honey-production"],
    },
  };
}

/** Fixture content stays visible while tests vary its event and price conditions. */
function fixtureList(source = fixture()) {
  const data = createArtisanListData(
    {
      profiles: { vanilla: { ...source, profile: "vanilla" }, modded: source },
    },
    "honey",
  );
  return selectArtisanListProfile(data, []);
}

test("honey identities keep flavors separate and reject noncanonical or nonnative pins", () => {
  const wild = honeyEntityId("(O)340", null);
  const flower = honeyEntityId("(O)340", "(O)595");
  assert.notEqual(wild, flower);
  assert(isHoneyIdentity(wild));
  assert(isHoneyIdentity(flower));
  for (const value of [
    "(O)340",
    '["honey","340",null]',
    '["honey","(O)340","玫瑰仙子"]',
    '["honey","(O)340",null,0]',
    '["honey","(O)340",{}]',
    '["honey","(O)",null]',
    '["honey","(O)340","(W)62"]',
    '["honey", "(O)340", null]',
    honeyEntityId("(O)bad\nid", null),
  ]) {
    assert.equal(isHoneyIdentity(value), false, value);
  }
  assert.deepEqual(normalizeHoneyQuery(null), defaultsHoneyQuery);
  assert.deepEqual(normalizeHoneyQuery({ search: "花", contentPack: "SVE" }), {
    season: "all",
    search: "花",
    contentPack: "SVE",
  });
  assert.deepEqual(
    normalizeHoneyQuery({ search: 1, contentPack: "", sort: "price-asc" }),
    defaultsHoneyQuery,
  );
});

test("honey membership and native preserves scope branches without name inference or input mutation", () => {
  const source = fixture();
  const before = JSON.stringify(source);
  const entries = honeyEntries(source);
  assert.equal(honeyEntries(source), entries);
  assert.notEqual(honeyEntries(fixture()), entries);
  assert.equal(entries.length, 5);
  assert(!entries.some((entry) => entry.item.id === "(O)HoneyButter"));
  assert(entries.some((entry) => entry.item.id === "(O)special-food"));
  const wild = getHoneyDetail(source, honeyEntityId("(O)340", null));
  const flower = getHoneyDetail(
    source,
    honeyEntityId("(O)340", "(O)native-flower"),
  );
  assert(wild && flower);
  assert.equal(
    flower,
    entries.find((entry) => entry.id === flower.id),
  );
  const searched = queryHoneyList(
    fixtureList(source),
    { ...defaultsHoneyQuery, search: flower.preserve ?? "" },
    conditions(),
    [],
  );
  const listed = searched.others.find((entry) => entry.id === flower.id);
  assert(listed);
  assert.equal(listed.name, flower.name);
  assert.deepEqual(listed.machineNames, ["蜂房"]);
  assert.equal(listed.nearby, true);
  assert.equal(wild.name, "野蜂蜜");
  assert.equal(wild.en, "Honey");
  assert.equal(flower.en, null);
  assert.equal(flower.contentPack, "SVE");
  assert.equal(flower.branches.length, 2);
  assert(flower.branches.every((row) => row.cases.length === 1));
  assert.deepEqual(
    flower.variants.map((row) => row.id),
    ["flower"],
  );
  assert(
    wild.branches.every((row) =>
      row.cases.every((value) => value.output.preserve === null),
    ),
  );
  assert.equal(
    getHoneyDetail(source, honeyEntityId("(O)special-food", null))?.en,
    null,
  );
  assert.equal(getHoneyDetail(source, "(O)340"), undefined);
  assert.equal(
    getHoneyDetail(source, honeyEntityId("(O)missing", null)),
    undefined,
  );
  assert.equal(JSON.stringify(source), before);
});

test("honey values select active native production before reference while inactive recipes remain queryable", () => {
  const source = fixtureList();
  const base = queryHoneyList(source, defaultsHoneyQuery, conditions(), []);
  const wild = base.others.find(
    (entry) => entry.preserve === null && entry.item.id === "(O)340",
  );
  const special = base.others.find(
    (entry) => entry.item.id === "(O)special-food",
  );
  assert(wild && special);
  assert.deepEqual(wild.priceRange, [100, 100]);
  assert.equal(wild.available, true);
  assert.deepEqual(special.priceRange, [300, 300]);
  assert.equal(special.available, false);
  assert.deepEqual(special.inputIds, ["(O)native-fruit"]);
  const withEvent = conditions({
    selectedMods: ["BF"],
    artisanEvents: normalizeArtisanEvents({ sigMansplainsHoney: true }),
  });
  const active = queryHoneyList(
    source,
    defaultsHoneyQuery,
    withEvent,
    [],
  ).others.find((entry) => entry.item.id === "(O)special-food");
  assert(active);
  assert.equal(active.available, true);
  assert.deepEqual(active.priceRange, [350, 350]);
  const artisan = queryHoneyList(
    source,
    defaultsHoneyQuery,
    {
      ...withEvent,
      professions: normalizeProfessions({
        farming: { level5: "1", level10: "4" },
      }),
    },
    [],
  ).others.find((entry) => entry.item.id === "(O)special-food");
  assert.deepEqual(artisan?.priceRange, [490, 490]);
  const disabled = queryHoneyList(
    source,
    defaultsHoneyQuery,
    {
      ...withEvent,
      selectedMods: [],
    },
    [],
  ).others.find((entry) => entry.item.id === "(O)special-food");
  assert.equal(disabled?.available, false);
  const unknown = base.others.find((entry) => entry.item.id === "(O)unknown");
  assert.equal(unknown?.priceRange, null);
  assert.equal(unknown?.available, false);
});

test("honey search source price ordering and pins respect distinct native flavor records", () => {
  const source = fixtureList();
  const wild = honeyEntityId("(O)340", null);
  const flower = honeyEntityId("(O)340", "(O)native-flower");
  const pins = [wild, flower, "(O)340", honeyEntityId("(O)missing", null)];
  const all = queryHoneyList(source, defaultsHoneyQuery, conditions(), pins);
  assert.equal(all.total, 5);
  assert.deepEqual(
    all.pinned.map((entry) => entry.id).sort(),
    [wild, flower].sort(),
  );
  const sourceOnly = queryHoneyList(
    source,
    {
      ...defaultsHoneyQuery,
      contentPack: "SVE",
    },
    conditions(),
    pins,
  );
  assert.deepEqual(
    sourceOnly.pinned.map((entry) => entry.id),
    [flower],
  );
  assert.equal(sourceOnly.others.length, 0);
  const sameName = queryHoneyList(
    source,
    {
      ...defaultsHoneyQuery,
      search: "同名花",
    },
    conditions(),
    [],
  );
  assert.equal(sameName.total, 2);
  const native = queryHoneyList(
    source,
    {
      ...defaultsHoneyQuery,
      search: "(O)other-flower",
    },
    conditions(),
    [],
  );
  assert.equal(native.total, 1);
  for (const [season, preserves] of [
    ["spring", ["(O)native-flower"]],
    ["summer", ["(O)native-flower"]],
    ["fall", ["(O)other-flower"]],
    ["winter", []],
  ] as const) {
    const result = queryHoneyList(
      source,
      { ...defaultsHoneyQuery, season },
      conditions(),
      pins,
    );
    assert.deepEqual(
      [...result.pinned, ...result.others].map((entry) => entry.preserve),
      preserves,
    );
  }
  const ordered = queryHoneyList(
    source,
    defaultsHoneyQuery,
    conditions(),
    [],
  ).others;
  assert.equal(ordered.at(-1)?.item.id, "(O)unknown");
  const prices = ordered.flatMap(({ priceRange }) =>
    priceRange ? [priceRange[1]] : [],
  );
  assert.deepEqual(
    prices,
    [...prices].sort((a, b) => b - a),
  );
});

test("current honey payload preserves all native flower flavors and the separate BF production exception", () => {
  const data = parseMobileArtisanData(
    unpackArtisanDetail(
      JSON.parse(
        readFileSync(".build/mobile/inputs/current/data/artisan.json", "utf8"),
      ) as unknown,
    ),
  );
  const vanilla = honeyEntries(data.profiles.vanilla);
  const full = honeyEntries(data.profiles.modded);
  const list = createArtisanListData(data, "honey");
  const base = selectArtisanListProfile(list, []);
  const bearFamily = selectArtisanListProfile(list, ["BF"]);
  assert.equal(vanilla.length, 7);
  assert.equal(full.length, 54);
  assert.deepEqual(
    honeyListEntries(base).map(({ id }) => id),
    vanilla.map(({ id }) => id),
  );
  assert.deepEqual(
    new Set(vanilla.map((entry) => entry.preserve)),
    new Set([null, "(O)376", "(O)421", "(O)591", "(O)593", "(O)595", "(O)597"]),
  );
  assert(!full.some((entry) => entry.item.id === "(O)Cornucopia_HoneyButter"));
  const rose = queryHoneyList(
    base,
    {
      ...defaultsHoneyQuery,
      search: "(O)595",
    },
    conditions(),
    [],
  ).others[0];
  assert(rose);
  const fall = queryHoneyList(
    base,
    { ...defaultsHoneyQuery, season: "fall" },
    conditions(),
    [],
  );
  assert.deepEqual(
    new Set(fall.others.map((entry) => entry.preserve)),
    new Set(["(O)421", "(O)595"]),
  );
  assert.deepEqual(rose.priceRange, [680, 680]);
  assert.equal(rose.en, null);
  const roseArtisan = queryHoneyList(
    base,
    {
      ...defaultsHoneyQuery,
      search: "(O)595",
    },
    conditions({
      professions: normalizeProfessions({
        farming: { level5: "1", level10: "4" },
      }),
    }),
    [],
  ).others[0];
  assert.deepEqual(roseArtisan?.priceRange, [952, 952]);
  assert(
    getHoneyDetail(data.profiles.vanilla, rose.id)?.variants.every(
      (variant) => variant.quality === 0,
    ),
  );
  const special = getHoneyDetail(
    data.profiles.modded,
    honeyEntityId("(O)MadDog.HashtagBearFam_FerskenPeach_Honey", null),
  );
  assert(special);
  assert.equal(special.en, null);
  const inactiveSpecial = queryHoneyList(
    bearFamily,
    {
      ...defaultsHoneyQuery,
      search: special.item.id,
    },
    conditions({ selectedMods: ["BF"] }),
    [],
  ).others[0];
  assert(inactiveSpecial);
  assert.equal(inactiveSpecial.available, false);
  assert.deepEqual(inactiveSpecial.priceRange, [350, 350]);
  const activeSpecial = queryHoneyList(
    bearFamily,
    {
      ...defaultsHoneyQuery,
      search: special.item.id,
    },
    conditions({
      selectedMods: ["BF"],
      artisanEvents: normalizeArtisanEvents({ sigMansplainsHoney: true }),
    }),
    [],
  ).others[0];
  assert.equal(activeSpecial?.available, true);
  assert.deepEqual(activeSpecial?.priceRange, [350, 350]);
  assert(
    special.variants.some(
      (variant) =>
        variant.restoration?.energy === 25 && variant.restoration.health === 11,
    ),
  );
  assert(
    special.branches.every(
      (branch) =>
        branch.inputRole === "drop-in" &&
        branch.cases.every(
          (row) =>
            row.time.minutes === 90 &&
            row.output.minCount === 3 &&
            row.output.maxCount === 6 &&
            row.extraInputs.some(
              (extra) => extra.itemIds.includes("(O)382") && extra.count === 1,
            ),
        ),
    ),
  );
  const before = JSON.stringify(data);
  for (const pack of data.profiles.modded.contentPacks.filter(
    (pack) => pack.id !== "V",
  )) {
    const projected = selectArtisanProfile(data, [pack.id]);
    const detailed = honeyEntries(projected);
    const listed = honeyListEntries(selectArtisanListProfile(list, [pack.id]));
    assert.deepEqual(
      listed.map(({ id, name, contentPack }) => [id, name, contentPack]),
      detailed.map(({ id, name, contentPack }) => [id, name, contentPack]),
    );
    for (const entry of detailed) {
      assert(["V", pack.id].includes(entry.contentPack));
      assert(
        entry.branches.every((branch) =>
          branch.contentPacks.every(
            (required) => required === "V" || required === pack.id,
          ),
        ),
      );
    }
    assert.equal(
      detailed.some((entry) => entry.item.id === special.item.id),
      pack.id === "BF",
    );
  }
  assert.equal(JSON.stringify(data), before);
});
