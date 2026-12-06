/** 按原生单精度次序应用职业和事件倍率，输入基价已包含品质调整。 */
export function itemSalePrice(item, conditions) {
  let multiplier = Math.fround(1);
  if (conditions.rancher && item.rancherEligible) {
    multiplier = Math.fround(multiplier * Math.fround(1.2));
  }
  if (conditions.artisan && item.category === -26) {
    multiplier = Math.fround(multiplier * Math.fround(1.4));
  }
  if (item.category === -4) {
    const bonus =
      conditions.fishingProfession === 2
        ? 1.5
        : conditions.fishingProfession === 1
          ? 1.25
          : 1;
    multiplier = Math.fround(multiplier * Math.fround(bonus));
  }
  if (conditions.tiller && [-75, -80, -79].includes(item.category)) {
    multiplier = Math.fround(multiplier * Math.fround(1.1));
  }
  if (conditions.tapper && item.category === -27) {
    multiplier = Math.fround(multiplier * Math.fround(1.25));
  }
  if (conditions.blacksmith && item.isBar) {
    multiplier = Math.fround(multiplier * Math.fround(1.5));
  }
  if (conditions.gemologist && [-2, -12].includes(item.category)) {
    multiplier = Math.fround(multiplier * Math.fround(1.3));
  }
  if (conditions.bearKnowledge && ["296", "410"].includes(item.id)) {
    multiplier = Math.fround(multiplier * 3);
  }
  if (conditions.artifactGuide && item.type === "Arch") {
    multiplier = Math.fround(multiplier * 3);
  }
  return Math.floor(Math.fround(Math.max(0, item.salePrice) * multiplier));
}
