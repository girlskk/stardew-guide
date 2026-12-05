"""Capture the finite installed FTM forage members used by mobile adaptation."""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

WORK = Path(__file__).resolve().parents[2]


def capture(game_root, output):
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

    game = AssemblyDefinition.ReadAssembly(str(game_root / "Stardew Valley.dll"))
    try:
        version = str(game.Name.Version)
    finally:
        game.Dispose()
    if version != "1.6.15.24356":
        raise ValueError("Current native game version required")
    folder = game_root / "Mods/FarmTypeManager"
    manifest = json.loads((folder / "manifest.json").read_text(encoding="utf-8-sig"))
    if (
        manifest["Version"] != "1.26.1"
        or manifest["UniqueID"] != "Esca.FarmTypeManager"
    ):
        raise ValueError("Current captured FTM version required")
    assembly = AssemblyDefinition.ReadAssembly(str(folder / "FarmTypeManager.dll"))
    try:
        entry = next(
            row
            for row in assembly.MainModule.Types
            if str(row.FullName) == "FarmTypeManager.ModEntry"
        )
        native = next(row for row in entry.NestedTypes if str(row.Name) == "Utility")
        methods = [
            row
            for row in native.Methods
            if str(row.Name) in {"SpawnForage", "CanBePickedUp"} and row.HasBody
        ]
        if len(methods) != 3:
            raise ValueError("Expected the three finite FTM forage methods")
        document = dict(
            schemaVersion=1,
            id="forage.ftm",
            gameVersion=version,
            modVersion="1.26.1",
            source=dict(
                id="Esca.FarmTypeManager",
                assembly="FarmTypeManager.dll",
                capturedFrom=str(folder),
                capturedAt=datetime.now(timezone.utc).isoformat(),
                captureMethod="Complete native member IL using Mono.Cecil; game not executed",
                snapshotUpgraded=False,
            ),
            consumers=["pipeline/src/stardew_guide/data/mobile_forage_sources.py"],
            purpose="Prove ordinary forage pickup capability, IsSpawnedObject and config pickup rejection",
            methods=[
                dict(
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
                for method in methods
            ],
        )
    finally:
        assembly.Dispose()
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(
        json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf8"
    )
    print(
        json.dumps(
            dict(
                path=str(output),
                methods=len(document["methods"]),
                instructions=sum(
                    len(row["instructions"]) for row in document["methods"]
                ),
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
