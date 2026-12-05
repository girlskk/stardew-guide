import type {
  Meals,
  MealQuery,
  MealRow,
  Ingredient,
  Variant,
  Attribute,
} from "./planning";
import type { CookingBuff, CookingDuration } from "./catalogue-data";

export interface ActiveMealBuff extends CookingBuff {
  stepId: string;
  sourceItemId: string;
  sourceVariantId: string;
  sourceName: string;
}
export interface MealStep {
  id: string;
  itemId: string;
  variantId: string;
  changes: {
    kind: "added" | "refreshed" | "replaced" | "removed";
    label: string;
    previous: ActiveMealBuff | null;
    current: ActiveMealBuff | null;
  }[];
  name: string;
  actions: { kind: string; resource?: string }[];
}
export interface MealSequence {
  steps: MealStep[];
  activeBuffs: ActiveMealBuff[];
  actions: { label: string; kind: string; sourceName: string }[];
  nominalRecovery: {
    energy: number | null;
    health: number | null;
    energyFull: boolean;
    healthFull: boolean;
  };
}
export function create(adapters: {
  index: (data: Meals) => {
    items: Map<string, Ingredient>;
    sources: Map<string, { id: string; label: string }>;
  };
  variant: (
    data: Meals,
    id: string,
    variantId: string,
  ) => { item: Ingredient; variant: Variant };
  targetAttributes: (data: Meals) => Attribute[];
  targetValue: (
    row: Pick<MealRow, "attributes" | "regen">,
    id: string,
  ) => number;
  jointDuration: (
    buffs: readonly ActiveMealBuff[],
    goalIds: readonly string[],
  ) => CookingDuration;
  sortRows: (
    data: Meals,
    rows: MealRow[],
    table: string,
    sort: MealQuery["sort"],
  ) => MealRow[];
}): {
  findCombinations(data: Meals, query: MealQuery): { rows: MealRow[] };
  variantName(data: Meals, item: Ingredient, facts: Variant): string;
  evaluateSequence(data: Meals, steps: MealRow["sourceSteps"]): MealSequence;
  effectTime(duration: CookingDuration): string;
};
