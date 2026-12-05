"""Pure public purchase classification from explicit acquisition evidence.

The required boolean is the current plant.seedPurchaseAvailable value, produced
from verified gold shop routes for crops, fruit trees and bushes alike. It does
not describe a reader's progress, a quoted cost or planting-location policy.
"""


def classify(seed_purchase_available):
    if type(seed_purchase_available) is not bool:
        raise ValueError(
            "Crop availability requires explicit seedPurchaseAvailable boolean"
        )
    if seed_purchase_available:
        return "unlocked", "可直接购买"
    return "unknown", "不可直接购买"
