import { Button, Input, ScrollView, Text, View } from "@tarojs/components";
import { useDidHide } from "@tarojs/taro";
import { useEffect, useState } from "react";
import common from "../../ui/mobile.module.scss";
import styles from "./processing-selection.module.scss";

type ProcessingOption = { id: string; label: string; searchText?: string };
type ProcessingGroup = {
  id: string;
  label: string;
  options: readonly ProcessingOption[];
};
type Preset = { id: string; label: string; ids: readonly string[] };
type Props = {
  title: string;
  groups: readonly ProcessingGroup[];
  selected: readonly string[];
  onApply: (ids: readonly string[]) => void;
  description: string;
  emptySummary: string;
  presets?: readonly Preset[];
  scopeKey?: string;
};

export function ProcessingSelection(props: Props) {
  const options = props.groups.flatMap((group) => group.options);
  const selected = new Set(props.selected);
  const applied = options.filter((option) => selected.has(option.id));
  return (
    <SelectionSession
      key={JSON.stringify([
        props.scopeKey,
        options.map((option) => option.id),
        applied.map((option) => option.id),
      ])}
      {...props}
      options={options}
      applied={applied}
    />
  );
}

function SelectionSession({
  title,
  groups,
  options,
  applied,
  onApply,
  description,
  emptySummary,
  presets = [],
}: Props & {
  options: readonly ProcessingOption[];
  applied: readonly ProcessingOption[];
}) {
  const [open, setOpen] = useState(false);
  useDidHide(() => setOpen(false));
  const appliedNames = applied.slice(0, 2).map((option) => option.label);
  if (applied.length > 2) {
    appliedNames.push(`另 ${applied.length - 2} 项`);
  }
  const summary = applied.length ? appliedNames.join("、") : emptySummary;

  return (
    <View className={styles.control}>
      <Button
        className={styles.trigger}
        aria-label={`${title}，${summary}，已选 ${applied.length}／${options.length}`}
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <View className={styles.triggerLabel}>
          <Text className={styles.title}>{title}</Text>
          <Text className={styles.summary}>{summary}</Text>
        </View>
        <Text className={styles.triggerCount} aria-hidden>
          {applied.length}／{options.length} ›
        </Text>
      </Button>
      {open && (
        <SelectionPanel
          title={title}
          description={description}
          groups={groups}
          options={options}
          applied={applied}
          presets={presets}
          cancel={() => setOpen(false)}
          apply={(ids) => {
            setOpen(false);
            onApply(ids);
          }}
        />
      )}
    </View>
  );
}

function SelectionPanel({
  title,
  description,
  groups,
  options,
  applied,
  presets,
  cancel,
  apply,
}: {
  title: string;
  description: string;
  groups: readonly ProcessingGroup[];
  options: readonly ProcessingOption[];
  applied: readonly ProcessingOption[];
  presets: readonly Preset[];
  cancel: () => void;
  apply: (ids: readonly string[]) => void;
}) {
  const [draft, setDraft] = useState(
    () => new Set(applied.map((option) => option.id)),
  );
  const [search, setSearch] = useState("");
  const [selectedOnly, setSelectedOnly] = useState(false);
  const query = search.trim().toLocaleLowerCase();
  const visibleGroups = groups
    .map((group) => ({
      ...group,
      options: group.options.filter(
        (option) =>
          (!selectedOnly || draft.has(option.id)) &&
          `${option.label} ${option.searchText ?? ""}`
            .toLocaleLowerCase()
            .includes(query),
      ),
    }))
    .filter((group) => group.options.length);
  const visibleSelected = visibleGroups.reduce(
    (count, group) =>
      count + group.options.filter((option) => draft.has(option.id)).length,
    0,
  );
  const unchanged =
    draft.size === applied.length &&
    applied.every((option) => draft.has(option.id));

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

  function choose(ids: readonly string[]) {
    setDraft(
      new Set(
        options
          .filter((option) => ids.includes(option.id))
          .map((option) => option.id),
      ),
    );
  }

  function toggle(id: string) {
    setDraft((current) => {
      const next = new Set(current);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  }

  return (
    <View className={styles.layer}>
      <View className={styles.backdrop} onClick={cancel} />
      <View
        className={styles.panel}
        role="dialog"
        aria-label={title}
        aria-modal
      >
        <View className={styles.header}>
          <Text className={styles.heading}>{title}</Text>
          <Text className={styles.description}>{description}</Text>
          <View className={styles.search}>
            <Input
              className={`${common.searchInput} ${styles.searchField}`}
              placeholder="搜索设备或路线"
              aria-label="搜索设备或路线"
              value={search}
              onInput={(event) => setSearch(event.detail.value)}
            />
            <Button
              className={
                selectedOnly
                  ? `${styles.secondary} ${styles.selected}`
                  : styles.secondary
              }
              aria-pressed={selectedOnly}
              onClick={() => setSelectedOnly(!selectedOnly)}
            >
              只看已选
            </Button>
          </View>
        </View>
        <ScrollView className={styles.list} scrollY>
          <View className={styles.items}>
            <View className={styles.actions}>
              <Button
                className={styles.secondary}
                onClick={() => choose(options.map((option) => option.id))}
              >
                全选
              </Button>
              {presets.map((preset) => (
                <Button
                  key={preset.id}
                  className={styles.secondary}
                  onClick={() => choose(preset.ids)}
                >
                  {preset.label}
                </Button>
              ))}
              <Button className={styles.secondary} onClick={() => choose([])}>
                清空
              </Button>
            </View>
            {visibleGroups.map((group) => (
              <View
                key={group.id}
                className={styles.group}
                role="group"
                aria-label={group.label}
              >
                <Text className={styles.groupLabel}>{group.label}</Text>
                {group.options.map((option) => (
                  <Button
                    key={option.id}
                    className={
                      draft.has(option.id)
                        ? `${styles.option} ${styles.selected}`
                        : styles.option
                    }
                    aria-label={option.label}
                    aria-pressed={draft.has(option.id)}
                    onClick={() => toggle(option.id)}
                  >
                    <Text className={styles.optionLabel}>{option.label}</Text>
                    <Text className={styles.checkbox} aria-hidden>
                      {draft.has(option.id) ? "✓" : ""}
                    </Text>
                  </Button>
                ))}
              </View>
            ))}
            {!visibleGroups.length && (
              <Text className={styles.empty}>
                {!options.length
                  ? "当前没有可选项"
                  : !search && selectedOnly
                    ? "尚未选择任何项"
                    : "没有匹配的选项"}
              </Text>
            )}
          </View>
        </ScrollView>
        <View className={styles.footer}>
          <Text className={styles.count} aria-live="polite">
            已选 {draft.size}／{options.length}
            {visibleSelected < draft.size &&
              `（${draft.size - visibleSelected} 项被筛选隐藏）`}
          </Text>
          <View className={styles.footerActions}>
            <Button className={styles.cancel} onClick={cancel}>
              取消
            </Button>
            <Button
              className={`${common.primaryButton} ${styles.apply}`}
              disabled={unchanged}
              onClick={() =>
                apply(
                  options
                    .filter((option) => draft.has(option.id))
                    .map((option) => option.id),
                )
              }
            >
              应用
            </Button>
          </View>
        </View>
      </View>
    </View>
  );
}
