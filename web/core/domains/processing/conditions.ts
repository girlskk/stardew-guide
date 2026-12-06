import {
  itemPriceConditions,
  type ItemPriceSelection,
} from "../items/price-conditions";
import {
  effectiveProductionEvents,
  type ProductionEventConditions,
} from "./events";

interface ProcessingSelection
  extends ItemPriceSelection, ProductionEventConditions {
  readonly assumptions: { readonly coalPrice: number };
}

export function processingConditions(selection: ProcessingSelection) {
  return {
    ...itemPriceConditions(selection),
    susan: effectiveProductionEvents(selection).susan,
    coalPrice: selection.assumptions.coalPrice,
  };
}

export type ProcessingConditions = ReturnType<typeof processingConditions>;
