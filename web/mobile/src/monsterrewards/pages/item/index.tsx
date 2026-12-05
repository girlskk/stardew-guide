import { View } from "@tarojs/components";
import { useRouter } from "@tarojs/taro";
import { useMemo } from "react";
import { selectMonsterRewardDetail } from "../../../../../core/domains/monsters/rewards";
import { useMobile } from "../../../platform/state";
import {
  decodeEntityParam,
  EmptyState,
  Heading,
  Page,
} from "../../../ui/components";
import { MonsterDropGroups } from "../../../ui/monster-drop-details";
import styles from "../../../ui/monsters.module.scss";
import { useMonsterRewardData } from "../../data";

export default function MonsterRewardPage() {
  const { params } = useRouter();
  const {
    preferences: { selectedMods },
  } = useMobile();
  const { data, loading, error, retry } = useMonsterRewardData();
  const id = decodeEntityParam(params.id);
  const reward = useMemo(
    () => (data ? selectMonsterRewardDetail(data, selectedMods, id) : null),
    [data, id, selectedMods],
  );

  return (
    <Page detail>
      <View data-monster-reward-id={reward?.monster.id}>
        <Heading title="通用掉落奖励" subtitle={reward?.monster.name ?? ""} />
        <View className={styles.rewardBody}>
          {error ? (
            <EmptyState
              title="通用掉落奖励加载失败"
              description={error}
              retry={retry}
            />
          ) : loading ? (
            <EmptyState
              title="正在读取通用掉落奖励"
              description="正在查询适用于当前怪物的规则。"
            />
          ) : reward && reward.groups.length > 0 ? (
            <MonsterDropGroups
              key={reward.monster.id}
              groups={reward.groups}
              locations={
                new Map(reward.locations.map(({ id, label }) => [id, label]))
              }
              label="通用掉落规则"
            />
          ) : (
            <EmptyState
              title="当前没有可查看的通用掉落奖励"
              description="可返回详情，或检查所选 Mod。"
            />
          )}
        </View>
      </View>
    </Page>
  );
}
