import { Button, Input, Text, View } from "@tarojs/components";
import { useMemo } from "react";
import {
  defaultsDeviceQuery,
  deviceMatchesUnlock,
  queryDevices,
} from "../../../../../core/domains/devices/catalogue";
import type {
  Device,
  DeviceQuery,
} from "../../../../../core/domains/devices/contracts";
import { skills } from "../../../../../core/domains/professions/catalogue";
import { CatalogueResultToolbar } from "../../../features/catalogue/list-controls";
import {
  catalogueSourcePacks,
  CatalogueSourcePanel,
} from "../../../features/catalogue/source-panel";
import { PlanningConditionRow } from "../../../features/planning/condition-panel";
import { useListSession } from "../../../platform/list-session";
import { useMobile } from "../../../platform/state";
import { CatalogueCard } from "../../../ui/catalogue-card";
import {
  Choice,
  EmptyState,
  Heading,
  Notice,
  openDetail,
  Page,
  SectionTitle,
} from "../../../ui/components";
import styles from "../../../ui/mobile.module.scss";
import deviceStyles from "../../../ui/devices.module.scss";
import { deviceKindLabel } from "../../../features/devices/presentation";
import { loadDevicesData } from "../../data";

const unlockOptions: readonly {
  value: DeviceQuery["unlock"];
  label: string;
}[] = [
  { value: "all", label: "全部职业" },
  ...skills.map(({ id, name }) => ({ value: id, label: name })),
  { value: "other", label: "其他" },
];

function DeviceCard({
  device,
  pinned,
  togglePin,
}: {
  device: Device;
  pinned: boolean;
  togglePin: (id: string) => void;
}) {
  return (
    <CatalogueCard
      data-device-id={device.id}
      name={device.name}
      english={device.en}
      nativeId={device.id}
      icon={device.icon}
      iconFit="aspectFit"
      packId={device.contentPack}
      detailLabel={`查看${device.name}设备详情`}
      onOpen={() => openDetail("device", device.id)}
      pin={{ pinned, onPin: () => togglePin(device.id) }}
      tags={<Text className={styles.tag}>{deviceKindLabel(device.kind)}</Text>}
      footer={
        <Text className={deviceStyles.summary}>
          {device.description || device.acquisition.summary || "设备资料见详情"}
        </Text>
      }
    />
  );
}

export default function DeviceListPage() {
  const {
    devicesProfile,
    devicesError,
    devicesLoading,
    ensureDevices,
    retryDevices,
    preferences,
    queries,
    updateDeviceQuery,
    togglePin,
    storageError,
  } = useMobile();
  useListSession(() => {
    ensureDevices(loadDevicesData);
    updateDeviceQuery({ ...defaultsDeviceQuery });
  });
  const query = queries.deviceQuery;
  const unlockChoices = useMemo(
    () =>
      unlockOptions.filter(
        ({ value }) =>
          value === "all" ||
          devicesProfile?.devices.some((device) =>
            deviceMatchesUnlock(device, value),
          ),
      ),
    [devicesProfile],
  );
  const results = useMemo(
    () =>
      devicesProfile
        ? queryDevices(devicesProfile, query, preferences.pinnedIds)
        : null,
    [devicesProfile, query, preferences.pinnedIds],
  );

  return (
    <Page detail>
      <Heading title="设备图鉴" />
      <View className={styles.search}>
        <View className={styles.searchIcon} />
        <Input
          className={styles.searchInput}
          placeholder="搜索中文名、英文名或原生设备 ID"
          aria-label="搜索设备"
          value={query.search}
          onInput={(event) => updateDeviceQuery({ search: event.detail.value })}
          confirmType="search"
        />
        {query.search && (
          <Button
            className={styles.clearButton}
            aria-label="清除设备搜索"
            onClick={() => updateDeviceQuery({ search: "" })}
          >
            清除
          </Button>
        )}
      </View>
      <PlanningConditionRow>
        <Choice
          compact
          label="配方解锁职业"
          value={query.unlock}
          options={unlockChoices}
          onChange={(unlock) => updateDeviceQuery({ unlock })}
        />
        {devicesProfile && (
          <CatalogueSourcePanel
            id="catalogue-condition-devices"
            packs={catalogueSourcePacks(
              devicesProfile.contentPacks,
              devicesProfile.devices,
            )}
            value={query.contentPack}
            onApply={(contentPack) => updateDeviceQuery({ contentPack })}
          />
        )}
      </PlanningConditionRow>
      <CatalogueResultToolbar count={results?.total ?? 0} />
      {storageError && <Notice>{storageError}</Notice>}
      {!devicesProfile && !devicesError && (
        <EmptyState
          title="正在准备设备图鉴"
          description={
            devicesLoading
              ? "正在读取设备、配方与加工规则…"
              : "正在准备读取设备资料…"
          }
        />
      )}
      {devicesError && (
        <EmptyState
          title="设备图鉴加载失败"
          description={devicesError}
          retry={retryDevices}
        />
      )}
      {results && (
        <>
          {results.pinned.length > 0 && (
            <>
              <SectionTitle
                title="★ 置顶"
                note={`${results.pinned.length} 项`}
              />
              <View role="list" aria-label="置顶设备">
                {results.pinned.map((device) => (
                  <DeviceCard
                    key={device.id}
                    device={device}
                    pinned
                    togglePin={togglePin}
                  />
                ))}
              </View>
            </>
          )}
          <View role="list" aria-label="设备查询结果">
            {results.others.map((device) => (
              <DeviceCard
                key={device.id}
                device={device}
                pinned={false}
                togglePin={togglePin}
              />
            ))}
          </View>
          {results.total === 0 && (
            <>
              <EmptyState
                title="没有符合条件的设备"
                description="试试更短的关键词，或调整配方解锁职业与来源。"
              />
              <Button
                className={styles.linkButton}
                onClick={() => updateDeviceQuery(defaultsDeviceQuery)}
              >
                清空搜索与筛选 →
              </Button>
            </>
          )}
        </>
      )}
    </Page>
  );
}
