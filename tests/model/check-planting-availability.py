"""核对四种合法耕种价格模式的现行公开择优结果。"""

import json
import math
import re
import sys
from pathlib import Path

# 独立检查在导入本地模块前禁用字节码写入。
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tests/helpers"))
from scenario_inputs import scenario_inputs  # noqa: E402
from stardew_guide.domain.crops import planting_methods as method_rules  # noqa: E402
from stardew_guide.domain.crops import professions  # noqa: E402

inputs = scenario_inputs(
    "Check public crop optimization in an explicit current scenario"
)
data = inputs.read_json("results.json")
methods = json.loads(
    re.search(
        r'id="planting-method-data">(.*?)</script>', inputs.page("planting"), re.S
    )[1]
)
assert "progress" not in data
assert not {"machineProgress", "machineAvailability"} & methods.keys()
assert all(
    set(device) == {"id", "name", "chain", "machines"}
    for device in methods["selectionDevices"]
)
assert "options" not in methods
reference_ids = {device["id"] for device in methods["selectionDevices"]}
assert "raw" in reference_ids
assert not {"bestSelected", "bestUnlocked"} & reference_ids
assert set(methods["professions"]) == {"none", "nonartisan", "artisan", "rancher"}
assert not {"plants", "selectionPlans", "selectionRoutes"} & methods.keys()
scenarios = professions.scenarios(data)
checked = 0
for mode, variant in methods["professions"].items():
    assert "plants" not in variant
    scenario = scenarios[mode]
    facts = method_rules.evaluate(
        scenario["plants"],
        scenario["objects"],
        scenario["routes"],
        profession=scenario["farmingProfession"],
        bear=scenario["bearKnowledge"],
    )
    for plant in data["plants"]:
        if plant["kindId"] != "crop":
            continue
        seed = plant["seed"]
        value = facts["plants"][seed]["best"]
        plan = variant["selectionPlans"][seed]
        gross = 0
        assert "bestUnlocked" not in facts["plants"][seed]
        for output in plan:
            assert math.isclose(
                output["amount"], plant["yields"][output["item"]], abs_tol=1e-9
            )
            routes = variant["selectionRoutes"][output["item"]]
            assert all(route["selectionId"] in reference_ids for route in routes)
            # 比较每条输出的可用路线，包括直接出售的备选路线。
            # 最优结果须使用该模式的价格和原始产量单位。
            gross += output["amount"] * max(
                [output["raw"]] + [route["net"] for route in routes]
            )
        assert math.isclose(
            gross,
            sum(
                selection["amount"] * selection["unitNet"]
                for selection in value["selections"]
            ),
            abs_tol=1e-7,
        ), (mode, seed)
        seeds = 1 if plant["regrow"] > 0 else max(1, plant["harvests"])
        net = (
            None
            if plant["seedCost"] is None
            else gross * plant["harvests"] - seeds * plant["seedCost"]
        )
        assert (
            math.isclose(net, value["net"], abs_tol=1e-7)
            if net is not None
            else value["net"] is None
        ), (mode, seed)
        checked += 1
# 独立的作物数值样例用于发现可用模式之间的原始价格串用。
for mode, raw in [("none", 35), ("nonartisan", 38), ("artisan", 38), ("rancher", 35)]:
    assert methods["professions"][mode]["selectionPlans"]["472"][0]["raw"] == raw
if inputs.data_profile != "vanilla":
    for mode, expected in [
        ("none", 50),
        ("nonartisan", 50),
        ("artisan", 50),
        ("rancher", 60),
    ]:
        assert (
            next(
                route
                for route in methods["professions"][mode]["selectionRoutes"]["188"]
                if route["machines"] == ["16"]
            )["net"]
            == expected
        )
print(
    "PASS:",
    inputs.profile,
    checked,
    (
        "public crop optimizations in 4 legal modes, direct-sale fallback,"
        " yields, seed costs and independent parsnip/plant egg fixtures."
    ),
)
