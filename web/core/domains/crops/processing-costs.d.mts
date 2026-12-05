import type { Harvest, PlanItem, Route } from "./planning-contracts";
export function harvest(
  plan: PlanItem[],
  routes: Record<string, Route[]>,
  conditions: { selectedMethods: Set<string>; coalPrice: number },
): Harvest | null;
export function net(
  route: { coalUnits: number; coalReferencePrice: number },
  base: number,
  coalPrice: number,
): number;
export function auxiliaryCost(
  route: { coalUnits: number; coalReferencePrice: number },
  base: number,
  coalPrice: number,
): number;
