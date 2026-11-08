import bundledCounts from "@mobile-data/catalogue-counts.json";
import {
  parseCatalogueCounts,
  selectCatalogueCounts,
} from "../features/catalogue/counts";
const index = parseCatalogueCounts(bundledCounts as unknown);
export const catalogueCountsFor = (selectedMods: readonly string[]) =>
  selectCatalogueCounts(index, selectedMods);
