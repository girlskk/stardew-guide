import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  equipmentEntityId,
  getEquipment,
} from "../../../web/core/domains/equipment/catalogue";
import { parseMobileEquipmentData } from "../../../web/core/domains/equipment/validation";

test("actual equipment payload preserves native mixed IDs and source-native weapon/base sale values", () => {
  const data = parseMobileEquipmentData(
    JSON.parse(
      readFileSync(
        path.resolve(".build/mobile/inputs/current/data/equipment.json"),
        "utf8",
      ),
    ) as unknown,
  );
  assert(data.profiles.vanilla.items.length > 0);
  assert(
    data.profiles.modded.items.length > data.profiles.vanilla.items.length,
  );
  const blade = getEquipment(data.profiles.vanilla, "(W)62");
  assert(blade);
  assert.equal(blade.stats.minDamage, 80);
  assert.equal(blade.stats.maxDamage, 100);
  assert.equal(blade.stats.speed, 8);
  assert.equal(blade.displayStats.speed, 4);
  assert.equal(blade.level, 17);
  assert.equal(blade.sale.price, 850);
  const meowmere = getEquipment(data.profiles.vanilla, "(W)65");
  assert(meowmere);
  assert.equal(meowmere.level, 4);
  assert.equal(meowmere.sale.price, 200);
  assert(getEquipment(data.profiles.vanilla, "(B)504"));
  assert(getEquipment(data.profiles.vanilla, "(O)516"));
  assert.equal(
    getEquipment(data.profiles.vanilla, "(TR)MagicHairDye")?.en,
    "Magic Hair Gel",
  );
  assert.equal(
    new Set(data.profiles.modded.items.map(equipmentEntityId)).size,
    data.profiles.modded.items.length,
  );
});
