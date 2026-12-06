"""组装作物、种植和加工共同消费的同场景事实。"""

import re

from pipeline.data.planting_fertilizer import enrich_fertilizer
from pipeline.data.planting_methods import build as build_planting_methods
from pipeline.data.planting_methods import route_time
from pipeline.data.presentation_values import format_number
from pipeline.domain.crops import professions as profession_rules
from pipeline.domain.crops.prices import sell
from pipeline.domain.crops.returns import require_kind_id
from pipeline.domain.crops.season_transition import build_transition_data
from pipeline.domain.crops.unlock import classify
from pipeline.domain.shared.recipe_identity import route_identity

_SOURCE_LABELS = {
    "MC": "更多作物",
    "MF": "更多花卉",
    "SVE": "SVE",
    "RSV": "山脊村",
    "V": "原版",
}


def plant_label(plant):
    return (
        plant["name"] + "（" + _SOURCE_LABELS.get(plant["pack"], plant["pack"]) + "）"
    )


def planting_unlocks(plants, acquisitions):
    from pipeline.data.plant_acquisition import note_text

    result = []
    for plant in plants:
        seed = plant["seed"]
        source = acquisitions[seed]
        unlock, unlock_label = classify(plant["seedPurchaseAvailable"])
        result.append(
            dict(
                label=plant_label(plant),
                name=plant["name"],
                seed=seed,
                seasons=plant["seasons"],
                kind=plant["kind"],
                kindId=require_kind_id(plant),
                unlock=unlock,
                unlockLabel=unlock_label,
                purchaseSummary=source["summary"] + " " + note_text(source),
            )
        )
    return result


def native_item_metadata(native_id, objects, localize):
    """以明确的来源方本地化函数投影一条当前已提取的物品记录。"""
    if not isinstance(native_id, str) or not native_id or native_id.startswith("("):
        raise ValueError("Native crop object ID required")
    if not callable(localize):
        raise TypeError("Explicit native crop text localizer required")
    row = objects[native_id]
    value = {
        "id": "(O)" + native_id,
        "name": localize(row.get("DisplayName") or row.get("zh") or row.get("Name")),
        "description": localize(row.get("Description")),
        "contentPack": row["_pack"],
    }
    validate_item_metadata(value)
    return value


def validate_item_metadata(item):
    if (
        not isinstance(item, dict)
        or set(item) != {"id", "name", "description", "contentPack"}
        or not isinstance(item["id"], str)
        or not re.fullmatch(r"\(O\)[^\s\x00-\x1f\x7f]+", item["id"])
        or not isinstance(item["name"], str)
        or not item["name"].strip()
        or not isinstance(item["description"], str)
        or not isinstance(item["contentPack"], str)
        or not re.fullmatch(r"[A-Z][A-Z0-9_-]*", item["contentPack"])
    ):
        raise ValueError("Missing current native crop item metadata")


def _method_wire(methods):
    """序列化规范方案和路线，条件结果由模型提供。"""
    value = {
        key: item
        for key, item in methods.items()
        if key not in ("plants", "selectionPlans", "selectionRoutes")
    }
    for group in ("professions", "bearProfessions"):
        value[group] = {
            mode: {key: item for key, item in variant.items() if key != "plants"}
            for mode, variant in methods[group].items()
        }
    return value


def prepare(
    data, crops, unlocks, methods, acquisitions, content, *, seed_items, honey, aging
):
    """按明确的解锁规则选择现役种植记录，保留其他领域所需事实。"""
    if len({plant["seed"] for plant in unlocks}) != len(unlocks):
        raise ValueError("Duplicate planting identity")
    visible = {plant["seed"] for plant in unlocks if plant["unlock"] != "disabled"}
    if not visible <= acquisitions.keys() or not visible <= seed_items.keys():
        raise ValueError("Missing current planting facts")
    return {
        "methods": _method_wire(methods),
        "acquisitions": acquisitions,
        "content": content,
        "transition": build_transition_data(data, crops, unlocks, acquisitions),
        "visiblePlants": [
            plant for plant in data["plants"] if plant["seed"] in visible
        ],
        "seedItems": seed_items,
        "honey": honey,
        "aging": aging,
    }


def honey_facts(data, modes, read_asset, *, is_vanilla):
    honey_strings = read_asset("Strings/Objects.zh-CN")
    extra_outputs = read_asset("selph.ExtraMachineConfig/ExtraOutputs", default={})
    bee_machine = read_asset("Data/Machines").get("(BC)10", {})
    bee_hooks = set()
    for bee_rule in bee_machine.get("OutputRules") or []:
        for output in bee_rule.get("OutputItem") or []:
            for key, value in (output.get("CustomData") or {}).items():
                if key.endswith(".ExtraOutputIds") and isinstance(value, str):
                    bee_hooks.update(entry.strip() for entry in value.split(","))
    extra_outputs = {
        key: value for key, value in extra_outputs.items() if key in bee_hooks
    }
    objects = data["objects"]
    result = {}
    for plant in sorted(data["plants"], key=lambda row: row["base"], reverse=True):
        if (
            require_kind_id(plant) != "crop"
            or objects[plant["item"]]["category"] != -80
        ):
            continue
        flower_name = objects[plant["item"]]["name"]
        honey_name = honey_strings.get(
            "Honey_Flavored_(O)" + plant["item"] + "_Name",
            honey_strings["Honey_Flavored_Name"],
        ).format(flower_name, flower_name.lower())
        notes_by_mode = {mode: [] for mode in modes}
        extra_facts = []
        for rule_id, rule in extra_outputs.items():
            condition = rule.get("Condition") or ""
            chance = re.search(r"RANDOM ([0-9.]+)", condition)
            preserve_tags = re.findall(
                r"preserve_sheet_index_([A-Za-z0-9_.]+)", condition
            )
            if not chance or plant["item"].lower() not in [
                entry.lower() for entry in preserve_tags
            ]:
                continue
            item_id = re.sub(r"^\(O\)", "", rule.get("ItemId", ""))
            if item_id not in objects:
                continue
            probability = float(chance[1])
            extra_facts.append(
                {"ruleId": rule_id, "itemId": item_id, "probability": probability}
            )
            for mode in modes:
                value = sell(data, item_id, objects[item_id]["price"], mode)
                notes_by_mode[mode].append(
                    f"{probability:.0%}"
                    + objects[item_id]["name"]
                    + "（期望另＋"
                    + format_number(probability * value, "g")
                    + "g/批）"
                )
        sales = {
            mode: sell(data, "340", 100 + 2 * plant["base"], mode) for mode in modes
        }
        extras = {
            mode: "；".join(values)
            or ("—" if is_vanilla or extra_outputs else "额外副产物尚待核验")
            for mode, values in notes_by_mode.items()
        }
        condition_values = {
            mode: {"sale": sale, "extra": extras[mode]}
            for mode, sale in sales.items()
            if not mode.startswith("bear:")
            or (sale, extras[mode]) != (sales[mode[5:]], extras[mode[5:]])
        }
        result[plant["seed"]] = {
            "honeyName": honey_name,
            "base": plant["base"],
            "values": condition_values,
            "extraOutputs": extra_facts,
            "extraPacks": ["MF"],
        }
    return result


def _profession_scenarios(data, *, events=None):
    scenarios = profession_rules.scenarios(data, events=events)
    scenarios.update(
        {
            "bear:" + mode: variant
            for mode, variant in profession_rules.scenarios(
                data, bear=True, events=events
            ).items()
        }
    )
    return scenarios


def aging_facts(data, scenarios):
    from pipeline.data.content_packs_crops import route_packs

    events = {
        event_id: _profession_scenarios(data, events={event_id: True})
        for event_id in data.get("priceEvents") or {}
    }
    fields = ("gross", "perRaw", "extraPerCaskDay")
    result = {}
    aging_order = sorted(
        enumerate(data["aging"]),
        key=lambda pair: pair[1]["extraPerCaskDay"],
        reverse=True,
    )
    for index, aging in aging_order:
        route = next(
            route
            for route in data["routes"][aging["item"]]
            if route_identity(aging["item"], route, seed=aging["plantingId"])
            == aging["routeId"]
        )
        values = {
            mode: {field: variant["aging"][index][field] for field in fields}
            for mode, variant in scenarios.items()
        }
        values = {
            mode: value
            for mode, value in values.items()
            if not mode.startswith("bear:") or value != values[mode[5:]]
        }
        for event_id, variants in events.items():
            for mode, value in values.items():
                active = next(
                    row
                    for row in variants[mode]["aging"]
                    if row["routeId"] == aging["routeId"]
                )
                changed = {
                    field: active[field]
                    for field in fields
                    if active[field] != value[field]
                }
                if changed:
                    value.setdefault("eventValues", {})[event_id] = changed
        result[aging["routeId"]] = {
            "plantingId": aging["plantingId"],
            "itemId": aging["item"],
            "name": aging["name"],
            "path": aging["path"],
            "rawCount": aging["rawCount"],
            "days": aging["days"],
            "values": values,
            "contentPacks": route_packs(route),
            "coalUnits": sum(
                count for item, count in route.get("extraCost", []) if item == "382"
            )
            / route["rawCount"],
            "coalReferencePrice": data["objects"]["382"]["price"],
        }
    return result


def build(data, extracted, *, read_asset, localize, is_vanilla):
    from pipeline.data.content_packs_crops import metadata
    from pipeline.data.farming_professions import enrich_professions
    from pipeline.data.plant_acquisition import build as build_plant_sources
    from pipeline.data.planting_selected import enrich_selected

    plants = data["plants"]
    for plant in plants:
        require_kind_id(plant)
    acquisitions = build_plant_sources(data)
    methods, method_facts = build_planting_methods(
        data,
        profession="artisan",
        bear=False,
        times=lambda route: route_time(route, data["machines"]),
    )
    crops = extracted["crops"]
    enrich_fertilizer(methods, data, crops, method_facts)
    enrich_selected(methods, data, method_facts)
    enrich_professions(methods, data, crops)

    def native_item(native_id):
        return native_item_metadata(native_id, extracted["objects"], localize)

    for fertilizer in methods["fertilizers"]:
        fertilizer["item"] = (
            None if fertilizer["id"] == "none" else native_item(fertilizer["id"])
        )
    scenarios = _profession_scenarios(data)
    return prepare(
        data,
        crops,
        planting_unlocks(plants, acquisitions),
        methods,
        acquisitions,
        metadata(data),
        seed_items={
            plant["seed"]: native_item(plant["nativeSeedId"]) for plant in plants
        },
        honey=honey_facts(data, scenarios, read_asset, is_vanilla=is_vanilla),
        aging=aging_facts(data, scenarios),
    )
