"""根据游戏 1.6.15.24356 语义计算未修改的装备原始值。

公开 equipment.native 证据声明了范围明确的方法。价格为原生商店金币售价。
等级计算依赖原生 float32 存储时，原始概率与倍率采用相同精度。
此纯模块无需读写外部资源，玩家战斗伤害由独立模型计算。
"""

from __future__ import annotations

import json
import math
import struct

SOURCE = "evidence:equipment.native"
SCYTHES = {"(W)47", "(W)53", "(W)66"}


def parrot_levels(*, coin_value_gold=None):
    """原生金币抽取次数无上限，期望值由几何级数计算。

    TrinketEffect.OnDamageMonster 重复判定 NextDouble <= level*0.1，
    到首次失败时停止。等级生成概率由独立规则计算。
    可为 null 的明确金币值将拾取转换与抽取次数分开。
    """
    if coin_value_gold is not None and (
        type(coin_value_gold) not in (int, float)
        or not math.isfinite(coin_value_gold)
        or coin_value_gold < 0
    ):
        raise ValueError("Explicit nonnegative gold per coin or null required")
    rows = []
    for level in range(1, 5):
        probability = level * 0.1
        expected = probability / (1 - probability)
        rows.append(
            dict(
                id=json.dumps(
                    [
                        "trinket-level-effect",
                        "(TR)ParrotEgg",
                        "TrinketEffect.OnDamageMonster",
                        level,
                    ],
                    separators=(",", ":"),
                ),
                level=level,
                coinContinuationProbability=probability,
                expectedCoins=expected,
                expectedGold=expected * coin_value_gold
                if coin_value_gold is not None
                else None,
            )
        )
    return dict(
        kind="parrot",
        rows=rows,
        coinValueGold=coin_value_gold,
        sourceRefs=[
            "combat.equipment.game:StardewValley.Objects.Trinkets.TrinketEffect#OnDamageMonster"
        ],
    )


def f32(value):
    return struct.unpack("<f", struct.pack("<f", value))[0]


def weapon_level(qid, stats, *, precision, weapon_type):
    """实现 MeleeWeapon.getItemLevel，包括整数除法和浮点存储。"""
    average = int((stats["minDamage"] + stats["maxDamage"]) / 2)
    score = f32(
        int(
            average
            * (1 + 0.03 * (max(0, stats["speed"]) + (15 if weapon_type == 1 else 0)))
        )
    )
    critical = (f32(stats["critChance"]) - 0.02) * 200
    power = f32(f32(f32(stats["critMultiplier"]) - 3) * 6)
    score = f32(score + int(int(precision / 2) + stats["defense"] + critical + power))
    if qid in {"(W)2", "(W)3"}:
        score = f32(score + (20 if qid == "(W)2" else 15))
    score = f32(score + f32(stats["defense"] * 2))
    return int(f32(f32(score / 7) + 1))


def weapon_display(stats, weapon_type):
    baseline_speed = -8 if weapon_type == 2 else 0
    baseline_weight = {0: 1, 3: 1, 1: 0.5, 2: 1.5}[weapon_type]
    weight = f32(stats["knockback"])
    chance = f32(stats["critChance"])
    if weapon_type == 1:
        chance = f32(f32(chance + f32(0.005)) * f32(1.12))
    power = f32(f32(stats["critMultiplier"]) - f32(3)) / 0.02
    return dict(
        speed=(
            int((stats["speed"] - baseline_speed) / 2)
            if stats["speed"] != baseline_speed
            else None
        ),
        weight=(
            math.ceil(f32(abs(f32(weight - baseline_weight)) * 10))
            if weight != baseline_weight
            else None
        ),
        critChanceBonus=(
            round(f32(chance - f32(0.001)) / 0.02)
            if chance / 0.02 >= 1.100000023841858
            else None
        ),
        critPowerBonus=(int(power) if power >= 1 else None),
    )


def values(row, native):
    """仅计算有证据的基础类型值，未知类型语义保留为 null。"""
    level = None
    sale = dict(status="unknown", price=None)
    display = dict.fromkeys(("speed", "weight", "critChanceBonus", "critPowerBonus"))
    refs = []
    if row["categoryId"] == "melee":
        level = weapon_level(
            row["id"],
            row["stats"],
            precision=row["nativeFields"]["Precision"],
            weapon_type=row["weaponType"],
        )
        price = 0 if row["id"] in SCYTHES else level * 50
        sale = dict(status="known", price=price)
        display = weapon_display(row["stats"], row["weaponType"])
        refs = [
            SOURCE + "#MeleeWeapon.getItemLevel",
            SOURCE + "#MeleeWeapon.salePrice",
            SOURCE + "#Item.sellToStorePrice",
            SOURCE + "#MeleeWeapon.drawTooltip",
        ]
    elif row["nativeType"] == "B":
        sale = dict(
            status="known",
            price=int((row["stats"]["defense"] + row["stats"]["immunity"]) * 50),
        )
        refs = [SOURCE + "#Boots.salePrice", SOURCE + "#Item.sellToStorePrice"]
    elif row["categoryId"] == "rings":
        sale = dict(status="known", price=int(native["Price"] / 2))
        refs = [
            SOURCE + "#Ring.ctor",
            SOURCE + "#Ring.salePrice",
            SOURCE + "#Item.sellToStorePrice",
        ]
    elif row["nativeType"] in {"S", "P"}:
        sale = dict(status="known", price=int(native["Price"] / 2))
        refs = [
            SOURCE + "#Clothing.LoadData",
            SOURCE + "#Clothing.salePrice",
            SOURCE + "#Item.sellToStorePrice",
        ]
    elif row["nativeType"] == "TR":
        sale = dict(status="known", price=1000)
        refs = [SOURCE + "#Trinket.sellToStorePrice"]
    elif row["nativeType"] == "O":
        sale = dict(status="known", price=native["Price"])
        refs = [SOURCE + "#Object.sellToStorePrice"]
    return dict(level=level, sale=sale, displayStats=display, sourceRefs=refs)
