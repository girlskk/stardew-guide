"""Compose fish views from explicit same-scenario data and declared resources.

Layer: rendering. Inputs contain final prices, habitats, pond/site models and
source context; the reader supplies declared templates/styles/scripts. This
module performs no I/O, game calculations or parsing of previously rendered HTML.
"""

import json
from html import escape
from string import Template

from stardew_guide.render.guide_help import render_help
from stardew_guide.render.page_assets import (
    FRAME_HELP,
    STANDALONE_HEAD,
    embedded_assets,
    tags,
)

TEMPLATES = "pipeline/src/stardew_guide/render/templates/"
FISH_CONTROLLERS = (
    ".build/pc/browser-runtime/fish-prices.js",
    "web/pc/ui/device-picker.js",
    "web/pc/ui/search-choice.js",
    "web/pc/ui/semantic-columns.js",
    "web/pc/platform/page-lifecycle.js",
    "web/pc/ui/column-order.js",
    "web/pc/ui/processing-atlas-state.js",
    "web/pc/features/fish/state.js",
    "web/pc/features/fish/storage.js",
    ".build/pc/browser-runtime/fish-smoking.js",
    ".build/pc/browser-runtime/fish-pond.js",
    "web/pc/features/fish/processing-model.js",
    "web/pc/features/fish/season-query.js",
    ".build/pc/browser-runtime/fish-sites.js",
    "web/pc/features/fish/sites-presenter.js",
    "web/pc/features/fish/content-model.js",
    "web/pc/features/fish/application.js",
    "web/pc/features/fish/runtime.js",
    "web/pc/features/fish/content-view.js",
    "web/pc/features/fish/habitats.js",
    "web/pc/features/fish/details.js",
    "web/pc/features/fish/prices.js",
)


def _template(source, name, values=None, *, standalone=False, modded=False):
    """Two explicit layout flags apply to templates, never to completed pages."""
    markup = source(TEMPLATES + name)
    for flag, enabled in (("standalone", standalone), ("modded", modded)):
        opening, closing = "<!--if:" + flag + "-->", "<!--endif:" + flag + "-->"
        while opening in markup:
            before, _, remainder = markup.partition(opening)
            block, separator, after = remainder.partition(closing)
            if not separator or opening in block:
                raise ValueError(
                    "Invalid fish template condition: " + name + "/" + flag
                )
            markup = before + (block if enabled else "") + after
        if closing in markup:
            raise ValueError("Unmatched fish template condition: " + name + "/" + flag)
    if "<!--if:" in markup or "<!--endif:" in markup:
        raise ValueError("Unknown fish template condition: " + name)
    return Template(markup).substitute(values or {})


def fragments(source):
    """Complete inert section/dialog views for explicit render and test consumers."""
    return {
        "ponds": source(TEMPLATES + "fish-ponds.html"),
        "pondDialog": source(TEMPLATES + "fish-pond-dialog.html"),
        "sites": source(TEMPLATES + "fishing-sites.html"),
        "sitesDialog": source(TEMPLATES + "fishing-site-dialog.html"),
        "habitatDialog": source(TEMPLATES + "fish-habitat-dialog.html"),
    }


def _json(value, identifier, assembly):
    text = json.dumps(value, ensure_ascii=False).replace("<", "\\u003c")
    return (
        assembly.parameter("data:" + identifier, text, kind="data")
        if assembly is not None
        else text
    )


def render_page(
    *,
    rows,
    ponds,
    sites,
    processing,
    profile,
    pack_choices,
    catalogue,
    source,
    embedded,
    global_assets,
    global_controls,
    assembly=None,
):
    """Return a complete page with explicitly owned resources and player rules."""
    if profile not in ("vanilla", "modded"):
        raise ValueError("Unknown fish render profile")
    parts = fragments(source)
    assets = (
        embedded_assets("fish", source)
        if embedded
        else {
            "head": tags(STANDALONE_HEAD, source),
            "after_main": "",
            "body_end": tags(FRAME_HELP, source),
        }
    )

    def script(relative):
        return "<script>" + source(relative) + "</script>"

    source_choices = {choice["id"]: dict(choice) for choice in pack_choices}
    source_choices.setdefault("V", {"id": "V", "label": "原版"})
    for entry in catalogue:
        source_choices.setdefault(
            entry["id"], {"id": entry["id"], "label": entry["name"]}
        )
    values = {
        "profile": assembly.parameter("text:profile", escape(profile), kind="text")
        if assembly is not None
        else escape(profile),
        "theme_style": source("web/pc/ui/tokens.css"),
        "title": assembly.parameter(
            "text:title",
            "星露谷鱼类指南 · " + ("原版" if profile == "vanilla" else "Mod"),
            kind="text",
        )
        if assembly is not None
        else "星露谷鱼类指南 · " + ("原版" if profile == "vanilla" else "Mod"),
        "global_assets": global_assets,
        "head_assets": assets["head"],
        "body_end": assets["body_end"],
        "help": render_help(
            "fish", profile, source, hidden=embedded, assembly=assembly
        ),
        "global_controls": global_controls if not embedded else "",
        "report_style": source("web/pc/ui/device-picker.css")
        + source("web/pc/ui/search-choice.css")
        + source("web/pc/features/fish/report.css")
        + source("web/pc/ui/processing-atlas.css"),
        "habitat_style": source("web/pc/features/fish/habitats.css")
        + source("web/pc/features/fish/details.css"),
        "view_tabs_style": source("web/pc/ui/view-tabs.css"),
        "pond_style": source("web/pc/features/fish/ponds.css"),
        "sites_style": source("web/pc/features/fish/sites.css"),
        "columns_style": source("web/pc/features/fish/columns.css"),
        "smoking_section": _template(source, "fish-smoking.html"),
        "pond_section": parts["ponds"],
        "sites_section": parts["sites"],
        "pond_dialog": parts["pondDialog"],
        "sites_dialog": parts["sitesDialog"],
        "habitat_dialog": parts["habitatDialog"],
        "fish_data": _json(rows, "fish-data", assembly),
        "processing_data": _json(processing, "fish-processing-data", assembly),
        "pond_data": _json(ponds, "pond-data", assembly),
        "sites_data": _json(sites, "fishing-sites-data", assembly),
        "source_data": _json(
            list(source_choices.values()), "fish-source-data", assembly
        ),
        "fish_controllers": "".join(script(relative) for relative in FISH_CONTROLLERS),
        "smoking_controller": script("web/pc/features/fish/smoking.js"),
        "pond_controllers": "".join(
            script(relative) for relative in ("web/pc/features/fish/ponds.js",)
        ),
        "sites_controllers": "".join(
            script(relative) for relative in ("web/pc/features/fish/sites-view.js",)
        ),
        "columns_controller": script("web/pc/features/fish/columns.js"),
        "processing_controller": script("web/pc/ui/processing-atlas-view.js")
        + script("web/pc/features/fish/processing-view.js"),
    }
    return {
        "page": _template(source, "fish-page.html", values, standalone=not embedded)
    }
