"""从明确的非负金币基础价计算纯鱼类销售矩阵。

职业索引依次为无钓鱼职业、渔夫和垂钓者，品质索引依次为普通、银星、金星和铱星。
熏鱼矩阵的第一级索引区分无工匠和有工匠。
Rivera 适用性由适配器提供，计算无需读取归属、物品、环境或用户偏好。
float32 各阶段遵循原生游戏运算。
"""

import math
import struct
from typing import TypedDict

_QUALITIES = (1, 1.25, 1.5, 2)
_PROFESSIONS = (1, 1.25, 1.5)


class ProcessingPrices(TypedDict):
    smoked: list[list[list[int]]]
    riveraPrices: list[list[int]]
    riveraSmoked: list[list[list[int]]]


def _validate_base(base: int) -> None:
    if type(base) is not int:
        raise TypeError("Fish base price must be an integer in g")
    if base < 0:
        raise ValueError("Fish base price must be nonnegative")


def _f32(value):
    return struct.unpack("f", struct.pack("f", value))[0]


def raw_prices(base: int) -> list[list[int]]:
    """返回鲜鱼的 3 档职业 × 4 档品质售价，单位为金币。"""
    _validate_base(base)
    return [
        [math.floor(math.floor(base * quality) * profession) for quality in _QUALITIES]
        for profession in _PROFESSIONS
    ]


def _smoked_price(base, quality, profession, artisan, secret):
    start = math.floor(_f32((2 * base) * quality))
    multiplier = _f32(_f32(1.4 if artisan else 1) * profession)
    return int(_f32(_f32(start * multiplier) * (1.5 if secret else 1)))


def _smoked_prices(base: int, *, secret: bool) -> list[list[list[int]]]:
    return [
        [
            [
                _smoked_price(base, quality, profession, artisan, secret)
                for quality in _QUALITIES
            ]
            for profession in _PROFESSIONS
        ]
        for artisan in (False, True)
    ]


def processing_prices(base: int, *, rivera: bool) -> ProcessingPrices:
    """按键顺序返回普通熏鱼和明确的 Rivera 售价矩阵。

    Rivera 鲜鱼售价在强制转换为 int 前，先对未截断的职业售价应用倍数。
    熏鱼售价在按品质截断前先对已翻倍的基础售价乘倍率，
    秘密效果的 1.5 倍在普通 float32 职业计算之后应用。
    不适用 Rivera 的值在本次结果内复用普通矩阵。不同调用各自使用独立的可变容器。
    """
    _validate_base(base)
    if type(rivera) is not bool:
        raise TypeError("Rivera eligibility must be bool")
    smoked = _smoked_prices(base, secret=False)
    rivera_prices = (
        [
            [
                int(_f32(_f32(math.floor(base * quality) * profession) * 2))
                for quality in _QUALITIES
            ]
            for profession in _PROFESSIONS
        ]
        if rivera
        else raw_prices(base)
    )
    rivera_smoked = _smoked_prices(base, secret=True) if rivera else smoked
    return {
        "smoked": smoked,
        "riveraPrices": rivera_prices,
        "riveraSmoked": rivera_smoked,
    }
