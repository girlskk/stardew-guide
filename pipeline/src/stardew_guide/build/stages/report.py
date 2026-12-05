import html
import json
import math
import os
import re
import sys
from pathlib import Path

from stardew_guide.data.content_packs_crops import (
    metadata as crop_content_metadata,
)
from stardew_guide.data.content_packs_crops import (
    route_packs,
)
from stardew_guide.data.guide_context import (
    IS_VANILLA,
    PROFILE,
    SOURCE_W,
    asset,
    provenance,
)
from stardew_guide.data.plant_acquisition import build as build_plant_sources
from stardew_guide.data.plant_acquisition import note_text
from stardew_guide.render.farming_professions import enrich_professions

sys.path.insert(0, str(Path.cwd() / ".build/dependencies/pylibs"))

from stardew_guide.data.animal_data import equipment_ids as animal_equipment_ids
from stardew_guide.data.content_packs import catalogue as content_catalogue
from stardew_guide.data.cooking_sources import load as load_localized_sources
from stardew_guide.data.fish_processing import equipment_ids as fish_equipment_ids
from stardew_guide.data.processing_equipment import (
    build as build_equipment,
)
from stardew_guide.data.processing_equipment import (
    catalogue_domains,
)
from stardew_guide.domain.crops import professions as profession_rules
from stardew_guide.domain.crops.prices import sell
from stardew_guide.domain.crops.returns import require_kind_id
from stardew_guide.domain.crops.unlock import classify
from stardew_guide.domain.processing.recipe_audit import summary as recipe_summary
from stardew_guide.domain.shared.recipe_identity import route_identity
from stardew_guide.render.acquisition_cells import (
    cell as acquisition_cell,
)
from stardew_guide.render.acquisition_cells import (
    text as acquisition_text,
)
from stardew_guide.render.crop_inputs import (
    column_options,
    native_item_metadata,
)
from stardew_guide.render.crop_inputs import (
    prepare as prepare_crop_inputs,
)
from stardew_guide.render.crop_layout import table_variants
from stardew_guide.render.crop_page import render_page as render_crop_page
from stardew_guide.render.global_controls import assets as global_assets
from stardew_guide.render.global_controls import (
    context_script,
    script_source,
)
from stardew_guide.render.global_controls import (
    controls as global_controls,
)
from stardew_guide.render.page_assembly import PageAssembly
from stardew_guide.render.page_assets import json_script, report_handbook_link
from stardew_guide.render.planting_fertilizer import enrich_fertilizer
from stardew_guide.render.planting_methods import build as build_planting_methods
from stardew_guide.render.planting_selected import enrich_selected
from stardew_guide.render.priority_report import build as build_priority
from stardew_guide.render.processing_page import render_page as render_processing_page
from stardew_guide.render.seasonal_report import build as build_seasonal
from stardew_guide.render.tables import format_number, table

W = Path.cwd()
REPORT_HANDBOOK_LINK = report_handbook_link(
    os.environ.get("STARDEW_GUIDE_REPORT_HANDBOOK")
)
OUT = W.parent / "outputs"
OUT.mkdir(exist_ok=True)

structured_only = sys.argv[1:] == ["--structured-only"]
D = json.loads((W / "results.json").read_text("utf8"))
P = D["plants"]
objects_by_id = D["objects"]
R = D["routes"]
MN = D["machines"]
for plant in P:
    require_kind_id(plant)
PLANT_SOURCES = build_plant_sources(D)
PLANT_SEASONS = {plant["seed"]: plant["seasons"] for plant in P}
FP = profession_rules.scenarios(D)
FP.update(
    {
        "bear:" + mode: data
        for mode, data in profession_rules.scenarios(D, bear=True).items()
    }
)
EVENT_FP = {}
if D.get("priceEvents"):
    for event_id in D["priceEvents"]:
        variants = profession_rules.scenarios(D, events={event_id: True})
        variants.update(
            {
                "bear:" + mode: data
                for mode, data in profession_rules.scenarios(
                    D, bear=True, events={event_id: True}
                ).items()
            }
        )
        EVENT_FP[event_id] = variants
FPL = {mode: {p["seed"]: p for p in data["plants"]} for mode, data in FP.items()}
CHECK_DATE = str(provenance().get("checkedAt", provenance().get("capturedAt", "未知")))[
    :10
]
ENV_LABEL = provenance().get("environmentLabel", "原版" if IS_VANILLA else "已安装 Mod")


def f(v, n=0):
    if v is None:
        return "—"
    if isinstance(v, str):
        return v
    return format_number(v, "g" if n == 0 else None)


def esc(v):
    return html.escape(str(v))


def m(i):
    return MN.get(i, [i])[0]


seasons = {"spring": "春", "summer": "夏", "fall": "秋", "winter": "冬"}
names = {"MC": "更多作物", "MF": "更多花卉", "SVE": "SVE", "RSV": "山脊村", "V": "原版"}


def label(p):
    return p["name"] + "（" + names.get(p["pack"], p["pack"]) + "）"


def duration(s):
    if s.get("bulk"):
        return "1天（次日批量完成；非逐件设备日）"
    if s.get("days"):
        return f(s["days"], 1) + "天" + ("（次日早晨）" if s["days"] == 1 else "")
    v = s.get("minutes", 0) or 0
    note = (
        "；室外基准，室内耗时×2，雨天停机"
        if s["machine"] == "Cornucopia_DryingRack"
        else ""
    )
    days = v / 1600
    return ("<0.1" if 0 < days < 0.1 else f(days, 1)) + "天" + note


def times(r):
    return (
        "；".join(m(s["machine"]) + "：" + duration(s) for s in r["steps"])
        if r
        else "—"
    )


def mdtable(headers, rows):
    return (
        "| "
        + " | ".join(headers)
        + " |\n|"
        + "|".join(["---"] * len(headers))
        + "|\n"
        + "".join(
            "| "
            + " | ".join(str(x).replace("|", "/").replace("\n", " ") for x in row)
            + " |\n"
            for row in rows
        )
    )


def besttext(p):
    if len(p["yields"]) > 1:
        return "各产物分别择优（含直接出售）"
    return (
        p["best"]["path"]
        if p["best"] and p["best"]["net"] > p["direct"]
        else "直接出售"
    )


def future_status(p):
    return PLANT_SOURCES[p["seed"]]["summary"]


summary = (
    f"""# 星露谷种植与加工手册：{ENV_LABEL}

核验日期：{CHECK_DATE}。本页为公共规划，不读取或推断读者的个人存档。

## 收益口径

- 默认普通品质、无职业加成、100%利润率；顶部统一维护职业和已解锁事件。熊的知识使美洲大树莓、黑莓售价变为3倍，不提高以其基础价格计算的加工品售价。
- 室外可选每季新种或跨季连续种植；静态参考采用跨季连续种植、首季1日。"""
    """每季新种按各季所选日期正常计算；跨季区间首季正常新种，后季复收按已成熟植株估算，收获次数为剩余天数除以复收间隔向下取整，不追踪前季是否成熟及末次收获日。"""
    """非复收作物每季新种，断季重开，冬春相邻，四季作物采用春起有限首年。"""
    """单季显示本季利润，全部为各适生季总利润的季均值；全部日期在新种模式用于每季，在连续模式仅用于区间首季，后续复收季固定28天。"""
    """新种即使零收获仍扣初种，下一批不能在当季成熟则不补种，成熟复收不重复扣首次种苗；收获后可在季后加工。"""
    """
- 净利扣利润种苗成本和加工辅料，不扣机器、肥料、人工、支援作物面积。无金币购买途径的作物按已获得种苗估值，种苗成本计0g；尚未拥有请忽略。有购买途径但报价未知时，仅实际新种投入期间的利润留空。
- 额外收获按运行数据的概率计算期望值，不保证每次获得该数量。
- 复收长期收益按成熟后的日均产量计算；果树和灌木按已成熟植株，不与新种农田混排。
- 每个原料增值与设备周转效率是不同目标。普通机器按1600加工分钟折算设备日；磨坊按隔夜批量转换，不计算逐件设备日效率。
- 高品质、随机副产物、巨型作物、天气停机、原料库存与无法解析的配方不纳入本页全局最优声明。
- 原版环境使用独立原版作物、商店与机器数据。Mod环境显示当前安装组合的已核验规则；苏珊酒价奖励由全局已解锁事件条件控制，领域模型据此重算适用售价与收益。

## 获取条件

种苗参考报价按商店价格或材料价值计算。季节、剧情、兑换、限量等条件保留在“种苗获取与备注”；存在报价不代表读者已解锁。参考报价与利润所扣成本分别保留，0g经营成本不表示可以免费获取。

## 使用顺序

先选环境，再选季节、种植方式、日期、生长肥料与已有设备。先看获取条件和成本，再比较同一目标下的收益。所有“最佳”仅在已建模路线中成立。

"""
)

honeyrows = []
honeyseeds = []
honeysorts = []
honey_facts = {}
honey_strings = asset("Strings/Objects.zh-CN")
extra_outputs = asset("selph.ExtraMachineConfig/ExtraOutputs", default={})
bee_machine = asset("Data/Machines").get("(BC)10", {})
bee_hooks = set()
for bee_rule in bee_machine.get("OutputRules") or []:
    for output in bee_rule.get("OutputItem") or []:
        for key, value in (output.get("CustomData") or {}).items():
            if key.endswith(".ExtraOutputIds") and isinstance(value, str):
                bee_hooks.update(x.strip() for x in value.split(","))
extra_outputs = {key: value for key, value in extra_outputs.items() if key in bee_hooks}
for p in sorted(P, key=lambda p: p["base"], reverse=True):
    if require_kind_id(p) != "crop" or objects_by_id[p["item"]]["category"] != -80:
        continue
    honeyseeds.append(p["seed"])
    flower_name = objects_by_id[p["item"]]["name"]
    honey_name = honey_strings.get(
        "Honey_Flavored_(O)" + p["item"] + "_Name", honey_strings["Honey_Flavored_Name"]
    ).format(flower_name, flower_name.lower())
    hp = math.floor((100 + 2 * p["base"]) * 1.4 + 1e-8)
    extra = {mode: [] for mode in FP}
    extra_facts = []
    for rule_id, rule in extra_outputs.items():
        condition = rule.get("Condition") or ""
        chance = re.search(r"RANDOM ([0-9.]+)", condition)
        preserve_tags = re.findall(r"preserve_sheet_index_([A-Za-z0-9_.]+)", condition)
        if not chance or p["item"].lower() not in [x.lower() for x in preserve_tags]:
            continue
        iid = re.sub(r"^\(O\)", "", rule.get("ItemId", ""))
        if iid not in objects_by_id:
            continue
        probability = float(chance[1])
        extra_facts.append(
            {"ruleId": rule_id, "itemId": iid, "probability": probability}
        )
        for mode in FP:
            value = sell(D, iid, objects_by_id[iid]["price"], mode)
            extra[mode].append(
                f"{probability:.0%}"
                + objects_by_id[iid]["name"]
                + "（期望另＋"
                + f(probability * value)
                + "g/批）"
            )
    sales = {mode: sell(D, "340", 100 + 2 * p["base"], mode) for mode in FP}
    extras = {
        mode: "；".join(values)
        or ("—" if IS_VANILLA or extra_outputs else "额外副产物尚待核验")
        for mode, values in extra.items()
    }
    condition_values = {
        mode: {"sale": sale, "extra": extras[mode]}
        for mode, sale in sales.items()
        if not mode.startswith("bear:")
        or (sale, extras[mode]) != (sales[mode[5:]], extras[mode[5:]])
    }
    honey_facts[p["seed"]] = {
        "honeyName": honey_name,
        "base": p["base"],
        "values": condition_values,
        "extraOutputs": extra_facts,
        "extraPacks": ["MF"],
    }
    honeyrows.append(
        [
            esc(label(p)),
            esc(honey_name),
            f(p["base"]),
            p["growth"],
            "".join(seasons[x] for x in p["seasons"]),
            f(sales["none"]),
            f(sales["none"] / 4),
            extras["none"],
            acquisition_cell(p["seed"], PLANT_SOURCES[p["seed"]]),
        ]
    )
    honeysorts.append(
        [
            label(p),
            honey_name,
            p["base"],
            p["growth"],
            "".join(seasons[x] for x in p["seasons"]),
            sales["none"],
            sales["none"] / 4,
            extras["none"],
            acquisition_text(PLANT_SOURCES[p["seed"]]),
        ]
    )


def aging_row(index, a):
    return [
        esc(a["name"]),
        esc(a["path"]),
        f(a["rawCount"], 1),
        f(a["days"], 1),
        *[
            f(FP["none"]["aging"][index][field])
            for field in ["gross", "perRaw", "extraPerCaskDay"]
        ],
    ]


aging_order = sorted(
    enumerate(D["aging"]), key=lambda pair: pair[1]["extraPerCaskDay"], reverse=True
)
agerows = [aging_row(index, a) for index, a in aging_order]
aging_sources = [a["plantingId"] for _, a in aging_order]
aging_packs = [
    route_packs(
        next(
            r
            for r in R[a["item"]]
            if route_identity(a["item"], r, seed=a["plantingId"]) == a["routeId"]
        )
    )
    for _, a in aging_order
]
agingsorts = [
    [
        a["name"],
        a["path"],
        a["rawCount"],
        a["days"],
        *[
            FP["none"]["aging"][index][field]
            for field in ["gross", "perRaw", "extraPerCaskDay"]
        ],
    ]
    for index, a in aging_order
]
aging_facts = {}
for index, a in aging_order:
    route = next(
        r
        for r in R[a["item"]]
        if route_identity(a["item"], r, seed=a["plantingId"]) == a["routeId"]
    )
    values = {
        mode: {
            field: variant["aging"][index][field]
            for field in ("gross", "perRaw", "extraPerCaskDay")
        }
        for mode, variant in FP.items()
    }
    values = {
        mode: value
        for mode, value in values.items()
        if not mode.startswith("bear:") or value != values[mode[5:]]
    }
    for event_id, variants in EVENT_FP.items():
        for mode, value in values.items():
            active = next(
                row for row in variants[mode]["aging"] if row["routeId"] == a["routeId"]
            )
            changed = {
                field: active[field]
                for field in ("gross", "perRaw", "extraPerCaskDay")
                if active[field] != value[field]
            }
            if changed:
                value.setdefault("eventValues", {})[event_id] = changed
    aging_facts[a["routeId"]] = {
        "plantingId": a["plantingId"],
        "itemId": a["item"],
        "name": a["name"],
        "path": a["path"],
        "rawCount": a["rawCount"],
        "days": a["days"],
        "values": values,
        "contentPacks": route_packs(route),
        "coalUnits": sum(n for item, n in route.get("extraCost", []) if item == "382")
        / route["rawCount"],
        "coalReferencePrice": objects_by_id["382"]["price"],
    }

# Short markdown source for the readable offline summary.
summary += (
    "\n## 环境说明\n\n"
    + ENV_LABEL
    + "。原版与Mod分别构建；标签表示来源。公共环境不含个人库存与解锁状态。\n"
)
summary += "\n本文静态参考数值中，煤炭辅料按快照直接售价15g/个计值；交互HTML报告使用顶部全局计算条件（煤炭默认250g/个），并实时重新选择路线。\n"

unlock_data = [
    dict(
        label=label(p),
        name=p["name"],
        seed=p["seed"],
        seasons=p["seasons"],
        kind=p["kind"],
        kindId=require_kind_id(p),
        unlock=classify(p["seedPurchaseAvailable"])[0],
        unlockLabel=classify(p["seedPurchaseAvailable"])[1],
        purchaseSummary=future_status(p) + " " + note_text(PLANT_SOURCES[p["seed"]]),
    )
    for p in P
]
visible_ids = {plant["seed"] for plant in unlock_data if plant["unlock"] != "disabled"}


def source(relative):
    return (W / relative).read_text("utf8")


method_data, method_facts = build_planting_methods(
    D, profession="artisan", bear=False, times=times
)

extracted = json.loads((W / "extracted.json").read_text("utf8"))
crop_data = extracted["crops"]
enrich_fertilizer(method_data, D, crop_data, method_facts)
enrich_selected(method_data, D, method_facts)
enrich_professions(method_data, D, crop_data)
native_localizer = load_localized_sources(SOURCE_W, PROFILE)["localizer"]


def native_item(native_id):
    return native_item_metadata(
        native_id, extracted["objects"], native_localizer.resolve
    )


for fertilizer in method_data["fertilizers"]:
    fertilizer["item"] = (
        None if fertilizer["id"] == "none" else native_item(fertilizer["id"])
    )
view_memberships = {}
planting_assemblies = (
    None
    if structured_only
    else {embedded: PageAssembly(source) for embedded in (False, True)}
)
seasonal_html, seasonal_md, seasonal_meta = build_seasonal(
    P,
    f,
    label,
    besttext,
    times,
    table,
    mdtable,
    lambda p, getter, formatter=str: formatter(getter(FPL["none"][p["seed"]])),
    PLANT_SOURCES,
    data=D,
    sort_value=lambda p, getter: getter(FPL["none"][p["seed"]]),
    visible_ids=visible_ids,
    source=source,
    memberships=view_memberships,
    comparison_devices=method_data["selectionDevices"],
    assemblies=planting_assemblies,
    structured_only=structured_only,
)
produce_labels = {
    "category:-75": "蔬菜",
    "category:-79": "水果",
    "tag:herb_item": "草药",
    "category:-80": "花",
    "category:-81": "采集物",
    "category:-74": "种子",
    "category:-16": "纤维",
    "category:-17": "其他食材",
    "category:0": "其他产物",
}
produce_ids = {type_id for p in P for type_id in p["produceTypeIds"]}
source_owners = {p["pack"] for p in P}
query_catalogue = {
    "sources": ([{"id": "V", "label": "原版"}] if "V" in source_owners else [])
    + [
        {"id": p["id"], "label": p["name"]}
        for p in content_catalogue()
        if p["id"] in source_owners
    ],
    "plants": [
        {
            "id": p["seed"],
            "label": label(p),
            "pack": p["pack"],
            "nativeSeedId": p["nativeSeedId"],
            "harvestRuleId": p["harvestRuleId"],
            "kindId": require_kind_id(p),
            "produceTypeIds": p["produceTypeIds"],
            "produceTypesByItem": p["produceTypesByItem"],
        }
        for p in P
    ],
    "kinds": [
        {"id": "crop", "label": "作物"},
        {"id": "fruit-tree", "label": "果树"},
        {"id": "bush", "label": "灌木"},
    ],
    "produceTypes": [
        {
            "id": type_id,
            "label": produce_labels.get(
                type_id, "其他（" + type_id.split(":", 1)[1] + "）"
            ),
        }
        for type_id in sorted(
            produce_ids,
            key=lambda value: (
                list(produce_labels).index(value)
                if value in produce_labels
                else len(produce_labels),
                value,
            ),
        )
    ],
}
catalogue_data = {
    "profile": PROFILE,
    **query_catalogue,
    "devices": [
        {
            "id": device["id"],
            "label": device["name"],
            "chain": device["chain"],
            "machines": device["machines"],
        }
        for device in method_data["selectionDevices"]
    ],
    "fertilizers": [
        {"id": fertilizer["id"], "label": fertilizer["name"]}
        for fertilizer in method_data["fertilizers"]
    ],
}
view_memberships.update(
    {"honey": honeyseeds, "aging": [a["routeId"] for _, a in aging_order]}
)
view_facts = {
    "plants": {
        p["seed"]: {
            "itemId": p["item"],
            "nativeSeedId": p["nativeSeedId"],
            "harvestRuleId": p["harvestRuleId"],
            "kindLabel": p["kind"],
            "yield": p["yield"],
            "dates": p.get("dates", []),
            "seedItem": native_item(p["nativeSeedId"]),
        }
        for p in P
    },
    "memberships": view_memberships,
    "honey": honey_facts,
    "aging": aging_facts,
}
crop_inputs = prepare_crop_inputs(
    D,
    crop_data,
    unlock_data,
    method_data,
    PLANT_SOURCES,
    crop_content_metadata(D),
    views=view_facts,
)
(W / "crop-page-model.json").write_text(
    json.dumps(crop_inputs, ensure_ascii=False), encoding="utf8"
)
if structured_only:
    sys.exit(0)
(OUT / "星露谷Mod四季收益排名.md").write_text(seasonal_md, encoding="utf8")
(W / "seasonal-check.json").write_text(
    json.dumps(seasonal_meta, ensure_ascii=False, indent=2), encoding="utf8"
)
(OUT / "星露谷Mod收益分析.md").write_text(summary, encoding="utf8")

# Both layouts consume these exact row records. Disabled planting rows are
# projected by stable ID before rendering; no embedded HTML is parsed or cut.
honey_tables = table_variants(
    table,
    [
        "花",
        "花蜜名称",
        "基础价",
        "初熟天",
        "季节",
        "蜂蜜售价/批",
        "每蜂房日均",
        "额外副产物",
        "种苗获取与备注",
    ],
    honeyrows,
    visible_ids=visible_ids,
    plant_ids=honeyseeds,
    planting_role="honey",
    applicable_seasons=[PLANT_SEASONS[seed] for seed in honeyseeds],
    sort_values=honeysorts,
    assemblies=planting_assemblies,
    identity="view:planting:honey:table",
    **column_options("honey"),
)
# Aging has source identities rather than planting rows; retain its complete
# established route coverage in both layouts, including source-only records.
aging_tables = table_variants(
    table,
    [
        "原料",
        "路线",
        "主原料数",
        "额外陈酿天",
        "成品售价/批",
        "扣辅料净回款/主原料",
        "陈酿额外增值/木桶日",
    ],
    agerows,
    visible_ids=set(aging_sources),
    row_packs=aging_packs,
    source_plant_ids=aging_sources,
    entity_ids=[a["routeId"] for _, a in aging_order],
    planting_role="aging",
    applicable_seasons=[PLANT_SEASONS[seed] for seed in aging_sources],
    sort_values=agingsorts,
    assemblies=planting_assemblies,
    identity="view:planting:aging:table",
    **column_options("aging"),
)


def planting_page(*, embedded):
    mode = "embedded" if embedded else "standalone"
    assembly = planting_assemblies[embedded]
    reader = assembly.source
    markup = render_crop_page(
        seasonal=seasonal_html[mode]
        + json_script(
            "planting-catalogue-data", catalogue_data, method=True, assembly=assembly
        ),
        honey=honey_tables[mode],
        aging=aging_tables[mode],
        crop_inputs=crop_inputs,
        profile=PROFILE,
        environment_label=ENV_LABEL,
        embedded=embedded,
        global_assets=("" if embedded else REPORT_HANDBOOK_LINK)
        + global_assets(
            embedded=embedded, profile=PROFILE, source=reader, assembly=assembly
        ),
        global_controls=global_controls(),
        source=reader,
        assembly=assembly,
    )
    return assembly.finish(markup)


(W / "recipe-audit-summary.json").write_text(
    json.dumps(recipe_summary(D, provenance()), ensure_ascii=False, indent=2),
    encoding="utf8",
)
planting_standalone = planting_page(embedded=False)
planting_embedded = planting_page(embedded=True)
page = planting_standalone["html"]
planting_base = planting_embedded["html"]
(OUT / "星露谷Mod收益全表.html").write_text(page, encoding="utf8")

processing_section_devices = {}
processing_assemblies = {embedded: PageAssembly(source) for embedded in (False, True)}
(
    priority_html,
    priority_embedded_html,
    priority_standalone_registry,
    priority_registry,
    priority_counts,
) = build_priority(
    D,
    f,
    table,
    PLANT_SOURCES,
    source_catalogue=query_catalogue["sources"],
    section_devices=processing_section_devices,
    assemblies=processing_assemblies,
)

equipment_domains = {}
crop_equipment_ids = {
    mid
    for routes in R.values()
    for route in routes
    if not route["disabled"]
    for mid in route["machines"]
}
if D["aging"]:
    crop_equipment_ids.add("163")
for domain, ids in (
    ("crops", crop_equipment_ids),
    ("animals", animal_equipment_ids()),
    ("fish", fish_equipment_ids()),
):
    for mid in ids:
        equipment_domains.setdefault(mid, []).append(domain)
equipment_domains = catalogue_domains(
    profile=PROFILE,
    machines=asset("Data/Machines"),
    big_craftables=asset("Data/BigCraftables"),
    route_domains=equipment_domains,
)
processing_equipment = build_equipment(D, device_domains=equipment_domains)
equipment_owners = {device["contentPack"] for device in processing_equipment["devices"]}
equipment_sources = (
    [{"id": "V", "label": "原版"}] if "V" in equipment_owners else []
) + [
    {"id": pack["id"], "label": pack["name"]}
    for pack in content_catalogue()
    if pack["id"] in equipment_owners
]
processing_devices = {}
for routes in R.values():
    for route in routes:
        if route["disabled"]:
            continue
        machines = list(route["machines"])
        identifier = (
            machines[0] if len(machines) == 1 else "chain:" + "|".join(machines)
        )
        processing_devices[identifier] = {
            "id": identifier,
            "label": " → ".join(MN[mid][0] for mid in machines),
            "chain": len(machines) > 1,
            "machines": machines,
        }
processing_catalogue = {
    "conditionCoverage": D["conditionCoverage"],
    "profile": "vanilla" if IS_VANILLA else "modded",
    **query_catalogue,
    "equipmentSources": equipment_sources,
    "sectionDevices": processing_section_devices,
    "devices": [
        processing_devices[identifier] for identifier in sorted(processing_devices)
    ],
}


# The two views select their body and registry before composition. No completed
# standalone page is parsed, cut, or substituted to produce an embedded page.
def processing_page(*, embedded):
    assembly = processing_assemblies[embedded]
    reader = assembly.source
    markup = render_processing_page(
        body=priority_embedded_html if embedded else priority_html,
        registry=priority_registry if embedded else priority_standalone_registry,
        catalogue=processing_catalogue,
        equipment=processing_equipment,
        profile=PROFILE,
        embedded=embedded,
        global_context=("" if embedded else REPORT_HANDBOOK_LINK)
        + context_script(embedded=embedded, profile=PROFILE, assembly=assembly),
        global_controller=script_source(source=reader),
        global_controls=global_controls(),
        cropmeta=crop_inputs["content"],
        source=reader,
        assembly=assembly,
    )
    return assembly.finish(markup)


processing_standalone = processing_page(embedded=False)
processing_embedded = processing_page(embedded=True)
priority_page = processing_standalone["html"]
processing_base = processing_embedded["html"]
(OUT / "星露谷四季加工优先级.html").write_text(priority_page, encoding="utf8")
# Both reports consume the same prepared records. Embedded routes use explicit
# references and rendered row bodies; no consumer parses columns back into data.
(W / "rendered-crop-view.json").write_text(
    json.dumps(
        {
            "pages": {"planting": planting_base, "processing": processing_base},
            "assemblies": {
                "planting": planting_embedded["assembly"],
                "processing": processing_embedded["assembly"],
            },
        },
        ensure_ascii=False,
    ),
    encoding="utf8",
)
print("PRIORITY", priority_counts)
print(
    "OUTPUT",
    len(P),
    "plants",
    sum(len(x) for x in R.values()),
    "routes",
    len(agerows),
    "aging",
    len(honeyrows),
    "honey",
)
print("HTML bytes", len(page.encode("utf8")))
