import type { FishLegendaryFilter } from "../../../../core/domains/fish/legendary";

export const fishLegendaryOptions = [
  { value: "all", label: "全部" },
  { value: "legendary", label: "传说鱼" },
  { value: "normal", label: "非传说鱼" },
] as const satisfies readonly { value: FishLegendaryFilter; label: string }[];
