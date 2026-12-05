import type {
  FishConditions,
  FishingProfession,
} from "../../../../core/domains/fish/contracts";
import type { Preferences } from "../../platform/preferences";

const fishingModes: Readonly<Record<string, FishingProfession>> = {
  "6": "fisher",
  "7": "trapper",
  "8": "angler",
  "9": "pirate",
  "10": "mariner",
  "11": "luremaster",
};

/** Convert the normalized native selection to the fish domain's price mode. */
export function fishConditions(preferences: Preferences): FishConditions {
  const selected = preferences.professions.fishing;
  return {
    profession:
      fishingModes[selected.level10 ?? selected.level5 ?? ""] ?? "none",
    rivera: preferences.rivera && preferences.selectedMods.includes("RSV"),
  };
}
