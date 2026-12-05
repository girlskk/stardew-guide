"""Explicit habitat display projection and Markdown formatting."""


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


def markdown(rows):
    lines = [
        "",
        "## 鱼类季节、时间与地点",
        "",
        "按普通鱼饵列出常规获取方式；同一地点的不同规则分别列出。"
        "季节与时间必须对应同一行查看。",
    ]
    for r in rows:
        lines += [
            "",
            "### " + r["name"] + "（" + r["pack"] + "）",
            "",
            "| 地点 | 季节 | 时间 | 天气 | 方式 | 附加条件 |",
            "|---|---|---|---|---|---|",
        ]
        for h in r["habitats"]:
            if h["magic"]:
                continue
            lines += [
                "| "
                + " | ".join(
                    str(h[k]).replace("|", "／")
                    for k in [
                        "location",
                        "season",
                        "time",
                        "weather",
                        "method",
                        "notes",
                    ]
                )
                + " |"
            ]
    return "\n".join(lines)
