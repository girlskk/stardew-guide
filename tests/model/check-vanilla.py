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
    "Check vanilla crop evidence in an explicit current scenario", default="vanilla"
)
d = inputs.read_json("results.json")
p = {x["seed"]: x for x in d["plants"]}
r = d["routes"]
assert len(p) == len(d["plants"])
assert sum(x["pack"] == "V" for x in p.values()) == 55
costs = {
    "472": 20,
    "486": 400,
    "302": 60,
    "487": 150,
    "431": 200,
    "628": 3400,
    "629": 2000,
}
assert inputs.profile == "vanilla", (
    "This fixture covers the explicit vanilla captured data"
)
for seed, expected in costs.items():
    assert p[seed]["cost"] == expected, (seed, p[seed]["cost"])


def route(item, machine, final):
    return next(
        x
        for x in r[item]
        if x["machines"] == [machine] and x["final"] == final and not x["disabled"]
    )


for item, machine, final, net, minutes in [
    ("268", "12", "348", 3150, 10000),
    ("304", "12", "303", 420, 2250),
    ("262", "12", "346", 280, 1750),
    ("433", "12", "395", 30, 120),
    ("815", "12", "614", 140, 180),
    ("421", "19", "247", 100, 60),
]:
    a = route(item, machine, final)
    assert a["net"] == net and a["steps"][0]["minutes"] == minutes, (item, a)
wine = route("268", "12", "348")["steps"][0]
assert (wine["flavorKind"], wine["preserve"]) == ("Wine", "268")
assert route("284", "Mill", "245")["net"] == 150
assert (p["301"]["kind"], p["301"]["growth"]) == ("作物", 10)
assert p["301"]["kindId"] == "crop"
assert p["499"]["harvests"] == 0 and "种植地点有限制" not in p["499"]["note"]
assert p["890"]["cost"] is None
assert p["347"]["cost"] == 1000 and p["347"]["seasonBestNet"] == 2000
assert math.isclose(p["302"]["seasonBestNet"], 17 * 420 - 60)
assert not {"495", "496", "497", "498"} & p.keys()
for name in ["CarrotSeeds", "SummerSquashSeeds", "BroccoliSeeds", "PowdermelonSeeds"]:
    assert name in p
assert not any(
    x["pack"] == "V" and ("{{" in x["name"] or "[Localized" in x["name"])
    for x in p.values()
)
print(
    "PASS:",
    inputs.profile,
    (
        "vanilla coverage, seed costs, special recipes, harvests, "
        "environment-specific tea conversion and translations"
    ),
)
