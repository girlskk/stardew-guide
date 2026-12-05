import { formatNumber } from "../../../../core/shared/format-number.mjs";
import type {
  Equipment,
  EquipmentQuery,
} from "../../../../core/domains/equipment/contracts";
import { equipmentKinds } from "../../../../core/domains/equipment/catalogue";
import type { AcquisitionGroup } from "../../ui/acquisition";
export const reforgeLabels = {
  eligible: "可重铸",
  conditional: "满足条件可重铸",
  ineligible: "不可重铸",
  unknown: "尚未明确",
} as const;
export const equipmentSorts: readonly {
  value: EquipmentQuery["sort"];
  label: string;
}[] = [
  { value: "level-asc", label: "等级升序" },
  { value: "name", label: "名称" },
  { value: "damage-desc", label: "最高基础伤害降序" },
];
export function kindLabel(kind: string): string {
  return kind === "all"
    ? "全部"
    : (equipmentKinds.find((item) => item.value === kind)?.label ?? kind);
}
export function numberText(value: number): string {
  return formatNumber(value, 4);
}
export function signed(value: number): string {
  return (value > 0 ? "+" : "") + numberText(value);
}
export function damageText(item: Equipment): string {
  return item.stats.minDamage === null || item.stats.maxDamage === null
    ? item.kind === "slingshot"
      ? "依弹药与倍率"
      : item.id.startsWith("(W)")
        ? "尚未明确"
        : "不适用"
    : numberText(item.stats.minDamage) + "–" + numberText(item.stats.maxDamage);
}
export function levelText(item: Equipment): string {
  return item.level !== null
    ? numberText(item.level)
    : ["sword", "dagger", "club"].includes(item.kind)
      ? "尚未明确"
      : "不适用";
}
export function saleText(item: Equipment): string {
  return item.sale.status === "known" && item.sale.price !== null
    ? numberText(item.sale.price) + " g"
    : item.sale.status === "not-sellable"
      ? "不可出售"
      : "尚未明确";
}
/** Summarize known gold quotations; absence never proves unpurchasable. */
export function purchaseText(item: Equipment): string {
  const values = item.acquisition.entries.flatMap((entry) =>
    entry.priceGold === null ? [] : [entry.priceGold],
  );
  if (!values.length) {
    return item.acquisition.entries.length ? "依获取方式" : "尚未收录";
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  return (
    (min === max ? numberText(min) : numberText(min) + "–" + numberText(max)) +
    " g"
  );
}
/** Tooltip points are supplied by the producer, rather than inferred from names or screenshots. */
export function attributes(
  item: Equipment,
): readonly { key: string; label: string; value: number }[] {
  const fields = [
    { key: "speed", label: "速度", value: item.displayStats.speed },
    { key: "weight", label: "重量", value: item.displayStats.weight },
    {
      key: "critChanceBonus",
      label: "暴击率加成",
      value: item.displayStats.critChanceBonus,
    },
    {
      key: "critPowerBonus",
      label: "暴击威力加成",
      value: item.displayStats.critPowerBonus,
    },
    { key: "defense", label: "防御", value: item.stats.defense },
    { key: "immunity", label: "免疫", value: item.stats.immunity },
    { key: "armorValue", label: "护甲容量", value: item.stats.armorValue },
  ];
  return fields.flatMap((field) =>
    field.value === null ? [] : [{ ...field, value: field.value }],
  );
}
export function attributeValueText(field: {
  readonly key: string;
  readonly value: number;
}): string {
  return field.key === "weight" ? numberText(field.value) : signed(field.value);
}
export function rowMetric(item: Equipment): string {
  if (["sword", "dagger", "club"].includes(item.kind)) {
    return "等级 " + levelText(item) + " · 攻击力 " + damageText(item);
  }
  if (item.kind === "slingshot") {
    return "伤害依弹药与弹弓倍率";
  }
  if (item.kind === "boots") {
    return (
      "防御 " +
      (item.stats.defense === null ? "尚未明确" : signed(item.stats.defense)) +
      " · 免疫 " +
      (item.stats.immunity === null ? "尚未明确" : signed(item.stats.immunity))
    );
  }
  return (
    item.effects[0]?.text ??
    (item.kind === "clothing" || item.kind === "hat"
      ? "外观装备 · 完整资料见详情"
      : "属性与获取方式见详情")
  );
}
export function rowAttributes(item: Equipment): string {
  const known = attributes(item)
    .filter(
      (field) =>
        field.value !== 0 &&
        !(
          item.kind === "boots" &&
          (field.key === "defense" || field.key === "immunity")
        ),
    )
    .map((field) => field.label + "（" + attributeValueText(field) + "）");
  return known.length
    ? known.join(" · ")
    : item.effects.length > 1
      ? "另有 " + (item.effects.length - 1) + " 项效果，见详情"
      : "";
}
export function equipmentAcquisition(item: Equipment): AcquisitionGroup[] {
  return item.acquisition.entries.map((entry) => ({
    id: entry.id,
    label: entry.label,
    attributes: { "data-equipment-acquisition-id": entry.id },
    entries: [
      {
        id: entry.id,
        cost: entry.costText,
        notes: [entry.quantityText, entry.conditionText].filter(
          (line): line is string => !!line,
        ),
      },
    ],
  }));
}
