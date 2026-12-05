(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuidePageContext = api;
  }
})(typeof window === "undefined" ? globalThis : window, () => {
  "use strict";
  const schemaVersion = 1;
  const stableId = /^[A-Za-z][A-Za-z0-9_-]*$/;
  function validate(value) {
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value) ||
      Object.keys(value).length !== 2 ||
      Object.keys(value).some(
        (key) => !["schemaVersion", "contentPacks"].includes(key),
      ) ||
      !Object.hasOwn(value, "schemaVersion") ||
      value.schemaVersion !== schemaVersion ||
      !Number.isInteger(value.schemaVersion) ||
      !Object.hasOwn(value, "contentPacks")
    ) {
      throw new TypeError("Invalid current page context");
    }
    const packs = value.contentPacks;
    if (
      packs !== null &&
      (!Array.isArray(packs) ||
        [...packs].some((id) => typeof id !== "string" || !stableId.test(id)) ||
        new Set(packs).size !== packs.length)
    ) {
      throw new TypeError("Invalid current page content packs");
    }
    return Object.freeze({
      schemaVersion,
      contentPacks: packs === null ? null : Object.freeze([...packs]),
    });
  }
  function normalize(value, packIds) {
    if (
      !Array.isArray(packIds) ||
      [...packIds].some((id) => typeof id !== "string" || !stableId.test(id)) ||
      new Set(packIds).size !== packIds.length
    ) {
      throw new TypeError("Invalid current content pack catalogue");
    }
    const context = validate(value);
    if (context.contentPacks === null) {
      return context;
    }
    if (context.contentPacks.some((id) => !packIds.includes(id))) {
      throw new TypeError("Unknown current page content pack");
    }
    return validate({
      schemaVersion,
      contentPacks: packIds.filter((id) => context.contentPacks.includes(id)),
    });
  }
  function parse(value) {
    if (typeof value !== "string") {
      throw new TypeError("Missing current page context");
    }
    return validate(JSON.parse(value));
  }
  function serialize(value) {
    return JSON.stringify(validate(value));
  }
  const entityRoutes = Object.freeze({
    fish: Object.freeze({ domain: "fish", view: "prices" }),
    product: Object.freeze({ domain: "animals", view: "products" }),
    "combat-item": Object.freeze({ domain: "combat", view: "equipment" }),
    "combat-monster": Object.freeze({ domain: "combat", view: "monsters" }),
    "combat-location": Object.freeze({ domain: "combat", view: "locations" }),
    "combat-operation": Object.freeze({ domain: "combat", view: "forging" }),
    "combat-skill": Object.freeze({ domain: "combat", view: "skills" }),
  });
  function entity(value) {
    if (value === null) {
      return null;
    }
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value) ||
      Object.keys(value).sort().join("|") !== "id|kind" ||
      typeof value.kind !== "string" ||
      !Object.hasOwn(entityRoutes, value.kind) ||
      typeof value.id !== "string" ||
      !value.id ||
      value.id !== value.id.trim() ||
      /[\u0000-\u001f\u007f]/.test(value.id)
    ) {
      throw new TypeError("Invalid current entity route");
    }
    return Object.freeze({ kind: value.kind, id: value.id });
  }
  function entityHash(value) {
    const target = entity(value);
    if (!target) {
      throw new TypeError("An entity route requires a target");
    }
    const route = entityRoutes[target.kind];
    return (
      "#/" +
      route.domain +
      "/" +
      route.view +
      "?entity=" +
      target.kind +
      "&id=" +
      encodeURIComponent(target.id)
    );
  }
  function entityFromHash(hash, domain, view) {
    if (typeof hash !== "string" || !hash.includes("?")) {
      return null;
    }
    try {
      const fields = hash
        .slice(hash.indexOf("?") + 1)
        .split("&")
        .map((part) => {
          const at = part.indexOf("=");
          if (at < 0) {
            throw new TypeError("Invalid entity query");
          }
          return [
            decodeURIComponent(part.slice(0, at)),
            decodeURIComponent(part.slice(at + 1)),
          ];
        });
      if (
        fields.length !== 2 ||
        new Set(fields.map((pair) => pair[0])).size !== 2
      ) {
        return null;
      }
      const values = Object.fromEntries(fields);
      if (Object.keys(values).sort().join("|") !== "entity|id") {
        return null;
      }
      const target = entity({ kind: values.entity, id: values.id });
      const route = entityRoutes[target.kind];
      return route.domain === domain && route.view === view ? target : null;
    } catch {
      return null;
    }
  }
  return Object.freeze({
    schemaVersion,
    validate,
    normalize,
    parse,
    serialize,
    entityRoutes,
    entity,
    entityHash,
    entityFromHash,
  });
});
