import { Button, Text, View } from "@tarojs/components";
import { useCallback, useMemo, useState } from "react";
import {
  defaultsCookingQuery,
  cookingAttributes,
  queryCooking,
  type CookingQuery,
} from "../../../../../core/domains/meals/catalogue";
import {
  CatalogueLoading,
  CookingCard,
  CookingSearch,
  openCookingTool,
  useCookingCatalogue,
} from "../../../features/cooking/common";
import { useListSession } from "../../../platform/list-session";
import {
  Choice,
  EmptyState,
  Heading,
  modSelectionLabel,
  Notice,
  Page,
  SectionTitle,
} from "../../../ui/components";
import { SortCycle } from "../../../ui/list-toolbar";
import toolbarStyles from "../../../ui/list-toolbar.module.scss";
import {
  CatalogueFilterPanel,
  CatalogueResultToolbar,
} from "../../../features/catalogue/list-controls";
import { PlanningConditionRow } from "../../../features/planning/condition-panel";
import {
  catalogueSourcePacks,
  CatalogueSourceGroup,
} from "../../../features/catalogue/source-panel";
import { PlanningFilterGroup } from "../../../features/planning/filter-group";
import { ListContinuation } from "../../../ui/list-continuation";
import styles from "../../../ui/cooking.module.scss";
import common from "../../../ui/mobile.module.scss";

const kinds = [
  { value: "all", label: "全部分类" },
  { value: "food", label: "食物" },
  { value: "drink", label: "饮品" },
  { value: "medicine", label: "药剂" },
] as const;
const sorts = [
  { value: "price-desc", label: "售价降序" },
  { value: "energy-desc", label: "能量降序" },
  { value: "health-desc", label: "生命降序" },
] as const;
const modes = [
  { value: "all", label: "不限效果" },
  { value: "with", label: "有持续效果" },
  { value: "without", label: "无持续效果" },
] as const;
const pageSize = 36;

export default function CookingListPage() {
  const {
    profile,
    error,
    loading,
    retry,
    preferences,
    storageError,
    togglePin,
  } = useCookingCatalogue();
  const [query, setQuery] = useState<CookingQuery>(defaultsCookingQuery);
  const [limit, setLimit] = useState(pageSize);
  const showMore = useCallback(() => setLimit((count) => count + pageSize), []);
  useListSession(() => {
    setQuery(defaultsCookingQuery);
    setLimit(pageSize);
  });
  function updateQuery(patch: Partial<CookingQuery>) {
    setQuery((previous) => ({ ...previous, ...patch }));
    setLimit(pageSize);
  }
  const { pinnedIds, professions, selectedMods } = preferences;
  const results = useMemo(
    () =>
      profile ? queryCooking(profile, query, pinnedIds, professions) : null,
    [profile, query, pinnedIds, professions],
  );
  return (
    <Page detail>
      <Heading title="料理图鉴" />
      <CookingSearch
        subject="料理"
        placeholder="搜索名称、原料或物品 ID"
        value={query.search}
        onChange={(search) => updateQuery({ search })}
      />
      <PlanningConditionRow>
        <Choice
          compact
          label="料理分类"
          options={kinds}
          value={query.kind}
          onChange={(kind) => updateQuery({ kind })}
        />
        {profile && (
          <CatalogueFilterPanel
            id="catalogue-condition-cooking"
            value={{
              contentPack: query.contentPack,
              buffMode: query.buffMode,
              attributeId: query.attributeId,
            }}
            defaults={{
              contentPack: defaultsCookingQuery.contentPack,
              buffMode: defaultsCookingQuery.buffMode,
              attributeId: defaultsCookingQuery.attributeId,
            }}
            onApply={updateQuery}
          >
            {(draft, update) => (
              <>
                <CatalogueSourceGroup
                  label="料理内容来源"
                  value={draft.contentPack}
                  packs={catalogueSourcePacks(
                    profile.contentPacks,
                    profile.items,
                  )}
                  onChange={(contentPack) => update({ contentPack })}
                />
                <PlanningFilterGroup
                  single
                  label="料理效果类型"
                  selected={draft.buffMode}
                  options={modes}
                  onChange={(buffMode) => update({ buffMode })}
                />
                <PlanningFilterGroup
                  single
                  label="料理效果属性"
                  selected={draft.attributeId}
                  options={[
                    { value: "all", label: "全部效果属性" },
                    ...cookingAttributes(profile).map((attribute) => ({
                      value: attribute.id,
                      label: attribute.label,
                    })),
                  ]}
                  onChange={(attributeId) => update({ attributeId })}
                />
              </>
            )}
          </CatalogueFilterPanel>
        )}
      </PlanningConditionRow>
      <View className={toolbarStyles.summary}>
        <Text>{modSelectionLabel(selectedMods)}</Text>
      </View>
      <View className={styles.links} aria-label="料理工具" role="group">
        <Button
          className={`${common.linkButton} ${styles.action}`}
          onClick={() => openCookingTool("ingredients")}
        >
          原料反查 →
        </Button>
        <Button
          className={`${common.linkButton} ${styles.action}`}
          onClick={() => openCookingTool("pairing")}
        >
          料理搭配 →
        </Button>
        <Button
          className={`${common.linkButton} ${styles.action}`}
          onClick={() => openCookingTool("recovery")}
        >
          恢复性价比 →
        </Button>
      </View>
      {storageError && <Notice>{storageError}</Notice>}
      {!profile || !results ? (
        <CatalogueLoading error={error} loading={loading} retry={retry} />
      ) : (
        <>
          <CatalogueResultToolbar
            count={results.total}
            sortControl={
              <SortCycle
                label="料理结果排序"
                value={query.sort}
                options={sorts}
                onChange={(sort) => updateQuery({ sort })}
              />
            }
          />
          {results.pinned.length > 0 && (
            <>
              <SectionTitle
                title="★ 置顶"
                note={results.pinned.length + " 种"}
              />
              <View role="list" aria-label="置顶料理">
                {results.pinned.map((item) => (
                  <CookingCard
                    key={item.id}
                    item={item}
                    attributes={profile.attributes}
                    professions={professions}
                    sort={query.sort}
                    kindLabel={
                      kinds.find((kind) => kind.value === item.kindId)?.label
                    }
                    pinned
                    onPin={togglePin}
                  />
                ))}
              </View>
            </>
          )}
          {results.total === 0 ? (
            <View className={common.card}>
              <EmptyState
                title="没有符合条件的料理"
                description="试试缩短关键词，或调整筛选条件。"
              />
              <Button
                className={common.linkButton}
                style={{ padding: "12px 20px 22px" }}
                aria-label="清空料理搜索与筛选"
                onClick={() =>
                  updateQuery({ ...defaultsCookingQuery, sort: query.sort })
                }
              >
                清空搜索与筛选 →
              </Button>
            </View>
          ) : (
            <View role="list" aria-label="料理查询结果">
              {results.others.slice(0, limit).map((item) => (
                <CookingCard
                  key={item.id}
                  item={item}
                  attributes={profile.attributes}
                  professions={professions}
                  sort={query.sort}
                  kindLabel={
                    kinds.find((kind) => kind.value === item.kindId)?.label
                  }
                  pinned={false}
                  onPin={togglePin}
                />
              ))}
            </View>
          )}
          <ListContinuation
            remaining={results.others.length - limit}
            onContinue={showMore}
          />
        </>
      )}
    </Page>
  );
}
