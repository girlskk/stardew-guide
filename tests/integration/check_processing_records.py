"""Verify complete-value packing and unchanged row HTML against every profile."""

import argparse
import json
import re
import sys
from pathlib import Path

# Disable bytecode writes before importing local modules in standalone checks.
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tests/helpers"))
from processing_records import (  # noqa: E402
    defer_route_rows,
    expand_route_rows,
    read_records,
    route_bodies,
    verify_roundtrip,
)

ROOT = Path(__file__).resolve().parents[2]


def example(records):
    # Current markers reference a single JSON registry. No retired inline codec.
    rows = []
    for index, record in enumerate(records):
        record_id = [0, 0, 1, 2][index]
        marker = (
            '<span class="priority-record" data-record-id="'
            + str(record_id)
            + '"></span>'
        )
        cells = [
            '<td data-column-id="name"><strong>作物😀&lt;&amp;&gt;</strong> '
            + str(record_id)
            + "</td>"
        ]
        cells += [
            '<td data-sort-value="' + str(column) + '">' + str(column) + "</td>"
            for column in range(1, 10)
        ]
        cells += [
            '<td data-column-id="recipe"><strong>路径文字</strong> &lt;&amp;&gt; / '
            + str(record_id)
            + "</td>",
            "<td>" + marker + "备注</td>",
        ]
        rows.append("<tr>" + "".join(cells) + "</tr>")
    sections = [
        '<section class="priority-section" id="priority-'
        + season
        + '"><table><tbody>'
        + "".join(rows)
        + "</tbody></table></section>"
        for season in ["spring", "summer", "fall", "winter", "all"]
    ]
    registry = json.dumps(
        [records[0], records[2], records[3]], ensure_ascii=False
    ).replace("<", "\\u003c")
    return (
        '<html><script id="priority-record-data" type="application/json">'
        + registry
        + "</script><script>/* script */</script>"
        + "".join(sections)
        + "</html>"
    )


def edit_json_script(page, identifier, update):
    pattern = re.compile(
        r'(<script id="'
        + re.escape(identifier)
        + r'" type="application/json">)(.*?)(</script>)',
        re.S,
    )
    match = pattern.search(page)
    assert match, "Missing mutation target: " + identifier
    value = update(json.loads(match[2]))
    encoded = json.dumps(
        value, ensure_ascii=False, separators=(",", ":"), allow_nan=False
    ).replace("<", "\\u003c")
    return page[: match.start(2)] + encoded + page[match.end(2) :]


def unit_checks():
    passed = []

    def rejects(label, action, expected_message):
        try:
            action()
        except ValueError as error:
            assert expected_message in str(error), (label, str(error))
        else:
            raise AssertionError(label + " must fail")
        passed.append(label)

    def change_source(page, record_id, update):
        manifest = json.loads(
            re.search(
                r'<script id="priority-row-manifest" type="application/json">(.*?)</script>',
                page,
                re.S,
            )[1]
        )
        carrier = re.search(
            r'(<script id="priority-row-sources" type="text/plain">)(.*?)(</script>)',
            page,
            re.S,
        )
        encoded = carrier[2].encode("utf-16-le")
        rows = [
            encoded[2 * start : 2 * (start + length)].decode("utf-16-le")
            for start, length in manifest["ranges"]
        ]
        rows[record_id] = update(rows[record_id])
        start, ranges = 0, []
        for row in rows:
            length = len(row.encode("utf-16-le")) // 2
            ranges.append([start, length])
            start += length + 1
        page = page[: carrier.start(2)] + "\n".join(rows) + page[carrier.end(2) :]
        return edit_json_script(
            page, "priority-row-manifest", lambda value: {**value, "ranges": ranges}
        )

    # Equal keys with different insertion order deduplicate, while numerical
    # differences and false-versus-zero remain distinct complete JSON values.
    record = {
        "cropKey": "seed:crop",
        "machine": "12",
        "name": "机器<&</script>",
        "values": [1, 1.5, None],
        "none": False,
    }
    variants = [
        record,
        dict(reversed(list(record.items()))),
        {**record, "values": [1, 2, None]},
        {**record, "none": 0},
    ]
    sample = example(variants)
    packed = defer_route_rows(sample)
    assert verify_roundtrip(sample, packed) == {"occurrences": 20, "uniqueRecords": 3}
    expected = json.dumps(
        variants * 5, ensure_ascii=False, sort_keys=True, allow_nan=False
    )
    assert (
        json.dumps(
            read_records(packed), ensure_ascii=False, sort_keys=True, allow_nan=False
        )
        == expected
    )
    assert "\\u003c/script>" in packed
    assert defer_route_rows(packed) == packed
    assert defer_route_rows(expand_route_rows(packed)) == packed
    # The lightweight index must preserve original row order and decoded text.
    index = json.loads(
        re.search(
            r'<script id="priority-route-index" type="application/json">(.*?)</script>',
            packed,
            re.S,
        )[1]
    )
    assert set(index) == {
        "priority-" + season for season in ["spring", "summer", "fall", "winter", "all"]
    }
    for entries in index.values():
        assert [entry[0] for entry in entries] == [0, 0, 1, 2]
        assert [entry[1] for entry in entries] == [
            "作物😀<&> " + str(i) for i in [0, 0, 1, 2]
        ]
        assert [entry[2] for entry in entries] == [
            "路径文字 <&> / " + str(i) for i in [0, 0, 1, 2]
        ]
    assert list(route_bodies(packed)) == [
        "priority-" + season for season in ["spring", "summer", "fall", "winter", "all"]
    ]
    assert packed.count("<tr>") == 3, (
        "The source pool must contain one literal row per registry ID"
    )
    passed += [
        "current registry complete values and shared references",
        "five-season value/order/HTML roundtrip",
        "decoded route index",
        "script-safe escaping",
        "deferred and expanded-input idempotence",
        "one literal source per ID with UTF16 astral ranges",
    ]

    def replace_reference(body, old, new):
        needle = 'data-record-id="' + str(old) + '"'
        assert needle in body, "Reference mutation must change the decoded template"
        return body.replace(needle, 'data-record-id="' + str(new) + '"', 1)

    invalid = change_source(packed, 0, lambda body: replace_reference(body, 0, 999))
    assert invalid != packed
    rejects(
        "out-of-range reference",
        lambda: read_records(invalid),
        "Invalid processing record reference",
    )
    rejects(
        "malformed reference",
        lambda: read_records(
            change_source(packed, 0, lambda body: replace_reference(body, 0, -1))
        ),
        "Invalid processing record reference",
    )
    retired = change_source(
        packed,
        0,
        lambda body: body.replace('data-record-id="0"', 'data-record="{}"', 1),
    )
    rejects(
        "retired inline marker",
        lambda: read_records(retired),
        "Invalid processing record reference",
    )

    registry = re.search(
        r'<script id="priority-record-data" type="application/json">(.*?)</script>',
        packed,
        re.S,
    )
    rejects(
        "missing registry",
        lambda: read_records(packed.replace(registry[0], "", 1)),
        "processing record registry",
    )
    rejects(
        "duplicate registry",
        lambda: read_records(packed + registry[0]),
        "processing record registry",
    )
    rejects(
        "non-object registry entry",
        lambda: read_records(
            edit_json_script(
                packed, "priority-record-data", lambda values: [None, *values[1:]]
            )
        ),
        "Invalid processing record registry",
    )

    changed_value = edit_json_script(
        packed,
        "priority-record-data",
        lambda values: [{**values[0], "values": [999, 1.5, None]}, *values[1:]],
    )
    rejects(
        "changed complete record value",
        lambda: verify_roundtrip(sample, changed_value),
        "Processing record values or ordering changed",
    )

    def row_variant(page, variant):
        index = json.loads(
            re.search(
                r'<script id="priority-route-index" type="application/json">(.*?)</script>',
                page,
                re.S,
            )[1]
        )
        rows = index["priority-spring"]
        if variant == "swap":
            rows[0], rows[2] = rows[2], rows[0]
        elif variant == "omit":
            rows.pop(0)
        else:
            rows.append(rows[0])
        page = edit_json_script(
            page,
            "priority-route-index",
            lambda value: {**value, "priority-spring": rows},
        )
        return edit_json_script(
            page,
            "priority-route-priority-spring",
            lambda _: [entry[0] for entry in rows],
        )

    for variant in ["swap", "omit", "duplicate"]:
        changed = row_variant(packed, variant)
        rejects(
            "row " + variant,
            lambda changed=changed: verify_roundtrip(sample, changed),
            "Processing record values or ordering changed",
        )
    changed_html = change_source(
        packed, 0, lambda body: body.replace("路径文字", "已修改的路径", 1)
    )
    assert read_records(changed_html) == read_records(packed), (
        "HTML-only mutation must keep every record intact"
    )
    rejects(
        "changed surrounding HTML",
        lambda: verify_roundtrip(sample, changed_html),
        "Processing row HTML changed",
    )
    for field, value in [
        ("obsolete", True),
        ("sourceId", "other-source"),
        ("unit", "byte"),
        ("newline", "CRLF"),
    ]:
        changed = edit_json_script(
            packed,
            "priority-row-manifest",
            lambda manifest, field=field, value=value: {**manifest, field: value},
        )
        rejects(
            "invalid row manifest " + field,
            lambda changed=changed: route_bodies(changed),
            "Invalid processing row manifest",
        )
    for label, pair in [
        ("negative range", [-1, 1]),
        ("boolean range", [False, 1]),
        ("out-of-bounds range", [0, 999999]),
    ]:
        changed = edit_json_script(
            packed,
            "priority-row-manifest",
            lambda manifest, pair=pair: {
                **manifest,
                "ranges": [pair, *manifest["ranges"][1:]],
            },
        )
        rejects(label, lambda changed=changed: route_bodies(changed), "processing row")
    source_text = re.search(
        r'<script id="priority-row-sources" type="text/plain">(.*?)</script>',
        packed,
        re.S,
    )[1]
    split_length = (
        len(source_text[: source_text.index("😀")].encode("utf-16-le")) // 2 + 1
    )
    split = edit_json_script(
        packed,
        "priority-row-manifest",
        lambda manifest: {
            **manifest,
            "ranges": [[0, split_length], *manifest["ranges"][1:]],
        },
    )
    rejects("split UTF16", lambda: route_bodies(split), "UTF16 character")
    mismatch = edit_json_script(
        packed, "priority-route-priority-spring", lambda ids: list(reversed(ids))
    )
    rejects(
        "season IDs differ from index",
        lambda: route_bodies(mismatch),
        "Invalid explicit processing route IDs",
    )
    source = re.search(
        r'<script id="priority-row-sources" type="text/plain">(.*?)</script>',
        packed,
        re.S,
    )
    rejects(
        "missing row source",
        lambda: route_bodies(packed.replace(source[0], "", 1)),
        "processing row source",
    )
    rejects(
        "duplicate row source",
        lambda: route_bodies(packed + source[0]),
        "processing row source",
    )
    return passed


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", nargs="?", type=Path, default=ROOT / "index.html")
    parser.add_argument(
        "--output",
        type=Path,
        default=ROOT / ".build/pc/validation/processing-records-validation.json",
    )
    args = parser.parse_args()
    checks = unit_checks()

    filename = args.file.resolve()
    source = filename.read_text("utf8")
    from handbook_content import decode_handbook

    profiles = decode_handbook(source)
    report = {"file": str(filename), "unitChecks": checks, "profiles": {}}
    for name, profile in profiles.items():
        page = profile["pages"]["processing"]
        result = defer_route_rows(page)
        counts = verify_roundtrip(page, result)
        assert counts["occurrences"] > 0 and counts["uniqueRecords"] > 0, (
            name + ": published processing records must not be empty"
        )
        records = read_records(page)
        assert all(record.get("unlock") != "disabled" for record in records), (
            name + ": explicitly disabled source leaked into the published registry"
        )
        assert defer_route_rows(result) == result, (
            name + ": current deferral must be idempotent"
        )
        assert verify_roundtrip(expand_route_rows(page), result) == counts
        report["profiles"][name] = {
            **counts,
            "originalBytes": len(page.encode()),
            "packedBytes": len(result.encode()),
        }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2), "utf8")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
