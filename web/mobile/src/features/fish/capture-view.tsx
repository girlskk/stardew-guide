import { Button, ScrollView, Text, View } from "@tarojs/components";
import type {
  FishingSite,
  Habitat,
  MobileFishProfile,
} from "../../../../core/domains/fish/contracts";
import { EmptyState, openDetail, SectionTitle } from "../../ui/components";
import { SeasonTags } from "../../ui/season-tags";
import { captureFacts, captureRuleGroups, presentCapture } from "./capture";
import styles from "../../ui/fish-capture.module.scss";
import common from "../../ui/mobile.module.scss";

function CaptureFacts({ habitat }: { habitat: Habitat }) {
  return (
    <View className={styles.facts}>
      {captureFacts(habitat).map((fact) => (
        <View
          className={styles.fact}
          role="group"
          aria-label={fact.label}
          key={fact.field}
        >
          <Text className={styles.factLabel}>{fact.label}</Text>
          <View className={styles.factValue}>
            {fact.field === "season" ? (
              <SeasonTags seasons={habitat.seasons} />
            ) : (
              fact.value
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

function RecordDetails({
  habitat,
  sites,
}: {
  habitat: Habitat;
  sites: ReadonlyMap<string, FishingSite>;
}) {
  return (
    <>
      {habitat.notes && <Text className={styles.notes}>{habitat.notes}</Text>}
      {habitat.siteIds.map((siteId) => {
        const site = sites.get(siteId);
        if (!site) {
          return null;
        }
        return (
          <Button
            key={siteId}
            className={styles.siteLink}
            aria-label={`查看${site.name}钓点`}
            onClick={() => openDetail("site", site.id)}
          >
            {site.name} →
          </Button>
        );
      })}
    </>
  );
}

export function FishCapture({
  habitats,
  profile,
}: {
  habitats: readonly Habitat[];
  profile: MobileFishProfile;
}) {
  const presentation = presentCapture(habitats);
  const sites = new Map(profile.sites.map((site) => [site.id, site]));
  return (
    <View className={styles.region} role="region" aria-label="捕获资料">
      <SectionTitle
        title="地点与捕获规则"
        note={`${presentation.locations.length} 处地点`}
      />
      {!habitats.length ? (
        <EmptyState
          title="暂无捕获记录"
          description="已保留这条鱼的资料，当前来源未提供可展示的捕获条件。"
        />
      ) : (
        <>
          <View
            className={styles.viewport}
            role="region"
            aria-label="地点捕获规则"
          >
            <ScrollView
              className={styles.scroller}
              scrollX
              enhanced
              showScrollbar={false}
              data-capture-scroll="locations"
            >
              {presentation.locations.map((location) => {
                const ruleGroups = captureRuleGroups(location.habitats);
                return (
                  <View
                    className={[
                      common.card,
                      styles.card,
                      presentation.locations.length === 1
                        ? styles.singleCard
                        : "",
                    ].join(" ")}
                    role="group"
                    aria-label={`捕获地点：${location.name}`}
                    data-location-id={location.id}
                    key={location.id}
                  >
                    <Text className={styles.location}>{location.name}</Text>
                    {ruleGroups.map(([habitat, ...equivalent], index) => {
                      const special = habitat.context.specialReasons.length > 0;
                      return (
                        <View
                          className={styles.record}
                          role="group"
                          aria-label="捕获规则"
                          data-habitat-id={habitat.id}
                          data-native-rule-count={1 + equivalent.length}
                          data-rule-kind={special ? "special" : "general"}
                          key={habitat.id}
                        >
                          <View className={styles.recordHeading}>
                            <Text
                              className={`${styles.badge} ${special ? styles.special : styles.general}`}
                            >
                              {special ? "特殊" : "通用"}
                            </Text>
                            {ruleGroups.length > 1 && (
                              <Text className={styles.ruleNumber}>
                                规则 {index + 1}
                              </Text>
                            )}
                          </View>
                          <CaptureFacts habitat={habitat} />
                          <RecordDetails habitat={habitat} sites={sites} />
                        </View>
                      );
                    })}
                  </View>
                );
              })}
            </ScrollView>
          </View>
        </>
      )}
    </View>
  );
}
