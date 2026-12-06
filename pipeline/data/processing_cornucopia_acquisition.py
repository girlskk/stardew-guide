"""加工详情所用的非标准 Cornucopia 作物来源采集。"""

from functools import lru_cache

from pipeline.data.guide_context import (
    DATA_ROOT,
    IS_VANILLA,
    asset,
    manifest,
    read_mod_source,
)
from pipeline.data.public_assets import asset_reference
from pipeline.domain.crops.returns import require_plant_identity

ROOT = "[CP] Cornucopia More Crops/"
CONFIG_SOURCE = "manifest.json#mods/Cornucopia.MoreCrops/config"
SUPPORTED = {
    "Cornucopia_CucumberSeeds",
    "Cornucopia_ButternutSquashSeeds",
    "Cornucopia_SweetPotatoSeeds",
    "Cornucopia_Soybeans",
    "Cornucopia_SesameSeeds",
    "Cornucopia_LentilsSeeds",
    "Cornucopia_MungBeans",
    "Cornucopia_UbeSeeds",
}


def require_acquisition_evidence(value, message):
    if not value:
        raise ValueError("Cornucopia processing source needs revalidation: " + message)


@lru_cache(None)
def _mods():
    return {m["id"]: m for m in manifest()["mods"]}


def _enabled(name):
    value = _mods()["Cornucopia.MoreCrops"]["config"].get(name)
    require_acquisition_evidence(
        str(value).lower() == "true", name + " must be enabled"
    )


@lru_cache(None)
def _mod(filename):
    content, content_ref = read_mod_source(ROOT + "content.json")
    inclusions = [
        p
        for p in content["Changes"]
        if p.get("Action") == "Include"
        and "data/" + filename in [f.strip() for f in p.get("FromFile", "").split(",")]
    ]
    require_acquisition_evidence(len(inclusions) == 1, filename + ": included source")
    expected_when = (
        {"HasMod |contains=mistyspring.ItemExtensions": True}
        if filename == "mixedseeds.json"
        else None
    )
    require_acquisition_evidence(
        inclusions[0].get("When") == expected_when, filename + ": include condition"
    )
    if expected_when:
        require_acquisition_evidence(
            "mistyspring.ItemExtensions" in _mods(), "mixed seed extension installed"
        )
    data, ref = read_mod_source(ROOT + "data/" + filename)
    return data, [ref, content_ref]


@lru_cache(None)
def _runtime(name):
    return asset(name)


def _ref(name, key):
    reference = asset_reference(DATA_ROOT, name, content=True)
    return reference + ("#" + key if key else "")


def _result(summary, notes, sources, *, method_ids, coverage="known"):
    return {
        "summary": summary,
        "notes": list(dict.fromkeys(notes)),
        "sources": list(dict.fromkeys(sources)),
        "methodIds": list(method_ids),
        "coverage": coverage,
    }


def _compat(seed):
    _enabled("SVE Compat Patch")
    require_acquisition_evidence(
        "FlashShifter.StardewValleyExpandedCP" in _mods(), "SVE installed"
    )
    data, sources = _mod("compat.json")
    matches = [
        p
        for p in data["Changes"]
        if p.get("Target") == "Data/Objects"
        and p.get("TargetField") == [seed, "ContextTags"]
    ]
    require_acquisition_evidence(len(matches) == 1, seed + ": compatibility tags")
    patch = matches[0]
    expected = {
        "SVE Compat Patch": True,
        "HasMod|contains=FlashShifter.StardewValleyExpandedCP": True,
    }
    if seed != "Cornucopia_CucumberSeeds":
        _enabled("Enable Extended Crops Pack")
        expected["Enable Extended Crops Pack"] = True
    require_acquisition_evidence(
        patch["When"] == expected
        and patch["Entries"]
        == {
            "cornucopia_shop_pierre": None,
            "traveling_cart_banned": "traveling_cart_banned",
        },
        seed + ": compatibility patch",
    )
    tags = _runtime("Data/Objects")[seed]["ContextTags"]
    require_acquisition_evidence(
        "cornucopia_shop_pierre" not in tags and "traveling_cart_banned" in tags,
        seed + ": applied compatibility tags",
    )
    sources = [*sources, CONFIG_SOURCE, _ref("Data/Objects", seed)]
    text = "当前SVE兼容设置关闭了更多作物版的皮埃尔与旅行货车种苗供应。"
    if seed == "Cornucopia_SweetPotatoSeeds":
        _enabled("Enhanced Mixed Seeds")
        mixed, mixed_sources = _mod("mixedseeds.json")
        patches = [
            p
            for p in mixed["Changes"]
            if p.get("Target") == "Mods/mistyspring.ItemExtensions/MixedSeeds"
            and p.get("When") == {"Enhanced Mixed Seeds": True}
            and "770" in p.get("Entries", {})
        ]
        require_acquisition_evidence(len(patches) == 1, "mixed seed crop choices")
        choices = [e for e in patches[0]["Entries"]["770"] if e.get("ItemId") == seed]
        require_acquisition_evidence(
            len(choices) == 1
            and choices[0]["Condition"]
            == "LOCATION_NAME Here IslandWest, {{Enable Extended Crops Pack}}",
            "sweet potato from mixed seeds on island west",
        )
        return _result(
            "姜岛西部播种混合种子，有概率长成更多作物版红薯。",
            [
                text,
                "这是随机播种结果，不能指定每粒混合种子都长成红薯；没有固定购种价。",
            ],
            sources + mixed_sources,
            method_ids=[],
            coverage="not-assessed",
        )
    return _result(
        "当前SVE兼容设置已停供该种苗的皮埃尔与旅行货车来源。",
        [
            "新种植规划可查看SVE版本的同名作物；本行保留用于比较已经持有的更多作物版原料。"
        ],
        sources,
        method_ids=[],
        coverage="not-assessed",
    )


def _soybeans():
    _enabled("Enable Extended Crops Pack")
    data, sources = _mod("shop_travelingcart.json")
    key = "Cornucopia.MoreCrops_ExclusiveExtended"
    entries = [
        p["Entries"][key]
        for p in data["Changes"]
        if p.get("Target") == "Data/Shops"
        and p.get("TargetField") == ["Traveler", "Items"]
        and key in p.get("Entries", {})
    ]
    require_acquisition_evidence(len(entries) == 1, "soybean random cart entry")
    rule = entries[0]
    candidates = [
        "Cornucopia_Soybeans",
        "Cornucopia_PeppercornSeeds",
        "Cornucopia_VanillaSeeds",
        "Cornucopia_GinsengSeeds",
    ]
    require_acquisition_evidence(
        rule["ItemId"] == "{{Random: " + ", ".join(candidates) + "}}"
        and rule["Condition"]
        == "{{Enable Extended Crops Pack}}, SYNCED_RANDOM day cornucopia_exclusive_seeds 0.8"
        and rule["Price"]
        == "{{Random: 1200, 1500, 1900, 2000, 2100, 2200, 2400, 3500}}"
        and rule["AvailableStock"] == 1
        and rule["AvailableStockLimit"] == "Player",
        "soybean pool and stock",
    )
    current = [
        e for e in _runtime("Data/Shops")["Traveler"]["Items"] if e.get("Id") == key
    ]
    require_acquisition_evidence(
        len(current) == 1
        and current[0]["ItemId"] is None
        and current[0]["RandomItemId"] == candidates
        and current[0]["Condition"] == rule["Condition"]
        and current[0]["AvailableStock"] == 1
        and current[0]["AvailableStockLimit"] == "Player",
        "public soybean random pool",
    )
    modifiers = current[0].get("PriceModifiers") or []
    require_acquisition_evidence(
        len(modifiers) == 1
        and modifiers[0]["Modification"] == "Set"
        and modifiers[0]["RandomAmount"]
        == [1200, 1500, 1900, 2000, 2100, 2200, 2400, 3500],
        "public soybean random quote pool",
    )
    require_acquisition_evidence(
        "Cornucopia_Soybeans" in _runtime("Data/Crops"), "soybeans can be planted"
    )
    return _result(
        "旅行货车有概率出售大豆，大豆本身可播种。",
        [
            "与其他种苗共用随机货位，不保证每次到访有货；每位玩家该货位库存上限1份，报价也会变化。"
        ],
        sources
        + [
            CONFIG_SOURCE,
            _ref("Data/Shops", "Traveler/" + key),
            _ref("Data/Crops", "Cornucopia_Soybeans"),
        ],
        method_ids=["purchase"],
    )


def _digging(seed):
    rows = [
        r
        for r in _runtime("Data/Locations")["Desert"]["ArtifactSpots"]
        if r.get("ItemId") == "(O)" + seed
    ]
    require_acquisition_evidence(
        len(rows) == 1 and rows[0].get("Condition") is None and rows[0]["Chance"] > 0,
        seed + ": desert dig spots",
    )
    return _result(
        "沙漠挖掘蚯蚓点时有概率获得种子。",
        ["随机获得，没有固定购种价；不能保证每次挖掘都有。"],
        [_ref("Data/Locations", "Desert/ArtifactSpots/" + seed)],
        method_ids=["forage"],
    )


def _mung():
    locations = ["Town", "Forest", "Mountain"]
    for location in locations:
        rows = [
            r
            for r in _runtime("Data/Locations")[location]["Fish"]
            if r.get("ItemId") == "(O)Cornucopia_MungBeans"
        ]
        require_acquisition_evidence(
            len(rows) == 1
            and rows[0].get("Condition") is None
            and rows[0].get("Season") is None
            and rows[0]["MinFishingLevel"] == 0
            and rows[0]["Chance"] > 0,
            "mung beans fishing at " + location,
        )
    require_acquisition_evidence(
        "Cornucopia_MungBeans" in _runtime("Data/Crops"), "mung beans can be planted"
    )
    return _result(
        "鹈鹕镇、煤矿森林或山区钓鱼时有概率获得绿豆，绿豆本身可播种。",
        ["随机钓获，没有固定购种价；播种消耗绿豆本身。"],
        [_ref("Data/Locations", x + "/Fish/Cornucopia_MungBeans") for x in locations]
        + [_ref("Data/Crops", "Cornucopia_MungBeans")],
        method_ids=["fishing"],
    )


def _ube():
    _enabled("Enable Extended Crops Pack")
    data, sources = _mod("forage.json")

    def entry(target, key):
        rows = [
            p["Entries"][key]
            for p in data["Changes"]
            if p.get("Target") == target and key in p.get("Entries", {})
        ]
        require_acquisition_evidence(len(rows) == 1, "ube " + target)
        return rows[0]

    definition = entry(
        "spacechase0.SpaceCore/SpawnableDefinitions", "Cornucopia_UbeSeeds"
    )
    require_acquisition_evidence(
        definition["Type"] == "Forageable"
        and definition["ForageableIsTillSpot"] is True
        and definition["ForageableItemData"]
        == [
            {"Weight": 1.0, "Value": {"ItemId": "(O)Cornucopia_UbeSeeds", "Quality": 0}}
        ],
        "ube diggable seed spot",
    )
    group = entry("spacechase0.SpaceCore/SpawningGroups", "Cornucopia_UbeSeeds")
    require_acquisition_evidence(
        group["SpawnablesToSpawn"]
        == [
            {
                "SpawnableIds": [{"Weight": 1.0, "Value": "Cornucopia_UbeSeeds"}],
                "Minimum": 1,
                "Maximum": 1,
            }
        ],
        "ube spawn group",
    )
    trigger = entry("Data/TriggerActions", "Cornucopia.MoreCrops_UbeSeeds")
    require_acquisition_evidence(
        trigger["Trigger"] == "DayStarted"
        and trigger["Condition"] == "SEASON winter, {{Enable Extended Crops Pack}}",
        "ube winter spawning",
    )
    expected = [
        (
            "If RANDOM 0.25 ## spacechase0.SpaceCore_TriggerSpawnGroup "
            "Cornucopia_UbeSeeds Beach 28,5,65,21/9,5,19,12/14,17,14,4"
        ),
        "If RANDOM 0.15 ## spacechase0.SpaceCore_TriggerSpawnGroup Cornucopia_UbeSeeds Town",
        (
            "If RANDOM 0.15 ## spacechase0.SpaceCore_TriggerSpawnGroup "
            "Cornucopia_UbeSeeds Forest"
        ),
        "If RANDOM 0.2 ## spacechase0.SpaceCore_TriggerSpawnGroup Cornucopia_UbeSeeds Farm",
    ]
    require_acquisition_evidence(
        all(e in trigger["Actions"] for e in expected), "ube daily spawning places"
    )
    return _result(
        "冬季在农场、鹈鹕镇、煤矿森林、海滩等地寻找随机出现的种子挖掘点。",
        ["用锄头挖取紫山药种子；刷新和位置随机，没有固定购种价。"],
        sources + [CONFIG_SOURCE],
        method_ids=["forage"],
    )


def special_acquisition(plant, data):
    seed, _ = require_plant_identity(plant)
    if IS_VANILLA or seed not in SUPPORTED:
        return None
    if seed in {
        "Cornucopia_CucumberSeeds",
        "Cornucopia_ButternutSquashSeeds",
        "Cornucopia_SweetPotatoSeeds",
    }:
        return _compat(seed)
    if seed == "Cornucopia_Soybeans":
        return _soybeans()
    if seed in {"Cornucopia_SesameSeeds", "Cornucopia_LentilsSeeds"}:
        return _digging(seed)
    if seed == "Cornucopia_MungBeans":
        return _mung()
    return _ube()
