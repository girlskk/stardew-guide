"""Pure table markup from explicit semantic columns and raw sort values.

Layer: rendering. Caller supplies formatted cells separately from raw values,
column IDs, kinds, units and presentation widths. No data files,
HTML parsing, pricing, labels-as-business-identities or formatted-value parsing.
Explicit alignment is presentation only; absent alignment follows column kind.
"""

import html
import json
import math
from decimal import ROUND_HALF_UP, Decimal

SEASONS = frozenset(("spring", "summer", "fall", "winter"))


def format_number(value, unit=None):
    """Display only: money uses whole gold, other quantities one decimal."""
    if value is None:
        return "—"
    if type(value) not in (int, float) or not math.isfinite(value):
        raise ValueError("Expected a finite presentation number")
    money = isinstance(unit, str) and (unit == "g" or unit.startswith("g/"))
    rounded = Decimal(str(value)).quantize(
        Decimal("1") if money else Decimal("0.1"), rounding=ROUND_HALF_UP
    )
    if rounded == 0:
        rounded = abs(rounded)
    return f"{rounded:,.0f}" if money else f"{rounded:,.1f}".rstrip("0").rstrip(".")


def format_device_days(days):
    if days is None:
        return "—"
    return ("<0.1" if 0 < days < 0.1 else format_number(days)) + " 天"


def esc(value):
    return html.escape(str(value))


def table(
    headers,
    rows,
    cl="data",
    *,
    sort_values,
    column_kinds,
    column_widths,
    plant_ids=None,
    row_packs=None,
    planting_role=None,
    planting_name_column=0,
    deferred_rows_sink=None,
    source_plant_ids=None,
    applicable_seasons=None,
    column_ids=None,
    column_units=None,
    fixed_column=None,
    column_alignments=None,
    default_sort=None,
    entity_ids=None,
):
    if plant_ids is not None and len(plant_ids) != len(rows):
        raise ValueError("Table planting ID count mismatch: " + str(headers))
    if source_plant_ids is not None and len(source_plant_ids) != len(rows):
        raise ValueError("Table source planting ID count mismatch: " + str(headers))
    if applicable_seasons is not None and (
        len(applicable_seasons) != len(rows)
        or any(
            not isinstance(ids, list) or any(season not in SEASONS for season in ids)
            for ids in applicable_seasons
        )
    ):
        raise ValueError(
            "Table requires explicit applicable season IDs: " + str(headers)
        )
    if entity_ids is not None and (
        len(entity_ids) != len(rows) or len(set(entity_ids)) != len(rows)
    ):
        raise ValueError("Table entity IDs must be distinct and complete")
    identified = plant_ids is not None or source_plant_ids is not None
    if identified and (
        not planting_role
        or column_ids is None
        or "name" not in column_ids
        or sort_values is None
    ):
        raise ValueError(
            "Planting table requires explicit semantic columns, raw sort values "
            "and identity"
        )
    if identified:
        planting_name_column = column_ids.index("name")
    if (
        column_kinds is None
        or len(column_kinds) != len(headers)
        or any(kind not in ("text", "number") for kind in column_kinds)
    ):
        raise ValueError("Invalid explicit column kinds")
    if (
        column_widths is None
        or len(column_widths) != len(headers)
        or any(
            type(width) not in (int, float) or not math.isfinite(width) or width <= 0
            for width in column_widths
        )
    ):
        raise ValueError("Invalid explicit column widths")
    if column_alignments is None:
        column_alignments = column_kinds
    if len(column_alignments) != len(headers) or any(
        align not in ("text", "number", "center") for align in column_alignments
    ):
        raise ValueError("Invalid explicit column alignments")
    layout = list(zip(column_widths, column_alignments))
    if column_ids is not None and (
        len(column_ids) != len(headers)
        or len(set(column_ids)) != len(headers)
        or any(not isinstance(key, str) or not key for key in column_ids)
    ):
        raise ValueError("Table requires distinct explicit semantic column IDs")
    if column_units is not None and (
        column_ids is None or len(column_units) != len(column_ids)
    ):
        raise ValueError("Semantic column units mismatch")
    if (
        sort_values is None
        or len(sort_values) != len(rows)
        or any(len(values) != len(headers) for values in sort_values)
    ):
        raise ValueError("Explicit table sort values mismatch")

    def semantic_attributes(index, metadata=False):
        if column_ids is None:
            return ""
        if not metadata:
            return ' data-column-id="' + esc(column_ids[index]) + '"'
        return (
            ' data-column-id="'
            + esc(column_ids[index])
            + '" data-column-order="'
            + str(index)
            + '"'
            + (
                ' data-column-kind="' + column_kinds[index] + '"'
                if identified and column_kinds
                else ""
            )
            + (' data-column-fixed="true"' if column_ids[index] == fixed_column else "")
            + (
                ' data-column-unit="' + esc(column_units[index]) + '"'
                if column_units and column_units[index]
                else ""
            )
        )

    total = sum(w for w, _ in layout)
    cols = (
        "<colgroup>"
        + "".join(
            "<col"
            + semantic_attributes(index)
            + ' style="width:'
            + str(w / total * 100)
            + '%">'
            for index, (w, _) in enumerate(layout)
        )
        + "</colgroup>"
    )
    kinds = column_kinds

    def header_cell(index, title, alignment, kind):
        attributes = semantic_attributes(index, True)
        if identified and index == planting_name_column:
            attributes += ' data-planting-column="identity"'

        return (
            f'<th{attributes} scope="col" aria-sort="none" '
            f'data-sort-kind="{kind}" class="cell-{alignment}">'
            '<button type="button" class="sort-button" title="点击按此列排序">'
            + esc(title)
            + '<span class="sort-icon" aria-hidden="true">↕</span>'
            "</button></th>"
        )

    head = (
        "<thead><tr>"
        + "".join(
            header_cell(index, title, alignment, kind)
            for index, (title, (_, alignment), kind) in enumerate(
                zip(headers, layout, kinds)
            )
        )
        + "</tr></thead>"
    )
    body = []
    for row_index, row in enumerate(rows):
        if len(row) != len(headers):
            raise ValueError("Table column count mismatch: " + str(headers))
        cells = []
        for col, (value, (_, align), kind) in enumerate(zip(row, layout, kinds)):
            raw_sort = sort_values[row_index][col]
            key = "" if raw_sort is None else str(raw_sort)
            cells.append(
                "<td"
                + semantic_attributes(col)
                + (
                    ' data-planting-column="identity"'
                    if identified and col == planting_name_column
                    else ""
                )
                + ' class="cell-'
                + align
                + '" data-sort-value="'
                + esc(key)
                + '">'
                + str(value)
                + "</td>"
            )
        plant_attr = (
            ' data-plant-id="' + esc(plant_ids[row_index]) + '"'
            if plant_ids is not None
            else ""
        )
        source_attr = (
            ' data-source-planting-id="' + esc(source_plant_ids[row_index]) + '"'
            if source_plant_ids is not None
            else ""
        )
        season_attr = (
            ' data-applicable-seasons="'
            + esc(json.dumps(applicable_seasons[row_index], separators=(",", ":")))
            + '"'
            if applicable_seasons is not None
            else ""
        )
        pack_attr = (
            ' data-content-packs="' + ",".join(row_packs[row_index]) + '"'
            if row_packs is not None
            else ""
        )
        entity_attr = (
            ' data-entity-id="' + esc(entity_ids[row_index]) + '"'
            if entity_ids is not None
            else ""
        )
        body.append(
            "<tr"
            + plant_attr
            + source_attr
            + season_attr
            + pack_attr
            + entity_attr
            + ">"
            + "".join(cells)
            + "</tr>"
        )
    if default_sort is not None and (
        column_ids is None
        or default_sort[0] not in column_ids
        or default_sort[1] not in ("ascending", "descending")
    ):
        raise ValueError("Invalid explicit table default sort")
    sort_attr = (
        (
            ' data-farming-default-sort="'
            + esc(default_sort[0])
            + '" data-default-sort-direction="'
            + default_sort[1]
            + '"'
        )
        if default_sort is not None
        else ""
    )
    role_attr = (
        (
            ' data-planting-table-role="'
            + esc(planting_role)
            + '" data-column-group="'
            + esc(planting_role)
            + '"'
        )
        if identified
        else ""
    )
    if deferred_rows_sink is not None:
        deferred_rows_sink.extend(body)
        row_body = ""
    else:
        row_body = "".join(body)
    return (
        '<div class="scroll"><table'
        + role_attr
        + sort_attr
        + ' class="'
        + cl
        + ' fixed-table" style="min-width:'
        + str(total)
        + 'px">'
        + cols
        + head
        + "<tbody>"
        + row_body
        + "</tbody></table></div>"
    )
