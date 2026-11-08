import { Button, Input, Text, View } from "@tarojs/components";
import { useMemo, useRef, useState } from "react";
import Taro, { useDidShow, usePageScroll } from "@tarojs/taro";
import { queryDevices } from "../../../../../core/domains/devices/catalogue";
import type { Device } from "../../../../../core/domains/devices/contracts";
import { useMobile } from "../../../platform/state";
import { CatalogueCard } from "../../../ui/catalogue-card";
import {
  Choice,
  EmptyState,
  Heading,
  modSelectionLabel,
  Notice,
  openDetail,
  Page,
  SectionTitle,
} from "../../../ui/components";
import styles from "../../../ui/mobile.module.scss";
import deviceStyles from "../../../ui/devices.module.scss";
import { deviceKindLabel } from "../../../features/devices/presentation";
import { loadDevicesData } from "../../data";

const session = { expanded: false, scrollTop: 0 };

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
    updateDeviceQuery,
    togglePin,
    storageError,
  } = useMobile();
  const [expanded, setExpanded] = useState(session.expanded);
  const scrollTop = useRef(session.scrollTop);
  usePageScroll((event) => {
    scrollTop.current = event.scrollTop;
    session.scrollTop = event.scrollTop;
  });
  useDidShow(() => {
    ensureDevices(loadDevicesData);
    if (scrollTop.current > 0)
      void Taro.pageScrollTo({ scrollTop: scrollTop.current, duration: 0 });
  });
  const query = preferences.deviceQuery;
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
      <View className={styles.conditionBar}>
        <Text>{modSelectionLabel(preferences.selectedMods)}</Text>
        <Button
          className={styles.linkButton}
          aria-label={expanded ? "收起设备筛选" : "展开设备筛选"}
          onClick={() => {
            session.expanded = !expanded;
            setExpanded(!expanded);
          }}
        >
          {expanded ? "收起筛选 −" : "更多筛选 +"}
        </Button>
      </View>
      {expanded && devicesProfile && (
        <View className={styles.filters}>
          <Choice
            label="设备内容来源"
            value={query.contentPack}
            options={[
              { value: "all", label: "全部来源" },
              ...devicesProfile.contentPacks.map((pack) => ({
                value: pack.id,
                label: pack.label,
              })),
            ]}
            onChange={(contentPack) => updateDeviceQuery({ contentPack })}
          />
          <Choice
            label="设备结果排序"
            value={query.sort}
            options={[
              { value: "name", label: "按名称升序" },
              { value: "name-desc", label: "按名称降序" },
            ]}
            onChange={(sort) => updateDeviceQuery({ sort })}
          />
        </View>
      )}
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
          <SectionTitle
            title={results.pinned.length ? "其他设备" : "设备列表"}
            note={`找到 ${results.total} 项`}
          />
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
                description="试试更短的关键词，或调整内容来源。"
              />
              <Button
                className={styles.linkButton}
                onClick={() =>
                  updateDeviceQuery({ search: "", contentPack: "all" })
                }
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
