"""计算当前库存的种植支出，与获取参考估值分开。

输入为原生种植身份、明确的金币购买资格及已验证的每颗种子参考金币价值。
此处不读获取方式资产。
"""

import math


def effective_seed_cost(reference_cost, *, planting_id, gold_purchase_available):
    """计算已有种子和常规购买种子的实际金币支出。

    参考报价未知的购买渠道保留未知。缺失值和材料估值都无法证明免费补种。
    原生种子 499 使用已有上古水果经种子生产器取得。
    即使商店有有限库存，采用该路线的种植金币支出仍为零。
    """
    if not isinstance(planting_id, str) or not planting_id.strip():
        raise ValueError("Planting identity must be an explicit nonempty string")
    if type(gold_purchase_available) is not bool:
        raise TypeError("Gold-purchase eligibility must be an explicit boolean")
    if reference_cost is not None and (
        isinstance(reference_cost, bool)
        or not isinstance(reference_cost, (int, float))
        or not math.isfinite(reference_cost)
        or reference_cost < 0
    ):
        raise ValueError("Reference seed cost must be nonnegative finite gold or None")
    return reference_cost if gold_purchase_available and planting_id != "499" else 0
