"""读取战斗、钓鱼等场景共用的原生世界通行证据。"""

import json
from copy import deepcopy
from pathlib import Path

from .public_assets import read_indexed_source
from .public_evidence import collection, evidence_files

WORLD_ACCESS_PACKAGE = "world-access"


def world_access_evidence_files(package):
    """从公开来源选取原生世界通行与技能证据。"""
    source_root = Path(package).resolve().parent
    root, document = collection(source_root, WORLD_ACCESS_PACKAGE)
    required = {
        "combat.player.skill-experience",
        "combat.player.native-entry",
        "combat.player.maps",
        "combat.player.patches",
    }
    if (
        document.get("schemaVersion") != 1
        or document.get("packageId") != WORLD_ACCESS_PACKAGE
        or document.get("sourceVersions")
        != dict(game="1.6.15.24356", SNS="2.3.9.0", SVE="1.15.11", RSV="2.5.17")
        or not isinstance(document.get("entries"), list)
        or {entry.get("id") for entry in document["entries"]} != required
        or len(document["entries"]) != len(required)
    ):
        raise ValueError("Current explicit combat player-information evidence required")
    files, paths = [root / "evidence.json"], set()
    for entry in document["entries"]:
        relative = entry.get("path")
        if not isinstance(relative, str) or not relative or not entry.get("consumers"):
            raise ValueError("Declared player-information path and consumer required")
        target = (root / relative).resolve()
        if target in paths or not target.is_relative_to(root) or not target.is_file():
            raise ValueError(
                "Missing, duplicate or outside player-information evidence"
            )
        paths.add(target)
        files.append(target)
    return document, evidence_files(source_root, required)


def read_world_access_evidence(package, identities):
    """只读取某个范围明确的投影实际使用的已声明证据。"""
    root = Path(package).resolve()
    manifest, _ = world_access_evidence_files(root)
    entries = {entry["id"]: entry for entry in manifest["entries"]}
    return {
        identity: (root / entries[identity]["path"]).read_text("utf8")
        for identity in identities
    }


def location_entry_fields(package, profile):
    """提供公共的原生地图进入事实，独立于战斗地点范围。

    战斗和钓点适配器共用此投影。所需输入限于地图证据，独立于技能事实、
    生成报告和采集者进度。
    """
    if profile not in ("vanilla", "modded"):
        raise ValueError("Explicit native location-entry profile required")
    evidence = read_world_access_evidence(
        package, ("combat.player.maps", "combat.player.patches")
    )
    maps = json.loads(evidence["combat.player.maps"])["maps"]
    patches = json.loads(evidence["combat.player.patches"])["patches"]
    # 核对文案依据的原生事实。实体、条件、事件和数值规则均使用原生身份定位。
    if (
        "Custom_Ridgeside_RidgeForest"
        not in " ".join(patches["RSV:ridge-forest-road"]["change"]["AddWarps"])
        or patches["RSV:spirit-portal"]["change"]["When"]
        != {"HasFlag:hostPlayer": "RSV.Opened_Portal"}
        or patches["SNS:deep-dark-door"]["change"]["When"]
        != {"HasSeenEvent |contains=SnS.Ch4.Dandelion.7": True}
        or "BugLand" not in maps["Maps/Sewer"]["properties"]["Warp"]
    ):
        raise ValueError("Native access facts differ from the reviewed player wording")
    locations = {}
    native = "combat.player.native-entry#"
    map_ref = "combat.player.maps#"
    patch_ref = "combat.player.patches#"

    def entry(identity, text, *refs, status="known"):
        locations[identity] = dict(
            entryText=text, entrySourceRefs=list(refs), entryStatus=status
        )

    mine = "StardewValley.Locations.MineShaft:getMineArea:"
    for area, floors in (("0", "浅层"), ("40", "第40–79层"), ("80", "第80–119层")):
        entry(
            mine + area,
            "春季第5日矿井入口落石清除后可进入；"
            + (
                "浅层从入口向下探索。"
                if area == "0"
                else "继续向下探索到" + floors + "，或使用已解锁的电梯。"
            ),
            native + "StardewValley.Locations.Mountain.DayUpdate",
            map_ref + "Maps/Mountain",
        )
    entry(
        mine + "121",
        "到达沙漠后，持骷髅钥匙开启洞口。沙漠节期间允许无钥匙进入。",
        native + "StardewValley.GameLocation.performAction/SkullDoor",
        map_ref + "Maps/SkullCave",
    )
    entry(
        mine + "77377",
        "通往采石场的桥修复后，可从采石场洞口进入；矿井内的采石场变体另依楼层规则出现。",
        native + "StardewValley.Locations.Mountain.MakeMapModifications",
    )
    entry(
        "StardewValley.Locations.VolcanoDungeon",
        "先开放姜岛北部通路，再从北部火山入口进入。地牢内的岩浆可用水壶铺出通路。",
        native + "StardewValley.Locations.IslandSouth.resetLocalState",
        map_ref + "Maps/Island_N",
        "combat.rules.semantic.StardewValley.Locations.VolcanoDungeon",
    )
    entry(
        "Woods",
        "煤矿森林的常规入口需要用钢斧或更高级斧头，清除通往秘密树林的拦路大木头。",
        native + "StardewValley.Locations.Forest.Forest",
        native + "StardewValley.TerrainFeatures.ResourceClump.performToolAction",
        map_ref + "Maps/Forest",
    )
    entry(
        "BugLand",
        "先进入下水道，并让科罗布斯解除入口的魔法封印；封印未解除时不能通过。",
        native + "StardewValley.GameLocation.performTouchAction",
        map_ref + "Maps/Sewer",
    )
    entry(
        "IslandWest",
        "先到达姜岛并完成首次鹦鹉解锁，再支付10个金色核桃，让西侧乌龟移开。",
        native + "StardewValley.Locations.IslandSouth.IslandSouth",
        native + "StardewValley.Locations.IslandSouth.isCollidingPosition",
    )
    entry(
        "IslandSecret",
        "进入方式尚未核实。",
        map_ref + "Maps/Island_Secret",
        status="unknown",
    )
    entry("Farm", "开局即可进入自己的农场。", map_ref + "Maps/Farm")
    entry(
        "WitchHut",
        "先用暗黑护身符解除铁路洞口封印，经女巫沼泽进入；挡路的哥布林也需先离开。",
        native + "StardewValley.Locations.Railroad.checkAction",
        native + "StardewValley.NPC.performRemoveHenchman",
        map_ref + "Maps/WitchSwamp",
    )
    for identity, text, asset in (
        ("Town", "可从巴士站、山区、煤矿森林或海滩的道路进入。", "Maps/Town"),
        ("Backwoods", "可从农场北侧、巴士站或山区的道路进入。", "Maps/Backwoods"),
        ("Mountain", "可从鹈鹕镇北侧或边远森林进入。", "Maps/Mountain"),
        ("Forest", "可从农场南侧或鹈鹕镇的道路进入。", "Maps/Forest"),
        ("Beach", "从鹈鹕镇南侧道路进入。", "Maps/Beach"),
        ("BusStop", "可从农场、鹈鹕镇或边远森林的道路进入。", "Maps/BusStop"),
    ):
        entry(identity, text, map_ref + asset)
    entry(
        "Railroad",
        "第一年夏季第3日地震后，山区通往铁路的落石清除，即可沿北侧道路进入。",
        native + "StardewValley.Locations.Mountain.DayUpdate",
        map_ref + "Maps/Mountain",
    )
    if profile == "vanilla":
        return locations
    woods = locations["Woods"]
    woods["vanilla"] = deepcopy(woods)
    woods["modifiedBy"] = ["SVE"]
    woods["entryText"] += "安装SVE后，也可从西边煤矿森林的道路进入。"
    woods["entrySourceRefs"].append(
        map_ref + "SVE:assets/Maps/NewLocations/ForestWest.tbin"
    )
    for identity, text, file in (
        (
            "Custom_BlueMoonVineyard",
            "可从镇南、海滩或煤矿森林方向的通路进入蓝月亮葡萄园。",
            "BlueMoonVineyard.tmx",
        ),
        ("Custom_ForestWest", "从煤矿森林西侧的道路进入。", "ForestWest.tbin"),
        ("Custom_AdventurerSummit", "从山区北侧通路进入。", "AdventurerSummit.tmx"),
        (
            "Custom_ForbiddenMaze",
            "先解除铁路通往女巫沼泽的封印，再从沼泽或封印洞穴一侧的魔法通路进入迷宫。",
            "ForbiddenMaze.tmx",
        ),
    ):
        entry(
            identity,
            text,
            map_ref + "SVE:assets/Maps/NewLocations/" + file,
            *(
                [native + "StardewValley.Locations.Railroad.checkAction"]
                if identity == "Custom_ForbiddenMaze"
                else []
            ),
        )
    grove = "combat.equipment.author:SVE:code/OtherEvents/EnchantedGrove.json"
    entry(
        "Custom_CastleVillageOutpost",
        "完成卡蜜拉引导前往加尔多拉的剧情，开放魔法森林的相应传送后进入。",
        grove + "#Changes/98",
        grove + "#Changes/99",
        map_ref + "SVE:assets/Maps/NewLocations/CastleVillageOutpost.tbin",
    )
    entry(
        "Custom_CrimsonBadlands",
        "开放魔法森林的加尔多拉传送后，经城堡村前哨站外的沙漠铁路进入绯红荒地。",
        grove + "#Changes/98",
        grove + "#Changes/99",
        map_ref + "SVE:assets/Maps/NewLocations/CrimsonBadlands.tbin",
    )
    entry(
        "Custom_IridiumQuarry",
        "先解锁并到达绯红荒地，再从荒地西侧通路进入铱矿场。",
        map_ref + "SVE:assets/Maps/NewLocations/CrimsonBadlands.tbin",
        map_ref + "SVE:assets/Maps/NewLocations/IridiumQuarry.tbin",
    )
    special = "combat.equipment.author:SVE:code/OtherEvents/SpecialOrder.json"
    entry(
        "Custom_Highlands",
        "完成马龙修船后的剧情，从探险家山峰的小船前往高地。",
        special + "#Changes/74",
        map_ref + "SVE:assets/Maps/MapPatches/AdventurerSummitHighlandsPatch.tbin",
    )
    entry(
        "Custom_HighlandsCavern",
        "先解锁高地，再从高地北侧的洞口进入洞穴。",
        special + "#Changes/74",
        map_ref + "SVE:assets/Maps/NewLocations/Highlands.tmx",
        map_ref + "SVE:assets/Maps/NewLocations/HighlandsCavern.tbin",
    )
    entry(
        "Custom_Ridgeside_RidgeForest",
        "从里奇赛德山脊北侧道路进入山脊森林。",
        patch_ref + "RSV:ridge-forest-road",
    )
    entry(
        "Custom_Ridgeside_RSVSpiritRealm",
        "开启山脊瀑布神龛的传送门后进入灵界；开启仪式需要神龛供品全部匹配。",
        patch_ref + "RSV:spirit-portal",
        map_ref + "RSV:Assets/Maps/QuestMaps/RidgeFallsOpenPortal.tmx",
        native + "RidgesideVillage.SpiritShrine.OnOneSecondUpdateTicked",
    )
    dungeons = read_indexed_source(
        package,
        "catalogues/combat-rules.json",
        "content/spacechase0.SpaceCore_Dungeons",
    )["DN.SnS_DeepDark"]["Regions"]
    for region_id, region in dungeons.items():
        low, high = region["LevelRange"]["Begin"], region["LevelRange"]["End"]
        entry(
            "DN.SnS_DeepDark:" + region_id,
            "观看丹德里恩与罗丝琳的后续10心剧情，打开深暗入口后探索到"
            + (f"第{low}层。" if low == high else f"第{low}–{high}层。")
            + "可使用已经解锁的地牢电梯。",
            patch_ref + "SNS:deep-dark-door",
            map_ref + "SNS:Assets/Maps/EastScarp_DeepDarkEntrance.tmx",
            "combat.rules.runtime.spacechase0.SpaceCore.Dungeons#DN.SnS_DeepDark/Regions/"
            + region_id,
        )
    entry(
        "EastScarp_DuskspireLair",
        "打开深暗入口后，深入第31层并沿通路进入巢穴。",
        patch_ref + "SNS:deep-dark-door",
        "combat.rules.runtime.spacechase0.SpaceCore.Dungeons#DN.SnS_DeepDark/Regions/DuskspireLairEntrance",
        "combat.rules.semantic.ModSnS.MonsterLifecycle#Player_Warped",
    )
    return locations
