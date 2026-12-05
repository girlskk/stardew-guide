// 用于纯动物测试的明确养猪规划事实，不读取产品或来源证据。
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
