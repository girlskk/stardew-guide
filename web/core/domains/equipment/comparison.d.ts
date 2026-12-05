import type { CompareFacts } from "./comparison-data";
import type { EquipmentStats } from "./contracts";
export function comparisonDifferences(
  rows: readonly {
    kind: "item";
    record: CompareFacts & { stats: EquipmentStats };
  }[],
  columns: readonly { id: string }[],
): string[];
