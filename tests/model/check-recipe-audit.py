import sys
from pathlib import Path

# 独立检查在导入本地模块前禁用字节码写入。
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tests/helpers"))
from scenario_inputs import scenario_inputs  # noqa: E402

inputs = scenario_inputs(
    "Check independent recipe regressions in an explicit current scenario"
)
d = inputs.read_json("results.json")
machines = inputs.read_json("effective-machines.json")
assert inputs.read_json("machine-patch-errors.json") == []
summary = inputs.read_json("recipe-audit-summary.json")
assert summary["sourceId"] == inputs.bundle["provenance"]["sourceId"]
assert summary["routes"] == sum(map(len, d["routes"].values()))


def route(item, machine):
    return next(r for r in d["routes"][item] if r["machines"] == [machine])


# 错误的设备报告已撤回，八种豆类输入均应恢复。
beans = (
    []
    if inputs.data_profile == "vanilla"
    else [
        "188",
        "Cornucopia_AdzukiBean",
        "Cornucopia_BlackBeans",
        "Cornucopia_Chickpea",
        "Cornucopia_KidneyBeans",
        "Cornucopia_NavyBeans",
        "Cornucopia_PintoBeans",
        "Cornucopia_Lentils",
    ]
)
for item in beans:
    restored = route(item, "16")
    assert restored["final"] == "Cornucopia_EgglessEgg"
    assert restored["rawCount"] == 1 and restored["net"] == 50
    assert restored["steps"][0]["minutes"] == 350
    assert any(r["machines"] == ["16", "15"] for r in d["routes"][item])
if beans:
    navy = route("Cornucopia_NavyBeans", "15")
    assert (navy["rawCount"], navy["net"], navy["steps"][0]["minutes"]) == (
        1,
        112,
        4000,
    )
    assert route("Cornucopia_NavyBeans", "12")["net"] == 46
# 保留大豆制成豆腐的有效路线，设备仍可用于其他合法输入。
if beans:
    soy = route("Cornucopia_Soybeans", "16")
    assert (
        soy["final"] == "Cornucopia_Tofu"
        and soy["rawCount"] == 2
        and soy["steps"][0]["minutes"] == 200
    )
# 不可食用的海军豆无法烘干。
if beans:
    assert not any(
        r["machines"] == ["Dehydrator"] for r in d["routes"]["Cornucopia_NavyBeans"]
    )
# 原版蘑菇配方在 Cornucopia 的蔬菜配方之前匹配。
for item in ["Cornucopia_Shiitake"] if beans else []:
    dried = route(item, "Dehydrator")
    step = dried["steps"][0]
    assert dried["final"] == "DriedMushrooms" and dried["rawCount"] == 5
    assert step["rule"] == "DriedMushrooms"
    assert (step["flavorKind"], step["preserve"]) == ("DriedMushroom", item)
# 核对每个生成的设备步骤均能追溯到实际有序规则。
rules = {
    (mid.removeprefix("(BC)"), r["Id"])
    for mid, m in machines.items()
    for r in m.get("OutputRules") or []
    if r.get("Id")
}
checked = 0
for routes in d["routes"].values():
    for r in routes:
        assert r["rawCount"] > 0 and r["workload"] >= 0
        if r["workload"] == 0:
            assert r["bulk"] and "Mill" in r["machines"]
        for s in r["steps"]:
            if s["machine"] != "Mill":
                assert (s["machine"], s["rule"]) in rules
            assert s["input"] > 0 and s["count"] > 0
            assert (s["minutes"] is not None and s["minutes"] > 0) or (
                s["days"] is not None and s["days"] > 0
            )
            checked += 1
assert len({p["seed"] for p in d["plants"]}) == len(d["plants"])
print(
    f"PASS: {inputs.profile}; {len(beans)} restored bean inputs and downstream chains, "
    f"{len(d['plants'])} plants, {checked} traceable machine steps; "
    "ordered mushroom and tofu rules"
)
