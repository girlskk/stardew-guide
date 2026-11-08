import { Button, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { Heading, Page, SectionTitle } from "../../ui/components";
import styles from "../../ui/mobile.module.scss";

export default function PlanningPage() {
  return (
    <Page>
      <Heading title="规划" subtitle="把查询到的资料，变成下一步计划。" />
      <SectionTitle title="手机规划功能尚未开放" />
      <View className={`${styles.card} ${styles.padded}`}>
        <Text className={styles.body}>
          鱼类图鉴已开放。可以查询捕获条件、出售价格和关联钓点，并用星标将常用鱼类置顶。
        </Text>
        <Text className={styles.body}>
          种植、加工、钓点收益、鱼塘等规划功能正在准备。
        </Text>
        <Button
          className={styles.primaryButton}
          onClick={() => {
            void Taro.switchTab({ url: "/pages/catalogue/index" });
          }}
        >
          浏览图鉴
        </Button>
      </View>
    </Page>
  );
}
