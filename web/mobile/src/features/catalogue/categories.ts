export interface CatalogueCategory {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly route?:
    | "/crop/pages/crops/index"
    | "/crop/pages/seeds/index"
    | "/cooking/pages/list/index"
    | "/monsters/pages/list/index"
    | "/forage/pages/list/index"
    | "/equipment/pages/list/index"
    | "/artisan/pages/list/index"
    | "/honey/pages/list/index"
    | "/devices/pages/list/index"
    | "/animals/pages/list/index"
    | "/animals/pages/products/index"
    | "/equipment/pages/trinkets/index"
    | `/plants/pages/list/index?kind=${"flower" | "tree" | "bush"}`
    | "/pages/fish-list/index"
    | "/pages/sites/index";
}

interface CatalogueGroup {
  readonly id: string;
  readonly label: string;
  readonly categories: readonly CatalogueCategory[];
}

/** 手机端独立组织导航，数据领域和实体归属各自维护。 */
const catalogueDefinitions = [
  {
    id: "production",
    label: "生产",
    categories: [
      {
        id: "seeds",
        label: "种子",
        description: "获取、播种与生长条件",
        route: "/crop/pages/seeds/index",
      },
      {
        id: "crops",
        label: "作物",
        description: "季节、生长与收获资料",
        route: "/crop/pages/crops/index",
      },
      {
        id: "flowers",
        label: "花",
        description: "花卉季节、生长与用途",
        route: "/plants/pages/list/index?kind=flower",
      },
      {
        id: "honey",
        label: "花蜜",
        description: "蜂房、花源与花蜜资料",
        route: "/honey/pages/list/index",
      },
      {
        id: "trees",
        label: "树",
        description: "树种、生长与产物资料",
        route: "/plants/pages/list/index?kind=tree",
      },
      {
        id: "shrubs",
        label: "灌木",
        description: "灌木生长与采收资料",
        route: "/plants/pages/list/index?kind=bush",
      },
      {
        id: "fish",
        label: "鱼类",
        description: "捕获条件、售价与关联钓点",
        route: "/pages/fish-list/index",
      },
      {
        id: "animals",
        label: "动物",
        description: "饲养与产物资料",
        route: "/animals/pages/list/index",
      },
      {
        id: "animal-products",
        label: "畜产品",
        description: "动物产物、品质与用途",
        route: "/animals/pages/products/index",
      },
      {
        id: "forage",
        label: "采集品",
        description: "采集季节、地点与用途",
        route: "/forage/pages/list/index",
      },
      {
        id: "cooking",
        label: "料理",
        description: "配方、恢复、增益与原料反查",
        route: "/cooking/pages/list/index",
      },
    ],
  },
  {
    id: "craft",
    label: "工艺",
    categories: [
      {
        id: "artisan-goods",
        label: "工匠物品",
        description: "原料、工艺与加工产物",
        route: "/artisan/pages/list/index",
      },
      {
        id: "devices",
        label: "设备",
        description: "生产用途、加工配方与获取方式",
        route: "/devices/pages/list/index",
      },
    ],
  },
  {
    id: "exploration",
    label: "探索",
    categories: [
      {
        id: "sites",
        label: "钓点",
        description: "水域、进入条件与关联鱼类",
        route: "/pages/sites/index",
      },
      {
        id: "equipment",
        label: "装备",
        description: "武器、防具与饰品资料",
        route: "/equipment/pages/list/index",
      },
      {
        id: "trinkets",
        label: "饰品",
        description: "饰品效果、重铸与获取方式",
        route: "/equipment/pages/trinkets/index",
      },
      {
        id: "monsters",
        label: "怪物",
        description: "战斗属性、出现地点与掉落物",
        route: "/monsters/pages/list/index",
      },
    ],
  },
] as const satisfies readonly CatalogueGroup[];

type CatalogueEntry =
  (typeof catalogueDefinitions)[number]["categories"][number];
type OpenCatalogueEntry = Extract<CatalogueEntry, { readonly route: string }>;

const catalogueEntries = catalogueDefinitions.flatMap(
  (group): readonly CatalogueEntry[] => group.categories,
);

export const catalogueGroups: readonly CatalogueGroup[] = catalogueDefinitions;
export const catalogueIconIds = catalogueEntries.map(({ id }) => id);
export const countableCatalogueIds = catalogueEntries
  .filter(
    (entry): entry is OpenCatalogueEntry => "route" in entry && !!entry.route,
  )
  .map(({ id }) => id);
