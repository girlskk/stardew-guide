import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  parseCatalogueCounts,
  selectCatalogueCounts,
} from "../../../web/mobile/src/features/catalogue/counts";

test("current cold-home metadata keeps actual vanilla and full Mod source counts", () => {
  const index = parseCatalogueCounts(
    JSON.parse(
      readFileSync(
        ".build/mobile/inputs/current/data/catalogue-counts.json",
        "utf8",
      ),
    ) as unknown,
  );
  const vanilla = selectCatalogueCounts(index, []);
  const full = selectCatalogueCounts(
    index,
    index.contentPacks.map(({ id }) => id).filter((id) => id !== "V"),
  );
  assert.deepEqual(
    [
      vanilla.crops,
      vanilla.seeds,
      vanilla.flowers,
      vanilla.honey,
      vanilla.animals,
      vanilla["animal-products"],
      vanilla.devices,
      vanilla.monsters,
    ],
    [40, 46, 8, 7, 14, 17, 40, 49],
  );
  assert.deepEqual(
    [
      full.honey,
      full.animals,
      full["animal-products"],
      full.devices,
      full.monsters,
    ],
    [54, 21, 27, 53, 67],
  );
});
