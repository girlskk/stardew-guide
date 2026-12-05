"""Capture finite current spell-positioning and custom-skill book IL.

The game is not run. Captures belong to explicit .build staging and are merged
through import_public_evidence.py into the public native-member store.
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

WORK = Path(__file__).resolve().parents[2]
GAME_VERSION = "1.6.15.24356"
SCOPES = {
    "positioning": {
        "id": "combat.skill-experience.positioning",
        "modId": "KCC.SnS",
        "version": "2.3.10",
        "assemblyVersion": "2.3.9.0",
        "assembly": "Mods/Sword & Sorcery/[SMAPI] Sword & Sorcery/SwordAndSorcerySMAPI.dll",
        "members": {
            "SwordAndSorcerySMAPI.ModSnS": ("Input_ButtonPressed",),
            "SwordAndSorcerySMAPI.Framework.Abilities.Spells": (
                "CastSpellWithPosition",
            ),
            "SwordAndSorcerySMAPI.Framework.Abilities.Spells/PositioningAbil": (
                ".ctor",
                "get_XP",
            ),
        },
        "purpose": "Position confirmation, cancellation and experience multiplier "
        "for native positioned spells",
    },
    "read-book": {
        "id": "combat.skill-experience.read-book",
        "modId": "spacechase0.SpaceCore",
        "version": "1.28.4",
        "assemblyVersion": "1.28.4.0",
        "assembly": "Mods/SpaceCore/SpaceCore.dll",
        "members": {
            "SpaceCore.Patches.ReadBookPatcher": ("Apply", "Before_ReadBook"),
            "SpaceCore.Patches.ReadBookPatcher/<>c": ("<Before_ReadBook>b__1_0",),
        },
        "purpose": "Native custom-skill book experience and Book Of Stars visibility requirement",
    },
}


def validate_source_versions(game_version, manifest, definition):
    if game_version != GAME_VERSION:
        raise ValueError("Current declared native game file version required")
    if (
        manifest.get("UniqueID") != definition["modId"]
        or manifest.get("Version") != definition["version"]
    ):
        raise ValueError(
            "Current declared native mod identity and manifest version required"
        )


def capture(game_root, scope, output):
    game_root, output = Path(game_root).resolve(), Path(output).resolve()
    staging = (WORK / ".build").resolve()
    if output == staging or not output.is_relative_to(staging):
        raise ValueError("Finite native evidence capture belongs below .build")
    definition = SCOPES[scope]
    sys.path.insert(0, str(WORK / ".build/dependencies/pylibs"))
    import pythonnet

    if pythonnet.get_runtime_info() is None:
        pythonnet.load("coreclr")
    import clr

    clr.AddReference(str(game_root / "smapi-internal/Mono.Cecil.dll"))
    from Mono.Cecil import AssemblyDefinition
    from System.Diagnostics import FileVersionInfo

    game_version = str(
        FileVersionInfo.GetVersionInfo(
            str(game_root / "Stardew Valley.dll")
        ).FileVersion
    )
    sys.path.insert(0, str(WORK / "pipeline/src"))
    from stardew_guide.data.source_json import read_source_json

    manifest = read_source_json(
        (game_root / definition["assembly"]).parent / "manifest.json"
    )
    validate_source_versions(game_version, manifest, definition)
    assembly = AssemblyDefinition.ReadAssembly(str(game_root / definition["assembly"]))
    try:
        if str(assembly.Name.Version) != definition["assemblyVersion"]:
            raise ValueError("Current declared native assembly version required")

        def types(root):
            yield root
            for nested in root.NestedTypes:
                yield from types(nested)

        all_types = {
            str(row.FullName): row
            for root in assembly.MainModule.Types
            for row in types(root)
        }
        members = []
        for typename, names in definition["members"].items():
            for name in names:
                methods = [
                    method
                    for method in all_types[typename].Methods
                    if str(method.Name) == name and method.HasBody
                ]
                if len(methods) != 1:
                    raise ValueError(
                        "One complete declared native member required: "
                        + typename
                        + "::"
                        + name
                    )
                method = methods[0]
                members.append(
                    dict(
                        id=typename + "::" + name,
                        declaringType=typename,
                        name=name,
                        signature=str(method.FullName),
                        instructions=[
                            dict(
                                offset=int(row.Offset),
                                opcode=str(row.OpCode),
                                operand=str(row.Operand)
                                if row.Operand is not None
                                else None,
                            )
                            for row in method.Body.Instructions
                        ],
                    )
                )
        document = dict(
            schemaVersion=1,
            id=definition["id"],
            gameVersion=GAME_VERSION,
            source=dict(
                id=definition["modId"],
                version=definition["version"],
                assemblyVersion=definition["assemblyVersion"],
                assembly=definition["assembly"],
                capturedAt=datetime.now(timezone.utc).isoformat(),
                capturedFrom=str(game_root),
                captureMethod="Complete finite native IL using installed SMAPI Mono.Cecil; game not executed",
                snapshotUpgraded=False,
            ),
            consumers=["pipeline/src/stardew_guide/data/combat_rules.py"],
            purpose=definition["purpose"],
            methods=members,
        )
    finally:
        assembly.Dispose()
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(
        json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf8"
    )
    return dict(id=definition["id"], output=str(output), members=len(members))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game-root", type=Path, required=True)
    parser.add_argument("--scope", choices=SCOPES, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    print(
        json.dumps(capture(args.game_root, args.scope, args.output), ensure_ascii=False)
    )
