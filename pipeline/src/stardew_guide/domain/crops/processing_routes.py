"""Pure crop machine routes from explicit objects, ordered rules and conditions.

Prices are g, quantities are items, times are game minutes or device days.
Source references index the original machine/mill rule inputs; translated paths
and source labels belong to the stage adapter and never control rule selection.
This is the crop route algorithm, not the animal engine or a generic interpreter.
"""

import json
import math
import re
import shlex
from typing import Literal, NotRequired, TypedDict

from stardew_guide.domain.shared.flavored_prices import (
    base_price as flavored_base_price,
)
from stardew_guide.domain.shared.flavored_prices import (
    output_id as flavored_output_id,
)

_CATEGORIES = {
    -79: "category_fruits",
    -75: "category_vegetable",
    -80: "category_flowers",
    -81: "category_greens",
    -26: "category_artisan_goods",
    -5: "category_egg",
    -6: "category_milk",
}
_QUALITIES = {0: 1, 1: 1.25, 2: 1.5, 4: 2}


class StepFacts(TypedDict):
    machine: str
    bulk: NotRequired[bool]
    output: str
    price: int
    count: int | float
    input: int | float
    minutes: int | float | None
    days: int | float | None
    quality: int
    fuels: list[tuple[str, int | float]]
    sourceRef: tuple[Literal["machine", "mill"], int]
    rule: str
    disabled: bool
    preserve: str | None
    flavorKind: str | None
    conditionStatus: Literal["unconditional", "conditional", "unsupported"]
    requirements: list[dict]
    coproducts: NotRequired[list[tuple[str, int | float]]]


class RouteFacts(TypedDict):
    item: str
    machines: list[str]
    steps: list[StepFacts]
    rawCount: float
    outputCount: int | float
    gross: int | float
    fuelCost: int | float
    net: float
    workload: int | float
    bulk: bool
    disabled: bool
    extraCost: list[tuple[str, int | float]]
    final: str
    conditionStatus: Literal["unconditional", "conditional", "unsupported"]
    requirements: list[dict]


def _norm(value):
    return re.sub(r"^\([A-Za-z]+\)", "", str(value))


def truncate(value) -> int:
    """Apply the crop route/aging price truncation, including its epsilon."""
    return math.floor(value + 1e-8)


def _quality(value):
    if type(value) is not int or value not in _QUALITIES:
        raise ValueError("Crop route quality must be 0, 1, 2 or 4")


def sale_price(objects, item, price, *, artisan=True, tiller=False, quality=0) -> int:
    """Price one route object without changing the machine's input base."""
    _quality(quality)
    if type(artisan) is not bool or type(tiller) is not bool:
        raise TypeError("Crop route professions must be bool")
    price = truncate(price * _QUALITIES[quality])
    category = objects[item].get("Category")
    if artisan and category == -26 and item != "247":
        price = truncate(price * 1.4)
    if tiller and category in [-79, -75, -80]:
        price = truncate(price * 1.1)
    return price


def _tags(objects, item, preserve=None, quality=0):
    obj = objects[item]
    tags = set(obj.get("ContextTags", []) or [])
    tags |= {
        _CATEGORIES.get(obj.get("Category"), ""),
        "id_o_" + item.lower(),
        "item_" + re.sub(r"[^a-z0-9]+", "_", obj.get("Name", item).lower()),
        [
            "quality_none",
            "quality_silver",
            "quality_gold",
            "quality_gold",
            "quality_iridium",
        ][quality],
    }
    if preserve:
        tags.add("preserve_sheet_index_" + preserve.lower())
    if "mushroom_item" in tags and obj.get("Edibility", 0) > 0:
        tags.add("edible_mushroom")
    return tags


def _merge_requirements(*groups):
    result = {}
    for group in groups:
        for requirement in group:
            previous = result.get(requirement["id"])
            if previous is not None and previous["expected"] != requirement["expected"]:
                return None
            result.setdefault(requirement["id"], requirement)
    return list(result.values())


def _condition_status(requirements):
    return (
        "unsupported"
        if any(value["kind"] == "native-query" for value in requirements)
        else "conditional"
        if requirements
        else "unconditional"
    )


def _exclude(contexts, conjunction):
    """Ordered, disjoint cases for NOT(all requirements of one admission)."""
    alternatives, prefix = [], []
    for requirement in conjunction:
        opposite = dict(requirement, expected=not requirement["expected"])
        alternatives.append([*prefix, opposite])
        prefix.append(requirement)
    result = []
    for context in contexts:
        for alternative in alternatives:
            merged = _merge_requirements(context, alternative)
            if merged is not None and merged not in result:
                result.append(merged)
    return result


def _condition(
    objects,
    condition,
    item,
    *,
    machine,
    rule,
    stage,
    native_id,
    source_index,
    preserve=None,
    quality=0,
):
    requirements = []
    for part in re.split(r',(?=(?:[^"]*"[^"]*")*[^"]*$)', condition or ""):
        part = part.strip()
        if not part:
            continue
        args = shlex.split(part)
        negative = args[0].startswith("!")
        command = args[0].lstrip("!")
        known = True
        if command == "ITEM_CONTEXT_TAG":
            verdict = all(
                tag in _tags(objects, item, preserve, quality) for tag in args[2:]
            )
        elif command == "ITEM_ID":
            verdict = _norm(args[2]) == item
        elif command == "ITEM_EDIBILITY":
            verdict = objects[item].get("Edibility", -300) >= float(args[2])
        elif command == "ITEM_QUALITY":
            verdict = quality >= int(args[2]) and (
                len(args) < 4 or quality <= int(args[3])
            )
        else:
            known = False
        if known:
            if verdict == negative:
                return None
            continue
        mail = (
            command == "PLAYER_HAS_MAIL"
            and len(args) == 4
            and args[1] == "Current"
            and args[3] == "Any"
        )
        identity = json.dumps(
            [machine, rule, stage, native_id, part],
            ensure_ascii=False,
            separators=(",", ":"),
        )
        requirements.append(
            dict(
                id=identity,
                machineId=machine,
                ruleId=rule,
                stage=stage,
                query=part,
                expected=True,
                kind="player-mail" if mail else "native-query",
                playerId=args[1] if mail else None,
                mailId=args[2] if mail else None,
                mailState=args[3] if mail else None,
                sourceRef=("machine", source_index),
            )
        )
    return requirements


def _placement(trigger):
    value = trigger.get("Trigger", 1)
    if type(value) is int:
        return bool(value & 1)
    return isinstance(value, str) and "ItemPlacedInMachine" in re.split(
        r"[,|]\s*", value
    )


def _admission(objects, trigger, item, preserve=None, quality=0):
    if not _placement(trigger) or not (
        trigger.get("RequiredItemId") or trigger.get("RequiredTags")
    ):
        return False
    if trigger.get("RequiredItemId") and _norm(trigger["RequiredItemId"]) != item:
        return False
    tags = _tags(objects, item, preserve, quality)
    return all(
        (tag[1:] not in tags if tag.startswith("!") else tag in tags)
        for tag in trigger.get("RequiredTags") or []
    )


def step_options(
    objects, rules, mill_rules, item, price, *, machine_ids, preserve=None, quality=0
):
    """Return conditional ordered candidates and explicit unresolved admission.

    A later rule is only available when every earlier applicable case failed.
    Unsupported guards preserve that ordering but never create numeric facts.
    """
    _quality(quality)
    options, unresolved, machine_contexts = [], {}, {}
    candidates = [
        (index, rule)
        for index, rule in enumerate(rules)
        if _norm(rule["_machine"]) in machine_ids and _norm(rule["_machine"]) != "163"
    ]

    def diagnose(requirements):
        for requirement in requirements:
            if requirement["kind"] != "native-query":
                continue
            identity = json.dumps(
                [requirement["id"], item], ensure_ascii=False, separators=(",", ":")
            )
            unresolved.setdefault(
                identity,
                dict(
                    id=identity,
                    machineId=requirement["machineId"],
                    ruleId=requirement["ruleId"],
                    inputItemId=item,
                    stage=requirement["stage"],
                    query=requirement["query"],
                    reasonId="unsupported-native-condition",
                    sourceRef=requirement["sourceRef"],
                ),
            )

    for index, rule in candidates:
        machine = _norm(rule["_machine"])
        key = (machine, bool(rule.get("_config")))
        contexts = machine_contexts.setdefault(key, [[]])
        if not contexts:
            continue
        trigger_contexts, admissions = [[]], []
        for trigger_index, trigger in enumerate(rule.get("Triggers", [])):
            if not trigger_contexts or not _admission(
                objects, trigger, item, preserve, quality
            ):
                continue
            requirement = _condition(
                objects,
                trigger.get("Condition"),
                item,
                machine=machine,
                rule=rule["Id"],
                stage="trigger",
                native_id=trigger.get("Id", str(trigger_index)),
                source_index=index,
                preserve=preserve,
                quality=quality,
            )
            if requirement is None:
                continue
            for context in trigger_contexts:
                merged = _merge_requirements(context, requirement)
                if merged is not None:
                    admissions.append((merged, trigger))
            trigger_contexts = _exclude(trigger_contexts, requirement)
        accepted = []
        for admission, selected_trigger in admissions:
            output_contexts = [admission]
            for output_index, output in enumerate(rule.get("OutputItem", [])):
                if not output_contexts:
                    break
                # The native random seed workflow belongs to seed acquisition,
                # not this fixed-product sale-route catalogue.
                if (machine, rule["Id"], output.get("OutputMethod")) == (
                    "25",
                    "Default",
                    "StardewValley.Object, Stardew Valley: OutputSeedMaker",
                ):
                    continue
                requirement = _condition(
                    objects,
                    output.get("Condition"),
                    item,
                    machine=machine,
                    rule=rule["Id"],
                    stage="output",
                    native_id=output.get("Id", str(output_index)),
                    source_index=index,
                    preserve=preserve,
                    quality=quality,
                )
                if requirement is None:
                    continue
                custom = output.get("CustomData", {}) or {}
                requirements = [
                    value for name, value in custom.items() if "RequirementTags" in name
                ]
                if any(
                    "quality_" in value or "large_egg" in value
                    for value in requirements
                ):
                    continue
                active = []
                for output_context in output_contexts:
                    merged = _merge_requirements(output_context, requirement)
                    if merged is not None:
                        active.append(merged)
                accepted.extend(active)
                for context in contexts:
                    for branch in active:
                        branch = _merge_requirements(context, branch)
                        if branch is None:
                            continue
                        diagnose(branch)
                        if _condition_status(branch) == "unsupported":
                            continue
                        output_id = _norm(output.get("ItemId", ""))
                        flavor_kind = None
                        if output_id.startswith("FLAVORED_ITEM "):
                            parts = output_id.split()
                            if len(parts) < 3 or parts[2] != "DROP_IN_ID":
                                raise ValueError(
                                    "Unsupported crop flavored source: " + output_id
                                )
                            flavor_kind = parts[1]
                            output_id = flavored_output_id(flavor_kind)
                        if output_id not in objects:
                            raise ValueError(
                                "Missing native crop route output: " + output_id
                            )
                        new_price = (
                            price
                            if output.get("CopyPrice")
                            else objects[output_id]["Price"]
                        )
                        if flavor_kind and not output.get("CopyPrice"):
                            new_price = flavored_base_price(flavor_kind, price)
                        for modifier in output.get("PriceModifiers", []) or []:
                            amount = modifier.get("Amount", 0)
                            method = modifier.get("Modification")
                            if method in ["Multiply", 2]:
                                new_price *= amount
                            elif method in ["Add", 0]:
                                new_price += amount
                        new_price = truncate(new_price)
                        new_quality = (
                            quality
                            if output.get("CopyQuality")
                            else max(0, output.get("Quality") or 0)
                        )
                        count = (
                            max(1, output.get("MinStack", 1))
                            + max(1, output.get("MaxStack", output.get("MinStack", 1)))
                        ) / 2
                        fuels = []
                        for fuel in (
                            rule.get("_machineExtras", {}).get(
                                "AdditionalConsumedItems"
                            )
                            or []
                        ):
                            fuels.append(
                                (_norm(fuel["ItemId"]), fuel.get("RequiredCount", 1))
                            )
                        for value in custom.values():
                            if isinstance(value, str) and value in [
                                "item_egg",
                                "id_o_cornucopia_plainyogurt",
                            ]:
                                fuels.append(
                                    (
                                        "176"
                                        if value == "item_egg"
                                        else "Cornucopia_PlainYogurt",
                                        1,
                                    )
                                )
                        if machine == "Cornucopia_DeluxeSmoker" and not fuels:
                            fuels = [("382", 1)]
                        count_in = max(1, selected_trigger.get("RequiredCount", 1))
                        inherited = custom.get(
                            "selph.ExtraMachineConfig.InheritPreserveId"
                        )
                        new_preserve = (
                            (preserve or item)
                            if inherited
                            else item
                            if flavor_kind or output.get("PreserveId") == "DROP_IN"
                            else None
                        )
                        options.append(
                            dict(
                                machine=machine,
                                output=output_id,
                                flavorKind=flavor_kind,
                                conditionStatus=_condition_status(branch),
                                requirements=branch,
                                price=new_price,
                                count=count,
                                input=count_in,
                                minutes=rule.get("MinutesUntilReady"),
                                days=rule.get("DaysUntilReady"),
                                quality=new_quality,
                                fuels=fuels,
                                sourceRef=("machine", index),
                                rule=rule["Id"],
                                disabled=bool(rule.get("_config")),
                                preserve=new_preserve,
                            )
                        )
                output_contexts = _exclude(output_contexts, requirement)
        for admission in accepted:
            contexts = _exclude(contexts, admission)
        machine_contexts[key] = contexts
    for index, rule in enumerate(mill_rules if "Mill" in machine_ids else ()):
        if all(
            (
                tag[1:] not in _tags(objects, item)
                if tag.startswith("!")
                else tag in _tags(objects, item)
            )
            for tag in rule.get("RequiredTags") or []
        ):
            for output in rule.get("ProducedItems", []):
                output_id = _norm(output["ItemId"])
                if output_id in objects:
                    options.append(
                        dict(
                            machine="Mill",
                            bulk=True,
                            output=output_id,
                            flavorKind=None,
                            conditionStatus="unconditional",
                            requirements=[],
                            price=objects[output_id]["Price"],
                            count=max(1, output.get("MinStack", 1)),
                            input=rule.get("RequiredCount", 1),
                            minutes=None,
                            days=1,
                            quality=0,
                            fuels=[],
                            sourceRef=("mill", index),
                            rule=rule["Id"],
                            disabled=False,
                            preserve=None,
                            coproducts=[
                                (
                                    _norm(other["ItemId"]),
                                    max(1, other.get("MinStack", 1)),
                                )
                                for other in rule["ProducedItems"]
                                if other is not output
                            ],
                        )
                    )
    return dict(options=options, unresolved=list(unresolved.values()))


def routes(objects, rules, mill_rules, item, *, machine_ids):
    """Enumerate ordered crop routes up to four steps without revisiting outputs."""
    if isinstance(machine_ids, (str, bytes)):
        raise TypeError("Crop routes require explicit native machine IDs")
    machine_ids = tuple(machine_ids)
    if any(
        not isinstance(machine, str) or not machine or machine.strip() != machine
        for machine in machine_ids
    ):
        raise TypeError("Crop routes require explicit native machine IDs")
    result, unresolved = [], {}

    def walk(
        current,
        price,
        raw_count,
        output_count,
        fuels,
        steps,
        visited,
        coproduct_sale=0,
        preserve=None,
        quality=0,
        disabled=False,
    ):
        if len(steps) >= 4:
            return
        analysis = step_options(
            objects,
            rules,
            mill_rules,
            current,
            price,
            machine_ids=machine_ids,
            preserve=preserve,
            quality=quality,
        )
        for issue in analysis["unresolved"]:
            unresolved.setdefault(issue["id"], issue)
        for step in analysis["options"]:
            if step["output"] in visited:
                continue
            scale = step["input"] / output_count
            new_raw = raw_count * scale
            new_fuels = [(item_id, count * scale) for item_id, count in fuels] + step[
                "fuels"
            ]
            new_coproduct_sale = coproduct_sale * scale
            for item_id, count in step.get("coproducts", []):
                new_coproduct_sale += (
                    sale_price(objects, item_id, objects[item_id]["Price"]) * count
                )
            new_steps = steps + [step]
            requirements = _merge_requirements(
                *(previous["requirements"] for previous in new_steps)
            )
            if requirements is None:
                continue
            new_price, new_count = step["price"], step["count"]
            output_id, new_quality = step["output"], step["quality"]
            new_disabled = disabled or step["disabled"]
            gross = (
                sale_price(objects, output_id, new_price, quality=new_quality)
                * new_count
                + new_coproduct_sale
            )
            fuel_cost = sum(
                sale_price(objects, item_id, objects[item_id]["Price"]) * count
                for item_id, count in new_fuels
                if item_id in objects
            )
            net = (gross - fuel_cost) / new_raw
            workload, required = 0, new_count
            for previous in reversed(new_steps):
                batches = required / previous["count"]
                workload += batches * (
                    previous["days"]
                    if previous["days"]
                    else (previous["minutes"] or 0) / 1600
                )
                required = batches * previous["input"]
            workload /= new_raw
            bulk = any(previous.get("bulk") for previous in new_steps)
            if bulk:
                workload = 0
            result.append(
                dict(
                    item=item,
                    machines=[previous["machine"] for previous in new_steps],
                    steps=new_steps,
                    rawCount=new_raw,
                    outputCount=new_count,
                    gross=gross,
                    fuelCost=fuel_cost,
                    net=net,
                    workload=workload,
                    bulk=bulk,
                    disabled=new_disabled,
                    conditionStatus=_condition_status(requirements),
                    requirements=requirements,
                    extraCost=new_fuels,
                    final=output_id,
                )
            )
            walk(
                output_id,
                new_price,
                new_raw,
                new_count,
                new_fuels,
                new_steps,
                visited | {output_id},
                new_coproduct_sale,
                step["preserve"],
                new_quality,
                new_disabled,
            )

    walk(item, objects[item]["Price"], 1, 1, [], [], {item})
    return dict(
        routes=result,
        conditionCoverage=dict(
            status="partial" if unresolved else "complete",
            unresolved=list(unresolved.values()),
        ),
    )
