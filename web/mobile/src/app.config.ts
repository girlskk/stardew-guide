export default defineAppConfig({
  // H5 route animations leave a delayed hide callback when users return quickly.
  // Use Taro's supported non-animated navigation so the retained page stays visible.
  ...(process.env.TARO_ENV === "h5" ? { animation: false } : {}),
  pages: [
    "pages/catalogue/index",
    "pages/fish-list/index",
    "pages/sites/index",
    "pages/planning/index",
    "pages/settings/index",
    "pages/mods/index",
    "pages/events/index",
    "pages/fish/index",
    "pages/site/index",
  ],
  subPackages: [
    {
      root: "crop",
      pages: [
        "pages/crops/index",
        "pages/seeds/index",
        "pages/crop/index",
        "pages/seed/index",
      ],
    },
    {
      root: "forage",
      pages: ["pages/list/index", "pages/item/index"],
    },
    {
      root: "equipment",
      pages: [
        "pages/list/index",
        "pages/item/index",
        "pages/trinkets/index",
        "pages/compare/index",
      ],
    },
    {
      root: "artisan",
      pages: [
        "pages/list/index",
        "pages/item/index",
        "pages/honey-list/index",
        "pages/honey/index",
      ],
    },
    {
      root: "plants",
      pages: ["pages/list/index", "pages/plant/index", "pages/item/index"],
    },
    { root: "devices", pages: ["pages/list/index", "pages/item/index"] },
    {
      root: "animals",
      pages: [
        "pages/list/index",
        "pages/animal/index",
        "pages/products/index",
        "pages/product/index",
      ],
    },
    {
      root: "planting",
      pages: [
        "pages/calendar/index",
        "pages/woody/index",
        "pages/transition/index",
        "pages/honey/index",
        "pages/aging/index",
        "pages/settings/index",
      ],
    },
    {
      root: "waters",
      pages: [
        "pages/sites/index",
        "pages/smoking/index",
        "pages/pond/index",
        "pages/pond-materials/index",
      ],
    },
    {
      root: "processingplan",
      pages: ["pages/routes/index", "pages/animal/index"],
    },
    { root: "livestock", pages: ["pages/farm/index"] },
    { root: "meals", pages: ["pages/pairing/index", "pages/recovery/index"] },
    {
      root: "monsters",
      pages: ["pages/list/index", "pages/item/index"],
    },
    { root: "monsterrewards", pages: ["pages/item/index"] },
    {
      root: "cooking",
      pages: [
        "pages/list/index",
        "pages/item/index",
        "pages/ingredients/index",
      ],
    },
  ],
  window: {
    navigationBarTitleText: "星露谷手册",
    navigationBarBackgroundColor: "#f5f6f0",
    navigationBarTextStyle: "black",
    backgroundColor: "#f5f6f0",
  },
  tabBar: {
    color: "#737c70",
    selectedColor: "#345b3e",
    backgroundColor: "#fcfcf8",
    borderStyle: "white",
    list: [
      {
        pagePath: "pages/catalogue/index",
        text: "图鉴",
        iconPath: "assets/catalogue.png",
        selectedIconPath: "assets/catalogue-selected.png",
      },
      {
        pagePath: "pages/planning/index",
        text: "规划",
        iconPath: "assets/planning.png",
        selectedIconPath: "assets/planning-selected.png",
      },
      {
        pagePath: "pages/settings/index",
        text: "我的",
        iconPath: "assets/settings.png",
        selectedIconPath: "assets/settings-selected.png",
      },
    ],
  },
});
