"""Check actual captured fish rules and environment isolation without rebuilding."""

import struct
import sys
from pathlib import Path

# Disable bytecode writes before importing local modules in standalone checks.
sys.dont_write_bytecode = True
WORK = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(WORK / "pipeline/src"))
sys.path.insert(0, str(WORK / "tests/helpers"))
from scenario_inputs import scenario_inputs  # noqa: E402

inputs = scenario_inputs(__doc__)
read = inputs.read_json
count = 71 if inputs.data_profile == "vanilla" else 155
fish = read("fish-prices.json")
catalogue = read("all-fish-data.json")
owner_counts = {}
for row in catalogue:
    owner_counts[row["contentPack"]] = owner_counts.get(row["contentPack"], 0) + 1
assert read("all-fish-audit.json")["counts"] == owner_counts
# Read the shared native object asset independently of either price adapter.
# The application chooses an explicit projection from the one public index.
from stardew_guide.data.public_assets import read_asset, read_manifest  # noqa: E402

source_root = WORK / "data_sources/assets"
source_manifest = read_manifest(source_root)
assert source_manifest["sourceId"] == inputs.bundle["provenance"]["sourceId"]
assert source_manifest["gameVersion"] == inputs.bundle["provenance"]["gameVersion"]
objects = read_asset(
    source_root, "Data/Objects", content=inputs.data_profile == "modded"
)
source_fish = {
    iid: record for iid, record in objects.items() if record.get("Category") == -4
}
catalogue_by_id = {row["id"]: row for row in catalogue}
fish_by_id = {row["id"]: row for row in fish}
assert len(catalogue_by_id) == len(catalogue) == len(source_fish)
assert len(fish_by_id) == len(fish) == len(source_fish)
assert set(catalogue_by_id) == set(fish_by_id) == set(source_fish)
for iid, source in source_fish.items():
    assert type(source["Price"]) is int and source["Price"] >= 0, (
        iid,
        "captured base",
        source["Price"],
    )
    assert catalogue_by_id[iid]["base"] == fish_by_id[iid]["base"] == source["Price"], (
        iid,
        "captured base mismatch",
    )


def binary32(value):
    """Round one independent oracle stage to the game's single precision."""
    return struct.unpack("<f", struct.pack("<f", value))[0]


def expected_price_matrices(base, rivera_eligible):
    # Integer quarter-units make both raw-price truncation boundaries explicit.
    # The Rivera raw reward precedes final truncation: 65 * 1.5 * 2 = 195,
    # whereas doubling the already truncated raw quote would incorrectly be 194.
    qualities = (4, 5, 6, 8)
    professions = (4, 5, 6)
    quality_prices = [base * quality // 4 for quality in qualities]
    raw = [
        [price * profession // 4 for price in quality_prices]
        for profession in professions
    ]
    rewarded_raw = [
        [
            int(binary32(binary32(price * profession / 4) * 2))
            for price in quality_prices
        ]
        for profession in professions
    ]
    smoke = []
    rewarded_smoke = []
    for artisan in (False, True):
        ordinary_professions = []
        rewarded_professions = []
        # This is the binary32 representation of the game factor 7/5. Each
        # following multiplication is rounded before the final integer quote.
        artisan_factor = binary32(7 / 5) if artisan else 1
        for profession in professions:
            factor = binary32(artisan_factor * profession / 4)
            ordinary_qualities = []
            rewarded_qualities = []
            for quality in qualities:
                processed_base = int(binary32(2 * base * quality / 4))
                processed_value = binary32(processed_base * factor)
                ordinary_qualities.append(int(processed_value))
                rewarded_qualities.append(int(binary32(processed_value * 3 / 2)))
            ordinary_professions.append(ordinary_qualities)
            rewarded_professions.append(rewarded_qualities)
        smoke.append(ordinary_professions)
        rewarded_smoke.append(rewarded_professions)
    return {
        "prices": raw,
        "riveraPrices": rewarded_raw if rivera_eligible else raw,
        "smoked": smoke,
        "riveraSmoked": rewarded_smoke if rivera_eligible else smoke,
    }


def assert_price_matrix(actual, expected, identity):
    if isinstance(expected, list):
        assert type(actual) is list and len(actual) == len(expected), (
            identity,
            actual,
            expected,
        )
        for index, value in enumerate(expected):
            assert_price_matrix(actual[index], value, identity + (index,))
    else:
        assert type(actual) is int and actual == expected, (identity, actual, expected)


# Hand-calculated complete quotes for a current 65g RSV fish. Odd quality and
# profession products distinguish the two reward multipliers and every rounding
# boundary; these literals do not come from a production price function.
frog_65 = {
    "prices": [[65, 81, 97, 130], [81, 101, 121, 162], [97, 121, 145, 195]],
    "riveraPrices": [[130, 162, 194, 260], [162, 202, 242, 325], [195, 243, 291, 390]],
    "smoked": [
        [[130, 162, 195, 260], [162, 202, 243, 325], [195, 243, 292, 390]],
        [[182, 226, 273, 364], [227, 283, 341, 455], [273, 340, 409, 546]],
    ],
    "riveraSmoked": [
        [[195, 243, 292, 390], [243, 303, 365, 487], [292, 364, 438, 585]],
        [[273, 340, 409, 546], [341, 425, 511, 682], [409, 510, 614, 819]],
    ],
}
for row in fish:
    base = row["base"]
    assert type(base) is int and base >= 0, (row["id"], "base", base)
    expected = expected_price_matrices(base, row["contentPack"] == "RSV")
    for field, matrix in expected.items():
        assert_price_matrix(row[field], matrix, (row["id"], field))
    initial = catalogue_by_id[row["id"]]
    assert type(initial["base"]) is int and initial["contentPack"] == row["contentPack"]
    assert_price_matrix(
        initial["prices"], expected["prices"], (row["id"], "bootstrap-prices")
    )
by_id = {row["id"]: row for row in fish}
assert by_id["128"]["base"] == 200 and by_id["128"]["smoked"][1][0][0] == 560
assert by_id["128"]["riveraPrices"] == by_id["128"]["prices"]
assert by_id["128"]["riveraSmoked"] == by_id["128"]["smoked"]
if inputs.data_profile != "vanilla":
    frog = by_id["Rafseazz.RSVCP_Caped_Tree_Frog"]
    assert frog["base"] == 65 and frog["contentPack"] == "RSV"
    for field, matrix in frog_65.items():
        assert_price_matrix(frog[field], matrix, (frog["id"], "literal-65g", field))

habitats = read("fish-habitats.json")
sites = read("fishing-sites-data.json")
capture_keys = {
    "method",
    "times",
    "weatherId",
    "eventIds",
    "inherited",
    "unsupportedPatchConditions",
    "ruleKey",
}
issue_codes = {
    "missing-fish-data",
    "catch-limit",
    "position-required",
    "probability-modifier",
    "inherited-location",
    "unsupported-patch",
    "special-location",
    "legendary-family-order",
    "missing-season",
    "unsupported-condition",
    "missing-time",
    "weather-unmodeled",
}
# Crab pots use a trap type. Only East Scarp tide pools have a named area.
trap_areas = {
    "freshwater": None,
    "ocean": None,
    "estidepools": "ESTidepools",
}
habitat_count = 0
for iid, rows in habitats.items():
    for habitat in rows:
        habitat_count += 1
        area = habitat["locationAreaId"]
        assert area is None or isinstance(area, str) and area and area == area.strip()
        capture = habitat["capture"]
        assert set(capture) == capture_keys, (iid, capture)
        assert capture["method"] in ("rod", "trap")
        assert capture["weatherId"] in ("all", "rain", "dry", "unsupported")
        assert type(capture["inherited"]) is bool
        assert isinstance(capture["eventIds"], list) and all(
            isinstance(e, str) and e for e in capture["eventIds"]
        )
        assert len(capture["eventIds"]) == len(set(capture["eventIds"]))
        assert capture["eventIds"] == habitat.get("eventIds", [])
        assert isinstance(capture["unsupportedPatchConditions"], list)
        for condition in capture["unsupportedPatchConditions"]:
            assert set(condition) == {"key", "value"} and all(
                isinstance(v, str) for v in condition.values()
            )
        assert isinstance(capture["times"], list)
        if capture["method"] == "trap":
            assert area == trap_areas[habitat["rule"]["trapType"]]
            if area == "ESTidepools":
                assert habitat["locationId"] == "EastScarp_Village"
            assert capture["times"] == [] and capture["ruleKey"] is None
        else:
            assert area == habitat["rule"].get("fishareaid")
            assert isinstance(capture["ruleKey"], str) and capture["ruleKey"]
            for span in capture["times"]:
                assert isinstance(span, list) and len(span) == 2
                assert all(type(t) is int and t % 100 < 60 for t in span)
                assert 600 <= span[0] < span[1] <= 2600
for site in sites["sites"]:
    for entry in site["entries"]:
        assert entry["weatherId"] in ("all", "rain", "dry", "unsupported")
        assert (
            isinstance(entry["issueCodes"], list)
            and set(entry["issueCodes"]) <= issue_codes
        )
        assert (
            len(entry["issueCodes"])
            == len(set(entry["issueCodes"]))
            == len(entry["issues"])
        )
        assert (entry["weatherId"] == "unsupported") == (
            "weather-unmodeled" in entry["issueCodes"]
        )
        sources = [
            h
            for h in habitats[entry["fish"]]
            if h["locationId"] == site["locationId"]
            and h["capture"]["ruleKey"] == entry["ruleKey"]
            and h["capture"]["times"] == entry["times"]
            and h["capture"]["weatherId"] == entry["weatherId"]
            and sorted(h["capture"]["eventIds"]) == entry["events"]
        ]
        assert sources, (site["id"], entry["ruleKey"], entry["fish"])
        if any(h["capture"]["inherited"] for h in sources):
            assert "inherited-location" in entry["issueCodes"]
        if any(h["capture"]["unsupportedPatchConditions"] for h in sources):
            assert "unsupported-patch" in entry["issueCodes"]
assert len(fish) == count and len({r["id"] for r in fish}) == count
assert sites["snapshot"]["public"] and sites["snapshot"]["events"] == []
assert sites["provenance"]["profile"] == inputs.data_profile
squid = [h for h in habitats["151"] if h["locationId"] == "Beach"]
assert len(squid) == 3, squid
normal = [h for h in squid if not h["days"]]
assert (
    len(normal) == 1
    and normal[0]["seasons"] == ["winter"]
    and normal[0]["time"] == "18:00—次日02:00"
)
assert len({h["rule"]["_rulekey"] for h in squid}) == 3
night = [h for h in habitats["151"] if h["locationId"] == "BeachNightMarket"]
assert (
    len(night) == 1
    and night[0]["days"] == [15, 16, 17]
    and "鱿鱼节" not in night[0]["notes"]
), night
if inputs.data_profile == "vanilla":
    assert {r["contentPack"] for r in fish} == {"V"}
    assert any(h["locationId"] == "Backwoods" for hs in habitats.values() for h in hs)
    assert read("habitat-patches.json") == []
else:
    assert not any(
        h["locationId"] == "Backwoods" for hs in habitats.values() for h in hs
    )
    for item_id, season in [
        ("EastScarp_Ornate_Nudibranch", "spring"),
        ("EastScarp_Sea_Bunny_Nudibranch", "summer"),
        ("EastScarp_Sunset_Nudibranch", "fall"),
        ("EastScarp_Cerulean_Nudibranch", "winter"),
    ]:
        assert item_id in by_id
        entries = [
            e
            for s in sites["sites"]
            if s["locationId"] in ["EastScarp_Village", "EastScarp_SeaCave"]
            for e in s["entries"]
            if e["fish"] == item_id and season in e["seasons"]
        ]
        assert len(entries) == 2, (item_id, entries)
        assert all(
            e["base"] == 0.1 and e["depthMultiplier"] == 0.25 and not e["issues"]
            for e in entries
        ), entries
print(
    "PASS",
    inputs.profile,
    count,
    "fish",
    count * 72,
    "enriched and",
    count * 12,
    "bootstrap independent price quotes matched to captured bases,",
    habitat_count,
    (
        "capture records, independent dates, seasonal rules, public "
        "defaults and environment boundaries"
    ),
)
