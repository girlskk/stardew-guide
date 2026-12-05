const Input = require("../../web/pc/contracts/effective-input.js");
const FishContent = require("../../web/pc/features/fish/content-model.js");
// Offline ownership/closure checks against freshly built, verified datasets.
const assert = require("node:assert/strict");
require("./check-fish-content.cjs");
require("./check-animal-content.cjs");
const { readInputs } = require("../helpers/scenario-inputs.cjs");
const FishApplication = require("../../web/pc/features/fish/application.js");
const AnimalContent = require("../../web/pc/features/animals/content-model.js");
const { json: readBlock } = require("../helpers/handbook-fixtures.cjs");
for (const { profile, read, bundle } of readInputs()) {
  const fish = read("fish-prices.json");
  const ponds = read("fish-ponds.json");
  const sites = read("fishing-sites-data.json");
  const animals = read("animal-data.json");
  const sources = readBlock(bundle.pages.fish, "fish-source-data");
  const processing = readBlock(bundle.pages.fish, "fish-processing-data");
  const packs = ["MC", "MF", "AM", "SVE", "RSV", "ES", "SNS", "BF"];
  const owns = (pack, selected) => pack === "V" || selected.includes(pack);
  assert(
    fish.every((f) => f.habitats.every((h) => h.contentPack)),
    "Build fish habitat ownership first",
  );
  assert(
    sites.sites.every((s) => s.contentPack),
    "Build site ownership first",
  );
  assert(
    ponds.fish.every((f) => (f.rewards || []).every((r) => r.contentPack)),
    "Build pond reward ownership first",
  );
  assert(
    animals.machinePacks &&
      Object.values(animals.routes).every((qs) =>
        Object.values(qs).every((rs) =>
          rs.every((r) => Array.isArray(r.contentPacks)),
        ),
      ),
    "Build full route ownership first",
  );
  function context(selected = null) {
    return FishApplication.create({
      input: FishContent.resolve(
        { fish, ponds, sites, sources, processing },
        Input.create({ environment: profile, contentPacks: selected }),
      ),
    });
  }
  let combinations = 0;
  for (
    let mask = 0;
    mask < (profile === "vanilla" ? 1 : 1 << packs.length);
    mask++
  ) {
    const selected = packs.filter((_, i) => mask & (1 << i));
    const application = context(selected);
    const F = application.datasets();
    const visible = F.projectedFish;
    const visibleIds = new Set(visible.map((f) => f.id));
    const pd = F.projectedPonds;
    const sd = F.projectedSites;
    const ad = AnimalContent.project(animals, selected);
    for (const row of visible) {
      assert.equal(
        application.entity({ kind: "fish", id: row.id }),
        row,
        "Native-ID detail targets use the current content projection, including habitat owners",
      );
    }
    assert(
      visible.every(
        (f) =>
          owns(f.contentPack, selected) &&
          f.habitats.every((h) => owns(h.contentPack, selected)),
      ),
    );
    assert.equal(
      F.allFish.length,
      fish.length,
      "Full probability pool is retained",
    );
    for (const s of sd.sites) {
      assert(owns(s.contentPack, selected));
      assert(s.entries.some((e) => visibleIds.has(e.fish)));
      assert.equal(
        s.entries,
        sites.sites.find((x) => x.id === s.id).entries,
        "Do not mutate active fish competition",
      );
    }
    for (const f of pd.fish) {
      assert(owns(f.contentPack, selected));
      const original = ponds.fish.find((x) => x.id === f.id);
      for (const [i, r] of (f.rewards || []).entries()) {
        assert(owns(r.contentPack, selected));
        const j = original.rewards.indexOf(r);
        assert(j >= 0);
        for (const [pop, state] of Object.entries(f.byPopulation)) {
          assert.equal(
            state.probabilities[i],
            original.byPopulation[pop].probabilities[j],
          );
        }
      }
    }
    assert(ad.animals.every((a) => owns(a.contentPack, selected)));
    const animalIds = new Set(ad.animals.map((a) => a.id));
    assert(
      ad.products.every(
        (p) =>
          owns(p.contentPack, selected) &&
          p.animalIds.every((id) => animalIds.has(id)) &&
          !Object.hasOwn(p, "animals"),
      ),
    );
    assert(pd.fish.every((row) => !Object.hasOwn(row, "specialNames")));
    assert(
      Object.keys(ad.machines).every((id) =>
        owns(ad.machinePacks[id], selected),
      ),
    );
    for (const [raw, qualities] of Object.entries(ad.routes)) {
      assert(ad.objects[raw]);
      for (const routes of Object.values(qualities)) {
        for (const r of routes) {
          assert(r.contentPacks.every((p) => owns(p, selected)));
          assert(r.machines.every((m) => m in ad.machines));
          assert(ad.objects[r.output]);
          assert(r.fuels.every(([id]) => ad.objects[id]));
        }
      }
    }
    const M = require("../../web/core/domains/animals/planning.js").create(ad);
    const state = {
      devices: Object.keys(ad.machines),
      days: 28,
      friendship: 1000,
      quality: "expected",
      artisan: true,
      rancher: false,
      coal: 250,
      hayDays: 28,
      hayPrice: 50,
      pigForageDaysPerSeason: 28,
      truffles: 3,
      luck: 0,
      foragingLevel: 0,
    };
    for (const a of ad.animals) {
      assert(Number.isFinite(M.animal(a, state).daily));
    }
    application.dispose();
    combinations++;
  }
  for (const selection of profile === "vanilla"
    ? [undefined]
    : [undefined, packs]) {
    const app = context(selection);
    const F = app.datasets();
    assert.equal(F.projectedFish, fish);
    assert.equal(F.projectedPonds, ponds);
    assert.equal(F.projectedSites, sites);
    assert.equal(
      AnimalContent.project(
        animals,
        selection === undefined ? null : selection,
      ),
      animals,
    );
    app.dispose();
  }
  const none = context([]);
  assert.equal(none.datasets().projectedFish.length, 71);
  assert.equal(AnimalContent.project(animals, []).animals.length, 14);
  none.dispose();
  if (profile !== "vanilla") {
    const sns = context(["SNS"]);
    assert(
      sns
        .datasets()
        .projectedFish.some((f) =>
          f.habitats.some((h) => h.locationId === "EastScarp_DruidGrove"),
        ),
      "SNS locations are not incorrectly owned by ES",
    );
    sns.dispose();
    const sve = context(["SVE"]);
    const butter = sve
      .datasets()
      .projectedPonds.fish.find((f) => f.id.endsWith("_Butterfish"));
    assert(
      butter && !butter.rewards.some((r) => r.id === "Cornucopia_Butter"),
      "Hidden AM reward is removed from an SVE pond",
    );
    sve.dispose();
  }
  console.log(
    `Fish/animal content filters ${profile}: ${combinations} combinations, ` +
      "ownership, route closure, finite calculations, pond probability invariance, " +
      "and full-selection identity passed.",
  );
}
