import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  forageEntityId,
  getForage,
  selectForagePrices,
} from "../../../web/core/domains/forage/catalogue";
import { parseMobileForageData } from "../../../web/core/domains/forage/validation";
import { normalizeProfessions } from "../../../web/core/domains/professions/catalogue";

const none = normalizeProfessions({});

const tiller = normalizeProfessions({ farming: { level5: "1", level10: "4" } });

test("forage entry validation retains real payload native values and explicit source conditions", () => {
  const payload = JSON.parse(
    readFileSync(
      path.resolve(".build/mobile/inputs/current/data/forage.json"),
      "utf8",
    ),
  ) as unknown;
  const data = parseMobileForageData(payload);
  assert(data.profiles.vanilla.items.length > 0);
  assert(
    data.profiles.modded.items.length > data.profiles.vanilla.items.length,
  );
  const dewdrop = getForage(
    data.profiles.modded,
    "FlashShifter.StardewValleyExpandedCP_Dewdrop_Berry",
  );
  assert(dewdrop);
  assert.equal(dewdrop.base, 45);
  assert.deepEqual(dewdrop.prices.none, [45, 56, 67, 90]);
  assert.deepEqual(dewdrop.restoration, {
    energy: [225, 315, 405, 585],
    health: [101, 141, 182, 263],
  });
  assert(
    dewdrop.sources.some(
      (entry) => entry.locationId === "Custom_EnchantedGrove",
    ),
  );
  assert(
    dewdrop.buffs.some((entry) => entry.duration.milliseconds === 3600100),
  );
  assert.deepEqual(
    selectForagePrices(dewdrop, tiller),
    dewdrop.prices.none,
    "A foraged fruit uses the producer's explicit Tiller eligibility",
  );
  assert.equal(forageEntityId(dewdrop), `(O)${dewdrop.id}`);
  const blackberry = getForage(data.profiles.vanilla, "410");
  assert(blackberry);
  assert.deepEqual(
    selectForagePrices(blackberry, none, true),
    [60, 75, 90, 120],
  );
});
