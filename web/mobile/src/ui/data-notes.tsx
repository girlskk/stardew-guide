import { Button, Text, View } from "@tarojs/components";
import { useState } from "react";
import styles from "./data-notes.module.scss";

export function DataNotes({
  code,
  notes = [],
}: {
  code?: string;
  notes?: readonly string[];
}) {
  const [expanded, setExpanded] = useState(false);
  if (!code && !notes.length) {
    return null;
  }
  return (
    <View className={styles.notes}>
      <Button
        className={styles.toggle}
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        <Text>资料信息</Text>
        <Text aria-hidden>{expanded ? "−" : "+"}</Text>
      </Button>
      {expanded && (
        <View className={styles.content}>
          {code && <Text className={styles.note}>原生 ID · {code}</Text>}
          {notes.map((note, index) => (
            <Text className={styles.note} key={index}>
              {note}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}
