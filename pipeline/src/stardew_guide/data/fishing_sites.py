"""Probability inputs for the handbook's explicitly bounded regular-fish model."""

import json
import re
from functools import lru_cache
from pathlib import Path

from stardew_guide.data.device_acquisition import _mod_source, _supplement
from stardew_guide.data.fish_animal_content import location_pack
from stardew_guide.data.guide_context import (
    PROFILE,
    SOURCE_W,
    asset,
    provenance,
)

W = Path.cwd()


def capture_facts(habitat):
    capture = habitat["capture"]
    if set(capture) != set(
        (
            "method",
            "times",
            "weatherId",
            "eventIds",
            "inherited",
            "unsupportedPatchConditions",
            "ruleKey",
        )
    ):
        raise ValueError("Capture requires exactly the current fields")
    if (
        capture["method"] not in ("rod", "trap")
        or type(capture["inherited"]) is not bool
    ):
        raise ValueError("Invalid current capture identity")
    if capture["weatherId"] not in ("all", "rain", "dry", "unsupported"):
        raise ValueError("Invalid current capture weather")
    if not isinstance(capture["times"], list) or any(
        not isinstance(span, list)
        or len(span) != 2
        or any(
            type(t) is not int or not 600 <= t <= 2600 or t % 100 >= 60 for t in span
        )
        or span[0] >= span[1]
        for span in capture["times"]
    ):
        raise ValueError("Invalid current capture times")
    if (
        not isinstance(capture["eventIds"], list)
        or any(
            not isinstance(event, str) or not event.strip()
            for event in capture["eventIds"]
        )
        or len(set(capture["eventIds"])) != len(capture["eventIds"])
    ):
        raise ValueError("Invalid current capture events")
    if not isinstance(capture["unsupportedPatchConditions"], list) or any(
        not isinstance(item, dict)
        or set(item) != {"key", "value"}
        or any(not isinstance(item[key], str) for key in ("key", "value"))
        for item in capture["unsupportedPatchConditions"]
    ):
        raise ValueError("Invalid current capture patch conditions")
    key = capture["ruleKey"]
    if (capture["method"] == "trap" and (key is not None or capture["times"])) or (
        capture["method"] == "rod"
        and (
            not isinstance(key, str)
            or not key.strip()
            or key != habitat["rule"]["_rulekey"]
        )
    ):
        raise ValueError("Invalid current capture rule key")
    return capture


@lru_cache(None)
def legendary_order_name():
    orders, _ = _supplement("Data_SpecialOrders.json")
    labels, _ = _supplement("Strings_SpecialOrderStrings.zh-CN.json")
    order = orders["QiChallenge8"]
    if (
        order["SpecialRule"] != "LEGENDARY_FAMILY"
        or order["Name"] != "[QiChallenge8_Name]"
    ):
        raise ValueError("Legendary family order identity needs revalidation")
    title = labels["QiChallenge8_Name"]
    if not isinstance(title, str) or not title.strip():
        raise ValueError("Legendary family order requires its localized title")
    return title


@lru_cache(None)
def event_description(e):
    root = "Stardew Valley Expanded/[CP] Stardew Valley Expanded/"
    labels, label_source = _mod_source(root + "i18n/zh.json")
    paths = {"1056732": "Willy", "5553210": "Morris", "69069247": "Camilla"}
    if e not in paths:
        raise ValueError("Fishing event needs a verified player description: " + e)
    content, source = _mod_source(root + "code/NPCs/" + paths[e] + ".json")
    entries = [
        (patch, key, value)
        for patch in content["Changes"]
        for key, value in patch.get("Entries", {}).items()
        if key.startswith(e + "/")
    ]
    if len(entries) != 1:
        raise ValueError("Fishing event definition changed: " + e)
    patch, key, value = entries[0]

    def localized_token(script, token):
        assert "{{i18n:" + token + "}}" in script, (
            "Missing event localization token",
            e,
            token,
        )
        assert isinstance(labels[token], str) and labels[token].strip(), (
            "Missing event display text",
            e,
            token,
        )

    if e == "1056732":
        assert key == "1056732/t 900 1400/w sunny" and patch["When"] == {
            "HasSeenEvent": "5553214"
        }
        localized_token(value, "Willy.Event2.01")
        morris, morris_source = _mod_source(root + "code/NPCs/Morris.json")
        assert any(
            p.get("Target", "").lower() == "data/events/custom_jojaemporium"
            and "5553214" in p.get("Entries", {})
            for p in morris["Changes"]
        )
        return (
            "进入Joja商场后，晴天09:00—14:00到鹈鹕镇观看威利讲述河中怪鱼的剧情",
            [
                source + "#" + e,
                morris_source + "#5553214",
                label_source + "#Willy.Event2.01",
            ],
        )
    if e == "5553210":
        assert key == "5553210/H" and patch["When"] == {"HasSeenEvent": "6665297"}
        chain = [
            ("6665297/H", "6665296"),
            ("6665296/H", "6665295"),
            ("6665295/H", "6665294"),
            ("6665294/w sunny/t 1100 1600/H", "6665293"),
        ]
        assert all(
            any(
                k in p.get("Entries", {})
                and p.get("When") == {"HasSeenEvent": previous}
                for p in content["Changes"]
            )
            for k, previous in chain
        )
        election = [
            script
            for p in content["Changes"]
            for identity, script in p.get("Entries", {}).items()
            if identity.startswith("6665293/")
        ]
        assert len(election) == 1
        for token in ("Morris.10Hearts3.01", "Morris.10Hearts3.11"):
            localized_token(election[0], token)
        return (
            "需推进莫里斯10心镇长选举之后的镇区改造进度",
            [source + "#" + e, label_source + "#Morris.10Hearts3.01"],
        )
    assert (
        key == "69069247/z spring/z summer/z winter"
        and "changeLocation Custom_ShearwaterBridge" in value
    )
    localized_token(value, "Camilla.Kittyfish.06")
    return (
        "需看过卡米拉在海鸥桥施法、让小猫鱼出现的剧情",
        [source + "#" + e, label_source + "#Camilla.Kittyfish.06"],
    )


def build():
    habitats = json.loads((W / "fish-habitats.json").read_text("utf8"))
    definitions = asset("Data/Fish")
    snapshot = {"public": True, "season": "all", "day": 1, "level": 10, "events": []}
    maps = {}
    for iid, hs in habitats.items():
        for h in hs:
            capture = capture_facts(h)
            if capture["method"] != "rod" or h["rule"].get("requiremagicbait"):
                continue
            loc = maps.setdefault(h["locationId"], {"general": [], "areas": {}})
            area = h["rule"].get("fishareaid")
            if area:
                loc["areas"].setdefault(area, {"name": h["location"], "rows": []})[
                    "rows"
                ].append((iid, h))
            else:
                loc["general"].append((iid, h))
    sites = []
    for lid, loc in maps.items():
        areas = loc["areas"] or {
            "": {"name": loc["general"][0][1]["location"], "rows": []}
        }
        for aid, area in areas.items():
            entries = []
            for iid, h in loc["general"] + area["rows"]:
                # The habitat carries its compatible seasonal/progression definition.
                # A winter rod definition must not be overwritten by a fall crab-pot one.
                capture = capture_facts(h)
                r = h["rule"]
                f = (
                    definitions[iid]
                    if lid in ("Mine20", "Mine60", "Mine100")
                    else h["definition"]
                ).split("/")
                issues = []
                issue_codes = []

                def issue(code, text):
                    if code not in issue_codes:
                        issue_codes.append(code)
                        issues.append(text)

                if len(f) < 13 and not r.get("ignorefishdatarequirements"):
                    issue("missing-fish-data", "缺少鱼类概率数据")
                if r.get("catchlimit", -1) > 0:
                    issue("catch-limit", "限钓鱼，不计持续收益")
                if r.get("playerposition") or r.get("bobberposition"):
                    issue("position-required", "需要指定站位或落钩坐标")
                if r.get("chancemodifiers") or r.get("usefishcaughtseededrandom"):
                    issue("probability-modifier", "特殊概率修正")
                if capture["inherited"]:
                    issue("inherited-location", "地图继承概率未完整建模")
                if capture["unsupportedPatchConditions"]:
                    issue("unsupported-patch", "补丁条件尚未支持：" + h["notes"])
                if lid.startswith(("Mine", "Farm")) or lid in [
                    "Caldera",
                    "Submarine",
                    "UndergroundMine",
                ]:
                    issue("special-location", "特殊地点钓鱼逻辑未完整建模")
                condition = r.get("condition") or ""
                for term in condition.split(","):
                    term = term.strip()
                    if term and not re.match(
                        r"^(LOCATION_SEASON Here\s+\w|SEASON\s+\w|TIME |WEATHER Here |"
                        r"PLAYER_HAS_SEEN_EVENT Current |"
                        r"IS_PASSIVE_FESTIVAL_OPEN (SquidFest|TroutDerby)$|"
                        r"!PLAYER_SPECIAL_ORDER_RULE_ACTIVE Current LEGENDARY_FAMILY$)",
                        term,
                        re.I,
                    ):
                        if (
                            term.upper()
                            == "PLAYER_SPECIAL_ORDER_RULE_ACTIVE CURRENT LEGENDARY_FAMILY"
                        ):
                            issue(
                                "legendary-family-order",
                                "仅齐先生“"
                                + legendary_order_name()
                                + "”任务进行中可钓；限时任务不计入常规持续收益",
                            )
                        elif term.upper() == "LOCATION_SEASON HERE":
                            issue(
                                "missing-season",
                                "该地点的捕获规则缺少季节参数，未计入持续收益",
                            )
                        else:
                            issue(
                                "unsupported-condition", "特殊捕获条件尚未纳入收益模型"
                            )
                times = capture["times"]
                if not times:
                    issue("missing-time", "时间规则无法解析")
                if capture["weatherId"] == "unsupported":
                    issue("weather-unmodeled", "特殊天气规则")
                events = capture["eventIds"]
                try:
                    base, depth_mult, max_depth, min_level = (
                        float(f[10]),
                        float(f[11]),
                        int(f[9]),
                        int(f[12]),
                    )
                except (ValueError, IndexError):
                    base, depth_mult, max_depth, min_level = 0, 0, 0, 0
                entries.append(
                    {
                        "fish": iid,
                        "seasons": h["seasons"],
                        "days": h.get("days", []),
                        "time": h["time"],
                        "times": times,
                        "weather": h["weather"],
                        "notes": h["notes"],
                        "events": sorted(events),
                        "ruleKey": capture["ruleKey"],
                        "ruleId": r.get("id", iid),
                        "random": r.get("randomitemid"),
                        "chance": r.get("chance", 1),
                        "applyDailyLuck": r.get("applydailyluck", False),
                        "precedence": r.get("precedence", 0),
                        "ignore": r.get("ignorefishdatarequirements", False),
                        "base": base,
                        "depthMultiplier": depth_mult,
                        "maxDepth": max_depth,
                        "minLevel": max(
                            r.get("minfishinglevel", 0),
                            0 if r.get("ignorefishdatarequirements") else min_level,
                        ),
                        "minDepth": r.get("mindistancefromshore", 0),
                        "limitDepth": r.get("maxdistancefromshore", -1),
                        "issues": issues,
                        "weatherId": capture["weatherId"],
                        "issueCodes": issue_codes,
                    }
                )
            sites.append(
                {
                    "id": lid + "|" + aid,
                    "locationId": lid,
                    "locationAreaId": aid or None,
                    "contentPack": location_pack(lid),
                    "name": area["name"],
                    "entries": entries,
                }
            )
    # Crab pots are already documented in the fish catalogue, not mixed into rod EV.
    from stardew_guide.data.fishing_access import build as fishing_access

    access = fishing_access(
        SOURCE_W,
        PROFILE,
        locations=asset("Data/Locations"),
        site_names={row["locationId"]: row["name"] for row in sites},
    )
    for row in sites:
        row["access"] = access[row["locationId"]]
    data = {
        "sites": sites,
        "snapshot": snapshot,
        "profile": PROFILE,
        "provenance": provenance(),
    }
    (W / "fishing-sites-data.json").write_text(
        json.dumps(data, ensure_ascii=False), "utf8"
    )
    return data
