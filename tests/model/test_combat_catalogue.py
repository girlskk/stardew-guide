"""Independent identity, atomic operation and closure checks for combat facts."""

import json
import sys
import unittest
from copy import deepcopy
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.domain.combat.catalogue import (
    GROUPS,
    compose,
    validate_coverage,
    validate_drop_location_scopes,
    validate_entity_details,
    validate_item_held_effects,
    validate_placement_effects,
    validate_skill_experience,
    validate_trinket_reforge,
    validate_workshop_selections,
)


def row(identity, **fields):
    if "nativeType" in fields:
        fields.setdefault("heldEffect", None)
        fields.setdefault("placementEffect", None)
    fields.setdefault("isGlider", False)
    fields.setdefault("behaviorRules", [])
    if "levels" in fields:
        fields.setdefault(
            "experienceCurve", [100 * level["level"] for level in fields["levels"]]
        )
        fields.setdefault("experienceDetails", None)
    return dict(
        id=identity,
        name="展示名",
        pack="V",
        requires=[],
        description="",
        conditionText="",
        sourceRefs=["fixture:native"],
        **fields,
    )


def fixture():
    equipment = dict(
        items=[
            row("(W)65", nativeType="W"),
            row("(O)72", nativeType="O"),
            row("(O)848", nativeType="O"),
            row("(O)unused", nativeType="O"),
        ],
        equipment=[row("(W)65", itemId="(W)65", categoryId="melee")],
        coverage={"summary": "装备范围", "notes": [], "deferred": [], "notEnabled": []},
    )
    rules = {key: [] for key in GROUPS if key != "equipment"}
    rules["coverage"] = {
        "summary": "规则范围",
        "limitations": [],
        "deferred": [],
        "inactive": [],
    }
    rules["operations"] = [
        row(
            "forge:(W)65:diamond",
            primaryView="forge",
            workshopKind=None,
            reforge=None,
            targetIds=["(W)65"],
            inputs=[
                dict(itemId="(O)72", quantity=1),
                dict(itemId="(O)848", quantity=10),
            ],
            results=[
                dict(
                    id="forge:(W)65:diamond:result",
                    itemId="(W)65",
                    text="保留同件装备并施加完整随机结果",
                )
            ],
        )
    ]
    return equipment, rules


def location_row(identity, **fields):
    return row(
        identity,
        spawnContextText="",
        entryText="进入条件未收录",
        entrySourceRefs=[],
        **fields,
    )


class CombatCatalogue(unittest.TestCase):
    def test_skill_experience_identity_numbers_conditions_and_sources_are_explicit(
        self,
    ):
        skill_id = "native-skill"
        source = dict(
            id=json.dumps(
                ["skill-experience", skill_id, "spell", "native-spell"],
                separators=(",", ":"),
            ),
            kind="spell",
            nativeId="native-spell",
            name="同名法术",
            experience=15,
            additionalExperience=15,
            conditionText="触发施放",
            additionalConditionText="有效目标成功",
            noteText="",
            sourceRefs=["native:spell"],
        )
        excluded = dict(
            id=json.dumps(
                ["skill-experience-exclusion", skill_id, "native-zero"],
                separators=(",", ":"),
            ),
            nativeId="native-zero",
            name="同名法术",
            text="本动作不提供此技能经验",
            sourceRefs=["native:zero"],
        )
        skill = row(
            skill_id,
            levels=[dict(level=1)],
            experienceDetails=dict(sources=[source], exclusions=[excluded]),
        )
        before = deepcopy(skill)
        validate_skill_experience([skill])
        self.assertEqual(skill, before)
        skill["experienceDetails"] = None
        validate_skill_experience([skill])
        invalid = deepcopy(before)
        del invalid["experienceDetails"]
        with self.assertRaises(ValueError):
            validate_skill_experience([invalid])
        for details in (
            {},
            [],
            {"sources": [], "exclusions": []},
            dict(before["experienceDetails"], sources="text"),
            dict(before["experienceDetails"], exclusions=None),
        ):
            invalid = deepcopy(before)
            invalid["experienceDetails"] = details
            with self.subTest(details=details), self.assertRaises(ValueError):
                validate_skill_experience([invalid])
        for key, value in (
            ("id", "display-name"),
            ("nativeId", "another-spell"),
            ("kind", "unknown"),
            ("experience", True),
            ("experience", -1),
            ("experience", 1.5),
            ("additionalExperience", None),
            ("additionalConditionText", ""),
            ("sourceRefs", []),
            ("sourceRefs", ["same", "same"]),
        ):
            invalid = deepcopy(before)
            invalid["experienceDetails"]["sources"][0][key] = value
            with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                validate_skill_experience([invalid])
        for source_change in ({"additionalExperience": 0}, {"legacy": True}):
            invalid = deepcopy(before)
            invalid["experienceDetails"]["sources"][0].update(source_change)
            with (
                self.subTest(source_change=source_change),
                self.assertRaises(ValueError),
            ):
                validate_skill_experience([invalid])
        invalid = deepcopy(before)
        invalid["experienceDetails"]["sources"].append(deepcopy(source))
        with self.assertRaises(ValueError):
            validate_skill_experience([invalid])
        invalid = deepcopy(before)
        invalid["experienceDetails"]["exclusions"][0].update(
            nativeId="native-spell",
            id=json.dumps(
                ["skill-experience-exclusion", skill_id, "native-spell"],
                separators=(",", ":"),
            ),
        )
        with self.assertRaises(ValueError):
            validate_skill_experience([invalid])

    def test_current_entity_detail_fields_reject_implicit_or_legacy_values(self):
        monster = row(
            "native-monster",
            isGlider=True,
            behaviorRules=[
                dict(
                    id="native-monster:behavior:Native.takeDamage:finish",
                    kind="defeat",
                    text="明确终结要求",
                    sourceRefs=["native:takeDamage"],
                )
            ],
        )
        clothing = row(
            "(S)native-shirt",
            nativeType="S",
            nativeFields=dict(
                CanBeDyed=False,
                IsPrismatic=True,
                CanChooseDuringCharacterCustomization=False,
                HasSleeves=True,
            ),
        )
        skill = row("native-skill", levels=[dict(level=1)], experienceCurve=[100, 380])
        validate_entity_details([monster], [clothing], [skill])
        for field, value in (("isGlider", "true"), ("behaviorRules", None)):
            invalid = deepcopy(monster)
            invalid[field] = value
            with self.subTest(field=field), self.assertRaises(ValueError):
                validate_entity_details([invalid], [clothing], [skill])
        for value in ([100, 90], [100, True], [100, float("nan")], None):
            invalid = deepcopy(skill)
            invalid["experienceCurve"] = value
            with self.subTest(curve=value), self.assertRaises(ValueError):
                validate_entity_details([monster], [clothing], [invalid])
        item = row("(BC)native", nativeType="BC")
        validate_placement_effects([item])
        del item["placementEffect"]
        with self.assertRaises(ValueError):
            validate_placement_effects([item])

    def test_current_coverage_rejects_missing_old_and_guessed_help_shapes(self):
        equipment, rules = fixture()
        coverage = {"equipment": equipment["coverage"], "rules": rules["coverage"]}
        coverage["equipment"]["notes"] = [{"id": "native-note", "text": "明确说明"}]
        coverage["equipment"]["notEnabled"] = [
            {
                "id": "(TR)native",
                "name": "同名装备",
                "text": "原始说明",
                "conditionText": "明确所需扩展",
            }
        ]
        coverage["rules"]["inactive"] = [
            {
                "id": "native-inactive",
                "text": "明确未启用说明",
                "sourceRefs": ["fixture:native"],
            }
        ]
        before = deepcopy(coverage)
        self.assertIs(validate_coverage(coverage), coverage)
        self.assertEqual(coverage, before)
        for section, fields in {
            "equipment": ("summary", "notes", "deferred", "notEnabled"),
            "rules": ("summary", "limitations", "deferred", "inactive"),
        }.items():
            for field in fields:
                invalid = deepcopy(coverage)
                del invalid[section][field]
                with (
                    self.subTest(missing=(section, field)),
                    self.assertRaises(ValueError),
                ):
                    validate_coverage(invalid)
        for invalid in (
            None,
            {},
            {"summary": "旧结构"},
            {"equipment": {}, "rules": {}},
        ):
            with self.subTest(shape=invalid), self.assertRaises(ValueError):
                validate_coverage(invalid)
        for section, key in (
            ("equipment", "notes"),
            ("equipment", "deferred"),
            ("equipment", "notEnabled"),
            ("rules", "limitations"),
            ("rules", "deferred"),
            ("rules", "inactive"),
        ):
            for entries in (
                "旧字符串列表",
                ["旧字符串记录"],
                [{"id": "missing-text"}],
                [{"id": "empty-text", "text": ""}],
                [{"id": "same", "text": "一"}, {"id": "same", "text": "二"}],
            ):
                invalid = deepcopy(coverage)
                invalid[section][key] = entries
                with (
                    self.subTest(records=(section, key, entries)),
                    self.assertRaises(ValueError),
                ):
                    validate_coverage(invalid)
        for field in ("name", "conditionText"):
            invalid = deepcopy(coverage)
            del invalid["equipment"]["notEnabled"][0][field]
            with self.subTest(disabled=field), self.assertRaises(ValueError):
                validate_coverage(invalid)
        for sources in (None, [], ["same", "same"], [""]):
            invalid = deepcopy(coverage)
            invalid["rules"]["inactive"][0]["sourceRefs"] = sources
            with self.subTest(inactive=sources), self.assertRaises(ValueError):
                validate_coverage(invalid)
        for target in (equipment, rules):
            value = deepcopy(target)
            del value["coverage"]
            with self.assertRaisesRegex(ValueError, "coverage"):
                compose(
                    value if target is equipment else equipment,
                    value if target is rules else rules,
                    profile="vanilla",
                    sources=[],
                )

    def test_trinket_reforge_metadata_requires_native_closure_explicit_status_and_ratios(
        self,
    ):
        item_id = "(TR)native:item"
        operation_id = "StardewValley.Object.OutputAnvil"
        outcome = dict(
            id=json.dumps(
                ["trinket-reforge-outcome", operation_id, item_id, "Variant", 0],
                separators=(",", ":"),
            ),
            name="原生候选译名",
            probability=1,
            resultText="明确随机参数",
            conditionText="",
            noteText="",
            sourceRefs=["fixture:random"],
            parameters={"parameter": "实际参数"},
            appearance=None,
        )
        target = dict(
            itemId=item_id,
            status="eligible",
            reasonText="",
            conditionText="",
            changesText="重新随机明确参数",
            outcomes=[outcome],
            sourceRefs=["fixture:flag"],
            summaryText="完整随机范围",
            parameterColumns=[{"id": "parameter", "label": "参数"}],
            noteText="",
            groups=[],
        )
        operation = dict(
            id=operation_id,
            primaryView="reforge",
            targetIds=[item_id],
            reforge={"targets": [target], "commonText": "明确共同操作规则"},
        )
        items = {item_id: row(item_id, nativeType="TR")}
        equipment = [row(item_id, itemId=item_id, categoryId="trinkets")]
        before = deepcopy(operation)
        validate_trinket_reforge([operation], items, equipment)
        self.assertEqual(operation, before)
        conditional = deepcopy(operation)
        conditional["reforge"]["targets"][0].update(
            status="conditional", conditionText="已证额外条件"
        )
        validate_trinket_reforge([conditional], items, equipment)
        for status in ("ineligible", "unknown"):
            value = deepcopy(operation)
            value["targetIds"] = []
            value["reforge"]["targets"][0].update(
                status=status,
                reasonText="明确不可用或未收录原因",
                outcomes=[],
                summaryText="",
                parameterColumns=[],
            )
            validate_trinket_reforge([value], items, equipment)
        value = deepcopy(operation)
        value["reforge"]["targets"][0]["outcomes"][0]["probability"] = None
        validate_trinket_reforge([value], items, equipment)
        for field in target:
            value = deepcopy(operation)
            del value["reforge"]["targets"][0][field]
            with self.subTest(missingTarget=field), self.assertRaises(ValueError):
                validate_trinket_reforge([value], items, equipment)
        for field in outcome:
            value = deepcopy(operation)
            del value["reforge"]["targets"][0]["outcomes"][0][field]
            with self.subTest(missingOutcome=field), self.assertRaises(ValueError):
                validate_trinket_reforge([value], items, equipment)
        for changes in (
            {"status": "supported"},
            {"status": "conditional"},
            {"status": "ineligible"},
            {"status": "unknown"},
            {"changesText": ""},
            {"outcomes": []},
            {"sourceRefs": []},
            {"sourceRefs": ["same", "same"]},
            {"itemId": "(TR)missing"},
            {"extra": True},
        ):
            value = deepcopy(operation)
            value["reforge"]["targets"][0].update(changes)
            with self.subTest(targetChanges=changes), self.assertRaises(ValueError):
                validate_trinket_reforge([value], items, equipment)
        for changes in (
            {"probability": True},
            {"probability": -1},
            {"probability": 1.01},
            {"probability": float("nan")},
            {"probability": float("inf")},
            {"probability": "0.5"},
            {"id": "中文名称"},
            {
                "id": json.dumps(
                    [
                        "trinket-reforge-outcome",
                        operation_id,
                        "(TR)other",
                        "Variant",
                        0,
                    ],
                    separators=(",", ":"),
                )
            },
            {"name": ""},
            {"resultText": ""},
            {"sourceRefs": []},
            {"sourceRefs": ["same", "same"]},
            {"extra": True},
        ):
            value = deepcopy(operation)
            value["reforge"]["targets"][0]["outcomes"][0].update(changes)
            with self.subTest(outcomeChanges=changes), self.assertRaises(ValueError):
                validate_trinket_reforge([value], items, equipment)
        for field in ("targets", "outcomes"):
            value = deepcopy(operation)
            if field == "targets":
                value["reforge"]["targets"].append(deepcopy(target))
            else:
                value["reforge"]["targets"][0]["outcomes"].append(deepcopy(outcome))
            with self.subTest(duplicate=field), self.assertRaises(ValueError):
                validate_trinket_reforge([value], items, equipment)
        for changes in (
            {"targetIds": []},
            {"targetIds": [item_id, item_id]},
            {"reforge": None},
            {"reforge": {"targets": []}},
            {"reforge": {"targets": [target], "extra": True}},
            {"id": "other-operation"},
            {"primaryView": "forge"},
        ):
            with self.subTest(operationChanges=changes), self.assertRaises(ValueError):
                validate_trinket_reforge([dict(operation, **changes)], items, equipment)
        with self.assertRaisesRegex(ValueError, "reforge field"):
            validate_trinket_reforge(
                [{key: value for key, value in operation.items() if key != "reforge"}],
                items,
                equipment,
            )
        with self.assertRaisesRegex(ValueError, "current trinket"):
            validate_trinket_reforge([operation], items, [])

        group_id = json.dumps(
            ["trinket-reforge-group", operation_id, item_id, "NativeIncome", 1],
            separators=(",", ":"),
        )
        grouped = deepcopy(operation)
        grouped["reforge"]["targets"][0]["groups"] = [
            dict(id=group_id, conditionText="明确收入范围", outcomeIds=[outcome["id"]])
        ]
        validate_trinket_reforge([grouped], items, equipment)
        for changes in (
            {"summaryText": ""},
            {"parameterColumns": [{"id": "parameter", "label": ""}]},
            {"parameterColumns": [{"id": "parameter", "label": "参数"}] * 2},
            {"parameterColumns": None},
            {"groups": None},
            {
                "groups": [
                    dict(id=group_id, conditionText="范围", outcomeIds=["missing"])
                ]
            },
            {
                "groups": [
                    dict(id=group_id, conditionText="", outcomeIds=[outcome["id"]])
                ]
            },
            {"groups": [dict(id=group_id, conditionText="范围", outcomeIds=[])]},
        ):
            value = deepcopy(operation)
            value["reforge"]["targets"][0].update(changes)
            with (
                self.subTest(presentationTargetChanges=changes),
                self.assertRaises(ValueError),
            ):
                validate_trinket_reforge([value], items, equipment)
        for changes in (
            {"parameters": {}},
            {"parameters": {"other": "参数"}},
            {"parameters": {"parameter": ""}},
            {"appearance": {}},
            {"appearance": {"imageUrl": "https://example.com/image.png"}},
        ):
            value = deepcopy(operation)
            value["reforge"]["targets"][0]["outcomes"][0].update(changes)
            with (
                self.subTest(presentationOutcomeChanges=changes),
                self.assertRaises(ValueError),
            ):
                validate_trinket_reforge([value], items, equipment)
        value = deepcopy(grouped)
        value["reforge"]["targets"][0]["groups"].append(
            deepcopy(value["reforge"]["targets"][0]["groups"][0])
        )
        with self.assertRaisesRegex(ValueError, "group identity"):
            validate_trinket_reforge([value], items, equipment)

    def test_workshop_selection_metadata_rejects_missing_shapes_and_unresolved_native_links(
        self,
    ):
        skill_id = "native:skill"
        skills = [row(skill_id)]
        operation = dict(
            id="native:workshop",
            primaryView="workshop",
            workshopKind="weapon-modification",
            results=[{"id": "native:result"}],
            inputGroups=[
                dict(
                    id="native:material",
                    selectionRole="material",
                    optional=True,
                    unlockRequirement={"skillId": skill_id, "level": 0},
                    effectStatus=None,
                    choices=[
                        dict(
                            id="native:choice",
                            resultIds=["native:result"],
                            unlockRequirement=None,
                            effectStatus=None,
                        )
                    ],
                )
            ],
        )
        before = deepcopy(operation)
        validate_workshop_selections([operation], skills)
        self.assertEqual(operation, before)
        destination = deepcopy(operation)
        destination["workshopKind"] = "shield-conversion"
        destination["inputGroups"][0].update(
            selectionRole="destination", optional=False, unlockRequirement=None
        )
        destination["inputGroups"][0]["choices"][0].update(
            unlockRequirement={"skillId": skill_id, "level": 8},
            effectStatus={"kind": "inactive", "text": "当前版本未生效，材料仍消耗"},
        )
        validate_workshop_selections([destination], skills)
        invalid_requirements = [
            False,
            {},
            {"skillId": skill_id},
            {"level": 2},
            {"skillId": "显示名", "level": 2},
            {"skillId": skill_id, "level": -1},
            {"skillId": skill_id, "level": True},
            {"skillId": skill_id, "level": 2.0},
            {"skillId": skill_id, "level": 2, "extra": True},
        ]
        invalid_statuses = [
            False,
            {},
            {"kind": "active", "text": "有效"},
            {"kind": "inactive", "text": ""},
            {"kind": "inactive", "text": " 未生效"},
            {"kind": "inactive", "text": "未生效", "extra": True},
        ]
        for owner_path in (("inputGroups", 0), ("inputGroups", 0, "choices", 0)):
            for field, values in (
                ("unlockRequirement", invalid_requirements),
                ("effectStatus", invalid_statuses),
            ):
                for value in values:
                    damaged = deepcopy(operation)
                    owner = damaged
                    for part in owner_path:
                        owner = owner[part]
                    owner[field] = value
                    with (
                        self.subTest(owner=owner_path, field=field, value=value),
                        self.assertRaises(ValueError),
                    ):
                        validate_workshop_selections([damaged], skills)
                damaged = deepcopy(operation)
                owner = damaged
                for part in owner_path:
                    owner = owner[part]
                del owner[field]
                with (
                    self.subTest(missing=field, owner=owner_path),
                    self.assertRaises(ValueError),
                ):
                    validate_workshop_selections([damaged], skills)
        for field, value in (
            ("selectionRole", "destination"),
            ("selectionRole", None),
            ("optional", 1),
            ("choices", []),
        ):
            damaged = deepcopy(operation)
            damaged["inputGroups"][0][field] = value
            with self.subTest(field=field, value=value), self.assertRaises(ValueError):
                validate_workshop_selections([damaged], skills)
        for results in (
            [],
            ["native:missing"],
            ["native:result", "native:result"],
            None,
        ):
            damaged = deepcopy(operation)
            damaged["inputGroups"][0]["choices"][0]["resultIds"] = results
            with self.subTest(results=results), self.assertRaises(ValueError):
                validate_workshop_selections([damaged], skills)
        for kind in (None, "未来工艺", "forge"):
            with self.subTest(kind=kind), self.assertRaises(ValueError):
                validate_workshop_selections(
                    [dict(operation, workshopKind=kind)], skills
                )
        with self.assertRaisesRegex(ValueError, "workshopKind"):
            validate_workshop_selections(
                [
                    {
                        key: value
                        for key, value in operation.items()
                        if key != "workshopKind"
                    }
                ],
                skills,
            )
        with self.assertRaisesRegex(ValueError, "Only a workshop"):
            validate_workshop_selections([dict(operation, primaryView="forge")], skills)
        with self.assertRaisesRegex(ValueError, "only to a workshop"):
            validate_workshop_selections(
                [dict(operation, primaryView="forge", workshopKind=None)], skills
            )

    def test_held_effect_is_a_complete_item_fact_and_a_real_closure_consumer(self):
        equipment, rules = fixture()
        held = dict(
            effects=[
                dict(
                    id="native:held-curse",
                    stat="Defense",
                    value=-10,
                    unit="defense",
                    text="防御－10",
                    conditionText="",
                    requires=["SNS"],
                    sourceRefs=["fixture:native:held"],
                )
            ],
            usageText="作为当前手持工具时持续生效",
            sourceRefs=["fixture:native:held"],
        )
        tool = row(
            "(T)native:hoe",
            nativeType="T",
            heldEffect=held,
            nativeFields={"ClassName": "Hoe", "UpgradeLevel": 5},
        )
        equipment["items"].append(tool)
        before = deepcopy((equipment, rules))
        result = compose(equipment, rules, profile="modded", sources=[])
        retained = {item["id"]: item for item in result["items"]}
        self.assertNotIn("schemaVersion", result)
        self.assertEqual(retained[tool["id"]]["heldEffect"], held)
        self.assertNotIn(tool["id"], {item["id"] for item in result["equipment"]})
        self.assertNotIn("(O)unused", retained)
        self.assertEqual((equipment, rules), before)
        malformed = [
            False,
            {},
            {"effects": [], "usageText": "有效", "sourceRefs": ["fixture:native"]},
            dict(held, usageText=""),
            dict(held, sourceRefs=[]),
            dict(held, sourceRefs=["same", "same"]),
            dict(held, effects=[dict(held["effects"][0], value=True)]),
            dict(held, effects=[dict(held["effects"][0], value=float("nan"))]),
            dict(held, effects=[*held["effects"], *held["effects"]]),
            dict(held, effects=[dict(held["effects"][0], sourceRefs=[])]),
            dict(
                held,
                effects=[
                    {
                        key: value
                        for key, value in held["effects"][0].items()
                        if key != "value"
                    }
                ],
            ),
        ]
        for value in malformed:
            with self.subTest(value=value), self.assertRaises(ValueError):
                validate_item_held_effects([dict(tool, heldEffect=value)])
        with self.assertRaisesRegex(ValueError, "Required explicit item heldEffect"):
            validate_item_held_effects(
                [{key: value for key, value in tool.items() if key != "heldEffect"}]
            )

    def test_enchant_metadata_keeps_multiple_effects_in_one_native_outcome(self):
        equipment, rules = fixture()
        compose(equipment, rules, profile="vanilla", sources=[])
        operation = rules["operations"][0]
        operation["primaryView"] = "enchant"
        operation["targetKinds"] = ["melee"]
        result = operation["results"][0]
        result.update(
            name="同名附魔",
            effectText="第一效果；第二效果（显式条件）",
            sourceRefs=["fixture:enchantment"],
            targetKinds=[operation["targetKinds"][0]],
            targetText="明确适用对象",
            effects=[
                dict(id="native:first", text="第一效果", conditionText=""),
                dict(id="native:second", text="第二效果", conditionText="显式条件"),
            ],
        )
        actual = compose(equipment, rules, profile="vanilla", sources=[])["operations"][
            0
        ]["results"]
        self.assertEqual(len(actual), 1)
        self.assertEqual(len(actual[0]["effects"]), 2)
        for changes in (
            {"name": ""},
            {"name": None},
            {"effectText": "第一效果"},
            {"effectText": None},
            {"sourceRefs": []},
            {"sourceRefs": [{}]},
            {"effects": []},
            {"targetKinds": []},
            {"targetKinds": None},
            {"targetKinds": ["不以显示名代替ID"]},
            {"targetKinds": [operation["targetKinds"][0]] * 2},
            {"targetText": ""},
            {"targetText": None},
        ):
            invalid = deepcopy(rules)
            invalid["operations"][0]["results"][0].update(changes)
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                compose(equipment, invalid, profile="vanilla", sources=[])
        for field in ("name", "effectText", "sourceRefs", "targetKinds", "targetText"):
            invalid = deepcopy(rules)
            del invalid["operations"][0]["results"][0][field]
            with self.subTest(missing=field), self.assertRaises(ValueError):
                compose(equipment, invalid, profile="vanilla", sources=[])

    def test_location_entry_contract_is_required_and_cannot_relabel_spawn_context_as_entry(
        self,
    ):
        equipment, rules = fixture()
        rules["locations"] = [location_row("native:location")]
        compose(equipment, rules, profile="vanilla", sources=[])
        for changes in (
            {"entryText": ""},
            {"entryText": None},
            {"entryText": "无限制"},
            {"entrySourceRefs": None},
            {"entrySourceRefs": [{}]},
            {"entrySourceRefs": ["same", "same"]},
            {"entrySourceRefs": ["native:spawn-only"]},
            {"spawnContextText": None},
            {"accessText": "旧结构"},
        ):
            damaged = deepcopy(rules)
            damaged["locations"][0].update(changes)
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                compose(equipment, damaged, profile="vanilla", sources=[])
        for field in ("entryText", "entrySourceRefs", "spawnContextText"):
            damaged = deepcopy(rules)
            del damaged["locations"][0][field]
            with self.subTest(missing=field), self.assertRaises(ValueError):
                compose(equipment, damaged, profile="vanilla", sources=[])
        rules["locations"][0].update(
            entryText="测试证据明确的进入条件", entrySourceRefs=["fixture:entry-rule"]
        )
        compose(equipment, rules, profile="vanilla", sources=[])

    def test_required_native_skill_unlock_reference_contract_rejects_wrong_kinds_and_targets(
        self,
    ):
        equipment, rules = fixture()
        skill_id, recipe_id, item_id = "native:skill", "native:recipe", "(W)65"
        ref = dict(
            id=json.dumps(
                [
                    "skill-level-unlock",
                    skill_id,
                    1,
                    "recipe-output",
                    recipe_id,
                    item_id,
                ],
                separators=(",", ":"),
            ),
            kind="recipe-output",
            itemId=item_id,
            recipeId=recipe_id,
            operationId=None,
            sourceRefs=["native:skill-definition"],
        )
        rules["skills"] = [
            row(
                skill_id,
                levels=[
                    dict(
                        level=1,
                        recipes=[dict(id=recipe_id, outputItemId=item_id)],
                        unlockRefs=[ref],
                    )
                ],
            )
        ]
        self.assertEqual(
            compose(equipment, rules, profile="vanilla", sources=[])["skills"][0][
                "levels"
            ][0]["unlockRefs"],
            [ref],
        )
        invalid = []
        for changes in (
            {"kind": "untyped"},
            {"itemId": "展示名"},
            {"itemId": "(W)missing"},
            {"recipeId": None},
            {"recipeId": "other-recipe"},
            {"operationId": rules["operations"][0]["id"]},
            {"id": "display-id"},
            {"sourceRefs": []},
            {"sourceRefs": ["same", "same"]},
            {"sourceRefs": [{}]},
        ):
            invalid.append([dict(ref, **changes)])
        invalid.extend(([ref, deepcopy(ref)], None, {}, [dict(ref, extra=True)]))
        for refs in invalid:
            damaged = deepcopy(rules)
            damaged["skills"][0]["levels"][0]["unlockRefs"] = refs
            with self.subTest(refs=refs), self.assertRaises(ValueError):
                compose(equipment, damaged, profile="vanilla", sources=[])
        damaged = deepcopy(rules)
        del damaged["skills"][0]["levels"][0]["unlockRefs"]
        with self.assertRaisesRegex(ValueError, "unlockRefs"):
            compose(equipment, damaged, profile="vanilla", sources=[])
        option = dict(
            ref,
            kind="equipment-option",
            recipeId=None,
            operationId=rules["operations"][0]["id"],
        )
        option["id"] = json.dumps(
            [
                "skill-level-unlock",
                skill_id,
                1,
                option["kind"],
                option["operationId"],
                item_id,
            ],
            separators=(",", ":"),
        )
        rules["skills"][0]["levels"][0]["unlockRefs"] = [option]
        compose(equipment, rules, profile="vanilla", sources=[])
        rules["operations"][0]["targetIds"] = ["(O)72"]
        with self.assertRaisesRegex(ValueError, "operation target"):
            compose(equipment, rules, profile="vanilla", sources=[])

    def test_reward_scope_has_one_explicit_wire_shape_and_no_empty_only_fallback(self):
        original = dict(
            locationScope="any", locationIds=[], mineLevelRange=None, scopeRuleId=None
        )
        malformed = [
            dict(original, locationScope="unknown"),
            dict(original, locationScope="only"),
            dict(original, locationIds=["Woods"]),
            dict(original, locationIds="Woods"),
            dict(original, locationScope="only", locationIds=["Woods", "Woods"]),
            dict(original, locationScope="only", locationIds=[{}]),
            dict(original, scopeRuleId=""),
            dict(
                original,
                locationScope="only",
                locationIds=["Woods"],
                mineLevelRange={"min": 0, "max": 19},
            ),
            dict(
                original,
                scopeRuleId="native:branch",
                mineLevelRange={"min": 0, "max": 19},
            ),
        ]
        for key in original:
            malformed.append(
                {name: value for name, value in original.items() if name != key}
            )
        for interval in (
            {"min": True, "max": 10},
            {"min": 0, "max": True},
            {"min": -1, "max": 10},
            {"min": 20, "max": 19},
            {"min": 0, "max": 19, "extra": True},
            [0, 19],
            "0-19",
        ):
            malformed.append(
                dict(
                    original,
                    locationScope="only",
                    locationIds=["native:mine"],
                    scopeRuleId="native:branch",
                    mineLevelRange=interval,
                )
            )
        for player in malformed:
            with self.subTest(player=player), self.assertRaises(ValueError):
                validate_drop_location_scopes(
                    [{"locationIds": [], "rolls": [{"player": player}]}]
                )
        validate_drop_location_scopes(
            [{"locationIds": ["Woods"], "rolls": [{"player": original}]}]
        )

    def test_composition_closes_location_scope_and_internal_mine_intersections(self):
        prefix = "StardewValley.Locations.MineShaft:getMineArea:"
        equipment, rules = fixture()
        rules["monsters"] = [row("Green Slime")]
        rules["locations"] = [
            location_row(prefix + "0", floorRange={"min": 1, "max": 39}),
            location_row(prefix + "40", floorRange={"min": 40, "max": 79}),
            location_row(prefix + "77377", floorRange={"min": 77377, "max": 77377}),
            location_row("not-a-mine", floorRange={"min": 1, "max": 39}),
        ]
        player = dict(
            locationScope="only",
            locationIds=[prefix + "0"],
            mineLevelRange={"min": 0, "max": 19},
            scopeRuleId="native:early-pool",
        )
        rules["drops"] = [
            row(
                "native:drop",
                monsterIds=["Green Slime"],
                locationIds=[],
                rolls=[{"itemId": "(O)72", "player": player}],
            )
        ]
        self.assertEqual(
            compose(equipment, rules, profile="vanilla", sources=[])["profile"],
            "vanilla",
        )
        for identities in ([prefix + "40"], ["not-a-mine"]):
            player["locationIds"] = identities
            with self.subTest(identities=identities), self.assertRaises(ValueError):
                compose(equipment, rules, profile="vanilla", sources=[])
        player.update(
            locationIds=[prefix + "77377"], mineLevelRange={"min": 120, "max": None}
        )
        compose(equipment, rules, profile="vanilla", sources=[])
        rules["drops"][0]["locationIds"] = [prefix + "0"]
        with self.assertRaisesRegex(ValueError, "must not escape its parent"):
            compose(equipment, rules, profile="vanilla", sources=[])

    def test_current_adapted_rule_collections_are_required(self):
        equipment, rules = fixture()
        for key in GROUPS:
            if key == "equipment":
                continue
            with self.subTest(key=key):
                malformed = {**rules, key: None}
                with self.assertRaisesRegex(
                    ValueError, f"Combat array required: {key}"
                ):
                    compose(equipment, malformed, profile="vanilla", sources=[])

    def test_current_adapted_equipment_collection_is_required(self):
        equipment, rules = fixture()
        del equipment["equipment"]
        with self.assertRaisesRegex(ValueError, "Combat array required: equipment"):
            compose(equipment, rules, profile="vanilla", sources=[])

    def test_native_closure_retains_consumed_items_and_not_unrelated_catalogue(self):
        equipment, rules = fixture()
        result = compose(equipment, rules, profile="vanilla", sources=[])
        self.assertNotIn("schemaVersion", result)
        self.assertEqual(
            {item["id"] for item in result["items"]}, {"(W)65", "(O)72", "(O)848"}
        )
        self.assertEqual(len(result["operations"]), 1)
        self.assertEqual(len(result["operations"][0]["inputs"]), 2)

    def test_identity_and_operation_count_do_not_depend_on_names_or_effect_text(self):
        equipment, rules = fixture()
        first = compose(equipment, rules, profile="modded", sources=[])
        for group in (equipment["items"], equipment["equipment"], rules["operations"]):
            for item in group:
                item["name"] = "相同翻译"
                item["description"] = "任意更换显示语言"
        second = compose(equipment, rules, profile="modded", sources=[])
        self.assertEqual(
            [item["id"] for item in first["items"]],
            [item["id"] for item in second["items"]],
        )
        self.assertEqual(
            [item["id"] for item in first["operations"]],
            [item["id"] for item in second["operations"]],
        )

    def test_missing_material_is_failure_instead_of_invented_item_or_partial_operation(
        self,
    ):
        equipment, rules = fixture()
        rules["operations"][0]["inputs"][0]["itemId"] = "(O)missing"
        with self.assertRaisesRegex(ValueError, "Unresolved combat item"):
            compose(equipment, rules, profile="vanilla", sources=[])

    def test_duplicate_ids_are_rejected_even_when_display_differs(self):
        equipment, rules = fixture()
        equipment["items"].append({**equipment["items"][0], "name": "其他译名"})
        with self.assertRaisesRegex(ValueError, "Duplicate combat identity"):
            compose(equipment, rules, profile="vanilla", sources=[])

    def test_operation_without_complete_result_is_rejected(self):
        equipment, rules = fixture()
        rules["operations"][0]["results"] = []
        with self.assertRaisesRegex(ValueError, "complete results"):
            compose(equipment, rules, profile="vanilla", sources=[])

    def test_composition_does_not_mutate_input_and_has_no_shared_output_values(self):
        equipment, rules = fixture()
        before = deepcopy((equipment, rules))
        result = compose(equipment, rules, profile="modded", sources=[])
        result["equipment"][0]["name"] = "已修改"
        self.assertEqual((equipment, rules), before)

    def test_item_prerequisites_are_recursively_closed(self):
        equipment, rules = fixture()
        equipment["items"][0]["acquisitions"] = [
            dict(id="native:recipe", itemIds=["(O)unused"])
        ]
        result = compose(equipment, rules, profile="vanilla", sources=[])
        self.assertIn("(O)unused", {item["id"] for item in result["items"]})

    def test_unknown_monster_relationship_cannot_be_silently_filtered_out(self):
        equipment, rules = fixture()
        rules["spawns"] = [row("spawn:native", monsterIds=["missing"], locationIds=[])]
        with self.assertRaisesRegex(ValueError, "Unresolved combat relationship"):
            compose(equipment, rules, profile="vanilla", sources=[])

    def test_drop_rolls_keep_separate_repeated_item_checks(self):
        equipment, rules = fixture()
        rules["monsters"] = [row("Green Slime")]
        rules["drops"] = [
            row(
                "Green Slime:base",
                monsterIds=["Green Slime"],
                locationIds=[],
                rolls=[
                    {
                        "itemId": "(O)72",
                        "probability": 0.1,
                        "player": dict(
                            locationScope="any",
                            locationIds=[],
                            mineLevelRange=None,
                            scopeRuleId=None,
                        ),
                    },
                    {
                        "itemId": "(O)72",
                        "probability": 0.2,
                        "player": dict(
                            locationScope="any",
                            locationIds=[],
                            mineLevelRange=None,
                            scopeRuleId=None,
                        ),
                    },
                ],
            )
        ]
        result = compose(equipment, rules, profile="vanilla", sources=[])
        self.assertEqual(len(result["drops"][0]["rolls"]), 2)

    def test_relationship_arrays_do_not_accept_another_wire_shape(self):
        equipment, rules = fixture()
        rules["spawns"] = [
            row("spawn:native", monsterIds="Green Slime", locationIds=[])
        ]
        with self.assertRaisesRegex(ValueError, "relationship array required"):
            compose(equipment, rules, profile="vanilla", sources=[])

    def test_stats_have_one_numeric_shape_and_no_nonfinite_values(self):
        for invalid in (
            {"value": 20, "unit": "health"},
            float("nan"),
            float("inf"),
            True,
        ):
            equipment, rules = fixture()
            rules["monsters"] = [row("Green Slime", stats={"health": invalid})]
            with (
                self.subTest(invalid=invalid),
                self.assertRaisesRegex(ValueError, "finite raw numbers"),
            ):
                compose(equipment, rules, profile="vanilla", sources=[])


if __name__ == "__main__":
    unittest.main()
