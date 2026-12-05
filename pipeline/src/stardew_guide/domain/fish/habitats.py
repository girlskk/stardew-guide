"""Capture facts from explicit current fish rules and definition variants.

Contract 1 uses stable method/weather IDs, HHMM intervals (including 2400–2600),
event IDs and source condition facts. Translated labels, evidence reads and
serialization belong to the habitat/site adapters. No player save is consulted.
"""

import re
from collections.abc import Mapping
from typing import Any, Literal, TypedDict

SEASONS = ("spring", "summer", "fall", "winter")
MOTIONS = frozenset(("mixed", "dart", "smooth", "sinker", "floater"))
MINE_RULE_KEYS = {
    "Mine20": "Mine20#special:158",
    "Mine60": "Mine60#special:161",
    "Mine100": "Mine100#special:162",
}


class PatchCondition(TypedDict):
    key: str
    value: str


class Capture(TypedDict):
    method: Literal["rod", "trap"]
    times: list[list[int]]
    weatherId: Literal["all", "rain", "dry", "unsupported"]
    eventIds: list[str]
    inherited: bool
    unsupportedPatchConditions: list[PatchCondition]
    ruleKey: str | None


class HabitatFacts(TypedDict):
    capture: Capture
    seasons: list[str]
    days: list[int]
    rawWeather: str


def catch_profile(definition: str | None, *, source_refs: list[str]) -> dict:
    """Project native Data/Fish characteristics, not an encounter's requirements.

    Lengths are the native definition's integer inch parameters. Actual rod
    catches additionally apply BobberBar's size calculation and rod rules.
    Trap definitions have different offsets and no fishing minigame attributes.
    """
    if not isinstance(source_refs, list) or any(
        not isinstance(ref, str) or not ref for ref in source_refs
    ):
        raise ValueError("Fish characteristics require explicit evidence references")
    if definition is None:
        return dict(
            methodId="unrecorded",
            difficulty=None,
            motionId=None,
            minLengthInches=None,
            maxLengthInches=None,
            sourceRefs=list(source_refs),
        )
    if not isinstance(definition, str) or not definition:
        raise ValueError("Current native fish definition required")
    fields = definition.split("/")
    trapped = len(fields) > 1 and fields[1] == "trap"
    try:
        low, high = (
            (int(fields[5]), int(fields[6]))
            if trapped
            else (int(fields[3]), int(fields[4]))
        )
        difficulty = None if trapped else int(fields[1])
        motion = None if trapped else fields[2].lower()
    except (ValueError, IndexError) as error:
        raise ValueError("Invalid native fish characteristics") from error
    if (
        low < 0
        or high < low
        or difficulty is not None
        and difficulty < 0
        or motion is not None
        and motion not in MOTIONS
    ):
        raise ValueError("Unsupported native fish characteristics")
    return dict(
        methodId="trap" if trapped else "rod",
        difficulty=difficulty,
        motionId=motion,
        minLengthInches=low,
        maxLengthInches=high,
        sourceRefs=list(source_refs),
    )


def _festivals(condition):
    matches = [
        re.fullmatch(
            r"\s*IS_PASSIVE_FESTIVAL_OPEN\s+(SquidFest|TroutDerby)\s*", part, re.I
        )
        for part in (condition or "").split(",")
    ]
    return {match[1].lower() for match in matches if match is not None}


def _seasons(rule, when):
    seasons = set(SEASONS)
    raw = rule.get("season")
    if raw is not None:
        seasons &= {SEASONS[raw] if isinstance(raw, int) else raw.lower()}
    for part in (rule.get("condition") or "").split(","):
        match = re.fullmatch(
            r"\s*(?:LOCATION_SEASON Here|SEASON)\s+(.+?)\s*", part, re.I
        )
        if match:
            seasons &= {value.lower() for value in match[1].split()}
    festivals = _festivals(rule.get("condition"))
    if "squidfest" in festivals:
        seasons &= {"winter"}
    if "troutderby" in festivals:
        seasons &= {"summer"}
    for key, value in when.items():
        if key.lower() == "season":
            seasons &= {part.strip().lower() for part in str(value).split(",")}
    return [season for season in SEASONS if season in seasons]


def _intersect(first, second):
    return [
        (max(start, other_start), min(end, other_end))
        for start, end in first
        for other_start, other_end in second
        if max(start, other_start) < min(end, other_end)
    ]


def _events(condition, *whens):
    values = re.findall(
        r"PLAYER_HAS_SEEN_EVENT Current ([^\s,]+)", condition or "", re.I
    )
    values.extend(
        str(value)
        for when in whens
        for key, value in when.items()
        if key.lower().replace(" ", "") == "hasseenevent"
    )
    return list(dict.fromkeys(values))


def _unsupported_patches(*whens):
    result = []
    for when in whens:
        for key, value in when.items():
            normalized = key.lower().replace(" ", "")
            if normalized not in (
                "hasseenevent",
                "season",
            ) and not normalized.startswith("hasmod"):
                item = {"key": key, "value": str(value)}
                if item not in result:
                    result.append(item)
    return result


def evaluate(
    rule: Mapping[str, Any],
    definition: str,
    *,
    when: Mapping[str, Any],
    definition_when: Mapping[str, Any],
    location_id: str,
    method: Literal["rod", "trap"],
    inherited: bool,
) -> HabitatFacts:
    """Normalize current raw facts; a rod identity is always producer supplied."""
    if not isinstance(rule, Mapping) or not isinstance(definition, str):
        raise ValueError("Capture requires an explicit rule and fish definition")
    if not isinstance(when, Mapping) or not isinstance(definition_when, Mapping):
        raise ValueError("Capture requires explicit patch condition mappings")
    if (
        not isinstance(location_id, str)
        or not location_id
        or method not in ("rod", "trap")
        or type(inherited) is not bool
    ):
        raise ValueError(
            "Capture requires current location, method and inherited facts"
        )
    rule_key = None if method == "trap" else rule["_rulekey"]
    if method == "rod" and (not isinstance(rule_key, str) or not rule_key.strip()):
        raise ValueError("Rod capture requires the current nonempty rule key")
    condition = rule.get("condition") or ""
    events = _events(condition, when, definition_when)
    patches = _unsupported_patches(when, definition_when)
    seasons = _seasons(rule, {**when, **definition_when})
    days = []
    times = []
    raw_weather = "both"
    weather_id = "all"
    if method == "rod" and location_id in MINE_RULE_KEYS:
        if rule_key != MINE_RULE_KEYS[location_id]:
            raise ValueError("Mine capture requires its explicit special rule identity")
        seasons = list(SEASONS)
        times = [(600, 2600)]
    elif method == "rod":
        fields = definition.split("/")
        ignore = rule.get("ignorefishdatarequirements", False) or rule.get(
            "requiremagicbait", False
        )
        raw_time = fields[5] if len(fields) > 5 and not ignore else "600 2600"
        numbers = list(map(int, raw_time.split()))
        times = list(zip(numbers[::2], numbers[1::2]))
        raw_weather = fields[7] if len(fields) > 7 and not ignore else "both"
        weather_id = {"both": "all", "rainy": "rain", "sunny": "dry"}.get(
            raw_weather, "unsupported"
        )
        festivals = _festivals(condition)
        days = (
            [12, 13]
            if "squidfest" in festivals
            else [20, 21]
            if "troutderby" in festivals
            else []
        )
        for part in condition.split(","):
            match = re.fullmatch(r"\s*TIME (\d+) (\d+)\s*", part, re.I)
            if match:
                times = _intersect(times, [(int(match[1]), int(match[2]) + 10)])
            match = re.fullmatch(r"\s*WEATHER Here (.+?)\s*", part, re.I)
            if match:
                token = match[1]
                values = token.split()
                raining = bool(values) and set(values) <= {"Rain", "Storm", "GreenRain"}
                raw_weather = "rainy" if raining else token
                weather_id = "rain" if raining else "unsupported"
        if location_id in ("Submarine", "BeachNightMarket"):
            seasons = [season for season in seasons if season == "winter"]
            days = sorted(set(days) & {15, 16, 17}) if days else [15, 16, 17]
        if location_id == "Submarine":
            times = _intersect(times, [(1700, 2600)])
    capture: Capture = dict(
        method=method,
        times=[list(span) for span in times],
        weatherId=weather_id,
        eventIds=events,
        inherited=inherited,
        unsupportedPatchConditions=patches,
        ruleKey=rule_key,
    )
    return dict(capture=capture, seasons=seasons, days=days, rawWeather=raw_weather)


def identity(location_id: str, facts: HabitatFacts, definition: str | None) -> tuple:
    """Merge seasonal variants by stable capture facts, never display labels."""
    capture = facts["capture"]
    return (
        location_id,
        capture["method"],
        tuple(tuple(span) for span in capture["times"]),
        capture["weatherId"],
        tuple(sorted(capture["eventIds"])),
        capture["inherited"],
        tuple(
            sorted(
                (item["key"], item["value"])
                for item in capture["unsupportedPatchConditions"]
            )
        ),
        capture["ruleKey"],
        definition,
        tuple(facts["days"]),
        facts["rawWeather"] if capture["weatherId"] == "unsupported" else None,
    )
