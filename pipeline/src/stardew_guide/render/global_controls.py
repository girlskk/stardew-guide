"""Render the shared global maintenance component and its explicit resources.

Layer: resource adapter. Declared scene and mode produce explicit current
condition resources and the standalone maintenance component. Page templates
place these fragments directly; no completed report is inspected or modified.
"""

import json
from pathlib import Path

WORK = Path(__file__).resolve().parents[4]
SCRIPTS = (
    "web/pc/ui/dialog-chrome.js",
    "web/pc/ui/presentation.js",
    ".build/pc/browser-runtime/professions.js",
    "web/pc/contracts/global-conditions.js",
    "web/pc/shell/conditions-runtime.js",
    "web/pc/shell/conditions-panel.js",
)


def controls():
    return (
        WORK / "pipeline/src/stardew_guide/render/templates/global-controls.html"
    ).read_text("utf8")


def script_source(source=None, *, shell=False):
    reader = (
        source if source is not None else lambda name: (WORK / name).read_text("utf8")
    )
    # The shell and artifact checks share this exact bootstrap prefix.
    context = (
        "window.GUIDE_CONDITION_CONTEXT={"
        'mode:"shell",'
        'profile:"vanilla",'
        "readOnly:new URL(location.href)"
        '.searchParams.get("item-detail-provider")==="1"'
        "};"
    )
    resources = "\n".join(
        reader(name)
        for name in (("web/pc/ui/semantic-columns.js",) + SCRIPTS if shell else SCRIPTS)
    )
    return context + "\n" + resources if shell else resources


def context_script(*, embedded, profile, assembly=None):
    config = {"mode": "embedded" if embedded else "standalone", "profile": profile}
    payload = json.dumps(config)
    if assembly is not None:
        payload = assembly.parameter("data:condition-context", payload, kind="data")
    return "<script>window.GUIDE_CONDITION_CONTEXT=" + payload + ";</script>"


def assets(*, embedded, profile, source, assembly=None):
    """Compose current resources from the caller's explicit resource reader."""
    return (
        "<style>"
        + source("web/pc/shell/conditions-panel.css")
        + source("web/pc/ui/presentation.css")
        + source("web/pc/ui/dialog-chrome.css")
        + "</style>"
        + context_script(embedded=embedded, profile=profile, assembly=assembly)
        + "<script>"
        + "\n".join(source(path) for path in SCRIPTS)
        + "</script>"
    )
