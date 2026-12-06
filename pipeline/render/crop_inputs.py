"""为渲染和打包预先准备明确的作物页面输入。

本模块属于页面模型层。输入包含完整的同场景规则、获取条目、
解锁记录、种植方式和内容元数据。输出为结构化数据。
依赖现有的纯换季构建函数和 Python 标准容器。
"""

from pipeline.data.planting_facts import validate_item_metadata
from pipeline.domain.crops.returns import require_plant_identity


def validate_views(views, planting_ids=None):
    if (
        not isinstance(views, dict)
        or set(views) != {"plants", "memberships", "honey", "aging"}
        or any(
            not isinstance(views[key], dict)
            for key in ("plants", "memberships", "honey", "aging")
        )
    ):
        raise ValueError("Missing current crop view facts")
    if planting_ids is not None and set(views["plants"]) != set(planting_ids):
        raise ValueError("Missing current crop view planting identities")
    for planting_id, plant in views["plants"].items():
        native, _ = require_plant_identity(plant)
        validate_item_metadata(plant.get("seedItem"))
        if (
            not isinstance(plant.get("kindLabel"), str)
            or not plant["kindLabel"].strip()
        ):
            raise ValueError("Missing crop kindLabel: " + planting_id)
        if plant["seedItem"]["id"] != "(O)" + native:
            raise ValueError("Mismatched native crop seed item: " + planting_id)


def validate_inputs(value):
    lists = ("unlocks", "visiblePlants")
    mappings = ("methods", "acquisitions", "content", "views", "transition")
    if (
        not isinstance(value, dict)
        or set(value) != {*lists, *mappings}
        or any(not isinstance(value[key], list) for key in lists)
        or any(not isinstance(value[key], dict) for key in mappings)
    ):
        raise ValueError("Explicit crop page inputs required")
    validate_views(value["views"])


# 此处只负责渲染合同。ID、类型和单位来自结构化数据，计算保留在领域模块中。
COLUMN_SCHEMAS = {
    "seasonal": [
        ("name", "text", None, 220),
        ("growth", "number", "day", 110),
        ("harvests", "number", "harvest/season", 110),
        ("yield", "number", "item/harvest", 130),
        ("seed-cost", "number", "g/seed", 130),
        ("raw", "number", "g/plot-season", 145),
        ("net", "number", "g/plot-season", 190),
        ("daily", "number", "g/plot-day", 145),
        ("method", "text", None, 260),
        ("time", "text", None, 300),
        ("acquisition", "text", None, 420),
    ],
    "woody": [
        ("name", "text", None, 220),
        ("kind", "text", None, 86),
        ("growth", "number", "day", 110),
        ("production", "text", None, 300),
        ("yield", "number", "item/harvest", 140),
        ("cost", "number", "g/plant", 140),
        ("method", "text", None, 260),
        ("gross", "number", "g/plant-season", 145),
        ("daily", "number", "g/plant-day", 140),
        ("acquisition", "text", None, 420),
    ],
    "year-round": [
        ("name", "text", None, 220),
        ("growth", "number", "day", 110),
        ("seed-cost", "number", "g/seed", 140),
        ("method", "text", None, 260),
        ("daily", "number", "g/plot-day", 145),
        ("acquisition", "text", None, 420),
    ],
    "honey": [
        ("name", "text", None, 220),
        ("honey-name", "text", None, 220),
        ("base-price", "number", "g/item", 140),
        ("growth", "number", "day", 110),
        ("seasons", "text", None, 86),
        ("sale", "number", "g/batch", 140),
        ("daily", "number", "g/bee-house-day", 140),
        ("extra", "text", None, 200),
        ("acquisition", "text", None, 420),
    ],
    "aging": [
        ("name", "text", None, 220),
        ("route", "text", None, 260),
        ("input", "number", "item/batch", 140),
        ("days", "number", "day", 110),
        ("sale", "number", "g/batch", 140),
        ("net", "number", "g/item", 140),
        ("efficiency", "number", "g/cask-day", 140),
    ],
}
DEFAULT_SORTS = {
    "seasonal": ("net", "descending"),
    "comparison": ("best", "descending"),
    "woody": ("gross", "descending"),
    "year-round": ("daily", "descending"),
    "aging": ("efficiency", "descending"),
}


def column_options(role, machines=()):
    if role == "comparison":
        schema = [("name", "text", None, 220), ("raw", "number", "g/plot-season", 165)]
        schema += [(machine, "number", "g/plot-season", 180) for machine in machines]
        schema += [
            ("best", "number", "g/plot-season", 190),
            ("acquisition", "text", None, 420),
        ]
    else:
        schema = COLUMN_SCHEMAS[role]
    return {
        "column_ids": [entry[0] for entry in schema],
        "column_kinds": [entry[1] for entry in schema],
        "column_units": [entry[2] for entry in schema],
        "column_widths": [entry[3] for entry in schema],
        "fixed_column": "name",
        "default_sort": DEFAULT_SORTS.get(role),
    }


def prepare(facts, unlocks, views):
    """为 PC 专用页面分组与显示字段绑定现役种植事实。"""
    validate_views(views, facts["seedItems"].keys())
    for planting_id, honey in views["honey"].items():
        if (
            not isinstance(honey.get("honeyName"), str)
            or not honey["honeyName"].strip()
        ):
            raise ValueError("Missing honey display name: " + planting_id)
    return {
        "unlocks": unlocks,
        "methods": facts["methods"],
        "acquisitions": facts["acquisitions"],
        "content": facts["content"],
        "views": views,
        "transition": facts["transition"],
        "visiblePlants": facts["visiblePlants"],
    }
