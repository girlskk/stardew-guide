"""打包已完整渲染的场景页面及其显式元数据。

打包层直接使用 render_profile.py 生成的 rendered-profile.json。
规则生成、来源筛选、领域 JSON 提取和 HTML 列查找均不属于此阶段。
"""

import json
from pathlib import Path

from stardew_guide.render.page_assembly import expand_assembly

W = Path.cwd()


def compose(rendered):
    if not isinstance(rendered, dict) or set(rendered) != {
        "provenance",
        "contentPacks",
        "pages",
        "assemblies",
    }:
        raise ValueError("Invalid rendered profile fields")
    pages = rendered["pages"]
    if not isinstance(pages, dict) or set(pages) != {
        "planting",
        "processing",
        "fish",
        "animals",
        "cooking",
        "combat",
    }:
        raise ValueError("Rendered profile must contain all six complete views")
    if not all(
        isinstance(page, str) and "<html" in page and "</html>" in page
        for page in pages.values()
    ):
        raise ValueError("Rendered profile contains an incomplete page")
    assemblies = rendered.get("assemblies")
    if not isinstance(assemblies, dict) or set(assemblies) != set(pages):
        raise ValueError("Rendered profile must declare all six page assemblies")
    if any(expand_assembly(assemblies[kind]) != page for kind, page in pages.items()):
        raise ValueError("Rendered profile assembly differs from complete page")
    return {
        "provenance": rendered["provenance"],
        "contentPacks": rendered["contentPacks"],
        "pages": pages,
        "assemblies": assemblies,
    }


def main():
    bundle = compose(json.loads((W / "rendered-profile.json").read_text("utf8")))
    for kind, page in bundle["pages"].items():
        (W / ("unified-" + kind + ".html")).write_text(page, "utf8")
    (W / "profile-bundle.json").write_text(
        json.dumps(bundle, ensure_ascii=False), "utf8"
    )
    print(
        "Profile bundled:",
        bundle["provenance"]["environmentLabel"],
        bundle["provenance"]["scenario"],
    )


if __name__ == "__main__":
    main()
