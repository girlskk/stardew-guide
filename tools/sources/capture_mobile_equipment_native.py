"""Capture finite native equipment pricing, level, tooltip and icon members.

Reads the matched assembly through Mono.Cecil; never starts the game. Normal
production consumes the resulting declared evidence rather than an install.
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

WORK = Path(__file__).resolve().parents[2]
MEMBERS = {
    "StardewValley.Item": {"salePrice", "sellToStorePrice"},
    "StardewValley.Object": {"salePrice", "sellToStorePrice"},
    "StardewValley.Tool": {"salePrice"},
    "StardewValley.Tools.MeleeWeapon": {
        "salePrice",
        "getItemLevel",
        "getDescription",
        "drawTooltip",
        "IsScythe",
        "defaultKnockBackForThisType",
    },
    "StardewValley.Objects.Boots": {"salePrice"},
    "StardewValley.Objects.Ring": {"salePrice", ".ctor(System.String)"},
    "StardewValley.Objects.Clothing": {"salePrice", "LoadData"},
    "StardewValley.Objects.Trinkets.Trinket": {"sellToStorePrice"},
    "StardewValley.Companions.HungryFrogCompanion": {
        "Update",
        "triggerFullnessTimer",
        "tongueReachedMonster",
    },
    "StardewValley.Projectiles.BasicProjectile": {"behaviorOnCollisionWithPlayer"},
    "StardewValley.Projectiles.DebuffingProjectile": {"behaviorOnCollisionWithPlayer"},
    **{
        "StardewValley.ItemTypeDefinitions." + kind + "DataDefinition": {
            "GetData",
            "GetSourceRect",
        }
        for kind in (
            "Weapon",
            "Object",
            "Boots",
            "Hat",
            "Shirt",
            "Pants",
            "Trinket",
            "Tool",
        )
    },
    "StardewValley.Game1": {
        "getSourceRectForStandardTileSheet",
        "getSquareSourceRectForNonStandardTileSheet",
    },
}
for _kind in ("Boots", "Hat"):
    MEMBERS["StardewValley.ItemTypeDefinitions." + _kind + "DataDefinition"].add(
        "GetSpriteIndex"
    )


def capture(game_root, output, *, extend=False):
    game_root, output = Path(game_root).resolve(), Path(output).resolve()
    staging = (WORK / ".build").resolve()
    if output == staging or not output.is_relative_to(staging):
        raise ValueError(
            "Finite evidence capture belongs below .build; import explicitly into the public library"
        )
    sys.path.insert(0, str(WORK / ".build/dependencies/pylibs"))
    import pythonnet

    if pythonnet.get_runtime_info() is None:
        pythonnet.load("coreclr")
    import clr

    clr.AddReference(str(game_root / "smapi-internal/Mono.Cecil.dll"))
    from Mono.Cecil import AssemblyDefinition

    assembly = AssemblyDefinition.ReadAssembly(str(game_root / "Stardew Valley.dll"))
    try:
        version = str(assembly.Name.Version)
        if version != "1.6.15.24356":
            raise ValueError("Current 1.6.15.24356 native equipment evidence required")
        methods = []
        for type_name, names in MEMBERS.items():
            native = next(
                row
                for row in assembly.MainModule.Types
                if str(row.FullName) == type_name
            )
            for name in sorted(names):
                selected = [
                    row
                    for row in native.Methods
                    if row.HasBody
                    and (
                        str(row.FullName).endswith("::" + name)
                        if "(" in name
                        else str(row.Name) == name
                    )
                ]
                if len(selected) != 1:
                    raise ValueError(
                        "Expected one finite native member: " + type_name + "::" + name
                    )
                method = selected[0]
                methods.append(
                    dict(
                        signature=str(method.FullName),
                        locals=[
                            dict(index=int(row.Index), type=str(row.VariableType))
                            for row in method.Body.Variables
                        ],
                        instructions=[
                            dict(
                                offset=int(row.Offset),
                                opcode=str(row.OpCode),
                                operand=(
                                    [str(target) for target in row.Operand]
                                    if str(row.OpCode) == "switch"
                                    else str(row.Operand)
                                    if row.Operand is not None
                                    else None
                                ),
                            )
                            for row in method.Body.Instructions
                        ],
                    )
                )
        document = dict(
            schemaVersion=1,
            id="equipment.native",
            gameVersion=version,
            source=dict(
                id="StardewValley",
                assembly="Stardew Valley.dll",
                capturedFrom=str(game_root),
                capturedAt=datetime.now(timezone.utc).isoformat(),
                captureMethod="Complete finite native member IL through Mono.Cecil; game not executed",
                snapshotUpgraded=False,
            ),
            consumers=[
                "pipeline/src/stardew_guide/data/mobile_equipment.py",
                "pipeline/src/stardew_guide/domain/combat/equipment_values.py",
                "tools/sources/collect_mobile_equipment_icons.py",
            ],
            purpose="Native base equipment level, sale, tooltip display, item sprite "
            "rectangles and trinket behavior",
            methods=methods,
        )
    finally:
        assembly.Dispose()
    if extend:
        original = json.loads(output.read_text("utf8"))
        by_signature = {row["signature"]: row for row in methods}
        if (
            original["id"] != document["id"]
            or original["gameVersion"] != version
            or any(
                by_signature.get(row["signature"]) != row for row in original["methods"]
            )
        ):
            raise ValueError(
                "Extending equipment evidence must preserve every existing member and version"
            )
        existing = {row["signature"] for row in original["methods"]}
        document = {
            **original,
            "purpose": document["purpose"],
            "methods": [
                *original["methods"],
                *(row for row in methods if row["signature"] not in existing),
            ],
        }
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(
        json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf8"
    )
    print(
        json.dumps(
            dict(
                path=str(output),
                methods=len(methods),
                instructions=sum(len(row["instructions"]) for row in methods),
                version=version,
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
    parser.add_argument(
        "--extend",
        action="store_true",
        help="Preserve the existing source metadata and verified members",
    )
    args = parser.parse_args()
    capture(args.game_root.resolve(), args.output.resolve(), extend=args.extend)
