import { skills } from "../professions/catalogue";
import type { Device, DeviceQuery, MobileDeviceProfile } from "./contracts";

export const defaultsDeviceQuery: DeviceQuery = {
  unlock: "all",
  search: "",
  contentPack: "all",
};
export function isDeviceIdentity(value: string): boolean {
  return value === "Mill" || /^\(BC\)\S+$/.test(value);
}
export function normalizeDeviceQuery(value: unknown): DeviceQuery {
  const row =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};
  return {
    unlock:
      row.unlock === "other"
        ? "other"
        : (skills.find((skill) => skill.id === row.unlock)?.id ?? "all"),
    search: typeof row.search === "string" ? row.search : "",
    contentPack:
      typeof row.contentPack === "string" && row.contentPack
        ? row.contentPack
        : "all",
  };
}
export function getDevice(profile: MobileDeviceProfile, id: string) {
  return profile.devices.find((device) => device.id === id);
}

export function deviceMatchesUnlock(
  device: Pick<Device, "recipes">,
  unlock: DeviceQuery["unlock"],
): boolean {
  if (unlock === "all") {
    return true;
  }
  if (unlock === "other") {
    return device.recipes.every((recipe) => recipe.unlockSkill === null);
  }
  return device.recipes.some((recipe) => recipe.unlockSkill === unlock);
}
export function selectDeviceRecipes(
  device: Pick<Device, "recipes">,
  selection: {
    readonly susanCrafting: boolean;
    readonly balancedCrafting: boolean;
  },
) {
  return device.recipes.filter(
    ({ condition }) =>
      condition === null ||
      (condition.balancedCrafting === selection.balancedCrafting &&
        (condition.eventId === null ||
          condition.susanCrafting === selection.susanCrafting)),
  );
}
export function queryDevices(
  profile: MobileDeviceProfile,
  query: DeviceQuery,
  pinnedIds: readonly string[],
) {
  const needle = query.search.trim().toLocaleLowerCase("zh-CN");
  const rows = profile.devices.filter(
    (device) =>
      deviceMatchesUnlock(device, query.unlock) &&
      (query.contentPack === "all" ||
        device.contentPack === query.contentPack) &&
      (!needle ||
        [device.id, device.name, device.en ?? ""].some((value) =>
          value.toLocaleLowerCase("zh-CN").includes(needle),
        )),
  );
  rows.sort(
    (a, b) => a.name.localeCompare(b.name, "zh-CN") || a.id.localeCompare(b.id),
  );
  const pins = new Set(pinnedIds);
  return {
    pinned: rows.filter((device) => pins.has(device.id)),
    others: rows.filter((device) => !pins.has(device.id)),
    total: rows.length,
  };
}
