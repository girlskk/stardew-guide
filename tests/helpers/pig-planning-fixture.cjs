// Explicit pig planning facts for pure animal tests; no product/evidence I/O.
"use strict";
module.exports = Object.freeze({
  id: "Pig:annual-average-foraging",
  animalId: "Pig",
  seasonDays: 28,
  seasonsPerYear: 4,
  defaultForageDaysPerSeason: 17.3,
  defaultTrufflesPerForageDay: 3,
  referenceAnnualWeatherDays: 69.334,
  firstYearAnnualWeatherDays: 69.066,
  referenceWeatherDaysBySeason: Object.freeze({
    spring: 23.425,
    summer: 22.484,
    fall: 23.425,
    winter: 0,
  }),
  continuationFriendshipDivisor: 1500,
  sourceRefs: Object.freeze(["fixture:native-pig-planning"]),
});
