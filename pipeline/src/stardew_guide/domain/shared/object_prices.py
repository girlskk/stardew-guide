"""根据已采集的 Object.getPriceAfterMultipliers 提供纯适用性判定。

输入为游戏原始内部 Name 与数值 Category。
本地化标签、产出来源及物品 ID 用于其他职责。
"""


def rancher_applies(internal_name, category):
    """判断职业 0 是否对该物品应用售价倍率。"""
    name = internal_name.lower() if isinstance(internal_name, str) else ""
    return category in (-5, -6, -18) or any(
        token in name for token in ("mayonnaise", "cheese", "cloth", "wool")
    )
