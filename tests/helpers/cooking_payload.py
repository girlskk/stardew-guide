"""当前料理领域验收对独立读取器的封装。"""

from json_payload import decode_json_payload

FORMAT = "stardew-cooking-data-gzip"


def decode_cooking_payload(body):
    """按现行料理格式返回料理事实。"""
    return decode_json_payload(body, expected_format=FORMAT)
