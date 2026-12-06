"""将双端资料与 PC 报告中的数值格式化为显示文本。"""

import math
from decimal import ROUND_HALF_UP, Decimal


def format_number(value, unit=None):
    """金额以整数金币呈现，其余数量保留一位小数。"""
    if value is None:
        return "—"
    if type(value) not in (int, float) or not math.isfinite(value):
        raise ValueError("Expected a finite presentation number")
    money = isinstance(unit, str) and (unit == "g" or unit.startswith("g/"))
    rounded = Decimal(str(value)).quantize(
        Decimal("1") if money else Decimal("0.1"), rounding=ROUND_HALF_UP
    )
    if rounded == 0:
        rounded = abs(rounded)
    return f"{rounded:,.0f}" if money else f"{rounded:,.1f}".rstrip("0").rstrip(".")


def format_device_days(days):
    if days is None:
        return "—"
    return ("<0.1" if 0 < days < 0.1 else format_number(days)) + " 天"
