import { catalogueCountsFor } from "../../platform/catalogue-counts";
import { Button, Image, Input, Text, View } from "@tarojs/components";
import { useMemo, useRef, useState } from "react";
import Taro, { useDidShow, usePageScroll } from "@tarojs/taro";
import {
  catalogueGroups,
  type CatalogueCategory,
} from "../../features/catalogue/categories";
import { useMobile } from "../../platform/state";
import { assetUrl } from "../../platform/data";
import { ModSelectionEntry } from "../../features/settings/selection-entry";
import {
  EmptyState,
  Heading,
  Notice,
  Page,
  SectionTitle,
} from "../../ui/components";
import styles from "../../ui/mobile.module.scss";

const session = { search: "", scrollTop: 0 };

function CategoryCard({
  category,
  count,
}: {
  category: CatalogueCategory;
  count: number | undefined;
}) {
  const content = (
    <>
      <View className={styles.iconFrame}>
        <Image
          src={assetUrl(`ui/catalogue/${category.id}.png`) ?? ""}
          mode="aspectFit"
          className={styles.icon}
          aria-label={`${category.label}分类图标`}
        />
      </View>
      <Text className={styles.categoryName}>{category.label}</Text>
      <Text
        className={
          category.route ? styles.categoryStatus : styles.categoryPending
        }
      >
        {category.route
          ? `${count} ${category.id === "sites" ? "处" : "种"}`
          : "尚未开放"}
      </Text>
    </>
  );
  if (!category.route)
    return <View className={styles.categoryCard}>{content}</View>;
  const route = category.route;
  return (
    <Button
      className={`${styles.categoryCard} ${styles.categoryAction}`}
      aria-label={`打开${category.label}图鉴`}
      onClick={() => {
        void Taro.navigateTo({ url: route }).catch(() => {
          void Taro.showToast({ title: "暂时无法打开，请重试", icon: "none" });
        });
      }}
    >
      {content}
    </Button>
  );
}

export default function CataloguePage() {
  const { profile, error, loading, retry, preferences, storageError } =
    useMobile();
  const [search, setSearch] = useState(session.search);
  const scrollTop = useRef(session.scrollTop);
  usePageScroll((event) => {
    scrollTop.current = event.scrollTop;
    session.scrollTop = event.scrollTop;
  });
  useDidShow(() => {
    if (scrollTop.current > 0)
      void Taro.pageScrollTo({ scrollTop: scrollTop.current, duration: 0 });
  });
  const groups = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase("zh-CN");
    return catalogueGroups
      .map((group) => ({
        ...group,
        categories: group.categories.filter((category) =>
          `${category.label} ${category.description}`
            .toLocaleLowerCase("zh-CN")
            .includes(needle),
        ),
      }))
      .filter((group) => group.categories.length > 0);
  }, [search]);
  const counts = useMemo(
    () => catalogueCountsFor(preferences.selectedMods),
    [preferences.selectedMods],
  );
  return (
    <Page>
      <Heading title="图鉴" />
      <View className={styles.search}>
        <View className={styles.searchIcon} />
        <Input
          className={styles.searchInput}
          placeholder="搜索分类名称或说明"
          value={search}
          onInput={(event) => {
            session.search = event.detail.value;
            setSearch(event.detail.value);
          }}
          confirmType="search"
          aria-label="搜索图鉴分类"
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
      <ModSelectionEntry />
      {storageError && <Notice>{storageError}</Notice>}
      {loading && !profile && <Notice>正在读取当前分类资料…</Notice>}
      {error && (
        <EmptyState title="资料加载失败" description={error} retry={retry} />
      )}
      {groups.map((group) => (
        <View key={group.id}>
          <SectionTitle title={group.label} />
          <View
            className={styles.categoryGrid}
            role="list"
            aria-label={`${group.label}分类`}
          >
            {group.categories.map((category) => (
              <View
                key={category.id}
                data-category-id={category.id}
                data-category-count={
                  counts[category.id] === undefined
                    ? undefined
                    : String(counts[category.id])
                }
                className={styles.categoryItem}
                role="listitem"
              >
                <CategoryCard category={category} count={counts[category.id]} />
              </View>
            ))}
          </View>
        </View>
      ))}
      {!groups.length && (
        <View className={styles.section}>
          <EmptyState
            title="没有匹配的分类"
            description="试试种子、鱼类、钓点、作物或其他分类名称。"
          />
        </View>
      )}
    </Page>
  );
}
