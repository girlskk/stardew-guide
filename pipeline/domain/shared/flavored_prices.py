"""提供应用销售职业和品质前的原生带口味物品基础生成价格。

当前由作物产出与鱼类路线准备流程共用。
所需数据均为显式输入，独立于证据读写、归属和名称推断、用户条件或补丁解释。
"""

import math
import struct

NATIVE_OUTPUT_IDS = {
    "Wine": "348",
    "Juice": "350",
    "Jelly": "344",
    "Pickle": "342",
    "DriedFruit": "DriedFruit",
    "DriedMushroom": "DriedMushrooms",
    "SmokedFish": "SmokedFish",
    "Bait": "SpecificBait",
    "AgedRoe": "447",
}


def output_id(kind):
    """生成路线事实前解析一次原生 FLAVORED_ITEM 类型。"""
    if kind not in NATIVE_OUTPUT_IDS:
        raise ValueError("Unsupported native flavored output kind: " + str(kind))
    return NATIVE_OUTPUT_IDS[kind]


def base_price(kind, ingredient_price):
    if not isinstance(ingredient_price, (int, float)) or ingredient_price < 0:
        raise ValueError("Flavored price needs a nonnegative native base")
    if kind == "Bait":
        value = struct.unpack("f", struct.pack("f", ingredient_price * 0.1))[0]
        return max(1, int(value))
    multipliers = {
        "Wine": (3, 0),
        "Juice": (2.25, 0),
        "Jelly": (2, 50),
        "Pickle": (2, 50),
        "Pickles": (2, 50),
        "DriedFruit": (7.5, 25),
        "DriedMushroom": (7.5, 25),
        "SmokedFish": (2, 0),
        "AgedRoe": (2, 0),
    }
    if kind not in multipliers:
        raise ValueError("Unsupported current flavored price kind: " + str(kind))
    multiplier, addition = multipliers[kind]
    return math.floor(ingredient_price * multiplier + addition + 1e-8)
