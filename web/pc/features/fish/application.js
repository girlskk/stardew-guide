// 鱼类应用根据明确的页面事实和规范状态生成已排序的结果。
(function (root, factory) {
  "use strict";
  const node = typeof module === "object" && module.exports;
  const api = factory(
    node ? require("./state.js") : root.FishState,
    node ? require("./content-model.js") : root.GuideFishContentModel,
    node
      ? require("../../../core/domains/fish/smoking.mjs")
      : root.FishSmokingModel,
    node ? require("../../../core/domains/fish/pond.mjs") : root.FishPondModel,
    node
      ? require("../../../core/domains/items/sale-price.mjs")
      : root.GuideItemSalePrice,
    node ? require("./season-query.js") : root.FishSeasonQuery,
    node
      ? require("../../../core/domains/fish/sites.mjs")
      : root.FishingSiteModel,
    node ? require("./sites-presenter.js") : root.FishingSitePresenter,
    node
      ? require("../../contracts/global-conditions.js")
      : root.GuideConditions,
    node
      ? require("../../contracts/effective-input.js")
      : root.GuideEffectiveInput,
    node ? require("./processing-model.js") : root.FishProcessingModel,
    node
      ? require("../../ui/processing-atlas-state.js")
      : root.GuideProcessingAtlasState,
    node ? require("../../ui/search-text.js") : root.GuideSearchText,
    node ? require("../items/descriptor.js") : root.GuideEntityDescriptor,
    node
      ? require("../../../core/domains/fish/prices.ts")
      : root.GuideFishPrices,
  );
  if (node) {
    module.exports = api;
  } else {
    root.GuideFishApplication = api;
  }
})(
  typeof window === "undefined" ? globalThis : window,
  (
    State,
    Content,
    Smoking,
    Pond,
    ObjectPrice,
    Season,
    Sites,
    Presenter,
    Conditions,
    Input,
    Processing,
    Atlas,
    Search,
    Descriptor,
    Prices,
  ) => {
    "use strict";
    const identity = (kind, ...parts) => JSON.stringify([kind, ...parts]);
    const text = (value) => value.trim().toLowerCase();
    const money = (value) =>
      value.toLocaleString("zh-CN", { maximumFractionDigits: 0 });
    const quantity = (value) =>
      value.toLocaleString("zh-CN", { maximumFractionDigits: 1 });
    const compare = (a, b, direction) =>
      (typeof a === "string"
        ? a.localeCompare(b, "zh-CN")
        : a === b
          ? 0
          : a < b
            ? -1
            : 1) * direction;
    const habitatSearch = (fish) =>
      [
        fish.name,
        fish.en,
        fish.pack,
        fish.habitatLocationText,
        fish.habitatSeasonText,
      ]
        .join(" ")
        .toLowerCase();
    const habitatMatches = (fish, season) =>
      !season || fish.habitatSeasons.includes(season);
    // 为所有可用材料明确指定实用优先级，独立于名称译文。
    const materialPriority = new Map(
      [
        // 发展、解锁与设备制作
        "787",
        "852",
        "74",
        "337",
        "386",
        "910",
        "909",
        "848",
        "CaveJelly",
        "RiverJelly",
        "SeaJelly",
        "382",
        "709",
        "725",
        "428",
        "338",
        "336",
        "384",
        "380",
        "378",
        "768",
        "769",
        "645",
        // 常用基础资源
        "388",
        "390",
        "771",
        "766",
        "684",
        "874",
        "80",
        "86",
        "84",
        "726",
        "440",
        "152",
        "153",
        "157",
        "393",
        "397",
        // 模组特殊材料
        "FlashShifter.StardewValleyExpandedCP_Shark_Tooth",
        "FlashShifter.StardewValleyExpandedCP_Swirl_Stone",
        "FlashShifter.StardewValleyExpandedCP_Void_Pebble",
        "DN.SnS_druidicessence",
        "DN.SnS_WaterEssence",
        "FlashShifter.StardewValleyExpandedCP_Fir_Wax",
        "FlashShifter.StardewValleyExpandedCP_Birch_Water",
        // 宝石与稀有资源
        "72",
        "70",
        "64",
        "62",
        "66",
        "60",
        "68",
        "797",
        "749",
        "791",
        "275",
        "537",
        "536",
        "535",
        // 实用消耗品与钓鱼用品
        "681",
        "288",
        "287",
        "441",
        "286",
        "688",
        "689",
        "690",
        "265",
        "226",
        "732",
        "349",
        "225",
        "FlashShifter.StardewValleyExpandedCP_Glazed_Butterfish",
        "774",
        "710",
        "693",
        "BlueGrassStarter",
        "297",
        "369",
        // 繁育、种植与稀有农产
        "114",
        "107",
        "857",
        "439",
        "437",
        "413",
        "680",
        "305",
        "69",
        "835",
        "631",
        "FlashShifter.StardewValleyExpandedCP_Gold_Carrot_Seed",
        "425",
        "745",
        "831",
        "802",
        "770",
        "309",
        "310",
        "311",
        "FlashShifter.StardewValleyExpandedCP_Birch_Seed",
        "FlashShifter.StardewValleyExpandedCP_Fir_Cone",
        "DN.SnS_ancientsweettealeaves",
        "DN.SnS_ancientgiantappleberry",
        "DN.SnS_ancientwildfairyrose",
        "DN.SnS_ancientazuredetura",
        "DN.SnS_ancientglowinghuckleberry",
        // 出售与赠礼产物
        "FlashShifter.StardewValleyExpandedCP_Ornate_Treasure_Chest",
        "166",
        "373",
        "445",
        "348",
        "344",
        "Cornucopia_Butter",
        "814",
        "91",
        "834",
        "851",
        "636",
        "221",
        "394",
        "392",
        // 收藏品与其他矿物
        "109",
        "108",
        "124",
        "125",
        "101",
        "116",
        "580",
        "585",
        "577",
        "557",
        "560",
        "550",
        "542",
        "574",
        // 普通食材与食物
        "717",
        "FlashShifter.StardewValleyExpandedCP_Frog",
        "420",
        "16",
        "258",
        "457",
        "456",
        "167",
        // 娱乐用品与回收杂物
        "893",
        "894",
        "895",
        "170",
        "171",
        "169",
        "172",
        "168",
      ].map((id, i) => [id, i]),
    );
    function requireId(value, where) {
      if (typeof value !== "string" || !value || value !== value.trim()) {
        throw new TypeError("Fish application requires " + where);
      }
      return value;
    }
    function create({ input }) {
      Input.validate(input);
      const {
        context: content,
        facts: {
          fish,
          ponds,
          sites,
          sources,
          projectedFish,
          projectedPonds,
          projectedSites,
          processing: processingData,
        },
        view,
      } = input;
      Processing.validate(processingData);
      for (const row of fish) {
        const p = row.catchProfile;
        const fail = () => {
          throw new TypeError(
            "Current native fish catch characteristics required",
          );
        };
        if (
          !p ||
          Object.keys(p).sort().join("|") !==
            "difficulty|maxLengthInches|methodId|minLengthInches|motionId|sourceRefs" ||
          !["rod", "trap", "unrecorded"].includes(p.methodId) ||
          !Array.isArray(p.sourceRefs) ||
          p.sourceRefs.some((ref) => typeof ref !== "string" || !ref)
        ) {
          fail();
        }
        if (p.methodId === "unrecorded") {
          if (
            [
              p.difficulty,
              p.motionId,
              p.minLengthInches,
              p.maxLengthInches,
            ].some((value) => value !== null)
          ) {
            fail();
          }
        } else {
          if (
            !Number.isInteger(p.minLengthInches) ||
            p.minLengthInches < 0 ||
            !Number.isInteger(p.maxLengthInches) ||
            p.maxLengthInches < p.minLengthInches
          ) {
            fail();
          }
          if (
            p.methodId === "trap"
              ? p.difficulty !== null || p.motionId !== null
              : !Number.isInteger(p.difficulty) ||
                p.difficulty < 0 ||
                !["mixed", "dart", "smooth", "sinker", "floater"].includes(
                  p.motionId,
                )
          ) {
            fail();
          }
        }
      }
      for (const row of sites.sites) {
        const access = row.access;
        if (
          !access ||
          Object.keys(access).sort().join("|") !==
            "coverage|locationId|requirementsText|routeText|sourceRefs" ||
          access.locationId !== row.locationId ||
          !["known", "partial", "unknown"].includes(access.coverage) ||
          typeof access.routeText !== "string" ||
          typeof access.requirementsText !== "string" ||
          (!access.routeText && !access.requirementsText) ||
          !Array.isArray(access.sourceRefs) ||
          !access.sourceRefs.length ||
          access.sourceRefs.some((ref) => typeof ref !== "string" || !ref)
        ) {
          throw new TypeError("Current native fishing-site access required");
        }
      }
      const allFish = fish;
      const fishMap = new Map(allFish.map((row) => [row.id, row]));
      const visibleMap = new Map(projectedFish.map((row) => [row.id, row]));
      const visibleIds = new Set(visibleMap.keys());
      const pondMap = new Map(projectedPonds.fish.map((row) => [row.id, row]));
      const siteMap = new Map(projectedSites.sites.map((row) => [row.id, row]));
      const allowedPacks = [
        ...new Set(
          allFish.flatMap((row) =>
            row.habitats.map((habitat) => habitat.contentPack),
          ),
        ),
      ].filter(content.allows);
      const seasonIndex = Season.createIndex(allFish, allowedPacks);
      const owners = new Set(
        [
          ...allFish,
          ...allFish.flatMap((row) => row.habitats),
          ...ponds.fish,
          ...ponds.fish.flatMap((row) => row.rewards || []),
          ...sites.sites,
        ].map((row) => row.contentPack),
      );
      if (
        [...owners].some((id) => !sources.some((choice) => choice.id === id))
      ) {
        throw new Error(
          "Fish source requires explicit current catalogue identity",
        );
      }
      for (const row of allFish) {
        for (const habitat of row.habitats) {
          requireId(habitat.habitatId, "habitatId");
        }
      }
      for (const row of projectedPonds.fish) {
        Season.seasonsFor(seasonIndex, row.id);
        for (const reward of row.rewards || []) {
          requireId(reward.rewardRuleId, "rewardRuleId");
        }
      }
      for (const site of sites.sites) {
        if (
          !Object.hasOwn(site, "locationAreaId") ||
          (site.locationAreaId !== null &&
            typeof site.locationAreaId !== "string")
        ) {
          throw new Error("Fish site requires explicit locationAreaId");
        }
      }
      const profile = ponds.snapshot.profile;
      const processingCatalogue = Processing.catalogue(
        {
          ...processingData,
          inputs: processingData.inputs
            .filter((row) => content.allows(row.contentPack))
            .map((row) => ({
              ...row,
              routes: row.routes.filter(
                (route) =>
                  route.contentPacks.every(content.allows) &&
                  route.steps.every((step) =>
                    content.allows(
                      processingData.machines[step.machineId].contentPack,
                    ),
                  ),
              ),
            })),
          devices: processingData.devices.filter((device) =>
            device.machineIds.every((id) =>
              content.allows(processingData.machines[id].contentPack),
            ),
          ),
        },
        {
          environmentKey: JSON.stringify([
            content.environment,
            content.contentPacks,
          ]),
        },
      );
      const catalogue = {
        profile,
        processing: Processing.catalogue(processingData, {
          environmentKey: null,
        }),
        contentPacks: sources
          .filter((choice) => owners.has(choice.id))
          .map((choice) => choice.id),
        sourceChoices: sources.filter((choice) => owners.has(choice.id)),
        materialIds: [
          ...new Set(
            ponds.fish.flatMap((row) =>
              (row.rewards || [])
                .filter((reward) => reward.reachable && !reward.roe)
                .map((reward) => reward.id),
            ),
          ),
        ],
      };
      const materialNames = new Map();
      const visibleMaterialIds = new Set();
      for (const row of ponds.fish) {
        for (const reward of row.rewards || []) {
          if (reward.reachable && !reward.roe) {
            materialNames.set(reward.id, reward.name);
          }
        }
      }
      for (const row of projectedPonds.fish) {
        for (const reward of row.rewards || []) {
          if (reward.reachable && !reward.roe) {
            visibleMaterialIds.add(reward.id);
          }
        }
      }
      catalogue.materialChoices = [...materialNames]
        .sort(
          (a, b) =>
            (materialPriority.get(a[0]) ?? Infinity) -
            (materialPriority.get(b[0]) ?? Infinity),
        )
        .map(([id, label]) => ({
          id,
          label,
          available: visibleMaterialIds.has(id),
        }));
      let disposed = false;
      const cache = new Map();
      function active() {
        if (disposed) {
          throw new Error("Fish application is disposed");
        }
      }
      function memo(kind, inputs, calculate) {
        active();
        const key = JSON.stringify(inputs);
        const previous = cache.get(kind);
        if (previous?.key === key) {
          return previous.value;
        }
        const value = calculate();
        cache.set(kind, { key, value });
        return value;
      }
      function conditions(global) {
        global = content.conditions(global);
        const derived = Conditions.derive(global);
        return {
          susan: global.events.susan,
          price: {
            profession: derived.fishingProfession,
            artisan: derived.artisan,
            rivera: global.events.rivera,
          },
          site: {
            profession: derived.fishingProfession,
            artisan: derived.artisan,
            coal: derived.assumptions.coalPrice,
            dailyLuck: derived.assumptions.dailyLuck,
            rivera: global.events.rivera,
            events: global.events.fishingEvents,
          },
          pond: {
            ...derived,
            tiller: Conditions.hasProfession(global, "1"),
            artifactGuide: global.events.artifactGuide,
            goldenCracker: global.events.goldenCracker,
            bearKnowledge: global.events.bearKnowledge,
          },
          coalPrice: derived.assumptions.coalPrice,
        };
      }
      function ordered(rows, table, key, direction, context, policy = "name") {
        const column = State.columnDefinitions(table).find(
          (value) => value.id === key,
        );
        if (!column) {
          throw new Error("Unknown fish application sort " + key);
        }
        return [...rows].sort((a, b) => {
          const x = column.getValue(a, context);
          const y = column.getValue(b, context);
          if (policy === "site" && (x == null || y == null)) {
            return x == null ? (y == null ? 0 : 1) : -1;
          }
          const order =
            policy === "material" && key === "quantity"
              ? Pond.compareQuantity(a, b, direction)
              : compare(x, y, direction);
          return (
            order ||
            (policy === "site"
              ? 0
              : policy === "material"
                ? (key === "quantity" ? 0 : b.mean - a.mean) ||
                  a.name.localeCompare(b.name, "zh-CN")
                : a.name.localeCompare(b.name, "zh-CN") ||
                  (policy === "smoking" ? a.quality - b.quality : 0))
          );
        });
      }
      function searchPresentation(
        rows,
        tableId,
        query,
        preferences,
        sourceText,
      ) {
        if (!Search.normalize(query.search)) {
          return rows;
        }
        const visible = new Set(preferences.visibleColumns[tableId]);
        const definitions = State.columnDefinitions(tableId);
        return rows.map((row) => {
          const shown = definitions
            .filter(
              (column) => column.kind === "text" && visible.has(column.id),
            )
            .map((column) =>
              column.id === "habitatLocationText"
                ? row.locationNames.slice(0, 2).join("；")
                : column.format(column.getValue(row), row),
            );
          const fish =
            row.fish && typeof row.fish === "object" ? row.fish : row;
          if (visible.has("name") && fish.en) {
            shown.push(fish.en);
          }
          const searchMatchText = Search.matchContext(
            [sourceText(row)],
            query.search,
            shown,
          );
          return searchMatchText ? { ...row, searchMatchText } : row;
        });
      }
      function prices(preferences, global) {
        const query = preferences.groups.raw;
        const c = conditions(global).price;
        const base = memo("prices", [query, c.profession, c.rivera], () => {
          const selected = new Set(query.contentPacks);
          return ordered(
            projectedFish
              .filter(
                (row) =>
                  selected.has(row.contentPack) &&
                  (!query.kind ||
                    row.legendary === (query.kind === "legendary")) &&
                  habitatSearch(row).includes(text(query.search)) &&
                  habitatMatches(row, query.season),
              )
              .map((row) => ({
                ...row,
                rowId: identity("fish", row.id),
                fishId: row.id,
                itemReference: {
                  id: "(O)" + row.id,
                  quality: [0, 1, 2, 4][row.quality],
                  preserve: null,
                },
                locationNames: Search.prioritize(
                  Content.habitatLocations(
                    row.habitats.filter((habitat) => !habitat.magic),
                  ),
                  query.search,
                  (habitat) => habitat.location,
                ).map((habitat) => habitat.location),
                priceValues: Object.fromEntries(
                  Object.entries(State.prices).map(([id, quality]) => [
                    id,
                    Prices.selectFishPrice(row, c, quality),
                  ]),
                ),
              })),
            "raw-fish-table",
            query.sort,
            query.direction,
            c,
          );
        });
        return memo(
          "search-presentation:prices",
          [
            base,
            query.search,
            JSON.stringify(preferences.visibleColumns["raw-fish-table"]),
          ],
          () =>
            searchPresentation(
              base,
              "raw-fish-table",
              query,
              preferences,
              (row) =>
                [
                  row.name,
                  row.en,
                  row.pack,
                  row.habitatLocationText,
                  row.habitatSeasonText,
                ].join(" "),
            ),
        );
      }
      function smoking(preferences, global) {
        const query = preferences.groups.smoking;
        const c = conditions(global);
        const qualities =
          query.quality === "all" ? [0, 1, 2, 3] : [Number(query.quality)];
        const values = memo(
          "smoking-values",
          [qualities, c.price, c.coalPrice],
          () =>
            Smoking.project(projectedFish, qualities, {
              ...c.price,
              coalPrice: c.coalPrice,
            }),
        );
        const base = memo("smoking", [query, c.price, c.coalPrice], () => {
          const selected = new Set(query.contentPacks);
          return ordered(
            values
              .filter(
                (row) =>
                  selected.has(row.contentPack) &&
                  (!query.kind ||
                    row.legendary === (query.kind === "legendary")) &&
                  habitatSearch(row).includes(text(query.search)) &&
                  habitatMatches(row, query.season),
              )
              .map((row) => ({
                ...row,
                rowId: identity("smoking", row.id, row.quality),
                fishId: row.id,
                itemReference: {
                  id: "(O)" + row.id,
                  quality: [0, 1, 2, 4][row.quality],
                  preserve: null,
                },
                locationNames: Search.prioritize(
                  Content.habitatLocations(
                    row.habitats.filter((habitat) => !habitat.magic),
                  ),
                  query.search,
                  (habitat) => habitat.location,
                ).map((habitat) => habitat.location),
                coalPrice: c.coalPrice,
              })),
            "smoking-table",
            query.sort,
            query.direction,
            null,
            "smoking",
          );
        });
        return memo(
          "search-presentation:smoking",
          [
            base,
            query.search,
            JSON.stringify(preferences.visibleColumns["smoking-table"]),
          ],
          () =>
            searchPresentation(
              base,
              "smoking-table",
              query,
              preferences,
              (row) =>
                [
                  row.name,
                  row.en,
                  row.pack,
                  row.habitatLocationText,
                  row.habitatSeasonText,
                ].join(" "),
            ),
        );
      }
      function siteScenario(preferences, global) {
        const { contentPacks, search, sort, direction, ...query } =
          preferences.groups.sites;
        return { ...query, ...conditions(global).site };
      }
      function siteRows(preferences, global) {
        const query = preferences.groups.sites;
        const scenario = siteScenario(preferences, global);
        if (scenario.end <= scenario.start) {
          return { rows: [], status: "invalid-range", scenario, quality: null };
        }
        const modeled = memo("site-model", scenario, () => {
          const result = [];
          for (const site of projectedSites.sites) {
            const search = Presenter.searchText(
              site,
              Sites.potentialFish(site, scenario.season, fishMap, visibleIds),
            );
            for (const selected of Sites.combinations(site, scenario)) {
              const projection = Sites.queryRange(
                site,
                selected,
                fishMap,
                visibleIds,
              );
              if (!projection.listed.length) {
                continue;
              }
              result.push({
                ...Presenter.listRow(site, selected, projection, search),
                rowId: identity(
                  "site",
                  site.id,
                  selected.season,
                  selected.weather,
                  selected.depth,
                ),
                siteId: site.id,
                locationId: site.locationId,
                locationAreaId: site.locationAreaId,
                complete: projection.value.complete,
                minutes: projection.value.minutes,
                modeledMinutes: projection.value.modeledMinutes,
              });
            }
          }
          return result;
        });
        return memo(
          "sites",
          [
            query,
            scenario,
            JSON.stringify(preferences.visibleColumns["fishing-sites-table"]),
          ],
          () => {
            const selected = new Set(query.contentPacks);
            const sorted = ordered(
              modeled.filter(
                (row) =>
                  selected.has(row.site.contentPack) &&
                  row.searchText.includes(text(query.search)),
              ),
              "fishing-sites-table",
              query.sort,
              query.direction,
              null,
              "site",
            );
            const prioritized = sorted.map((row) => ({
              ...row,
              fish: Search.prioritize(
                row.fishEntries,
                query.search,
                (fish) => fish.name + " " + fish.en,
              )
                .map((fish) => fish.name)
                .join("、"),
            }));
            const rows = searchPresentation(
              prioritized,
              "fishing-sites-table",
              query,
              preferences,
              (row) => row.searchText,
            );
            return {
              rows,
              status: rows.length ? "ready" : "empty",
              scenario,
              quality:
                scenario.depth === "all"
                  ? null
                  : Sites.qualityDistribution(scenario),
            };
          },
        );
      }
      function matchesSeason(row, selection) {
        return Season.matches(
          Season.seasonsFor(seasonIndex, row.id),
          selection,
        );
      }
      function pondEconomy(preferences, global) {
        const query = preferences.groups["pond-economy"];
        const c = conditions(global).pond;
        const { view, ...filter } = query;
        const values = [
          "rancher",
          "artisan",
          "fishingProfession",
          "tiller",
          "tapper",
          "blacksmith",
          "gemologist",
          "bearKnowledge",
          "artifactGuide",
          "goldenCracker",
        ].map((id) => c[id]);
        const base = memo(
          "pond-economy",
          [filter, preferences.pondSeason, values],
          () => {
            const selected = new Set(query.contentPacks);
            const rows = projectedPonds.fish
              .filter(
                (row) =>
                  row.canPond &&
                  matchesSeason(row, preferences.pondSeason) &&
                  selected.has(row.contentPack) &&
                  (row.name + " " + row.en + " " + row.pack)
                    .toLowerCase()
                    .includes(text(query.search)),
              )
              .map((row) => ({
                ...Pond.economy(
                  row,
                  Pond.population(row, Number(query.population)),
                  c,
                ),
                rowId: identity("pond-economy", row.id),
                fishId: row.id,
                applicableSeasons: Season.seasonsFor(seasonIndex, row.id),
              }));
            return ordered(rows, "pond-table", query.sort, query.direction);
          },
        );
        return memo(
          "search-presentation:pondEconomy",
          [
            base,
            query.search,
            JSON.stringify(preferences.visibleColumns["pond-table"]),
          ],
          () =>
            searchPresentation(base, "pond-table", query, preferences, (row) =>
              [row.name, row.en, row.pack].join(" "),
            ),
        );
      }
      function pondMaterials(preferences, global) {
        const query = preferences.groups["pond-materials"];
        const c = conditions(global).pond;
        const base = memo(
          "pond-materials",
          [query, preferences.pondSeason, c.goldenCracker],
          () => {
            const selected = new Set(query.contentPacks);
            const rows = [];
            for (const fish of projectedPonds.fish) {
              if (
                !fish.canPond ||
                !matchesSeason(fish, preferences.pondSeason) ||
                !selected.has(fish.contentPack)
              ) {
                continue;
              }
              for (const value of Pond.materials(
                fish,
                Pond.population(fish, Number(query.pop)),
                c,
              )) {
                if (
                  (query.item === "special" && value.roe) ||
                  (query.item === "roe" && !value.roe) ||
                  (!["special", "roe", "all"].includes(query.item) &&
                    value.id !== query.item)
                ) {
                  continue;
                }
                if (
                  !(
                    fish.name +
                    " " +
                    fish.en +
                    " " +
                    value.product +
                    " " +
                    fish.pack
                  )
                    .toLowerCase()
                    .includes(text(query.search))
                ) {
                  continue;
                }
                const quantities = value.quantities;
                rows.push({
                  ...value,
                  rowId: identity("pond-material", fish.id, value.id),
                  fishId: fish.id,
                  applicableSeasons: Season.seasonsFor(seasonIndex, fish.id),
                  status: {
                    waiting: "鱼群不足",
                    ready: "可产出",
                    zeroChance: "当前规则概率为0",
                  }[value.statusCode],
                  quantity: quantities.length
                    ? (quantities.length === 1
                        ? quantity(quantities[0])
                        : quantity(quantities[0]) +
                          "–" +
                          quantity(quantities.at(-1))) +
                      (value.extra ? "＋额外" : "")
                    : "—",
                });
              }
            }
            return ordered(
              rows,
              "pond-material-table",
              query.sort,
              query.direction,
              null,
              "material",
            );
          },
        );
        return memo(
          "search-presentation:pondMaterials",
          [
            base,
            query.search,
            JSON.stringify(preferences.visibleColumns["pond-material-table"]),
          ],
          () =>
            searchPresentation(
              base,
              "pond-material-table",
              query,
              preferences,
              (row) =>
                [row.fish.name, row.fish.en, row.product, row.fish.pack].join(
                  " ",
                ),
            ),
        );
      }
      function habitatDetail(
        fishId,
        { season = "", magic = false, search = "" } = {},
      ) {
        active();
        const fish = visibleMap.get(fishId);
        if (!fish) {
          return { status: "unavailable", fishId, fish: null, rows: [] };
        }
        const query = text(search);
        const rows = fish.habitats
          .filter(
            (row) =>
              (magic || !row.magic) &&
              (!season || row.seasons.includes(season)) &&
              [row.location, row.method, row.notes]
                .join(" ")
                .toLowerCase()
                .includes(query),
          )
          .map((row) => ({ ...row, rowId: row.habitatId, fishId }));
        return { status: rows.length ? "ready" : "empty", fishId, fish, rows };
      }
      function acquisition(fishId) {
        active();
        const fish = visibleMap.get(fishId);
        if (!fish) {
          return {
            fishId,
            summary: "获取方式待补充。",
            available: false,
            locationIds: [],
          };
        }
        const locations = Content.habitatLocations(
          fish.habitats.filter((row) => !row.magic),
        );
        const names = locations.slice(0, 2).map((row) => row.location);
        const summary = locations.length
          ? names.join("、") +
            (locations.length > 2 ? "等 " + locations.length + " 处" : "") +
            "；季节、时间和条件见获取方式。"
          : fish.habitats.length
            ? "当前仅收录魔法鱼饵专属获取资料，进入详情后可启用查看。"
            : "具体获取地点待补充，可进入详情查询。";
        return {
          fishId,
          summary,
          available: true,
          locationIds: [...new Set(locations.map((row) => row.locationId))],
        };
      }
      function fishDetail(fishId, global) {
        active();
        const fish = visibleMap.get(fishId);
        if (!fish) {
          return {
            status: "unavailable",
            fishId,
            fish: null,
            prices: [],
            habitats: [],
            pond: { status: "unavailable", rows: [] },
          };
        }
        const { price } = conditions(global);
        const rawValues = Prices.selectFishQualityPrices(fish, price);
        const smokedValues = (price.rivera ? fish.riveraSmoked : fish.smoked)[
          price.artisan ? 1 : 0
        ][price.profession];
        const prices = [0, 1, 2, 3].map((quality) => ({
          quality,
          raw: rawValues[quality],
          smoked: smokedValues[quality],
        }));
        return {
          status: "ready",
          fishId,
          fish,
          conditions: { price },
          prices,
          habitats: habitatDetail(fishId, { magic: true }).rows,
          pond: pondDetail(fishId, { population: 0 }, global),
        };
      }
      function siteDetail(siteId, { search = "" } = {}) {
        active();
        const source = siteMap.get(siteId);
        if (!source) {
          return { status: "unavailable", site: null, rows: [] };
        }
        const site = {
          id: source.id,
          locationId: source.locationId,
          locationAreaId: source.locationAreaId,
          name: source.name,
          contentPack: source.contentPack,
          access: source.access,
          sourceLabel: sources.find(
            (choice) => choice.id === source.contentPack,
          ).label,
        };
        const query = text(search);
        const rows = [];
        for (const fish of projectedFish) {
          for (const habitat of fish.habitats) {
            if (
              habitat.capture.method !== "rod" ||
              habitat.locationId !== site.locationId ||
              (habitat.locationAreaId !== null &&
                habitat.locationAreaId !== site.locationAreaId)
            ) {
              continue;
            }
            const record = {
              ...Presenter.habitatRow(fish, habitat),
              rowId: identity(
                "site-habitat",
                site.id,
                fish.id,
                habitat.habitatId,
              ),
            };
            if (
              [
                record.name,
                record.en,
                record.pack,
                record.season,
                record.time,
                record.weather,
                record.method,
                record.notes,
              ]
                .join(" ")
                .toLowerCase()
                .includes(query)
            ) {
              rows.push(record);
            }
          }
        }
        rows.sort(
          (a, b) =>
            a.name.localeCompare(b.name, "zh-CN") ||
            (a.fishId === b.fishId
              ? a.habitatId === b.habitatId
                ? 0
                : a.habitatId < b.habitatId
                  ? -1
                  : 1
              : a.fishId < b.fishId
                ? -1
                : 1),
        );
        return { status: rows.length ? "ready" : "empty", site, rows };
      }
      function pondDetail(
        fishId,
        { population = 0, search = "" } = {},
        global,
      ) {
        active();
        const fish = pondMap.get(fishId);
        if (!fish?.canPond) {
          return { status: "unavailable", rows: [] };
        }
        const c = conditions(global).pond;
        const count = Pond.population(fish, Number(population));
        const income = Pond.economy(fish, count, c);
        const rows = Pond.detail(fish, count, c)
          .filter((row) => row.reward.name.toLowerCase().includes(text(search)))
          .map((row) => ({
            ...row,
            rowId: identity("pond-reward", fish.id, row.reward.rewardRuleId),
            fishId,
            rewardRuleId: row.reward.rewardRuleId,
          }));
        return {
          status: rows.length ? "ready" : "empty",
          fish,
          population: count,
          income,
          conditions: c,
          rows,
          gates: fish.gates,
          acquisition: acquisition(fishId),
          processing: {
            hasRoe: income.hasRoe,
            roePrice: fish.roePrice,
            agedPrice: income.agedPrice,
            agedType: fish.agedType,
            minutes: fish.agedMinutes,
            artisan: c.artisan,
          },
        };
      }
      const inputAllowed = (row) =>
        content.allows(row.contentPack) &&
        !(row.kind === "roe" && !visibleMap.has(row.fishId)) &&
        !(row.kind === "fish" && !visibleMap.has(row.item)) &&
        !(
          row.kind === "pond-product" &&
          !row.fishIds.some((id) => visibleMap.has(id))
        );
      const routeAllowed = (route) =>
        route.contentPacks.every(content.allows) &&
        route.steps.every((step) =>
          content.allows(processingData.machines[step.machineId].contentPack),
        );
      function describe(reference) {
        active();
        if (reference.kind === "fishing-site") {
          const site = siteMap.get(reference.id);
          if (!site) {
            return Descriptor.unavailable();
          }
          return Descriptor.make({
            owner: "fish",
            nativeReference: { kind: "fishing-site", id: site.id },
            item: {
              id: site.id,
              name: site.name,
              description: "",
              contentPack: site.contentPack,
              sourceLabel: Input.sourceLabel(site.contentPack),
            },
            brief:
              (site.locationAreaId === null ? "地图钓点" : "独立鱼区钓点") +
              "；按季节、时间和天气记录可钓鱼种。",
            detailReference: { kind: "fishing-site", id: site.id },
            roles: ["fishing-site"],
            acquisition: {
              semantic: "enter",
              methodIds: site.access.coverage === "unknown" ? [] : ["other"],
              coverage: site.access.coverage,
              summary: site.access.routeText || site.access.requirementsText,
            },
            coreFacts: "domain",
            evidenceSelectors: ["fishing-sites-data.json#sites/" + site.id],
          });
        }
        if (
          (reference.kind && reference.kind !== "item") ||
          !reference.id?.startsWith("(O)")
        ) {
          return Descriptor.unavailable();
        }
        const native = reference.id.slice(3);
        const fish = visibleMap.get(native);
        const pond = pondMap.get(native);
        const rewards = projectedPonds.fish
          .filter((row) => row.canPond)
          .flatMap((source) =>
            source.rewards.filter(
              (reward) => reward.id === native && reward.reachable === true,
            ),
          );
        const inputs = processingData.inputs.filter(inputAllowed);
        const output = inputs.some((row) =>
          row.routes.some(
            (route) => route.outputId === native && routeAllowed(route),
          ),
        );
        const known =
          fish ||
          rewards.length ||
          output ||
          inputs.some((row) => row.item === native);
        if (!known) {
          return Descriptor.unavailable();
        }
        const object = processingData.objects[native];
        const owner =
          fish?.contentPack || object?.contentPack || rewards[0]?.contentPack;
        const name = fish?.name || object?.name || rewards[0]?.name;
        if (!owner || !name) {
          throw new TypeError("Missing native fish item metadata");
        }
        const acquisitionSummary =
          [
            ...(fish?.habitats.length ? ["按已收录的地点与捕获条件取得"] : []),
            ...(rewards.length ? ["可由鱼塘产出"] : []),
            ...(pond?.canPond && pond.breeds ? ["可在鱼塘中繁殖"] : []),
            ...(output ? ["可由已收录设备加工取得"] : []),
          ].join("；") || "当前资料未收录获取途径";
        return Descriptor.make({
          owner: "fish",
          nativeReference: { kind: "item", id: reference.id },
          item: {
            id: reference.id,
            name,
            description: "",
            contentPack: owner,
            sourceLabel: Input.sourceLabel(owner),
          },
          brief: fish
            ? (fish.legendary ? "传说鱼" : "一般鱼类") +
              "；已收录 " +
              fish.habitats.length +
              " 条捕获记录。"
            : rewards.length
              ? "鱼塘产物；具体来源和适用口味见获取资料。"
              : "鱼类加工相关物品；具体用途与口味见详情。",
          detailReference: { id: reference.id },
          roles: fish ? ["fish"] : [],
          acquisition: {
            semantic: "acquire",
            methodIds: [
              ...(fish?.habitats.length ? ["fishing"] : []),
              ...(rewards.length || (pond?.canPond && pond.breeds)
                ? ["pond"]
                : []),
              ...(output ? ["machine"] : []),
            ],
            coverage:
              fish?.habitats.length ||
              rewards.length ||
              output ||
              (pond?.canPond && pond.breeds)
                ? "known"
                : "unknown",
            summary: acquisitionSummary + "。",
          },
          coreFacts: "domain",
          evidenceSelectors: [
            ...(fish ? ["fish-prices.json#id=" + native] : []),
            ...(object ? ["fish-processing-data#objects/" + native] : []),
            ...projectedPonds.fish
              .filter(
                (source) =>
                  source.canPond &&
                  source.rewards.some(
                    (reward) =>
                      reward.id === native && reward.reachable === true,
                  ),
              )
              .map(
                (source) =>
                  "fish-ponds.json#fish/id=" +
                  source.id +
                  "/rewards/id=" +
                  native,
              ),
            ...(output
              ? ["fish-processing-data#inputs/routes/outputId=" + native]
              : []),
          ],
        });
      }
      function entityFacet(reference) {
        active();
        if (
          !reference ||
          Object.keys(reference).sort().join("|") !== "id|kind" ||
          reference.kind !== "fishing-site" ||
          typeof reference.id !== "string" ||
          reference.id.trim() !== reference.id ||
          !/^[^|]+\|[^|]*$/.test(reference.id)
        ) {
          throw new TypeError(
            "Explicit native fishing site reference required",
          );
        }
        const detail = siteDetail(reference.id);
        if (detail.status === "unavailable") {
          return { status: "unavailable" };
        }
        const description = describe(reference);
        const sections = [
          {
            id: "fish-site-information",
            title: "钓点资料",
            facts: [
              {
                label: "记录范围",
                value:
                  detail.site.locationAreaId === null
                    ? "地图记录（未单列鱼区）"
                    : "独立鱼区记录",
              },
              { label: "捕获方式", value: "鱼竿；包含全部已收录季节" },
              ...(detail.site.access.routeText
                ? [
                    {
                      label:
                        detail.site.access.coverage === "known"
                          ? "前往与进入"
                          : "地图连接",
                      value: detail.site.access.routeText,
                    },
                  ]
                : []),
              ...(detail.site.access.requirementsText
                ? [
                    {
                      label: "进入条件",
                      value: detail.site.access.requirementsText,
                    },
                  ]
                : []),
            ],
          },
          {
            id: "fish-site-captures",
            title: "全部已收录捕获条件",
            paragraphs: detail.rows.length
              ? []
              : ["当前内容范围内暂无已收录的鱼竿捕获记录。"],
            rows: {
              columns: [
                "鱼类",
                "原名",
                "内容来源",
                "季节",
                "时间",
                "天气",
                "方式",
                "附加条件",
              ],
              values: detail.rows.map((row) => [
                {
                  type: "inline",
                  tokens: [
                    {
                      type: "link",
                      label: row.name,
                      reference: { id: "(O)" + row.fishId },
                    },
                  ],
                },
                row.en,
                row.pack,
                row.season,
                row.time,
                row.weather,
                row.method,
                row.notes,
              ]),
            },
          },
        ];
        return {
          status: "ready",
          item: description.item,
          variants: [],
          selectedVariantId: null,
          sections,
        };
      }
      function itemFacet(reference, global) {
        active();
        const id = reference.id;
        if (typeof id !== "string" || !id.startsWith("(O)")) {
          return { status: "unavailable" };
        }
        const native = id.slice(3);
        const sections = [];
        const fish = visibleMap.get(native);
        const qualityNames = { 0: "普通", 1: "银星", 2: "金星", 4: "铱星" };
        const candidates = new Map();
        const sources = [];
        let item = null;
        const addVariant = (quality, preserve) => {
          const variantId = JSON.stringify([
            "item-variant",
            id,
            quality,
            preserve,
          ]);
          const flavor =
            preserve === null
              ? null
              : processingData.objects[preserve.slice(3)] ||
                visibleMap.get(preserve.slice(3));
          if (preserve !== null && !flavor) {
            throw new Error("Missing fish product flavor " + preserve);
          }
          candidates.set(variantId, {
            id: variantId,
            label: qualityNames[quality] + (flavor ? " · " + flavor.name : ""),
            flavorLabel: flavor ? flavor.name : "原味",
            quality,
            preserve,
          });
        };
        if (fish) {
          for (const quality of [0, 1, 2, 4]) {
            addVariant(quality, null);
          }
        }
        for (const source of projectedPonds.fish) {
          if (!source.canPond) {
            continue;
          }
          for (const reward of source.rewards) {
            if (reward.id === native) {
              sources.push({ source, reward });
              addVariant(0, reward.roe ? "(O)" + source.id : null);
            }
          }
        }
        for (const input of processingData.inputs) {
          if (!inputAllowed(input)) {
            continue;
          }
          if (input.item === native) {
            addVariant(
              input.quality,
              input.preserve === null ? null : "(O)" + input.preserve,
            );
          }
          for (const route of input.routes) {
            if (route.outputId === native && routeAllowed(route)) {
              addVariant(
                route.quality,
                route.preserve === null ? null : "(O)" + route.preserve,
              );
            }
          }
        }
        const variants = [...candidates.values()];
        const selected = variants.find(
          (value) =>
            (reference.variantId === undefined ||
              value.id === reference.variantId) &&
            (reference.quality === undefined ||
              value.quality === reference.quality) &&
            (reference.preserve === undefined ||
              value.preserve === reference.preserve) &&
            (reference.variantId !== undefined ||
              reference.quality !== undefined ||
              reference.preserve !== undefined ||
              (value.quality === 0 && value.preserve === null)),
        );
        if (fish) {
          item = {
            id,
            contentPack: fish.contentPack,
            name: fish.name,
            description: "",
            sourceLabel: Input.sourceLabel(fish.contentPack),
          };
          sections.push({
            id: "fish-identity",
            title: "鱼类资料",
            priceItemIds: [id],
            facts: [
              { label: "原名", value: fish.en },
              { label: "类别", value: fish.legendary ? "传说鱼" : "一般鱼类" },
              { label: "基础售价（g/条）", value: fish.base },
              ...(fish.catchProfile.methodId === "unrecorded"
                ? []
                : [
                    {
                      label: "捕获方式",
                      value:
                        fish.catchProfile.methodId === "trap" ? "蟹笼" : "鱼竿",
                    },
                    {
                      label: "基础体长参数（英寸）",
                      value:
                        fish.catchProfile.minLengthInches +
                        "–" +
                        fish.catchProfile.maxLengthInches,
                    },
                  ]),
              ...(fish.catchProfile.methodId === "rod"
                ? [
                    {
                      label: "基础钓鱼难度",
                      value: fish.catchProfile.difficulty,
                    },
                    {
                      label: "运动类型",
                      value: {
                        mixed: "混合型",
                        dart: "猛冲型",
                        smooth: "平滑型",
                        sinker: "下沉型",
                        floater: "上浮型",
                      }[fish.catchProfile.motionId],
                    },
                  ]
                : []),
            ],
          });
          if (selected && selected.preserve === null) {
            const detail = fishDetail(native, global);
            const pond = detail.pond;
            const locationCell = (row) => {
              const siteId = row.locationId + "|" + (row.locationAreaId ?? "");
              return row.capture.method === "rod" && siteMap.has(siteId)
                ? {
                    type: "inline",
                    tokens: [
                      {
                        type: "link",
                        label: row.location,
                        reference: { kind: "fishing-site", id: siteId },
                      },
                    ],
                  }
                : row.location;
            };
            sections.push(
              {
                id: "fish-prices",
                title: "各品质售价",
                paragraphs: ["金额按当前全局职业和适用事件计算。"],
                rows: {
                  columns: ["品质", "直接出售（g/条）"],
                  values: detail.prices.map((price, index) => [
                    qualityNames[[0, 1, 2, 4][index]],
                    price.raw,
                  ]),
                },
              },
              {
                id: "fish-habitats",
                title: "已收录捕获条件",
                acquisitionStatus: detail.habitats.length ? "known" : "unknown",
                rows: {
                  columns: [
                    "地点／鱼区",
                    "季节",
                    "时间",
                    "天气",
                    "方式",
                    "附加条件",
                  ],
                  values: detail.habitats.map((row) => [
                    locationCell(row),
                    row.season,
                    row.time,
                    row.weather,
                    row.method,
                    [row.magic ? "魔法鱼饵专属" : "", row.notes]
                      .filter(Boolean)
                      .join("；"),
                  ]),
                },
              },
            );
            if (pond.status === "unavailable") {
              sections.push({
                id: "fish-pond",
                title: "鱼塘养殖",
                paragraphs: ["这种鱼不能放入鱼塘养殖。"],
              });
            } else {
              sections.push(
                {
                  id: "fish-pond",
                  title: "鱼塘养殖",
                  facts: [
                    {
                      label: "初始／最大容量（条）",
                      value:
                        pond.fish.initialPopulation +
                        "／" +
                        pond.fish.maxPopulation,
                    },
                    {
                      label: "繁殖",
                      value: pond.fish.breeds
                        ? "有空位且已扩容时每 " +
                          pond.fish.spawnDays +
                          " 天繁殖1条"
                        : "不自然繁殖",
                    },
                  ],
                  paragraphs: [...pond.fish.notes],
                },
                {
                  id: "fish-pond-gates",
                  title: "鱼塘扩容",
                  paragraphs: pond.gates.length
                    ? pond.gates.map(
                        (gate) =>
                          gate.fromPopulation +
                          "→" +
                          gate.toPopulation +
                          " 条：" +
                          gate.choices.join(" 或 "),
                      )
                    : ["无需扩容。"],
                },
              );
            }
          }
        }
        if (!item && (variants.length || sources.length)) {
          const object = processingData.objects[native];
          item = {
            id,
            contentPack: object?.contentPack || sources[0]?.reward.contentPack,
            name: object?.name || sources[0]?.reward.name,
            description: "",
            sourceLabel: Input.sourceLabel(object?.contentPack),
          };
        }
        if (
          native === "SmokedFish" &&
          selected?.preserve &&
          visibleMap.has(selected.preserve.slice(3))
        ) {
          const detail = fishDetail(selected.preserve.slice(3), global);
          sections.push({
            id: "smoked-fish-prices",
            title: "各品质熏鱼售价",
            priceItemIds: [id],
            paragraphs: ["金额按当前全局职业和适用事件计算。"],
            rows: {
              columns: ["品质", "出售（g/份）"],
              values: detail.prices.map((price, index) => [
                qualityNames[[0, 1, 2, 4][index]],
                price.smoked,
              ]),
            },
          });
        }
        const acquisitions = [];
        const selectedSources = selected
          ? sources.filter(
              ({ source, reward }) =>
                reward.reachable === true &&
                selected.quality === 0 &&
                selected.preserve === (reward.roe ? "(O)" + source.id : null),
            )
          : [];
        const sourceGroups = new Map();
        for (const { source, reward } of selectedSources) {
          const group = sourceGroups.get(source.id);
          if (group) {
            group.minimum = Math.min(group.minimum, reward.population);
          } else {
            sourceGroups.set(source.id, { source, minimum: reward.population });
          }
        }
        if (selectedSources.length) {
          for (const { source, minimum } of sourceGroups.values()) {
            acquisitions.push({
              id: JSON.stringify([
                "pond-source",
                id,
                selected.preserve,
                source.id,
              ]),
              kind: "pond",
              label: source.name + "鱼塘",
              cost: "",
              quantity: "鱼群至少 " + minimum + " 条",
              condition: "达到所需鱼群后有机会产出；详细产出规则见鱼塘专题。",
              reference: { id: "(O)" + source.id },
            });
          }
          if (selectedSources.some(({ reward }) => reward.roe)) {
            const source = selectedSources.find(
              ({ reward }) => reward.roe,
            ).source;
            sections.push({
              id: "pond-product-price",
              title: "当前鱼卵售价",
              priceItemIds: [id],
              facts: [
                { label: "品质", value: qualityNames[selected.quality] },
                { label: "售价（g/份）", value: source.roePrice },
              ],
            });
          }
        }
        if (
          selected &&
          !sections.some((section) => section.priceItemIds?.includes(id))
        ) {
          const current = conditions(global);
          const prices = Processing.itemPrices(
            processingData,
            projectedFish,
            current,
            content.allows,
            {
              itemId: native,
              preserve:
                selected.preserve === null ? null : selected.preserve.slice(3),
            },
          );
          if (!prices.length && selected.preserve === null) {
            const pondPrices = new Set(
              selectedSources
                .filter((value) => !value.reward.roe)
                .map((value) =>
                  ObjectPrice.itemSalePrice(value.reward, current.pond),
                ),
            );
            if (pondPrices.size > 1) {
              throw new Error(
                "Conflicting native pond product price " + native,
              );
            }
            if (pondPrices.size) {
              prices.push({
                quality: 0,
                amount: [...pondPrices][0],
                variable: false,
              });
            }
          }
          if (prices.length) {
            sections.push({
              id: "processing-product-price",
              title: "当前口味售价",
              priceItemIds: [id],
              facts: [{ label: "口味", value: selected.flavorLabel }],
              paragraphs: prices.some((price) => price.variable)
                ? ["售价取决于投入奶酪的原始口味，当前口味不能确定唯一售价。"]
                : [],
              rows: {
                columns: ["品质", "售价（g/份）"],
                columnKinds: ["enum", "number"],
                values: prices.map((price) => [
                  qualityNames[price.quality],
                  {
                    type: "item-price",
                    itemId: id,
                    quality: price.quality,
                    preserve: selected.preserve,
                    amount: price.amount,
                  },
                ]),
              },
            });
          }
        }
        return item
          ? {
              status: "ready",
              item: describe(reference).item,
              variants,
              selectedVariantId: selected?.id || null,
              sections,
              acquisitions,
            }
          : { status: "unavailable" };
      }
      function processingFacts(global) {
        const c = conditions(global);
        const numericKey = [
          c.price,
          c.coalPrice,
          c.susan,
          ...[
            "rancher",
            "artisan",
            "fishingProfession",
            "tiller",
            "tapper",
            "blacksmith",
            "gemologist",
            "bearKnowledge",
            "artifactGuide",
          ].map((key) => c.pond[key]),
        ];
        return {
          numericKey,
          values: memo("processing-values", numericKey, () =>
            Processing.rows(processingData, projectedFish, c, content.allows),
          ),
        };
      }
      function processing(preferences, global) {
        const { numericKey, values } = processingFacts(global);
        return memo("processing-atlas", [preferences.atlas, numericKey], () =>
          Atlas.project(processingCatalogue, values, preferences.atlas),
        );
      }
      function entries() {
        active();
        return Descriptor.enumerate(
          [
            ...fish.map((row) => ({ kind: "item", id: "(O)" + row.id })),
            ...processingData.inputs.flatMap((row) => [
              { kind: "item", id: "(O)" + row.item },
              ...row.routes.map((route) => ({
                kind: "item",
                id: "(O)" + route.outputId,
              })),
            ]),
            ...ponds.fish.flatMap((row) =>
              (row.rewards || [])
                .filter((reward) => reward.id)
                .map((reward) => ({ kind: "item", id: "(O)" + reward.id })),
            ),
            ...sites.sites.map((row) => ({ kind: "fishing-site", id: row.id })),
          ],
          describe,
        );
      }
      return Object.freeze({
        entries,
        catalogue: () => catalogue,
        processingCatalogue: () => processingCatalogue,
        datasets: () => ({
          allFish,
          projectedFish,
          projectedPonds,
          projectedSites,
          visibleFishIds: visibleIds,
        }),
        allows: content.allows,
        partial: view.partial,
        conditions,
        prices,
        smoking,
        processing,
        sites: siteRows,
        siteScenario,
        pondEconomy,
        pondMaterials,
        habitatDetail,
        acquisition,
        fishDetail,
        siteDetail,
        pondDetail,
        describe,
        entityFacet,
        itemFacet,
        entity(target) {
          active();
          return target?.kind === "fish"
            ? visibleMap.get(target.id) || null
            : null;
        },
        dispose() {
          if (disposed) {
            return;
          }
          disposed = true;
          cache.clear();
        },
      });
    }
    return Object.freeze({ create });
  },
);
