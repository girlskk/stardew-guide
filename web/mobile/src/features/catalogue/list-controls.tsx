import { useState, type ReactNode } from "react";
import { View } from "@tarojs/components";
import {
  PlanningConditionPanel,
  PlanningConditionTrigger,
} from "../planning/condition-panel";
import filters from "../planning/filter-group.module.scss";
import { PlanningResultToolbar } from "../planning/results";

export function CatalogueResultToolbar({
  count,
  sortControl,
}: {
  count: number;
  sortControl?: ReactNode;
}) {
  return (
    <View data-catalogue-results="true">
      <PlanningResultToolbar count={count} sortControl={sortControl} />
    </View>
  );
}

export function CatalogueFilterPanel<T extends object>({
  id,
  value,
  defaults,
  onApply,
  children,
}: {
  id: string;
  value: T;
  defaults: T;
  onApply: (value: T) => void;
  children: (draft: T, update: (patch: Partial<T>) => void) => ReactNode;
}) {
  const [draft, setDraft] = useState<T | null>(null);
  const restricted = (Object.keys(defaults) as (keyof T)[]).filter(
    (key) => value[key] !== defaults[key],
  ).length;
  const close = () => setDraft(null);
  return (
    <>
      <PlanningConditionTrigger
        id={id}
        label="其他筛选"
        summary={restricted ? `已筛 ${restricted} 组` : "全部"}
        open={draft !== null}
        onClick={() => setDraft(value)}
      />
      {draft !== null && (
        <PlanningConditionPanel
          id={id + "-panel"}
          title="其他筛选"
          className={filters.filterPanel}
          onCancel={close}
          onReset={() => setDraft(defaults)}
          onApply={() => {
            onApply(draft);
            close();
          }}
        >
          {children(draft, (patch) =>
            setDraft((current) =>
              current ? { ...current, ...patch } : current,
            ),
          )}
        </PlanningConditionPanel>
      )}
    </>
  );
}
