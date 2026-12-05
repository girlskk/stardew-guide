import { Text, View } from "@tarojs/components";
import { useDidShow, useRouter } from "@tarojs/taro";
import {
  forageConditions,
  forageEntityId,
  getForage,
  selectForagePrices,
} from "../../../../../core/domains/forage/catalogue";
import { loadForageData } from "../../data";
import { useMobile } from "../../../platform/state";
import {
  decodeEntityParam,
  EmptyState,
  Fact,
  ItemIcon,
  Notice,
  Page,
  PinButton,
  SectionTitle,
} from "../../../ui/components";
import { QualityTable } from "../../../ui/quality-table";
import { ForageSeasonTags, ForageUses } from "../../../features/forage/detail";
import {
  itemSeasons,
  locationSummary,
  money,
} from "../../../features/forage/labels";
import { buffAttributeLabel, buffDurationLabel } from "../../../ui/buff-labels";
import styles from "../../../ui/mobile.module.scss";
import forageStyles from "../../../ui/forage.module.scss";
import { DataNotes } from "../../../ui/data-notes";
import { displayEnglish } from "../../../ui/display-name";

export default function ForageItemPage() {
  const router = useRouter();
  const {
    forageProfile,
    forageError,
    forageLoading,
    ensureForage,
    retryForage,
    preferences,
    togglePin,
    storageError,
  } = useMobile();
  useDidShow(() => ensureForage(loadForageData));
  const id = decodeEntityParam(router.params.id);
  const item = forageProfile ? getForage(forageProfile, id) : undefined;
  if (!forageProfile && !forageError) {
    return (
      <Page detail>
        <EmptyState
          title="正在准备采集品资料"
          description={
            forageLoading
              ? "正在读取这项采集品的资料…"
              : "正在准备读取采集品资料…"
          }
        />
      </Page>
    );
  }
  if (forageError) {
    return (
      <Page detail>
        <EmptyState
          title="采集品资料加载失败"
          description={forageError}
          retry={retryForage}
        />
      </Page>
    );
  }
  if (!item || !forageProfile) {
    return (
      <Page detail>
        <EmptyState
          title="当前资料中没有这项采集品"
          description="请返回图鉴重新查询，或在“我的”中调整 Mod。"
        />
      </Page>
    );
  }
  const conditions = forageConditions(preferences.professions);
  const english = displayEnglish(item.en, item.id);
  const prices = selectForagePrices(
    item,
    preferences.professions,
    preferences.bearKnowledge,
  );
  const pinned = preferences.pinnedIds.includes(forageEntityId(item));
  const packLabel =
    forageProfile.contentPacks.find((pack) => pack.id === item.contentPack)
      ?.label ?? item.contentPack;
  const locations = new Map<
    string,
    { location: string; sources: (typeof item.sources)[number][] }
  >();
  for (const source of item.sources) {
    const current = locations.get(source.locationId) ?? {
      location: source.location,
      sources: [],
    };
    current.sources.push(source);
    locations.set(source.locationId, current);
  }
  return (
    <Page detail>
      <View
        className={styles.detailHero}
        role="region"
        aria-label="采集品核心信息"
      >
        <ItemIcon path={item.icon} large />
        <View className={styles.heroInfo}>
          <Text className={`${styles.title} ${styles.heroTitle}`}>
            {item.name}
          </Text>
          {english && <Text className={styles.english}>{english}</Text>}
          <View className={styles.tags}>
            <Text className={`${styles.tag} ${styles.sourceTag}`}>
              {packLabel}
            </Text>
          </View>
        </View>
        <PinButton
          pinned={pinned}
          name={item.name}
          onClick={() => togglePin(forageEntityId(item))}
        />
      </View>
      {storageError && <Notice>{storageError}</Notice>}
      <View
        className={`${styles.card} ${forageStyles.summary}`}
        role="region"
        aria-label="采集品季节与售价"
      >
        <View className={forageStyles.summaryItem}>
          <ForageSeasonTags
            values={itemSeasons(item)}
            special={item.sources.some((source) => source.special)}
          />
          <Text className={forageStyles.summaryLabel}>出现季节</Text>
        </View>
        <View className={forageStyles.summaryItem}>
          <Text
            className={forageStyles.summaryValue}
            aria-label={`普通品质售价 ${prices[0]} g`}
          >
            {money(prices[0])} g
          </Text>
          <Text className={forageStyles.summaryLabel}>普通品质售价</Text>
        </View>
      </View>
      <View
        className={`${styles.card} ${styles.facts} ${styles.smallSpacing}`}
        role="region"
        aria-label={item.buffs.length ? "采集品地点与增益" : "采集品地点"}
      >
        <Fact label="出现地点">{locationSummary(item)}</Fact>
        {item.buffs.length > 0 && (
          <>
            <Fact label="增益效果">
              {item.buffs.map((buff, index) => (
                <View key={buff.id}>
                  {item.buffs.length > 1 && (
                    <Text className={forageStyles.valueLine}>
                      效果组 {index + 1}
                    </Text>
                  )}
                  {Object.entries(buff.attributes).map(([attribute, value]) => (
                    <Text className={forageStyles.valueLine} key={attribute}>
                      {buffAttributeLabel(attribute, value)}
                    </Text>
                  ))}
                </View>
              ))}
            </Fact>
            <Fact label="增益时长（普通品质）">
              {item.buffs.map((buff, index) => (
                <Text className={forageStyles.valueLine} key={buff.id}>
                  {item.buffs.length > 1 ? `效果组 ${index + 1} · ` : ""}
                  {buffDurationLabel(buff.duration)}
                </Text>
              ))}
            </Fact>
          </>
        )}
      </View>
      <QualityTable
        icon={item.icon}
        prices={prices}
        restoration={item.restoration}
        professionIndicators={[
          { id: "tiller", label: "农耕人", active: conditions.tiller },
          {
            id: "bear-knowledge",
            label: "熊的知识",
            active: preferences.bearKnowledge,
          },
        ]}
      />
      <SectionTitle
        title="出现地点与条件"
        note={`${item.sources.length} 条已收录来源`}
      />
      <View className={styles.card} role="list" aria-label="采集品出现来源">
        {[...locations].map(([locationId, { location, sources }]) => (
          <View
            className={forageStyles.block}
            key={locationId}
            data-forage-location-id={locationId}
          >
            <Text className={forageStyles.locationName}>{location}</Text>
            {sources.map((source, index) => (
              <View
                className={sources.length > 1 ? forageStyles.sourceRule : ""}
                role="listitem"
                data-forage-source-id={source.id}
                key={source.id}
              >
                {sources.length > 1 && (
                  <Text className={forageStyles.detailNote}>
                    生成规则 {index + 1}
                  </Text>
                )}
                <View className={forageStyles.locationSeason}>
                  <ForageSeasonTags
                    values={source.seasons}
                    special={source.special}
                  />
                </View>
                {source.conditions.map((condition, index) => (
                  <Text
                    className={`${styles.body} ${
                      sources.some(
                        (other) =>
                          other.id !== source.id &&
                          !other.conditions.includes(condition),
                      )
                        ? forageStyles.ruleDifference
                        : ""
                    }`}
                    key={`${source.id}:condition:${index}`}
                  >
                    {condition}
                  </Text>
                ))}
                {source.quality !== "forage" && (
                  <Text className={forageStyles.detailNote}>
                    {source.quality === "fixed"
                      ? "此来源采用固定品质规则"
                      : "此来源的品质规则尚未明确"}
                  </Text>
                )}
              </View>
            ))}
          </View>
        ))}
        {!item.sources.length && (
          <View className={forageStyles.block}>
            <Text className={styles.body}>出现来源尚未收录。</Text>
          </View>
        )}
      </View>
      <ForageUses item={item} />
      {(item.description || item.notes.length > 0) && (
        <>
          <SectionTitle title="备注" />
          <View className={`${styles.card} ${styles.padded}`}>
            {item.description && (
              <Text className={styles.body}>{item.description}</Text>
            )}
            {item.notes.map((note, index) => (
              <Text className={styles.body} key={`${item.id}:note:${index}`}>
                {note}
              </Text>
            ))}
          </View>
        </>
      )}
      <DataNotes
        code={forageEntityId(item)}
        notes={forageProfile.coverage.notes}
      />
    </Page>
  );
}
