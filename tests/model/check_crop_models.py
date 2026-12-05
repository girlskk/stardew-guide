"""Regression checks against independently verified 1.6.15 crop evidence.

Run after analyze.py, compute.py and report.py in each isolated profile work dir.
This checks observed values and public behavior, not personal save progress.
"""

import json
import math
import re
import sys
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

# Disable bytecode writes before importing local modules in standalone checks.
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tests/helpers"))
from scenario_inputs import scenario_inputs  # noqa: E402

inputs = scenario_inputs(
    "Check independently verified crop models in one explicit scenario"
)
from stardew_guide.data.guide_context import IS_VANILLA, asset  # noqa: E402
from stardew_guide.data.plant_acquisition import build as build_plant_sources  # noqa: E402
from stardew_guide.data.planting_acquisition import offers  # noqa: E402
from stardew_guide.data.purchase_availability import purchase_sources  # noqa: E402
from stardew_guide.domain.crops import cultivation  # noqa: E402
from stardew_guide.domain.crops import shop_prices as price_rules  # noqa: E402
from stardew_guide.domain.crops.fertilizer import speed_phases  # noqa: E402
from stardew_guide.domain.crops.season_transition import build_transition_data  # noqa: E402
from stardew_guide.domain.crops.unlock import classify  # noqa: E402
from stardew_guide.render.planting_fertilizer import enrich_fertilizer  # noqa: E402
from stardew_guide.render.planting_methods import build  # noqa: E402
from stardew_guide.render.planting_selected import enrich_selected  # noqa: E402

W = inputs.work
d = inputs.read_json("results.json")
extracted = inputs.read_json("extracted.json")
p = {x["seed"]: x for x in d["plants"]}
# Stable source groups define classification independently of display labels
# and of the generator's new kindId field.
source_kind_ids = {}
for group, identifier in [
    ("crops", "crop"),
    ("trees", "fruit-tree"),
    ("bushes", "bush"),
]:
    for seed in extracted[group]:
        assert seed not in source_kind_ids, seed + ": ambiguous captured planting group"
        source_kind_ids[seed] = identifier
source_kind_ids["251"] = "bush"  # The explicit supplemental vanilla tea sapling.
if not IS_VANILLA:
    source_kind_ids["Cornucopia_MungBeans__early"] = "crop"
for plant in d["plants"]:
    assert (
        type(plant["kindId"]) is str
        and plant["kindId"] == source_kind_ids[plant["seed"]]
    ), plant["seed"]
# Fixed per-harvest expectations are independent of the harvest generator.
# Amounts retain source ordering and integer/float form, not only total value.
assert p["433"]["yields"] == {"433": 4.020408163265306}
assert not {"495", "496", "497", "498"} & (p.keys() | extracted["crops"].keys())
if not IS_VANILLA:
    assert p["Cornucopia_BellPepperSeeds"]["yields"] == {
        "Cornucopia_BellPepper": 1.0,
        "Cornucopia_BellPepperYellow": 0.1,
        "Cornucopia_BellPepperOrange": 0.1,
        "Cornucopia_BellPepperGreen": 0.1,
    }
    assert list(p["Cornucopia_BellPepperSeeds"]["yields"]) == [
        "Cornucopia_BellPepper",
        "Cornucopia_BellPepperYellow",
        "Cornucopia_BellPepperOrange",
        "Cornucopia_BellPepperGreen",
    ]
    assert (
        p["Cornucopia_BellPepperSeeds"]["growth"],
        p["Cornucopia_BellPepperSeeds"]["regrow"],
    ) == (10, 4)
    assert p["Cornucopia_ClematisSeeds"]["yields"] == {
        "Cornucopia_Clematis": 1.0309278350515463
    }
    assert p["Cornucopia_HoneysuckleSeeds"]["yields"] == {
        "Cornucopia_Honeysuckle": 1.5309278350515463
    }
    for seed, bonus in [
        ("Cornucopia_CanolaFlowerSeeds", 1.0),
        ("Cornucopia_BambooSeeds", 0.5),
        ("Cornucopia_CilantroSeeds", 0.7),
        ("Cornucopia_MustardSeeds", 1.5),
        ("Cornucopia_LotusSeeds", 0.5),
    ]:
        assert p[seed]["bonusSeeds"] == bonus and seed not in p[seed]["yields"], seed
    assert p["Cornucopia_MungBeans"]["yields"] == {"Cornucopia_BeanSprouts": 1.0}
    assert p["Cornucopia_MungBeans"]["bonusSeeds"] == 1.5
    early = p["Cornucopia_MungBeans__early"]
    assert (early["item"], early["growth"], early["regrow"]) == (
        "Cornucopia_BeanSprouts",
        1,
        -1,
    )
    assert (
        early["yields"] == {"Cornucopia_BeanSprouts": 2}
        and type(early["yields"]["Cornucopia_BeanSprouts"]) is int
    )
    assert "bonusSeeds" not in early
assert "progress" not in d
assert not {"rules", "shops", "configs"} & extracted.keys()
assert not any(
    (W / filename).exists() for filename in ("records.json", "save-progress.json")
)
assert len(
    [x for x in d["plants"] if x["kindId"] == "crop" and x["harvestRuleId"] == "normal"]
) == len(extracted["crops"])
assert len([x for x in d["plants"] if x["kindId"] == "fruit-tree"]) == len(
    extracted["trees"]
)
assert p["885"]["cost"] == 7.5
assert p["433"]["cost"] == 2500 and p["433"]["seedCost"] == 2500
assert p["347"]["cost"] == 1000 and p["347"]["seedCost"] == 1000
assert (
    classify(p["885"]["seedPurchaseAvailable"])[0] == "unknown"
    and p["885"]["cost"] is not None
)
assert not purchase_sources("885")  # A crafting cost is not a gold shop offer.
assert p["885"]["seedCost"] == 0 and not p["885"]["seedPurchaseAvailable"]
for seed in (
    "831",
    "833",
    "885",
    "890",
    "CarrotSeeds",
    "SummerSquashSeeds",
    "BroccoliSeeds",
    "PowdermelonSeeds",
):
    assert p[seed]["seedCost"] == 0 and not p[seed]["seedPurchaseAvailable"], seed
    assert p[seed]["seasonRawNet"] == p[seed]["seasonRawGross"], seed
    assert p[seed]["seasonBestNet"] == p[seed]["seasonBestGross"], seed
captured_shops = asset("Data/Shops")
for plant in d["plants"]:
    purchase_routes = purchase_sources(plant["nativeSeedId"])
    for source in purchase_routes:
        assert source["shopId"] in captured_shops, source
        assert type(source["rule"]) is str and source["rule"], source
        assert (
            len(
                [
                    entry
                    for entry in captured_shops[source["shopId"]]["Items"]
                    if entry["Id"] == source["rule"]
                ]
            )
            == 1
        ), source
        assert source["sourceAsset"] == "Data/Shops" and "source" not in source, source
        assert source["sourceModPath"] is None or (
            type(source["sourceModPath"]) is str and source["sourceModPath"]
        ), source
    available = bool(purchase_routes)
    assert plant["seedPurchaseAvailable"] is available, plant["seed"]
    assert classify(plant["seedPurchaseAvailable"]) == (
        ("unlocked", "可直接购买") if available else ("unknown", "不可直接购买")
    ), plant["seed"]
    expected = (
        plant["cost"]
        if plant["kindId"] != "crop" or (available and plant["seed"] != "499")
        else 0
    )
    assert plant["seedCost"] == expected, plant["seed"]
assert (
    classify(p["347"]["seedPurchaseAvailable"])[0] == "unlocked"
)  # Limited cart stock is still purchasable.
assert (
    classify(p["745"]["seedPurchaseAvailable"])[0] == "unlocked"
)  # Festival purchase window.
assert (
    classify(p["251"]["seedPurchaseAvailable"])[0] == "unlocked"
)  # Tea saplings can enter the cart's object pool.
assert any(r["shopId"] == "Traveler" for r in purchase_sources("251"))
assert (
    p["745"]["cost"] == 100
    and "春13日" in p["745"]["note"]
    and "提前留种" in p["745"]["note"]
)

strawberry_offer = next(
    x
    for x in offers("745", extracted["objects"])
    if x["shopId"] == "Festival_EggFestival_Pierre"
)
assert (
    strawberry_offer["festival"]
    and not strawberry_offer["limited"]
    and strawberry_offer["price"] == 100
)

# Utility.ApplyQuantityModifiers evaluates min/max against the original input;
# two multipliers must not accidentally be stacked into a different price.
price_modifiers = [
    dict(Modification="Multiply", Amount=2.5),
    dict(Modification="Multiply", Amount=0.5),
]
assert price_rules.modified_price(2400, price_modifiers, "Minimum") == 1200
assert price_rules.modified_price(2400, price_modifiers, "Maximum") == 6000
assert price_rules.modified_price(2400, price_modifiers, "Stack") == 3000
assert price_rules.modified_price(2400, price_modifiers, 1) == 1200
assert price_rules.modified_price(2400, price_modifiers, 2) == 6000
assert price_rules.modified_price(2400, [dict(Modification="Set", Amount=100)]) == 100
assert (
    price_rules.modified_price(
        2400, [dict(Modification="Multiply", Amount=0.5, Condition="YEAR 2")]
    )
    is None
)
assert (
    price_rules.modified_price(
        2400, [dict(Modification="Multiply", RandomAmount=[0.5, 2.5])]
    )
    is None
)
assert (
    price_rules.constant_condition(
        "!true, SYNCED_RANDOM day cornucopia_exclusive_seeds 0.6"
    )
    is False
)
assert price_rules.constant_condition('ANY "false, YEAR 2" "YEAR 3"') is None

if IS_VANILLA:
    assert len(d["plants"]) == 55
    assert all(x["pack"] == "V" for x in d["plants"])
    assert (
        p["301"]["kind"] == "作物"
        and p["301"]["kindId"] == "crop"
        and p["301"]["growth"] == 10
        and p["301"]["cost"] == 60
    )
    assert not any(mid.startswith("Cornucopia_") for mid in d["machines"])
    assert classify(p["499"]["seedPurchaseAvailable"])[0] == "unknown"
    assert not purchase_sources("499")  # ExcludeFromRandomSale is true in this version.
    assert p["499"]["cost"] is None  # No verified gold purchase in this profile.
    assert p["499"]["seedCost"] == 0 and p["499"]["seasonBestNet"] == 0
    assert not purchase_sources("69") and not purchase_sources(
        "835"
    )  # Island trades are not gold sales.
else:
    assert len(d["plants"]) == 278
    assert classify(p["499"]["seedPurchaseAvailable"])[0] == "unlocked"
    assert any(
        r["shopId"] == "FlashShifter.StardewValleyExpandedCP_YellowJunimoVendor"
        for r in purchase_sources("499")
    )
    assert p["499"]["cost"] == 8000 and p["499"]["seedCost"] == 0
    assert p["499"]["seasonRawNet"] == 0 and p["499"]["seasonBestNet"] == 0
    assert p["MadDog.HashtagBearFam_StoneBrambleSeed"]["cost"] == 2
    assert p["MadDog.HashtagBearFam_StoneBrambleSeed"]["seedCost"] == 2
    for seed in (
        "Cornucopia_Soybeans",
        "Cornucopia_LentilsSeeds",
        "Cornucopia_MungBeans",
        "Cornucopia_MungBeans__early",
        "Cornucopia_UbeSeeds",
    ):
        assert p[seed]["seedPurchaseAvailable"] and p[seed]["cost"] is None
        assert p[seed]["seedCost"] is None and p[seed]["seasonRawNet"] is None
    for seed in ["69", "835"]:
        assert any(r["shopId"] == "RSVFestGirls" for r in purchase_sources(seed))
    assert (
        p["301"]["kind"] == "灌木"
        and p["301"]["kindId"] == "bush"
        and p["301"]["growth"] == 16
        and p["301"]["cost"] == 600
    )
    assert math.isclose(p["Cornucopia_ClematisSeeds"]["yield"], 1 + 0.03 / 0.97)
    assert math.isclose(p["Cornucopia_HoneysuckleSeeds"]["yield"], 1.5 + 0.03 / 0.97)
    assert p["Cornucopia_DaikonSeeds"]["cost"] == 140
    assert p["EastScarp_Bird_Of_Paradise_Seed"]["cost"] == 200
    assert "57879901" in p["EastScarp_Bird_Of_Paradise_Seed"]["note"]
    assert p["EastScarp_FrostBerry_Seed"]["cost"] == 150
    assert "SEASON winter" in p["EastScarp_FrostBerry_Seed"]["note"]
    # Captured RSV shop: 1200 base sell price, 2x shop price, then 2.5x
    # markup. Kimpoi's 8-heart rule is an alternative 0.5x, not cumulative.
    rsv_saplings = [
        "Cherry_Pluot",
        "Highland_Jostaberry",
        "Mountain_Plumcot",
        "Northern_Limequat",
        "Paradise_Rangpur",
        "Tropi_Ugli_Fruit",
        "Desert_Tangelo",
        "Ember_Blood_Lime",
    ]
    for name in rsv_saplings:
        seed = "Rafseazz.RSVCP_" + name + "_Sapling"
        assert p[seed]["cost"] == 6000
        assert p[seed]["acquisition"]["cost"] == 6000
        assert "8心" in p[seed]["note"] and "1,200g" in p[seed]["note"]
        offer = next(
            x
            for x in offers(seed, extracted["objects"])
            if x["shopId"] == "RSVKimpoiShop"
        )
        assert not offer["limited"] and offer["price"] == 6000
        assert ("YEAR 2" in offer["condition"]) == (
            name in ["Desert_Tangelo", "Ember_Blood_Lime"]
        )
    assert not any(
        x["rule"] == "Cornucopia.MoreCrops_ExclusiveEssential"
        for x in offers("Cornucopia_Soybeans", extracted["objects"])
    )

beer, pale, mead = 200, 300, 300
assert [d["objects"][iid]["price"] for iid in ["346", "303", "459"]] == [
    beer,
    pale,
    mead,
]
for raw, final, price, days in [("262", "346", beer, 28), ("304", "303", pale, 34)]:
    route = next(
        r for r in d["routes"][raw] if r["machines"] == ["12"] and r["final"] == final
    )
    assert route["net"] == math.floor(price * 1.4 + 1e-8)
    aged = next(a for a in d["aging"] if a["item"] == raw and a["days"] == days)
    assert aged["gross"] == math.floor(price * 2 * 1.4 + 1e-8)


# Fixed reference-aging checks use stable source routes and literal expected
# amounts, not the new aging generator or its formula as their oracle.
def aging_step(machine, rule, output, *, inputs=1, preserve=None, flavor=None):
    # These fixed routes use normal quality, one output and no conditional requirements.
    return [machine, rule, output, 0, inputs, 1.0, preserve, flavor, []]


fixed_aging = [
    (
        "478",
        "252",
        [aging_step("12", "Default_Wine", "348", preserve="252", flavor="Wine")],
        (56, 1848.0, 1848.0, 16.5, 1.0),
    ),
    (
        "483",
        "262",
        [aging_step("12", "Default_Wheat", "346")],
        (28, 560.0, 560.0, 10.0, 1.0),
    ),
    (
        "302",
        "304",
        [aging_step("12", "Default_Hops", "303")],
        (34, 840.0, 840.0, 12.352941176470589, 1.0),
    ),
]
if not IS_VANILLA:
    soy = "Cornucopia_Soybeans"
    cheese_steps = [
        aging_step(
            "12", "Cornucopia_SoyMilk", "Cornucopia_NutMilk", inputs=2, preserve=soy
        ),
        aging_step(
            "16", "Cornucopia_NutCheese_NutMilk", "Cornucopia_NutCheese", preserve=soy
        ),
    ]
    smoked = aging_step(
        "Cornucopia_DeluxeSmoker",
        "Cornucopia_SmokedCheese",
        "Cornucopia_SmokedCheese",
        preserve="Cornucopia_NutCheese",
    )
    ginger_beer = aging_step(
        "DN.SnS_oldfashionedfermenter",
        "DN.SnS_rhubarbgingerbeer",
        "DN.SnS_rhubarbgingerbeer",
    )
    fixed_aging.extend(
        [
            ("478", "252", [ginger_beer], (14, 2587.0, 2527.0, 92.42857142857143, 1.0)),
            (soy, soy, cheese_steps, (14, 1022.0, 511.0, 36.5, 2.0)),
            (soy, soy, [*cheese_steps, smoked], (14, 2044.0, 1014.5, 73.0, 2.0)),
        ]
    )
for seed, item, steps, expected in fixed_aging:
    identity = json.dumps(
        [seed, item, steps], ensure_ascii=False, separators=(",", ":")
    )
    matches = [record for record in d["aging"] if record["routeId"] == identity]
    assert len(matches) == 1, identity
    record = matches[0]
    assert (
        tuple(
            record[key]
            for key in ("days", "gross", "perRaw", "extraPerCaskDay", "rawCount")
        )
        == expected
    ), identity
    assert type(record["days"]) is int and type(record["gross"]) is float, identity
bulk = [r for routes in d["routes"].values() for r in routes if "Mill" in r["machines"]]
assert bulk and all(r["bulk"] and r["workload"] == 0 for r in bulk)
assert all(s.get("bulk") for r in bulk for s in r["steps"] if s["machine"] == "Mill")

# A 13-day four-stage crop reduces to 11/9/8 days at 10/25/33%.
assert [sum(speed_phases([1, 2, 3, 7], boost)) for boost in [0, 0.1, 0.25, 0.33]] == [
    13,
    11,
    9,
    8,
]


def label(p):
    return p["name"] + " (" + p["pack"] + ")"


methods, facts = build(d, profession="artisan", bear=False, times=lambda route: "")
methods = enrich_fertilizer(methods, d, extracted["crops"], facts)
methods = enrich_selected(methods, d, facts)
assert not {"machineProgress", "machineAvailability"} & methods.keys()
assert "options" not in methods
assert methods["selectionDevices"][0] == {
    "id": "raw",
    "name": "直接出售（不加工）",
    "chain": False,
    "machines": [],
}
selection_ids = {device["id"] for device in methods["selectionDevices"]}
assert "bestSelected" not in selection_ids
assert all(
    route["selectionId"] in selection_ids
    for routes in methods["selectionRoutes"].values()
    for route in routes
)
assert all(
    set(device) == {"id", "name", "chain", "machines"}
    for device in methods["selectionDevices"]
)
assert len(methods["growth"]) == len([x for x in d["plants"] if x["kindId"] == "crop"])
assert len(methods["agriculturistGrowth"]) == len(methods["growth"])
assert [
    methods["agriculturistGrowth"]["499"][key]["days"]
    for key in ["none", "465", "466", "918"]
] == [25, 22, 18, 15]
assert methods["agriculturistGrowth"]["472"]["none"]["harvests"] == 9
assert methods["agriculturistGrowth"]["472"]["none"]["seeds"] == 9
assert methods["agriculturistGrowth"]["481"]["none"]["harvests"] == 5
assert methods["agriculturistGrowth"]["481"]["none"]["regrow"] == 4
assert methods["growth"]["885"]["none"]["cost"] == 7.5
assert methods["growth"]["885"]["none"]["seedCost"] == 0
for plant in d["plants"]:
    assert methods["plantingMetadata"][plant["seed"]]["seedCost"] == plant["seedCost"]
    assert (
        methods["plantingMetadata"][plant["seed"]]["kindId"]
        == source_kind_ids[plant["seed"]]
    )
    if plant["kindId"] != "crop":
        continue
    for growth_table in ("growth", "agriculturistGrowth"):
        for calendar in methods[growth_table][plant["seed"]].values():
            assert calendar["seedCost"] == plant["seedCost"], plant["seed"]
            assert (
                calendar["seedPurchaseAvailable"] is plant["seedPurchaseAvailable"]
            ), plant["seed"]
for outputs in methods["selectionRoutes"].values():
    for route in outputs:
        if "Mill" in route["work"]:
            assert route["work"]["Mill"]["bulk"] and route["work"]["Mill"]["days"] == 0
unlocks = [
    dict(
        seed=x["seed"],
        label=label(x),
        unlock=classify(x["seedPurchaseAvailable"])[0],
        unlockLabel=classify(x["seedPurchaseAvailable"])[1],
    )
    for x in d["plants"]
]
transition_sources = build_plant_sources(d)
renamed_kind_data = {
    **d,
    "plants": [
        {**plant, "kind": "arbitrary conflicting translation"} for plant in d["plants"]
    ],
}
assert build_plant_sources(renamed_kind_data) == transition_sources, (
    "Plant acquisition uses stable classification, not translated kind labels"
)
captured_crops = asset("Data/Crops")
captured_extensions = (
    asset("spacechase0.SpaceCore/CropExtensionData")
    if "Cornucopia_MungBeans" in p
    else {}
)
special_policies = {
    "499": "no-garden-pots",
    "802": "island-or-indoor",
    "Cornucopia_RafflesiaSeeds": "island-or-indoor",
    "EastScarp_FrostBerry_Seed": "winter-outdoors",
    "Lemurkat.EastScarp_DeepCaveFruitSeeds": "indoor-except-greenhouse",
    "Lemurkat.EastScarp_CaveFlowerSeeds": "indoor-except-greenhouse",
}
for plant in d["plants"]:
    if plant["kindId"] != "crop":
        continue
    seed = plant["nativeSeedId"]
    early = plant["harvestRuleId"] == "early-harvest"
    crop = captured_crops[seed]
    facts = cultivation.evaluate(
        seed,
        crop,
        early=early,
        extension=captured_extensions[seed] if seed == "Cornucopia_MungBeans" else None,
    )
    source = transition_sources[plant["seed"]]
    assert facts["locationPolicy"] == special_policies.get(seed, "unrestricted"), plant[
        "seed"
    ]
    assert facts["outdoorSeasonal"] is source["outdoorSeasonal"], plant["seed"]
    assert facts["yearRoundLocations"] == source["yearRoundLocations"], plant["seed"]
    assert facts["raised"] is bool(crop.get("IsRaised")) and facts["needsWatering"] is (
        crop.get("NeedsWatering") is not False
    ), plant["seed"]
    assert facts["earlyHarvest"] == (
        ("selected" if early else "available")
        if seed == "Cornucopia_MungBeans"
        else None
    ), plant["seed"]
transitions = build_transition_data(d, extracted["crops"], unlocks, transition_sources)
transition_page = inputs.read_json("crop-page-model.json")
assert all(
    (row["unlock"], row["unlockLabel"])
    == classify(p[row["seed"]]["seedPurchaseAvailable"])
    for row in transition_page["unlocks"]
), (
    "Complete current purchase states match explicit acquisition booleans, including woody plants"
)
assert (
    build_transition_data(
        d, extracted["crops"], transition_page["unlocks"], transition_sources
    )
    == transition_page["transition"]
), "Complete current transition input/order/values match the actual page model"
assert [
    len(transitions[season]) for season in ("spring", "summer", "fall", "winter")
] == ([3, 5, 1, 1] if IS_VANILLA else [24, 19, 7, 4])
assert all("890" not in [x["seed"] for x in rows] for rows in transitions.values())
assert "487" in [
    x["seed"] for x in transitions["summer"]
]  # corn survives summer to fall
assert "499" in [x["seed"] for x in transitions["spring"]] and "499" in [
    x["seed"] for x in transitions["summer"]
], "NoGardenPots does not prevent ordinary outdoor Ancient Fruit"
assert transition_sources["499"]["outdoorSeasonal"] is True
restricted = (
    ["802"]
    if IS_VANILLA
    else [
        "802",
        "Cornucopia_RafflesiaSeeds",
        "Lemurkat.EastScarp_DeepCaveFruitSeeds",
        "Lemurkat.EastScarp_CaveFlowerSeeds",
    ]
)
for seed in restricted:
    assert transition_sources[seed]["outdoorSeasonal"] is False
    assert all(
        seed not in [row["seed"] for row in rows] for rows in transitions.values()
    ), seed
if not IS_VANILLA:
    assert transition_sources["EastScarp_FrostBerry_Seed"]["outdoorSeasonal"] is True
    assert all(
        "EastScarp_FrostBerry_Seed" not in [row["seed"] for row in rows]
        for rows in transitions.values()
    ), "Winter-only outdoor crop has no adjacent-season survival"
changed_transition_input = {
    **d,
    "plants": [
        {
            **plant,
            "kind": "arbitrary conflicting translation",
            "note": "种植地点有限制 / 任意新翻译",
            "status": "配置隐藏 / arbitrary status",
        }
        for plant in d["plants"]
    ],
}
changed_transition_crops = {
    seed: {**crop, "PlantableLocationRules": [{"Id": "NotOutsideUnlessGingerIsland"}]}
    for seed, crop in extracted["crops"].items()
}
assert (
    build_transition_data(
        changed_transition_input, changed_transition_crops, unlocks, transition_sources
    )
    == transitions
), (
    "Only the complete source adapter policy decides location "
    "suitability; notes/status/rule names are display or raw evidence"
)

page = inputs.page("planting")
assert 'data-guide-profile="' + d["profile"] + '"' in page
assert "你目前耕种3级" not in page and "第1年春20日" not in page
for retired in [
    'id="detail"',
    'id="itemSearch"',
    'id="openVisible"',
    "planting-detail-payload",
    "season-top-default",
    'id="current"',
    'id="methods"',
    'id="recipe-audit"',
]:
    assert retired not in page, retired
# Canonical facts serve both renderers; no DOM profession-derived payload remains.
assert "data-farming-values=" not in page
view_facts = transition_page["views"]
assert "schemaVersion" not in transition_page
assert set(view_facts) == {"plants", "memberships", "honey", "aging"}
assert (
    json.loads(
        re.search(
            r'<script\b[^>]*\bid="crop-view-data"[^>]*>(.*?)</script>', page, re.S
        )[1]
    )
    == view_facts
)
honey_match = re.search(r'<section\b[^>]*\bid="honey"[^>]*>(.*?)</section>', page, re.S)
assert honey_match, "Missing honey section in the actual report"
honey = honey_match[1]
if IS_VANILLA:
    assert "蜂王浆" not in honey
else:
    for seed, default, artisan in [("431", 42, 58.8), ("425", 14, 19.6)]:
        fact = view_facts["honey"][seed]
        assert str(default) + "g/批" in fact["values"]["none"]["extra"]
        assert (
            format(
                Decimal(str(artisan)).quantize(Decimal("1"), rounding=ROUND_HALF_UP),
                "f",
            )
            + "g/批"
            in fact["values"]["artisan"]["extra"]
        )
        assert fact["extraOutputs"] and all(
            set(output) == {"ruleId", "itemId", "probability"}
            for output in fact["extraOutputs"]
        )
summary = dict(
    profile=d["profile"],
    plants=len(p),
    routes=sum(map(len, d["routes"].values())),
    growthScenarios=len(methods["growth"]) * 8,
    bulkRoutes=len(bulk),
    result="pass",
)
(W / "crop-regression.json").write_text(
    json.dumps(summary, ensure_ascii=False, indent=2), "utf8"
)
print(json.dumps(summary, ensure_ascii=False))
