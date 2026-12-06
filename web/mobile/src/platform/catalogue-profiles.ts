import {
  selectArtisanListProfile,
  type ArtisanListData,
  type ArtisanListProfile,
} from "../../../core/domains/artisan/list-data";
import { selectAnimalProfile } from "../../../core/domains/animals/content";
import type {
  MobileAnimalData,
  MobileAnimalProfile,
} from "../../../core/domains/animals/contracts";
import { selectCropProfile } from "../../../core/domains/crops/content";
import type {
  MobileCropData,
  MobileCropProfile,
} from "../../../core/domains/crops/contracts";
import { selectDeviceProfile } from "../../../core/domains/devices/content";
import type {
  MobileDeviceData,
  MobileDeviceProfile,
} from "../../../core/domains/devices/contracts";
import { selectEquipmentProfile } from "../../../core/domains/equipment/content";
import type {
  MobileEquipmentData,
  MobileEquipmentProfile,
} from "../../../core/domains/equipment/contracts";
import { selectContentProfile } from "../../../core/domains/fish/content";
import type {
  MobileFishData,
  MobileFishProfile,
} from "../../../core/domains/fish/contracts";
import { selectForageProfile } from "../../../core/domains/forage/content";
import type {
  MobileForageData,
  MobileForageProfile,
} from "../../../core/domains/forage/contracts";
import { selectPlantsProfile } from "../../../core/domains/plants/content";
import type {
  MobilePlantsData,
  MobilePlantsProfile,
} from "../../../core/domains/plants/contracts";

export interface CatalogueSources {
  readonly data?: MobileFishData | null;
  readonly cropData?: MobileCropData | null;
  readonly forageData?: MobileForageData | null;
  readonly equipmentData?: MobileEquipmentData | null;
  readonly artisanListData?: ArtisanListData<"artisan"> | null;
  readonly honeyListData?: ArtisanListData<"honey"> | null;
  readonly plantsData?: MobilePlantsData | null;
  readonly devicesData?: MobileDeviceData | null;
  readonly animalsData?: MobileAnimalData | null;
}

export interface CatalogueProfiles {
  readonly profile: MobileFishProfile | null;
  readonly cropProfile: MobileCropProfile | null;
  readonly forageProfile: MobileForageProfile | null;
  readonly equipmentProfile: MobileEquipmentProfile | null;
  readonly artisanListProfile: ArtisanListProfile<"artisan"> | null;
  readonly honeyListProfile: ArtisanListProfile<"honey"> | null;
  readonly plantsProfile: MobilePlantsProfile | null;
  readonly devicesProfile: MobileDeviceProfile | null;
  readonly animalsProfile: MobileAnimalProfile | null;
}

export function projectCatalogueProfiles(
  sources: CatalogueSources,
  selectedMods: readonly string[],
  previous?: {
    sources: CatalogueSources;
    selectedMods: readonly string[];
    profiles: CatalogueProfiles;
  },
): CatalogueProfiles {
  const prior = previous?.selectedMods === selectedMods ? previous : undefined;
  function project<Source, Profile>(
    data: Source | null | undefined,
    previousData: Source | null | undefined,
    previousProfile: Profile | null | undefined,
    select: (data: Source, mods: readonly string[]) => Profile,
  ): Profile | null {
    if (data == null) {
      return null;
    }
    return data === previousData && previousProfile != null
      ? previousProfile
      : select(data, selectedMods);
  }

  return {
    profile: project(
      sources.data,
      prior?.sources.data,
      prior?.profiles.profile,
      selectContentProfile,
    ),
    cropProfile: project(
      sources.cropData,
      prior?.sources.cropData,
      prior?.profiles.cropProfile,
      selectCropProfile,
    ),
    forageProfile: project(
      sources.forageData,
      prior?.sources.forageData,
      prior?.profiles.forageProfile,
      selectForageProfile,
    ),
    equipmentProfile: project(
      sources.equipmentData,
      prior?.sources.equipmentData,
      prior?.profiles.equipmentProfile,
      selectEquipmentProfile,
    ),
    artisanListProfile: project(
      sources.artisanListData,
      prior?.sources.artisanListData,
      prior?.profiles.artisanListProfile,
      selectArtisanListProfile,
    ),
    honeyListProfile: project(
      sources.honeyListData,
      prior?.sources.honeyListData,
      prior?.profiles.honeyListProfile,
      selectArtisanListProfile,
    ),
    plantsProfile: project(
      sources.plantsData,
      prior?.sources.plantsData,
      prior?.profiles.plantsProfile,
      selectPlantsProfile,
    ),
    devicesProfile: project(
      sources.devicesData,
      prior?.sources.devicesData,
      prior?.profiles.devicesProfile,
      selectDeviceProfile,
    ),
    animalsProfile: project(
      sources.animalsData,
      prior?.sources.animalsData,
      prior?.profiles.animalsProfile,
      selectAnimalProfile,
    ),
  };
}
