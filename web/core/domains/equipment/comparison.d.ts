import type { CompareFacts } from "./comparison-data";
import type { EquipmentStats } from "./contracts";
export function comparisonDifferences(
  records: readonly (CompareFacts & { stats: EquipmentStats })[],
  fieldIds: readonly string[],
): string[];
