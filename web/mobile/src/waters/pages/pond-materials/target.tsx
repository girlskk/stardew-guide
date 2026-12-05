import { Button, Input, ScrollView, Text, View } from "@tarojs/components";
import { useDidHide } from "@tarojs/taro";
import { useEffect, useState } from "react";
import type { PondMaterialTarget } from "../../../../../core/domains/fish/water-planning";
import sheet from "../../../features/planning/processing-selection.module.scss";
import common from "../../../ui/mobile.module.scss";
import layout from "./target.module.scss";

export const targetScopes = [
  { id: "special", name: "特殊材料" },
  { id: "all", name: "全部产物" },
  { id: "roe", name: "鱼卵" },
] as const;

interface Props {
  targets: readonly PondMaterialTarget[];
  value: string;
  onChange: (id: string) => void;
}

export function MaterialTarget({ targets, value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  useDidHide(() => setOpen(false));
  const selected =
    targetScopes.find((s) => s.id === value) ??
    targets.find((s) => s.id === value);
  return (
    <>
      <Button
        id="pond-material-target"
        className={sheet.trigger}
        aria-label="目标产物"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <Text className={sheet.title}>{selected?.name ?? "选择目标产物"}</Text>
        <Text className={common.selectArrow} aria-hidden>
          ›
        </Text>
      </Button>
      {open && (
        <TargetPanel
          targets={targets}
          value={value}
          close={() => setOpen(false)}
          onChange={(id) => {
            onChange(id);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

function TargetPanel({
  targets,
  value,
  onChange,
  close,
}: Props & { close: () => void }) {
  const [search, setSearch] = useState("");
  const needle = search.trim().toLocaleLowerCase();
  const matches = targets.filter(
    (t) =>
      !needle ||
      t.name.toLocaleLowerCase().includes(needle) ||
      t.id.toLocaleLowerCase().includes(needle),
  );
  useEffect(() => {
    if (process.env.TARO_ENV !== "h5") {
      return;
    }
    const root = document.documentElement;
    const previous = root.style.overflowY;
    root.style.overflowY = "hidden";
    return () => {
      root.style.overflowY = previous;
    };
  }, []);
  const option = (item: { id: string; name: string }) => (
    <Button
      key={item.id}
      data-pond-target-id={item.id}
      className={layout.option + (item.id === value ? " " + layout.chosen : "")}
      aria-pressed={item.id === value}
      aria-label={item.name}
      onClick={() => onChange(item.id)}
    >
      {item.name}
    </Button>
  );
  return (
    <View className={sheet.layer}>
      <View className={sheet.backdrop} onClick={close} catchMove />
      <View
        className={sheet.panel}
        role="dialog"
        aria-modal
        aria-label="选择目标产物"
      >
        <View className={sheet.header}>
          <View className={layout.heading}>
            <Text className={sheet.heading}>目标产物</Text>
            <Button
              id="pond-target-close"
              className={common.linkButton}
              aria-label="关闭目标产物"
              onClick={close}
            >
              关闭
            </Button>
          </View>
          <View className={sheet.search}>
            <Input
              id="pond-material-search"
              className={common.searchInput + " " + sheet.searchField}
              type="text"
              value={search}
              placeholder="搜索目标材料"
              aria-label="搜索目标材料"
              onInput={(e) => setSearch(e.detail.value)}
            />
            {search && (
              <Button
                className={common.clearButton}
                aria-label="清空材料搜索"
                onClick={() => setSearch("")}
              >
                ×
              </Button>
            )}
          </View>
        </View>
        <ScrollView key={needle} className={sheet.list} scrollY>
          <View className={layout.items}>
            {!needle && (
              <View id="pond-target-scopes" className={layout.choices}>
                {targetScopes.map(option)}
              </View>
            )}
            {([true, false] as const).map((priority) => {
              const items = matches.filter((t) => t.priority === priority);
              if (!items.length) {
                return null;
              }
              const key = priority ? "priority" : "other";
              const label = priority ? "重要材料" : "其他材料";
              return (
                <View
                  key={key}
                  id={"pond-target-" + key}
                  role="group"
                  aria-label={label}
                  data-pond-target-section={key}
                >
                  <Text className={sheet.groupLabel}>{label}</Text>
                  <View className={layout.choices}>{items.map(option)}</View>
                </View>
              );
            })}
            {matches.length === 0 && (
              <Text className={sheet.empty}>
                {needle ? "没有匹配的材料" : "当前来源没有特殊材料"}
              </Text>
            )}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}
