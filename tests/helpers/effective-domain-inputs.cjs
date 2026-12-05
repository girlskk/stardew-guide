"use strict";
// Explicit current input construction for small independent domain fixtures.
const Input = require("../../web/pc/contracts/effective-input.js");
const Crops = require("../../web/pc/features/crops/content-model.js");
const Animals = require("../../web/pc/features/animals/content-model.js");
const Fish = require("../../web/pc/features/fish/content-model.js");
const Cooking = require("../../web/pc/features/cooking/content-model.js");
const context = (environment, contentPacks = null) =>
  Input.create({ environment, contentPacks });
function crops(data) {
  const plants = Object.fromEntries(
    data.catalogue.plants.map((plant) => [plant.id, { pack: plant.pack }]),
  );
  const items = Object.fromEntries(
    data.catalogue.plants.flatMap((plant) =>
      Object.keys(plant.produceTypesByItem).map((id) => [id, plant.pack]),
    ),
  );
  const machines = Object.fromEntries(
    data.catalogue.devices
      .filter((device) => !device.chain)
      .flatMap((device) =>
        (device.machines || [device.id]).map((id) => [id, "V"]),
      ),
  );
  for (const row of data.registry || []) {
    items[row.itemId] ??= plants[row.plantingId]?.pack;
    for (const id of row.machineIds) {
      machines[id] ??= "V";
    }
  }
  const content = {
    plants: { ...plants, ...data.content?.plants },
    items: { ...items, ...data.content?.items },
    machines: { ...machines, ...data.content?.machines },
  };
  const acquisitions = Object.fromEntries(
    Object.entries(data.acquisitions || data.plantAcquisition).map(
      ([id, row]) => [
        id,
        {
          ...row,
          cultivation:
            data.catalogue.plants.find((plant) => plant.id === id)?.kindId ===
            "crop"
              ? {
                  locationPolicy: "unrestricted",
                  outdoorSeasonal: true,
                  yearRoundLocations: ["greenhouse", "gingerIsland"],
                  raised: false,
                  needsWatering: true,
                  isPaddy: false,
                  earlyHarvest: null,
                }
              : null,
        },
      ],
    ),
  );
  const methods = data.methods
    ? { ...data.methods, paddyGrowth: {}, paddyAgriculturistGrowth: {} }
    : data.methods;
  const equipment = data.equipment
    ? {
        ...data.equipment,
        devices: data.equipment.devices.map((device) => ({
          ...device,
          operation: {
            facts: [],
            consumables: [],
            sourceRefs: ["fixture:current-operation"],
          },
        })),
      }
    : data.equipment;
  return Crops.resolve(
    { ...data, content, acquisitions, methods, equipment },
    context(data.catalogue.profile, data.selectedContent ?? null),
  );
}
const animals = (data, selected = null) =>
  Animals.resolve(
    {
      ...data,
      routes: Object.fromEntries(
        Object.entries(data.routes).map(([id, qualities]) => [
          id,
          Object.fromEntries(
            Object.entries(qualities).map(([quality, routes]) => [
              quality,
              routes.map((route) => ({
                ...route,
                preserve: route.preserve ?? null,
                steps: route.steps.map((step) => ({
                  ...step,
                  preserve: step.preserve ?? null,
                })),
              })),
            ]),
          ),
        ]),
      ),
    },
    context(data.profile, selected),
  );
const fish = (data, { selectedPacks = null } = {}) =>
  Fish.resolve(
    {
      ...data,
      fish: data.fish.map((row) => ({
        ...row,
        catchProfile: {
          methodId: "unrecorded",
          difficulty: null,
          motionId: null,
          minLengthInches: null,
          maxLengthInches: null,
          sourceRefs: [],
        },
      })),
      sites: {
        ...data.sites,
        sites: data.sites.sites.map((row) => ({
          ...row,
          access: {
            locationId: row.locationId,
            coverage: "unknown",
            routeText: "",
            requirementsText: "独立样例尚未收录进入条件",
            sourceRefs: ["fixture:current-access"],
          },
        })),
      },
    },
    context(data.ponds.snapshot.profile, selectedPacks),
  );
const cooking = (data, selected = null) =>
  Cooking.resolve(
    require("./current-cooking-facts.cjs").build(data),
    context(data.profile, selected),
  );
module.exports = { Input, context, crops, animals, fish, cooking };
