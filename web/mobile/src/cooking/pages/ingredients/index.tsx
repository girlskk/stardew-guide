import { Text, View } from "@tarojs/components";
import { useRouter } from "@tarojs/taro";
import { useCallback, useMemo, useState } from "react";
import {
  getCookingIngredient,
  queryCookingIngredients,
  recipesUsingIngredient,
  type CookingIngredient,
  type CookingProfile,
} from "../../../../../core/domains/meals/catalogue";
import {
  CatalogueLoading,
  CookingCard,
  CookingSearch,
} from "../../../features/cooking/common";
import {
  CookingAcquisition,
  LinkedGuideItem,
} from "../../../features/cooking/detail";
import { useListSession } from "../../../platform/list-session";
import { useMobile } from "../../../platform/state";
import { CatalogueCard } from "../../../ui/catalogue-card";
import { CatalogueResultToolbar } from "../../../features/catalogue/list-controls";
import {
  decodeEntityParam,
  EmptyState,
  Heading,
  ItemIcon,
  Notice,
  openCookingIngredient,
  Page,
  SectionTitle,
} from "../../../ui/components";
import { DataNotes } from "../../../ui/data-notes";
import { displayEnglish } from "../../../ui/display-name";
import { ListContinuation } from "../../../ui/list-continuation";
import { useCookingCatalogue } from "../../data";
import { SourceBadge } from "../../../ui/source-badge";
import styles from "../../../ui/cooking.module.scss";
import common from "../../../ui/mobile.module.scss";

const pageSize = 30;

function IngredientsList({ profile }: { profile: CookingProfile }) {
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(pageSize);
  const showMore = useCallback(() => setLimit((count) => count + pageSize), []);
  const results = useMemo(
    () => queryCookingIngredients(profile, search),
    [profile, search],
  );
  return (
    <>
      <Heading title="原料反查" />
      <CookingSearch
        subject="原料"
        placeholder="搜索原料名称或物品 ID"
        value={search}
        onChange={(value) => {
          setSearch(value);
          setLimit(pageSize);
        }}
      />
      <CatalogueResultToolbar count={results.length} />
      {results.length ? (
        <View role="list" aria-label="原料查询结果">
          {results.slice(0, limit).map((entry) => (
            <CatalogueCard
              key={entry.id}
              data-cooking-ingredient-id={entry.id}
              name={entry.name}
              english={entry.en}
              nativeId={entry.id}
              icon={entry.icon}
              iconFit="aspectFit"
              packId={entry.contentPack}
              detailLabel={`查看${entry.name}的料理用途`}
              onOpen={() => openCookingIngredient(entry.id)}
              footer={
                <Text className={styles.footer}>
                  {entry.description || "查看适用配方及获取方式"}
                </Text>
              }
            />
          ))}
        </View>
      ) : (
        <EmptyState
          title="没有找到原料"
          description="试试更短的关键词，或检查所选 Mod。"
        />
      )}
      <ListContinuation
        remaining={results.length - limit}
        onContinue={showMore}
      />
    </>
  );
}

function IngredientDetail({
  profile,
  ingredient,
}: {
  profile: CookingProfile;
  ingredient: CookingIngredient;
}) {
  const { preferences, togglePin } = useMobile();
  const [limit, setLimit] = useState(pageSize);
  const showMore = useCallback(() => setLimit((count) => count + pageSize), []);
  const uses = useMemo(
    () => recipesUsingIngredient(profile, ingredient.id),
    [profile, ingredient.id],
  );
  const results = new Map<
    string,
    {
      item: (typeof uses)[number]["item"];
      notes: Set<string>;
    }
  >();
  for (const use of uses) {
    const result = results.get(use.item.id) ?? {
      item: use.item,
      notes: new Set(),
    };
    for (const slot of use.slots) {
      result.notes.add(
        slot.requiredItemId
          ? `每批 ${slot.count === null ? "数量未明确" : `× ${slot.count}`}`
          : `${slot.label}的备选原料${slot.count === null ? "" : ` × ${slot.count}`}`,
      );
    }
    if (use.seasoning) {
      result.notes.add("金星料理 · 每批 × 1");
    }
    results.set(use.item.id, result);
  }
  const english = displayEnglish(ingredient.en, ingredient.id);
  const pinnedIds = new Set(preferences.pinnedIds);
  const pinned = [...results.values()].filter(({ item }) =>
    pinnedIds.has(item.id),
  );
  const others = [...results.values()].filter(
    ({ item }) => !pinnedIds.has(item.id),
  );
  const renderDish = ({ item, notes }: (typeof pinned)[number]) => (
    <CookingCard
      key={item.id}
      item={item}
      attributes={profile.attributes}
      professions={preferences.professions}
      pinned={pinnedIds.has(item.id)}
      onPin={togglePin}
      footer={[...notes].join(" · ")}
    />
  );
  return (
    <>
      <View
        className={common.detailHero}
        role="region"
        aria-label="原料信息"
        data-cooking-ingredient-detail-id={ingredient.id}
      >
        <ItemIcon
          path={ingredient.icon}
          large
          fit="aspectFit"
          imageSize="compact"
        />
        <View className={common.heroInfo}>
          <Text className={`${common.title} ${common.heroTitle}`}>
            {ingredient.name}
          </Text>
          {english && <Text className={common.english}>{english}</Text>}
          <View className={common.tags}>
            <SourceBadge packId={ingredient.contentPack} />
          </View>
        </View>
      </View>
      {ingredient.link &&
        (ingredient.link.kind !== "cooking" ||
          ingredient.link.id !== ingredient.id) && (
          <LinkedGuideItem
            link={ingredient.link}
            label={`查看${ingredient.name}图鉴详情`}
          />
        )}
      <CookingAcquisition
        channels={ingredient.sources}
        label="原料获取渠道"
        subject="这种原料"
      />
      <DataNotes code={ingredient.id} />
      <SectionTitle title="相关料理" />
      <CatalogueResultToolbar count={results.size} />
      {results.size ? (
        <>
          {pinned.length > 0 && (
            <>
              <SectionTitle title="★ 置顶" note={`${pinned.length} 种`} />
              <View role="list" aria-label="置顶的相关料理">
                {pinned.map(renderDish)}
              </View>
            </>
          )}
          <View role="list" aria-label="使用该原料的料理">
            {others.slice(0, limit).map(renderDish)}
          </View>
          <ListContinuation
            remaining={others.length - limit}
            onContinue={showMore}
          />
        </>
      ) : (
        <EmptyState
          title="暂无相关料理"
          description="当前所选 Mod 的配方中没有匹配项。"
        />
      )}
    </>
  );
}

export default function CookingIngredientsPage() {
  const { params } = useRouter();
  const { profile, error, loading, retry, storageError } =
    useCookingCatalogue();
  const id = decodeEntityParam(params.ingredientId);
  const ingredient =
    profile && id ? getCookingIngredient(profile, id) : undefined;
  useListSession(() => {});
  return (
    <Page detail>
      {storageError && <Notice>{storageError}</Notice>}
      {!profile ? (
        <CatalogueLoading error={error} loading={loading} retry={retry} />
      ) : ingredient ? (
        <IngredientDetail
          key={ingredient.id}
          profile={profile}
          ingredient={ingredient}
        />
      ) : id ? (
        <EmptyState
          title="当前资料中没有这项原料"
          description="请返回原料反查重新查询，或调整所选 Mod。"
        />
      ) : (
        <IngredientsList profile={profile} />
      )}
    </Page>
  );
}
