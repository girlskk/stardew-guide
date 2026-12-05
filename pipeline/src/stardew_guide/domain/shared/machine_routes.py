"""Finite native machine traversal shared by the actual animal and fish consumers.

Prices are base g/output item. Counts/fuels are item units; route amount, fuels
and work are per initial input item. Step days are device-days/batch (1600 game
minutes/day); calendarDays and minutes keep their distinct source units/nulls.
Source references, translated paths, content ownership and file I/O are adapters.
"""

import math
import re
import shlex
from collections.abc import Mapping, Sequence
from typing import NotRequired, TypedDict

_QUALITIES = (0, 1, 2, 4)
_CATEGORIES = {
    -79: "category_fruits",
    -75: "category_vegetable",
    -80: "category_flowers",
    -81: "category_greens",
    -26: "category_artisan_goods",
    -5: "category_egg",
    -6: "category_milk",
    -18: "category_animal_goods",
    -4: "category_fish",
    -23: "category_fish_shop",
}


class Step(TypedDict):
    machine: str
    input: int
    fuels: list[tuple[str, float]]
    fuelQualities: list[int]
    countMin: NotRequired[float]
    countMax: NotRequired[float]
    rule: str
    preserve: str | None
    output: str
    price: int
    quality: int
    count: float
    minutes: int | None
    calendarDays: int | None
    days: float


class Route(TypedDict):
    output: str
    price: int
    quality: int
    amount: float
    preserve: str | None
    fuelDetails: list[dict]
    fuels: list[list[str | float]]
    work: float
    steps: list[Step]


def _item_id(value):
    return re.sub(r"^\([A-Za-z]+\)", "", str(value))


def _quality(value):
    return 4 if value >= 3 else max(0, int(value))


class _Routes:
    def __init__(self, objects, machines, resolve_flavored=None):
        self.objects = objects
        self.machines = machines
        self.resolve_flavored = resolve_flavored

    def tags(self, state):
        i, price, q, preserve = state
        obj = self.objects[i]
        tags = set(obj.get("ContextTags") or [])
        tags.update(
            [
                _CATEGORIES.get(obj.get("Category"), ""),
                "id_o_" + i.lower(),
                "item_" + re.sub(r"[^a-z0-9]+", "_", obj["Name"].lower()),
                {
                    0: "quality_none",
                    1: "quality_silver",
                    2: "quality_gold",
                    4: "quality_iridium",
                }[q],
            ]
        )
        if preserve:
            tags.add("preserve_sheet_index_" + preserve.lower())
        return {tag.lower() for tag in tags}

    def tag_matches(self, tag, state):
        tag = tag.lower()
        return (
            tag[1:] not in self.tags(state)
            if tag.startswith("!")
            else tag in self.tags(state)
        )

    def chance(self, condition, state):
        if not condition:
            return 1.0
        parts = re.split(r',(?=(?:[^"]*"[^"]*")*[^"]*$)', condition)
        if len(parts) > 1:
            return math.prod(self.chance(part.strip(), state) for part in parts)
        args = shlex.split(condition)
        if not args:
            return 1.0
        key = args[0].lstrip("!")
        negate = args[0].startswith("!")
        if key == "ANY":
            probability = 1 - math.prod(
                1 - self.chance(part, state) for part in args[1:]
            )
        elif key == "ALL":
            probability = math.prod(self.chance(part, state) for part in args[1:])
        elif key == "RANDOM":
            if len(args) != 2:
                raise ValueError(f"Unsupported random condition: {condition}")
            probability = float(args[1])
        elif key == "ITEM_QUALITY":
            probability = (
                int(args[2]) <= state[2] <= (int(args[3]) if len(args) > 3 else 4)
            )
        elif key == "ITEM_ID":
            probability = state[0] == _item_id(args[2])
        elif key == "ITEM_CONTEXT_TAG":
            probability = all(self.tag_matches(tag, state) for tag in args[2:])
        elif key == "ITEM_EDIBILITY":
            probability = self.objects[state[0]].get("Edibility", -300) >= float(
                args[2]
            )
        else:
            raise ValueError(
                f"Unsupported reachable animal machine condition: {condition}"
            )
        return 1 - float(probability) if negate else float(probability)

    def matches(self, trigger, state):
        if not (trigger.get("RequiredItemId") or trigger.get("RequiredTags")):
            return False
        if trigger.get("Trigger", 1) not in (1, "ItemPlacedInMachine"):
            return False
        if (
            trigger.get("RequiredItemId")
            and _item_id(trigger["RequiredItemId"]) != state[0]
        ):
            return False
        if not all(
            self.tag_matches(tag, state) for tag in trigger.get("RequiredTags") or []
        ):
            return False
        chance = self.chance(trigger.get("Condition"), state)
        if chance not in (0, 1):
            raise ValueError(
                f"Random machine admission needs a separate model: {trigger}"
            )
        return bool(chance)

    def modify(self, value, modifiers, state, mode=0):
        if mode not in (0, "Stack", None):
            raise ValueError(f"Unsupported reachable modifier mode: {mode}")
        for modifier in modifiers or []:
            probability = self.chance(modifier.get("Condition"), state)
            amount = modifier.get("Amount", 0)
            if modifier.get("RandomAmount"):
                raise ValueError("RandomAmount requires explicit distribution handling")
            method = modifier.get("Modification")
            if method in (0, "Add"):
                changed = value + amount
            elif method in (2, "Multiply"):
                changed = value * amount
            else:
                raise ValueError(f"Unsupported reachable quantity modifier: {modifier}")
            value = value * (1 - probability) + changed * probability
        return value

    def options(self, state):
        i, price, q, preserve = state
        options = []
        for mid, machine in self.machines.items():
            for rule in machine.get("OutputRules") or []:
                trigger = next(
                    (t for t in rule.get("Triggers") or [] if self.matches(t, state)),
                    None,
                )
                if trigger is None:
                    continue
                variants = []
                for output in rule.get("OutputItem") or []:
                    chance = self.chance(output.get("Condition"), state)
                    if not chance:
                        continue
                    if chance != 1:
                        raise ValueError(
                            f"Random output choice requires explicit handling: {rule['Id']}"
                        )
                    fuels = [
                        (_item_id(x["ItemId"]), x.get("RequiredCount", 1))
                        for x in machine.get("AdditionalConsumedItems") or []
                    ]
                    custom = output.get("CustomData") or {}
                    fuel_variant = False
                    fuel_qualities = [0] * len(fuels)
                    for key, tags in custom.items():
                        if "RequirementTags." in key:
                            tokens = [value.strip() for value in tags.split(",")]
                            fuel = {
                                "item_egg": "176",
                                "item_large_egg": "174",
                                "id_o_cornucopia_plainyogurt": "Cornucopia_PlainYogurt",
                            }.get(tokens[0])
                            quality_tags = {
                                "quality_none": 0,
                                "quality_silver": 1,
                                "quality_gold": 2,
                                "quality_iridium": 4,
                            }
                            if (
                                len(tokens) > 2
                                or len(tokens) == 2
                                and tokens[1] not in quality_tags
                            ):
                                raise ValueError(
                                    f"Unmodelled reachable fuel tags: {tags}"
                                )
                            if fuel is None:
                                raise ValueError(
                                    f"Unmodelled machine-route fuel tags: {tags}"
                                )
                            fuels.append((fuel, int(key.rsplit(".", 1)[1])))
                            fuel_qualities.append(
                                quality_tags[tokens[1]] if len(tokens) == 2 else 0
                            )
                            fuel_variant = True
                    common = dict(
                        machine=mid,
                        input=max(1, trigger.get("RequiredCount", 1)),
                        fuels=fuels,
                        fuelQualities=fuel_qualities,
                        rule=rule["Id"],
                        preserve=preserve,
                    )
                    method = output.get("OutputMethod")
                    if method:
                        if not method.endswith(": OutputCask"):
                            raise ValueError(
                                f"Unsupported reachable machine output method: {method}"
                            )
                        if q >= 4:
                            continue
                        rate = float(custom.get("AgingMultiplier", 1))
                        if rate <= 0:
                            raise ValueError(f"Invalid cask aging rate: {rate}")
                        # OutputCask copies its input; ApplyItemFields doesn't use ItemId.
                        remaining = {0: 56, 1: 42, 2: 28, 4: 0}
                        for target in _QUALITIES:
                            if target > q:
                                days = math.ceil(
                                    (remaining[q] - remaining[target]) / rate
                                )
                                variants.append(
                                    dict(
                                        common,
                                        output=i,
                                        price=price,
                                        quality=target,
                                        count=1,
                                        minutes=None,
                                        calendarDays=days,
                                        days=days,
                                    )
                                )
                        continue
                    flavored = None
                    target = _item_id(output.get("ItemId", ""))
                    if target.startswith("FLAVORED_ITEM "):
                        if self.resolve_flavored is None:
                            raise ValueError(
                                f"Unsupported reachable flavored output: {target}"
                            )
                        flavored = self.resolve_flavored(output, state)
                        target = flavored["output"]
                    if target not in self.objects:
                        raise ValueError(
                            f"Unsupported machine output item: {target} ({rule['Id']})"
                        )
                    count_min = max(1, output.get("MinStack", 1))
                    count_max = max(count_min, output.get("MaxStack", -1))
                    count = self.modify(
                        (count_min + count_max) / 2,
                        output.get("StackModifiers"),
                        state,
                        output.get("StackModifierMode"),
                    )
                    newprice = (
                        price
                        if output.get("CopyPrice")
                        else flavored["price"]
                        if flavored is not None
                        else self.objects[target]["Price"]
                    )
                    newprice = math.floor(
                        self.modify(
                            newprice,
                            output.get("PriceModifiers"),
                            state,
                            output.get("PriceModifierMode"),
                        )
                    )
                    newq = (
                        q
                        if output.get("CopyQuality")
                        else flavored["quality"]
                        if flavored is not None
                        else max(0, output.get("Quality", 0))
                    )
                    newq = _quality(
                        self.modify(
                            newq,
                            output.get("QualityModifiers"),
                            state,
                            output.get("QualityModifierMode"),
                        )
                    )
                    newpreserve = (
                        flavored.get("preserve") if flavored is not None else preserve
                    )
                    if custom.get("selph.ExtraMachineConfig.InheritPreserveId"):
                        newpreserve = preserve or i
                    elif output.get("PreserveId") == "DROP_IN":
                        newpreserve = i
                    elif (
                        output.get("PreserveId")
                        and output["PreserveId"] != "DROP_IN_PRESERVE"
                    ):
                        newpreserve = output["PreserveId"]
                    minutes = rule.get("MinutesUntilReady", -1)
                    calendar_days = rule.get("DaysUntilReady", -1)
                    if minutes < 0 and calendar_days < 0:
                        raise ValueError(
                            f"No verified processing time for {rule['Id']}"
                        )
                    variants.append(
                        dict(
                            common,
                            output=target,
                            price=newprice,
                            quality=newq,
                            count=count,
                            countMin=self.modify(
                                count_min,
                                output.get("StackModifiers"),
                                state,
                                output.get("StackModifierMode"),
                            ),
                            countMax=self.modify(
                                count_max,
                                output.get("StackModifiers"),
                                state,
                                output.get("StackModifierMode"),
                            ),
                            preserve=newpreserve,
                            minutes=minutes if minutes >= 0 else None,
                            calendarDays=calendar_days if calendar_days >= 0 else None,
                            days=calendar_days
                            if calendar_days >= 0
                            else minutes / 1600,
                        )
                    )
                    if not fuel_variant:
                        break
                options.extend(variants)
                break  # First matching rule per machine, as in the game.
        return options


def evaluate_inputs(objects, machines, inputs, *, resolve_flavored=None):
    """Explicit input states -> ordered finite routes, at most four steps.

    Each input has id/item/price/quality/preserve. Input IDs are consumer-owned
    stable identities. This function knows no profession, domain or source I/O.
    """
    if not isinstance(objects, Mapping) or not isinstance(machines, Mapping):
        raise TypeError("Machine routes require explicit object and machine mappings")
    if not isinstance(inputs, Sequence) or isinstance(inputs, (str, bytes)):
        raise TypeError("Machine routes require an explicit input sequence")
    if len({row["id"] for row in inputs}) != len(inputs):
        raise ValueError("Machine routes require unique input IDs")
    if any(not isinstance(i, str) or not i or i != _item_id(i) for i in machines):
        raise ValueError("Machine routes require normalized native machine IDs")
    engine = _Routes(objects, machines, resolve_flavored)
    routes = {}
    for row in inputs:
        raw, quality = row["item"], row["quality"]
        if (
            raw not in objects
            or quality not in _QUALITIES
            or not isinstance(row["id"], str)
            or not row["id"]
        ):
            raise ValueError("Machine routes require valid current input states")
        results = []

        def walk(state, amount, fuels, fuel_details, steps, seen, workload):
            if len(steps) >= 4:
                return
            for step in engine.options(state):
                nextstate = (
                    step["output"],
                    step["price"],
                    step["quality"],
                    step["preserve"],
                )
                if nextstate in seen:
                    continue
                if steps and steps[-1]["machine"] == step["machine"] == "163":
                    continue
                batches = amount / step["input"]
                count = batches * step["count"]
                consumed = fuels + [[i, n * batches] for i, n in step["fuels"]]
                consumed_details = fuel_details + [
                    dict(
                        item=i,
                        quantity=n * batches,
                        quality=step["fuelQualities"][index],
                    )
                    for index, (i, n) in enumerate(step["fuels"])
                ]
                pathsteps = steps + [step]
                work = workload + batches * step["days"]
                results.append(
                    dict(
                        output=step["output"],
                        price=step["price"],
                        quality=step["quality"],
                        preserve=step["preserve"],
                        amount=count,
                        fuels=consumed,
                        fuelDetails=consumed_details,
                        work=work,
                        steps=pathsteps,
                    )
                )
                walk(
                    nextstate,
                    count,
                    consumed,
                    consumed_details,
                    pathsteps,
                    seen | {nextstate},
                    work,
                )

        state = (raw, row["price"], quality, row.get("preserve"))
        walk(state, 1, [], [], [], {state}, 0)
        routes[row["id"]] = results
    return routes
