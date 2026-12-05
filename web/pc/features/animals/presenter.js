((root) => {
  "use strict";
  const Columns =
    typeof module === "object" && module.exports
      ? require("../../ui/semantic-columns.js")
      : root.GuideSemanticColumns;
  const formatNumber = Columns.formatNumber;
  const Search =
    typeof module === "object" && module.exports
      ? require("../../ui/search-text.js")
      : root.GuideSearchText;
  function equipmentDays(n) {
    return n > 0 && n < 0.1 ? "<0.1" : formatNumber(n);
  }
  function stepTime(step) {
    return (
      equipmentDays(
        step.calendarDays != null
          ? step.calendarDays
          : step.minutes != null
            ? step.minutes / 1600
            : step.days,
      ) + " 天"
    );
  }
  function create(D) {
    for (const animal of D.animals) {
      const source = animal.acquisition;
      if (
        !source ||
        typeof source.methodLabel !== "string" ||
        typeof source.buildingLabel !== "string" ||
        typeof source.requiredBuildingId !== "string"
      ) {
        throw new TypeError(
          "Animal presentation requires structured acquisition " + animal.id,
        );
      }
    }
    const animalsById = new Map(D.animals.map((animal) => [animal.id, animal]));
    const productsById = new Map(
      D.products.map((product) => [product.id, product]),
    );
    function animal(result) {
      const source = animalsById.get(result.id);
      const choices = new Map();
      for (const choice of result.choices) {
        if (typeof choice.id !== "string" || !choice.id) {
          throw new TypeError(
            "Animal choice requires a current stable identity",
          );
        }
        if (!choices.has(choice.id)) {
          choices.set(choice.id, choice);
        }
      }
      const paths = [...choices.values()].map((choice) =>
        choice.route
          ? choice.route.path
          : "直接出售" + D.objects[choice.itemId].name,
      );
      const equipment =
        result.equipmentStatus === "selected"
          ? result.equipmentGroups
              .map((group) =>
                group.machineIds.length
                  ? group.machineIds.map((id) => D.machines[id]).join(" + ")
                  : "直接出售（无需设备）",
              )
              .join("；")
          : result.equipmentStatus === "no-output"
            ? "无产量（无需设备）"
            : "未达到产物条件";
      return {
        ...result,
        contentPack: source.contentPack,
        display: {
          name: source.name + "（" + source.pack + "）",
          paths: paths.join("；") || "未达到产物条件",
          equipment,
          products:
            result.products
              .filter((product) => product.probability > 0)
              .map(
                (product) =>
                  D.objects[product.itemId].name +
                  " " +
                  formatNumber(product.probability * 100) +
                  "%",
              )
              .join(" / ") || "当前好感度无产物",
          obtain:
            source.acquisition.buildingLabel +
            "；" +
            source.acquisition.methodLabel,
        },
      };
    }
    function products(results) {
      return results.map((result) => {
        const route = result.route;
        const animalNames = [...new Set(result.animalIds)].map(
          (id) => animalsById.get(id).name,
        );
        const path = route ? route.path : "直接出售";
        const equipment = route
          ? route.machines.map((id) => D.machines[id]).join(" + ")
          : "—";
        const name = result.inputs
          .map(
            (input) =>
              (input.kind === "product"
                ? productsById.get(input.itemId).name
                : D.objects[input.itemId].name) +
              " ×" +
              formatNumber(input.quantity),
          )
          .join(" ＋ ");
        return {
          ...result,
          contentPack: productsById.get(result.itemId).contentPack,
          display: {
            name,
            searchText: (
              name +
              animalNames.join(" ") +
              path +
              equipment
            ).toLowerCase(),
            animals: animalNames.join("、"),
            path,
            equipment,
            batch: route ? route.steps.map(stepTime).join(" + ") : "—",
            input: route
              ? route.steps
                  .map(
                    (step) =>
                      formatNumber(step.input) +
                      " → " +
                      formatNumber(step.count),
                  )
                  .join("；")
              : "—",
            preferred: result.preferred ? "加工增值最高" : "",
          },
        };
      });
    }
    function searchPresentation(record, query) {
      if (!Search.normalize(query)) {
        return record;
      }
      const display = { ...record.display };
      if (record.products) {
        display.products =
          Search.prioritize(
            record.products.filter((product) => product.probability > 0),
            query,
            (product) => D.objects[product.itemId].name,
          )
            .map(
              (product) =>
                D.objects[product.itemId].name +
                " " +
                formatNumber(product.probability * 100) +
                "%",
            )
            .join(" / ") || record.display.products;
      }
      if (record.animalIds) {
        display.animals = Search.prioritize(
          [...new Set(record.animalIds)],
          query,
          (id) => animalsById.get(id).name,
        )
          .map((id) => animalsById.get(id).name)
          .join("、");
      }
      return { ...record, display };
    }
    function slimeCards(result) {
      const v = result;
      const days = v.days;
      return [
        [
          "每日史莱姆球",
          formatNumber(v.balls) + " 个",
          "期望 " + formatNumber(v.slime) + " 个史莱姆/日",
        ],
        [
          "直接卖史莱姆",
          formatNumber(v.raw, "g") + " g/日",
          days + "天 " + formatNumber(v.periodTotals.raw, "g") + "g",
        ],
        [
          "压蛋后出售",
          formatNumber(v.pressed, "g") + " g/日",
          days +
            "天长期期望 " +
            formatNumber(v.periodTotals.pressed, "g") +
            "g",
        ],
        [
          "加工增值",
          formatNumber(v.gain, "g") + " g/日",
          equipmentDays(v.work) + " 设备天/日",
        ],
        [
          "石化史莱姆副产物",
          formatNumber(v.byproduct, "g") + " g/日",
          "期望 " + formatNumber(v.mineral) + "个/日；两种方案均额外获得",
        ],
        [
          "压蛋＋副产物合计",
          formatNumber(v.periodTotals.combined, "g") + " g",
          days + "天长期期望，未扣建筑与设备成本",
        ],
      ];
    }
    function slimeEggs(result) {
      return [
        ...result.eggs.map((egg) => ({
          ...egg,
          id: "slime-egg:" + egg.id,
          itemId: egg.id,
          contentPack: D.objects[egg.id].contentPack,
          display: { name: D.objects[egg.id].name },
        })),
        {
          id: "slime-egg:expected",
          display: { name: "概率加权期望" },
          probability: 1,
          price: result.eggValue,
          gain: result.eggGain,
          summary: true,
        },
      ];
    }
    return Object.freeze({
      animal,
      products,
      slimeCards,
      slimeEggs,
      searchPresentation,
    });
  }
  const api = Object.freeze({ create, equipmentDays, stepTime });
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.AnimalPresenter = api;
  }
})(typeof window === "undefined" ? globalThis : window);
