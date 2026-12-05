"""Finite same-version WildTrees asset and native plant member evidence.

The native asset and five manifest-declared authored additions are separate
facts, not a replayed Content Patcher runtime. Normal builds read this evidence.
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(
    0, str(Path(__file__).resolve().parents[2] / ".build/dependencies/pylibs")
)
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

from stardew_guide.data.content_ownership import CREATOR_PACKS
from stardew_guide.data.source_json import read_source_json

WORK = Path(__file__).resolve().parents[2]

MEMBERS = {
    "StardewValley.TerrainFeatures.Tree": {
        "GetWildTreeDataDictionary",
        "GetWildTreeSeedLookup",
        "_LoadWildTreeData",
        "ResolveTreeTypeFromSeed",
        "GetData",
        "TryGetData",
        "GetMaxSizeHere",
        "IsInSeason",
        "IsGrowthBlockedByNearbyTree",
        "dayUpdate",
        "fertilize",
        "UpdateTapperProduct",
        "TryGetTapperOutput",
        "TryGetDrop",
    },
    "StardewValley.TerrainFeatures.Bush": {"inBloom", "dayUpdate"},
}
CUSTOM = {
    "LeFauxMods.CustomBush.ModEntry": {"OnDayStarted"},
    "LeFauxMods.CustomBush.ModEntry/<>c": {
        "<OnDayStarted>b__2_0",
        "<OnDayStarted>b__2_1",
        "<OnDayStarted>b__2_2",
    },
    "LeFauxMods.CustomBush.ModEntry/<>c__DisplayClass2_1": {"<OnDayStarted>b__3"},
    "LeFauxMods.CustomBush.Services.ModApi": {"TryGetShakeOffItem", "IsInSeason"},
    "LeFauxMods.CustomBush.Services.ModApi/<>c__DisplayClass5_0": {"<IsInSeason>b__0"},
    "LeFauxMods.CustomBush.Services.ModPatches": {
        "Bush_inBloom_postfix",
        "CreateBushItem",
    },
    "LeFauxMods.CustomBush.Utilities.BushExtensions": {
        "TryGetCachedData",
        "TestCondition",
    },
}


def capture(game, output):
    game, output = Path(game).resolve(), Path(output).resolve()
    staging = (WORK / ".build").resolve()
    if output == staging or not output.is_relative_to(staging):
        raise ValueError(
            "Plant evidence capture belongs below .build; import explicitly into the public library"
        )
    custom_manifest = read_source_json(
        WORK / "data_sources/assets/mods/CustomBush/manifest.json"
    )
    if (
        read_source_json(game / "Mods/CustomBush/manifest.json")["Version"]
        != custom_manifest["Version"]
    ):
        raise ValueError(
            "CustomBush assembly must match the maintained snapshot version"
        )
    import pythonnet

    if pythonnet.get_runtime_info() is None:
        pythonnet.load("coreclr")
    import clr

    sys.path.append(str(game))
    for name in ("MonoGame.Framework", "StardewValley.GameData"):
        clr.AddReference(str(game / (name + ".dll")))
    clr.AddReference("System.Text.Json")
    clr.AddReference(str(game / "smapi-internal/Mono.Cecil.dll"))
    from Microsoft.Xna.Framework import GameServiceContainer
    from Microsoft.Xna.Framework.Content import ContentManager
    from Mono.Cecil import AssemblyDefinition
    from StardewValley.GameData.WildTrees import WildTreeData
    from System import Object
    from System.Text.Json import JsonSerializer, JsonSerializerOptions

    assembly = AssemblyDefinition.ReadAssembly(str(game / "Stardew Valley.dll"))
    version = str(assembly.Name.Version)
    if version != "1.6.15.24356":
        raise ValueError("Matched native plant version required")
    content = ContentManager(GameServiceContainer(), str(game / "Content"))
    try:
        data = content.Load[Object]("Data/WildTrees")
        options = JsonSerializerOptions()
        options.IncludeFields = True
        native = json.loads(
            str(JsonSerializer.Serialize(data, data.GetType(), options))
        )
        defaults_instance = WildTreeData()
        defaults = json.loads(
            str(
                JsonSerializer.Serialize(
                    defaults_instance, defaults_instance.GetType(), options
                )
            )
        )
    finally:
        content.Dispose()
    methods = []

    def members(source, selected, source_id):
        def all_types(rows):
            for row in rows:
                yield row
                yield from all_types(row.NestedTypes)

        for type_name, names in selected.items():
            owner = next(
                t
                for t in all_types(source.MainModule.Types)
                if str(t.FullName) == type_name
            )
            for name in sorted(names):
                found = [m for m in owner.Methods if str(m.Name) == name and m.HasBody]
                if len(found) != 1:
                    raise ValueError(
                        "Finite plant member ambiguous: " + type_name + "::" + name
                    )
                method = found[0]
                methods.append(
                    dict(
                        source=source_id,
                        signature=str(method.FullName),
                        locals=[
                            dict(index=int(v.Index), type=str(v.VariableType))
                            for v in method.Body.Variables
                        ],
                        instructions=[
                            dict(
                                offset=int(i.Offset),
                                opcode=str(i.OpCode),
                                operand=[str(t) for t in i.Operand]
                                if str(i.OpCode) == "switch"
                                else str(i.Operand)
                                if i.Operand is not None
                                else None,
                            )
                            for i in method.Body.Instructions
                        ],
                    )
                )

    try:
        members(assembly, MEMBERS, "StardewValley")
    finally:
        assembly.Dispose()
    custom = AssemblyDefinition.ReadAssembly(
        str(game / "Mods/CustomBush/CustomBush.dll")
    )
    try:
        members(custom, CUSTOM, "CustomBush")
    finally:
        custom.Dispose()
    root = WORK / "data_sources/assets"
    decl = read_source_json(root / "manifest.json")
    files = decl["files"]
    supplements = []
    for relative in files:
        if not relative.startswith("mods/") or not relative.lower().endswith(
            "wildtrees.json"
        ):
            continue
        path = root / relative
        containers = []
        for parent in path.parents:
            if parent == root:
                break
            manifest = parent / "manifest.json"
            if manifest.relative_to(root).as_posix() in files:
                containers.append((parent, read_source_json(manifest)))
                break
        if len(containers) != 1:
            raise ValueError("Manifest-selected tree content owner required")
        folder, owner = containers[0]
        installed = game / "Mods" / folder.relative_to(root / "mods") / "manifest.json"
        if read_source_json(installed)["Version"] != owner["Version"]:
            raise ValueError("Tree content version differs")
        for patch in read_source_json(path).get("Changes", []):
            if patch.get("Target") != "Data/WildTrees":
                continue
            if patch.get("TargetField"):
                raise ValueError("Finite additions require complete definitions")
            for native_id, definition in (patch.get("Entries") or {}).items():
                supplements.append(
                    dict(
                        nativeId=native_id,
                        definition=definition,
                        contentPack=CREATOR_PACKS[owner["UniqueID"].casefold()],
                        when=patch.get("When") or {},
                        sourceRefs=["public-data:" + relative],
                    )
                )
    if len(supplements) != 5:
        raise ValueError("Expected five declared native wild-tree additions")
    document = dict(
        schemaVersion=1,
        id="plants.native",
        gameVersion=version,
        modVersions={"CustomBush": custom_manifest["Version"]},
        capturedAt=datetime.now(timezone.utc).isoformat(),
        capturedFrom=str(game),
        consumers=[
            "pipeline/src/stardew_guide/data/mobile_plants.py",
            "tools/sources/collect_mobile_plants_icons.py",
        ],
        scope="Native Data/WildTrees plus five separately declared complete "
        "authored additions; not a merged runtime or arbitrary CP replay",
        vanilla=native,
        defaults=defaults,
        supplements=supplements,
        methods=methods,
    )
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("w", encoding="utf8") as stream:
        json.dump(document, stream, ensure_ascii=False, indent=2)
    print(
        json.dumps(
            dict(
                path=str(output),
                nativeTrees=len(native),
                supplements=len(supplements),
                members=len(methods),
                instructions=sum(len(m["instructions"]) for m in methods),
            )
        )
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game-root", type=Path, required=True)
    parser.add_argument(
        "--output",
        type=Path,
        required=True,
        help="Explicit capture staging below .build; import verified evidence separately",
    )
    args = parser.parse_args()
    capture(args.game_root.resolve(), args.output.resolve())
