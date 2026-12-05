const WORK = require("node:path").resolve(__dirname, "../..");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { readInputs } = require("../helpers/scenario-inputs.cjs");
for (const inputs of readInputs()) {
  const D = inputs.read("animal-data.json");
  const M = require("../../web/core/domains/animals/planning.js").create(D);
  const Presentation = require("../../web/pc/features/animals/presenter.js");
  const P = Presentation.create(D);
  const devices = [
    ...new Set(
      Object.values(D.routes).flatMap((qs) =>
        Object.values(qs).flatMap((rs) => rs.flatMap((r) => r.machines)),
      ),
    ),
  ];
  const state = {
    devices,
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
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);
  const animal = (id) => D.animals.find((a) => a.id === id);
  assert.equal(Presentation.equipmentDays(0.0375), "<0.1");
  assert.equal(
    Presentation.stepTime({ minutes: 60, calendarDays: null, days: 0.0375 }),
    "<0.1 天",
  );
  assert.equal(
    Presentation.stepTime({ minutes: null, calendarDays: 7, days: 7 }),
    "7 天",
  );
  near(M.slime({ ...state, slimes: 20, water: 4 }, 28).eggValue, 1502.8125);
  near(M.best("289", 4, { ...state, devices: ["24"] }).value, 5320);
  near(M.best("440", 4, { ...state, devices: ["17"] }).value, 1316);
  near(
    M.animal(animal("Pig"), { ...state, pigForageDaysPerSeason: 0 }).units,
    0,
  );
  if (D.profile === "vanilla") {
    assert.equal(D.animals.length, 14);
    near(M.best("176", 0, state).value, 266);
    assert.ok(!JSON.stringify(D.routes).includes("Cornucopia"));
  } else {
    assert.equal(D.animals.length, 21);
    near(M.best("186", 0, state).value, 1038);
    near(M.best("438", 0, state).value, 1990);
    near(M.best("305", 0, state).value, 1120);
    near(M.animal(animal("White Cow"), state).daily, 988);
    near(M.animal(animal("Goat"), state).daily, 945);
    const goose = M.produceChoices(
      animal("FlashShifter.StardewValleyExpandedCP_Goose").ProduceItemIds,
      state,
    );
    near(goose.find(([id]) => id.endsWith("_Golden_Goose_Egg"))[1], 0.005);
    const nanny = animal("LemurKat.EastScarp_VoidNanny");
    assert.equal(
      JSON.stringify(M.qualities(nanny, state)),
      JSON.stringify(M.qualities(nanny, { ...state, shepherd: true })),
    );
    const billy = animal("LemurKat.EastScarp_VoidBilly");
    near(M.animal(billy, { ...state, friendship: 0 }).units, 0);
    near(
      M.animal(billy, { ...state, friendship: 1, shepherd: true }).units,
      14,
    );
    const pheasant = animal("LemurKat.EastScarp_GoldenPheasantHen");
    const pheasantResult = M.animal(pheasant, state);
    assert.ok(
      pheasantResult.products.some(
        (product) =>
          product.itemId === "EastScarp_PheasantEgg_male" &&
          product.probability > 0,
      ),
    );
    assert.ok(
      P.animal(pheasantResult).display.products.includes(
        D.objects.EastScarp_PheasantEgg_male.name,
      ),
    );
    const ageThenSmoke = D.routes["438"][0].filter(
      (r) =>
        r.machines.join(",") === "16,163,Cornucopia_DeluxeSmoker" &&
        r.quality === 4,
    );
    const smokeThenAge = D.routes["438"][0].filter(
      (r) =>
        r.machines.join(",") === "16,Cornucopia_DeluxeSmoker,163" &&
        r.quality === 4,
    );
    assert.ok(ageThenSmoke.length && smokeThenAge.length);
    near(M.routeValue(ageThenSmoke[0], state), 1990);
    near(M.routeValue(smokeThenAge[0], state), 1990);
    // Actual native fuel routes: cash coal assumption, ordinary auxiliary quality,
    // profession-adjusted opportunity cost, and per-primary-input batch scaling.
    const fuelRoute = (input, quality, output, fuel) => {
      const route = D.routes[input][quality].find(
        (value) =>
          value.output === output && value.fuels.some(([id]) => id === fuel),
      );
      assert.ok(
        route,
        `Missing current native fuel route ${input}/${quality}/${output}/${fuel}`,
      );
      return route;
    };
    const plain = { ...state, artisan: false, rancher: false };
    const smoke = fuelRoute("176", 0, "Cornucopia_SmokedEgg", "382");
    assert.deepEqual(smoke.fuels, [["382", 1]]);
    for (const [coal, expected] of [
      [0, 100],
      [25, 75],
      [250, -150],
    ]) {
      near(M.routeValue(smoke, { ...plain, coal }), expected);
    }
    for (const [coal, net, gain] of [
      [0, 100, 50],
      [25, 75, 25],
      [250, -150, -200],
    ]) {
      const row = M.productRows(0, "all", { ...plain, coal }).find(
        (value) => value.route === smoke,
      );
      assert.ok(row);
      near(row.gross, 100);
      near(row.net, net);
      near(row.gain, gain);
    }
    near(
      M.routeValue(smoke, { ...plain, coal: 0 }) -
        M.routeValue(smoke, { ...plain, coal: 250 }),
      250,
    );
    const wax = fuelRoute(
      "184",
      0,
      "Cornucopia_SnackCheese",
      "Cornucopia_Beeswax",
    );
    const largeEgg = fuelRoute("430", 0, "Cornucopia_TruffleMayonnaise", "174");
    const egg = fuelRoute("430", 0, "Cornucopia_TruffleMayonnaise", "176");
    for (const [settings, waxNet, largeEggNet, eggNet] of [
      [plain, 520, 1705, 1150],
      [{ ...plain, rancher: true }, 664, 2046, 1380],
      [{ ...plain, artisan: true }, 728, 2425, 1630],
    ]) {
      near(M.routeValue(wax, settings), waxNet);
      near(M.routeValue(largeEgg, settings), largeEggNet);
      near(M.routeValue(egg, settings), eggNet);
    }
    const artisanTruffle = M.productRows(0, "all", state).find(
      (row) => row.route === largeEgg,
    );
    near(artisanTruffle.raw, 625);
    near(artisanTruffle.gross, 2520);
    near(artisanTruffle.net, 2425);
    near(artisanTruffle.gain, 1800);
    const waxRow = M.productRows(0, "all", plain).find(
      (row) => row.route === wax,
    );
    near(waxRow.gross, 720);
    near(waxRow.net, 520);
    near(waxRow.gain, 395);
    const goldMilk = fuelRoute(
      "184",
      2,
      "Cornucopia_SnackCheese",
      "Cornucopia_Beeswax",
    );
    near(M.sale("184", 2, plain), 187);
    near(M.routeValue(goldMilk, plain), 520);
    near(M.routeValue(goldMilk, plain) - M.sale("184", 2, plain), 333);
    const iridiumEgg = fuelRoute("176", 4, "Cornucopia_SmokedEgg", "382");
    near(M.routeValue(iridiumEgg, plain), -50);
    near(M.routeValue(iridiumEgg, plain) - M.sale("176", 4, plain), -150);
    const scaledWax = fuelRoute(
      "EastScarp_Pheasant_Feather",
      0,
      "Cornucopia_WaxMelts",
      "Cornucopia_Beeswax",
    );
    near(scaledWax.amount, 0.2);
    assert.deepEqual(scaledWax.fuels, [["Cornucopia_Beeswax", 0.2]]);
    near(M.routeValue(scaledWax, plain), 1322.4);
    near(M.routeValue(scaledWax, { ...plain, artisan: true }), 1851.2);
  }
  console.log(
    `Animal model ${D.profile}: profile isolation, production conditions, ` +
      "quantities, cask paths, prices, and time display passed.",
  );
}
