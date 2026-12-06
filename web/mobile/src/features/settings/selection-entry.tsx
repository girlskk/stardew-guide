import { Button, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { useMobilePreferences } from "../../platform/state";
import { catalogueContentPacks } from "../../platform/catalogue-counts";
import { isSettingsEventSelected, settingsEvents } from "./events";
import styles from "./settings.module.scss";

type SelectionRoute = "/pages/mods/index" | "/pages/events/index";

function openSelection(route: SelectionRoute) {
  void Taro.navigateTo({ url: route }).catch(() => {
    void Taro.showToast({ title: "暂时无法打开，请重试", icon: "none" });
  });
}

export function ModSelectionEntry({
  selectedMods,
  summary = false,
}: {
  selectedMods: readonly string[];
  summary?: boolean;
}) {
  const packs = catalogueContentPacks.filter((pack) => pack.id !== "V");
  const selected = packs.filter((pack) => selectedMods.includes(pack.id));
  const route = "/pages/mods/index";
  if (summary) {
    const shown = selected.length > 3 ? selected.slice(0, 2) : selected;
    const names = ["原版", ...shown.map((pack) => pack.id)].join(" · ");
    return (
      <SelectionSummary
        title="Mod"
        route={route}
        value={
          selected.length > shown.length
            ? `${names} 等 ${selected.length} 个 Mod`
            : names
        }
      />
    );
  }
  return (
    <Button
      className={styles.selectionEntry}
      aria-label="选择 Mod"
      onClick={() => openSelection(route)}
    >
      <Text className={styles.selectionTag} data-selection-id="V">
        原版
      </Text>
      {selected.map((pack) => (
        <Text
          className={styles.selectionTag}
          data-selection-id={pack.id}
          key={pack.id}
        >
          {pack.id}
        </Text>
      ))}
      {(!packs.length || selected.length < packs.length) && (
        <Text className={styles.add} aria-hidden>
          +
        </Text>
      )}
    </Button>
  );
}

export function EventSelectionSummary() {
  const preferences = useMobilePreferences();
  const selected = settingsEvents.filter((event) =>
    isSettingsEventSelected(event, preferences),
  );
  const listed = selected
    .slice(0, 2)
    .map((event) => event.summaryLabel)
    .join("、");
  const value =
    selected.length > 2
      ? `${listed}等 ${selected.length} 项`
      : listed || "未选择";
  const waiting = selected.filter(
    (event) =>
      event.requiredMod &&
      !preferences.selectedMods.includes(event.requiredMod),
  );
  const [firstWaiting] = waiting;
  const note =
    waiting.length > 1
      ? `${waiting.length} 项所需 Mod 未启用`
      : firstWaiting &&
        `${firstWaiting.summaryLabel}需启用 ${firstWaiting.requiredMod}`;
  return (
    <SelectionSummary
      title="事件"
      route="/pages/events/index"
      value={value}
      note={note}
    />
  );
}

function SelectionSummary({
  title,
  route,
  value,
  note,
}: {
  title: "Mod" | "事件";
  route: SelectionRoute;
  value: string;
  note?: string | undefined;
}) {
  const entry = title === "Mod" ? "mod" : "event";
  const summaryId = `settings-${entry}-summary`;
  const noteId = `settings-${entry}-note`;
  return (
    <Button
      className={styles.summaryEntry}
      data-settings-entry={entry}
      aria-label={title === "Mod" ? "选择 Mod" : "选择事件"}
      aria-describedby={note ? `${summaryId} ${noteId}` : summaryId}
      onClick={() => openSelection(route)}
    >
      <Text className={styles.summaryTitle}>{title}</Text>
      <View className={styles.summaryBody}>
        <Text
          id={summaryId}
          className={styles.summaryValue}
          data-selection-summary
        >
          {value}
        </Text>
        {note && (
          <Text id={noteId} className={styles.summaryNote} data-selection-note>
            {note}
          </Text>
        )}
      </View>
      <Text className={styles.summaryArrow} data-selection-arrow aria-hidden>
        ›
      </Text>
    </Button>
  );
}
