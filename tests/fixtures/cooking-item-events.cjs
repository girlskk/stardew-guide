/* Native 5407917 facts, hand-written independently of the production formatter. */
"use strict";
module.exports = function susanItemEvents() {
  return {
    eventId: "5407917",
    playerScope: "any-player",
    contentPack: "SVE",
    prices: {
      303: { base: 300, active: 450 },
      346: { base: 200, active: 300 },
      459: { base: 300, active: 450 },
    },
    consumption: [
      {
        itemId: "(O)348",
        preserve: null,
        baseEdibility: 20,
        activeEdibility: 60,
        sourceRefs: [
          "native:SVE/SpecialOrder/Changes/13",
          "native:Object.consumption",
        ],
        variants: [
          {
            variantId: "(O)348|quality:0",
            qualityId: "0",
            base: { energy: 50, health: 22 },
            active: { energy: 150, health: 67 },
          },
          {
            variantId: "(O)348|quality:1",
            qualityId: "1",
            base: { energy: 70, health: 31 },
            active: { energy: 210, health: 94 },
          },
          {
            variantId: "(O)348|quality:2",
            qualityId: "2",
            base: { energy: 90, health: 40 },
            active: { energy: 270, health: 121 },
          },
          {
            variantId: "(O)348|quality:4",
            qualityId: "4",
            base: { energy: 130, health: 58 },
            active: { energy: 390, health: 175 },
          },
        ],
      },
    ],
    sourceRefs: ["native:SVE/SpecialOrder/Changes/13,23,24,25"],
  };
};
