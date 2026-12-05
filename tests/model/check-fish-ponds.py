import math
import sys
from pathlib import Path

# Disable bytecode writes before importing local modules in standalone checks.
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tests/helpers"))
from scenario_inputs import scenario_inputs  # noqa: E402

inputs = scenario_inputs(
    "Check independent pond probability rules in an explicit current scenario"
)
x = inputs.read_json("fish-ponds.json")
object_evidence = inputs.read_json("pond-extracted.json")["objects"]
fish = {f["id"]: f for f in x["fish"]}
assert (
    len(fish)
    == len(x["fish"])
    == x["audit"]["canPond"]
    == len(inputs.read_json("fish-prices.json"))
)


def full(f):
    return f["byPopulation"][str(f["maxPopulation"])]


def chance(f, item):
    return sum(
        p for r, p in zip(f["rewards"], full(f)["probabilities"]) if r["id"] == item
    )


def near(a, b):
    assert math.isclose(a, b, rel_tol=1e-10, abs_tol=1e-10), (a, b)


near(chance(fish["138"], "74"), 0.95 * 0.98 * 0.001)
near(chance(fish["836"], "852"), 0.95 * 0.9 * 0.06)
if inputs.data_profile != "vanilla":
    near(chance(fish["Rafseazz.RSVCP_Fixer_Eel"], "787"), 0.95 * 0.4)
    near(chance(fish["DN.SnS_GoldieTheBatteryPoweredFish"], "787"), 0.23 * 0.7)
    assert (
        fish["FlashShifter.StardewValleyExpandedCP_Bull_Trout"]["ruleId"] == "RiverFish"
    )
    assert "Cornucopia_Butter" in [
        r["id"]
        for r in fish["FlashShifter.StardewValleyExpandedCP_Butterfish"]["rewards"]
    ]
assert fish["699"]["breeds"] is False
if inputs.data_profile != "vanilla":
    near(
        full(fish["FlashShifter.StardewValleyExpandedCP_Wolf_Snapper"])["roeMean"],
        0.23 * (4 + 0.25),
    )
near(
    full(fish["160"])["roeMean"],
    0.5 * (0.75 * (2.5 + 0.25) + 0.25 * 0.5 * (1.5 + 0.25)),
)
assert fish["698"]["artisanAgedPrice"] == 700 and fish["698"]["agedMinutes"] == 6000
for f in fish.values():
    assert "specialNames" not in f
    assert 1 <= f["maxPopulation"] <= 10
    for s in f["byPopulation"].values():
        assert 0 <= s["anyChance"] <= 1 and s["roeMean"] >= 0
    for p in f["rewards"]:
        assert "{{" not in p["name"] and 1 <= p["min"] <= p["max"]
assert x["snapshot"]["public"] and "ponds" not in x["snapshot"]
for f in fish.values():
    for p in f["rewards"]:
        assert p["salePrice"] >= 0 and "artisanSalePrice" not in p
        evidence = object_evidence[p["id"]]
        assert p["category"] == evidence.get("Category") and p["type"] == evidence.get(
            "Type"
        ), p["id"]
        assert p["isBar"] == (p["id"] in {"334", "335", "336", "337", "910"}), p["id"]
        expected_rancher = any(
            part in evidence["Name"].lower()
            for part in ("mayonnaise", "cheese", "cloth", "wool")
        ) or evidence.get("Category") in {-5, -6, -18}
        assert p["rancherEligible"] is expected_rancher, p["id"]
print(
    "PASS:",
    inputs.profile,
    len(fish),
    (
        "pond matches; independent probability fixtures; translation, "
        "quantities, capacity, roe pricing and public snapshot."
    ),
)
