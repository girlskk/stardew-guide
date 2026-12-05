"""渲染共用的全局设置组件及其显式资源。

本模块属于资源适配层。根据声明的场景和模式生成现行条件资源
和独立报告的设置组件，页面模板直接放置这些片段。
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
    # 外壳与产物检查共用完全相同的启动代码前缀。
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
    """由调用方提供明确的资源读取器，据此组装当前资源。"""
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
