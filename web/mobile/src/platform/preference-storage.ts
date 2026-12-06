import Taro from "@tarojs/taro";
import {
  parsePreferences,
  preferencesSchemaVersion,
  type Preferences,
} from "./preferences";

const storageKey = `stardew-mobile-preferences-v${preferencesSchemaVersion}`;

export function loadStoredPreferences(): Preferences {
  return parsePreferences(Taro.getStorageSync(storageKey));
}

export function saveStoredPreferences(preferences: Preferences): void {
  Taro.setStorageSync(storageKey, {
    schemaVersion: preferencesSchemaVersion,
    ...preferences,
  });
}
