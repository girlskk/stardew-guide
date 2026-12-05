"""Finite real native sprites for the independent plants package consumers."""

from __future__ import annotations

import argparse
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(
    0, str(Path(__file__).resolve().parents[2] / ".build/dependencies/pylibs")
)
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

from collect_cooking_icons import (
    XnbTextures,
    collect_profile,
    exported_texture,
    specifications,
)
from collect_mobile_equipment_icons import declared_textures
from public_icon_collection import merge_capture
from stardew_guide.data.cooking_sources import load
from stardew_guide.data.mobile_plants import icon_objects
from stardew_guide.data.public_assets import asset_reference, read_asset

WORK = Path(__file__).resolve().parents[2]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game-root", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    from PIL import Image

    game = args.game_root.resolve()
    sources = {p: load(WORK, p) for p in ("vanilla", "modded")}
    specs = {}
    if not args.output.resolve().is_relative_to((WORK / "data_sources").resolve()):
        raise ValueError("Plant icon evidence belongs below data_sources")
    for profile, source in sources.items():
        asset_root = WORK / "data_sources/assets"
        extracted = dict(
            trees=read_asset(
                asset_root, "Data/FruitTrees", content=profile != "vanilla"
            ),
            bushes={}
            if profile == "vanilla"
            else read_asset(asset_root, "furyx639.CustomBush/Data", content=True),
            crops=read_asset(asset_root, "Data/Crops", content=profile != "vanilla"),
            extras={}
            if profile == "vanilla"
            else read_asset(
                asset_root, "spacechase0.SpaceCore/CropExtensionData", content=True
            ),
        )
        wanted = icon_objects(
            source_root=WORK, profile=profile, sources=source, extracted=extracted
        )
        specs[profile] = specifications(
            dict(items=[dict(id=item) for item in sorted(wanted)]),
            source["assets"]["Data/Objects"],
        )
    loads, edits = declared_textures(
        game, {row["sourceTexture"] for row in specs["modded"].values()}
    )
    native = XnbTextures(game)

    def runtime(asset):
        try:
            path = exported_texture(game / "patch export", asset)
        except FileNotFoundError:
            candidates = {path for path in loads.get(asset, set()) if path.is_file()}
            if len(candidates) != 1 or asset in edits:
                raise ValueError("Missing final plants texture export: " + asset)
            path = next(iter(candidates))
        with Image.open(path) as value:
            return value.convert("RGBA"), path

    profiles = {}
    for profile in ("vanilla", "modded"):
        profiles[profile] = collect_profile(
            profile, specs[profile], native.read if profile == "vanilla" else runtime
        )
        for item, entry in profiles[profile]["items"].items():
            entry["sourceRefs"].append(
                asset_reference(
                    WORK / "data_sources/assets",
                    "Data/Objects",
                    content=profile != "vanilla",
                )
                + "#"
                + item[3:]
            )
        print(
            profile, len(profiles[profile]["items"]), "native plants icons", flush=True
        )
    from System.Diagnostics import FileVersionInfo

    version = str(
        FileVersionInfo.GetVersionInfo(str(game / "Stardew Valley.dll")).FileVersion
    )
    if version != "1.6.15.24356":
        raise ValueError("Matched plant sprite version required")
    merge_capture(
        args.output,
        {"game": profiles["vanilla"], "content": profiles["modded"]},
        collection_name="plants",
        captured_at=datetime.now(timezone.utc).isoformat(),
    )


if __name__ == "__main__":
    main()
