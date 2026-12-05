"""Maintenance ledger contracts, using explicit small facts without game files."""

import json
import sys
import unittest
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tools/checks"))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tests/integration"))
from check_entity_coverage_inventory import (
    check_descriptions,
    check_device_learning_repairs,
    check_inventory_header,
    check_monster_appearance,
    check_scene_objects,
    check_summary,
)
from entity_coverage_inventory import (
    UNRESOLVED_CATEGORIES,
    audit_profile_data,
    cross_profile,
    professions_from_skills,
    validate_acceptance,
    validate_descriptor,
    validate_profile,
)
from stardew_guide.build.handbook_payload import pack_profiles, render_templates
from test_handbook_pool import fixture as handbook_fixture

WORK = Path(__file__).resolve().parents[2]


def skills():
    return [
        {
            "id": code,
            "nativeSkillId": native,
            "branches": [
                {
                    "id": str(index * 6 + branch * 3),
                    "name": "同名职业",
                    "children": [
                        [str(index * 6 + branch * 3 + child), "同名职业"]
                        for child in (1, 2)
                    ],
                }
                for branch in (0, 1)
            ],
        }
        for index, (code, native) in enumerate(
            (
                ("farming", 0),
                ("foraging", 2),
                ("fishing", 1),
                ("mining", 3),
                ("combat", 4),
            )
        )
    ]


def facts():
    device = {
        "id": "127",
        "kind": "machine",
        "name": "设备",
        "contentPack": "V",
        "description": "",
        "craftingStatus": "not-craftable",
        "recipes": [],
        "offers": [],
        "construction": None,
        "acquisition": {
            "coverage": "known",
            "summary": "交互购买",
            "channels": [{"id": "ClubSeller", "kind": "interaction"}],
        },
    }
    return {
        "extracted": {
            "objects": {
                "A": {"Type": "Arch", "Category": 0},
                "holder": {"Type": "Basic", "Category": 0},
            }
        },
        "cooking-data": {
            "ingredientItems": [
                {
                    "id": "(O)A",
                    "name": "同名物品",
                    "contentPack": "V",
                    "description": "",
                    "nativeType": "Arch",
                    "nativeCategory": 0,
                    "sceneObject": None,
                }
            ],
            "internalItems": [
                {
                    "id": "(O)holder",
                    "contentPack": "EMC",
                    "kind": "technical-placeholder",
                    "sourceRefs": ["native/holder"],
                }
            ],
            "ingredientSources": {"(O)A": []},
            "items": [],
            "detailItems": [],
            "recipes": [],
            "unlocks": [],
            "acquisition": [],
        },
        "combat-data": {
            "items": [
                {
                    "id": "(O)A",
                    "name": "同名物品",
                    "pack": "V",
                    "nativeType": "O",
                    "description": "",
                    "acquisitions": [],
                }
            ],
            "equipment": [],
            "monsters": [],
            "locations": [],
            "operations": [],
            "skills": [],
            "spawns": [],
            "drops": [],
            "slayerRewards": [],
        },
        "animal-data": {
            "products": [],
            "animals": [{"id": "Cow", "name": "动物", "contentPack": "V"}],
        },
        "crop-page-model": {
            "visiblePlants": [
                {
                    "seed": seed,
                    "nativeSeedId": "Cornucopia_MungBeans",
                    "harvestRuleId": "normal"
                    if seed == "Cornucopia_MungBeans"
                    else "early-harvest",
                    "name": "植物",
                    "kind": "作物",
                    "pack": "V",
                    "kindId": "crop",
                    "yields": ["A"],
                }
                for seed in ("Cornucopia_MungBeans", "Cornucopia_MungBeans__early")
            ],
        },
        "fish-prices": [],
        "fishing-sites-data": {"sites": []},
        "profile-bundle": {
            "contentPacks": [],
            "assemblies": {
                "processing": {
                    "inputs": {
                        "data:processing-equipment-data": {
                            "kind": "data",
                            "text": json.dumps(
                                {"profile": "modded", "devices": [device]}
                            ),
                        }
                    }
                }
            },
        },
    }


def descriptor(
    kind,
    identity,
    *,
    owner="cooking",
    pack="V",
    methods=(),
    coverage="unknown",
    target=None,
):
    return {
        "status": "ready",
        "owner": owner,
        "nativeReference": {"kind": kind, "id": identity},
        "item": {
            "id": identity,
            "name": "同名物品",
            "description": "",
            "contentPack": pack,
            "sourceLabel": "展示归属",
        },
        "brief": "明确的简要资料。",
        "detailReference": target,
        "classification": {
            "primaryId": "ordinary-object",
            "tagIds": ["ordinary-object"],
            "roleIds": [],
            "nativeType": None,
            "nativeCategory": None,
            "ruleId": "fixture-rule",
        },
        "acquisition": {
            "semantic": "acquire",
            "methodIds": list(methods),
            "factsStatus": "positive" if methods else "unrecorded",
            "coverage": coverage,
            "summary": "当前资料未收录获取途径。"
            if not methods
            else "已有明确获取途径。",
        },
        "coreFacts": "basic",
        "evidenceSelectors": ["fixture:native/" + identity],
    }


def descriptions(data):
    records = {}

    def add(value):
        key = (value["nativeReference"]["kind"], value["nativeReference"]["id"])
        records.setdefault(key, {"entityKey": list(key), "claims": []})[
            "claims"
        ].append(value)

    for row in data["cooking-data"]["ingredientItems"]:
        value = descriptor(
            "item", row["id"], pack=row["contentPack"], target={"id": row["id"]}
        )
        raw = data["extracted"]["objects"][row["id"][3:]]
        value["classification"]["nativeType"] = raw.get("Type")
        value["classification"]["nativeCategory"] = raw.get("Category")
        if row["sceneObject"] is not None:
            scene = row["sceneObject"]
            value["brief"] = scene["brief"]
            value["classification"].update(
                primaryId="world-object",
                tagIds=["scene:" + scene["kind"], "world-object"],
                roleIds=["scene:" + scene["kind"], "world-object"],
            )
            value["acquisition"] = {
                "semantic": "appear",
                **scene["appearance"],
                "factsStatus": "positive"
                if scene["appearance"]["methodIds"]
                else "unrecorded",
            }
        add(value)
    for row in data["combat-data"]["items"]:
        add(
            descriptor(
                "item",
                row["id"],
                owner="combat",
                pack=row["pack"],
                target={"id": row["id"]},
            )
        )
    for row in data["animal-data"]["animals"]:
        add(
            descriptor(
                "animal",
                row["id"],
                owner="animals",
                target={"kind": "animal", "id": row["id"]},
            )
        )
    for row in data["fishing-sites-data"]["sites"]:
        value = descriptor(
            "fishing-site",
            row["id"],
            owner="fish",
            coverage="not-assessed",
            target={"kind": "fishing-site", "id": row["id"]},
        )
        value["classification"].update(
            primaryId="fishing-site", tagIds=["fishing-site"], roleIds=["fishing-site"]
        )
        value["acquisition"]["semantic"] = "enter"
        value["coreFacts"] = "domain"
        add(value)
    for row in data["combat-data"]["monsters"]:
        positive = any(
            row["id"] in rule["monsterIds"]
            or any(choice["monsterId"] == row["id"] for choice in rule["choices"])
            for rule in data["combat-data"]["spawns"]
        )
        value = descriptor(
            "combat-monster",
            row["id"],
            owner="combat",
            methods=("spawn",) if positive else (),
            coverage="known" if positive else "unknown",
            target={"kind": "combat-monster", "id": row["id"]},
        )
        value["acquisition"]["semantic"] = "appear"
        add(value)
    professions, _ = professions_from_skills(skills())
    for row in professions:
        value = descriptor(
            "profession",
            row["id"],
            owner="professions",
            methods=("level",),
            coverage="known",
            target={"kind": "profession", "id": row["id"]},
        )
        value["classification"].update(
            primaryId="profession", tagIds=["profession"], roleIds=["profession"]
        )
        value["acquisition"]["semantic"] = "learn"
        value["coreFacts"] = "domain"
        add(value)
    slot = data["profile-bundle"]["assemblies"]["processing"]["inputs"][
        "data:processing-equipment-data"
    ]
    for row in json.loads(slot["text"])["devices"]:
        kind, identity = (
            ("item", "(BC)" + row["id"])
            if row["kind"] == "machine"
            else ("building", row["construction"]["buildingId"])
        )
        add(
            descriptor(
                kind,
                identity,
                owner="processing",
                methods=("purchase",),
                coverage=row["acquisition"]["coverage"],
                target={"kind": "processing-device", "id": row["id"]},
            )
        )
    for row in records.values():
        row["combined"] = deepcopy(row["claims"][0])
        row["combined"]["owner"] = "combined"
    return {
        "schemaVersion": 1,
        "records": list(records.values()),
        "unavailable": [],
        "resourceIdentities": ["web/pc/features/items/descriptor.js"],
    }


def project(data=None, projection=None):
    data = data or facts()
    professions, codes = professions_from_skills(skills())
    return audit_profile_data(
        data, "modded", professions, codes, projection or descriptions(data)
    )


def entity(result, kind, native):
    return next(row for row in result["entities"] if row["entityKey"] == [kind, native])


class EntityCoverageInventory(unittest.TestCase):
    def test_current_inventory_header_rejects_previous_structure(self):
        check_inventory_header({"schemaVersion": 4, "validationStatus": "passed"})
        for version in [None, True, 3, 4.0, "4"]:
            with self.subTest(version=version), self.assertRaises(AssertionError):
                check_inventory_header(
                    {"schemaVersion": version, "validationStatus": "passed"}
                )

    def test_same_native_item_merges_domains_without_merging_plant_or_modes(self):
        result = project()
        validate_profile(result)
        row = entity(result, "item", "(O)A")
        self.assertEqual(
            set(row["collections"]),
            {"ordinary-objects", "combat-items", "crop-harvest-items"},
        )
        self.assertEqual(result["collections"]["plant-definitions"]["count"], 1)
        self.assertEqual(result["nonEntityRecords"]["plantingFacts"]["records"], 2)
        self.assertEqual(
            result["nonEntityRecords"]["plantingFacts"]["derivedRecords"][0]["ruleId"],
            "early-harvest",
        )

    def test_explicit_native_seed_and_rule_replace_suffix_recovery(self):
        data = facts()
        data["crop-page-model"]["visiblePlants"].append(
            {
                "seed": "opaque-normal-row",
                "nativeSeedId": "actual__early",
                "harvestRuleId": "normal",
                "name": "同名植物",
                "kind": "作物",
                "pack": "V",
                "kindId": "crop",
                "yields": ["A"],
            }
        )
        result = project(data)
        self.assertEqual(
            entity(result, "plant", "actual__early")["nativeId"], "actual__early"
        )
        self.assertEqual(
            len(result["nonEntityRecords"]["plantingFacts"]["derivedRecords"]), 1
        )
        for field in ("nativeSeedId", "harvestRuleId"):
            damaged = facts()
            del damaged["crop-page-model"]["visiblePlants"][0][field]
            with self.assertRaises(ValueError):
                project(damaged)

    def test_same_name_different_native_id_remains_two_entities(self):
        data = facts()
        other = deepcopy(data["combat-data"]["items"][0])
        other["id"] = "(O)B"
        data["combat-data"]["items"].append(other)
        result = project(data)
        self.assertEqual(
            entity(result, "item", "(O)A")["names"],
            entity(result, "item", "(O)B")["names"],
        )
        self.assertEqual(result["summary"]["items"], 3)

    def test_animal_and_device_have_common_bridges_but_no_completeness_claim(self):
        result = project()
        for kind, identity in [("animal", "Cow"), ("item", "(BC)127")]:
            row = entity(result, kind, identity)
            self.assertEqual(
                (row["detailAccess"], row["bridgeStatus"]), ("common", "ready")
            )
            self.assertEqual(row["detailCompleteness"], "domain-available")

    def test_positive_acquisition_is_independent_of_craftability(self):
        result = project()
        row = entity(result, "item", "(BC)127")
        self.assertEqual(row["acquisitionCoverage"], "known")
        self.assertEqual(row["details"][0]["craftingStatus"], "not-craftable")
        self.assertEqual(
            result["nonEntityRecords"]["deviceCraftingStatus"], {"not-craftable": 1}
        )
        self.assertEqual(
            result["nonEntityRecords"]["deviceAcquisitionFacts"][0]["acquisition"][
                "channels"
            ][0]["id"],
            "ClubSeller",
        )

    def test_internal_native_objects_are_separate_from_player_and_unknown_owner_sets(
        self,
    ):
        result = project()
        self.assertEqual(
            result["objectCounts"],
            {"raw": 2, "public": 1, "inventory": 1, "world": 0, "internal": 1},
        )
        self.assertEqual(result["internalObjects"][0]["contentPack"], "EMC")
        self.assertNotIn(
            ["item", "(O)holder"], [row["entityKey"] for row in result["entities"]]
        )
        self.assertFalse(result["issues"])
        for axis in ("Type", "Category"):
            self.assertEqual(
                sum(
                    row["count"] for row in result["nativeObjectFacets"][axis].values()
                ),
                2,
            )
        data = facts()
        data["cooking-data"]["ingredientItems"].append(
            {
                "id": "(O)holder",
                "contentPack": "EMC",
                "name": "技术占位",
                "description": "",
                "sceneObject": None,
            }
        )
        with self.assertRaises(AssertionError):
            project(data)

    def test_scene_object_counts_are_separate_without_dropping_native_ids(self):
        data = facts()
        scene = {
            "kind": "stone-node",
            "ruleId": "game.Object.IsBreakableStone",
            "brief": "可用镐破坏的场景石头节点。",
            "appearance": {
                "methodIds": ["spawn"],
                "coverage": "known",
                "summary": "由明确的场景生成规则出现。",
            },
            "sourceRefs": ["evidence:game.object#IsBreakableStone"],
        }
        data["extracted"]["objects"]["343"] = {
            "Name": "Stone",
            "Type": "Litter",
            "Category": -999,
        }
        data["cooking-data"]["ingredientItems"].append(
            {
                "id": "(O)343",
                "name": "场景石头",
                "contentPack": "V",
                "description": "原生场景说明",
                "nativeType": "Litter",
                "nativeCategory": -999,
                "sceneObject": scene,
            }
        )
        result = project(data)
        validate_profile(result)
        rows = {tuple(row["entityKey"]): row for row in result["entities"]}
        self.assertEqual(
            result["objectCounts"],
            {"raw": 3, "public": 2, "inventory": 1, "world": 1, "internal": 1},
        )
        self.assertEqual(
            check_scene_objects(
                data["extracted"]["objects"], data["cooking-data"], rows
            ),
            {"(O)343"},
        )
        self.assertEqual(rows[("item", "(O)343")]["rowPolicy"], "main")
        damaged = deepcopy(rows)
        damaged[("item", "(O)343")]["acquisitionSummary"]["coverage"] = "not-assessed"
        with self.assertRaises(AssertionError):
            check_scene_objects(
                data["extracted"]["objects"], data["cooking-data"], damaged
            )

    def test_owner_disagreement_never_resolves_from_raw_hint(self):
        data = facts()
        data["combat-data"]["items"][0]["pack"] = "AM"
        data["extracted"]["objects"]["A"]["_pack"] = "AM"
        with self.assertRaises(AssertionError):
            project(data)

    def test_current_fact_fields_are_required(self):
        reference = descriptions(facts())
        for target, field in [
            ("cooking-data", "ingredientItems"),
            ("combat-data", "items"),
        ]:
            data = facts()
            data[target][field] = None
            with self.assertRaises(AssertionError):
                project(data, reference)
        data = facts()
        node = data["profile-bundle"]["assemblies"]["processing"]["inputs"][
            "data:processing-equipment-data"
        ]
        equipment = json.loads(node["text"])
        equipment["profile"] = "wrong"
        node["text"] = json.dumps(equipment)
        with self.assertRaises(AssertionError):
            project(data)

    def test_device_known_path_and_crafting_states_cannot_be_fabricated(self):
        for change in ("missing-channel", "false-recipe"):
            data = facts()
            node = data["profile-bundle"]["assemblies"]["processing"]["inputs"][
                "data:processing-equipment-data"
            ]
            equipment = json.loads(node["text"])
            device = equipment["devices"][0]
            if change == "missing-channel":
                device["acquisition"]["channels"] = []
            else:
                device["craftingStatus"] = "recipe"
            node["text"] = json.dumps(equipment)
            with self.assertRaises(AssertionError):
                project(data)

    def test_profiles_overlap_and_vanilla_only_is_not_discarded(self):
        modded = project()
        data = facts()
        data["fishing-sites-data"]["sites"] = [
            {
                "id": "Backwoods|",
                "locationId": "Backwoods",
                "locationAreaId": None,
                "name": "地点",
                "contentPack": "V",
                "entries": [],
            }
        ]
        vanilla = project(data)
        summary = cross_profile({"vanilla": vanilla, "modded": modded})
        self.assertEqual(summary["unionCount"], vanilla["summary"]["entities"])
        self.assertEqual(summary["intersectionCount"], modded["summary"]["entities"])
        self.assertEqual(summary["vanillaOnly"], [["fishing-site", "Backwoods|"]])

    def test_collection_membership_is_validated_both_ways(self):
        result = project()
        result["collections"]["ordinary-objects"]["entityKeys"] = [
            ["item", "(O)missing"]
        ]
        with self.assertRaises(AssertionError):
            validate_profile(result)

    def test_descriptions_keep_native_item_and_device_target_separate(self):
        row = entity(project(), "item", "(BC)127")
        self.assertEqual(row["canonicalEntityKey"], ["item", "(BC)127"])
        self.assertEqual(
            row["descriptor"]["detailReference"],
            {"kind": "processing-device", "id": "127"},
        )
        self.assertEqual(row["unifiedSummaryStatus"], "ready")
        self.assertEqual(row["rowPolicy"], "main")

    def test_plant_definition_links_to_seed_without_early_or_flavor_rows(self):
        data = facts()
        data["extracted"]["objects"]["Cornucopia_MungBeans"] = {
            "Type": "Seed",
            "Category": -74,
        }
        data["cooking-data"]["ingredientItems"].append(
            {
                "id": "(O)Cornucopia_MungBeans",
                "name": "植物",
                "contentPack": "V",
                "description": "",
                "nativeType": "Seed",
                "nativeCategory": -74,
                "sceneObject": None,
            }
        )
        result = project(data)
        row = entity(result, "plant", "Cornucopia_MungBeans")
        self.assertEqual(row["rowPolicy"], "linked-fact")
        self.assertEqual(row["canonicalEntityKey"], ["item", "(O)Cornucopia_MungBeans"])
        self.assertEqual(len(row["relations"]), 2)
        self.assertEqual(sum(r["kind"] == "plant" for r in result["entities"]), 1)

    def test_positive_relations_do_not_require_visible_facet_sections(self):
        data = facts()
        projection = descriptions(data)
        record = next(
            row for row in projection["records"] if row["entityKey"] == ["item", "(O)A"]
        )
        claim = next(row for row in record["claims"] if row["owner"] == "combat")
        claim["acquisition"] = {
            "semantic": "acquire",
            "methodIds": ["drop"],
            "factsStatus": "positive",
            "coverage": "known",
            "summary": "已收录明确掉落来源。",
        }
        record["combined"]["acquisition"] = deepcopy(claim["acquisition"])
        row = entity(project(data, projection), "item", "(O)A")
        self.assertEqual(row["acquisitionSummary"]["methodIds"], ["drop"])
        self.assertEqual(row["acquisitionCoverage"], "known")
        self.assertEqual(row["acquisitionEvidence"][1]["status"], "explicit-empty")

    def test_unrecorded_is_neither_unobtainable_nor_complete(self):
        row = entity(project(), "item", "(O)A")
        self.assertEqual(
            row["acquisitionSummary"],
            {
                "semantic": "acquire",
                "methodIds": [],
                "factsStatus": "unrecorded",
                "coverage": "unknown",
                "summary": "当前资料未收录获取途径。",
            },
        )
        self.assertEqual(row["coreFacts"], "basic")
        self.assertEqual(row["descriptor"]["item"]["description"], "")

    def test_descriptor_rejects_fabricated_status_owner_identity_or_outside_key(self):
        for mutation in ("status", "owner", "identity", "outside", "role"):
            data = facts()
            projection = descriptions(data)
            record = projection["records"][0]
            if mutation == "status":
                record["combined"]["acquisition"]["coverage"] = "known"
            elif mutation == "owner":
                record["combined"]["item"]["contentPack"] = "AM"
            elif mutation == "identity":
                record["combined"]["nativeReference"]["id"] = "(O)other"
            elif mutation == "role":
                record["combined"]["classification"]["roleIds"] = ["fish"]
            else:
                record["entityKey"] = ["item", "(O)outside"]
            with self.assertRaises(AssertionError, msg=mutation):
                project(data, projection)
        value = descriptor("item", "(O)A")
        value["acquisition"]["factsStatus"] = "positive"
        with self.assertRaises(AssertionError):
            validate_descriptor(value)

    def test_independent_checker_rejects_native_field_target_relation_and_status_damage(
        self,
    ):
        data = facts()
        data["extracted"]["objects"]["Cornucopia_MungBeans"] = {
            "Type": "Seed",
            "Category": -74,
        }
        data["cooking-data"]["ingredientItems"].append(
            {
                "id": "(O)Cornucopia_MungBeans",
                "name": "种苗",
                "contentPack": "V",
                "description": "",
                "nativeType": "Seed",
                "nativeCategory": -74,
                "sceneObject": None,
            }
        )
        projection = descriptions(data)
        data["crop-page-model"]["views"] = {
            "plants": {
                plant["seed"]: {
                    "nativeSeedId": plant["nativeSeedId"],
                    "harvestRuleId": plant["harvestRuleId"],
                    "kindLabel": "作物",
                    "seedItem": {"name": "种苗"},
                }
                for plant in data["crop-page-model"]["visiblePlants"]
            }
        }
        plant_claim = descriptor(
            "plant",
            "Cornucopia_MungBeans",
            owner="planting",
            methods=("planting",),
            coverage="known",
            target={"id": "(O)Cornucopia_MungBeans"},
        )
        plant_claim["brief"] = "作物；种苗：种苗。"
        projection["records"].append(
            {
                "entityKey": ["plant", "Cornucopia_MungBeans"],
                "claims": [plant_claim],
                "combined": deepcopy(plant_claim),
            }
        )
        seed_claim = descriptor(
            "item",
            "(O)Cornucopia_MungBeans",
            owner="planting",
            methods=("fishing",),
            coverage="known",
            target={"id": "(O)Cornucopia_MungBeans"},
        )
        seed_record = next(
            row
            for row in projection["records"]
            if row["entityKey"] == ["item", "(O)Cornucopia_MungBeans"]
        )
        seed_record["claims"].append(seed_claim)
        seed_record["combined"]["acquisition"] = deepcopy(seed_claim["acquisition"])
        result = project(data, projection)
        slot = data["profile-bundle"]["assemblies"]["processing"]["inputs"][
            "data:processing-equipment-data"
        ]
        equipment = json.loads(slot["text"])
        views = {
            "plants": {
                plant["seed"]: {
                    "nativeSeedId": plant["nativeSeedId"],
                    "harvestRuleId": plant["harvestRuleId"],
                    "kindLabel": "作物",
                    "seedItem": {
                        "id": "(O)Cornucopia_MungBeans",
                        "name": "种苗",
                        "description": "",
                        "contentPack": "V",
                    },
                }
                for plant in data["crop-page-model"]["visiblePlants"]
            },
        }

        def verify(value):
            rows = {tuple(row["entityKey"]): row for row in value["entities"]}
            check_descriptions(
                value,
                rows,
                data["extracted"]["objects"],
                data["cooking-data"],
                data["combat-data"],
                data["animal-data"],
                [],
                data["crop-page-model"]["visiblePlants"],
                equipment,
                views,
                {
                    plant["seed"]: {"methodIds": ["fishing"], "coverage": "known"}
                    for plant in data["crop-page-model"]["visiblePlants"]
                },
                skills(),
            )

        verify(result)
        broken_projection = deepcopy(projection)
        next(
            row
            for row in broken_projection["records"]
            if row["entityKey"] == ["plant", "Cornucopia_MungBeans"]
        )["combined"]["brief"] = "undefined；种苗：种苗。"
        with self.assertRaises(AssertionError):
            project(data, broken_projection)
        for mutation in ("native", "target", "relation", "status", "metadata", "brief"):
            damaged = deepcopy(result)
            if mutation == "native":
                entity(damaged, "item", "(O)A")["classification"]["nativeCategory"] = -4
            elif mutation == "target":
                entity(damaged, "item", "(BC)127")["descriptor"]["detailReference"][
                    "id"
                ] = "(BC)127"
            elif mutation == "relation":
                entity(damaged, "plant", "Cornucopia_MungBeans")["relations"][0][
                    "itemIds"
                ] = []
            elif mutation == "metadata":
                entity(damaged, "item", "(O)A")["descriptor"]["item"]["name"] = (
                    "非权威来源显示名"
                )
            elif mutation == "brief":
                entity(damaged, "item", "(O)A")["descriptor"]["brief"] = (
                    "另一owner的非权威摘要"
                )
            else:
                entity(damaged, "item", "(O)A")["acquisitionSummary"]["factsStatus"] = (
                    "positive"
                )
            with self.assertRaises(AssertionError, msg=mutation):
                verify(damaged)

    def test_professions_have_common_details_and_explicit_native_skill_mapping(self):
        result = project()
        self.assertEqual(result["collections"]["base-professions"]["count"], 30)
        self.assertEqual(
            result["nonEntityRecords"]["baseSkillConfiguration"]["nativeSkillIds"],
            {row["id"]: row["nativeSkillId"] for row in skills()},
        )
        for identity in range(30):
            row = entity(result, "profession", str(identity))
            self.assertEqual(row["rowPolicy"], "main")
            self.assertEqual(row["detailAccess"], "common")
            self.assertEqual(row["bridgeStatus"], "ready")
            self.assertEqual(
                row["descriptor"]["detailReference"],
                {"kind": "profession", "id": str(identity)},
            )
        self.assertEqual(
            result["nonEntityRecords"]["baseSkillConfiguration"]["contractIds"],
            [row["id"] for row in skills()],
        )
        self.assertEqual(len(UNRESOLVED_CATEGORIES), 20)
        duplicate = skills()
        duplicate[0]["branches"][0]["id"] = "29"
        with self.assertRaises(AssertionError):
            professions_from_skills(duplicate)
        undeclared = skills()
        del undeclared[0]["nativeSkillId"]
        with self.assertRaises(KeyError):
            professions_from_skills(undeclared)
        duplicate_native = skills()
        duplicate_native[0]["nativeSkillId"] = duplicate_native[1]["nativeSkillId"]
        with self.assertRaises(AssertionError):
            professions_from_skills(duplicate_native)

    def test_descriptor_requires_bounded_brief_and_acquisition_summary(self):
        original = descriptor("item", "(O)A")
        validate_descriptor(original)
        check_summary(original)
        for field, value in [
            ("status", "invalid"),
            ("brief", ""),
            ("brief", "x" * 161),
            ("brief", "bad\nbrief"),
        ]:
            damaged = deepcopy(original)
            damaged[field] = value
            for validator in (validate_descriptor, check_summary):
                with self.assertRaises(AssertionError):
                    validator(damaged)
        for summary in ("", "x" * 501, " leading", "bad\nsummary"):
            damaged = deepcopy(original)
            damaged["acquisition"]["summary"] = summary
            for validator in (validate_descriptor, check_summary):
                with self.assertRaises(AssertionError):
                    validator(damaged)
        damaged = deepcopy(original)
        del damaged["brief"]
        with self.assertRaises(AssertionError):
            validate_descriptor(damaged)

    def test_related_targets_are_native_and_reject_item_variant_fields(self):
        for kind, identity in [("fishing-site", "Town|River"), ("profession", "24")]:
            value = descriptor(kind, identity, target={"kind": kind, "id": identity})
            validate_descriptor(value)
            for field, extra in [
                ("quality", 0),
                ("preserve", None),
                ("variantId", "native"),
            ]:
                damaged = deepcopy(value)
                damaged["detailReference"][field] = extra
                with self.assertRaises(AssertionError):
                    validate_descriptor(damaged)
        for kind, identity in [
            ("fishing-site", "Town"),
            ("fishing-site", "|River"),
            ("profession", "00"),
            ("profession", "30"),
        ]:
            with self.assertRaises(AssertionError):
                validate_descriptor(
                    descriptor(kind, identity, target={"kind": kind, "id": identity})
                )

    def test_monster_appearance_uses_native_membership_or_choices_and_keeps_real_unknown(
        self,
    ):
        data = facts()
        data["combat-data"]["monsters"] = [
            {"id": identity, "name": "同名怪物", "pack": "V", "description": ""}
            for identity in ("membership", "choice", "Shadow Guy")
        ]
        data["combat-data"]["spawns"] = [
            {"id": "membership-rule", "monsterIds": ["membership"], "choices": []},
            {
                "id": "choice-rule",
                "monsterIds": [],
                "choices": [{"monsterId": "choice"}],
            },
        ]
        result = project(data)
        rows = {tuple(row["entityKey"]): row for row in result["entities"]}
        check_monster_appearance(rows, data["combat-data"])
        self.assertEqual(
            rows[("combat-monster", "Shadow Guy")]["acquisitionSummary"]["factsStatus"],
            "unrecorded",
        )
        for identity, coverage in [
            ("membership", "unknown"),
            ("choice", "unknown"),
            ("Shadow Guy", "known"),
        ]:
            damaged = deepcopy(rows)
            damaged[("combat-monster", identity)]["descriptorClaims"][0]["acquisition"][
                "coverage"
            ] = coverage
            with self.assertRaises(AssertionError):
                check_monster_appearance(damaged, data["combat-data"])

    def test_device_learning_and_native_quote_need_specific_evidence_not_just_known(
        self,
    ):
        teaching = [
            (
                "13",
                "Furnace",
                "event",
                [
                    "StardewValley.Farmer::OnItemReceived",
                    "992553/t 600 1130/n copperFound",
                ],
            ),
            (
                "163",
                "Cask",
                "house-upgrade",
                ["StardewValley.Locations.FarmHouse::setMapForUpgradeLevel"],
            ),
            ("182", "Geode Crusher", "special-order", ["Clint", "ClintReward"]),
            ("231", "Solar Panel", "special-order", ["Caroline", "carolineSO"]),
            ("90", "Bone Mill", "special-order", ["Gunther", "guntherBones"]),
            (
                "Anvil",
                "Anvil",
                "mastery",
                [
                    "StardewValley.Menus.MasteryTrackerMenu::claimReward",
                    "StardewValley.Farmer::GetUnmodifiedSkillLevel",
                ],
            ),
            (
                "HeavyFurnace",
                "Heavy Furnace",
                "mastery",
                [
                    "StardewValley.Menus.MasteryTrackerMenu::claimReward",
                    "StardewValley.Farmer::GetUnmodifiedSkillLevel",
                ],
            ),
            (
                "254",
                "Ostrich Incubator",
                "event",
                [
                    "FieldOfficeFinale",
                    "StardewValley.Locations.IslandFieldOffice::_StartFinaleEvent",
                ],
            ),
        ]
        devices = [
            {
                "id": identity,
                "craftingStatus": "recipe",
                "acquisition": {
                    "coverage": "known",
                    "channels": [{"kind": "crafting"}],
                },
                "recipes": [
                    {
                        "id": recipe,
                        "unlock": {
                            "kind": kind,
                            "native": "l 2" if identity == "13" else "null",
                            "label": "明确原生学习条件",
                            "sourceRefs": [
                                "native-evidence#" + selector for selector in selectors
                            ],
                        },
                    }
                ],
            }
            for identity, recipe, kind, selectors in teaching
        ]
        cost = {"currencyId": 0, "amount": 1000, "itemId": None, "itemLabel": None}
        devices.append(
            {
                "id": "211",
                "acquisition": {
                    "coverage": "known",
                    "channels": [
                        {
                            "kind": "purchase",
                            "shopId": "Carpenter",
                            "cost": deepcopy(cost),
                        }
                    ],
                },
                "offers": [
                    {
                        "shopId": "Carpenter",
                        "recipe": False,
                        "nativePrice": -1,
                        "cost": deepcopy(cost),
                        "sourceRefs": [
                            "native-evidence#StardewValley.Internal.ShopBuilder::GetBasePrice",
                            "game.object#salePrice",
                        ],
                    }
                ],
            }
        )
        equipment = {"devices": devices}
        check_device_learning_repairs(equipment)
        for change in (
            "unknown",
            "missing-witness",
            "wrong-kind",
            "wrong-quote",
            "wrong-channel",
        ):
            damaged = deepcopy(equipment)
            if change == "unknown":
                damaged["devices"][0]["acquisition"]["coverage"] = "partial"
            elif change == "missing-witness":
                damaged["devices"][0]["recipes"][0]["unlock"]["sourceRefs"] = []
            elif change == "wrong-kind":
                damaged["devices"][1]["recipes"][0]["unlock"]["kind"] = "default"
            elif change == "wrong-quote":
                damaged["devices"][-1]["offers"][0]["cost"]["amount"] = 6000
            else:
                damaged["devices"][-1]["acquisition"]["channels"][0]["cost"][
                    "amount"
                ] = None
            with self.assertRaises(AssertionError, msg=change):
                check_device_learning_repairs(damaged)

    def test_accepted_delivery_binds_formal_index_to_direct_profile_bundles(self):
        profiles = handbook_fixture()
        payload = json.dumps(pack_profiles(profiles), ensure_ascii=False)
        formal = (
            '<script id="app-payload" type="application/json">'
            + payload
            + "</script>"
            + render_templates(profiles)
        ).encode("utf8")
        with TemporaryDirectory() as directory:
            root = Path(directory)
            build = root / ".build/pc/current"
            index = root / "index.html"
            index.write_bytes(formal)
            for profile, bundle in profiles.items():
                path = build / profile / "work/profile-bundle.json"
                path.parent.mkdir(parents=True)
                path.write_text(json.dumps(bundle, ensure_ascii=False), "utf8")
            receipt = {
                "status": "passed",
                "buildRoot": str(build),
                "index": str(index),
                "indexBytes": len(formal),
                "readbackAllBytesEqual": True,
                "authorityIndexLast": True,
            }

            self.assertEqual(
                validate_acceptance(receipt, build, index, root=root),
                (profiles, len(formal)),
            )
            for patch in (
                {"status": "running"},
                {"buildRoot": str(build / "other")},
                {"index": str(root / "candidate.html")},
                {"indexBytes": len(formal) - 1},
                {"readbackAllBytesEqual": False},
                {"authorityIndexLast": False},
            ):
                with self.subTest(patch=patch), self.assertRaises(AssertionError):
                    validate_acceptance({**receipt, **patch}, build, index, root=root)

            index.write_bytes(formal.replace(b"vanilla/fish", b"vanilla/bird"))
            with self.assertRaisesRegex(AssertionError, "generated page source"):
                validate_acceptance(receipt, build, index, root=root)
            index.write_bytes(formal)

            damaged = deepcopy(profiles["modded"])
            damaged["assemblies"]["fish"]["inputs"]["data:fixture"]["text"] = (
                "modded/bird"
            )
            damaged["pages"]["fish"] = damaged["pages"]["fish"].replace(
                "modded/fish", "modded/bird"
            )
            path = build / "modded/work/profile-bundle.json"
            path.write_text(json.dumps(damaged, ensure_ascii=False), "utf8")
            with self.assertRaisesRegex(AssertionError, "generated page source"):
                validate_acceptance(receipt, build, index, root=root)


if __name__ == "__main__":
    unittest.main()
