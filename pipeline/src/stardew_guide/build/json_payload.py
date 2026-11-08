"""Lossless JSON transport with an explicit caller-owned format identity."""

import base64
import gzip
import json


def encode_json_payload(data: dict, *, format: str) -> str:
    """Pack one current JSON object, preserving its complete logical values.

    ``bytes`` measures the script-safe inner JSON text as UTF-8, not the
    compressed stream or Base64 representation.  This adapter never selects
    fields, interprets IDs, or calculates domain values.
    """
    if not isinstance(data, dict):
        raise TypeError('JSON payload must be an object')
    if not isinstance(format, str) or not format or format != format.strip():
        raise ValueError('JSON payload requires an explicit format identity')
    text = json.dumps(data, ensure_ascii=False, separators=(',', ':'),
                      allow_nan=False).replace('<', '\\u003c')
    raw = text.encode('utf-8')
    wrapper = {
        'format': format,
        'bytes': len(raw),
        'data': base64.b64encode(gzip.compress(raw, mtime=0)).decode('ascii'),
    }
    return json.dumps(wrapper, ensure_ascii=False, separators=(',', ':'),
                      allow_nan=False).replace('<', '\\u003c')
