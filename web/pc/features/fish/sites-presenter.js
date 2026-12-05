// Explicit site results to display records and prose. No DOM, storage or probability calculations.
((root) => {
  "use strict";
  const number = (value) =>
    value.toLocaleString("zh-CN", { maximumFractionDigits: 1 });
  const seasonNames = { spring: "春", summer: "夏", fall: "秋", winter: "冬" };
  const timeLabel = (value) =>
    (value >= 2400 ? "次日" : "") +
    String(Math.floor(value / 100) % 24).padStart(2, "0") +
    ":" +
    String(value % 100).padStart(2, "0");
  const rangeLabel = (scenario) =>
    timeLabel(scenario.start) + "—" + timeLabel(scenario.end);
  const unmodeledReasons = new Set(["rule-unmodeled", "weather-unmodeled"]);
  const uniqueTexts = (values) => [...new Set(values.filter(Boolean))];
  function siteRemarks(value) {
    const notes = [];
    if (!value.complete) {
      notes.push(
        "有" +
          number((value.minutes - value.modeledMinutes) / 60) +
          "小时无可建模鱼种，整段暂不可算",
      );
    }
    const reasons = uniqueTexts(
      value.excluded
        .flatMap((entry) => entry.reasonDetails)
        .filter((reason) => unmodeledReasons.has(reason.id))
        .map((reason) => reason.text),
    );
    if (reasons.length) {
      notes.push("未计入规则：" + reasons.join("；"));
    }
    return notes.join("；");
  }
  const qualityLabel = (weights) =>
    weights
      .map((probability, index) =>
        probability > 1e-8
          ? ["普通", "银星", "金星", "铱星"][index] +
            " " +
            number(probability * 100) +
            "%"
          : null,
      )
      .filter(Boolean)
      .join(" · ");
  const searchText = (site, potential) =>
    (
      site.name +
      " " +
      potential.map((fish) => fish.name + " " + fish.en).join(" ")
    ).toLowerCase();
  function listRow(site, scenario, projection, search) {
    const { value, listed, coverageCount } = projection;
    return {
      site,
      scenario,
      searchText: search,
      name: site.name,
      seasonLabel: seasonNames[scenario.season],
      timeLabel: rangeLabel(scenario),
      weatherLabel: scenario.weather === "rain" ? "雨天" : "非雨天",
      depth: scenario.depth,
      count: listed.length,
      fishEntries: listed,
      fish: listed.map((fish) => fish.name).join("、"),
      raw: value.raw,
      smoked: value.smoked,
      best: value.best,
      coverageCount,
      notes: siteRemarks(value),
    };
  }
  function habitatRow(fish, habitat) {
    return {
      fishId: fish.id,
      habitatId: habitat.habitatId,
      name: fish.name,
      en: fish.en,
      pack: fish.pack,
      season: habitat.season,
      time: habitat.time,
      weather: habitat.weather,
      method: habitat.method,
      notes:
        [habitat.magic ? "魔法鱼饵专属" : "", habitat.notes]
          .filter(Boolean)
          .join("；") || "无额外条件",
    };
  }
  const api = Object.freeze({
    timeLabel,
    qualityLabel,
    searchText,
    listRow,
    habitatRow,
  });
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.FishingSitePresenter = api;
  }
})(globalThis);
