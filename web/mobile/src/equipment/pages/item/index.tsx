import { Text, View } from "@tarojs/components";
import { useDidShow, useRouter } from "@tarojs/taro";
import { getEquipment } from "../../../../../core/domains/equipment/catalogue";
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
  kindLabel,
  levelText,
  numberText,
  purchaseText,
  saleText,
} from "../../../features/equipment/presentation";
import { TrinketDetailView } from "../../../features/equipment/trinket-detail";
import styles from "../../../ui/mobile.module.scss";
import equipmentStyles from "../../../ui/equipment.module.scss";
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
  if (!equipmentProfile && !equipmentError)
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
  if (equipmentError)
    return (
      <Page detail>
        <EmptyState
          title="装备资料加载失败"
          description={equipmentError}
          retry={retryEquipment}
        />
      </Page>
    );
  if (!item || !equipmentProfile)
    return (
      <Page detail>
        <EmptyState
          title="当前资料中没有这件装备"
          description="请返回装备图鉴重新查询，或在“我的”中调整 Mod。"
        />
      </Page>
    );
  if (item.kind === "trinket" && item.trinket)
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
  const pack =
    equipmentProfile.contentPacks.find((pack) => pack.id === item.contentPack)
      ?.label ?? item.contentPack;
  const attributeRows = attributes(item);
  return (
    <Page detail>
      <View role="region" aria-label="装备详情" data-equipment-id={item.id}>
        <View className={styles.detailHero}>
          <ItemIcon path={item.icon} large />
          <View className={styles.heroInfo}>
            <Text className={styles.title + " " + styles.heroTitle}>
              {item.name}
            </Text>
            {item.en && <Text className={styles.english}>{item.en}</Text>}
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
        <View
          className={styles.card + " " + styles.facts}
          role="region"
          aria-label="装备基础属性"
        >
          <Fact label="装备等级">{levelText(item)}</Fact>
          <Fact label="基础攻击力">{damageText(item)}</Fact>
          <Fact label="原始暴击率">
            {item.stats.critChance === null
              ? item.id.startsWith("(W)") && item.kind !== "slingshot"
                ? "尚未明确"
                : "不适用"
              : numberText(item.stats.critChance * 100) + "%"}
          </Fact>
          {attributeRows.map((field) => (
            <Fact key={field.key} label={field.label}>
              {attributeValueText(field)}
            </Fact>
          ))}
        </View>
        <Text className={styles.scope}>
          展示未强化的装备基础值。匕首类型调整、职业、附魔等会影响实际表现。
        </Text>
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
        <SectionTitle
          title="获取来源"
          note={item.acquisition.entries.length + " 条已收录渠道"}
        />
        <View className={styles.card}>
          {item.acquisition.entries.map((entry) => (
            <View
              className={equipmentStyles.block}
              key={entry.id}
              data-equipment-acquisition-id={entry.id}
            >
              <Text className={equipmentStyles.location}>{entry.label}</Text>
              {entry.costText && (
                <Text className={styles.body}>{entry.costText}</Text>
              )}
              {entry.quantityText && (
                <Text className={styles.body}>{entry.quantityText}</Text>
              )}
              {entry.conditionText && (
                <Text className={styles.body}>{entry.conditionText}</Text>
              )}
            </View>
          ))}
          {!item.acquisition.entries.length && (
            <View className={equipmentStyles.block}>
              <Text className={styles.body}>暂未收录这件装备的获取渠道。</Text>
            </View>
          )}
        </View>
        <Text className={styles.scope}>
          未收录的渠道不代表不存在。基础出售参考按物品原生值计算，不代表商店收购。
        </Text>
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
        <SectionTitle title="物品编码" />
        <View className={styles.card + " " + styles.padded}>
          <Text className={styles.code}>{item.id}</Text>
        </View>
      </View>
    </Page>
  );
}
