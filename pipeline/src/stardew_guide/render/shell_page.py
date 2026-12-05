"""Render the current handbook shell from explicit, complete fragments.

Layer: rendering. Inputs are the current manifest, the two ordered page-host
groups, global controls, the ordered styles and the composed controller source.
This module has no I/O and neither builds page models nor reads rendered HTML.
Template values are substituted once, so literal template-like text in page
sources, JSON, JavaScript or CSS cannot become a second replacement program.
"""

import json
from html import escape
from string import Template

MODULES = (
    ("catalogue", "综合图鉴", "已收录内容"),
    ("crops", "作物", "草莓"),
    ("processing", "加工", "小桶"),
    ("fish", "鱼类", "传说鱼"),
    ("animals", "动物", "小鸡"),
    ("cooking", "料理", "幸运午餐"),
    ("combat", "战斗", "彩虹猫之刃"),
)


def module_entries(module_icons):
    """Explicit module IDs and native icon data produce shell-only controls."""
    if set(module_icons) != {
        identity for identity, _, _ in MODULES if identity != "catalogue"
    }:
        raise ValueError("Exactly six captured native module icons are required")
    navigation, cards = [], []
    for identity, label, icon_label in MODULES:
        if identity == "catalogue":
            icon = (
                '<svg class="app-module-icon app-catalogue-icon" '
                'viewBox="0 0 32 32" aria-hidden="true">'
                '<path d="M3 5h10l3 3 3-3h10v22H19l-3 2-3-2H3z" fill="#ebca78" '
                'stroke="#446344" stroke-width="2"/>'
                '<path d="M16 8v20M6 10h6M6 14h6M6 18h6M20 10h6M20 14h6M20 18h6" '
                'fill="none" stroke="#6c6f42" stroke-width="1.5"/></svg>'
            )
        else:
            source = module_icons[identity]
            if not isinstance(source, str) or not source.startswith(
                "data:image/png;base64,"
            ):
                raise ValueError("Module icons must be embedded PNGs: " + identity)
            icon = (
                '<img class="app-module-icon" src="'
                + escape(source, quote=True)
                + '" alt="" width="48" height="48">'
            )
        navigation.append(
            '<button type="button" data-domain="'
            + identity
            + '" aria-label="'
            + label
            + '" title="'
            + label
            + " · "
            + icon_label
            + '">'
            + icon
            + "</button>"
        )
        cards.append(
            '<button type="button" class="app-module-card" data-home-domain="'
            + identity
            + '" data-load-state="waiting" aria-label="'
            + label
            + '" aria-describedby="app-module-status-'
            + identity
            + '">'
            + '<span class="app-module-art">'
            + icon
            + '</span><span class="app-module-name">'
            + label
            + '</span><span id="app-module-status-'
            + identity
            + '" class="app-module-status" data-home-status>等待加载</span></button>'
        )
    return "".join(navigation), "".join(cards)


def render_shell(
    *,
    template,
    manifest,
    catalogue,
    initial_page_templates,
    page_templates,
    global_controls,
    theme_style,
    base_style,
    global_style,
    layout_style,
    scripts,
    module_icons,
):
    """Fill the declared slots once; caller owns resource reading and order."""
    navigation, cards = module_entries(module_icons)
    return Template(template).substitute(
        module_navigation=navigation,
        module_cards=cards,
        global_controls=global_controls,
        theme_style=theme_style,
        base_style=base_style,
        global_style=global_style,
        layout_style=layout_style,
        payload=json.dumps(manifest, ensure_ascii=False, separators=(",", ":")).replace(
            "<", "\\u003c"
        ),
        catalogue_payload=json.dumps(
            catalogue, ensure_ascii=False, separators=(",", ":")
        ).replace("<", "\\u003c"),
        initial_page_templates=initial_page_templates,
        page_templates=page_templates,
        scripts=scripts,
    )
