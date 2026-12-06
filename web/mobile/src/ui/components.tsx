import { Button, Image, Picker, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import type { PropsWithChildren, ReactNode } from "react";
import { assetUrl } from "../platform/asset-url";
import styles from "./mobile.module.scss";
import toolbarStyles from "./list-toolbar.module.scss";

export function modSelectionLabel(selectedMods: readonly string[]): string {
  return selectedMods.length ? `Mod · 已选 ${selectedMods.length} 项` : "原版";
}

export function Page({
  children,
  detail = false,
  className = "",
}: PropsWithChildren<{ detail?: boolean; className?: string }>) {
  return (
    <View className={`${styles.page} ${className}`}>
      {detail && <DetailBack />}
      {children}
    </View>
  );
}

export function DetailBack() {
  if (process.env.TARO_ENV !== "h5") {
    return null;
  }
  const back = () => {
    const action =
      Taro.getCurrentPages().length > 1
        ? Taro.navigateBack({ delta: 1 })
        : Taro.switchTab({ url: "/pages/catalogue/index" });
    void action.catch(() =>
      Taro.showToast({ title: "暂时无法返回，请重试", icon: "none" }),
    );
  };
  return (
    <Button className={styles.linkButton} aria-label="返回上页" onClick={back}>
      ← 返回
    </Button>
  );
}

export function Heading({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  const label = <Text className={styles.title}>{title}</Text>;
  return (
    <View>
      {action ? (
        <View className={styles.headingActions}>
          {label}
          {action}
        </View>
      ) : (
        label
      )}
      {subtitle && <Text className={styles.subtitle}>{subtitle}</Text>}
    </View>
  );
}

export function SettingsGearButton({
  id,
  label,
  onClick,
}: {
  id: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <Button
      id={id}
      className={styles.settingsButton}
      aria-label={label}
      onClick={onClick}
    >
      <Text aria-hidden>⚙︎</Text>
    </Button>
  );
}

export function SectionTitle({
  title,
  note,
}: {
  title: string;
  note?: string;
}) {
  return (
    <View className={styles.sectionHeading}>
      <Text className={styles.sectionTitle}>{title}</Text>
      {note && <Text className={styles.sectionNote}>{note}</Text>}
    </View>
  );
}

export function EmptyState({
  title,
  description,
  retry,
}: {
  title: string;
  description: string;
  retry?: () => void;
}) {
  return (
    <View className={`${styles.card} ${styles.empty}`}>
      <Text className={styles.emptyTitle}>{title}</Text>
      <Text>{description}</Text>
      {retry && (
        <Button className={styles.primaryButton} onClick={retry}>
          重新加载
        </Button>
      )}
    </View>
  );
}

export function Notice({ children }: PropsWithChildren) {
  return <View className={styles.notice}>{children}</View>;
}

export function ItemIcon({
  path,
  large = false,
  fit = "scaleToFill",
  imageSize = "default",
  artisanPackage,
}: {
  path: string | null;
  large?: boolean;
  fit?: "scaleToFill" | "aspectFit";
  imageSize?: "default" | "compact";
  artisanPackage?: "artisandetail" | "honey" | undefined;
}) {
  const url = assetUrl(path, artisanPackage);
  const heroClass =
    imageSize === "compact" ? styles.compactHeroImage : styles.heroImage;
  return (
    <View className={`${styles.iconFrame} ${large ? styles.heroIcon : ""}`}>
      {url ? (
        <Image
          src={url}
          mode={fit}
          className={`${styles.icon} ${large ? heroClass : ""}`}
        />
      ) : (
        <Text>?</Text>
      )}
    </View>
  );
}

export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  compact = false,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  compact?: boolean;
}) {
  const index = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  return (
    <Picker
      className={`${styles.picker} ${compact ? toolbarStyles.compactPicker : ""}`}
      mode="selector"
      range={options.map((option) => option.label)}
      value={index}
      onChange={(event) => {
        const selected = options[Number(event.detail.value)];
        if (selected) {
          onChange(selected.value);
        }
      }}
    >
      <View
        className={`${styles.select} ${compact ? toolbarStyles.compactSelect : ""}`}
        aria-label={label}
      >
        <Text className={compact ? toolbarStyles.choiceText : ""}>
          {options[index]?.label ?? label}
        </Text>
        <Text className={styles.selectArrow}>⌄</Text>
      </View>
    </Picker>
  );
}

export function Fact({
  label,
  children,
  singleLine,
}: {
  label: string;
  children: ReactNode;
  singleLine?: boolean;
}) {
  return (
    <View
      className={
        singleLine ? `${styles.fact} ${styles.factSingleLine}` : styles.fact
      }
    >
      <Text className={styles.factLabel}>{label}</Text>
      <View className={styles.factValue}>{children}</View>
    </View>
  );
}

export function PinButton({
  pinned,
  name,
  onClick,
}: {
  pinned: boolean;
  name: string;
  onClick: () => void;
}) {
  return (
    <Button
      className={`${styles.pin} ${pinned ? styles.pinned : ""}`}
      aria-label={`${pinned ? "取消置顶" : "置顶"}${name}`}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
    >
      {pinned ? "★" : "☆"}
    </Button>
  );
}

const detailPages = {
  fish: "/pages/fish",
  site: "/pages/site",
  crop: "/crop/pages/crop",
  seed: "/crop/pages/seed",
  forage: "/forage/pages/item",
  cooking: "/cooking/pages/item",
  monster: "/monsters/pages/item",
  equipment: "/equipment/pages/item",
  artisan: "/artisandetail/pages/item",
  honey: "/artisandetail/pages/honey",
  device: "/devices/pages/item",
  animal: "/animals/pages/animal",
  "animal-product": "/animals/pages/product",
  plant: "/plants/pages/plant",
  "plant-item": "/plants/pages/item",
} as const;

export function openDetail(kind: keyof typeof detailPages, id: string) {
  void Taro.navigateTo({
    url: `${detailPages[kind]}/index?id=${encodeURIComponent(id)}`,
  }).catch(() => {
    void Taro.showToast({ title: "暂时无法打开，请返回后重试", icon: "none" });
  });
}

export function openCookingIngredient(id: string) {
  void Taro.navigateTo({
    url: `/cooking/pages/ingredients/index?ingredientId=${encodeURIComponent(id)}`,
  }).catch(() => {
    void Taro.showToast({ title: "暂时无法打开，请返回后重试", icon: "none" });
  });
}

/** Taro 传入已编码的查询值，在路由入口解码一次。 */
export function decodeEntityParam(value: unknown): string {
  if (typeof value !== "string") {
    return "";
  }
  try {
    return decodeURIComponent(value);
  } catch {
    return "";
  }
}
