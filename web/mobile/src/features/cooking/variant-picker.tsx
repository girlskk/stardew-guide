import { Button, Text, View } from "@tarojs/components";
import { useMemo, useState } from "react";
import type {
  CookingItem,
  CookingVariant,
} from "../../../../core/domains/meals/catalogue";
import styles from "../../ui/cooking.module.scss";
import common from "../../ui/mobile.module.scss";
import { CookingSearch } from "./common";

const groupSize = 16;
const qualities = { 0: "普通", 1: "银星", 2: "金星", 4: "铱星" } as const;

export function CookingVariantPicker({
  item,
  variant,
  onChange,
}: {
  item: CookingItem;
  variant: CookingVariant;
  onChange: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(groupSize);
  const flavors = useMemo(() => {
    const groups = new Map<string | null, CookingVariant[]>();
    for (const option of item.variants) {
      const group = groups.get(option.preservedItemId) ?? [];
      group.push(option);
      groups.set(option.preservedItemId, group);
    }
    return groups;
  }, [item.variants]);
  const current = flavors.get(variant.preservedItemId) ?? [variant];
  const needle = search.trim().toLocaleLowerCase("zh-CN");
  const choices = expanded
    ? [...flavors.entries()].filter(([id, rows]) =>
        `${rows[0]?.name ?? item.name} ${id ?? ""}`
          .toLocaleLowerCase("zh-CN")
          .includes(needle),
      )
    : [];
  function selectFlavor(rows: readonly CookingVariant[]) {
    const next =
      rows.find((row) => row.qualityId === variant.qualityId) ?? rows[0];
    if (next) {
      onChange(next.id);
    }
    setExpanded(false);
    setSearch("");
    setLimit(groupSize);
  }
  return (
    <View className={styles.variantChoice} role="group" aria-label="料理变体">
      {flavors.size > 1 && (
        <>
          <Button
            className={styles.flavorToggle}
            aria-label="切换料理口味"
            aria-expanded={expanded}
            onClick={() => setExpanded((prior) => !prior)}
          >
            <Text className={styles.materialLabel}>
              {variant.name || item.name}
            </Text>
            <Text className={styles.duration}>
              {expanded ? "−" : "切换口味"}
            </Text>
          </Button>
          {expanded && (
            <View className={`${common.card} ${styles.flavorChooser}`}>
              <CookingSearch
                subject="口味"
                placeholder="输入口味名称或原料 ID"
                value={search}
                onChange={(value) => {
                  setSearch(value);
                  setLimit(groupSize);
                }}
              />
              <View role="group" aria-label="可选料理口味">
                {choices.slice(0, limit).map(([id, rows]) => {
                  const selected = id === variant.preservedItemId;
                  return (
                    <Button
                      key={id ?? ""}
                      className={`${styles.flavorOption} ${selected ? styles.flavorSelected : ""}`}
                      aria-pressed={selected}
                      onClick={() => selectFlavor(rows)}
                    >
                      {rows[0]?.name ?? item.name}
                      {selected && (
                        <Text className={styles.count}>当前口味</Text>
                      )}
                    </Button>
                  );
                })}
              </View>
              {!choices.length && (
                <Text className={styles.body}>没有匹配的口味。</Text>
              )}
              {choices.length > limit && (
                <Button
                  className={`${common.linkButton} ${styles.action}`}
                  onClick={() => setLimit((value) => value + groupSize)}
                >
                  查看更多口味（还有 {choices.length - limit} 种）
                </Button>
              )}
            </View>
          )}
        </>
      )}
      {current.length > 1 && (
        <View
          className={styles.tabs}
          role="group"
          aria-label="料理品质与口味"
          style={{
            gridTemplateColumns: `repeat(${current.length}, minmax(0, 1fr))`,
          }}
        >
          {current.map((row) => (
            <Button
              key={row.id}
              className={`${styles.tab} ${row.id === variant.id ? styles.active : ""}`}
              aria-label={
                row.seasoning ? "金星（齐氏调味料）" : qualities[row.qualityId]
              }
              aria-pressed={row.id === variant.id}
              data-cooking-quality={row.qualityId}
              onClick={() => onChange(row.id)}
            >
              {qualities[row.qualityId]}
            </Button>
          ))}
        </View>
      )}
    </View>
  );
}
