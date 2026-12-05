import bundledCounts from "@mobile-data/catalogue-counts.json";
import {
  type CatalogueCounts,
  selectCatalogueCounts,
} from "../features/catalogue/counts";
const index = bundledCounts as CatalogueCounts;
if (
  Object.keys(index).sort().join() !== "categoryIds,contentPacks,rows" ||
  !Array.isArray(index.categoryIds) ||
  !Array.isArray(index.contentPacks) ||
  !Array.isArray(index.rows)
) {
  throw new Error("首页分类数量资料不完整");
}
export const catalogueContentPacks = index.contentPacks;
export const catalogueCountsFor = (selectedMods: readonly string[]) =>
  selectCatalogueCounts(index, selectedMods);
