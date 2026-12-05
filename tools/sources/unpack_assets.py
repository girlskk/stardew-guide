"""Explicit XNB collection into build staging; never imported by product code.

Input: a game installation and one declared asset list.
Output: JSON files in an explicitly chosen .build collection directory.
Dependencies: stdlib, lazily loaded pythonnet/CLR and the selected game assemblies.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

WORK = Path(__file__).resolve().parents[2]
STAGING = WORK / ".build"


def parse_arguments(assets: tuple[str, ...], description: str):
    parser = argparse.ArgumentParser(description=description)
    parser.add_argument(
        "--game-root",
        type=Path,
        required=True,
        help="Game installation containing Content and game assemblies.",
    )
    parser.add_argument(
        "--output",
        type=Path,
        required=True,
        help="Collection directory beneath .build; relative paths use cwd.",
    )
    args = parser.parse_args()
    args.game_root = args.game_root.resolve()
    args.output = args.output.resolve()
    if (
        not args.output.is_relative_to(STAGING.resolve())
        or args.output == STAGING.resolve()
    ):
        parser.error(
            "--output must be a collection directory beneath .build; "
            "Source and immutable data_sources are not collection destinations"
        )
    if args.output.exists() and not args.output.is_dir():
        parser.error(f"--output is not a directory: {args.output}")
    required = [
        args.game_root / "Content",
        *(
            args.game_root / (name + ".dll")
            for name in ("MonoGame.Framework", "StardewValley.GameData")
        ),
        *(args.game_root / "Content" / (name + ".xnb") for name in assets),
    ]
    missing = [
        str(path)
        for path in required
        if not (path.is_dir() if path == args.game_root / "Content" else path.is_file())
    ]
    if missing:
        parser.error("Missing game collection inputs: " + ", ".join(missing))
    occupied = [
        str(args.output / (name.replace("/", "_") + ".json"))
        for name in assets
        if (args.output / (name.replace("/", "_") + ".json")).exists()
    ]
    if occupied:
        parser.error(
            "Collection assets already exist; choose another --output: "
            + ", ".join(occupied)
        )
    return args


def collect_assets(game_root: Path, output: Path, assets: tuple[str, ...]):
    # Argument and filesystem validation have completed before loading the runtime.
    sys.path.insert(0, str(WORK / ".build/dependencies/pylibs"))
    from pythonnet import load

    load("coreclr")
    import clr

    sys.path.append(str(game_root))
    for name in ("MonoGame.Framework", "StardewValley.GameData"):
        clr.AddReference(str(game_root / (name + ".dll")))
    clr.AddReference("System.Text.Json")
    from Microsoft.Xna.Framework import GameServiceContainer
    from Microsoft.Xna.Framework.Content import ContentManager
    from System import Object
    from System.Text.Json import JsonSerializer, JsonSerializerOptions

    options = JsonSerializerOptions()
    options.IncludeFields = True
    options.WriteIndented = True
    content = ContentManager(GameServiceContainer(), str(game_root / "Content"))
    try:
        output.mkdir(parents=True, exist_ok=True)
        for name in assets:
            obj = content.Load[Object](name)
            raw = str(JsonSerializer.Serialize(obj, obj.GetType(), options))
            json.loads(raw)
            target = output / (name.replace("/", "_") + ".json")
            with target.open("x", encoding="utf8") as stream:
                stream.write(raw)
            print(name, len(raw), flush=True)
    finally:
        content.Dispose()


def main(assets: tuple[str, ...], description: str):
    args = parse_arguments(assets, description)
    try:
        collect_assets(args.game_root, args.output, assets)
    except Exception as exc:
        print(
            f"Collection failed: {exc}. Any partial output remains staging evidence only: "
            f"{args.output}",
            file=sys.stderr,
        )
        return 1
    return 0
