import { Button, Text, View } from "@tarojs/components";
import { useRouter } from "@tarojs/taro";
import { useState } from "react";
import {
  defaultCookingVariant,
  getCookingItem,
  recipesUsingIngredient,
  type CookingItem,
  type CookingProfile,
} from "../../../../../core/domains/meals/catalogue";
import { CatalogueLoading } from "../../../features/cooking/common";
import {
  appliesToVariant,
  CookingAcquisition,
  CookingEffects,
  CookingMetrics,
  CookingRecipes,
} from "../../../features/cooking/detail";
import { CookingVariantPicker } from "../../../features/cooking/variant-picker";
import { useMobile } from "../../../platform/state";
import {
  decodeEntityParam,
  EmptyState,
  ItemIcon,
  Notice,
  openCookingIngredient,
  Page,
  PinButton,
  SectionTitle,
} from "../../../ui/components";
import { DataNotes } from "../../../ui/data-notes";
import { useCookingCatalogue } from "../../data";
import { displayEnglish } from "../../../ui/display-name";
import { SourceBadge } from "../../../ui/source-badge";
import styles from "../../../ui/cooking.module.scss";
import common from "../../../ui/mobile.module.scss";

function CookingDetail({
  profile,
  item,
  initialVariant,
}: {
  profile: CookingProfile;
  item: CookingItem;
  initialVariant: string;
}) {
  const { preferences, storageError, togglePin } = useMobile();
  const [variantId, setVariantId] = useState(initialVariant);
  const variant =
    item.variants.find((row) => row.id === variantId) ??
    defaultCookingVariant(item);
  const english = displayEnglish(item.en, item.id);
  const kindLabel = profile.kinds.find(
    (kind) => kind.id === item.kindId,
  )?.label;
  if (!variant) {
    return null;
  }
  const recipeRows = item.recipes.filter((row) =>
    appliesToVariant(row, variant.id),
  );
  const acquisition = item.acquisition.filter((row) =>
    appliesToVariant(row, variant.id),
  );
  const description = variant.description || item.description;
  const hasIngredientUses = recipesUsingIngredient(profile, item.id).length > 0;
  return (
    <>
      <View
        className={common.detailHero}
        role="region"
        aria-label="料理核心信息"
        data-cooking-detail-id={item.id}
      >
        <ItemIcon path={item.icon} large fit="aspectFit" imageSize="compact" />
        <View className={common.heroInfo}>
          <Text className={`${common.title} ${common.heroTitle}`}>
            {variant.name || item.name}
          </Text>
          {english && <Text className={common.english}>{english}</Text>}
          <View className={common.tags}>
            {kindLabel && <Text className={common.tag}>{kindLabel}</Text>}
            <SourceBadge packId={item.contentPack} />
          </View>
        </View>
        <PinButton
          name={item.name}
          pinned={preferences.pinnedIds.includes(item.id)}
          onClick={() => togglePin(item.id)}
        />
      </View>
      {storageError && <Notice>{storageError}</Notice>}
      {item.variants.length > 1 && (
        <CookingVariantPicker
          item={item}
          variant={variant}
          onChange={setVariantId}
        />
      )}
      <View data-cooking-variant-id={variant.id}>
        <CookingMetrics
          variant={variant}
          professions={preferences.professions}
        />
        <CookingEffects variant={variant} attributes={profile.attributes} />
      </View>
      <CookingRecipes
        key={variant.id}
        recipes={recipeRows}
        variant={variant}
        profile={profile}
      />
      {(acquisition.length > 0 || recipeRows.length === 0) && (
        <CookingAcquisition
          key={variant.id}
          channels={acquisition}
          label="料理获取渠道"
          subject="这种料理"
        />
      )}
      {hasIngredientUses && (
        <View className={styles.links}>
          <Button
            className={`${common.linkButton} ${styles.action}`}
            onClick={() => openCookingIngredient(item.id)}
          >
            查看用到“{item.name}”的配方 →
          </Button>
        </View>
      )}
      {description && (
        <>
          <SectionTitle title="说明" />
          <View className={`${common.card} ${common.padded}`}>
            <Text className={styles.body}>{description}</Text>
          </View>
        </>
      )}
      <DataNotes code={item.id} />
    </>
  );
}

export default function CookingItemPage() {
  const { params } = useRouter();
  const { profile, error, loading, retry } = useCookingCatalogue();
  const id = decodeEntityParam(params.id);
  const item = profile ? getCookingItem(profile, id) : undefined;
  return (
    <Page detail>
      {!profile ? (
        <CatalogueLoading error={error} loading={loading} retry={retry} />
      ) : item ? (
        <CookingDetail
          key={item.id}
          profile={profile}
          item={item}
          initialVariant={decodeEntityParam(params.variantId)}
        />
      ) : (
        <EmptyState
          title="当前资料中没有这项料理"
          description="请返回料理图鉴重新查询，或调整所选 Mod。"
        />
      )}
    </Page>
  );
}
