import type {
  Fish,
  FishCatchProfile,
  FishRestoration,
  Habitat,
  HabitatContext,
  HabitatPosition,
  HabitatSpecialReason,
  FishingSite,
  MobileFishData,
  MobileFishProfile,
  ProfileId,
  Season,
} from "./contracts";
import type { PriceMatrix, QualityPrices } from "./prices";

type Document = Record<string, unknown>;
function invalid(path: string): never {
  throw new Error(`鱼类资料合同不合法：${path}`);
}
function object(value: unknown, path: string): Document {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return invalid(path);
  }
  return value as Document;
}
function text(value: unknown, path: string): string {
  if (typeof value !== "string") {
    return invalid(path);
  }
  return value;
}
function identity(value: unknown, path: string): string {
  const result = text(value, path);
  if (!result) {
    return invalid(path);
  }
  return result;
}
function nullableText(value: unknown, path: string): string | null {
  return value === null ? null : text(value, path);
}
function flag(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") {
    return invalid(path);
  }
  return value;
}
function integer(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    return invalid(path);
  }
  return value;
}
function signedInteger(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    return invalid(path);
  }
  return value;
}
function array<T>(
  value: unknown,
  path: string,
  parse: (entry: unknown, path: string) => T,
): T[] {
  if (!Array.isArray(value)) {
    return invalid(path);
  }
  return value.map((entry: unknown, index: number) =>
    parse(entry, `${path}[${index}]`),
  );
}
function choice<T extends string>(
  value: unknown,
  path: string,
  choices: readonly T[],
): T {
  const result = choices.find((entry) => entry === value);
  return result ?? invalid(path);
}
function season(value: unknown, path: string): Season {
  return choice(value, path, ["spring", "summer", "fall", "winter"]);
}
function qualityPrices(value: unknown, path: string): QualityPrices {
  const rows = array(value, path, integer);
  if (rows.length !== 4) {
    return invalid(path);
  }
  return [
    integer(rows[0], path),
    integer(rows[1], path),
    integer(rows[2], path),
    integer(rows[3], path),
  ];
}
function prices(value: unknown, path: string): PriceMatrix {
  if (!Array.isArray(value) || value.length !== 3) {
    return invalid(path);
  }
  return [
    qualityPrices(value[0], `${path}[0]`),
    qualityPrices(value[1], `${path}[1]`),
    qualityPrices(value[2], `${path}[2]`),
  ];
}
function catchProfile(value: unknown, path: string): FishCatchProfile {
  const data = object(value, path);
  const methodId = choice(data.methodId, `${path}.methodId`, [
    "rod",
    "trap",
    "unrecorded",
  ]);
  const difficulty =
    data.difficulty === null
      ? null
      : integer(data.difficulty, `${path}.difficulty`);
  const motionId =
    data.motionId === null
      ? null
      : choice(data.motionId, `${path}.motionId`, [
          "mixed",
          "dart",
          "smooth",
          "sinker",
          "floater",
        ]);
  const minLengthInches =
    data.minLengthInches === null
      ? null
      : integer(data.minLengthInches, `${path}.minLengthInches`);
  const maxLengthInches =
    data.maxLengthInches === null
      ? null
      : integer(data.maxLengthInches, `${path}.maxLengthInches`);
  const sourceRefs = array(data.sourceRefs, `${path}.sourceRefs`, identity);
  if (
    methodId === "unrecorded"
      ? difficulty !== null ||
        motionId !== null ||
        minLengthInches !== null ||
        maxLengthInches !== null
      : minLengthInches === null ||
        maxLengthInches === null ||
        minLengthInches > maxLengthInches ||
        sourceRefs.length === 0 ||
        (methodId === "rod"
          ? difficulty === null || motionId === null
          : difficulty !== null || motionId !== null)
  ) {
    return invalid(path);
  }
  return {
    methodId,
    difficulty,
    motionId,
    minLengthInches,
    maxLengthInches,
    sourceRefs,
  };
}
function restoration(value: unknown, path: string): FishRestoration | null {
  if (value === null) {
    return null;
  }
  const data = object(value, path);
  const qualities = (
    value: unknown,
    at: string,
  ): readonly [number, number, number, number] => {
    const values = array(value, at, signedInteger);
    if (values.length !== 4) {
      return invalid(at);
    }
    return [
      signedInteger(values[0], at),
      signedInteger(values[1], at),
      signedInteger(values[2], at),
      signedInteger(values[3], at),
    ];
  };
  return {
    energy: qualities(data.energy, `${path}.energy`),
    health: qualities(data.health, `${path}.health`),
  };
}
const specialReasonOrder: readonly HabitatSpecialReason[] = [
  "magic-bait",
  "event",
  "festival",
  "date",
  "position",
  "special-order",
  "other-condition",
  "unsupported",
];
function position(value: unknown, path: string): HabitatPosition | null {
  if (value === null) {
    return null;
  }
  const data = object(value, path);
  const coordinate = (value: unknown, at: string): number => {
    if (typeof value !== "number" || !Number.isSafeInteger(value)) {
      return invalid(at);
    }
    return value;
  };
  const width = integer(data.width, `${path}.width`);
  const height = integer(data.height, `${path}.height`);
  if (width === 0 || height === 0) {
    return invalid(path);
  }
  return {
    x: coordinate(data.x, `${path}.x`),
    y: coordinate(data.y, `${path}.y`),
    width,
    height,
  };
}
function context(value: unknown, path: string): HabitatContext {
  const data = object(value, path);
  const specialReasons = array(
    data.specialReasons,
    `${path}.specialReasons`,
    (value, at) => choice(value, at, specialReasonOrder),
  );
  if (
    specialReasons.some((reason, index) => {
      const previous = specialReasons[index - 1];
      return (
        previous !== undefined &&
        specialReasonOrder.indexOf(reason) <=
          specialReasonOrder.indexOf(previous)
      );
    })
  ) {
    return invalid(`${path}.specialReasons.order`);
  }
  const festivalIds = array(data.festivalIds, `${path}.festivalIds`, identity);
  if (new Set(festivalIds).size !== festivalIds.length) {
    return invalid(`${path}.festivalIds`);
  }
  const days = array(data.days, `${path}.days`, (value, at) => {
    const day = integer(value, at);
    if (day < 1 || day > 28) {
      return invalid(at);
    }
    return day;
  });
  if (
    days.some((day, index) => {
      const previous = days[index - 1];
      return previous !== undefined && day <= previous;
    })
  ) {
    return invalid(`${path}.days.order`);
  }
  const playerPosition = position(
    data.playerPosition,
    `${path}.playerPosition`,
  );
  const bobberPosition = position(
    data.bobberPosition,
    `${path}.bobberPosition`,
  );
  if (
    Boolean(days.length) !== specialReasons.includes("date") ||
    Boolean(playerPosition || bobberPosition) !==
      specialReasons.includes("position") ||
    (festivalIds.length > 0 && !specialReasons.includes("festival"))
  ) {
    return invalid(`${path}.specialReasons`);
  }
  return {
    ruleKey:
      data.ruleKey === null ? null : identity(data.ruleKey, `${path}.ruleKey`),
    minimumFishingLevel:
      data.minimumFishingLevel === null
        ? null
        : integer(data.minimumFishingLevel, `${path}.minimumFishingLevel`),
    specialReasons,
    festivalIds,
    days,
    condition: nullableText(data.condition, `${path}.condition`),
    playerPosition,
    bobberPosition,
  };
}
function habitat(value: unknown, path: string): Habitat {
  const data = object(value, path);
  const capture = object(data.capture, `${path}.capture`);
  const nativeContext = context(data.context, `${path}.context`);
  const magic = flag(data.magic, `${path}.magic`);
  if (
    (capture.method === "rod") !== (nativeContext.ruleKey !== null) ||
    (capture.method === "rod") !==
      (nativeContext.minimumFishingLevel !== null) ||
    magic !== nativeContext.specialReasons.includes("magic-bait") ||
    (Array.isArray(capture.eventIds) &&
      capture.eventIds.length > 0 &&
      !nativeContext.specialReasons.includes("event")) ||
    (capture.weatherId === "unsupported" &&
      !nativeContext.specialReasons.includes("unsupported"))
  ) {
    return invalid(`${path}.context`);
  }
  return {
    id: identity(data.id, `${path}.id`),
    locationId: identity(data.locationId, `${path}.locationId`),
    locationAreaId: nullableText(data.locationAreaId, `${path}.locationAreaId`),
    siteIds: array(data.siteIds, `${path}.siteIds`, identity),
    contentPack: identity(data.contentPack, `${path}.contentPack`),
    location: text(data.location, `${path}.location`),
    seasons: array(data.seasons, `${path}.seasons`, season),
    season: text(data.season, `${path}.season`),
    time: text(data.time, `${path}.time`),
    weather: text(data.weather, `${path}.weather`),
    method: text(data.method, `${path}.method`),
    notes: text(data.notes, `${path}.notes`),
    magic,
    context: nativeContext,
    capture: {
      method: choice(capture.method, `${path}.capture.method`, ["rod", "trap"]),
      times: array(capture.times, `${path}.capture.times`, (entry, at) => {
        if (!Array.isArray(entry) || entry.length !== 2) {
          return invalid(at);
        }
        const start = integer(entry[0], at);
        const end = integer(entry[1], at);
        if (start > end) {
          return invalid(at);
        }
        return [start, end];
      }),
      weatherId: choice(capture.weatherId, `${path}.capture.weatherId`, [
        "all",
        "rain",
        "dry",
        "unsupported",
      ]),
      eventIds: array(capture.eventIds, `${path}.capture.eventIds`, identity),
    },
  };
}
function fish(value: unknown, path: string): Fish {
  const data = object(value, path);
  const icon = nullableText(data.icon, `${path}.icon`);
  if (
    icon !== null &&
    (!/^fish\/(vanilla|modded)\/[A-Za-z0-9_.-]+\.png$/.test(icon) ||
      icon.includes(".."))
  ) {
    return invalid(`${path}.icon`);
  }
  return {
    id: identity(data.id, `${path}.id`),
    name: text(data.name, `${path}.name`),
    en: text(data.en, `${path}.en`),
    contentPack: identity(data.contentPack, `${path}.contentPack`),
    base: integer(data.base, `${path}.base`),
    legendary: flag(data.legendary, `${path}.legendary`),
    icon,
    catchProfile: catchProfile(data.catchProfile, `${path}.catchProfile`),
    restoration: restoration(data.restoration, `${path}.restoration`),
    prices: prices(data.prices, `${path}.prices`),
    riveraPrices: prices(data.riveraPrices, `${path}.riveraPrices`),
    habitats: array(data.habitats, `${path}.habitats`, habitat),
    habitatSeasons: array(
      data.habitatSeasons,
      `${path}.habitatSeasons`,
      season,
    ),
    habitatSeasonText: text(
      data.habitatSeasonText,
      `${path}.habitatSeasonText`,
    ),
    habitatTimeText: text(data.habitatTimeText, `${path}.habitatTimeText`),
    habitatLocationText: text(
      data.habitatLocationText,
      `${path}.habitatLocationText`,
    ),
  };
}
function site(value: unknown, path: string): FishingSite {
  const data = object(value, path);
  const access = object(data.access, `${path}.access`);
  return {
    id: identity(data.id, `${path}.id`),
    name: text(data.name, `${path}.name`),
    locationId: identity(data.locationId, `${path}.locationId`),
    locationAreaId: nullableText(data.locationAreaId, `${path}.locationAreaId`),
    contentPack: identity(data.contentPack, `${path}.contentPack`),
    fishIds: array(data.fishIds, `${path}.fishIds`, identity),
    access: {
      coverage: choice(access.coverage, `${path}.access.coverage`, [
        "known",
        "partial",
        "unknown",
      ]),
      routeText: text(access.routeText, `${path}.access.routeText`),
      requirementsText: text(
        access.requirementsText,
        `${path}.access.requirementsText`,
      ),
      sourceRefs: array(access.sourceRefs, `${path}.access.sourceRefs`, text),
    },
  };
}
function unique<T extends { readonly id: string }>(
  values: readonly T[],
  path: string,
): void {
  if (new Set(values.map((value) => value.id)).size !== values.length) {
    invalid(`${path}.duplicate-id`);
  }
}
function profile(value: unknown, expected: ProfileId): MobileFishProfile {
  const path = `profiles.${expected}`;
  const data = object(value, path);
  const provenance = object(data.provenance, `${path}.provenance`);
  if (data.profile !== expected) {
    return invalid(`${path}.profile`);
  }
  const result: MobileFishProfile = {
    profile: expected,
    provenance: {
      sourceId: identity(provenance.sourceId, `${path}.provenance.sourceId`),
      gameVersion: identity(
        provenance.gameVersion,
        `${path}.provenance.gameVersion`,
      ),
    },
    contentPacks: array(
      data.contentPacks,
      `${path}.contentPacks`,
      (entry, at) => {
        const row = object(entry, at);
        return {
          id: identity(row.id, `${at}.id`),
          label: text(row.label, `${at}.label`),
        };
      },
    ),
    fish: array(data.fish, `${path}.fish`, fish),
    sites: array(data.sites, `${path}.sites`, site),
  };
  unique(result.fish, `${path}.fish`);
  unique(result.sites, `${path}.sites`);
  unique(result.contentPacks, `${path}.contentPacks`);
  const fishById = new Map(result.fish.map((item) => [item.id, item]));
  const siteById = new Map(result.sites.map((item) => [item.id, item]));
  const packs = new Set(result.contentPacks.map((pack) => pack.id));
  for (const item of result.fish) {
    if (!packs.has(item.contentPack)) {
      invalid(`${path}.fish.${item.id}.contentPack`);
    }
    unique(item.habitats, `${path}.fish.${item.id}.habitats`);
    for (const entry of item.habitats) {
      if (!packs.has(entry.contentPack)) {
        invalid(`${path}.habitat.contentPack`);
      }
      if (new Set(entry.siteIds).size !== entry.siteIds.length) {
        invalid(`${path}.habitat.duplicate-siteIds`);
      }
      for (const siteId of entry.siteIds) {
        const site = siteById.get(siteId);
        if (
          !site ||
          !site.fishIds.includes(item.id) ||
          entry.capture.method !== "rod" ||
          site.locationId !== entry.locationId ||
          (entry.locationAreaId !== null &&
            site.locationAreaId !== entry.locationAreaId)
        ) {
          invalid(`${path}.habitat.siteIds`);
        }
      }
    }
  }
  for (const entry of result.sites) {
    if (
      !packs.has(entry.contentPack) ||
      new Set(entry.fishIds).size !== entry.fishIds.length ||
      entry.fishIds.some(
        (id) =>
          !fishById
            .get(id)
            ?.habitats.some((habitat) => habitat.siteIds.includes(entry.id)),
      )
    ) {
      invalid(`${path}.site.references`);
    }
  }
  return result;
}
/** Boundary validation returns a new readonly-shaped current-contract value. */
export function parseMobileFishData(value: unknown): MobileFishData {
  const data = object(value, "data");
  if (Object.keys(data).length !== 1) {
    return invalid("data");
  }
  const profiles = object(data.profiles, "profiles");
  return {
    profiles: {
      vanilla: profile(profiles.vanilla, "vanilla"),
      modded: profile(profiles.modded, "modded"),
    },
  };
}
