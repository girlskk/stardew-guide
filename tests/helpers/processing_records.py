"""Validation-only reader for current registry references and lazy route rows.

Production rendering uses explicit ProcessingRows inputs. This helper decodes
actual current artifacts for complete-value, row-order and malformed-input
checks; it is not a production build or rule dependency.
"""

import json
import re
from html.parser import HTMLParser

_REFERENCE = re.compile(
    r'<span class="priority-record" data-record-id="([0-9]+)"></span>'
)
_MARKERS = re.compile(
    r'<span class="priority-record" data-record(?:-id)?="([^"]*)"></span>'
)
_REGISTRY = re.compile(
    r'<script id="priority-record-data" type="application/json">(.*?)</script>', re.S
)
_ROUTE_INDEX = re.compile(
    r'<script id="priority-route-index" type="application/json">(.*?)</script>', re.S
)
_ROUTE_BODY = re.compile(
    (
        '<script id="priority-route-(priority-(?:spring|summer|fall|'
        'winter|all))" type="application/json">(.*?)</script>'
    ),
    re.S,
)
_ROW_MANIFEST = re.compile(
    r'<script id="priority-row-manifest" type="application/json">(.*?)</script>', re.S
)
_ROW_SOURCES = re.compile(
    r'<script id="priority-row-sources" type="text/plain">(.*?)</script>', re.S
)
_SECTION_BODY = re.compile(
    (
        '(<section\\b[^>]*id="(priority-(?:spring|summer|fall|winter|'
        'all))"[^>]*>.*?<tbody\\b[^>]*>)(.*?)(</tbody>)'
    ),
    re.S,
)


class _CellText(HTMLParser):
    def __init__(self, markup):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.feed(markup)

    def handle_data(self, text):
        self.parts.append(text)


def route_bodies(page):
    """Read only the current explicit UTF16 row-source contract for checks."""
    sections = list(_ROUTE_BODY.finditer(page))
    if not sections:
        if _ROW_MANIFEST.search(page) or _ROW_SOURCES.search(page):
            raise ValueError("Row sources have no processing route sections")
        return {}

    def unique(pattern, label):
        matches = pattern.findall(page)
        if len(matches) != 1:
            raise ValueError("Missing or duplicate " + label)
        return matches[0]

    index = json.loads(unique(_ROUTE_INDEX, "processing route index"))
    manifest = json.loads(unique(_ROW_MANIFEST, "processing row manifest"))
    source = unique(_ROW_SOURCES, "processing row source")
    registry = json.loads(unique(_REGISTRY, "processing record registry"))
    expected_sections = {
        "priority-" + season for season in ("spring", "summer", "fall", "winter", "all")
    }
    if (
        not isinstance(index, dict)
        or set(index) != expected_sections
        or len(sections) != 5
        or {match[1] for match in sections} != expected_sections
    ):
        raise ValueError("Invalid lazy processing route index")
    if (
        not isinstance(manifest, dict)
        or set(manifest) != {"sourceId", "unit", "newline", "ranges"}
        or manifest["sourceId"] != "priority-row-sources"
        or manifest["unit"] != "utf16-code-unit"
        or manifest["newline"] != "LF"
        or not isinstance(manifest["ranges"], list)
        or not isinstance(registry, list)
        or len(manifest["ranges"]) != len(registry)
        or "\r" in source
    ):
        raise ValueError("Invalid processing row manifest")
    encoded, rows, previous = source.encode("utf-16-le"), [], 0
    for pair in manifest["ranges"]:
        if (
            not isinstance(pair, list)
            or len(pair) != 2
            or any(type(value) is not int for value in pair)
            or pair[0] != previous
            or pair[1] <= 0
            or 2 * (pair[0] + pair[1]) > len(encoded)
        ):
            raise ValueError("Invalid processing row range")
        try:
            rows.append(
                encoded[2 * pair[0] : 2 * (pair[0] + pair[1])].decode("utf-16-le")
            )
        except UnicodeDecodeError as error:
            raise ValueError("Processing row range splits a UTF16 character") from error
        previous = pair[0] + pair[1] + 1
        if (
            len(rows) < len(manifest["ranges"])
            and encoded[2 * (previous - 1) : 2 * previous] != b"\n\x00"
        ):
            raise ValueError("Processing row source requires LF separators")
    if (previous - 1 if rows else 0) * 2 != len(encoded):
        raise ValueError("Unindexed processing row source text")
    templates = {}
    for match in sections:
        ids = json.loads(match[2])
        entries = index[match[1]]
        if (
            not isinstance(entries, list)
            or any(not isinstance(entry, list) or len(entry) != 3 for entry in entries)
            or any(
                type(entry[0]) is not int
                or not isinstance(entry[1], str)
                or not isinstance(entry[2], str)
                for entry in entries
            )
            or not isinstance(ids, list)
            or any(
                type(record_id) is not int or not 0 <= record_id < len(rows)
                for record_id in ids
            )
            or ids != [entry[0] for entry in entries]
        ):
            raise ValueError("Invalid explicit processing route IDs: " + match[1])
        templates[match[1]] = "".join(rows[record_id] for record_id in ids)
    return templates


def expand_route_rows(page):
    """Explicit tooling reader; browsers only expand the active route table."""
    templates = route_bodies(page)
    if not templates:
        return page

    def restore(match):
        if match[2] not in templates or match[3]:
            raise ValueError("Invalid lazy processing route body: " + match[2])
        return match[1] + templates.pop(match[2]) + match[4]

    restored = _SECTION_BODY.sub(restore, page)
    if templates:
        raise ValueError("Lazy processing routes have no matching section")
    return _ROW_SOURCES.sub(
        "", _ROW_MANIFEST.sub("", _ROUTE_INDEX.sub("", _ROUTE_BODY.sub("", restored)))
    )


def defer_route_rows(page):
    if _ROUTE_INDEX.search(page):
        route_bodies(page)
        return page
    index, templates, sources = {}, {}, {}

    def defer(match):
        rows = re.findall(r"<tr\b[^>]*>.*?</tr>", match[3], re.S)
        if re.sub(r"<tr\b[^>]*>.*?</tr>", "", match[3], flags=re.S).strip():
            raise ValueError("Unexpected markup outside processing route rows")
        entries = []
        for row in rows:
            record = _REFERENCE.search(row)
            pairs = re.findall(
                r'<td\b[^>]*\bdata-column-id="([^"]+)"[^>]*>(.*?)</td>', row, re.S
            )
            cells = dict(pairs)
            if (
                not record
                or len(cells) != len(pairs)
                or not {"name", "recipe"} <= cells.keys()
            ):
                raise ValueError("Missing route record or crop label")
            entries.append(
                [
                    int(record[1]),
                    "".join(_CellText(cells["name"]).parts).strip(),
                    "".join(_CellText(cells["recipe"]).parts),
                ]
            )
            record_id = int(record[1])
            if record_id in sources and sources[record_id] != row:
                raise ValueError(
                    "Conflicting processing row source for record ID " + str(record_id)
                )
            if "\r" in row or "</script" in row.lower():
                raise ValueError("Unsafe processing row source")
            sources[record_id] = row
        index[match[2]], templates[match[2]] = entries, [entry[0] for entry in entries]
        return match[1] + match[4]

    deferred = _SECTION_BODY.sub(defer, page)
    if set(index) != {
        "priority-" + season for season in ["spring", "summer", "fall", "winter", "all"]
    }:
        raise ValueError("Missing processing season while deferring route rows")

    def script(identifier, data):
        serialized = json.dumps(
            data, ensure_ascii=False, separators=(",", ":"), allow_nan=False
        ).replace("<", "\\u003c")
        return (
            '<script id="'
            + identifier
            + '" type="application/json">'
            + serialized
            + "</script>"
        )

    registry = _REGISTRY.findall(page)
    if len(registry) != 1 or set(sources) != set(range(len(json.loads(registry[0])))):
        raise ValueError("Missing explicit processing row source")
    pool, ranges, start = [], [], 0
    for record_id in range(len(sources)):
        source = sources[record_id]
        length = len(source.encode("utf-16-le")) // 2
        pool.append(source)
        ranges.append([start, length])
        start += length + 1
    manifest = {
        "sourceId": "priority-row-sources",
        "unit": "utf16-code-unit",
        "newline": "LF",
        "ranges": ranges,
    }
    markup = (
        script("priority-route-index", index)
        + script("priority-row-manifest", manifest)
        + '<script id="priority-row-sources" type="text/plain">'
        + "\n".join(pool)
        + "</script>"
        + "".join(
            script("priority-route-" + section, ids)
            for section, ids in templates.items()
        )
    )
    position = deferred.find("<script")
    deferred = deferred[:position] + markup + deferred[position:]
    if expand_route_rows(deferred) != page:
        raise ValueError("Processing route HTML changed while deferring")
    return deferred


def _key(record):
    if not isinstance(record, dict):
        raise ValueError("A processing record must be an object")
    return json.dumps(
        record,
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
        allow_nan=False,
    )


def read_records(page):
    """Read current reference markers in DOM order; reject retired inline data."""
    page = expand_route_rows(page)
    registries = _REGISTRY.findall(page)
    if len(registries) > 1:
        raise ValueError("Duplicate processing record registry")
    registry = json.loads(registries[0]) if registries else None
    if registry is not None and (
        not isinstance(registry, list) or not all(isinstance(r, dict) for r in registry)
    ):
        raise ValueError("Invalid processing record registry")
    records = []
    for marker in _MARKERS.finditer(page):
        reference = _REFERENCE.fullmatch(marker[0])
        if reference is None or registry is None or int(reference[1]) >= len(registry):
            raise ValueError("Invalid processing record reference: " + marker[0])
        record = registry[int(reference[1])]
        _key(record)
        records.append(record)
    if len(records) != page.count('class="priority-record"'):
        raise ValueError("Unrecognized processing record marker")
    return records


def verify_roundtrip(original, packed):
    """Check every occurrence and all surrounding HTML, not only unique values."""
    before, after = read_records(original), read_records(packed)
    if [_key(r) for r in before] != [_key(r) for r in after]:
        raise ValueError("Processing record values or ordering changed while packing")

    def without_records(page):
        page = expand_route_rows(page)
        return _MARKERS.sub(
            '<span class="priority-record"></span>', _REGISTRY.sub("", page)
        )

    if without_records(original) != without_records(packed):
        raise ValueError("Processing row HTML changed while packing")
    return {"occurrences": len(before), "uniqueRecords": len({_key(r) for r in before})}
