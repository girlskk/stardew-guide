import { Text, View } from "@tarojs/components";
import type { ReactNode } from "react";
import { SectionTitle } from "./components";
import common from "./mobile.module.scss";
import styles from "./acquisition.module.scss";

type DataAttributes = Record<`data-${string}`, string>;

export interface AcquisitionGroup {
  id: string;
  label: string;
  attributes?: DataAttributes;
  entries: readonly {
    id: string;
    cost?: string | null;
    notes?: readonly string[];
    action?: ReactNode;
    attributes?: DataAttributes;
  }[];
}

export function AcquisitionSection({
  groups,
  label = "获取渠道",
  empty = "当前资料尚未明确获取方式。",
}: {
  groups: readonly AcquisitionGroup[];
  label?: string;
  empty?: string;
}) {
  return (
    <>
      <SectionTitle title="获取方式" />
      <View className={common.card} role="list" aria-label={label}>
        {groups.map((group) => (
          <View key={group.id} className={styles.group} {...group.attributes}>
            <Text className={styles.channel}>{group.label}</Text>
            {group.entries.map((entry) => (
              <View
                key={entry.id}
                className={styles.entry}
                role="listitem"
                {...entry.attributes}
              >
                {entry.notes?.length || entry.action ? (
                  <View
                    className={styles.notes}
                    data-acquisition-column="notes"
                  >
                    {entry.notes?.map((note, index) => (
                      <Text className={styles.note} key={index}>
                        {note}
                      </Text>
                    ))}
                    {entry.action}
                  </View>
                ) : null}
                {entry.cost && (
                  <Text className={styles.cost} data-acquisition-column="cost">
                    {entry.cost}
                  </Text>
                )}
              </View>
            ))}
          </View>
        ))}
        {!groups.length && (
          <View className={common.padded}>
            <Text className={common.muted}>{empty}</Text>
          </View>
        )}
      </View>
    </>
  );
}
