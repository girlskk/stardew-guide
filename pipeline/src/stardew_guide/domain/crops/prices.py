"""Crop sale rules from Object.getPriceAfterMultipliers, independent of save data."""

import math
import struct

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
    """Apply quality, then the combined profession/event multiplier once.

    A bear-prefixed mode is convenient for sparse HTML value bindings. This
    function changes sale value only, never a raw object's machine input price.
    """
    if mode.startswith("bear:"):
        mode, bear = mode[5:], True
    if mode not in MODES:
        raise ValueError("Unknown farming profession: " + mode)

    def f32(value):
        return struct.unpack("f", struct.pack("f", value))[0]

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


def sell(data, item, price, mode, quality=0, tiller=True, bear=None):
    """Price a handbook object from its explicit current category and conditions."""
    obj = data["objects"][item]
    category = obj["category"]
    if not tiller and category in (-75, -79, -80):
        category = 0
    return sale_price(
        item,
        category,
        price,
        mode,
        quality,
        bear=data.get("bearKnowledge", False) if bear is None else bear,
        rancher_eligible=obj.get("rancherEligible"),
    )
