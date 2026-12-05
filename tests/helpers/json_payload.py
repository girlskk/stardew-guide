"""唯一显式 gzip JSON 传输格式的独立验收读取器。

仅使用 Python 标准库。传输标识由调用方给出，读取器独立于生产编码器和模型。
"""

import base64
import binascii
import gzip
import json
import math
import re
import zlib

FIELDS = {"format", "bytes", "data"}


def strict_json(text):
    """解析完整 JSON，拒绝重复键和非有限数值。"""

    def pairs(entries):
        result = {}
        for key, value in entries:
            if key in result:
                raise ValueError("Duplicate JSON object key: " + key)
            result[key] = value
        return result

    def constant(value):
        raise ValueError("Non-finite JSON number: " + value)

    def decimal(value):
        number = float(value)
        if not math.isfinite(number):
            raise ValueError("Non-finite JSON number: " + value)
        return number

    return json.loads(
        text, object_pairs_hook=pairs, parse_constant=constant, parse_float=decimal
    )


def decode_json_payload(body, *, expected_format):
    """严格检查载荷外层、字节数和 UTF-8 编码后返回对象。"""
    if (
        type(expected_format) is not str
        or not expected_format
        or expected_format != expected_format.strip()
    ):
        raise ValueError("Explicit JSON payload format required")
    if not isinstance(body, str):
        raise ValueError("JSON payload wrapper must be JSON text")
    wrapper = strict_json(body)
    if (
        type(wrapper) is not dict
        or set(wrapper) != FIELDS
        or wrapper["format"] != expected_format
    ):
        raise ValueError("Invalid current JSON transport fields/format")
    size, encoded = wrapper["bytes"], wrapper["data"]
    if type(size) is not int or not 0 < size <= 9007199254740991:
        raise ValueError("JSON decoded byte count must be a positive safe integer")
    if (
        not isinstance(encoded, str)
        or not encoded
        or not re.fullmatch(
            r"(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?", encoded
        )
    ):
        raise ValueError("JSON transport requires canonical standard Base64")
    try:
        packed = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error) as error:
        raise ValueError("Invalid JSON Base64") from error
    if base64.b64encode(packed).decode("ascii") != encoded or not packed.startswith(
        b"\x1f\x8b"
    ):
        raise ValueError("JSON transport requires canonical Base64 gzip bytes")
    try:
        decoded = gzip.decompress(packed)
    except (OSError, EOFError, ValueError, zlib.error) as error:
        raise ValueError("Invalid JSON gzip data") from error
    if len(decoded) != size:
        raise ValueError("JSON decoded UTF8 byte count mismatch")
    try:
        text = decoded.decode("utf-8", errors="strict")
    except UnicodeDecodeError as error:
        raise ValueError("Invalid JSON UTF8 data") from error
    value = strict_json(text)
    if type(value) is not dict:
        raise ValueError("JSON transport must contain an object")
    return value


def decode_combat_payload(body):
    """读取现行完整的战斗事实结构。"""
    value = decode_json_payload(body, expected_format="stardew-combat-data-gzip")
    if set(value) != {
        "profile",
        "sources",
        "evidence",
        "items",
        "equipment",
        "monsters",
        "locations",
        "spawns",
        "drops",
        "operations",
        "skills",
        "slayerRewards",
        "coverage",
    }:
        raise ValueError("Invalid current combat fields")
    return value
