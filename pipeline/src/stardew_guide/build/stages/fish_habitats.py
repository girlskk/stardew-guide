"""Build fishing guide from the installed, included content packs and game assets.
Do not use Data/Fish's legacy season column: GameLocation does not check it.
"""

import collections
import json
import re
import sys
from pathlib import Path

from stardew_guide.data.fish_animal_content import location_pack
from stardew_guide.data.fishing_sites import event_description, legendary_order_name
from stardew_guide.data.guide_context import IS_VANILLA, asset, vanilla_asset
from stardew_guide.data.habitat_extract import ROOT, W, manifests, patches, read
from stardew_guide.domain.fish import habitats as habitat_rules

sys.stdout.reconfigure(encoding="utf-8")
ALL = ["spring", "summer", "fall", "winter"]
SZ = dict(zip(ALL, ["春", "夏", "秋", "冬"]))
fish = {r["id"]: r for r in read(W / "fish-prices.json")}


def norm(x):
    if isinstance(x, dict):
        return {k.lower(): norm(v) for k, v in x.items()}
    if isinstance(x, list):
        return [norm(v) for v in x]
    return x


def fid(s):
    return str(s).removeprefix("(O)")


translations = {}
for root in manifests:
    for lang in ["default", "zh"]:
        d = root / f"i18n/{lang}"
        p = root / f"i18n/{lang}.json"
        for p in ([p] if p.exists() else []) + (
            sorted(d.rglob("*.json")) if d.exists() else []
        ):
            try:
                translations.update(read(p))
            except ValueError:
                pass


def tr(s):
    if not s:
        return ""
    return re.sub(
        r"\{\{i18n:([^}]+)\}\}", lambda m: str(translations.get(m[1], m[1])), s
    )


LOC = {
    "Town": "鹈鹕镇",
    "Forest": "煤矿森林",
    "Mountain": "山区湖泊",
    "Beach": "海滩",
    "BeachNightMarket": "海滩（夜市期间）",
    "Woods": "秘密森林",
    "Sewer": "下水道",
    "BugLand": "突变虫穴",
    "WitchSwamp": "女巫沼泽",
    "Desert": "沙漠",
    "Backwoods": "农场北侧小径",
    "Submarine": "夜市潜水艇",
    "BoatTunnel": "威利鱼店后方码头",
    "IslandNorth": "姜岛北部",
    "IslandSouth": "姜岛南部海滩",
    "IslandSouthEast": "姜岛东南海湾",
    "IslandSouthEastCave": "姜岛海盗湾",
    "IslandWest": "姜岛西部",
    "IslandFarmCave": "姜岛青蛙洞穴",
    "Caldera": "火山顶层熔岩池",
    "UndergroundMine": "矿井20／60层",
    "Railroad": "铁路",
    "Farm_Beach": "海滩农场",
    "Farm_Forest": "森林农场",
    "Farm_FourCorners": "四角农场",
    "Farm_Hilltop": "山顶农场",
    "Farm_Riverland": "河边农场",
    "Farm_Wilderness": "荒野农场",
    "Farm_Standard": "标准农场",
    "Farm_MeadowlandsFarm": "草原农场",
    "Farm": "当前农场",
    "DesertFestival": "沙漠（沙漠节期间）",
}
AREA = {
    "River": "河流",
    "Lake": "湖泊",
    "Pond": "池塘",
    "Ocean": "海水区",
    "Freshwater": "淡水区",
    "Fountain": "喷泉",
    "Marsh": "沼泽",
    "DeepLake": "深湖",
    "ESFreshwater": "北部淡水区",
    "ESBay": "海湾",
    "ESTidepools": "潮汐池",
    "OrchardFresh": "淡水区",
    "OrchardOcean": "海水区",
    "LCFreshwater": "淡水区",
    "LCOcean": "海水区",
    "CornerPond": "角落池塘",
    "MiddlePond": "中央池塘",
    "Default": "",
}
meta = {location_code: norm(v) for location_code, v in asset("Data/Locations").items()}
spawns = collections.defaultdict(list)
variants = collections.defaultdict(list)
skipped = []
profile_source = (
    "原版 Data/Locations" if IS_VANILLA else "当前模组 Data/Locations（运行导出）"
)
for location_code, v in meta.items():
    for index, x in enumerate(v.get("fish", []) or []):
        # Id is not unique in the game data (e.g. the three Beach squid rules).
        x["_rulekey"] = location_code + "#" + str(index)
        spawns[location_code].append((x, {}, profile_source))
for iid, v in vanilla_asset("Data/Fish").items():
    variants[iid].append((v, {}, "原版 Data/Fish"))
for c in patches:
    target = c["Target"].lower()
    when = c.get("When", {})
    src = str(Path(c["source"]).relative_to(ROOT))
    if target == "data/fish":
        for iid, v in c.get("Entries", {}).items():
            if iid in fish and v:
                # Rivera changes fish size only, not habitat; avoid duplicate scenario rows.
                if "Rafseazz.RSVCP_" in iid and any(
                    v.split("/")[5:8] == a.split("/")[5:8] for a, _, _ in variants[iid]
                ):
                    continue
                if when:
                    variants[iid].append((v, when, src))
                else:
                    variants[iid] = [(v, {}, src)]
current_definitions = asset("Data/Fish")
for iid, v in current_definitions.items():
    if not variants.get(iid):
        variants[iid].append((v, {}, "当前环境 Data/Fish"))
for location_code, v in meta.items():
    if (
        v.get("displayname")
        and not v["displayname"].startswith("[LocalizedText")
        and location_code not in LOC
    ):
        LOC[location_code] = tr(v["displayname"])
# Retain Chinese names for vanilla locations even if a mod changes their metadata.
LOC.update(
    {
        "EastScarp_PirateShip": "海洋深处·海盗船",
        "EastScarp_PirateShipReef": "海洋深处·海盗船礁石",
        "EastScarp_UnderwaterLexi": "海洋深处·莱克茜区域",
        "Custom_HenchmanBackyard": "哥布林后院",
        "EastScarp_LoresCove": "传说湾",
    }
)
LOC.update(
    {
        "Custom_Ridgeside_RidgesideVillage": "山脊村",
        "Custom_Ridgeside_SummitFarm": "山脊村·山顶农场",
    }
)
LOC.update(
    {
        "EastScarp_HectorForest": "赫克托森林",
        "EastScarp_DeepMountainCrossroads": "深山十字路口",
    }
)
AREA["RiverAndLargePond"] = "河流和大池塘"
AREA["TopPond"] = "北部池塘"


def season_text(s):
    return "四季" if s == ALL else "／".join(SZ[a] for a in s)


def clock(n):
    n = int(n)
    return ("次日" if n >= 2400 else "") + f"{(n // 100) % 24:02}:{n % 100:02}"


def times_text(spans):
    return (
        "全天（06:00—次日02:00）"
        if spans == [(600, 2600)]
        else "、".join(clock(a) + "—" + clock(b) for a, b in spans)
    )


def event_note(e):
    return event_description(e)[0]


def condition_notes(cond):
    result = []
    for p in (cond or "").split(","):
        p = p.strip()
        u = p.upper()
        if not p or re.match(
            r"^(LOCATION_SEASON HERE |SEASON |TIME |WEATHER HERE )", u
        ):
            continue
        if u.startswith("!PLAYER_SPECIAL_ORDER_RULE_ACTIVE"):
            continue
        if u == "PLAYER_SPECIAL_ORDER_RULE_ACTIVE CURRENT LEGENDARY_FAMILY":
            result.append("仅齐先生“" + legendary_order_name() + "”任务进行中")
        elif u == "LOCATION_SEASON HERE":
            result.append("该地点的捕获规则缺少季节参数，无法据此确认可钓季节")
        elif u.startswith("PLAYER_HAS_SEEN_EVENT CURRENT "):
            result.append(event_note(p.split()[-1]))
        elif u == "IS_ISLAND_NORTH_BRIDGE_FIXED":
            result.append("姜岛北部桥梁已修复")
        elif u == "PLAYER_HAS_MAIL CURRENT ISLANDNORTHCAVEOPENED":
            result.append("姜岛蘑菇洞穴已打开")
        elif re.fullmatch(r"IS_PASSIVE_FESTIVAL_OPEN\s+SQUIDFEST", u):
            result.append("仅冬12—13日鱿鱼节活动期间")
        elif re.fullmatch(r"IS_PASSIVE_FESTIVAL_OPEN\s+TROUTDERBY", u):
            result.append("仅夏20—21日鳟鱼大赛活动期间")
        elif u.startswith("DAY_OF_MONTH"):
            result.append("日期：每月" + "／".join(p.split()[1:]) + "日")
        else:
            result.append("额外规则：" + p)
    return result


def when_notes(when):
    out = []
    for k, v in when.items():
        key = k.lower().replace(" ", "")
        if key == "hasseenevent":
            out.append(event_note(str(v)))
        elif key != "season" and not key.startswith("hasmod"):
            out.append("待确认补丁条件：" + k + "=" + str(v))
    return out


def place(location_code, x):
    name = LOC.get(location_code, location_code)
    area = x.get("fishareaid")
    if area:
        av = meta.get(location_code, {}).get("fishareas", {}).get(area.lower(), {})
        areaName = tr(av.get("displayname")) or AREA.get(area, area)
        if areaName and areaName != name:
            name += " · " + areaName
    return name


out = {iid: [] for iid in fish}


def add(iid, location_code, x, when, src, inherited):
    if iid not in fish:
        return
    area = x.get("fishareaid")
    if area and area.lower() not in meta.get(location_code, {}).get("fishareas", {}):
        skipped.append(
            dict(
                id=iid,
                location=location_code,
                reason="指定鱼区不在该地点 FishAreas 中",
                area=area,
            )
        )
        return
    defs = variants.get(iid) or [("", {}, "")]
    for data, dwhen, dsrc in defs:
        f = data.split("/")
        trap = len(f) > 1 and f[1] == "trap"
        if trap:
            continue
        facts = habitat_rules.evaluate(
            x,
            data,
            when=when,
            definition_when=dwhen,
            location_id=location_code,
            method="rod",
            inherited=inherited,
        )
        capture = facts["capture"]
        s = facts["seasons"]
        if not s:
            continue
        ignore = x.get("ignorefishdatarequirements", False) or x.get(
            "requiremagicbait", False
        )
        spans = [tuple(span) for span in capture["times"]]
        weather = facts["rawWeather"]
        notes = (
            condition_notes(x.get("condition")) + when_notes(when) + when_notes(dwhen)
        )
        events = capture["eventIds"]
        event_sources = [
            reference for event in events for reference in event_description(event)[1]
        ]
        days = facts["days"]
        if location_code in ["Submarine", "BeachNightMarket"]:
            notes += ["夜市：冬15—17日"]
            if not days:
                continue
        if location_code == "Submarine":
            notes += ["17:00—23:00可付费下潜；下潜后才能钓鱼"]
        if not s or not spans:
            continue
        minlevel = max(
            int(x.get("minfishinglevel", 0)),
            int(f[12]) if len(f) > 12 and not ignore else 0,
        )
        if minlevel:
            notes.append("钓鱼等级≥" + str(minlevel))
        if x.get("catchlimit", -1) > 0:
            notes.append("该规则限钓" + str(x["catchlimit"]) + "条")
        if x.get("mindistancefromshore", 0) > 0:
            notes.append("水深≥" + str(x["mindistancefromshore"]) + "格")
        if x.get("maxdistancefromshore", -1) >= 0:
            notes.append("水深≤" + str(x["maxdistancefromshore"]) + "格")
        if x.get("requiremagicbait"):
            notes.append("仅魔法鱼饵")
        if weather == "rainy" and "winter" in s:
            notes.append("冬季雨天需雨水图腾或可下雨的特殊地点")
        # Exact rectangles remain visible for obscure legendary fish spots.
        for key, label in [("playerposition", "站位"), ("bobberposition", "落钩范围")]:
            if x.get(key):
                r = x[key]
                notes.append(
                    f"{label}：X={r['x']}—{r['x'] + r['width'] - 1}，Y={r['y']}—{r['y'] + r['height'] - 1}"
                )
        if location_code.startswith("Farm_"):
            notes.append("仅对应农场布局")
        out[iid].append(
            (
                dict(
                    location=place(location_code, x),
                    locationId=location_code,
                    locationAreaId=area,
                    seasons=s,
                    season=season_text(s),
                    time=times_text(spans),
                    weather={"both": "不限", "rainy": "雨天", "sunny": "非雨天"}.get(
                        weather, weather
                    ),
                    method="鱼竿",
                    notes="；".join(dict.fromkeys(notes)) or "无额外捕获条件",
                    sources=list(dict.fromkeys([src, dsrc] + event_sources)),
                    rule=x,
                    definition=data,
                    definitionWhen=dwhen,
                    days=days,
                    eventIds=events,
                ),
                facts,
            )
        )


excluded = {
    "Default",
    "Temp",
    "fishingGame",
    "EastScarp_PirateShip_SeaDate",
    "DesertFestival",
}
if not IS_VANILLA:
    excluded.add("Backwoods")
# Backwoods retains a vanilla fish table, but the installed SVE Backwoods.tbin
# has no Water tiles. It must not be advertised as an accessible fishing spot.
for location_code, ss in spawns.items():
    if location_code in excluded:
        continue
    for x, when, src in ss:
        for iid in (
            [x.get("itemid")] if x.get("itemid") else x.get("randomitemid", [])
        ) or []:
            if str(iid).startswith("LOCATION_FISH "):
                continue
            add(fid(iid), location_code, x, when, src, False)
# Crab pots: Data/Fish trap habitat types determine water type, not its season field.
for iid, defs in variants.items():
    if iid not in fish:
        continue
    for data, when, src in defs:
        f = data.split("/")
        if len(f) < 5 or f[1] != "trap":
            continue
        kind = f[4]
        if kind == "estidepools":
            locations = [("EastScarp_Village", "东斯卡普 · 潮汐池")]
        elif kind == "ocean":
            locations = [
                (
                    "ocean",
                    "海水蟹笼（海滩、姜岛海岸"
                    + ("" if IS_VANILLA else "及模组海水钓区")
                    + "）",
                )
            ]
        else:
            locations = [
                (
                    "freshwater",
                    "淡水蟹笼（河流、湖泊"
                    + ("" if IS_VANILLA else "及模组淡水钓区")
                    + "）",
                )
            ]
        for location_code, name in locations:
            facts = habitat_rules.evaluate(
                {"trapType": kind},
                data,
                when=when,
                definition_when={},
                location_id=location_code,
                method="trap",
                inherited=False,
            )
            s = facts["seasons"]
            area = "ESTidepools" if kind == "estidepools" else None
            out[iid].append(
                (
                    dict(
                        location=name,
                        locationId=location_code,
                        locationAreaId=area,
                        seasons=s,
                        season=season_text(s),
                        time="蟹笼隔夜收取",
                        weather="不限",
                        method="蟹笼",
                        notes="放入鱼饵后次日检查；无需在某个钟点投放",
                        sources=[src],
                        rule={"trapType": kind},
                    ),
                    facts,
                )
            )
# MineShaft.getFish uses explicit special fish, bypassing the generic spawn list.
for iid, floor in [("158", 20), ("161", 60), ("162", 100)]:
    location_code = f"Mine{floor}"
    rule = {"_rulekey": location_code + "#special:" + iid}
    facts = habitat_rules.evaluate(
        rule,
        current_definitions[iid],
        when={},
        definition_when={},
        location_id=location_code,
        method="rod",
        inherited=False,
    )
    out[iid].append(
        (
            dict(
                location=f"矿井{floor}层",
                locationId=location_code,
                locationAreaId=None,
                seasons=ALL,
                season="四季",
                time=times_text([(600, 2600)]),
                weather="不限",
                method="鱼竿",
                notes="无法用训练用鱼竿钓取；需抵达对应矿层",
                sources=["本机 MineShaft.getFish"],
                rule=rule,
            ),
            facts,
        )
    )
# LOCATION_FISH inheritance is listed with the original area's constraints.
for location_code, ss in spawns.items():
    if location_code in excluded:
        continue
    for x, when, src in ss:
        query = x.get("itemid") or ""
        if not query.startswith("LOCATION_FISH "):
            continue
        parent = query.split()[1]
        for y, ywhen, ysrc in spawns.get(parent, []):
            if y.get("canbeinherited", True) is False:
                continue
            iid = fid(y.get("itemid"))
            if iid not in fish:
                continue
            # LOCATION_FISH uses the parent location at the same coordinates. Keep the
            # source-area restriction as a note instead of pretending it is a child area.
            z = dict(y)
            z["condition"] = ", ".join(
                filter(None, [y.get("condition"), x.get("condition")])
            )
            z["_rulekey"] = x["_rulekey"] + ">" + y["_rulekey"]
            z.pop("fishareaid", None)
            if x.get("fishareaid"):
                z["fishareaid"] = x["fishareaid"]
            # Spatially restricted inherited records need map geometry to validate;
            # retain direct locations and avoid claiming an unverified farm fishing spot.
            if (
                y.get("fishareaid")
                or y.get("playerposition")
                or y.get("bobberposition")
            ):
                continue
            start = len(out[iid])
            add(iid, location_code, z, {**ywhen, **when}, src + " → " + ysrc, True)
            for h, _ in out[iid][start:]:
                h["notes"] += "；继承" + LOC.get(parent, parent) + "鱼表"
# Vanilla localized place fallback; don't leak localization tokens into the report.
fallback = {
    "Mountain": "山区湖泊",
    "Beach": "海滩",
    "Town": "鹈鹕镇",
    "Forest": "煤矿森林",
}
for iid, hs in out.items():
    unique = {}
    for h, facts in hs:
        # Preserve model identities even when multiple independent rules look alike.
        definition = (
            h["definition"]
            if facts["capture"]["method"] == "rod"
            and h["locationId"] not in habitat_rules.MINE_RULE_KEYS
            else None
        )
        key = habitat_rules.identity(h["locationId"], facts, definition)
        if key in unique:
            old = unique[key][0]
            old["sources"] = list(dict.fromkeys(old["sources"] + h["sources"]))
            old["seasons"] = [s for s in ALL if s in set(old["seasons"] + h["seasons"])]
            old["season"] = season_text(old["seasons"])
        else:
            unique[key] = (h, facts["capture"])
    out[iid] = [h for h, _ in unique.values()]
    for facts, (habitat, capture) in unique.items():
        habitat["contentPack"] = location_pack(habitat["locationId"])
        habitat["capture"] = capture
        # Current source facts, not translated location/time prose, identify a row.
        habitat["habitatId"] = json.dumps(
            ["fish-habitat", iid, habitat["locationAreaId"], facts],
            ensure_ascii=False,
            separators=(",", ":"),
        )
missing = [(fish[i]["name"], i) for i, v in out.items() if not v]
(W / "fish-habitats.json").write_text(
    json.dumps(out, ensure_ascii=False, indent=2), "utf8"
)
(W / "fish-habitat-audit.json").write_text(
    json.dumps(
        dict(
            missing=missing,
            skipped=skipped,
            fish=len(out),
            rules=sum(map(len, out.values())),
        ),
        ensure_ascii=False,
        indent=2,
    ),
    "utf8",
)
print(
    "Fish",
    len(out),
    "rules",
    sum(map(len, out.values())),
    "MISSING",
    missing,
    "skipped",
    len(skipped),
)
for iid in fish:
    if fish[iid]["contentPack"] != "V":
        print(
            fish[iid]["name"],
            [(h["location"], h["season"], h["time"], h["weather"]) for h in out[iid]],
        )
