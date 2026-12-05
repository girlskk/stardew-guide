"""用调用方显式指定的格式标识无损传输 JSON。"""

import base64
import gzip
import json


def encode_json_payload(data: dict, *, format: str) -> str:
    """将一个现役 JSON 对象打包，保留完整逻辑值。

    ``bytes`` 为可安全嵌入脚本的内部 JSON 文本的 UTF-8 字节数。
    字段选择、ID 解释和领域值计算由各自消费者负责。
    """
    if not isinstance(data, dict):
        raise TypeError("JSON payload must be an object")
    if not isinstance(format, str) or not format or format != format.strip():
        raise ValueError("JSON payload requires an explicit format identity")
    text = json.dumps(
        data, ensure_ascii=False, separators=(",", ":"), allow_nan=False
    ).replace("<", "\\u003c")
    raw = text.encode("utf-8")
    wrapper = {
        "format": format,
        "bytes": len(raw),
        "data": base64.b64encode(gzip.compress(raw, mtime=0)).decode("ascii"),
    }
    return json.dumps(
        wrapper, ensure_ascii=False, separators=(",", ":"), allow_nan=False
    ).replace("<", "\\u003c")
