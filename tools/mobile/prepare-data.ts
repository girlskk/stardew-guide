import { readFileSync } from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { gunzipSync } from "node:zlib";
import { parseMobileAnimalData } from "../../web/core/domains/animals/validation";
import { parseAnimalPlans } from "../../web/core/domains/animals/planning-input";
import { unpackArtisanDetail } from "../../web/core/domains/artisan/detail-data";
import { parseArtisanListData } from "../../web/core/domains/artisan/list-data";
import { parseMobileArtisanData } from "../../web/core/domains/artisan/validation";
import { parsePlantingPlanning } from "../../web/core/domains/crops/planning-contracts";
import { parseMobileCropData } from "../../web/core/domains/crops/validation";
import { parseMobileDeviceData } from "../../web/core/domains/devices/validation";
import { parseComparisons } from "../../web/core/domains/equipment/comparison-data";
import { parseMobileEquipmentData } from "../../web/core/domains/equipment/validation";
import type { MobileFishProfile } from "../../web/core/domains/fish/contracts";
import { parseMobileFishData } from "../../web/core/domains/fish/validation";
import { parseWaters } from "../../web/core/domains/fish/water-planning";
import { parseMobileForageData } from "../../web/core/domains/forage/validation";
import { parseMobileCookingData } from "../../web/core/domains/meals/catalogue";
import { parseMeals } from "../../web/core/domains/meals/planning";
import { parseRecovery } from "../../web/core/domains/meals/recovery";
import { parseMobileMonsterData } from "../../web/core/domains/monsters/catalogue";
import { parseMobileMonsterRewards } from "../../web/core/domains/monsters/rewards";
import { parseMobilePlantsData } from "../../web/core/domains/plants/validation";
import { parseProcessing } from "../../web/core/domains/processing/planning";
import datasets from "../../web/mobile/datasets.json";
import { catalogueIconIds } from "../../web/mobile/src/features/catalogue/categories";
import { precomputeCatalogueCounts } from "../../web/mobile/src/features/catalogue/precompute-counts";
import { parsePlanningSettings } from "../../web/mobile/src/features/planning/processing-ways";
import { createArtisanDelivery } from "./artisan-delivery";

/** 比较每个消费字段，来源证据仍保存在标准 JSON 中。 */
function consumerFacts(
  canonical: { profiles: Record<string, unknown> },
  catalogue: boolean,
) {
  const profiles = Object.fromEntries(
    Object.entries(canonical.profiles).map(([id, profile]) => {
      const facts = profile as MobileFishProfile & {
        provenance: {
          capturedAt?: string;
          environmentLabel?: string;
          limitations?: string[];
        };
      };
      const provenance = { ...facts.provenance };
      delete provenance.capturedAt;
      delete provenance.environmentLabel;
      delete provenance.limitations;
      return [
        id,
        {
          ...facts,
          provenance,
          ...(catalogue && {
            sites: facts.sites.map((site) => {
              if (!site.access) {
                return site;
              }
              const access: typeof site.access & { locationId?: string } = {
                ...site.access,
              };
              delete access.locationId;
              return { ...site, access };
            }),
          }),
        },
      ];
    }),
  );
  return { ...canonical, profiles };
}

/** 在写盘前核对现役输入并准备完整的同批派生资料。 */
export function prepareMobileDataFiles(directory: string) {
  const validation = new Set<keyof typeof datasets>();
  const readInput = (name: string): unknown =>
    JSON.parse(readFileSync(path.join(directory, name), "utf8"));

  function verify<T>(
    name: keyof typeof datasets,
    parse: (value: unknown) => T,
    read = readInput,
  ): T {
    const expected = datasets[name];
    const canonical = read(`${name}.json`);
    const validated = parse(canonical);
    const consumer =
      name === "catalogue" || name === "cooking"
        ? consumerFacts(
            canonical as Parameters<typeof consumerFacts>[0],
            name === "catalogue",
          )
        : canonical;
    if (!isDeepStrictEqual(consumer, validated)) {
      throw new Error(`Dataset is not runtime-ready: ${name}`);
    }
    if (expected.h5 === "packed" || expected.weapp === "packed") {
      const carrier = read(`${name}.packed.json`) as {
        encoding?: unknown;
        jsonBytes?: unknown;
        data?: unknown;
      } | null;
      if (
        !carrier ||
        Object.keys(carrier).sort().join() !== "data,encoding,jsonBytes" ||
        carrier.encoding !== "gzip-base64" ||
        typeof carrier.jsonBytes !== "number" ||
        !Number.isSafeInteger(carrier.jsonBytes) ||
        carrier.jsonBytes <= 0 ||
        carrier.jsonBytes > 64 * 1024 * 1024 ||
        typeof carrier.data !== "string" ||
        carrier.data.length > 64 * 1024 * 1024
      ) {
        throw new Error(`Invalid packed metadata for ${name}`);
      }
      const zipped = Buffer.from(carrier.data, "base64");
      if (zipped.toString("base64") !== carrier.data) {
        throw new Error(`Invalid packed Base64 for ${name}`);
      }
      const bytes = gunzipSync(zipped, { maxOutputLength: carrier.jsonBytes });
      if (
        bytes.length !== carrier.jsonBytes ||
        !isDeepStrictEqual(JSON.parse(bytes.toString("utf8")), canonical)
      ) {
        throw new Error(`Packed and standard facts differ for ${name}`);
      }
    }
    validation.add(name);
    return validated;
  }
  const fishData = verify("catalogue", parseMobileFishData);
  const cropData = verify("crops", parseMobileCropData);
  const forageData = verify("forage", parseMobileForageData);
  const equipmentData = verify("equipment", parseMobileEquipmentData);
  const artisanData = parseMobileArtisanData(
    unpackArtisanDetail(readInput("artisan.json")),
  );
  const plantsData = verify("plants", parseMobilePlantsData);
  const deviceData = verify("devices", parseMobileDeviceData);
  const animalData = verify("animals", parseMobileAnimalData);
  const cookingData = verify("cooking", parseMobileCookingData);
  const monsterData = verify("monsters", parseMobileMonsterData);
  const monsterRewards = verify("monster-rewards", parseMobileMonsterRewards);
  verify("planting-planning", parsePlantingPlanning);
  verify("planning-settings", parsePlanningSettings);
  verify("waters-planning", parseWaters);
  verify("processing-planning", parseProcessing);
  verify("livestock-planning", parseAnimalPlans);
  verify("meals-planning", parseMeals);
  verify("recovery-planning", parseRecovery);
  verify("equipment-comparison", parseComparisons);
  for (const data of [
    cropData,
    forageData,
    equipmentData,
    artisanData,
    plantsData,
    deviceData,
    animalData,
    cookingData,
  ]) {
    for (const profile of ["vanilla", "modded"] as const) {
      const expected = fishData.profiles[profile].provenance;
      const actual = data.profiles[profile].provenance;
      if (
        actual.sourceId !== expected.sourceId ||
        actual.gameVersion !== expected.gameVersion
      ) {
        throw new Error("Catalogue counts require same-source domain facts");
      }
    }
  }
  const monsterSource = monsterData.provenance;
  const catalogueSource = fishData.profiles.modded.provenance;
  if (
    monsterSource.sourceId !== catalogueSource.sourceId ||
    monsterSource.gameVersion !== catalogueSource.gameVersion ||
    !isDeepStrictEqual(monsterSource, monsterRewards.provenance)
  ) {
    throw new Error("Catalogue counts require same-source monster facts");
  }

  const files = createArtisanDelivery(artisanData);
  function readDerived(name: string): unknown {
    const content = files.get(name);
    if (content === undefined) {
      throw new Error(`Missing derived mobile data: ${name}`);
    }
    return JSON.parse(content);
  }

  verify(
    "artisan-index",
    (value) => parseArtisanListData(value, "artisan"),
    readDerived,
  );
  verify(
    "honey-index",
    (value) => parseArtisanListData(value, "honey"),
    readDerived,
  );
  if (validation.size !== Object.keys(datasets).length) {
    throw new Error("A delivered mobile dataset lacks a domain verifier");
  }

  const counts = precomputeCatalogueCounts({
    fish: fishData,
    crops: cropData,
    forage: forageData,
    equipment: equipmentData,
    artisan: artisanData,
    plants: plantsData,
    devices: deviceData,
    animals: animalData,
    cooking: cookingData,
    monsters: monsterData,
  });
  files.set("catalogue-counts.json", JSON.stringify(counts));
  return { catalogueIconIds, files };
}
