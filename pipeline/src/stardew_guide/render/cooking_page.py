"""Render the cooking page from explicit facts and declared, injected resources.

Layer: rendering. This module performs no file I/O or cooking calculations.
The build supplies the current catalogue and a reader for declared source paths.
"""

from html import escape
from string import Template

from stardew_guide.render.guide_help import overview_markup
from stardew_guide.render.page_assets import PAGE_BOOTSTRAP, tags

TEMPLATES = "pipeline/src/stardew_guide/render/templates/"
HEAD_RESOURCES = (
    *PAGE_BOOTSTRAP,
    "web/pc/ui/dialog-dismiss.js",
    "web/pc/platform/report-visibility.js",
    "web/pc/ui/table-toolbar.css",
    "web/pc/ui/table-toolbar.js",
    "web/pc/ui/table-pagination.js",
    "web/pc/ui/device-picker.css",
    "web/pc/ui/device-picker.js",
    "web/pc/ui/search-choice.css",
    "web/pc/ui/search-choice.js",
    "web/pc/ui/comparison-panel.css",
    "web/pc/ui/comparison-panel.js",
)
CONTROLLERS = (
    "web/pc/ui/semantic-columns.js",
    "web/pc/platform/page-lifecycle.js",
    "web/pc/ui/column-order.js",
    "web/pc/platform/json-payload.js",
    "web/pc/features/items/facts.js",
    "web/pc/contracts/cooking.js",
    ".build/pc/browser-runtime/fish-pond.js",
    "web/pc/features/cooking/state.js",
    "web/pc/features/cooking/content-model.js",
    "web/core/domains/meals/pairing.js",
    "web/pc/features/cooking/model.js",
    "web/pc/features/cooking/application.js",
    "web/pc/features/cooking/storage.js",
    "web/pc/features/cooking/columns.js",
    "web/pc/features/cooking/view.js",
)
TAIL_RESOURCES = (
    "web/pc/ui/guide-help.css",
    "web/pc/ui/guide-help.js",
    "web/pc/ui/table-autowidth.css",
    "web/pc/ui/table-autowidth.js",
    "web/pc/features/cooking/runtime.js",
)


def _help(source):
    return Template(source(TEMPLATES + "cooking-help.html")).substitute(
        overview=overview_markup("cooking")
    )


def render_page(data, source, *, encoded_payload, global_assets="", assembly=None):
    """Return one complete embedded cooking document, without source inference."""
    if not isinstance(data, dict) or data.get("profile") not in ("vanilla", "modded"):
        raise ValueError("Cooking renderer requires the current explicit catalogue")
    if not isinstance(encoded_payload, str) or not encoded_payload:
        raise ValueError(
            "Cooking renderer requires the explicit current serialized payload"
        )
    return Template(source(TEMPLATES + "cooking.html")).substitute(
        profile=(
            assembly.parameter(
                "text:profile", escape(data["profile"], quote=True), kind="text"
            )
            if assembly is not None
            else escape(data["profile"], quote=True)
        ),
        theme_style=source("web/pc/ui/tokens.css"),
        head_assets=tags(HEAD_RESOURCES, source),
        global_assets=global_assets,
        report_style=source("web/pc/features/cooking/report.css"),
        help=(
            assembly.parameter("view:cooking-help", _help(source), kind="markup")
            if assembly is not None
            else _help(source)
        ),
        data=(
            assembly.parameter("data:cooking-data", encoded_payload, kind="data")
            if assembly is not None
            else encoded_payload
        ),
        controllers=tags(CONTROLLERS, source),
        tail_assets=tags(TAIL_RESOURCES, source),
    )
