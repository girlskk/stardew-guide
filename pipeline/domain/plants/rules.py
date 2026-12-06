"""提供原生 Tree.dayUpdate 各阶段概率，独立于文件和界面。"""

import math


def stage_probabilities(normal, fertilizer_retry):
    """施肥的树木仅在常规随机判定失败后才会再次尝试。

    输入与结果均为零至一的概率。
    此条件概率只描述生长判定，不保证某天成熟，也不跳过生长条件。
    """
    for value in (normal, fertilizer_retry):
        if (
            type(value) not in (float, int)
            or not math.isfinite(value)
            or not 0 <= value <= 1
        ):
            raise ValueError("Explicit native stage probabilities required")
    return float(normal), normal + (1 - normal) * fertilizer_retry
