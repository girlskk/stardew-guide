"""Current cooking-domain acceptance wrapper around the independent reader."""

from json_payload import decode_json_payload

FORMAT = "stardew-cooking-data-gzip"


def decode_cooking_payload(body):
    """Return cooking facts from the current cooking format."""
    return decode_json_payload(body, expected_format=FORMAT)
