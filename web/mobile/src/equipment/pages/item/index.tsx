import { Button, Text, View } from "@tarojs/components";
import Taro, { useDidShow, useRouter } from "@tarojs/taro";
import { getEquipment } from "../../../../../core/domains/equipment/catalogue";
import { weaponRating } from "../../../../../core/domains/equipment/rating";
import { loadEquipmentData } from "../../data";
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
import {
  attributes,
  attributeValueText,
  damageText,
  equipmentAcquisition,
  kindLabel,
  levelText,
  numberText,
  purchaseText,
  saleText,
} from "../../../features/equipment/presentation";
import { TrinketDetailView } from "../../../features/equipment/trinket-detail";
import styles from "../../../ui/mobile.module.scss";
import equipmentStyles from "../../../ui/equipment.module.scss";
import { DataNotes } from "../../../ui/data-notes";
import { displayEnglish } from "../../../ui/display-name";
import { AcquisitionSection } from "../../../ui/acquisition";
export default function EquipmentItemPage() {
  const router = useRouter();
  const {
    equipmentProfile,
    equipmentError,
    equipmentLoading,
    ensureEquipment,
    retryEquipment,
    preferences,
    togglePin,
    storageError,
  } = useMobile();
  useDidShow(() => ensureEquipment(loadEquipmentData));
  const id = decodeEntityParam(router.params.id);
  const item = equipmentProfile
    ? getEquipment(equipmentProfile, id)
    : undefined;
  if (!equipmentProfile && !equipmentError) {
    return (
      <Page detail>
        <EmptyState
          title="正在准备装备资料"
          description={
            equipmentLoading
              ? "正在读取这件装备的资料…"
              : "正在准备读取装备资料…"
          }
        />
      </Page>
    );
  }
  if (equipmentError) {
    return (
      <Page detail>
        <EmptyState
          title="装备资料加载失败"
          description={equipmentError}
          retry={retryEquipment}
        />
      </Page>
    );
  }
  if (!item || !equipmentProfile) {
    return (
      <Page detail>
        <EmptyState
          title="当前资料中没有这件装备"
          description="请返回装备图鉴重新查询，或在“我的”中调整 Mod。"
        />
      </Page>
    );
  }
  if (item.kind === "trinket" && item.trinket) {
    return (
      <Page detail>
        <TrinketDetailView
          key={item.id}
          item={item}
          details={item.trinket}
          profile={equipmentProfile}
          pinned={preferences.pinnedIds.includes(item.id)}
          togglePin={togglePin}
          storageError={storageError}
        />
      </Page>
    );
  }
  const pack =
    equipmentProfile.contentPacks.find((pack) => pack.id === item.contentPack)
      ?.label ?? item.contentPack;
  const attributeRows = attributes(item);
  const rating = weaponRating(item);
  const melee =
    item.kind === "sword" || item.kind === "dagger" || item.kind === "club";
  const showLevel = melee || item.level !== null;
  const showDamage =
    melee || item.kind === "slingshot" || item.stats.minDamage !== null;
  const showCrit = melee || item.stats.critChance !== null;
  const showAttributes =
    showLevel || showDamage || showCrit || attributeRows.length > 0;
  return (
    <Page detail>
      <View role="region" aria-label="装备详情" data-equipment-id={item.id}>
        <View className={styles.detailHero}>
          <ItemIcon path={item.icon} large />
          <View className={styles.heroInfo}>
            <Text className={styles.title + " " + styles.heroTitle}>
              {item.name}
            </Text>
            {displayEnglish(item.en, item.id) && (
              <Text className={styles.english}>
                {displayEnglish(item.en, item.id)}
              </Text>
            )}
            <View className={styles.tags}>
              <Text className={styles.tag}>{kindLabel(item.kind)}</Text>
              <Text className={styles.tag + " " + styles.sourceTag}>
                {pack}
              </Text>
            </View>
          </View>
          <PinButton
            name={item.name}
            pinned={preferences.pinnedIds.includes(item.id)}
            onClick={() => togglePin(item.id)}
          />
        </View>
        {storageError && <Notice>{storageError}</Notice>}
        {showAttributes && (
          <View
            className={styles.card + " " + styles.facts}
            role="region"
            aria-label="装备基础属性"
          >
            {rating && (
              <View className={styles.fact}>
                <View className={equipmentStyles.ratingLabel}>
                  <Text className={styles.factLabel}>参考评分</Text>
                  <Button
                    className={equipmentStyles.ratingInfo}
                    aria-label="查看评分说明"
                    onClick={() => {
                      void Taro.showModal({
                        title: "参考评分说明",
                        content: rating.methodology,
                        showCancel: false,
                        confirmText: "知道了",
                      }).catch(() => {
                        void Taro.showToast({
                          title: "暂时无法打开说明，请重试",
                          icon: "none",
                        });
                      });
                    }}
                  >
                    ⓘ
                  </Button>
                </View>
                <Text aria-label="武器参考评分">{rating.score}/100</Text>
              </View>
            )}
            {showLevel && <Fact label="装备等级">{levelText(item)}</Fact>}
            {showDamage && <Fact label="基础攻击力">{damageText(item)}</Fact>}
            {showCrit && (
              <Fact label="原始暴击率">
                {item.stats.critChance === null
                  ? "尚未明确"
                  : numberText(item.stats.critChance * 100) + "%"}
              </Fact>
            )}
            {attributeRows.map((field) => (
              <Fact key={field.key} label={field.label}>
                {attributeValueText(field)}
              </Fact>
            ))}
          </View>
        )}
        <View
          className={equipmentStyles.priceCard}
          role="region"
          aria-label="装备购买与出售"
        >
          <View className={equipmentStyles.priceColumn}>
            <Text
              className={equipmentStyles.priceValue}
              aria-label="装备购买价格"
            >
              {purchaseText(item)}
            </Text>
            <Text className={equipmentStyles.caption}>已收录购买参考</Text>
          </View>
          <View className={equipmentStyles.priceColumn}>
            <Text
              className={equipmentStyles.priceValue}
              aria-label="装备基础出售参考"
            >
              {saleText(item)}
            </Text>
            <Text className={equipmentStyles.caption}>基础出售参考</Text>
          </View>
        </View>
        {item.effects.length > 0 && (
          <>
            <SectionTitle title="装备效果" />
            <View className={styles.card}>
              {item.effects.map((effect) => (
                <View className={equipmentStyles.block} key={effect.id}>
                  <Text className={styles.body}>{effect.text}</Text>
                  {effect.conditionText && (
                    <Text className={styles.muted}>{effect.conditionText}</Text>
                  )}
                </View>
              ))}
            </View>
          </>
        )}
        <AcquisitionSection
          label="装备获取渠道"
          groups={equipmentAcquisition(item)}
        />
        <SectionTitle title="描述与详细信息" />
        <View className={styles.card + " " + styles.padded}>
          {item.description && (
            <Text className={styles.body}>{item.description}</Text>
          )}
          {item.notes.map((note, index) => (
            <Text className={styles.body} key={item.id + ":note:" + index}>
              {note}
            </Text>
          ))}
          {!item.description && !item.notes.length && (
            <Text className={styles.body}>当前资料尚未收录补充说明。</Text>
          )}
        </View>
        <DataNotes code={item.id} />
      </View>
    </Page>
  );
}
