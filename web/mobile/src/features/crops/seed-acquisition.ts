import { formatNumber } from "../../../../core/shared/format-number.mjs";
import type { SeedOffer } from "../../../../core/domains/crops/contracts";
import { money } from "./labels";

/** 种子和木本植物的购买路线共用金币价格、范围及以物易物的措辞。 */
export function seedOfferCost(offer: SeedOffer): string {
  if (offer.kind === "trade") {
    return offer.trade
      ? `${offer.trade.name} × ${formatNumber(offer.trade.amount, 3)}`
      : "兑换代价未明确";
  }
  if (offer.priceRange) {
    return `${money(offer.priceRange[0])}–${money(offer.priceRange[1])} g`;
  }
  return offer.price === null ? "报价未明确" : `${money(offer.price)} g`;
}
