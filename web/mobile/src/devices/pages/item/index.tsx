import {
  formatNumber,
  formatPercent,
} from "../../../../../core/shared/format-number.mjs";
import { Button, Text, View } from "@tarojs/components";
import { useRouter, useDidShow } from "@tarojs/taro";
import { useState } from "react";
import {
  getDevice,
  selectDeviceRecipes,
} from "../../../../../core/domains/devices/catalogue";
import type {
  Device,
  DeviceAcquisitionCost,
  DeviceMaterial,
  DeviceRuleStep,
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
import { DataNotes } from "../../../ui/data-notes";
import { displayEnglish } from "../../../ui/display-name";
import { AcquisitionSection } from "../../../ui/acquisition";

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
function quote(cost: DeviceAcquisitionCost): string {
  if (cost.amount === null) {
    return "报价尚未核实";
  }
  if (cost.itemId) {
    return `${cost.itemLabel ?? "兑换材料"} × ${cost.amount}`;
  }
  let currency = "商店货币";
  if (cost.currencyId === 0) {
    currency = "g";
  } else if (cost.currencyId === 4) {
    currency = "齐钻";
  } else if (cost.currencyId === 2) {
    currency = "齐币";
  }
  return `${formatNumber(cost.amount, 3)} ${currency}`;
}
function ProcessingStep({ step }: { step: DeviceRuleStep }) {
  const bonus = step.quantityBonus;
  const chance = step.candidateChance;
  return (
    <View data-device-rule-step-id={step.id}>
      <Text className={styles.text}>
        {step.input} → {step.output}
        {bonus && (
          <>
            （{formatPercent(bonus.chance)} 概率，数量 ×{bonus.multiplier}
            {bonus.chance < 1 && <>，其余 ×{bonus.baseCount}</>}）
          </>
        )}
        {chance !== null && <>（候选判定 {formatPercent(chance)}）</>}
      </Text>
      {step.notes.map((note) => (
        <Text key={note} className={styles.text}>
          {note}
        </Text>
      ))}
    </View>
  );
}
function RecipeSection({ device }: { device: Device }) {
  const [susanCrafting, setSusanCrafting] = useState(false);
  const [balancedCrafting, setBalancedCrafting] = useState(false);
  const susanApplicable = device.recipes.some(
    (recipe) => recipe.condition?.eventId === "1000083",
  );
  const balancedApplicable = device.recipes.some(
    (recipe) => recipe.condition !== null,
  );
  const recipes = selectDeviceRecipes(device, {
    susanCrafting,
    balancedCrafting,
  });
  return (
    <>
      <View className={common.sectionHeading + " " + styles.recipeHeading}>
        <Text className={common.sectionTitle}>制作配方</Text>
        <View className={styles.recipeConditions}>
          {susanApplicable && (
            <Button
              className={
                styles.conditionButton +
                " " +
                (susanCrafting ? styles.conditionActive : "")
              }
              aria-label="苏珊制作技巧"
              aria-pressed={susanCrafting}
              onClick={() => setSusanCrafting((value) => !value)}
            >
              苏珊制作技巧
            </Button>
          )}
          {balancedApplicable && (
            <Button
              className={
                styles.conditionButton +
                " " +
                (balancedCrafting ? styles.conditionActive : "")
              }
              aria-label="SVE平衡工艺品"
              aria-pressed={balancedCrafting}
              onClick={() => setBalancedCrafting((value) => !value)}
            >
              SVE平衡工艺品
            </Button>
          )}
        </View>
      </View>
      {recipes.map((recipe) => (
        <View
          className={styles.section}
          key={recipe.id}
          data-device-recipe-id={recipe.id}
        >
          <Text className={styles.label}>{recipe.label}</Text>
          <Materials rows={recipe.materials} />
          {recipe.count > 1 && (
            <Text className={styles.text}>每次制作 {recipe.count} 个</Text>
          )}
        </View>
      ))}
    </>
  );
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
  if (devicesError) {
    return (
      <Page detail>
        <EmptyState
          title="设备资料加载失败"
          description={devicesError}
          retry={retryDevices}
        />
      </Page>
    );
  }
  if (!devicesProfile) {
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
  }
  if (!device) {
    return (
      <Page detail>
        <EmptyState
          title="当前资料中没有这个设备"
          description="请从设备图鉴重新进入，或在“我的”中调整 Mod。"
        />
      </Page>
    );
  }
  const pinned = preferences.pinnedIds.includes(device.id);
  const hasRules = device.rules.length > 0;
  const hasConsumables = device.operation.consumables.length > 0;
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
            {displayEnglish(device.en, device.id) && (
              <Text className={common.english}>
                {displayEnglish(device.en, device.id)}
              </Text>
            )}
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
      <AcquisitionSection
        label="设备获取渠道"
        groups={device.acquisition.channels.map((channel) => ({
          id: channel.id,
          label: channel.label,
          entries: [
            {
              id: channel.id,
              cost: channel.cost && quote(channel.cost),
              notes: channel.notes,
            },
          ],
        }))}
      />
      {device.recipes.length > 0 && (
        <RecipeSection key={device.id} device={device} />
      )}
      {hasRules && (
        <>
          <SectionTitle title="已收录加工规则" />
          <View className={styles.section}>
            {hasConsumables && (
              <View className={styles.rule}>
                <Text className={styles.label}>每批额外耗材</Text>
                <Materials rows={device.operation.consumables} />
              </View>
            )}
            {device.rules.map((rule) => (
              <View
                className={styles.rule}
                key={rule.id}
                data-device-rule-id={rule.id}
              >
                {rule.steps.map((step) => (
                  <ProcessingStep key={step.id} step={step} />
                ))}
                <Text className={styles.text}>
                  {rule.schedule ??
                    (rule.days !== null
                      ? `${rule.days} 天`
                      : rule.minutes !== null
                        ? `${rule.minutes} 分钟`
                        : "所需时间见本条规则")}
                </Text>
                {rule.notes.map((note) => (
                  <Text key={note} className={styles.text}>
                    {note}
                  </Text>
                ))}
              </View>
            ))}
          </View>
        </>
      )}
      {device.construction && (
        <>
          <SectionTitle title="建造" />
          <View className={styles.section}>
            <Fact label="建造者">{device.construction.builderLabel}</Fact>
            <Fact label="费用">
              {formatNumber(device.construction.priceG, 3)} g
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
      {(device.operation.facts.length > 0 || (!hasRules && hasConsumables)) && (
        <>
          <SectionTitle title="运行与使用" />
          <View className={styles.section}>
            {device.operation.facts.map((fact) => (
              <View className={styles.rule} key={fact.id}>
                <Text className={styles.label}>{fact.label}</Text>
                <Text className={styles.text}>{fact.value}</Text>
              </View>
            ))}
            {!hasRules && hasConsumables && (
              <>
                <Text className={styles.label}>额外耗材</Text>
                <Materials rows={device.operation.consumables} />
              </>
            )}
          </View>
        </>
      )}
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
      <DataNotes
        code={device.id}
        notes={
          device.acquisition.coverage !== "known"
            ? ["目前已收录部分渠道，尚有获取资料待补充。"]
            : []
        }
      />
    </Page>
  );
}
