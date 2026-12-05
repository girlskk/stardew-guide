import type { WaterSite, WaterFish, siteConditions } from "./water-planning";
export interface SiteScenario extends ReturnType<typeof siteConditions> {
  season: string;
  day: number;
  start: number;
  end: number;
  weather: string;
  level: number;
  depth: number | "all";
  perfect: number;
  bobbers: number;
}
export function combinations(
  site: WaterSite,
  query: SiteScenario,
): (SiteScenario & { depth: number })[];
export function queryRange(
  site: WaterSite,
  query: SiteScenario & { depth: number },
  fishMap: Map<string, WaterFish>,
  visibleIds: Set<string>,
): {
  listed: WaterFish[];
  coverageCount: number;
  value: {
    raw: number | null;
    smoked: number | null;
    best: number | null;
    modeledMinutes: number;
    minutes: number;
    rows: { fish: WaterFish; p: number }[];
    excluded: { entry: { issueCodes: string[]; issues: string[] } }[];
    intervals: { time: number; timeEnd: number; raw: number | null }[];
  };
};
