/**
 * 共用逻辑从 Python 提供的权威售价矩阵中选值，单位为金币/件。
 * 矩阵包含经采集的游戏规则，例如截断取整和 Rivera 适用条件。
 * 根据当前条件直接选值，计算统一由矩阵生产者负责。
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
