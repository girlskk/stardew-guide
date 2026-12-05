"""Combat document rendering from explicit facts and injected resources.

Rendering layer only: no evidence reads, file I/O, inference or rule calculation.
"""

from html import escape
from string import Template

from stardew_guide.domain.combat.catalogue import validate_coverage
from stardew_guide.render.guide_help import overview_markup
from stardew_guide.render.page_assets import PAGE_BOOTSTRAP, tags

TEMPLATES = "pipeline/src/stardew_guide/render/templates/"
HEAD_RESOURCES = (
    *PAGE_BOOTSTRAP,
    "web/pc/ui/report.css",
    "web/pc/ui/report-table.css",
    "web/pc/ui/embedded-report.css",
    "web/pc/ui/dialog-dismiss.js",
    "web/pc/platform/report-visibility.js",
    "web/pc/ui/table-toolbar.css",
    "web/pc/ui/table-toolbar.js",
    "web/pc/ui/table-pagination.js",
    "web/pc/ui/device-picker.css",
    "web/pc/ui/device-picker.js",
    "web/pc/ui/search-choice.css",
    "web/pc/ui/search-choice.js",
    "web/pc/ui/comparison-panel.css",
    "web/pc/ui/comparison-panel.js",
    "web/pc/ui/processing-atlas.css",
    "web/pc/ui/view-tabs.css",
)
CONTROLLERS = (
    "web/pc/platform/json-payload.js",
    "web/pc/ui/semantic-columns.js",
    "web/pc/platform/page-lifecycle.js",
    "web/pc/ui/table-sort.js",
    "web/pc/ui/column-order.js",
    "web/pc/features/combat/definitions.js",
    "web/pc/features/combat/state.js",
    "web/pc/features/combat/content-model.js",
    "web/pc/features/combat/probability.js",
    "web/core/domains/equipment/comparison.js",
    "web/pc/features/combat/model.js",
    "web/pc/features/combat/application.js",
    "web/pc/features/combat/storage.js",
    "web/pc/features/combat/columns.js",
    "web/pc/features/combat/view.js",
)
TAIL_RESOURCES = (
    "web/pc/ui/guide-help.css",
    "web/pc/ui/guide-help.js",
    "web/pc/ui/table-autowidth.css",
    "web/pc/ui/table-autowidth.js",
    "web/pc/features/combat/runtime.js",
)


def _help(data, source):
    coverage = validate_coverage(data.get("coverage"))
    rule_text = {
        "native-stat-units": "武器速度、暴击倍率、击退、防御、免疫和护甲容量使用各自的单位；"
        "弹弓按弹药规则计算。",
        "acquisition-channels": "获取方式包括商店、制作、裁缝、特殊互动、怪物掉落、"
        "讨伐奖励和工艺转换，具体条件见各项详情；部分获取资料待补充。",
        "wearable-rule-owner": "装备的正负效果和剧情条件分别列出，相同效果不重复叠加。",
        "buff-field-validity": "部分熊家族物品的说明与实际效果不同，表内显示实际加成；"
        "虚弱之戒不提供说明中未生效的生命或能量再生。",
        "capacity-distinct": "剑与魔法的护甲容量与防御分别显示；"
        "护甲槽不能放近战武器，盾牌主副手、职业倍率和耗损规则见详情。",
        "base-stats": "怪物表显示基础数值，生成变体、危险难度和配置条件分别列出。",
        "drop-stages": "基础掉落、额外掉落和地点独立奖励分别计算；"
        "同一物品的重复判定保留，互斥候选和可同时获得的物品分别说明。",
        "dynamic-results": "随机家具、衣物、未读笔记和危险宝箱按动态候选展示，"
        "不能理解为固定物品或固定掉落率。",
        "experience": "表内经验为基础经验。"
        "农场战斗经验取max(1,经验/3)，史莱姆屋不发此战斗经验；"
        "后代史莱姆与屋内史莱姆不计入普通讨伐统计。",
    }
    details = {"notes": [], "deferred": [], "notEnabled": [], "limitations": []}
    tinker_items = {
        "(TR)DN.SnS_BookKeychain",
        "(TR)DN.SnS_EmeritusKeychain",
        "(TR)DN.SnS_HectorWolfKeychain",
        "(TR)DN.SnS_OwlBoyKeychain",
    }
    pending_monsters = pending_operations = False
    for section, keys in (
        ("equipment", ("notes", "deferred", "notEnabled")),
        ("rules", ("limitations", "deferred")),
    ):
        facts = coverage[section]
        for key in keys:
            for entry in facts[key]:
                if key == "notEnabled":
                    details[key].append(
                        entry["name"] + "：需要启用Trinket Tinker扩展。"
                        if entry["id"] in tinker_items
                        else entry["conditionText"]
                    )
                else:
                    details[key].append(rule_text.get(entry["id"], entry["text"]))
    for entry in coverage["rules"]["inactive"]:
        pending_monsters |= entry["id"].startswith("Data.Monsters:")
        pending_operations |= entry["id"] == "SNS:SecondEnchantmentForgeRecipe"
    if pending_monsters:
        details["deferred"].append("部分怪物的出现方式待补充。")
    if pending_operations:
        details["deferred"].append("部分附魔工艺资料待补充。")
    scope = "<p>装备显示基础属性，事件、变体、配置和适用条件在对应详情中分别列出。</p>"
    labels = {
        "notes": "补充规则",
        "deferred": "待补资料",
        "notEnabled": "需要扩展的装备",
        "limitations": "适用规则",
    }
    limits = "".join(
        "<h3>"
        + labels[key]
        + "</h3><ul>"
        + "".join("<li>" + escape(text) + "</li>" for text in values)
        + "</ul>"
        for key, values in details.items()
        if values
    )
    return Template(source(TEMPLATES + "combat-help.html")).substitute(
        overview=overview_markup("combat"), scope=scope, limits=limits
    )


def render_page(data, source, *, encoded_payload, global_assets="", assembly=None):
    """Return a complete document using current facts and an explicit reader."""
    if not isinstance(data, dict) or data.get("profile") not in ("vanilla", "modded"):
        raise ValueError("Combat renderer requires current facts and a valid profile")
    payload = encoded_payload
    if not isinstance(payload, str) or not payload:
        raise ValueError("Combat renderer requires serialized current facts")
    parameter = (
        assembly.parameter
        if assembly is not None
        else lambda name, value, **kwargs: value
    )
    return Template(source(TEMPLATES + "combat.html")).substitute(
        profile=parameter(
            "text:profile", escape(data["profile"], quote=True), kind="text"
        ),
        theme_style=source("web/pc/ui/tokens.css"),
        head_assets=tags(HEAD_RESOURCES, source),
        global_assets=global_assets,
        combat_style=source("web/pc/features/combat/report.css"),
        help=parameter("view:combat-help", _help(data, source), kind="markup"),
        data=parameter("data:combat-data", payload, kind="data"),
        controllers=tags(CONTROLLERS, source),
        tail_assets=tags(TAIL_RESOURCES, source),
    )
