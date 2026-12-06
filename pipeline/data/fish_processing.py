"""从证据适配原生鲜鱼、加工鱼籽和现役鱼塘奖励。

范围限于手册现有支持的加工设备。仅使用明确的原生规则，跳过任意设备补丁解释，
也无需读取生成报告。
"""

import copy
import json
import re
from functools import lru_cache

from pipeline.data.animal_data import MACHINE_NAMES
from pipeline.data.fish_animal_content import item_pack, machine_pack, route_packs
from pipeline.data.guide_context import (
    PROFILE,
    SOURCE_W,
    asset,
    price_events,
)
from pipeline.data.native_content import load_native_content as cooking_sources
from pipeline.data.native_localization import generic_factory_names
from pipeline.domain.fish import ponds as pond_rules
from pipeline.domain.shared.flavored_prices import base_price
from pipeline.domain.shared.item_identity import unqualified_item_id
from pipeline.domain.shared.machine_routes import evaluate_inputs
from pipeline.domain.shared.object_prices import rancher_applies

QUALITIES = (0, 1, 2, 4)
EXTRA_MACHINES = {
    "FishSmoker": "熏鱼机",
    "BaitMaker": "鱼饵制造机",
    "DN.SnS_oldfashionedfermenter": "老式发酵桶",
}
FLAVORS = {
    "SmokedFish": "SmokedFish",
    "Bait": "SpecificBait",
    "AgedRoe": "447",
    "Wine": "348",
    "Juice": "350",
    "Jelly": "344",
    "Pickle": "342",
    "DriedFruit": "DriedFruit",
    "DriedMushroom": "DriedMushrooms",
}
FLAVOR_NAME_PREFIXES = {
    "SmokedFish": "SmokedFish",
    "SpecificBait": "SpecificBait",
    "812": "Roe",
    "447": "AgedRoe",
    "348": "Wine",
    "350": "Juice",
    "344": "Jelly",
    "342": "Pickles",
    "DriedFruit": "DriedFruit",
    "DriedMushrooms": "DriedFruit",
}


def flavor_name_definition(item, strings):
    """提供原生显示模板，包括指定 ID 的本地化覆盖。"""
    prefix = FLAVOR_NAME_PREFIXES.get(item)
    if prefix is None:
        return None
    key = prefix + "_Flavored_Name"
    if not isinstance(strings.get(key), str) or not strings[key]:
        raise ValueError("Missing native flavored name template: " + key)
    overrides = {}
    pattern = re.compile(re.escape(prefix) + r"_Flavored_\(O\)(.+)_Name")
    for source, value in strings.items():
        match = pattern.fullmatch(source)
        if match:
            if not isinstance(value, str) or not value:
                raise ValueError("Invalid native flavored name override: " + source)
            overrides[match[1]] = value
    return dict(
        sourceKey=key,
        template=strings[key],
        overrides=overrides,
        trimFishSuffix=prefix in ("Roe", "AgedRoe"),
    )


def flavored_output(output, state):
    """只处理这些消费者实际可达的原生带口味产出。"""
    item, price, quality, preserve = state
    tokens = output["ItemId"].split()
    if len(tokens) < 3 or tokens[0] != "FLAVORED_ITEM" or tokens[1] not in FLAVORS:
        raise ValueError(
            "Unsupported reachable fish flavored query: " + output["ItemId"]
        )
    kind = tokens[1]
    if tokens[2] != "DROP_IN_ID":
        raise ValueError("Fish flavored output requires explicit drop-in ingredient")
    return dict(
        output=FLAVORS[kind],
        price=base_price(kind, price),
        quality=quality if kind in ("SmokedFish", "DriedFruit", "DriedMushroom") else 0,
        preserve=preserve if kind == "AgedRoe" else item,
    )


def machine_time_conditions(machine_id, machine):
    """明确列出支持的原生时间条件，未知条件继续保留为未知。"""
    ref = "Data/Machines:(BC)" + machine_id
    if machine.get("OnlyCompleteOvernight") or machine.get(
        "ClearContentsOvernightCondition"
    ):
        raise ValueError(
            "Unsupported reachable fish processing completion condition: " + machine_id
        )
    modifiers = machine.get("ReadyTimeModifiers") or []
    multiplier = 1
    sources = []
    if modifiers:
        if len(modifiers) != 1 or machine.get("ReadyTimeModifierMode") not in (
            0,
            "Stack",
            None,
        ):
            raise ValueError(
                "Unsupported reachable fish processing time modifier mode: "
                + machine_id
            )
        value = modifiers[0]
        if (
            value.get("Condition") != "LOCATION_IS_INDOORS Here"
            or value.get("Modification") not in (2, "Multiply")
            or value.get("RandomAmount")
        ):
            raise ValueError(
                "Unsupported reachable fish processing time modifier: " + machine_id
            )
        multiplier = value.get("Amount")
        if type(multiplier) not in (int, float) or not 0 < multiplier < 1e9:
            raise ValueError(
                "Fish processing needs finite positive indoor multiplier: " + machine_id
            )
        sources.append(ref + "/ReadyTimeModifiers/0")
    pauses = machine.get("PreventTimePass") or []
    if any(value != "Rain" for value in pauses):
        raise ValueError(
            "Unsupported reachable fish processing pause condition: " + machine_id
        )
    if pauses:
        sources.append(ref + "/PreventTimePass")
    return dict(
        basis="outdoors-dry" if modifiers or pauses else "unconditional",
        indoorMultiplier=multiplier,
        pausedDuring=["rain"] if pauses else [],
        sourceRefs=sources,
    )


def _recipe_key(input_identity, steps, fuel_details):
    """构建期间检查唯一性，鱼类领域负责为记录 ID 编码。"""
    return (
        input_identity,
        tuple(
            (step["machineId"], step["ruleId"], step["outputId"], step["quality"])
            for step in steps
        ),
        tuple(
            (fuel["item"], fuel["quantity"], fuel["quality"]) for fuel in fuel_details
        ),
    )


@lru_cache(None)
def _build():
    objects = asset("Data/Objects")
    machines = asset("Data/Machines")
    craftables = asset("Data/BigCraftables")
    strings = asset("Strings/Objects.zh-CN", default={})
    native_metadata = cooking_sources(SOURCE_W, PROFILE)
    factory_names = generic_factory_names(
        native_metadata["assets"]["Data/Objects"], native_metadata["localizer"]
    )

    def name(item):
        if item in factory_names:
            return factory_names[item]
        obj = objects[item]
        text = obj.get("DisplayName") or obj["Name"]
        match = re.fullmatch(r"\[LocalizedText Strings[\\/]Objects:([^\]]+)\]", text)
        return strings.get(match[1], obj["Name"]) if match else text

    def display_name(item, preserve):
        definition = flavor_name_definition(item, strings)
        if preserve is None or definition is None:
            return name(item)
        if preserve not in objects:
            raise ValueError(
                "Missing preserved fish processing native item: " + preserve
            )
        ingredient = name(preserve)
        override = definition["overrides"].get(preserve)
        if override is None and definition["trimFishSuffix"]:
            ingredient = ingredient.rstrip("鱼")
        return (
            (override if override is not None else definition["template"])
            .replace("{0}", ingredient)
            .replace("{1}", ingredient.lower())
        )

    known = {**MACHINE_NAMES, **EXTRA_MACHINES}
    selected = {
        unqualified_item_id(key): value
        for key, value in machines.items()
        if unqualified_item_id(key) in known and unqualified_item_id(key) in craftables
    }
    fish = {key: value for key, value in objects.items() if value.get("Category") == -4}
    inputs = []
    material_owners = {}
    for key, obj in fish.items():
        for quality in QUALITIES:
            inputs.append(
                dict(
                    id=json.dumps(["fish", key, quality], separators=(",", ":")),
                    item=key,
                    price=obj["Price"],
                    quality=quality,
                    preserve=None,
                    kind="fish",
                    fishId=key,
                    contentPack=item_pack(key),
                    label=name(key),
                )
            )
        pond = pond_rules.evaluate(
            dict(id=key, base=obj["Price"]), objects, asset("Data/FishPondData")
        )
        if not pond["canPond"]:
            continue
        if any(reward["roe"] and reward["reachable"] for reward in pond["rewards"]):
            inputs.append(
                dict(
                    id=json.dumps(["roe", key], separators=(",", ":")),
                    item="812",
                    price=pond["roePrice"],
                    roePrice=pond["roePrice"],
                    quality=0,
                    preserve=key,
                    kind="roe",
                    fishId=key,
                    contentPack=item_pack(key),
                    label=display_name("812", key),
                    agedPrice=pond["agedPrice"],
                    artisanAgedPrice=pond["artisanAgedPrice"],
                )
            )
        for reward in pond["rewards"]:
            if reward["reachable"] and not reward["roe"] and reward["id"] not in fish:
                material_owners.setdefault(reward["id"], []).append(key)
    for item, owners in material_owners.items():
        inputs.append(
            dict(
                id=json.dumps(["pond-product", item], separators=(",", ":")),
                item=item,
                price=objects[item]["Price"],
                quality=0,
                preserve=None,
                kind="pond-product",
                fishIds=owners,
                contentPack=item_pack(item),
                label=name(item),
            )
        )
    routes = evaluate_inputs(
        objects, selected, inputs, resolve_flavored=flavored_output
    )
    used = set()
    needed = set()
    definitions = {}
    prepared = []
    timings = {}
    identities = []
    for row in inputs:
        values = []
        for route in routes[row["id"]]:
            sequence = [step["machine"] for step in route["steps"]]
            device = (
                sequence[0]
                if len(sequence) == 1
                else "chain:" + json.dumps(sequence, separators=(",", ":"))
            )
            definitions.setdefault(
                device,
                dict(
                    id=device,
                    label=" → ".join(known[mid] for mid in sequence),
                    chain=len(sequence) > 1,
                    machineIds=sequence,
                ),
            )
            steps = []
            previous = row["item"]
            previous_preserve = row["preserve"]
            previous_quality = row["quality"]
            for step in route["steps"]:
                used.add(step["machine"])
                needed.add(step["output"])
                if step["machine"] not in timings:
                    timings[step["machine"]] = machine_time_conditions(
                        step["machine"], selected[step["machine"]]
                    )
                needed.update(item for item, _ in step["fuels"])
                steps.append(
                    dict(
                        machineId=step["machine"],
                        ruleId=step["rule"],
                        inputId=previous,
                        inputCount=step["input"],
                        inputPreserve=previous_preserve,
                        inputQuality=previous_quality,
                        outputId=step["output"],
                        outputCount=step["count"],
                        outputMin=step.get("countMin", step["count"]),
                        outputMax=step.get("countMax", step["count"]),
                        quality=step["quality"],
                        preserve=step["preserve"],
                        minutes=step["minutes"],
                        calendarDays=step["calendarDays"],
                        sourceRef="Data/Machines:(BC)"
                        + step["machine"]
                        + "/"
                        + step["rule"],
                    )
                )
                for preserved in (previous_preserve, step["preserve"]):
                    if preserved is not None:
                        if preserved not in objects:
                            raise ValueError(
                                "Missing preserved fish processing native item: "
                                + preserved
                            )
                        needed.add(preserved)
                previous = step["output"]
                previous_preserve = step["preserve"]
                previous_quality = step["quality"]
            identities.append(_recipe_key(row["id"], steps, route["fuelDetails"]))
            needed.update(item for item, _ in route["fuels"])
            values.append(
                dict(
                    deviceId=device,
                    outputId=route["output"],
                    price=route["price"],
                    quality=route["quality"],
                    preserve=route["preserve"],
                    amount=route["amount"],
                    fuelDetails=route["fuelDetails"],
                    work=route["work"],
                    steps=steps,
                    contentPacks=route_packs(
                        row["item"], route["steps"], route["fuels"]
                    ),
                )
            )
        if values or row["kind"] != "pond-product":
            needed.add(row["item"])
            prepared.append(dict(row, routes=values))
    if len(identities) != len(set(identities)):
        raise ValueError(
            "Fish processing requires unique native recipe and fuel identities"
        )
    return dict(
        profile=PROFILE,
        priceEvents=price_events(),
        inputs=prepared,
        devices=list(definitions.values()),
        objects={
            item: dict(
                id=item,
                name=name(item),
                price=objects[item]["Price"],
                category=objects[item].get("Category"),
                flavorName=flavor_name_definition(item, strings),
                type=objects[item].get("Type"),
                contentPack=item_pack(item),
                rancherEligible=rancher_applies(
                    objects[item]["Name"], objects[item].get("Category")
                ),
                isBar=item in {"334", "335", "336", "337", "910"},
            )
            for item in sorted(needed)
        },
        equipmentIds=sorted(used),
        machines={
            mid: dict(
                id=mid,
                name=known[mid],
                contentPack=machine_pack(mid),
                timing=timings[mid],
            )
            for mid in sorted(used)
        },
        scope="提供原鱼、不同鱼种的鱼卵，以及可加工的鱼塘产物的配方与收益信息。",
    )


def build():
    return copy.deepcopy(_build())


def equipment_ids():
    return list(_build()["equipmentIds"])
