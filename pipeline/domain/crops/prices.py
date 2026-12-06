"""将作物模型中的物品和条件交给公共原生售价规则。"""

from pipeline.domain.shared.object_prices import sale_price, tiller_applies


def sell(data, item, price, mode, quality=0, tiller=True, bear=None):
    """根据明确的现役类别和条件为手册物品计算售价。"""
    obj = data["objects"][item]
    category = obj["category"]
    if not tiller and tiller_applies(category):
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
