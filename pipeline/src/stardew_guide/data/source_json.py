"""读取明确声明的 JSON 或 JSONC 证据，补丁指令在这里仅作为数据。

两个现役来源适配器共用读取器，保留现有的 UTF-8 与 UTF-16、
注释、尾随逗号及 Newtonsoft 数字键语义。
"""

from __future__ import annotations

import json
import re
from pathlib import Path


def read_source_json(path):
    raw_bytes = Path(path).read_bytes()
    raw = raw_bytes.decode(
        "utf-16" if raw_bytes.startswith((b"\xff\xfe", b"\xfe\xff")) else "utf-8-sig"
    )
    try:
        return json.loads(raw)
    except ValueError:
        clean = re.sub(
            r'("(?:\\.|[^"\\])*")|/\*[\s\S]*?\*/|//[^\r\n]*', lambda m: m[1] or "", raw
        )
        clean = re.sub(
            r'("(?:\\.|[^"\\])*")|,(?=\s*[}\]])', lambda m: m[1] or "", clean
        )
        # Newtonsoft 接受已采集 CP 补丁中的数字字段索引。
        clean = re.sub(
            r'("(?:\\.|[^"\\])*")|(?<=[{,])(\s*)(-?\d+)(\s*:)',
            lambda m: m[1] if m[1] is not None else m[2] + '"' + m[3] + '"' + m[4],
            clean,
        )
        try:
            return json.loads(clean, strict=False)
        except ValueError:
            import json5

            try:
                return json5.loads(raw)
            except ValueError as error:
                raise ValueError(str(path) + ": " + str(error)) from error
