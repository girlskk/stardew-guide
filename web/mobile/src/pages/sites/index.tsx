import { Button, Input, Text, View } from "@tarojs/components";
import { useEffect, useMemo, useRef, useState } from "react";
import Taro, { useDidShow, usePageScroll } from "@tarojs/taro";
import { useMobile } from "../../platform/state";
import {
  Choice,
  EmptyState,
  Heading,
  modSelectionLabel,
  Notice,
  openDetail,
  Page,
  SectionTitle,
} from "../../ui/components";
import { CatalogueCard } from "../../ui/catalogue-card";
import styles from "../../ui/mobile.module.scss";

const session = { search: "", contentPack: "all", scrollTop: 0 };

export default function SitesPage() {
  const { profile, error, loading, retry, preferences, storageError } =
    useMobile();
  const [search, setSearch] = useState(session.search);
  const [source, setSource] = useState(session.contentPack);
  const scrollTop = useRef(session.scrollTop);
  usePageScroll((event) => {
    scrollTop.current = event.scrollTop;
    session.scrollTop = event.scrollTop;
  });
  useDidShow(() => {
    if (scrollTop.current > 0)
      void Taro.pageScrollTo({ scrollTop: scrollTop.current, duration: 0 });
  });
  // A source may become unavailable after changing the content environment.
  const contentPack = profile?.sites.some((site) => site.contentPack === source)
    ? source
    : "all";
  useEffect(() => {
    if (
      profile &&
      source !== "all" &&
      !profile.sites.some((site) => site.contentPack === source)
    ) {
      session.contentPack = "all";
      setSource("all");
    }
  }, [profile, source]);
  const sites = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase("zh-CN");
    return (profile?.sites ?? [])
      .filter(
        (site) =>
          (contentPack === "all" || site.contentPack === contentPack) &&
          `${site.name} ${site.access.routeText} ${site.access.requirementsText}`
            .toLocaleLowerCase("zh-CN")
            .includes(needle),
      )
      .sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
  }, [profile, search, contentPack]);
  const sources = [
    { value: "all", label: "全部来源" },
    ...[...new Set(profile?.sites.map((site) => site.contentPack) ?? [])].map(
      (id) => ({
        value: id,
        label:
          profile?.contentPacks.find((pack) => pack.id === id)?.label ??
          (id === "V" ? "原版" : id),
      }),
    ),
  ];
  return (
    <Page detail>
      <Heading title="钓点图鉴" />
      <View className={styles.search}>
        <View className={styles.searchIcon} />
        <Input
          className={styles.searchInput}
          placeholder="搜索钓点名称或到达说明"
          value={search}
          onInput={(event) => {
            session.search = event.detail.value;
            setSearch(event.detail.value);
          }}
          confirmType="search"
          aria-label="搜索钓点"
        />
        {search && (
          <Button
            className={styles.clearButton}
            onClick={() => {
              session.search = "";
              setSearch("");
            }}
          >
            清除
          </Button>
        )}
      </View>
      <View className={styles.filters}>
        <Choice
          label="钓点内容来源"
          value={contentPack}
          options={sources}
          onChange={(value) => {
            session.contentPack = value;
            setSource(value);
          }}
        />
      </View>
      <Text className={styles.directoryHint}>
        {modSelectionLabel(preferences.selectedMods)} ·
        钓点资料查询；各鱼类的捕获条件见详情。
      </Text>
      {storageError && <Notice>{storageError}</Notice>}
      {loading && !profile && (
        <EmptyState title="正在准备钓点" description="读取水域与进入条件…" />
      )}
      {error && (
        <EmptyState title="资料加载失败" description={error} retry={retry} />
      )}
      {profile && !error && (
        <>
          <SectionTitle title="钓点列表" note={`找到 ${sites.length} 处`} />
          <View role="list" aria-label="钓点查询结果">
            {sites.map((site) => (
              <CatalogueCard
                key={site.id}
                data-site-id={site.id}
                name={site.name}
                packId={site.contentPack}
                detailLabel={`查看${site.name}钓点详情`}
                onOpen={() => openDetail("site", site.id)}
                tags={
                  <>
                    {site.contentPack === "V" && (
                      <Text className={styles.tag}>原版</Text>
                    )}
                    <Text className={styles.tag}>
                      {site.fishIds.length} 种关联鱼类
                    </Text>
                  </>
                }
                footer={
                  <>
                    <Text>
                      {site.access.routeText || "到达路径尚未明确记录。"}
                    </Text>
                    {site.access.coverage !== "known" && (
                      <Text className={styles.siteCoverage}>
                        进入条件资料尚不完整
                      </Text>
                    )}
                  </>
                }
              />
            ))}
          </View>
          {!sites.length && (
            <EmptyState
              title="没有符合条件的钓点"
              description="试试更短的关键词，或调整内容来源。"
            />
          )}
        </>
      )}
    </Page>
  );
}
