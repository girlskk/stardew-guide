import { Button, Text, View } from "@tarojs/components";
import { useState } from "react";
import {
  cookingActiveBuffs,
  cookingSalePrice,
  getCookingIngredient,
  type CookingAttribute,
  type CookingChannel,
  type CookingProfile,
  type CookingRecipe,
  type CookingVariant,
} from "../../../../core/domains/meals/catalogue";
import type { ProfessionSelections } from "../../../../core/domains/professions/catalogue";
import { formatNumber } from "../../../../core/shared/format-number.mjs";
import { AcquisitionSection } from "../../ui/acquisition";
import { buffDurationLabel } from "../../ui/buff-labels";
import {
  openCookingIngredient,
  openDetail,
  SectionTitle,
} from "../../ui/components";
import styles from "../../ui/cooking.module.scss";
import common from "../../ui/mobile.module.scss";
import { attributeAmount, CookingSearch } from "./common";

const resultPageSize = 18;
const sourcePageSize = 14;

function channelCost(cost: CookingChannel["cost"]): string | null {
  if (!cost) {
    return null;
  }
  if (cost.tradeItemId) {
    const label = cost.tradeItemLabel || cost.tradeItemId;
    return cost.tradeItemCount === null
      ? label
      : `${label} × ${formatNumber(cost.tradeItemCount, 3)}`;
  }
  return cost.amount === null
    ? null
    : [formatNumber(cost.amount, 3), cost.currencyLabel]
        .filter(Boolean)
        .join(" ");
}

function channelTarget(kind: string): Parameters<typeof openDetail>[0] | null {
  switch (kind) {
    case "animal":
    case "animal-product":
    case "artisan":
    case "cooking":
    case "crop":
    case "device":
    case "fish":
    case "forage":
    case "honey":
    case "plant":
    case "plant-item":
    case "seed":
    case "site":
      return kind;
    default:
      return null;
  }
}

export function LinkedGuideItem({
  link,
  label,
}: {
  link: CookingChannel["link"];
  label: string;
}) {
  const kind = link && channelTarget(link.kind);
  if (!link || !kind) {
    return null;
  }
  return (
    <Button
      className={`${common.linkButton} ${styles.action}`}
      aria-label={label}
      onClick={() => openDetail(kind, link.id)}
    >
      {label} →
    </Button>
  );
}

export function CookingAcquisition({
  channels,
  label,
  subject,
}: {
  channels: readonly CookingChannel[];
  label: string;
  subject: string;
}) {
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(sourcePageSize);
  const searchable = channels.length > sourcePageSize;
  const needle = search.trim().toLocaleLowerCase("zh-CN");
  const results =
    searchable && needle
      ? channels.filter((channel) =>
          [channel.label, ...channel.notes]
            .join(" ")
            .toLocaleLowerCase("zh-CN")
            .includes(needle),
        )
      : channels;
  return (
    <>
      {searchable && (
        <CookingSearch
          subject="获取方式"
          placeholder="搜索地点、设备或获取条件"
          value={search}
          onChange={(value) => {
            setSearch(value);
            setLimit(sourcePageSize);
          }}
        />
      )}
      <AcquisitionSection
        label={label}
        empty={
          needle
            ? "没有匹配的获取方式。"
            : `当前资料未记录${subject}的获取方式。`
        }
        groups={results.slice(0, limit).map((channel) => ({
          id: channel.id,
          label: channel.label,
          entries: [
            {
              id: channel.id,
              notes: channel.notes,
              cost: channelCost(channel.cost),
              action: channel.link ? (
                <LinkedGuideItem link={channel.link} label="查看关联图鉴" />
              ) : undefined,
            },
          ],
        }))}
      />
      {results.length > limit && (
        <Button
          className={common.primaryButton}
          onClick={() => setLimit((value) => value + sourcePageSize)}
        >
          查看更多获取方式（还有 {results.length - limit} 项）
        </Button>
      )}
    </>
  );
}

export function appliesToVariant(
  entry: { readonly variantIds: readonly string[] },
  variantId: string,
): boolean {
  return entry.variantIds.length === 0 || entry.variantIds.includes(variantId);
}

export function CookingMetrics({
  variant,
  professions,
}: {
  variant: CookingVariant;
  professions: ProfessionSelections;
}) {
  const sale = cookingSalePrice(variant, professions);
  const saleAmount = formatNumber(sale, 3);
  const restoreHealth = variant.actions.some(
    (action) => action.kind === "restore-full" && action.resource === "health",
  );
  const restoreEnergy = variant.actions.some(
    (action) => action.kind === "restore-full" && action.resource === "energy",
  );
  const metrics = [
    {
      id: "price",
      label: "售价",
      value: sale === null ? saleAmount : `${saleAmount} g`,
    },
    {
      id: "energy",
      label: "能量",
      value: restoreEnergy ? "完全恢复" : attributeAmount(variant.energy),
    },
    {
      id: "health",
      label: "生命",
      value: restoreHealth ? "完全恢复" : attributeAmount(variant.health),
    },
  ];
  return (
    <>
      <SectionTitle title="售价与食用" />
      <View
        className={`${common.card} ${styles.metrics}`}
        role="region"
        aria-label="售价与食用"
      >
        {metrics.map((metric) => (
          <View className={styles.metric} key={metric.id}>
            <Text className={styles.metricLabel}>{metric.label}</Text>
            <Text
              className={`${styles.metricValue} ${metric.id === "price" ? styles.mealPrice : ""}`}
              data-cooking-metric={metric.id}
            >
              {metric.value}
            </Text>
          </View>
        ))}
      </View>
    </>
  );
}

export function CookingEffects({
  variant,
  attributes,
}: {
  variant: CookingVariant;
  attributes: readonly CookingAttribute[];
}) {
  const buffs = cookingActiveBuffs(variant);
  const actions = variant.actions.filter(
    (action) =>
      action.kind !== "restore-full" ||
      (action.resource !== "health" && action.resource !== "energy"),
  );
  if (!buffs.length && !actions.length) {
    return null;
  }
  return (
    <>
      <SectionTitle title="食用效果" />
      <View
        className={`${common.card} ${styles.panel}`}
        role="region"
        aria-label="食用效果"
      >
        {buffs.map((buff, index) => {
          const values = Object.entries(buff.attributes)
            .filter(([, value]) => value !== 0)
            .map(([id, value]) => {
              const attribute = attributes.find((entry) => entry.id === id);
              return {
                id,
                label: attribute?.label ?? id,
                value,
                unit: attribute?.unit,
              };
            });
          const { kind, milliseconds } = buff.duration;
          const duration =
            kind === "unknown"
              ? "时长未明确"
              : buffDurationLabel({ kind, milliseconds });
          return (
            <View key={buff.id + ":" + index} className={styles.effect}>
              <View className={styles.effectHeading}>
                <Text className={styles.blockTitle}>
                  {buff.kind === "ordinary"
                    ? buff.id === "drink"
                      ? "饮品效果"
                      : buff.id === "food"
                        ? "食物效果"
                        : buff.label
                    : buff.label}
                </Text>
                <Text className={styles.duration}>{duration}</Text>
              </View>
              {(values.length > 0 ||
                buff.regen.healthPerSecond !== 0 ||
                buff.regen.energyPerSecond !== 0) && (
                <View className={styles.effectValues}>
                  {values.map(({ id, label, value, unit }) => (
                    <Text
                      key={id}
                      className={`${styles.effectValue} ${value < 0 ? styles.negative : ""}`}
                    >
                      {label} {attributeAmount(value, unit)}
                    </Text>
                  ))}
                  {buff.regen.healthPerSecond !== 0 && (
                    <Text className={styles.effectValue}>
                      生命 {attributeAmount(buff.regen.healthPerSecond)}/秒
                    </Text>
                  )}
                  {buff.regen.energyPerSecond !== 0 && (
                    <Text className={styles.effectValue}>
                      能量 {attributeAmount(buff.regen.energyPerSecond)}/秒
                    </Text>
                  )}
                </View>
              )}
            </View>
          );
        })}
        {actions.map((action) => (
          <View className={styles.effect} key={action.id}>
            <Text className={styles.body}>{action.label}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

function Material({
  slot,
  profile,
  flavoredItemId,
}: {
  slot: CookingRecipe["slots"][number];
  profile: CookingProfile;
  flavoredItemId: string | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const [limit, setLimit] = useState(resultPageSize);
  const required = flavoredItemId ?? slot.requiredItemId;
  const candidateIds = required ? [] : slot.candidates;
  const candidates = expanded
    ? candidateIds
        .slice(0, limit)
        .map((id) => getCookingIngredient(profile, id))
        .filter((value) => value !== undefined)
    : [];
  const specific = required
    ? getCookingIngredient(profile, required)
    : undefined;
  return (
    <View className={styles.material}>
      <View className={styles.materialRow}>
        {specific ? (
          <Button
            className={`${common.linkButton} ${styles.action} ${styles.materialAction}`}
            onClick={() => openCookingIngredient(specific.id)}
          >
            {specific.name} →
          </Button>
        ) : candidateIds.length ? (
          <Button
            className={`${common.linkButton} ${styles.action} ${styles.materialAction}`}
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            {slot.label} · {candidateIds.length} 种 {expanded ? "−" : "+"}
          </Button>
        ) : (
          <Text className={styles.materialLabel}>{slot.label}</Text>
        )}
        <Text className={styles.quantity}>
          {slot.count === null ? "数量未明确" : `× ${slot.count}`}
        </Text>
      </View>
      {expanded && candidates.length > 0 && (
        <View
          className={styles.alternatives}
          aria-label={slot.label + "备选原料"}
        >
          <View className={styles.candidateRow}>
            {candidates.map((ingredient) => (
              <Button
                className={`${common.linkButton} ${styles.action}`}
                key={ingredient.id}
                onClick={() => openCookingIngredient(ingredient.id)}
              >
                {ingredient.name} →
              </Button>
            ))}
          </View>
          {candidateIds.length > limit && (
            <Button
              className={`${common.linkButton} ${styles.action}`}
              onClick={() => setLimit((value) => value + resultPageSize)}
            >
              查看更多备选原料（还有 {candidateIds.length - limit} 种）
            </Button>
          )}
        </View>
      )}
    </View>
  );
}

export function CookingRecipes({
  recipes,
  variant,
  profile,
}: {
  recipes: readonly CookingRecipe[];
  variant: CookingVariant;
  profile: CookingProfile;
}) {
  if (!recipes.length) {
    return null;
  }
  const seasoning = variant.seasoning
    ? getCookingIngredient(profile, "(O)917")
    : undefined;
  return (
    <>
      <SectionTitle title="制作配方" />
      {recipes.map((recipe) => (
        <View
          className={`${common.card} ${styles.recipe}`}
          key={recipe.id}
          data-cooking-recipe-id={recipe.id}
        >
          <View className={styles.recipeHeading}>
            <Text className={styles.blockTitle}>
              {recipe.kind === "cooking" ? "烹饪" : "制作"}
            </Text>
            {recipe.outputCount > 1 && (
              <Text className={styles.count}>
                每批产出 {recipe.outputCount} 份
              </Text>
            )}
          </View>
          <View className={styles.materials} role="group" aria-label="配方原料">
            {recipe.slots.map((slot) => (
              <Material
                key={slot.id}
                slot={slot}
                profile={profile}
                flavoredItemId={
                  slot.id === recipe.flavorSlotId
                    ? variant.preservedItemId
                    : null
                }
              />
            ))}
            {variant.seasoning && recipe.kind === "cooking" && (
              <View className={styles.materialRow}>
                {seasoning ? (
                  <Button
                    className={`${common.linkButton} ${styles.action} ${styles.materialAction}`}
                    onClick={() => openCookingIngredient(seasoning.id)}
                  >
                    {seasoning.name} →
                  </Button>
                ) : (
                  <Text>齐氏调味料</Text>
                )}
                <Text className={styles.quantity}>× 1</Text>
              </View>
            )}
          </View>
          {!recipe.isValid && (
            <Text className={styles.body}>当前配方的原料或数量不完整。</Text>
          )}
          {recipe.unlocks.map((source) => (
            <View className={styles.recipeSource} key={source.id}>
              <View className={styles.recipeHeading}>
                <Text className={styles.blockTitle}>{source.label}</Text>
                {channelCost(source.cost) && (
                  <Text className={styles.count}>
                    {channelCost(source.cost)}
                  </Text>
                )}
              </View>
              {source.notes.map((note, index) => (
                <Text className={styles.body} key={index}>
                  {note}
                </Text>
              ))}
            </View>
          ))}
        </View>
      ))}
    </>
  );
}
