import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { catalogueGroups } from "../../web/mobile/src/features/catalogue/categories";
import {
  parseCatalogueCounts,
  selectCatalogueCounts,
} from "../../web/mobile/src/features/catalogue/counts";
const ids = catalogueGroups.flatMap((group) =>
  group.categories
    .filter((category) => category.route)
    .map((category) => category.id),
);
const fixture = () => ({
  schemaVersion: 1,
  modIds: ["SVE", "RSV"],
  categoryIds: ids,
  rows: Array.from({ length: 4 }, (_, mask) =>
    ids.map((_, column) => mask * 100 + column),
  ),
});
test("home counts select exact Mod sets independent of order duplicates and unknown IDs", () => {
  const index = parseCatalogueCounts(fixture());
  assert.equal(selectCatalogueCounts(index, []).seeds, 0);
  assert.equal(selectCatalogueCounts(index, ["RSV"]).seeds, 200);
  assert.deepEqual(
    selectCatalogueCounts(index, ["RSV", "SVE", "SVE", "unknown"]),
    selectCatalogueCounts(index, ["SVE", "RSV"]),
  );
  assert.equal(Object.keys(selectCatalogueCounts(index, [])).length, 15);
  assert.equal(selectCatalogueCounts(index, []).herbs, undefined);
  assert.equal(selectCatalogueCounts(index, []).cooking, undefined);
});
test("home count boundary rejects missing categories Mod states and false zero placeholders", () => {
  for (const patch of [
    { schemaVersion: 0 },
    { modIds: ["V", "RSV"] },
    { modIds: ["SVE", "SVE"] },
    { categoryIds: ids.slice(1) },
    { rows: fixture().rows.slice(1) },
    { rows: fixture().rows.map((row) => row.map(() => -1)) },
    { rows: fixture().rows.map((row) => row.map(() => 0.5)) },
  ])
    assert.throws(
      () => parseCatalogueCounts({ ...fixture(), ...patch }),
      /数量资料/,
    );
});
test("current cold-home metadata keeps actual vanilla and full Mod source counts", () => {
  const index = parseCatalogueCounts(
    JSON.parse(
      readFileSync(".build/mobile/data/catalogue-counts.json", "utf8"),
    ) as unknown,
  );
  const vanilla = selectCatalogueCounts(index, []),
    full = selectCatalogueCounts(index, index.modIds);
  assert.deepEqual(
    [
      vanilla.crops,
      vanilla.seeds,
      vanilla.flowers,
      vanilla.honey,
      vanilla.animals,
      vanilla["animal-products"],
      vanilla.devices,
    ],
    [40, 46, 8, 7, 14, 17, 40],
  );
  assert.deepEqual(
    [full.honey, full.animals, full["animal-products"], full.devices],
    [54, 21, 27, 53],
  );
});
