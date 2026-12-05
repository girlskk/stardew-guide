(function (root, factory) {
  "use strict";
  const columns =
    typeof module === "object" && module.exports
      ? require("../../ui/semantic-columns.js")
      : root.GuideSemanticColumns;
  const atlas =
    typeof module === "object" && module.exports
      ? require("../../ui/processing-atlas-state.js")
      : root.GuideProcessingAtlasState;
  const api = factory(columns, atlas);
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.FishState = api;
  }
})(typeof window === "undefined" ? globalThis : window, (C, Atlas) => {
  "use strict";
  const schemaVersion = 9;
  const seasons = Object.freeze(["spring", "summer", "fall", "winter"]);
  const prices = Object.freeze({
    "price-normal": 0,
    "price-silver": 1,
    "price-gold": 2,
    "price-iridium": 3,
  });
  const sortKeys = Object.freeze({
    raw: [
      "name",
      "pack",
      "habitatSeasonText",
      "habitatTimeText",
      "habitatLocationText",
      ...Object.keys(prices),
      "legendary",
    ],
    smoking: [
      "name",
      "quality",
      "pack",
      "habitatSeasonText",
      "habitatTimeText",
      "habitatLocationText",
      "raw",
      "smoked",
      "gain",
    ],
    "pond-economy": [
      "name",
      "pack",
      "population",
      "roeMean",
      "roeRawIncome",
      "roeIncome",
      "materialIncome",
      "rawIncome",
      "income",
      "gain",
      "processing",
      "spawn",
    ],
    "pond-materials": [
      "name",
      "product",
      "pack",
      "population",
      "minimum",
      "quantity",
      "chance",
      "mean",
      "wait",
      "fullMean",
      "status",
    ],
    sites: [
      "name",
      "seasonLabel",
      "weatherLabel",
      "raw",
      "smoked",
      "best",
      "timeLabel",
      "depth",
      "count",
      "fish",
      "coverage",
      "notes",
    ],
  });
  const defaultsByGroup = Object.freeze({
    raw: {
      contentPacks: [],
      kind: "",
      search: "",
      season: "",
      sort: "price-normal",
      direction: -1,
    },
    smoking: {
      contentPacks: [],
      kind: "",
      quality: "all",
      search: "",
      season: "",
      sort: "gain",
      direction: -1,
    },
    "pond-economy": {
      contentPacks: [],
      population: "0",
      search: "",
      sort: "income",
      direction: -1,
      view: "economy",
    },
    "pond-materials": {
      item: "special",
      contentPacks: [],
      pop: "0",
      search: "",
      sort: "product",
      direction: 1,
    },
    sites: {
      contentPacks: [],
      season: "all",
      day: 1,
      start: 600,
      end: 2600,
      weather: "all",
      level: 10,
      depth: 5,
      perfect: 0,
      bobbers: 0,
      rod: "iridium",
      search: "",
      sort: "best",
      direction: -1,
    },
  });
  const controlFields = Object.freeze({
    raw: {
      filters: ["contentPacks", "kind", "search", "season"],
      planning: [],
    },
    smoking: {
      filters: ["contentPacks", "kind", "quality", "search", "season"],
      planning: [],
    },
    "pond-economy": {
      filters: ["contentPacks", "search"],
      planning: ["population"],
    },
    "pond-materials": {
      filters: ["item", "contentPacks", "search"],
      planning: ["pop"],
    },
    sites: {
      filters: ["contentPacks", "season", "weather", "search"],
      planning: [
        "day",
        "start",
        "end",
        "level",
        "depth",
        "perfect",
        "bobbers",
        "rod",
      ],
    },
  });
  const columnKeys = Object.freeze({
    "raw-fish-table": sortKeys.raw,
    "smoking-table": sortKeys.smoking,
    "pond-table": sortKeys["pond-economy"],
    "pond-material-table": sortKeys["pond-materials"],
    "fishing-sites-table": sortKeys.sites,
  });
  const columnDefaults = {
    "raw-fish-table": {
      order: [
        "name",
        "pack",
        "habitatSeasonText",
        "habitatTimeText",
        "habitatLocationText",
        "price-normal",
        "price-silver",
        "price-gold",
        "price-iridium",
        "legendary",
      ],
      hidden: [],
    },
    "smoking-table": {
      order: [
        "name",
        "pack",
        "habitatSeasonText",
        "habitatTimeText",
        "habitatLocationText",
        "quality",
        "raw",
        "smoked",
        "gain",
      ],
      hidden: [],
    },
    "pond-table": {
      order: [
        "name",
        "pack",
        "roeMean",
        "roeRawIncome",
        "roeIncome",
        "materialIncome",
        "rawIncome",
        "income",
        "gain",
        "population",
        "processing",
        "spawn",
      ],
      hidden: ["population", "processing", "spawn"],
    },
    "pond-material-table": {
      order: [
        "name",
        "pack",
        "product",
        "minimum",
        "quantity",
        "chance",
        "wait",
        "mean",
        "fullMean",
        "status",
        "population",
      ],
      hidden: ["status", "population"],
    },
    "fishing-sites-table": {
      order: [
        "name",
        "seasonLabel",
        "weatherLabel",
        "raw",
        "smoked",
        "best",
        "timeLabel",
        "fish",
        "coverage",
        "depth",
        "count",
        "notes",
      ],
      hidden: ["depth", "count"],
    },
  };
  const labels = Object.freeze({
    name: "鱼类",
    pack: "来源",
    habitatSeasonText: "季节",
    habitatTimeText: "时间",
    habitatLocationText: "地点",
    "price-normal": "普通",
    "price-silver": "银星",
    "price-gold": "金星",
    "price-iridium": "铱星",
    legendary: "类别",
    quality: "品质",
    raw: "直卖收益",
    smoked: "加工后收益",
    gain: "加工增值",
    population: "鱼群／上限",
    roeMean: "鱼卵日均份数",
    roeRawIncome: "鱼卵直卖 g/日",
    roeIncome: "鱼卵加工 g/日",
    materialIncome: "材料出售 g/日",
    rawIncome: "全部直卖合计 g/日",
    income: "鱼卵加工后合计 g/日",
    processing: "鱼卵每批加工天数",
    spawn: "繁殖间隔",
    product: "材料",
    minimum: "最低鱼群",
    quantity: "当前单次份数",
    chance: "每日产出概率",
    mean: "日均份数/塘",
    wait: "平均产出间隔/天",
    fullMean: "满塘日均份数",
    status: "产出状态",
    seasonLabel: "季节",
    weatherLabel: "天气",
    best: "择优收益",
    timeLabel: "时段",
    depth: "水深",
    count: "鱼种数",
    fish: "鱼种",
    coverage: "覆盖",
    notes: "备注",
  });
  const textColumns = new Set([
    "name",
    "pack",
    "habitatSeasonText",
    "habitatTimeText",
    "habitatLocationText",
    "legendary",
    "product",
    "status",
    "seasonLabel",
    "weatherLabel",
    "timeLabel",
    "fish",
    "notes",
  ]);
  const units = Object.freeze({
    raw: "g/条",
    smoked: "g/条",
    gain: "g/条",
    best: "g/条",
    population: "条",
    roeMean: "份/日",
    roeRawIncome: "g/日",
    roeIncome: "g/日",
    materialIncome: "g/日",
    rawIncome: "g/日",
    income: "g/日",
    processing: "天/批",
    spawn: "天",
    minimum: "条",
    quantity: "份",
    chance: "概率",
    mean: "份/日",
    wait: "天",
    fullMean: "份/日",
    count: "种",
    depth: "格",
    coverage: "比例",
  });
  function columnDefinitions(tableId) {
    if (!Object.hasOwn(columnKeys, tableId)) {
      throw new Error("Unknown fish semantic table: " + tableId);
    }
    return C.applyDefaults(
      columnKeys[tableId].map((id, index) => {
        const price = Object.hasOwn(prices, id);
        const site = tableId === "fishing-sites-table";
        const pond = tableId === "pond-table";
        let label = labels[id];
        if (pond && id === "gain") {
          label = "加工增值 g/塘/日";
        }
        if (site && id === "name") {
          label = "钓点";
        }
        if (site && id === "raw") {
          label = "直卖期望收益";
        }
        const getValue = price
          ? (record, context) => {
              if (!context || !Number.isInteger(context.profession)) {
                throw new Error(
                  "Fish price columns require explicit profession",
                );
              }
              return (context.rivera ? record.riveraPrices : record.prices)[
                context.profession
              ][prices[id]];
            }
          : id === "quantity"
            ? (record) => record.quantityMean
            : id === "coverage"
              ? (record) =>
                  record.count ? record.coverageCount / record.count : null
              : (record) => record[id];
        const format = (value, record) => {
          if (id === "quality") {
            return ["普通", "银星", "金星", "铱星"][value];
          }
          if (id === "legendary") {
            return value ? "传说鱼" : "一般鱼类";
          }
          if (id === "quantity") {
            return record.quantity;
          }
          if (id === "coverage") {
            return (
              C.formatNumber(record.coverageCount) +
              " / " +
              C.formatNumber(record.count)
            );
          }
          if (id === "chance") {
            return value == null ? "—" : C.formatNumber(value * 100) + "%";
          }
          if (id === "population" && record.maxPopulation != null) {
            return (
              C.formatNumber(value) +
              " / " +
              C.formatNumber(record.maxPopulation)
            );
          }
          if (id === "spawn") {
            return record.breeds ? C.formatNumber(value) + " 天" : "不繁殖";
          }
          if (id === "processing") {
            return record.hasRoe === false ? "—" : C.formatDeviceDays(value);
          }
          return typeof value === "number"
            ? C.formatNumber(value, price ? "g/条" : units[id] || null)
            : String(value ?? "—");
        };
        return {
          id,
          label,
          kind: textColumns.has(id) ? "text" : "number",
          unit:
            pond && id === "gain"
              ? "g/塘/日"
              : price
                ? "g/条"
                : units[id] || null,
          fixed: id === "name",
          defaultOrder: index,
          getValue,
          format,
        };
      }),
      columnDefaults[tableId],
    );
  }

  const record = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  const one = (v, values, fallback) => (values.includes(v) ? v : fallback);
  const text = (v) => (typeof v === "string" ? v : "");
  function number(v, fallback, min, max, integer = true) {
    const n =
      typeof v === "number"
        ? v
        : typeof v === "string" && v.trim() !== ""
          ? Number(v)
          : NaN;
    const value = Number.isFinite(n)
      ? Math.max(min, Math.min(max, n))
      : fallback;
    return integer ? Math.floor(value) : value;
  }
  function time(v, fallback, start) {
    const n = number(v, fallback, 600, 2600);
    const minutes = Math.floor(n / 100) * 60 + (n % 100);
    return (n % 100) % 30 === 0 &&
      n % 100 < 60 &&
      minutes >= 360 + (start ? 0 : 30) &&
      minutes <= 1560 - (start ? 30 : 0)
      ? n
      : fallback;
  }
  function normalizeGroup(data, name, value) {
    if (!Object.hasOwn(defaultsByGroup, name)) {
      throw new Error("Unknown fish state group: " + name);
    }
    const input = record(value) ? value : {};
    const out = { ...defaultsByGroup[name] };
    const contentPacks = data.contentPacks || [];
    out.contentPacks = Array.isArray(input.contentPacks)
      ? contentPacks.filter((id) => input.contentPacks.includes(id))
      : [...contentPacks];
    if (name === "sites") {
      Object.assign(out, {
        season: one(input.season, ["all", ...seasons], "all"),
        day: number(input.day, 1, 1, 28),
        start: time(input.start, 600, true),
        end: time(input.end, 2600, false),
        weather: one(input.weather, ["all", "dry", "rain"], "all"),
        level: number(input.level, 10, 0, 30),
        depth: input.depth === "all" ? "all" : number(input.depth, 5, 0, 5),
        perfect: number(input.perfect, 0, 0, 100, false),
        rod: one(input.rod, ["iridium", "advanced"], "iridium"),
        search: text(input.search),
      });
      out.bobbers = number(input.bobbers, 0, 0, out.rod === "advanced" ? 2 : 1);
    } else {
      Object.assign(out, { search: text(input.search) });
      if (name === "raw") {
        Object.assign(out, {
          kind: one(input.kind, ["", "normal", "legendary"], ""),
          season: one(input.season, ["", ...seasons], ""),
        });
      }
      if (name === "smoking") {
        Object.assign(out, {
          kind: one(input.kind, ["", "normal", "legendary"], ""),
          quality: one(input.quality, ["all", "0", "1", "2", "3"], "all"),
          season: one(input.season, ["", ...seasons], ""),
        });
      }
      if (name === "pond-economy") {
        Object.assign(out, {
          population: one(
            input.population,
            Array.from({ length: 11 }, (_, i) => String(i)),
            "0",
          ),
          view: one(input.view, ["economy", "materials"], "economy"),
        });
      }
      if (name === "pond-materials") {
        Object.assign(out, {
          item: one(
            input.item,
            ["special", "all", "roe", ...(data.materialIds || [])],
            "special",
          ),
          pop: one(
            input.pop,
            Array.from({ length: 11 }, (_, i) => String(i)),
            "0",
          ),
        });
      }
    }
    out.sort = one(input.sort, sortKeys[name], out.sort);
    out.direction = one(input.direction, [-1, 1], out.direction);
    return out;
  }
  function normalizeVisible(id, value) {
    const definitions = columnDefinitions(id);
    return Array.isArray(value)
      ? definitions
          .filter((column) => column.fixed || value.includes(column.id))
          .map((column) => column.id)
      : C.defaultVisible(definitions);
  }
  function normalize(data, value) {
    const input =
      record(value) && value.schemaVersion === schemaVersion ? value : {};
    const groups = {};
    const columns = {};
    const visibleColumns = {};
    for (const name of Object.keys(defaultsByGroup)) {
      groups[name] = normalizeGroup(data, name, input.groups?.[name]);
    }
    for (const id of Object.keys(columnKeys)) {
      columns[id] = C.normalizeOrder(
        columnDefinitions(id),
        input.columns?.[id],
      );
      visibleColumns[id] = normalizeVisible(id, input.visibleColumns?.[id]);
    }
    return {
      schemaVersion,
      groups,
      atlas: Atlas.normalize(data.processing, input.atlas),
      pondSeason: one(input.pondSeason, ["all", ...seasons], "all"),
      columns,
      visibleColumns,
    };
  }
  const defaults = (data) => normalize(data, null);
  function resetValues(data, name, section) {
    const fields = controlFields[name]?.[section];
    if (!fields) {
      throw new TypeError("Unknown fish control section");
    }
    const initial = normalizeGroup(data, name, {});
    return Object.fromEntries(fields.map((id) => [id, initial[id]]));
  }
  function patch(data, current, name, change) {
    const previous = normalize(data, current);
    if (name === "atlas") {
      return {
        ...previous,
        atlas: Atlas.patch(data.processing, previous.atlas, change),
      };
    }
    if (name === "pondSeason") {
      return {
        ...previous,
        pondSeason: one(change, ["all", ...seasons], "all"),
      };
    }
    return {
      ...previous,
      groups: {
        ...previous.groups,
        [name]: normalizeGroup(data, name, {
          ...previous.groups[name],
          ...(record(change) ? change : {}),
        }),
      },
    };
  }
  function setColumns(data, current, id, order) {
    const previous = normalize(data, current);
    return {
      ...previous,
      columns: {
        ...previous.columns,
        [id]: C.normalizeOrder(columnDefinitions(id), order),
      },
    };
  }
  function setVisibleColumns(data, current, id, visible) {
    const previous = normalize(data, current);
    return {
      ...previous,
      visibleColumns: {
        ...previous.visibleColumns,
        [id]: normalizeVisible(id, visible),
      },
    };
  }
  return Object.freeze({
    schemaVersion,
    seasons,
    prices,
    sortKeys,
    columnKeys,
    columnDefinitions,
    defaultsByGroup,
    controlFields,
    resetValues,
    normalizeGroup,
    normalize,
    defaults,
    patch,
    setColumns,
    setVisibleColumns,
  });
});
