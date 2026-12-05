"""Explicit soil choices shared by PC calendars and the mobile crop adapter.

Native identity/speed scenarios come from the pure crop owner. Display names
are local input or the established PC labels; this module performs no I/O.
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
    """Ten soil selections, retaining the source object ID and speed scenario.

    The ``none`` value denotes no soil choice, not a game entity. All other
    IDs must exist in the explicit same-profile native object records. Quality
    and water-retention fertilizers are valid choices with no growth boost.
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
