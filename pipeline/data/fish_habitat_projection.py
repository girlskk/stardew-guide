"""按原生鱼类、地点及捕获规则组织两端共用的栖息地资料。"""


def content_counts(rows):
    counts = {}
    for row in rows:
        owner = row["contentPack"]
        if not isinstance(owner, str) or not owner or owner != owner.strip():
            raise ValueError("Fish source counts require an explicit contentPack")
        counts[owner] = counts.get(owner, 0) + 1
    return counts


def enrich(rows, habitats):
    for r in rows:
        hs = []
        for h in habitats[r["id"]]:
            area = h["locationAreaId"]
            if (
                not isinstance(h["locationId"], str)
                or not h["locationId"]
                or h["locationId"] != h["locationId"].strip()
                or (
                    area is not None
                    and (not isinstance(area, str) or not area or area != area.strip())
                )
            ):
                raise ValueError(
                    "Habitat requires a current locationId and null or explicit "
                    "locationAreaId"
                )
            h = dict(h)
            h.pop("sources", None)
            h["magic"] = h.pop("rule", {}).get("requiremagicbait", False)
            hs.append(h)
        r["habitats"] = hs
        normal = [h for h in hs if not h["magic"]]
        assert normal, r["id"]
        ss = [
            s
            for s in ["spring", "summer", "fall", "winter"]
            if any(s in h["seasons"] for h in normal)
        ]
        r["habitatSeasons"] = ss
        r["habitatSeasonText"] = (
            "四季"
            if len(ss) == 4
            else "／".join(
                dict(spring="春", summer="夏", fall="秋", winter="冬")[s] for s in ss
            )
        )
        ts = {}
        locations = {}
        for h in normal:
            ts.setdefault(
                tuple(tuple(span) for span in h["capture"]["times"]), h["time"]
            )
            locations.setdefault((h["locationId"], h["locationAreaId"]), h["location"])
        if len(ts) == 1:
            if next(iter(ts)) == ((600, 2600),):
                r["habitatTimeText"] = "全天"
            else:
                r["habitatTimeText"] = next(iter(ts.values()))
        else:
            r["habitatTimeText"] = "依钓点／方式变化"
        r["habitatVaries"] = (
            len(
                {
                    tuple(
                        s
                        for s in ["spring", "summer", "fall", "winter"]
                        if s in h["seasons"]
                    )
                    for h in normal
                }
            )
            > 1
        )
        r["habitatLocationText"] = "；".join(locations.values())
    return rows
