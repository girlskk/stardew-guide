"""根据明确的获取证据执行纯公开购买分类。

必填布尔值来自现役 plant.seedPurchaseAvailable。
作物、果树与灌木均根据经核实的金币购买渠道生成此值。
该事实独立于读者进度、参考报价及种植地点规则。
"""


def classify(seed_purchase_available):
    if type(seed_purchase_available) is not bool:
        raise ValueError(
            "Crop availability requires explicit seedPurchaseAvailable boolean"
        )
    if seed_purchase_available:
        return "unlocked", "可直接购买"
    return "unknown", "不可直接购买"
