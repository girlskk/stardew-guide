import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  defaultsHoneyQuery,
  getHoneyDetail,
  honeyEntityId,
  honeyEntries,
} from "../../../web/core/domains/artisan/honey";
import type { ArtisanConditions } from "../../../web/core/domains/artisan/contracts";
import { normalizeProductionEvents } from "../../../web/core/domains/processing/events";
import { selectArtisanProfile } from "../../../web/core/domains/artisan/content";
import { unpackArtisanDetail } from "../../../web/core/domains/artisan/detail-data";
import {
  createArtisanListData,
  honeyListEntries,
  queryHoneyList,
  selectArtisanListProfile,
} from "../../../web/core/domains/artisan/list-data";
import { parseMobileArtisanData } from "../../../web/core/domains/artisan/validation";
import { normalizeProfessions } from "../../../web/core/domains/professions/catalogue";

function conditions(
  changes: Partial<ArtisanConditions> = {},
): ArtisanConditions {
  return {
    professions: normalizeProfessions({}),
    rivera: false,
    selectedMods: [],
    artisanEvents: normalizeProductionEvents({}),
    ...changes,
  };
}

test("current honey payload preserves all native flower flavors and the separate BF production exception", () => {
  const data = parseMobileArtisanData(
    unpackArtisanDetail(
      JSON.parse(
        readFileSync(".build/mobile/inputs/current/data/artisan.json", "utf8"),
      ) as unknown,
    ),
  );
  const vanilla = honeyEntries(data.profiles.vanilla);
  const full = honeyEntries(data.profiles.modded);
  const list = createArtisanListData(data, "honey");
  const base = selectArtisanListProfile(list, []);
  const bearFamily = selectArtisanListProfile(list, ["BF"]);
  assert.equal(vanilla.length, 7);
  assert.equal(full.length, 54);
  assert.deepEqual(
    honeyListEntries(base).map(({ id }) => id),
    vanilla.map(({ id }) => id),
  );
  assert.deepEqual(
    new Set(vanilla.map((entry) => entry.preserve)),
    new Set([null, "(O)376", "(O)421", "(O)591", "(O)593", "(O)595", "(O)597"]),
  );
  assert(!full.some((entry) => entry.item.id === "(O)Cornucopia_HoneyButter"));
  const rose = queryHoneyList(
    base,
    {
      ...defaultsHoneyQuery,
      search: "(O)595",
    },
    conditions(),
    [],
  ).others[0];
  assert(rose);
  const fall = queryHoneyList(
    base,
    { ...defaultsHoneyQuery, season: "fall" },
    conditions(),
    [],
  );
  assert.deepEqual(
    new Set(fall.others.map((entry) => entry.preserve)),
    new Set(["(O)421", "(O)595"]),
  );
  assert.deepEqual(rose.priceRange, [680, 680]);
  assert.equal(rose.en, null);
  const roseArtisan = queryHoneyList(
    base,
    {
      ...defaultsHoneyQuery,
      search: "(O)595",
    },
    conditions({
      professions: normalizeProfessions({
        farming: { level5: "1", level10: "4" },
      }),
    }),
    [],
  ).others[0];
  assert.deepEqual(roseArtisan?.priceRange, [952, 952]);
  assert(
    getHoneyDetail(data.profiles.vanilla, rose.id)?.variants.every(
      (variant) => variant.quality === 0,
    ),
  );
  const special = getHoneyDetail(
    data.profiles.modded,
    honeyEntityId("(O)MadDog.HashtagBearFam_FerskenPeach_Honey", null),
  );
  assert(special);
  assert.equal(special.en, null);
  const inactiveSpecial = queryHoneyList(
    bearFamily,
    {
      ...defaultsHoneyQuery,
      search: special.item.id,
    },
    conditions({ selectedMods: ["BF"] }),
    [],
  ).others[0];
  assert(inactiveSpecial);
  assert.equal(inactiveSpecial.available, false);
  assert.deepEqual(inactiveSpecial.priceRange, [350, 350]);
  const activeSpecial = queryHoneyList(
    bearFamily,
    {
      ...defaultsHoneyQuery,
      search: special.item.id,
    },
    conditions({
      selectedMods: ["BF"],
      artisanEvents: normalizeProductionEvents({ sigMansplainsHoney: true }),
    }),
    [],
  ).others[0];
  assert.equal(activeSpecial?.available, true);
  assert.deepEqual(activeSpecial?.priceRange, [350, 350]);
  assert(
    special.variants.some(
      (variant) =>
        variant.restoration?.energy === 25 && variant.restoration.health === 11,
    ),
  );
  assert(
    special.branches.every(
      (branch) =>
        branch.inputRole === "drop-in" &&
        branch.cases.every(
          (row) =>
            row.time.minutes === 90 &&
            row.output.minCount === 3 &&
            row.output.maxCount === 6 &&
            row.extraInputs.some(
              (extra) => extra.itemIds.includes("(O)382") && extra.count === 1,
            ),
        ),
    ),
  );
  const before = JSON.stringify(data);
  for (const pack of data.profiles.modded.contentPacks.filter(
    (pack) => pack.id !== "V",
  )) {
    const projected = selectArtisanProfile(data, [pack.id]);
    const detailed = honeyEntries(projected);
    const listed = honeyListEntries(selectArtisanListProfile(list, [pack.id]));
    assert.deepEqual(
      listed.map(({ id, name, contentPack }) => [id, name, contentPack]),
      detailed.map(({ id, name, contentPack }) => [id, name, contentPack]),
    );
    for (const entry of detailed) {
      assert(["V", pack.id].includes(entry.contentPack));
      assert(
        entry.branches.every((branch) =>
          branch.contentPacks.every(
            (required) => required === "V" || required === pack.id,
          ),
        ),
      );
    }
    assert.equal(
      detailed.some((entry) => entry.item.id === special.item.id),
      pack.id === "BF",
    );
  }
  assert.equal(JSON.stringify(data), before);
});
