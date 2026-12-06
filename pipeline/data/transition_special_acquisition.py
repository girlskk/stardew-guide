"""为换季表提供已核实的特殊种子来源。

此处仅生成获取文案，种子成本由计算层负责。
"""

from __future__ import annotations

import hashlib
import re
from functools import lru_cache

from pipeline.data.guide_context import (
    IS_VANILLA,
    asset,
    current_asset_reference,
    read_mod_source,
    read_semantic_bytes,
    require_acquisition_evidence,
    semantic_source_ref,
)
from pipeline.data.planting_acquisition import norm
from pipeline.data.woody_acquisition import _supplement

SVE = "Stardew Valley Expanded/[CP] Stardew Valley Expanded/"
SNS = "Sword & Sorcery/[CP] Sword & Sorcery/"
SVE_ID = "FlashShifter.StardewValleyExpandedCP_"
DRUIDIC_ESSENCE_ID = "DN.SnS_druidicessence"
DRUIDIC_AGRICULTURE_ID = "-197421760"
SNS_SEEDS = {
    "ancientamaranth": (1, 4),
    "ancientepiphyticfern": (1, 6),
    "glowingpolyporemushrooms": (2, 6),
    "ancientwildfairyrose": (3, 6),
    "ancientelderberry": (4, 6),
    "ancientbottlegourd": (6, 4),
    "ancientgiantappleberry": (7, 6),
    "ancientazuredetura": (8, 4),
}


@lru_cache(None)
def ancient_seed_machine():
    raw = read_semantic_bytes("game.object")
    require_acquisition_evidence(
        hashlib.sha256(raw).hexdigest()
        == "6ff56729633e4f3a039778a56ef715cc0a8e56f31b063b3f6ca243649183db5d",
        "transition captured seed maker implementation",
    )
    code = raw.decode("utf-8-sig").split("public static Item OutputSeedMaker(", 1)[1]
    code = code.split("public static Item OutputMushroomLog(", 1)[0]
    require_acquisition_evidence(
        "ItemRegistry.HasItemId(inputItem, cropDatum.Value.HarvestItemId)" in code
        and "text = cropDatum.Key;" in code
        and "if (random.NextDouble() < 0.005)" in code
        and 'return new Object("499", 1);' in code
        and "return new Object(text, random.Next(1, 4));" in code,
        "transition ancient seed maker outputs",
    )
    machine = asset("Data/Machines")["(BC)25"]
    rules = machine["OutputRules"]
    require_acquisition_evidence(
        len(rules) == 1
        and rules[0]["Id"] == "Default"
        and len(rules[0]["OutputItem"]) == 1
        and rules[0]["OutputItem"][0]["OutputMethod"]
        == "StardewValley.Object, Stardew Valley: OutputSeedMaker"
        and not rules[0]["OutputItem"][0].get("Condition"),
        "transition active seed maker output method",
    )
    triggers = rules[0]["Triggers"]
    require_acquisition_evidence(
        len(triggers) == 1
        and triggers[0]["RequiredTags"] == ["!seedmaker_banned"]
        and not triggers[0].get("RequiredItemId")
        and not triggers[0].get("Condition"),
        "transition active seed maker input rules",
    )
    recipes = asset("Data/CraftingRecipes")
    require_acquisition_evidence(
        recipes["Seed Maker"].split("/")[:5]
        == ["388 25 382 10 336 1", "Home", "25", "true", "s Farming 9"],
        "transition seed maker recipe unlock",
    )
    crops, objects = asset("Data/Crops"), asset("Data/Objects")
    require_acquisition_evidence(
        crops["499"]["HarvestItemId"] == "454"
        and crops["481"]["HarvestItemId"] == "258"
        and objects["258"]["Name"] == "Blueberry"
        and not any(
            "seedmaker_banned" in (objects[item].get("ContextTags") or [])
            for item in ("258", "454")
        ),
        "transition ancient fruit and blueberry seed maker inputs",
    )
    return {
        "methodIds": ["machine"],
        "coverage": "known",
        "summary": "用种子生产器加工蓝莓等非上古作物，每次有0.5%概率改为产出1包上古种子。",
        "notes": [
            "种子生产器在耕种9级解锁制作。收获上古水果后，可投入种子生产器扩种。"
        ],
        "sources": [
            semantic_source_ref("game.object", "OutputSeedMaker"),
            current_asset_reference("Data/Machines", "(BC)25"),
            current_asset_reference("Data/CraftingRecipes", "Seed Maker"),
            current_asset_reference("Data/Crops", "499"),
            current_asset_reference("Data/Crops", "481"),
        ],
    }


@lru_cache(None)
def ancient_seed_shop():
    grove, grove_ref = read_mod_source(SVE + "code/OtherEvents/EnchantedGrove.json")
    gates = [
        patch
        for patch in grove["Changes"]
        if patch.get("FromFile") == "Assets/Maps/MapPatches/JunimoWoodsUnlocked.tbin"
    ]
    require_acquisition_evidence(
        len(gates) == 1
        and gates[0]["Action"] == "EditMap"
        and gates[0]["Target"] == "Maps/Forest"
        and gates[0]["ToArea"] == {"X": 16, "Y": 109, "Width": 6, "Height": 4}
        and gates[0]["When"] == {"HasSeenEvent:anyPlayer |contains=191393": True},
        "transition Junimo Woods entrance prerequisite",
    )
    return (
        "完成社区中心修复庆典后，从煤矿森林西南进入祝尼魔森林。",
        grove_ref + "#JunimoWoodsUnlocked",
    )


def _ancient():
    machine = ancient_seed_machine()
    if IS_VANILLA:
        return machine
    shop_id = SVE_ID + "YellowJunimoVendor"
    entry = _shop_entry(shop_id, "499")
    require_acquisition_evidence(
        entry["Price"] == 8000
        and entry["AvailableStock"] == 10
        and entry["AvailableStockLimit"] == "Global"
        and not entry.get("TradeItemId"),
        "transition yellow Junimo ancient seed offer",
    )
    restriction, reference = ancient_seed_shop()
    return {
        **machine,
        "methodIds": [*machine["methodIds"], "purchase"],
        "summary": "祝尼魔森林的黄色祝尼魔商店：8,000g/包，库存限10包，多人共享。",
        "notes": [restriction, machine["summary"], *machine["notes"]],
        "sources": [
            *machine["sources"],
            current_asset_reference("Data/Shops", shop_id + "/" + entry["Id"]),
            reference,
        ],
    }


@lru_cache(None)
def _sns(seed):
    short = seed.removeprefix("DN.SnS_").removesuffix(".seed")
    level, amount = SNS_SEEDS[short]
    recipe = asset("Data/CraftingRecipes")[seed].split("/")
    require_acquisition_evidence(
        recipe[0] == f"{DRUIDIC_ESSENCE_ID} {amount}"
        and recipe[2] == f"{seed} 1"
        and recipe[3:5] == ["false", "null"],
        "transition druidic seed recipe " + seed,
    )

    skill, skill_ref = _supplement("SnS_DruidicsSkill.cs")
    body = skill.split("public override void DoLevelPerk(int level)", 1)[1]
    array = body.split("string[][] array = new string[11][]", 1)[1].split("};", 1)[0]
    rows = re.findall(r"\bnull\b|new string\[\d+\]\s*\{([^}]+)\}", array)
    require_acquisition_evidence(
        len(rows) == 11
        and seed in re.findall(r'"([^"]+)"', rows[level])
        and "craftingRecipes).TryAdd(array[level][0], 0)" in body
        and "craftingRecipes).TryAdd(array[level][1], 0)" in body,
        "transition druidic skill unlock " + seed,
    )

    guide, guide_ref = read_mod_source(SNS + "i18n/default/Handbook.json")
    require_acquisition_evidence(
        "unlocked during Hector's 10H event"
        in guide["guidebook.chapter.COT.DruidicsSkill"],
        "transition druidic skill prerequisite",
    )
    content, content_ref = read_mod_source(SNS + "content.json")
    labels, labels_ref = read_mod_source(
        "Sword & Sorcery/[SMAPI] Sword & Sorcery/i18n/zh.json"
    )
    return {
        "methodIds": ["crafting"],
        "coverage": "known",
        **druidic_crafting_details(
            content,
            labels,
            amount,
            f"德鲁伊技能{level}级解锁制作",
            ["先观看赫克托10心事件，解锁德鲁伊技能。"],
        ),
        "sources": [
            current_asset_reference("Data/CraftingRecipes", seed),
            skill_ref,
            guide_ref + "#guidebook.chapter.COT.DruidicsSkill",
            content_ref + f"#DruidicsCost{amount}",
            labels_ref + "#druidics.profession.agriculture.name",
        ],
    }


def druidic_crafting_details(content, labels, amount, unlock, notes):
    token = f"DruidicsCost{amount}"
    costs = [entry for entry in content["DynamicTokens"] if entry["Name"] == token]
    require_acquisition_evidence(
        costs
        == [
            {"Name": token, "Value": str(amount)},
            {
                "Name": token,
                "Value": str(amount - 1),
                "When": {"HasProfession": DRUIDIC_AGRICULTURE_ID},
            },
        ],
        "druidic seed crafting profession discount",
    )
    profession = labels["druidics.profession.agriculture.name"]
    reduced_amount = int(costs[1]["Value"])
    return dict(
        summary=f"{unlock}；每粒需{amount}份德鲁伊精华。",
        notes=[
            *notes,
            f"选择“{profession}”职业后，每粒改为{reduced_amount}份德鲁伊精华。",
        ],
        requirements=[unlock + "。", *notes],
        materialCost=dict(
            id=DRUIDIC_ESSENCE_ID,
            amount=int(costs[0]["Value"]),
            profession=dict(
                id=DRUIDIC_AGRICULTURE_ID, name=profession, amount=reduced_amount
            ),
        ),
    )


@lru_cache(None)
def _shrub():
    data, source = read_mod_source(
        "Stardew Valley Expanded/[FTM] Stardew Valley Expanded/content.json"
    )
    areas = [
        area
        for area in data["Forage_Spawn_Settings"]["Areas"]
        if area.get("UniqueAreaID") == "Salal Berry Spawns"
    ]
    require_acquisition_evidence(
        data["ForageSpawnEnabled"] is True and len(areas) == 1,
        "transition salal spawn area",
    )
    area = areas[0]
    require_acquisition_evidence(
        area["MapName"] == "Woods"
        and area["DaysUntilSpawnsExpire"] == 1
        and [area["MinimumSpawnsPerDay"], area["MaximumSpawnsPerDay"]] == [1, 2]
        and area["SpawnTiming"]["StartTime"] == area["SpawnTiming"]["EndTime"] == 600,
        "transition salal spawn timing",
    )
    for season in ("Spring", "Summer", "Fall", "Winter"):
        require_acquisition_evidence(
            area[season + "ItemIndex"]
            == [{"Category": "Buried", "contents": ["Shrub Seed"]}],
            "transition salal buried seed " + season,
        )
    conditions = area["ExtraConditions"]
    days = ["2", "4", "8", "12", "14", "17", "21", "26"]
    require_acquisition_evidence(
        conditions["Days"] == days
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
        "transition salal spawn conditions",
    )
    seed = SVE_ID + "Shrub_Seed"
    require_acquisition_evidence(
        asset("Data/Objects")[seed]["Name"] == "Shrub Seed",
        "transition salal seed identity",
    )
    return {
        "methodIds": ["forage"],
        "coverage": "known",
        "summary": "秘密森林的埋藏点：用锄头挖掘获取沙龙白珠树种子。",
        "notes": [
            "每季2、4、8、12、14、17、21、26日可寻找；生成地点和数量不固定，需当天挖掘。"
        ],
        "sources": [
            source + "#Salal Berry Spawns",
            current_asset_reference("Data/Objects", seed),
        ],
    }


def _shop_entry(shop_id, seed):
    shop = asset("Data/Shops")[shop_id]
    entries = [entry for entry in shop["Items"] if norm(entry.get("ItemId")) == seed]
    require_acquisition_evidence(
        len(entries) == 1, "transition special shop entry " + seed
    )
    entry = entries[0]
    require_acquisition_evidence(
        not entry.get("Condition")
        and not entry.get("PerItemCondition")
        and not entry.get("IsRecipe")
        and not entry.get("PriceModifiers")
        and not shop.get("PriceModifiers")
        and shop.get("Currency") == 0,
        "transition special shop conditions " + seed,
    )
    return entry


@lru_cache(None)
def _joja(seed):
    shop_id = SVE_ID + "ZoeyVendor"
    entry = _shop_entry(shop_id, seed)
    price = 6500 if seed == SVE_ID + "Joja_Berry_Starter" else 600
    require_acquisition_evidence(
        entry["Price"] == price
        and entry["AvailableStock"] == -1
        and not entry.get("TradeItemId"),
        "transition Joja seed price",
    )

    patches, patches_ref = read_mod_source(SVE + "code/Locations/MapPatches.json")
    gate = [
        p
        for p in patches["Changes"]
        if p.get("Target") == "Maps/Town"
        and p.get("FromFile") == "Assets/Maps/Locations/Town_Joja.tmx"
    ]
    require_acquisition_evidence(
        len(gate) == 1
        and gate[0]["Action"] == "Load"
        and gate[0]["When"] == {"HasSeenEvent: hostPlayer|contains=5553210": True},
        "transition Joja emporium map gate",
    )
    events, events_ref = read_mod_source(SVE + "code/NPCs/Morris.json")
    first = [
        p
        for p in events["Changes"]
        if any(k.startswith("6665291/") for k in p.get("Entries", {}))
    ]
    require_acquisition_evidence(
        len(first) == 1
        and first[0]["When"] == {"HasFlag": "ccMovieTheaterJoja"}
        and "6665291/f MorrisTod 2500/e 6665290/e 6663408/y 2/w sunny/H"
        in first[0]["Entries"],
        "transition Morris ten-heart prerequisite",
    )
    for event, previous in [
        ("6665293", "6665292"),
        ("6665294", "6665293"),
        ("6665295", "6665294"),
        ("6665296", "6665295"),
        ("6665297", "6665296"),
        ("5553210", "6665297"),
    ]:
        parts = [
            p
            for p in events["Changes"]
            if any(k.startswith(event + "/") for k in p.get("Entries", {}))
        ]
        require_acquisition_evidence(
            len(parts) == 1 and parts[0]["When"] == {"HasSeenEvent": previous},
            "transition Joja event chain " + event,
        )
    return {
        "methodIds": ["purchase"],
        "coverage": "known",
        "summary": f"Joja商场的种子摊位购买：{price:,}g/份。",
        "notes": [
            "需走Joja路线并建好电影院；第2年起推进莫里斯10心系列剧情，直至Joja商场开放。"
        ],
        "sources": [
            current_asset_reference("Data/Shops", shop_id + "/" + seed),
            patches_ref + "#Maps/Town",
            events_ref + "#6665291/5553210",
        ],
    }


@lru_cache(None)
def _gold_carrot():
    seed = SVE_ID + "Gold_Carrot_Seed"
    entry = _shop_entry("DesertTrade", seed)
    require_acquisition_evidence(
        entry["TradeItemId"] == "(O)336"
        and entry["TradeItemAmount"] == 3
        and entry["AvailableStock"] == 2
        and entry["AvailableStockLimit"] == "Global",
        "transition gold carrot barter",
    )
    require_acquisition_evidence(
        asset("Data/Objects")["336"]["Name"] == "Gold Bar",
        "transition gold bar identity",
    )
    return {
        "methodIds": ["purchase"],
        "coverage": "known",
        "summary": "沙漠商人兑换：3个金锭换1包金胡萝卜种子。",
        "notes": ["须先能到达沙漠；商店库存限2包，多人共享。"],
        "sources": [
            current_asset_reference("Data/Shops", "DesertTrade/" + seed),
            current_asset_reference("Data/Objects", "336"),
        ],
    }


def special_acquisition(plant, data):
    """返回某个受支持的特殊来源，否则交给常规商店处理。"""
    seed = norm(plant.get("seed"))
    if seed == "499":
        result = _ancient()
    elif IS_VANILLA:
        return None
    elif seed in {f"DN.SnS_{name}.seed" for name in SNS_SEEDS}:
        result = _sns(seed)
    elif seed == SVE_ID + "Shrub_Seed":
        result = _shrub()
    elif seed in {SVE_ID + "Joja_Berry_Starter", SVE_ID + "Joja_Veggie_Seeds"}:
        result = _joja(seed)
    elif seed == SVE_ID + "Gold_Carrot_Seed":
        result = _gold_carrot()
    else:
        return None
    return {
        **result,
        "notes": list(result["notes"]),
        "sources": list(result["sources"]),
        "methodIds": list(result["methodIds"]),
    }
