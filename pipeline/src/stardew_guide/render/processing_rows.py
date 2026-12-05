"""Render processing records and deferred rows from explicit structured inputs.

Layer: rendering. Records are already priced by the domain preparation stage;
this module only preserves identity, deduplicates equal complete records and
serializes each rendered row once. No HTML parser, column lookup or rule calculation.
"""

import json


def json_script(identifier, data, *, assembly=None):
    value = json.dumps(
        data, ensure_ascii=False, separators=(",", ":"), allow_nan=False
    ).replace("<", "\\u003c")
    if assembly is not None:
        value = assembly.parameter("data:" + identifier, value, kind="data")
    return (
        '<script id="' + identifier + '" type="application/json">' + value + "</script>"
    )


class ProcessingRows:
    def __init__(self):
        self.records = []
        self.indices = {}
        self.index = {}
        self.sources = {}

    def register(self, record):
        if not isinstance(record, dict):
            raise ValueError("A processing record must be an object")
        key = json.dumps(
            record,
            ensure_ascii=False,
            sort_keys=True,
            separators=(",", ":"),
            allow_nan=False,
        )
        if key not in self.indices:
            self.indices[key] = len(self.records)
            self.records.append(record)
        return self.indices[key]

    def marker(self, record_id):
        if type(record_id) is not int or not 0 <= record_id < len(self.records):
            raise ValueError("Invalid explicit processing record identity")
        return (
            '<span class="priority-record" data-record-id="'
            + str(record_id)
            + '"></span>'
        )

    def defer(self, section, entries, row_sources):
        if section in self.index:
            raise ValueError("Duplicate processing route section: " + section)
        for record_id, label, description in entries:
            self.marker(record_id)
            if not isinstance(label, str) or not isinstance(description, str):
                raise ValueError("Processing route display values must be text")
        if row_sources is not None:
            if not isinstance(row_sources, list) or len(row_sources) != len(entries):
                raise ValueError(
                    "Processing row source count differs from explicit record IDs"
                )
            for (record_id, _, _), source in zip(entries, row_sources):
                if not isinstance(source, str) or not source:
                    raise ValueError("Processing row source must be nonempty text")
                if "\r" in source:
                    raise ValueError("Processing row source requires LF newlines")
                if "</script" in source.lower():
                    raise ValueError(
                        "Processing row source contains a closing script sequence"
                    )
                if record_id in self.sources and self.sources[record_id] != source:
                    raise ValueError(
                        "Conflicting processing row source for record ID "
                        + str(record_id)
                    )
                self.sources[record_id] = source
        self.index[section] = entries

    def _source_scripts(self, *, assembly=None):
        if set(self.sources) != set(range(len(self.records))):
            raise ValueError("Missing explicit processing row source")
        ranges, sources, start = [], [], 0
        for record_id in range(len(self.records)):
            source = self.sources[record_id]
            length = len(source.encode("utf-16-le")) // 2
            ranges.append([start, length])
            sources.append(source)
            start += length + 1
        manifest = {
            "sourceId": "priority-row-sources",
            "unit": "utf16-code-unit",
            "newline": "LF",
            "ranges": ranges,
        }
        source_text = "\n".join(sources)
        if assembly is not None:
            source_text = assembly.parameter(
                "view:priority-row-sources", source_text, kind="markup"
            )
        return (
            json_script("priority-row-manifest", manifest, assembly=assembly)
            + '<script id="priority-row-sources" type="text/plain">'
            + source_text
            + "</script>"
        )

    def scripts(self, *, include_bodies=True, assembly=None):
        expected = {
            "priority-" + season
            for season in ("spring", "summer", "fall", "winter", "all")
        }
        if set(self.index) != expected:
            raise ValueError("Missing explicit processing route section")
        return (
            json_script("priority-route-index", self.index, assembly=assembly)
            + (
                self._source_scripts(assembly=assembly)
                + "".join(
                    json_script(
                        "priority-route-" + section,
                        [entry[0] for entry in entries],
                        assembly=assembly,
                    )
                    for section, entries in self.index.items()
                )
                if include_bodies
                else ""
            )
            + json_script("priority-record-data", self.records, assembly=assembly)
        )
