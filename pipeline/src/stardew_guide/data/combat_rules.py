"""Adapt the captured combat rule package into the current catalogue contract.

Only explicit captured files are read here. No game installation, player save,
DOM, translated name identity or implicit current progression is consulted.
"""

from __future__ import annotations

import base64
import io
import json
import re
from collections import Counter
from copy import deepcopy
from fractions import Fraction
from pathlib import Path

from stardew_guide.data.combat_monster_behaviors import attach_monster_behaviors
from stardew_guide.data.combat_player_notes import (
    FTM_SELECTION_SOURCE,
    attach_drop_players,
    attach_spawn_display,
    attach_spawn_probabilities,
    spacecore_condition_text,
    validate_player_facts,
)
from stardew_guide.data.public_assets import source_path
from stardew_guide.data.semantic_evidence import read_semantic_text, semantic_source_ref

GROUPS = (
    "monsters",
    "locations",
    "spawns",
    "drops",
    "operations",
    "skills",
    "slayerRewards",
)
UNITS = dict(
    health="health",
    damage="health",
    defense="point",
    speed="point",
    missChance="ratio",
    experience="xp",
    jitteriness="ratio",
)
MAGE = "Skeleton:StardewValley.Monsters.Skeleton:isMage:true"
CURSED_DOLL = "Bat:StardewValley.Monsters.Bat:mineLevel:-666"
INACTIVE_MONSTER_DATA = (
    "Fireball",
    "Skeleton Warrior",
    "Crow",
    "Frog",
    "Cat",
    "Skeleton Mage",
)
SHIELD_SIGIL_OPERATION = "SwordAndSorcerySMAPI.Framework.Menus.ShieldSigilMenu:convert"
TRINKET_REFORGE_OPERATION = "StardewValley.Object.OutputAnvil"
TRINKET_APPEARANCE_PACKAGE = "trinket-appearance"
SHIELD_SIGIL_TARGET_LEVELS = (
    ("(W)DN.SnS_PaladinShield", 0),
    ("(W)DN.SnS_ArtificerShield", 2),
    ("(W)DN.SnS_DruidShield", 4),
    ("(W)DN.SnS_BardShield", 6),
    ("(W)DN.SnS_SorcererShield", 8),
)


def _row(identity, name, pack="V", refs=(), description="", condition="", **fields):
    return dict(
        id=identity,
        name=name,
        pack=pack,
        requires=["ES"] if pack == "SNS" else [],
        description=description,
        conditionText=condition,
        sourceRefs=list(refs),
        **fields,
    )


def _effect(identity, text, stat=None, value=None, unit=None, condition=""):
    return dict(
        id=identity,
        stat=stat,
        value=value,
        unit=unit,
        text=text,
        conditionText=condition,
    )


def _read(package, directory, name):
    from stardew_guide.data.source_json import read_source_json

    document = read_source_json(package / "catalogues/combat-rules.json")
    key = directory + "/" + name
    entries = [entry for entry in document["entries"] if entry.get("key") == key]
    if len(entries) != 1:
        raise ValueError("Unknown or duplicate public rule source: " + key)
    return read_source_json(source_path(package, entries[0]))


def _monster(identity, value, pack, source):
    fields = value.split("/")
    if len(fields) < 14:
        raise ValueError("Incomplete captured Data/Monsters: " + identity)
    stats = dict(
        health=int(fields[0]),
        damage=int(fields[1]),
        defense=int(fields[7]),
        speed=int(fields[10]),
        missChance=float(fields[11]),
        experience=int(fields[13]),
        jitteriness=float(fields[8]),
    )
    return _row(
        identity,
        fields[14] if len(fields) > 14 else identity,
        pack,
        (source, "combat.rules.semantic.StardewValley.Monsters.Monster"),
        "以下为怪物的基础属性；危险模式、矿井进度或特定生成条件可能改变实际数值。",
        stats=stats,
        statsUnits=UNITS.copy(),
        nativeName=identity,
        isGlider=fields[4].lower() == "true",
        mineMonster=fields[12].lower() == "true",
        variantText="",
        statisticName=identity,
        locationIds=[],
        dropIds=[],
    )


def _base_drops(identity, value, pack, source):
    tokens = value.split("/")[6].split()
    if len(tokens) % 2:
        raise ValueError("Incomplete ordered drop pairs: " + identity)
    rolls = []
    for token, chance in zip(tokens[0::2], tokens[1::2]):
        special = token if token.startswith("-") else None
        resource = {"-4": "(O)382", "-6": "(O)384"}.get(special)
        if special and resource is None:
            raise ValueError("Unknown native Debris resource token: " + special)
        rolls.append(
            dict(
                itemId=resource if special else "(O)" + token,
                specialToken=special,
                quantity=1 if not special else None,
                minQuantity=1,
                maxQuantity=3 if special else 1,
                probability=float(chance),
                probabilityKind="independent-roll",
                conditionText="",
                text=(
                    ("煤炭" if token == "-4" else "金矿石")
                    + "1–3个；原生资源碎屑数量随机"
                    if special
                    else "基础独立掉落判定"
                ),
            )
        )
    return _row(
        identity + ":Data.Monsters:base-drops",
        identity + "：基础掉落",
        pack,
        (source, "combat.rules.semantic.StardewValley.Monsters.Monster"),
        monsterIds=[identity],
        locationIds=[],
        rolls=rolls,
        ruleText=(
            "首次在创建/重读parseMonsterInfo时依次独立判定，"
            "同一物品重复条目保留。构造器、状态和具体额外方法另列；"
            "矿井hasSpecialItem/暗影幽灵吊坠接管分支不会执行普通击杀掉落链，"
            "不可把本表当最终总掉落率。"
        ),
    )


def _location(identity, raw, pack, source):
    name = raw.get("DisplayName") or identity
    return _row(
        identity,
        name,
        pack,
        (source,),
        regionText="",
        spawnContextText="",
        monsterIds=[],
        spawnIds=[],
        floorRange=None,
    )


def _equipment_display_resource(package, identity):
    """Read one already-declared display dictionary by its stable evidence ID."""
    root = Path(package).resolve()
    manifest = json.loads((root / "catalogues/equipment.json").read_text("utf8"))
    if (
        manifest.get("schemaVersion") != 1
        or manifest.get("packageId") != "public-data"
        or manifest.get("evidenceGroup") != "equipment"
    ):
        raise ValueError("Current declared location-name evidence required")
    entries = [entry for entry in manifest["entries"] if entry["id"] == identity]
    if len(entries) != 1:
        raise ValueError("One declared location-name source required: " + identity)
    target = source_path(root, entries[0])
    if not target.is_relative_to(root) or not target.is_file():
        raise ValueError(
            "Location-name source missing or outside formal package: " + identity
        )
    values = json.loads(target.read_text("utf8"))
    if not isinstance(values, dict):
        raise ValueError("Location-name source must be a native string dictionary")
    return identity, values


def _location_name_locale(package, profile):
    identity = (
        "combat.equipment.vanilla:Strings/StringsFromCSFiles.zh-CN"
        if profile == "vanilla"
        else "combat.equipment.runtime:Strings/StringsFromCSFiles"
    )
    return _equipment_display_resource(package, identity)


def _resolve_location_name(text, locale, source):
    """Resolve the native display token, never the location's entity identity."""
    match = re.fullmatch(r"\[LocalizedText ([^:\[\]]+):([^\[\]]+)\]", text)
    if not match:
        if "[LocalizedText" in text:
            raise ValueError("Incomplete native location-name token: " + text)
        return text, None
    asset, key = match.groups()
    if asset.replace("\\", "/") != "Strings/StringsFromCSFiles":
        raise ValueError("Undeclared native location-name asset: " + asset)
    value = locale.get(key)
    if not isinstance(value, str) or not value or "[LocalizedText" in value:
        raise ValueError("Unresolved native location-name key: " + key)
    return value, source + "#" + key


def _localize_location_names(package, profile, locations, raw_locations):
    locale = None
    authored_locale = None
    authored_keys = {
        "Custom_CastleVillageOutpost": "DisplayName.CastleVillageOutpost",
        "Custom_IridiumQuarry": "DisplayName.IridiumQuarry",
    }
    location_source = (
        "combat.rules."
        + ("vanilla." if profile == "vanilla" else "runtime.")
        + "Data.Locations"
    )
    for identity, location in locations.items():
        if identity not in raw_locations:
            continue
        if (
            profile == "modded"
            and not raw_locations[identity].get("DisplayName")
            and identity in authored_keys
        ):
            if authored_locale is None:
                authored_locale = _equipment_display_resource(
                    package, "combat.equipment.author:SVE:i18n/zh.json"
                )
            source, values = authored_locale
            key = authored_keys[identity]
            name = values.get(key)
            if not isinstance(name, str) or not name:
                raise ValueError("Missing authored location display name: " + key)
            location["name"] = name
            location["sourceRefs"] = list(
                dict.fromkeys(
                    [
                        *location["sourceRefs"],
                        location_source + "#" + identity,
                        source + "#" + key,
                    ]
                )
            )
            continue
        display = raw_locations[identity].get("DisplayName") or location["name"]
        if "[LocalizedText" not in display:
            location["name"] = display
            continue
        if locale is None:
            locale = _location_name_locale(package, profile)
        source, values = locale
        name, reference = _resolve_location_name(display, values, source)
        location["name"] = name
        location["sourceRefs"] = list(
            dict.fromkeys(
                [*location["sourceRefs"], location_source + "#" + identity, reference]
            )
        )


PLAYER_INFORMATION_PACKAGE = "world-access"


def player_information_evidence_files(package):
    """Select native world access and skill evidence from the public source."""
    from .public_evidence import collection, evidence_files

    source_root = Path(package).resolve().parent
    root, document = collection(source_root, PLAYER_INFORMATION_PACKAGE)
    required = {
        "combat.player.skill-experience",
        "combat.player.native-entry",
        "combat.player.maps",
        "combat.player.patches",
    }
    if (
        document.get("schemaVersion") != 1
        or document.get("packageId") != PLAYER_INFORMATION_PACKAGE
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


def _player_information_evidence(package, identities):
    """Read only the declared evidence consumed by one finite projection."""
    root = Path(package).resolve()
    manifest, _ = player_information_evidence_files(root)
    entries = {entry["id"]: entry for entry in manifest["entries"]}
    return {
        identity: (root / entries[identity]["path"]).read_text("utf8")
        for identity in identities
    }


def location_entry_fields(package, profile):
    """Public native-map entry facts, independent of combat's location scope.

    The finite projection is shared by combat and fishing-site adapters. It
    does not read skill facts, a generated report or the collector's progress.
    """
    if profile not in ("vanilla", "modded"):
        raise ValueError("Explicit native location-entry profile required")
    evidence = _player_information_evidence(
        package, ("combat.player.maps", "combat.player.patches")
    )
    maps = json.loads(evidence["combat.player.maps"])["maps"]
    patches = json.loads(evidence["combat.player.patches"])["patches"]
    # Guard the native facts used by the prose; translated labels never locate
    # an entity, condition, event or numeric rule.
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
    dungeons = _read(package, "content", "spacechase0.SpaceCore_Dungeons")[
        "DN.SnS_DeepDark"
    ]["Regions"]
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


def skill_experience_details(package):
    """Adapt the one currently evidenced detailed custom-skill XP catalogue."""
    from .public_assets import asset_reference, read_asset
    from .public_evidence import evidence_ref, read_evidence_json

    package = Path(package).resolve()
    source_root = package.parent
    skill_id = "DestyNova.SwordAndSorcery.Witchcraft"
    locale = _read(package, "authors", "sns-i18n-zh")
    native = _player_information_evidence(package, ("combat.player.skill-experience",))[
        "combat.player.skill-experience"
    ]
    register_ref = "combat.player.skill-experience#SwordAndSorcerySMAPI.Framework.Abilities.Spells.RegisterSpells"
    positioning = read_evidence_json(source_root, "combat.skill-experience.positioning")
    books = read_evidence_json(source_root, "combat.skill-experience.read-book")
    for document, identity, version, assembly in (
        (positioning, "KCC.SnS", "2.3.10", "2.3.9.0"),
        (books, "spacechase0.SpaceCore", "1.28.4", "1.28.4.0"),
    ):
        if (
            document.get("schemaVersion") != 1
            or document.get("gameVersion") != "1.6.15.24356"
            or document.get("source", {}).get("id") != identity
            or document["source"].get("version") != version
            or document["source"].get("assemblyVersion") != assembly
        ):
            raise ValueError(
                "Current same-version custom-skill experience evidence required"
            )

    def instructions(document, member):
        matches = [
            method["instructions"]
            for method in document["methods"]
            if method["id"] == member
        ]
        if len(matches) != 1 or not matches[0]:
            raise ValueError("Native skill experience member required: " + member)
        return matches[0]

    confirm = instructions(
        positioning, "SwordAndSorcerySMAPI.ModSnS::Input_ButtonPressed"
    )
    confirmation_tokens = [(entry["opcode"], entry["operand"]) for entry in confirm]
    getter = next(
        (
            index
            for index, entry in enumerate(confirm)
            if entry["operand"] and "PositioningAbil::get_XP()" in entry["operand"]
        ),
        None,
    )
    if (
        getter is None
        or confirmation_tokens[getter + 1 : getter + 3]
        != [("ldc.i4.3", None), ("mul", None)]
        or "AddCustomSkillExperience" not in (confirm[getter + 3]["operand"] or "")
        or not any(
            "didPlayerJustLeftClick" in (entry["operand"] or "")
            for entry in confirm[:getter]
        )
        or not any(
            "didPlayerJustRightClick" in (entry["operand"] or "") for entry in confirm
        )
    ):
        raise ValueError("Native positioned-spell confirm/cancel XP evidence required")
    book_method = instructions(
        books, "SpaceCore.Patches.ReadBookPatcher::Before_ReadBook"
    )
    book_grants = [
        book_method[index - 1]
        for index, entry in enumerate(book_method)
        if "SpaceCore.Skills::AddExperience(" in (entry["operand"] or "")
    ]
    visible = instructions(
        books, "SpaceCore.Patches.ReadBookPatcher/<>c::<Before_ReadBook>b__1_0"
    )
    if (
        len(book_grants) != 2
        or any(
            row["opcode"] != "ldc.i4" or row["operand"] != "250" for row in book_grants
        )
        or not any(row["operand"] == "Book Of Stars" for row in book_method)
        or not any("HasContextTag" in (row["operand"] or "") for row in book_method)
        or not any(
            "get_ShouldShowOnSkillsPage" in (row["operand"] or "") for row in visible
        )
    ):
        raise ValueError("Native skill-book XP and visible-skill evidence required")

    def identity(kind, native_id, exclusion=False):
        values = (
            ["skill-experience-exclusion", skill_id, native_id]
            if exclusion
            else ["skill-experience", skill_id, kind, native_id]
        )
        return json.dumps(values, ensure_ascii=False, separators=(",", ":"))

    def source(
        kind,
        native_id,
        name,
        experience,
        refs,
        condition,
        *,
        extra=0,
        extra_condition="",
        note="",
    ):
        return dict(
            id=identity(kind, native_id),
            kind=kind,
            nativeId=native_id,
            name=name,
            experience=experience,
            additionalExperience=extra,
            conditionText=condition,
            additionalConditionText=extra_condition,
            noteText=note,
            sourceRefs=refs,
        )

    def spell_block(native_id):
        marker = 'Ability.Abilities.Add("' + native_id + '",'
        if native.count(marker) != 1:
            raise ValueError("One native registered spell required: " + native_id)
        return native.split(marker, 1)[1].split("\n\t\tAbility.Abilities.Add(", 1)[0]

    sources = []
    for native_id, key, experience, extra, extra_condition, note in (
        ("spell_haste", "haste", 9, 0, "", "不要求命中或击杀敌人。"),
        ("spell_magearmor", "mage-armor", 15, 0, "", "不要求命中或击杀敌人。"),
        ("spell_findfamiliar", "find-familiar", 30, 0, "", "不要求命中或击杀敌人。"),
        (
            "spell_mirrorimage",
            "mirror-image",
            45,
            0,
            "",
            "按一次施放计，不按幻象数量分别发放。",
        ),
        ("spell_stasis", "stasis", 30, 0, "", "不要求受到伤害或命中敌人。"),
        (
            "spell_ghostlyprojection",
            "ghostly-projection",
            21,
            0,
            "",
            "已召唤魔宠时不能使用此法术。",
        ),
        (
            "spell_magicmissle",
            "magic-missle",
            30,
            0,
            "",
            "按一次施放计，不按飞弹数量或命中次数分别发放。",
        ),
        (
            "spell_lightningbolt",
            "lightning-bolt",
            30,
            0,
            "",
            "按一次施放计，不按命中或连锁的敌人数分别发放。",
        ),
        (
            "spell_fireball",
            "fireball",
            30,
            0,
            "",
            "仅进入瞄准或取消瞄准不发放；确认施放不要求命中或击杀。",
        ),
        (
            "spell_icebolt",
            "ice-bolt",
            30,
            0,
            "",
            "仅进入瞄准或取消瞄准不发放；确认施放不要求命中或击杀。",
        ),
        (
            "spell_polymorph",
            "polymorph",
            15,
            15,
            "成功变形一个可受影响的非史莱姆敌人。",
            "没有有效目标时仍获得施放的基础经验；免疫变形的敌人不触发追加奖励。",
        ),
        (
            "spell_banishment",
            "banishment",
            24,
            24,
            "成功放逐一个可受影响的敌人。",
            "没有有效目标时仍获得施放的基础经验；免疫放逐的敌人不触发追加奖励。",
        ),
    ):
        block = spell_block(native_id)
        positioned = native_id in ("spell_fireball", "spell_icebolt")
        if positioned:
            if (
                'CastSpellWithPosition(Ability.Abilities.GetValueOrDefault("'
                + native_id
                + '"), 10,'
                not in block
            ):
                raise ValueError(
                    "Native positioned spell XP parameter required: " + native_id
                )
            refs = [
                register_ref,
                evidence_ref(
                    source_root,
                    "combat.skill-experience.positioning",
                    "SwordAndSorcerySMAPI.ModSnS.Input_ButtonPressed",
                ),
            ]
            condition = "选择施法位置后，左键确认施放已解锁的法术。"
        else:
            if "ModTOP.SorcerySkill, " + str(experience) + ");" not in block:
                raise ValueError("Native direct spell XP required: " + native_id)
            refs, condition = [register_ref], "通过冒险栏触发已解锁法术的施放。"
        if extra:
            member = "PolymorphImpl" if native_id == "spell_polymorph" else "BanishImpl"
            success = native.split(
                "// Exact member: SwordAndSorcerySMAPI.Framework.Abilities.Spells."
                + member,
                1,
            )[1]
            if "ModTOP.SorcerySkill, " + str(extra) + ");" not in success:
                raise ValueError("Native successful-target XP required: " + native_id)
            refs.append(
                "combat.player.skill-experience#SwordAndSorcerySMAPI.Framework.Abilities.Spells."
                + member
            )
        name_key = "witchcraft.spell." + key + ".name"
        sources.append(
            source(
                "spell",
                native_id,
                locale[name_key],
                experience,
                refs,
                condition,
                extra=extra,
                extra_condition=extra_condition,
                note=note,
            )
        )
    objects = read_asset(package / "assets", "Data/Objects", content=True)
    book = objects["DN.SnS_sorcerybook"]
    if (
        skill_id not in book.get("ContextTags", [])
        or objects["PurpleBook"]["Name"] != "Book Of Stars"
    ):
        raise ValueError("Native sorcery book tags and Book Of Stars identity required")
    object_ref = asset_reference(package / "assets", "Data/Objects", content=True)
    book_ref = evidence_ref(
        source_root,
        "combat.skill-experience.read-book",
        "SpaceCore.Patches.ReadBookPatcher.Before_ReadBook",
    )
    sources.append(
        source(
            "book",
            "(O)DN.SnS_sorcerybook",
            book["DisplayName"],
            250,
            [
                object_ref + "#DN.SnS_sorcerybook",
                book_ref,
                "combat.rules.author.sns-handbook-zh#guidebook.chapter.Mechanics.SpecialOrderBoard",
            ],
            "阅读并消耗一本法术之道技能书。",
            note="技能解锁后可进入书商的随机技能书候选，也可从东斯卡普海岸公会的讨伐任务奖励获得。",
        )
    )
    sources.append(
        source(
            "book",
            "(O)PurpleBook",
            read_asset(package / "assets", "Strings/Objects.zh-CN")["PurpleBook_Name"],
            250,
            [object_ref + "#PurpleBook", book_ref],
            "法术之道已解锁并显示在技能页时，阅读并消耗一本星之书。",
            note="星之书同时为其他已显示的技能增加经验；此处只列法术之道获得的经验。",
        )
    )
    initial_path = package / "semantics/sns/ModSnS.MonsterLifecycle.cs"
    initial_text = initial_path.read_text("utf8")
    if (
        "SkillExtensions.GetCustomSkillLevel(Game1.player, (Skill)(object)ModTOP.SorcerySkill) < 1"
        not in initial_text
        or '"DestyNova.SwordAndSorcery.Witchcraft", 100' not in initial_text
    ):
        raise ValueError(
            "Native unlocked sorcery starting experience evidence required"
        )
    sources.append(
        source(
            "initial",
            "SwordAndSorcerySMAPI.ModSnS.GameLoop_UpdateTicking",
            "解锁后的起步经验",
            100,
            ["combat.rules.semantic.ModSnS.MonsterLifecycle#GameLoop_UpdateTicking"],
            "观看解锁事件后，技能已显示且等级不足1级时自动发放。",
            note="使新解锁的技能达到1级，不是每日或每次施法奖励。",
        )
    )
    exclusions = []
    for native_id, key, text in (
        ("spell_pocketchest", "pocket-chest", "打开次元宝箱不提供法术之道经验。"),
        (
            "spell_pocketdimension",
            "pocket-dimension",
            "传送至半位面不提供法术之道经验。",
        ),
        (
            "spell_reviveplant",
            "revive-plant",
            "每次施放提供10点德鲁伊经验，不提供法术之道经验。",
        ),
    ):
        block = spell_block(native_id)
        if "ModTOP.SorcerySkill" in block:
            raise ValueError(
                "Native excluded spell must not grant sorcery XP: " + native_id
            )
        if native_id == "spell_reviveplant" and "ModCoT.DruidSkill, 10);" not in block:
            raise ValueError("Native revive-plant druid XP required")
        exclusions.append(
            dict(
                id=identity(None, native_id, True),
                nativeId=native_id,
                name=locale["witchcraft.spell." + key + ".name"],
                text=text,
                sourceRefs=[register_ref],
            )
        )
    registered = set(re.findall(r'Ability\.Abilities\.Add\("(spell_[^"]+)"', native))
    if registered != {row["nativeId"] for row in sources if row["kind"] == "spell"} | {
        row["nativeId"] for row in exclusions
    }:
        raise ValueError(
            "Complete current native registered spell experience coverage required"
        )
    return dict(sources=sources, exclusions=exclusions)


def player_information_fields(package, profile):
    """Current native entry and skill display projections, without save state."""
    locations = location_entry_fields(package, profile)
    if profile == "vanilla":
        return dict(locations=locations, skills={})
    evidence = _player_information_evidence(
        package, ("combat.player.patches", "combat.player.skill-experience")
    )
    patches = json.loads(evidence["combat.player.patches"])["patches"]
    for text in (
        "(which == 4 || which == 3)",
        "(which == 0 || which == 2)",
        "howMuch / 2f",
        "ModTOP.PaladinSkill, 250",
        "ModTOP.PaladinSkill, 100",
    ):
        if text not in evidence["combat.player.skill-experience"]:
            raise ValueError("Native skill experience evidence missing: " + text)
    native = "combat.player.native-entry#"
    patch_ref = "combat.player.patches#"
    handbook = "combat.rules.author.sns-handbook-zh#"
    xp = "combat.player.skill-experience#SwordAndSorcerySMAPI."
    skills = {}
    for identity, unlock, growth, chapter, members in (
        (
            "DestyNova.SwordAndSorcery.Rogue",
            "观看马特奥的地下锻造坊解锁事件（8心剧情）。",
            "获得原版采矿或战斗经验时，同步获得其一半的奇械师经验；不足1点的小数累计到后续，不替代原版经验。",
            "guidebook.chapter.NEA.ArtificerSkill",
            ["Framework.ModSkills.FarmerArtificerExpInterceptPatch.Postfix"],
        ),
        (
            "DestyNova.SwordAndSorcery.Druidics",
            "观看赫克托10心事件的后半段。",
            "获得原版耕种或采集经验时，同步获得其一半的德鲁伊经验；不足1点的小数累计到后续，不替代原版经验。",
            "guidebook.chapter.COT.DruidicsSkill",
            ["FarmerDruidExpInterceptPatch.Postfix"],
        ),
        (
            "DestyNova.SwordAndSorcery.Bardics",
            "观看西瑞斯的10心事件。",
            "与居民交谈并获得友情时，等量增加吟游诗人经验；通过冒险栏演奏可用歌曲，每次按歌曲获得25或50点经验。",
            "guidebook.chapter.UP.BardicsSkill",
            ["NpcFriendshipBardicsExpPatch.Postfix", "ModUP.Entry"],
        ),
        (
            "DestyNova.SwordAndSorcery.Witchcraft",
            "观看丹德里恩与罗丝琳的9心事件。",
            "12种法术每次可获得9–48点经验；阅读技能书每本250点，解锁后另有100点起步经验。",
            "guidebook.chapter.TOP.SorcererSkill",
            [
                "Framework.Abilities.Spells.RegisterSpells",
                "Framework.Abilities.Spells.PolymorphImpl",
                "Framework.Abilities.Spells.BanishImpl",
            ],
        ),
        (
            "DestyNova.SwordAndSorcery.Paladin",
            "观看最终首领战中的任一中场剧情；也可在模组设置中开启“提前解锁圣骑士”。",
            "完成普通任务获得100点经验，完成可结算的特别订单获得250点；送礼按喜好获得经验：星之果实茶50点、最爱16点、喜欢9点、普通4点。交谈本身不授予此技能经验。",
            "guidebook.chapter.Epilogue.PaladinSkill",
            [
                "Framework.ModSkills.PaladinExpPatch1.Postfix",
                "Framework.ModSkills.PaladinExpPatch2.Postfix",
                "Framework.ModSkills.PaladinExpPatch3.Postfix",
            ],
        ),
    ):
        # Unlock events/configuration belong only to unlockText. These five
        # skills have no additional skill-wide applicability restriction;
        # branch and effect conditions remain on their own native records.
        skills[identity] = dict(
            unlockText=unlock,
            conditionText="",
            levelingText=growth,
            experienceDetails=None,
            sourceRefs=[handbook + chapter, *(xp + member for member in members)],
        )
    details = skill_experience_details(package)
    sorcery = skills["DestyNova.SwordAndSorcery.Witchcraft"]
    sorcery["experienceDetails"] = details
    sorcery["sourceRefs"] = list(
        dict.fromkeys(
            [
                *sorcery["sourceRefs"],
                *(
                    ref
                    for row in [*details["sources"], *details["exclusions"]]
                    for ref in row["sourceRefs"]
                ),
            ]
        )
    )
    event_ids = {
        "DestyNova.SwordAndSorcery.Rogue": "SnS.Ch1.Mateo.18",
        "DestyNova.SwordAndSorcery.Druidics": "SnS.Ch2.Hector.16",
        "DestyNova.SwordAndSorcery.Bardics": "SnS.Ch3.Cirrus.14",
        "DestyNova.SwordAndSorcery.Witchcraft": "SnS.Ch4.Dandelion.6",
    }
    for identity, event_id in event_ids.items():
        if not any(
            key.split("/")[0] == event_id
            for key in patches[event_id]["change"]["Entries"]
        ):
            raise ValueError("Native skill unlock event required: " + event_id)
        skills[identity]["sourceRefs"].append(patch_ref + event_id)
    skills["DestyNova.SwordAndSorcery.Paladin"]["sourceRefs"].append(
        native + "StardewValley.NPC.getGiftTasteForThisItem"
    )
    captured = json.loads((Path(package) / "facts/combat.json").read_text("utf8"))[
        "skills"
    ]
    for skill in captured:
        # These thirty display conditions were generated solely from native
        # level/parentId in the capture tool. Both remain explicit facts; the
        # four profession columns express them without duplicating a sentence.
        skills[skill["id"]]["branchConditionTextById"] = {
            branch["id"]: "" for branch in skill["branches"]
        }
        if skill["id"] == "DestyNova.SwordAndSorcery.Paladin":
            skills[skill["id"]]["description"] = (
                skill["description"]
                .replace("{{Config}}", "模组设置")
                .replace(
                    "每提升一级，最大生命值增加10点", "每提升一级，最大生命值增加5点"
                )
                .replace(
                    "与NPC交谈或完成任务可提升技能等级。",
                    "完成任务、特别订单或送礼可提升技能等级。",
                )
            )
    return dict(locations=locations, skills=skills)


def _skill_player_text(package, skills):
    """Render public skill wording from explicit native rules and author text.

    The capture keeps the author's unfilled research template for provenance.
    This adapter owns its parameters and emits the recipe only once; it never
    edits the captured facts or infers grants from already-formatted text.
    """
    locale = _read(package, "authors", "sns-i18n-zh")
    player_fields = player_information_fields(package, "modded")["skills"]
    experience_ref = "combat.rules.semantic.SpaceCore.Skills"
    experience_text = (
        Path(package) / "semantics/spacecore/SpaceCore.Skills.decompiled.cs"
    ).read_text("utf8")
    if (
        "GetExperienceFor(farmer, skillName) >= skill.ExperienceCurve[num]"
        not in experience_text
        or "return num + 1;" not in experience_text
    ):
        raise ValueError("Native cumulative custom-skill experience semantics required")
    for skill in skills:
        skill["sourceRefs"] = list(
            dict.fromkeys([*skill["sourceRefs"], experience_ref + "#GetSkillLevel"])
        )
        fields = player_fields[skill["id"]]
        for key in ("levelingText", "unlockText", "conditionText", "experienceDetails"):
            skill[key] = fields[key]
        for branch in skill["branches"]:
            branch["conditionText"] = fields["branchConditionTextById"][branch["id"]]
        own_unlock = {
            "DestyNova.SwordAndSorcery.Rogue": ("rogue-skill.unlock.", 3, "RogueSkill"),
            "DestyNova.SwordAndSorcery.Paladin": (
                "paladin-skill.unlock.",
                5,
                "PaladinSkill",
            ),
        }.get(skill["id"])
        if own_unlock:
            prefix, health, semantic_type = own_unlock
            if skill["id"] == "DestyNova.SwordAndSorcery.Rogue":
                bow = [
                    recipe
                    for level in skill["levels"]
                    for recipe in level["recipes"]
                    if recipe["id"] == "DN.SnS_Bow"
                ]
                if len(bow) != 1 or bow[0]["outputItemId"] != "(O)0":
                    raise ValueError("Captured native bow recipe placeholder required")
                # The recipe asset's object-zero placeholder is not evidence
                # for the custom weapon produced by an uncaptured override.
                bow[0]["outputItemId"] = None
            for level in skill["levels"]:
                number = level["level"]
                notes = [f"最大生命值 +{health}（每提升1级均获得，包括5级和10级）"]
                key = prefix + str(number)
                if key in locale:
                    notes.append(locale[key].replace("^", "\n"))
                if number in (5, 10):
                    notes.append("选择本级职业分支；10级分支依赖5级选择")
                if level["recipes"]:
                    notes.append(
                        "解锁配方："
                        + "、".join(
                            recipe["name"]
                            + (
                                "（实际制作产物关联尚未收录）"
                                if recipe["outputItemId"] is None
                                else ""
                            )
                            for recipe in level["recipes"]
                        )
                    )
                level["text"] = "；".join(notes)
                level["sourceRefs"] = list(
                    dict.fromkeys(
                        [
                            *level["sourceRefs"],
                            "combat.rules.semantic.SwordAndSorcerySMAPI.Framework.ModSkills."
                            + semantic_type
                            + "#GetExtraLevelUpInfo",
                            *(
                                ["combat.rules.author.sns-i18n-zh#" + key]
                                if key in locale
                                else []
                            ),
                            *(
                                ref
                                for recipe in level["recipes"]
                                for ref in recipe["sourceRefs"]
                            ),
                        ]
                    )
                )
        if skill["id"] == "DestyNova.SwordAndSorcery.Bardics":
            # The public handbook cannot depend on the evidence collector's horse.
            skill["description"] = skill["description"].replace("{{HorseName}}", "坐骑")
        elif skill["id"] == "DestyNova.SwordAndSorcery.Paladin":
            # DoLevelPerk adds five health, including profession levels; the
            # authored chapter's ten-point statement conflicts with that rule.
            skill["description"] = (
                skill["description"]
                .replace("{{Config}}", "模组设置")
                .replace(
                    "每提升一级，最大生命值增加10点", "每提升一级，最大生命值增加5点"
                )
                .replace(
                    "与NPC交谈或完成任务可提升技能等级。",
                    "完成任务、特别订单或送礼可提升技能等级。",
                )
            )
            skill["sourceRefs"] = list(
                dict.fromkeys(
                    [
                        *skill["sourceRefs"],
                        "combat.rules.semantic.SwordAndSorcerySMAPI.Framework.ModSkills.PaladinSkill#DoLevelPerk",
                    ]
                )
            )
        if skill["id"] != "DestyNova.SwordAndSorcery.Witchcraft":
            skill["sourceRefs"] = list(
                dict.fromkeys([*skill["sourceRefs"], *fields["sourceRefs"]])
            )
            continue
        level = next(entry for entry in skill["levels"] if entry["level"] == 4)
        if (
            level["recipeIds"] != ["DN.SnS_TeleportCircle"]
            or len(level["recipes"]) != 1
        ):
            raise ValueError("Native sorcery level-four recipe grant required")
        recipe = level["recipes"][0]
        if recipe["id"] != "DN.SnS_TeleportCircle" or not recipe["name"]:
            raise ValueError("Native teleport-circle recipe display required")
        keys = ("level.manacap", "research.spell", "witchcraft.spell.mirror-image.name")
        if any(not isinstance(locale.get(key), str) or not locale[key] for key in keys):
            raise ValueError("Current authored sorcery display resources required")
        level["text"] = "；".join(
            (
                locale["level.manacap"].replace("{{amount}}", "10"),
                locale["research.spell"].replace(
                    "{{name}}", locale["witchcraft.spell.mirror-image.name"]
                ),
                "解锁配方：" + recipe["name"],
            )
        )
        level["sourceRefs"] = list(
            dict.fromkeys(
                [
                    *level["sourceRefs"],
                    *recipe["sourceRefs"],
                    *("combat.rules.author.sns-i18n-zh#" + key for key in keys),
                ]
            )
        )
        skill["sourceRefs"] = list(
            dict.fromkeys([*skill["sourceRefs"], *fields["sourceRefs"]])
        )
    return skills


def _skill_unlock_refs(skills, item_facts, operations):
    """Associate only evidenced native targets with the existing item detail."""
    items = {item["id"]: item for item in item_facts}
    operation = next(
        (row for row in operations if row["id"] == SHIELD_SIGIL_OPERATION), None
    )
    for skill in skills:
        for level in skill["levels"]:
            refs = []

            def add(kind, item_id, *, recipe_id=None, operation_id=None, sources):
                if item_id not in items:
                    raise ValueError(
                        "Skill unlock has no current native item: " + item_id
                    )
                refs.append(
                    dict(
                        id=json.dumps(
                            [
                                "skill-level-unlock",
                                skill["id"],
                                level["level"],
                                kind,
                                recipe_id if recipe_id is not None else operation_id,
                                item_id,
                            ],
                            ensure_ascii=False,
                            separators=(",", ":"),
                        ),
                        kind=kind,
                        itemId=item_id,
                        recipeId=recipe_id,
                        operationId=operation_id,
                        sourceRefs=list(
                            dict.fromkeys([*level["sourceRefs"], *sources])
                        ),
                    )
                )

            for recipe in level["recipes"]:
                if recipe["outputItemId"] is not None:
                    add(
                        "recipe-output",
                        recipe["outputItemId"],
                        recipe_id=recipe["id"],
                        sources=recipe["sourceRefs"],
                    )
            if skill["id"] == "DestyNova.SwordAndSorcery.Paladin":
                for item_id, minimum in SHIELD_SIGIL_TARGET_LEVELS:
                    if minimum != level["level"]:
                        continue
                    if operation is None or item_id not in operation["targetIds"]:
                        raise ValueError(
                            "Native shield unlock operation target required"
                        )
                    add(
                        "equipment-option",
                        item_id,
                        operation_id=operation["id"],
                        sources=operation["sourceRefs"],
                    )
            level["unlockRefs"] = refs
    return skills


def _vanilla_locations(monsters, locations, spawns):
    """Native generation branches are regions, not encounter probabilities."""
    source = "combat.rules.semantic.MineShaft.Combat"
    regions = (
        (
            "0",
            "矿井：浅层",
            1,
            39,
            [
                "Green Slime",
                "Bug",
                "Duggy",
                "Rock Crab",
                "Fly",
                "Grub",
                "Stone Golem",
                "Bat",
                "Blue Squid",
                "Carbon Ghost",
            ],
            (
                "浅层按楼层、地块Diggable、离入口距离和前置随机分支顺序生成。危险模式："
                "15–30层以蓝色鱿鱼替代普通蛆/苍蝇分支，31–39层可有碳幽灵；"
                "各分支前提不能相加为独立总概率。"
            ),
        ),
        (
            "40",
            "矿井：冰霜层",
            40,
            79,
            [
                "Frost Jelly",
                "Dust Spirit",
                "Frost Bat",
                "Ghost",
                "Skeleton",
                MAGE,
                "Putrid Ghost",
                "Spider",
                "Grub",
                "Haunted Skull",
                "Stick Bug",
            ],
            "普通模式50层后可生成幽灵，70层后主分支为骷髅；危险模式加入腐臭幽灵、跳跃蜘蛛、骷髅法师、幽灵骷髅及伪装树枝虫。生成有离入口距离和每层只加一只幽灵等限制。",
        ),
        (
            "80",
            "矿井：熔岩层",
            80,
            119,
            [
                "Sludge",
                "Lava Bat",
                "Metal Head",
                "Shadow Brute",
                "Shadow Shaman",
                "Lava Crab",
                "Squid Kid",
                "Shadow Sniper",
            ],
            (
                "按顺序判定暗区蝙蝠、史莱姆、金属头、暗影狂徒、暗影萨满、熔岩蟹及90层后鱿鱼娃。"
                "危险模式额外加入暗影狙击手，史莱姆分支由15%改为5%；"
                "这些是到达各分支后的条件概率。"
            ),
        ),
        (
            "121",
            "骷髅洞穴",
            121,
            None,
            [
                "Mummy",
                "Carbon Ghost",
                "Lava Bat",
                "Iridium Bat",
                "Bug",
                "Serpent",
                "Royal Serpent",
                "Pepper Rex",
                "Sludge",
                "Iridium Crab",
                "Big Slime",
                "Squid Kid",
            ],
            (
                "内部mineLevel=洞穴层数+120。木乃伊区可先生成碳幽灵；"
                "蛇分支危险模式换为皇家飞蛇；"
                "内部171层起可有铱蝠、126层起可有霸王喷火龙、146层起可有铱蟹。"
                "恐龙层、史莱姆层、暗层优先改变候选。沙漠节雕像可改变装甲虫及木乃伊。"
            ),
        ),
        (
            "77377",
            "采石场矿井与采石场变体",
            77377,
            77377,
            ["Haunted Skull", "Green Slime", "Skeleton", MAGE],
            "采石场矿井及矿井中的采石场变体；幽灵骷髅、矿石史莱姆和强化骷髅的生成受地图位置及楼层奇偶等条件影响。",
        ),
    )
    difficulty = (
        "危险模式先比较怪物GetBaseDifficultyLevel与地点GetAdditionalDifficulty，仅补差额；"
        "基础BuffForAdditionalDifficulty按难度改变生命、伤害和防御，子类可覆盖。"
        "普通矿井到过底层后的mineMonster基础解析也可增加随机生命/伤害、防御及missChance；不把基础表当角色实例最终结果。"
    )
    for area, name, low, high, candidates, text in regions:
        identity = "StardewValley.Locations.MineShaft:getMineArea:" + area
        locations[identity] = _row(
            identity,
            name,
            refs=[source],
            regionText=(
                "独立的单层洞穴；普通矿井中也可能出现采石场主题楼层"
                if area == "77377"
                else ""
            ),
            spawnContextText="",
            monsterIds=[],
            spawnIds=[],
            floorRange=dict(min=low, max=high),
        )
        spawns.append(
            _row(
                identity + ":getMonsterForThisLevel",
                name + "生成规则",
                refs=[source],
                description=text,
                condition=text,
                locationIds=[identity],
                monsterIds=[m for m in candidates if m in monsters],
                choices=[],
                methodText="原生getMonsterForThisLevel顺序条件分支",
                countText="由地图与可生成格数决定",
                probabilityText="具体分支受楼层、危险难度、区域类型及此前判定影响，不能直接汇总为每层概率。",
                timingText="生成当前矿井楼层时",
                variantText=difficulty,
            )
        )
    identity = "StardewValley.Locations.VolcanoDungeon"
    source = "combat.rules.semantic.StardewValley.Locations.VolcanoDungeon"
    text = (
        "生成格远离出入口；地下沙格生成熔岩地鼠，蘑菇层生成伪熔岩菇，其余格生成熔岩精灵，"
        "5层以上可等概率改为熔岩火花。独立spawn_points最多抽7格：先25%尝试合适岩浆位置的熔岩潜伏者，"
        "未成功再20%尝试炽热头，最后回退老虎史莱姆；尖刺怪由专用地图标记生成。"
    )
    locations[identity] = _row(
        identity,
        "火山地牢",
        refs=[source],
        description="姜岛北部的多层火山洞穴，顶层设有锻造台。",
        regionText="第1–9层为探索区域，第10层为锻造台",
        spawnContextText="",
        monsterIds=[],
        spawnIds=[],
        floorRange=dict(min=0, max=10),
    )
    spawns.append(
        _row(
            identity + ":generateContents",
            "火山地牢生成",
            refs=[source],
            description=text,
            locationIds=[identity],
            monsterIds=[
                "Magma Duggy",
                "False Magma Cap",
                "Magma Sprite",
                "Magma Sparker",
                "Lava Lurk",
                "Hot Head",
                "Tiger Slime",
                "Spiker",
            ],
            choices=[],
            methodText="地图生成格与专用spawn_points两条实际规则",
            countText="普通生成格按monsterChance；专用spawn_points最多7次；尖刺怪由标记决定",
            probabilityText="25%/20%为顺序条件判定，熔岩位置尝试失败可继续回退，不是总遭遇率。",
            timingText="生成楼层时",
        )
    )
    spawns.append(
        _row(
            identity + ":performTenMinuteUpdate",
            "火山飞行怪追加生成",
            refs=[source],
            condition="level>0且level!=5；现有Bat数少于当前玩家数×4",
            locationIds=[identity],
            monsterIds=["Magma Sprite", "Magma Sparker"],
            choices=[],
            methodText="每10游戏分钟10%尝试从地图边缘生成1只飞行怪",
            countText="通过条件时1只",
            probabilityText="10%是每10分钟的条件触发；第5层不追加。5层以上50%为熔岩火花，其余熔岩精灵。",
            timingText="每10游戏分钟",
        )
    )
    spawns.append(
        _row(
            identity + ":BreakableContainer:174",
            "火山桶中的矮人哨兵",
            refs=["combat.rules.semantic.StardewValley.Objects.BreakableContainer"],
            condition="破坏原生容器174；第5层x=34的固定金色熔岩菇桶排除此怪物结果",
            locationIds=[identity],
            monsterIds=["Dwarvish Sentry"],
            choices=[],
            methodText="容器releaseContents分支生成",
            countText="符合哨兵分支时1只",
            probabilityText="普通桶：75%分支中80%后七选一的第2项，或前75%未中时直接生成；固定特殊桶不生成。",
            timingText="破坏容器时",
        )
    )
    outdoor = (
        (
            "Woods",
            "秘密森林",
            ["Green Slime", "Frost Jelly"],
            "每天首次共享载入时最多50次随机格尝试，每次25%且格可放置才生成；春夏绿史莱姆，秋季绿/冰霜随机，冬季冰霜。",
            "StardewValley.Locations.Woods",
        ),
        (
            "BugLand",
            "突变虫穴",
            ["Grub", "Fly"],
            "每天在指定的可生成位置逐格尝试，33%概率生成强化蛆；仅在位置可用且现有怪物少于50只时生成。玩家留在此处时，每10游戏分钟另有20%概率追加强化苍蝇。",
            "StardewValley.Locations.BugLand",
        ),
        (
            "IslandWest",
            "姜岛西部：老虎史莱姆林",
            ["Tiger Slime"],
            "共享状态初始化时在矩形(28,24,19,8)尝试5个随机格，可放置才生成老虎史莱姆。",
            "StardewValley.Locations.IslandWest",
        ),
        (
            "IslandSecret",
            "姜岛神秘森林",
            ["Sludge", "Tiger Slime"],
            "每日首次共享初始化：矩形(13,15,7,6)尝试5个高等级史莱姆可用格，另在(42,34)/(38,33)生成两只老虎史莱姆。",
            "StardewValley.Locations.IslandSecret",
        ),
        (
            "Farm",
            "农场：夜间怪物与松露蟹",
            [
                "Green Slime",
                "Frost Jelly",
                "Sludge",
                "Wilderness Golem",
                "Iridium Golem",
                "Shadow Brute",
                "Bat",
                "Frost Bat",
                "Lava Bat",
                "Iridium Bat",
                "Serpent",
                "Truffle Crab",
            ],
            (
                "夜间生成开关启用、19:00后、无farmEvent时，"
                "每10分钟按1/4−团队平均日幸运/2尝试，再分飞行/地面类型；"
                "战斗等级决定候选。另有猪挖松露时的松露蟹规则，不依赖夜间生成开关。"
            ),
            "StardewValley.Farm",
        ),
    )
    for location_id, name, candidates, text, native_type in outdoor:
        source = "combat.rules.semantic." + native_type
        locations[location_id] = _row(
            location_id,
            "农场" if location_id == "Farm" else name,
            refs=[source],
            regionText="",
            spawnContextText="",
            monsterIds=[],
            spawnIds=[],
            floorRange=None,
        )
        spawns.append(
            _row(
                location_id + ":" + native_type + ":native-spawns",
                name + "生成规则",
                refs=[source],
                description=text,
                condition=text,
                locationIds=[location_id],
                monsterIds=candidates,
                choices=[],
                methodText="原生地点条件生成",
                countText="以此规则的尝试数、地图可用位置及状态为准",
                probabilityText="条件规则，不能当整张地图遭遇率",
                timingText=text,
            )
        )
    locations["WitchHut"] = _row(
        "WitchHut",
        "女巫小屋",
        refs=["combat.rules.semantic.GameLocation.Combat"],
        regionText="",
        spawnContextText="",
        monsterIds=[],
        spawnIds=[],
        floorRange=None,
    )
    spawns.append(
        _row(
            "WitchHut:setUpLocationSpecificFlair:cursed-doll",
            "女巫小屋诅咒娃娃",
            refs=[
                "combat.rules.semantic.GameLocation.Combat",
                "combat.rules.semantic.StardewValley.Monsters.Bat",
            ],
            condition="cursed_doll邮件、地图无玩家；数量由childrenTurnedToDoves统计决定",
            locationIds=["WitchHut"],
            monsterIds=[CURSED_DOLL],
            choices=[],
            methodText="使用Bat(position,-666)构造诅咒娃娃",
            countText="首次1只，多于1/2/3名变为鸽子的孩子时依次补充",
            probabilityText="原生条件生成，不是独立随机掉落",
            timingText="setup地点共享状态时",
        )
    )


def _extra_drops(monsters, drops, modded):
    def add(rule, targets, entries, text, typename, pack="V"):
        rows = []
        for item, quantity, chance, condition in entries:
            rows.append(
                dict(
                    itemId=item,
                    specialToken=None,
                    quantity=quantity,
                    probability=chance,
                    probabilityKind="conditional-rule",
                    conditionText=condition,
                    text=condition,
                )
            )
        related = [
            m
            for m, fact in monsters.items()
            if m in targets or fact.get("baseMonsterId") in targets
        ]
        drops.append(
            _row(
                rule,
                text,
                pack,
                ["combat.rules.semantic." + typename],
                monsterIds=related,
                locationIds=[],
                rolls=rows,
                ruleText=text,
            )
        )

    add(
        "Ghost:getExtraDropItems",
        ["Ghost", "Carbon Ghost", "Putrid Ghost"],
        [
            (
                "(O)875",
                1,
                0.095,
                "Wizard特殊订单活动且主玩家未收到或待收ectoplasmDrop邮件",
            )
        ],
        "幽灵系任务额外掉落：灵外质9.5%；不替换基础掉落。",
        "StardewValley.Monsters.Ghost",
    )
    add(
        "DinoMonster:getExtraDropItems",
        ["Pepper Rex"],
        [
            ("(O)107", 1, 0.10000000149011612, "先判定恐龙蛋"),
            *[
                (f"(O){i}", 1, None, "未掉恐龙蛋时，580/583/584三种恐龙骨骼等概率选一")
                for i in (580, 583, 584)
            ],
        ],
        "霸王喷火龙额外掉落：先10%恐龙蛋，否则三种骨骼等概率选一；这些结果互斥。",
        "StardewValley.Monsters.DinoMonster",
    )
    add(
        "Bug:getExtraDropItems:armored",
        ["Bug"],
        [("(O)874", 1, 0.1, "isArmoredBug=true")],
        "装甲虫额外10%掉落神秘种子；需先能击杀该实例。",
        "StardewValley.Monsters.Bug",
    )
    for typename, targets in (
        ("Mummy", ["Mummy"]),
        ("Serpent", ["Serpent", "Royal Serpent"]),
    ):
        add(
            typename + ":getExtraDropItems",
            targets,
            [("(O)485", 1, 0.002, "")],
            "额外0.2%掉落珍奇乌鸦。",
            "StardewValley.Monsters." + typename,
        )
    add(
        "Skeleton:getExtraDropItems",
        ["Skeleton", "Skeleton Mage"],
        [("(W)5", 1, 0.04, "")],
        "骷髅系额外4%掉落骨剑。",
        "StardewValley.Monsters.Skeleton",
    )
    add(
        "MetalHead:getExtraDropItems",
        ["Metal Head"],
        [
            (
                "(H)51",
                1,
                None,
                "(该原生名称累计击杀数+存档原生uniqueIDForThisGame)%100==0",
            )
        ],
        "金属头额外掉落乡巴佬发髻：取决于原生累计击杀与世界ID，不是每次独立1%。",
        "StardewValley.Monsters.MetalHead",
    )
    add(
        "RockGolem:getExtraDropItems:Wilderness",
        ["Wilderness Golem"],
        [
            ("(H)40", 1, 0.0001, "先判定帽子"),
            ("(O)273", None, 0.0825, "帽子未中且春季；随机2–5个"),
        ],
        "荒野石魔：先以1/10000概率掉帽子，否则春季以33/400概率掉2–5个稻种。",
        "StardewValley.Monsters.RockGolem",
    )
    add(
        "RockGolem:getExtraDropItems:Iridium",
        ["Iridium Golem"],
        [
            ("(O)386", None, None, "while随机<0.2时各增加1个，可为0"),
            *[
                (
                    f"(O)SkillBook_{i}",
                    1,
                    None,
                    "先1%触发，再从五项原版技能书中等概率选择",
                )
                for i in range(5)
            ],
            ("(O)527", 1, 0.001, ""),
            ("(H)40", 1, 0.0002, ""),
        ],
        "铱石魔：独立循环50%追加当季浣熊种子，循环20%追加铱矿；独立1%五技能书选一、0.1%戒指、1/5000概率帽子。种子由Utility当前季节规则返回。",
        "StardewValley.Monsters.RockGolem",
    )
    slime_targets = ["Green Slime", "Frost Jelly", "Sludge", "Tiger Slime"]
    add(
        "GreenSlime:getExtraDropItems:colour",
        slime_targets,
        [
            ("(O)388", None, 1, "非老虎；R50–100/G25–50/B≤25：3–6木材"),
            ("(O)709", 1, 0.1, "同棕色分支，额外10%硬木"),
            (
                "(O)382",
                1,
                1,
                "否则RGB均<80：煤炭；另有553/539各5%坐标/天数种子随机判定",
            ),
            ("(O)553", 1, 0.05, "黑色分支"),
            ("(O)539", 1, 0.05, "黑色分支"),
            ("(O)384", 2, 1, "否则R>200/G>180/B<50"),
            ("(O)378", 2, 1, "否则R>220且90<G<150且B<50"),
            ("(O)338", None, 1, "否则RGB均>230，R为奇数1个；G也奇数再1个"),
            ("(O)380", 1, 1, "白色分支R为偶数"),
            ("(O)72", 1, 1, "白色分支RGB均为偶数或颜色为纯白"),
            ("(O)390", 2, 1, "否则RGB均>150"),
            (
                "(O)386",
                2,
                1,
                "否则R>150/B>180/G<50，且specialNumber按第一代4/后代2可整除",
            ),
            ("(O)485", 1, 0.005, "同紫色分支且第一代"),
        ],
        "史莱姆颜色分支按顺序互斥，颜色是原生规则属性，不以翻译名称推断颜色。",
        "StardewValley.Monsters.GreenSlime",
    )
    add(
        "GreenSlime:getExtraDropItems:eggs",
        slime_targets,
        [
            ("(O)680", 1, 1, "slimeHutchBuilt且specialNumber=1且Name=Green Slime"),
            ("(O)413", 1, 1, "同条件Name=Frost Jelly"),
            ("(O)857", 1, 1, "同条件Name=Tiger Slime"),
            (
                "(O)876",
                1,
                1,
                "prismatic=true；原程序订单Where集合非null检查恒成立，返回仅七彩胶冻列表并覆盖本方法先前结果",
            ),
        ],
        "史莱姆蛋由原生specialNumber及建筑邮件控制；七彩史莱姆方法返回单独任务掉落。",
        "StardewValley.Monsters.GreenSlime",
    )
    add(
        "GreenSlime:getExtraDropItems:Tiger",
        ["Tiger Slime"],
        [
            ("(H)91", 1, 0.001, "独立帽子判定"),
            ("(O)831", None, 0.1, "先10%触发，至少1个，之后每次50%再增加1"),
            ("(O)829", 1, 0.1, "831未触发后再10%"),
            ("(O)833", None, 0.02, "831及829都未触发后再2%；至少1个，之后50%循环"),
            ("(O)835", 1, 0.006, "前三项均未触发后再0.6%"),
        ],
        "老虎史莱姆帽子独立；831/829/833/835是顺序else-if互斥分支，不能把条件概率当总概率。",
        "StardewValley.Monsters.GreenSlime",
    )
    add(
        "Bat:getExtraDropItems:HauntedSkull",
        ["Haunted Skull"],
        [
            *[
                (item, 1, None, "约1/7概率的主分支中11项等概率选一；衣物分支再6选1")
                for item in (
                    "(P)10",
                    "(P)12",
                    "(S)1004",
                    "(S)1014",
                    "(S)1263",
                    "(S)1262",
                )
            ],
            ("(W)2", 1, None, "约1/7概率的主分支的11选1之一，武器自带Vampiric附魔"),
            *[
                (
                    f"(O){i}",
                    1,
                    None,
                    "约1/7概率的主分支11选1候选；768+769成对至少一次，33%循环追加",
                )
                for i in (288, 534, 531, 768, 769, 581, 582, 725, 86, 275, 749)
            ],
            ("(O)273", None, 0.25, "主分支未触发且冬季；至少1个并40%循环追加"),
            (
                "(M)CursedMannequinMale",
                1,
                None,
                "主分支未触发后1%人偶分支再50%男女二选一",
            ),
            ("(M)CursedMannequinFemale", 1, None, "同一1%人偶分支另一50%候选"),
            ("(O)279", 1, 0.001502, "主分支未触发后的独立分支"),
        ],
        "幽灵骷髅约1/7概率的主分支11选1并立即返回；金库邮件ccVault决定275/749候选。未中主分支才检查冬稻种、人偶及魔法糖冰棍。",
        "StardewValley.Monsters.Bat",
    )
    add(
        "BigSlime:getExtraDropItems:heldItem",
        ["Big Slime"],
        [],
        "大型史莱姆持有heldItem时完整返还该原生物品；无持有物时无此额外结果。持有物由生成构造器及地点规则决定。",
        "StardewValley.Monsters.BigSlime",
    )
    add(
        "GameLocation:monsterDrop:modifiers",
        list(monsters),
        [
            (
                "(O)MysteryBox",
                1,
                None,
                "原生tryRollMysteryBox(1%+团队平均日幸运/10+幸运等级×0.8%)，未采集精通时",
            ),
            (
                "(O)GoldenMysteryBox",
                1,
                None,
                "同一判定，已解锁采集精通时替代普通谜之盒",
            ),
        ],
        (
            "击杀掉落链："
            "窃贼戒指526按实例Name重抽基础表并再次调用getExtraDropItems；"
            "Book_Void有3%复制此前列表。"
            "谜之盒须主玩家sawQiPlane邮件，基准概率再乘未读Book_Mystery的66%或已读的88%；"
            "采集精通决定普通/金色。不能把所有概率乘2。"
        ),
        "GameLocation.Combat",
    )
    if modded:
        add(
            "SNS:DuskspireMonster:death:Heart",
            ["Duskspire Behemoth", "Duskspire Remnant"],
            [
                (
                    "(O)DN.SnS_DuskspireHeart",
                    1,
                    1,
                    "正常死亡分支；按Boss/残影代码给予或生成物品碎屑",
                )
            ],
            "暮塔死亡动画12.3秒后给予暮塔之心：终章直接进背包，残影生成物品碎屑。此独立交付不在monsterDrop列表中，不被窃贼戒指重抽或Book_Void列表复制。",
            "SwordAndSorcerySMAPI.DuskspireMonster",
            "SNS",
        )


def _constructor_drops(monsters, drops):
    """Constructor/state additions are distinct from virtual extra-drop calls.

    They are not inherited onto SpaceCore entities which reparse another data
    record, nor onto FTM replacement Loot or later makeTigerSlime resets.
    """

    def add(identity, targets, entries, text, native_type):
        rolls = [
            dict(
                itemId=item,
                quantity=quantity,
                probability=chance,
                probabilityKind="conditional-rule",
                conditionText=condition,
                text=condition,
                specialToken=None,
            )
            for item, quantity, chance, condition in entries
        ]
        drops.append(
            _row(
                identity,
                text,
                refs=["combat.rules.semantic." + native_type],
                monsterIds=[m for m in targets if m in monsters],
                locationIds=[],
                rolls=rolls,
                ruleText=text
                + (
                    " 此为构造/状态列表追加，须仍保留该列表；"
                    "后续parseMonsterInfo、makeTigerSlime、FTM Loot等明确重写会替换，不泛化到所有同色或同类怪物。"
                ),
            )
        )

    add(
        "GreenSlime:constructor:mineLevel:eggs",
        ["Green Slime", "Frost Jelly", "Sludge"],
        [
            (
                "(O)680",
                1,
                0.01,
                "原生GreenSlime(pos,mineLevel)且mineLevel<40，slimeHutchBuilt",
            ),
            ("(O)413", 1, 0.01, "40≤mineLevel<80且slimeHutchBuilt"),
            ("(O)437", 1, 0.01, "80≤mineLevel≤120且slimeHutchBuilt"),
            (
                "(O)439",
                1,
                0.01,
                "mineLevel>120但不在77377..77386且非9999899的保留分支；slimeHutchBuilt",
            ),
        ],
        "史莱姆构造器独立蛋掉落；与getExtraDropItems的specialNumber=1规则分别判定。",
        "StardewValley.Monsters.GreenSlime",
    )
    add(
        "GreenSlime:constructor:mineLevel:purple-minerals",
        ["Sludge"],
        [
            (
                "(O)386",
                None,
                None,
                "mineLevel>120且非77377..77386/9999899；while随机<8%时每轮追加1，数量可为0",
            ),
            ("(O)337", 1, 0.009, "同一紫史莱姆构造分支；独立0.9%"),
        ],
        "紫史莱姆构造器追加铱矿循环及铱锭；不是颜色额外掉落的替代。",
        "StardewValley.Monsters.GreenSlime",
    )
    add(
        "GreenSlime:constructor:GoldCoin",
        ["Green Slime", "Frost Jelly", "Sludge"],
        [
            (
                "(O)GoldCoin",
                None,
                0.001,
                (
                    "原生带mineLevel构造器；0.1%触发至少1枚，"
                    "此后每轮以0.1+min(floor(DaysPlayed/28)×8%,55%)概率再追加1枚；9999899后续会清空此结果"
                ),
            )
        ],
        "金色史莱姆金币分支：触发与后续循环分开，不能把循环概率当每只掉落率。",
        "StardewValley.Monsters.GreenSlime",
    )
    add(
        "GreenSlime:constructor:9999899:replace-drops",
        ["Sludge"],
        [
            ("(O)394", 1, 0.02, "mineLevel==9999899，清空此前objectsToDrop后独立判定"),
            ("(O)60", 1, 0.02, "同一特殊分支独立判定"),
            ("(O)62", 1, 0.02, "独立判定"),
            ("(O)797", 1, 0.01, "独立判定"),
            ("(O)413", 1, 0.03, "slimeHutchBuilt时独立判定"),
            ("(O)766", None, None, "while NextBool为真时每轮追加1；可为0件"),
        ],
        "姜岛神秘森林青绿色史莱姆使用9999899特殊构造，替换此前基础/矿石/蛋/金币列表后采用这些独立结果。",
        "StardewValley.Monsters.GreenSlime",
    )
    add(
        "GreenSlime:mateWith:purple-minerals",
        ["Green Slime", "Frost Jelly", "Sludge"],
        [
            (
                "(O)386",
                None,
                None,
                "成功繁殖且子代非Tiger Slime、R>100/B>100/G<50；重读Sludge后while随机<0.1各追加1",
            ),
            ("(O)337", 1, 0.01, "同一子代紫色分支独立判定"),
        ],
        "繁殖子代的紫色分支独立于矿井构造器；不以“看起来是紫色”猜测其出生路径。",
        "StardewValley.Monsters.GreenSlime",
    )
    add(
        "RockGolem:constructor:difficultyMod",
        ["Wilderness Golem", "Iridium Golem"],
        [
            ("(O)749", 1, 0.05, "int difficultyMod≥5"),
            ("(O)770", 1, 0.2, "int difficultyMod≥5"),
            ("(O)386", 1, 0.01, "int difficultyMod≥10，独立第1轮"),
            ("(O)386", 1, 0.01, "int difficultyMod≥10，独立第2轮（不去重）"),
            ("(O)74", 1, 0.001, "int difficultyMod≥10"),
            ("(O)337", 1, 0.03, "构造器最终Name==Iridium Golem，独立第1轮"),
            ("(O)337", 1, 0.03, "构造器最终Name==Iridium Golem，独立第2轮"),
        ],
        "农场石魔int difficultyMod构造追加掉落，与该类getExtraDropItems再次判定的结果分开。",
        "StardewValley.Monsters.RockGolem",
    )
    add(
        "Grub:constructor-or-setHard:456",
        ["Grub"],
        [
            (
                "(O)456",
                1,
                0.1,
                "Grub(pos,hard=true)构造或调用setHard时追加；非普通蛆的无条件结果",
            )
        ],
        "强化蛆的构造/设硬状态额外列表。",
        "StardewValley.Monsters.Grub",
    )
    add(
        "RockCrab:makeStickBug:replace-drops",
        ["Stick Bug"],
        [
            (
                "(O)858",
                None,
                1,
                "makeStickBug先清空objectsToDrop；至少1个，此后每次NextBool成功再追加1个",
            ),
            ("(O)829", 1, 1, "同次makeStickBug固定追加1件"),
        ],
        "树枝虫变体替换基础螃蟹掉落列表；Name改为Stick Bug，生命设700、伤害20后再按地点难度处理。",
        "StardewValley.Monsters.RockCrab",
    )
    add(
        "BigSlime:constructor:heldItem",
        ["Big Slime"],
        [
            ("(O)221", 1, 0.01, "mineArea≥40，先1%设置持有物"),
            ("(O)858", 1, 0.1, "Game1.mine额外难度>0，10%重设持有物"),
            ("(O)896", 1, 0.005, "额外难度>0且858分支未中后再0.5%重设持有物"),
            (
                "(O)930",
                1,
                0.5,
                "SC_NO_FOOD特殊订单规则活动，最后50%重设持有物，覆盖此前结果",
            ),
        ],
        "大型史莱姆只保留最后设置的一个heldItem；不是四种物品同时掉落，死亡的extra方法返回该持有物。",
        "StardewValley.Monsters.BigSlime",
    )
    add(
        "Monster:InitializeForLocation:conditional-items",
        list(monsters),
        [
            (
                "(O)72",
                1,
                None,
                "mineMonster且至少到过矿井底层，按0.1%+额外难度×0.1%触发后，与74等概率二选一",
            ),
            ("(O)74", 1, None, "同一触发的另一50%候选，不与72同时生成"),
            (
                "(O)890",
                1,
                None,
                "DROP_QI_BEANS活动；实例原生Name=Dust Spirit时2%，其余5%",
            ),
            (
                "(O)CalicoEgg",
                None,
                None,
                "沙漠节且MineShaft内部level>120、非sideBranch：min(50%,2%+(rating×5+level−120)×0.2%)触发，产1–3个",
            ),
        ],
        "每实例InitializeForLocation仅执行一次的条件列表追加：矿井底层、齐豆与沙漠节分支独立。",
        "StardewValley.Monsters.Monster",
    )


def _kill_and_mine_drops(monsters, locations, spawns, drops):
    mine_locations = list(
        dict.fromkeys(
            identity
            for spawn in spawns
            for identity in spawn["locationIds"]
            if identity.startswith("StardewValley.Locations.MineShaft:")
        )
    )

    def mine_scope(minimum, maximum, scope_rule_id):
        # These intervals come from the native code branches below. The
        # existing location facts use the same internal MineShaft numbering.
        identities = [
            identity
            for identity in mine_locations
            if (
                locations[identity]["floorRange"]["max"] is None
                or locations[identity]["floorRange"]["max"] >= minimum
            )
            and (maximum is None or locations[identity]["floorRange"]["min"] <= maximum)
        ]
        if not identities:
            raise ValueError(
                "Native mine reward branch has no supported location: " + scope_rule_id
            )
        return dict(
            locationScope="only",
            locationIds=identities,
            mineLevelRange=dict(min=minimum, max=maximum),
            scopeRuleId=scope_rule_id,
        )

    def rolls(entries):
        result = []
        for entry in entries:
            item, quantity, chance, condition = entry[:4]
            row = dict(
                itemId=item,
                quantity=quantity,
                probability=chance,
                probabilityKind="conditional-rule",
                conditionText=condition,
                text=condition,
                specialToken=None,
            )
            if len(entry) == 5:
                row["player"] = deepcopy(entry[4])
            result.append(row)
        return result

    drops.append(
        _row(
            "GameLocation:monsterDrop:post-list",
            "击杀后独立条件掉落",
            refs=[
                "combat.rules.semantic.GameLocation.Combat",
                "combat.rules.semantic.Utility.Combat",
            ],
            monsterIds=list(monsters),
            locationIds=[],
            rolls=rolls(
                [
                    (
                        "(O)Book_Void",
                        1,
                        None,
                        "总击杀>10；初次1/10000+击杀数×3/200000，已记voidBookDropped则1/2000；触发后记录该邮件",
                    ),
                    (
                        "(O)292",
                        1,
                        0.1,
                        "实际地点为Woods；独立10%",
                        dict(
                            locationScope="only",
                            locationIds=["Woods"],
                            mineLevelRange=None,
                            scopeRuleId="GameLocation:monsterDrop:woods-seed",
                        ),
                    ),
                    (
                        "(O)896",
                        1,
                        None,
                        "金核桃≥100、危险怪物、hardModeMonstersKilled>50时按0.1%+幸运等级/5000",
                    ),
                    (
                        "(O)858",
                        1,
                        None,
                        "金核桃≥100且危险怪物；896分支未中后按0.8%+幸运等级×0.2%",
                    ),
                    (
                        "(O)GoldenAnimalCracker",
                        1,
                        None,
                        "农耕精通；trySpawnRareObject用1.5系数：3/2000×(1+团队平均日幸运)",
                    ),
                    *[
                        (
                            f"(O)SkillBook_{i}",
                            1,
                            None,
                            "游戏天数>2；9/10000触发后五原版技能书等概率选一",
                        )
                        for i in range(5)
                    ],
                    (
                        None,
                        1,
                        0.003,
                        "游戏天数>2；原生随机外观查询：20%家具，否则再25%指定帽子，否则指定原生上衣范围；彼此互斥",
                        dict(
                            conditionText="已游玩超过2天；随机选择家具、帽子或上衣",
                            noteText="随机外观查询，不是每次都给同一件物品。",
                        ),
                    ),
                    (
                        None,
                        1,
                        0.033,
                        "区域已解锁秘密笔记且仍有可生成未读笔记时，调用原生秘密笔记选择",
                        dict(
                            conditionText="已解锁秘密笔记，且仍有可获得的未读笔记",
                            noteText="从当前可获得的笔记中选择一张。",
                        ),
                    ),
                ]
            ),
            ruleText=(
                "这些发生在基础/extra掉落列表处理之后，"
                "不属于Book_Void对之前列表的3%复制范围；"
                "矿井特殊接管分支不调用此基础链。动态外观/未读笔记结果保留原生查询语义，"
                "不伪造固定物品ID。"
            ),
        )
    )
    trinket_ids = (
        "FrogEgg",
        "MagicQuiver",
        "FairyBox",
        "ParrotEgg",
        "IceRod",
        "IridiumSpur",
        "BasiliskPaw",
    )
    drops.append(
        _row(
            "Trinket:TrySpawnTrinket:monsterDrop",
            "怪物自然饰品掉落",
            refs=[
                "combat.equipment.game:StardewValley.Objects.Trinkets.Trinket",
                "combat.equipment.vanilla:Data/Trinkets",
            ],
            monsterIds=list(monsters),
            locationIds=[],
            rolls=rolls(
                [
                    (
                        "(TR)" + identity,
                        1,
                        None,
                        "自然饰品触发后，从DropsNaturally=true的7项等概率选择1项；不是全部同时掉落",
                    )
                    for identity in trinket_ids
                ]
            ),
            ruleText=(
                "须玩家原生trinketSlots统计非0。概率："
                "先取0.4%+怪物MaxHealth/100000；"
                "飞行且MaxHealth≥150加0.2%，Leaper减0.5%；"
                "该部分上限2.5%，再加日幸运/25与幸运等级×133/100000。"
                "monsterDrop的chanceModifier为1。"
            ),
        )
    )
    initialization = next(
        drop
        for drop in drops
        if drop["id"] == "Monster:InitializeForLocation:conditional-items"
    )
    for roll in initialization["rolls"]:
        if roll["itemId"] == "(O)CalicoEgg":
            roll["player"] = mine_scope(
                121, None, "Monster:InitializeForLocation:desert-festival-egg"
            )
    targets = list(
        dict.fromkeys(
            monster
            for spawn in spawns
            if any(identity in mine_locations for identity in spawn["locationIds"])
            for monster in spawn["monsterIds"]
        )
    )
    entries = [
        (
            "(O)808",
            1,
            0.001,
            "矿井内部层>121、没有hasSpecialItem、科罗布斯10心、住宅升级≥1、未婚/未室友/未订婚；此分支成功时替代整个普通掉落链",
            dict(
                conditionText="骷髅洞穴第2层起；科罗布斯10心、住宅至少升级一次，且未婚、未同居或订婚；本只没有其他特殊奖励",
                **mine_scope(122, None, "MineShaft:monsterDrop:shadow-pendant"),
            ),
        )
    ]
    pool_rule = "MineShaft:getSpecialItemForThisMineLevel:"
    pools = (
        (
            pool_rule + "normal:early",
            0,
            19,
            "正常难度level<20，六项等概率",
            ["(W)16", "(W)24", "(B)504", "(B)505", "(O)516", "(O)518"],
        ),
        (
            pool_rule + "normal:shallow",
            20,
            39,
            "正常难度20≤level<40，七项等概率",
            ["(W)22", "(W)24", "(B)504", "(B)505", "(O)516", "(O)518", "(W)15"],
        ),
        (
            pool_rule + "normal:frost-first",
            40,
            59,
            "正常难度40≤level<60，七项等概率",
            ["(W)6", "(W)26", "(W)15", "(B)510", "(O)517", "(O)519", "(W)27"],
        ),
        (
            pool_rule + "normal:frost-second",
            60,
            79,
            "正常难度60≤level<80，七项等概率",
            ["(W)26", "(W)27", "(B)508", "(B)510", "(O)517", "(O)519", "(W)19"],
        ),
        (
            pool_rule + "normal:lava-first",
            80,
            99,
            "正常难度80≤level<100，八个候选槽；W48保留两次权重；W3附十字军",
            ["(W)48", "(W)48", "(B)511", "(B)513", "(W)18", "(W)28", "(W)52", "(W)3"],
        ),
        (
            pool_rule + "normal:lava-second",
            100,
            119,
            "正常难度100≤level<120，八项等概率；W3附十字军",
            ["(W)19", "(W)50", "(B)511", "(B)513", "(W)18", "(W)46", "(O)887", "(W)3"],
        ),
        (
            pool_rule + "normal:deep",
            120,
            None,
            "正常难度level≥120，十二项等概率",
            [
                "(W)45",
                "(W)50",
                "(B)511",
                "(B)513",
                "(W)18",
                "(W)28",
                "(W)52",
                "(O)787",
                "(B)878",
                "(O)856",
                "(O)859",
                "(O)887",
            ],
        ),
        (
            pool_rule + "dangerous",
            0,
            None,
            "额外难度>0先2%产BC272；否则七选一（还含一项原生宝箱查询）",
            ["(BC)272", "(W)61", "(O)910", "(O)913", "(O)915", "(O)527", "(O)858"],
        ),
    )
    player_pools = (
        "普通难度，矿井第1–19层",
        "普通难度，矿井第20–39层",
        "普通难度，矿井第40–59层",
        "普通难度，矿井第60–79层",
        "普通难度，矿井第80–99层",
        "普通难度，矿井第100–119层",
        "普通难度，矿井内部第120层起",
        "危险模式特殊奖励候选",
    )
    for (pool_id, minimum, maximum, condition, candidates), player_condition in zip(
        pools, player_pools
    ):
        entries.extend(
            (
                identity,
                1,
                None,
                "hasSpecialItem=true；"
                + condition
                + "；符合武器分支时可能附随机先天效果",
                dict(
                    conditionText="本只怪物携带特殊奖励；" + player_condition,
                    noteText="从本层候选中随机获得；部分武器可能带附魔或先天效果。",
                    **mine_scope(minimum, maximum, pool_id),
                ),
            )
            for identity in candidates
        )
    entries.append(
        (
            None,
            1,
            None,
            "额外难度>0、2%盆栽分支未中后七选一的宝箱查询：按getTreasureRoomItem完整候选规则，并强制数量为1",
            dict(
                conditionText="危险模式特殊奖励；未触发盆栽分支后的宝箱候选",
                noteText="随机选择宝箱奖励中的1件，不是固定物品。",
                **mine_scope(0, None, pool_rule + "dangerous"),
            ),
        )
    )
    drops.append(
        _row(
            "MineShaft:monsterDrop:override",
            "矿井特殊掉落接管",
            refs=["combat.rules.semantic.MineShaft.Combat"],
            monsterIds=targets,
            locationIds=mine_locations,
            rolls=rolls(entries),
            ruleText=(
                "hasSpecialItem先取特殊奖品；否则满足条件且抽中暗影幽灵吊坠；"
                "以上均不执行GameLocation普通掉落链。"
                "两者都未接管才执行基础、extra、戒指及通用条件掉落。"
                "奖励候选按楼层段/难度互斥，不同时发放。"
            ),
        )
    )


def _ftm_spawn_sources(package):
    for pack, filename in (("SVE", "ftm-sve"), ("RSV", "ftm-rsv")):
        raw = _read(package, "authors", filename)
        yield (
            pack,
            "combat.rules.author." + filename,
            raw["Monster_Spawn_Settings"]["Areas"],
        )


def ftm_spawn_area_inputs(package):
    """Return native area conditions and timing keyed by authored spawn rule ID."""
    excluded = {
        "UniqueAreaID",
        "MapName",
        "IncludeCoordinates",
        "ExcludeCoordinates",
        "MonsterTypes",
    }
    return {
        pack + ":FTM:" + area["UniqueAreaID"]: {
            key: value for key, value in area.items() if key not in excluded
        }
        for pack, _, areas in _ftm_spawn_sources(package)
        for area in areas
    }


def _ftm_facts(package, monsters, locations, spawns, drops, item_facts):
    # FTM explicitly resolves its native Name input. This index represents that
    # framework contract, not a lookup of UI translations or labels.
    native_objects = {}
    for item in item_facts:
        if item.get("nativeType") in ("Object", "Objects", "O") or item[
            "id"
        ].startswith("(O)"):
            native_objects.setdefault(item.get("nativeName"), []).append(item["id"])
    aliases = {
        "green slime": "Green Slime",
        "frost jelly": "Frost Jelly",
        "sludge": "Sludge",
        "tiger slime": "Tiger Slime",
        "bat": "Bat",
        "frost bat": "Frost Bat",
        "lava bat": "Lava Bat",
        "iridium bat": "Iridium Bat",
        "ghost": "Ghost",
        "carbon ghost": "Carbon Ghost",
        "putrid ghost": "Putrid Ghost",
        "bug": "Bug",
        "fly": "Fly",
        "grub": "Grub",
        "rock crab": "Rock Crab",
        "lava crab": "Lava Crab",
        "iridium crab": "Iridium Crab",
        "mummy": "Mummy",
        "serpent": "Serpent",
        "royal serpent": "Royal Serpent",
        "shadow brute": "Shadow Brute",
        "shadow shaman": "Shadow Shaman",
        "skeleton": "Skeleton",
        "skeleton mage": MAGE,
        "metal head": "Metal Head",
        "squid kid": "Squid Kid",
        "pepper rex": "Pepper Rex",
        "dust spirit": "Dust Spirit",
        "duggy": "Duggy",
        "rock golem": "Stone Golem",
        "wilderness golem": "Wilderness Golem",
        "big slime": "Big Slime",
        "blue squid": "Blue Squid",
        "spider": "Spider",
        "magma sprite": "Magma Sprite",
        "magma sparker": "Magma Sparker",
        "lava lurk": "Lava Lurk",
        "hot head": "Hot Head",
        "haunted skull": "Haunted Skull",
        "blue slime": "Frost Jelly",
        "red slime": "Sludge",
        "purple slime": "Sludge",
        "big green slime": "Big Slime",
        "big blue slime": "Big Slime",
        "big red slime": "Big Slime",
        "big purple slime": "Big Slime",
        "shadow sniper": "Shadow Sniper",
        "stone golem": "Stone Golem",
        "truffle crab": "Truffle Crab",
        "iridium golem": "Iridium Golem",
        "leaper": "Spider",
        "dust sprite": "Dust Spirit",
    }
    all_items = {item["id"] for item in item_facts}

    def loot_id(value):
        if isinstance(value, (int, str)) and "(O)" + str(value) in all_items:
            return "(O)" + str(value)
        if isinstance(value, str) and value in all_items:
            return value
        matches = native_objects.get(value, []) if isinstance(value, str) else []
        if len(matches) == 1:
            return matches[0]
        raise ValueError("FTM native object reference does not close: " + repr(value))

    for pack, source, areas in _ftm_spawn_sources(package):
        for area in areas:
            area_id = area["UniqueAreaID"]
            location_id = area["MapName"]
            if location_id not in locations:
                locations[location_id] = _location(location_id, {}, pack, source)
            record_id = pack + ":FTM:" + area_id
            choices = []
            area_rolls = []
            for candidate in area["MonsterTypes"]:
                native = candidate["MonsterName"]
                monster_id = aliases.get(native.lower())
                if monster_id is None or monster_id not in monsters:
                    raise ValueError("FTM native monster type not captured: " + native)
                settings = deepcopy(candidate.get("Settings", {}))
                choice = dict(
                    monsterId=monster_id,
                    nativeType=native,
                    weight=settings.get("SpawnWeight", 1),
                    settings=settings,
                    conditionText="此区域的FTM独立变体，基础Data/Monsters数值被显式设置覆盖。",
                )
                stats = deepcopy(monsters[monster_id]["stats"])
                labels = dict(HP="生命上限", Damage="伤害", Defense="防御", EXP="经验")
                for native_key, stat in (
                    ("HP", "health"),
                    ("Damage", "damage"),
                    ("Defense", "defense"),
                    ("EXP", "experience"),
                ):
                    if native_key in settings:
                        stats[stat] = settings[native_key]
                if "DodgeChance" in settings:
                    stats["missChance"] = settings["DodgeChance"] / 100
                choice["stats"] = stats
                choice["statsUnits"] = UNITS.copy()
                notes = [
                    labels[key] + "设为" + str(settings[key])
                    for key in labels
                    if key in settings
                ]
                if "DodgeChance" in settings:
                    notes.append("闪避率设为" + str(settings["DodgeChance"]) + "%")
                for key in settings:
                    if key.startswith("PercentExtra") and key.endswith("PerSkillLevel"):
                        notes.append(
                            key
                            + "="
                            + str(settings[key])
                            + "%；按所有玩家中RelatedSkill有效等级最高值缩放"
                        )
                if "Sprite" in settings:
                    notes.append("独立原生贴图：" + settings["Sprite"])
                if "Color" in settings:
                    notes.append("原生RGB颜色：" + settings["Color"])
                choice["variantText"] = "；".join(notes)
                choices.append(choice)
                if "Loot" in settings:
                    # This record owns the complete ordered replacement loot
                    # list; duplicates are separate actual item entries.
                    loot = settings["Loot"]
                    loot_ids = [loot_id(value) for value in loot]
                    drop_id = record_id + ":Loot"
                    quantities = Counter(loot_ids)
                    outcome_id = json.dumps(
                        [
                            drop_id,
                            "configured-loot-outcome",
                            monster_id,
                            sorted(loot_ids),
                        ],
                        ensure_ascii=False,
                        separators=(",", ":"),
                    )
                    rolls = [
                        dict(
                            itemId=identity,
                            specialToken=None,
                            quantity=1,
                            probability=1,
                            probabilityKind="configured-loot-entry",
                            conditionText="选中原生类型"
                            + native
                            + "，且变体设置为"
                            + json.dumps(
                                settings, ensure_ascii=False, separators=(",", ":")
                            ),
                            conditions=dict(
                                nativeType=native, settings=deepcopy(settings)
                            ),
                            player=dict(
                                monsterIds=[monster_id],
                                configuredQuantity=quantities[identity],
                                configuredOutcomeId=outcome_id,
                            ),
                            text="FTM Loot列表条目（保留重复数量）",
                        )
                        for identity in loot_ids
                    ]
                    area_rolls.extend(rolls)
                    choice["dropIds"] = [drop_id]
            monster_ids = list(dict.fromkeys(c["monsterId"] for c in choices))
            if area_rolls:
                drops.append(
                    _row(
                        record_id + ":Loot",
                        area_id + "：变体掉落",
                        pack,
                        (
                            source,
                            "combat.rules.semantic.FarmTypeManager.ModEntry+Utility",
                        ),
                        monsterIds=monster_ids,
                        locationIds=[location_id],
                        rolls=area_rolls,
                        conditions=deepcopy(area["ExtraConditions"]),
                        ruleText=(
                            "仅应用被选中候选的完整Loot列表，不同候选不是同时掉落。"
                            "FTM清空基础objectsToDrop后逐项生成列表；"
                            "getExtraDropItems保留，"
                            "除非该候选ExtraLoot=false。"
                        ),
                    )
                )
            condition = json.dumps(
                area["ExtraConditions"], ensure_ascii=False, separators=(",", ":")
            )
            timing = area["SpawnTiming"]
            spawns.append(
                _row(
                    record_id,
                    area_id,
                    pack,
                    (
                        source,
                        "combat.rules.semantic.FarmTypeManager.ModEntry+Utility",
                        FTM_SELECTION_SOURCE,
                    ),
                    condition=condition,
                    locationIds=[location_id],
                    monsterIds=monster_ids,
                    methodText="Farm Type Manager区域生成；候选按SpawnWeight抽取",
                    countText=f"每日{area['MinimumSpawnsPerDay']}–{area['MaximumSpawnsPerDay']}次生成尝试",
                    probabilityText="相对权重；不是每层或每次进入的固定百分比",
                    choices=choices,
                    conditions=deepcopy(area["ExtraConditions"]),
                    timingText=(
                        f"{timing['StartTime']}–{timing['EndTime']}；"
                        f"间隔{timing['MinimumTimeBetweenSpawns']}游戏分钟；"
                        f"同时上限{timing['MaximumSimultaneousSpawns']}"
                    ),
                    region=dict(
                        include=area["IncludeCoordinates"],
                        exclude=area["ExcludeCoordinates"],
                    ),
                    spawnTiming=deepcopy(timing),
                )
            )


def _spacecore_facts(package, monsters, locations, spawns, drops):
    definitions = _read(
        package, "content", "spacechase0.SpaceCore_SpawnableDefinitions"
    )
    groups = _read(package, "content", "spacechase0.SpaceCore_SpawningGroups")
    dungeons = _read(package, "content", "spacechase0.SpaceCore_Dungeons")
    actions = {a["Id"]: a for a in _read(package, "content", "Data_TriggerActions")}
    for dungeon_id, dungeon in dungeons.items():
        for region_id, region in dungeon["Regions"].items():
            location_id = dungeon_id + ":" + region_id
            native_location = region["LocationDataEntry"]
            floor = region["LevelRange"]
            floor_text = (
                f"第{floor['Begin']}层"
                if floor["Begin"] == floor["End"]
                else f"第{floor['Begin']}–{floor['End']}层"
            )
            locations[location_id] = _row(
                location_id,
                "深暗地牢：" + floor_text,
                "SNS",
                (
                    "combat.rules.runtime.spacechase0.SpaceCore.Dungeons",
                    "combat.rules.author.sns-dungeon",
                ),
                nativeLocationId=native_location,
                regionText="",
                floorRange=dict(min=floor["Begin"], max=floor["End"]),
                monsterIds=[],
                spawnIds=[],
                spawnContextText="",
                mapPool=deepcopy(region["MapPool"]),
                entryActionIds=region["TriggerActionsOnEntry"],
            )
            for action_id in region["TriggerActionsOnEntry"]:
                action = actions[action_id]
                commands = [action.get("Action")] + (action.get("Actions") or [])
                for command in filter(None, commands):
                    for group_id in groups:
                        if group_id not in command:
                            continue
                        group = groups[group_id]
                        choices, count_text = [], []
                        for selection in group["SpawnablesToSpawn"]:
                            relevant = [
                                c
                                for c in selection["SpawnableIds"]
                                if definitions[c["Value"]]["Type"] == "Monster"
                            ]
                            if not relevant:
                                continue
                            total_weight = sum(
                                c["Weight"] for c in selection["SpawnableIds"]
                            )
                            count_text.append(
                                f"{selection['Minimum']}–{selection['Maximum']}次候选抽取"
                            )
                            for candidate in relevant:
                                definition_id = candidate["Value"]
                                definition = definitions[definition_id]
                                monster_id = definition["MonsterName"]
                                if monster_id not in monsters:
                                    raise ValueError(
                                        "SpaceCore MonsterName missing: " + monster_id
                                    )
                                choices.append(
                                    dict(
                                        monsterId=monster_id,
                                        definitionId=definition_id,
                                        nativeType=definition["MonsterType"],
                                        weight=candidate["Weight"],
                                        totalWeight=total_weight,
                                        conditionText=definition.get("Condition") or "",
                                        additionalData=deepcopy(
                                            definition["MonsterAdditionalData"]
                                        ),
                                        dropOverride=deepcopy(
                                            definition["MonsterDropOverride"]
                                        ),
                                        text="null掉落覆盖表示沿用该怪物掉落；附加字段按原生定义生效。",
                                    )
                                )
                        if not choices:
                            continue
                        identity = location_id + ":" + action_id + ":" + group_id
                        if any(s["id"] == identity for s in spawns):
                            continue
                        spawns.append(
                            _row(
                                identity,
                                group_id,
                                "SNS",
                                (
                                    "combat.rules.runtime.spacechase0.SpaceCore.SpawningGroups",
                                    "combat.rules.runtime.spacechase0.SpaceCore.SpawnableDefinitions",
                                    "combat.rules.runtime.Data.TriggerActions",
                                ),
                                condition=spacecore_condition_text(
                                    action.get("Condition"),
                                    [
                                        definitions[choice["definitionId"]].get(
                                            "Condition"
                                        )
                                        for choice in choices
                                    ],
                                ),
                                locationIds=[location_id],
                                monsterIds=list(
                                    dict.fromkeys(c["monsterId"] for c in choices)
                                ),
                                methodText="区域进入动作调用SpaceCore生成组",
                                countText="；".join(count_text),
                                probabilityText="每次抽取按相对权重选择；地图可用位置等条件影响实际生成数",
                                choices=choices,
                                timingText="进入对应区域楼层时",
                                actionId=action_id,
                                command=command,
                            )
                        )
    # The boss is created by code on entering floor 31; its empty CP entry
    # action array is not evidence of no boss.
    boss_location = "EastScarp_DuskspireLair"
    locations[boss_location] = _row(
        boss_location,
        "暮塔巢穴",
        "SNS",
        ("combat.rules.semantic.ModSnS.MonsterLifecycle",),
        regionText="深暗地牢第31层之后的独立巢穴",
        spawnContextText="",
        monsterIds=[],
        spawnIds=[],
        floorRange=None,
    )
    if boss_location in locations:
        spawns.append(
            _row(
                "SNS:ModSnS.Player_Warped:DuskspireRemnant",
                "暮塔残影",
                "SNS",
                ("combat.rules.semantic.ModSnS.MonsterLifecycle",),
                condition="进入EastScarp_DuskspireLair；已看SnS.Ch4.Finale；地图尚无DN.SnS_DuskspireFaught标记且无同名残影",
                locationIds=[boss_location],
                monsterIds=["Duskspire Remnant"],
                choices=[],
                methodText="Player_Warped代码生成",
                countText="符合条件时生成1只",
                probabilityText="条件生成，不是普通加权候选",
                timingText="进入楼层时",
            )
        )
        spawns.append(
            _row(
                "SNS:ModSnS.GameLoop_UpdateTicking:DuskspireBehemoth",
                "暮塔巨兽：终章Boss",
                "SNS",
                ("combat.rules.semantic.ModSnS.MonsterLifecycle",),
                condition="终章剧情设置State.DoFinale；当前无事件/地图载入且无现存FinaleBoss",
                locationIds=[boss_location],
                monsterIds=["Duskspire Behemoth"],
                choices=[],
                methodText="GameLoop_UpdateTicking代码生成",
                countText="剧情战斗生成1只",
                probabilityText="剧情触发，不是普通加权候选",
                timingText="终章进入战斗阶段",
            )
        )


def _spacecore_types(package, monsters):
    definitions = _read(
        package, "content", "spacechase0.SpaceCore_SpawnableDefinitions"
    )
    native = dict(
        RockCrab="Rock Crab",
        Skeleton="Skeleton",
        DinoMonster="Pepper Rex",
        RockGolem="Stone Golem",
        Bat="Bat",
        MetalHead="Metal Head",
        Skull="Haunted Skull",
        Serpent="Serpent",
        BlueSquid="Blue Squid",
        MagmaSprite="Magma Sprite",
    )
    for definition_id, definition in definitions.items():
        if definition["Type"] != "Monster":
            continue
        monster_id = definition["MonsterName"]
        kind = definition["MonsterType"]
        base = native[kind]
        monsters[monster_id].update(
            nativeType=kind,
            statisticName=base,
            baseMonsterId=base,
            definitionId=definition_id,
            instanceText="此类怪物的讨伐进度按“" + monsters[base]["name"] + "”统计。",
        )
        monsters[monster_id]["sourceRefs"].append(
            "combat.rules.semantic.SpaceCore.Dungeons.SpawnableImpl"
        )


def _sve_conditional_rules(package, monsters):
    fields = {
        "0": "health",
        "1": "damage",
        "7": "defense",
        "9": "moveTowardPlayer",
        "11": "missChance",
    }
    for source, rule_id, condition_text in (
        (
            "sve-monsters",
            "SVE:Data.Monsters:StrongerMonsters",
            "启用星露谷扩展的“增强怪物”设置时",
        ),
        (
            "sve-shadow-peace",
            "SVE:Data.Monsters:ShadowPeace:1090508",
            "满足星露谷扩展的暗影族和平条件时",
        ),
    ):
        document = _read(package, "authors", source)
        for change in document["Changes"]:
            for native_id, updates in change.get("Fields", {}).items():
                if native_id not in monsters:
                    continue
                stats = {
                    fields[key]: value
                    for key, value in updates.items()
                    if key in fields
                }
                text = "满足此条件时使用以下属性与行动方式。"
                monsters[native_id].setdefault("variantRules", []).append(
                    dict(
                        id=rule_id + ":" + native_id,
                        requires=["SVE"],
                        text=text,
                        conditionText=condition_text,
                        conditions=deepcopy(change.get("When", {})),
                        stats=stats,
                        statsUnits={key: UNITS.get(key, "raw") for key in stats},
                        sourceRefs=["combat.rules.author." + source],
                    )
                )


def _operation(
    identity,
    name,
    view,
    inputs,
    results,
    *,
    pack="V",
    refs=(),
    targets=(),
    kinds=(),
    stage="",
    condition="",
    retention="",
    facilities=None,
    costs=None,
    groups=None,
    description="",
    workshop_kind=None,
):
    return _row(
        identity,
        name,
        pack,
        refs,
        description,
        condition,
        primaryView=view,
        workshopKind=workshop_kind,
        reforge=None,
        targetIds=list(targets),
        targetKinds=list(kinds),
        inputs=inputs,
        results=results,
        costs=costs or [],
        inputGroups=groups or [],
        stageText=stage,
        retentionText=retention,
        facilities=facilities
        or [
            dict(
                id="VolcanoDungeon:Forge",
                name="火山锻造台",
                conditionText="到达火山第10层",
            ),
            dict(
                id="(BC)MiniForge",
                name="迷你锻造台",
                conditionText="战斗精通解锁制作后",
            ),
        ],
    )


def _input(identity, quantity, condition=""):
    return dict(itemId=identity, quantity=quantity, conditionText=condition)


def _result(identity, text, item=None, quantity=None, effects=None, condition=""):
    return dict(
        id=identity,
        text=text,
        itemId=item,
        quantity=quantity,
        effects=effects or [],
        conditionText=condition,
    )


def _enchantment_result(
    identity, name, effects, *, targets, target_text, text="", condition="", refs
):
    """One native outcome owns its label and complete display effects."""
    value = _result(identity, text, effects=effects, condition=condition)
    value.update(
        name=name,
        effectText="；".join(
            effect["text"]
            + ("（" + effect["conditionText"] + "）" if effect["conditionText"] else "")
            for effect in effects
        ),
        sourceRefs=list(dict.fromkeys(refs)),
        targetKinds=list(targets),
        targetText=target_text,
    )
    return value


def _leveled_enchantment_name(template):
    """Format a native label family without inventing a selected level."""
    if "{0}" not in template:
        return template
    if not template.startswith(("+{0} ", "-{0} ")):
        raise ValueError("Current native leveled enchantment label required")
    return template.format("").lstrip("+- ").strip()


def trinket_appearance_evidence_files(package):
    """Declare the finite same-version texture and its actual rendering rules."""
    from .public_evidence import collection, evidence_files

    source_root = Path(package).resolve().parent
    root, manifest = collection(source_root, TRINKET_APPEARANCE_PACKAGE)
    required = {
        "combat.trinket-appearance.frog-draw": "semantics/game/HungryFrogCompanion.Draw.cs",
        "combat.trinket-appearance.prismatic": "semantics/game/Utility.Prismatic.cs",
        "combat.trinket-appearance.texture": "textures/TileSheets_companions.png",
    }
    if (
        manifest.get("schemaVersion") != 1
        or manifest.get("packageId") != TRINKET_APPEARANCE_PACKAGE
        or manifest.get("gameVersion") != "1.6.15.24356"
        or not isinstance(manifest.get("entries"), list)
        or len(manifest["entries"]) != len(required)
        or {entry.get("id") for entry in manifest["entries"]} != set(required)
    ):
        raise ValueError("Current finite native trinket appearance evidence required")
    files = [root / "evidence.json"]
    for entry in manifest["entries"]:
        if (
            entry.get("path") != required[entry["id"]]
            or "stardew_guide.data.combat_rules.trinket_reforge_appearance"
            not in entry.get("consumers", [])
        ):
            raise ValueError(
                "Explicit trinket appearance path and real consumer required"
            )
        path = (root / entry["path"]).resolve()
        if not path.is_relative_to(root) or not path.is_file():
            raise ValueError(
                "Native trinket appearance evidence missing or outside package"
            )
        files.append(path)
    if manifest.get("texture") != dict(
        asset="TileSheets/companions", width=256, height=256
    ) or manifest.get("prismatic") != dict(
        colors=[
            [255, 0, 0, 255],
            [255, 120, 0, 255],
            [255, 217, 0, 255],
            [0, 255, 0, 255],
            [0, 255, 255, 255],
            [238, 130, 238, 255],
        ],
        stepMilliseconds=1500,
    ):
        raise ValueError("Reviewed native frog texture and prismatic palette required")
    return manifest, evidence_files(source_root, required)


def trinket_reforge_appearance(package):
    """Project real native frog pixels, including a sampled native tint cycle.

    The GIF is a resting, unfed pose, with the game's six colors and 1500ms
    linear interpolation sampled every 100ms. It does not simulate movement.
    Ordinary builds read only this explicit evidence, never the game install.
    """
    import struct

    from PIL import Image

    root = Path(package).resolve()
    manifest, _ = trinket_appearance_evidence_files(root)
    draw = (root / "semantics/game/HungryFrogCompanion.Draw.cs").read_text("utf8")
    color_source = (root / "semantics/game/Utility.Prismatic.cs").read_text("utf8")
    for fragment in (
        '"TileSheets\\\\companions"',
        "16 + whichVariant.Value * 16, 16, 16",
        "whichVariant.Value == 7",
        "Utility.GetPrismaticColor()",
        "Color.White",
    ):
        if fragment not in draw:
            raise ValueError("Native frog appearance rule changed: " + fragment)
    for fragment in (
        "Color.Red",
        "new Color(255, 120, 0)",
        "new Color(255, 217, 0)",
        "Color.Lime",
        "Color.Cyan",
        "Color.Violet",
        "float num = 1500f;",
        "return a + t * (b - a);",
    ):
        if fragment not in color_source:
            raise ValueError("Native frog prismatic rule changed: " + fragment)
    with Image.open(root / "textures/TileSheets_companions.png") as opened:
        if opened.size != (manifest["texture"]["width"], manifest["texture"]["height"]):
            raise ValueError("Declared native frog texture dimensions differ")
        texture = opened.convert("RGBA")
    refs = ["combat.trinket-appearance.frog-draw", "combat.trinket-appearance.texture"]
    result = {}
    for variant in range(8):
        rect = dict(x=0, y=16 + variant * 16, width=16, height=16)
        sprite = texture.crop((rect["x"], rect["y"], rect["x"] + 16, rect["y"] + 16))
        stream = io.BytesIO()
        if variant != 7:
            sprite.save(stream, format="PNG")
            mime = "image/png"
        else:
            colors = manifest["prismatic"]["colors"]
            step = manifest["prismatic"]["stepMilliseconds"]

            def f32(value):
                return struct.unpack("<f", struct.pack("<f", value))[0]

            frames = []
            for milliseconds in range(0, step * len(colors), 100):
                phase = f32(f32(milliseconds) / step)
                index = int(phase) % len(colors)
                fraction = f32(phase % 1)
                tint = []
                for first, second in zip(
                    colors[index], colors[(index + 1) % len(colors)]
                ):
                    first = f32(first / 255)
                    second = f32(second / 255)
                    tint.append(
                        int(f32(f32(first + f32(fraction * f32(second - first))) * 255))
                    )
                pixels = [
                    tuple(channel * color // 255 for channel, color in zip(pixel, tint))
                    for pixel in sprite.getdata()
                ]
                # Reserve palette zero solely for transparency. No quantization
                # of the native sprite colors is needed at this 16px resolution.
                palette, lookup, indices = [(0, 0, 0)], {}, []
                for red, green, blue, alpha in pixels:
                    if not alpha:
                        indices.append(0)
                        continue
                    if alpha != 255:
                        raise ValueError(
                            "GIF appearance requires the native frog binary alpha"
                        )
                    color = (red, green, blue)
                    if color not in lookup:
                        lookup[color] = len(palette)
                        palette.append(color)
                    indices.append(lookup[color])
                if len(palette) > 256:
                    raise ValueError("Native frog sprite exceeds lossless GIF palette")
                frame = Image.new("P", sprite.size)
                frame.putpalette(
                    [channel for color in palette for channel in color]
                    + [0] * (768 - 3 * len(palette))
                )
                frame.putdata(indices)
                frame.info["transparency"] = 0
                frames.append(frame)
            frames[0].save(
                stream,
                format="GIF",
                save_all=True,
                append_images=frames[1:],
                duration=100,
                loop=0,
                transparency=0,
                disposal=2,
                optimize=True,
            )
            mime = "image/gif"
        result[variant] = dict(
            variantId=variant,
            textureAsset=manifest["texture"]["asset"],
            sourceRect=rect,
            effect="prismatic" if variant == 7 else "none",
            sourceRefs=refs
            + (["combat.trinket-appearance.prismatic"] if variant == 7 else []),
            imageUrl="data:"
            + mime
            + ";base64,"
            + base64.b64encode(stream.getvalue()).decode("ascii"),
            previewText="游戏静止帧；按9秒色彩循环采样预览"
            if variant == 7
            else "游戏静止帧外观预览",
        )
    return result


def trinket_reforge_facts(package, profile, item_facts):
    """Adapt native reroll support and complete random outcomes, without a save.

    Only rerolled parameters live here. Complete equipment effects retain their
    existing owner and are reached by itemId. The current explicit unavailable
    equipment marker is the same capture fact consumed by equipment.prepare;
    its wording is never parsed to classify an item.
    """
    if profile not in ("vanilla", "modded"):
        raise ValueError("Current native trinket profile required")
    package = Path(package)
    origin = "vanilla" if profile == "vanilla" else "runtime"
    from stardew_guide.data.public_assets import read_asset

    assets = read_asset(
        package / "assets", "Data/Trinkets", content=profile != "vanilla"
    )
    locale = read_asset(
        package / "assets",
        "Strings/1_6_Strings" + (".zh-CN" if profile == "vanilla" else ""),
        content=profile != "vanilla",
    )
    asset_ref = "combat.equipment." + origin + ":Data/Trinkets"
    locale_ref = (
        "combat.equipment."
        + origin
        + ":Strings/1_6_Strings"
        + (".zh-CN" if profile == "vanilla" else "")
    )
    source_root = package.parent
    machine = read_semantic_text(source_root, "game.object")
    if any(
        fragment not in machine
        for fragment in (
            "if (!OutputMachine(machineData, rule, inputItem, who, location, probe))",
            (
                "inventory.ReduceId(additionalConsumedItem.ItemId, "
                "additionalConsumedItem.RequiredCount)"
            ),
            "if (outputItem == null)",
        )
    ):
        raise ValueError(
            "Native rejected machine output and later material-consumption evidence required"
        )
    no_consumption = semantic_source_ref(
        source_root, "game.object", "PlaceInMachine/OutputMachine"
    )
    anvil = "combat.rules.semantic.Object.Combat#OutputAnvil"
    classes = {
        "FrogEgg": "CompanionTrinketEffect",
        "MagicQuiver": "MagicQuiverTrinketEffect",
        "FairyBox": "FairyBoxTrinketEffect",
        "ParrotEgg": "TrinketEffect",
        "IceRod": "IceOrbTrinketEffect",
        "IridiumSpur": "TrinketEffect",
    }
    frog_appearances = trinket_reforge_appearance(package)

    def label(key):
        value = locale.get(key)
        if not isinstance(value, str) or not value:
            raise ValueError("Native trinket outcome language required: " + key)
        return value

    def outcome(
        item_id,
        branch,
        name,
        chance,
        result,
        condition="",
        note="",
        translated_key=None,
        parameters=None,
        appearance=None,
    ):
        native = item_id.split(")", 1)[1]
        refs = [
            "combat.equipment.game:StardewValley.Objects.Trinkets."
            + classes[native]
            + "#GenerateRandomStats"
        ]
        if translated_key is not None:
            refs.append(locale_ref + "#" + translated_key)
        return dict(
            id=json.dumps(
                [
                    "trinket-reforge-outcome",
                    TRINKET_REFORGE_OPERATION,
                    item_id,
                    *branch,
                ],
                ensure_ascii=False,
                separators=(",", ":"),
            ),
            name=name,
            probability=float(chance) if chance is not None else None,
            resultText=result,
            conditionText=condition,
            noteText=note,
            sourceRefs=refs,
            parameters=parameters or {},
            appearance=appearance,
        )

    targets = []
    for item in item_facts:
        native_type = item["nativeType"]
        if item.get("equipmentUnavailableText") or not (
            native_type == "TR"
            or native_type == "O"
            and "keychain_item" in item.get("contextTags", [])
        ):
            continue
        target = dict(
            itemId=item["id"],
            status="ineligible",
            reasonText="",
            conditionText="",
            changesText="",
            outcomes=[],
            sourceRefs=[anvil],
            summaryText="",
            parameterColumns=[],
            noteText="",
            groups=[],
        )
        targets.append(target)
        if native_type != "TR":
            target.update(
                reasonText="这是武器附件钥饰，原生类型为普通物品，不能放入铁砧重铸。",
                sourceRefs=[*item["sourceRefs"], anvil],
            )
            continue
        native = item["id"].split(")", 1)[1]
        data = assets.get(native)
        if not isinstance(data, dict) or type(data.get("CanBeReforged")) is not bool:
            raise ValueError(
                "Explicit native trinket reforge flag required: " + item["id"]
            )
        target["sourceRefs"].insert(0, asset_ref + "#" + native)
        if not data["CanBeReforged"]:
            target["reasonText"] = "游戏明确不允许此饰品重铸。"
            continue
        expected = "StardewValley.Objects.Trinkets." + classes.get(native, "")
        if native not in classes or data.get("TrinketEffectClass") != expected:
            target.update(
                status="unknown",
                reasonText="数据允许重铸，但此效果类的随机生成规则尚未收录，不能确认实际可重铸结果。",
            )
            continue
        target.update(
            status="eligible",
            sourceRefs=[
                *target["sourceRefs"],
                "combat.equipment.game:" + expected + "#GenerateRandomStats",
            ],
        )

        def make(branch, name, chance, result, **options):
            return outcome(item["id"], branch, name, chance, result, **options)

        if native == "FrogEgg":
            target["changesText"] = "重新随机青蛙的颜色变体；青蛙的基本吞食机制不变。"
            chances = [
                Fraction(31, 75),
                Fraction(16, 75),
                Fraction(16, 75),
                *[Fraction(16, 375)] * 3,
                Fraction(2, 125),
                Fraction(2, 125),
            ]
            target["outcomes"] = [
                make(
                    ["Variant", variant],
                    label("frog_variant_" + str(variant)),
                    chance,
                    "青蛙颜色变为"
                    + label("frog_variant_" + str(variant)).removesuffix("蛋")
                    + "。",
                    parameters=dict(
                        color=label("frog_variant_" + str(variant)).removesuffix("蛋")
                    ),
                    appearance=frog_appearances[variant],
                    translated_key="frog_variant_" + str(variant),
                )
                for variant, chance in enumerate(chances)
            ]
        elif native == "MagicQuiver":
            target["changesText"] = "重新随机箭筒变体、伤害区间和发射间隔。"
            target["outcomes"] = [
                make(
                    ["Perfect"],
                    label("PerfectMagicQuiver"),
                    Fraction(1, 25),
                    "伤害30–35；发射间隔固定0.9秒。",
                    translated_key="PerfectMagicQuiver",
                    parameters=dict(damage="固定30–35", interval="固定0.9秒"),
                ),
                make(
                    ["Rapid"],
                    label("RapidMagicQuiver"),
                    Fraction(6, 125),
                    "伤害下限8–12，每1点一档；伤害上限始终比下限高5点。发射间隔0.6–0.7秒，每10毫秒一档。",
                    translated_key="RapidMagicQuiver",
                    note="本变体内各伤害下限等概率，各发射间隔等概率；不是下限和上限分别随机。",
                    parameters=dict(
                        damage="下限8–12（每1点一档），上限＝下限＋5",
                        interval="0.6–0.7秒；每10毫秒一档",
                    ),
                ),
                make(
                    ["Heavy"],
                    label("HeavyMagicQuiver"),
                    Fraction(6, 125),
                    "伤害下限23–38，每1点一档；伤害上限始终比下限高5点。发射间隔1.5–2.0秒，每0.1秒一档。",
                    translated_key="HeavyMagicQuiver",
                    note="本变体内各伤害下限等概率，各发射间隔等概率；不是下限和上限分别随机。",
                    parameters=dict(
                        damage="下限23–38（每1点一档），上限＝下限＋5",
                        interval="1.5–2.0秒；每0.1秒一档",
                    ),
                ),
                make(
                    ["Normal"],
                    "普通魔法箭筒",
                    Fraction(108, 125),
                    "伤害下限13–28，每1点一档；伤害上限始终比下限高5点。发射间隔1.1–2.1秒，每0.1秒一档。",
                    note="本变体内各伤害下限等概率，各发射间隔等概率；不是下限和上限分别随机。",
                    parameters=dict(
                        damage="下限13–28（每1点一档），上限＝下限＋5",
                        interval="1.1–2.1秒；每0.1秒一档",
                    ),
                ),
            ]
        elif native == "FairyBox":
            target["changesText"] = (
                "重新随机妖精等级，由等级决定治疗间隔和治疗强度系数。"
            )
            chances = [
                Fraction(86163, 256000),
                Fraction(9, 20),
                Fraction(11, 80),
                Fraction(33, 640),
                Fraction(6237, 256000),
            ]
            target["outcomes"] = [
                make(
                    ["Level", level],
                    str(level) + "级妖精",
                    chance,
                    f"妖精等级{level}；治疗间隔{(5000 - level * 300) / 1000:g}秒；治疗强度系数{(7 + level) / 10:g}。",
                    parameters=dict(
                        healInterval=f"{(5000 - level * 300) / 1000:g}秒",
                        healStrength=f"{(7 + level) / 10:g}",
                    ),
                    note="治疗量仍取决于战斗伤害记录与最大生命，并有随机扰动；不是固定回复量。",
                )
                for level, chance in enumerate(chances, 1)
            ]
        elif native == "ParrotEgg":
            target.update(
                status="conditional",
                reasonText="需要达到累计收入条件。",
                conditionText="累计收入至少750000金。低于此收入时铁砧不接受重铸，不消耗输入饰品或铱锭。",
                changesText="按累计收入决定可生成的等级上限，再重新随机鹦鹉等级；可能得到与原先相同的等级。",
                sourceRefs=[*target["sourceRefs"], no_consumption],
            )
            for maximum, condition in (
                (2, "累计收入750000金至不足1500000金"),
                (3, "累计收入1500000金至不足2250000金"),
                (4, "累计收入至少2250000金"),
            ):
                members = []
                for level in range(1, maximum + 1):
                    member = make(
                        ["IncomeMaximum", maximum, "GeneralStat", level - 1],
                        str(level) + "级鹦鹉",
                        Fraction(1, maximum),
                        f"鹦鹉等级{level}。",
                        condition=condition,
                        note="此收入档内各等级等概率；这是重铸等级概率，不是击杀后获得金币的概率。",
                    )
                    members.append(member)
                    target["outcomes"].append(member)
                group_condition = {
                    2: "75万至不足150万金",
                    3: "150万至不足225万金",
                    4: "225万金及以上",
                }[maximum]
                target["groups"].append(
                    dict(
                        id=json.dumps(
                            [
                                "trinket-reforge-group",
                                TRINKET_REFORGE_OPERATION,
                                item["id"],
                                "IncomeMaximum",
                                maximum,
                            ],
                            ensure_ascii=False,
                            separators=(",", ":"),
                        ),
                        conditionText=group_condition,
                        outcomeIds=[row["id"] for row in members],
                    )
                )
        elif native == "IceRod":
            target["changesText"] = "重新随机寒冰法杖是否完美，以及发射间隔和冰冻时长。"
            target["outcomes"] = [
                make(
                    ["Perfect"],
                    label("PerfectIceRod"),
                    Fraction(1, 20),
                    "发射间隔固定3秒；冰冻时长固定4秒。",
                    translated_key="PerfectIceRod",
                    parameters=dict(interval="固定3秒", freezeDuration="固定4秒"),
                ),
                make(
                    ["Normal"],
                    "普通寒冰法杖",
                    Fraction(19, 20),
                    "发射间隔3–5秒；冰冻时长2–4秒；两项均每1毫秒一档，各档等概率。",
                    parameters=dict(interval="3–5秒", freezeDuration="2–4秒"),
                    note="游戏说明按1位小数显示；普通品也可能抽到与完美品相同的数值，但不会因此变成完美命名。",
                ),
            ]
        elif native == "IridiumSpur":
            target["changesText"] = "重新随机暴击后加速效果的持续时长。"
            target["outcomes"] = [
                make(
                    ["GeneralStat", seconds],
                    "持续" + str(seconds) + "秒",
                    Fraction(1, 6),
                    "暴击后的加速持续" + str(seconds) + "秒。",
                    parameters=dict(duration=str(seconds) + "秒"),
                )
                for seconds in range(5, 11)
            ]

        # Presentation is explicit per native effect, never reconstructed from
        # translated resultText or the first three random branches.
        if native == "FrogEgg":
            target.update(
                summaryText="8种颜色变体，颜色概率不同。",
                parameterColumns=[dict(id="color", label="颜色变体")],
            )
        elif native == "MagicQuiver":
            target.update(
                summaryText="4种变体；普通86.4%，完美4%；伤害与发射间隔随变体变化。",
                parameterColumns=[
                    dict(id="damage", label="伤害区间规则"),
                    dict(id="interval", label="发射间隔"),
                ],
                noteText="本变体内各伤害下限等概率，各发射间隔等概率；不是下限和上限分别随机。",
            )
        elif native == "FairyBox":
            target.update(
                summaryText="妖精等级1–5级，等级决定治疗间隔与强度。",
                parameterColumns=[
                    dict(id="healInterval", label="治疗间隔"),
                    dict(id="healStrength", label="治疗强度系数"),
                ],
                noteText="治疗量仍取决于战斗伤害记录与最大生命，并有随机扰动；不是固定回复量。",
            )
        elif native == "ParrotEgg":
            target.update(
                summaryText="可生成等级随累计收入变化，最高4级。",
                parameterColumns=[],
                noteText="此收入档内各等级等概率；这是重铸等级概率，不是击杀后获得金币的概率。",
            )
        elif native == "IceRod":
            target.update(
                summaryText="完美5%，固定3秒发射间隔、4秒冰冻；普通95%，两项分别随机。",
                parameterColumns=[
                    dict(id="interval", label="发射间隔"),
                    dict(id="freezeDuration", label="冰冻时长"),
                ],
                noteText="普通品的两项参数均每1毫秒一档、各档等概率。",
            )
        elif native == "IridiumSpur":
            target.update(
                summaryText="加速持续5–10秒，共6档，各档等概率。",
                parameterColumns=[dict(id="duration", label="加速持续时长")],
            )
    return dict(
        targets=targets,
        commonText="每次接受重铸消耗3个铱锭，耗时10游戏分钟；饰品种类不变，随机属性全部重新生成。使用铁砧，铁砧制作由战斗精通解锁。",
    )


def _vanilla_operations(package, item_facts):
    forge = "combat.rules.semantic.StardewValley.Menus.ForgeMenu"
    tool = "combat.rules.semantic.StardewValley.Tool"
    base = "combat.rules.semantic.StardewValley.Enchantments.BaseEnchantment"
    primary_names = _read(package, "game", "Strings_EnchantmentNames.zh-CN")
    primary_name_source = "combat.rules.vanilla.Strings.EnchantmentNames.zh-CN"
    secondary_name_source, secondary_names = _equipment_display_resource(
        package, "combat.equipment.vanilla:Strings/1_6_Strings.zh-CN"
    )
    output = []
    items = {item["id"]: item for item in item_facts}
    galaxy_names = [
        item["name"]
        for item in item_facts
        if item["nativeType"] == "W"
        and item.get("itemType") != 4
        and "Galaxy" in (item.get("nativeName") or "")
    ]
    gems = (
        ("60", "绿宝石", "Emerald", "武器攻击速度＋5", "speed", 5, "point"),
        (
            "62",
            "海蓝宝石",
            "Aquamarine",
            "暴击概率增加4.6个百分点",
            "critChance",
            0.046,
            "ratio",
        ),
        (
            "64",
            "红宝石",
            "Ruby",
            "每级分别增加武器原始基础最小伤害和最大伤害的10%，舍去小数，每项至少增加1点；各级加成相加。",
            None,
            None,
            None,
        ),
        ("66", "紫水晶", "Amethyst", "击退＋1", "knockback", 1, "point"),
        ("68", "黄水晶", "Topaz", "武器防御 +1", "defense", 1, "point"),
        ("70", "翡翠", "Jade", "暴击伤害倍率增加0.1", "critMultiplier", 0.1, "ratio"),
    )
    for item, name, typename, text, stat, value, unit in gems:
        identity = "StardewValley.Tool.Forge:(O)" + item
        output.append(
            _operation(
                identity,
                items["(O)" + item]["name"] + "武器锻造",
                "forge",
                [
                    _input("(O)" + item, 1),
                    _input("(O)848", None, "第1/2/3级锻造分别10/15/20个火山晶石"),
                ],
                [
                    _result(
                        identity + ":apply",
                        "",
                        effects=[_effect(typename, text, stat, value, unit)],
                    )
                ],
                kinds=["melee"],
                refs=[
                    forge,
                    tool,
                    base,
                    "combat.rules.semantic.StardewValley.Enchantments."
                    + typename
                    + "Enchantment",
                ],
                stage="普通锻造总计最多3级；同宝石可重复，每次增加1级",
                condition="可锻造的非镰刀近战武器；未达到普通锻造上限",
                retention="保留已有普通锻造、主附魔与先天附魔。",
            )
        )
    identity = "StardewValley.Tool.Forge:(O)72"
    output.append(
        _operation(
            identity,
            "钻石随机填充锻造",
            "forge",
            [_input("(O)72", 1), _input("(O)848", 10)],
            [
                _result(
                    identity + ":random",
                    "将剩余普通锻造槽随机填满：从尚未使用的六种宝石效果中不放回抽取。候选不是同时全部生效。",
                    effects=[
                        _effect(
                            "Diamond:" + t,
                            text,
                            stat,
                            value,
                            unit,
                            "仅该宝石效果被随机抽中时",
                        )
                        for _, _, t, text, stat, value, unit in gems
                    ],
                )
            ],
            kinds=["melee"],
            refs=[forge, tool, base],
            stage="一次消耗1颗钻石及10个火山晶石，填充剩余槽",
            condition="非镰刀近战武器且有空余普通锻造槽",
            retention="保留已有锻造及附魔。",
        )
    )
    for target, result in (("(W)4", "(W)62"), ("(W)29", "(W)63"), ("(W)23", "(W)64")):
        identity = "StardewValley.Tool.Forge:" + target + ":GalaxySoul"
        output.append(
            _operation(
                identity,
                "银河之魂升级",
                "forge",
                [_input("(O)896", 1), _input("(O)848", 20)],
                [
                    _result(
                        identity + ":charge",
                        "第1/2次积累银河之魂进度；第3次转化为对应无限武器。",
                        result,
                        1,
                        condition="只有第3次产生无限武器；此前仍是原银河武器",
                    )
                ],
                targets=[target],
                kinds=["melee"],
                refs=[forge, tool, base],
                stage="共3次；每次1银河之魂＋20火山晶石，总计3银河之魂＋60火山晶石",
                retention="升级保留普通锻造、主附魔及模组附加信息；第3次恢复武器自身外观并清除银河之魂进度，不返还外观供体。每次升级还会更新附魔次数与最近附魔记录。",
            )
        )
    identity = "StardewValley.Ring.Combine"
    output.append(
        _operation(
            identity,
            "组合戒指",
            "rings",
            [
                _input(None, 1, "左侧放入未组合的戒指"),
                _input(None, 1, "右侧放入另一款未组合的戒指"),
                _input("(O)848", 20),
            ],
            [
                _result(
                    identity + ":ring",
                    "产出组合戒指，包含两枚输入戒指的副本与各自完整效果。",
                )
            ],
            kinds=["rings"],
            refs=[forge, "combat.rules.semantic.StardewValley.Objects.Ring"],
            condition="两枚戒指必须款式不同，且都不是组合戒指",
            retention="同款戒指不能组合，组合戒指不能再次组合。",
        )
    )
    output.append(
        _operation(
            "StardewValley.ForgeMenu.Unforge:CombinedRing",
            "拆分组合戒指",
            "rings",
            [],
            [
                _result("Ring.Unforge:components", "返还原来的两枚组成戒指。"),
                _result("Ring.Unforge:shards", "同时返还10个火山晶石。", "(O)848", 10),
            ],
            kinds=["rings"],
            refs=[forge],
            condition="左槽为组合戒指，右槽留空",
            retention="不收额外材料。",
        )
    )
    output.append(
        _operation(
            "StardewValley.ForgeMenu.Unforge:MeleeWeapon",
            "武器拆解锻造与外观",
            "forge",
            [],
            [
                _result(
                    "Weapon.Unforge:effects",
                    "移除全部普通宝石锻造，保留主附魔与先天附魔。",
                ),
                _result(
                    "Weapon.Unforge:appearance",
                    "返还用于幻化的武器，并恢复目标武器自身外观。",
                    condition="武器已融合其他武器的外观",
                ),
                _result(
                    "Weapon.Unforge:refund",
                    "返还火山晶石：钻石之前已有普通锻造的分级投入，加钻石标记10、外观10后，整数除以2；钻石随机填充的等级不算另行付费等级，材料宝石不返还。",
                    "(O)848",
                ),
            ],
            kinds=["melee"],
            refs=[forge],
            condition="武器有普通锻造或幻化外观；右槽空",
            retention="同一次拆解同时处理普通锻造与幻化，不拆成重复计费操作。",
        )
    )
    identity = "StardewValley.Tools.MeleeWeapon.Forge:appearance"
    output.append(
        _operation(
            identity,
            "武器外观融合",
            "forge",
            [
                _input(None, 1, "右槽：提供外观的武器，类型须与左侧相同"),
                _input("(O)848", 10),
            ],
            [
                _result(
                    identity + ":appearance",
                    "左侧武器外观改为右侧原生武器；右侧供体被消耗。",
                )
            ],
            kinds=["melee"],
            refs=[forge, "combat.rules.semantic.MeleeWeapon.Forge"],
            condition="左右须为同一类型的近战武器，例如剑配剑、匕首配匕首；左侧目标不能是镰刀",
            retention="保留左侧原武器属性、锻造与附魔，后续可在同次武器拆解中返还外观供体。",
        )
    )
    identity = "StardewValley.Tool.Forge:PrismaticShard"
    enchantments = (
        ("Artful", "巧妙", "近战特殊攻击冷却减半。", "非镰刀近战武器"),
        (
            "BugKiller",
            "杀虫",
            "对蛆、苍蝇、臭虫、跳跃型蜘蛛及岩石蟹类的非炸弹伤害翻倍，并可击伤装甲虫。",
            "非镰刀近战武器",
        ),
        (
            "Vampiric",
            "吸血",
            (
                "非炸弹击杀时约9%概率吸血："
                "在“－怪物最大生命÷10”至“怪物最大生命÷15”间等概率抽取整数（边界先向零取整，含两端），加到怪物最大生命后取10%，舍去小数且至少回复1点；不超过玩家生命上限。"
            ),
            "非镰刀近战武器",
        ),
        (
            "Crusader",
            "十字军",
            "非炸弹伤害对幽灵/骷髅/木乃伊及暗影类乘1.5，并可彻底击杀木乃伊。",
            "非镰刀近战武器",
        ),
        (
            "Haymaker",
            "干草",
            "砍杂草时独立50%额外纤维、33%干草；干草优先存入可用筒仓。",
            "非镰刀近战武器",
        ),
        ("Powerful", "强力", "斧的工具威力额外＋2；镐的工具威力额外＋1。", "斧、镐"),
        (
            "ReachingTool",
            "范围",
            "扩展充能后的作用范围，仅适用于铱品质的锄头、喷壶和淘盘。",
            "铱锄头、铱喷壶、铱淘盘",
        ),
        (
            "Shaving",
            "劈柴",
            (
                "砍树、果树或巨型作物时，每击按“本次砍伐力度÷5”判定额外产物；"
                "砍大树桩和大圆木时，按“本次砍伐力度÷12”判定额外硬木。普通树依树种产出，"
                "果树产出木材；巨型作物须满足其额外采收条件，数量可能随本击实际损伤缩放。"
            ),
            "斧",
        ),
        (
            "Bottomless",
            "无限",
            "附魔时补满喷壶，此后用水不会耗尽，无需再装水。",
            "喷壶",
        ),
        (
            "Generous",
            "慷慨",
            "用锄头挖掘允许额外产出的古物点时，有50%机会再获得一份；冬季挖掘物、黏土等适用产物也分别进行50%的额外产出判定。淘盘的额外产物循环上限增加2轮。",
            "锄头、淘盘",
        ),
        (
            "Archaeologist",
            "考古学家",
            (
                "锄头挖古物点时，各候选物品的出土判定概率翻倍。"
                "淘盘把非铱矿替换为骨头碎片的机会由10%提高至20%，"
                "每轮额外产物判定的古物机会由2%提高至7%，"
                "古物宝藏的循环判定机会由5%提高至20%。"
            ),
            "锄头、淘盘",
        ),
        ("Master", "大师", "装备钓竿时钓鱼等级+1。", "钓竿"),
        (
            "AutoHook",
            "自动上钩",
            "鱼咬钩后自动进入上钩流程，仍需完成钓鱼小游戏。",
            "钓竿",
        ),
        (
            "Preserving",
            "节约",
            "在需要消耗鱼饵/钓具的结算中，将消耗判定系数由1设为0.5；对应消耗机会减半。",
            "钓竿",
        ),
        (
            "EfficientTool",
            "高效",
            "使用工具时不消耗能量。",
            "可附魔工具，排除挤奶桶/剪刀/武器/淘盘/魔杖/弹弓",
        ),
        (
            "SwiftTool",
            "迅捷",
            "工具使用动画所需时间变为原来的66%。",
            "排除挤奶桶/武器/剪刀/钓竿/淘盘/喷壶/魔杖/弹弓",
        ),
        (
            "Fisher",
            "渔夫",
            "淘盘每轮额外产物判定有10%机会尝试获得一条当地鱼；只有实际获得鱼类时才加入产物，因此不是每次淘盘固定10%的总概率。",
            "淘盘",
        ),
    )
    name_keys = dict(
        Artful="Artful",
        BugKiller="Bug Killer",
        Vampiric="Vampiric",
        Crusader="Crusader",
        Haymaker="Haymaker",
        Powerful="Powerful",
        ReachingTool="Expansive",
        Shaving="Shaving",
        Bottomless="Bottomless",
        Generous="Generous",
        Archaeologist="Archaeologist",
        Master="Master",
        AutoHook="Auto-Hook",
        Preserving="Preserving",
        EfficientTool="Efficient",
        SwiftTool="Swift",
        Fisher="Fisher",
    )
    applicability = {
        **{
            kind: ("melee", "非镰刀近战武器", "BaseWeaponEnchantment")
            for kind in ("Artful", "BugKiller", "Vampiric", "Crusader", "Haymaker")
        },
        "Powerful": ("tools", "斧、镐", None),
        "ReachingTool": ("tools", "铱锄头、铱喷壶、铱淘盘", None),
        "Shaving": ("tools", "斧", "AxeEnchantment"),
        "Bottomless": ("tools", "喷壶", "WateringCanEnchantment"),
        "Generous": ("tools", "锄头、淘盘", None),
        "Archaeologist": ("tools", "锄头、淘盘", None),
        **{
            kind: ("tools", "钓竿", "FishingRodEnchantment")
            for kind in ("Master", "AutoHook", "Preserving")
        },
        "EfficientTool": (
            "tools",
            "工具（不含挤奶桶、近战武器、剪刀、淘盘、魔杖和弹弓）",
            None,
        ),
        "SwiftTool": (
            "tools",
            "工具（不含挤奶桶、近战武器、剪刀、钓竿、淘盘、喷壶、魔杖和弹弓）",
            None,
        ),
        "Fisher": ("tools", "淘盘", None),
    }
    results = [
        _enchantment_result(
            identity + ":" + kind,
            primary_names[name_keys[kind]],
            [_effect(kind, text)],
            targets=[applicability[kind][0]],
            target_text=applicability[kind][1],
            condition="",
            refs=[
                base,
                "combat.rules.semantic.StardewValley.Enchantments."
                + kind
                + "Enchantment",
                primary_name_source + "#" + name_keys[kind],
            ]
            + (
                [
                    "combat.rules.semantic.StardewValley.Enchantments."
                    + applicability[kind][2]
                ]
                if applicability[kind][2]
                else []
            ),
        )
        for kind, _, text, condition in enchantments
    ]
    output.append(
        _operation(
            identity,
            "五彩碎片随机附魔",
            "enchant",
            [_input("(O)74", 1), _input("(O)848", 20)],
            results,
            kinds=["melee", "tools"],
            refs=[
                forge,
                tool,
                base,
                "combat.rules.semantic.MeleeWeapon.Forge",
                "combat.rules.semantic.GameLocation.Combat",
                "combat.rules.semantic.FishingRod.Combat",
                "combat.rules.semantic.ItemQueryResolver.Combat",
                "combat.rules.semantic.StardewValley.Tools.Pan",
                *[
                    "combat.rules.semantic.StardewValley.TerrainFeatures." + kind
                    for kind in ("Tree", "FruitTree", "GiantCrop", "ResourceClump")
                ],
            ]
            + [
                "combat.rules.semantic.StardewValley.Enchantments."
                + kind
                + "Enchantment"
                for kind, _, _, _ in enchantments
            ],
            condition="只会抽到适用于当前装备、且不同于现有主附魔的效果；再依次避开最近两次结果，候选只剩1种时停止排除。",
            stage="每次随机获得1种主附魔；再次附魔会替换原主附魔。",
            retention="替换原主附魔，保留普通锻造与先天附魔；更新附魔次数，并记录最近两次附魔供后续抽取时排除。",
        )
    )
    identity = "StardewValley.Tool.Forge:DragonTooth"
    innate = (
        ("Defense", "额外防御1–2级；仅武器物品等级≤10的12.5%首分支"),
        ("Lightweight", "轻盈1–5级；前一分支未中后另12.5%判定"),
        ("SlimeGatherer", "史莱姆收集；前两分支未中后另12.5%判定"),
        ("Attack", "主候选五选一：攻击1–5级，等级由原生物品等级随机截断"),
        ("Crit", "主候选五选一：暴击1–3级"),
        ("WeaponSpeed", "主候选五选一：速度级别受原速度及原生物品等级上限约束"),
        ("SlimeSlayer", "主候选五选一：史莱姆杀手"),
        ("CritPower", "主候选五选一：暴击威力1–3级"),
    )
    innate_mechanics = dict(
        Defense="每级增加1点防御属性。",
        Lightweight="每级提供−10%的击退倍率修正。",
        SlimeGatherer="非炸弹击杀小型或大型史莱姆时，额外掉落史莱姆泥；数量为1～⌈√怪物最大生命值÷3⌉。",
        Attack="每级增加1点攻击属性。",
        Crit="每级提供+2%的暴击率倍率修正。",
        WeaponSpeed="每级提供+10%的武器速度倍率修正。",
        SlimeSlayer="非炸弹攻击小型史莱姆时，伤害改为原伤害×133%＋1后取整数；不包括大型史莱姆。",
        CritPower="每级提供+50%的暴击威力倍率修正。",
    )
    innate_name_keys = {
        kind: ("SpeedEnchantment" if kind == "WeaponSpeed" else kind + "Enchantment")
        for kind, _ in innate
    }
    output.append(
        _operation(
            identity,
            "龙牙重铸先天附魔",
            "enchant",
            [_input("(O)852", 1), _input("(O)848", 10)],
            [
                _enchantment_result(
                    identity + ":" + kind,
                    _leveled_enchantment_name(secondary_names[innate_name_keys[kind]]),
                    [_effect(kind, innate_mechanics[kind])],
                    targets=["melee"],
                    target_text="非镰刀近战武器",
                    text=text,
                    condition="",
                    refs=[
                        tool,
                        "combat.rules.semantic.MeleeWeapon.Forge",
                        "combat.rules.semantic.StardewValley.Enchantments."
                        + kind
                        + "Enchantment",
                        secondary_name_source + "#" + innate_name_keys[kind],
                    ],
                )
                for kind, text in innate
            ],
            kinds=["melee"],
            refs=[forge, tool, "combat.rules.semantic.MeleeWeapon.Forge"],
            condition="武器物品等级须低于15"
            + ("；" + "、".join(galaxy_names) + "不可使用" if galaxy_names else "")
            + "。新组合不会包含原有先天附魔的类型。",
            stage="每次获得1种主要先天效果，并有机会额外获得1种附加效果。",
            retention="替换旧的先天附魔；保留普通锻造、主附魔和银河之魂升级进度。",
        )
    )
    identity = "StardewValley.Object.OutputAnvil"
    output.append(
        _operation(
            identity,
            "铁砧饰品重铸",
            "reforge",
            [_input("(O)337", 3)],
            [
                _result(
                    identity + ":reroll",
                    "重新随机生成输入饰品的全部随机属性；仅在该饰品支持并成功生成随机属性时接受重铸。",
                )
            ],
            kinds=["trinkets"],
            refs=[
                "combat.rules.semantic.Object.Combat",
                "combat.rules.vanilla.Data.Machines",
            ],
            condition="仅限游戏规定可重铸、且支持生成随机属性的饰品",
            stage="每次3个铱锭，耗时10游戏分钟；各饰品的范围见对应完整属性资料",
            retention="保持饰品种类不变，重新生成其全部随机属性，不保留原随机值。",
            facilities=[
                dict(id="(BC)Anvil", name="铁砧", conditionText="战斗精通解锁制作")
            ],
        )
    )
    return output


def _shield_operation(item_facts):
    items = {item["id"]: item for item in item_facts}
    targets = [item_id for item_id, _ in SHIELD_SIGIL_TARGET_LEVELS]
    identity = SHIELD_SIGIL_OPERATION
    choices = []
    results = []
    for target, level in SHIELD_SIGIL_TARGET_LEVELS:
        item = items[target]
        result_id = identity + ":" + target
        choices.append(
            dict(
                id=target,
                name=item["name"],
                itemId=target,
                quantity=1,
                text="转换为" + item["name"],
                conditionText=f"目标要求圣骑士{level}级，不能选择与输入相同款式的盾",
                resultIds=[result_id],
                effects=[],
                unlockRequirement=dict(
                    skillId="DestyNova.SwordAndSorcery.Paladin", level=level
                ),
                effectStatus=None,
            )
        )
        # Complete target stats/effects are projected by the application from
        # this itemId and the one authoritative equipment fact, never copied.
        results.append(
            _result(
                result_id,
                "得到全新的" + item["name"],
                target,
                1,
                condition=f"选择此候选且圣骑士≥{level}级；五种目标互斥，一次只换一面盾",
            )
        )
    return _operation(
        identity,
        "盾牌印记转换",
        "workshop",
        [
            _input(
                None,
                1,
                "交付以下任意一面盾："
                + "、".join(items[target]["name"] for target in targets),
            )
        ],
        results,
        pack="SNS",
        refs=[
            "combat.rules.semantic.SwordAndSorcerySMAPI.Framework.Menus.ShieldSigilMenu"
        ],
        targets=targets,
        kinds=["shields"],
        stage="五种盾之间互相转换；目标门槛0/2/4/6/8级，不是逐级加成",
        retention="输入盾被全新的目标盾替换，不继承输入盾的锻造、附魔或模组附加信息。",
        workshop_kind="shield-conversion",
        groups=[
            dict(
                id="destination",
                name="转换目标",
                optional=False,
                text="下列目标五选一，不能选择与输入相同款式的盾",
                selectionRole="destination",
                unlockRequirement=None,
                effectStatus=None,
                choices=choices,
            )
        ],
        costs=[
            dict(
                id="free-conversion",
                amount=0,
                unit="gold",
                text="不消耗金币或额外材料；原输入盾被目标新盾替换",
            )
        ],
        facilities=[
            dict(
                id="EastScarp_Underforge:ShieldSigilMenu",
                name="地下熔炉盾牌印记台",
                conditionText="已取得五种盾之一",
            )
        ],
    )


def _arsenal_operation():
    ref = "combat.rules.semantic.SwordAndSorcerySMAPI."
    identity = "SwordAndSorcerySMAPI.ArsenalMenu.ApplySlots"
    gem_text = {
        "Emerald": "命中造成正伤害后获得5秒速度+1.5的增益。",
        "Ruby": "命中并造成伤害时，立即、1秒后和2秒后各追加一次本次伤害30%的伤害，舍去小数；目标已死亡的后续伤害取消。",
        "Topaz": "持用此武器时受伤值乘85%并截断，至少1；副手独立再次应用。",
        "Aquamarine": "材料会被消耗，但当前版本的镶嵌效果未生效，不会触发原说明中的15%暴击加成。",
        "Amethyst": "命中并造成伤害后，有15%概率令目标眩晕3秒。",
        "Jade": "命中并造成伤害后恢复2点能量，同一次伤害结算最多触发一次。",
        "Diamond": "命中并造成伤害后恢复1点生命，不超过生命上限；同一次伤害结算最多触发一次。",
    }
    coating = {
        "766": (
            999,
            "命中时使目标迟缓：额外移动速度设为－1.5；同一目标只施加一次，不随连续命中叠加。",
        ),
        "769": (
            300,
            "近战攻击完成后对除当前朝向外的另外三个方向追加同武器伤害区域判定。",
        ),
        "768": (
            300,
            "造成正伤害且目标死亡时，以死亡格爆炸：半径2、不伤玩家、基础伤害25。",
        ),
        "684": (
            500,
            "击杀时额外进行一次掉落奖励判定，主手和副手分别触发；不是把每种物品的掉落概率直接翻倍。",
        ),
        "767": (500, "放宽武器对怪物的可伤害资格限制；伤害仍按怪物防御等规则结算。"),
    }
    groups = []
    for slot, name, level in (
        ("gemSlot", "精致宝石", 4),
        ("coatingSlot", "涂层", 6),
        ("alloyingSlot", "刀刃合金", 2),
    ):
        choices = []
        if slot == "gemSlot":
            values = [
                ("(O)DN.SnS_Exquisite" + gem, 1, text) for gem, text in gem_text.items()
            ]
        elif slot == "coatingSlot":
            values = [
                ("(O)" + item, count, text) for item, (count, text) in coating.items()
            ]
        else:
            values = [
                (
                    "(O)DN.SnS_Pure" + ore + "Ore",
                    25,
                    "消耗25个所选纯矿；当前版本的纯矿合金不会提供原说明中的额外伤害加成。",
                )
                for ore in ("Copper", "Iron", "Gold", "Iridium", "Radioactive")
            ]
        for material, quantity, text in values:
            choices.append(
                dict(
                    id=slot + ":" + material,
                    name=material,
                    itemId=material,
                    quantity=quantity,
                    text="",
                    conditionText=f"奇械师{level}级解锁此槽；放入所需完整数量",
                    resultIds=[identity + ":" + slot],
                    effects=[_effect(slot + ":" + material, text)],
                    sourceRefs=[ref + "ArsenalMenu", ref + "ArsenalExtensions"],
                    unlockRequirement=None,
                    effectStatus=(
                        dict(
                            kind="inactive",
                            text="材料仍会消耗；当前版本的海蓝宝石镶嵌效果未生效，不会增加暴击率。",
                        )
                        if material == "(O)DN.SnS_ExquisiteAquamarine"
                        else None
                    ),
                )
            )
        groups.append(
            dict(
                id=slot,
                name=name,
                optional=True,
                text=f"奇械师{level}级解锁，可留空；同槽只能一种材料",
                selectionRole="material",
                unlockRequirement=dict(
                    skillId="DestyNova.SwordAndSorcery.Rogue", level=level
                ),
                effectStatus=(
                    dict(
                        kind="inactive",
                        text="仍消耗25个所选纯矿；当前版本不会提供额外伤害加成。",
                    )
                    if slot == "alloyingSlot"
                    else None
                ),
                choices=choices,
            )
        )
    return _operation(
        identity,
        "地下熔炉武器改造",
        "workshop",
        [],
        [
            _result(
                identity + ":" + slot,
                text,
                condition="该槽已填且数量足够；可与其余合法槽同次处理",
            )
            for slot, text in (
                (
                    "gemSlot",
                    "消耗所选宝石并记录镶嵌；效果依所选宝石而定，海蓝宝石当前未生效。",
                ),
                ("coatingSlot", "消耗所选涂层材料并应用该涂层的完整效果。"),
                (
                    "alloyingSlot",
                    "消耗25个所选纯矿并记录合金改造；当前版本不会提供额外伤害加成。",
                ),
            )
        ],
        workshop_kind="weapon-modification",
        pack="SNS",
        kinds=["melee", "shields"],
        refs=[
            ref + "ArsenalMenu",
            ref + "ArsenalExtensions",
            ref + "MonsterTakeDamagePatch",
            ref + "FarmerLessDamageForExquisiteTopazPatch",
            ref + "MeleeWeaponVoidEssenceCoatingPatch",
            ref + "GameLocationBugMeatCoatingMoreLootPatch",
            ref + "GameLocationBatWingDamagePatch",
            ref + "MeleeWeaponTooltipPatch1",
            ref + "MeleeWeaponTooltipPatch2",
            ref + "WeaponDataDefinitionCreateBowPatch",
            "combat.rules.semantic.ModSnS.ArsenalMappings",
        ],
        groups=groups,
        condition="放入近战武器，包括镰刀及按近战方式使用的盾牌；不支持弹弓、弓或枪。各材料槽按自身等级要求解锁",
        stage="点击一次即可同时处理已填且符合要求的三个材料槽，每个槽只消耗一次材料",
        retention="同槽的新改造覆盖旧改造，未填写的槽保留原效果。涂层或合金数量不足时，该槽不消耗材料，其余可用槽照常生效。已有附魔不被改写。",
        costs=[
            dict(
                id="no-extra-fee",
                amount=0,
                unit="gold",
                text="除所选槽的明确材料外，不另收金币或火山晶石",
            )
        ],
        facilities=[
            dict(
                id="EastScarp_Underforge:ArsenalMenu",
                name="地下熔炉改造台",
                conditionText="进入地下熔炉并达到对应奇械师等级",
            )
        ],
    )


def operation_facts(package, profile, item_facts):
    """Adapt the one native operation catalogue and its player display fields.

    Qualified item IDs and explicit native rules own every identity. Item names
    are read only after that lookup, including material choices and exclusions.
    This is the same producer used by composition, not a historical projection.
    """
    if profile not in ("vanilla", "modded"):
        raise ValueError("Current native operation profile required")
    items = {item["id"]: item for item in item_facts}
    operations = _vanilla_operations(package, item_facts)
    if profile == "modded":
        operations.append(_arsenal_operation())
        operations.append(_shield_operation(item_facts))
        special_pair = [
            "(O)Rafseazz.RSVCP_The_Beautiful_Serpent_s_Ring",
            "(O)Rafseazz.RSVCP_The_Fairy_Doe_Fox_s_Ring",
        ]
        result_ring = "(O)Rafseazz.RSVCP_The_Ring_of_the_Ridge_Deities"
        operation_id = "RidgesideVillage.Rings.Combine_Prefix:" + result_ring
        operations.append(
            _operation(
                operation_id,
                "合成" + items[result_ring]["name"],
                "rings",
                [_input(identity, 1) for identity in special_pair]
                + [_input("(O)848", 20)],
                [
                    _result(
                        operation_id + ":result",
                        "将"
                        + "与".join(
                            items[identity]["name"] for identity in special_pair
                        )
                        + "放在任意左右位置，产出一枚全新的"
                        + items[result_ring]["name"]
                        + "，不产生可拆分的组合戒指。",
                        result_ring,
                        1,
                    )
                ],
                pack="RSV",
                refs=[
                    "combat.equipment.rsv:RidgesideVillage.Rings#Combine_Prefix",
                    "combat.equipment.rsv:RidgesideVillage.Rings#CanCombine_Prefix",
                    "combat.rules.semantic.StardewValley.Menus.ForgeMenu",
                ],
                targets=special_pair,
                kinds=["rings"],
                stage="一次配方，20火山晶石只收取一次",
                retention="两枚输入戒指被一枚全新的目标戒指替换，不能通过拆分还原成原来的两枚戒指。",
            )
        )
        ordinary = next(
            operation
            for operation in operations
            if operation["id"] == "StardewValley.Ring.Combine"
        )
        sns_exclusions = [
            "(O)DN.SnS_adventureguildbadge",
            "(O)DN.SnS_styguimpendant",
            "(O)DN.SnS_pressedcrocus",
        ]
        listed = [
            items[identity]["name"] for identity in sns_exclusions if identity in items
        ]
        sns_text = "本次收录的可用物品中，" + "、".join(listed) + "不能参与组合。"
        rsv_exclusions = [
            "(O)Rafseazz.RSVCP_Glove_of_the_Assassin",
            *special_pair,
            result_ring,
        ]
        ordinary["variantRules"] = [
            dict(
                id="SNS:ModNEA.PreventRingCombining",
                requires=["SNS"],
                text=sns_text,
                sourceRefs=[
                    "combat.rules.semantic.SwordAndSorcerySMAPI.Framework.NEA.ModNEA"
                ],
            ),
            dict(
                id="RSV:Rings.CanCombine_Prefix",
                requires=["RSV"],
                text="、".join(items[identity]["name"] for identity in rsv_exclusions)
                + "不能进行普通组合；仅"
                + "与".join(items[identity]["name"] for identity in special_pair)
                + "可使用独立配方合成"
                + items[result_ring]["name"]
                + "。",
                sourceRefs=[
                    "combat.equipment.rsv:RidgesideVillage.Rings#CanCombine_Prefix"
                ],
            ),
        ]
    for operation in operations:
        if operation["id"] == TRINKET_REFORGE_OPERATION:
            operation["reforge"] = trinket_reforge_facts(package, profile, item_facts)
            operation["targetIds"] = [
                target["itemId"]
                for target in operation["reforge"]["targets"]
                if target["status"] in ("eligible", "conditional")
            ]
            operation["stageText"] = "耗时10游戏分钟；结果按本饰品规则重新生成"
        for group in operation.get("inputGroups", []):
            for choice in group["choices"]:
                if choice.get("itemId") in items:
                    choice["name"] = items[choice["itemId"]]["name"]
    return operations


def build(package_root, profile, itemFacts):
    """Return new normalized rule facts from the one declared source package."""
    if profile not in ("vanilla", "modded"):
        raise ValueError("Unknown combat profile")
    package = Path(package_root)
    facts = json.loads((package / "facts/combat.json").read_text("utf8"))
    if facts.get("schemaVersion") != 1 or facts.get("packageId") != "public-data":
        raise ValueError("Current combat rule schema required")
    directory = "game" if profile == "vanilla" else "content"
    raw_monsters = _read(package, directory, "Data_Monsters")
    vanilla = _read(package, "game", "Data_Monsters")
    chinese = _read(package, "game", "Data_Monsters.zh-CN")
    source = (
        "combat.rules."
        + ("vanilla." if profile == "vanilla" else "runtime.")
        + "Data.Monsters"
    )
    monsters, drops = {}, []
    for identity, value in raw_monsters.items():
        pack = "V" if identity in vanilla else "SNS"
        monsters[identity] = _monster(identity, value, pack, source)
        if pack == "V" and identity in chinese:
            monsters[identity]["name"] = chinese[identity].split("/")[14]
            monsters[identity]["sourceRefs"].append(
                "combat.rules.vanilla.Data.Monsters.zh-CN"
            )
        # These native variants have untranslated base-name strings in the
        # captured Chinese asset; keep their actual identity and variant label.
        # Chinese names: zh.stardewvalleywiki.com/铱石魔 and /松露蟹.
        if identity in ("Iridium Golem", "Truffle Crab"):
            monsters[identity]["name"] = {
                "Iridium Golem": "铱石魔",
                "Truffle Crab": "松露蟹",
            }[identity]
        if profile == "modded":
            monsters[identity]["variantRules"] = [
                dict(
                    id="SNS:ModSnS:MonsterHealthBuff",
                    requires=["SNS"],
                    conditionText="启用剑与魔法时",
                    text=(
                        "怪物生命按该模组的生命倍率设置调整；矿井前19层不受此项调整影响，"
                        "每只怪物只调整一次。具体倍率由所用模组设置决定。"
                    ),
                    sourceRefs=["combat.rules.semantic.ModSnS.MonsterLifecycle"],
                )
            ]
        drops.append(_base_drops(identity, value, pack, source))
    skull = deepcopy(monsters["Lava Bat"])
    skull.update(
        id="Haunted Skull",
        nativeName="Haunted Skull",
        name="幽灵骷髅",
        description="会飞行追击玩家的骷髅怪物，使用自身的掉落奖励。",
        sourceRefs=["combat.rules.semantic.StardewValley.Monsters.Bat"],
        statisticName="Haunted Skull",
        locationIds=[],
        dropIds=[],
        variantText="基础生命值已包含幽灵骷髅的固定强化；矿井进度和额外难度仍可能调整实际属性。",
    )
    skull["stats"]["health"] *= 2
    monsters["Haunted Skull"] = skull
    mage = deepcopy(monsters["Skeleton"])
    mage.update(
        id=MAGE,
        name="骷髅法师",
        nativeName="Skeleton",
        statisticName="Skeleton",
        baseMonsterId="Skeleton",
        nativeType="Skeleton",
        description="使用法术攻击的骷髅变体。",
        sourceRefs=["combat.rules.semantic.StardewValley.Monsters.Skeleton"],
        variantText="危险模式等额外难度会进一步强化其属性。",
        locationIds=[],
        dropIds=[],
    )
    monsters[MAGE] = mage
    skeleton_base = next(
        drop for drop in drops if drop["id"] == "Skeleton:Data.Monsters:base-drops"
    )
    skeleton_base["monsterIds"].append(MAGE)
    stick = deepcopy(monsters["Rock Crab"])
    stick.update(
        id="Stick Bug",
        nativeName="Stick Bug",
        statisticName="Stick Bug",
        name="树枝虫",
        nativeType="RockCrab",
        baseMonsterId="Rock Crab",
        sourceRefs=["combat.rules.semantic.StardewValley.Monsters.RockCrab"],
        description="伪装成树枝的怪物，拥有独立的基础属性和掉落奖励。",
        locationIds=[],
        dropIds=[],
    )
    stick["stats"].update(health=700, damage=20)
    monsters["Stick Bug"] = stick
    doll = deepcopy(monsters["Iridium Bat"])
    doll.update(
        id=CURSED_DOLL,
        nativeName="Bat",
        statisticName="Bat",
        name="被诅咒的娃娃",
        nativeType="Bat",
        baseMonsterId="Bat",
        sourceRefs=["combat.rules.semantic.StardewValley.Monsters.Bat"],
        description="特殊事件中出现的飞行怪物。",
        variantText="基础生命值已包含此变体的固定强化，实际属性仍可能受生成难度影响。",
        locationIds=[],
        dropIds=[],
    )
    doll["stats"]["health"] *= 2
    monsters[CURSED_DOLL] = doll
    for identity in INACTIVE_MONSTER_DATA:
        monsters.pop(identity)
    drops = [
        drop
        for drop in drops
        if not any(m in INACTIVE_MONSTER_DATA for m in drop["monsterIds"])
    ]
    if profile == "modded":
        _spacecore_types(package, monsters)
        _sve_conditional_rules(package, monsters)
    locations, spawns = {}, []
    raw_locations = _read(package, directory, "Data_Locations")
    _vanilla_locations(monsters, locations, spawns)
    _extra_drops(monsters, drops, profile == "modded")
    _constructor_drops(monsters, drops)
    operations = operation_facts(package, profile, itemFacts)
    if profile == "modded":
        _ftm_facts(package, monsters, locations, spawns, drops, itemFacts)
        _spacecore_facts(package, monsters, locations, spawns, drops)
    _kill_and_mine_drops(monsters, locations, spawns, drops)
    attach_spawn_display(spawns, itemFacts)
    attach_spawn_probabilities(spawns)
    attach_drop_players(drops)
    validate_player_facts(spawns, drops)
    _localize_location_names(package, profile, locations, raw_locations)
    for spawn in spawns:
        for location_id in spawn["locationIds"]:
            location = locations[location_id]
            location["spawnIds"].append(spawn["id"])
            location["monsterIds"] = list(
                dict.fromkeys(location["monsterIds"] + spawn["monsterIds"])
            )
            for monster_id in spawn["monsterIds"]:
                monsters[monster_id]["locationIds"] = list(
                    dict.fromkeys(monsters[monster_id]["locationIds"] + [location_id])
                )
    for drop in drops:
        for monster_id in drop["monsterIds"]:
            monsters[monster_id]["dropIds"].append(drop["id"])
    rewards = []
    strings = _read(package, "game", "Strings_Locations.zh-CN")

    def display_token(text):
        match = re.fullmatch(r"\[LocalizedText .*Locations:(.+)\]", text or "")
        return strings.get(match[1], text) if match else (text or "")

    for identity, value in _read(
        package, directory, "Data_MonsterSlayerQuests"
    ).items():
        rewards.append(
            _row(
                "Data.MonsterSlayerQuests:" + identity,
                display_token(value.get("DisplayName")) or identity,
                refs=[
                    "combat.rules."
                    + ("vanilla." if profile == "vanilla" else "runtime.")
                    + "Data.MonsterSlayerQuests"
                ],
                monsterIds=[
                    m
                    for m, fact in monsters.items()
                    if fact.get("statisticName", m) in value["Targets"]
                ],
                statisticTargets=deepcopy(value["Targets"]),
                count=value["Count"],
                rewardItemId=value.get("RewardItemId"),
                rewardText="领取奖励物品"
                if value.get("RewardItemId")
                else (
                    "解锁马龙的电话物品找回服务（全体玩家）"
                    if identity == "FlameSpirits"
                    else display_token(value.get("RewardDialogue"))
                ),
                unlockText="冒险家公会讨伐目标，达标后找吉尔领取",
                rawRewards=deepcopy(value),
            )
        )
    entry_fields = location_entry_fields(package, profile)
    if not set(locations) <= set(entry_fields):
        raise ValueError("Native entry coverage required for every combat location")
    for identity, location in locations.items():
        fields = deepcopy(entry_fields[identity])
        if "vanilla" in fields:
            fields["vanilla"]["sourceRefs"] = list(
                dict.fromkeys(
                    [*location["sourceRefs"], *fields["vanilla"]["entrySourceRefs"]]
                )
            )
        location.update(fields)
        location["sourceRefs"] = list(
            dict.fromkeys([*location["sourceRefs"], *location["entrySourceRefs"]])
        )
    skills = (
        _skill_player_text(package, deepcopy(facts["skills"]))
        if profile == "modded"
        else []
    )
    attach_monster_behaviors(package, profile, monsters)
    output = dict(
        monsters=list(monsters.values()),
        locations=list(locations.values()),
        spawns=spawns,
        drops=drops,
        operations=operations,
        skills=_skill_unlock_refs(skills, itemFacts, operations),
        slayerRewards=rewards,
    )
    output["coverage"] = dict(
        summary="基础图鉴与条件规则；不读取当前存档或模拟角色最终数值。",
        limitations=[
            dict(
                id="base-stats",
                text="怪物表显示原生基础数值，构造器、具体生成变体、危险难度及配置条件独立列出；不是角色/怪物实例最终模拟。",
            ),
            dict(
                id="drop-stages",
                text="基础创建判定、构造/状态列表追加、getExtraDropItems与地点击杀接管分别记录；同物品多次roll保留，候选互斥、循环和同时掉落明确区分。",
            ),
            dict(
                id="dynamic-results",
                text="原生随机家具/衣物、未读笔记及危险宝箱结果保留动态查询规则，未伪造成固定物品；已明确固定产出使用qualified ID。",
            ),
            dict(
                id="experience",
                text="表内经验为原生基础值。原生onMonsterKilled对农场经验取max(1,经验/3)，史莱姆屋不发此战斗经验，后代史莱姆与屋内史莱姆不计普通讨伐统计。",
            ),
        ],
        deferred=[],
        inactive=[
            dict(
                id="Data.Monsters:" + identity,
                text="基础数据含"
                + identity
                + "，当前已核原版构造/生成及支持Mod定义未发现此独立资料键的活动生成/构造消费路径；保留正式来源，不宣称永久不存在。",
                sourceRefs=[
                    "combat.rules.vanilla.Data.Monsters",
                    "combat.rules.semantic.StardewValley.Locations.Summit",
                ],
            )
            for identity in INACTIVE_MONSTER_DATA
        ]
        + (
            [
                dict(
                    id="SNS:SecondEnchantmentForgeRecipe",
                    text="第二附魔虽被程序集注册，但当前材料DN.SnS_ArcanePrimer未在活动物品和配方中定义，退出正常可用工艺目录。",
                    sourceRefs=[
                        "combat.rules.semantic.SwordAndSorcerySMAPI.SecondEnchantmentForgeRecipe",
                        "combat.rules.author.sns-arsenal",
                    ],
                )
            ]
            if profile == "modded"
            else []
        ),
        counts={key: len(output[key]) for key in GROUPS},
    )
    return output
