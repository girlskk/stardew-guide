(function (root, factory) {
  "use strict";
  const costs =
    typeof module === "object" && module.exports
      ? require("../../../core/domains/processing/route-costs.mjs")
      : root.ProcessingRouteCosts;
  const api = factory(costs);
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.ProcessingModel = api;
  }
})(typeof window === "undefined" ? globalThis : window, (Costs) => {
  "use strict";
  function conditionFacts(source) {
    if (
      !source ||
      !["unconditional", "conditional", "unsupported"].includes(
        source.conditionStatus,
      ) ||
      !Array.isArray(source.requirements) ||
      typeof source.conditionLabel !== "string"
    ) {
      throw new TypeError("Current processing condition facts required");
    }
    const ids = new Set();
    for (const requirement of source.requirements) {
      if (
        !requirement ||
        typeof requirement.id !== "string" ||
        !requirement.id ||
        ids.has(requirement.id) ||
        typeof requirement.machineId !== "string" ||
        !requirement.machineId ||
        typeof requirement.ruleId !== "string" ||
        !requirement.ruleId ||
        !["trigger", "output"].includes(requirement.stage) ||
        typeof requirement.query !== "string" ||
        !requirement.query ||
        typeof requirement.expected !== "boolean" ||
        !["player-mail", "native-query"].includes(requirement.kind) ||
        !Array.isArray(requirement.sourceRef) ||
        requirement.sourceRef.length !== 2 ||
        requirement.sourceRef[0] !== "machine" ||
        !Number.isInteger(requirement.sourceRef[1]) ||
        requirement.sourceRef[1] < 0
      ) {
        throw new TypeError("Explicit processing requirement required");
      }
      ids.add(requirement.id);
      if (
        requirement.kind === "player-mail"
          ? !["playerId", "mailId", "mailState"].every(
              (key) =>
                typeof requirement[key] === "string" &&
                requirement[key].length > 0,
            )
          : ["playerId", "mailId", "mailState"].some(
              (key) => requirement[key] !== null,
            )
      ) {
        throw new TypeError("Invalid processing requirement facts");
      }
    }
    const expected = source.requirements.some(
      (value) => value.kind === "native-query",
    )
      ? "unsupported"
      : source.requirements.length
        ? "conditional"
        : "unconditional";
    if (
      source.conditionStatus !== expected ||
      (expected === "unconditional"
        ? source.conditionLabel !== ""
        : !source.conditionLabel.trim())
    ) {
      throw new TypeError("Invalid processing condition status or label");
    }
    return source;
  }
  const automatic = (source) =>
    conditionFacts(source).conditionStatus === "unconditional";
  const valuesFor = (record, bearKnowledge = false, susan = false) => {
    if (typeof susan !== "boolean") {
      throw new TypeError(
        "Processing price event requires an explicit boolean",
      );
    }
    const active =
      susan && record.eventValues?.susan
        ? { ...record, ...record.eventValues.susan }
        : record;
    return bearKnowledge && active.bearValues
      ? { ...active, ...active.bearValues }
      : active;
  };
  function evaluate(
    source,
    {
      profession = "none",
      bearKnowledge = false,
      susan = false,
      coalPrice = 15,
      rack = "outdoors",
    } = {},
    rawPrice,
  ) {
    conditionFacts(source);
    const data = valuesFor(source, bearKnowledge, susan);
    const raw = rawPrice === undefined ? data.rawPrices[profession] : rawPrice;
    if (data.none) {
      return {
        data,
        id: data.id,
        raw,
        net: null,
        gain: null,
        efficiency: null,
        sale: null,
        auxiliaryCost: 0,
        work: 0,
      };
    }
    if (data.conditionStatus === "unsupported") {
      return {
        data,
        id: data.id,
        raw,
        net: null,
        gain: null,
        efficiency: null,
        sale: null,
        auxiliaryCost: null,
        work: null,
        timings: data.timings,
      };
    }
    const sale = data.salePrices[profession];
    const auxiliaryCost = Costs.auxiliaryCost(
      data,
      data.auxiliaryCosts[profession],
      coalPrice,
    );
    const net = sale - auxiliaryCost;
    const gain = net - raw;
    const work = data.work + (rack === "indoors" ? data.rackWork : 0);
    const bulk =
      data.bulk === true || (data.timings || []).some((step) => step.bulk);
    const timings = (data.timings || []).map((step) => ({
      ...step,
      minutes:
        step.minutes == null
          ? null
          : step.minutes *
            (rack === "indoors" && step.machine === "Cornucopia_DryingRack"
              ? 2
              : 1),
    }));
    return {
      data,
      id: data.id,
      raw,
      net,
      gain,
      efficiency: work > 0 && !bulk ? gain / work : null,
      sale,
      auxiliaryCost,
      work,
      timings,
    };
  }
  const score = (value, criterion) =>
    criterion === "efficiency"
      ? value.efficiency
      : criterion === "gain"
        ? value.gain
        : value.sale;
  return Object.freeze({
    valuesFor,
    evaluate,
    score,
    conditionFacts,
    automatic,
  });
});
