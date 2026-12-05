"use strict";
const assert = require("node:assert/strict");
const M = require("../../web/pc/features/fish/content-model.js");
const habitat = (contentPack, season) => ({
  contentPack,
  seasons: [season],
  season,
  time: "explicit-time",
  location: contentPack,
  locationId: contentPack,
  locationAreaId: null,
  capture: { times: [[600, 2600]] },
  magic: false,
});
const records = [
  {
    id: "local",
    contentPack: "V",
    pack: "任意译名",
    habitats: [habitat("V", "spring"), habitat("RSV", "winter")],
  },
  {
    id: "foreign",
    contentPack: "RSV",
    pack: "原版",
    habitats: [habitat("RSV", "fall")],
  },
];
const before = JSON.stringify(records);
const base = M.create([]);
const projected = base.fish(records);
assert.deepEqual(
  projected.rows.map((row) => row.id),
  ["local"],
);
assert.deepEqual(projected.rows[0].habitatSeasons, ["spring"]);
assert.deepEqual(projected.summaries.get("local"), {
  seasons: ["spring"],
  times: ["explicit-time"],
  locations: ["V"],
});
assert.equal(JSON.stringify(records), before);
assert.equal(M.create(null).fish(records).rows, records);
assert.deepEqual(
  M.create(["CR"]).fish(records),
  base.fish(records),
  "An enabled cooking-only pack leaves the fish projection at its native base scope",
);
assert.deepEqual(
  M.create(["RSV", "CR"]).fish(records),
  M.create(["RSV"]).fish(records),
  "A cooking-only pack does not change visible fish or habitats",
);
const places = [
  {
    ...habitat("V", "spring"),
    locationId: "Town",
    location: "相同地点",
    time: "首时间",
  },
  {
    ...habitat("V", "spring"),
    locationId: "Town",
    location: "另一译名",
    time: "另一时间",
  },
  {
    ...habitat("V", "spring"),
    locationId: "Town",
    locationAreaId: "River",
    location: "相同地点",
    time: "第三时间",
  },
  {
    ...habitat("V", "winter"),
    locationId: "Forest",
    location: "相同地点",
    season: "spring",
    time: "首时间",
    capture: { times: [[1800, 2600]] },
  },
];
const placeBefore = JSON.stringify(places);
const placeProjection = base.fish([
  { id: "places", contentPack: "V", habitats: places },
]);
assert.deepEqual(
  M.habitatLocations(places).map((value) => [
    value.locationId,
    value.locationAreaId,
  ]),
  [
    ["Town", null],
    ["Town", "River"],
    ["Forest", null],
  ],
);
assert.deepEqual(
  placeProjection.summaries.get("places"),
  {
    seasons: ["spring", "winter"],
    times: ["首时间", "首时间"],
    locations: ["相同地点", "相同地点", "相同地点"],
  },
  "Time and place facts remain distinct even when their labels collide",
);
assert.equal(
  placeProjection.rows[0].habitatVaries,
  true,
  "Different season IDs cannot be hidden by equal season labels",
);
const repeatedSeason = places.slice(0, 2).map((value, index) => ({
  ...value,
  season: index ? "任意不同季节译名" : "春",
}));
assert.equal(
  base.fish([{ id: "same-season", contentPack: "V", habitats: repeatedSeason }])
    .rows[0].habitatVaries,
  false,
  "Display season text cannot invent a fact difference",
);
const reorderedSeason = places.slice(0, 2).map((value, index) => ({
  ...value,
  seasons: index ? ["summer", "spring"] : ["spring", "summer"],
}));
assert.equal(
  base.fish([
    { id: "reordered-season", contentPack: "V", habitats: reorderedSeason },
  ]).rows[0].habitatVaries,
  false,
  "Equivalent season IDs use the canonical spring/summer/fall/winter order",
);
assert.equal(JSON.stringify(places), placeBefore);
for (const selection of [null, []]) {
  for (const changed of [
    (value) => {
      delete value.locationId;
    },
    (value) => {
      value.locationId = "";
    },
    (value) => {
      value.locationId = " ";
    },
    (value) => {
      value.locationId = " Town";
    },
    (value) => {
      delete value.locationAreaId;
    },
    (value) => {
      value.locationAreaId = 3;
    },
    (value) => {
      value.locationAreaId = "";
    },
    (value) => {
      value.locationAreaId = " ";
    },
    (value) => {
      value.locationAreaId = " River";
    },
    (value) => {
      delete value.capture;
    },
    (value) => {
      value.capture.times = [[600, "2600"]];
    },
    (value) => {
      value.seasons = ["春"];
    },
  ]) {
    const invalid = structuredClone(records);
    changed(invalid[0].habitats[0]);
    assert.throws(() => M.create(selection).fish(invalid), /habitat requires/);
  }
}
assert.deepEqual(
  M.create(["RSV"])
    .fish(records)
    .rows.map((row) => row.id),
  ["local", "foreign"],
);
for (const selection of [
  undefined,
  {},
  "RSV",
  ["unknown"],
  ["V"],
  ["RSV", "RSV"],
  Array(1),
]) {
  assert.throws(() => M.create(selection));
}
for (const field of [undefined, "", "unknown"]) {
  for (const selection of [null, []]) {
    assert.throws(() =>
      M.create(selection).fish([{ ...records[0], contentPack: field }]),
    );
  }
}
const rewards = [
  {
    id: "hidden",
    contentPack: "AM",
    roe: false,
    reachable: true,
    name: "hidden",
  },
  { id: "shown", contentPack: "V", roe: false, reachable: true, name: "shown" },
];
const ponds = {
  fish: [
    {
      id: "local",
      pack: "anything",
      contentPack: "V",
      rewards,
      byPopulation: {
        1: { probabilities: [0.6, 0.08], anyChance: 0.68, roeMean: 0 },
      },
    },
  ],
};
const pondBefore = JSON.stringify(ponds);
const result = base.ponds(ponds).fish[0];
assert.deepEqual(
  result.rewards.map((reward) => reward.id),
  ["shown"],
);
assert.deepEqual(result.byPopulation["1"].probabilities, [0.08]);
assert.equal(result.byPopulation["1"].anyChance, 0.08);
assert.equal(JSON.stringify(ponds), pondBefore);
assert.equal(M.create(null).ponds(ponds), ponds);
assert(
  !Object.hasOwn(result, "specialNames"),
  "Unused name-only reward inventory stays absent",
);
assert.throws(() =>
  base.ponds({ fish: [{ ...ponds.fish[0], contentPack: undefined }] }),
);
const entries = [{ fish: "local" }, { fish: "foreign" }];
const sites = {
  sites: [
    { id: "local-site", contentPack: "V", entries },
    { id: "foreign-site", contentPack: "RSV", entries },
  ],
};
const siteResult = base.sites(sites, projected.rows);
assert.deepEqual(
  siteResult.sites.map((site) => site.id),
  ["local-site"],
);
assert.equal(
  siteResult.sites[0].entries,
  entries,
  "Full competition entries survive a visible-row projection",
);
assert.equal(M.create(null).sites(sites, records), sites);
console.log(
  "PASS fish content: stable owners independent of labels, explicit " +
    "season summaries, immutable inputs, complete competition and original " +
    "reward probabilities",
);
