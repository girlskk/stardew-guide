import { harvest, net } from "./processing-costs.mjs";
import { formatNumber } from "../../shared/format-number.mjs";
import { growthCalendar, professionMethods } from "./planting-model.mjs";
import type { PlantingSettings } from "./contracts";
import type { ProfessionSelections } from "../professions/catalogue";
import { cropConditions } from "./catalogue";
import { isPlanningProduceType } from "./produce-types";
import {
  seasons,
  type Payload,
  type Plant,
  type Season,
  type Scene,
  type Place,
  type HarvestType,
  type Mode,
  type Profile,
  type PlanningRow,
  type RowValue,
  type Harvest,
  type PlanItem,
  type WoodyProduction,
  type Route,
} from "./planning-contracts";

export const seasonNames: Record<Season, string> = {
  spring: "春",
  summer: "夏",
  fall: "秋",
  winter: "冬",
};
function required<T>(value: T | undefined, label: string): T {
  if (value === undefined) {
    throw new Error("缺少种植规划资料：" + label);
  }
  return value;
}
export function seasonAfter(start: Season, offset: number): Season {
  return required(seasons[(seasons.indexOf(start) + offset) % 4], "季节");
}

export function seasonOffset(start: Season, end: Season): number {
  return (
    (seasons.indexOf(end) - seasons.indexOf(start) + seasons.length) %
    seasons.length
  );
}

export function seasonLabel(start: Season, offset: number): string {
  const nextYear = seasons.indexOf(start) + offset >= seasons.length;
  return (
    (nextYear ? "次年" : "") + seasonNames[seasonAfter(start, offset)] + "季"
  );
}

const fact = (key: string, label: string, text: string): RowValue => ({
  key,
  label,
  text,
});
function amount(
  key: string,
  label: string,
  value: number | null,
  unit: string,
) {
  const text = formatNumber(value);
  return fact(key, label, value === null ? text : text + unit);
}
const money = (
  key: string,
  label: string,
  amountG: number | null,
  unit = " g",
): RowValue => ({ key, label, amountG, unit });
const dateLabel = (start: Season, day: number) =>
  seasonLabel(start, Math.floor((day - 1) / 28)) +
  " " +
  (((day - 1) % 28) + 1) +
  " 日";

export interface DateInput {
  season: Season;
  day: number;
  endSeason: Season;
  place: Place;
}
export function plantingDates(
  plant: Pick<Plant, "outdoor" | "locations" | "seasons">,
  days: number,
  regrow: number,
  q: DateInput,
) {
  if (!Number.isInteger(q.day) || q.day < 1 || q.day > 28) {
    throw new RangeError("播种日期须为 1–28 日");
  }
  if (!seasons.includes(q.season) || !seasons.includes(q.endSeason)) {
    throw new RangeError("播种季与截止季须为春、夏、秋或冬");
  }
  if (!Number.isInteger(days) || days < 1) {
    throw new RangeError("首次成熟天数须为正整数");
  }

  const endOffset = seasonOffset(q.season, q.endSeason);
  const allowed = (season: Season) =>
    q.place === "outdoor"
      ? plant.outdoor && plant.seasons.includes(season)
      : plant.locations.includes(q.place);
  const growingSeasons = seasons.map((_, offset) =>
    allowed(seasonAfter(q.season, offset)),
  );
  const suitableDays = growingSeasons
    .slice(0, endOffset + 1)
    .reduce(
      (total, grows, offset) =>
        total + (grows ? (offset === 0 ? 29 - q.day : 28) : 0),
      0,
    );
  // Once a crop dies, a later growing season only contributes to the period's day count.
  const firstUnsuitable = growingSeasons.indexOf(false);
  const dates: number[] = [];
  if (firstUnsuitable === 0) {
    return {
      dates,
      suitableDays,
      seeds: 0,
      earliest: null,
      reason: "播种季节或地点不适用",
    };
  }

  const first = q.day + days;
  const lastGrowingDay = firstUnsuitable < 0 ? Infinity : firstUnsuitable * 28;
  if (first > lastGrowingDay) {
    return {
      dates,
      suitableDays,
      seeds: 1,
      earliest: null,
      reason: "遇到不适生季，植株无法在此地点成熟",
    };
  }
  const last = Math.min((endOffset + 1) * 28, lastGrowingDay);
  for (let date = first; date <= last; date += regrow > 0 ? regrow : days) {
    dates.push(date);
  }
  return {
    dates,
    suitableDays,
    seeds: regrow > 0 ? 1 : Math.max(1, dates.length),
    earliest: first,
    reason: dates.length
      ? ""
      : "最早" + dateLabel(q.season, first) + "收获，超过本次截止日",
  };
}

export interface Conditions {
  mods: readonly string[];
  professions: ProfessionSelections;
  bear: boolean;
  susan: boolean;
  soil: PlantingSettings;
  coal: number;
}
export type PlantingScenario = {
  devices: readonly string[];
} & (
  | { date: DateInput; scene?: never; season?: never }
  | { date: null; scene: "woody"; season: Season | "all"; place: Place }
  | { date: null; scene: Exclude<Scene, "woody">; season: Season | "all" }
);
interface PlantingFilters {
  harvestType?: HarvestType | "all";
  search: string;
  packs: readonly string[] | null;
  types: readonly string[] | null;
  kinds?: readonly string[] | null;
}
export type PlantingSort =
  | "name"
  | "rank"
  | "sale"
  | "daily"
  | "harvests"
  | "processed"
  | "days"
  | "cask-gain";
type CalculatedRow = PlanningRow & { searchTerms: readonly string[] };

export const calendarColumns = [
  "产季",
  "直卖售价",
  "加工增值",
  "可收获次数",
] as const;
function calendarFields(
  productionSeasons: Season[],
  count: number | null,
  sale: number | null,
  profit: number | null,
): RowValue[] {
  return [
    { key: "seasons", label: calendarColumns[0], seasons: productionSeasons },
    money("sale", calendarColumns[1], sale, " g／份"),
    money("net", calendarColumns[2], profit, " g／格"),
    amount("harvests", calendarColumns[3], count, " 次"),
  ];
}

/** Offer filters only for content actually represented among annual crops in this scope. */
function planningMembers(payload: Payload, mods: readonly string[]) {
  const active = payload.profiles[mods.length ? "modded" : "vanilla"];
  const alternateRules = mods.length
    ? payload.annualAlternatives.filter((a) => !mods.includes(a.withoutPack))
    : [];
  const replacements = new Set(alternateRules.map((a) => a.seedId));
  const base = Object.values(active.plants).filter(
    (p) =>
      (p.pack === "V" || mods.includes(p.pack)) && !replacements.has(p.seedId),
  );
  const alternate = Object.values(payload.profiles.vanilla.plants).filter((p) =>
    alternateRules.some((a) => a.seedId === p.seedId && a.ruleId === p.ruleId),
  );
  return { base, alternate };
}
const plantingKinds: Plant["kind"][] = ["crop", "fruit-tree", "bush"];

export function plantingFilterChoices(
  plants: readonly Plant[],
  mods: readonly string[],
) {
  const sources = new Set(plants.map((p) => p.pack));
  const kinds = new Set(plants.map((p) => p.kind));
  return {
    sources: ["V", ...mods].filter((pack) => sources.has(pack)),
    kinds: plantingKinds.filter((kind) => kinds.has(kind)),
    types: [...new Set(plants.flatMap((p) => p.types))].filter(
      isPlanningProduceType,
    ),
  };
}
export function calendarFilterChoices(
  payload: Payload,
  mods: readonly string[],
) {
  const { base, alternate } = planningMembers(payload, mods);
  const crops = [...base, ...alternate].filter((p) => p.kind === "crop");
  const choices = plantingFilterChoices(crops, mods);
  return {
    sources: choices.sources,
    kinds: plantingKinds,
    types: choices.types,
  };
}
function createContext(profile: Profile, c: Conditions, mode: Mode) {
  const allows = (pack: string | undefined) =>
    !pack || pack === "V" || c.mods.includes(pack);
  const resolved = professionMethods(profile.methods, {
    farmingMode: mode,
    bearKnowledge: c.bear,
    susan: c.susan,
  });
  const routes: Record<string, Route[]> = {};
  for (const [id, list] of Object.entries(resolved.selectionRoutes)) {
    routes[id] = list.filter(
      (r) =>
        r.contentPacks.every(allows) &&
        r.machines.every((m) => allows(profile.machinePacks[m])),
    );
  }
  return { profile, resolved, routes, allows };
}
export function plantingChoices(payload: Payload, c: Conditions) {
  const p = payload.profiles[c.mods.length ? "modded" : "vanilla"];
  return p.methods.selectionDevices.filter((d) =>
    d.machines.every(
      (m) =>
        !p.machinePacks[m] ||
        p.machinePacks[m] === "V" ||
        c.mods.includes(p.machinePacks[m] ?? "V"),
    ),
  );
}
function woodyProductionDays(rules: readonly WoodyProduction[]): string {
  const days = Array.from(
    new Set(
      rules.flatMap(
        (r) =>
          r.dates ??
          (r.intervalDays === 1
            ? Array.from({ length: 28 }, (_, i) => i + 1)
            : []),
      ),
    ),
  ).sort((a, b) => a - b);
  const first = days[0];
  if (first === undefined) {
    return "未明确";
  }
  if (days.length > 1 && days.every((day, i) => day === first + i)) {
    return first === 1 && days.at(-1) === 28
      ? "产季每日"
      : "产季 " + first + "–" + days.at(-1) + " 日";
  }
  return "产季 " + days.join("、") + " 日";
}

const yearDays = seasons.length * 28;

function annualProfit(
  key: string,
  label: string,
  value: number | null,
): RowValue {
  return {
    key,
    label,
    amountG: value,
    unit: " g／年",
    dailyG: value === null ? null : value / yearDays,
  };
}

function woodyRules(rules: readonly WoodyProduction[], place: Place) {
  // The recorded fruit trees and shrubs in season-free locations keep their
  // harvest dates and drop order. Only the seasonal gate is skipped.
  return place === "outdoor"
    ? rules
    : rules.map((rule) => ({ ...rule, seasons: [...seasons] }));
}

/** Collect a mature plant whenever it produces, trying rules in native order. */
function woodyYear(
  rules: readonly WoodyProduction[],
  plan: readonly PlanItem[],
) {
  const totals = new Map<string, number>();
  let harvests = 0;
  if (rules.some((r) => r.dates === null && r.intervalDays !== 1)) {
    return { harvests: null, plan: null };
  }
  let knownAmounts = true;
  for (const season of seasons) {
    const active = rules.filter((r) => r.seasons.includes(season));
    for (let day = 1; day <= 28; day++) {
      let remaining = 1;
      for (const r of active) {
        if (r.dates && !r.dates.includes(day)) {
          continue;
        }
        const chance = r.chance * remaining;
        if (!chance) {
          continue;
        }
        remaining -= chance;
        harvests += chance;
        const id = r.itemIds[0];
        if (
          !id ||
          r.itemIds.length !== 1 ||
          r.minCount === null ||
          r.maxCount === null
        ) {
          knownAmounts = false;
          continue;
        }
        const expected = (chance * (r.minCount + r.maxCount)) / 2;
        totals.set(id, (totals.get(id) ?? 0) + expected);
      }
    }
  }
  const amounts = plan
    .filter((item) => totals.has(item.item))
    .map((item) => ({ ...item, amount: totals.get(item.item) ?? 0 }));
  return {
    harvests,
    plan: knownAmounts && amounts.length === totals.size ? amounts : null,
  };
}

function plantingWindow(
  plant: Plant,
  days: number,
  regrow: number,
  window: DateInput,
  best: Harvest | null,
  retainCrop: boolean,
) {
  const calendar = plantingDates(plant, days, regrow, window);
  let count = calendar.dates.length;
  if (
    retainCrop &&
    regrow <= 0 &&
    best &&
    plant.cost !== null &&
    best.perHarvest <= plant.cost
  ) {
    count = 0;
  }
  const seeds = retainCrop && regrow <= 0 ? 1 + count : calendar.seeds;
  const gold =
    seeds > 0 && best && plant.cost !== null
      ? count * best.perHarvest - seeds * plant.cost
      : null;
  const daily =
    gold !== null && calendar.suitableDays > 0
      ? gold / calendar.suitableDays
      : null;
  return { calendar, count, gold, daily };
}

function occupation(c: Conditions): Mode {
  const f = c.professions.farming;
  if (f.level5 === "0") {
    return "rancher";
  }
  if (f.level5 === "1") {
    return f.level10 === "4" ? "artisan" : "nonartisan";
  }
  return "none";
}
export function plantingRows(
  payload: Payload,
  c: Conditions,
  q: PlantingScenario,
): CalculatedRow[] {
  const mode = occupation(c);
  const p = payload.profiles[c.mods.length ? "modded" : "vanilla"];
  const context = createContext(p, c, mode);
  const allowed = context.allows;
  const selected = new Set(q.devices);
  const processingOnly = new Set(q.devices.filter((id) => id !== "raw"));
  const vanilla = payload.profiles.vanilla;
  const { base, alternate } = planningMembers(payload, c.mods);
  const vanillaContext = alternate.length
    ? createContext(vanilla, c, mode)
    : null;
  const rows: CalculatedRow[] = [];
  const checkSeason = (plant: Plant) =>
    q.season === "all" ||
    (q.season !== undefined && plant.seasons.includes(q.season));
  const add = (
    plant: Plant,
    id: string,
    name: string,
    primary: RowValue[],
    details: RowValue[],
    rank: number | null,
    rest: Partial<PlanningRow> = {},
    searchTerms: readonly string[] = [],
  ) => {
    rows.push({
      plant,
      id,
      name,
      searchTerms,
      primary,
      details,
      rank,
      processed: null,
      daily: null,
      suitableDays: null,
      days: null,
      caskGain: null,
      sale: null,
      first: null,
      harvests: null,
      status: "ready",
      ...rest,
    });
  };
  if (q.scene === "aging") {
    const visiblePlants = new Map(
      [...base, ...alternate].map((plant) => [plant.id, plant]),
    );
    const alternateIds = new Set(alternate.map((plant) => plant.id));
    const nativeRoutes = alternateIds.size
      ? Object.entries(vanilla.aging).filter(([, route]) =>
          alternateIds.has(route.plantingId),
        )
      : [];
    const activeRoutes = Object.entries(p.aging).filter(([, route]) =>
      route.contentPacks.every(allowed),
    );
    for (const [id, a] of new Map([...nativeRoutes, ...activeRoutes])) {
      const plant = visiblePlants.get(a.plantingId);
      if (
        !plant ||
        plant.itemId !== a.itemId ||
        !allowed(plant.pack) ||
        !checkSeason(plant)
      ) {
        continue;
      }
      const val =
        (c.bear ? a.values["bear:" + mode] : undefined) ??
        required(a.values[mode], "陈酿职业价格");
      const v = { ...val, ...(c.susan ? val.eventValues?.susan : {}) };
      // Source gain/day is for the whole upstream batch; each final item occupies a cask.
      const gainPerCaskDay = v.extraPerCaskDay / a.caskCount;
      const caskGain = gainPerCaskDay * a.days;
      add(
        plant,
        id,
        a.name,
        [
          money("increase", "每木桶日增益", gainPerCaskDay, "g"),
          amount("days", "额外占桶天数", a.days, " 天"),
          money("cask-gain", "每桶完成增值", caskGain, "g"),
        ],
        [
          fact("route", "陈酿路线", a.path),
          amount("qty", "每批主原料", a.rawCount, " 份"),
          money("sale", "整批成品售价", v.gross),
          money(
            "return",
            "扣辅料净回款",
            net(a, v.perRaw, c.coal),
            " g／份主料",
          ),
        ],
        gainPerCaskDay,
        { days: a.days, caskGain },
        [a.path],
      );
    }
  } else {
    for (const plant of [...base, ...alternate]) {
      if (!allowed(plant.pack)) {
        continue;
      }
      const alt = alternate.includes(plant);
      const source = alt ? vanilla : p;
      const ctx = alt && vanillaContext ? vanillaContext : context;
      const title =
        plant.name + (plant.ruleId === "early-harvest" ? "（提前收获）" : "");
      const acquisition = [
        fact("seed", "种苗", plant.seedName),
        ...(!q.date
          ? [
              fact("source", "种苗获取", plant.acquisition),
              fact(
                "pack",
                "内容来源",
                plant.pack === "V" ? "原版" : plant.pack,
              ),
            ]
          : []),
      ];
      const plan = required(ctx.resolved.selectionPlans[plant.id], plant.id);
      const sale =
        plan.find((output) => output.item === plant.itemId)?.raw ?? null;
      if (q.scene === "woody") {
        const nativeRules = (source.woodyProduction[plant.id] ?? []).filter(
          (rule) => rule.requires.every(allowed),
        );
        const rules = woodyRules(nativeRules, q.place);
        const productionSeasons = seasons.filter((season) =>
          rules.some((rule) => rule.seasons.includes(season)),
        );
        if (
          !productionSeasons.length ||
          (q.season !== "all" && !productionSeasons.includes(q.season))
        ) {
          continue;
        }
        const { harvests, plan: annualPlan } = woodyYear(rules, plan);
        const direct =
          annualPlan?.reduce(
            (total, item) => total + item.amount * item.raw,
            0,
          ) ?? null;
        const processing = annualPlan?.length
          ? harvest(annualPlan, ctx.routes, {
              selectedMethods: processingOnly,
              coalPrice: c.coal,
            })
          : null;
        const processed = processing?.perHarvest ?? null;
        add(
          plant,
          plant.id,
          title,
          [
            { key: "seasons", label: "产季", seasons: productionSeasons },
            money("sale", "直卖售价", sale, " g／份"),
            annualProfit("direct", "直卖利润", direct),
            annualProfit("processed", "加工增值", processed),
            amount("harvests", "可收获次数", harvests, "次"),
          ],
          [
            fact("seed", "种苗", plant.seedName),
            fact("production", "产出日", woodyProductionDays(rules)),
            ...(processing
              ? [
                  fact("steps", "加工时间", processing.time),
                  fact("result", "各产物去向", processing.path),
                ]
              : []),
          ],
          direct,
          { harvests, sale, processed },
        );
        continue;
      }
      if (q.scene === "honey") {
        const h = source.honey[plant.id];
        if (!h || !checkSeason(plant)) {
          continue;
        }
        const v =
          (c.bear ? h.values["bear:" + mode] : undefined) ??
          required(h.values[mode], "花蜜职业价格");
        add(
          plant,
          plant.id,
          title,
          [
            money("daily", "蜂房日均", v.sale / 4, "g"),
            money("sale", "蜂蜜售价", v.sale, " g／批"),
          ],
          [
            ...acquisition,
            fact("honey", "花蜜", h.honeyName),
            money(
              "wild-sale",
              "野蜂蜜售价",
              source.wildHoneySaleByMode[mode],
              " g／批",
            ),
            money("base", "花的基础价", h.base),
            fact(
              "extra",
              "额外副产物",
              h.extraPacks.every(allowed) ? v.extra : "无已选来源副产物",
            ),
            fact(
              "seasons",
              "花源适应季",
              plant.seasons.map((s) => seasonNames[s]).join("、"),
            ),
          ],
          v.sale / 4,
          { sale: v.sale },
          [h.honeyName],
        );
        continue;
      }
      if (q.date && plant.kind !== "crop") {
        add(
          plant,
          plant.id,
          title,
          calendarFields(plant.seasons, null, sale, null),
          [
            ...acquisition,
            fact("route", "采用方式", "—"),
            money("daily", "日均收益", null, "g"),
            fact("first", "首次收获", "需核对植株生长及首次产出条件"),
            fact(
              "basis",
              "经营参考",
              "成熟植株在各地点的年利润见“果树与灌木”。首次栽种还需达到成熟和首次产出的条件。",
            ),
          ],
          null,
          { sale, status: "unknown" },
        );
        continue;
      }
      const transitionStart =
        q.scene === "transition"
          ? (q.season === "all" ? seasons : [q.season]).find((s) =>
              source.transition[s].includes(plant.id),
            )
          : undefined;
      if (q.scene === "transition" && transitionStart === undefined) {
        continue;
      }
      const window: DateInput | null =
        q.date ??
        (transitionStart
          ? {
              season: transitionStart,
              day: 1,
              endSeason: transitionStart,
              place: "outdoor",
            }
          : null);
      const routes = alt ? { ...ctx.routes, ...context.routes } : ctx.routes;
      const best = harvest(plan, routes, {
        selectedMethods: selected,
        coalPrice: c.coal,
      });
      const g =
        window && plant.kind === "crop"
          ? growthCalendar(source.methods, plant.id, {
              agriculturist: cropConditions(c.professions).agriculturist,
              fertilizer:
                source.fertilizers.find((f) => f.id === c.soil.fertilizerId)
                  ?.speedScenarioId ?? "none",
              paddyWatered:
                window.place === "outdoor" &&
                plant.care?.isPaddy === true &&
                c.soil.paddyWatered,
            })
          : null;
      const detail = [
        ...acquisition,
        amount("maturity", "初熟", g?.days ?? plant.growth, " 天"),
        ...(q.date
          ? [
              fact(
                "regrowth",
                "复收",
                plant.regrow > 0 ? plant.regrow + " 天" : "单收",
              ),
            ]
          : []),
        amount("qty", "期望产量", plant.amount, " 份／次"),
      ];
      const route = best
        ? [
            ...new Set(
              best.selections.map((s) =>
                s.machines.length
                  ? s.machines
                      .map((id) => context.resolved.machineNames[id] ?? id)
                      .join(" → ")
                  : "直卖",
              ),
            ),
          ].join("、")
        : "无适用方式";
      if (q.scene === "transition" && window) {
        const harvestType = g ? (g.regrow > 0 ? "repeat" : "single") : null;
        const result = g
          ? plantingWindow(plant, g.days, g.regrow, window, best, true)
          : null;
        const usable = result !== null && result.count > 0 && best;
        const chosenRoute = usable
          ? route
          : result && !result.count
            ? "留株过季"
            : "未明确";
        add(
          plant,
          plant.id,
          title,
          [
            { key: "seasons", label: "产季", seasons: plant.seasons },
            fact(
              "harvest-type",
              "收获类型",
              harvestType === "repeat"
                ? "复收"
                : harvestType === "single"
                  ? "单收"
                  : "未明确",
            ),
            money("sale", "直卖售价", sale, " g／份"),
            money("net", "加工增值", result?.gold ?? null, " g／格"),
          ],
          [
            fact("route", "采用方式", chosenRoute),
            money("daily", "日均收益", result?.daily ?? null, "g"),
          ],
          result?.gold ?? null,
          {
            ...(harvestType && { harvestType }),
            sale,
            daily: result?.daily ?? null,
            harvests: result?.count ?? null,
          },
          [chosenRoute],
        );
        continue;
      }
      if (q.date && g) {
        const window = q.date;
        const {
          calendar: date,
          count: counts,
          gold,
          daily,
        } = plantingWindow(plant, g.days, g.regrow, window, best, false);
        add(
          plant,
          plant.id,
          title,
          calendarFields(plant.seasons, counts, sale, gold),
          [
            fact("route", "采用方式", counts && best ? route : "—"),
            money("daily", "日均收益", daily, "g"),
            fact(
              "first",
              "首次收获",
              date.earliest === null
                ? "无法成熟"
                : dateLabel(window.season, date.earliest),
            ),
            ...(date.reason ? [fact("state", "条件判定", date.reason)] : []),
            ...detail,
            amount("suitable-days", "适生天数", date.suitableDays, " 天"),
          ],
          gold,
          {
            first: date.earliest,
            daily,
            suitableDays: date.suitableDays,
            harvests: counts,
            sale,
            status: counts ? "ready" : "excluded",
          },
          counts && best ? [route] : [],
        );
      }
      const row = rows.at(-1);
      if (!row || row.plant !== plant) {
        continue;
      }
      if (best) {
        row.details.push(
          fact("steps", "加工时间", best.time),
          fact("result", "各产物去向", best.path),
        );
      }
    }
  }
  return rows;
}

export function sortPlantingRows(
  rows: readonly CalculatedRow[],
  sort: PlantingSort,
) {
  const compare = (a: number | null, b: number | null, asc = false) =>
    a === null ? (b === null ? 0 : 1) : b === null ? -1 : asc ? a - b : b - a;
  const sortField = sort === "cask-gain" ? "caskGain" : sort;
  const ascending = sortField === "days";
  return [...rows].sort((a, b) => {
    const metric =
      sortField === "name" ? 0 : compare(a[sortField], b[sortField], ascending);
    return (
      metric ||
      a.name.localeCompare(b.name, "zh-CN") ||
      a.id.localeCompare(b.id)
    );
  });
}

const searchableRows = new WeakMap<CalculatedRow, string>();
export function filterPlantingRows(
  rows: CalculatedRow[],
  { search, packs, types, kinds, harvestType = "all" }: PlantingFilters,
) {
  if (!search && !packs && !types && !kinds && harvestType === "all") {
    return rows;
  }
  const needle = search.toLocaleLowerCase();
  return rows.filter((row) => {
    const plant = row.plant;
    if (harvestType !== "all" && row.harvestType !== harvestType) {
      return false;
    }
    if (packs && !packs.includes(plant.pack)) {
      return false;
    }
    if (kinds && !kinds.includes(plant.kind)) {
      return false;
    }
    if (types && !plant.types.some((type) => types.includes(type))) {
      return false;
    }
    if (!needle) {
      return true;
    }
    let text = searchableRows.get(row);
    if (text === undefined) {
      const values = row.primary.map((field) => {
        if ("text" in field) {
          return field.text;
        }
        if ("seasons" in field) {
          return field.seasons.map((season) => seasonNames[season]).join("、");
        }
        const value = formatNumber(field.amountG);
        return field.amountG === null ? value : value + field.unit;
      });
      text = [
        row.name,
        row.plant.name,
        row.plant.seedName,
        ...row.searchTerms,
        ...values,
      ]
        .join(" ")
        .toLocaleLowerCase();
      searchableRows.set(row, text);
    }
    return text.includes(needle);
  });
}
