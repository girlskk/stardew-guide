import { Image, Text, View } from "@tarojs/components";
import { assetUrl } from "../platform/data";
import styles from "./quality.module.scss";

type FourValues = readonly [
  number | null,
  number | null,
  number | null,
  number | null,
];
type FourStates<T extends string> = readonly [T, T, T, T];
interface QualityTableProps {
  readonly icon: string | null;
  readonly prices: FourValues;
  readonly restoration: {
    readonly energy: FourValues;
    readonly health: FourValues;
  } | null;
  readonly productionAvailability?: FourStates<
    "produced" | "not-produced" | "unknown"
  >;
  readonly edibility?: FourStates<"edible" | "inedible" | "unknown">;
  readonly professionIndicators?: readonly {
    readonly id: string;
    readonly label: string;
    readonly active: boolean;
  }[];
}
const title = "售价与食用";
const qualities = [
  { label: "普通品质", short: "普通", mark: null },
  { label: "银星品质", short: "银星", mark: "silver" },
  { label: "金星品质", short: "金星", mark: "gold" },
  { label: "铱星品质", short: "铱星", mark: "iridium" },
] as const;

/** Render already evaluated quality values; no prices or food rules live here. */
export function QualityTable({
  icon,
  prices,
  restoration,
  productionAvailability,
  edibility,
  professionIndicators,
}: QualityTableProps) {
  const rows = [
    { id: "price", label: "售价", icon: "coin", values: prices },
    {
      id: "energy",
      label: "能量",
      icon: "energy",
      values: restoration?.energy ?? null,
    },
    {
      id: "health",
      label: "生命",
      icon: "health",
      values: restoration?.health ?? null,
    },
  ] as const;
  return (
    <View className={styles.priceCard}>
      <View className={styles.priceHeading}>
        <Text className={styles.priceTitle}>{title}</Text>
        {professionIndicators && professionIndicators.length > 0 && (
          <View
            className={styles.professionIndicators}
            role="group"
            aria-label="售价职业状态"
          >
            {professionIndicators.map((indicator) => (
              <View
                role="status"
                aria-label={`${indicator.label}：${indicator.active ? "已选择" : "未选择"}`}
                className={`${styles.professionIndicator} ${indicator.active ? styles.professionActive : styles.professionInactive}`}
                data-active={indicator.active}
                key={indicator.id}
              >
                <Text>{indicator.label}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
      <View role="table" aria-label={title} className={styles.priceTable}>
        <View role="row" className={styles.priceRow}>
          <View role="columnheader" aria-label="指标" />
          {qualities.map((quality, index) => (
            <View
              role="columnheader"
              aria-label={quality.label}
              className={styles.qualityHeader}
              data-production-availability={productionAvailability?.[index]}
              key={quality.label}
            >
              <View className={styles.qualitySprite}>
                {icon && (
                  <Image
                    src={assetUrl(icon) ?? ""}
                    mode="scaleToFill"
                    className={styles.qualityImage}
                    aria-hidden
                  />
                )}
                {quality.mark && (
                  <Image
                    src={assetUrl(`ui/detail/${quality.mark}.png`) ?? ""}
                    mode="scaleToFill"
                    className={styles.qualityMark}
                    aria-hidden
                  />
                )}
              </View>
              <Text className={styles.qualityName}>{quality.short}</Text>
              {productionAvailability?.[index] !== undefined &&
                productionAvailability[index] !== "produced" && (
                  <Text className={styles.availabilityNote}>
                    {productionAvailability[index] === "not-produced"
                      ? "本方式不产"
                      : "产出未核实"}
                  </Text>
                )}
            </View>
          ))}
        </View>
        {rows.map((row) => (
          <View role="row" className={styles.priceRow} key={row.id}>
            <View
              role="rowheader"
              aria-label={row.label}
              className={styles.metricHeader}
            >
              <Image
                src={assetUrl(`ui/detail/${row.icon}.png`) ?? ""}
                mode="scaleToFill"
                className={`${styles.metricIcon} ${row.id === "price" ? styles.coinIcon : ""}`}
                aria-hidden
              />
              <Text>{row.label}</Text>
            </View>
            {qualities.map((quality, index) => {
              const value = row.values?.[index];
              const notProduced =
                productionAvailability?.[index] === "not-produced";
              const foodState = edibility?.[index];
              const inedible =
                row.id !== "price" &&
                (foodState === "inedible" ||
                  (foodState === undefined && restoration === null));
              const unknown =
                !notProduced &&
                !inedible &&
                (value === null ||
                  value === undefined ||
                  (row.id !== "price" && foodState === "unknown"));
              const label = notProduced
                ? "本方式不产"
                : inedible
                  ? edibility
                    ? "不可食用"
                    : "-"
                  : unknown
                    ? "未核实"
                    : String(value);
              return (
                <View
                  role="cell"
                  className={styles.matrixValue}
                  key={quality.label}
                  aria-label={`${quality.label}${row.label} ${label}${row.id === "price" ? " g" : ""}`}
                >
                  <Text>
                    {notProduced || inedible
                      ? "—"
                      : unknown
                        ? "未核实"
                        : typeof value === "number"
                          ? row.id === "price"
                            ? value.toLocaleString("zh-CN", {
                                maximumFractionDigits: 0,
                              })
                            : value
                          : "—"}
                  </Text>
                </View>
              );
            })}
          </View>
        ))}
      </View>
      {productionAvailability?.some((state) => state === "not-produced") && (
        <Text className={styles.priceFootnote}>
          未产出仅指当前分支与投入品质，不代表其它途径不存在该品质。
        </Text>
      )}
    </View>
  );
}
