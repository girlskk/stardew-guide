// Shared production and processing rules for explicitly supplied animal facts.
((root) => {
  function create(D) {
    const P = D.pigPlanning;
    if (
      !P ||
      P.id !== "Pig:annual-average-foraging" ||
      P.animalId !== "Pig" ||
      ![
        "seasonDays",
        "seasonsPerYear",
        "defaultForageDaysPerSeason",
        "defaultTrufflesPerForageDay",
        "continuationFriendshipDivisor",
        "referenceAnnualWeatherDays",
        "firstYearAnnualWeatherDays",
      ].every((key) => typeof P[key] === "number" && Number.isFinite(P[key])) ||
      P.seasonDays <= 0 ||
      P.seasonsPerYear <= 0 ||
      P.continuationFriendshipDivisor <= 1000 ||
      P.defaultForageDaysPerSeason < 0 ||
      P.defaultForageDaysPerSeason > P.seasonDays ||
      P.defaultTrufflesPerForageDay < 0 ||
      ["referenceAnnualWeatherDays", "firstYearAnnualWeatherDays"].some(
        (key) => P[key] < 0 || P[key] > P.seasonDays * P.seasonsPerYear,
      ) ||
      !Number.isInteger(P.seasonDays) ||
      !Number.isInteger(P.seasonsPerYear) ||
      !P.referenceWeatherDaysBySeason ||
      !["spring", "summer", "fall", "winter"].every(
        (id) =>
          typeof P.referenceWeatherDaysBySeason[id] === "number" &&
          Number.isFinite(P.referenceWeatherDaysBySeason[id]) &&
          P.referenceWeatherDaysBySeason[id] >= 0 &&
          P.referenceWeatherDaysBySeason[id] <= P.seasonDays,
      ) ||
      !Array.isArray(P.sourceRefs) ||
      !P.sourceRefs.length ||
      P.sourceRefs.some((id) => typeof id !== "string" || !id) ||
      new Set(P.sourceRefs).size !== P.sourceRefs.length
    ) {
      throw new TypeError("Current explicit pig planning facts required");
    }
    const Q = [0, 1, 2, 4];
    const clamp = (x) => Math.max(0, Math.min(1, x));
    const animalsById = new Map(
      (D.animals || []).map((animal) => [animal.id, animal]),
    );
    function productOwners(product, house = "all") {
      if (
        !Array.isArray(product.animalIds) ||
        !product.animalIds.length ||
        new Set(product.animalIds).size !== product.animalIds.length
      ) {
        throw new Error(
          "Missing or invalid explicit animal owners: " + product.id,
        );
      }
      if (!["all", "Coop", "Barn"].includes(house)) {
        throw new Error("Invalid animal building identity");
      }
      return product.animalIds
        .map((id) => {
          if (typeof id !== "string" || !animalsById.has(id)) {
            throw new Error("Unknown animal owner: " + id);
          }
          return animalsById.get(id);
        })
        .filter((animal) => house === "all" || animal.House === house);
    }
    function price(id, base, q, s) {
      const o = D.objects[id];
      let mult = 1;
      if (s.rancher && o.rancherEligible) {
        mult = Math.fround(mult * Math.fround(1.2));
      }
      if (s.artisan && o.category === -26) {
        mult = Math.fround(mult * Math.fround(1.4));
      }
      if (s.tiller && [-75, -80, -79].includes(o.category)) {
        mult = Math.fround(mult * Math.fround(1.1));
      }
      if (s.tapper && o.category === -27) {
        mult = Math.fround(mult * Math.fround(1.25));
      }
      if (s.blacksmith && o.isBar) {
        mult = Math.fround(mult * Math.fround(1.5));
      }
      if (s.gemologist && [-2, -12].includes(o.category)) {
        mult = Math.fround(mult * Math.fround(1.3));
      }
      if (s.artifact && o.type === "Arch") {
        mult = Math.fround(mult * 3);
      }
      if (s.bearKnowledge && ["296", "410"].includes(id)) {
        mult = Math.fround(mult * 3);
      }
      return Math.floor(Math.fround(Math.floor(base * (1 + q * 0.25)) * mult));
    }
    const sale = (id, q, s) => price(id, D.objects[id].price, q, s);
    function routeValue(r, s) {
      const fuel = r.fuels.reduce(
        (sum, [id, n]) => sum + n * (id === "382" ? s.coal : sale(id, 0, s)),
        0,
      );
      return price(r.output, r.price, r.quality, s) * r.amount - fuel;
    }
    function eligible(id, q, s) {
      return (D.routes[id]?.[q] || []).filter((r) =>
        r.machines.every((m) => s.devices.includes(m)),
      );
    }
    function best(id, q, s) {
      let value = sale(id, q, s);
      let route = null;
      for (const r of eligible(id, q, s)) {
        const v = routeValue(r, s);
        if (v > value || (v === value && route && r.work < route.work)) {
          value = v;
          route = r;
        }
      }
      return { value, route };
    }
    // Identity comes only from stable input/output, fuel and rule IDs. Display
    // path text can be translated without changing the selected recipe.
    const routeIdentity = (route) =>
      route
        ? [
            route.output,
            route.quality,
            route.amount,
            route.fuels,
            route.steps.map((step) => [
              step.machine,
              step.rule,
              step.input,
              step.count,
              step.days,
            ]),
          ]
        : null;
    const productId = (item, quality, route) =>
      JSON.stringify([item, quality, routeIdentity(route)]);
    const choiceId = (item, route) =>
      JSON.stringify([item, routeIdentity(route)]);
    // Current in-memory projection: IDs and input quantities come from D; money
    // is g/input: gross is total final-product sales before auxiliary costs;
    // net deducts auxiliaries and gain also deducts the primary direct-sale value.
    // Work is device-day/input, batchMinutes is game-minute/batch
    // (null for direct sale). The primary input and aggregated fuels stay distinct.
    function productRows(quality, house, s) {
      if (!Q.includes(quality)) {
        throw new Error("Invalid animal product quality");
      }
      const rows = [];
      for (const p of D.products) {
        const owners = productOwners(p, house);
        if (!owners.length) {
          continue;
        }
        const raw = sale(p.id, quality, s);
        const b = best(p.id, quality, s);
        const candidates = eligible(p.id, quality, s);
        for (const route of [null, ...candidates]) {
          const gross = route
            ? price(route.output, route.price, route.quality, s) * route.amount
            : raw;
          const net = route ? routeValue(route, s) : raw;
          const fuels = new Map();
          for (const [id, n] of route?.fuels || []) {
            fuels.set(id, (fuels.get(id) || 0) + n);
          }
          rows.push({
            id: productId(p.id, quality, route),
            itemId: p.id,
            quality,
            animalIds: owners.map((animal) => animal.id),
            route,
            inputs: [
              { itemId: p.id, quantity: 1, kind: "product" },
              ...[...fuels].map(([itemId, quantity]) => ({
                itemId,
                quantity,
                kind: "fuel",
              })),
            ],
            raw,
            gross,
            net,
            gain: net - raw,
            work: route ? route.work : 0,
            batchMinutes: route
              ? route.steps.reduce(
                  (sum, step) =>
                    sum +
                    (step.calendarDays != null
                      ? step.calendarDays * 1600
                      : step.minutes != null
                        ? step.minutes
                        : step.days * 1600),
                  0,
                )
              : null,
            preferred: net === b.value,
          });
        }
      }
      return rows;
    }
    function qualities(a, s) {
      if (s.quality !== "expected") {
        return [[+s.quality, 1]];
      }
      const profession =
        a.ProfessionForQualityBoost === 2
          ? s.coopmaster
          : a.ProfessionForQualityBoost === 3
            ? s.shepherd
            : false;
      const score =
        s.friendship / 1000 + 255 / 225 - 1 + (profession ? 0.33 : 0);
      const ir = score >= 0.95 ? clamp(score / 2) : 0;
      const gold = (1 - ir) * clamp(score / 2);
      const silver = (1 - ir - gold) * clamp(score);
      return [
        [0, 1 - ir - gold - silver],
        [1, silver],
        [2, gold],
        [4, ir],
      ];
    }
    function forageQualities(s) {
      if (s.botanist) {
        return [[4, 1]];
      }
      const level = Number.isFinite(s.foragingLevel)
        ? Math.max(0, s.foragingLevel)
        : 0;
      const gold = clamp(Math.fround(level / 30));
      const silver = (1 - gold) * clamp(Math.fround(level / 15));
      return [
        [0, 1 - gold - silver],
        [1, silver],
        [2, gold],
      ];
    }
    function produceChoices(entries, s) {
      const eligible = (entries || []).filter(
        (p) => s.friendship >= (p.MinimumFriendship || 0),
      );
      const weights = new Map();
      function choose(i, p, selected) {
        if (i === eligible.length) {
          if (selected.length) {
            for (const item of selected) {
              weights.set(
                item.ItemId,
                (weights.get(item.ItemId) || 0) + p / selected.length,
              );
            }
          }
          return;
        }
        const item = eligible[i];
        const chance = item.conditionProbability ?? 1;
        if (chance > 0) {
          choose(i + 1, p * chance, [...selected, item]);
        }
        if (chance < 1) {
          choose(i + 1, p * (1 - chance), selected);
        }
      }
      choose(0, 1, []);
      return [...weights];
    }
    function animal(a, s) {
      let interval = Math.max(
        1,
        a.DaysToProduce -
          (a.FriendshipForFasterProduce >= 0 &&
          s.friendship >= a.FriendshipForFasterProduce
            ? 1
            : 0) -
          ((a.ProfessionForFasterProduce === 2 && s.coopmaster) ||
          (a.ProfessionForFasterProduce === 3 && s.shepherd)
            ? 1
            : 0),
      );
      const normal = produceChoices(a.ProduceItemIds, s);
      const deluxe = produceChoices(a.DeluxeProduceItemIds, s);
      const deluxeMass = deluxe.reduce((sum, [, p]) => sum + p, 0);
      const deluxeP =
        deluxe.length &&
        s.friendship >= (a.DeluxeProduceMinimumFriendship ?? 200)
          ? clamp(
              (s.friendship + 382.5) / (a.DeluxeProduceCareDivisor ?? 1200) +
                s.luck * (a.DeluxeProduceLuckMultiplier ?? 0),
            )
          : 0;
      const products = normal
        .map(([id, p]) => [id, p * (1 - deluxeP * deluxeMass)])
        .concat(deluxe.map(([id, p]) => [id, p * deluxeP]));
      const pig = a.id === "Pig";
      const crackers =
        s.cracker && !pig && a.CanEatGoldenCrackers !== false ? 2 : 1;
      const units = pig
        ? pigPlanning(s).forageDays * s.truffles * (s.gatherer ? 1.2 : 1)
        : (s.days / interval) * crackers;
      const qs = pig ? forageQualities(s) : qualities(a, s);
      // Probabilities are 0..1; choices retain each quality's expected quantity
      // and nullable route, including an eligible zero-output pig planning choice.
      let raw = 0;
      let processed = 0;
      let work = 0;
      const choices = [];
      for (const [id, p] of products) {
        for (const [q, chance] of qs) {
          if (!p || !chance) {
            continue;
          }
          const b = best(id, q, s);
          const n = units * p * chance;
          raw += sale(id, q, s) * n;
          processed += b.value * n;
          work += (b.route?.work || 0) * n;
          choices.push({
            id: choiceId(id, b.route),
            itemId: id,
            quality: q,
            quantity: n,
            route: b.route,
          });
        }
      }
      // Equipment describes only the adopted positive-quantity choices. A route
      // group is identified by its ordered native machine IDs, independently of
      // translated route labels; the empty group is an actual direct-sale choice.
      const equipmentById = new Map();
      for (const choice of choices) {
        if (choice.quantity <= 0) {
          continue;
        }
        const machineIds = choice.route ? [...choice.route.machines] : [];
        const id = JSON.stringify(["equipment-route", ...machineIds]);
        if (!equipmentById.has(id)) {
          equipmentById.set(id, { id, machineIds });
        }
      }
      const equipmentGroups = [...equipmentById.values()];
      const equipmentStatus = equipmentGroups.length
        ? "selected"
        : choices.length
          ? "no-output"
          : "unavailable";
      const feed = a.GrassEatAmount === 0 ? 0 : s.hayDays * s.hayPrice;
      return {
        id: a.id,
        house: a.House,
        interval,
        units: units * products.reduce((sum, [, p]) => sum + p, 0),
        raw: raw - feed,
        net: processed - feed,
        daily: (processed - feed) / s.days,
        work,
        feed,
        choices,
        equipmentGroups,
        equipmentStatus,
        products: products.map(([itemId, probability]) => ({
          itemId,
          probability,
        })),
        buy: a.buy,
        mature: a.DaysToMature,
      };
    }
    function pigPlanning(s) {
      if (
        !Number.isFinite(s.pigForageDaysPerSeason) ||
        s.pigForageDaysPerSeason < 0 ||
        s.pigForageDaysPerSeason > P.seasonDays
      ) {
        throw new TypeError(
          "Explicit average seasonal pig foraging days required",
        );
      }
      return {
        averageDaysPerSeason: s.pigForageDaysPerSeason,
        annualForageDays: s.pigForageDaysPerSeason * P.seasonsPerYear,
        forageDays: (s.days / P.seasonDays) * s.pigForageDaysPerSeason,
        friendshipReferenceTruffles:
          1 / (1 - s.friendship / P.continuationFriendshipDivisor),
        referenceAnnualWeatherDays: P.referenceAnnualWeatherDays,
      };
    }
    function slime(s, days) {
      if (!Number.isInteger(days) || days < 1 || days > 112) {
        throw new Error("Invalid slime calculation period");
      }
      const balls = Math.min(4, Math.floor(s.slimes / 5), s.water);
      const slime = balls * 15;
      const mineral = (balls * 0.33) / 0.67;
      const raw = slime * sale("766", 0, s);
      const egg = [
        ["680", 0.64125],
        ["413", 0.21375],
        ["437", 0.095],
        ["439", 0.05],
      ];
      const eggValue = egg.reduce((n, [id, p]) => n + sale(id, 0, s) * p, 0);
      const byproduct = mineral * sale("557", 0, s);
      const pressed = (slime / 100) * eggValue;
      const slimeCost = sale("766", 0, s) * 100;
      // Daily quantities/income use the existing rules; periodTotals are g for
      // the explicit current period, egg price/gain are g/100 slime, p is 0..1.
      return {
        balls,
        slime,
        mineral,
        raw,
        eggValue,
        pressed,
        byproduct,
        work: (slime / 100) * 0.75,
        days,
        gain: pressed - raw,
        periodTotals: {
          raw: raw * days,
          pressed: pressed * days,
          combined: (pressed + byproduct) * days,
        },
        eggGain: eggValue - slimeCost,
        eggs: egg.map(([id, probability]) => {
          const price = sale(id, 0, s);
          return { id, probability, price, gain: price - slimeCost };
        }),
      };
    }
    return {
      D,
      Q,
      sale,
      price,
      routeValue,
      eligible,
      best,
      qualities,
      forageQualities,
      produceChoices,
      animal,
      slime,
      productOwners,
      productId,
      productRows,
      pigPlanning,
    };
  }
  const api = Object.freeze({ create });
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.AnimalModel = api;
  }
})(typeof window === "undefined" ? globalThis : window);
