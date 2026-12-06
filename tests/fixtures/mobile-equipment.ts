import type {
  Equipment,
  MobileEquipmentData,
} from "../../web/core/domains/equipment/contracts";

const equipment = (
  id: string,
  kind: Equipment["kind"] = "sword",
  contentPack = "V",
): Equipment => ({
  id,
  name: "同名装备",
  en: "Shared display name",
  kind,
  trinket:
    kind === "trinket"
      ? {
          slot: "trinket",
          usage: [
            {
              id: id + ":usage:fixture",
              text: "装备后生效。",
              sourceRefs: ["fixture:usage"],
            },
          ],
          levelEffects: null,
          reforge: {
            status: "ineligible",
            reasonText: "原生规则不允许",
            conditionText: "",
            changesText: "",
            parameterColumns: [],
            outcomes: [],
            groups: [],
            sourceRefs: ["fixture:trinket"],
          },
        }
      : null,
  contentPack,
  requires: [],
  modifiedBy: [],
  icon: null,
  description: "说明中的剑和商店文字不作为规则输入。",
  level: 4,
  stats: {
    minDamage: 20,
    maxDamage: 20,
    speed: 8,
    critChance: 0.02,
    critMultiplier: 3,
    knockback: 1.5,
    defense: 0,
    immunity: null,
    armorValue: null,
  },
  displayStats: { speed: 4, weight: 2, critChanceBonus: 0, critPowerBonus: 0 },
  effects: [],
  acquisition: { coverage: "unknown", entries: [] },
  sale: { status: "known", price: 200 },
  notes: [],
  sourceRefs: ["fixture:native-record"],
});

function fixture(): MobileEquipmentData {
  const base = equipment("(W)65");
  const boots: Equipment = {
    ...equipment("(B)65", "boots"),
    level: null,
    stats: {
      minDamage: null,
      maxDamage: null,
      speed: null,
      critChance: null,
      critMultiplier: null,
      knockback: null,
      defense: 1,
      immunity: 0,
      armorValue: null,
    },
    displayStats: {
      speed: null,
      weight: null,
      critChanceBonus: null,
      critPowerBonus: null,
    },
    sale: { status: "known", price: 50 },
  };
  const ring: Equipment = {
    ...boots,
    id: "(O)65",
    kind: "ring",
    sale: { status: "unknown", price: null },
  };
  const provenance = { sourceId: "fixture", gameVersion: "1.6.15" };
  const coverage = {
    kind: "partial" as const,
    notes: ["明确限定当前资料覆盖。"],
    sourceRefs: ["fixture:native-methods"],
  };
  return {
    profiles: {
      vanilla: {
        profile: "vanilla",
        provenance,
        contentPacks: [{ id: "V", label: "原版" }],
        items: [base, boots, ring],
        coverage,
      },
      modded: {
        profile: "modded",
        provenance,
        contentPacks: [
          { id: "V", label: "原版" },
          { id: "SVE", label: "拓展A" },
          { id: "RSV", label: "拓展B" },
        ],
        items: [
          {
            ...base,
            name: "拓展修改名称",
            modifiedBy: ["SVE"],
            stats: { ...base.stats, minDamage: 90, maxDamage: 100 },
            displayStats: { ...base.displayStats, speed: 8 },
            effects: [
              {
                id: "native-rule",
                text: "独立效果",
                conditionText: "",
                stat: "native",
                value: 1,
                unit: null,
                requires: ["SVE"],
                sourceRefs: ["fixture:effect"],
              },
            ],
            acquisition: {
              coverage: "partial",
              entries: [
                {
                  id: "sve-shop",
                  label: "资料中的商店",
                  costText: "100 金",
                  quantityText: "",
                  conditionText: "拓展A条件",
                  priceGold: 100,
                  requires: ["SVE"],
                  sourceRefs: ["fixture:shop"],
                },
                {
                  id: "rsv-shop",
                  label: "另一渠道",
                  costText: "20 代币",
                  quantityText: "1件",
                  conditionText: "拓展B条件",
                  priceGold: null,
                  requires: ["RSV"],
                  sourceRefs: ["fixture:trade"],
                },
              ],
            },
          },
          boots,
          ring,
          { ...equipment("(W)Mod.Sword", "sword", "SVE"), requires: ["SVE"] },
          {
            ...equipment("(B)Mod.Boots", "boots", "RSV"),
            requires: ["SVE", "RSV"],
          },
        ],
        coverage,
      },
    },
  };
}

export { equipment as equipmentFixtureItem, fixture as equipmentFixture };
