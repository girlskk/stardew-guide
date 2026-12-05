"""Read accepted explicit models into a maintenance-only entity coverage ledger.

An accepted handbook binds the declared build profiles. The ledger projects
their explicit model facts and public light domain descriptions.
"""

import argparse
import json
import re
import subprocess
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

from stardew_guide.build.validation import validate_handbook_profiles
from stardew_guide.domain.crops.returns import require_plant_identity

ROOT = Path(__file__).resolve().parents[2]
PROFILES = ("vanilla", "modded")
UNRESOLVED_CATEGORIES = (
    ("tools.full", "完整工具", "部分Mod工具已在item中，普通工具全集未建立"),
    (
        "big-craftables.non-production",
        "非生产大型物件",
        "现有生产设备目录不代表箱子、装饰等全集",
    ),
    ("furniture.full", "家具", "当前没有F命名空间实体目录，M假人不冒充全家具"),
    ("buildings.full", "建筑与升级", "仅Mill实体及动物住房引用"),
    ("animals.pets-mounts", "宠物与坐骑", "未建立独立可枚举实体目录"),
    ("world.locations", "全地点与地图", "已有战斗区域与钓点，不是全地图目录"),
    ("world.npcs", "NPC", "获取条件中的人物引用不等于人物实体目录"),
    ("world.shops", "商店", "商品与货位记录不是完整商店百科"),
    ("world.festivals", "节日", "日期或商店条件引用不是完整节日目录"),
    ("world.events", "事件与剧情", "全局已解锁事件选项不是事件全集"),
    ("world.weather", "天气", "筛选与捕获条件不是独立天气资料目录"),
    ("progress.tasks", "任务与特别订单", "Quest物品和邮件引用不是任务实体"),
    (
        "progress.skills",
        "基础技能百科",
        "五基础技能已有原生映射和职业资料，完整经验与逐级解锁百科仍待补",
    ),
    (
        "progress.collections",
        "收集与捐赠",
        "物品中的古物身份不等于博物馆或收集规则全集",
    ),
    ("progress.bundles", "社区中心与组合", "未建立完整独立目录"),
    ("progress.achievements", "成就", "未建立完整独立目录"),
    (
        "progress.permanent-effects",
        "书籍与永久能力",
        "物品及全局部分开关不等于规则全集",
    ),
    (
        "rules.recipes",
        "完整烹饪与制作配方",
        "当前原生配方定义已附录，跨域全集和主行政策待明确",
    ),
    ("classification.forage", "全部采集物", "Type=Forage不是完整采集物分类依据"),
    (
        "classification.consumables",
        "肥料鱼饵钓具及特殊功能物",
        "基础对象已有，最终产品分类映射仍需审计",
    ),
)


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def unique(values):
    return sorted(set(values))


def audit_profile(build, profile, bundle, professions, skill_codes, descriptions):
    folder = build / profile / "work"
    data = {
        name: read(folder / (name + ".json"))
        for name in (
            "extracted",
            "cooking-data",
            "combat-data",
            "animal-data",
            "crop-page-model",
            "fish-prices",
            "fishing-sites-data",
        )
    }
    data["profile-bundle"] = bundle
    return audit_profile_data(data, profile, professions, skill_codes, descriptions)


def audit_profile_data(data, profile, professions, skill_codes, descriptions):
    """Project explicit accepted facts; no files, domain queries or UI state."""
    assert profile in PROFILES
    bundle = data["profile-bundle"]
    declared = bundle["assemblies"]["processing"]["inputs"][
        "data:processing-equipment-data"
    ]
    assert declared["kind"] == "data"
    equipment = json.loads(declared["text"])
    assert equipment["profile"] == profile and isinstance(equipment["devices"], list)
    devices = equipment["devices"]
    objects = data["extracted"]["objects"]
    cooking, combat = data["cooking-data"], data["combat-data"]
    assert isinstance(cooking.get("ingredientItems"), list)
    assert isinstance(combat.get("items"), list)
    assert isinstance(data["crop-page-model"].get("visiblePlants"), list)
    entities, collections, records = {}, {}, {}

    def observe(
        kind,
        identity,
        name,
        collection,
        selector,
        pack=None,
        description=None,
        description_collected=False,
    ):
        assert isinstance(identity, str) and identity and identity.strip() == identity
        key = json.dumps([kind, identity], ensure_ascii=False, separators=(",", ":"))
        value = entities.setdefault(
            key,
            {
                "entityKey": [kind, identity],
                "kind": kind,
                "nativeId": identity,
                "names": [],
                "collections": [],
                "evidenceSelectors": [],
                "contentOwnershipClaims": [],
                "descriptions": [],
                "details": [],
                "acquisitionEvidence": [],
                "nativeClassification": {},
                "relations": [],
            },
        )
        if name and name not in value["names"]:
            value["names"].append(name)
        if collection not in value["collections"]:
            value["collections"].append(collection)
        value["evidenceSelectors"].append(selector)
        if pack is not None:
            value["contentOwnershipClaims"].append({"selector": selector, "id": pack})
        if description_collected:
            value["descriptions"].append({"selector": selector, "value": description})
        collections.setdefault(collection, set()).add(key)
        return value

    def detail(value, owner, access, level, selector, **extra):
        value["details"].append(
            {
                "owner": owner,
                "access": access,
                "level": level,
                "contract": selector,
                **extra,
            }
        )

    def acquisition(value, owner, status, selector, count=None):
        value["acquisitionEvidence"].append(
            {
                "owner": owner,
                "status": status,
                "selector": selector,
                "recordCount": count,
            }
        )

    def item_id(identity):
        return "(O)" + identity

    internal_items = cooking["internalItems"]
    internal_ids = {row["id"] for row in internal_items}
    assert len(internal_ids) == len(internal_items)
    assert all(
        row["id"].startswith("(O)")
        and row["id"][3:] in objects
        and row["contentPack"]
        and row["kind"] == "technical-placeholder"
        and row["sourceRefs"]
        for row in internal_items
    )
    ingredient_ids = {row["id"] for row in cooking["ingredientItems"]}
    assert len(ingredient_ids) == len(cooking["ingredientItems"])
    assert ingredient_ids == {item_id(identity) for identity in objects} - internal_ids
    assert not internal_ids & {
        row["id"]
        for row in [*cooking["items"], *cooking["detailItems"], *combat["items"]]
    }
    for row in cooking["ingredientItems"]:
        identity = row["id"]
        value = observe(
            "item",
            identity,
            row["name"],
            "ordinary-objects",
            f"cooking-data.json#ingredientItems/id={identity}",
            row["contentPack"],
            row.get("description"),
            "description" in row,
        )
        raw = objects[identity[3:]]
        assert row["nativeType"] == raw.get("Type") and row[
            "nativeCategory"
        ] == raw.get("Category")
        value["nativeClassification"] = {
            "namespace": "O",
            "objectType": raw.get("Type"),
            "objectCategory": raw.get("Category"),
            "rawPackHint": raw.get("_pack"),
        }
        assert "sceneObject" in row
        value["sceneObject"] = row["sceneObject"]
        detail(value, "cooking", "common", "basic", "cooking/application.js:itemFacet")
        if identity in cooking["ingredientSources"]:
            sources = cooking["ingredientSources"][identity]
            acquisition(
                value,
                "cooking-ingredient-sources",
                "present" if sources else "explicit-empty",
                f"cooking-data.json#ingredientSources/{identity}",
                len(sources),
            )
        else:
            acquisition(
                value,
                "cooking-ingredient-sources",
                "not-registered",
                "cooking-data.json#ingredientSources",
            )

    for row in combat["items"]:
        value = observe(
            "item",
            row["id"],
            row["name"],
            "combat-items",
            f"combat-data.json#items/id={row['id']}",
            row["pack"],
            row.get("description"),
            "description" in row,
        )
        value["nativeClassification"].setdefault("namespace", row["nativeType"])
        detail(value, "combat", "common", "basic", "combat/application.js:itemFacet")
        acquisition(
            value,
            "combat-direct",
            "present" if row["acquisitions"] else "explicit-empty",
            f"combat-data.json#items/id={row['id']}/acquisitions",
            len(row["acquisitions"]),
        )
    for field, collection in [
        ("items", "cooking-items"),
        ("detailItems", "cooking-detail-items"),
    ]:
        for row in cooking[field]:
            value = observe(
                "item",
                row["id"],
                row["name"],
                collection,
                f"cooking-data.json#{field}/id={row['id']}",
                row["contentPack"],
            )
            detail(
                value,
                "cooking",
                "common",
                "domain-available",
                "cooking/application.js:itemFacet",
            )
            acquisition(
                value,
                "cooking-production",
                "present"
                if row["recipeIds"] or row["acquisitionIds"]
                else "explicit-empty",
                f"cooking-data.json#{field}/id={row['id']}",
                len(row["recipeIds"]) + len(row["acquisitionIds"]),
            )
    for row in combat["equipment"]:
        value = observe(
            "item",
            row["itemId"],
            row["name"],
            "equipment",
            f"combat-data.json#equipment/id={row['id']}",
            row["pack"],
        )
        value["nativeClassification"]["equipmentCategory"] = row["categoryId"]
        detail(
            value,
            "combat",
            "common",
            "domain-available",
            "combat/application.js:itemFacet",
        )
    for row in data["fish-prices"]:
        value = observe(
            "item",
            item_id(row["id"]),
            row["name"],
            "fish-records",
            f"fish-prices.json#id={row['id']}",
            row["contentPack"],
        )
        detail(
            value, "fish", "common", "domain-available", "fish/application.js:itemFacet"
        )
        acquisition(
            value,
            "fish-capture",
            "present" if row["habitats"] else "explicit-empty",
            f"fish-prices.json#id={row['id']}/habitats",
            len(row["habitats"]),
        )
    animals = data["animal-data"]
    for row in animals["products"]:
        value = observe(
            "item",
            item_id(row["id"]),
            row["name"],
            "animal-products",
            f"animal-data.json#products/id={row['id']}",
            row["contentPack"],
        )
        detail(
            value,
            "animals",
            "common",
            "domain-available",
            "animals/application.js:itemFacet",
        )
        acquisition(
            value,
            "animal-produce",
            "present",
            f"animal-data.json#products/id={row['id']}/animalIds",
            len(row["animalIds"]),
        )
    for row in animals["animals"]:
        value = observe(
            "animal",
            row["id"],
            row["name"],
            "farm-animals",
            f"animal-data.json#animals/id={row['id']}",
            row["contentPack"],
        )
        detail(
            value,
            "animals",
            "common",
            "domain-available",
            "animals/application.js:entityFacet",
            reference={"kind": "animal", "id": row["id"]},
        )
        value["relations"].append(
            {
                "kind": "housing-reference",
                "House": row.get("House"),
                "RequiredBuilding": row.get("RequiredBuilding"),
            }
        )

    plants = data["crop-page-model"]["visiblePlants"]
    native_plants = set()
    for row in plants:
        seed, rule = require_plant_identity(row)
        derived = rule == "early-harvest"
        native_plants.add(seed)
        plant = observe(
            "plant",
            seed,
            row["name"],
            "plant-definitions",
            f"crop-page-model.json#visiblePlants/seed={row['seed']}",
            row["pack"],
        )
        plant["nativeClassification"] = {
            "plantKindId": row["kindId"],
            "nativeSeedItemId": item_id(seed),
        }
        if not plant["details"]:
            detail(
                plant,
                "planting",
                "model-only",
                "domain-available",
                "crops/application.js:detail",
            )
        plant["relations"].append(
            {
                "kind": "harvest-items",
                "plantingId": row["seed"],
                "itemIds": [item_id(output) for output in row["yields"]],
                "derivedRuleId": "early-harvest" if derived else None,
            }
        )
        for output in row["yields"]:
            value = observe(
                "item",
                item_id(output),
                objects[output].get("zh"),
                "crop-harvest-items",
                f"crop-page-model.json#visiblePlants/seed={row['seed']}/yields/{output}",
            )
            detail(
                value,
                "planting",
                "common",
                "domain-available",
                "crops/application.js:itemFacet",
            )
            value["relations"].append(
                {
                    "kind": "planting-fact",
                    "nativeSeedId": seed,
                    "plantingId": row["seed"],
                    "plantKindId": row["kindId"],
                    "derivedRuleId": "early-harvest" if derived else None,
                }
            )
            acquisition(
                value,
                "planting",
                "present",
                f"crop-page-model.json#acquisitions/{row['seed']}",
            )
    records["plantingFacts"] = {
        "records": len(plants),
        "nativeSeedIds": sorted(native_plants),
        "rawRecordKindCounts": dict(Counter(row["kindId"] for row in plants)),
        "derivedRecords": [
            {
                "id": row["seed"],
                "nativeSeedId": row["nativeSeedId"],
                "ruleId": row["harvestRuleId"],
                "evidence": "pipeline/src/stardew_guide/build/stages/compute.py:explicit early=True branch",
            }
            for row in plants
            if row["harvestRuleId"] == "early-harvest"
        ],
        "mainEntityPolicy": (
            "Planting facts are linked to native seed and harvest items; "
            "modes are not new entities."
        ),
    }

    for row in devices:
        if row["kind"] == "machine":
            kind, identity, collection = (
                "item",
                "(BC)" + row["id"],
                "production-machines",
            )
        else:
            assert row["kind"] == "building"
            kind, identity, collection = (
                "building",
                row["construction"]["buildingId"],
                "device-buildings",
            )
        value = observe(
            kind,
            identity,
            row["name"],
            collection,
            f"profile-bundle.json#assemblies/processing/inputs/data:processing-equipment-data/devices/id={row['id']}",
            row["contentPack"],
            row.get("description"),
            "description" in row,
        )
        value["nativeClassification"].update(
            {"namespace": "BC"}
            if kind == "item"
            else {"nativeAsset": "Data/Buildings", "buildingId": identity}
        )
        assert row["craftingStatus"] in ("recipe", "construction", "not-craftable")
        assert row["acquisition"]["coverage"] in ("known", "partial", "unknown")
        assert (row["craftingStatus"] == "recipe") == bool(row["recipes"])
        assert (row["craftingStatus"] == "construction") == bool(row["construction"])
        assert (
            row["acquisition"]["coverage"] != "known" or row["acquisition"]["channels"]
        )
        detail(
            value,
            "processing",
            "common",
            "domain-available",
            "processing/application.js:entityFacet",
            reference={"kind": "processing-device", "id": row["id"]},
            craftingStatus=row["craftingStatus"],
            completenessAssessment="not-inferred-from-dialog-availability",
        )
        acquisition(
            value,
            "processing",
            row["acquisition"]["coverage"],
            f"processing-equipment-data#devices/{row['id']}/acquisition",
            len(row["acquisition"]["channels"]),
        )
    records["deviceCraftingStatus"] = dict(
        Counter(row["craftingStatus"] for row in devices)
    )
    records["deviceAcquisitionCoverage"] = dict(
        Counter(row["acquisition"]["coverage"] for row in devices)
    )
    records["deviceAcquisitionFacts"] = [
        {
            "equipmentId": row["id"],
            "name": row["name"],
            "craftingStatus": row["craftingStatus"],
            "acquisition": row["acquisition"],
            "meaning": (
                "Craftability and positive acquisition coverage are independent; "
                "coverage is not an exhaustive-universe claim."
            ),
        }
        for row in devices
    ]

    for field, kind in [
        ("monsters", "combat-monster"),
        ("locations", "combat-location"),
        ("operations", "combat-operation"),
        ("skills", "combat-skill"),
    ]:
        collections.setdefault(field, set())
        for row in combat[field]:
            value = observe(
                kind,
                row["id"],
                row["name"],
                field,
                f"combat-data.json#{field}/id={row['id']}",
                row["pack"],
                row.get("description"),
                "description" in row,
            )
            detail(
                value,
                "combat",
                "common",
                "domain-available",
                "combat/application.js:entityFacet",
            )
            if field == "monsters":
                spawn_rules = [
                    rule
                    for rule in combat["spawns"]
                    if row["id"] in rule["monsterIds"]
                    or any(
                        choice["monsterId"] == row["id"] for choice in rule["choices"]
                    )
                ]
                acquisition(
                    value,
                    "combat-appearance",
                    "present" if spawn_rules else "explicit-empty",
                    f"combat-data.json#spawns/monsterId={row['id']}",
                    len(spawn_rules),
                )
            elif field == "locations":
                acquisition(
                    value,
                    "combat-entry",
                    "present" if row["entrySourceRefs"] else "unassessed",
                    f"combat-data.json#locations/id={row['id']}/entrySourceRefs",
                    len(row["entrySourceRefs"]),
                )
    for row in data["fishing-sites-data"]["sites"]:
        assert row["id"] == row["locationId"] + "|" + (row["locationAreaId"] or "")
        value = observe(
            "fishing-site",
            row["id"],
            row["name"],
            "fishing-sites",
            f"fishing-sites-data.json#sites/id={row['id']}",
            row["contentPack"],
        )
        value["nativeClassification"] = {
            "locationId": row["locationId"],
            "locationAreaId": row["locationAreaId"],
        }
        detail(
            value,
            "fish",
            "common",
            "domain-available",
            "fish/application.js:entityFacet",
            reference={"kind": "fishing-site", "id": row["id"]},
        )
        acquisition(
            value,
            "fish-capture",
            "present" if row["entries"] else "explicit-empty",
            f"fishing-sites-data.json#sites/id={row['id']}/entries",
            len(row["entries"]),
        )
    for row in professions:
        value = observe(
            "profession",
            row["id"],
            row["name"],
            "base-professions",
            f"contracts/global-conditions.js#profession/{row['id']}",
            "V",
        )
        detail(
            value,
            "professions",
            "common",
            "domain-available",
            "professions/model.js:entityFacet",
            reference={"kind": "profession", "id": row["id"]},
        )
        value["relations"].append(
            {
                "kind": "skill-reference",
                "skillCode": row["skillCode"],
                "nativeSkillId": row["nativeSkillId"],
                "level": row["level"],
                "parentProfessionId": row["parentId"],
            }
        )
    skill_mapping = {row["skillCode"]: row["nativeSkillId"] for row in professions}
    assert set(skill_mapping) == set(skill_codes)
    records["baseSkillConfiguration"] = {
        "contractIds": list(skill_codes),
        "nativeSkillIds": {code: skill_mapping[code] for code in skill_codes},
        "nativeMappingStatus": "declared-native-ids",
        "mainEntityPolicy": (
            "Explicit native skill mappings and profession facts do not "
            "claim a complete skill encyclopaedia."
        ),
    }
    for label, rows in [
        ("cookingRecipes", cooking["recipes"]),
        ("cookingUnlocks", cooking["unlocks"]),
        ("cookingAcquisitions", cooking["acquisition"]),
        ("combatSpawns", combat["spawns"]),
        ("combatDrops", combat["drops"]),
        ("slayerRewards", combat["slayerRewards"]),
    ]:
        records[label] = {
            "count": len(rows),
            "recordIds": [row["id"] for row in rows],
            "mainEntityPolicy": (
                "Definition/rule records are distinct from their item results "
                "and calculated scenarios."
            ),
        }
    records["equipmentCategories"] = dict(
        Counter(row["categoryId"] for row in combat["equipment"])
    )

    issues = []
    known_packs = {"V"} | {row["id"] for row in bundle["contentPacks"]}
    for value in entities.values():
        value["details"] = list(
            {json.dumps(row, sort_keys=True): row for row in value["details"]}.values()
        )
        claims = unique(row["id"] for row in value["contentOwnershipClaims"])
        status = (
            "unassessed"
            if not claims
            else "disagreement"
            if len(claims) > 1
            else "known"
            if claims[0] in known_packs
            else "unknown-specific-mod"
        )
        value["contentOwnership"] = {
            "status": status,
            "contentPackId": claims[0] if status == "known" else None,
        }
        value["detailCompleteness"] = (
            "domain-available"
            if any(row["level"] == "domain-available" for row in value["details"])
            else "scenario-available"
            if any(row["level"] == "scenario-available" for row in value["details"])
            else "basic"
        )
        value["ownerStatus"] = (
            "configuration-only"
            if all(row["access"] == "configuration-only" for row in value["details"])
            else "assigned"
        )
        value["detailAccess"] = (
            "common"
            if any(row["access"] == "common" for row in value["details"])
            else "domain-local"
            if any(row["access"] == "domain-local" for row in value["details"])
            else "model-only"
            if any(row["access"] == "model-only" for row in value["details"])
            else "configuration-only"
        )
        value["bridgeStatus"] = (
            "ready" if value["detailAccess"] == "common" else "missing"
        )
        value["acquisitionCoverage"] = (
            "known"
            if any(row["status"] == "known" for row in value["acquisitionEvidence"])
            else "partial"
            if any(
                row["status"] in ("present", "partial")
                for row in value["acquisitionEvidence"]
            )
            else "unknown"
        )
        value["descriptionStatus"] = (
            "present"
            if any(row["value"] for row in value["descriptions"])
            else "collected-empty"
            if value["descriptions"]
            else "not-collected"
        )
        if status in ("disagreement", "unknown-specific-mod"):
            issues.append(
                {
                    "entityKey": value["entityKey"],
                    "kind": status,
                    "claims": value["contentOwnershipClaims"],
                }
            )
    apply_descriptions(entities, descriptions)
    # This join is deliberately independent of the descriptor producer. A
    # nonempty string alone must not certify a broken plant kind projection.
    for plant in plants:
        native, rule = require_plant_identity(plant)
        if rule != "normal":
            continue
        descriptor = entities[
            json.dumps(["plant", native], ensure_ascii=False, separators=(",", ":"))
        ]["descriptor"]
        if descriptor is not None:
            fact = data["crop-page-model"]["views"]["plants"][plant["seed"]]
            assert fact["nativeSeedId"] == native and fact["harvestRuleId"] == rule
            assert fact["kindLabel"] == plant["kind"]
            assert (
                descriptor["brief"]
                == plant["kind"] + "；种苗：" + fact["seedItem"]["name"] + "。"
            )
    native_facets = {}
    for field in ["Type", "Category"]:
        grouped = {}
        for identity, raw in objects.items():
            grouped.setdefault(str(raw.get(field)), []).append(item_id(identity))
        native_facets[field] = {
            key: {"count": len(ids), "itemIds": sorted(ids)}
            for key, ids in sorted(grouped.items())
        }
    world_ids = {
        row["id"]
        for row in cooking["ingredientItems"]
        if row["sceneObject"] is not None
    }
    for row in entities.values():
        row["itemRole"] = (
            ("world-object" if row["nativeId"] in world_ids else "inventory-object")
            if row["kind"] == "item"
            else None
        )
    return {
        "entities": [entities[key] for key in sorted(entities)],
        "collections": {
            key: {
                "count": len(keys),
                "entityKeys": [json.loads(v) for v in sorted(keys)],
            }
            for key, keys in sorted(collections.items())
        },
        "nativeObjectFacets": native_facets,
        "nonEntityRecords": records,
        "internalObjects": internal_items,
        "objectCounts": {
            "raw": len(objects),
            "public": len(ingredient_ids),
            "inventory": len(ingredient_ids - world_ids),
            "world": len(world_ids),
            "internal": len(internal_ids),
        },
        "issues": issues,
        "summary": {
            "entities": len(entities),
            "items": sum(row["kind"] == "item" for row in entities.values()),
            "itemRoles": dict(
                Counter(
                    row["itemRole"]
                    for row in entities.values()
                    if row["kind"] == "item"
                )
            ),
            "detailAccess": dict(
                Counter(row["detailAccess"] for row in entities.values())
            ),
            "contentOwnership": dict(
                Counter(row["contentOwnership"]["status"] for row in entities.values())
            ),
            "rowPolicy": dict(Counter(row["rowPolicy"] for row in entities.values())),
            "summaryStatus": dict(
                Counter(row["unifiedSummaryStatus"] for row in entities.values())
            ),
            "acquisitionFacts": dict(
                Counter(
                    row["acquisitionSummary"]["factsStatus"]
                    if row["acquisitionSummary"]
                    else "unassessed"
                    for row in entities.values()
                )
            ),
        },
        "descriptionProjection": {
            "schemaVersion": 1,
            "resourceIdentities": descriptions["resourceIdentities"],
            "unavailable": descriptions["unavailable"],
        },
    }


def validate_descriptor(value):
    """Validate the documented output shape independently of the JS producer."""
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

    def concise(text, maximum):
        return (
            isinstance(text, str)
            and bool(text)
            and text == text.strip()
            and len(text.encode("utf-16-le")) // 2 <= maximum
            and not re.search(r"[\x00-\x1f\x7f]", text)
        )

    assert concise(value["brief"], 160)
    native, item = value["nativeReference"], value["item"]
    assert set(native) == {"kind", "id"} and all(
        isinstance(v, str) and v for v in native.values()
    )
    assert native["kind"] in {
        "item",
        "plant",
        "animal",
        "building",
        "fishing-site",
        "profession",
        "combat-monster",
        "combat-location",
        "combat-operation",
        "combat-skill",
    }
    assert native["id"].strip() == native["id"] and not re.search(
        r"[\x00-\x1f\x7f]", native["id"]
    )
    if native["kind"] == "item":
        assert re.fullmatch(r"\([A-Za-z]+\).+", native["id"])
    elif native["kind"] == "profession":
        assert re.fullmatch(r"(?:[0-9]|[12][0-9])", native["id"])
    elif native["kind"] == "fishing-site":
        assert re.fullmatch(r"[^|]+\|[^|]*", native["id"])
    assert item["id"] == native["id"] and set(item) == {
        "id",
        "name",
        "description",
        "contentPack",
        "sourceLabel",
    }
    assert all(isinstance(item[key], str) for key in item)
    assert (
        item["name"]
        and item["contentPack"]
        and isinstance(value["owner"], str)
        and value["owner"]
    )
    classification = value["classification"]
    assert set(classification) == {
        "primaryId",
        "tagIds",
        "roleIds",
        "nativeType",
        "nativeCategory",
        "ruleId",
    }
    assert (
        classification["primaryId"] is None
        or isinstance(classification["primaryId"], str)
        and classification["primaryId"]
    )
    assert isinstance(classification["tagIds"], list) and len(
        set(classification["tagIds"])
    ) == len(classification["tagIds"])
    assert all(isinstance(tag, str) and tag for tag in classification["tagIds"])
    assert isinstance(classification["roleIds"], list) and len(
        set(classification["roleIds"])
    ) == len(classification["roleIds"])
    assert all(isinstance(role, str) and role for role in classification["roleIds"])
    assert set(classification["roleIds"]) <= set(classification["tagIds"])
    assert classification["nativeType"] is None or isinstance(
        classification["nativeType"], str
    )
    assert (
        classification["nativeCategory"] is None
        or type(classification["nativeCategory"]) is int
    )
    assert isinstance(classification["ruleId"], str) and classification["ruleId"]
    acquisition = value["acquisition"]
    assert set(acquisition) == {
        "semantic",
        "methodIds",
        "factsStatus",
        "coverage",
        "summary",
    }
    assert concise(acquisition["summary"], 500)
    assert acquisition["semantic"] in (
        "acquire",
        "appear",
        "enter",
        "learn",
        "not-applicable",
    )
    assert acquisition["coverage"] in ("known", "partial", "unknown", "not-assessed")
    methods = acquisition["methodIds"]
    assert isinstance(methods, list) and len(methods) == len(set(methods))
    assert set(methods) <= {
        "planting",
        "animal",
        "fishing",
        "pond",
        "purchase",
        "crafting",
        "machine",
        "drop",
        "reward",
        "forage",
        "event",
        "collection",
        "other",
        "level",
        "spawn",
        "incubation",
    }
    assert acquisition["factsStatus"] == (
        "positive"
        if methods
        else "not-applicable"
        if acquisition["semantic"] == "not-applicable"
        else "unrecorded"
    )
    assert acquisition["semantic"] != "not-applicable" or not methods
    assert acquisition["coverage"] != "known" or methods
    assert value["coreFacts"] in ("basic", "domain", "unassessed")
    assert isinstance(value["evidenceSelectors"], list) and value["evidenceSelectors"]
    assert all(
        isinstance(selector, str) and selector
        for selector in value["evidenceSelectors"]
    )
    target = value["detailReference"]
    if target is not None:
        assert (
            isinstance(target, dict)
            and isinstance(target.get("id"), str)
            and target["id"]
        )
        if "kind" in target:
            assert set(target) == {"kind", "id"} and target["kind"] in (
                "combat-monster",
                "combat-location",
                "combat-operation",
                "combat-skill",
                "animal",
                "processing-device",
                "fishing-site",
                "profession",
            )
            if target["kind"] == "profession":
                assert re.fullmatch(r"(?:[0-9]|[12][0-9])", target["id"])
            elif target["kind"] == "fishing-site":
                assert re.fullmatch(r"[^|]+\|[^|]*", target["id"])
        else:
            assert (
                set(target) == {"id"}
                and target["id"].startswith("(")
                and ")" in target["id"]
            )


def apply_descriptions(entities, projection):
    assert projection["schemaVersion"] == 1
    records = {tuple(row["entityKey"]): row for row in projection["records"]}
    assert len(records) == len(projection["records"])
    keys = {tuple(row["entityKey"]) for row in entities.values()}
    assert set(records) <= keys, (
        "Descriptor outside current native evidence set",
        sorted(set(records) - keys),
    )
    for row in entities.values():
        key = tuple(row["entityKey"])
        record = records.get(key)
        combined = record["combined"] if record else None
        if record:
            assert record["claims"]
            for claim in [*record["claims"], combined]:
                validate_descriptor(claim)
                assert [
                    claim["nativeReference"]["kind"],
                    claim["nativeReference"]["id"],
                ] == row["entityKey"]
                assert row["contentOwnership"]["status"] == "known"
                assert (
                    claim["item"]["contentPack"]
                    == row["contentOwnership"]["contentPackId"]
                )
            assert len({claim["owner"] for claim in record["claims"]}) == len(
                record["claims"]
            )
            acquisition_claims = (
                [
                    claim
                    for claim in record["claims"]
                    if claim["acquisition"]["semantic"] == "appear"
                ]
                if any(
                    "world-object" in claim["classification"]["roleIds"]
                    for claim in record["claims"]
                )
                else record["claims"]
            )
            assert set(combined["acquisition"]["methodIds"]) == set().union(
                *(
                    set(claim["acquisition"]["methodIds"])
                    for claim in acquisition_claims
                )
            )
            assert set(combined["classification"]["roleIds"]) == set().union(
                *(set(claim["classification"]["roleIds"]) for claim in record["claims"])
            )
        row["descriptorClaims"] = record["claims"] if record else []
        row["descriptor"] = combined
        row["classification"] = combined["classification"] if combined else None
        row["acquisitionSummary"] = combined["acquisition"] if combined else None
        row["coreFacts"] = combined["coreFacts"] if combined else "unassessed"
        row["unifiedSummaryStatus"] = "ready" if combined else "unavailable"
        if row["kind"] == "plant":
            canonical = ["item", "(O)" + row["nativeId"]]
            row["rowPolicy"] = (
                "linked-fact" if tuple(canonical) in keys else "unresolved"
            )
            row["canonicalEntityKey"] = canonical if tuple(canonical) in keys else None
        else:
            row["rowPolicy"] = "main" if combined else "unresolved"
            row["canonicalEntityKey"] = row["entityKey"] if combined else None
        if combined:
            row["acquisitionCoverage"] = combined["acquisition"]["coverage"]


def validate_acceptance(receipt, build, index, *, root=ROOT):
    """Bind the accepted receipt and complete work profiles to the formal entry."""
    assert receipt["status"] == "passed", "An accepted delivery receipt is required."
    assert all(
        receipt[key] is True for key in ("readbackAllBytesEqual", "authorityIndexLast")
    )
    build = build.resolve()
    assert (root / receipt["buildRoot"]).resolve() == build, (
        "Use the current accepted build."
    )
    index = index.resolve()
    assert (
        index == (root / "index.html").resolve() == (root / receipt["index"]).resolve()
    ), "Use the formal index named by the acceptance receipt."
    formal = index.read_bytes()
    assert type(receipt["indexBytes"]) is int and receipt["indexBytes"] == len(formal)
    profiles = {
        profile: read(build / profile / "work/profile-bundle.json")
        for profile in PROFILES
    }
    validate_handbook_profiles(profiles, formal.decode("utf8"))
    return profiles, len(formal)


def professions_from_skills(skills):
    professions = []
    for skill in skills:
        assert type(skill["nativeSkillId"]) is int
        for branch in skill["branches"]:
            common = {"skillCode": skill["id"], "nativeSkillId": skill["nativeSkillId"]}
            professions.append(
                {
                    "id": branch["id"],
                    "name": branch["name"],
                    "level": 5,
                    "parentId": None,
                    **common,
                }
            )
            professions.extend(
                {
                    "id": identity,
                    "name": name,
                    "level": 10,
                    "parentId": branch["id"],
                    **common,
                }
                for identity, name in branch["children"]
            )
    assert len(professions) == 30 and {row["id"] for row in professions} == {
        str(i) for i in range(30)
    }
    codes = [row["id"] for row in skills]
    assert len(codes) == 5 and set(codes) == {
        "farming",
        "foraging",
        "fishing",
        "mining",
        "combat",
    }
    assert {row["nativeSkillId"] for row in skills} == set(range(5))
    return professions, codes


def validate_profile(value):
    rows = value["entities"]
    entities = {tuple(row["entityKey"]): row for row in rows}
    assert len(entities) == len(rows) == value["summary"]["entities"]
    assert value["summary"]["items"] == sum(row["kind"] == "item" for row in rows)
    assert value["summary"]["itemRoles"] == dict(
        Counter(row["itemRole"] for row in rows if row["kind"] == "item")
    )
    assert all(
        row["entityKey"] == [row["kind"], row["nativeId"]]
        and set(row["collections"]) <= value["collections"].keys()
        for row in rows
    )
    for row in rows:
        assert (
            row["itemRole"] in ("inventory-object", "world-object")
            if row["kind"] == "item"
            else row["itemRole"] is None
        )
        if row["itemRole"] == "world-object":
            assert row["classification"]["primaryId"] == "world-object"
            assert row["acquisitionSummary"]["semantic"] == "appear"
        assert row["rowPolicy"] in ("main", "linked-fact", "internal", "unresolved")
        assert row["rowPolicy"] != "internal", (
            "Internal objects belong to their separate evidence set."
        )
        assert row["unifiedSummaryStatus"] in ("ready", "unavailable")
        assert (row["unifiedSummaryStatus"] == "ready") == (
            row["descriptor"] is not None
        )
        if row["canonicalEntityKey"] is not None:
            assert tuple(row["canonicalEntityKey"]) in entities
        if row["rowPolicy"] == "main":
            assert row["canonicalEntityKey"] == row["entityKey"] and row["descriptor"]
        if row["rowPolicy"] == "linked-fact":
            assert row["kind"] == "plant" and row["canonicalEntityKey"] == [
                "item",
                "(O)" + row["nativeId"],
            ]
        if row["descriptor"]:
            validate_descriptor(row["descriptor"])
            assert row["classification"] == row["descriptor"]["classification"]
            assert row["acquisitionSummary"] == row["descriptor"]["acquisition"]
            assert row["coreFacts"] == row["descriptor"]["coreFacts"]
    for name, collection in value["collections"].items():
        keys = [tuple(key) for key in collection["entityKeys"]]
        assert collection["count"] == len(keys) == len(set(keys))
        assert set(keys) == {
            key for key, row in entities.items() if name in row["collections"]
        }
    internal = {row["id"] for row in value["internalObjects"]}
    ordinary = {
        key[1]
        for key in value["collections"]
        .get("ordinary-objects", {})
        .get("entityKeys", [])
    }
    assert not ordinary & internal
    assert not {key[1] for key in entities if key[0] == "item"} & internal
    for axis in ("Type", "Category"):
        groups = value["nativeObjectFacets"][axis]
        members = [
            identity for group in groups.values() for identity in group["itemIds"]
        ]
        assert len(members) == len(set(members)) == value["objectCounts"]["raw"]
        assert all(group["count"] == len(group["itemIds"]) for group in groups.values())
        assert set(members) == ordinary | internal


def cross_profile(profiles):
    assert set(profiles) == set(PROFILES)
    for value in profiles.values():
        validate_profile(value)
    keys = {
        profile: {tuple(row["entityKey"]) for row in value["entities"]}
        for profile, value in profiles.items()
    }
    vanilla, modded = keys["vanilla"], keys["modded"]
    return {
        "unionCount": len(vanilla | modded),
        "intersectionCount": len(vanilla & modded),
        "vanillaOnly": [list(key) for key in sorted(vanilla - modded)],
        "moddedOnlyCount": len(modded - vanilla),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--build-root", type=Path, required=True)
    parser.add_argument("--acceptance-receipt", type=Path, required=True)
    parser.add_argument("--index", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--audit-date", required=True)
    args = parser.parse_args()
    delivery = read(args.acceptance_receipt)
    bundles, index_bytes = validate_acceptance(delivery, args.build_root, args.index)
    bridge = Path(__file__).with_name("entity_descriptions.cjs")
    result = subprocess.run(
        ["node", str(bridge), "--build-root", str(args.build_root.resolve())],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    )
    descriptions = json.loads(result.stdout)
    assert descriptions["schemaVersion"] == 1 and set(descriptions["profiles"]) == set(
        PROFILES
    )
    skills = descriptions["profiles"]["vanilla"]["skills"]
    assert descriptions["profiles"]["modded"]["skills"] == skills
    professions, codes = professions_from_skills(skills)
    profiles = {
        profile: audit_profile(
            args.build_root.resolve(),
            profile,
            bundles[profile],
            professions,
            codes,
            descriptions["profiles"][profile],
        )
        for profile in PROFILES
    }
    environments = cross_profile(profiles)
    payload = {
        "schemaVersion": 4,
        "purpose": "maintenance-entity-coverage-inventory",
        "status": "generated-with-open-gaps",
        "validationStatus": "passed",
        "auditDate": args.audit_date,
        "generatedAtUtc": datetime.now(timezone.utc).isoformat(),
        "acceptanceReceipt": str(args.acceptance_receipt.resolve()),
        "acceptedBatch": delivery["batch"],
        "buildRoot": str(args.build_root.resolve()),
        "productIndexBytes": index_bytes,
        "scope": (
            "Current accepted model entities, not a complete game-universe "
            "claim; no product input."
        ),
        "targetUniverseStatus": "partial",
        "targetUniverseCount": None,
        "rules": {
            "identity": "[kind,nativeId]",
            "profiles": "Separate overlapping environments; never add counts.",
            "missingIds": None,
            "missingIdsReason": "Whole-game target universe not yet established.",
            "domainAvailable": "Existing owner/model/view, not a per-field completeness certification.",
            "acquisitionUnknown": (
                "No audited positive evidence in this ledger; not proof of no "
                "acquisition or appearance."
            ),
            "acquisitionKnown": (
                "An owner verified a complete positive acquisition path, not "
                "every possible path in the game."
            ),
            "internalObjects": (
                "Explicit native technical objects are separate records, not "
                "player entities or unknown-owner gaps."
            ),
            "nativeObjectFacets": (
                "Independent Type/Category axes include all raw ordinary "
                "objects, including explicit internal objects."
            ),
            "sourceDisagreements": "Field disagreement for audit, not adjudicated ownership or a proven data error.",
            "descriptions": "Current public describe, never full facets, HTML or table state.",
            "rowPolicy": (
                "Native items are main candidates; plant definitions are linked "
                "facts; no quality/flavor/mode rows."
            ),
            "coreFacts": "Owner basic/domain/unassessed, independent of bridge and acquisition coverage.",
            "retention": (
                "Overwrite this result when the accepted input batch or coverage "
                "definitions change."
            ),
        },
        "unresolvedTargetCategories": [
            {
                "id": identity,
                "name": name,
                "targetUniverseStatus": "unknown",
                "targetCount": None,
                "missingIds": None,
                "note": note,
            }
            for identity, name, note in UNRESOLVED_CATEGORIES
        ],
        "profiles": profiles,
        "crossProfile": environments,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(
        json.dumps(
            {
                "status": "passed",
                "profiles": {p: v["summary"] for p, v in profiles.items()},
                "crossProfileUnion": environments["unionCount"],
            },
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    main()
