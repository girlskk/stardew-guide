"""Trace actual same-batch animal records to captured objects and machine rules."""

import math
import re
import sys
from pathlib import Path

# Disable bytecode writes before importing local modules in standalone checks.
sys.dont_write_bytecode = True
WORK = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(WORK / "pipeline/src"))
sys.path.insert(0, str(WORK / "tests/helpers"))
from scenario_inputs import scenario_inputs  # noqa: E402

inputs = scenario_inputs(__doc__)
from stardew_guide.data.guide_context import asset  # noqa: E402

data = inputs.read_json("animal-data.json")
expected = 14 if inputs.data_profile == "vanilla" else 21
assert len(data["animals"]) == expected, (inputs.profile, len(data["animals"]))
assert data["snapshot"] == {"public": True, "pigPlanning": "annual-season-average"}
assert all(a["count"] is None for a in data["animals"])
objects = asset("Data/Objects")
animals_by_id = {animal["id"]: animal for animal in data["animals"]}
for product in data["products"]:
    assert "animals" not in product
    assert product["animalIds"] and len(product["animalIds"]) == len(
        set(product["animalIds"])
    )
    for animal_id in product["animalIds"]:
        assert animal_id in animals_by_id
        animal = animals_by_id[animal_id]
        assert product["id"] in {
            entry["ItemId"]
            for field in ("ProduceItemIds", "DeluxeProduceItemIds")
            for entry in animal[field]
        }, (product["id"], animal_id)
assert all(i in objects for i in data["objects"])
for item_id, item in data["objects"].items():
    evidence = objects[item_id]
    assert item["category"] == evidence.get("Category") and item[
        "type"
    ] == evidence.get("Type")
    assert item["isBar"] == (item_id in {"334", "335", "336", "337", "910"})
    assert item["rancherEligible"] == (
        any(
            part in evidence["Name"].lower()
            for part in ("mayonnaise", "cheese", "cloth", "wool")
        )
        or evidence.get("Category") in {-5, -6, -18}
    )
machines = asset("Data/Machines")


def source_fuels(machine, rule):
    """Possible ordered fuel lists read from this actual source rule, not model."""

    def normalize(value):
        return re.sub(r"^\([A-Za-z]+\)", "", str(value))

    base = [
        [normalize(item["ItemId"]), item.get("RequiredCount", 1)]
        for item in machine.get("AdditionalConsumedItems") or []
    ]
    choices = []
    tags = {
        "item_egg": "176",
        "item_large_egg": "174",
        "id_o_cornucopia_plainyogurt": "Cornucopia_PlainYogurt",
    }
    for output in rule.get("OutputItem") or []:
        fuels = [pair[:] for pair in base]
        for key, value in (output.get("CustomData") or {}).items():
            if "RequirementTags." in key:
                if value not in tags:
                    break  # This variant cannot establish a verified candidate.
                fuels.append([tags[value], int(key.rsplit(".", 1)[1])])
        else:
            choices.append(fuels)
    return choices


route_count = step_count = 0
for raw, qualities in data["routes"].items():
    assert list(qualities) == ["0", "1", "2", "4"]
    for quality, routes in qualities.items():
        for route in routes:
            route_count += 1
            assert route["amount"] > 0 and route["work"] > 0
            assert 1 <= len(route["steps"]) <= 4
            assert route["machines"] == [step["machine"] for step in route["steps"]]
            amount, work, fuel_candidates = 1, 0, [[]]
            for step in route["steps"]:
                step_count += 1
                machine = machines["(BC)" + step["machine"]]
                rules = [
                    rule
                    for rule in machine["OutputRules"]
                    if rule["Id"] == step["rule"]
                ]
                assert rules, step
                assert step["source"] == "Data/Machines:(BC)" + step["machine"]
                assert step["input"] in {
                    max(1, trigger.get("RequiredCount", 1))
                    for rule in rules
                    for trigger in rule.get("Triggers") or []
                }
                assert step["input"] > 0 and step["count"] > 0
                if step["calendarDays"] is not None:
                    assert (
                        type(step["calendarDays"]) is int and step["calendarDays"] >= 0
                    )
                    assert step["days"] == step["calendarDays"]
                else:
                    assert type(step["minutes"]) is int and step["minutes"] >= 0
                    assert step["days"] == step["minutes"] / 1600
                cask = step["minutes"] is None and any(
                    (output.get("OutputMethod") or "").endswith(": OutputCask")
                    for rule in rules
                    for output in rule.get("OutputItem") or []
                )
                if not cask:
                    assert any(
                        step["minutes"]
                        == (
                            rule.get("MinutesUntilReady", -1)
                            if rule.get("MinutesUntilReady", -1) >= 0
                            else None
                        )
                        and step["calendarDays"]
                        == (
                            rule.get("DaysUntilReady", -1)
                            if rule.get("DaysUntilReady", -1) >= 0
                            else None
                        )
                        for rule in rules
                    ), step
                batches = amount / step["input"]
                amount = batches * step["count"]
                work += batches * step["days"]
                options = [
                    fuels for rule in rules for fuels in source_fuels(machine, rule)
                ]
                assert options, (raw, quality, step)
                fuel_candidates = [
                    previous + [[item, count * batches] for item, count in fuels]
                    for previous in fuel_candidates
                    for fuels in options
                ]
            assert math.isclose(
                route["amount"], amount, rel_tol=1e-12, abs_tol=1e-12
            ), (raw, quality, route)
            assert math.isclose(route["work"], work, rel_tol=1e-12, abs_tol=1e-12), (
                raw,
                quality,
                route,
            )
            assert any(
                len(candidate) == len(route["fuels"])
                and all(
                    expected_id == actual_id
                    and math.isclose(
                        expected_count, actual_count, rel_tol=1e-12, abs_tol=1e-12
                    )
                    for (expected_id, expected_count), (actual_id, actual_count) in zip(
                        candidate, route["fuels"]
                    )
                )
                for candidate in fuel_candidates
            ), (raw, quality, route["fuels"])
            assert not any(
                first == second == "163"
                for first, second in zip(route["machines"], route["machines"][1:])
            )
if inputs.data_profile == "vanilla":
    assert all(a["pack"] == "原版" for a in data["animals"])
    assert all(
        "Cornucopia" not in i and "EastScarp" not in i and "FlashShifter" not in i
        for i in data["objects"]
    )
else:
    missing = {
        "LemurKat.EastScarp_" + name
        for name in (
            "VoidBilly",
            "VoidNanny",
            "GoldenPheasantCock",
            "GoldenPheasantHen",
        )
    }
    assert missing <= {a["id"] for a in data["animals"]}
    black = next(
        r
        for r in data["routes"]["EastScarp_Black_Wool"]["1"]
        if r["output"] == "EastScarp_Black_Cloth"
    )
    assert abs(black["amount"] - 1.075) < 1e-10
    pheasant = next(
        r
        for r in data["routes"]["EastScarp_PheasantEgg_female"]["0"]
        if r["output"] == "306"
    )
    assert pheasant["amount"] == 2.5 and pheasant["quality"] == 2
    # Current OutputCask returns the input clone even if a content pack
    # supplies a different ItemId beside OutputMethod.
    void_aged = [
        r
        for r in data["routes"]["EastScarp_Void_Goat_Milk"]["0"]
        if r["steps"][-1]["rule"] == "EastScarp.AgingVoidCheese"
    ]
    assert void_aged and all(
        r["output"] == "EastScarp_Void_Goat_Cheese" for r in void_aged
    )
print(
    "PASS",
    inputs.profile,
    "actual animal categories,",
    route_count,
    "ordered routes /",
    step_count,
    (
        "steps, independent amount/work/fuel source consistency, source "
        "isolation, production amounts and cask outputs"
    ),
)
