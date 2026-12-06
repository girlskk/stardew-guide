import { isHoneyIdentity } from "../../../core/domains/artisan/honey";
import { artisanListIds } from "../../../core/domains/artisan/list-data";
import { isDeviceIdentity } from "../../../core/domains/devices/catalogue";
import {
  animalEntityId,
  isAnimalIdentity,
} from "../../../core/domains/animals/catalogue";
import { isMonsterIdentity } from "../../../core/domains/monsters/identity";
import type { CatalogueSources } from "./catalogue-profiles";
import type { Preferences } from "./preferences";

interface LoadedPinSources extends CatalogueSources {
  readonly cookingPinIds?: ReadonlySet<string> | null;
  readonly monsterPinIds?: ReadonlySet<string> | null;
}

/** 仅按已加载的原生标识规范化持久保存的用户选择。 */
export function availablePreferences(
  preferences: Preferences,
  sources: LoadedPinSources = {},
): Preferences {
  const {
    data,
    cropData,
    forageData,
    equipmentData,
    artisanListData,
    plantsData,
    devicesData,
    animalsData,
    cookingPinIds,
    monsterPinIds,
    honeyListData,
  } = sources;
  const otherDomainsReady =
    data &&
    cropData &&
    forageData &&
    equipmentData &&
    artisanListData &&
    plantsData &&
    animalsData &&
    cookingPinIds;
  const genericPins = preferences.pinnedIds.some(
    (id) =>
      !isHoneyIdentity(id) &&
      !isAnimalIdentity(id) &&
      !isDeviceIdentity(id) &&
      !isMonsterIdentity(id),
  );
  const validIds = new Set<string>();
  if (otherDomainsReady && genericPins) {
    for (const profile of Object.values(data.profiles)) {
      for (const fish of profile.fish) {
        validIds.add(`(O)${fish.id}`);
      }
    }
    for (const item of Object.values(cropData.profiles)) {
      for (const crop of item.crops) {
        validIds.add(`(O)${crop.id}`);
        for (const planting of crop.plantings) {
          validIds.add(`(O)${planting.seed.id}`);
        }
      }
    }
    for (const profile of Object.values(forageData.profiles)) {
      for (const item of profile.items) {
        validIds.add(`(O)${item.id}`);
      }
    }
    for (const profile of Object.values(equipmentData.profiles)) {
      for (const item of profile.items) {
        validIds.add(item.id);
      }
    }
    for (const id of artisanListIds(artisanListData)) {
      validIds.add(id);
    }
    for (const profile of Object.values(plantsData.profiles)) {
      for (const item of profile.items) {
        validIds.add(item.id);
      }
      for (const plant of profile.plants) {
        validIds.add(plant.id);
      }
    }
    for (const id of cookingPinIds) {
      validIds.add(id);
    }
    for (const profile of Object.values(animalsData.profiles)) {
      for (const product of profile.products) {
        validIds.add(product.id);
      }
    }
  }
  const validDeviceIds = new Set(
    devicesData && preferences.pinnedIds.some(isDeviceIdentity)
      ? Object.values(devicesData.profiles).flatMap((profile) =>
          profile.devices.map((device) => device.id),
        )
      : [],
  );
  const validAnimalIds = new Set(
    animalsData && preferences.pinnedIds.some(isAnimalIdentity)
      ? Object.values(animalsData.profiles).flatMap((profile) =>
          profile.animals.map((animal) => animalEntityId(animal.id)),
        )
      : [],
  );
  const validHoneyIds = new Set(
    honeyListData && preferences.pinnedIds.some(isHoneyIdentity)
      ? artisanListIds(honeyListData)
      : [],
  );
  // 领域尚未加载时，不能据此判定原生实体标识失效。
  const pinnedIds = preferences.pinnedIds.filter((id) =>
    isHoneyIdentity(id)
      ? !honeyListData || validHoneyIds.has(id)
      : isAnimalIdentity(id)
        ? !animalsData || validAnimalIds.has(id)
        : isDeviceIdentity(id)
          ? !devicesData || validDeviceIds.has(id)
          : isMonsterIdentity(id)
            ? !monsterPinIds || monsterPinIds.has(id)
            : !otherDomainsReady || validIds.has(id),
  );
  return pinnedIds.length === preferences.pinnedIds.length
    ? preferences
    : { ...preferences, pinnedIds };
}
