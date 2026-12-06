import { Button, Image, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { assetUrl } from "../../platform/asset-url";
import { Heading, Page, SectionTitle } from "../../ui/components";
import styles from "../../ui/mobile.module.scss";
import planning from "./planning.module.scss";

const groups = [
  {
    label: "种植",
    items: [
      [
        "种植规划",
        "按播种日期比较收获次数和种植收益",
        "seeds",
        "/planting/pages/calendar/index",
      ],
      [
        "果树与灌木",
        "按地点比较果树与灌木的直卖和加工利润",
        "trees",
        "/planting/pages/woody/index",
      ],
      [
        "换季保肥",
        "查哪些作物能跨季保留耕地肥料",
        "crops",
        "/planting/pages/transition/index",
      ],
    ],
  },
  {
    label: "加工",
    items: [
      [
        "作物加工路线",
        "作物如何加工最赚钱",
        "artisan-goods",
        "/processingplan/pages/routes/index",
      ],
      [
        "畜产品加工路线",
        "畜产品如何加工最赚钱",
        "animal-products",
        "/processingplan/pages/animal/index",
      ],
      [
        "蜂房花蜜",
        "比较蜜源花卉的蜂蜜售价和蜂房日均收益",
        "honey",
        "/planting/pages/honey/index",
      ],
      [
        "木桶陈酿",
        "比较陈酿的额外增值和木桶占用",
        "devices",
        "/planting/pages/aging/index",
      ],
    ],
  },
  {
    label: "水域",
    items: [
      [
        "钓点收益",
        "比较当前天气、时段和钓具的鱼获价值",
        "sites",
        "/waters/pages/sites/index",
      ],
      [
        "熏鱼比较",
        "按鱼获品质和煤价查看加工增值",
        "fish",
        "/waters/pages/smoking/index",
      ],
      [
        "鱼塘赚钱",
        "比较养哪些鱼的每日收益更高",
        "fish",
        "/waters/pages/pond/index",
      ],
      [
        "鱼塘得材料",
        "查询目标材料由哪些鱼产出",
        "fish",
        "/waters/pages/pond-materials/index",
      ],
    ],
  },
  {
    label: "饲养与搭配",
    items: [
      [
        "动物饲养",
        "比较饲养净收益、畜产品路线与史莱姆压蛋",
        "animals",
        "/livestock/pages/farm/index",
      ],
      [
        "料理搭配",
        "查看料理同时生效的增益与持续时间",
        "cooking",
        "/meals/pages/pairing/index",
      ],
      [
        "恢复性价比",
        "比较每百金币和每份食物的回血、回能量",
        "cooking",
        "/meals/pages/recovery/index",
      ],
      [
        "装备比较",
        "并排查看同类装备的属性与效果",
        "equipment",
        "/equipment/pages/compare/index",
      ],
    ],
  },
] as const;

function open(url: string) {
  void Taro.navigateTo({ url }).catch(() =>
    Taro.showToast({ title: "暂时无法打开，请重试", icon: "none" }),
  );
}

export default function PlanningPage() {
  return (
    <Page>
      <Heading title="规划" />
      {groups.map(({ label, items }) => (
        <View key={label}>
          <SectionTitle title={label} />
          <View className={planning.entries}>
            {items.map(([title, description, icon, route]) => (
              <Button
                key={route}
                className={`${styles.card} ${planning.entry}`}
                aria-label={title}
                onClick={() => open(route)}
              >
                <View className={styles.iconFrame}>
                  <Image
                    className={styles.icon}
                    src={assetUrl(`ui/catalogue/${icon}.png`) ?? ""}
                    mode="aspectFit"
                    aria-hidden="true"
                  />
                </View>
                <View className={planning.copy}>
                  <Text className={styles.fishName}>{title}</Text>
                  <Text className={planning.description}>{description}</Text>
                </View>
                <Text className={styles.selectArrow} aria-hidden="true">
                  ›
                </Text>
              </Button>
            ))}
          </View>
        </View>
      ))}
    </Page>
  );
}
