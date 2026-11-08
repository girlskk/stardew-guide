import { Button, Image, Picker, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import type { PropsWithChildren, ReactNode } from "react";
import { assetUrl } from "../platform/data";
import styles from "./mobile.module.scss";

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
  if (process.env.TARO_ENV !== "h5") return null;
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
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <View>
      <Text className={styles.title}>{title}</Text>
      {subtitle && <Text className={styles.subtitle}>{subtitle}</Text>}
    </View>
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
}: {
  path: string | null;
  large?: boolean;
  fit?: "scaleToFill" | "aspectFit";
}) {
  const url = assetUrl(path);
  return (
    <View className={`${styles.iconFrame} ${large ? styles.heroIcon : ""}`}>
      {url ? (
        <Image
          src={url}
          mode={fit}
          className={`${styles.icon} ${large ? styles.heroImage : ""}`}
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
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const index = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  return (
    <Picker
      className={styles.picker}
      mode="selector"
      range={options.map((option) => option.label)}
      value={index}
      onChange={(event) => {
        const selected = options[Number(event.detail.value)];
        if (selected) onChange(selected.value);
      }}
    >
      <View className={styles.select} aria-label={label}>
        <Text>{options[index]?.label ?? label}</Text>
        <Text className={styles.selectArrow}>⌄</Text>
      </View>
    </Picker>
  );
}

export function Fact({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <View className={styles.fact}>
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

export function openDetail(
  kind:
    | "fish"
    | "site"
    | "crop"
    | "seed"
    | "forage"
    | "equipment"
    | "artisan"
    | "honey"
    | "device"
    | "animal"
    | "animal-product"
    | "plant"
    | "plant-item",
  id: string,
) {
  void Taro.navigateTo({
    url:
      kind === "honey"
        ? `/artisan/pages/honey/index?id=${encodeURIComponent(id)}`
        : kind === "plant" || kind === "plant-item"
          ? `/plants/pages/${kind === "plant" ? "plant" : "item"}/index?id=${encodeURIComponent(id)}`
          : kind === "animal" || kind === "animal-product"
            ? `/animals/pages/${kind === "animal" ? "animal" : "product"}/index?id=${encodeURIComponent(id)}`
            : kind === "device"
              ? `/devices/pages/item/index?id=${encodeURIComponent(id)}`
              : kind === "forage" || kind === "equipment" || kind === "artisan"
                ? `/${kind}/pages/item/index?id=${encodeURIComponent(id)}`
                : `${kind === "crop" || kind === "seed" ? "/crop" : ""}/pages/${kind}/index?id=${encodeURIComponent(id)}`,
  }).catch(() => {
    void Taro.showToast({ title: "暂时无法打开，请返回后重试", icon: "none" });
  });
}

/** Taro forwards encoded query values; decode once at the route boundary. */
export function decodeEntityParam(value: unknown): string {
  if (typeof value !== "string") return "";
  try {
    return decodeURIComponent(value);
  } catch {
    return "";
  }
}
