"""Independent mobile artisan facts from complete canonical single-machine cases.

Source IDs, raw input quality and preserve own identity. Values are gold per
single output, time/counts belong to production cases, and sparse event `when`
records keep valuation separate from source availability. No player save or UI
state is read. Multi-machine route planning is deliberately not serialized.
"""

from __future__ import annotations

import copy
import json
import re
from collections import defaultdict
from functools import lru_cache
from itertools import product
from pathlib import Path

from stardew_guide.domain.cooking.rules import (
    evaluate_item,
    native_flavored_object,
    profession_prices,
)
from stardew_guide.domain.crops.harvest import evaluate as harvest
from stardew_guide.domain.crops.season_calendar import SEASONS
from stardew_guide.domain.fish.ponds import evaluate as pond
from stardew_guide.domain.fish.prices import processing_prices

from . import cooking_inputs
from .animal_data import obtainable_animals
from .cooking_acquisition import (
    condition_label,
    condition_terms,
    extra_machine_inputs,
    flavored_query,
    machine_case_label,
    machine_outputs,
    machine_result_values,
)
from .cooking_localization import generic_factory_names, object_display_text
from .cooking_sources import source_ref
from .price_events import detail_from_sources
from .processing_rule_owners import machine_owners, rule_owners
from .source_json import read_source_json

QUALITIES = (0, 1, 2, 4)
_UNSET = object()
OUTPUT_CASK = "StardewValley.Objects.Cask, Stardew Valley: OutputCask"
FACTORIES = {
    "348": "wine",
    "350": "juice",
    "344": "jelly",
    "342": "pickle",
    "447": "agedroe",
    "DriedFruit": "driedfruit",
    "DriedMushrooms": "driedmushroom",
    "SmokedFish": "smokedfish",
    "340": "honey",
}
FORMULAS = {
    "wine": "单件成品基础价＝原料单件基础价×3。",
    "juice": "单件成品基础价＝原料单件基础价×2.25，舍去小数。",
    "jelly": "单件成品基础价＝原料单件基础价×2＋50g。",
    "pickle": "单件成品基础价＝原料单件基础价×2＋50g。",
    "pickles": "单件成品基础价＝原料单件基础价×2＋50g。",
    "driedfruit": "单件成品基础价＝原料单件基础价×7.5＋25g，舍去小数。",
    "driedmushroom": "单件成品基础价＝原料单件基础价×7.5＋25g，舍去小数。",
    "smokedfish": "单件成品基础价＝原鱼单件基础价×2；保留原鱼品质，另按渔夫／垂钓者及工匠职业计算。",
    "agedroe": "单件成品基础价＝投入鱼卵的基础价×2。",
    "honey": "单件口味蜂蜜基础价＝100g＋原料普通基础价×2；实际投入与消耗数量见本加工方式。",
}


class Identity(str):
    """Native composite whose own parents are structured, never string-guessed."""

    def __new__(cls, parts):
        def expand(value):
            if isinstance(value, Identity):
                return value.parts
            if isinstance(value, (tuple, list)):
                return [expand(item) for item in value]
            if isinstance(value, dict):
                return {key: expand(item) for key, item in value.items()}
            return value

        native = expand(parts)
        result = super().__new__(
            cls,
            json.dumps(
                native, ensure_ascii=False, sort_keys=True, separators=(",", ":")
            ),
        )
        result.parts = native
        return result


def identity(*parts):
    return Identity(parts)


def qid(native):
    return native if str(native).startswith("(O)") else "(O)" + str(native)


def _asset(source_root, profile, name):
    from .public_assets import read_asset

    root = Path(source_root) / "data_sources/assets"
    return read_asset(root, name, content=profile != "vanilla")


@lru_cache(None)
def _machine_documents(source_root):
    """Only manifest-declared full CP documents containing machine definitions.

    This mobile consumer needs all producers, while PC cooking intentionally
    retains its scoped package. The shared pure owner determines claims; this
    loader only joins declared paths to their manifest UniqueID.
    """
    root = Path(source_root) / "data_sources/assets"
    manifest = read_source_json(root / "manifest.json")
    files = [
        relative
        for relative in manifest["files"]
        if relative.startswith("mods/") and relative.endswith(".json")
    ]
    manifests = {}
    for relative in files:
        if relative.endswith("/manifest.json"):
            definition = read_source_json(root / relative)
            if isinstance(definition, dict) and isinstance(
                definition.get("UniqueID"), str
            ):
                manifests[relative.rsplit("/", 1)[0]] = definition["UniqueID"]
    result = []
    for relative in files:
        if "/i18n/" in relative or relative.endswith(
            ("/manifest.json", "/config.json")
        ):
            continue
        text = (root / relative).read_text("utf-8-sig")
        if "Data/Machines" not in text and "Data\\\\Machines" not in text:
            continue
        containers = [
            (folder, creator)
            for folder, creator in manifests.items()
            if relative.startswith(folder + "/")
        ]
        if containers:
            _, creator = max(containers, key=lambda value: len(value[0]))
            result.append(
                dict(
                    modId=creator, path=relative, data=read_source_json(root / relative)
                )
            )
    return tuple(result)


def processing_providers(source_root, profile, sources):
    providers = rule_owners(sources)
    references = {}
    if profile != "vanilla":
        for document in _machine_documents(str(Path(source_root).resolve())):
            claims = rule_owners(dict(sources, mods=[document]))
            for key, packs in claims.items():
                providers.setdefault(key, set()).update(packs)
                references.setdefault(key, []).append("public-data:" + document["path"])
    return providers, references


def input_states(source_root, profile, sources, extracted, fish):
    """Use the shared legal-state owner with thin current public source facts."""
    objects = sources["assets"]["Data/Objects"]
    plants = []
    for seed, crop in extracted["crops"].items():
        for early in (False, True) if seed == "Cornucopia_MungBeans" else (False,):
            fact = harvest(
                seed,
                crop,
                extracted["extras"].get(seed, {}),
                object_categories={
                    key: row["Category"] for key, row in objects.items()
                },
                farming_level=0,
                early=early,
            )
            plants.append(dict(seed=seed, kindId="crop", yields=fact["yields"]))
    for seed, tree in extracted["trees"].items():
        plants.append(
            dict(
                seed=seed,
                kindId="fruit-tree",
                yields={
                    str(value["ItemId"]).removeprefix("(O)"): 1
                    for value in tree["Fruit"]
                },
            )
        )
    animals = obtainable_animals(_asset(source_root, profile, "Data/FarmAnimals"))
    products = {
        str(value["ItemId"]).removeprefix("(O)")
        for animal in animals.values()
        for field in ("ProduceItemIds", "DeluxeProduceItemIds")
        for value in animal.get(field) or []
    }
    rules = _asset(source_root, profile, "Data/FishPondData")
    ponds = [dict(id=value["id"], **pond(value, objects, rules)) for value in fish]
    return cooking_inputs.build_input_states(
        sources,
        crops=dict(visiblePlants=plants),
        fish=fish,
        animals=dict(products=[dict(id=native) for native in sorted(products)]),
        ponds=dict(fish=ponds),
    )


def _branch_id(row):
    trigger, output = row["trigger"], row["output"]
    trigger_key = dict(
        requiredItemId=trigger.get("RequiredItemId"),
        requiredTags=sorted(trigger.get("RequiredTags") or []),
        condition=trigger.get("Condition"),
    )
    output_key = dict(
        itemId=output.get("ItemId"),
        condition=output.get("Condition"),
        perItemCondition=output.get("PerItemCondition"),
    )
    return identity(
        "artisan-production",
        row["machineId"],
        row["rule"]["Id"],
        trigger["Id"],
        output["Id"],
        row["itemId"],
        trigger_key,
        output_key,
    )


def _production_when(case):
    result = {}
    for query, expected in [
        *[(value, True) for value in case.get("conditions", [])],
        *[(value.get("condition"), False) for value in case.get("excluded", [])],
    ]:
        if query == "PLAYER_HAS_MAIL Current SigMansplainsHoney Any":
            result["sigMansplainsHoney"] = expected
        elif query == "!PLAYER_HAS_MAIL Current SigMansplainsHoney Any":
            result["sigMansplainsHoney"] = not expected
    return result


def _contexts(dependencies, event_items, susan):
    keys = {
        event
        for native in dependencies
        for event in event_items.get(native, {}).get("eventIds", [])
    }
    if (
        dependencies & {"(O)" + native for native in susan.get("prices", {})}
        or "(O)348" in dependencies
    ):
        if susan:
            keys.add("susan")
    if "morganAnimalGoodsCurrent" in keys:
        keys.add("morganAnimalGoods")
    keys = sorted(keys)
    return [
        dict(zip(keys, flags))
        for flags in product((False, True), repeat=len(keys))
        if not (
            "morganAnimalGoodsCurrent" in keys
            and flags[keys.index("morganAnimalGoodsCurrent")]
            and not flags[keys.index("morganAnimalGoods")]
        )
    ]


def _objects_for_when(objects, event_items, susan, when):
    result = dict(objects)
    for item_id, entry in event_items.items():
        selected = next(
            case
            for case in entry["cases"]
            if all(when.get(key, False) == value for key, value in case["when"].items())
        )
        result[item_id[3:]] = selected["native"]
    for native, prices in susan.get("prices", {}).items():
        result[native] = dict(
            result[native],
            Price=prices["active" if when.get("susan", False) else "base"],
        )
    for entry in susan.get("consumption", []):
        native = entry["itemId"][3:]
        result[native] = dict(
            result[native],
            Edibility=entry[
                "activeEdibility" if when.get("susan", False) else "baseEdibility"
            ],
        )
    return result


def _state_price(case, current, original):
    native = case["inputItemId"]
    if native is None:
        return None
    preserve = case["inputPreserve"]
    if preserve is None:
        return (
            current[native[3:]]["Price"]
            if current[native[3:]]["Price"] != original[native[3:]]["Price"]
            else case["inputPrice"]
        )
    if current[preserve[3:]]["Price"] == original[preserve[3:]]["Price"]:
        return case["inputPrice"]
    kind = FACTORIES.get(native[3:])
    if kind:
        return native_flavored_object(
            current[native[3:]],
            current[preserve[3:]],
            kind,
            ingredient_id=preserve,
            roe_base_price=current["812"]["Price"],
        )["Price"]
    return None


def _display_name(item_id, preserve, names, sources, output_name=None):
    if output_name:
        localizer = sources["localizer"]

        def localized(match):
            key, *arguments = match[1].split()
            asset, _, token = key.partition(":")
            value = localizer.asset_label(asset, token)
            for index, argument in enumerate(arguments):
                value = value.replace("{" + str(index) + "}", argument)
            return value

        value = re.sub(r"\[LocalizedText ([^\[\]]+)\]", localized, output_name)
        base = names[item_id]
        value = value.replace("%DISPLAY_NAME_LOWERCASE", base.lower()).replace(
            "%DISPLAY_NAME", base
        )
        if preserve is not None:
            ingredient = names[preserve]
            value = (
                value.replace("%PRESERVED_DISPLAY_NAME_LOWERCASE", ingredient.lower())
                .replace("%PRESERVED_DISPLAY_NAME", ingredient)
                .replace("{0}", ingredient)
                .replace("{1}", ingredient.lower())
            )
        if not re.search(r"%\w*DISPLAY_NAME|\{\d+\}", value):
            return localizer.resolve(value)
    if preserve is None:
        return names[item_id]
    kind = FACTORIES.get(item_id[3:])
    prefixes = dict(
        wine="Wine",
        juice="Juice",
        jelly="Jelly",
        pickle="Pickles",
        agedroe="AgedRoe",
        driedfruit="DriedFruit",
        driedmushroom="DriedFruit",
        smokedfish="SmokedFish",
        honey="Honey",
    )
    if kind:
        prefix = prefixes[kind]
        specific = prefix + "_Flavored_" + preserve + "_Name"
        key = (
            specific
            if specific in sources["localizer"].strings["Strings/Objects"]
            else prefix + "_Flavored_Name"
        )
        text = sources["localizer"].asset_label("Strings/Objects", key)
        ingredient = names[preserve]
        if kind == "agedroe" and specific != key:
            ingredient = ingredient.removesuffix("鱼")
        return text.replace("{0}", ingredient).replace("{1}", ingredient.lower())
    return names[preserve] + " · " + names[item_id]


def _value(
    item_id,
    preserve,
    quality,
    base,
    current,
    sources,
    *,
    flavor=None,
    ingredient_price=_UNSET,
):
    native = dict(current[item_id[3:]])
    unknown_recovery = False
    kind = (flavor or {}).get("flavorType") or FACTORIES.get(item_id[3:])
    if preserve is not None and kind:
        ingredient = (flavor or {}).get("ingredientItemId")
        ingredient = (
            ingredient if ingredient and ingredient.startswith("(O)") else preserve
        )
        ingredient_object = dict(current[ingredient[3:]])
        if ingredient_price is not _UNSET and ingredient_price is not None:
            ingredient_object["Price"] = ingredient_price
        if (
            ingredient_price is None
            and ingredient_object["Edibility"] == -300
            and kind
            in {
                "wine",
                "juice",
                "jelly",
                "pickle",
                "pickles",
                "driedfruit",
                "smokedfish",
            }
        ):
            unknown_recovery = True
        native = native_flavored_object(
            native,
            ingredient_object,
            kind,
            ingredient_id=ingredient,
            roe_base_price=current["812"]["Price"],
        )
    if base is not None:
        native["Price"] = base
    facts = evaluate_item(
        item_id,
        native,
        quality,
        buff_definitions=sources["assets"]["Data/Buffs"],
        extension=sources["assets"]
        .get("spacechase0.SpaceCore/ObjectExtensionData", {})
        .get(item_id[3:]),
    )
    farming = {
        mode: table["0"] if base is not None else None
        for mode, table in profession_prices(item_id, native, quality).items()
    }
    edible = native.get("Edibility", -300) > -300
    buffs = [
        dict(
            id=row["effectInstanceId"],
            label=sources["localizer"].resolve(
                sources["assets"]["Data/Buffs"].get(row["id"], {}).get("DisplayName")
                or ""
            ),
            attributes=row["attributes"],
            duration=row["duration"],
            regen=row["regen"],
            isDebuff=row["isDebuff"],
        )
        for row in facts["buffs"]
    ]
    action_text = {"DN.SnS.consume.return-potion": "食用后返回农场。"}
    actions = []
    for row in facts["actions"]:
        if row["id"] not in action_text:
            raise ValueError("Unmapped actual artisan consumption action: " + row["id"])
        actions.append(dict(id=row["id"], text=action_text[row["id"]]))
    return dict(
        base=base,
        prices=dict(farming=farming, fishing=None),
        edibility="unknown" if unknown_recovery else "edible" if edible else "inedible",
        restoration=dict(energy=facts["energy"], health=facts["health"])
        if edible and not unknown_recovery
        else None,
        buffs=buffs,
        actions=actions,
    )


def _extras(row, names):
    result = []
    for extra in row["machine"].get("AdditionalConsumedItems") or []:
        item = qid(extra["ItemId"])
        result.append(
            dict(
                id=identity("artisan-extra", row["machineId"], item),
                itemIds=[item],
                count=extra["RequiredCount"],
                qualityIds=[],
                conditionText="",
            )
        )
    for extra in extra_machine_inputs(row["output"], names["tags"]):
        result.append(
            dict(
                id=identity("artisan-extra", _branch_id(row), extra["slotId"]),
                itemIds=extra["candidateItemIds"],
                count=extra["count"],
                qualityIds=[int(q) for q in extra["qualityIds"]],
                conditionText="",
            )
        )
    return result


def _formula(row):
    flavor = flavored_query(row["output"].get("ItemId"))
    if flavor and flavor["flavorType"] in FORMULAS:
        return FORMULAS[flavor["flavorType"]]
    if row["output"].get("OutputMethod") == OUTPUT_CASK:
        return "陈酿保留物品和口味，提高品质；售价按相应品质及职业计算。"
    return ""


def _pauses(machine):
    # The declared vanilla capture serializes these native enum members as
    # integers; the same machine records in the modded capture use their names.
    labels = {
        "Inside": "室内时暂停",
        "Winter": "地点处于冬季时暂停",
        "Rain": "下雨时暂停",
        1: "室内时暂停",
        5: "地点处于冬季时暂停",
        7: "下雨时暂停",
    }
    if set(machine.get("PreventTimePass") or []) - labels.keys():
        raise ValueError("Unmapped native machine time-pause enum")
    return [labels[query] for query in machine.get("PreventTimePass") or []]


def _seasons(machine, trigger):
    seasons = list(SEASONS)
    if any(value in (5, "Winter") for value in machine.get("PreventTimePass") or []):
        seasons.remove("winter")
    for bits in condition_terms(trigger.get("Condition") or ""):
        if bits[0].lstrip("!") == "LOCATION_SEASON":
            allowed = {value.lower() for value in bits[2:]}
            seasons = [
                value
                for value in seasons
                if (
                    value not in allowed
                    if bits[0].startswith("!")
                    else value in allowed
                )
            ]
    return seasons


def _byproducts(extras, objects, tags, names, *, output_id, preserve, owners):
    """Resolve side-output Target flavor predicates before player display."""
    result = []
    target_tags = {
        value.lower()
        for value in tags[output_id]
        if not value.startswith("preserve_sheet_index_")
    }
    target_tags.add(
        "preserve_sheet_index_" + (preserve[3:].lower() if preserve else "-1")
    )

    def target_condition(query):
        values = []
        for bits in condition_terms(query or ""):
            op, args = bits[0], bits[1:]
            if op in ("ANY", "ALL"):
                children = [target_condition(child) for child in args]
                value = (
                    (True if True in children else None if None in children else False)
                    if op == "ANY"
                    else (
                        False
                        if False in children
                        else None
                        if None in children
                        else True
                    )
                )
            elif op == "ITEM_CONTEXT_TAG" and args[0] == "Target":
                value = all(
                    (tag[1:].lower() not in target_tags)
                    if tag.startswith("!")
                    else tag.lower() in target_tags
                    for tag in args[1:]
                )
            elif op.upper() in ("TRUE", "FALSE"):
                value = op.upper() == "TRUE"
            else:
                value = None
            values.append(value)
        return False if False in values else None if None in values else True

    for extra in extras:
        if any(
            target_condition(extra.get(key)) is False
            for key in ("Condition", "PerItemCondition")
        ):
            continue
        outputs = machine_result_values(
            extra,
            None,
            dict(quality=0, preserve=None, price=None, inputAbsent=True),
            objects,
            tags,
        )
        for output in outputs:
            probability, remaining = 1.0, []
            for query in (extra.get("Condition"), extra.get("PerItemCondition")):
                for bits in condition_terms(query or ""):
                    if bits[0] == "RANDOM" and len(bits) == 2:
                        probability *= float(bits[1])
                    elif bits[0] in ("ANY", "ALL"):
                        term = (
                            bits[0]
                            + " "
                            + " ".join(json.dumps(value) for value in bits[1:])
                        )
                        if target_condition(term) is None:
                            # A mixed random/world union has no one proven probability.
                            remaining.append(
                                condition_label(
                                    query, item_names=names, native_items=objects
                                )
                            )
                    elif target_condition(" ".join(bits)) is not True:
                        remaining.append(
                            condition_label(
                                " ".join(bits), item_names=names, native_items=objects
                            )
                        )
            result.append(
                dict(
                    id=identity("artisan-byproduct", extra.get("Id"), output["itemId"]),
                    itemId=output["itemId"],
                    name=names[output["itemId"]],
                    minCount=output["minCount"],
                    maxCount=output["maxCount"],
                    probability=probability if not remaining else None,
                    requires=sorted({owners[output["itemId"][3:]]} - {"V"}),
                    conditionText="；".join(value for value in remaining if value),
                )
            )
    return result


def project(
    *,
    source_root,
    profile,
    provenance,
    packs,
    sources,
    extracted,
    fish,
    icons,
    detail_kinds,
    reference_icons,
):
    """Build the complete artisan catalogue; source collection remains separate."""
    raw_objects = sources["assets"]["Data/Objects"]
    details = detail_from_sources(
        profile=profile,
        objects=raw_objects,
        vanilla_objects=sources["vanilla"]["Data/Objects"],
        mods=sources["mods"],
        base_source_ref=source_ref(sources, "Data/Objects", profile="vanilla"),
    )
    event_items = {item["id"]: item for item in details["items"]}
    susan = sources["itemEventRules"].get("susan", {})
    objects = _objects_for_when(raw_objects, event_items, susan, {})
    sources = dict(sources, assets=dict(sources["assets"], **{"Data/Objects": objects}))
    owners = cooking_inputs.object_owners(sources)
    device_owners = machine_owners(sources)
    providers, provider_refs = processing_providers(source_root, profile, sources)
    native_rules = {
        (machine, rule["Id"])
        for machine, data in sources["vanilla"]["Data/Machines"].items()
        for rule in data.get("OutputRules") or []
    }
    unresolved_providers = set()
    factory_names = generic_factory_names(objects, sources["localizer"])
    names = {
        qid(native): factory_names.get(native)
        or object_display_text(
            qid(native),
            sources["localizer"].resolve(row.get("DisplayName") or row["Name"]),
        )
        for native, row in objects.items()
    }
    tags = {
        qid(native): cooking_inputs.object_tags(
            native, row, sources["assets"]["Data/Fish"]
        )
        for native, row in objects.items()
    }
    selected = {
        qid(native) for native, row in objects.items() if row.get("Category") == -26
    }
    states = input_states(source_root, profile, sources, extracted, fish)
    records = list(
        machine_outputs(
            sources["assets"]["Data/Machines"],
            objects,
            selected,
            tags,
            sources["assets"].get("selph.ExtraMachineConfig/ExtraOutputs", {}),
            input_states=states,
        )
    )
    # Cask copies the actual input instance. Where direct production was
    # collapsed to a template state, replay only its evidenced source cases.
    cask_inputs = {
        (row["inputItemId"], row["inputPreserve"], row["inputQualityId"])
        for record in records
        if record["output"].get("OutputMethod") == OUTPUT_CASK
        for row in record["cases"]
        if row["inputPreserve"] is not None
    }
    direct_sources = defaultdict(list)
    for record in records:
        if record["output"].get("OutputMethod") == OUTPUT_CASK:
            continue
        for row in record["cases"]:
            key = (record["itemId"], row["outputPreserve"], row["outputQualityId"])
            if key in cask_inputs and row["inputItemId"] is not None:
                direct_sources[key].append((record, row))

    def direct_values(key, current):
        item_id, preserve, quality = key
        values = []
        for record, case in direct_sources[key]:
            input_price = _state_price(case, current, objects)
            input_state = dict(
                quality=case["inputQualityId"],
                preserve=case["inputPreserve"],
                price=input_price,
                inputAbsent=False,
            )
            for value in machine_result_values(
                record["output"], case["inputItemId"], input_state, current, tags
            ):
                if (value["itemId"], value["preserve"], value["quality"]) == key:
                    values.append(
                        dict(
                            price=value["price"],
                            name=value["outputName"],
                            origin=case["inputPreserve"] or case["inputItemId"],
                            eligible=case["status"] == "exact",
                            source=source_ref(
                                sources,
                                "Data/Machines",
                                record["machineId"] + "/" + str(record["rule"]["Id"]),
                            ),
                        )
                    )
        return values

    variants, branches, referenced = [], [], set(selected)
    item_variants = {item: [] for item in selected}
    item_branches = {item: [] for item in selected}
    object_cache = {}

    def current_for(when):
        key = identity(when)
        if key not in object_cache:
            object_cache[key] = _objects_for_when(objects, event_items, susan, when)
        return object_cache[key]

    def add_variant(
        *,
        item_id,
        preserve,
        quality,
        base,
        case_id,
        group_id,
        when,
        source_kind,
        refs,
        dependencies,
        flavor=None,
        ingredient_price=_UNSET,
        output_name=None,
        price_origin=None,
    ):
        current = current_for(when)
        values = _value(
            item_id,
            preserve,
            quality,
            base,
            current,
            sources,
            flavor=flavor,
            ingredient_price=ingredient_price,
        )
        # The Aged Roe constructor keeps its output object's own Edibility
        # even when the input Roe instance carries no fish species.
        if (
            source_kind == "production"
            and flavor
            and preserve is None
            and flavor["flavorType"] != "agedroe"
        ):
            values.update(edibility="unknown", restoration=None)
        current_names = dict(names)
        for native in {item_id, preserve} - {None}:
            if current[native[3:]].get("DisplayName") != objects[native[3:]].get(
                "DisplayName"
            ):
                current_names[native] = sources["localizer"].resolve(
                    current[native[3:]]["DisplayName"],
                    mod_id="FlashShifter.StardewValleyExpandedCP",
                )
        name = _display_name(item_id, preserve, current_names, sources, output_name)
        for buff in values["buffs"]:
            buff["label"] = buff["label"] or name
        event_refs = []
        for native, entry in event_items.items():
            if native in {item_id, preserve, (flavor or {}).get("ingredientItemId")}:
                selected_case = next(
                    case
                    for case in entry["cases"]
                    if all(
                        when.get(key, False) == value
                        for key, value in case["when"].items()
                    )
                )
                event_refs.extend(selected_case["sourceRefs"])
        if "susan" in when:
            event_refs.extend(susan["sourceRefs"])
        if item_id == "(O)SmokedFish" and preserve is not None:
            matrices = processing_prices(
                current[preserve[3:]]["Price"], rivera=owners[preserve[3:]] == "RSV"
            )
            index = QUALITIES.index(quality)
            values["prices"]["fishing"] = dict(
                ordinary=[[row[index] for row in axis] for axis in matrices["smoked"]],
                rivera=[
                    [row[index] for row in axis] for axis in matrices["riveraSmoked"]
                ],
            )
        variant_id = identity(
            "artisan-variant", case_id, when, *([price_origin] if price_origin else [])
        )
        if price_origin is not None:
            referenced.add(price_origin)
        variants.append(
            dict(
                id=variant_id,
                groupId=group_id,
                itemId=item_id,
                priceOrigin=price_origin,
                name=name,
                description=object_display_text(
                    item_id,
                    sources["localizer"].resolve(
                        current[item_id[3:]].get("Description") or "",
                        mod_id="FlashShifter.StardewValleyExpandedCP",
                    ),
                    description=True,
                ),
                preserve=preserve,
                quality=quality,
                contentPacks=sorted(set(dependencies) - {"V"}),
                sourceKind=source_kind,
                when=when,
                sourceCaseIds=[case_id] if source_kind == "production" else [],
                sourceRefs=list(dict.fromkeys([*refs, *event_refs])),
                **values,
            )
        )
        item_variants[item_id].append(variant_id)
        if preserve:
            referenced.add(preserve)
        return variant_id

    for item_id in sorted(selected):
        for when in _contexts({item_id}, event_items, susan):
            current = current_for(when)
            add_variant(
                item_id=item_id,
                preserve=None,
                quality=0,
                base=current[item_id[3:]]["Price"],
                case_id=identity("artisan-reference", item_id, 0),
                group_id=identity("artisan-reference", item_id),
                when=when,
                source_kind="reference",
                refs=[source_ref(sources, "Data/Objects", item_id[3:])],
                dependencies=[owners[item_id[3:]]],
            )
    for record in records:
        if (
            record["machineId"]
            == "(BC)FlashShifter.StardewValleyExpandedCP_Butter_Churner"
            and record["machineId"].removeprefix("(BC)")
            not in sources["assets"]["Data/BigCraftables"]
        ):
            continue
        if record["machineId"] == "(BC)10" and record["itemId"] == "(O)340":
            continue
        branch_id = _branch_id(record)
        if branch_id in item_branches[record["itemId"]]:
            raise ValueError(
                "Native artisan predicate identity collision: " + branch_id
            )
        branch_cases = []
        machine_id = record["machineId"].removeprefix("(BC)")
        provider_key = (machine_id, record["rule"]["Id"])
        branch_dependencies = {
            owners[record["itemId"][3:]],
            device_owners.get(machine_id, "OTHER"),
            *providers.get(provider_key, ()),
        }
        provider_unknown = (
            record["machineId"],
            record["rule"]["Id"],
        ) not in native_rules and provider_key not in providers
        if provider_unknown:
            unresolved_providers.add(provider_key)
        additional = _extras(record, dict(tags=tags))
        for slot in additional:
            referenced.update(slot["itemIds"])
        for case in record["cases"]:
            item_id = record["itemId"]
            dependencies = {
                item_id,
                *[
                    value
                    for value in (
                        case["inputItemId"],
                        case["inputPreserve"],
                        case["outputPreserve"],
                    )
                    if value
                ],
            }
            referenced.update(dependencies)
            case_id = identity(
                "artisan-case",
                branch_id,
                case["inputItemId"],
                case["inputQualityId"],
                case["inputPreserve"],
                case["outputQualityId"],
                case["outputPreserve"],
            )
            group_id = identity(
                "artisan-values", branch_id, case["inputItemId"], case["inputPreserve"]
            )
            refs = [
                source_ref(
                    sources,
                    "Data/Machines",
                    record["machineId"] + "/" + str(record["rule"]["Id"]),
                ),
                *case["sourceRefs"],
                *provider_refs.get(provider_key, ()),
            ]
            variant_ids = []
            all_candidate_prices_known = True
            if case["outputQualityId"] in QUALITIES:
                for when in _contexts(dependencies, event_items, susan):
                    current = current_for(when)
                    state = dict(
                        quality=case["inputQualityId"] or 0,
                        preserve=case["inputPreserve"],
                        price=_state_price(case, current, objects)
                        if case["inputItemId"]
                        else None,
                        inputAbsent=case["inputItemId"] is None,
                    )
                    inputs = [(None, state["price"], case.get("outputName"), refs)]
                    if (
                        record["output"].get("OutputMethod") == OUTPUT_CASK
                        and case["inputPreserve"] is not None
                    ):
                        direct = direct_values(
                            (
                                case["inputItemId"],
                                case["inputPreserve"],
                                case["inputQualityId"],
                            ),
                            current,
                        )
                        names_from_input = {value["name"] for value in direct}
                        output_name = (
                            next(iter(names_from_input))
                            if len(names_from_input) == 1
                            else case.get("outputName")
                        )
                        prices_from_input = {value["price"] for value in direct}
                        input_price = state["price"]
                        if (
                            input_price is None
                            and len(prices_from_input) == 1
                            and None not in prices_from_input
                        ):
                            input_price = next(iter(prices_from_input))
                        inputs = [
                            (
                                None,
                                input_price,
                                output_name,
                                [*refs, *(value["source"] for value in direct)],
                            )
                        ]
                        by_origin = defaultdict(set)
                        for value in direct:
                            by_origin[value["origin"]].add(value["price"])
                        if (
                            input_price is None
                            and len(prices_from_input) > 1
                            and None not in prices_from_input
                            and all(value["eligible"] for value in direct)
                            and all(
                                origin and len(prices) == 1
                                for origin, prices in by_origin.items()
                            )
                        ):
                            inputs = [
                                (
                                    origin,
                                    next(iter(prices)),
                                    output_name,
                                    [
                                        *refs,
                                        *(
                                            value["source"]
                                            for value in direct
                                            if value["origin"] == origin
                                        ),
                                    ],
                                )
                                for origin, prices in sorted(by_origin.items())
                            ]
                    for price_origin, input_price, output_name, variant_refs in inputs:
                        price = case["outputPrice"]
                        if when or price is None or price_origin is not None:
                            priced_state = dict(state, price=input_price)
                            matches = [
                                value
                                for value in machine_result_values(
                                    record["output"],
                                    case["inputItemId"],
                                    priced_state,
                                    current,
                                    tags,
                                )
                                if value["itemId"] == item_id
                                and value["quality"] == case["outputQualityId"]
                                and value["preserve"] == case["outputPreserve"]
                            ]
                            price = matches[0]["price"] if len(matches) == 1 else None
                        all_candidate_prices_known &= price is not None
                        variant_dependencies = dependencies | (
                            {price_origin} if price_origin else set()
                        )
                        variant_ids.append(
                            add_variant(
                                item_id=item_id,
                                preserve=case["outputPreserve"],
                                quality=case["outputQualityId"],
                                base=price,
                                case_id=case_id,
                                group_id=group_id,
                                when=when,
                                source_kind="production",
                                refs=variant_refs,
                                dependencies=[
                                    *branch_dependencies,
                                    *[
                                        owners[value[3:]]
                                        for value in variant_dependencies
                                    ],
                                ],
                                flavor=case["nativeFlavor"],
                                ingredient_price=input_price
                                if case["nativeFlavor"]
                                and case["nativeFlavor"].get("ingredientItemId")
                                == case["inputItemId"]
                                else _UNSET,
                                output_name=output_name,
                                price_origin=price_origin,
                            )
                        )
            status = case["status"]
            if (
                status == "unresolved"
                and variant_ids
                and all_candidate_prices_known
                and record["output"].get("OutputMethod") == OUTPUT_CASK
                and case["inputPreserve"] is not None
                and case["minCount"] is not None
                and not case.get("unresolvedReasons")
            ):
                status = "conditional"
            label = machine_case_label(dict(case, status=status), item_names=names)
            byproducts = _byproducts(
                record["extras"],
                objects,
                tags,
                names,
                output_id=item_id,
                preserve=case["outputPreserve"],
                owners=owners,
            )
            referenced.update(value["itemId"] for value in byproducts)
            notes = []
            if provider_unknown:
                notes.append(
                    "当前拓展组合已证实此规则存在；规则提供者尚未核实，关闭单个Mod时此分支适用性未知。"
                )
            branch_cases.append(
                dict(
                    id=case_id,
                    groupId=group_id,
                    variantIds=variant_ids,
                    when=_production_when(case),
                    status=status,
                    input=dict(
                        itemId=case["inputItemId"],
                        preserve=case["inputPreserve"],
                        quality=case["inputQualityId"],
                        count=case["inputCount"],
                        maxStack=case["inputStackMax"],
                    ),
                    output=dict(
                        quality=case["outputQualityId"],
                        preserve=case["outputPreserve"],
                        minCount=case["minCount"],
                        maxCount=case["maxCount"],
                    ),
                    time=dict(
                        minutes=case["minutes"],
                        calendarDays=case["calendarDays"],
                        agingDays=case["days"]
                        if record["output"].get("OutputMethod") == OUTPUT_CASK
                        else None,
                        onlyOvernight=bool(
                            record["machine"].get("OnlyCompleteOvernight")
                        ),
                        pausedDuring=_pauses(record["machine"]),
                        seasons=_seasons(record["machine"], record["trigger"]),
                    ),
                    nectarFlowerSeasons=None,
                    conditions=[label] if label else [],
                    notes=notes,
                    extraInputs=additional,
                    byproducts=byproducts,
                    formulaText=_formula(record),
                    native={
                        key: copy.deepcopy(case[key])
                        for key in (
                            "conditions",
                            "excluded",
                            "triggerType",
                            "quantityEffects",
                            "choiceMode",
                            "timeModifiers",
                            "locationRuleId",
                            "baseMinutes",
                            "unresolvedReasons",
                        )
                        if key in case
                    },
                )
            )
        machine = sources["assets"]["Data/BigCraftables"].get(
            record["machineId"].removeprefix("(BC)")
        )
        if machine is None:
            raise ValueError(
                "Artisan branch requires an actual native machine: "
                + record["machineId"]
            )
        branches.append(
            dict(
                id=branch_id,
                itemId=record["itemId"],
                machineId=record["machineId"],
                machineName=sources["localizer"].resolve(
                    machine.get("DisplayName") or machine["Name"]
                ),
                contentPacks=sorted(branch_dependencies - {"V"}),
                ruleId=record["rule"]["Id"],
                triggerId=record["trigger"]["Id"],
                outputId=record["output"]["Id"],
                providerStatus="unknown" if provider_unknown else "known",
                inputRole="drop-in"
                if any(case["inputItemId"] for case in record["cases"])
                else "unknown"
                if any(case["inputCount"] is not None for case in record["cases"])
                else "none",
                cases=branch_cases,
                native=dict(
                    trigger=record["trigger"],
                    output=record["output"],
                    extras=record["extras"],
                    recalculateOnCollect=bool(
                        record["rule"].get("RecalculateOnCollect")
                    ),
                ),
            )
        )
        item_branches[record["itemId"]].append(branch_id)
    _honey(
        sources,
        extracted,
        owners,
        names,
        tags,
        variants,
        branches,
        referenced,
        item_variants,
        item_branches,
        add_variant,
    )
    items = [
        dict(
            id=item_id,
            name=names[item_id],
            en=(
                objects[item_id[3:]]["Name"]
                if objects[item_id[3:]]["Name"] != item_id[3:]
                else None
            ),
            honey="honey_item" in (objects[item_id[3:]].get("ContextTags") or []),
            contentPack=owners[item_id[3:]],
            requires=[],
            icon=icons.get(item_id),
            description=object_display_text(
                item_id,
                sources["localizer"].resolve(
                    objects[item_id[3:]].get("Description") or ""
                ),
                description=True,
            ),
            variantIds=item_variants[item_id],
            branchIds=item_branches[item_id],
        )
        for item_id in sorted(selected)
    ]
    references = [
        dict(
            id=item_id,
            name=names[item_id],
            contentPack=owners[item_id[3:]],
            icon=reference_icons.get(item_id),
            detailKind=detail_kinds.get(item_id),
        )
        for item_id in sorted(referenced)
        if item_id[3:] in objects
    ]
    return dict(
        profile=profile,
        provenance={key: provenance[key] for key in ("sourceId", "gameVersion")},
        contentPacks=packs,
        items=items,
        references=references,
        variants=variants,
        branches=branches,
        coverage=dict(
            kind="partial",
            notes=[
                "目录按原生工匠物品分类收录；机器资料仅含单步规则，不提供多步路线规划。",
                "物品参考值不代表已核实的生产来源；实际加工值按原料、品质、口味、规则及明确事件分别保存。",
                "条件分支全部保留；未解析数值明确未知，数量区间不当作固定数量。",
                "原料状态区分普通对象参考与种植、鱼类、动物及鱼塘条件输入；四档价格列不单独证明某种自然获取品质。",
                "原生机器补丁目标SVE Butter Churner缺少实际设备实体，不列为可用生产设备。",
                "部分新增规则的提供者尚无独立补丁证据；仅明确当前拓展组合存在，关闭单个Mod时的适用性未知。"
                if unresolved_providers
                else "已收录加工分支保留设备创建者与已核实规则提供者。",
            ],
            sourceRefs=[
                "evidence:game.object#sellToStorePrice/getPriceAfterMultipliers",
                "evidence:game.object-data-definition#CreateFlavored",
                source_ref(sources, "Data/Machines"),
            ],
        ),
    )


def _honey(
    sources,
    extracted,
    owners,
    names,
    tags,
    variants,
    branches,
    referenced,
    item_variants,
    item_branches,
    add_variant,
):
    """Finite non-drop-in native nearby-flower source, including wild honey."""
    machine = sources["assets"]["Data/Machines"]["(BC)10"]
    rule = next(rule for rule in machine["OutputRules"] if rule["Id"] == "Default")
    objects = sources["assets"]["Data/Objects"]
    flower_seasons = defaultdict(set)
    for seed, crop in extracted["crops"].items():
        seasons = {
            SEASONS[value] if type(value) is int else value.lower()
            for value in crop.get("Seasons", [])
        }
        for early in (False, True) if seed == "Cornucopia_MungBeans" else (False,):
            fact = harvest(
                seed,
                crop,
                extracted["extras"].get(seed, {}),
                object_categories={
                    key: row["Category"] for key, row in objects.items()
                },
                farming_level=0,
                early=early,
            )
            for native in fact["yields"]:
                if objects[native]["Category"] == -80:
                    flower_seasons[qid(native)].update(seasons)
    branch_id = identity(
        "artisan-environment-production", "(BC)10", "Default", "NEARBY_FLOWER_ID"
    )
    cases = []
    hooks = sources["assets"].get("selph.ExtraMachineConfig/ExtraOutputs", {})
    extra_ids = [
        value.strip()
        for value in (rule["OutputItem"][0].get("CustomData") or {})
        .get("selph.ExtraMachineConfig.ExtraOutputIds", "")
        .split(",")
    ]
    extras = [hooks[key] for key in extra_ids if key in hooks]
    for flower in [None, *sorted(flower_seasons)]:
        case_id = identity(
            "artisan-environment-case", "(BC)10", "Default", "NEARBY_FLOWER_ID", flower
        )
        group_id = identity("artisan-values", branch_id, flower, None)
        native = native_flavored_object(
            sources["assets"]["Data/Objects"]["340"],
            sources["assets"]["Data/Objects"][flower[3:]] if flower else None,
            "honey",
        )
        dependencies = [owners["340"], *([owners[flower[3:]]] if flower else [])]
        refs = [
            source_ref(sources, "Data/Machines", "(BC)10/Default"),
            "evidence:game.machine-data-utility#GetNearbyFlowerItemId",
            "evidence:game.utility#findCloseFlower",
            "evidence:game.object-data-definition#CreateFlavoredHoney",
            "evidence:game.object#CheckForActionOnMachine/OutputMachine",
        ]
        variant_id = add_variant(
            item_id="(O)340",
            preserve=flower,
            quality=0,
            base=native["Price"],
            case_id=case_id,
            group_id=group_id,
            when={},
            source_kind="production",
            refs=refs,
            dependencies=dependencies,
        )
        if flower is None:
            variants[-1]["name"] = sources["localizer"].asset_label(
                "Strings/Objects", "Honey_Wild_Name"
            )
        conditions = [
            "蜂房在室内或当地进入冬季时暂停生产。",
            "收取时重新查看附近蜜源，提前移除或更换花可能改变口味。",
            "合格蜜源为横向与纵向距离合计不超过5格的成熟鲜花；枯萎花和野生种子长出的花不计。蜂房不消耗花。"
            if flower
            else "收取时附近没有符合条件的花，即可得到野蜂蜜。",
        ]
        cases.append(
            dict(
                id=case_id,
                groupId=group_id,
                variantIds=[variant_id],
                when={},
                status="conditional",
                input=dict(
                    itemId=flower, preserve=None, quality=None, count=0, maxStack=None
                ),
                output=dict(quality=0, preserve=flower, minCount=1, maxCount=1),
                time=dict(
                    minutes=None,
                    calendarDays=rule["DaysUntilReady"],
                    agingDays=None,
                    onlyOvernight=False,
                    pausedDuring=_pauses(machine),
                    seasons=_seasons(machine, rule["Triggers"][0]),
                ),
                nectarFlowerSeasons=(
                    [season for season in SEASONS if season in flower_seasons[flower]]
                    if flower is not None
                    else None
                ),
                conditions=conditions,
                notes=[],
                extraInputs=[],
                byproducts=_byproducts(
                    extras,
                    objects,
                    tags,
                    names,
                    output_id="(O)340",
                    preserve=flower,
                    owners=owners,
                ),
                formulaText="野蜂蜜基础价100g；花蜜单件基础价＝100g＋普通品质花的基础价×2。",
                native=dict(
                    trigger=rule["Triggers"],
                    output=rule["OutputItem"],
                    extras=extras,
                    recalculateOnCollect=rule["RecalculateOnCollect"],
                ),
            )
        )
        if flower:
            referenced.add(flower)
        referenced.update(value["itemId"] for value in cases[-1]["byproducts"])
    branches.append(
        dict(
            id=branch_id,
            itemId="(O)340",
            machineId="(BC)10",
            machineName="蜂房",
            contentPacks=[],
            ruleId="Default",
            providerStatus="known",
            triggerId=rule["Triggers"][0]["Id"],
            outputId=rule["OutputItem"][0]["Id"],
            inputRole="nearby-flower",
            cases=cases,
            native=dict(
                preventTimePass=machine.get("PreventTimePass"),
                trigger=rule["Triggers"],
                output=rule["OutputItem"],
                extras=extras,
                recalculateOnCollect=True,
            ),
        )
    )
    item_branches["(O)340"].append(branch_id)
