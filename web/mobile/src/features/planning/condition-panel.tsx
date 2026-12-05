import { Button, ScrollView, Text, View } from "@tarojs/components";
import { useDidHide } from "@tarojs/taro";
import { Children, useEffect, type PropsWithChildren } from "react";
import common from "../../ui/mobile.module.scss";
import layout from "./condition-panel.module.scss";
import sheet from "./processing-selection.module.scss";

export function PlanningConditionRow({ children }: PropsWithChildren) {
  const single = Children.toArray(children).length === 1;
  return (
    <View className={single ? `${layout.row} ${layout.single}` : layout.row}>
      {children}
    </View>
  );
}

export function PlanningConditionTrigger({
  id,
  label,
  summary,
  open,
  onClick,
}: {
  id: string;
  label: string;
  summary?: string;
  open: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      id={id}
      className={`${common.select} ${layout.trigger}`}
      aria-label={label}
      aria-expanded={open}
      onClick={onClick}
    >
      <Text className={layout.title}>{label}</Text>
      <View className={layout.caption}>
        {summary && <Text className={layout.summary}>{summary}</Text>}
        <Text className={common.selectArrow} aria-hidden>
          ⌄
        </Text>
      </View>
    </Button>
  );
}

export function PlanningConditionPanel({
  id,
  title,
  onCancel,
  onApply,
  onReset,
  applyDisabled = false,
  compact = false,
  className = "",
  children,
}: PropsWithChildren<{
  id: string;
  title: string;
  onCancel: () => void;
  onApply: () => void;
  onReset?: () => void;
  applyDisabled?: boolean;
  compact?: boolean;
  className?: string;
}>) {
  useDidHide(onCancel);

  useEffect(() => {
    if (process.env.TARO_ENV !== "h5") {
      return;
    }
    const root = document.documentElement;
    const previous = root.style.overflowY;
    root.style.overflowY = "hidden";

    function dismiss(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onCancel();
      }
    }

    document.addEventListener("keydown", dismiss);
    return () => {
      root.style.overflowY = previous;
      document.removeEventListener("keydown", dismiss);
    };
  }, [onCancel]);

  return (
    <View className={sheet.layer}>
      <View className={sheet.backdrop} onClick={onCancel} catchMove />
      <View
        id={id}
        className={`${sheet.panel} ${compact ? layout.compact : ""} ${className}`}
        role="dialog"
        aria-label={title}
        aria-modal
      >
        <View className={sheet.header}>
          <Text className={sheet.heading}>{title}</Text>
        </View>
        <ScrollView className={sheet.list} scrollY>
          <View className={sheet.items}>{children}</View>
        </ScrollView>
        <View className={sheet.footer}>
          <View className={sheet.footerActions}>
            {onReset && (
              <Button className={sheet.secondary} onClick={onReset}>
                重置
              </Button>
            )}
            <Button className={sheet.cancel} onClick={onCancel}>
              取消
            </Button>
            <Button
              className={`${common.primaryButton} ${sheet.apply}`}
              disabled={applyDisabled}
              onClick={onApply}
            >
              应用
            </Button>
          </View>
        </View>
      </View>
    </View>
  );
}
