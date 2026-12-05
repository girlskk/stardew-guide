"""Read declared JSON/JSONC evidence without evaluating patch instructions.

The two current source adapters share this reader. It preserves the existing
UTF-8/UTF-16, comments/trailing commas and Newtonsoft numeric-key semantics.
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
        # Newtonsoft accepts numeric field indices in captured CP patches.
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
