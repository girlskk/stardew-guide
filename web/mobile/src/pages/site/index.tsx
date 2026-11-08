import { Text, View } from "@tarojs/components";
import { useRouter } from "@tarojs/taro";
import { getSite, queryFish } from "../../../../core/domains/fish/catalogue";
import { useMobile } from "../../platform/state";
import { fishConditions } from "../../features/fish/conditions";
import { FishListCard } from "../../features/fish/list-card";
import {
  decodeEntityParam,
  EmptyState,
  Fact,
  Heading,
  Notice,
  Page,
  SectionTitle,
} from "../../ui/components";
import styles from "../../ui/mobile.module.scss";

export default function SitePage() {
  const router = useRouter();
  const { profile, error, loading, retry, preferences } = useMobile();
  const id = decodeEntityParam(router.params.id);
  const site = profile ? getSite(profile, id) : undefined;
  if (loading && !profile)
    return (
      <Page detail>
        <EmptyState title="正在准备钓点" description="读取关联水域与鱼类…" />
      </Page>
    );
  if (error)
    return (
      <Page detail>
        <EmptyState title="资料加载失败" description={error} retry={retry} />
      </Page>
    );
  if (!site || !profile)
    return (
      <Page detail>
        <EmptyState
          title="当前资料中没有这个钓点"
          description="请返回图鉴，从当前鱼类的详情重新进入。"
        />
      </Page>
    );
  const query = {
    search: "",
    season: "all",
    contentPack: "all",
    siteId: site.id,
    sort: "name",
  } as const;
  const fishes = queryFish(
    profile,
    query,
    fishConditions(preferences),
    [],
  ).others;
  return (
    <Page detail>
      <Heading title={site.name} subtitle="水域资料与关联鱼类" />
      <SectionTitle title="进入与查询条件" />
      <View className={`${styles.card} ${styles.facts}`}>
        <Fact label="地点">{site.name}</Fact>
        <Fact label="内容来源">
          {profile.contentPacks.find((pack) => pack.id === site.contentPack)
            ?.label ?? site.contentPack}
        </Fact>
      </View>
      <View
        className={`${styles.card} ${styles.padded} ${styles.smallSpacing}`}
      >
        <Text className={styles.body}>
          {site.access.routeText || "当前资料未明确记录到达路径。"}
        </Text>
        <Text className={styles.body}>
          {site.access.requirementsText || "当前资料未明确记录进入条件。"}
        </Text>
      </View>
      {site.access.coverage !== "known" && (
        <Notice>
          此钓点的进入条件资料尚不完整；未记录的条件不能视为无条件进入。
        </Notice>
      )}
      <SectionTitle title="关联鱼类" note={`${fishes.length} 种`} />
      <Text className={styles.muted}>
        这里列出该钓点的资料关联；各鱼类仍需满足各自的季节、时间、天气及额外条件。
      </Text>
      <View className={styles.smallSpacing} role="list" aria-label="关联鱼类">
        {fishes.map((item) => (
          <FishListCard key={item.fish.id} item={item} />
        ))}
      </View>
      <Text className={styles.code}>
        地点 ID · {site.locationId}
        {site.locationAreaId ? ` / ${site.locationAreaId}` : ""}
      </Text>
    </Page>
  );
}
