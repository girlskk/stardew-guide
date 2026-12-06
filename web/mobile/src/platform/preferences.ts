import { isHoneyIdentity } from "../../../core/domains/artisan/honey";
import { isDeviceIdentity } from "../../../core/domains/devices/catalogue";
import { isAnimalIdentity } from "../../../core/domains/animals/catalogue";
import { isMonsterIdentity } from "../../../core/domains/monsters/identity";
import { isPlantIdentity } from "../../../core/domains/plants/catalogue";
import type { PlantingSettings } from "../../../core/domains/crops/contracts";
import { normalizePlantingSettings } from "../../../core/domains/crops/catalogue";
import {
  normalizeProductionEvents,
  type ProductionEvents,
} from "../../../core/domains/processing/events";
import { normalizeProfessions } from "../../../core/domains/professions/catalogue";
import type { ProfessionSelections } from "../../../core/domains/professions/catalogue";
import {
  normalizeAssumptions,
  normalizeFishingEvents,
  type FishingEvents,
  type PlanningAssumptions,
} from "./planning-conditions";
import { isPlanningWayId } from "../features/planning/processing-ways";

export const preferencesSchemaVersion = 19;

/** 仅持久化全局用户选择，列表查询保存在提供者的会话中。 */
export interface Preferences {
  readonly selectedMods: readonly string[];
  readonly pinnedIds: readonly string[];
  readonly professions: ProfessionSelections;
  readonly rivera: boolean;
  readonly bearKnowledge: boolean;
  readonly artifactBook: boolean;
  readonly artisanEvents: ProductionEvents;
  readonly plantingSettings: PlantingSettings;
  readonly processingWaySelections: Readonly<Record<string, boolean>>;
  readonly dryingRackIndoors: boolean;
  readonly assumptions: PlanningAssumptions;
  readonly goldenCracker: boolean;
  readonly fishingEvents: FishingEvents;
}

export function defaultPreferences(): Preferences {
  return {
    selectedMods: [],
    pinnedIds: [],
    professions: normalizeProfessions(undefined),
    rivera: false,
    bearKnowledge: false,
    artifactBook: false,
    artisanEvents: normalizeProductionEvents(undefined),
    plantingSettings: normalizePlantingSettings(undefined),
    processingWaySelections: {},
    dryingRackIndoors: false,
    assumptions: normalizeAssumptions(undefined),
    goldenCracker: false,
    fishingEvents: normalizeFishingEvents(undefined),
  };
}

function parseProcessingWaySelections(
  value: unknown,
): Readonly<Record<string, boolean>> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(value).filter(
      ([id, selected]) => typeof selected === "boolean" && isPlanningWayId(id),
    ),
  );
}

export function normalizePreferenceChanges(
  changes: Partial<Preferences>,
): Partial<Preferences> {
  return {
    ...changes,
    ...(changes.assumptions && {
      assumptions: normalizeAssumptions(changes.assumptions),
    }),
    ...(changes.artisanEvents && {
      artisanEvents: normalizeProductionEvents(changes.artisanEvents),
    }),
    ...(changes.fishingEvents && {
      fishingEvents: normalizeFishingEvents(changes.fishingEvents),
    }),
  };
}

export function parsePreferences(value: unknown): Preferences {
  const defaults = defaultPreferences();
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return defaults;
  }
  const stored = value as Record<string, unknown>;
  if (stored.schemaVersion !== preferencesSchemaVersion) {
    return defaults;
  }
  return {
    selectedMods: Array.isArray(stored.selectedMods)
      ? [
          ...new Set(
            stored.selectedMods.filter(
              (id): id is string => typeof id === "string" && id.length > 0,
            ),
          ),
        ]
      : [],
    pinnedIds: Array.isArray(stored.pinnedIds)
      ? [
          ...new Set(
            stored.pinnedIds.filter(
              (id): id is string =>
                typeof id === "string" &&
                (/^\([A-Z]+\)\S+$/.test(id) ||
                  isPlantIdentity(id) ||
                  isDeviceIdentity(id) ||
                  isAnimalIdentity(id) ||
                  isHoneyIdentity(id) ||
                  isMonsterIdentity(id)),
            ),
          ),
        ]
      : [],
    professions: normalizeProfessions(stored.professions),
    rivera: stored.rivera === true,
    bearKnowledge: stored.bearKnowledge === true,
    artifactBook: stored.artifactBook === true,
    artisanEvents: normalizeProductionEvents(stored.artisanEvents),
    plantingSettings: normalizePlantingSettings(stored.plantingSettings),
    processingWaySelections: parseProcessingWaySelections(
      stored.processingWaySelections,
    ),
    dryingRackIndoors: stored.dryingRackIndoors === true,
    assumptions: normalizeAssumptions(stored.assumptions),
    goldenCracker: stored.goldenCracker === true,
    fishingEvents: normalizeFishingEvents(stored.fishingEvents),
  };
}
