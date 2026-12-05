import { Button, Input, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { useMemo } from "react";
import {
  cookingActiveBuffs,
  cookingCatalogueRank,
  cookingPriceRange,
  defaultCookingVariant,
  selectCookingProfile,
  type CookingAttribute,
  type CookingItem,
  type CookingQuery,
  type CookingVariant,
} from "../../../../core/domains/meals/catalogue";
import type { ProfessionSelections } from "../../../../core/domains/professions/catalogue";
import { formatNumber } from "../../../../core/shared/format-number.mjs";
import { useCookingData } from "../../cooking/data";
import { useMobile } from "../../platform/state";
import { CatalogueCard, CataloguePrice } from "../../ui/catalogue-card";
import { EmptyState, openDetail } from "../../ui/components";
import styles from "../../ui/cooking.module.scss";
import common from "../../ui/mobile.module.scss";

export function useCookingCatalogue() {
  const { preferences, storageError, togglePin } = useMobile();
  const { data, loading, error, retry } = useCookingData();
  const { selectedMods, artisanEvents } = preferences;
  const profile = useMemo(
    () =>
      data
        ? selectCookingProfile(data, selectedMods, artisanEvents.susan)
        : null,
    [data, selectedMods, artisanEvents.susan],
  );
  return {
    profile,
    error,
    loading,
    retry,
    preferences,
    storageError,
    togglePin,
  };
}

export function CatalogueLoading({
  error,
  loading,
  retry,
}: {
  error: string | null;
  loading: boolean;
  retry: () => void;
}) {
  return error ? (
    <EmptyState title="料理资料加载失败" description={error} retry={retry} />
  ) : (
    <EmptyState
      title="正在准备料理资料"
      description={loading ? "正在读取料理和原料…" : "准备读取料理和原料…"}
    />
  );
}

export function CookingSearch({
  subject,
  placeholder,
  value,
  onChange,
}: {
  subject: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <View className={common.search}>
      <View className={common.searchIcon} />
      <Input
        className={common.searchInput}
        aria-label={`搜索${subject}`}
        placeholder={placeholder}
        value={value}
        onInput={(event) => onChange(event.detail.value)}
        confirmType="search"
      />
      {value && (
        <Button
          className={common.clearButton}
          aria-label={`清除${subject}搜索`}
          onClick={() => onChange("")}
        >
          清除
        </Button>
      )}
    </View>
  );
}

const cookingTools = {
  ingredients: "/cooking/pages/ingredients/index",
  pairing: "/meals/pages/pairing/index",
  recovery: "/meals/pages/recovery/index",
} as const;

export function openCookingTool(tool: keyof typeof cookingTools) {
  void Taro.navigateTo({
    url: cookingTools[tool],
  }).catch(() =>
    Taro.showToast({ title: "暂时无法打开，请重试", icon: "none" }),
  );
}

export function attributeAmount(value: number | null, unit?: string): string {
  if (value === null) {
    return formatNumber(value);
  }
  const magnitude = Math.abs(unit === "ratio" ? value * 100 : value);
  const direction = value < 0 ? "−" : value > 0 ? "+" : "";
  return (
    direction +
    formatNumber(magnitude, 3) +
    (unit === "ratio" ? "%" : unit === "pixels" ? " 像素" : "")
  );
}

export function cookingEffectSummary(
  variant: CookingVariant | undefined,
  attributes: readonly CookingAttribute[],
): string {
  if (!variant) {
    return "";
  }
  const effects = cookingActiveBuffs(variant).flatMap((buff) => {
    const values = Object.entries(buff.attributes)
      .filter(([, value]) => value !== 0)
      .map(([id, value]) => {
        const attribute = attributes.find((entry) => entry.id === id);
        return `${attribute?.label ?? id} ${attributeAmount(value, attribute?.unit)}`;
      });
    if (buff.regen.healthPerSecond) {
      values.push(`生命 ${attributeAmount(buff.regen.healthPerSecond)}/秒`);
    }
    if (buff.regen.energyPerSecond) {
      values.push(`能量 ${attributeAmount(buff.regen.energyPerSecond)}/秒`);
    }
    if (buff.kind === "ordinary") {
      return values;
    }
    return [buff.label, ...values];
  });
  effects.push(...variant.actions.map((action) => action.label));
  if (effects.length) {
    return [...new Set(effects)].join(" · ");
  }
  const restoration = [
    variant.energy !== null && variant.energy !== 0
      ? `能量 ${attributeAmount(variant.energy)}`
      : "",
    variant.health !== null && variant.health !== 0
      ? `生命 ${attributeAmount(variant.health)}`
      : "",
  ].filter(Boolean);
  return restoration.join(" · ");
}

export function CookingCard({
  item,
  attributes,
  professions,
  kindLabel,
  pinned,
  onPin,
  footer,
  sort = "price-desc",
}: {
  item: CookingItem;
  attributes: readonly CookingAttribute[];
  professions: ProfessionSelections;
  kindLabel?: string | undefined;
  pinned: boolean;
  onPin: (id: string) => void;
  footer?: string;
  sort?: CookingQuery["sort"];
}) {
  const price =
    sort === "price-desc" ? cookingPriceRange(item, professions) : null;
  const recoveryLabel = sort === "health-desc" ? "生命" : "能量";
  const metric =
    sort === "price-desc" ? (
      price && <CataloguePrice range={price} />
    ) : (
      <Text className={common.price}>
        {`最高${recoveryLabel} ${formatNumber(cookingCatalogueRank(item, sort), 0)}`}
      </Text>
    );
  const summary =
    footer ??
    (cookingEffectSummary(defaultCookingVariant(item), attributes) ||
      item.description ||
      "查看制作与获取方式");
  return (
    <CatalogueCard
      data-cooking-id={item.id}
      name={item.name}
      english={item.en}
      nativeId={item.id}
      icon={item.icon}
      iconFit="aspectFit"
      packId={item.contentPack}
      detailLabel={`查看${item.name}料理详情`}
      onOpen={() => openDetail("cooking", item.id)}
      pin={{ pinned, onPin: () => onPin(item.id) }}
      tags={kindLabel && <Text className={common.tag}>{kindLabel}</Text>}
      metric={metric}
      footer={<Text className={styles.footer}>{summary}</Text>}
    />
  );
}
