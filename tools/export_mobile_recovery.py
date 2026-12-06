"""使用当前一对结构化配置，仅导出恢复性价比规划。"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from export_mobile import OUTPUT, WORK, read, resolve_structured_inputs, write_dataset
from stardew_guide.data.cooking_sources import load
from stardew_guide.data.mobile_artisan_codec import read_artisan_data
from stardew_guide.data.mobile_recovery import project


def export_recovery(build_root):
    sys.path.insert(0, str(WORK / ".build/dependencies/pylibs"))
    mobile = {
        name: read(OUTPUT / "data" / (name + ".json"))["profiles"]
        for name in (
            "cooking",
            "catalogue",
            "animals",
            "crops",
            "plants",
            "forage",
        )
    }
    mobile["artisan"] = read_artisan_data(OUTPUT / "data/artisan.json")["profiles"]
    profiles = {}
    for profile in ("vanilla", "modded"):
        domains = {name: data[profile] for name, data in mobile.items()}
        pc = read(build_root / profile / "work/cooking-data.json")
        identity = (
            pc["source"]["id"],
            pc["source"]["gameVersion"].replace(" build ", "."),
        )
        if any(
            (p["provenance"]["sourceId"], p["provenance"]["gameVersion"]) != identity
            or p["profile"] != profile
            for p in domains.values()
        ):
            raise ValueError("恢复补给输入来源不一致：" + profile)
        profiles[profile] = project(domains, pc, load(WORK, profile))
    write_dataset("recovery-planning", {"profiles": profiles})
    for profile, data in profiles.items():
        print(
            profile,
            len(data["rows"]),
            "recovery variants,",
            len(data["offers"]),
            "shop offers",
        )


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--build-root", type=Path, required=True)
    export_recovery(resolve_structured_inputs(cli.parse_args().build_root))
