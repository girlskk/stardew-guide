import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import type {
  ArtisanBranch,
  ArtisanCase,
  ArtisanConditions,
  ArtisanItem,
  ArtisanVariant,
  MobileArtisanData,
  MobileArtisanProfile,
} from "../../web/core/domains/artisan/contracts";
import { normalizeProfessions } from "../../web/core/domains/professions/catalogue";
import { normalizeArtisanEvents } from "../../web/core/domains/artisan/conditions";
import {
  artisanInputId,
  artisanInputOptions,
  artisanInputQualities,
  artisanMatrix,
  artisanProductionGroups,
  artisanWhenMatches,
  defaultArtisanInput,
  defaultsArtisanQuery,
  effectiveArtisanEvents,
  normalizeArtisanQuery,
  selectArtisanPrice,
} from "../../web/core/domains/artisan/catalogue";
import { selectArtisanProfile } from "../../web/core/domains/artisan/content";
import { unpackArtisanDetail } from "../../web/core/domains/artisan/detail-data";
import {
  createArtisanListData,
  parseArtisanListData,
  queryArtisanList,
  selectArtisanListProfile,
} from "../../web/core/domains/artisan/list-data";
import { parseMobileArtisanData } from "../../web/core/domains/artisan/validation";

const identity = (...parts: unknown[]) => JSON.stringify(parts);
const production = identity("artisan-production", "(BC)12", "native-rule");
const group = identity(
  "artisan-values",
  JSON.parse(production) as unknown,
  "(O)176",
  null,
);
const firstCase = identity(
  "artisan-case",
  JSON.parse(production) as unknown,
  "(O)176",
  0,
  null,
  0,
  null,
);
function conditions(
  overrides: Partial<ArtisanConditions> = {},
): ArtisanConditions {
  return {
    professions: normalizeProfessions({}),
    rivera: false,
    artisanEvents: normalizeArtisanEvents({}),
    selectedMods: [],
    ...overrides,
  };
}
function value(
  caseId: string | null = firstCase,
  patch: Partial<ArtisanVariant> = {},
): ArtisanVariant {
  return {
    id: identity(
      "artisan-variant",
      caseId === null
        ? ["artisan-reference", "(O)306", 0]
        : (JSON.parse(caseId) as unknown),
      {},
    ),
    groupId: caseId === null ? identity("artisan-reference", "(O)306") : group,
    itemId: "(O)306",
    name: "同名工匠物品",
    description: "原生变体说明",
    preserve: null,
    quality: 0,
    contentPacks: ["V"],
    sourceKind: caseId === null ? "reference" : "production",
    edibility: "edible",
    base: 100,
    priceOrigin: null,
    prices: {
      farming: { none: 100, nonartisan: 101, artisan: 140, rancher: 120 },
      fishing: null,
    },
    restoration: { energy: 0, health: -2 },
    buffs: [],
    actions: [],
    when: {},
    sourceCaseIds: caseId === null ? [] : [caseId],
    sourceRefs: ["fixture:unit-values"],
    ...patch,
  };
}
function scenario(patch: Partial<ArtisanCase> = {}): ArtisanCase {
  return {
    id: firstCase,
    groupId: group,
    variantIds: [value().id],
    when: {},
    status: "exact",
    input: {
      itemId: "(O)176",
      preserve: null,
      quality: 0,
      count: 1,
      maxStack: 999,
    },
    output: { quality: 0, preserve: null, minCount: 1, maxCount: 1 },
    time: {
      minutes: 180,
      calendarDays: null,
      agingDays: null,
      onlyOvernight: false,
      pausedDuring: [],
      seasons: ["spring", "summer", "fall", "winter"],
    },
    nectarFlowerSeasons: null,
    extraInputs: [],
    byproducts: [],
    formulaText: "已证单位售价公式",
    conditions: [],
    notes: [],
    native: { ruleId: "native-rule" },
    ...patch,
  };
}
function branch(
  cases: readonly ArtisanCase[] = [scenario()],
  patch: Partial<ArtisanBranch> = {},
): ArtisanBranch {
  return {
    id: production,
    itemId: "(O)306",
    machineId: "(BC)12",
    machineName: "设备",
    contentPacks: ["V"],
    providerStatus: "known",
    ruleId: "native-rule",
    triggerId: null,
    outputId: null,
    inputRole: "drop-in",
    cases,
    native: { machine: "(BC)12" },
    ...patch,
  };
}
function item(id = "(O)306", patch: Partial<ArtisanItem> = {}): ArtisanItem {
  return {
    honey: false,
    id,
    name: "同名工匠物品",
    en: null,
    contentPack: "V",
    requires: [],
    icon: null,
    description: "基础说明",
    variantIds: [value().id, value(null).id],
    branchIds: [production],
    ...patch,
  };
}
function profile(
  kind: "vanilla" | "modded" = "vanilla",
  patch: Partial<MobileArtisanProfile> = {},
): MobileArtisanProfile {
  return {
    profile: kind,
    provenance: { sourceId: "fixture", gameVersion: "1.6.15" },
    contentPacks: [
      { id: "V", label: "原版" },
      ...(kind === "modded"
        ? [
            { id: "SVE", label: "拓展一" },
            { id: "BF", label: "拓展二" },
          ]
        : []),
    ],
    items: [item()],
    references: [
      {
        id: "(O)176",
        name: "同名原料",
        contentPack: "V",
        icon: null,
        detailKind: null,
      },
    ],
    variants: [
      value(),
      value(null, {
        prices: {
          farming: { none: 25, nonartisan: 25, artisan: 35, rancher: 25 },
          fishing: null,
        },
      }),
    ],
    branches: [branch()],
    coverage: {
      kind: "partial",
      notes: [],
      sourceRefs: ["fixture:production"],
    },
    ...patch,
  };
}
function fixture(): MobileArtisanData {
  return {
    profiles: { vanilla: profile(), modded: profile("modded") },
  };
}

test("artisan event normalization keeps valid selections and applies only active Mod conditions", () => {
  const selected = normalizeArtisanEvents({
    susan: true,
    morganAnimalGoods: false,
    morganAnimalGoodsCurrent: true,
    marnieCheese: "true",
    sigMansplainsHoney: true,
  });
  assert.deepEqual(selected, {
    susan: true,
    morganAnimalGoods: true,
    morganAnimalGoodsCurrent: true,
    marnieCheese: false,
    sigMansplainsHoney: true,
  });
  assert.deepEqual(
    effectiveArtisanEvents(conditions({ artisanEvents: selected })),
    normalizeArtisanEvents({}),
  );
  assert.deepEqual(
    effectiveArtisanEvents(
      conditions({ artisanEvents: selected, selectedMods: ["SVE", "BF"] }),
    ),
    selected,
  );
  assert.equal(
    artisanWhenMatches(
      { susan: true },
      conditions({ artisanEvents: selected }),
    ),
    false,
  );
  assert.equal(selected.susan, true);
  assert.deepEqual(
    normalizeArtisanQuery({
      search: null,
      sort: "damage",
      contentPack: [],
    }),
    defaultsArtisanQuery,
  );
});

test("artisan unit prices select every supplied farming and smoked-fish profession cell without recomputation", () => {
  for (const [farming, expected] of [
    [{}, 100],
    [{ level5: "0", level10: "2" }, 120],
    [{ level5: "1", level10: "5" }, 101],
    [{ level5: "1", level10: "4" }, 140],
  ] as const) {
    assert.equal(
      selectArtisanPrice(
        value(),
        conditions({ professions: normalizeProfessions({ farming }) }),
      ),
      expected,
    );
  }
  const fish = value(firstCase, {
    prices: {
      farming: value().prices.farming,
      fishing: {
        ordinary: [
          [11, 22, 33],
          [44, 55, 66],
        ],
        rivera: [
          [111, 122, 133],
          [144, 155, 166],
        ],
      },
    },
  });
  for (const [artisan, level5, level10, expected, rivera] of [
    [false, null, null, 11, 111],
    [false, "6", "9", 22, 122],
    [false, "6", "8", 33, 133],
    [true, null, null, 44, 144],
    [true, "6", "9", 55, 155],
    [true, "6", "8", 66, 166],
  ] as const) {
    const professions = normalizeProfessions({
      farming: artisan ? { level5: "1", level10: "4" } : {},
      fishing: { level5, level10 },
    });
    assert.equal(
      selectArtisanPrice(fish, conditions({ professions, rivera: true })),
      expected,
    );
    assert.equal(
      selectArtisanPrice(
        fish,
        conditions({ professions, rivera: true, selectedMods: ["RSV"] }),
      ),
      rivera,
    );
  }
});

test("artisan catalogue prefers real production ranges over templates and filters pins by native identity", () => {
  const data = parseMobileArtisanData(fixture());
  const before = JSON.stringify(data);
  const unknown = item("(O)Mod.Unknown", {
    name: "未核实",
    variantIds: [],
    branchIds: [],
    contentPack: "SVE",
  });
  const source = {
    ...data.profiles.modded,
    items: [...data.profiles.modded.items, unknown],
  };
  const index = createArtisanListData(
    { profiles: { ...data.profiles, modded: source } },
    "artisan",
  );
  const mods = ["SVE"];
  const list = selectArtisanListProfile(index, mods);
  const current = conditions({ selectedMods: mods });
  const result = queryArtisanList(list, defaultsArtisanQuery, current, [
    "(O)306",
    unknown.id,
  ]);
  assert.deepEqual(
    result.pinned.map((row) => row.item.id),
    ["(O)306", unknown.id],
  );
  assert.deepEqual(result.pinned[0]?.priceRange, [100, 100]);
  assert.deepEqual(
    result.pinned[0]?.methods.map((row) => row.machineId),
    ["(BC)12"],
  );
  assert.equal(
    queryArtisanList(
      list,
      { ...defaultsArtisanQuery, search: "null" },
      current,
      [],
    ).total,
    0,
  );
  assert.equal(
    queryArtisanList(
      list,
      { ...defaultsArtisanQuery, contentPack: "SVE" },
      current,
      ["(O)306"],
    ).pinned.length,
    0,
  );
  assert.equal(JSON.stringify(data), before);
});

test("artisan list data round trips without detail facts and rejects an invalid price link", () => {
  const projected = createArtisanListData(fixture(), "artisan");
  const wire = JSON.stringify(projected);
  assert.doesNotMatch(wire, /"(?:cases|variants|sourceCaseIds|description)"/);
  assert.deepEqual(
    parseArtisanListData(JSON.parse(wire), "artisan"),
    projected,
  );
  assert.throws(() => parseArtisanListData(projected, "honey"), /\.kind/);

  const stale = structuredClone(projected);
  const vanilla = stale.profiles.vanilla;
  assert.throws(
    () =>
      parseArtisanListData(
        {
          ...stale,
          profiles: {
            ...stale.profiles,
            vanilla: {
              ...vanilla,
              values: vanilla.values.map((row) => ({
                ...row,
                price: vanilla.prices.length,
              })),
            },
          },
        },
        "artisan",
      ),
    /\.price/,
  );
});

test(
  "native input choices retain every condition case and scope " +
    "quantities and output qualities to selected input grade",
  () => {
    const goldId = identity(
      "artisan-case",
      JSON.parse(production) as unknown,
      "(O)176",
      2,
      null,
      2,
      null,
    );
    const gatedId = identity(
      "artisan-case",
      JSON.parse(production) as unknown,
      "(O)176",
      0,
      null,
      1,
      null,
    );
    const normal = scenario();
    const gold = scenario({
      id: goldId,
      input: { ...normal.input, quality: 2 },
      output: { ...normal.output, quality: 2, minCount: 2, maxCount: 2 },
      variantIds: [],
    });
    const gated = scenario({
      id: gatedId,
      when: { sigMansplainsHoney: true },
      output: { ...normal.output, quality: 1 },
      variantIds: [],
    });
    const source = [branch([normal, gold, gated])];
    const inputId = artisanInputId(source[0]!, normal);
    assert.equal(artisanInputOptions(source).length, 1);
    assert.deepEqual(artisanInputQualities(source, inputId), [0, 2]);
    const groups = artisanProductionGroups(source, inputId, 0);
    assert.deepEqual(
      groups[0]?.cases.map((row) => row.id),
      [normal.id, gatedId],
    );
    const matrix = artisanMatrix(
      groups[0]?.cases ?? [],
      new Map([[value().id, value()]]),
      conditions(),
      {},
    );
    assert.deepEqual(matrix.availability, [
      "produced",
      "produced",
      "not-produced",
      "not-produced",
    ]);
    assert.deepEqual(matrix.prices, [100, null, null, null]);
    assert.deepEqual(matrix.restoration.energy, [0, null, null, null]);
    assert.deepEqual(matrix.restoration.health, [-2, null, null, null]);
    assert.equal(artisanWhenMatches(gated.when, conditions()), false);
    assert.equal(
      artisanProductionGroups(source, inputId, 2)[0]?.cases[0]?.output.minCount,
      2,
    );
  },
);

test("multiple real output facts require a native choice and preserve unknown, inedible and unavailable states", () => {
  const first = value();
  const alternative = value(firstCase, {
    id: identity("artisan-variant", JSON.parse(firstCase) as unknown, {
      susan: true,
    }),
    prices: {
      farming: { none: 0, nonartisan: 0, artisan: 0, rancher: 0 },
      fishing: null,
    },
    restoration: null,
    edibility: "inedible",
  });
  const source = scenario({ variantIds: [first.id, alternative.id] });
  const byId = new Map([first, alternative].map((row) => [row.id, row]));
  const ambiguous = artisanMatrix([source], byId, conditions(), {});
  assert.equal(ambiguous.candidates[0].length, 2);
  assert.equal(ambiguous.selected[0], null);
  assert.equal(ambiguous.prices[0], null);
  const chosen = artisanMatrix([source], byId, conditions(), {
    0: alternative.id,
  });
  assert.equal(chosen.prices[0], 0);
  assert.equal(chosen.edibility[0], "inedible");
  assert.equal(chosen.restoration.energy[0], null);
  const unresolved = artisanMatrix(
    [
      scenario({
        status: "unresolved",
        output: {
          quality: null,
          preserve: null,
          minCount: null,
          maxCount: null,
        },
        variantIds: [],
      }),
    ],
    new Map(),
    conditions(),
    {},
  );
  assert.deepEqual(unresolved.availability, [
    "unknown",
    "unknown",
    "unknown",
    "unknown",
  ]);
});

test("honey opens the native wild Bee House baseline while keeping Mod production alternatives", () => {
  const wild = scenario({
    input: {
      itemId: null,
      preserve: null,
      quality: null,
      count: 0,
      maxStack: null,
    },
  });
  const native = branch([wild], {
    itemId: "(O)340",
    machineId: "(BC)10",
    inputRole: "nearby-flower",
  });
  const alternative = branch([scenario()], {
    itemId: "(O)340",
    contentPacks: ["SVE"],
  });
  const branches = [alternative, native];
  assert.equal(
    defaultArtisanInput("(O)340", branches),
    artisanInputId(native, wild),
  );
  assert.equal(artisanInputOptions(branches).length, 2);
  assert.equal(
    defaultArtisanInput("(O)306", branches),
    artisanInputId(alternative, scenario()),
  );
});

test(
  "Mod projection preserves alternative extra materials but removes " +
    "empty required slots and all dangling links",
  () => {
    const data = fixture();
    const base = data.profiles.modded;
    const hiddenCaseId = identity(
      "artisan-case",
      JSON.parse(production) as unknown,
      "(O)176",
      1,
      null,
      0,
      null,
    );
    const slot = {
      id: "native-extra-slot",
      itemIds: ["(O)382", "(O)BF.Coal"],
      count: 1,
      qualityIds: [0] as const,
      conditionText: "任一候选材料",
    };
    const visible = scenario({ extraInputs: [slot] });
    const hidden = scenario({
      id: hiddenCaseId,
      input: { ...visible.input, quality: 1 },
      extraInputs: [{ ...slot, itemIds: ["(O)BF.Coal"] }],
    });
    const mixed = {
      ...base,
      references: [
        ...base.references,
        {
          id: "(O)382",
          name: "煤炭",
          contentPack: "V",
          icon: null,
          detailKind: null,
        },
        {
          id: "(O)BF.Coal",
          name: "同名煤炭",
          contentPack: "BF",
          icon: null,
          detailKind: null,
        },
      ],
      branches: [branch([visible, hidden], { providerStatus: "unknown" })],
      variants: [
        value(firstCase, { sourceCaseIds: [firstCase, hiddenCaseId] }),
        value(null),
      ],
    } satisfies MobileArtisanProfile;
    const source = { ...data, profiles: { ...data.profiles, modded: mixed } };
    const before = JSON.stringify(source);
    const projected = selectArtisanProfile(source, ["SVE"]);
    assert.equal(projected.branches[0]?.providerStatus, "unknown");
    assert.equal(projected.branches[0]?.cases.length, 1);
    assert.deepEqual(projected.branches[0]?.cases[0]?.extraInputs[0]?.itemIds, [
      "(O)382",
    ]);
    assert.deepEqual(
      projected.variants.find((row) => row.sourceKind === "production")
        ?.sourceCaseIds,
      [firstCase],
    );
    assert.equal(
      selectArtisanProfile(source, ["BF"]).branches[0]?.cases.length,
      2,
    );
    assert.equal(selectArtisanProfile(source, []), source.profiles.vanilla);
    assert.equal(JSON.stringify(source), before);
  },
);

test(
  "artisan boundary rejects malformed native identities, tuple " +
    "prices, quality, references and event contexts",
  () => {
    const source = fixture();
    const parsed = parseMobileArtisanData(source);
    assert.equal(parsed.profiles.vanilla.branches[0]?.triggerId, null);
    assert.equal(parsed.profiles.vanilla.items[0]?.en, null);
    const mutate = (update: (doc: MobileArtisanData) => unknown) =>
      assert.throws(
        () => parseMobileArtisanData(update(structuredClone(source))),
        /工匠资料合同不合法/,
      );
    mutate((doc) => ({ ...doc, obsolete: true }));
    for (const patch of [
      { id: "同名工匠物品" },
      { quality: 3 },
      { base: NaN },
      { when: { guessed: true } },
      { description: undefined },
      { edibility: "inedible" },
      { sourceCaseIds: ["missing"] },
      { preserve: "(O)missing" },
      {
        prices: {
          farming: value().prices.farming,
          fishing: {
            ordinary: [[1, 2]],
            rivera: [
              [1, 2, 3],
              [4, 5, 6],
            ],
          },
        },
      },
    ]) {
      mutate((doc) => ({
        ...doc,
        profiles: {
          ...doc.profiles,
          vanilla: {
            ...doc.profiles.vanilla,
            variants: [{ ...value(), ...patch }, value(null)],
          },
        },
      }));
    }
    mutate((doc) => ({
      ...doc,
      profiles: {
        ...doc.profiles,
        vanilla: {
          ...doc.profiles.vanilla,
          branches: [
            branch(undefined, { providerStatus: "guessed" as "known" }),
          ],
        },
      },
    }));
  },
);

test("actual compact artisan data decodes to the current domain contract", () => {
  const data = parseMobileArtisanData(
    unpackArtisanDetail(
      JSON.parse(
        readFileSync(
          path.resolve(".build/mobile/inputs/current/data/artisan.json"),
          "utf8",
        ),
      ) as unknown,
    ),
  );
  for (const source of Object.values(data.profiles)) {
    assert(source.items.length > 0);
    for (const id of ["(O)340", "(O)350", "(O)306", "(O)SmokedFish"]) {
      assert(source.items.some((row) => row.id === id));
    }
    assert(source.branches.length > 0);
    assert(source.variants.some((row) => row.sourceKind === "production"));
  }
  for (const selectedMods of [
    [],
    ["SVE"],
    ["BF"],
    data.profiles.modded.contentPacks
      .filter((pack) => pack.id !== "V")
      .map((pack) => pack.id),
  ]) {
    const projected = selectArtisanProfile(data, selectedMods);
    const caseIds = new Set(
      projected.branches.flatMap((branch) => branch.cases.map((row) => row.id)),
    );
    assert(
      projected.variants.every((row) =>
        row.sourceCaseIds.every((id) => caseIds.has(id)),
      ),
    );
    assert(
      projected.branches.every((branch) =>
        branch.cases.every((row) =>
          row.extraInputs.every((slot) => slot.itemIds.length > 0),
        ),
      ),
    );
    const available = new Set(["V", ...selectedMods]);
    assert(
      projected.branches.every((branch) =>
        branch.cases.every((row) =>
          row.byproducts.every((side) =>
            side.requires.every((id) => available.has(id)),
          ),
        ),
      ),
    );
  }
});
