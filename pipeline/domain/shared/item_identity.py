"""原生物品限定符及普通物品身份转换。"""

import re


def unqualified_item_id(value):
    """移除原生类型限定符，保留记录的其余身份字符。"""
    return re.sub(r"^\([A-Za-z]+\)", "", str(value))


def qualified_object_id(value):
    """为已确认属于普通物品的 ID 加上原生限定符。"""
    return value if value.startswith("(O)") else "(O)" + value
