import type { ItemPriceConditions } from "./price-conditions";

export function itemSalePrice(
  item: {
    id: string;
    salePrice: number;
    category: number | null;
    type: string | null;
    rancherEligible: boolean;
    isBar: boolean;
  },
  conditions: Partial<ItemPriceConditions>,
): number;
