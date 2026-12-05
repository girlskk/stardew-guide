export const assumptionFields = [
  {
    id: "coalPrice",
    label: "煤炭单价",
    unit: "g／个",
    defaultValue: 250,
    min: 0,
  },
  {
    id: "hayPrice",
    label: "干草单价",
    unit: "g／份",
    defaultValue: 50,
    min: 0,
  },
  {
    id: "dailyLuck",
    label: "平均每日运气",
    unit: "",
    defaultValue: 0,
    min: -0.1,
    max: 0.125,
  },
] as const;

export type AssumptionField = (typeof assumptionFields)[number];
export type PlanningAssumptions = Readonly<
  Record<AssumptionField["id"], number>
>;

export function validAssumption(
  field: AssumptionField,
  value: unknown,
): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= field.min &&
    (!("max" in field) || value <= field.max)
  );
}

export function normalizeAssumptions(value: unknown): PlanningAssumptions {
  const input = asRecord(value);
  const result = {} as Record<AssumptionField["id"], number>;
  for (const field of assumptionFields) {
    const entry = input[field.id];
    result[field.id] = validAssumption(field, entry)
      ? entry
      : field.defaultValue;
  }
  return result;
}

export const fishingStoryEvents = [
  { id: "1056732", label: "威利的河中怪鱼剧情", short: "河中怪鱼" },
  { id: "5553210", label: "莫里斯镇区改造剧情", short: "镇区改造" },
  { id: "69069247", label: "卡米拉小猫鱼剧情", short: "小猫鱼" },
] as const;

export type FishingStoryId = (typeof fishingStoryEvents)[number]["id"];
export type FishingEvents = Readonly<Record<FishingStoryId, boolean>>;

export function normalizeFishingEvents(value: unknown): FishingEvents {
  const input = asRecord(value);
  const result = {} as Record<FishingStoryId, boolean>;
  for (const { id } of fishingStoryEvents) {
    result[id] = input[id] === true;
  }
  return result;
}

function asRecord(value: unknown): Readonly<Record<string, unknown>> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
