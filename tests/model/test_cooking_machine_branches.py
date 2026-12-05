"""Native ordered machine admission/output cases, independent small examples."""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.data.cooking_acquisition import (
    condition_label,
    machine_case_label,
    machine_outputs,
)


def trigger(item=None, tags=None, count=1, condition=None):
    return dict(
        Id="on-input",
        Trigger="ItemPlacedInMachine",
        RequiredItemId=item,
        RequiredTags=tags,
        RequiredCount=count,
        Condition=condition,
    )


def output(item, count=1, condition=None, **values):
    return dict(
        Id=item,
        ItemId=item,
        MinStack=count,
        MaxStack=count,
        Condition=condition,
        **values,
    )


def rule(identity, admission, outputs, first=True):
    return dict(
        Id=identity,
        Triggers=[admission],
        OutputItem=outputs,
        UseFirstValidOutput=first,
        MinutesUntilReady=200,
        DaysUntilReady=-1,
    )


def fixture():
    objects = {
        key: dict(
            Name=key, Price=10, Category=0, Edibility=10, Type="Basic", ContextTags=[]
        )
        for key in ["a", "b", "milk", "curd", "other", "wine"]
    }
    tags = {"(O)" + key: {"id_o_" + key} for key in objects}
    states = {
        "(O)" + key: [
            dict(
                quality=0, preserve=None, contentPack="V", sourceRefs=["native:" + key]
            )
        ]
        for key in objects
    }
    return objects, tags, states


def evaluate(rules, *, objects=None, tags=None, states=None, selected=None):
    defaults = fixture()
    objects = objects or defaults[0]
    tags = tags or defaults[1]
    states = states or defaults[2]
    return list(
        machine_outputs(
            {"(BC)maker": dict(OutputRules=rules)},
            objects,
            selected or {"(O)" + key for key in objects},
            tags,
            {},
            input_states=states,
        )
    )


def cases(records, rule_id, input_id):
    return [
        case
        for row in records
        if row["rule"]["Id"] == rule_id
        for case in row["cases"]
        if case["inputItemId"] == input_id
    ]


class MachineBranchTests(unittest.TestCase):
    def test_first_trigger_rule_retains_stack_threshold_instead_of_fallback(self):
        records = evaluate(
            [
                rule("batch", trigger("a", count=3), [output("curd", 3)]),
                rule("single", trigger("a"), [output("other")]),
            ]
        )
        self.assertEqual(
            [
                (x["inputCount"], x["minCount"], x["maxCount"])
                for x in cases(records, "batch", "(O)a")
            ],
            [(3, 3, 3)],
        )
        single = cases(records, "single", "(O)a")[0]
        self.assertEqual((single["inputCount"], single["inputStackMax"]), (1, 2))
        self.assertIn("最多 2", machine_case_label(single))

    def test_first_rule_blocks_later_even_when_its_output_is_ineligible(self):
        records = evaluate(
            [
                rule("first", trigger("a"), [output("curd", condition="false")]),
                rule("later", trigger("a"), [output("other")]),
            ]
        )
        self.assertEqual(cases(records, "later", "(O)a"), [])

    def test_first_valid_output_has_no_fallback_or_cross_input_leak(self):
        records = evaluate(
            [
                rule(
                    "pick",
                    trigger(tags=[]),
                    [
                        output("curd", 3, "ITEM_CONTEXT_TAG Input id_o_a"),
                        output("curd", 2, "ITEM_ID Input b"),
                        output("curd"),
                    ],
                )
            ]
        )
        a = cases(records, "pick", "(O)a")
        b = cases(records, "pick", "(O)b")
        self.assertEqual([x["minCount"] for x in a], [3])
        self.assertEqual([x["minCount"] for x in b], [2])

    def test_dynamic_prior_conditions_are_explicit_exclusions(self):
        records = evaluate(
            [
                rule(
                    "seasonal",
                    trigger("a", condition="SEASON winter"),
                    [output("curd")],
                ),
                rule("ordinary", trigger("a"), [output("other")]),
            ]
        )
        ordinary = cases(records, "ordinary", "(O)a")[0]
        self.assertEqual(ordinary["status"], "conditional")
        self.assertEqual(ordinary["excluded"][0]["condition"], "SEASON winter")
        self.assertIn("冬季", machine_case_label(ordinary))

    def test_copy_quality_uses_only_real_input_states_and_cask_adds_legal_steps(self):
        objects, tags, states = fixture()
        states["(O)a"].append(
            dict(
                quality=2, preserve=None, contentPack="V", sourceRefs=["native:a-gold"]
            )
        )
        records = evaluate(
            [rule("copy", trigger("a"), [output("milk", CopyQuality=True)])],
            objects=objects,
            tags=tags,
            states=states,
        )
        self.assertEqual(
            {x["outputQualityId"] for x in cases(records, "copy", "(O)a")}, {0, 2}
        )
        self.assertNotIn(
            4, {x["outputQualityId"] for x in cases(records, "copy", "(O)a")}
        )
        cask = output(
            "milk",
            OutputMethod="StardewValley.Objects.Cask, Stardew Valley: OutputCask",
            CustomData={"AgingMultiplier": "4"},
        )
        records = evaluate([rule("age", trigger("milk"), [cask])])
        self.assertEqual(
            {
                (x["inputQualityId"], x["outputQualityId"], x["days"])
                for x in cases(records, "age", "(O)milk")
            },
            {(0, 1, 4), (0, 2, 7), (0, 4, 14), (1, 2, 4), (1, 4, 11), (2, 4, 7)},
        )

    def test_machine_flavor_closure_preserves_origin_and_first_valid_output(self):
        objects, tags, states = fixture()
        objects["a"]["Price"] = 40
        objects["b"]["Price"] = 80
        milk = rule(
            "milk",
            trigger(tags=["nuts"]),
            [output("milk", CopyPrice=True, PreserveId="DROP_IN")],
        )
        cheese = rule(
            "cheese",
            trigger("milk"),
            [
                output(
                    "curd",
                    2,
                    "ITEM_CONTEXT_TAG Input preserve_sheet_index_b",
                    CopyPrice=True,
                    CustomData={"selph.ExtraMachineConfig.InheritPreserveId": "True"},
                ),
                output(
                    "curd",
                    CopyPrice=True,
                    CustomData={"selph.ExtraMachineConfig.InheritPreserveId": "True"},
                ),
            ],
        )
        tags["(O)a"].add("nuts")
        tags["(O)b"].add("nuts")
        records = evaluate([milk, cheese], objects=objects, tags=tags, states=states)
        derived = [x for x in cases(records, "cheese", "(O)milk") if x["inputPreserve"]]
        self.assertEqual(
            {
                (
                    x["inputPreserve"],
                    x["outputPreserve"],
                    x["minCount"],
                    x["outputPrice"],
                )
                for x in derived
            },
            {("(O)a", "(O)a", 1, 40), ("(O)b", "(O)b", 2, 80)},
        )

    def test_unknown_material_and_nonplacement_sources_remain_explicit(self):
        missing = rule(
            "missing", trigger("a", tags=["unknown_runtime_tag"]), [output("curd")]
        )
        tick = rule("daily", dict(Id="daily", Trigger="DayUpdate"), [output("other")])
        records = evaluate([missing, tick])
        self.assertEqual(len(records), 2)
        unknown = next(row for row in records if row["rule"]["Id"] == "missing")[
            "cases"
        ][0]
        daily = next(row for row in records if row["rule"]["Id"] == "daily")["cases"][0]
        self.assertEqual(unknown["status"], "unresolved")
        self.assertIn("待核实", machine_case_label(unknown))
        self.assertEqual(
            (
                daily["status"],
                daily["inputItemId"],
                daily["inputCount"],
                daily["outputQualityId"],
                daily["minCount"],
                daily["maxCount"],
            ),
            ("exact", None, None, 0, 1, 1),
        )
        self.assertIn("每天清晨自动", machine_case_label(daily))

    def test_native_tag_explanations_use_names_and_never_raw_tokens(self):
        text = condition_label(
            "ITEM_CONTEXT_TAG Input id_o_milk preserve_sheet_index_b",
            item_names={"(O)milk": "坚果奶", "(O)b": "松仁"},
        )
        self.assertIn("坚果奶", text)
        self.assertIn("松仁", text)
        self.assertNotIn("id_o_", text)
        self.assertNotIn("preserve_sheet", text)
        self.assertNotIn("Internal", condition_label("Internal_Unknown Input anything"))

    def test_random_quantity_modifier_keeps_actual_bounds_and_quality_condition(self):
        objects, tags, states = fixture()
        states["(O)a"].append(
            dict(
                quality=1,
                preserve=None,
                contentPack="V",
                sourceRefs=["native:a-silver"],
            )
        )
        value = output(
            "curd",
            StackModifiers=[
                dict(
                    Id="double",
                    Condition=(
                        'ANY "ITEM_QUALITY Input 1 1, RANDOM 0.15" "ITEM_QUALITY Input 4 '
                        '4, RANDOM 1"'
                    ),
                    Modification="Multiply",
                    Amount=2,
                )
            ],
            StackModifierMode="Stack",
        )
        records = evaluate(
            [rule("loom", trigger("a"), [value])],
            objects=objects,
            tags=tags,
            states=states,
        )
        base = next(
            x for x in cases(records, "loom", "(O)a") if x["inputQualityId"] == 0
        )
        silver = next(
            x for x in cases(records, "loom", "(O)a") if x["inputQualityId"] == 1
        )
        self.assertEqual((base["minCount"], base["maxCount"]), (1, 1))
        self.assertEqual((silver["minCount"], silver["maxCount"]), (1, 2))
        self.assertIn("15%", machine_case_label(silver))
        self.assertNotIn("ITEM_QUALITY", machine_case_label(silver))

    def test_extra_material_requirements_remain_choice_conditions(self):
        value = output(
            "curd",
            CustomData={
                "selph.ExtraMachineConfig.RequirementId.1": "b",
                "selph.ExtraMachineConfig.RequirementCount.1": "2",
            },
        )
        records = evaluate([rule("choose", trigger("a"), [value, output("other")])])
        selected = cases(records, "choose", "(O)a")
        self.assertEqual(len(selected), 2)
        self.assertEqual(selected[0]["extraInputs"][0]["candidateItemIds"], ["(O)b"])
        self.assertIn(
            "额外材料", machine_case_label(selected[1], item_names={"(O)b": "辅料"})
        )

    def test_time_modifier_is_an_effect_rather_than_an_admission_requirement(self):
        records = evaluate([rule("dry", trigger("a"), [output("curd")])])
        value = cases(records, "dry", "(O)a")[0]
        value["timeModifiers"] = [
            dict(
                Condition="LOCATION_IS_INDOORS Here", Modification="Multiply", Amount=2
            )
        ]
        self.assertEqual(value["conditions"], [])
        self.assertIn("设备位于室内时，制作时间乘以2", machine_case_label(value))

    def test_player_scope_and_quantifier_negation_are_preserved(self):
        for selector, word in [
            ("Current", "当前玩家"),
            ("Host", "农场主"),
            ("Any", "任意一位玩家"),
            ("All", "所有玩家"),
        ]:
            text = condition_label(
                "PLAYER_HAS_SEEN_EVENT " + selector + " native.event"
            )
            self.assertIn(word, text)
            self.assertNotIn("native.event", text)
        self.assertIn(
            "没有任何玩家", condition_label("!PLAYER_HAS_SEEN_EVENT Any native.event")
        )
        self.assertIn(
            "并非所有玩家", condition_label("!PLAYER_HAS_MAIL All native.mail Received")
        )
        self.assertIn(
            "农场主", condition_label("PLAYER_HAS_MAIL Host native.mail Received")
        )
        self.assertNotIn(
            "玩家", condition_label("ITEM_CONTEXT_TAG Input unknown_runtime_tag")
        )


if __name__ == "__main__":
    unittest.main()
