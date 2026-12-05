import { formatPercent } from "../../../core/shared/format-number.mjs";
import { Button, Text, View } from "@tarojs/components";
import { useState } from "react";
import type {
  MonsterDrop,
  MonsterDropRoll,
  MonsterFloorRange,
  MonsterItemLink,
} from "../../../core/domains/monsters/contracts";
import { openDetail } from "./components";
import common from "./mobile.module.scss";
import styles from "./monsters.module.scss";

export function probabilityText(fraction: number) {
  if (fraction > 0 && fraction < 0.00000001) {
    return "<0.000001%";
  }
  return formatPercent(fraction, 6);
}

export function floors(range: MonsterFloorRange | null) {
  if (!range) {
    return "";
  }
  const { min, max } = range;
  if (min === null) {
    return max === null ? "" : `第 ${max} 层及以前`;
  }
  if (max === null) {
    return `第 ${min} 层起`;
  }
  return min === max ? `第 ${min} 层` : `第 ${min}–${max} 层`;
}

export function Paragraphs({ lines }: { lines: readonly string[] }) {
  return [...new Set(lines.map((line) => line.trim()).filter(Boolean))].map(
    (line) => (
      <Text key={line} className={styles.body}>
        {line}
      </Text>
    ),
  );
}

export function LinkedName({
  name,
  link,
}: {
  name: string;
  link: MonsterItemLink | null;
}) {
  return link ? (
    <Button
      className={styles.detailLink}
      aria-label={`查看${name}详情`}
      onClick={() => openDetail(link.kind, link.id)}
    >
      {name} →
    </Button>
  ) : (
    <Text className={styles.blockTitle}>{name}</Text>
  );
}

const probabilityLabels = {
  "independent-roll": "独立概率",
  "conditional-rule": "判定概率",
  "configured-loot-entry": "掉落表概率",
};

function DropRow({
  row,
  locations,
  sharedCondition,
}: {
  row: MonsterDropRoll;
  locations: ReadonlyMap<string, string>;
  sharedCondition: string;
}) {
  const knownPlaces = row.locationIds
    .map((id) => locations.get(id))
    .filter(Boolean);
  const { minQuantity, maxQuantity } = row;
  const count =
    minQuantity !== null && maxQuantity !== null
      ? minQuantity === maxQuantity
        ? `数量 × ${minQuantity}`
        : `数量 ${minQuantity}–${maxQuantity}`
      : minQuantity !== null
        ? `至少 ${minQuantity} 件`
        : maxQuantity !== null
          ? `至多 ${maxQuantity} 件`
          : "";
  return (
    <View className={styles.entry} data-monster-drop-id={row.id}>
      <LinkedName name={row.name} link={row.link} />
      <View className={styles.inlineTags}>
        <Text className={common.tag}>
          {row.probability === null
            ? "概率未核实"
            : `${probabilityLabels[row.probabilityKind]} ${probabilityText(row.probability)}`}
        </Text>
        {count && <Text className={common.tag}>{count}</Text>}
        {floors(row.floorRange) && (
          <Text className={common.tag}>{floors(row.floorRange)}</Text>
        )}
      </View>
      <Paragraphs
        lines={[
          knownPlaces.join("、"),
          row.condition === sharedCondition ? "" : row.condition,
          row.note,
        ]}
      />
    </View>
  );
}

function DropGroupCard({
  group,
  locations,
}: {
  group: MonsterDrop;
  locations: ReadonlyMap<string, string>;
}) {
  const [limit, setLimit] = useState(12);
  const condition = group.rolls[0]?.condition ?? "";
  const sharedCondition =
    group.rolls.length > 1 &&
    group.rolls.every((row) => row.condition === condition)
      ? condition
      : "";
  return (
    <View
      className={`${common.card} ${styles.panel}`}
      role="listitem"
      data-monster-drop-group-id={group.id}
    >
      <View className={styles.titleRow}>
        <Text className={styles.blockTitle}>{group.label}</Text>
        {group.kind !== "ordinary" && (
          <Text className={common.tag}>
            {group.kind === "replacement" ? "替换掉落" : "额外掉落"}
          </Text>
        )}
      </View>
      <Paragraphs lines={[group.condition, group.note, sharedCondition]} />
      {group.rolls.slice(0, limit).map((row) => (
        <DropRow
          key={row.id}
          row={row}
          locations={locations}
          sharedCondition={sharedCondition}
        />
      ))}
      {group.rolls.length > limit && (
        <Button
          className={styles.dropMore}
          onClick={() => setLimit((count) => count + 12)}
        >
          查看更多掉落（还有 {group.rolls.length - limit} 项）
        </Button>
      )}
    </View>
  );
}

export function MonsterDropGroups({
  groups,
  locations,
  label,
}: {
  groups: readonly MonsterDrop[];
  locations: ReadonlyMap<string, string>;
  label: string;
}) {
  const [limit, setLimit] = useState(10);
  return (
    <>
      <View className={styles.stack} role="list" aria-label={label}>
        {groups.slice(0, limit).map((group) => (
          <DropGroupCard key={group.id} group={group} locations={locations} />
        ))}
      </View>
      {groups.length > limit && (
        <Button
          className={common.primaryButton}
          onClick={() => setLimit((count) => count + 10)}
        >
          查看更多掉落规则（还有 {groups.length - limit} 组）
        </Button>
      )}
    </>
  );
}
