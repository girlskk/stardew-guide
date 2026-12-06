import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseMobileDeviceData } from "../../../web/core/domains/devices/validation";
import { selectDeviceProfile } from "../../../web/core/domains/devices/content";
import { getDevice } from "../../../web/core/domains/devices/catalogue";

const raw = JSON.parse(
  readFileSync(".build/mobile/inputs/current/data/devices.json", "utf8"),
) as unknown;

const data = parseMobileDeviceData(raw);

test("production devices retain native machines, building, craft and acquisition facts", () => {
  const vanilla = data.profiles.vanilla;
  assert.equal(vanilla.devices.length, 40);
  assert.equal(data.profiles.modded.devices.length, 53);
  const keg = getDevice(vanilla, "(BC)12")!;
  assert.equal(keg.name, "小桶");
  assert(
    keg.recipes.some((recipe) =>
      recipe.materials.some(
        (item) => item.itemId === "(O)388" && item.count === 30,
      ),
    ),
  );
  assert(
    keg.acquisition.channels.some((channel) =>
      channel.notes.some((note) => note.includes("耕种8级")),
    ),
  );
  assert.equal(getDevice(vanilla, "Mill")!.construction!.priceG, 2500);
  assert.equal(getDevice(vanilla, "(BC)101")!.recipes.length, 0);
  assert(!JSON.stringify(vanilla).includes("[LocalizedText"));
});

test("equipment acquisition lists real channels without duplicating recipe sources", () => {
  for (const profile of Object.values(data.profiles)) {
    assert(
      profile.devices
        .flatMap((device) => device.recipes)
        .every((recipe) => recipe.count === 1),
    );
    for (const [id, starter] of [
      ["(BC)Dehydrator", "starter:FarmCave:Dehydrator"],
      ["(BC)FishSmoker", "starter:Riverland:FishSmoker"],
    ]) {
      const { channels } = getDevice(profile, id!)!.acquisition;
      assert.equal(
        channels.filter((channel) => channel.cost?.amount === 10000).length,
        1,
      );
      assert(
        channels.some(
          (channel) => channel.id === starter && channel.cost === null,
        ),
      );
      assert(!channels.some((channel) => channel.label === "获取条件"));
    }
  }
  const alternate = "mail:Cornucopia.ArtisanMachines_PierreDehydratorAlternate";
  for (const [packs, expected] of [
    [["SVE"], false],
    [["AM"], true],
  ] as const) {
    const profile = selectDeviceProfile(data, packs);
    assert.equal(
      getDevice(profile, "(BC)Dehydrator")!.acquisition.channels.some(
        (channel) => channel.id === alternate,
      ),
      expected,
    );
  }
  const { channels } = getDevice(data.profiles.vanilla, "(BC)246")!.acquisition;
  assert.equal(channels.length, 2);
  assert(channels.some((channel) => channel.cost?.amount === 10000));
});
