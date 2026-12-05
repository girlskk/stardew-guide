"""Compare explicitly selected runtime exports against one generated model.

Input: Data_Objects/Data_Machines exports and a current .build model directory.
Output: comparison JSON beneath .build/maintenance.
Dependencies: stdlib and the explicit crop processing_routes public interface.
This comparison does not establish the export's version or runtime scenario.
"""

from __future__ import annotations

import argparse
import json
import sys
from copy import deepcopy
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

from stardew_guide.domain.cooking.rules import spawn_stack_bounds
from stardew_guide.domain.crops import processing_routes

WORK = Path(__file__).resolve().parents[2]
ROOT = WORK


def arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    results = ROOT / ".build/maintenance"
    parser.add_argument(
        "--export-root",
        type=Path,
        required=True,
        help="Explicit directory with Data_Objects.json and Data_Machines.json.",
    )
    parser.add_argument(
        "--model-root",
        type=Path,
        required=True,
        help="Explicit generated scene working directory beneath .build.",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=results / "runtime-comparison.json",
        help="Result file beneath .build/maintenance; relative paths use cwd.",
    )
    args = parser.parse_args()
    args.export_root = args.export_root.resolve()
    args.model_root = args.model_root.resolve()
    args.output = args.output.resolve()
    if not args.model_root.is_relative_to((WORK / ".build").resolve()):
        parser.error(
            "--model-root must be beneath .build; source-adjacent old caches are unsupported"
        )
    results = results.resolve()
    if not args.output.is_relative_to(results) or args.output == results:
        parser.error("--output must be a result file beneath .build/maintenance")
    if args.output.exists() and not args.output.is_file():
        parser.error(f"--output is not a file: {args.output}")
    required = [
        args.export_root / name for name in ("Data_Objects.json", "Data_Machines.json")
    ]
    required += [
        args.model_root / name
        for name in ("results.json", "extracted.json", "effective-machines.json")
    ]
    missing = [str(path) for path in required if not path.is_file()]
    if missing:
        parser.error(
            "Missing runtime comparison inputs: "
            + ", ".join(missing)
            + ". Build the selected model and supply an explicit export directory first."
        )
    return parser, args


def read(path):
    return json.loads(path.read_text("utf-8-sig"))


def model_inputs(parser, args):
    prior = read(args.model_root / "results.json")
    extracted = read(args.model_root / "extracted.json")
    machines = read(args.model_root / "effective-machines.json")
    provenance = prior.get("provenance", {})
    other = extracted.get("provenance", {})
    fields = ("sourceId", "profile", "gameVersion", "capturedAt")
    identity = {key: provenance.get(key) for key in fields}
    if (
        prior.get("profile") not in ("vanilla", "modded")
        or prior.get("profile") != identity["profile"]
        or any(not identity[key] for key in ("sourceId", "gameVersion", "capturedAt"))
        or "susanBonus" in provenance
        or "susanBonus" in other
        or any(identity[key] != other.get(key) for key in fields)
    ):
        parser.error(
            "Model profile/provenance is missing or inconsistent between results and extracted inputs"
        )
    return prior, extracted["objects"], machines, identity


def comparison_inputs(objects, machines, machine_ids):
    """Prepare ordered raw machine rules without modifying either export."""
    prepared_objects, native_machines, rules = deepcopy(objects), deepcopy(machines), []
    for mid, machine in native_machines.items():
        for rule in machine.get("OutputRules") or []:
            record = dict(rule, _machine=mid, _machineExtras=machine)
            for output in record.get("OutputItem") or []:
                output["MinStack"], output["MaxStack"] = spawn_stack_bounds(
                    output.get("MinStack", -1),
                    output.get("MaxStack", -1),
                    is_recipe=bool(output.get("IsRecipe")),
                    original_stack=1,
                )
            for field in ("DaysUntilReady", "MinutesUntilReady"):
                if record.get(field) is None or record[field] < 0:
                    record[field] = None
            rules.append(record)
    return dict(
        objects=prepared_objects,
        rules=rules,
        mill_rules=[],
        machine_ids=tuple(machine_ids),
    )


def signature(step):
    return {
        key: step[key]
        for key in (
            "output",
            "price",
            "count",
            "input",
            "minutes",
            "days",
            "fuels",
            "rule",
            "quality",
            "preserve",
            "conditionStatus",
            "requirements",
            "disabled",
        )
    }


def machine_options(analysis):
    """Preserve every current rule branch, including its native conditions."""
    result = {}
    for step in analysis["options"]:
        result.setdefault(step["machine"], []).append(signature(step))
    return result


def classify_difference(before, after, price_rules):
    """Explain exact captured event-price changes without suppressing them."""
    unknown = dict(kind="unexplained-current-input-difference")
    if not before or not after or len(before) != len(after):
        return unknown
    changed = []
    for old, new in zip(before, after):
        if {key: value for key, value in old.items() if key != "price"} != {
            key: value for key, value in new.items() if key != "price"
        }:
            return unknown
        if old["price"] != new["price"]:
            changed.append((old["output"], old["price"], new["price"]))
    for event_key, rule in price_rules.items():
        if (
            event_key != "susan"
            or rule["eventId"] != "5407917"
            or not changed
            or any(
                native not in rule["prices"]
                or rule["prices"][native] != dict(base=base, active=active)
                for native, base, active in changed
            )
        ):
            continue
        return dict(
            kind="captured-event-state",
            eventKey=event_key,
            eventId=rule["eventId"],
            modelState="base",
            runtimeState="active",
            nativeFields=[
                dict(itemId="(O)" + native, field="Price", model=base, runtime=active)
                for native, base, active in changed
            ],
            sourceRefs=rule["sourceRefs"],
        )
    return unknown


def compare(parser, args):
    prior, static_objects, static_machines, identity = model_inputs(parser, args)
    objects = read(args.export_root / "Data_Objects.json")
    machines = read(args.export_root / "Data_Machines.json")
    data = dict(
        modelRoot=str(args.model_root),
        exportRoot=str(args.export_root),
        modelIdentity=identity,
        limitations=[
            "Export version and runtime scenario are not validated by this comparison.",
            "Only machine output rules are compared; building item "
            "conversions are outside this export comparison.",
        ],
        navyObject=objects.get("Cornucopia_NavyBeans"),
        cheeseRules=machines.get("(BC)16"),
        differences=[],
        unresolved=[],
    )
    old_inputs = comparison_inputs(static_objects, static_machines, prior["machines"])
    new_inputs = comparison_inputs(objects, machines, prior["machines"])
    for item_id in prior["routes"]:
        if item_id not in objects:
            data["differences"].append(
                dict(item=item_id, error="runtime object missing")
            )
            continue
        old_analysis = processing_routes.step_options(
            **old_inputs, item=item_id, price=static_objects[item_id]["Price"]
        )
        new_analysis = processing_routes.step_options(
            **new_inputs, item=item_id, price=objects[item_id]["Price"]
        )
        for scope, analysis in (("model", old_analysis), ("runtime", new_analysis)):
            if analysis["unresolved"]:
                data["unresolved"].append(
                    dict(item=item_id, scope=scope, rules=analysis["unresolved"])
                )
        old, new = machine_options(old_analysis), machine_options(new_analysis)
        for machine_id in sorted(old.keys() | new.keys()):
            if old.get(machine_id) != new.get(machine_id):
                data["differences"].append(
                    dict(
                        item=item_id,
                        machine=machine_id,
                        before=old.get(machine_id),
                        after=new.get(machine_id),
                        classification=classify_difference(
                            old.get(machine_id),
                            new.get(machine_id),
                            prior["priceEvents"],
                        ),
                    )
                )
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n", "utf8"
    )
    print(
        "Runtime comparison saved:",
        args.output,
        "differences:",
        len(data["differences"]),
    )


def main():
    parser, args = arguments()
    try:
        compare(parser, args)
    except (OSError, ValueError, KeyError, TypeError) as exc:
        print(f"Runtime comparison failed: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
