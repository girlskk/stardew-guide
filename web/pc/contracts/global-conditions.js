(function (root, factory) {
  "use strict";
  const api = factory(
    typeof module === "object" && module.exports
      ? require("../../core/domains/professions/catalogue.ts")
      : root.GuideProfessions,
  );
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.GuideConditions = api;
  }
})(
  typeof window === "undefined" ? globalThis : window,
  (ProfessionCatalogue) => {
    "use strict";
    const schemaVersion = 1;
    const assumptions = [
      {
        id: "coalPrice",
        name: "煤炭单价",
        unit: "g/个",
        defaultValue: 250,
        min: 0,
        step: "any",
        description:
          "用于熏鱼、钓鱼点熏制比较，以及动物和作物加工的煤炭投入成本。",
      },
      {
        id: "hayPrice",
        name: "干草单价",
        unit: "g/份",
        defaultValue: 50,
        min: 0,
        step: "any",
        description: "用于动物饲料成本；喂干草天数在动物页面设置。",
      },
      {
        id: "dailyLuck",
        name: "平均每日运气",
        unit: "",
        defaultValue: 0,
        min: -0.1,
        max: 0.125,
        step: "any",
        description:
          "游戏每日运气的平均值（−0.1～0.125），用于适用动物随机产物概率。",
      },
    ];
    const validAssumption = (entry, value) =>
      typeof value === "number" &&
      Number.isFinite(value) &&
      value >= entry.min &&
      (entry.max === undefined || value <= entry.max);
    const skills = ProfessionCatalogue.skills;
    // Display facts keyed by native profession ID; calculations remain in each domain.
    // References and applicability are recorded in the current feature plan.
    const professionEffects = Object.freeze({
      0: "适用动物产物售价提高 20%。",
      1: "适用农作物售价提高 10%。",
      2: "与鸡舍动物更快交好，更容易获得高品质产物；孵化时间减半。",
      3: "与畜棚动物更快交好，更容易获得高品质产物；绵羊产毛间隔减少 1 天。",
      4: "适用加工品售价提高 40%；并非所有机器产物都适用。",
      5: "作物首次成熟所需时间缩短，生长加速提高 10%；不缩短复收间隔。",
      6: "鱼的售价提高 25%。",
      7: "制作蟹笼所需材料减少。",
      8: "鱼的售价加成提高至 50%，取代渔夫的 25% 加成。",
      9: "钓鱼时发现宝箱的概率翻倍。",
      10: "蟹笼不再捕获垃圾。",
      11: "蟹笼无需放置鱼饵。",
      12: "砍树获得的木材提高 25%，包括适用的硬木掉落。",
      13: "拾取适用采集物时，有 20% 概率获得双倍数量。",
      14: "砍伐普通树木也有机会获得硬木。",
      15: "适用树液采集器产物售价提高 25%。",
      16: "适用采集物始终为最高品质（铱星）。",
      17: "用箭头标示当前场景可采集物等目标的位置。",
      18: "每个适用矿脉额外掉落 1 个矿石。",
      19: "采掘适用宝石矿时，有 50% 概率获得双份宝石。",
      20: "适用金属锭售价提高 50%。",
      21: "找到煤炭的概率翻倍。",
      22: "找到晶球的概率翻倍。",
      23: "适用宝石和矿物售价提高 30%。",
      24: "所有攻击伤害提高 10%，最大生命值增加 15。",
      25: "暴击概率乘以 1.5；不是增加 50 个百分点。",
      26: "所有攻击伤害再提高 15%，与战士的加成相乘。",
      27: "最大生命值额外增加 25。",
      28: "武器特殊攻击的冷却时间减半。",
      29: "暴击造成的伤害翻倍。",
    });
    const events = [
      {
        id: "bearKnowledge",
        name: "熊的知识",
        group: "售价奖励",
        description: "已获得；适用浆果的直接售价提高，加工仍使用物品基础价。",
      },
      {
        id: "susan",
        name: "苏珊发酵法",
        group: "售价奖励",
        pack: "SVE",
        description:
          "已完成苏珊发酵剧情；啤酒、淡啤酒和蜂蜜酒售价提高，原味果酒的食用恢复提高；带原料口味的果酒按对应水果规则计算。",
      },
      {
        id: "rivera",
        name: "里维拉家族的秘密",
        group: "售价奖励",
        pack: "RSV",
        description: "已获得；适用山脊村鱼类直接售价和熏鱼收益。",
      },
      {
        id: "artifactGuide",
        name: "古物鉴定指南（已阅读）",
        group: "已阅读书籍",
        description:
          "古物售价 ×3，包括恐龙蛋和鱼塘产出的古物；鸵鸟蛋及蛋黄酱不适用。",
      },
      {
        id: "goldenCracker",
        name: "金色动物饼干（适用对象已使用）",
        group: "统一收益条件",
        description:
          "适用动物与鱼塘产量翻倍；猪不适用。这表示已经使用，并非只解锁获取资格。",
      },
      {
        id: "fish-1056732",
        eventId: "1056732",
        name: "威利的河中怪鱼剧情",
        group: "鱼种剧情",
        pack: "SVE",
      },
      {
        id: "fish-5553210",
        eventId: "5553210",
        name: "莫里斯镇区改造剧情",
        group: "鱼种剧情",
        pack: "SVE",
      },
      {
        id: "fish-69069247",
        eventId: "69069247",
        name: "卡米拉小猫鱼剧情",
        group: "鱼种剧情",
        pack: "SVE",
      },
    ];
    const eventIds = events.filter((e) => e.eventId).map((e) => e.eventId);
    const record = (value) =>
      value !== null && typeof value === "object" && !Array.isArray(value);
    function normalize(value) {
      const input =
        record(value) && value.schemaVersion === schemaVersion ? value : {};
      const professions = ProfessionCatalogue.normalizeProfessions(
        input.professions,
      );
      const saved = record(input.events) ? input.events : {};
      const normalizedEvents = {};
      for (const event of events) {
        if (!event.eventId) {
          normalizedEvents[event.id] = saved[event.id] === true;
        }
      }
      normalizedEvents.fishingEvents = eventIds.filter(
        (id) =>
          Array.isArray(saved.fishingEvents) &&
          saved.fishingEvents.includes(id),
      );
      const savedAssumptions = record(input.assumptions)
        ? input.assumptions
        : {};
      const normalizedAssumptions = {};
      for (const entry of assumptions) {
        normalizedAssumptions[entry.id] = validAssumption(
          entry,
          savedAssumptions[entry.id],
        )
          ? savedAssumptions[entry.id]
          : entry.defaultValue;
      }
      return {
        schemaVersion,
        revision:
          Number.isSafeInteger(input.revision) && input.revision >= 0
            ? input.revision
            : 0,
        professions,
        events: normalizedEvents,
        assumptions: normalizedAssumptions,
      };
    }
    const defaults = () => normalize({ schemaVersion });
    function hasProfession(value, id) {
      id = String(id);
      return Object.values(normalize(value).professions).some(
        (skill) => skill.level5 === id || skill.level10 === id,
      );
    }
    function derive(value) {
      const snapshot = normalize(value);
      const has = (id) =>
        Object.values(snapshot.professions).some(
          (s) => s.level5 === id || s.level10 === id,
        );
      return {
        farmingMode: has("4") ? "artisan" : has("1") ? "nonartisan" : "none",
        fishingProfession: has("8") ? 2 : has("6") ? 1 : 0,
        tiller: has("1"),
        artisan: has("4"),
        agriculturist: has("5"),
        rancher: has("0"),
        coopmaster: has("2"),
        shepherd: has("3"),
        gatherer: has("13"),
        botanist: has("16"),
        tapper: has("15"),
        blacksmith: has("20"),
        gemologist: has("23"),
        assumptions: { ...snapshot.assumptions },
      };
    }
    function effective(value, packs) {
      const result = normalize(value);
      const allowed = new Set(packs);
      for (const event of events) {
        if (event.pack && !allowed.has(event.pack)) {
          if (event.eventId) {
            result.events.fishingEvents = result.events.fishingEvents.filter(
              (id) => id !== event.eventId,
            );
          } else {
            result.events[event.id] = false;
          }
        }
      }
      return result;
    }
    function selectProfession(value, skillId, tier, id) {
      const result = normalize(value);
      if (
        !Object.hasOwn(result.professions, skillId) ||
        ![5, 10].includes(tier)
      ) {
        return result;
      }
      return {
        ...result,
        professions: ProfessionCatalogue.selectProfession(
          result.professions,
          skillId,
          tier,
          id || null,
        ),
      };
    }
    function selectEvent(value, id, checked) {
      const result = normalize(value);
      const entry = events.find((e) => e.id === id);
      if (!entry) {
        return result;
      }
      if (entry.eventId) {
        const set = new Set(result.events.fishingEvents);
        if (checked) {
          set.add(entry.eventId);
        } else {
          set.delete(entry.eventId);
        }
        result.events.fishingEvents = [...set];
      } else {
        result.events[entry.id] = checked === true;
      }
      return normalize(result);
    }
    function selectAssumption(value, id, number) {
      const result = normalize(value);
      const entry = assumptions.find((entry) => entry.id === id);
      if (entry && validAssumption(entry, number)) {
        result.assumptions[id] = number;
      }
      return result;
    }
    return {
      schemaVersion,
      skills,
      professionEffects,
      events,
      assumptions,
      validAssumption,
      defaults,
      normalize,
      hasProfession,
      derive,
      effective,
      selectProfession,
      selectEvent,
      selectAssumption,
    };
  },
);
