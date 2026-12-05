"""Read the declared native pig-planning evidence and adapt current facts.

No installed-game or save access during a normal build. Native method IDs and
weather-entry IDs select evidence; display names never identify a rule.
"""

import re

from stardew_guide.data.public_evidence import (
    collection,
    read_evidence_json,
)
from stardew_guide.data.public_evidence import (
    evidence_files as public_files,
)
from stardew_guide.domain.animals.planning import weather_reference

PACKAGE_ID = "animal-weather"
GAME_VERSION = "1.6.15.24356"
ASSETS_ID = "pig-planning.vanilla.weather-assets"
METHODS_ID = "pig-planning.native.methods"
METHOD_IDS = {
    "overrides": (
        "System.String "
        "StardewValley.Game1::getWeatherModificationsForDate(StardewValley.WorldDate,System.String)"
    ),
    "daily": (
        "System.Void "
        "StardewValley.Network.LocationWeather::UpdateDailyWeather(System.String,StardewValley.GameData.LocationContexts.LocationContextData,System.Random)"
    ),
    "summer": (
        "System.Boolean "
        "StardewValley.GameStateQuery/DefaultResolvers::SYNCED_SUMMER_RAIN_RANDOM(System.String[],StardewValley.Delegates.GameStateQueryContext)"
    ),
    "green": (
        "System.Boolean "
        "StardewValley.Utility::isGreenRainDay(System.Int32,StardewValley.Season)"
    ),
    "pig": (
        "System.Void "
        "StardewValley.FarmAnimal::DigUpProduce(StardewValley.GameLocation,StardewValley.Object)"
    ),
}


def evidence_files(source_root):
    root, manifest = collection(source_root, PACKAGE_ID)
    if (
        type(manifest.get("schemaVersion")) is not int
        or manifest["schemaVersion"] != 1
        or manifest.get("packageId") != PACKAGE_ID
        or manifest.get("gameVersion") != GAME_VERSION
    ):
        raise ValueError("Current native pig planning evidence required")
    entries, paths = {}, set()
    for entry in manifest["entries"]:
        relative = entry["path"]
        if (
            entry["id"] in entries
            or not entry.get("consumers")
            or entry["source"]["version"] != GAME_VERSION
        ):
            raise ValueError("Invalid pig planning evidence declaration")
        path = (root / relative).resolve()
        if not path.is_relative_to(root) or not path.is_file():
            raise ValueError("Missing or outside pig planning evidence")
        if path in paths:
            raise ValueError("Duplicate pig planning evidence path")
        paths.add(path)
        entries[entry["id"]] = path
    if set(entries) != {ASSETS_ID, METHODS_ID}:
        raise ValueError("Explicit current pig planning evidence IDs required")
    return manifest, public_files(source_root, entries)


def load(source_root):
    manifest, files = evidence_files(source_root)
    records = {
        entry["id"]: read_evidence_json(source_root, entry["id"])
        for entry in manifest["entries"]
    }
    if any(
        record.get("gameVersion") != GAME_VERSION
        or type(record.get("schemaVersion")) is not int
        or record["schemaVersion"] != 1
        for record in records.values()
    ):
        raise ValueError("Pig planning evidence versions must agree")
    assets = records[ASSETS_ID]["assets"]
    methods = {method["id"]: method for method in records[METHODS_ID]["methods"]}
    if len(records[METHODS_ID]["methods"]) != len(METHOD_IDS) or set(methods) != set(
        METHOD_IDS.values()
    ):
        raise ValueError("The five explicit native pig/weather methods are required")
    weather = {
        row["Id"]: row
        for row in assets["Data/LocationContexts"]["Default"]["WeatherConditions"]
    }
    chance = re.fullmatch(
        r"SEASON spring fall, SYNCED_RANDOM day location_weather (0\.\d+)",
        weather["FallRain"]["Condition"],
    )
    if not chance or weather["FallRain"]["Weather"] != "Rain":
        raise ValueError("Current native spring/fall rain query required")
    summer = methods[METHOD_IDS["summer"]]["instructions"]
    summer_values = [
        float(match.group(1))
        for line in summer
        if (match := re.fullmatch(r"IL_[0-9a-f]+: ldc\.r4 ([0-9.]+)", line))
    ]
    if (
        len(summer_values) != 2
        or not any("StardewValley.Game1::dayOfMonth" in line for line in summer)
        or not any(": mul" in line for line in summer)
        or not any(": add" in line for line in summer)
    ):
        raise ValueError("Native summer base-plus-day chance required")
    green = methods[METHOD_IDS["green"]]["embeddedInt32Arrays"]
    if len(green) != 1:
        raise ValueError("Native green-rain date initializer required")
    festivals = {season: [] for season in ("spring", "summer", "fall", "winter")}
    for native in assets["Data/Festivals/FestivalDates"]:
        match = re.fullmatch(r"(spring|summer|fall|winter)(\d+)", native)
        if not match:
            raise ValueError("Native festival calendar identity required")
        festivals[match.group(1)].append(int(match.group(2)))
    facts = dict(
        seasonDays=28,
        seasonsPerYear=4,
        springFallRainChance=float(chance.group(1)),
        summerBaseRainChance=summer_values[0],
        summerDailyRainIncrement=summer_values[1],
        greenRainDays=green[0]["values"],
        festivalDays=festivals,
        summerForcedStormDivisor=13,
        weatherGenerationDayOffset=1,
        firstYearSpringRain={1: False, 2: False, 3: True, 4: False, 5: False},
    )
    return dict(
        id="Pig:annual-average-foraging",
        animalId="Pig",
        seasonDays=facts["seasonDays"],
        seasonsPerYear=facts["seasonsPerYear"],
        **weather_reference(facts),
        defaultTrufflesPerForageDay=3,
        continuationFriendshipDivisor=1500,
        sourceRefs=[ASSETS_ID, METHODS_ID],
    )
