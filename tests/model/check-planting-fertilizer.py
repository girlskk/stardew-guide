import json
import math
import re
import sys
from pathlib import Path

# Disable bytecode writes before importing local modules in standalone checks.
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tests/helpers"))
from scenario_inputs import scenario_inputs  # noqa: E402

inputs = scenario_inputs(
    "Check independent crop calendars in an explicit current scenario"
)
from stardew_guide.domain.crops import planting_methods as method_rules  # noqa: E402
from stardew_guide.domain.crops import processing_work  # noqa: E402
from stardew_guide.domain.crops.fertilizer import speed_phases  # noqa: E402

html = inputs.page("planting")
methods = json.loads(
    re.search(r'id="planting-method-data">(.*?)</script>', html, re.S)[1]
)
data = inputs.read_json("results.json")
facts = method_rules.evaluate(
    data["plants"], data["objects"], data["routes"], profession="artisan", bear=False
)
assert "plants" not in methods

# Phase-by-phase game rules, including the first-stage floor and three-pass cap.
assert speed_phases([1, 1, 1, 1], 0.1) == [1, 0, 1, 1]
assert speed_phases([1, 1, 1, 1], 0.33) == [1, 0, 0, 1]
assert speed_phases([1, 20], 0.33) == [1, 17]
assert speed_phases([1], 0.33) == [1]
expected = {
    "472": [4, 3, 3, 2],
    "499": [28, 25, 21, 18],
    "481": [13, 11, 9, 8],
    "475": [6, 5, 4, 4],
}
for seed, days in expected.items():
    assert [
        methods["growth"][seed][f["id"]]["days"] for f in methods["fertilizers"]
    ] == days, seed
# Independent expectations from the phase arrays captured in HoeDirt/Crop.
# Agriculturist adds 0.1f to each fertilizer speed before the phase loop.
expected_agriculturist = {
    "472": [3, 3, 2, 2],
    "499": [25, 22, 18, 15],
    "481": [11, 10, 8, 7],
    "475": [5, 4, 3, 3],
}
for seed, days in expected_agriculturist.items():
    assert [
        methods["agriculturistGrowth"][seed][f["id"]]["days"]
        for f in methods["fertilizers"]
    ] == days, seed
assert methods["agriculturistGrowth"]["499"]["none"]["harvests"] == 1
assert methods["agriculturistGrowth"]["472"]["none"]["harvests"] == 9
assert methods["agriculturistGrowth"]["472"]["none"]["seeds"] == 9
assert methods["agriculturistGrowth"]["481"]["none"]["harvests"] == 5
assert speed_phases([1, 20], 0.33, agriculturist=True) == [1, 17]
assert speed_phases([1, 1, 1, 1, 99999], 0.1, agriculturist=True) == [1, 0, 1, 1, 99999]
assert methods["growth"]["499"]["none"]["harvests"] == 0
assert methods["growth"]["499"]["466"]["harvests"] == 1
assert methods["growth"]["472"]["466"]["harvests"] == 9
assert methods["growth"]["472"]["466"]["seeds"] == 9
for p in data["plants"]:
    if p["kindId"] != "crop":
        continue
    for key, choice in facts["plants"][p["seed"]].items():
        v = {
            **choice,
            **processing_work.harvest_work(choice["selections"], data["routes"]),
        }
        base = methods["growth"][p["seed"]]["none"]
        if v["net"] is not None:
            assert math.isclose(
                v["net"],
                base["harvests"] * v["perHarvest"] - base["seeds"] * base["seedCost"],
                abs_tol=1e-7,
            ), (p["seed"], key)
    for f in methods["fertilizers"]:
        scenario = methods["growth"][p["seed"]][f["id"]]
        assert scenario["regrow"] == p["regrow"]
        assert scenario["harvests"] >= p["harvests"]
        assert 1 <= scenario["days"] <= p["growth"]
        if p["cost"] is None:
            assert scenario["cost"] is None
        assert scenario["seedCost"] == p["seedCost"]
print(
    "PASS:",
    inputs.profile,
    (
        "game phase limits, known crop and agriculturist calendars, "
        "unchanged regrowth, zero-to-one harvest, replacement seed costs,"
    ),
    len(methods["growth"]),
    "crop baselines.",
)
