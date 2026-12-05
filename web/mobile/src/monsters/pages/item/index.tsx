import { formatNumber } from "../../../../../core/shared/format-number.mjs";
import { Button, Text, View } from "@tarojs/components";
import Taro, { useRouter } from "@tarojs/taro";
import type { ReactNode } from "react";
import { useState } from "react";
import {
  getMonster,
  hasMonsterCommonRewards,
  monsterLocationChoices,
  type MonsterCatalogueView,
  type Monster,
  type MonsterSpawn,
} from "../../../../../core/domains/monsters/catalogue";
import {
  decodeEntityParam,
  EmptyState,
  ItemIcon,
  Notice,
  Page,
  PinButton,
  SectionTitle,
} from "../../../ui/components";
import { DataNotes } from "../../../ui/data-notes";
import { displayEnglish } from "../../../ui/display-name";
import common from "../../../ui/mobile.module.scss";
import {
  floors,
  LinkedName,
  MonsterDropGroups,
  Paragraphs,
  probabilityText,
} from "../../../ui/monster-drop-details";
import styles from "../../../ui/monsters.module.scss";
import { SourceBadge } from "../../../ui/source-badge";
import { MonsterLoading, useMonsterCatalogue } from "../../view";

const primaryStats = [
  { key: "health", label: "生命" },
  { key: "damage", label: "伤害" },
  { key: "defense", label: "防御" },
  { key: "speed", label: "移动速度" },
  { key: "experience", label: "战斗经验" },
] as const;

function Missing({ children }: { children: ReactNode }) {
  return (
    <View className={`${common.card} ${common.padded}`}>
      <Text className={styles.body}>{children}</Text>
    </View>
  );
}

function MonsterStats({ monster }: { monster: Monster }) {
  const missChance = monster.stats.missChance;
  return (
    <>
      <SectionTitle title="基础属性" />
      <View
        className={`${common.card} ${styles.stats}`}
        role="group"
        aria-label="怪物基础属性"
      >
        {primaryStats.map(({ key, label }) => {
          const number = monster.stats[key];
          return (
            <View key={key} className={styles.stat} data-monster-stat={key}>
              <Text className={styles.statLabel}>{label}</Text>
              <Text className={styles.statValue}>
                {formatNumber(number, 3)}
              </Text>
            </View>
          );
        })}
        {typeof missChance === "number" &&
          missChance >= 0 &&
          missChance <= 1 && (
            <View className={styles.stat} data-monster-stat="missChance">
              <Text className={styles.statLabel}>未命中率</Text>
              <Text className={styles.statValue}>
                {probabilityText(missChance)}
              </Text>
            </View>
          )}
      </View>
    </>
  );
}

function MonsterLocations({ spawns }: { spawns: Monster["spawns"] }) {
  const [limit, setLimit] = useState(10);
  const locations = new Map<string, MonsterSpawn[]>();
  for (const row of spawns) {
    const entries = locations.get(row.locationId);
    if (entries) {
      entries.push(row);
    } else {
      locations.set(row.locationId, [row]);
    }
  }
  return (
    <>
      <SectionTitle title="出现地点" />
      {locations.size ? (
        <View className={styles.stack} role="list" aria-label="怪物出现地点">
          {[...locations].slice(0, limit).map(([id, rows]) => (
            <View
              key={id}
              data-monster-location-id={id}
              className={`${common.card} ${styles.panel}`}
              role="listitem"
            >
              <Text className={styles.blockTitle}>
                {rows[0]?.location || "地点未收录"}
              </Text>
              {rows[0]?.entry && <Paragraphs lines={[rows[0].entry]} />}
              {rows.map((row) => (
                <View
                  key={row.id}
                  className={styles.entry}
                  data-monster-spawn-id={row.id}
                >
                  <View className={styles.inlineTags}>
                    {floors(row.floorRange) && (
                      <Text className={common.tag}>
                        {floors(row.floorRange)}
                      </Text>
                    )}
                    {row.probability !== null && (
                      <Text className={common.tag}>
                        判定概率 {probabilityText(row.probability)}
                      </Text>
                    )}
                  </View>
                  <Paragraphs
                    lines={[
                      row.condition,
                      row.timing,
                      row.quantity,
                      row.method,
                      row.probabilityNote,
                    ]}
                  />
                </View>
              ))}
            </View>
          ))}
        </View>
      ) : (
        <Missing>当前资料未收录可确认的出现地点。</Missing>
      )}
      {locations.size > limit && (
        <Button
          className={common.primaryButton}
          onClick={() => setLimit((count) => count + 10)}
        >
          查看更多地点（还有 {locations.size - limit} 处）
        </Button>
      )}
    </>
  );
}

function MonsterVariants({ variants }: { variants: Monster["variants"] }) {
  const [limit, setLimit] = useState(6);
  if (!variants.length) {
    return null;
  }
  return (
    <>
      <SectionTitle title="条件与变体" />
      <View className={styles.stack}>
        {variants.slice(0, limit).map((variant) => (
          <View
            key={variant.id}
            className={`${common.card} ${styles.panel}`}
            data-monster-variant-id={variant.id}
          >
            <Text className={styles.blockTitle}>
              {variant.condition || "属性变体"}
            </Text>
            <Paragraphs lines={[variant.text]} />
            <View className={styles.inlineTags}>
              {primaryStats.map(({ key, label }) => {
                const value = variant.stats[key];
                return value === null || value === undefined ? null : (
                  <Text key={key} className={common.tag}>
                    {label} {formatNumber(value, 3)}
                  </Text>
                );
              })}
            </View>
          </View>
        ))}
      </View>
      {variants.length > limit && (
        <Button
          className={common.primaryButton}
          onClick={() => setLimit((count) => count + 6)}
        >
          查看更多变体（还有 {variants.length - limit} 种）
        </Button>
      )}
    </>
  );
}

function SlayerGoals({ goals }: { goals: Monster["slayerGoals"] }) {
  if (!goals.length) {
    return null;
  }
  return (
    <>
      <SectionTitle title="讨伐目标" />
      <View className={styles.stack}>
        {goals.map((goal) => (
          <View
            key={goal.id}
            className={`${common.card} ${styles.panel}`}
            data-monster-slayer-id={goal.id}
          >
            <Text className={styles.blockTitle}>{goal.name}</Text>
            {goal.count !== null && (
              <Text className={styles.body}>
                累计击杀 {formatNumber(goal.count, 3)} 只目标怪物
              </Text>
            )}
            {goal.rewardName && (
              <View className={styles.reward}>
                <Text className={styles.body}>讨伐奖励</Text>
                <LinkedName name={goal.rewardName} link={goal.rewardLink} />
              </View>
            )}
            <Paragraphs lines={[goal.unlock]} />
          </View>
        ))}
      </View>
    </>
  );
}

function CommonRewardsEntry({ id }: { id: string }) {
  const title = "查看通用掉落奖励";
  const open = () => {
    void Taro.navigateTo({
      url: `/monsterrewards/pages/item/index?id=${encodeURIComponent(id)}`,
    }).catch(() => {
      void Taro.showToast({ title: "暂时无法打开，请重试", icon: "none" });
    });
  };
  return (
    <Button
      className={`${common.card} ${styles.rewardEntry}`}
      aria-label={title}
      onClick={open}
    >
      <Text>{title}</Text>
    </Button>
  );
}

function MonsterDetail({
  profile,
  monster,
  pinned,
  onPin,
}: {
  profile: MonsterCatalogueView;
  monster: Monster;
  pinned: boolean;
  onPin: () => void;
}) {
  const english = displayEnglish(monster.en, monster.id);
  const hasCommonRewards = hasMonsterCommonRewards(profile, monster.id);
  const locations = new Map(
    monsterLocationChoices(profile).map(({ id, label }) => [id, label]),
  );
  return (
    <>
      <View
        className={common.detailHero}
        data-monster-detail-id={monster.id}
        role="region"
        aria-label="怪物核心信息"
      >
        <ItemIcon path={monster.icon} large fit="aspectFit" />
        <View className={common.heroInfo}>
          <View className={styles.heroName}>
            <Text className={`${common.title} ${common.heroTitle}`}>
              {monster.name}
            </Text>
            <SourceBadge packId={monster.contentPack} />
          </View>
          {english && <Text className={common.english}>{english}</Text>}
          {monster.isGlider && (
            <View className={common.tags}>
              <Text className={common.tag}>飞行单位</Text>
            </View>
          )}
        </View>
        <PinButton name={monster.name} pinned={pinned} onClick={onPin} />
      </View>
      {monster.description && (
        <Text className={styles.body}>{monster.description}</Text>
      )}
      <MonsterStats monster={monster} />
      <MonsterLocations spawns={monster.spawns} />
      <SectionTitle title="掉落物" />
      {hasCommonRewards && <CommonRewardsEntry id={monster.id} />}
      {monster.drops.length > 0 ? (
        <MonsterDropGroups
          groups={monster.drops}
          locations={locations}
          label="怪物掉落物"
        />
      ) : (
        !hasCommonRewards && <Missing>当前资料未收录可确认的掉落规则。</Missing>
      )}
      <MonsterVariants variants={monster.variants} />
      {monster.behaviors.length > 0 && (
        <>
          <SectionTitle title="行动与战斗机制" />
          <View className={`${common.card} ${styles.panel}`}>
            {monster.behaviors.map((behavior) => (
              <Text
                key={behavior.id}
                className={`${styles.body} ${styles.behavior}`}
                data-monster-behavior-id={behavior.id}
              >
                {behavior.text}
              </Text>
            ))}
          </View>
        </>
      )}
      <SlayerGoals goals={monster.slayerGoals} />
      <DataNotes code={monster.id} />
    </>
  );
}

export default function MonsterItemPage() {
  const { params } = useRouter();
  const {
    profile,
    loading,
    error,
    retry,
    preferences,
    storageError,
    togglePin,
  } = useMonsterCatalogue();
  const id = decodeEntityParam(params.id);
  const monster = profile ? getMonster(profile, id) : undefined;
  return (
    <Page detail>
      {storageError && <Notice>{storageError}</Notice>}
      {!profile ? (
        <MonsterLoading error={error} loading={loading} retry={retry} />
      ) : !monster ? (
        <EmptyState
          title="当前资料中没有这只怪物"
          description="请返回怪物图鉴查询，或调整所选 Mod。"
        />
      ) : (
        <MonsterDetail
          key={monster.id}
          profile={profile}
          monster={monster}
          pinned={preferences.pinnedIds.includes(monster.id)}
          onPin={() => togglePin(monster.id)}
        />
      )}
    </Page>
  );
}
