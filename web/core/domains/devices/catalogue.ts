import type { DeviceQuery, MobileDeviceProfile } from "./contracts";

export const defaultsDeviceQuery: DeviceQuery = {
  search: "",
  contentPack: "all",
  sort: "name",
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
    search: typeof row.search === "string" ? row.search : "",
    contentPack:
      typeof row.contentPack === "string" && row.contentPack
        ? row.contentPack
        : "all",
    sort: row.sort === "name-desc" ? "name-desc" : "name",
  };
}
export function getDevice(profile: MobileDeviceProfile, id: string) {
  return profile.devices.find((device) => device.id === id);
}
export function queryDevices(
  profile: MobileDeviceProfile,
  query: DeviceQuery,
  pinnedIds: readonly string[],
) {
  const needle = query.search.trim().toLocaleLowerCase("zh-CN");
  const rows = profile.devices.filter(
    (device) =>
      (query.contentPack === "all" ||
        device.contentPack === query.contentPack) &&
      (!needle ||
        [device.id, device.name, device.en ?? ""].some((value) =>
          value.toLocaleLowerCase("zh-CN").includes(needle),
        )),
  );
  rows.sort(
    (a, b) =>
      (query.sort === "name-desc" ? -1 : 1) *
      (a.name.localeCompare(b.name, "zh-CN") || a.id.localeCompare(b.id)),
  );
  const pins = new Set(pinnedIds);
  return {
    pinned: rows.filter((device) => pins.has(device.id)),
    others: rows.filter((device) => !pins.has(device.id)),
    total: rows.length,
  };
}
