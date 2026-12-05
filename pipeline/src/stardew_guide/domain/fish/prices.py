"""Pure fish sale matrices from an explicit nonnegative base price in g.

Profession indices are none/fisher/angler and quality indices are
normal/silver/gold/iridium. Smoked matrices first index no artisan/artisan.
The adapter supplies Rivera eligibility; this module does not inspect owners,
items, environments or user preferences. Float32 stages follow game arithmetic.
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
    """Return the 3 profession by 4 quality raw-fish sale prices in g."""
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
    """Return ordinary smoked and explicit Rivera sale matrices in key order.

    Rivera raw prices multiply the untruncated profession amount before converting
    to int. Smoked prices multiply the doubled base before quality truncation, and
    the secret's 1.5 multiplier follows the ordinary float32 profession calculation.
    Non-Rivera values reuse the ordinary matrices within this result; separate calls
    never share mutable containers.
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
