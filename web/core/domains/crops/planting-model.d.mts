import type {
  Calendar,
  Growth,
  Harvest,
  Methods,
  Mode,
  Season,
  Variant,
} from "./planning-contracts";
export function professionMethods(
  data: Methods,
  conditions: { farmingMode: Mode; bearKnowledge: boolean; susan: boolean },
): Methods & Variant;
export function growthCalendar(
  data: Methods,
  seed: string,
  conditions: {
    agriculturist: boolean;
    fertilizer?: string;
    paddyWatered?: boolean;
  },
): Growth;
export function seasonalCalendar(
  growth: Growth,
  seasons: Season[],
  query: {
    season: Season | "all";
    startDay: number;
    mode: "new-each-season" | "continuous-regrowth";
  },
): Calendar | null;
export function seasonalResult(
  harvest: Harvest | null,
  calendar: Calendar,
): { net: number | null; daily: number | null } | null;
export function stableGrowthResult(
  growth: Growth,
  harvest: Harvest | null,
): Growth & { stableNet: number | null };
