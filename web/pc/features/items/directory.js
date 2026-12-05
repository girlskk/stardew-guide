// Pure directory claims. Owners enumerate facts; the shell only transports them.
(function (root, factory) {
  "use strict";
  const api = factory(
    typeof module === "object" && module.exports
      ? require("./descriptor.js")
      : root.GuideEntityDescriptor,
  );
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuideEntityDirectory = api;
  }
})(typeof window === "undefined" ? globalThis : window, (Descriptor) => {
  "use strict";
  function combine(claims) {
    if (!Array.isArray(claims)) {
      throw new TypeError("Explicit directory descriptions required");
    }
    const groups = new Map();
    for (const value of claims) {
      if (value?.status !== "ready") {
        throw new TypeError("Directory entries must be ready");
      }
      const ref = Descriptor.nativeReference(value.nativeReference);
      if (ref.kind === "plant") {
        throw new TypeError(
          "Plant definitions are linked facts, not directory rows",
        );
      }
      const key = JSON.stringify([ref.kind, ref.id]);
      if (!groups.has(key)) {
        groups.set(key, new Map());
      }
      const owners = groups.get(key);
      if (owners.has(value.owner)) {
        throw new TypeError("Duplicate directory owner and native identity");
      }
      owners.set(value.owner, value);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([, owners]) => {
        const result = Descriptor.combine([...owners.values()]);
        if (result.detailReference === null) {
          throw new TypeError(
            "Directory row requires a real common detail target",
          );
        }
        return result;
      });
  }
  return Object.freeze({ combine });
});
