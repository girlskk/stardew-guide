import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseMobileDeviceData } from "../../web/core/domains/devices/validation";
import { selectDeviceProfile } from "../../web/core/domains/devices/content";
import {
  defaultsDeviceQuery,
  getDevice,
  queryDevices,
} from "../../web/core/domains/devices/catalogue";

const raw = JSON.parse(
  readFileSync(".build/mobile/data/devices.json", "utf8"),
) as unknown;
const data = parseMobileDeviceData(raw);

test("production devices retain native machines, building, craft and acquisition facts", () => {
  const vanilla = data.profiles.vanilla;
  assert.equal(vanilla.devices.length, 40);
  assert.equal(data.profiles.modded.devices.length, 53);
  const keg = getDevice(vanilla, "(BC)12")!;
  assert.equal(keg.name, "小桶");
  assert(
    keg.recipes.some(
      (recipe) =>
        recipe.unlock.includes("耕种8级") &&
        recipe.materials.some(
          (item) => item.itemId === "(O)388" && item.count === 30,
        ),
    ),
  );
  assert.equal(getDevice(vanilla, "Mill")!.construction!.priceG, 2500);
  assert.equal(getDevice(vanilla, "(BC)101")!.recipes.length, 0);
  const dehydrator = getDevice(vanilla, "(BC)Dehydrator")!;
  assert(
    dehydrator.offers.some((offer) => offer.recipe && offer.amount === 10000),
  );
  assert(!JSON.stringify(vanilla).includes("[LocalizedText"));
});

test("device source selection preserves native identities, dependent branches and hidden pins", () => {
  const all = selectDeviceProfile(
    data,
    data.profiles.modded.contentPacks.map((pack) => pack.id),
  );
  assert.equal(all.devices.length, data.profiles.modded.devices.length);
  for (const pack of data.profiles.modded.contentPacks.filter(
    (pack) => pack.id !== "V",
  )) {
    const profile = selectDeviceProfile(data, [pack.id]);
    assert(
      profile.devices.every(
        (device) =>
          device.contentPack === "V" || device.contentPack === pack.id,
      ),
    );
    assert(
      profile.devices
        .flatMap((device) => [
          ...device.recipes,
          ...device.rules,
          ...device.artisan,
        ])
        .every((row) =>
          row.requires.every((id) => id === "V" || id === pack.id),
        ),
    );
  }
  const results = queryDevices(
    all,
    { ...defaultsDeviceQuery, search: "(BC)12" },
    ["(BC)12"],
  );
  assert.equal(results.pinned.length, 1);
  assert.equal(results.total, results.others.length + 1);
  assert(results.others.every((device) => device.id.includes("(BC)12")));
  const ascending = queryDevices(all, defaultsDeviceQuery, []).others.map(
    (device) => device.id,
  );
  const descending = queryDevices(
    all,
    { ...defaultsDeviceQuery, sort: "name-desc" },
    [],
  ).others.map((device) => device.id);
  assert.deepEqual(descending, [...ascending].reverse());
  const sveKeg = getDevice(selectDeviceProfile(data, ["SVE"]), "(BC)12")!;
  assert.equal(sveKeg.recipes.length, 4);
  assert(sveKeg.recipes.every((recipe) => recipe.condition !== null));
  const otherKeg = getDevice(selectDeviceProfile(data, ["AM"]), "(BC)12")!;
  assert.equal(otherKeg.recipes.length, 1);
  assert.equal(otherKeg.recipes[0]!.condition, null);
});

test("device boundary rejects malformed native IDs, costs, duplicate rules and absent evidence", () => {
  for (const mutate of [
    (row: Record<string, unknown>) => {
      row.id = "(O)12";
    },
    (row: Record<string, unknown>) => {
      row.sourceRefs = [];
    },
    (row: Record<string, unknown>) => {
      row.requires = ["UNKNOWN"];
    },
    (row: Record<string, unknown>) => {
      row.icon = "../../unsafe.png";
    },
    (row: Record<string, unknown>) => {
      row.kind = "building";
    },
  ]) {
    const corrupt = structuredClone(raw) as {
      profiles: { vanilla: { devices: Record<string, unknown>[] } };
    };
    mutate(corrupt.profiles.vanilla.devices[0]!);
    assert.throws(() => parseMobileDeviceData(corrupt), /设备资料合同/);
  }
});
