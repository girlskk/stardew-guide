"""Capture finite native device acquisition members, without executing the game.

Maintenance only. Uses the installed SMAPI Cecil reader and the existing
pythonnet dependency. Output is versioned evidence consumed by device acquisition.
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

WORK = Path(__file__).resolve().parents[2]
REQUESTS = {
    "StardewValley.Farm": ("checkAction", "grandpaStatueCallback"),
    "StardewValley.Game1": ("UpdateFarmPerfection",),
    "StardewValley.Game1/<>c": ("<UpdateFarmPerfection>b__786_0",),
    "StardewValley.GameLocation": ("ShowQiCat",),
    "StardewValley.Locations.FarmCave": ("setUpMushroomHouse",),
    "StardewValley.Locations.Woods": (
        "GetLostItemsShopInventory",
        "ResetLostItemsShop",
    ),
    "StardewValley.Locations.Woods/<>c__DisplayClass10_0": (
        "<ResetLostItemsShop>b__0",
    ),
    "StardewValley.Event/DefaultCommands": ("ItemAboveHead", "AwardFestivalPrize"),
    "StardewValley.Farmer": ("OnItemReceived", "GetUnmodifiedSkillLevel"),
    "StardewValley.Locations.FarmHouse": ("setMapForUpgradeLevel",),
    "StardewValley.Menus.MasteryTrackerMenu": (
        ".ctor",
        "receiveLeftClick",
        "claimReward",
    ),
    "StardewValley.Internal.ShopBuilder": ("GetBasePrice",),
    "StardewValley.Locations.IslandFieldOffice": (
        "resetLocalState",
        "answerDialogueAction",
        "_StartFinaleEvent",
    ),
}
REQUESTS["StardewValley.Event/DefaultCommands"] += ("AddCraftingRecipe",)


def capture(game_root, output, assets_root):
    game_root, output = Path(game_root).resolve(), Path(output).resolve()
    staging = (WORK / ".build").resolve()
    if output == staging or not output.is_relative_to(staging):
        raise ValueError(
            "Finite evidence capture belongs below .build; import explicitly into the public library"
        )
    assets_root = Path(assets_root).resolve()
    if not assets_root.is_relative_to(staging):
        raise ValueError("Explicit native asset input staging below .build required")
    sys.path.insert(0, str(WORK / ".build/dependencies/pylibs"))
    import pythonnet

    if pythonnet.get_runtime_info() is None:
        pythonnet.load("coreclr")
    import clr

    clr.AddReference(str(game_root / "smapi-internal/Mono.Cecil.dll"))
    from Mono.Cecil import AssemblyDefinition

    def types(rows):
        for row in rows:
            yield row
            yield from types(row.NestedTypes)

    assembly = AssemblyDefinition.ReadAssembly(str(game_root / "Stardew Valley.dll"))
    try:
        version = str(assembly.Name.Version)
        if version != "1.6.15.24356":
            raise ValueError(
                "This finite capture requires the current 1.6.15.24356 evidence version"
            )
        methods, fields = [], {}
        for native_type in types(assembly.MainModule.Types):
            name = str(native_type.FullName)
            for method in native_type.Methods:
                if (
                    name not in REQUESTS
                    or str(method.Name) not in REQUESTS[name]
                    or not method.HasBody
                ):
                    continue
                for row in method.Body.Instructions:
                    if str(row.OpCode) == "ldtoken" and hasattr(row.Operand, "Resolve"):
                        definition = row.Operand.Resolve()
                        if hasattr(definition, "InitialValue") and len(
                            definition.InitialValue
                        ):
                            fields[str(row.Operand)] = list(
                                bytes(definition.InitialValue)
                            )

                def operand(row):
                    if row.Operand is None:
                        return None
                    if str(row.OpCode) == "switch":
                        return ", ".join(str(target) for target in row.Operand)
                    return str(row.Operand)

                methods.append(
                    dict(
                        id=name + "::" + str(method.Name),
                        declaringType=name,
                        name=str(method.Name),
                        signature=str(method.FullName),
                        instructions=[
                            dict(
                                offset=int(row.Offset),
                                opcode=str(row.OpCode),
                                operand=operand(row),
                            )
                            for row in method.Body.Instructions
                        ],
                    )
                )
        expected = {
            name + "::" + method for name, names in REQUESTS.items() for method in names
        }
        if {row["id"] for row in methods} != expected:
            raise ValueError("Finite equipment semantic method set differs")
    finally:
        assembly.Dispose()
    output.mkdir(parents=True, exist_ok=True)
    document = dict(
        schemaVersion=1,
        id="equipment.acquisition.semantic",
        assemblyVersion=version,
        methods=methods,
        referencedFieldInitialBytes=fields,
    )
    manifest = dict(
        schemaVersion=1,
        packageId="device-acquisition",
        source=dict(
            id="StardewValley",
            version=version,
            assembly="Stardew Valley.dll",
            capturedFrom=str(game_root),
            capturedAt=datetime.now(timezone.utc).isoformat(),
            method="Finite complete native method IL using installed SMAPI Mono.Cecil; game not executed",
            snapshotUpgraded=False,
        ),
        entries=[
            dict(
                id=document["id"],
                path="semantic-rules.json",
                format="native-method-il-json",
                consumer="pipeline/src/stardew_guide/data/device_acquisition.py",
                methods=sorted(expected),
                purpose="Native device rewards, recipe learning, mastery and "
                "house/field-office completion, shop price fallback and "
                "lost-item eligibility",
            )
        ],
    )
    for asset in (
        "Data/LostItemsShop",
        "Data/Events/Town",
        "Data/Events/Farm",
        "Strings/Locations",
    ):
        filename = asset.replace("/", "_") + ".json"
        raw = (assets_root / filename).read_bytes()
        json.loads(raw)
        (output / filename).write_bytes(raw)
        manifest["entries"].append(
            dict(
                id=asset,
                path=filename,
                format="native-asset-json",
                consumer="pipeline/src/stardew_guide/data/device_acquisition.py",
                purpose="Current-version native reward and lost-item asset",
                capturedBy="tools/sources/unpack_assets.py",
                capturedFrom=asset + ".xnb",
            )
        )
    for filename, value in [
        ("semantic-rules.json", document),
        ("manifest.json", manifest),
    ]:
        (output / filename).write_text(
            json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
    print(json.dumps(dict(package=str(output), version=version, methods=len(methods))))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game-root", type=Path, required=True)
    parser.add_argument(
        "--output",
        type=Path,
        required=True,
        help="Explicit capture staging below .build; import verified evidence separately",
    )
    parser.add_argument(
        "--assets-root",
        type=Path,
        required=True,
        help="Explicit same-version staging from unpack_assets.collect_assets "
        "for the four declared assets",
    )
    options = parser.parse_args()
    capture(
        options.game_root.resolve(),
        options.output.resolve(),
        options.assets_root.resolve(),
    )
