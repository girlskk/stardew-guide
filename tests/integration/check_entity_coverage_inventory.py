"""Independent maintenance-ledger sets and accepted identity, not product tests."""

import argparse
import json
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools/checks"))

from entity_coverage_inventory import PROFILES, validate_acceptance  # noqa: E402


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def check_inventory_header(value):
    assert type(value["schemaVersion"]) is int and value["schemaVersion"] == 4
    assert value["validationStatus"] == "passed"


def read_skill_facts(bundle_path):
    """Read the accepted declaration through the explicit resource loader only."""
    loader = ROOT / "tools/checks/entity_descriptions.cjs"
    script = r"""
const fs = require("node:fs");
const bridge = require(process.argv[1]);
const bundle = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
process.stdout.write(
  JSON.stringify(
    bridge.modules(bundle).load("web/pc/contracts/global-conditions.js").skills,
  ),
);
"""
    result = subprocess.run(
        ["node", "-e", script, str(loader), str(bundle_path)],
        check=True,
        capture_output=True,
        text=True,
        encoding="utf-8",
    )
    return json.loads(result.stdout)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for field in ("inventory", "acceptance-receipt", "build-root", "index", "output"):
        parser.add_argument("--" + field, required=True, type=Path)
    args = parser.parse_args()
    result, receipt = read(args.inventory), read(args.acceptance_receipt)
    check_inventory_header(result)
    bundles, index_bytes = validate_acceptance(receipt, args.build_root, args.index)
    assert args.build_root.resolve() == Path(result["buildRoot"]).resolve()
    assert (
        args.acceptance_receipt.resolve() == Path(result["acceptanceReceipt"]).resolve()
    )
    assert receipt["batch"] == result["acceptedBatch"]
    assert index_bytes == result["productIndexBytes"]
    assert (
        result["targetUniverseCount"] is None and result["rules"]["missingIds"] is None
    )
    assert len(result["unresolvedTargetCategories"]) == 20
    assert all(
        row["targetUniverseStatus"] == "unknown"
        and row["targetCount"] is None
        and row["missingIds"] is None
        for row in result["unresolvedTargetCategories"]
    )
    declarations = read(ROOT / "data_sources/assets/manifest.json")["itemPacks"]
    expected_profiles, details = {}, {}
    for profile in PROFILES:
        folder = args.build_root / profile / "work"
        cooking, combat = (
            read(folder / "cooking-data.json"),
            read(folder / "combat-data.json"),
        )
        assert isinstance(cooking.get("ingredientItems"), list)
        assert isinstance(combat.get("items"), list)
        objects, plants = (
            read(folder / "extracted.json")["objects"],
            read(folder / "crop-page-model.json")["visiblePlants"],
        )
        animals, fish, sites = (
            read(folder / "animal-data.json"),
            read(folder / "fish-prices.json"),
            read(folder / "fishing-sites-data.json")["sites"],
        )
        bundle = bundles[profile]
        skills = read_skill_facts(folder / "profile-bundle.json")
        equipment = json.loads(
            bundle["assemblies"]["processing"]["inputs"][
                "data:processing-equipment-data"
            ]["text"]
        )
        assert equipment["profile"] == profile and isinstance(
            equipment["devices"], list
        )
        check_device_learning_repairs(equipment)
        views = json.loads(
            bundle["assemblies"]["planting"]["inputs"]["data:crop-view-data"]["text"]
        )
        assert set(views) == {"plants", "memberships", "honey", "aging"}
        plant_sources = json.loads(
            bundle["assemblies"]["planting"]["inputs"]["data:plant-acquisition-data"][
                "text"
            ]
        )
        ledger = result["profiles"][profile]
        rows = {tuple(row["entityKey"]): row for row in ledger["entities"]}
        assert len(rows) == len(ledger["entities"])
        internal = {row["id"] for row in cooking["internalItems"]}
        public_objects = {"(O)" + identity for identity in objects} - internal
        assert {row["id"] for row in cooking["ingredientItems"]} == public_objects
        expected = {("item", identity) for identity in public_objects}
        expected.update(("item", row["id"]) for row in combat["items"])
        expected.update(
            ("item", row["id"]) for row in [*cooking["items"], *cooking["detailItems"]]
        )
        expected.update(("item", row["itemId"]) for row in combat["equipment"])
        expected.update(
            ("item", "(O)" + row["id"]) for row in [*fish, *animals["products"]]
        )
        for plant in plants:
            seed = plant["nativeSeedId"]
            assert plant["harvestRuleId"] in ("normal", "early-harvest")
            expected.add(("plant", seed))
            expected.update(("item", "(O)" + identity) for identity in plant["yields"])
        expected.update(("animal", row["id"]) for row in animals["animals"])
        for field, kind in [
            ("monsters", "combat-monster"),
            ("locations", "combat-location"),
            ("operations", "combat-operation"),
            ("skills", "combat-skill"),
        ]:
            expected.update((kind, row["id"]) for row in combat[field])
        expected.update(("fishing-site", row["id"]) for row in sites)
        expected.update(("profession", str(identity)) for identity in range(30))
        for device in equipment["devices"]:
            key = (
                ("item", "(BC)" + device["id"])
                if device["kind"] == "machine"
                else ("building", device["construction"]["buildingId"])
            )
            expected.add(key)
            row = rows[key]
            assert any(
                item["owner"] == "processing"
                and item["access"] == "common"
                and item["reference"]
                == {"kind": "processing-device", "id": device["id"]}
                for item in row["details"]
            )
            assert row["acquisitionCoverage"] == device["acquisition"]["coverage"]
        assert set(rows) == expected, (profile, sorted(set(rows) ^ expected))
        expected_profiles[profile] = expected
        assert ledger["summary"]["entities"] == len(expected)
        assert ledger["summary"]["items"] == sum(kind == "item" for kind, _ in expected)
        check_descriptions(
            ledger,
            rows,
            objects,
            cooking,
            combat,
            animals,
            fish,
            plants,
            equipment,
            views,
            plant_sources,
            skills,
        )
        for name, collection in ledger["collections"].items():
            keys = [tuple(key) for key in collection["entityKeys"]]
            assert len(keys) == len(set(keys)) == collection["count"]
            assert set(keys) == {
                key for key, row in rows.items() if name in row["collections"]
            }
        assert all(
            set(row["collections"]) <= ledger["collections"].keys()
            for row in rows.values()
        )
        assert all(
            row["detailAccess"] == "common" and row["bridgeStatus"] == "ready"
            for key, row in rows.items()
            if key[0] == "animal"
        )
        assert ledger["internalObjects"] == cooking["internalItems"]
        assert not {identity for kind, identity in rows if kind == "item"} & internal
        world_ids = check_scene_objects(objects, cooking, rows)
        assert ledger["objectCounts"] == {
            "raw": len(objects),
            "public": len(public_objects),
            "inventory": len(public_objects - world_ids),
            "world": len(world_ids),
            "internal": len(internal),
        }
        assert ledger["summary"]["itemRoles"] == dict(
            Counter(row["itemRole"] for row in rows.values() if row["kind"] == "item")
        )
        for field in ("Type", "Category"):
            wanted = {}
            for identity, raw in objects.items():
                wanted.setdefault(str(raw.get(field)), set()).add("(O)" + identity)
            actual = ledger["nativeObjectFacets"][field]
            assert set(actual) == set(wanted)
            for group, ids in wanted.items():
                assert (
                    actual[group]["count"] == len(ids)
                    and set(actual[group]["itemIds"]) == ids
                )
        assert not ledger["issues"]
        assert all(
            row["contentOwnership"]["status"] == "known"
            and {claim["id"] for claim in row["contentOwnershipClaims"]}
            == {row["contentOwnership"]["contentPackId"]}
            for row in rows.values()
        )
        assert ledger["nonEntityRecords"]["baseSkillConfiguration"][
            "nativeSkillIds"
        ] == {row["id"]: row["nativeSkillId"] for row in skills}
        partial_ids = {
            row["id"]
            for row in equipment["devices"]
            if row["acquisition"]["coverage"] == "partial"
        }
        assert {
            row["equipmentId"]
            for row in ledger["nonEntityRecords"]["deviceAcquisitionFacts"]
            if row["acquisition"]["coverage"] == "partial"
        } == partial_ids
        assert all(
            device["acquisition"]["coverage"] != "unknown"
            for device in equipment["devices"]
        )
        targets = {"117", "127", "128", "160", "246", "280"}
        if profile == "modded":
            targets.add("FlashShifter.StardewValleyExpandedCP_Statue_Of_Treasure")
            assert internal == {"(O)selph.ExtraMachineConfig.Holder"}
            assert cooking["internalItems"][0]["contentPack"] == "EMC"
            ownership = {
                identity: pack
                for identity, pack in declarations.items()
                if identity in objects
                and pack in ("AM", "MF")
                and identity != "Cornucopia_SeaSaltRock"
            }
            assert Counter(ownership.values()) == {"AM": 81, "MF": 100}
            assert all(
                rows[("item", "(O)" + identity)]["contentOwnership"]["contentPackId"]
                == pack
                for identity, pack in ownership.items()
            )
        for device in equipment["devices"]:
            if device["id"] in targets:
                assert (
                    device["craftingStatus"] == "not-craftable"
                    and device["acquisition"]["coverage"] == "known"
                )
                assert device["acquisition"]["channels"]
        sources = cooking["ingredientSources"]
        details[profile] = {
            "entities": len(expected),
            "items": ledger["summary"]["items"],
            "objects": ledger["objectCounts"],
            "commonDetails": ledger["summary"]["detailAccess"]["common"],
            "deviceAcquisition": dict(
                Counter(
                    device["acquisition"]["coverage"] for device in equipment["devices"]
                )
            ),
            "partialDeviceIds": sorted(partial_ids),
            "ingredientSourceKeys": len(sources),
            "nonemptyIngredientSourceKeys": sum(
                bool(value) for value in sources.values()
            ),
        }
    vanilla, modded = expected_profiles["vanilla"], expected_profiles["modded"]
    assert result["crossProfile"] == {
        "unionCount": len(vanilla | modded),
        "intersectionCount": len(vanilla & modded),
        "vanillaOnly": [list(key) for key in sorted(vanilla - modded)],
        "moddedOnlyCount": len(modded - vanilla),
    }
    documents = [
        ROOT / name
        for name in (
            "docs/plans/comprehensive-catalogue-coverage.md",
            "docs/review/entity-coverage-inventory-2026-11-01.md",
            "docs/architecture/maintenance-inventory.md",
        )
    ]
    link_count = 0
    for document in documents:
        for target in re.findall(
            r"\]\(([^)]+)\)", document.read_text(encoding="utf-8")
        ):
            if "://" in target or target.startswith("#"):
                continue
            assert (document.parent / target.split("#", 1)[0]).resolve().exists(), (
                document,
                target,
            )
            link_count += 1
    output = {
        "schemaVersion": 4,
        "purpose": "entity-coverage-inventory-validation",
        "status": "passed",
        "acceptanceReceipt": str(args.acceptance_receipt.resolve()),
        "buildRoot": str(args.build_root.resolve()),
        "currentProductIndexBytes": result["productIndexBytes"],
        "productIndexMatchesAcceptedBundles": True,
        "profiles": details,
        "crossProfile": result["crossProfile"],
        "entityKeysUnique": True,
        "sourceModelSetsExact": True,
        "collectionReferencesExact": True,
        "nativeClassificationAxesExact": True,
        "currentOwnershipRepairs": {"AM": 81, "MF": 100},
        "openOwnershipDisagreements": 0,
        "unknownSpecificMod": 0,
        "internalObjectsSeparated": True,
        "animalDevicePublicBridges": True,
        "currentLightDescriptions": True,
        "canonicalNativeAndDetailTargetsSeparate": True,
        "nativeObjectMetadataExact": True,
        "plantDefinitionsLinkedWithoutModeRows": True,
        "positiveAcquisitionSeparateFromCoverage": True,
        "coreFactsIndependentOfBridge": True,
        "oldUnknownDevicesNowKnown": {"vanilla": 6, "modded": 7},
        "unknownTargetCategories": 20,
        "unknownTargetCountsRemainNull": True,
        "localLinksChecked": link_count,
        "productBuildOrBrowserRun": False,
        "scope": (
            "Independent maintenance ledger/source-model sets and current "
            "accepted identity only; no product check, browser or performance "
            "rerun."
        ),
    }
    args.output.write_text(
        json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(
        json.dumps(
            {"status": "passed", "profiles": details, "links": link_count},
            ensure_ascii=False,
        )
    )


def check_summary(value):
    """Validate current descriptors independently, including bounded summaries."""
    assert set(value) == {
        "status",
        "owner",
        "nativeReference",
        "item",
        "brief",
        "detailReference",
        "classification",
        "acquisition",
        "coreFacts",
        "evidenceSelectors",
    }
    assert value["status"] == "ready"
    for text, maximum in (
        (value["brief"], 160),
        (value["acquisition"]["summary"], 500),
    ):
        assert isinstance(text, str) and text and text.strip() == text
        assert len(text.encode("utf-16-le")) // 2 <= maximum and not re.search(
            r"[\x00-\x1f\x7f]", text
        )
    assert set(value["acquisition"]) == {
        "semantic",
        "methodIds",
        "factsStatus",
        "coverage",
        "summary",
    }


def check_monster_appearance(rows, combat):
    """Both native spawn membership representations are positive evidence."""
    for monster in combat["monsters"]:
        related = [
            spawn
            for spawn in combat["spawns"]
            if monster["id"] in spawn["monsterIds"]
            or any(choice["monsterId"] == monster["id"] for choice in spawn["choices"])
        ]
        claims = rows[("combat-monster", monster["id"])]["descriptorClaims"]
        claim = next(value for value in claims if value["owner"] == "combat")
        assert claim["acquisition"]["semantic"] == "appear"
        assert claim["acquisition"]["methodIds"] == (["spawn"] if related else [])
        assert claim["acquisition"]["factsStatus"] == (
            "positive" if related else "unrecorded"
        )
        assert claim["acquisition"]["coverage"] == ("known" if related else "unknown")


def check_device_learning_repairs(equipment):
    """Require each repaired device's native learning or quote witness, not just known."""
    devices = {row["id"]: row for row in equipment["devices"]}
    expected = {
        "13": (
            "Furnace",
            "event",
            ["StardewValley.Farmer::OnItemReceived", "992553/t 600 1130/n copperFound"],
        ),
        "163": (
            "Cask",
            "house-upgrade",
            ["StardewValley.Locations.FarmHouse::setMapForUpgradeLevel"],
        ),
        "182": ("Geode Crusher", "special-order", ["#Clint", "#ClintReward"]),
        "231": ("Solar Panel", "special-order", ["#Caroline", "#carolineSO"]),
        "90": ("Bone Mill", "special-order", ["#Gunther", "#guntherBones"]),
        "Anvil": (
            "Anvil",
            "mastery",
            [
                "StardewValley.Menus.MasteryTrackerMenu::claimReward",
                "StardewValley.Farmer::GetUnmodifiedSkillLevel",
            ],
        ),
        "HeavyFurnace": (
            "Heavy Furnace",
            "mastery",
            [
                "StardewValley.Menus.MasteryTrackerMenu::claimReward",
                "StardewValley.Farmer::GetUnmodifiedSkillLevel",
            ],
        ),
        "254": (
            "Ostrich Incubator",
            "event",
            [
                "#FieldOfficeFinale",
                "StardewValley.Locations.IslandFieldOffice::_StartFinaleEvent",
            ],
        ),
    }
    assert set(expected) | {"211"} <= set(devices)
    for identity, (recipe_id, kind, selectors) in expected.items():
        device = devices[identity]
        assert (
            device["craftingStatus"] == "recipe"
            and device["acquisition"]["coverage"] == "known"
        )
        assert device["acquisition"]["channels"]
        recipe = next(
            recipe for recipe in device["recipes"] if recipe["id"] == recipe_id
        )
        unlock = recipe["unlock"]
        assert unlock["kind"] == kind and unlock["native"] in ("l 2", "null")
        assert unlock["label"] and unlock["sourceRefs"]
        for selector in selectors:
            assert any(selector in ref for ref in unlock["sourceRefs"]), (
                identity,
                selector,
            )
    chipper = devices["211"]
    assert chipper["acquisition"]["coverage"] == "known"
    offer = next(
        offer
        for offer in chipper["offers"]
        if offer["shopId"] == "Carpenter" and not offer["recipe"]
    )
    assert offer["nativePrice"] == -1
    assert offer["cost"] == {
        "currencyId": 0,
        "amount": 1000,
        "itemId": None,
        "itemLabel": None,
    }
    assert any(
        "StardewValley.Internal.ShopBuilder::GetBasePrice" in ref
        for ref in offer["sourceRefs"]
    )
    assert any("salePrice" in ref for ref in offer["sourceRefs"])
    assert any(
        channel["kind"] == "purchase"
        and channel["shopId"] == "Carpenter"
        and channel["cost"] == offer["cost"]
        for channel in chipper["acquisition"]["channels"]
    )


def check_scene_objects(objects, cooking, rows):
    """Independently join native Object rules, not display words or Type alone."""
    special = {"590": "artifact-spot", "SeedSpot": "seed-spot", "PotOfGold": "gold-pot"}
    world = set()
    for item in cooking["ingredientItems"]:
        native = item["id"][3:]
        raw = objects[native]
        expected = special.get(native)
        if expected is None and raw.get("Category") == -999:
            name = raw.get("Name")
            expected = (
                "stone-node"
                if name == "Stone"
                else "twig"
                if name == "Twig"
                else "weed"
                if isinstance(name, str) and "weeds" in name.casefold()
                else "unverified-litter"
            )
        if expected is None and raw.get("Type") == "Litter":
            expected = "unverified-litter"
        if native == "Cornucopia_SeaSaltRock":
            expected = "stone-node"
        scene = item["sceneObject"]
        row = rows[("item", item["id"])]
        if expected is None:
            assert scene is None and row["itemRole"] == "inventory-object"
            continue
        world.add(item["id"])
        assert scene["kind"] == expected and scene["ruleId"] and scene["sourceRefs"]
        assert row["itemRole"] == "world-object" and row["rowPolicy"] == "main"
        assert row["classification"]["primaryId"] == "world-object"
        assert {"world-object", "scene:" + expected} <= set(
            row["classification"]["roleIds"]
        )
        assert row["descriptor"]["brief"] == scene["brief"]
        acquisition = row["acquisitionSummary"]
        assert acquisition["semantic"] == "appear"
        # The current captured generation rules cover the other scene IDs;
        # these nine definitions still have no verified appearance consumer.
        known = native not in {"0", "75", "76", "77", "452", "750", "792", "793", "794"}
        assert acquisition["methodIds"] == (["spawn"] if known else [])
        assert acquisition["coverage"] == ("known" if known else "not-assessed")
        assert acquisition["factsStatus"] == ("positive" if known else "unrecorded")
        assert acquisition["summary"] == scene["appearance"]["summary"]
        if native in special:
            expected_name = {
                "590": "古物点",
                "SeedSpot": "种子点",
                "PotOfGold": "金币罐",
            }[native]
            assert item["name"] == row["descriptor"]["item"]["name"] == expected_name
            assert item["description"] == scene["brief"]
        if native == "Cornucopia_SeaSaltRock":
            assert item["name"] == "岩盐矿点"
            assert item["description"] == "可用镐开采的场景岩盐矿点，可获得海盐。"
            assert any(
                "Data/TriggerActions#Cornucopia_SeaSaltRock_Spawn" in ref
                for ref in scene["sourceRefs"]
            )
            assert "3次独立的5%" in acquisition["summary"]
    return world


def check_descriptions(
    ledger,
    rows,
    objects,
    cooking,
    combat,
    animals,
    fish,
    plants,
    equipment,
    views,
    plant_sources,
    skills,
):
    """Independent joins against native fields and positive owner records.

    Does not call the inventory projector or use a facet/Chinese label as oracle.
    """
    ordinary = {item["id"]: item for item in cooking["ingredientItems"]}
    for identity, item in ordinary.items():
        raw = objects[identity[3:]]
        assert item["nativeType"] == raw.get("Type")
        assert item["nativeCategory"] == raw.get("Category")
        row = rows[("item", identity)]
        assert row["rowPolicy"] == "main" and row["canonicalEntityKey"] == [
            "item",
            identity,
        ]
        assert row["unifiedSummaryStatus"] == "ready"
        classification = row["classification"]
        assert classification["nativeType"] == raw.get("Type")
        assert classification["nativeCategory"] == raw.get("Category")
        assert classification["primaryId"] and classification["ruleId"]
    for item in combat["items"]:
        row = rows[("item", item["id"])]
        assert row["unifiedSummaryStatus"] == "ready" and row["rowPolicy"] == "main"
        assert any(claim["owner"] == "combat" for claim in row["descriptorClaims"])
    for key, row in rows.items():
        descriptor, claims = row["descriptor"], row["descriptorClaims"]
        if descriptor is None:
            assert row["unifiedSummaryStatus"] == "unavailable" and not claims
            assert row["classification"] is None and row["acquisitionSummary"] is None
            assert row["coreFacts"] == "unassessed"
        else:
            check_summary(descriptor)
            assert descriptor["nativeReference"] == {"kind": key[0], "id": key[1]}
            assert descriptor["item"]["id"] == key[1]
            assert (
                descriptor["item"]["contentPack"]
                == row["contentOwnership"]["contentPackId"]
            )
            assert row["classification"] == descriptor["classification"]
            classification = descriptor["classification"]
            assert set(classification) == {
                "primaryId",
                "tagIds",
                "roleIds",
                "nativeType",
                "nativeCategory",
                "ruleId",
            }
            assert isinstance(classification["roleIds"], list) and len(
                set(classification["roleIds"])
            ) == len(classification["roleIds"])
            assert set(classification["roleIds"]) <= set(classification["tagIds"])
            assert set(classification["roleIds"]) == set().union(
                *(set(claim["classification"]["roleIds"]) for claim in claims)
            )
            assert row["acquisitionSummary"] == descriptor["acquisition"]
            assert row["coreFacts"] == descriptor["coreFacts"]
            assert descriptor["coreFacts"] in ("basic", "domain", "unassessed")
            assert descriptor["evidenceSelectors"]
            acquisition_claims = (
                [
                    claim
                    for claim in claims
                    if claim["acquisition"]["semantic"] == "appear"
                ]
                if "world-object" in descriptor["classification"]["roleIds"]
                else claims
            )
            methods = set().union(
                *(
                    set(claim["acquisition"]["methodIds"])
                    for claim in acquisition_claims
                )
            )
            assert set(descriptor["acquisition"]["methodIds"]) == methods
            acquisition = descriptor["acquisition"]
            assert acquisition["factsStatus"] == (
                "positive"
                if methods
                else "not-applicable"
                if acquisition["semantic"] == "not-applicable"
                else "unrecorded"
            )
            assert acquisition["coverage"] != "known" or methods
            assert row["acquisitionCoverage"] == acquisition["coverage"]
            for claim in claims:
                check_summary(claim)
                assert claim["nativeReference"] == descriptor["nativeReference"]
                assert claim["item"]["contentPack"] == descriptor["item"]["contentPack"]
            authoritative_owner = (
                {
                    "animal": "animals",
                    "building": "processing",
                    "plant": "planting",
                    "fishing-site": "fish",
                    "profession": "professions",
                    "combat-monster": "combat",
                    "combat-location": "combat",
                    "combat-operation": "combat",
                    "combat-skill": "combat",
                }[key[0]]
                if key[0] != "item"
                else "cooking"
                if key[1].startswith("(O)")
                else "processing"
                if key[1].startswith("(BC)")
                and any(claim["owner"] == "processing" for claim in claims)
                else "combat"
            )
            preferred = next(
                (claim for claim in claims if claim["owner"] == authoritative_owner),
                None,
            )
            if preferred is not None:
                assert descriptor["item"] == preferred["item"], (
                    "Authoritative native metadata",
                    key,
                )
                assert descriptor["brief"] == preferred["brief"], (
                    "Authoritative brief",
                    key,
                )
        if key[0] == "plant":
            assert row["rowPolicy"] == "linked-fact"
            assert row["canonicalEntityKey"] == ["item", "(O)" + key[1]]
        elif descriptor:
            assert row["rowPolicy"] == "main" and row["canonicalEntityKey"] == list(key)
        else:
            assert (
                row["rowPolicy"] == "unresolved" and row["canonicalEntityKey"] is None
            )
    assert ledger["summary"]["rowPolicy"] == dict(
        Counter(row["rowPolicy"] for row in rows.values())
    )
    assert ledger["summary"]["summaryStatus"] == dict(
        Counter(row["unifiedSummaryStatus"] for row in rows.values())
    )
    for plant in plants:
        native = plant["nativeSeedId"]
        relation = next(
            value
            for value in rows[("plant", native)]["relations"]
            if value["plantingId"] == plant["seed"]
        )
        assert set(relation["itemIds"]) == {"(O)" + value for value in plant["yields"]}
        fact = views["plants"][plant["seed"]]
        assert (
            fact["nativeSeedId"] == native
            and fact["harvestRuleId"] == plant["harvestRuleId"]
        )
        assert (
            fact["kindLabel"] == plant["kind"]
            and isinstance(fact["kindLabel"], str)
            and fact["kindLabel"].strip()
        )
        if plant["harvestRuleId"] == "normal":
            assert (
                rows[("plant", native)]["descriptor"]["brief"]
                == fact["kindLabel"] + "；种苗：" + fact["seedItem"]["name"] + "。"
            )
        seed_item = views["plants"][plant["seed"]]["seedItem"]
        assert set(seed_item) == {"id", "name", "description", "contentPack"}
        assert seed_item["id"] == "(O)" + native
        assert seed_item["contentPack"] == ordinary[seed_item["id"]]["contentPack"]
        source = plant_sources[plant["seed"]]
        assert source["coverage"] in ("known", "partial", "unknown", "not-assessed")
        assert set(source["methodIds"]) <= {
            "purchase",
            "crafting",
            "machine",
            "fishing",
            "forage",
            "drop",
            "event",
        }
        assert source["coverage"] != "known" or source["methodIds"]
        claims = rows[("item", seed_item["id"])]["descriptorClaims"]
        planting = next(claim for claim in claims if claim["owner"] == "planting")
        assert set(source["methodIds"]) <= set(planting["acquisition"]["methodIds"])
    for device in equipment["devices"]:
        native = (
            ("item", "(BC)" + device["id"])
            if device["kind"] == "machine"
            else ("building", device["construction"]["buildingId"])
        )
        row = rows[native]
        assert row["descriptor"]["detailReference"] == {
            "kind": "processing-device",
            "id": device["id"],
        }
        assert row["canonicalEntityKey"] == list(native)
        assert (
            row["acquisitionSummary"]["coverage"] == device["acquisition"]["coverage"]
        )
    for key, row in rows.items():
        if key[0] == "fishing-site":
            assert row["descriptor"]["detailReference"] == {
                "kind": "fishing-site",
                "id": key[1],
            }
            assert row["detailAccess"] == "common" and row["bridgeStatus"] == "ready"
            assert row["acquisitionSummary"]["semantic"] == "enter"
    assert len(skills) == 5 and {skill["nativeSkillId"] for skill in skills} == set(
        range(5)
    )
    expected_professions = {}
    for skill in skills:
        assert type(skill["nativeSkillId"]) is int
        for branch in skill["branches"]:
            expected_professions[branch["id"]] = {
                "skillCode": skill["id"],
                "nativeSkillId": skill["nativeSkillId"],
                "level": 5,
                "parentProfessionId": None,
            }
            for identity, _ in branch["children"]:
                expected_professions[identity] = {
                    "skillCode": skill["id"],
                    "nativeSkillId": skill["nativeSkillId"],
                    "level": 10,
                    "parentProfessionId": branch["id"],
                }
    assert set(expected_professions) == {str(identity) for identity in range(30)}
    for identity, native in expected_professions.items():
        row = rows[("profession", identity)]
        assert (
            row["rowPolicy"] == "main"
            and row["detailAccess"] == "common"
            and row["bridgeStatus"] == "ready"
        )
        assert row["descriptor"]["detailReference"] == {
            "kind": "profession",
            "id": identity,
        }
        assert row["descriptor"]["classification"]["primaryId"] == "profession"
        assert row["acquisitionSummary"]["semantic"] == "learn" and row[
            "acquisitionSummary"
        ]["methodIds"] == ["level"]
        assert row["acquisitionSummary"]["coverage"] == "known"
        assert {"kind": "skill-reference", **native} in row["relations"]
    check_monster_appearance(rows, combat)
    assert ("item", "(BC)Mill") not in rows
    # Independent witnesses for the distinction between ledger presence,
    # positive native acquisition facts and an intentional retired detail table.
    cow = next(
        (animal for animal in animals["animals"] if animal["id"] == "White Cow"), None
    )
    if cow:
        assert cow["buy"] > 0 and cow["acquisition"]["requiredBuildingId"] == "Barn"
        assert (
            "purchase"
            in rows[("animal", "White Cow")]["acquisitionSummary"]["methodIds"]
        )
    for native in ("(O)110",):
        item = next((item for item in combat["items"] if item["id"] == native), None)
        if (
            item
            and not item["acquisitions"]
            and not cooking["ingredientSources"].get(native)
        ):
            assert not any(
                roll.get("itemId") == native
                for rule in combat["drops"]
                for roll in rule["rolls"]
            )
            assert not any(
                value.get("itemId") == native
                for operation in combat["operations"]
                for value in operation["results"]
            )
            assert not any(
                reward.get("rewardItemId") == native
                for reward in combat["slayerRewards"]
            )
            own = next(
                value
                for value in cooking["itemFacts"]["items"]
                if value["id"] == native
            )
            spot = next(
                value
                for value in own["effects"]
                if value["id"] == "game.Object.artifact-spot-candidates"
            )
            assert any(
                value["id"] == "locations" and value["value"] == "鹈鹕镇"
                for value in spot["facts"]
            )
            assert "evidence:game.game-location#digUpArtifactSpot" in spot["sourceRefs"]
            assert "other" in rows[("item", native)]["acquisitionSummary"]["methodIds"]
            assert (
                rows[("item", native)]["acquisitionSummary"]["factsStatus"]
                == "positive"
            )
    for fish_row in fish:
        if fish_row["habitats"]:
            assert (
                "fishing"
                in rows[("item", "(O)" + fish_row["id"])]["acquisitionSummary"][
                    "methodIds"
                ]
            )


if __name__ == "__main__":
    main()
