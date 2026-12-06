"""归一化已验证的游戏资产，直接使用其确定的运行时结果。"""

import json
import re
from pathlib import Path

from pipeline.data.guide_context import (
    asset,
    provenance,
    source_pack,
    vanilla_asset,
)
from pipeline.domain.shared.item_identity import unqualified_item_id

WORK = Path.cwd()
SEASONS = ("spring", "summer", "fall", "winter")


def clean(value):
    if isinstance(value, dict):
        return {k: clean(v) for k, v in value.items() if v is not None}
    if isinstance(value, list):
        return [clean(v) for v in value]
    return value


def pool(name, optional=False):
    raw = asset(name, default={}) if optional else asset(name)
    base = vanilla_asset(name) if not optional else {}
    result = {}
    for key, value in raw.items():
        key = unqualified_item_id(key)
        value = clean(value)
        if "Seasons" in value:
            value["Seasons"] = [
                SEASONS[x] if isinstance(x, int) else x.lower()
                for x in value["Seasons"]
            ]
        for row in value.get("Fruit", []) + value.get("ItemsProduced", []):
            row["MinStack"] = max(1, row.get("MinStack", 1))
            row["MaxStack"] = max(row["MinStack"], row.get("MaxStack", row["MinStack"]))
        value.update(
            _pack=source_pack(key, base), _file=name, _source=provenance()["sourceId"]
        )
        result[key] = value
    return result


def save(name, data):
    (WORK / name).write_text(json.dumps(data, ensure_ascii=False, indent=2), "utf8")


objects = pool("Data/Objects")
strings = asset("Strings/Objects.zh-CN")
for key, value in objects.items():
    label = value.get("DisplayName") or value.get("Name") or key
    match = re.search(r"\[LocalizedText Strings[\\/]Objects:([^\]]+)\]", label)
    value["zh"] = strings.get(match[1], value.get("Name", key)) if match else label

# 各季节的野生种子混合包超出手册的种植范围。
crops = {
    seed: row
    for seed, row in pool("Data/Crops").items()
    if seed not in ("495", "496", "497", "498")
}
data = dict(
    objects=objects,
    crops=crops,
    trees=pool("Data/FruitTrees"),
    bushes=pool("furyx639.CustomBush/Data", True),
    extras=pool("spacechase0.SpaceCore/CropExtensionData", True),
    provenance=provenance(),
)
save("extracted.json", data)
print(
    "Verified asset counts:",
    {k: len(data[k]) for k in ("objects", "crops", "trees", "bushes")},
)
