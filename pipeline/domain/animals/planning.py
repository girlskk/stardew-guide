"""使用明确的原生天气事实纯计算养猪全年均值。

输入为原版山谷的参考天气，独立于个人存档和 Mod 天气模拟。
天数为预期的非冬季无雨天数。运算不使用外部读写或状态。
"""

from math import isfinite


def weather_reference(facts):
    days = facts["seasonDays"]
    if type(days) is not int or days != 28 or facts["seasonsPerYear"] != 4:
        raise ValueError("Current native four-season calendar required")
    for field in (
        "springFallRainChance",
        "summerBaseRainChance",
        "summerDailyRainIncrement",
    ):
        if (
            not isinstance(facts[field], (int, float))
            or not isfinite(facts[field])
            or not 0 <= facts[field] <= 1
        ):
            raise ValueError("Finite native weather probability required: " + field)
    festivals = facts["festivalDays"]
    green = facts["greenRainDays"]
    if (
        not green
        or len(green) != len(set(green))
        or any(type(day) is not int or not 1 <= day <= days for day in green)
    ):
        raise ValueError("Native green-rain day choices required")

    def rain(season, day, first_year=False):
        if day == 1 or day in festivals[season]:
            return 0.0
        if season == "spring" and first_year and day in facts["firstYearSpringRain"]:
            return float(facts["firstYearSpringRain"][day])
        if season in ("spring", "fall"):
            return facts["springFallRainChance"]
        if season == "summer":
            if day % facts["summerForcedStormDivisor"] == 0:
                return 1.0
            # UpdateDailyWeather 为明天抽取天气，但原生查询读取当日的 dayOfMonth。
            # 此次抽取须使用今天的日期。
            probability = (
                facts["summerBaseRainChance"]
                + (day - facts["weatherGenerationDayOffset"])
                * facts["summerDailyRainIncrement"]
            )
            return probability * (1 - (1 / len(green) if day in green else 0))
        return 0.0

    def season_days(season, first_year=False):
        return (
            0.0
            if season == "winter"
            else round(
                sum(1 - rain(season, day, first_year) for day in range(1, days + 1)), 6
            )
        )

    by_season = {
        season: season_days(season) for season in ("spring", "summer", "fall", "winter")
    }
    annual = round(sum(by_season.values()), 6)
    first_annual = round(sum(season_days(season, True) for season in by_season), 6)
    return dict(
        referenceWeatherDaysBySeason=by_season,
        referenceAnnualWeatherDays=annual,
        firstYearAnnualWeatherDays=first_annual,
        defaultForageDaysPerSeason=round(annual / facts["seasonsPerYear"], 1),
    )
