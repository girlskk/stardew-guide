import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  getAnimalProduct,
  selectAnimalProductPrices,
} from "../../../web/core/domains/animals/catalogue";
import { selectAnimalProfile } from "../../../web/core/domains/animals/content";
import { parseMobileAnimalData } from "../../../web/core/domains/animals/validation";
import type { AnimalProductConditions } from "../../../web/core/domains/animals/contracts";
import { defaultProductionEvents } from "../../../web/core/domains/processing/events";
import { normalizeProfessions } from "../../../web/core/domains/professions/catalogue";

const conditions: AnimalProductConditions = {
  professions: normalizeProfessions(undefined),
  bearKnowledge: false,
  artifactBook: false,
  selectedMods: [],
  artisanEvents: defaultProductionEvents,
};

test("current animal payload retains native chicken eggs truffle and artifact book facts", () => {
  const data = parseMobileAnimalData(
    JSON.parse(
      readFileSync(".build/mobile/inputs/current/data/animals.json", "utf8"),
    ) as unknown,
  );
  const vanilla = data.profiles.vanilla;
  const egg = getAnimalProduct(vanilla, "(O)176");
  const dinosaurEgg = getAnimalProduct(vanilla, "(O)107");
  assert(egg && dinosaurEgg);
  assert(egg.animalIds.includes("White Chicken"));
  assert(dinosaurEgg.artifactBookEligible);
  assert.deepEqual(
    selectAnimalProductPrices(dinosaurEgg, conditions),
    [350, 437, 525, 700],
  );
  assert.deepEqual(
    selectAnimalProductPrices(dinosaurEgg, {
      ...conditions,
      artifactBook: true,
    }),
    [1050, 1311, 1575, 2100],
  );
  assert(
    vanilla.animals.some(
      (animal) =>
        animal.id === "Pig" &&
        animal.produce.some((row) => row.productId === "(O)430"),
    ),
  );
  for (const pack of data.profiles.modded.contentPacks.filter(
    (pack) => pack.id !== "V",
  )) {
    const profile = selectAnimalProfile(data, [pack.id]);
    for (const animal of profile.animals) {
      for (const row of animal.produce) {
        assert(
          profile.products.some(
            (product) =>
              product.id === row.productId &&
              product.animalIds.includes(animal.id),
          ),
        );
      }
    }
  }
});
