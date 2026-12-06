import type { ReactNode } from "react";
import { EmptyState, Heading, Page } from "../ui/components";
import { PlanningSettingsButton } from "../features/planning/settings-button";
import { useMobilePreferences } from "../platform/state";
import { useWaters } from "./data";
import type { WaterProfile } from "../../../core/domains/fish/water-planning";
import type { Preferences } from "../platform/preferences";

export function WaterFrame({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: (profile: WaterProfile, preferences: Preferences) => ReactNode;
}) {
  const preferences = useMobilePreferences();
  const { data, error, retry } = useWaters();
  return (
    <Page detail>
      <Heading
        title={title}
        subtitle={subtitle}
        action={<PlanningSettingsButton />}
      />
      {error ? (
        <EmptyState
          title="规划资料加载失败"
          description={String(error)}
          retry={retry}
        />
      ) : !data ? (
        <EmptyState
          title="正在读取规划资料"
          description="正在准备鱼类、钓点和鱼塘规则。"
        />
      ) : (
        children(
          data.profiles[preferences.selectedMods.length ? "modded" : "vanilla"],
          preferences,
        )
      )}
    </Page>
  );
}
