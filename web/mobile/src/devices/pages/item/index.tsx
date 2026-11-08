import { Button, Text, View } from "@tarojs/components";
import { useRouter, useDidShow } from "@tarojs/taro";
import { getDevice } from "../../../../../core/domains/devices/catalogue";
import type {
  DeviceMaterial,
  DeviceOffer,
} from "../../../../../core/domains/devices/contracts";
import { useMobile } from "../../../platform/state";
import {
  decodeEntityParam,
  EmptyState,
  Fact,
  ItemIcon,
  Notice,
  openDetail,
  Page,
  PinButton,
  SectionTitle,
} from "../../../ui/components";
import { SourceBadge } from "../../../ui/source-badge";
import { deviceKindLabel } from "../../../features/devices/presentation";
import { loadDevicesData } from "../../data";
import common from "../../../ui/mobile.module.scss";
import styles from "../../../ui/devices.module.scss";

function Materials({ rows }: { rows: readonly DeviceMaterial[] }) {
  return (
    <>
      {rows.map((row) => (
        <Text className={styles.text} key={row.itemId}>
          {row.label} × {row.count}
        </Text>
      ))}
    </>
  );
}
function quote(offer: DeviceOffer): string {
  if (offer.amount === null) return "报价尚未核实";
  if (offer.itemId) return `${offer.itemLabel ?? "兑换材料"} × ${offer.amount}`;
  return `${offer.amount.toLocaleString("zh-CN")} ${offer.currencyId === 0 ? "g" : offer.currencyId === 4 ? "齐钻" : offer.currencyId === 2 ? "齐币" : "商店货币"}`;
}
export default function DevicePage() {
  const router = useRouter();
  const {
    devicesProfile,
    devicesLoading,
    devicesError,
    ensureDevices,
    retryDevices,
    preferences,
    togglePin,
    storageError,
  } = useMobile();
  useDidShow(() => ensureDevices(loadDevicesData));
  const id = decodeEntityParam(router.params.id);
  const device = devicesProfile ? getDevice(devicesProfile, id) : undefined;
  if (devicesError)
    return (
      <Page detail>
        <EmptyState
          title="设备资料加载失败"
          description={devicesError}
          retry={retryDevices}
        />
      </Page>
    );
  if (!devicesProfile)
    return (
      <Page detail>
        <EmptyState
          title="正在准备设备资料"
          description={
            devicesLoading ? "读取设备、配方与运行说明…" : "准备读取设备资料…"
          }
        />
      </Page>
    );
  if (!device)
    return (
      <Page detail>
        <EmptyState
          title="当前资料中没有这个设备"
          description="请从设备图鉴重新进入，或在“我的”中调整 Mod。"
        />
      </Page>
    );
  const pinned = preferences.pinnedIds.includes(device.id);
  return (
    <Page detail>
      <View
        role="region"
        aria-label="设备核心信息"
        data-device-detail-id={device.id}
      >
        <View className={styles.hero}>
          <ItemIcon path={device.icon} large fit="aspectFit" />
          <View className={styles.identity}>
            <Text className={styles.title}>{device.name}</Text>
            {device.en && <Text className={common.english}>{device.en}</Text>}
            <View className={common.tags}>
              <Text className={common.tag}>{deviceKindLabel(device.kind)}</Text>
              <SourceBadge packId={device.contentPack} />
            </View>
          </View>
          <PinButton
            name={device.name}
            pinned={pinned}
            onClick={() => togglePin(device.id)}
          />
        </View>
        <Text className={styles.text}>{device.description}</Text>
      </View>
      {storageError && <Notice>{storageError}</Notice>}
      <SectionTitle title="获取方式" />
      <View className={styles.section}>
        <Text className={styles.text}>
          {device.acquisition.detail || device.acquisition.summary}
        </Text>
        {device.acquisition.coverage !== "known" && (
          <Text className={common.muted}>
            目前已收录部分渠道，尚有获取资料待补充。
          </Text>
        )}
      </View>
      {device.recipes.length > 0 && (
        <>
          <SectionTitle title="制作配方" />
          {device.recipes.map((recipe) => (
            <View
              className={styles.section}
              key={recipe.id}
              data-device-recipe-id={recipe.id}
            >
              <Text className={styles.label}>{recipe.label}</Text>
              <Text className={styles.text}>{recipe.unlock}</Text>
              {recipe.condition && (
                <Text className={styles.text}>{recipe.condition}</Text>
              )}
              <Materials rows={recipe.materials} />
              <Text className={styles.text}>每次制作 {recipe.count} 个</Text>
            </View>
          ))}
        </>
      )}
      {device.construction && (
        <>
          <SectionTitle title="建造" />
          <View className={styles.section}>
            <Fact label="建造者">{device.construction.builderLabel}</Fact>
            <Fact label="费用">
              {device.construction.priceG.toLocaleString("zh-CN")} g
            </Fact>
            <Fact label="工期">{device.construction.days} 天</Fact>
            <Materials rows={device.construction.materials} />
            {device.construction.condition && (
              <Text className={styles.text}>
                {device.construction.condition}
              </Text>
            )}
          </View>
        </>
      )}
      {device.offers.length > 0 && (
        <>
          <SectionTitle title="购买与兑换" />
          {device.offers.map((offer) => (
            <View
              className={styles.section}
              key={JSON.stringify([offer.shopId, offer.id])}
            >
              <Text className={styles.label}>
                {offer.shopLabel} · {offer.recipe ? "配方" : "设备"}
              </Text>
              <Text className={styles.text}>{quote(offer)}</Text>
              <Text className={styles.text}>{offer.condition}</Text>
            </View>
          ))}
        </>
      )}
      <SectionTitle title="运行与使用" />
      <View className={styles.section}>
        {device.operation.facts.map((fact) => (
          <View className={styles.rule} key={fact.id}>
            <Text className={styles.label}>{fact.label}</Text>
            <Text className={styles.text}>{fact.value}</Text>
          </View>
        ))}
        {device.operation.consumables.length > 0 && (
          <>
            <Text className={styles.label}>额外耗材</Text>
            <Materials rows={device.operation.consumables} />
          </>
        )}
      </View>
      {device.artisan.length > 0 && (
        <>
          <SectionTitle title="工匠产物" />
          <View className={styles.section}>
            {device.artisan.map((item) => (
              <Button
                key={item.id}
                className={styles.link}
                aria-label={`查看${item.name}工匠物品详情`}
                onClick={() => openDetail("artisan", item.id)}
              >
                {item.name} →
              </Button>
            ))}
          </View>
        </>
      )}
      {device.rules.length > 0 && (
        <>
          <SectionTitle title="已收录加工规则" />
          <View className={styles.section}>
            {device.rules.map((rule) => (
              <View
                className={styles.rule}
                key={rule.id}
                data-device-rule-id={rule.id}
              >
                <Text className={styles.text}>
                  {rule.input} → {rule.output}
                </Text>
                <Text className={styles.text}>
                  {rule.days !== null
                    ? `${rule.days} 天`
                    : rule.minutes !== null
                      ? `${rule.minutes} 分钟`
                      : "时间依生产条件变化"}
                </Text>
                {rule.condition && (
                  <Text className={styles.text}>{rule.condition}</Text>
                )}
              </View>
            ))}
          </View>
        </>
      )}
      <Text className={common.code}>原生设备 ID · {device.id}</Text>
    </Page>
  );
}
