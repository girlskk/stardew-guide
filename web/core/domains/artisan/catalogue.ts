import type {
  ArtisanBranch,
  ArtisanCase,
  ArtisanConditions,
  ArtisanEvents,
  ArtisanItem,
  ArtisanQuery,
  ArtisanVariant,
  MobileArtisanProfile,
  ArtisanQuality,
} from "./contracts";
import { normalizeArtisanEvents } from "./conditions";
export const artisanQualities: readonly ArtisanQuality[] = [0, 1, 2, 4];
export const defaultsArtisanQuery: ArtisanQuery = Object.freeze({
  search: "",
  contentPack: "all",
  deviceId: "all",
});
export function normalizeArtisanQuery(value: unknown): ArtisanQuery {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { ...defaultsArtisanQuery };
  }
  const input = value as Record<string, unknown>;
  return {
    search: typeof input.search === "string" ? input.search : "",
    contentPack:
      typeof input.contentPack === "string" && input.contentPack
        ? input.contentPack
        : "all",
    deviceId:
      typeof input.deviceId === "string" && input.deviceId
        ? input.deviceId
        : "all",
  };
}
export function artisanDevices(
  profile: MobileArtisanProfile,
): readonly { readonly id: string; readonly name: string }[] {
  const devices = new Map<string, string>();
  for (const branch of profile.branches) {
    devices.set(branch.machineId, branch.machineName);
  }
  return [...devices].map(([id, name]) => ({ id, name }));
}
export function artisanEntityId(item: Pick<ArtisanItem, "id">): string {
  return item.id;
}
export function effectiveArtisanEvents(
  conditions: ArtisanConditions,
): ArtisanEvents {
  const selected = normalizeArtisanEvents(conditions.artisanEvents);
  const sve = conditions.selectedMods.includes("SVE");
  return {
    susan: sve && selected.susan,
    morganAnimalGoods: sve && selected.morganAnimalGoods,
    morganAnimalGoodsCurrent: sve && selected.morganAnimalGoodsCurrent,
    marnieCheese: sve && selected.marnieCheese,
    sigMansplainsHoney:
      conditions.selectedMods.includes("BF") && selected.sigMansplainsHoney,
  };
}
export function artisanWhenMatches(
  when: Readonly<Partial<ArtisanEvents>>,
  conditions: ArtisanConditions,
): boolean {
  const active = effectiveArtisanEvents(conditions);
  return (Object.keys(when) as (keyof ArtisanEvents)[]).every(
    (key) => when[key] === active[key],
  );
}
/** Choose explicit Python-owned unit prices; never repeats sale arithmetic. */
export function selectArtisanPrice(
  variant: ArtisanVariant,
  conditions: ArtisanConditions,
): number | null {
  const farming = conditions.professions.farming;
  const artisan = farming.level5 === "1" && farming.level10 === "4";
  if (variant.prices.fishing) {
    const fishing = conditions.professions.fishing;
    const index =
      fishing.level5 === "6" ? (fishing.level10 === "8" ? 2 : 1) : 0;
    return (
      conditions.rivera && conditions.selectedMods.includes("RSV")
        ? variant.prices.fishing.rivera
        : variant.prices.fishing.ordinary
    )[artisan ? 1 : 0][index];
  }
  return variant.prices.farming[
    artisan
      ? "artisan"
      : farming.level5 === "0"
        ? "rancher"
        : farming.level5 === "1"
          ? "nonartisan"
          : "none"
  ];
}
export interface ArtisanByproductSource {
  readonly id: string;
  readonly branch: ArtisanBranch;
  readonly inputId: string | null;
  readonly preserve: string | null;
  readonly when: ArtisanCase["when"];
  readonly output: ArtisanCase["byproducts"][number];
}

/** Side products share a production run with a different main item. */
function byproductSources(branches: readonly ArtisanBranch[]) {
  const results = new Map<string, Map<string, ArtisanByproductSource>>();
  for (const branch of branches) {
    for (const row of branch.cases) {
      if (row.status === "unresolved") {
        continue;
      }
      for (const output of row.byproducts) {
        if (output.itemId === branch.itemId) {
          continue;
        }
        const id = JSON.stringify([
          branch.id,
          row.input.itemId,
          row.input.preserve,
          row.when,
          output.id,
        ]);
        const sources = results.get(output.itemId) ?? new Map();
        if (!sources.has(id)) {
          sources.set(id, {
            id,
            branch,
            inputId: row.input.itemId,
            preserve: row.input.preserve,
            when: row.when,
            output,
          });
        }
        results.set(output.itemId, sources);
      }
    }
  }
  return results;
}

export function getArtisanDetail(
  profile: MobileArtisanProfile,
  id: string,
):
  | {
      readonly item: ArtisanItem;
      readonly variants: readonly ArtisanVariant[];
      readonly branches: readonly ArtisanBranch[];
      readonly byproducts: readonly ArtisanByproductSource[];
    }
  | undefined {
  const item = profile.items.find((item) => item.id === id);
  return item
    ? {
        item,
        variants: profile.variants.filter((row) => row.itemId === id),
        branches: profile.branches.filter((row) => row.itemId === id),
        byproducts: [
          ...(byproductSources(profile.branches).get(id)?.values() ?? []),
        ],
      }
    : undefined;
}
export interface ArtisanListEntry {
  readonly item: ArtisanItem;
  readonly priceRange: readonly [number, number] | null;
  readonly branches: readonly ArtisanBranch[];
  readonly byproductMachines: readonly string[];
}
export function queryArtisan(
  profile: MobileArtisanProfile,
  query: ArtisanQuery,
  conditions: ArtisanConditions,
  pinnedIds: readonly string[],
): {
  readonly pinned: readonly ArtisanListEntry[];
  readonly others: readonly ArtisanListEntry[];
  readonly total: number;
} {
  const active = effectiveArtisanEvents(conditions);
  const matches = (when: Readonly<Partial<ArtisanEvents>>) =>
    (Object.keys(when) as (keyof ArtisanEvents)[]).every(
      (key) => when[key] === active[key],
    );
  const branchesByItem = new Map<string, ArtisanBranch[]>();
  const selectedCases = new Set<string>();
  for (const branch of profile.branches) {
    if (query.deviceId === "all" || branch.machineId === query.deviceId) {
      const branches = branchesByItem.get(branch.itemId) ?? [];
      branches.push(branch);
      branchesByItem.set(branch.itemId, branches);
      for (const row of branch.cases) {
        selectedCases.add(row.id);
      }
    }
  }
  const byproducts = byproductSources([...branchesByItem.values()].flat());
  type Bounds = {
    production: boolean;
    productionMin: number | null;
    productionMax: number | null;
    referenceMin: number | null;
    referenceMax: number | null;
  };
  const bounds = new Map<string, Bounds>();
  for (const row of profile.variants) {
    if (
      query.deviceId !== "all" &&
      row.sourceKind === "production" &&
      !row.sourceCaseIds.some((id) => selectedCases.has(id))
    ) {
      continue;
    }
    const entry = bounds.get(row.itemId) ?? {
      production: false,
      productionMin: null,
      productionMax: null,
      referenceMin: null,
      referenceMax: null,
    };
    if (row.sourceKind === "production") {
      entry.production = true;
    }
    if (matches(row.when)) {
      const price = selectArtisanPrice(row, conditions);
      if (price !== null) {
        if (row.sourceKind === "production") {
          entry.productionMin =
            entry.productionMin === null
              ? price
              : Math.min(entry.productionMin, price);
          entry.productionMax =
            entry.productionMax === null
              ? price
              : Math.max(entry.productionMax, price);
        } else {
          entry.referenceMin =
            entry.referenceMin === null
              ? price
              : Math.min(entry.referenceMin, price);
          entry.referenceMax =
            entry.referenceMax === null
              ? price
              : Math.max(entry.referenceMax, price);
        }
      }
    }
    bounds.set(row.itemId, entry);
  }
  const search = query.search.trim().toLocaleLowerCase("zh-CN");
  const rows: ArtisanListEntry[] = profile.items
    .filter(
      (item) =>
        (query.contentPack === "all" ||
          item.contentPack === query.contentPack) &&
        (query.deviceId === "all" ||
          branchesByItem.has(item.id) ||
          byproducts.has(item.id)) &&
        (!search ||
          [item.id, item.name, item.en].some((text) =>
            text?.toLocaleLowerCase("zh-CN").includes(search),
          )),
    )
    .map((item) => {
      const values = bounds.get(item.id);
      const production = values?.production ?? false;
      const min = production ? values?.productionMin : values?.referenceMin;
      const max = production ? values?.productionMax : values?.referenceMax;
      return {
        item,
        branches: branchesByItem.get(item.id) ?? [],
        byproductMachines: [
          ...new Set(
            Array.from(
              byproducts.get(item.id)?.values() ?? [],
              ({ branch }) => branch.machineName,
            ),
          ),
        ],
        priceRange:
          min === null || min === undefined || max === null || max === undefined
            ? null
            : [min, max],
      };
    });
  rows.sort((a, b) => {
    const leftPrice = a.priceRange?.[1] ?? null;
    const rightPrice = b.priceRange?.[1] ?? null;
    return (
      Number(leftPrice === null) - Number(rightPrice === null) ||
      (rightPrice ?? 0) - (leftPrice ?? 0) ||
      a.item.name.localeCompare(b.item.name, "zh-CN") ||
      a.item.id.localeCompare(b.item.id)
    );
  });
  const pins = new Set(pinnedIds);
  return {
    pinned: rows.filter((row) => pins.has(row.item.id)),
    others: rows.filter((row) => !pins.has(row.item.id)),
    total: rows.length,
  };
}

export function artisanInputId(
  branch: ArtisanBranch,
  row: ArtisanCase,
): string {
  return JSON.stringify([
    "artisan-input",
    branch.inputRole,
    row.input.itemId,
    row.input.preserve,
  ]);
}

export interface ArtisanMatrix {
  readonly candidates: readonly [
    readonly ArtisanVariant[],
    readonly ArtisanVariant[],
    readonly ArtisanVariant[],
    readonly ArtisanVariant[],
  ];
  readonly selected: readonly [
    ArtisanVariant | null,
    ArtisanVariant | null,
    ArtisanVariant | null,
    ArtisanVariant | null,
  ];
  readonly availability: readonly [
    "produced" | "not-produced" | "unknown",
    "produced" | "not-produced" | "unknown",
    "produced" | "not-produced" | "unknown",
    "produced" | "not-produced" | "unknown",
  ];
  readonly prices: readonly [
    number | null,
    number | null,
    number | null,
    number | null,
  ];
  readonly restoration: {
    readonly energy: readonly [
      number | null,
      number | null,
      number | null,
      number | null,
    ];
    readonly health: readonly [
      number | null,
      number | null,
      number | null,
      number | null,
    ];
  };
  readonly edibility: readonly [
    "edible" | "inedible" | "unknown",
    "edible" | "inedible" | "unknown",
    "edible" | "inedible" | "unknown",
    "edible" | "inedible" | "unknown",
  ];
}
function four<T>(values: readonly T[]): readonly [T, T, T, T] {
  if (values.length !== 4) {
    throw new Error("Expected four native qualities");
  }
  return [values[0] as T, values[1] as T, values[2] as T, values[3] as T];
}
/** A matrix is scoped to the chosen native input and input grade, with every matching condition case retained. */
export function artisanMatrix(
  cases: readonly ArtisanCase[],
  variants: ReadonlyMap<string, ArtisanVariant>,
  conditions: ArtisanConditions,
  selectedIds: Readonly<Partial<Record<ArtisanQuality, string>>>,
  referenceVariants: readonly ArtisanVariant[] = [],
): ArtisanMatrix {
  const all = new Map<string, ArtisanVariant>();
  for (const row of cases) {
    for (const id of row.variantIds) {
      const value = variants.get(id);
      if (
        value &&
        value.sourceKind === "production" &&
        artisanWhenMatches(value.when, conditions)
      ) {
        all.set(id, value);
      }
    }
  }
  for (const value of referenceVariants) {
    if (
      value.sourceKind === "reference" &&
      artisanWhenMatches(value.when, conditions)
    ) {
      all.set(value.id, value);
    }
  }
  const candidates = four(
    artisanQualities.map((quality) =>
      [...all.values()].filter((row) => row.quality === quality),
    ),
  );
  const selected = four(
    candidates.map((rows, index) => {
      const quality = artisanQualities[index];
      const chosen = quality === undefined ? undefined : selectedIds[quality];
      return (
        rows.find((row) => row.id === chosen) ??
        (rows.length === 1 || rows.every((row) => row.priceOrigin !== null)
          ? (rows[0] ?? null)
          : null)
      );
    }),
  );
  const unresolved = cases.some(
    (row) => row.status === "unresolved" && row.output.quality === null,
  );
  return {
    candidates,
    selected,
    availability: four(
      artisanQualities.map((quality, index) =>
        candidates[index]?.length ||
        cases.some((row) => row.output.quality === quality)
          ? "produced"
          : unresolved
            ? "unknown"
            : "not-produced",
      ),
    ),
    prices: four(
      selected.map((row) => (row ? selectArtisanPrice(row, conditions) : null)),
    ),
    restoration: {
      energy: four(selected.map((row) => row?.restoration?.energy ?? null)),
      health: four(selected.map((row) => row?.restoration?.health ?? null)),
    },
    edibility: four(selected.map((row) => row?.edibility ?? "unknown")),
  };
}

export interface ArtisanInputOption {
  readonly id: string;
  readonly role: ArtisanBranch["inputRole"];
  readonly itemId: string | null;
  readonly preserve: string | null;
}
export function artisanInputOptions(
  branches: readonly ArtisanBranch[],
): readonly ArtisanInputOption[] {
  const map = new Map<string, ArtisanInputOption>();
  for (const branch of branches) {
    for (const row of branch.cases) {
      const id = artisanInputId(branch, row);
      map.set(id, {
        id,
        role: branch.inputRole,
        itemId: row.input.itemId,
        preserve: row.input.preserve,
      });
    }
  }
  return [...map.values()];
}
/** Wild honey is the native Bee House baseline; all other recorded inputs remain selectable. */
export function defaultArtisanInput(
  itemId: string,
  branches: readonly ArtisanBranch[],
): string {
  if (itemId === "(O)340") {
    for (const branch of branches) {
      if (
        branch.machineId === "(BC)10" &&
        branch.inputRole === "nearby-flower"
      ) {
        const wild = branch.cases.find(
          (row) => row.input.itemId === null && row.input.preserve === null,
        );
        if (wild) {
          return artisanInputId(branch, wild);
        }
      }
    }
  }
  return artisanInputOptions(branches)[0]?.id ?? "";
}
export function artisanInputQualities(
  branches: readonly ArtisanBranch[],
  inputId: string,
): readonly (ArtisanQuality | null)[] {
  const values = new Set<ArtisanQuality | null>();
  for (const branch of branches) {
    for (const row of branch.cases) {
      if (artisanInputId(branch, row) === inputId) {
        values.add(row.input.quality);
      }
    }
  }
  return [...artisanQualities, null].filter((value) => values.has(value));
}
export function artisanProductionGroups(
  branches: readonly ArtisanBranch[],
  inputId: string,
  inputQuality: ArtisanQuality | null,
): readonly {
  readonly branch: ArtisanBranch;
  readonly cases: readonly ArtisanCase[];
}[] {
  return branches
    .map((branch) => ({
      branch,
      cases: branch.cases.filter(
        (row) =>
          artisanInputId(branch, row) === inputId &&
          row.input.quality === inputQuality,
      ),
    }))
    .filter((group) => group.cases.length > 0);
}
