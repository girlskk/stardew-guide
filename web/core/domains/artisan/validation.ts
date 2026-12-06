import type {
  ArtisanBranch,
  ArtisanCase,
  ArtisanEvents,
  ArtisanItem,
  ArtisanJson,
  ArtisanQuality,
  ArtisanReference,
  ArtisanVariant,
  MobileArtisanData,
  MobileArtisanProfile,
} from "./contracts";
import type {
  ArtisanListData,
  ArtisanListKind,
  ListSourceProfile,
} from "./list-data";
type Doc = Record<string, unknown>;
const seasons = ["spring", "summer", "fall", "winter"] as const;
function fail(path: string): never {
  throw new Error("工匠资料合同不合法：" + path);
}
function obj(v: unknown, p: string): Doc {
  return typeof v === "object" && v !== null && !Array.isArray(v)
    ? (v as Doc)
    : fail(p);
}
function text(v: unknown, p: string): string {
  return typeof v === "string" ? v : fail(p);
}
function id(v: unknown, p: string): string {
  const x = text(v, p);
  return x.length > 0 && x.trim() === x && !/[\u0000-\u001f]/.test(x)
    ? x
    : fail(p);
}
function bool(v: unknown, p: string): boolean {
  return typeof v === "boolean" ? v : fail(p);
}
function num(
  v: unknown,
  p: string,
  nonnegative = false,
  integer = false,
): number {
  return typeof v === "number" &&
    Number.isFinite(v) &&
    (!nonnegative || v >= 0) &&
    (!integer || Number.isSafeInteger(v))
    ? v
    : fail(p);
}
function nullable(
  v: unknown,
  p: string,
  nonnegative = false,
  integer = false,
): number | null {
  return v === null ? null : num(v, p, nonnegative, integer);
}
function list<T>(
  v: unknown,
  p: string,
  parse: (x: unknown, p: string) => T,
): T[] {
  return Array.isArray(v)
    ? v.map((x, i) => parse(x, p + "[" + i + "]"))
    : fail(p);
}
function unique(values: readonly string[], p: string): void {
  if (new Set(values).size !== values.length) {
    fail(p + ".duplicate");
  }
}
function ids(v: unknown, p: string, required = false): string[] {
  const a = list(v, p, id);
  unique(a, p);
  if (required && !a.length) {
    fail(p);
  }
  return a;
}
function strings(v: unknown, p: string): string[] {
  return list(v, p, text);
}
function choose<T extends string>(
  v: unknown,
  p: string,
  values: readonly T[],
): T {
  return values.find((x) => x === v) ?? fail(p);
}
function native(v: unknown, p: string): string {
  const x = id(v, p);
  return /^\(O\).+/.test(x) ? x : fail(p);
}
function nativeNull(v: unknown, p: string): string | null {
  return v === null ? null : native(v, p);
}
function quality(v: unknown, p: string): ArtisanQuality {
  return v === 0 || v === 1 || v === 2 || v === 4 ? v : fail(p);
}
function qnull(v: unknown, p: string): ArtisanQuality | null {
  return v === null ? null : quality(v, p);
}
function icon(v: unknown, p: string): string | null {
  if (v === null) {
    return null;
  }
  const x = id(v, p);
  return /^artisan\/(vanilla|modded)\/[A-Za-z0-9_.%~-]+\.png$/.test(x) &&
    !x.includes("..")
    ? x
    : fail(p);
}
function json(v: unknown, p: string): ArtisanJson {
  if (v === null || typeof v === "boolean" || typeof v === "string") {
    return v;
  }
  if (typeof v === "number") {
    return num(v, p);
  }
  if (Array.isArray(v)) {
    return v.map((x, i) => json(x, p + "[" + i + "]"));
  }
  return Object.fromEntries(
    Object.entries(obj(v, p)).map(([key, value]) => [
      key,
      json(value, p + "." + key),
    ]),
  );
}
function composite(v: unknown, p: string, prefixes: readonly string[]): string {
  const x = id(v, p);
  let parts: unknown;
  try {
    parts = JSON.parse(x) as unknown;
  } catch {
    fail(p);
  }
  return Array.isArray(parts) &&
    typeof parts[0] === "string" &&
    prefixes.includes(parts[0]) &&
    JSON.stringify(parts) === x
    ? x
    : fail(p);
}
const eventKeys: readonly (keyof ArtisanEvents)[] = [
  "susan",
  "morganAnimalGoods",
  "morganAnimalGoodsCurrent",
  "marnieCheese",
  "sigMansplainsHoney",
];
function when(v: unknown, p: string): Readonly<Partial<ArtisanEvents>> {
  const x = obj(v, p);
  if (
    Object.keys(x).some((key) => !eventKeys.some((allowed) => allowed === key))
  ) {
    fail(p);
  }
  return Object.fromEntries(
    Object.entries(x).map(([key, value]) => [key, bool(value, p + "." + key)]),
  );
}
function reference(v: unknown, p: string): ArtisanReference {
  const x = obj(v, p);
  return {
    id: native(x.id, p),
    name: id(x.name, p),
    contentPack: id(x.contentPack, p),
    icon: icon(x.icon, p),
    detailKind:
      x.detailKind === null
        ? null
        : choose<Exclude<ArtisanReference["detailKind"], null>>(
            x.detailKind,
            p,
            ["crop", "fish", "forage", "artisan", "animal-product"],
          ),
  };
}
function item(v: unknown, p: string): ArtisanItem {
  const x = obj(v, p);
  return {
    honey: bool(x.honey, p + ".honey"),
    id: native(x.id, p),
    name: id(x.name, p),
    en: x.en === null ? null : id(x.en, p),
    contentPack: id(x.contentPack, p),
    requires: ids(x.requires, p),
    icon: icon(x.icon, p),
    description: text(x.description, p),
    variantIds: ids(x.variantIds, p),
    branchIds: ids(x.branchIds, p),
  };
}
function fishing(
  v: unknown,
  p: string,
): readonly [
  readonly [number, number, number],
  readonly [number, number, number],
] {
  const rows = list(v, p, (row, at) => {
    const values = list(row, at, (value, where) =>
      num(value, where, true, true),
    );
    return values.length === 3
      ? ([
          values[0] as number,
          values[1] as number,
          values[2] as number,
        ] as const)
      : fail(at);
  });
  return rows.length === 2
    ? [
        rows[0] as readonly [number, number, number],
        rows[1] as readonly [number, number, number],
      ]
    : fail(p);
}
function priceFacts(v: unknown, p: string): ArtisanVariant["prices"] {
  const prices = obj(v, p);
  const farm = obj(prices.farming, p + ".farming");
  const fish =
    prices.fishing === null ? null : obj(prices.fishing, p + ".fishing");
  return {
    farming: {
      none: nullable(farm.none, p, true, true),
      nonartisan: nullable(farm.nonartisan, p, true, true),
      artisan: nullable(farm.artisan, p, true, true),
      rancher: nullable(farm.rancher, p, true, true),
    },
    fishing:
      fish === null
        ? null
        : {
            ordinary: fishing(fish.ordinary, p),
            rivera: fishing(fish.rivera, p),
          },
  };
}

function shape(v: unknown, p: string, keys: readonly string[]): Doc {
  const row = obj(v, p);
  if (
    Object.keys(row).length !== keys.length ||
    keys.some((key) => !Object.hasOwn(row, key))
  ) {
    fail(p);
  }
  return row;
}

function listSourceProfile(
  v: unknown,
  profile: MobileArtisanProfile["profile"],
  kind: ArtisanListKind,
): ListSourceProfile {
  const path = kind + "." + profile;
  const x = shape(v, path, [
    "profile",
    "provenance",
    "contentPacks",
    "items",
    "references",
    "production",
    "values",
    "prices",
  ]);
  if (x.profile !== profile) {
    fail(path + ".profile");
  }
  const provenance = shape(x.provenance, path + ".provenance", [
    "sourceId",
    "gameVersion",
  ]);
  const contentPacks = list(
    x.contentPacks,
    path + ".contentPacks",
    (raw, at) => {
      const row = shape(raw, at, ["id", "label"]);
      return { id: id(row.id, at), label: id(row.label, at) };
    },
  );
  unique(
    contentPacks.map((row) => row.id),
    path + ".contentPacks",
  );
  const items = list(x.items, path + ".items", (raw, at) => {
    const row = shape(raw, at, [
      "id",
      "name",
      "en",
      "icon",
      "contentPack",
      "requires",
      "honey",
    ]);
    return {
      id: native(row.id, at),
      name: id(row.name, at),
      en: row.en === null ? null : text(row.en, at),
      icon: icon(row.icon, at),
      contentPack: id(row.contentPack, at),
      requires: ids(row.requires, at),
      honey: bool(row.honey, at),
    };
  });
  unique(
    items.map((row) => row.id),
    path + ".items",
  );
  const references = list(x.references, path + ".references", (raw, at) => {
    const row = shape(raw, at, ["id", "name", "contentPack"]);
    return {
      id: native(row.id, at),
      name: id(row.name, at),
      contentPack: id(row.contentPack, at),
    };
  });
  unique(
    references.map((row) => row.id),
    path + ".references",
  );
  const itemIds = new Set(
    items
      .filter((item) => kind === "artisan" || item.honey)
      .map((item) => item.id),
  );
  const production = list(x.production, path + ".production", (raw, at) => {
    const row = shape(raw, at, [
      "itemId",
      "machineId",
      "machineName",
      "inputRole",
      "packs",
      "inputId",
      "inputPreserve",
      "preserve",
      "quality",
      "when",
      "seasons",
      "status",
      "aging",
      "extras",
      "byproducts",
    ]);
    const itemId = native(row.itemId, at);
    if (!itemIds.has(itemId)) {
      fail(at + ".itemId");
    }
    return {
      itemId,
      machineId: id(row.machineId, at),
      machineName: id(row.machineName, at),
      inputRole: choose(row.inputRole, at, [
        "drop-in",
        "nearby-flower",
        "none",
        "unknown",
      ] as const),
      packs: ids(row.packs, at),
      inputId: nativeNull(row.inputId, at),
      inputPreserve: nativeNull(row.inputPreserve, at),
      preserve: nativeNull(row.preserve, at),
      quality: qnull(row.quality, at),
      when: when(row.when, at),
      seasons:
        row.seasons === null
          ? null
          : list(row.seasons, at, (season, key) =>
              choose(season, key, seasons),
            ),
      status: choose(row.status, at, [
        "exact",
        "conditional",
        "unresolved",
      ] as const),
      aging: bool(row.aging, at),
      extras: list(row.extras, at, (slot, key) => ids(slot, key)),
      byproducts: list(row.byproducts, at, (output, key) => {
        const item = shape(output, key, ["itemId", "requires"]);
        return {
          itemId: native(item.itemId, key),
          requires: ids(item.requires, key),
        };
      }),
    };
  });
  const prices = list(x.prices, path + ".prices", priceFacts);
  const values = list(x.values, path + ".values", (raw, at) => {
    const row = shape(raw, at, [
      "itemId",
      "preserve",
      "quality",
      "packs",
      "when",
      "production",
      "price",
      "name",
    ]);
    const itemId = native(row.itemId, at);
    if (!itemIds.has(itemId)) {
      fail(at + ".itemId");
    }
    const price = num(row.price, at, true, true);
    if (!prices[price]) {
      fail(at + ".price");
    }
    return {
      itemId,
      preserve: nativeNull(row.preserve, at),
      quality: quality(row.quality, at),
      packs: ids(row.packs, at),
      when: when(row.when, at),
      production: list(row.production, at, (reference, key) => {
        const index = num(reference, key, true, true);
        return production[index]?.itemId === itemId ? index : fail(key);
      }),
      price,
      name:
        kind === "honey"
          ? id(row.name, at)
          : row.name === null
            ? null
            : fail(at),
    };
  });
  return {
    profile,
    provenance: {
      sourceId: id(provenance.sourceId, path + ".sourceId"),
      gameVersion: id(provenance.gameVersion, path + ".gameVersion"),
    },
    contentPacks,
    items,
    references,
    production,
    values,
    prices,
  };
}

export function parseArtisanListData<K extends ArtisanListKind>(
  value: unknown,
  kind: K,
): ArtisanListData<K> {
  const root = shape(value, kind, ["kind", "profiles"]);
  if (root.kind !== kind) {
    fail(kind + ".kind");
  }
  const profiles = shape(root.profiles, kind + ".profiles", [
    "vanilla",
    "modded",
  ]);
  return {
    kind,
    profiles: {
      vanilla: listSourceProfile(profiles.vanilla, "vanilla", kind),
      modded: listSourceProfile(profiles.modded, "modded", kind),
    },
  };
}

function variant(v: unknown, p: string): ArtisanVariant {
  const x = obj(v, p);
  const restoration =
    x.restoration === null ? null : obj(x.restoration, p + ".restoration");
  const edibility = choose(x.edibility, p, ["edible", "inedible", "unknown"]);
  if (
    (edibility === "inedible" && restoration !== null) ||
    (edibility === "edible" && restoration === null)
  ) {
    fail(p + ".edibility");
  }
  const sourceKind = choose(x.sourceKind, p, ["reference", "production"]);
  const sourceCaseIds = ids(x.sourceCaseIds, p);
  const priceOrigin = nativeNull(x.priceOrigin, p + ".priceOrigin");
  if (
    priceOrigin !== null &&
    (sourceKind !== "production" || x.base === null)
  ) {
    fail(p + ".priceOrigin");
  }
  if (sourceKind === "production" && !sourceCaseIds.length) {
    fail(p + ".sourceCaseIds");
  }
  if (sourceKind === "reference" && sourceCaseIds.length) {
    fail(p + ".referenceCase");
  }
  return {
    id: composite(x.id, p + ".id", ["artisan-variant"]),
    groupId: composite(x.groupId, p + ".groupId", [
      "artisan-values",
      "artisan-reference",
    ]),
    itemId: native(x.itemId, p),
    name: id(x.name, p),
    preserve: nativeNull(x.preserve, p),
    quality: quality(x.quality, p),
    contentPacks: ids(x.contentPacks, p),
    description: text(x.description, p),
    sourceKind,
    priceOrigin,
    edibility,
    base: nullable(x.base, p, true),
    prices: priceFacts(x.prices, p + ".prices"),
    restoration:
      restoration === null
        ? null
        : {
            energy: nullable(restoration.energy, p),
            health: nullable(restoration.health, p),
          },
    buffs: list(x.buffs, p, (value, at) => {
      const b = obj(value, at);
      const duration = obj(b.duration, at);
      const regen = obj(b.regen, at);
      const kind = choose(duration.kind, at, ["day", "timed", "none"]);
      const milliseconds = nullable(duration.milliseconds, at, true);
      if ((kind === "timed") !== (milliseconds !== null)) {
        fail(at + ".duration");
      }
      return {
        id: id(b.id, at),
        label: text(b.label, at),
        attributes: Object.fromEntries(
          Object.entries(obj(b.attributes, at)).map(([key, value]) => [
            key,
            num(value, at),
          ]),
        ),
        duration: { kind, milliseconds },
        regen: {
          healthPerSecond: num(regen.healthPerSecond, at),
          energyPerSecond: num(regen.energyPerSecond, at),
        },
        isDebuff: bool(b.isDebuff, at),
      };
    }),
    actions: list(x.actions, p, (value, at) => {
      const a = obj(value, at);
      return { id: id(a.id, at), text: text(a.text, at) };
    }),
    when: when(x.when, p),
    sourceCaseIds,
    sourceRefs: ids(x.sourceRefs, p, true),
  };
}
function productionCase(v: unknown, p: string): ArtisanCase {
  const x = obj(v, p);
  const input = obj(x.input, p);
  const output = obj(x.output, p);
  const time = obj(x.time, p);
  const minCount = nullable(output.minCount, p, true);
  const maxCount = nullable(output.maxCount, p, true);
  const nectarFlowerSeasons =
    x.nectarFlowerSeasons === null
      ? null
      : list(x.nectarFlowerSeasons, p + ".nectarFlowerSeasons", (value, at) =>
          choose(value, at, seasons),
        );
  if (nectarFlowerSeasons) {
    unique(nectarFlowerSeasons, p + ".nectarFlowerSeasons");
  }
  if (minCount !== null && maxCount !== null && minCount > maxCount) {
    fail(p + ".countRange");
  }
  return {
    id: composite(x.id, p + ".id", [
      "artisan-case",
      "artisan-environment-case",
    ]),
    groupId: composite(x.groupId, p + ".groupId", ["artisan-values"]),
    variantIds: ids(x.variantIds, p),
    when: when(x.when, p),
    status: choose(x.status, p, ["exact", "conditional", "unresolved"]),
    input: {
      itemId: nativeNull(input.itemId, p),
      preserve: nativeNull(input.preserve, p),
      quality: qnull(input.quality, p),
      count: nullable(input.count, p, true),
      maxStack: nullable(input.maxStack, p, true),
    },
    output: {
      quality: qnull(output.quality, p),
      preserve: nativeNull(output.preserve, p),
      minCount,
      maxCount,
    },
    time: {
      minutes: nullable(time.minutes, p, true),
      calendarDays: nullable(time.calendarDays, p, true),
      agingDays: nullable(time.agingDays, p, true),
      onlyOvernight: bool(time.onlyOvernight, p),
      pausedDuring: strings(time.pausedDuring, p),
      seasons:
        time.seasons === null
          ? null
          : list(time.seasons, p, (value, at) => choose(value, at, seasons)),
    },
    nectarFlowerSeasons,
    extraInputs: list(x.extraInputs, p, (value, at) => {
      const e = obj(value, at);
      const qualityIds = list(e.qualityIds, at, quality);
      unique(qualityIds.map(String), at);
      return {
        id: id(e.id, at),
        itemIds: ids(e.itemIds, at, true).map((value) => native(value, at)),
        count: num(e.count, at, true),
        qualityIds,
        conditionText: text(e.conditionText, at),
      };
    }),
    byproducts: list(x.byproducts, p + ".byproducts", (value, at) => {
      const side = obj(value, at);
      const minCount = nullable(side.minCount, at, true);
      const maxCount = nullable(side.maxCount, at, true);
      const probability = nullable(side.probability, at, true);
      if (
        (minCount !== null && maxCount !== null && minCount > maxCount) ||
        (probability !== null && probability > 1)
      ) {
        fail(at);
      }
      return {
        id: id(side.id, at),
        itemId: native(side.itemId, at),
        name: id(side.name, at),
        minCount,
        maxCount,
        probability,
        requires: ids(side.requires, at),
        conditionText: text(side.conditionText, at),
      };
    }),
    formulaText: text(x.formulaText, p),
    conditions: strings(x.conditions, p),
    notes: strings(x.notes, p),
    native: json(x.native, p),
  };
}
function branch(v: unknown, p: string): ArtisanBranch {
  const x = obj(v, p);
  const cases = list(x.cases, p, productionCase);
  unique(
    cases.map((row) => row.id),
    p,
  );
  return {
    id: composite(x.id, p, [
      "artisan-production",
      "artisan-environment-production",
    ]),
    itemId: native(x.itemId, p),
    machineId: id(x.machineId, p),
    machineName: id(x.machineName, p),
    contentPacks: ids(x.contentPacks, p),
    providerStatus: choose(x.providerStatus, p, ["known", "unknown"]),
    ruleId: x.ruleId === null ? null : id(x.ruleId, p),
    triggerId: x.triggerId === null ? null : id(x.triggerId, p),
    outputId: x.outputId === null ? null : id(x.outputId, p),
    inputRole: choose(x.inputRole, p, [
      "drop-in",
      "nearby-flower",
      "none",
      "unknown",
    ]),
    cases,
    native: json(x.native, p),
  };
}
function profile(v: unknown, p: "vanilla" | "modded"): MobileArtisanProfile {
  const x = obj(v, p);
  const provenance = obj(x.provenance, p);
  const coverage = obj(x.coverage, p);
  if (x.profile !== p) {
    fail(p + ".profile");
  }
  const contentPacks = list(x.contentPacks, p, (value, at) => {
    const pack = obj(value, at);
    return { id: id(pack.id, at), label: id(pack.label, at) };
  });
  unique(
    contentPacks.map((row) => row.id),
    p,
  );
  const packs = new Set(contentPacks.map((row) => row.id));
  if (!packs.has("V")) {
    fail(p + ".contentPacks");
  }
  const items = list(x.items, p + ".items", item);
  const references = list(x.references, p + ".references", reference);
  const variants = list(x.variants, p + ".variants", variant);
  const branches = list(x.branches, p + ".branches", branch);
  for (const rows of [items, references, variants, branches]) {
    unique(
      rows.map((row) => row.id),
      p,
    );
  }
  const itemIds = new Set(items.map((row) => row.id));
  const refIds = new Set([...references.map((row) => row.id), ...itemIds]);
  const byItem = new Map(items.map((row) => [row.id, row]));
  const byVariant = new Map(variants.map((row) => [row.id, row]));
  const byBranch = new Map(branches.map((row) => [row.id, row]));
  const byCase = new Map<string, { branch: ArtisanBranch; row: ArtisanCase }>();
  const deviceNames = new Map<string, string>();
  const dependencies = (values: readonly string[]) => {
    if (values.some((value) => !packs.has(value))) {
      fail(p + ".dependency");
    }
  };
  const ref = (value: string | null) => {
    if (value !== null && !refIds.has(value)) {
      fail(p + ".reference");
    }
  };
  for (const row of items) {
    dependencies([row.contentPack, ...row.requires]);
    for (const value of row.variantIds) {
      if (byVariant.get(value)?.itemId !== row.id) {
        fail(p + ".itemVariant");
      }
    }
    for (const value of row.branchIds) {
      if (byBranch.get(value)?.itemId !== row.id) {
        fail(p + ".itemBranch");
      }
    }
  }
  for (const row of references) {
    dependencies([row.contentPack]);
  }
  for (const b of branches) {
    if (!itemIds.has(b.itemId)) {
      fail(p + ".branchItem");
    }
    if (!byItem.get(b.itemId)?.branchIds.includes(b.id)) {
      fail(p + ".branchItemLink");
    }
    dependencies(b.contentPacks);
    if (
      deviceNames.has(b.machineId) &&
      deviceNames.get(b.machineId) !== b.machineName
    ) {
      fail(p + ".machineName");
    }
    deviceNames.set(b.machineId, b.machineName);
    for (const row of b.cases) {
      if (byCase.has(row.id)) {
        fail(p + ".duplicateCase");
      }
      byCase.set(row.id, { branch: b, row });
      ref(row.input.itemId);
      ref(row.input.preserve);
      ref(row.output.preserve);
      const hasNectarFlower =
        b.inputRole === "nearby-flower" && row.input.itemId !== null;
      if (
        hasNectarFlower !== (row.nectarFlowerSeasons !== null) ||
        (hasNectarFlower && row.input.itemId !== row.output.preserve)
      ) {
        fail(p + ".nectarFlowerSeasons");
      }
      for (const e of row.extraInputs) {
        for (const value of e.itemIds) {
          ref(value);
        }
      }
      unique(
        row.byproducts.map((value) => value.id),
        p + ".byproducts",
      );
      for (const value of row.byproducts) {
        ref(value.itemId);
        dependencies(value.requires);
      }
      for (const value of row.variantIds) {
        const variant = byVariant.get(value);
        if (
          !variant ||
          variant.itemId !== b.itemId ||
          variant.sourceKind !== "production" ||
          !variant.sourceCaseIds.includes(row.id) ||
          variant.groupId !== row.groupId ||
          (row.output.quality !== null &&
            row.output.quality !== variant.quality)
        ) {
          fail(p + ".caseVariant");
        }
      }
    }
  }
  for (const row of variants) {
    if (!itemIds.has(row.itemId)) {
      fail(p + ".variantItem");
    }
    if (!byItem.get(row.itemId)?.variantIds.includes(row.id)) {
      fail(p + ".variantItemLink");
    }
    dependencies(row.contentPacks);
    ref(row.preserve);
    ref(row.priceOrigin);
    for (const value of row.sourceCaseIds) {
      const c = byCase.get(value);
      if (
        !c ||
        c.branch.itemId !== row.itemId ||
        !c.row.variantIds.includes(row.id) ||
        c.row.groupId !== row.groupId
      ) {
        fail(p + ".variantCase");
      }
    }
  }
  return {
    profile: p,
    provenance: {
      sourceId: id(provenance.sourceId, p),
      gameVersion: id(provenance.gameVersion, p),
    },
    contentPacks,
    items,
    references,
    variants,
    branches,
    coverage: {
      kind: choose(coverage.kind, p, ["partial"]),
      notes: strings(coverage.notes, p),
      sourceRefs: ids(coverage.sourceRefs, p, true),
    },
  };
}
export function parseMobileArtisanData(value: unknown): MobileArtisanData {
  const x = obj(value, "data");
  const profiles = obj(x.profiles, "profiles");
  if (Object.keys(x).length !== 1) {
    fail("data");
  }
  return {
    profiles: {
      vanilla: profile(profiles.vanilla, "vanilla"),
      modded: profile(profiles.modded, "modded"),
    },
  };
}
