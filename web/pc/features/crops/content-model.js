// Pure projection of captured crop/processing data onto explicit content choices.
(function (root, factory) {
  "use strict";
  const api = factory(
    typeof module === "object" && module.exports
      ? require("../../contracts/effective-input.js")
      : root.GuideEffectiveInput,
  );
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuideCropContentModel = api;
  }
})(globalThis, (Input) => {
  "use strict";
  function visibility(meta, selected) {
    const context = Input.create({
      environment: "modded",
      contentPacks: selected,
    });
    const allowed = (pack) => pack === undefined || context.allows(pack);
    const requires = (values) => (values || []).every(allowed);
    const plantAllowed = (seed) => allowed(meta.plants[seed]?.pack);
    const machineAllowed = (id) => allowed(meta.machines[id]);
    const itemAllowed = (id) => allowed(meta.items[id]);
    return Object.freeze({
      requires,
      plantAllowed,
      machineAllowed,
      itemAllowed,
    });
  }
  function recordIdentity(data) {
    if (
      typeof data.plantingId !== "string" ||
      !data.plantingId.trim() ||
      typeof data.itemId !== "string" ||
      !data.itemId.trim()
    ) {
      throw new TypeError(
        "Processing content requires explicit plantingId and itemId",
      );
    }
    return data;
  }
  function project(data, meta, selected) {
    const { requires, plantAllowed, machineAllowed, itemAllowed } = visibility(
      meta,
      selected,
    );
    let methods = data.methods;
    let unlocks = data.unlocks;
    let transition = data.transition;
    if (methods) {
      methods = { ...methods };
      const original = methods.professions;
      const originalBear = methods.bearProfessions || {};
      methods.selectionDevices = methods.selectionDevices.filter((d) =>
        d.machines.every(machineAllowed),
      );
      methods.machineNames = Object.fromEntries(
        Object.entries(methods.machineNames).filter(([id]) =>
          machineAllowed(id),
        ),
      );
      function variant(mode, bear) {
        const base = original[mode];
        const overrides = bear ? originalBear[mode] || {} : {};
        const plans = { ...base.selectionPlans, ...overrides.selectionPlans };
        const routes = {
          ...base.selectionRoutes,
          ...overrides.selectionRoutes,
        };
        for (const [item, list] of Object.entries(routes)) {
          routes[item] = itemAllowed(item)
            ? list.filter(
                (r) =>
                  requires(r.contentPacks) && r.machines.every(machineAllowed),
              )
            : [];
        }
        for (const seed of Object.keys(plans)) {
          if (!plantAllowed(seed)) {
            delete plans[seed];
          }
        }
        return { selectionPlans: plans, selectionRoutes: routes };
      }
      methods.professions = {};
      methods.bearProfessions = {};
      for (const mode of ["none", "nonartisan", "artisan", "rancher"]) {
        methods.professions[mode] = variant(mode, false);
        methods.bearProfessions[mode] = variant(mode, true);
      }
      unlocks = unlocks.filter((p) => plantAllowed(p.seed));
      if (transition) {
        transition = Object.fromEntries(
          Object.entries(transition).map(([s, ps]) => [
            s,
            ps.filter((p) => plantAllowed(p.seed)),
          ]),
        );
      }
    }
    let registry = data.registry;
    let index = data.index;
    const routeRows = {};
    if (registry && index) {
      registry = registry.map(recordIdentity);
      index = { ...index };
      const permitted = (record) =>
        plantAllowed(record.plantingId) && itemAllowed(record.itemId);
      for (const [section, entries] of Object.entries(index)) {
        const groups = new Map();
        for (const entry of entries) {
          const record = registry[entry[0]];
          if (!permitted(record)) {
            continue;
          }
          if (!groups.has(record.cropKey)) {
            groups.set(record.cropKey, []);
          }
          groups.get(record.cropKey).push(entry);
        }
        const kept = [];
        const fallbacks = [];
        for (const group of groups.values()) {
          const shown = group.filter(([id]) => {
            const record = registry[id];
            return (
              record.none ||
              (requires(record.contentPacks) &&
                record.machineIds.every(machineAllowed))
            );
          });
          if (shown.length) {
            kept.push(...shown);
            continue;
          }
          const [first, name] = group[0];
          const old = registry[first];
          const fresh = {
            ...old,
            id: JSON.stringify([old.plantingId, old.itemId, null]),
            none: true,
            conditionStatus: "unconditional",
            requirements: [],
            conditionLabel: "",
            selectionId: "none",
            machineIds: [],
            products: [],
            contentPacks: [],
            work: 0,
            bulk: false,
            auxiliaries: [],
            timings: [],
            auxiliaryCosts: { none: 0, nonartisan: 0, artisan: 0, rancher: 0 },
            coalUnits: 0,
            coalReferencePrice: 0,
          };
          delete fresh.batchDays;
          delete fresh.batchInput;
          delete fresh.batchOutput;
          delete fresh.batchMinutes;
          delete fresh.rackWork;
          fresh.salePrices = {
            none: null,
            nonartisan: null,
            artisan: null,
            rancher: null,
          };
          fresh.professionValues = Object.fromEntries(
            Object.entries(old.rawPrices).map(([mode, raw]) => [
              mode,
              [raw, null, null, null],
            ]),
          );
          if (old.bearValues?.rawPrices) {
            const rawPrices = old.bearValues.rawPrices;
            fresh.bearValues = {
              rawPrices,
              professionValues: Object.fromEntries(
                Object.entries(rawPrices).map(([mode, raw]) => [
                  mode,
                  [raw, null, null, null],
                ]),
              ),
            };
          } else {
            delete fresh.bearValues;
          }
          delete fresh.eventValues;
          for (const [event, patch] of Object.entries(old.eventValues || {})) {
            const active = { ...old, ...patch };
            const rawPrices = active.rawPrices;
            const values = {
              rawPrices,
              professionValues: Object.fromEntries(
                Object.entries(rawPrices).map(([mode, raw]) => [
                  mode,
                  [raw, null, null, null],
                ]),
              ),
              bearValues: active.bearValues?.rawPrices
                ? {
                    rawPrices: active.bearValues.rawPrices,
                    professionValues: Object.fromEntries(
                      Object.entries(active.bearValues.rawPrices).map(
                        ([mode, raw]) => [mode, [raw, null, null, null]],
                      ),
                    ),
                  }
                : null,
            };
            const changed = Object.fromEntries(
              Object.entries(values).filter(
                ([field, value]) =>
                  JSON.stringify(value) !==
                  JSON.stringify(fresh[field] ?? null),
              ),
            );
            if (Object.keys(changed).length) {
              (fresh.eventValues ??= {})[event] = changed;
            }
          }
          const id = registry.length;
          registry.push(fresh);
          kept.push([id, name, "未选择可显示的加工路线"]);
          fallbacks.push({ sourceRecordId: first, recordId: id, name });
        }
        index[section] = kept;
        routeRows[section] = {
          recordIds: kept.map((entry) => entry[0]),
          fallbacks,
        };
      }
    }
    return { methods, unlocks, transition, registry, index, routeRows };
  }
  function resolve(data, context) {
    Input.assertEnvironment(context, data.catalogue.profile);
    if (
      !Object.hasOwn(data, "equipment") ||
      (data.equipment !== null &&
        (data.equipment?.profile !== data.catalogue.profile ||
          !Array.isArray(data.equipment?.devices)))
    ) {
      throw new TypeError(
        "Crop/processing input requires explicit equipment facts or planting null",
      );
    }
    const selected = context.partial ? context.contentPacks : null;
    const meta = data.content;
    if (!meta || !meta.plants || !meta.machines || !meta.items) {
      throw new TypeError("Crop effective input requires content facts");
    }
    const projection =
      selected === null
        ? {
            methods: data.methods,
            unlocks: data.unlocks,
            transition: data.transition,
            registry: data.registry,
            index: data.index,
            routeRows: {},
          }
        : project(data, meta, selected);
    let views = data.views;
    const plantIds = new Set(
      Object.keys(meta.plants).filter((id) =>
        context.allows(meta.plants[id].pack),
      ),
    );
    const machineIds = new Set(
      Object.keys(meta.machines).filter((id) =>
        context.allows(meta.machines[id]),
      ),
    );
    if (views && context.partial) {
      const aging = Object.fromEntries(
        Object.entries(views.aging).filter(
          ([, value]) =>
            plantIds.has(value.plantingId) &&
            context.requires(value.contentPacks),
        ),
      );
      const memberships = Object.fromEntries(
        Object.entries(views.memberships).map(([role, values]) => {
          const allowed = (id) =>
            role === "aging" ? Object.hasOwn(aging, id) : plantIds.has(id);
          return [
            role,
            Array.isArray(values)
              ? values.filter(allowed)
              : Object.fromEntries(
                  Object.entries(values).map(([season, ids]) => [
                    season,
                    ids.filter(allowed),
                  ]),
                ),
          ];
        }),
      );
      const honey = Object.fromEntries(
        Object.entries(views.honey).map(([id, fact]) => [
          id,
          context.requires(fact.extraPacks)
            ? fact
            : {
                ...fact,
                extraOutputs: [],
                values: Object.fromEntries(
                  Object.entries(fact.values).map(([mode, value]) => [
                    mode,
                    { ...value, extra: "—" },
                  ]),
                ),
              },
        ]),
      );
      views = { ...views, aging, memberships, honey };
    }
    const equipment =
      data.equipment === null
        ? null
        : {
            ...data.equipment,
            devices: data.equipment.devices
              .filter((device) => context.allows(device.contentPack))
              .map((device) => ({
                ...device,
                recipes: device.recipes.filter((recipe) =>
                  context.requires(recipe.contentPacks),
                ),
                recipeVariants: device.recipeVariants.filter((variant) =>
                  context.requires(variant.contentPacks),
                ),
              })),
          };
    const { routeRows, ...projected } = projection;
    const facts = { ...data, ...projected, views, equipment };
    return Input.define(context, facts, { plantIds, machineIds, routeRows });
  }
  return Object.freeze({ visibility, project, resolve });
});
