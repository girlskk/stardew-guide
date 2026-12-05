"""Native-ID fishing-location access from finite same-version source evidence.

The combat adapter's public location projection owns shared reviewed entrances.
Static map connections supplement that scope without claiming a gate is open.
No generated combat page, display-name matching or player save is consulted.
"""

import json
from pathlib import Path

from stardew_guide.data.combat_rules import (
    location_entry_fields,
    player_information_evidence_files,
)
from stardew_guide.data.public_assets import asset_reference
from stardew_guide.data.public_evidence import (
    collection,
    evidence_ref,
    read_evidence_json,
)
from stardew_guide.data.public_evidence import (
    evidence_files as public_files,
)
from stardew_guide.data.semantic_evidence import read_semantic_text, semantic_source_ref

PACKAGE = "entity-context"
ISLAND_ACCESS = "game.island-fishing-access"
ENTRY_IDS = frozenset(
    (
        "detail.content.map-connections",
        "asset.game:Data/Quests",
        "asset.game:Data/Quests.zh-CN",
        "detail.content.native-location-access",
        "detail.content.sns-pocket-dimension",
        "asset.game:Data/SpecialOrders",
        "asset.game:Strings/SpecialOrderStrings",
        "asset.game:Strings/SpecialOrderStrings.zh-CN",
        "detail.content.vanilla-item-exchange-dialogue",
        "detail.content.vanilla-event-item-context",
        ISLAND_ACCESS,
    )
)
MINE_ACCESS = {"Mine20": ("0", 20), "Mine60": ("40", 60), "Mine100": ("80", 100)}
FARM_IDS = frozenset(
    (
        "Farm_Standard",
        "Farm_Beach",
        "Farm_Wilderness",
        "Farm_Riverland",
        "Farm_Forest",
        "Farm_FourCorners",
        "Farm_Hilltop",
        "Farm_MeadowlandsFarm",
    )
)


def evidence_files(source_root):
    root, document = collection(source_root, PACKAGE)
    if (
        document.get("schemaVersion") != 1
        or document.get("packageId") != PACKAGE
        or document.get("gameVersion") != "1.6.15.24356"
        or {entry.get("id") for entry in document.get("entries", [])} != ENTRY_IDS
        or len(document["entries"]) != len(ENTRY_IDS)
    ):
        raise ValueError("Current finite entity detail content evidence required")
    files = [root / "evidence.json"]
    for entry in document["entries"]:
        relative = entry.get("path")
        if not isinstance(relative, str) or not relative or not entry.get("consumers"):
            raise ValueError(
                "Explicit finite detail evidence path and consumer required"
            )
        target = (root / relative).resolve()
        if not target.is_relative_to(root) or not target.is_file() or target in files:
            raise ValueError("Missing, duplicate or outside finite detail source")
        files.append(target)
    return document, public_files(source_root, ENTRY_IDS)


def _island_southeast_access(source_root, profile, maps):
    native = read_evidence_json(source_root, ISLAND_ACCESS)["methods"]
    methods = {
        method["signature"].split("::")[1].split("(")[0]: method for method in native
    }
    expected = {
        ".ctor": ("20", "Resort", "Island_UpgradeHouse"),
        "ApplyResortRestore": ("Island_Resort", "Passable"),
        "MakeMapModifications": (
            "Netcode.NetBool StardewValley.Locations.IslandSouth::resortRestored",
            "System.Void StardewValley.Locations.IslandSouth::ApplyResortRestore()",
        ),
        "updateMap": ("Maps\\IslandSouthEastCave", "Maps\\IslandSouthEastCave_pirates"),
    }
    if set(methods) != set(expected) or any(
        not set(values) <= {row["operand"] for row in methods[name]["instructions"]}
        for name, values in expected.items()
    ):
        raise ValueError(
            "Current island resort and pirate cave access evidence required"
        )
    refs = [
        evidence_ref(source_root, ISLAND_ACCESS, methods[name]["signature"])
        for name in (".ctor", "ApplyResortRestore", "MakeMapModifications")
    ]
    route_refs = {}
    for origin, destination in (
        ("IslandSouth", "IslandSouthEast"),
        ("IslandSouthEast", "IslandSouthEastCave"),
    ):
        links = [
            row
            for row in maps["maps"]
            if row["profile"] == profile
            and row["locationId"] == origin
            and any(edge["destinationId"] == destination for edge in row["edges"])
        ]
        if not links:
            raise ValueError(
                "Current Ginger Island map connection required: " + destination
            )
        route_refs[destination] = [
            "detail.content.map-connections#" + row["id"] for row in links
        ]
    condition = "先修复姜岛西部农舍，再花费20个金核桃修复姜岛南部度假村。"
    return {
        "IslandSouthEast": dict(
            entryStatus="known",
            entryText="度假村完工后，从姜岛南部海滩的东南侧通道进入。",
            requirementsText=condition,
            entrySourceRefs=[*refs, *route_refs["IslandSouthEast"]],
        ),
        "IslandSouthEastCave": dict(
            entryStatus="known",
            entryText="度假村完工后进入姜岛东南海湾，从海湾东侧洞口进入海盗湾。海盗不在时也可以进洞钓鱼。",
            requirementsText=condition,
            entrySourceRefs=[
                *refs,
                *route_refs["IslandSouthEast"],
                *route_refs["IslandSouthEastCave"],
                evidence_ref(
                    source_root, ISLAND_ACCESS, methods["updateMap"]["signature"]
                ),
            ],
        ),
    }


def build(source_root, profile, *, locations, site_names):
    if (
        profile not in ("vanilla", "modded")
        or not isinstance(locations, dict)
        or not isinstance(site_names, dict)
    ):
        raise ValueError("Explicit current fishing access inputs required")
    document, files = evidence_files(source_root)
    root = files[0].parent
    entry = next(
        row
        for row in document["entries"]
        if row["id"] == "detail.content.map-connections"
    )
    maps = json.loads((root / entry["path"]).read_bytes())
    if maps.get("schemaVersion") != 1 or any(
        not isinstance(maps.get(key), list)
        for key in ("maps", "events", "farmBindings")
    ):
        raise ValueError("Current explicit native map connection evidence required")
    reviewed = location_entry_fields(Path(source_root) / "data_sources", profile)
    reviewed.update(_island_southeast_access(source_root, profile, maps))
    native_entry = next(
        row
        for row in document["entries"]
        if row["id"] == "detail.content.native-location-access"
    )
    native = (root / native_entry["path"]).read_text("utf8")
    if any(
        fragment not in native
        for fragment in (
            "TicketPrice { get; set; } = 500",
            "TicketPrice { get; set; } = 1000",
            "Game1.player.Money -= 1000",
            "return curtainOpenPercent >= 1f",
            "ccVault",
            "willyBoatFixed",
        )
    ):
        raise ValueError("Current native transport access semantics required")

    def native_rule(identity, route, requirement=""):
        reviewed[identity] = dict(
            entryStatus="known",
            entryText=route,
            requirementsText=requirement,
            entrySourceRefs=["detail.content.native-location-access#" + identity],
        )

    native_rule(
        "Desert",
        "巴士修复后，从巴士站购票乘车前往沙漠；常规票价500g。",
        "需司机在岗，或当天允许自行驾车。",
    )
    native_rule(
        "IslandSouth", "威利的船修好后，从鱼店后方码头购票前往姜岛南部；常规票价1000g。"
    )
    native_rule(
        "Submarine",
        "从夜市海滩的潜水艇入口上船。",
        "夜市冬15—17日，17:00—23:00可上船；支付1000g下潜，舱帘完全打开后才可钓鱼。",
    )
    reviewed["BeachNightMarket"] = dict(
        entryStatus="known",
        entryText="冬季15—17日，从鹈鹕镇南侧进入海滩夜市地图。",
        entrySourceRefs=[
            "detail.content.map-connections#Maps/Beach-NightMarket",
            "Data/Locations#BeachNightMarket",
        ],
    )
    reviewed["UndergroundMine"] = dict(
        reviewed["StardewValley.Locations.MineShaft:getMineArea:0"],
        entryText="从山区进入矿井，并探索到有水域的楼层后垂钓。",
    )
    reviewed["Caldera"] = dict(
        reviewed["StardewValley.Locations.VolcanoDungeon"],
        entryText="先进入姜岛北部火山地牢，探索至火山顶部的熔岩湖。",
        entrySourceRefs=[
            *reviewed["StardewValley.Locations.VolcanoDungeon"]["entrySourceRefs"],
            "detail.content.map-connections#Maps/Caldera",
        ],
    )
    reviewed["WitchSwamp"] = dict(
        entryStatus="known",
        entryText="持暗黑护身符解除铁路洞口封印，经洞穴传送点进入女巫沼泽。",
        entrySourceRefs=[
            "combat.player.native-entry#StardewValley.Locations.Railroad.checkAction",
            "combat.player.maps#Maps/WitchSwamp",
        ],
    )
    game_location = read_semantic_text(source_root, "game.game-location")
    if (
        'case "EnterSewer":' not in game_location
        or "else if (who.hasRustyKey)" not in game_location
    ):
        raise ValueError("Current native sewer entry semantics required")
    reviewed["Sewer"] = dict(
        entryStatus="known",
        entryText="取得生锈的钥匙后，打开煤矿森林的下水道入口进入。",
        entrySourceRefs=[
            semantic_source_ref(
                source_root, "game.game-location", "performAction/EnterSewer"
            )
        ],
    )
    reviewed["IslandNorth"] = dict(
        entryStatus="known",
        entryText="到达姜岛南部并完成首次鹦鹉解锁后，沿北侧通路进入。",
        entrySourceRefs=[
            "combat.player.native-entry#StardewValley.Locations.IslandSouth.resetLocalState",
            "combat.player.maps#Maps/Island_N",
        ],
    )
    if profile == "modded":
        if document.get("contentVersions", {}).get("SNS") != "2.3.9.0":
            raise ValueError("Current same-version SnS access evidence required")
        pocket_entry = next(
            row
            for row in document["entries"]
            if row["id"] == "detail.content.sns-pocket-dimension"
        )
        pocket = (root / pocket_entry["path"]).read_text("utf8")
        player_root = Path(source_root) / "data_sources"
        player_manifest, _ = player_information_evidence_files(player_root)
        skill_entry = next(
            row
            for row in player_manifest["entries"]
            if row["id"] == "combat.player.skill-experience"
        )
        skills = (player_root / skill_entry["path"]).read_text("utf8")
        spell = skills.split('Ability.Abilities.Add("spell_pocketdimension",', 1)[
            1
        ].split("Ability.Abilities.Add(", 1)[0]
        if (
            "MagicWarp EastScarp_PocketDimension 15 8" not in pocket
            or 'KnownCondition = text + " 9"' not in spell
        ):
            raise ValueError("Current native pocket-dimension spell entrance required")
        reviewed["EastScarp_PocketDimension"] = dict(
            entryStatus="known",
            entryText="使用巫术9级解锁的半位面法术进入。",
            entrySourceRefs=[
                "detail.content.sns-pocket-dimension#PocketDimension",
                "combat.player.skill-experience#SwordAndSorcerySMAPI.Framework.Abilities.Spells.RegisterSpells",
            ],
        )
        bindings = [
            row
            for row in maps["farmBindings"]
            if row["locationId"] == "Farm" and row["farmTypeId"] == "FrontierFarm"
        ]
        frontier = [
            row
            for row in maps["maps"]
            if row["profile"] == "modded"
            and row["locationId"] == "Farm"
            and row["when"].get("FarmType") == "FrontierFarm"
            and any(
                edge["destinationId"] == "Custom_FerngillRepublicFrontier"
                for edge in row["edges"]
            )
        ]
        if len(bindings) != 1 or not frontier:
            raise ValueError(
                "Current Frontier Farm map and native farm-type binding required"
            )
        reviewed["Custom_FerngillRepublicFrontier"] = dict(
            entryStatus="known",
            entryText="从边疆农场地图的通路进入这片扩展区域。",
            requirementsText="常规入口适用于边疆农场类型。",
            entrySourceRefs=[
                bindings[0]["source"],
                *["detail.content.map-connections#" + row["id"] for row in frontier],
            ],
        )
    names = {
        "Town": "鹈鹕镇",
        "Forest": "煤矿森林",
        "Mountain": "山区",
        "Beach": "海滩",
        "Backwoods": "农场北侧小径",
        "BusStop": "巴士站",
        "Railroad": "铁路",
        "Farm": "农场",
    }
    names.update(
        {
            identity: row["DisplayName"]
            for identity, row in locations.items()
            if isinstance(row.get("DisplayName"), str)
            and row["DisplayName"]
            and "[LocalizedText" not in row["DisplayName"]
            and "{{" not in row["DisplayName"]
            and not row["DisplayName"].startswith("(no translation:")
        }
    )
    names.update(site_names)
    result = {}
    for identity in site_names:
        rule = reviewed.get(identity)
        if identity in MINE_ACCESS:
            area, floor = MINE_ACCESS[identity]
            base = reviewed["StardewValley.Locations.MineShaft:getMineArea:" + area]
            rule = dict(
                base,
                entryText=base["entryText"] + "此钓点位于矿井第" + str(floor) + "层。",
            )
        if identity in FARM_IDS:
            result[identity] = dict(
                locationId=identity,
                coverage="known",
                routeText="在对应农场地图的水域钓鱼；农场地图由开局选择的农场类型决定。",
                requirementsText="",
                sourceRefs=["Data/Locations#" + identity],
            )
            continue
        if rule is not None and rule["entryStatus"] == "known":
            result[identity] = dict(
                locationId=identity,
                coverage="known",
                routeText=rule["entryText"],
                requirementsText=rule.get("requirementsText", ""),
                sourceRefs=list(rule["entrySourceRefs"]),
            )
            continue
        incoming = [
            row
            for row in maps["maps"]
            if row["profile"] == profile
            and row["locationId"] != identity
            and row["locationId"] in names
            and any(edge["destinationId"] == identity for edge in row["edges"])
        ]
        parent_ids = sorted(
            set(row["locationId"] for row in incoming),
            key=lambda value: (value not in site_names, value),
        )
        if parent_ids:
            # Distinct maps can share a translated display name (e.g. cabins).
            # Keep the evidence for every native map; display each label once.
            parent_labels = list(dict.fromkeys(names[parent] for parent in parent_ids))
            result[identity] = dict(
                locationId=identity,
                coverage="partial",
                routeText="、".join(parent_labels[:4])
                + (
                    "等" + str(len(parent_labels)) + "处"
                    if len(parent_labels) > 4
                    else ""
                )
                + "有通路连接此处。",
                requirementsText="具体剧情、封印或区域开放条件尚未完整收录。",
                sourceRefs=[
                    "detail.content.map-connections#" + row["id"] for row in incoming
                ],
            )
        else:
            transitions = [
                row
                for row in maps["events"]
                if profile == "modded" and row["locationId"] == identity
            ]
            if transitions:
                result[identity] = dict(
                    locationId=identity,
                    coverage="partial",
                    routeText="已收录"
                    + str(len(transitions))
                    + "段剧情中的地图切换入口。",
                    requirementsText="需触发对应剧情；尚未核实可自由探索的常规入口。",
                    sourceRefs=[row["source"] for row in transitions],
                )
            else:
                result[identity] = dict(
                    locationId=identity,
                    coverage="unknown",
                    routeText="",
                    requirementsText="前往方式与进入条件尚未收录。",
                    sourceRefs=[
                        asset_reference(
                            Path(source_root) / "data_sources/assets",
                            "Data/Locations",
                            content=profile == "modded",
                        )
                        + "#"
                        + identity,
                        "detail.content.map-connections#scope/"
                        + profile
                        + "/"
                        + identity,
                    ],
                )
    return result
