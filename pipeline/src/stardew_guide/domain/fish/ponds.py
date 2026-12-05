"""执行现役 FishPond 的纯规则选择和产量计算。

输入为单条鱼的 id 和 base、同场景的完整物品表及有序的 FishPondData 采集规则。
内存合同 1 返回原始规则值。名称、内容归属、来源、说明和序列化由阶段适配器负责。
售价以金币计，数量以件计，时长以游戏天或分钟计。
"""

import json
import re
import struct
from collections.abc import Mapping, Sequence
from typing import Any, NotRequired, TypedDict

from stardew_guide.domain.shared import object_prices


class Reward(TypedDict):
    id: str
    rewardRuleId: str
    roe: bool
    extraRoe: bool
    population: int
    chance: float
    precedence: int
    min: int
    max: int
    reachable: bool
    salePrice: int
    category: int | None
    type: str | None
    isBar: bool
    rancherEligible: bool


class Population(TypedDict):
    probabilities: list[float]
    anyChance: float
    roeMean: float


class Expansion(TypedDict):
    population: int
    fromPopulation: int
    toPopulation: int
    choices: list[str]


class PondResult(TypedDict):
    selectedRuleIndex: int | None
    canPond: bool
    tags: list[str]
    maxPopulation: NotRequired[int]
    spawnDays: NotRequired[int]
    breeds: NotRequired[bool]
    minChance: NotRequired[float]
    maxChance: NotRequired[float]
    rewards: NotRequired[list[Reward]]
    byPopulation: NotRequired[dict[str, Population]]
    roePrice: NotRequired[int]
    agedPrice: NotRequired[int]
    artisanAgedPrice: NotRequired[int]
    agedMinutes: NotRequired[int]
    initialPopulation: NotRequired[int]
    expansion: NotRequired[list[Expansion]]


def _norm(value):
    return {key.lower(): item for key, item in value.items()}


def _oid(item):
    return re.sub(r"^\(O\)", "", str(item))


def _f32(value):
    return struct.unpack("f", struct.pack("f", value))[0]


def _quantity(product):
    # 这些数量字段来自采集到的游戏物品查询。
    lower = product.get("minquantity", product.get("minstack", -1))
    upper = product.get("maxquantity", product.get("maxstack", -1))
    if lower is None:
        lower = product.get("minstack", -1)
    if upper is None:
        upper = product.get("maxstack", -1)
    if upper > 1:
        return max(1, lower), max(upper, max(1, lower))
    if lower > 1:
        return lower, lower
    return 1, 1


def _population_expansion(rule):
    """返回 UpdateMaximumOccupancy 和 ResolveNeeds 可达到的容量。"""
    fixed = rule.get("MaxPopulation", -1)
    if fixed > 0:
        # 对固定容量的鱼塘，游戏直接返回容量并跳过扩容限制。
        return fixed, []
    gates = {
        int(pop): choices
        for pop, choices in (rule.get("PopulationGates") or {}).items()
        if 1 <= int(pop) <= 10
    }
    thresholds = sorted(gates)
    initial = thresholds[0] - 1 if thresholds else 10
    # 每道扩容限制会阻止鱼塘达到相应数量，直至满足请求。
    steps = [
        dict(
            population=pop,
            fromPopulation=pop - 1,
            toPopulation=thresholds[index + 1] - 1
            if index + 1 < len(thresholds)
            else 10,
            choices=list(gates[pop]),
        )
        for index, pop in enumerate(thresholds)
    ]
    return initial, steps


def evaluate(
    fish: Mapping[str, Any],
    objects: Mapping[str, Mapping[str, Any]],
    rules: Sequence[Mapping[str, Any]],
) -> PondResult:
    """求值现役明确证据，无需读写外部资源，输入保留原值。"""
    item = objects[fish["id"]]
    assert item["Price"] == fish["base"], ("Fish prices need refreshing", fish["id"])
    tags = {tag.lower() for tag in (item.get("ContextTags") or [])}
    tags |= {
        "category_fish",
        "item_" + item["Name"].strip().lower().replace(" ", "_").replace("'", ""),
    }
    matches = [
        index
        for index, rule in enumerate(rules)
        if all(
            (tag[1:].lower() not in tags)
            if tag.startswith("!")
            else tag.lower() in tags
            for tag in rule["RequiredTags"]
        )
    ]
    selected = (
        min(matches, key=lambda index: rules[index].get("Precedence", 0))
        if matches and "fish_pond_ignore" not in tags
        else None
    )
    out: PondResult = dict(
        selectedRuleIndex=selected,
        canPond=selected is not None,
        tags=sorted(tags),
    )
    if selected is None:
        return out
    rule = rules[selected]
    out["maxPopulation"] = (
        rule.get("MaxPopulation", -1) if rule.get("MaxPopulation", -1) > 0 else 10
    )
    out["spawnDays"] = rule.get("SpawnTime", -1)
    if out["spawnDays"] == -1:
        out["spawnDays"] = next(
            days
            for price, days in [(30, 1), (80, 2), (120, 3), (250, 4), (float("inf"), 5)]
            if fish["base"] <= price
        )
    out["breeds"] = out["spawnDays"] < 999999 and out["maxPopulation"] > 1
    out["minChance"] = rule.get("BaseMinProduceChance", 0.15)
    out["maxChance"] = rule.get("BaseMaxProduceChance", 0.95)
    rewards = []
    signatures = {}
    for product in rule["ProducedItems"]:
        product = _norm(product)
        signature = json.dumps(
            product, ensure_ascii=False, sort_keys=True, separators=(",", ":")
        )
        occurrence = signatures.get(signature, 0)
        signatures[signature] = occurrence + 1
        condition = product.get("condition")
        if condition:
            assert condition.startswith("ITEM_ID Input "), condition
            if "(O)" + fish["id"] not in condition.split()[2:]:
                continue
        assert not any(
            product.get(key)
            for key in [
                "randomitemid",
                "stackmodifiers",
                "qualitymodifiers",
                "peritemcondition",
            ]
        ), product
        reward_id = _oid(product["itemid"])
        lower, upper = _quantity(product)
        roe = reward_id == "812"
        extra = roe or "Roe" in objects.get(reward_id, {}).get("Name", "")
        assert reward_id in objects and "Price" in objects[reward_id], (
            "Missing pond product price",
            reward_id,
        )
        assert product.get("quality", -1) in [-1, 0, None], (
            "Nonstandard pond product quality",
            reward_id,
        )
        sale_price = max(0, objects[reward_id]["Price"])
        rewards.append(
            dict(
                id=reward_id,
                rewardRuleId=json.dumps(
                    ["pond-produced-item", rule["Id"], product, occurrence],
                    ensure_ascii=False,
                    sort_keys=True,
                    separators=(",", ":"),
                ),
                roe=roe,
                extraRoe=extra,
                population=max(1, product.get("requiredpopulation", 0)),
                chance=product.get("chance", 1),
                precedence=product.get("precedence", 0),
                min=lower,
                max=upper,
                reachable=product.get("requiredpopulation", 0) <= out["maxPopulation"],
                salePrice=sale_price,
                category=objects[reward_id].get("Category"),
                type=objects[reward_id].get("Type"),
                isBar=reward_id in {"334", "335", "336", "337", "910"},
                rancherEligible=object_prices.rancher_applies(
                    objects[reward_id]["Name"], objects[reward_id].get("Category")
                ),
            )
        )
    # 数字优先级最低的获胜。同级条目按顺序采用首个成功项。
    rewards = sorted(rewards, key=lambda reward: reward["precedence"])
    out["rewards"] = rewards
    out["byPopulation"] = {}
    for population in range(1, out["maxPopulation"] + 1):
        gate = (
            out["minChance"]
            if out["minChance"] >= out["maxChance"]
            else out["minChance"]
            + (out["maxChance"] - out["minChance"]) * population / 10
        )
        remain = 1
        probabilities = []
        roe_mean = 0
        for reward in rewards:
            probability = (
                remain * reward["chance"] * gate
                if population >= reward["population"]
                else 0
            )
            if population >= reward["population"]:
                remain *= 1 - reward["chance"]
            probabilities.append(probability)
            if reward["roe"]:
                roe_mean += probability * ((reward["min"] + reward["max"]) / 2 + 0.25)
        out["byPopulation"][str(population)] = dict(
            probabilities=probabilities, anyChance=sum(probabilities), roeMean=roe_mean
        )
    out["roePrice"] = int(objects["812"]["Price"]) + fish["base"] // 2
    out["agedPrice"] = 500 if fish["id"] == "698" else out["roePrice"] * 2
    out["artisanAgedPrice"] = int(_f32(out["agedPrice"] * _f32(1.4)))
    out["agedMinutes"] = 6000 if fish["id"] == "698" else 4000
    out["initialPopulation"], out["expansion"] = _population_expansion(rule)
    return out
