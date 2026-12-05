"""PC 日历和手机作物适配器共用的显式土壤选项。

原生身份和加速场景取自纯作物规则。展示名来自明确输入或现有 PC 标签。
此模块不读写文件或其他外部资源。
"""

from stardew_guide.domain.crops import fertilizer

_SPEED_LABELS = {
    "none": "不使用生长激素",
    "465": "生长激素（10%）",
    "466": "高级生长激素（25%）",
    "918": "顶级生长激素（33%）",
}
FERTILIZERS = [
    {"id": identity, "name": _SPEED_LABELS[identity], "boost": boost}
    for identity, boost in fertilizer.SPEED_SCENARIOS
]
SPEED_SOURCE = "data_sources/semantics/game/HoeDirt.cs#GetFertilizerSpeedBoost"
GROWTH_SOURCE = "data_sources/semantics/game/HoeDirt.Paddy.cs#applySpeedIncreases"


def catalogue(objects, localizer, *, object_source_prefix):
    """提供十种土壤选项，并保留来源的物品 ID 和加速场景。

    ``none`` 表示不选择土壤，其中没有游戏实体。
    其他所有 ID 均须在同配置显式原生物品记录中存在。
    保质和保水肥料均是有效选项，其加速值为零。
    """
    return [
        dict(
            id=identity,
            name="不施肥"
            if identity == "none"
            else localizer.resolve(
                objects[identity].get("DisplayName") or objects[identity]["Name"]
            ),
            speedScenarioId=scenario,
            sourceRefs=[
                SPEED_SOURCE,
                *([] if identity == "none" else [object_source_prefix + identity]),
            ],
        )
        for identity, scenario in fertilizer.SOIL_SCENARIOS
    ]
