import type { MobileDeviceData, MobileDeviceProfile } from "./contracts";

export function selectDeviceProfile(
  data: MobileDeviceData,
  selectedMods: readonly string[],
): MobileDeviceProfile {
  const selected = new Set(selectedMods);
  const allowed = new Set([
    "V",
    ...data.profiles.modded.contentPacks
      .filter((pack) => selected.has(pack.id))
      .map((pack) => pack.id),
  ]);
  if (allowed.size === 1) {
    return data.profiles.vanilla;
  }
  const visible = (requires: readonly string[]) =>
    requires.every((pack) => allowed.has(pack));
  const source = data.profiles.modded;
  return {
    ...source,
    contentPacks: source.contentPacks.filter((pack) => allowed.has(pack.id)),
    devices: source.devices
      .filter(
        (device) => allowed.has(device.contentPack) && visible(device.requires),
      )
      .map((device) => ({
        ...device,
        acquisition: {
          ...device.acquisition,
          channels: device.acquisition.channels.filter((channel) =>
            visible(channel.requires),
          ),
        },
        recipes: device.recipes.filter(
          (recipe) =>
            visible(recipe.requires) &&
            (recipe.condition !== null ||
              !device.recipes.some(
                (other) =>
                  other.recipeId === recipe.recipeId &&
                  other.condition !== null &&
                  visible(other.requires),
              )),
        ),
        rules: device.rules.filter((rule) => visible(rule.requires)),
        artisan: device.artisan.filter((item) => visible(item.requires)),
      })),
  };
}
