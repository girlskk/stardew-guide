import html
import json
import os
import sys
from pathlib import Path

from pipeline.data.guide_context import (
    IS_VANILLA,
    PROFILE,
    SOURCE_W,
    asset,
    provenance,
)

sys.path.insert(0, str(Path.cwd() / ".build/dependencies/pylibs"))

from pipeline.data.animal_data import equipment_ids as animal_equipment_ids
from pipeline.data.content_packs import catalogue as content_catalogue
from pipeline.data.content_packs_crops import route_packs
from pipeline.data.device_acquisition import build as build_device_acquisition
from pipeline.data.fish_processing import equipment_ids as fish_equipment_ids
from pipeline.data.native_content import load_native_content
from pipeline.data.planting_facts import plant_label as label
from pipeline.data.planting_facts import planting_unlocks
from pipeline.data.planting_methods import route_time
from pipeline.data.presentation_values import format_number
from pipeline.data.processing_equipment import (
    build as build_equipment,
)
from pipeline.data.processing_equipment import (
    catalogue_domains,
)
from pipeline.domain.crops import professions as profession_rules
from pipeline.domain.crops.returns import require_kind_id
from pipeline.domain.processing.recipe_audit import summary as recipe_summary
from pipeline.domain.shared.recipe_identity import route_identity
from pipeline.render.acquisition_cells import (
    cell as acquisition_cell,
)
from pipeline.render.acquisition_cells import (
    text as acquisition_text,
)
from pipeline.render.crop_inputs import (
    column_options,
)
from pipeline.render.crop_inputs import (
    prepare as prepare_crop_inputs,
)
from pipeline.render.crop_layout import table_variants
from pipeline.render.crop_page import render_page as render_crop_page
from pipeline.render.global_controls import assets as global_assets
from pipeline.render.global_controls import (
    context_script,
    script_source,
)
from pipeline.render.global_controls import (
    controls as global_controls,
)
from pipeline.render.page_assembly import PageAssembly
from pipeline.render.page_assets import json_script, report_handbook_link
from pipeline.render.priority_report import build as build_priority
from pipeline.render.processing_page import render_page as render_processing_page
from pipeline.render.seasonal_report import build as build_seasonal
from pipeline.render.tables import table

W = Path.cwd()
REPORT_HANDBOOK_LINK = report_handbook_link(
    os.environ.get("STARDEW_GUIDE_REPORT_HANDBOOK")
)
OUT = W.parent / "outputs"
OUT.mkdir(exist_ok=True)

D = json.loads((W / "results.json").read_text("utf8"))
P = D["plants"]
R = D["routes"]
MN = D["machines"]
facts = json.loads((W / "planting-facts.json").read_text("utf8"))
PLANT_SOURCES = facts["acquisitions"]
PLANT_SEASONS = {plant["seed"]: plant["seasons"] for plant in P}
base_plants = {
    plant["seed"]: plant for plant in profession_rules.scenarios(D)["none"]["plants"]
}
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


seasons = {"spring": "春", "summer": "夏", "fall": "秋", "winter": "冬"}


def times(route):
    return route_time(route, MN)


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
honeysorts = []
honey_facts = facts["honey"]
honeyseeds = list(honey_facts)
plants_by_seed = {plant["seed"]: plant for plant in P}
for seed, honey in honey_facts.items():
    plant = plants_by_seed[seed]
    values = honey["values"]["none"]
    production_seasons = "".join(seasons[season] for season in plant["seasons"])
    honeyrows.append(
        [
            esc(label(plant)),
            esc(honey["honeyName"]),
            f(honey["base"]),
            plant["growth"],
            production_seasons,
            f(values["sale"]),
            f(values["sale"] / 4),
            values["extra"],
            acquisition_cell(seed, PLANT_SOURCES[seed]),
        ]
    )
    honeysorts.append(
        [
            label(plant),
            honey["honeyName"],
            honey["base"],
            plant["growth"],
            production_seasons,
            values["sale"],
            values["sale"] / 4,
            values["extra"],
            acquisition_text(PLANT_SOURCES[seed]),
        ]
    )

aging_facts = facts["aging"]
aging_ids = list(aging_facts)
aging_sources = []
aging_packs = []
agerows = []
agingsorts = []
for aging in aging_facts.values():
    values = aging["values"]["none"]
    money = [values[field] for field in ("gross", "perRaw", "extraPerCaskDay")]
    aging_sources.append(aging["plantingId"])
    aging_packs.append(aging["contentPacks"])
    agerows.append(
        [
            esc(aging["name"]),
            esc(aging["path"]),
            f(aging["rawCount"], 1),
            f(aging["days"], 1),
            *(f(value) for value in money),
        ]
    )
    agingsorts.append(
        [aging["name"], aging["path"], aging["rawCount"], aging["days"], *money]
    )

# 供离线摘要展示的简短 Markdown 源文。
summary += (
    "\n## 环境说明\n\n"
    + ENV_LABEL
    + "。原版与Mod分别构建；标签表示来源。公共环境不含个人库存与解锁状态。\n"
)
summary += "\n本文静态参考数值中，煤炭辅料按快照直接售价15g/个计值；交互HTML报告使用顶部全局计算条件（煤炭默认250g/个），并实时重新选择路线。\n"

unlock_data = planting_unlocks(P, PLANT_SOURCES)
visible_ids = {plant["seed"] for plant in facts["visiblePlants"]}


def source(relative):
    return (W / relative).read_text("utf8")


method_data = facts["methods"]
view_memberships = {}
planting_assemblies = {embedded: PageAssembly(source) for embedded in (False, True)}
seasonal_html, seasonal_md, seasonal_meta = build_seasonal(
    P,
    f,
    label,
    besttext,
    times,
    table,
    mdtable,
    lambda p, getter, formatter=str: formatter(getter(base_plants[p["seed"]])),
    PLANT_SOURCES,
    data=D,
    sort_value=lambda p, getter: getter(base_plants[p["seed"]]),
    visible_ids=visible_ids,
    source=source,
    memberships=view_memberships,
    comparison_devices=method_data["selectionDevices"],
    assemblies=planting_assemblies,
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
view_memberships.update({"honey": honeyseeds, "aging": aging_ids})
seed_items = facts["seedItems"]
view_facts = {
    "plants": {
        p["seed"]: {
            "itemId": p["item"],
            "nativeSeedId": p["nativeSeedId"],
            "harvestRuleId": p["harvestRuleId"],
            "kindLabel": p["kind"],
            "yield": p["yield"],
            "dates": p.get("dates", []),
            "seedItem": seed_items[p["seed"]],
        }
        for p in P
    },
    "memberships": view_memberships,
    "honey": honey_facts,
    "aging": aging_facts,
}
crop_inputs = prepare_crop_inputs(facts, unlock_data, view_facts)
(W / "crop-page-model.json").write_text(
    json.dumps(crop_inputs, ensure_ascii=False), encoding="utf8"
)
(OUT / "星露谷Mod四季收益排名.md").write_text(seasonal_md, encoding="utf8")
(W / "seasonal-check.json").write_text(
    json.dumps(seasonal_meta, ensure_ascii=False, indent=2), encoding="utf8"
)
(OUT / "星露谷Mod收益分析.md").write_text(summary, encoding="utf8")

# 两种布局使用相同的行记录。渲染前按稳定 ID 处理已停用的种植行，
# 无需解析或剪切嵌入的 HTML。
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
# 陈酿使用来源身份，无对应种植行。两种布局都应保留完整的现有路线，
# 包括仅有来源的记录。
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
    entity_ids=aging_ids,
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
priority_seasons = {"spring", "summer", "fall", "winter"}
priority_items = dict.fromkeys(
    item
    for plant in P
    if priority_seasons.intersection(plant["seasons"])
    for item in plant["yields"]
)
priority_content_packs = {
    route_identity(item, route): route_packs(route)
    for item in priority_items
    for route in R[item]
    if not route["disabled"]
}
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
    plant_sources=PLANT_SOURCES,
    device_acquisition=build_device_acquisition(D),
    condition_sources=load_native_content(SOURCE_W, PROFILE),
    route_content_packs=priority_content_packs,
    source=source,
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


# 两种视图在组装之前分别选定正文和注册表。
# 嵌入页面直接组装，无需解析、裁剪或替换已完成的独立页面。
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
# 两种报告共用已经准备好的记录。嵌入路线使用显式引用和已渲染的行内容，
# 各消费者直接读取数据，无需从表格列还原。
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
