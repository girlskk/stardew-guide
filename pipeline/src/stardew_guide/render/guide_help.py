"""Render searchable source metadata from the scenario being bundled."""

import re
from html import escape
from string import Template

PROFILE_BLOCK = re.compile(
    r"<!--guide-profile:modded-->(.*?)<!--/guide-profile-->", re.S
)
TEMPLATES = "pipeline/src/stardew_guide/render/templates/"
PROCESSING_TOPICS = ("processing", "time", "controls")
HELP_OVERVIEWS = {
    "combat": (
        "装备、怪物与完整工艺",
        "按真实类型查资料，结合条件理解数值和效果。",
        (
            (
                "看基础",
                "装备展示基础属性与完整加成；事件、等级和使用限制在对应资料中说明。",
                "basics",
            ),
            (
                "看操作",
                "一次锻造的材料、费用、全部结果与代价一起查看，"
                "随机候选按实际规则区分。",
                "operations",
            ),
            (
                "看范围",
                "已证实的后期内容仍可查询；本期暂缺资料及影响集中列在覆盖说明中。",
                "scope",
            ),
        ),
    ),
    "planting": (
        "作物收益的计算口径",
        "先确认收益口径，再比较作物与设备方案。",
        (
            (
                "看季节",
                "单季按当前种植方式计算；全部展示适生季平均收益。"
                "跨季承接按已成熟植株的复收间隔估算。",
                "planting",
            ),
            (
                "看单位",
                "农田按每格计算；果树灌木按成熟植株，温室与姜岛看长期日收益。",
                "woody",
            ),
            (
                "看成本",
                "净利润扣实际种苗与加工辅料；"
                "肥料、设备和人工等未计成本请查看对应口径。",
                "acquisition",
            ),
        ),
    ),
    "processing": (
        "三类原料的加工说明",
        "按原料比较加工，按设备查配方；收益口径、耗时和共用条件在这里查看。",
        (
            (
                "看作物",
                "每份原料比较售价、增值与设备效率；综合种植收益在作物模块查看。",
                "processing",
            ),
            (
                "看动物",
                "已有产物按每个主原料比较完整路线，不重复扣饲料或计算养殖天数。",
                "products",
            ),
            (
                "看鱼类",
                "鱼、鱼卵和可加工鱼塘副产物分别比较，"
                "鱼饵产量与熏鱼公式各按实际规则说明。",
                "fish-processing",
            ),
        ),
    ),
    "fish": (
        "鱼类的三种比较口径",
        "售价、钓点和鱼塘回答不同问题，先选对比较口径。",
        (
            (
                "看售价",
                "图鉴按每条鱼比较；高单价不代表可重复捕获，也不等于每小时收入。",
                "prices",
            ),
            (
                "看钓点",
                "钓点收益是所选时段常规鱼获的条件均价，不是全天总收入。",
                "sites",
            ),
            (
                "看鱼塘",
                "鱼塘按每塘每日长期期望计算；鱼卵直卖与加工是两种替代方案。",
                "ponds",
            ),
        ),
    ),
    "animals": (
        "饲养与加工分别计算",
        "饲养、已有产物加工和史莱姆分别比较，避免重复扣成本。",
        (
            (
                "看饲养",
                "按单只成熟动物的稳定周期估算，收入扣饲料与辅料，不摊购价和建筑。",
                "farming",
            ),
            (
                "看加工",
                "已有产物按每个主原料计算加工增值；这里不再扣饲料或计算养殖天数。",
                "products",
            ),
            (
                "看期望",
                "概率产物和小数批次是长期平均，短期库存仍须满足整批加工。",
                "slime",
            ),
        ),
    ),
    "cooking": (
        "从配方到效果搭配",
        "查配方、找原料用法或搭配效果，都可以从这里开始。",
        (
            (
                "查配方",
                "点击料理查看制作原料、替代食材与来源；可查询不代表已经解锁或持有。",
                "controls",
            ),
            (
                "配效果",
                "先选择目标与权重；全部目标都有正收益的组合都会列出，权重只影响排序。",
                "pairing",
            ),
            (
                "看叠加",
                "同一效果身份由后应用者替换；主持续时间和特殊效果限制分别查看。",
                "effects",
            ),
        ),
    ),
}


def overview_markup(kind):
    """Render declared reading priorities; these do not calculate or filter facts."""
    if kind not in HELP_OVERVIEWS:
        raise ValueError("Unknown help overview: " + str(kind))
    title, description, items = HELP_OVERVIEWS[kind]
    parts = [
        '<div class="guide-help-intro"><p class="guide-help-eyebrow">先看这些</p><h2>'
        + escape(title)
        + '</h2><p class="guide-help-description">'
        + escape(description)
        + "</p><ul>"
    ]
    for label, text, topic in items:
        parts.append(
            "<li><strong>"
            + escape(label)
            + "</strong><span>"
            + escape(text)
            + '</span><a href="#guide-topic-'
            + topic
            + '" data-guide-help-overview-topic="'
            + topic
            + '">查看说明</a></li>'
        )
    return "".join(parts) + "</ul></div>"


def _processing_topics(source, *, ordinary_device):
    """Compose declared topic templates without inspecting rendered HTML."""
    return {
        topic + "_help": Template(
            source(TEMPLATES + "processing-help-" + topic + ".html")
        ).substitute(ordinary_device=ordinary_device)
        for topic in PROCESSING_TOPICS
    }


def crop_help(source, profile, *, assembly=None):
    """Render the full crop explanation from its single-source topic fragments."""
    content = Template(source(TEMPLATES + "guide-help-crops.html")).substitute(
        _processing_topics(source, ordinary_device="机器")
    )
    return profile_help(content, profile, assembly=assembly, identity="view:help-crops")


def processing_help(source, profile, *, assembly=None):
    """Compose crop, animal and fish processing topics from their actual owners."""
    topics = _processing_topics(source, ordinary_device="设备")
    content = "".join(topics[topic + "_help"] for topic in PROCESSING_TOPICS)
    content += source(TEMPLATES + "guide-help-animal-products.html")
    content += source(TEMPLATES + "guide-help-fish-processing.html")
    content += source(TEMPLATES + "guide-help-fish-smoking.html")
    content += source(TEMPLATES + "guide-help-environment.html")
    return overview_markup("processing") + profile_help(
        content, profile, assembly=assembly, identity="view:processing-help"
    )


def domain_help(source, domain, profile, *, assembly=None):
    """Fill the declared reusable processing fragment in each domain's help."""
    if domain == "crops":
        return crop_help(source, profile, assembly=assembly)
    fragments = {
        "animals": ("products_help", "guide-help-animal-products.html"),
        "fish": ("smoking_help", "guide-help-fish-smoking.html"),
    }
    if domain not in fragments:
        raise ValueError("Unknown help domain: " + str(domain))
    slot, filename = fragments[domain]
    content = Template(source(TEMPLATES + "guide-help-" + domain + ".html")).substitute(
        {slot: source(TEMPLATES + filename).removesuffix("\n")}
    )
    return profile_help(
        content, profile, assembly=assembly, identity="view:help-" + domain
    )


def profile_help(template, profile, *, assembly=None, identity=None):
    """Render explicit presentation-only profile blocks before page assembly."""
    if profile not in ("vanilla", "modded"):
        raise ValueError("Unknown help profile: " + str(profile))

    def block(match):
        body = match[1]
        if "<!--guide-profile:" in body or "<!--/guide-profile-->" in body:
            raise ValueError("Nested help profile block")
        return body if profile == "modded" else ""

    rendered = PROFILE_BLOCK.sub(block, template)
    if "<!--guide-profile:" in rendered or "<!--/guide-profile-->" in rendered:
        raise ValueError("Malformed help profile block")
    return (
        assembly.parameter(identity, rendered, kind="markup")
        if assembly is not None
        else rendered
    )


def render_help(domain, profile, source, *, hidden=True, assembly=None):
    """Compose player rules from explicit current templates and profile."""
    if domain not in ("crops", "fish", "animals"):
        raise ValueError("Unknown help domain: " + str(domain))
    kind = "planting" if domain == "crops" else domain
    folder = TEMPLATES
    content = overview_markup(kind)
    content += domain_help(source, domain, profile, assembly=assembly)
    content += profile_help(
        source(folder + "guide-help-environment.html"),
        profile,
        assembly=assembly,
        identity="view:help-environment",
    )
    return (
        '<section id="guide-data-info"'
        + (" hidden" if hidden else "")
        + ' data-role="guide-help" data-guide-help-domain="'
        + kind
        + '" aria-label="数据说明">'
        + content
        + "</section>"
    )
