"""Current cooking-domain acceptance wrapper around the independent reader."""
from json_payload import decode_json_payload, strict_json


FORMAT = 'stardew-cooking-data-gzip-v1'


def decode_cooking_payload(body):
    """Return complete schema13 facts from the single current cooking format."""
    return decode_json_payload(body, expected_format=FORMAT, expected_schema=13)
