import { Button, Input, ScrollView, Text, View } from "@tarojs/components";
import { useEffect, useMemo, useState } from "react";
import {
  attributes,
  mealEngine,
  target,
  type Meals,
} from "../../../../../core/domains/meals/planning";
import panel from "../../../features/planning/processing-selection.module.scss";
import common from "../../../ui/mobile.module.scss";
import style from "./pairing.module.scss";

const skills = new Set([
  "FarmingLevel",
  "FishingLevel",
  "MiningLevel",
  "ForagingLevel",
]);
const everyday = new Set([
  "LuckLevel",
  "Speed",
  "MaxStamina",
  "MagneticRadius",
]);

function weight(text: string, fallback: number) {
  const value = Number(text);
  return text.trim() && Number.isFinite(value)
    ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(1, Math.floor(value)))
    : fallback;
}

export function GoalPanel({
  data,
  applied,
  cancel,
  apply,
}: {
  data: Meals;
  applied: Record<string, number>;
  cancel: () => void;
  apply: (weights: Record<string, number>) => void;
}) {
  const [draft, setDraft] = useState(() =>
    Object.fromEntries(
      Object.entries(applied).map(([id, n]) => [id, String(n)]),
    ),
  );
  const [editWeights, setEditWeights] = useState(false);
  const selected = Object.keys(draft);
  const attrs = useMemo(() => attributes(data), [data]);
  const available = useMemo(() => {
    const ids = new Set<string>();
    for (const item of data.items) {
      for (const variant of item.variants) {
        if (!variant.buffs.length) {
          continue;
        }
        const { activeBuffs } = mealEngine.evaluateSequence(data, [
          { itemId: item.id, variantId: variant.id },
        ]);
        for (const attr of attrs) {
          if (activeBuffs.some((buff) => target(buff, attr.id) > 0)) {
            ids.add(attr.id);
          }
        }
      }
    }
    return ids;
  }, [data, attrs]);
  const groups = [
    { name: "技能", items: attrs.filter((a) => skills.has(a.id)) },
    { name: "探索", items: attrs.filter((a) => everyday.has(a.id)) },
    {
      name: "战斗与再生",
      items: attrs.filter((a) => !skills.has(a.id) && !everyday.has(a.id)),
    },
  ];
  useEffect(() => {
    if (process.env.TARO_ENV !== "h5") {
      return;
    }
    const root = document.documentElement;
    const previous = root.style.overflowY;
    root.style.overflowY = "hidden";
    const dismiss = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        cancel();
      }
    };
    document.addEventListener("keydown", dismiss);
    return () => {
      root.style.overflowY = previous;
      document.removeEventListener("keydown", dismiss);
    };
  }, [cancel]);

  function toggle(id: string) {
    setDraft((current) => {
      const next = { ...current };
      if (Object.hasOwn(next, id)) {
        delete next[id];
      } else {
        next[id] = "1";
      }
      return next;
    });
  }
  function setWeight(id: string, value: string) {
    setDraft((current) => ({ ...current, [id]: value }));
  }
  return (
    <View className={panel.layer}>
      <View className={panel.backdrop} onClick={cancel} />
      <View
        className={panel.panel}
        role="dialog"
        aria-modal
        aria-label="调整目标"
      >
        <View className={panel.header}>
          <Text className={panel.heading}>调整目标</Text>
          <Text className={panel.description}>
            选择想同时提高的属性。每份入选料理至少贡献一项目标。
          </Text>
        </View>
        <ScrollView scrollY className={panel.list}>
          <View className={panel.items}>
            {groups.map((group) => (
              <View key={group.name} className={panel.group}>
                <Text className={panel.groupLabel}>{group.name}</Text>
                <View className={style.options}>
                  {group.items.map((attr) => {
                    const active = Object.hasOwn(draft, attr.id);
                    return (
                      <Button
                        key={attr.id}
                        aria-label={attr.label}
                        aria-pressed={active}
                        className={
                          active
                            ? panel.secondary + " " + panel.selected
                            : panel.secondary
                        }
                        onClick={() => toggle(attr.id)}
                      >
                        {active ? "✓ " : ""}
                        {attr.label}
                        {!available.has(attr.id) && "（暂无来源）"}
                      </Button>
                    );
                  })}
                </View>
              </View>
            ))}
            {selected.length > 1 && (
              <View className={panel.group}>
                <Button
                  className={panel.option}
                  aria-expanded={editWeights}
                  aria-label="调整排序权重"
                  onClick={() => setEditWeights(!editWeights)}
                >
                  调整排序权重 {editWeights ? "▴" : "▾"}
                </Button>
                {editWeights && (
                  <>
                    <Text className={panel.description}>
                      得分为各项目标值乘权重后相加。只影响按得分排序，倍率 10%
                      按 0.1 计算。
                    </Text>
                    {attrs
                      .filter((a) => selected.includes(a.id))
                      .map((a) => {
                        const n = weight(draft[a.id] ?? "", applied[a.id] ?? 1);
                        return (
                          <View key={a.id} className={style.weightRow}>
                            <Text>{a.label}</Text>
                            <View className={style.stepper}>
                              <Button
                                className={panel.secondary}
                                aria-label={"降低" + a.label + "权重"}
                                disabled={n <= 1}
                                onClick={() => setWeight(a.id, String(n - 1))}
                              >
                                −
                              </Button>
                              <Input
                                type="number"
                                className={style.weightInput}
                                value={draft[a.id] ?? ""}
                                aria-label={a.label + " 权重"}
                                id={"meal-weight-" + a.id}
                                onInput={(event) =>
                                  setWeight(a.id, event.detail.value)
                                }
                                onBlur={(event) =>
                                  setWeight(
                                    a.id,
                                    String(
                                      weight(
                                        event.detail.value,
                                        applied[a.id] ?? 1,
                                      ),
                                    ),
                                  )
                                }
                              />
                              <Button
                                className={panel.secondary}
                                aria-label={"提高" + a.label + "权重"}
                                disabled={n >= Number.MAX_SAFE_INTEGER}
                                onClick={() => setWeight(a.id, String(n + 1))}
                              >
                                ＋
                              </Button>
                            </View>
                          </View>
                        );
                      })}
                  </>
                )}
              </View>
            )}
          </View>
        </ScrollView>
        <View className={panel.footer}>
          <Text className={panel.count}>已选 {selected.length} 项</Text>
          <View className={panel.footerActions}>
            <Button className={panel.cancel} onClick={cancel}>
              取消
            </Button>
            <Button
              className={common.primaryButton + " " + panel.apply}
              disabled={!selected.length}
              onClick={() =>
                apply(
                  Object.fromEntries(
                    selected.map((id) => [
                      id,
                      weight(draft[id] ?? "", applied[id] ?? 1),
                    ]),
                  ),
                )
              }
            >
              应用目标
            </Button>
          </View>
        </View>
      </View>
    </View>
  );
}
