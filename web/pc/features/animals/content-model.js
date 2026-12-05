// Pure current-content projection; display labels never decide ownership.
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
    root.GuideAnimalContentModel = api;
  }
})(globalThis, (Input) => {
  "use strict";
  const packs = Input.packIds;
  const owners = new Set(["V", ...packs]);
  const record = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  function id(value, where) {
    if (typeof value !== "string" || !value || value !== value.trim()) {
      throw new TypeError("Animal content requires a stable " + where);
    }
    return value;
  }
  function owner(value, where) {
    if (!owners.has(value)) {
      throw new TypeError(
        "Animal content requires a current contentPack: " + where,
      );
    }
    return value;
  }
  function validate(data) {
    if (
      !record(data) ||
      !Array.isArray(data.animals) ||
      !Array.isArray(data.products) ||
      !record(data.objects) ||
      !record(data.machines) ||
      !record(data.machinePacks) ||
      !record(data.routes) ||
      !record(data.pigPlanning)
    ) {
      throw new TypeError(
        "Animal content requires current structured data and pigPlanning",
      );
    }
    const animals = new Set();
    for (const animal of data.animals) {
      const key = id(animal.id, "animal ID");
      if (animals.has(key)) {
        throw new TypeError(
          "Animal content contains duplicate animal ID: " + key,
        );
      }
      animals.add(key);
      owner(animal.contentPack, key);
    }
    const products = new Set();
    for (const product of data.products) {
      const key = id(product.id, "product ID");
      if (products.has(key)) {
        throw new TypeError(
          "Animal content contains duplicate product ID: " + key,
        );
      }
      products.add(key);
      owner(product.contentPack, key);
      if (
        !Array.isArray(product.animalIds) ||
        !product.animalIds.length ||
        new Set(product.animalIds).size !== product.animalIds.length ||
        Array.from(product.animalIds).some(
          (value) => typeof value !== "string" || !animals.has(value),
        )
      ) {
        throw new TypeError(
          "Animal content requires current animalIds: " + key,
        );
      }
    }
    for (const [key, value] of Object.entries(data.objects)) {
      id(key, "object ID");
      owner(value.contentPack, key);
    }
    for (const key of Object.keys(data.machines)) {
      id(key, "machine ID");
      owner(data.machinePacks[key], key);
    }
    for (const [raw, qualities] of Object.entries(data.routes)) {
      if (
        !products.has(raw) ||
        !Object.hasOwn(data.objects, raw) ||
        !record(qualities)
      ) {
        throw new TypeError(
          "Animal content requires a current route input: " + raw,
        );
      }
      for (const rows of Object.values(qualities)) {
        if (!Array.isArray(rows)) {
          throw new TypeError(
            "Animal content requires current route arrays: " + raw,
          );
        }
        for (const route of rows) {
          const validPreserve = (value) =>
            value === null ||
            (typeof value === "string" && Object.hasOwn(data.objects, value));
          if (
            !Object.hasOwn(route, "preserve") ||
            !validPreserve(route.preserve) ||
            !Array.isArray(route.steps) ||
            !route.steps.length ||
            route.steps.some(
              (step) =>
                !Object.hasOwn(step, "preserve") ||
                !validPreserve(step.preserve),
            ) ||
            route.preserve !== route.steps.at(-1).preserve
          ) {
            throw new TypeError(
              "Animal content requires current native route and step preserve: " +
                raw,
            );
          }
          if (
            !Array.isArray(route.contentPacks) ||
            new Set(route.contentPacks).size !== route.contentPacks.length
          ) {
            throw new TypeError(
              "Animal content requires current route contentPacks: " + raw,
            );
          }
          Array.from(route.contentPacks).forEach((value) => owner(value, raw));
          if (
            !Array.isArray(route.machines) ||
            Array.from(route.machines).some(
              (key) =>
                typeof key !== "string" || !Object.hasOwn(data.machines, key),
            ) ||
            typeof route.output !== "string" ||
            !Object.hasOwn(data.objects, route.output) ||
            !Array.isArray(route.fuels) ||
            Array.from(route.fuels).some(
              (value) =>
                !Array.isArray(value) ||
                value.length !== 2 ||
                typeof value[0] !== "string" ||
                !Object.hasOwn(data.objects, value[0]),
            )
          ) {
            throw new TypeError(
              "Animal content route references unavailable current data: " +
                raw,
            );
          }
        }
      }
    }
  }
  function project(data, selected) {
    const context = Input.create({
      environment: "modded",
      contentPacks: selected,
    });
    validate(data);
    if (
      !context.partial ||
      ([
        ...data.animals,
        ...data.products,
        ...Object.values(data.objects),
      ].every((value) => context.allows(value.contentPack)) &&
        Object.values(data.machinePacks).every(context.allows) &&
        Object.values(data.routes).every((qualities) =>
          Object.values(qualities).every((rows) =>
            rows.every((route) => route.contentPacks.every(context.allows)),
          ),
        ))
    ) {
      return data;
    }
    const allows = context.allows;
    const animals = data.animals.filter((value) => allows(value.contentPack));
    const byId = new Map(animals.map((value) => [value.id, value]));
    const products = data.products
      .filter(
        (value) =>
          allows(value.contentPack) &&
          value.animalIds.some((key) => byId.has(key)),
      )
      .map((value) => ({
        ...value,
        animalIds: value.animalIds.filter((key) => byId.has(key)),
      }));
    const productIds = new Set(products.map((value) => value.id));
    const machines = Object.fromEntries(
      Object.entries(data.machines).filter(([key]) =>
        allows(data.machinePacks[key]),
      ),
    );
    const routes = Object.fromEntries(
      Object.entries(data.routes)
        .filter(([key]) => productIds.has(key))
        .map(([key, qualities]) => [
          key,
          Object.fromEntries(
            Object.entries(qualities).map(([quality, rows]) => [
              quality,
              rows.filter(
                (value) =>
                  value.contentPacks.every(allows) &&
                  value.machines.every((machine) =>
                    Object.hasOwn(machines, machine),
                  ),
              ),
            ]),
          ),
        ]),
    );
    const objects = Object.fromEntries(
      Object.entries(data.objects).filter(([, value]) =>
        allows(value.contentPack),
      ),
    );
    return { ...data, animals, products, machines, routes, objects };
  }
  const slimeEggIds = Object.freeze(["680", "413", "437", "439"]);
  function sourceCatalogues(data) {
    const sources = (values) =>
      [
        ...new Set(
          values.map((value) => owner(value.contentPack, "source filter")),
        ),
      ].sort((a, b) => ["V", ...packs].indexOf(a) - ["V", ...packs].indexOf(b));
    return {
      farming: sources(data.animals),
      products: sources(data.products),
      slime: sources(slimeEggIds.map((key) => data.objects[key])),
    };
  }
  function filterRows(kind, rows, { sources, search = "", house = "all" }) {
    if (
      !["farming", "products", "slime"].includes(kind) ||
      !Array.isArray(sources) ||
      typeof search !== "string"
    ) {
      throw new TypeError("Animal table query requires current filters");
    }
    const selected = new Set(sources);
    const query = search.trim().toLowerCase();
    const values = rows
      .filter((row) => !row.summary)
      .filter((row) => {
        owner(row.contentPack, "queried row");
        const display = row.display;
        return (
          selected.has(row.contentPack) &&
          (kind !== "farming" || house === "all" || row.house === house) &&
          (kind === "products"
            ? display.searchText
            : display.name + (kind === "farming" ? " " + display.products : "")
          )
            .toLowerCase()
            .includes(query)
        );
      });
    return kind === "slime" && values.length
      ? [...values, ...rows.filter((row) => row.summary)]
      : values;
  }
  function resolve(data, context) {
    Input.assertEnvironment(context, data.profile);
    return Input.define(
      context,
      {
        data,
        visibleData: project(
          data,
          context.partial ? context.contentPacks : null,
        ),
      },
      { sourceCatalogues: sourceCatalogues(data) },
    );
  }
  return Object.freeze({ project, resolve, sourceCatalogues, filterRows });
});
