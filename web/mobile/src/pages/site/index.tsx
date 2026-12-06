import { Text, View } from "@tarojs/components";
import { useRouter } from "@tarojs/taro";
import { useMemo } from "react";
import {
  defaultsFishQuery,
  getSite,
  queryFish,
} from "../../../../core/domains/fish/catalogue";
import { useFishCatalogue } from "../../platform/state";
import { fishConditions } from "../../features/fish/conditions";
import { FishListCard } from "../../features/fish/list-card";
import {
  decodeEntityParam,
  EmptyState,
  Heading,
  Page,
  SectionTitle,
} from "../../ui/components";
import styles from "../../ui/mobile.module.scss";
import { DataNotes } from "../../ui/data-notes";

export default function FishingSiteDetailPage() {
  const router = useRouter();
  const { profile, error, loading, retry, preferences } = useFishCatalogue();
  const id = decodeEntityParam(router.params.id);
  const site = profile ? getSite(profile, id) : undefined;
  const { profession, rivera } = fishConditions(preferences);
  const fishes = useMemo(
    () =>
      profile && site
        ? queryFish(
            profile,
            {
              ...defaultsFishQuery,
              siteId: site.id,
            },
            { profession, rivera },
            [],
            "name",
          ).others
        : [],
    [profile, site, profession, rivera],
  );
  if (loading && !profile) {
    return (
      <Page detail>
        <EmptyState title="正在准备钓点" description="读取关联水域与鱼类…" />
      </Page>
    );
  }
  if (error) {
    return (
      <Page detail>
        <EmptyState title="资料加载失败" description={error} retry={retry} />
      </Page>
    );
  }
  if (!site || !profile) {
    return (
      <Page detail>
        <EmptyState
          title="当前资料中没有这个钓点"
          description="请从钓点列表或关联鱼类详情重新进入。"
        />
      </Page>
    );
  }
  const source =
    profile.contentPacks.find((pack) => pack.id === site.contentPack)?.label ??
    site.contentPack;
  const accessNotes = [
    ...new Set(
      [site.access.routeText, site.access.requirementsText].filter(Boolean),
    ),
  ];
  return (
    <Page detail>
      <Heading title={site.name} subtitle={source} />
      <SectionTitle title="进入与查询条件" />
      <View className={`${styles.card} ${styles.padded}`}>
        {accessNotes.map((note) => (
          <Text key={note} className={styles.body}>
            {note}
          </Text>
        ))}
      </View>
      <SectionTitle title="关联鱼类" note={`${fishes.length} 种`} />
      <Text className={styles.muted}>
        这里列出该钓点的资料关联；各鱼类仍需满足各自的季节、时间、天气及额外条件。
      </Text>
      <View className={styles.smallSpacing} role="list" aria-label="关联鱼类">
        {fishes.map((item) => (
          <FishListCard
            key={item.fish.id}
            item={item}
            profession={profession}
            riveraEnabled={rivera}
          />
        ))}
      </View>
      <DataNotes
        code={`${site.locationId}${site.locationAreaId ? ` / ${site.locationAreaId}` : ""}`}
      />
    </Page>
  );
}
