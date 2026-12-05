const WORK = require("node:path").resolve(__dirname, "../..");
// Exercise the real generated profiles through the browser probability model.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");
const context = { window: {} };
vm.runInNewContext(
  fs.readFileSync(
    path.join(WORK, ".build/pc/browser-runtime/fish-sites.js"),
    "utf8",
  ),
  context,
);
const M = context.FishingSiteModel;
const { readInputs } = require("../helpers/scenario-inputs.cjs");
for (const { profile, read } of readInputs()) {
  const fish = new Map(read("fish-prices.json").map((f) => [f.id, f]));
  const sites = read("fishing-sites-data.json").sites;
  const beach = sites.find((s) => s.locationId === "Beach");
  const s = {
    season: "winter",
    day: 8,
    time: 2000,
    weather: "dry",
    level: 10,
    depth: 5,
    perfect: 0,
    bobbers: 0,
    profession: 0,
    artisan: false,
    rivera: false,
    events: [],
    assumeEvents: false,
  };
  const row = (site, state, id = "151") =>
    M.evaluate(site, state, fish).rows.find((r) => r.fish.id === id);
  assert(row(beach, s)?.p > 0, "ordinary winter night squid must be included");
  assert(
    !row(beach, { ...s, time: 1200 }),
    "ordinary winter noon has no squid",
  );
  assert(
    row(beach, { ...s, day: 12, time: 1200 })?.p > 0,
    "SquidFest daytime squid must be included",
  );
  const festivalNight = { ...s, day: 12 };
  const full = row(beach, festivalNight).p;
  const collapsed = {
    ...beach,
    entries: beach.entries.filter((e) => e.fish !== "151" || e.ignore),
  };
  assert(
    full > row(collapsed, festivalNight).p,
    "normal and festival rules must both affect odds",
  );
  const night = sites.find((s) => s.locationId === "BeachNightMarket");
  assert(
    night.entries
      .filter((e) => e.fish === "151")
      .every((e) => !e.notes.includes("鱿鱼节")),
  );
  // Isolate date gates from the explicitly unmodeled inherited location.
  const nightSquid = night.entries.filter((e) => e.fish === "151");
  assert(
    nightSquid.every((e) =>
      e.issueCodes.every((code) => code === "inherited-location"),
    ),
  );
  const dateOnly = {
    entries: nightSquid.map((e) => ({ ...e, issueCodes: [] })),
  };
  assert(row(dateOnly, { ...s, day: 15 })?.p > 0);
  assert(!row(dateOnly, { ...s, day: 12 }));
  assert(M.qualityDistribution(s)[2] > 0.999999);
  console.log(
    profile +
      ": actual model regression passed (winter squid / festival coexistence / night market dates)",
  );
}
