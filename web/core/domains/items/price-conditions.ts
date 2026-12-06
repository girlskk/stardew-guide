import type { ProfessionSelections } from "../professions/catalogue";

export interface ItemPriceSelection {
  readonly professions: ProfessionSelections;
  readonly bearKnowledge: boolean;
  readonly artifactBook: boolean;
}

export function fishingProfessionIndex(
  fishing: ProfessionSelections["fishing"],
): 0 | 1 | 2 {
  return fishing.level10 === "8" ? 2 : fishing.level5 === "6" ? 1 : 0;
}

export function itemPriceConditions(selection: ItemPriceSelection) {
  const { farming, fishing, foraging, mining } = selection.professions;
  return {
    fishingProfession: fishingProfessionIndex(fishing),
    artisan: farming.level10 === "4",
    rancher: farming.level5 === "0",
    tiller: farming.level5 === "1",
    tapper: foraging.level10 === "15",
    blacksmith: mining.level10 === "20",
    gemologist: mining.level10 === "23",
    bearKnowledge: selection.bearKnowledge,
    artifactGuide: selection.artifactBook,
  };
}

export type ItemPriceConditions = ReturnType<typeof itemPriceConditions>;
