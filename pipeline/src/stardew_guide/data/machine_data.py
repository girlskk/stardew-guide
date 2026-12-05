"""Ordered effective machine data from the chosen independently captured profile."""

import copy
import json
from pathlib import Path

from stardew_guide.data.guide_context import IS_VANILLA, asset

W = Path.cwd()


def clean(value):
    if isinstance(value, list):
        return [clean(x) for x in value]
    if not isinstance(value, dict):
        return value
    out = {k: clean(v) for k, v in value.items() if v is not None}
    if isinstance(out.get("Modification"), int):
        out["Modification"] = ("Add", "Subtract", "Multiply", "Divide", "Set")[
            out["Modification"]
        ]
    if "MinStack" in out:
        out["MinStack"] = max(1, out["MinStack"])
        out["MaxStack"] = max(out["MinStack"], out.get("MaxStack", out["MinStack"]))
    return out


def load():
    machines = clean(asset("Data/Machines"))
    buildings = clean(asset("Data/Buildings"))
    rules = []
    for mid, machine in machines.items():
        for row in machine.get("OutputRules", []):
            row = copy.deepcopy(row)
            row["_machine"] = mid
            row["_pack"] = "V" if IS_VANILLA else "当前Mod运行资源"
            row["_file"] = "Data/Machines/" + mid
            row["_machineExtras"] = {
                k: v
                for k, v in machine.items()
                if k
                in (
                    "ReadyTimeModifiers",
                    "PreventTimePass",
                    "AdditionalConsumedItems",
                    "CustomFields",
                )
            }
            for key in ("DaysUntilReady", "MinutesUntilReady"):
                if row.get(key, -1) < 0:
                    row[key] = None
            rules.append(row)
    (W / "effective-machines.json").write_text(
        json.dumps(machines, ensure_ascii=False, indent=2), "utf8"
    )
    (W / "machine-patch-errors.json").write_text("[]", "utf8")
    return rules, buildings["Mill"].get("ItemConversions", [])
