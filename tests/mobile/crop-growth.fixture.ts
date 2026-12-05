import type {
  CropFertilizer,
  CropGrowth,
} from "../../web/core/domains/crops/contracts";
export const fixtureFertilizers: readonly CropFertilizer[] = [
  "none",
  "368",
  "369",
  "919",
  "370",
  "371",
  "920",
  "465",
  "466",
  "918",
].map((id) => ({
  id: id as CropFertilizer["id"],
  name: "肥料 " + id,
  speedScenarioId: id === "465" || id === "466" || id === "918" ? id : "none",
  sourceRefs: ["fixture:fertilizer-catalogue"],
}));
/** Synthetic fixed facts for tests of unrelated price, query and relationship behavior. */
export function growthFixture(base = 28, agriculturist = 25): CropGrowth {
  const normal = [base, 0] as const;
  const selected = [agriculturist, agriculturist < base ? 1 : 0] as const;
  return {
    axes: {
      fertilizer: ["none", "465", "466", "918"],
      agriculturist: [false, true],
      paddy: [false, true],
    },
    cells: [
      normal,
      normal,
      selected,
      selected,
      normal,
      normal,
      selected,
      selected,
      normal,
      normal,
      selected,
      selected,
      normal,
      normal,
      selected,
      selected,
    ],
  };
}
