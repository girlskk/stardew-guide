export type FishLegendaryFilter = "all" | "legendary" | "normal";

export function matchesFishLegendary(
  legendary: boolean,
  filter: FishLegendaryFilter,
): boolean {
  return filter === "all" || legendary === (filter === "legendary");
}
