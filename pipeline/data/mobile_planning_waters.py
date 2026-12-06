"""把同一场景的鱼价、钓点与鱼塘事实投影为手机水域规划资料。"""


def _fields(record, names):
    return {key: record[key] for key in names.split()}


def project_waters_planning(fish_prices, sites, ponds, *, profile):
    if (
        sites["profile"] != profile
        or ponds["snapshot"]["profile"] != profile
        or any(row["profile"] != profile for row in fish_prices)
    ):
        raise ValueError("Mixed profiles in waters planning facts")
    fish = [
        _fields(
            row,
            "id name en contentPack legendary prices smoked riveraPrices riveraSmoked",
        )
        for row in fish_prices
    ]
    return dict(
        profile=profile,
        fish=fish,
        sites=[
            _fields(s, "id locationId locationAreaId name contentPack entries")
            for s in sites["sites"]
        ],
        ponds=[
            _fields(
                p,
                (
                    "id name pack contentPack maxPopulation breeds spawnDays rewards "
                    "byPopulation roePrice agedPrice artisanAgedPrice agedMinutes"
                ),
            )
            for p in ponds["fish"]
            if p["canPond"]
        ],
    )
