import { Text, View } from "@tarojs/components";
import type { ReactNode } from "react";
import styles from "./mobile.module.scss";
import layout from "./result-toolbar.module.scss";

export function ResultToolbar({
  count,
  sortControl,
  viewControl,
}: {
  count: number;
  sortControl?: ReactNode;
  viewControl?: ReactNode;
}) {
  return (
    <View className={layout.toolbar}>
      <Text className={styles.muted} data-planning-result-count="true">
        共 {count} 条结果
      </Text>
      {sortControl}
      {viewControl && <View className={layout.end}>{viewControl}</View>}
    </View>
  );
}
