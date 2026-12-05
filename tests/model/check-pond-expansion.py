"""按独立实现的游戏占用循环，核对所有实际鱼塘容量。"""

import sys
from pathlib import Path

# 独立检查在导入本地模块前禁用字节码写入。
sys.dont_write_bytecode = True
WORK = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(WORK / "tests/helpers"))
from scenario_inputs import scenario_inputs  # noqa: E402

inputs = scenario_inputs(__doc__)


def game_capacity(rule, last_unlocked, previous=0):
    """独立实现 FishPond.UpdateMaximumOccupancy 的逻辑。"""
    if rule.get("MaxPopulation", -1) > 0:
        return rule["MaxPopulation"]
    gates = {int(key) for key in (rule.get("PopulationGates") or {})}
    capacity = previous
    for population in range(1, 11):
        if population <= last_unlocked or population not in gates:
            capacity = population
        else:
            break
    return capacity


def game_expansion(rule):
    initial = current = game_capacity(rule, 0)
    steps = []
    while current < 10 and rule.get("MaxPopulation", -1) <= 0:
        # ResolveNeeds 将上限解锁到 maxOccupants + 1，然后更新当前数量。
        threshold = current + 1
        after = game_capacity(rule, threshold, current)
        assert after > current
        steps.append((threshold, current, after))
        current = after
    return initial, steps


def capacities(row):
    return row["initialPopulation"], [
        (step["population"], step["fromPopulation"], step["toPopulation"])
        for step in row["gates"]
    ]


raw = inputs.read_json("pond-extracted.json")
generated = inputs.read_json("fish-ponds.json")
rules = {rule["Id"]: rule for rule in raw["rules"]}
fish = {row["id"]: row for row in generated["fish"]}
count = 0
for row in fish.values():
    if not row["canPond"]:
        continue
    assert capacities(row) == game_expansion(rules[row["ruleId"]]), row["id"]
    count += 1
assert capacities(fish["698"]) == (1, [(2, 1, 3), (4, 3, 5), (6, 5, 7), (8, 7, 10)])
assert capacities(fish["128"]) == (3, [(4, 3, 5), (6, 5, 7), (8, 7, 10)])
assert capacities(fish["151"]) == (3, [(4, 3, 5), (6, 5, 10)])
if inputs.data_profile != "vanilla":
    assert capacities(fish["DN.SnS_GoldieTheBatteryPoweredFish"]) == (1, [])
print(
    "PASS",
    inputs.profile,
    count,
    "actual pond occupancy rules, fixed capacities, gates and independent examples",
)
