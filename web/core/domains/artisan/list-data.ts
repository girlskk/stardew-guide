import type { CropSeason } from "../crops/contracts";
import { effectiveArtisanEvents, selectArtisanPrice } from "./catalogue";
import type {
  ArtisanBranch,
  ArtisanCase,
  ArtisanConditions,
  ArtisanEvents,
  ArtisanItem,
  ArtisanQuery,
  ArtisanReference,
  ArtisanVariant,
  MobileArtisanData,
  MobileArtisanProfile,
} from "./contracts";
import { honeyEntityId, type HoneyQuery } from "./honey";
export { parseArtisanListData } from "./validation";

export type ArtisanListKind = "artisan" | "honey";
export type ArtisanListItem = Pick<
  ArtisanItem,
  "id" | "name" | "en" | "icon" | "contentPack" | "requires" | "honey"
>;
type ListReference = Pick<ArtisanReference, "id" | "name" | "contentPack">;
type When = ArtisanCase["when"];
type Price = ArtisanVariant["prices"];
type Range = readonly [number, number] | null;

interface ListProduction {
  readonly itemId: string;
  readonly machineId: string;
  readonly machineName: string;
  readonly inputRole: ArtisanBranch["inputRole"];
  readonly packs: readonly string[];
  readonly inputId: string | null;
  readonly inputPreserve: string | null;
  readonly preserve: string | null;
  readonly quality: ArtisanCase["output"]["quality"];
  readonly when: When;
  readonly seasons: readonly CropSeason[] | null;
  readonly status: ArtisanCase["status"];
  readonly aging: boolean;
  readonly extras: readonly (readonly string[])[];
  readonly byproducts: readonly Pick<
    ArtisanCase["byproducts"][number],
    "itemId" | "requires"
  >[];
}

interface ListValue {
  readonly itemId: string;
  readonly preserve: string | null;
  readonly quality: ArtisanVariant["quality"];
  readonly packs: readonly string[];
  readonly when: When;
  /** Local references to projected production facts. Empty for reference prices. */
  readonly production: readonly number[];
  /** Local index into the price table. */
  readonly price: number;
  readonly name: string | null;
}

export interface ListSourceProfile {
  readonly profile: MobileArtisanProfile["profile"];
  readonly provenance: MobileArtisanProfile["provenance"];
  readonly contentPacks: MobileArtisanProfile["contentPacks"];
  readonly items: readonly ArtisanListItem[];
  readonly references: readonly ListReference[];
  readonly production: readonly ListProduction[];
  readonly values: readonly ListValue[];
  readonly prices: readonly Price[];
}

export interface ArtisanListData<K extends ArtisanListKind = ArtisanListKind> {
  readonly kind: K;
  readonly profiles: Readonly<
    Record<MobileArtisanProfile["profile"], ListSourceProfile>
  >;
}

export interface ArtisanListProfile<K extends ArtisanListKind> {
  readonly kind: K;
  readonly contentPacks: ListSourceProfile["contentPacks"];
  readonly items: ListSourceProfile["items"];
  readonly references: ListSourceProfile["references"];
  readonly production: ReadonlyMap<number, ListProduction>;
  readonly values: ListSourceProfile["values"];
  readonly prices: ListSourceProfile["prices"];
}

/** Summary inputs for a card. Detail-only quantities, timings and evidence stay in the detail data. */
export type ArtisanListMethod = Pick<
  ListProduction,
  | "machineId"
  | "machineName"
  | "inputRole"
  | "status"
  | "inputId"
  | "inputPreserve"
  | "aging"
  | "extras"
>;

export interface ArtisanIndexEntry {
  readonly item: ArtisanListItem;
  readonly methods: readonly ArtisanListMethod[];
  readonly byproductMachines: readonly string[];
  readonly priceRange: Range;
}

export interface HoneyIndexEntry {
  readonly id: string;
  readonly item: ArtisanListItem;
  readonly preserve: string | null;
  readonly name: string;
  readonly en: string | null;
  readonly contentPack: string;
  readonly machineNames: readonly string[];
  readonly nearby: boolean;
  readonly inputIds: readonly string[];
}

export interface HoneyIndexResult extends HoneyIndexEntry {
  readonly priceRange: Range;
  readonly available: boolean;
}

interface Listing<T> {
  readonly pinned: readonly T[];
  readonly others: readonly T[];
  readonly total: number;
}

/** Identical list facts share a wire position. All displayed entities retain their native IDs. */
function intern<T>(rows: T[], keys: Map<string, number>, row: T): number {
  const key = JSON.stringify(row);
  const existing = keys.get(key);
  if (existing !== undefined) {
    return existing;
  }
  const index = rows.length;
  rows.push(row);
  keys.set(key, index);
  return index;
}

function createListSource(
  source: MobileArtisanProfile,
  kind: ArtisanListKind,
): ListSourceProfile {
  const honey = kind === "honey";
  const selected = new Set(
    source.items.filter((item) => !honey || item.honey).map((item) => item.id),
  );
  const production: ListProduction[] = [];
  const productionKeys = new Map<string, number>();
  const byCase = new Map<string, number>();
  for (const branch of source.branches) {
    if (!selected.has(branch.itemId)) {
      continue;
    }
    for (const row of branch.cases) {
      const index = intern(production, productionKeys, {
        itemId: branch.itemId,
        machineId: branch.machineId,
        machineName: branch.machineName,
        inputRole: branch.inputRole,
        packs: branch.contentPacks,
        inputId: row.input.itemId,
        inputPreserve: row.input.preserve,
        preserve: row.output.preserve,
        quality: honey ? row.output.quality : null,
        when: honey ? row.when : {},
        seasons: honey ? row.nectarFlowerSeasons : null,
        status: honey ? "exact" : row.status,
        aging: !honey && row.time.agingDays !== null,
        extras: row.extraInputs.map(({ itemIds }) => itemIds),
        byproducts: honey
          ? []
          : row.byproducts
              .filter((output) => output.itemId !== branch.itemId)
              .map(({ itemId, requires }) => ({ itemId, requires })),
      });
      byCase.set(row.id, index);
    }
  }
  const prices: Price[] = [];
  const priceKeys = new Map<string, number>();
  const values: ListValue[] = [];
  const valueKeys = new Map<string, number>();
  for (const row of source.variants) {
    if (!selected.has(row.itemId)) {
      continue;
    }
    const linked = row.sourceCaseIds.map((id) => {
      const index = byCase.get(id);
      if (index === undefined) {
        throw new Error("Missing artisan list production fact: " + id);
      }
      return index;
    });
    intern(values, valueKeys, {
      itemId: row.itemId,
      preserve: row.preserve,
      quality: honey ? row.quality : 0,
      packs: row.contentPacks,
      when: row.when,
      production: [...new Set(linked)],
      price: intern(prices, priceKeys, row.prices),
      name: honey ? row.name : null,
    });
  }
  const dependencies = new Set(selected);
  if (honey) {
    for (const row of production) {
      for (const id of [
        row.inputId,
        row.inputPreserve,
        row.preserve,
        ...row.extras.flat(),
      ]) {
        if (id !== null) {
          dependencies.add(id);
        }
      }
    }
    for (const { preserve } of values) {
      if (preserve !== null) {
        dependencies.add(preserve);
      }
    }
  }
  const items = source.items
    .filter(({ id }) => dependencies.has(id))
    .map(({ id, name, en, icon, contentPack, requires, honey }) => ({
      id,
      name,
      en,
      icon,
      contentPack,
      requires,
      honey,
    }));
  const references = source.references
    .filter(({ id }) => !honey || dependencies.has(id))
    .map(({ id, name, contentPack }) => ({ id, name, contentPack }));
  return {
    profile: source.profile,
    provenance: source.provenance,
    contentPacks: source.contentPacks,
    items,
    references,
    production,
    values,
    prices,
  };
}

export function createArtisanListData<K extends ArtisanListKind>(
  data: MobileArtisanData,
  kind: K,
): ArtisanListData<K> {
  return {
    kind,
    profiles: {
      vanilla: createListSource(data.profiles.vanilla, kind),
      modded: createListSource(data.profiles.modded, kind),
    },
  };
}

export function selectArtisanListProfile<K extends ArtisanListKind>(
  data: ArtisanListData<K>,
  selectedMods: readonly string[],
): ArtisanListProfile<K> {
  const active = data.profiles.modded.contentPacks.filter(
    (pack) => pack.id !== "V" && selectedMods.includes(pack.id),
  );
  const source = active.length ? data.profiles.modded : data.profiles.vanilla;
  const allowed = new Set(["V", ...active.map(({ id }) => id)]);
  const known = (id: string) => !active.length || allowed.has(id);
  const supports = (requires: readonly string[]) => requires.every(known);
  const items = source.items.filter(
    (item) => known(item.contentPack) && supports(item.requires),
  );
  const references = source.references.filter((row) => known(row.contentPack));
  const itemIds = new Set(items.map(({ id }) => id));
  const referenceIds = new Set([...references.map(({ id }) => id), ...itemIds]);
  const hasReference = (id: string | null) =>
    !active.length || id === null || referenceIds.has(id);
  const production = new Map<number, ListProduction>();
  source.production.forEach((row, index) => {
    if (
      !itemIds.has(row.itemId) ||
      !supports(row.packs) ||
      !hasReference(row.inputId) ||
      !hasReference(row.inputPreserve) ||
      !hasReference(row.preserve)
    ) {
      return;
    }
    const extras = row.extras.map((slot) => slot.filter(hasReference));
    if (extras.every((slot) => slot.length > 0)) {
      production.set(index, {
        ...row,
        extras,
        byproducts: row.byproducts.filter(({ requires }) => supports(requires)),
      });
    }
  });
  const values = source.values.flatMap((row) => {
    if (
      !itemIds.has(row.itemId) ||
      !supports(row.packs) ||
      !hasReference(row.preserve)
    ) {
      return [];
    }
    const visible = row.production.filter((index) => production.has(index));
    return row.production.length && !visible.length
      ? []
      : [{ ...row, production: visible }];
  });
  return {
    kind: data.kind,
    contentPacks: source.contentPacks.filter((pack) => known(pack.id)),
    items,
    references,
    production,
    values,
    prices: source.prices,
  };
}

function currentPrice(
  profile: ArtisanListProfile<ArtisanListKind>,
  value: ListValue,
  conditions: ArtisanConditions,
): number | null {
  const prices = profile.prices[value.price];
  if (!prices) {
    throw new Error("Invalid artisan list price reference");
  }
  return selectArtisanPrice({ prices }, conditions);
}

function matchingEvents(conditions: ArtisanConditions) {
  const active = effectiveArtisanEvents(conditions);
  return (when: When) =>
    (Object.keys(when) as (keyof ArtisanEvents)[]).every(
      (key) => active[key] === when[key],
    );
}

function addPrice(range: Range, price: number | null): Range {
  if (price === null) {
    return range;
  }
  return range
    ? [Math.min(range[0], price), Math.max(range[1], price)]
    : [price, price];
}

function listing<T>(
  rows: T[],
  pinnedIds: readonly string[],
  facts: (row: T) => { id: string; name: string; priceRange: Range },
): Listing<T> {
  rows.sort((left, right) => {
    const a = facts(left);
    const b = facts(right);
    const maxA = a.priceRange?.[1] ?? null;
    const maxB = b.priceRange?.[1] ?? null;
    return (
      Number(maxA === null) - Number(maxB === null) ||
      (maxB ?? 0) - (maxA ?? 0) ||
      a.name.localeCompare(b.name, "zh-CN") ||
      a.id.localeCompare(b.id)
    );
  });
  const pins = new Set(pinnedIds);
  return {
    pinned: rows.filter((row) => pins.has(facts(row).id)),
    others: rows.filter((row) => !pins.has(facts(row).id)),
    total: rows.length,
  };
}

const artisanSummaries = new WeakMap<
  ArtisanListProfile<"artisan">,
  {
    methods: ReadonlyMap<string, readonly ArtisanListMethod[]>;
    byproducts: ReadonlyMap<string, ReadonlySet<string>>;
  }
>();

function artisanSummary(profile: ArtisanListProfile<"artisan">) {
  const cached = artisanSummaries.get(profile);
  if (cached) {
    return cached;
  }
  const methods = new Map<string, ArtisanListMethod[]>();
  const byproducts = new Map<string, Set<string>>();
  for (const row of profile.production.values()) {
    const list = methods.get(row.itemId) ?? [];
    list.push(row);
    methods.set(row.itemId, list);
    if (row.status !== "unresolved") {
      for (const value of row.byproducts) {
        const machines = byproducts.get(value.itemId) ?? new Set<string>();
        machines.add(row.machineName);
        byproducts.set(value.itemId, machines);
      }
    }
  }
  const summary = { methods, byproducts };
  artisanSummaries.set(profile, summary);
  return summary;
}

export function queryArtisanList(
  profile: ArtisanListProfile<"artisan">,
  query: ArtisanQuery,
  conditions: ArtisanConditions,
  pinnedIds: readonly string[],
): Listing<ArtisanIndexEntry> {
  const summary = artisanSummary(profile);
  const match = matchingEvents(conditions);
  const prices = new Map<
    string,
    { production: boolean; actual: Range; reference: Range }
  >();
  for (const value of profile.values) {
    const item = prices.get(value.itemId) ?? {
      production: false,
      actual: null,
      reference: null,
    };
    const produced = value.production.length > 0;
    item.production ||= produced;
    if (match(value.when)) {
      const key = produced ? "actual" : "reference";
      item[key] = addPrice(item[key], currentPrice(profile, value, conditions));
    }
    prices.set(value.itemId, item);
  }
  const search = query.search.trim().toLocaleLowerCase("zh-CN");
  const rows = profile.items
    .filter(
      (item) =>
        (query.contentPack === "all" ||
          item.contentPack === query.contentPack) &&
        (!search ||
          [item.id, item.name, item.en].some((term) =>
            term?.toLocaleLowerCase("zh-CN").includes(search),
          )),
    )
    .map((item): ArtisanIndexEntry => {
      const values = prices.get(item.id);
      return {
        item,
        methods: summary.methods.get(item.id) ?? [],
        byproductMachines: [...(summary.byproducts.get(item.id) ?? [])],
        priceRange:
          (values?.production ? values.actual : values?.reference) ?? null,
      };
    });
  return listing(rows, pinnedIds, (row) => ({
    id: row.item.id,
    name: row.item.name,
    priceRange: row.priceRange,
  }));
}

interface HoneyListFacts {
  readonly header: HoneyIndexEntry;
  readonly production: ReadonlyMap<number, ListProduction>;
  readonly values: readonly ListValue[];
  readonly terms: readonly string[];
}

const honeyFacts = new WeakMap<
  ArtisanListProfile<"honey">,
  readonly HoneyListFacts[]
>();

function honeyProjection(profile: ArtisanListProfile<"honey">) {
  const cached = honeyFacts.get(profile);
  if (cached) {
    return cached;
  }
  const references = new Map(profile.references.map((row) => [row.id, row]));
  const items = new Map(profile.items.map((row) => [row.id, row]));
  const result: HoneyListFacts[] = [];
  for (const item of profile.items.filter((entry) => entry.honey)) {
    const values = profile.values.filter((row) => row.itemId === item.id);
    const flavors = new Map<string | null, Map<number, ListProduction>>();
    for (const [index, row] of profile.production) {
      if (row.itemId === item.id) {
        const scope =
          flavors.get(row.preserve) ?? new Map<number, ListProduction>();
        scope.set(index, row);
        flavors.set(row.preserve, scope);
      }
    }
    for (const row of values) {
      if (!row.production.length && !flavors.has(row.preserve)) {
        flavors.set(row.preserve, new Map());
      }
    }
    if (!flavors.size) {
      flavors.set(null, new Map());
    }
    for (const [preserve, scope] of flavors) {
      const options = values.filter(
        (row) =>
          row.preserve === preserve &&
          (!row.production.length ||
            row.production.some((id) => scope.has(id))),
      );
      const production = options.find((row) => row.production.length);
      const reference = options.find((row) => !row.production.length);
      const source =
        preserve === null
          ? null
          : (references.get(preserve) ?? items.get(preserve));
      const rows = [...scope.values()];
      const id = honeyEntityId(item.id, preserve);
      const name = production?.name ?? reference?.name ?? item.name;
      const en =
        preserve === null && item.en !== item.id && item.en !== item.id.slice(3)
          ? item.en
          : null;
      result.push({
        header: {
          id,
          item,
          preserve,
          name,
          en,
          contentPack: source?.contentPack ?? item.contentPack,
          machineNames: [...new Set(rows.map((row) => row.machineName))],
          nearby: rows.some((row) => row.inputRole === "nearby-flower"),
          inputIds: [
            ...new Set(
              rows.flatMap(({ inputId }) => (inputId ? [inputId] : [])),
            ),
          ],
        },
        production: scope,
        values: options,
        terms: [
          id,
          item.id,
          item.name,
          name,
          en,
          preserve,
          preserve === null ? null : references.get(preserve)?.name,
        ].flatMap((text) =>
          text == null ? [] : [text.toLocaleLowerCase("zh-CN")],
        ),
      });
    }
  }
  honeyFacts.set(profile, result);
  return result;
}

export function honeyListEntries(
  profile: ArtisanListProfile<"honey">,
): readonly HoneyIndexEntry[] {
  return honeyProjection(profile).map(({ header }) => header);
}

export function queryHoneyList(
  profile: ArtisanListProfile<"honey">,
  query: HoneyQuery,
  conditions: ArtisanConditions,
  pinnedIds: readonly string[],
): Listing<HoneyIndexResult> {
  const match = matchingEvents(conditions);
  const search = query.search.trim().toLocaleLowerCase("zh-CN");
  const { season } = query;
  const rows = honeyProjection(profile)
    .filter(
      ({ header, production, terms }) =>
        (season === "all" ||
          [...production.values()].some((row) =>
            row.seasons?.includes(season),
          )) &&
        (query.contentPack === "all" ||
          header.contentPack === query.contentPack) &&
        (!search || terms.some((term) => term.includes(search))),
    )
    .map(({ header, production, values }): HoneyIndexResult => {
      const active = new Set<number>();
      const qualities = new Set<ArtisanVariant["quality"]>();
      for (const [index, row] of production) {
        if (match(row.when)) {
          active.add(index);
        }
        if (row.quality !== null) {
          qualities.add(row.quality);
        }
      }
      const produced = values.filter(
        (row) => row.production.some((id) => active.has(id)) && match(row.when),
      );
      const choices = produced.length
        ? produced
        : values.filter(
            (row) =>
              !row.production.length &&
              (!qualities.size || qualities.has(row.quality)) &&
              match(row.when),
          );
      const priceRange = choices.reduce<Range>(
        (range, row) => addPrice(range, currentPrice(profile, row, conditions)),
        null,
      );
      return { ...header, priceRange, available: active.size > 0 };
    });
  return listing(rows, pinnedIds, (row) => row);
}

const pinnedIdentities = new WeakMap<ArtisanListData, readonly string[]>();

export function artisanListIds(data: ArtisanListData): readonly string[] {
  const cached = pinnedIdentities.get(data);
  if (cached) {
    return cached;
  }
  const ids =
    data.kind === "artisan"
      ? Object.values(data.profiles).flatMap((profile) =>
          profile.items.map(({ id }) => id),
        )
      : [[], data.profiles.modded.contentPacks.map(({ id }) => id)].flatMap(
          (selected) =>
            honeyListEntries(
              selectArtisanListProfile({ ...data, kind: "honey" }, selected),
            ).map(({ id }) => id),
        );
  const unique = [...new Set(ids)];
  pinnedIdentities.set(data, unique);
  return unique;
}
