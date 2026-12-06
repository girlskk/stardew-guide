import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { selectArtisanProfile } from "../../../web/core/domains/artisan/content";
import { unpackArtisanDetail } from "../../../web/core/domains/artisan/detail-data";
import { parseMobileArtisanData } from "../../../web/core/domains/artisan/validation";

test("actual compact artisan data decodes to the current domain contract", () => {
  const data = parseMobileArtisanData(
    unpackArtisanDetail(
      JSON.parse(
        readFileSync(
          path.resolve(".build/mobile/inputs/current/data/artisan.json"),
          "utf8",
        ),
      ) as unknown,
    ),
  );
  for (const source of Object.values(data.profiles)) {
    assert(source.items.length > 0);
    for (const id of ["(O)340", "(O)350", "(O)306", "(O)SmokedFish"]) {
      assert(source.items.some((row) => row.id === id));
    }
    assert(source.branches.length > 0);
    assert(source.variants.some((row) => row.sourceKind === "production"));
  }
  for (const selectedMods of [
    [],
    ["SVE"],
    ["BF"],
    data.profiles.modded.contentPacks
      .filter((pack) => pack.id !== "V")
      .map((pack) => pack.id),
  ]) {
    const projected = selectArtisanProfile(data, selectedMods);
    const caseIds = new Set(
      projected.branches.flatMap((branch) => branch.cases.map((row) => row.id)),
    );
    assert(
      projected.variants.every((row) =>
        row.sourceCaseIds.every((id) => caseIds.has(id)),
      ),
    );
    assert(
      projected.branches.every((branch) =>
        branch.cases.every((row) =>
          row.extraInputs.every((slot) => slot.itemIds.length > 0),
        ),
      ),
    );
    const available = new Set(["V", ...selectedMods]);
    assert(
      projected.branches.every((branch) =>
        branch.cases.every((row) =>
          row.byproducts.every((side) =>
            side.requires.every((id) => available.has(id)),
          ),
        ),
      ),
    );
  }
});
