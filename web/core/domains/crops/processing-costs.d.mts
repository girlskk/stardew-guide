import type { Harvest, PlanItem, Route } from "./planning-contracts";
export function harvest(
  plan: PlanItem[],
  routes: Record<string, Route[]>,
  conditions: { selectedMethods: Set<string>; coalPrice: number },
): Harvest | null;
