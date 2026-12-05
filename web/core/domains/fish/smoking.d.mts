import type { WaterFish } from "./water-planning";
export function project(
  fish: readonly WaterFish[],
  qualities: readonly number[],
  conditions: {
    profession: number;
    artisan: boolean;
    rivera: boolean;
    coalPrice: number;
  },
): (WaterFish & {
  quality: number;
  raw: number;
  smoked: number;
  net: number;
  gain: number;
})[];
