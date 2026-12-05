// Current environment selection and effective input boundary. No DOM or I/O.
(function (root, factory) {
  "use strict";
  const api = factory(() =>
    typeof module === "object" && module.exports
      ? require("./global-conditions.js")
      : root.GuideConditions,
  );
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuideEffectiveInput = api;
  }
})(typeof window === "undefined" ? globalThis : window, (conditions) => {
  "use strict";
  const packIds = Object.freeze([
    "MC",
    "MF",
    "AM",
    "SVE",
    "RSV",
    "ES",
    "SNS",
    "BF",
    "CR",
  ]);
  const known = new Set(packIds);
  const contexts = new WeakSet();
  // Current cooking evidence explicitly labels unselectable source facts OTHER.
  // Those facts remain in the complete capture and are absent from partial selections.
  const nonselectableSources = new Set(["OTHER"]);
  const sourceLabels = Object.freeze({
    V: "原版",
    MC: "更多作物",
    MF: "更多花卉",
    AM: "工匠设备",
    SVE: "星露谷扩展（SVE）",
    RSV: "山脊村（RSV）",
    ES: "东斯卡普（ES）",
    SNS: "剑与魔法（SNS）",
    BF: "熊家族",
    CR: "料理配方",
    OTHER: "其他来源",
  });
  const sourceLabel = (id) => sourceLabels[id] || "其他来源";
  const record = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  function create(value) {
    if (
      !record(value) ||
      Object.keys(value).sort().join("|") !== "contentPacks|environment"
    ) {
      throw new TypeError(
        "Effective input requires the exact current environment contract",
      );
    }
    const { environment, contentPacks } = value;
    if (!["vanilla", "modded"].includes(environment)) {
      throw new TypeError("Effective input requires a current environment");
    }
    if (
      contentPacks !== null &&
      (!Array.isArray(contentPacks) ||
        new Set(contentPacks).size !== contentPacks.length ||
        Array.from(contentPacks).some((id) => !known.has(id)))
    ) {
      throw new TypeError(
        "Effective input requires unique current content pack IDs",
      );
    }
    const selected =
      contentPacks === null
        ? environment === "modded"
          ? [...packIds]
          : []
        : packIds.filter((id) => contentPacks.includes(id));
    if (environment === "vanilla" && selected.length) {
      throw new TypeError("Vanilla effective input cannot select Mod content");
    }
    const enabled = new Set(["V", ...selected]);
    const allows = (id) => {
      if (id !== "V" && !known.has(id) && !nonselectableSources.has(id)) {
        throw new TypeError("Unknown effective content owner: " + String(id));
      }
      return enabled.has(id);
    };
    const context = Object.freeze({
      schemaVersion: 1,
      environment,
      contentPacks: Object.freeze(selected),
      partial: environment === "modded" && selected.length !== packIds.length,
      allows,
      requires: (ids) => {
        if (!Array.isArray(ids)) {
          throw new TypeError("Effective dependency requires content pack IDs");
        }
        return Array.from(ids).every(allows);
      },
      conditions: (value) => conditions().effective(value, selected),
    });
    contexts.add(context);
    return context;
  }
  function define(context, facts, view = {}) {
    if (!contexts.has(context) || !record(facts) || !record(view)) {
      throw new TypeError(
        "Effective input requires current context, facts and view",
      );
    }
    return Object.freeze({ schemaVersion: 1, context, facts, view });
  }
  function assertEnvironment(context, environment) {
    if (!contexts.has(context) || context.environment !== environment) {
      throw new TypeError(
        "Effective facts do not match the declared environment",
      );
    }
    return context;
  }
  function validate(input) {
    if (
      !record(input) ||
      input.schemaVersion !== 1 ||
      !contexts.has(input.context) ||
      !record(input.facts) ||
      !record(input.view) ||
      Object.keys(input).sort().join("|") !== "context|facts|schemaVersion|view"
    ) {
      throw new TypeError("Current effective input required");
    }
    return input;
  }
  return Object.freeze({
    packIds,
    sourceLabel,
    create,
    define,
    validate,
    assertEnvironment,
  });
});
