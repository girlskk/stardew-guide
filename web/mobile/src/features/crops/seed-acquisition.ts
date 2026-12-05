import { formatNumber } from "../../../../core/shared/format-number.mjs";
import type { SeedOffer } from "../../../../core/domains/crops/contracts";
import { money } from "./labels";

/** Same gold/range/barter wording for seed and woody-plant purchase routes. */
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
