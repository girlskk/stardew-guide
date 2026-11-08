import { Button, Text } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { useMobile } from "../../platform/state";
import styles from "./settings.module.scss";

interface SelectionTag {
  readonly id: string;
  readonly label: string;
}

/** Catalogue and My share the same current native Mod selection and entry. */
export function ModSelectionEntry() {
  const { data, preferences } = useMobile();
  const packs =
    data?.profiles.modded.contentPacks.filter((pack) => pack.id !== "V") ?? [];
  const selected = packs.filter((pack) =>
    preferences.selectedMods.includes(pack.id),
  );
  return (
    <SelectionEntry
      label="选择 Mod"
      route="/pages/mods/index"
      tags={[
        { id: "V", label: "原版" },
        ...selected.map((pack) => ({ id: pack.id, label: pack.id })),
      ]}
      showAdd={!packs.length || selected.length < packs.length}
    />
  );
}

/** The complete selected group stays editable after the final item is selected. */
export function SelectionEntry({
  label,
  route,
  tags,
  showAdd,
}: {
  label: string;
  route: "/pages/mods/index" | "/pages/events/index";
  tags: readonly SelectionTag[];
  showAdd: boolean;
}) {
  return (
    <Button
      className={styles.selectionEntry}
      aria-label={label}
      onClick={() => {
        void Taro.navigateTo({ url: route }).catch(() => {
          void Taro.showToast({ title: "暂时无法打开，请重试", icon: "none" });
        });
      }}
    >
      {tags.length ? (
        tags.map((tag) => (
          <Text
            key={tag.id}
            className={styles.selectionTag}
            data-selection-id={tag.id}
          >
            {tag.label}
          </Text>
        ))
      ) : (
        <Text className={styles.emptySelection}>未选择</Text>
      )}
      {showAdd && (
        <Text className={styles.add} aria-hidden>
          +
        </Text>
      )}
    </Button>
  );
}
