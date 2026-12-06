"""生成 PC 页面、料理与手机规划所需的同场景种植事实。"""

import json
import sys
from pathlib import Path

from pipeline.data.guide_context import IS_VANILLA, PROFILE, SOURCE_W, asset
from pipeline.data.planting_facts import build


def main():
    work = Path.cwd()
    sys.path.insert(0, str(work / ".build/dependencies/pylibs"))
    from pipeline.data.native_content import load_native_content

    data = json.loads((work / "results.json").read_text("utf8"))
    extracted = json.loads((work / "extracted.json").read_text("utf8"))
    localizer = load_native_content(SOURCE_W, PROFILE)["localizer"]
    facts = build(
        data,
        extracted,
        read_asset=asset,
        localize=localizer.resolve,
        is_vanilla=IS_VANILLA,
    )
    (work / "planting-facts.json").write_text(
        json.dumps(facts, ensure_ascii=False), encoding="utf8"
    )


if __name__ == "__main__":
    main()
