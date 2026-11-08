import { Button, ScrollView, Text, View } from "@tarojs/components";
import { useState } from "react";
import type {
  Equipment,
  MobileEquipmentProfile,
  TrinketDetails,
} from "../../../../core/domains/equipment/contracts";
import {
  Fact,
  ItemIcon,
  Notice,
  PinButton,
  SectionTitle,
} from "../../ui/components";
import { numberText, saleText } from "./presentation";
import styles from "../../ui/mobile.module.scss";
import equipmentStyles from "../../ui/equipment.module.scss";
import trinketStyles from "../../ui/trinkets.module.scss";
const statusLabel = {
  eligible: "可重铸",
  conditional: "满足条件可重铸",
  ineligible: "不可重铸",
  unknown: "尚未明确",
} as const;
export function TrinketDetailView({
  item,
  details,
  profile,
  pinned,
  togglePin,
  storageError,
}: {
  item: Equipment;
  details: TrinketDetails;
  profile: MobileEquipmentProfile;
  pinned: boolean;
  togglePin: (id: string) => void;
  storageError: string | null;
}) {
  const [sourcesExpanded, setSourcesExpanded] = useState(false);
  const reforge = details.reforge;
  const pack =
    profile.contentPacks.find((pack) => pack.id === item.contentPack)?.label ??
    item.contentPack;
  const outcomes = new Map(
    reforge.outcomes.map((outcome) => [outcome.id, outcome]),
  );
  const groups = reforge.groups.length
    ? reforge.groups
    : [
        {
          id: item.id + ":reforge-all",
          conditionText: "",
          outcomeIds: reforge.outcomes.map((outcome) => outcome.id),
        },
      ];
  const tableColumns =
    "minmax(76px, 1fr) " +
    reforge.parameterColumns.map(() => "minmax(80px, 1fr)").join(" ") +
    " minmax(70px, 1fr)";
  return (
    <View role="region" aria-label="装备详情" data-equipment-id={item.id}>
      <View role="region" aria-label="饰品详情" data-trinket-id={item.id}>
        <View className={styles.detailHero}>
          <ItemIcon path={item.icon} large />
          <View className={styles.heroInfo}>
            <Text className={styles.title + " " + styles.heroTitle}>
              {item.name}
            </Text>
            {item.en && <Text className={styles.english}>{item.en}</Text>}
            <View className={styles.tags}>
              <Text className={styles.tag}>
                {details.slot === "weapon-keychain" ? "武器钥饰" : "饰品"}
              </Text>
              <Text className={styles.tag + " " + styles.sourceTag}>
                {pack}
              </Text>
            </View>
          </View>
          <PinButton
            name={item.name}
            pinned={pinned}
            onClick={() => togglePin(item.id)}
          />
        </View>
        {storageError && <Notice>{storageError}</Notice>}
        <View className={styles.card + " " + styles.facts}>
          <Fact label="出售参考">{saleText(item)}</Fact>
          <Fact label="来源">
            <View
              role="region"
              aria-label="饰品来源"
              className={trinketStyles.sourceSummary}
            >
              {item.acquisition.entries.map((entry) => (
                <Text key={entry.id}>{entry.label}</Text>
              ))}
              {!item.acquisition.entries.length && <Text>暂未收录</Text>}
            </View>
          </Fact>
          <Fact label="装备槽">
            {details.slot === "weapon-keychain" ? "武器钥饰附件" : "饰品栏"}
          </Fact>
          <Fact label="重铸">{statusLabel[reforge.status]}</Fact>
          {reforge.changesText && (
            <Fact label="重铸条目">{reforge.changesText}</Fact>
          )}
        </View>
        {item.acquisition.entries.length > 0 && (
          <Button
            className={styles.linkButton}
            aria-label={sourcesExpanded ? "收起获取条件" : "展开获取条件"}
            onClick={() => setSourcesExpanded(!sourcesExpanded)}
          >
            {sourcesExpanded ? "收起获取条件 −" : "展开获取条件 +"}
          </Button>
        )}
        {sourcesExpanded && (
          <>
            <SectionTitle title="获取条件" />
            <View
              className={styles.card}
              role="region"
              aria-label="饰品获取条件"
            >
              {item.acquisition.entries.map((entry) => (
                <View
                  className={equipmentStyles.block}
                  key={entry.id}
                  data-equipment-acquisition-id={entry.id}
                >
                  <Text className={equipmentStyles.location}>
                    {entry.label}
                  </Text>
                  {[entry.conditionText, entry.costText, entry.quantityText]
                    .filter(Boolean)
                    .map((line) => (
                      <Text className={styles.body} key={line}>
                        {line}
                      </Text>
                    ))}
                </View>
              ))}
            </View>
          </>
        )}
        {details.levelEffects && (
          <>
            <SectionTitle title="等级效果" />
            <View
              className={styles.card + " " + styles.padded}
              role="region"
              aria-label="饰品等级效果"
            >
              <Text className={styles.body}>
                击杀后的金币连续判定与重铸概率分别列出。
              </Text>
              <Text className={trinketStyles.caption} aria-label="表格滑动提示">
                左右滑动查看完整表格
              </Text>
              <ScrollView scrollX className={trinketStyles.tableScroll}>
                <View
                  className={trinketStyles.table}
                  role="table"
                  aria-label="鹦鹉等级效果表"
                >
                  <View
                    className={
                      trinketStyles.tableRow + " " + trinketStyles.tableHead
                    }
                    style={{
                      gridTemplateColumns: "repeat(4,minmax(80px,1fr))",
                    }}
                    role="row"
                  >
                    <View className={trinketStyles.cell} role="columnheader">
                      等级
                    </View>
                    <View className={trinketStyles.cell} role="columnheader">
                      连续判定概率
                    </View>
                    <View className={trinketStyles.cell} role="columnheader">
                      期望硬币数
                    </View>
                    <View className={trinketStyles.cell} role="columnheader">
                      常规期望金额
                    </View>
                  </View>
                  {details.levelEffects.rows.map((row) => (
                    <View
                      key={row.id}
                      data-trinket-level-effect-id={row.id}
                      className={trinketStyles.tableRow}
                      style={{
                        gridTemplateColumns: "repeat(4,minmax(80px,1fr))",
                      }}
                      role="row"
                    >
                      <View className={trinketStyles.cell} role="cell">
                        {row.level}
                      </View>
                      <View className={trinketStyles.cell} role="cell">
                        {numberText(row.coinContinuationProbability * 100)}%
                      </View>
                      <View className={trinketStyles.cell} role="cell">
                        {numberText(row.expectedCoins)}
                      </View>
                      <View className={trinketStyles.cell} role="cell">
                        {row.expectedGold === null
                          ? "尚未明确"
                          : numberText(row.expectedGold) + " g"}
                      </View>
                    </View>
                  ))}
                </View>
              </ScrollView>
              {details.levelEffects.conditionText && (
                <Text className={styles.body}>
                  {details.levelEffects.conditionText}
                </Text>
              )}
              {details.levelEffects.noteText && (
                <Text className={styles.body}>
                  {details.levelEffects.noteText}
                </Text>
              )}
              {details.levelEffects.coinValueGold !== null && (
                <Text className={styles.muted}>
                  常规每枚金币 {numberText(details.levelEffects.coinValueGold)}{" "}
                  g
                </Text>
              )}
            </View>
          </>
        )}
        <SectionTitle
          title={reforge.outcomes.length ? "重铸效果" : "重铸说明"}
        />
        <View
          className={styles.card + " " + styles.padded}
          role="region"
          aria-label="饰品重铸"
          data-reforge-status={reforge.status}
        >
          {(reforge.conditionText || reforge.reasonText) && (
            <Text className={styles.body}>
              {reforge.conditionText || reforge.reasonText}
            </Text>
          )}
          {reforge.outcomes.length > 0 &&
            groups.map((group) => (
              <View
                className={trinketStyles.group}
                key={group.id}
                data-trinket-group-id={group.id}
              >
                {group.conditionText && (
                  <Text className={trinketStyles.groupTitle}>
                    {group.conditionText}
                  </Text>
                )}
                {reforge.parameterColumns.length >= 2 && (
                  <Text
                    className={trinketStyles.caption}
                    aria-label="表格滑动提示"
                  >
                    左右滑动查看完整表格
                  </Text>
                )}
                <ScrollView scrollX className={trinketStyles.tableScroll}>
                  <View
                    className={trinketStyles.table}
                    role="table"
                    aria-label="饰品重铸效果表"
                  >
                    <View
                      className={
                        trinketStyles.tableRow + " " + trinketStyles.tableHead
                      }
                      style={{ gridTemplateColumns: tableColumns }}
                      role="row"
                    >
                      <View role="columnheader" className={trinketStyles.cell}>
                        结果
                      </View>
                      {reforge.parameterColumns.map((column) => (
                        <View
                          role="columnheader"
                          className={trinketStyles.cell}
                          key={column.id}
                        >
                          {column.label}
                        </View>
                      ))}
                      <View role="columnheader" className={trinketStyles.cell}>
                        重铸概率
                      </View>
                    </View>
                    {group.outcomeIds.map((id) => {
                      const row = outcomes.get(id);
                      if (!row) return null;
                      return (
                        <View key={row.id} data-trinket-outcome-id={row.id}>
                          <View
                            role="row"
                            className={trinketStyles.tableRow}
                            style={{ gridTemplateColumns: tableColumns }}
                          >
                            <View role="cell" className={trinketStyles.cell}>
                              {row.name}
                            </View>
                            {reforge.parameterColumns.map((column) => (
                              <View
                                role="cell"
                                className={trinketStyles.cell}
                                key={column.id}
                                data-trinket-parameter-id={column.id}
                              >
                                {row.parameters[column.id]}
                              </View>
                            ))}
                            <View role="cell" className={trinketStyles.cell}>
                              {row.probability === null
                                ? "尚未明确"
                                : numberText(row.probability * 100) + "%"}
                            </View>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>
            ))}
        </View>
        <SectionTitle title="简介" />
        <View className={styles.card + " " + styles.padded}>
          <Text className={styles.body}>
            {item.description || "暂未收录简介。"}
          </Text>
        </View>
        <SectionTitle title="详细信息" />
        <View
          className={styles.card + " " + styles.padded}
          role="region"
          aria-label="饰品详细信息"
        >
          {details.usage.map((entry) => (
            <Text
              className={styles.body}
              key={entry.id}
              data-trinket-usage-id={entry.id}
            >
              {entry.text}
            </Text>
          ))}
        </View>
        <SectionTitle title="物品编码" />
        <View className={styles.card + " " + styles.padded}>
          <Text className={styles.code}>{item.id}</Text>
        </View>
        <Text className={styles.scope}>
          未收录的获取渠道不代表不存在。基础出售参考不代表商店收购。
        </Text>
      </View>
    </View>
  );
}
