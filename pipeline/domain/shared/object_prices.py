"""根据已采集的 Object.getPriceAfterMultipliers 提供纯售价计算和适用性判定。

输入为游戏原始内部 Name 与数值 Category。
本地化标签、产出来源及物品 ID 用于其他职责。
"""

import math

from .game_numbers import f32

MODES = ("none", "nonartisan", "artisan", "rancher")
BEAR_BERRIES = {"296", "410"}


def tiller_applies(category):
    return category in (-75, -79, -80)


def sale_price(
    item,
    category,
    price,
    mode,
    quality=0,
    bear=False,
    *,
    rancher_eligible=None,
    artifact_eligible=False,
    artifact_book=False,
):
    """先计算品质，再应用一次合并的职业与事件倍率。

    带 bear 前缀的模式表示小熊知识生效。输入价仍取原始物品记录。
    """
    if mode.startswith("bear:"):
        mode, bear = mode[5:], True
    if mode not in MODES:
        raise ValueError("Unknown farming profession: " + mode)

    value = math.floor(price * {0: 1, 1: 1.25, 2: 1.5, 4: 2}[quality] + 1e-8)
    multiplier = 1.0
    if mode in ("nonartisan", "artisan") and tiller_applies(category):
        multiplier = f32(multiplier * f32(1.1))
    rancher = (
        category in (-5, -6, -18)
        if rancher_eligible is None
        else rancher_eligible is True
    )
    if mode == "rancher" and rancher:
        multiplier = f32(multiplier * f32(1.2))
    if mode == "artisan" and category == -26 and item != "247":
        multiplier = f32(multiplier * f32(1.4))
    if bear and item in BEAR_BERRIES:
        multiplier = f32(multiplier * 3)
    if artifact_book and artifact_eligible:
        multiplier = f32(multiplier * 3)
    return math.floor(f32(value * multiplier))


def rancher_applies(internal_name, category):
    """判断职业 0 是否对该物品应用售价倍率。"""
    name = internal_name.lower() if isinstance(internal_name, str) else ""
    return category in (-5, -6, -18) or any(
        token in name for token in ("mayonnaise", "cheese", "cloth", "wool")
    )
