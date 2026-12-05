"""Explicit resource fragments for the current four embedded report layouts.

Rendering layer only: declared resource IDs, an injected reader and prepared
inert inputs produce markup for named template slots. This module never reads a
completed page, infers resource ownership from content, or calculates rules.
"""

import json
from html import escape

SEARCH_TEXT = ("web/pc/ui/search-text.css", "web/pc/ui/search-text.js")
ITEM_DETAILS = (
    "web/pc/features/items/model.js",
    "web/pc/features/items/descriptor.js",
    "web/pc/features/professions/model.js",
    "web/pc/features/items/view.js",
    "web/pc/features/items/detail.css",
    "web/pc/features/items/client.js",
)
PAGE_STARTUP = ("web/pc/shell/page-startup.js",)
PAGE_BOOTSTRAP = (
    "web/pc/contracts/page-context.js",
    *PAGE_STARTUP,
    "web/pc/shell/page-bootstrap.js",
    "web/pc/contracts/effective-input.js",
    *SEARCH_TEXT,
    *ITEM_DETAILS,
)
TABLE_TOOLS = (
    "web/pc/ui/table-toolbar.css",
    "web/pc/ui/table-toolbar.js",
    "web/pc/ui/table-pagination.js",
)
STANDALONE_HEAD = (
    "web/pc/contracts/page-context.js",
    *PAGE_STARTUP,
    "web/pc/contracts/effective-input.js",
    *TABLE_TOOLS,
    *SEARCH_TEXT,
    *ITEM_DETAILS,
)
LIFECYCLE = (
    "web/pc/ui/dialog-dismiss.js",
    "web/pc/platform/report-visibility.js",
    *TABLE_TOOLS,
)
FRAME_HELP = ("web/pc/ui/guide-help.css", "web/pc/ui/guide-help.js")
AUTO_WIDTH = ("web/pc/ui/table-autowidth.css", "web/pc/ui/table-autowidth.js")
DEVICE_PICKER = ("web/pc/ui/device-picker.css", "web/pc/ui/device-picker.js")
EMBEDDED_RESOURCES = {
    "planting": {
        "head": (*PAGE_BOOTSTRAP, *LIFECYCLE),
        "after_main": ("web/pc/features/crops/workload-columns.js",),
        "body_end": (
            "web/pc/ui/embedded-report.css",
            "web/pc/ui/crop-processing.css",
            "web/pc/features/crops/embedded.css",
            *FRAME_HELP,
            "web/pc/shell/embedded-page.js",
            "web/pc/features/crops/row-highlight.js",
            *AUTO_WIDTH,
        ),
    },
    "processing": {
        "head": (*PAGE_BOOTSTRAP, *LIFECYCLE),
        "after_main": (),
        "body_end": (
            "web/pc/ui/embedded-report.css",
            "web/pc/ui/crop-processing.css",
            "web/pc/features/processing/embedded.css",
            *FRAME_HELP,
            "web/pc/shell/embedded-page.js",
            "web/pc/features/crops/season-filters.js",
            "web/pc/features/crops/row-highlight.js",
            *AUTO_WIDTH,
        ),
    },
    "fish": {
        "head": (*PAGE_BOOTSTRAP, *LIFECYCLE),
        "after_main": (),
        "body_end": (
            "web/pc/ui/embedded-report.css",
            "web/pc/features/fish/embedded.css",
            *FRAME_HELP,
            "web/pc/shell/embedded-page.js",
            *AUTO_WIDTH,
        ),
    },
    "animals": {
        "head": (*PAGE_BOOTSTRAP, *DEVICE_PICKER, *LIFECYCLE),
        "after_main": (),
        "body_end": (
            *AUTO_WIDTH,
            "web/pc/ui/guide-help.css",
            "web/pc/ui/guide-help.js",
        ),
    },
}


def report_handbook_link(href):
    """Declare the index of the same delivery to a standalone report."""
    return f'<meta name="guide-handbook" content="{escape(href)}">' if href else ""


def tags(paths, source):
    """Render a finite ordered resource declaration without inspecting markup."""
    if len(set(paths)) != len(paths):
        raise ValueError("Duplicate declared resource")
    result = []
    for path in paths:
        if not isinstance(path, str) or not path.endswith((".css", ".js")):
            raise ValueError("Unknown declared resource: " + str(path))
        tag = "style" if path.endswith(".css") else "script"
        result.append("<" + tag + ">" + source(path) + "</" + tag + ">")
    return "".join(result)


def json_script(identifier, data, *, method=False, compact=False, assembly=None):
    """Serialize explicit current data; JSON attributes retain their layout order."""
    payload = json.dumps(
        data, ensure_ascii=False, separators=(",", ":") if compact else None
    ).replace("<", "\\u003c")
    if assembly is not None:
        payload = assembly.parameter("data:" + identifier, payload, kind="data")
    attributes = (
        ('type="application/json" id="' + identifier + '"')
        if method
        else ('id="' + identifier + '" type="application/json"')
    )
    return "<script " + attributes + ">" + payload + "</script>"


def embedded_assets(kind, source):
    """Return named fragments for one current layout, with no HTML fallback."""
    if kind not in EMBEDDED_RESOURCES:
        raise ValueError("Unknown embedded page kind: " + str(kind))
    resources = EMBEDDED_RESOURCES[kind]
    all_paths = [path for paths in resources.values() for path in paths]
    if len(all_paths) != len(set(all_paths)):
        raise ValueError("Duplicate resource across embedded slots: " + kind)
    return {slot: tags(paths, source) for slot, paths in resources.items()}


def crop_content(meta, source, inputs=(), *, assembly=None):
    """Render explicit input blocks and content metadata at their final slot."""
    if any(not isinstance(markup, str) for markup in inputs):
        raise ValueError("Crop inputs must be explicitly rendered strings")
    return (
        "".join(inputs)
        + json_script("crop-content-data", meta, compact=True, assembly=assembly)
        + tags(
            (
                "web/pc/features/crops/content-model.js",
                "web/pc/features/crops/inputs.js",
                "web/pc/features/crops/content-view.js",
            ),
            source,
        )
    )
