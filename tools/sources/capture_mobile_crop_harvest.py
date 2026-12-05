"""Capture one complete current native Crop.harvest IL member, game not run."""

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

    assembly = AssemblyDefinition.ReadAssembly(str(game_root / "Stardew Valley.dll"))
    try:
        version = str(assembly.Name.Version)
        if version != "1.6.15.24356":
            raise ValueError("Current 1.6.15.24356 native evidence required")
        native = next(
            row
            for row in assembly.MainModule.Types
            if str(row.FullName) == "StardewValley.Crop"
        )
        methods = [
            row for row in native.Methods if str(row.Name) == "harvest" and row.HasBody
        ]
        if len(methods) != 1:
            raise ValueError("Expected the one current native Crop.harvest member")
        method = methods[0]
        document = dict(
            schemaVersion=1,
            id="crop.harvest",
            gameVersion=version,
            source=dict(
                id="StardewValley",
                assembly="Stardew Valley.dll",
                capturedFrom=str(game_root),
                capturedAt=datetime.now(timezone.utc).isoformat(),
                captureMethod="Complete native method IL using installed SMAPI Mono.Cecil; game not executed",
                snapshotUpgraded=False,
            ),
            signature=str(method.FullName),
            consumers=[
                "pipeline/src/stardew_guide/domain/crops/harvest.py",
                "pipeline/src/stardew_guide/data/mobile_crops.py",
            ],
            purpose="Manual ordinary-crop farming experience, native scythe branch "
            "and sunflower seed transformation",
            instructions=[
                dict(
                    offset=int(row.Offset),
                    opcode=str(row.OpCode),
                    operand=str(row.Operand) if row.Operand is not None else None,
                )
                for row in method.Body.Instructions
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
                instructions=len(document["instructions"]),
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
    args = parser.parse_args()
    capture(args.game_root.resolve(), args.output.resolve())
