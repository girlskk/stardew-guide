export const dryingRackId = "Cornucopia_DryingRack";

/** The order of native machine IDs distinguishes the allowed routes. */
export const planningWayId = (machines: readonly string[]) =>
  JSON.stringify(machines);

export function isPlanningWaySelected(
  machines: readonly string[],
  selections: Readonly<Record<string, boolean>>,
): boolean {
  return selections[planningWayId(machines)] !== false;
}

export function isPlanningWayId(id: string): boolean {
  try {
    const machines: unknown = JSON.parse(id);
    return (
      Array.isArray(machines) &&
      machines.length > 0 &&
      machines.every(
        (machine) =>
          typeof machine === "string" &&
          machine.length > 0 &&
          machine === machine.trim(),
      ) &&
      planningWayId(machines) === id
    );
  } catch {
    return false;
  }
}
import {
  assertProfiles,
  record,
  requireData,
  type Profiles,
} from "../../../core/domains/fish/water-planning";

interface SettingsProfile {
  profile: string;
  ways: {
    machines: string[];
    label: string;
    requires: string[][];
  }[];
}

export type PlanningSettingsData = Profiles<SettingsProfile>;

export function parsePlanningSettings(raw: unknown): PlanningSettingsData {
  assertProfiles(raw);
  for (const profile of Object.values(raw.profiles)) {
    requireData(
      record(profile) && Array.isArray(profile.ways),
      "planning settings",
    );
    const ids = new Set<string>();
    for (const way of profile.ways) {
      requireData(
        record(way) &&
          Array.isArray(way.machines) &&
          isPlanningWayId(planningWayId(way.machines)) &&
          typeof way.label === "string" &&
          Boolean(way.label) &&
          Array.isArray(way.requires) &&
          way.requires.length > 0 &&
          way.requires.every(
            (packs) =>
              Array.isArray(packs) &&
              packs.every((pack) => typeof pack === "string" && Boolean(pack)),
          ),
        "processing way",
      );
      const id = planningWayId(way.machines);
      requireData(!ids.has(id), "duplicate processing way");
      ids.add(id);
    }
  }
  return raw as PlanningSettingsData;
}
