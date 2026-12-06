"""游戏数值规则共用的单精度转换。"""

import struct


def f32(value):
    """在指定的运算步骤应用游戏的 Single 精度。"""
    return struct.unpack("f", struct.pack("f", value))[0]
