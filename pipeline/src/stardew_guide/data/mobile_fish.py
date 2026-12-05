"""将现役鱼类事实投影为独立手机图鉴合同。

此处只做数据适配。原生身份和结构化栖息地来自已有鱼类阶段，
价格由共用 Python 领域计算提供。输入不依赖已渲染文档、平台 API 或保存的用户选择。
"""

from __future__ import annotations

import shlex

from stardew_guide.domain.cooking.rules import evaluate_item
from stardew_guide.domain.fish.habitats import MINE_RULE_KEYS, catch_profile
from stardew_guide.domain.fish.prices import processing_prices

SPECIAL_REASON_ORDER = (
    "magic-bait",
    "event",
    "festival",
    "date",
    "position",
    "special-order",
    "other-condition",
    "unsupported",
)
QUALITIES = (0, 1, 2, 4)


def _minimum_fishing_level(habitat):
    rule, capture = habitat["rule"], habitat["capture"]
    if capture["method"] == "trap":
        return None
    if MINE_RULE_KEYS.get(habitat["locationId"]) == capture["ruleKey"]:
        # 原生 MineShaft.getFish 分支不使用 Data/Fish 的限制。
        return 0
    own_level = rule.get("minfishinglevel", 0)
    if type(own_level) is not int or own_level < 0:
        raise ValueError(
            "Mobile habitat minimum fishing level must be a nonnegative integer"
        )
    definition = habitat.get("definition")
    if not isinstance(definition, str) or not definition:
        raise ValueError("Mobile rod habitat requires its native fish definition")
    fields = definition.split("/")
    ignore = rule.get("ignorefishdatarequirements", False) or rule.get(
        "requiremagicbait", False
    )
    definition_level = int(fields[12]) if len(fields) > 12 and not ignore else 0
    if definition_level < 0:
        raise ValueError("Mobile native fish definition has an invalid minimum level")
    return max(own_level, definition_level)


def restoration(item_id, sources):
    """四档原生品质。有正负号的恢复值与不可食用状态分别表达。"""
    assets = sources["assets"]
    obj = assets["Data/Objects"][item_id]
    if type(obj["Edibility"]) is not int:
        raise ValueError("Mobile fish requires explicit native integer edibility")
    if obj["Edibility"] <= -300:
        return None
    variants = [
        evaluate_item(
            "(O)" + item_id,
            obj,
            quality,
            buff_definitions=assets["Data/Buffs"],
            extension=assets.get("spacechase0.SpaceCore/ObjectExtensionData", {}).get(
                item_id
            ),
        )
        for quality in QUALITIES
    ]
    result = {
        field: [variant[field] for variant in variants]
        for field in ("energy", "health")
    }
    if any(type(value) is not int for values in result.values() for value in values):
        raise ValueError("Mobile fish restoration must be fixed integer values")
    return result


def _position(value):
    if value is None:
        return None
    rectangle = {key: value[key] for key in ("x", "y", "width", "height")}
    if (
        any(type(number) is not int for number in rectangle.values())
        or rectangle["width"] <= 0
        or rectangle["height"] <= 0
    ):
        raise ValueError(
            "Mobile habitat position requires integer coordinates and positive dimensions"
        )
    return rectangle


def habitat_context(habitat):
    """适配原生适用条件，直接读取结构化来源。

    位置保留原生图块矩形，日期为游戏月内含端点的天数，condition 仅作为原生证据。
    被动节日 ID 保留原生拼写，夜市场景使用原生地点 ID。
    """
    rule, capture = habitat["rule"], habitat["capture"]
    condition = rule.get("condition")
    if condition is not None and not isinstance(condition, str):
        raise ValueError("Mobile habitat native condition must be text or null")
    rule_key = capture["ruleKey"]
    if capture["method"] == "rod" and (not isinstance(rule_key, str) or not rule_key):
        raise ValueError("Mobile rod habitat requires its native rule key")
    if capture["method"] == "trap" and rule_key is not None:
        raise ValueError("Mobile trap habitat must not invent a rod rule key")
    raw_days = habitat.get("days", [])
    if any(type(day) is not int or not 1 <= day <= 28 for day in raw_days):
        raise ValueError("Mobile habitat days must be integers from 1 to 28")
    days = sorted(set(raw_days))
    player = _position(rule.get("playerposition"))
    bobber = _position(rule.get("bobberposition"))
    reasons, festivals = set(), []
    if rule.get("requiremagicbait", False):
        reasons.add("magic-bait")
    if capture["eventIds"]:
        reasons.add("event")
    if habitat["locationId"] in ("Submarine", "BeachNightMarket"):
        reasons.add("festival")
    if days:
        reasons.add("date")
    if player is not None or bobber is not None:
        reasons.add("position")
    if (
        capture.get("unsupportedPatchConditions")
        or capture["weatherId"] == "unsupported"
    ):
        reasons.add("unsupported")
    for clause in (condition or "").split(","):
        tokens = shlex.split(clause.strip())
        if not tokens:
            continue
        name = tokens[0].upper()
        if name in ("LOCATION_SEASON", "SEASON", "TIME", "WEATHER"):
            continue
        if name == "IS_PASSIVE_FESTIVAL_OPEN" and len(tokens) == 2:
            reasons.add("festival")
            if tokens[1] not in festivals:
                festivals.append(tokens[1])
        elif name == "PLAYER_SPECIAL_ORDER_RULE_ACTIVE":
            reasons.add("special-order")
        elif name == "!PLAYER_SPECIAL_ORDER_RULE_ACTIVE" and tokens[1:] == [
            "Current",
            "LEGENDARY_FAMILY",
        ]:
            # 普通传说鱼与传说鱼家族任务变体分别处理。
            continue
        elif name.lstrip("!") == "PLAYER_HAS_SEEN_EVENT":
            reasons.add("event")
        else:
            reasons.add("other-condition")
    return dict(
        ruleKey=rule_key,
        minimumFishingLevel=_minimum_fishing_level(habitat),
        specialReasons=[reason for reason in SPECIAL_REASON_ORDER if reason in reasons],
        festivalIds=festivals,
        days=days,
        condition=condition,
        playerPosition=player,
        bobberPosition=bobber,
    )


def _catch_profile(row, native_habitats):
    details = row["catchProfile"]
    if details["methodId"] != "unrecorded":
        return details
    # 内容补丁可以在剧情事件后启用新的 Data/Fish 条目，运行时快照中可能没有该条目。
    # 栖息地采集已经保留相应证据。
    definitions = {
        entry.get("definition") for entry in native_habitats if entry.get("definition")
    }
    if len(definitions) != 1:
        return details
    (definition,) = definitions
    refs = list(
        dict.fromkeys(
            reference
            for entry in native_habitats
            if entry.get("definition") == definition
            for reference in entry.get("sources", ())
            if reference
        )
    )
    return catch_profile(definition, source_refs=refs) if refs else details


def project(
    *, profile, provenance, packs, fish, source_habitats, sources, sites, icons
):
    """返回 schema3 事实。售价以金币计，恢复量以每条食用的鱼计。

    栖息地时间保留原生 HHMM。仅在缺少对应采集资产时，icon 为 null。
    siteIds 为空表示该捕获规则没有对应的鱼竿钓点。
    其他列表为空表示没有已知的匹配值。
    """
    if profile not in ("vanilla", "modded"):
        raise ValueError("Unknown mobile profile")
    identifiers = [row["id"] for row in fish]
    if len(identifiers) != len(set(identifiers)):
        raise ValueError("Duplicate native fish identity")
    site_index = {
        (row["locationId"], row["locationAreaId"]): row["id"] for row in sites
    }
    if len(site_index) != len(sites):
        raise ValueError("Duplicate native fishing-site identity")
    projected = []
    for row in fish:
        native = source_habitats[row["id"]]
        source_by_id = {entry["habitatId"]: entry for entry in native}
        if len(source_by_id) != len(native):
            raise ValueError("Duplicate native habitat identity")
        habitats = []
        for habitat in row["habitats"]:
            capture = habitat["capture"]
            source = source_by_id[habitat["habitatId"]]
            if (
                source["locationId"] != habitat["locationId"]
                or source["locationAreaId"] != habitat["locationAreaId"]
                or source["capture"]["ruleKey"] != capture["ruleKey"]
            ):
                raise ValueError(
                    "Mobile habitat source identity does not match its projection"
                )
            habitats.append(
                {
                    "id": habitat["habitatId"],
                    "locationId": habitat["locationId"],
                    "locationAreaId": habitat["locationAreaId"],
                    "siteIds": [
                        site["id"]
                        for site in sites
                        if capture["method"] == "rod"
                        and site["locationId"] == habitat["locationId"]
                        and any(
                            entry["fish"] == row["id"]
                            and entry["ruleKey"] == capture["ruleKey"]
                            for entry in site["entries"]
                        )
                    ],
                    "contentPack": habitat["contentPack"],
                    **{
                        key: habitat[key]
                        for key in (
                            "location",
                            "seasons",
                            "season",
                            "time",
                            "weather",
                            "method",
                            "notes",
                            "magic",
                        )
                    },
                    "capture": {
                        key: capture[key]
                        for key in ("method", "times", "weatherId", "eventIds")
                    },
                    "context": habitat_context(source),
                }
            )
        projected.append(
            {
                **{
                    key: row[key]
                    for key in (
                        "id",
                        "name",
                        "en",
                        "contentPack",
                        "base",
                        "legendary",
                        "prices",
                        "habitatSeasons",
                        "habitatSeasonText",
                        "habitatTimeText",
                        "habitatLocationText",
                    )
                },
                "catchProfile": _catch_profile(row, native),
                "riveraPrices": processing_prices(
                    row["base"], rivera=row["contentPack"] == "RSV"
                )["riveraPrices"],
                "restoration": restoration(row["id"], sources),
                "icon": icons.get(row["id"]),
                "habitats": habitats,
            }
        )
    projected_sites = []
    for site in sites:
        fish_ids = list(dict.fromkeys(entry["fish"] for entry in site["entries"]))
        if any(identifier not in identifiers for identifier in fish_ids):
            raise ValueError("Fishing site references an absent fish")
        projected_sites.append(
            {
                **{
                    key: site[key]
                    for key in (
                        "id",
                        "name",
                        "locationId",
                        "locationAreaId",
                        "contentPack",
                        "access",
                    )
                },
                "fishIds": fish_ids,
            }
        )
    return {
        "profile": profile,
        "provenance": {
            key: provenance[key]
            for key in (
                "sourceId",
                "gameVersion",
                "capturedAt",
                "environmentLabel",
                "limitations",
            )
        },
        "contentPacks": [{"id": "V", "label": "原版"}, *packs],
        "fish": projected,
        "sites": projected_sites,
    }
