"""Collect explicitly requested cooking evidence; normal builds never collect.

Inputs: an installed game, Content Patcher exports and a new package directory.
Output: versioned raw assets, scoped patch/i18n evidence and a schema1 manifest.
No previous package is modified and no file hashes or backups are generated.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
from datetime import datetime, timezone
from pathlib import Path

from unpack_assets import collect_assets

ASSETS = (
    "Data/Objects",
    "Data/CookingRecipes",
    "Data/Buffs",
    "Data/Shops",
    "Data/TV/CookingChannel",
    "Data/TV/CookingChannel.zh-CN",
    "Data/mail",
    "Strings/Objects.zh-CN",
    "Strings/StringsFromCSFiles.zh-CN",
    "Strings/1_6_Strings.zh-CN",
    "Strings/UI.zh-CN",
)
RUNTIME = (
    "Data_Objects.json",
    "Data_CookingRecipes.json",
    "Data_Buffs.json",
    "Data_Shops.json",
    "spacechase0.SpaceCore_CookingRecipeOverrides.json",
    "spacechase0.SpaceCore_ObjectExtensionData.json",
)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game-root", type=Path, required=True)
    parser.add_argument("--export-root", type=Path, required=True)
    parser.add_argument("--staging", type=Path, required=True)
    parser.add_argument("--package", type=Path, required=True)
    parser.add_argument(
        "--resume-incomplete",
        action="store_true",
        help="Resume this collector only when no manifest was completed.",
    )
    args = parser.parse_args()
    work = Path(__file__).resolve().parents[2]
    staging, package = args.staging.resolve(), args.package.resolve()
    if not staging.is_relative_to((work / ".build").resolve()) or (
        staging.exists() and not args.resume_incomplete
    ):
        parser.error("--staging must be a new directory beneath .build")
    if (
        not package.is_relative_to((work / ".build/source-capture").resolve())
        or package.exists()
        and not args.resume_incomplete
        or (package / "manifest.json").exists()
    ):
        parser.error("--package must be a new directory beneath .build/source-capture")
    for name in RUNTIME:
        if not (args.export_root / name).is_file():
            parser.error("Missing explicit runtime export: " + name)
    if not args.resume_incomplete:
        collect_assets(args.game_root.resolve(), staging, ASSETS)
    elif any(
        not (staging / (name.replace("/", "_") + ".json")).is_file() for name in ASSETS
    ):
        parser.error(
            "Incomplete staging: resume does not silently recollect vanilla inputs"
        )
    package.mkdir(parents=True, exist_ok=args.resume_incomplete)
    entries = []

    def copy(source, relative, asset_id, profile, purpose):
        target = package / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        if target.exists():
            if not args.resume_incomplete or target.read_bytes() != source.read_bytes():
                raise ValueError("Occupied collection target differs: " + str(target))
        else:
            shutil.copyfile(source, target)
        entries.append(
            dict(
                id=asset_id,
                path=relative,
                profile=profile,
                purpose=purpose,
                capturedFrom=str(source.resolve()),
            )
        )

    for name in ASSETS:
        filename = name.replace("/", "_") + ".json"
        copy(
            staging / filename,
            "vanilla/" + filename,
            name,
            "vanilla",
            "Unmodified game data and Chinese localization for cooking",
        )
    for filename in RUNTIME:
        asset_id = (
            filename[:-5].replace("_", "/", 1)
            if filename.startswith("Data_")
            else {
                "spacechase0.SpaceCore_CookingRecipeOverrides.json": "spacechase0.SpaceCore/CookingRecipeOverrides",
                "spacechase0.SpaceCore_ObjectExtensionData.json": "spacechase0.SpaceCore/ObjectExtensionData",
            }[filename]
        )
        copy(
            args.export_root / filename,
            "runtime/" + filename,
            asset_id,
            "modded",
            "Merged Content Patcher asset exported by the user",
        )
    # Raw scoped sources are read by the recipe-learning and conditional-source
    # adapter. They are not replayed as an installed-mod emulator.
    mods = args.game_root / "Mods"
    targets = re.compile(
        r"CookingRecipes|CookingRecipeOverrides|ObjectExtensionData|"
        r"Data[/\\]mail|Data[/\\]TV|cookingRecipe|"
        r"MarkCookingRecipeKnown|LearnRecipe|"
        r"Data[/\\]Shops|Data[/\\]TriggerActions|Data[/\\]Events|ExtraOutputs",
        re.I,
    )
    for path in sorted(mods.rglob("*.json")):
        relative = path.relative_to(mods)
        if any(
            part.lower() in {"cache", ".git", "obj", "bin"} for part in relative.parts
        ):
            continue
        raw_bytes = path.read_bytes()
        raw = raw_bytes.decode(
            "utf-16"
            if raw_bytes.startswith((b"\xff\xfe", b"\xfe\xff"))
            else "utf-8-sig"
        )
        if (
            path.name.lower() not in {"manifest.json", "config.json"}
            and "i18n" not in {p.lower() for p in relative.parts}
            and not targets.search(raw)
        ):
            continue
        if "i18n" in {p.lower() for p in relative.parts}:
            tail = str(relative).replace("\\", "/").split("/i18n/", 1)[-1].lower()
            if not (tail.startswith(("zh.", "zh/", "zh-cn.", "default.", "default/"))):
                continue
        copy(
            path,
            "mods/" + relative.as_posix(),
            "mod:" + relative.as_posix(),
            "modded",
            "Scoped Chinese/configuration and recipe-learning source",
        )
    identity = dict(
        schemaVersion=1,
        packageId=package.name,
        gameVersion="1.6.15 build 24356",
        capturedAt=datetime.now(timezone.utc).isoformat(),
        runtimeContext="User-exported assets; reader save is never required",
        language="zh-CN",
        entries=entries,
        limitations=[
            "Runtime exports reflect the installed configuration; "
            "conditional raw sources are retained explicitly."
        ],
    )
    (package / "manifest.json").write_text(
        json.dumps(identity, ensure_ascii=False, indent=2), "utf8"
    )
    print("Cooking evidence package:", package, "entries:", len(entries))


if __name__ == "__main__":
    main()
