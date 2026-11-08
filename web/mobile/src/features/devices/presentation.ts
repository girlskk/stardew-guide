import type { Device } from "../../../../core/domains/devices/contracts";

export function deviceKindLabel(kind: Device["kind"]): string {
  return kind === "building" ? "生产建筑" : "加工设备";
}
