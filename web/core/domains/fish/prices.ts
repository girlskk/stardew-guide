/** Shared selection of authoritative Python price matrices, in gold per item.
 * Matrices encode the captured rules, including truncation and Rivera eligibility.
 * Selecting a current condition here must not add another arithmetic formula.
 */
export type QualityIndex = 0 | 1 | 2 | 3;
export type ProfessionIndex = 0 | 1 | 2;
export type QualityPrices = readonly [number, number, number, number];
export type PriceMatrix = readonly [
  QualityPrices,
  QualityPrices,
  QualityPrices,
];
export interface FishPriceFacts {
  readonly prices: PriceMatrix;
  readonly riveraPrices: PriceMatrix;
}
export interface FishPriceConditions {
  readonly profession: ProfessionIndex;
  readonly rivera: boolean;
}
export function selectFishPrice(
  fish: FishPriceFacts,
  conditions: FishPriceConditions,
  quality: QualityIndex,
): number {
  return selectFishQualityPrices(fish, conditions)[quality];
}
export function selectFishQualityPrices(
  fish: FishPriceFacts,
  conditions: FishPriceConditions,
): QualityPrices {
  return (conditions.rivera ? fish.riveraPrices : fish.prices)[
    conditions.profession
  ];
}
