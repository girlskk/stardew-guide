"""为加工路线提示提供已核实的 Mod 特殊种子来源。

此模块提供可读的获取文案和来源。种子成本和加工计算由对应领域负责。
"""

import json
import re
from functools import lru_cache

from pipeline.data.guide_context import (
    DATA_ROOT,
    IS_VANILLA,
    MODS_ROOT,
    asset,
    current_asset_reference,
    manifest,
    read_mod_source,
    read_semantic_bytes,
    require_acquisition_evidence,
    semantic_source_ref,
)
from pipeline.data.planting_acquisition import offers
from pipeline.data.transition_special_acquisition import (
    DRUIDIC_ESSENCE_ID,
    SNS,
    SVE,
    SVE_ID,
    _sns,
    druidic_crafting_details,
)
from pipeline.domain.crops.returns import require_plant_identity

FTM = "Stardew Valley Expanded/[FTM] Stardew Valley Expanded/content.json"
SVE_SEEDS = {
    "Ancient_Ferns_Seed",
    "Fungus_Seed",
    "Stalk_Seed",
    "Void_Seed",
    "Slime_Seed",
}


def _result(summary, notes, sources, *, method_ids, coverage="known"):
    return {
        "summary": summary,
        "notes": list(dict.fromkeys(notes)),
        "sources": list(dict.fromkeys(sources)),
        "methodIds": list(method_ids),
        "coverage": coverage,
    }


def _unconditional(area, seasons):
    conditions = area["ExtraConditions"]
    require_acquisition_evidence(
        conditions["Seasons"] == seasons
        and all(
            not conditions.get(key)
            for key in (
                "Years",
                "Days",
                "WeatherYesterday",
                "WeatherToday",
                "WeatherTomorrow",
                "GameStateQueries",
                "CPConditions",
                "EPUPreconditions",
                "LimitedNumberOfSpawns",
            )
        ),
        "processing special seed spawn conditions " + area["UniqueAreaID"],
    )


@lru_cache(None)
def _sve(seed):
    data, source = read_mod_source(FTM)
    short = seed.removeprefix(SVE_ID)
    # FTM 当前 Loot 协议使用物品的原生 Name 值。
    # 从明确的物品 ID 定位记录并读取属性，无需从标签或改写后的 ID 推导。
    english_name = asset("Data/Objects")[seed]["Name"]
    require_acquisition_evidence(
        isinstance(english_name, str) and bool(english_name.strip()),
        "processing SVE seed native reference code " + seed,
    )
    refs = [current_asset_reference("Data/Objects", seed)]
    if short == "Ancient_Ferns_Seed":
        require_acquisition_evidence(
            data["ForageSpawnEnabled"], "processing ancient fern forage enabled"
        )
        areas = [
            a
            for a in data["Forage_Spawn_Settings"]["Areas"]
            if a["UniqueAreaID"] == "Ancient Ferns Spawns"
        ]
        require_acquisition_evidence(
            len(areas) == 1, "processing ancient fern spawn area"
        )
        area = areas[0]
        require_acquisition_evidence(
            area["MapName"] == "Woods"
            and area["DaysUntilSpawnsExpire"] == 1
            and [area["MinimumSpawnsPerDay"], area["MaximumSpawnsPerDay"]] == [1, 2]
            and area["SpawnTiming"]["StartTime"]
            == area["SpawnTiming"]["EndTime"]
            == 600,
            "processing ancient fern spawn timing",
        )
        for season in ("Spring", "Summer", "Fall", "Winter"):
            require_acquisition_evidence(
                area[season + "ItemIndex"]
                == [{"Category": "Buried", "contents": [english_name]}],
                "processing ancient fern seasonal item",
            )
        conditions = area["ExtraConditions"]
        require_acquisition_evidence(
            conditions["Days"] == ["1", "3", "6", "10", "15", "24", "28"]
            and all(
                not conditions.get(key)
                for key in (
                    "Years",
                    "Seasons",
                    "WeatherYesterday",
                    "WeatherToday",
                    "WeatherTomorrow",
                    "GameStateQueries",
                    "CPConditions",
                    "EPUPreconditions",
                    "LimitedNumberOfSpawns",
                )
            ),
            "processing ancient fern spawn dates",
        )
        return _result(
            "秘密森林的埋藏点：用锄头挖掘获取上古蕨菜种子。",
            ["每季1、3、6、10、15、24、28日可寻找；生成位置和数量不固定，需当天挖掘。"],
            refs + [source + "#Ancient Ferns Spawns"],
            method_ids=["forage"],
        )

    require_acquisition_evidence(
        data["MonsterSpawnEnabled"], "processing monster seed spawns enabled"
    )
    areas = {a["UniqueAreaID"]: a for a in data["Monster_Spawn_Settings"]["Areas"]}
    if short in {"Stalk_Seed", "Slime_Seed"}:
        monster = "Wilderness Golem" if short == "Stalk_Seed" else "green slime"
        for season in ("Spring", "Summer", "Fall", "Winter"):
            area = areas[f"Highlands Slime Berry and Monster Fruit seeds [{season}]"]
            _unconditional(area, [season])
            require_acquisition_evidence(
                area["MapName"] == "Custom_Highlands"
                and any(
                    m["MonsterName"] == monster
                    and m["Settings"]["Loot"] == [english_name]
                    for m in area["MonsterTypes"]
                ),
                "processing Highlands monster seed " + seed,
            )
            refs.append(source + "#" + area["UniqueAreaID"])
        name = "荒野石魔" if short == "Stalk_Seed" else "史莱姆"
        return _result(
            f"高地探索：击败当地的{name}，可获得种子。",
            [
                "须先能进入高地；四季均有对应掉落怪物，寻找并击败怪物获取，不保证每只同类怪物都携带种子。"
            ],
            refs,
            method_ids=["drop"],
        )
    if short == "Fungus_Seed":
        for area_id, seasons in [
            ("Highlands Ruins Seed Spawns", ["Spring", "Summer", "Fall"]),
            ("Fungus Seed - winter", ["Winter"]),
        ]:
            area = areas[area_id]
            _unconditional(area, seasons)
            require_acquisition_evidence(
                area["MapName"] == "Custom_Highlands"
                and area["IncludeCoordinates"] == ["148,85;101,44"]
                and len(area["MonsterTypes"]) == 1
                and area["MonsterTypes"][0]["MonsterName"] == "Dust Spirit"
                and area["MonsterTypes"][0]["Settings"]["Loot"] == [english_name],
                "processing Highlands fungus seed drop",
            )
            refs.append(source + "#" + area_id)
        return _result(
            "高地遗迹区域：击败灰尘精灵获取真菌种子。",
            ["须先能进入高地；四季均可寻找，冬季对应怪物呈白色。"],
            refs,
            method_ids=["drop"],
        )
    require_acquisition_evidence(short == "Void_Seed", "processing supported SVE seed")
    for area_id, conditions in [
        ("Highlands Cavern Monster Seeds", {"HasSeenEvent |contains=1090508": "false"}),
        (
            "Highlands Cavern Monster Seeds - betrayed",
            {
                "HasSeenEvent |contains=1090508": "true",
                "HasFlag |contains=SVE_BetrayalShrineActivated": "true",
            },
        ),
    ]:
        area = areas[area_id]
        extra = area["ExtraConditions"]
        require_acquisition_evidence(
            area["MapName"] == "Custom_HighlandsCavern"
            and extra["CPConditions"] == conditions
            and all(
                not extra.get(k)
                for k in ("Years", "Seasons", "Days", "GameStateQueries")
            )
            and {m["MonsterName"] for m in area["MonsterTypes"]}
            == {"Shadow Brute", "Shadow Shaman", "Shadow Sniper"}
            and all(
                m["Settings"]["Loot"] == [english_name] for m in area["MonsterTypes"]
            ),
            "processing void seed drop and truce conditions",
        )
        refs.append(source + "#" + area_id)
    # 采集到的 JSONC 在无关补丁中含有不带引号的数字字段键。
    # 校验哈希后，只读取两个带引号的事件条目。
    event_path = MODS_ROOT / (SVE + "code/NPCs/Krobus.json")
    event_ref = event_path.relative_to(DATA_ROOT).as_posix()
    raw = event_path.read_bytes()
    require_acquisition_evidence(
        event_ref in manifest()["files"], "processing declared shadow truce source"
    )
    lines = [
        json.loads(s)
        for s in re.findall(
            r'"1090508/e 1090507/d Fri"\s*:\s*("(?:\\.|[^"\\])*")',
            raw.decode("utf-8-sig"),
        )
    ]
    require_acquisition_evidence(
        len(lines) == 2
        and all("addConversationTopic PeaceWithShadowPeople" in line for line in lines),
        "processing shadow truce event",
    )
    _, labels_ref = read_mod_source(SVE + "i18n/zh.json")
    return _result(
        "高地洞窟：击败暗影蛮兵、暗影萨满或暗影狙击手获取虚空种子。",
        [
            "须先能进入高地洞窟。与暗影人休战后，这批敌人停止出现；启用背叛之黑暗神殿恢复敌对后可再次出现。"
        ],
        refs + [event_ref + "#1090508", labels_ref + "#DarkShrine.Betrayal.01"],
        method_ids=["drop"],
    )


@lru_cache(None)
def _buttonfruit():
    seed, item = "Lemurkat.EastScarp_ButtonFruitSeeds", "Lemurkat.EastScarp_ButtonFruit"
    objects, crops = asset("Data/Objects"), asset("Data/Crops")
    found = [
        o
        for o in offers(item, objects)
        if o["shopId"] == "Lemurkat.EastScarp_JessieSeedShop"
    ]
    require_acquisition_evidence(
        len(found) == 1
        and found[0]["price"] == 100
        and found[0]["condition"] == "SEASON summer, true"
        and not found[0]["limited"]
        and not found[0]["trade"]
        and crops[seed]["HarvestItemId"] == item
        and [k for k, v in crops.items() if v["HarvestItemId"] == item] == [seed]
        and "seedmaker_banned" not in (objects[item].get("ContextTags") or []),
        "processing buttonfruit purchase and seed maker input",
    )
    raw = read_semantic_bytes("game.object")
    code = raw.decode("utf-8-sig").split("public static Item OutputSeedMaker(", 1)[1]
    code = code.split("public static Item OutputMushroomLog(", 1)[0]
    require_acquisition_evidence(
        "ItemRegistry.HasItemId(inputItem, cropDatum.Value.HarvestItemId)" in code
        and "text = cropDatum.Key;" in code
        and "return new Object(text, random.Next(1, 4));" in code
        and 'return new Object("499", 1);' in code
        and 'return new Object("770", random.Next(1, 5));' in code,
        "processing seed maker crop lookup and random alternatives",
    )
    rules = asset("Data/Machines")["(BC)25"]["OutputRules"]
    require_acquisition_evidence(
        len(rules) == 1
        and len(rules[0]["OutputItem"]) == 1
        and rules[0]["OutputItem"][0]["OutputMethod"]
        == "StardewValley.Object, Stardew Valley: OutputSeedMaker"
        and not rules[0]["OutputItem"][0].get("Condition")
        and len(rules[0]["Triggers"]) == 1
        and rules[0]["Triggers"][0]["RequiredTags"] == ["!seedmaker_banned"]
        and not rules[0]["Triggers"][0].get("RequiredItemId")
        and not rules[0]["Triggers"][0].get("Condition"),
        "processing active seed maker",
    )
    require_acquisition_evidence(
        asset("Data/CraftingRecipes")["Seed Maker"].split("/")[4] == "s Farming 9",
        "processing seed maker level",
    )
    # 调用时再导入，使共用的换季材料获取逻辑可使用该特殊来源模块，避免循环导入。
    from pipeline.data.transition_acquisition import shop_details

    notes, refs = shop_details("Lemurkat.EastScarp_JessieSeedShop")
    return _result(
        "夏季到东斯卡普杰西的种子摊，购买黄油果（100g/个），再投入种子生产器取得种子。",
        notes
        + [
            "种子生产器在耕种9级解锁；通常产出1–3粒黄油果种子，少数情况会改出混合种子或上古种子。"
        ],
        refs
        + [
            current_asset_reference(
                "Data/Shops", found[0]["shopId"] + "/" + found[0]["rule"]
            ),
            current_asset_reference("Data/Crops", seed),
            current_asset_reference("Data/Objects", item),
            current_asset_reference("Data/Machines", "(BC)25"),
            current_asset_reference("Data/CraftingRecipes", "Seed Maker"),
            semantic_source_ref("game.object", "OutputSeedMaker"),
        ],
        method_ids=["machine"],
    )


@lru_cache(None)
def _sweet_tea():
    seed = "DN.SnS_ancientsweettealeaves.seed"
    recipe = asset("Data/CraftingRecipes")[seed].split("/")
    require_acquisition_evidence(
        recipe[:5]
        == [
            f"{DRUIDIC_ESSENCE_ID} 10",
            "what is this for?",
            seed + " 1",
            "false",
            "e SnS.Ch3.Dandelion.3",
        ],
        "processing sweet tea seed recipe",
    )
    events, events_ref = read_mod_source(SNS + "Data/Events/EventsData_Ch4.json")
    key = (
        "SnS.Ch4.Dandelion.3/e SnS.Ch4.Dandelion.2/f Roslin 1500 Dandelion 1000/t 800 2200"
        "/A DandelionShieldRepair/n Dandelion_SpecialOrders_DandelionShieldMail/F"
    )
    entries = [
        p["Entries"][key]
        for p in events["Changes"]
        if p.get("Target") == "Data/Events/EastScarp_Underforge"
        and key in p.get("Entries", {})
    ]
    require_acquisition_evidence(
        len(entries) == 1
        and "/action MarkCraftingRecipeKnown Current {{ModID}}_ancientsweettealeaves.seed/"
        in entries[0]
        and "MarkCraftingRecipeKnown Current {{ModID}}_ancientsweettealeaves.seed/skippable/"
        in entries[0],
        "processing actual sweet tea recipe event and skip reward",
    )
    quest, quest_ref = read_mod_source(SNS + "Data/Quests & Items/ShieldQuest.json")
    order = [
        p["Entries"]["CAGQuest.UntimedSpecialOrder.DandelionShield"]
        for p in quest["Changes"]
        if p.get("Target") == "Data/SpecialOrders"
    ][0]
    require_acquisition_evidence(
        any(
            r["Type"] == "Mail"
            and r["Data"]["MailReceived"]
            == "Dandelion_SpecialOrders_DandelionShieldMail"
            for r in order["Rewards"]
        ),
        "processing shield order reward flag",
    )
    content, content_ref = read_mod_source(SNS + "content.json")
    labels, labels_ref = read_mod_source(SNS + "i18n/zh/zh.json")
    profession, profession_ref = read_mod_source(
        "Sword & Sorcery/[SMAPI] Sword & Sorcery/i18n/zh.json"
    )
    name = labels["Core.Dandelion.Name"]
    location = labels["miscellaneous.mapname.Underforge"]
    order_name = labels["Quests.CAGQuest.UntimedSpecialOrder.DandelionShield.Name"]
    details = druidic_crafting_details(
        content,
        profession,
        10,
        f"完成“{order_name}”并推进她的剧情，在{location}观看修盾完成事件后学会配方",
        [f"事件要求罗丝琳6心、{name}4心，8:00–22:00到访；需先看完此前的相关剧情。"],
    )
    return dict(
        **details,
        methodIds=["crafting"],
        coverage="known",
        sources=[
            current_asset_reference("Data/CraftingRecipes", seed),
            events_ref + "#SnS.Ch4.Dandelion.3",
            quest_ref + "#CAGQuest.UntimedSpecialOrder.DandelionShield",
            content_ref + "#DruidicsCost10",
            labels_ref,
            profession_ref + "#druidics.profession.agriculture.name",
        ],
    )


def special_acquisition(plant, data):
    """返回已核实的罕见 Mod 获取说明。其他种子返回 None。"""
    if IS_VANILLA:
        return None
    seed, _ = require_plant_identity(plant)
    if seed.removeprefix(SVE_ID) in SVE_SEEDS and seed.startswith(SVE_ID):
        result = _sve(seed)
    elif seed == "Lemurkat.EastScarp_ButtonFruitSeeds":
        result = _buttonfruit()
    elif seed == "DN.SnS_ancientbottlegourd.seed":
        result = _sns(seed)
    elif seed == "DN.SnS_ancientsweettealeaves.seed":
        result = _sweet_tea()
    else:
        return None
    return {
        **result,
        **_result(
            result["summary"],
            result["notes"],
            result["sources"],
            method_ids=result["methodIds"],
            coverage=result["coverage"],
        ),
    }
