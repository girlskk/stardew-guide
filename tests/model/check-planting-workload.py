"""比较正向批次流转与路线引擎逆向算出的加工工作量。"""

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
from stardew_guide.domain.crops import (  # noqa: E402
    planting_methods as method_rules,
)
from stardew_guide.domain.crops import (  # noqa: E402
    processing_work,
    professions,
)
from stardew_guide.domain.shared.recipe_identity import route_identity  # noqa: E402

inputs = scenario_inputs(
    "Check independent batch workload in an explicit current scenario"
)
data = inputs.read_json("results.json")
methods = json.loads(
    re.search(
        r'id="planting-method-data">(.*?)</script>', inputs.page("planting"), re.S
    )[1]
)
checked = 0
scenarios = professions.scenarios(data)
evaluated = {}
for mode, scenario in scenarios.items():
    facts = method_rules.evaluate(
        scenario["plants"],
        scenario["objects"],
        scenario["routes"],
        profession=scenario["farmingProfession"],
        bear=scenario["bearKnowledge"],
    )
    evaluated[mode] = {
        seed: {
            key: {
                **choice,
                **processing_work.harvest_work(
                    choice["selections"], scenario["routes"]
                ),
            }
            for key, choice in choices.items()
        }
        for seed, choices in facts["plants"].items()
    }
assert not {"plants", "selectionPlans", "selectionRoutes"} & methods.keys()
for mode, variant in methods["professions"].items():
    assert "plants" not in variant
    # 设备工作量独立于售价模式。
    # 从原始最终批次反推每条序列化路线的工作量，覆盖所有路线。
    for iid, routes in variant["selectionRoutes"].items():
        originals = [
            route
            for route in data["routes"][iid]
            if not route["disabled"] and route["conditionStatus"] == "unconditional"
        ]
        assert len(originals) == len(routes), (
            mode,
            iid,
            "complete canonical route coverage",
        )
        for route, original in zip(routes, originals):
            assert route["id"] == route_identity(iid, original), (mode, iid)
            assert (
                original["machines"] == route["machines"]
                and original["path"] == route["path"]
            ), (mode, iid)
            required = original["outputCount"]
            work = {}
            for step in reversed(original["steps"]):
                batches = required / step["count"]
                days = (
                    0
                    if step.get("bulk")
                    else batches
                    * (
                        step["days"]
                        if step.get("days")
                        else (step.get("minutes") or 0) / 1600
                    )
                    / original["rawCount"]
                )
                target = work.setdefault(step["machine"], {"days": 0, "batches": 0})
                target["days"] += days
                target["batches"] += batches / original["rawCount"]
                required = batches * step["input"]
            assert set(work) == set(route["work"])
            for mid, expected in work.items():
                assert math.isclose(
                    route["work"][mid]["days"], expected["days"], abs_tol=1e-9
                ), (mode, iid, mid)
                assert math.isclose(
                    route["work"][mid]["batches"], expected["batches"], abs_tol=1e-9
                )
            checked += 1
    for values in evaluated[mode].values():
        assert (
            values["raw"]["daysPerHarvest"] == 0 and not values["raw"]["workPerHarvest"]
        )
        for value in values.values():
            assert math.isclose(
                value["daysPerHarvest"],
                sum(w["days"] for w in value["workPerHarvest"].values()),
                abs_tol=1e-9,
            )
hops = evaluated["artisan"]["302"]["12"]
assert hops["daysPerHarvest"] == 2250 / 1600
assert methods["growth"]["302"]["none"]["harvests"] * hops["daysPerHarvest"] == 23.90625
if inputs.data_profile != "vanilla":
    cucumber = "FlashShifter.StardewValleyExpandedCP_Cucumber_Seed"
    assert evaluated["artisan"][cucumber]["12"]["daysPerHarvest"] == 2.75 * 6000 / 1600
    assert (
        methods["growth"][cucumber]["none"]["harvests"]
        * evaluated["artisan"][cucumber]["12"]["daysPerHarvest"]
        == 82.5
    )
    assert evaluated["artisan"][cucumber]["Dehydrator"]["daysPerHarvest"] == 2.75 / 5
# 所有原料直卖选项的加工工作量均为零，包括真实的多产出作物。
assert all(
    v["raw"]["daysPerHarvest"] == 0 and not v["raw"]["workPerHarvest"]
    for v in evaluated["artisan"].values()
)
plants = {plant["seed"]: plant for plant in data["plants"]}
unknown_seeds = set()
for mode, variant in methods["professions"].items():
    for seed, values in evaluated[mode].items():
        plant = plants[seed]
        if plant["kindId"] != "crop":
            continue
        purchasable, cost = plant["seedPurchaseAvailable"], plant["seedCost"]
        assert isinstance(purchasable, bool), (
            mode,
            seed,
            "explicit purchase eligibility",
        )
        if not purchasable:
            assert cost == 0, (
                mode,
                seed,
                "owned non-purchase seed expense must be zero",
            )
        unknown_purchase = purchasable and cost is None
        if unknown_purchase:
            unknown_seeds.add(seed)
        else:
            assert cost is not None, (
                mode,
                seed,
                "known or non-purchase seed cost was lost",
            )
            assert values["raw"]["net"] is not None, (
                mode,
                seed,
                "known seed cost cannot erase raw-sale profit",
            )
        for choice, value in values.items():
            if unknown_purchase:
                assert value["net"] is None, (
                    mode,
                    seed,
                    choice,
                    "unknown purchase quote must remain unknown",
                )
            elif value["perHarvest"] is not None:
                assert value["net"] is not None, (
                    mode,
                    seed,
                    choice,
                    "known revenue and seed expense cannot produce unknown profit",
                )
            else:
                # 加工路线本身可能有未知辅助成本。该结构化值与种子可得性无关。
                assert choice != "raw" and value["workPerHarvest"], (
                    mode,
                    seed,
                    choice,
                    "unknown amount must belong to processing",
                )
                assert value["net"] is None, (
                    mode,
                    seed,
                    choice,
                    "unknown processing amount must remain unknown",
                )
assert unknown_seeds == {
    plant["seed"]
    for plant in data["plants"]
    if plant["kindId"] == "crop"
    and plant["seedPurchaseAvailable"]
    and plant["seedCost"] is None
}
print(
    "PASS:",
    inputs.profile,
    checked,
    (
        "routes: batch input/output ratios, multistep machine loads, "
        "mixed harvests, five-item dehydrator batches, unknown costs and "
        "raw sale. Hops 23.90625 days; SVE cucumber 82.5 days where "
        "applicable (day 1, no fertilizer, keg)."
    ),
)
