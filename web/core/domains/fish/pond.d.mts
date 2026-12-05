import type { PondFish, WaterConditions } from "./water-planning";
export function population(fish: PondFish, requested: number): number;
export function economy(
  fish: PondFish,
  population: number,
  conditions: WaterConditions,
): PondFish & {
  population: number;
  roeMean: number;
  roeRawIncome: number;
  roeIncome: number;
  materialIncome: number;
  rawIncome: number;
  income: number;
  gain: number;
  processing: number;
  spawn: number;
  hasRoe: boolean;
};
export function materials(
  fish: PondFish,
  population: number,
  conditions: WaterConditions,
): {
  id: string;
  product: string;
  roe: boolean;
  minimum: number;
  chance: number;
  mean: number;
  fullMean: number;
  wait: number;
  quantityMean: number | null;
  quantityMin: number | null;
  quantityMax: number | null;
  extra: boolean;
  statusCode: string;
}[];
export function salePrice(
  value: {
    id: string;
    salePrice: number;
    category: number | null;
    type: string | null;
    rancherEligible: boolean;
    isBar: boolean;
  },
  conditions: WaterConditions,
): number;
