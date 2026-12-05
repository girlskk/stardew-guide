"""Capture native fish sprites for the two current source environments.

This explicit maintenance command reuses the existing native sprite decoder. It
reads only fish identities and texture declarations from the captured source;
normal mobile builds consume the resulting evidence and never load the game.
"""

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
from public_icon_collection import merge_capture
from stardew_guide.data.guide_context import read_json
from stardew_guide.data.public_assets import asset_reference, read_asset

WORK = Path(__file__).resolve().parents[2]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game-root", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    from PIL import Image

    game = args.game_root.resolve()
    source = WORK / "data_sources/assets"
    relative_mod = Path("Stardew Valley Expanded/[CP] Stardew Valley Expanded")
    captured_mod, installed_mod = (
        source / "mods" / relative_mod,
        game / "Mods" / relative_mod,
    )
    if (
        read_json(captured_mod / "manifest.json")["Version"]
        != read_json(installed_mod / "manifest.json")["Version"]
    ):
        raise ValueError("Installed SVE must match captured source version")
    loads = {}
    for patch in read_json(captured_mod / "code/Items/Objects.json")["Changes"]:
        if patch.get("Action") == "Load" and not patch.get("When"):
            asset = patch["Target"].replace("\\", "/")
            if asset in loads:
                raise ValueError("Ambiguous SVE texture source")
            loads[asset] = patch["FromFile"]
    native = XnbTextures(game)
    profiles = {}
    for profile in ("vanilla", "modded"):
        objects = read_asset(source, "Data/Objects", content=profile != "vanilla")
        specs = specifications(
            {
                "items": [
                    {"id": "(O)" + key}
                    for key, value in objects.items()
                    if value.get("Category") == -4
                ]
            },
            objects,
        )

        def load_runtime(asset):
            try:
                path = exported_texture(game / "patch export", asset)
            except FileNotFoundError:
                if asset not in loads:
                    raise
                path = (installed_mod / loads[asset]).resolve()
                if not path.is_relative_to(installed_mod.resolve()):
                    raise ValueError("Texture is outside its declared content pack")
            with Image.open(path) as image:
                return image.convert("RGBA"), path

        profiles[profile] = collect_profile(
            profile, specs, native.read if profile == "vanilla" else load_runtime
        )
        for item_id, icon in profiles[profile]["items"].items():
            icon["sourceRefs"].append(
                asset_reference(source, "Data/Objects", content=profile != "vanilla")
                + "#"
                + item_id[3:]
            )
        print(profile, len(profiles[profile]["items"]), "captured fish sprites")
    # XNB decoding has initialized the existing .NET runtime by this point.
    from System.Diagnostics import FileVersionInfo

    game_version = str(
        FileVersionInfo.GetVersionInfo(str(game / "Stardew Valley.dll")).FileVersion
    )
    if game_version != "1.6.15.24356":
        raise ValueError(
            "Installed native textures must match the current game evidence"
        )
    merge_capture(
        args.output,
        {"game": profiles["vanilla"], "content": profiles["modded"]},
        collection_name="fish",
        captured_at=datetime.now(timezone.utc).isoformat(),
    )


if __name__ == "__main__":
    main()
