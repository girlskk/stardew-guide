"""Adapt current pond evidence and rule values to the displayed JSON report."""

import json
from pathlib import Path

from stardew_guide.data.fish_animal_content import item_pack
from stardew_guide.data.guide_context import IS_VANILLA, PROFILE, provenance
from stardew_guide.domain.fish import ponds

W = Path.cwd()

x = json.loads((W / "pond-extracted.json").read_text("utf8"))
fish = json.loads((W / "fish-prices.json").read_text("utf8"))
objects = x["objects"]
names = x["names"]


def name(i):
    return names.get(str(i).removeprefix("(O)"), "未收录的请求物品（配置引用异常）")


results = []
used = set()
missing = set()
for f in fish:
    values = ponds.evaluate(f, objects, x["rules"])
    out = {
        k: f[k]
        for k in ["id", "name", "en", "pack", "contentPack", "base", "legendary"]
    }
    out["canPond"] = values["canPond"]
    if not values["canPond"]:
        results.append(out)
        continue
    r = x["rules"][values["selectedRuleIndex"]]
    used.add(r["Id"])
    out["ruleId"] = r["Id"]
    out["source"] = r["_source"]
    out["tags"] = values["tags"]
    for key in ["maxPopulation", "spawnDays", "breeds", "minChance", "maxChance"]:
        out[key] = values[key]
    rewards = []
    for p in values["rewards"]:
        iid = p["id"]
        if iid not in names:
            missing.add(iid)
        assert "{{" not in name(iid), ("Unresolved translation", iid, name(iid))
        rewards.append(
            dict(
                id=iid,
                contentPack=item_pack(iid),
                name=f["name"] + "鱼卵" if p["roe"] else name(iid),
                **{key: value for key, value in p.items() if key != "id"},
            )
        )
    out["rewards"] = rewards
    out["byPopulation"] = values["byPopulation"]
    for key in ["roePrice", "agedPrice", "artisanAgedPrice"]:
        out[key] = values[key]
    out["agedType"] = "鱼子酱" if f["id"] == "698" else "腌鱼籽"
    out["agedMinutes"] = values["agedMinutes"]
    out["notes"] = []
    if not IS_VANILLA and f["id"] == "FlashShifter.StardewValleyExpandedCP_Bull_Trout":
        out["notes"].append("此鱼采用原版河流鱼类的鱼塘产出；模组专属鱼塘配置未适用。")
    if any(not p["reachable"] for p in rewards):
        out["notes"].append(
            "配置存在高于鱼塘容量的产物档位；已标为不可触发，并从产量计算中排除。"
        )
    out["initialPopulation"] = values["initialPopulation"]
    expansion = values["expansion"]
    out["gates"] = []
    for step in expansion:
        texts = []
        for choice in step["choices"]:
            parts = choice.split()
            texts.append(
                name(parts[0]) + " ×" + ("–".join(parts[1:]) if len(parts) > 1 else "1")
            )
        out["gates"].append(dict(step, choices=texts))
    results.append(out)
snapshot = dict(checkedAt=provenance()["checkedAt"], public=True, profile=PROFILE)
audit = dict(
    fishCount=len(results),
    canPond=sum(f["canPond"] for f in results),
    rules=len(x["rules"]),
    patches=len(x["patches"]),
    missingNames=sorted(missing),
    unmatchedRules=[r["Id"] for r in x["rules"] if r["Id"] not in used],
    unreachable=[
        dict(fish=f["name"], reward=p["name"], population=p["population"])
        for f in results
        for p in f.get("rewards", [])
        if not p["reachable"]
    ],
)
(W / "fish-ponds.json").write_text(
    json.dumps(
        dict(fish=results, snapshot=snapshot, audit=audit), ensure_ascii=False, indent=2
    ),
    "utf8",
)
print(json.dumps(audit, ensure_ascii=True))
print(json.dumps(snapshot, ensure_ascii=True))
for f in sorted(
    (f for f in results if f["canPond"]),
    key=lambda f: (
        -f["byPopulation"][str(f["maxPopulation"])]["roeMean"] * f["artisanAgedPrice"]
    ),
)[:10]:
    print(
        f["en"],
        f["maxPopulation"],
        round(
            f["byPopulation"][str(f["maxPopulation"])]["roeMean"]
            * f["artisanAgedPrice"],
            2,
        ),
        f["ruleId"],
    )
assert not missing, missing
