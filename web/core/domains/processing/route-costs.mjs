// 煤炭成本按每份原料的实际用量和同批参考煤价调整。
function coalAdjustment(route, coalPrice) {
  const units = route.coalUnits || 0;
  return units * (coalPrice - (route.coalReferencePrice || 0));
}

export function netAfterCoal(route, baseNet, coalPrice) {
  return baseNet - coalAdjustment(route, coalPrice);
}

export function auxiliaryCost(route, baseCost, coalPrice) {
  return baseCost + coalAdjustment(route, coalPrice);
}
