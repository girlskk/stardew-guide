"""Independent pure processing/profession contracts, without captured data."""

import copy
import subprocess
import sys
import unittest
from pathlib import Path

WORK = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(WORK / "pipeline/src"))


def _fixture():
    route = {
        "item": "410",
        "path": "名称只用于展示",
        "rawCount": 2,
        "outputCount": 2,
        "gross": 832,
        "workload": 0.25,
        "conditionStatus": "unconditional",
        "requirements": [],
        "disabled": False,
        "machines": ["first", "second"],
        "extraCost": [("382", 1), ("410", 2), ("382", 3)],
        "steps": [
            {
                "machine": "first",
                "preserve": None,
                "flavorKind": None,
                "requirements": [],
                "rule": "r:first",
                "input": 2,
                "count": 3,
                "output": "intermediate",
                "price": 100,
                "minutes": 480,
                "coproducts": [("410", 1)],
            },
            {
                "machine": "second",
                "preserve": None,
                "flavorKind": None,
                "requirements": [],
                "rule": "r:second",
                "input": 3,
                "count": 2,
                "output": "product",
                "price": 200,
                "quality": 1,
                "days": 1,
                "bulk": True,
                "coproducts": [("402", 2)],
            },
        ],
    }
    plants = [
        {
            "seed": "fixture:multi-output",
            "item": "410",
            "kind": "作物",
            "kindId": "crop",
            "yields": {"410": 0.5, "402": 0.25},
            "harvests": 3,
            "regrow": 0,
            "growth": 7,
            "seedCost": 5,
        },
        {
            "seed": "regrow",
            "item": "410",
            "kind": "作物",
            "kindId": "crop",
            "yields": {"410": 1},
            "harvests": 4,
            "regrow": 4,
            "growth": 14,
            "seedCost": None,
        },
        {
            "seed": "tree",
            "item": "410",
            "kind": "果树",
            "kindId": "fruit-tree",
            "yields": {"410": 1},
            "harvests": 28,
            "regrow": 0,
            "growth": 1,
            "seedCost": None,
        },
    ]
    return {
        "objects": {
            "410": {"price": 20, "category": -79, "name": "浆果"},
            "402": {"price": 50, "category": -80, "name": "花卉"},
            "382": {"price": 10, "category": -15, "name": "煤炭"},
            "intermediate": {"price": 100, "category": -26, "name": "中间产物"},
            "product": {"price": 200, "category": -26, "name": "最终产物"},
        },
        "machines": {
            "first": ["第一设备", "r:first"],
            "second": ["第二设备", "r:second"],
        },
        "routes": {"410": [route], "402": []},
        "plants": plants,
        "aging": [
            {
                "item": "410",
                "plantingId": "fixture:multi-output",
                "days": 10,
                "routeId": (
                    '["fixture:multi-output","410",[["first","r:first","intermediate",'
                    '0,2,3,null,null,[]],["second","r:second","product",1,3,2,null,'
                    "null,[]]]]"
                ),
            }
        ],
    }


def _single_route():
    return {
        "item": "410",
        "path": "单设备路线",
        "rawCount": 1,
        "outputCount": 1,
        "gross": 280,
        "disabled": False,
        "conditionStatus": "unconditional",
        "requirements": [],
        "machines": ["first"],
        "extraCost": [("382", 2)],
        "steps": [
            {
                "machine": "first",
                "preserve": None,
                "flavorKind": None,
                "requirements": [],
                "rule": "single",
                "input": 1,
                "count": 1,
                "output": "product",
                "price": 200,
                "minutes": 400,
            }
        ],
    }


def _record():
    return {
        "cropKey": "opaque:not:parsed",
        "plantingId": "fixture:multi-output",
        "itemId": "410",
        "conditionLabel": "",
        "machine": "first",
        "selectionId": "first",
        "machineIds": ["first"],
        "none": False,
        "work": 0.25,
    }


def _event_fixture():
    data = _fixture()
    data["objects"]["346"] = data["objects"].pop("product")
    data["objects"].update(
        {
            "303": {"price": 300, "category": -26, "name": "同名"},
            "459": {"price": 300, "category": -26, "name": "同名"},
        }
    )
    data["priceEvents"] = {
        "susan": {
            "eventId": "5407917",
            "contentPack": "SVE",
            "prices": {
                "303": {"base": 300, "active": 450},
                "346": {"base": 200, "active": 300},
                "459": {"base": 300, "active": 450},
            },
            "sourceRefs": ["evidence#price"],
        }
    }
    route = data["routes"]["410"][0]
    route["steps"][-1]["output"] = "346"
    active_steps = copy.deepcopy(route["steps"])
    active_steps[-1]["price"] = 300
    route["eventValues"] = {"susan": {"steps": active_steps, "gross": 1182}}
    data["aging"][0]["routeId"] = data["aging"][0]["routeId"].replace("product", "346")
    return data


class ProcessingProfessionContracts(unittest.TestCase):
    def test_explicit_native_event_prices_professions_bear_and_aging(self):
        from stardew_guide.domain.crops import professions
        from stardew_guide.domain.processing import records
        from stardew_guide.domain.shared.price_events import object_prices

        data = _event_fixture()
        before = copy.deepcopy(data)
        base = professions.scenarios(data, events={"susan": False})
        active = professions.scenarios(data, events={"susan": True})
        bear = professions.scenarios(data, bear=True, events={"susan": True})
        for mode, sale, auxiliary in [
            ("none", 435, 40),
            ("nonartisan", 441, 42),
            ("artisan", 591, 42),
            ("rancher", 435, 40),
        ]:
            actual = records.route_sale_details(
                data, data["routes"]["410"][0], events={"susan": True}
            )
            self.assertEqual(
                (actual["salePrices"][mode], actual["auxiliaryCosts"][mode]),
                (sale, auxiliary),
            )
            self.assertEqual(active[mode]["routes"]["410"][0]["net"], sale - auxiliary)
        self.assertEqual(base["artisan"]["routes"]["410"][0]["net"], 374)
        self.assertEqual(active["artisan"]["routes"]["410"][0]["net"], 549)
        self.assertEqual(bear["artisan"]["routes"]["410"][0]["net"], 527)
        self.assertEqual(
            tuple(
                active["artisan"]["aging"][0][key]
                for key in ("gross", "perRaw", "extraPerCaskDay")
            ),
            (1812, 864, 63),
        )
        self.assertEqual(
            tuple(
                bear["artisan"]["aging"][0][key]
                for key in ("gross", "perRaw", "extraPerCaskDay")
            ),
            (1856, 842, 63),
        )
        self.assertEqual(
            [active["none"]["objects"][key]["price"] for key in ("303", "346", "459")],
            [450, 300, 450],
        )
        self.assertEqual(active["none"]["objects"]["410"]["price"], 20)
        self.assertEqual(data, before)
        for invalid in (1, "true", None):
            with self.subTest(invalid=invalid), self.assertRaises(TypeError):
                object_prices(
                    data["objects"],
                    data["priceEvents"],
                    {"susan": invalid},
                    field="price",
                )
        incompatible = copy.deepcopy(data["priceEvents"])
        incompatible["susan"]["eventId"] = "unrelated-event"
        with self.assertRaises(ValueError):
            object_prices(data["objects"], incompatible, {"susan": True}, field="price")

    def test_event_record_and_chain_facts_are_sparse_and_preserve_native_ids(self):
        from stardew_guide.domain.processing import records
        from stardew_guide.domain.shared.recipe_identity import route_identity

        data = _event_fixture()
        route = _single_route()
        route["steps"][0]["output"] = "346"
        route["eventValues"] = {
            "susan": {"steps": [{**route["steps"][0], "price": 300}], "gross": 420}
        }
        before = copy.deepcopy((data, route))
        value = records.prepare_record(_record(), route, data, content_packs=[])
        event = value["eventValues"]["susan"]
        self.assertEqual(
            value["id"], route_identity("410", route, seed="fixture:multi-output")
        )
        self.assertEqual(set(event), {"salePrices", "professionValues", "bearValues"})
        self.assertEqual(
            event["salePrices"],
            {"none": 300, "nonartisan": 300, "artisan": 420, "rancher": 300},
        )
        self.assertEqual(event["professionValues"]["artisan"], [22, 400, 378, 1512])
        self.assertEqual(
            event["bearValues"]["professionValues"]["artisan"], [66, 400, 334, 1336]
        )
        self.assertNotIn("rawPrices", event)
        unchanged = records.prepare_record(
            {
                **_record(),
                "none": True,
                "machine": "none",
                "selectionId": "none",
                "machineIds": [],
            },
            None,
            data,
        )
        self.assertNotIn("eventValues", unchanged)
        chain = data["routes"]["410"][0]
        unified = records.prepare_record(
            {
                **_record(),
                "selectionId": "chain:first|second",
                "machineIds": ["first", "second"],
            },
            chain,
            data,
            content_packs=[],
        )
        changed = unified["eventValues"]["susan"]
        self.assertEqual(set(changed), {"salePrices", "professionValues", "bearValues"})
        self.assertEqual(
            (unified["batchInput"], unified["batchOutput"], unified["batchMinutes"]),
            (2, 2, 2080),
        )
        self.assertEqual(changed["salePrices"]["artisan"], 591)
        self.assertEqual(changed["bearValues"]["salePrices"]["artisan"], 613)
        self.assertEqual((data, route), before)

    def test_processing_report_import_from_explicit_package_root(self):
        script = r"""
import sys
from pathlib import Path

work = Path(sys.argv[1])
sys.path.insert(0, str(work / "pipeline/src"))
assert str(work) not in sys.path
import stardew_guide.render.priority_report as priority_report

assert callable(priority_report.build)
assert (
    priority_report.processing_records.__name__
    == "stardew_guide.domain.processing.records"
)
assert "priority_modes" not in sys.modules
"""
        result = subprocess.run(
            [sys.executable, "-I", "-B", "-X", "utf8", "-c", script, str(WORK)],
            capture_output=True,
            text=True,
            encoding="utf8",
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_fresh_imports_and_real_calls_read_no_application_data(self):
        script = r"""
import sys
import os
from pathlib import Path
from unittest.mock import patch

sys.path[:0] = sys.argv[1:]
from test_processing_professions import _fixture, _single_route, _record


def reject(*args, **kwargs):
    raise AssertionError("Pure processing/profession rules must not read data")


with (
    patch("builtins.open", reject),
    patch.object(Path, "open", reject),
    patch.object(Path, "read_text", reject),
    patch.object(Path, "read_bytes", reject),
    patch("os.getenv", reject),
    patch.object(os._Environ, "__getitem__", reject),
):
    from stardew_guide.domain.processing import records
    from stardew_guide.domain.crops import professions

    data = _fixture()
    assert (
        records.route_sale_details(data, data["routes"]["410"][0])["salePrices"][
            "artisan"
        ]
        == 416
    )
    assert records.prepare_record(_record(), _single_route(), data, content_packs=[])[
        "professionValues"
    ]["artisan"] == [22, 260, 238, 952]
    assert (
        professions.scenarios(data)["artisan"]["plants"][0]["seasonBestNet"] == 587.25
    )
assert (
    not {
        "stardew_guide.data.guide_context",
        "stardew_guide.data.content_packs_crops",
        "priority_modes",
        "stardew_guide.render.farming_professions",
    }
    & sys.modules.keys()
)
"""
        result = subprocess.run(
            [
                sys.executable,
                "-I",
                "-B",
                "-X",
                "utf8",
                "-c",
                script,
                str(WORK),
                str(WORK / "pipeline/src"),
                str(Path(__file__).parent),
            ],
            capture_output=True,
            text=True,
            encoding="utf8",
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_multistep_coproducts_auxiliary_costs_and_batch_waits(self):
        from stardew_guide.domain.processing import records

        data = _fixture()
        original = copy.deepcopy(data)
        route = data["routes"]["410"][0]
        normal = records.route_sale_details(data, route)
        bear = records.route_sale_details(data, route, bear=True)
        self.assertEqual(
            list(normal),
            [
                "salePrices",
                "auxiliaryCosts",
                "coalUnits",
                "coalReferencePrice",
                "auxiliaries",
                "timings",
                "products",
            ],
        )
        self.assertEqual(
            list(normal["salePrices"]), ["none", "nonartisan", "artisan", "rancher"]
        )
        self.assertEqual(
            normal["salePrices"],
            {"none": 310, "nonartisan": 316, "artisan": 416, "rancher": 310},
        )
        self.assertEqual(
            bear["salePrices"],
            {"none": 330, "nonartisan": 338, "artisan": 438, "rancher": 330},
        )
        self.assertEqual(
            normal["auxiliaryCosts"],
            {"none": 40, "nonartisan": 42, "artisan": 42, "rancher": 40},
        )
        self.assertEqual(
            bear["auxiliaryCosts"],
            {"none": 80, "nonartisan": 86, "artisan": 86, "rancher": 80},
        )
        self.assertEqual((normal["coalUnits"], normal["coalReferencePrice"]), (2, 10))
        self.assertEqual(
            normal["auxiliaries"],
            [
                {"item": "382", "name": "煤炭", "count": 2},
                {"item": "410", "name": "浆果", "count": 1},
            ],
        )
        self.assertEqual(
            normal["timings"],
            [
                {
                    "machine": "first",
                    "name": "第一设备",
                    "minutes": 480,
                    "days": None,
                    "bulk": False,
                    "input": 2,
                    "output": 3,
                    "outputName": "中间产物",
                    "inputItemId": "410",
                    "inputName": "浆果",
                    "outputItemId": "intermediate",
                    "quality": 0,
                    "ruleId": "r:first",
                },
                {
                    "machine": "second",
                    "name": "第二设备",
                    "minutes": None,
                    "days": 1,
                    "bulk": True,
                    "input": 3,
                    "output": 2,
                    "outputName": "最终产物",
                    "inputItemId": "intermediate",
                    "inputName": "中间产物",
                    "outputItemId": "product",
                    "quality": 1,
                    "ruleId": "r:second",
                },
            ],
        )
        self.assertEqual(
            normal["products"],
            [
                {
                    "itemId": "product",
                    "preserve": None,
                    "quality": 1,
                    "label": "最终产物",
                    "count": 1,
                    "role": "final",
                },
                {
                    "itemId": "410",
                    "preserve": None,
                    "quality": 0,
                    "label": "浆果",
                    "count": 0.5,
                    "role": "coproduct",
                },
                {
                    "itemId": "402",
                    "preserve": None,
                    "quality": 0,
                    "label": "花卉",
                    "count": 1,
                    "role": "coproduct",
                },
            ],
        )
        self.assertEqual(data, original)

    def test_flavored_rule_types_project_native_products_and_explicit_preserve(self):
        from stardew_guide.domain.processing import records

        for flavor, native in (
            ("Wine", "348"),
            ("Juice", "350"),
            ("Jelly", "344"),
            ("Pickle", "342"),
            ("DriedMushroom", "DriedMushrooms"),
        ):
            data, route = _fixture(), _single_route()
            data["objects"][native] = dict(name="加工成品", price=100, category=-26)
            route.update(rawCount=5, outputCount=2, gross=280)
            route["steps"][0].update(
                input=5,
                count=2,
                output=native,
                flavorKind=flavor,
                price=100,
                preserve="410",
            )
            value = records.route_sale_details(data, route)
            self.assertEqual(
                value["products"],
                [
                    dict(
                        itemId=native,
                        preserve="410",
                        quality=0,
                        label="浆果 · 加工成品",
                        count=0.4,
                        role="final",
                    )
                ],
            )
            self.assertEqual(value["timings"][0]["outputItemId"], native)

    def test_current_processing_record_values_ownership_and_identity(self):
        from stardew_guide.domain.processing import records

        data, route, row = _fixture(), _single_route(), _record()
        owners = ["AM"]
        before = copy.deepcopy((data, route, row, owners))
        value = records.prepare_record(row, route, data, content_packs=owners)
        self.assertEqual(
            value["id"],
            '["fixture:multi-output","410",[["first","single","product",0,1,1,null,null,[]]]]',
        )
        self.assertEqual(
            value["professionValues"],
            {
                "none": [20, 180, 160, 640],
                "nonartisan": [22, 180, 158, 632],
                "artisan": [22, 260, 238, 952],
                "rancher": [20, 180, 160, 640],
            },
        )
        self.assertEqual(
            value["bearValues"]["professionValues"]["artisan"], [66, 260, 194, 776]
        )
        self.assertEqual(list(value["bearValues"]), ["rawPrices", "professionValues"])
        self.assertEqual(
            (value["batchDays"], value["batchInput"], value["batchOutput"]),
            (0.25, 1, 1),
        )
        self.assertNotIn("available", value)
        self.assertNotIn("public", value)
        self.assertNotIn("owned", value)
        with self.assertRaises(TypeError):
            records.prepare_record(row, route, data, {})
        self.assertEqual(value["contentPacks"], ["AM"])
        self.assertIsNot(value["contentPacks"], owners)
        self.assertEqual((data, route, row, owners), before)
        with self.assertRaisesRegex(ValueError, "explicit content ownership"):
            records.prepare_record(row, route, data)
        for field in ("plantingId", "itemId"):
            for invalid in ("", "  ", None, 1):
                with (
                    self.subTest(field=field, invalid=invalid),
                    self.assertRaisesRegex(ValueError, "plantingId and itemId"),
                ):
                    records.prepare_record(
                        {**row, field: invalid}, route, data, content_packs=[]
                    )

    def test_no_route_uses_explicit_null_processing_values(self):
        from stardew_guide.domain.processing import records

        row = {
            **_record(),
            "none": True,
            "machine": "none",
            "selectionId": "none",
            "machineIds": [],
            "work": 0,
        }
        value = records.prepare_record(row, None, _fixture())
        self.assertEqual(value["professionValues"]["artisan"], [22, None, None, None])
        self.assertEqual(
            value["bearValues"]["professionValues"]["artisan"], [66, None, None, None]
        )
        self.assertEqual(
            value["salePrices"],
            dict.fromkeys(("none", "nonartisan", "artisan", "rancher")),
        )
        self.assertEqual(
            (
                value["coalUnits"],
                value["coalReferencePrice"],
                value["auxiliaries"],
                value["timings"],
            ),
            (0, 0, [], []),
        )
        self.assertNotIn("batchDays", value)
        self.assertEqual(value["products"], [])
        self.assertNotIn("contentPacks", value)
        self.assertNotIn("available", value)
        self.assertNotIn("owned", value)
        self.assertNotIn("public", value)

    def test_kind_display_changes_do_not_change_profession_economics(self):
        from stardew_guide.domain.crops import professions

        data = _fixture()
        baseline = professions.scenarios(data)
        labels = [plant["kind"] for plant in data["plants"]]
        for plant in data["plants"]:
            plant["kind"] = "conflicting arbitrary display"
        changed = professions.scenarios(data)
        for variant in changed.values():
            for plant, label in zip(variant["plants"], labels):
                plant["kind"] = label
        self.assertEqual(changed, baseline)
        for index in (0, 2):
            for invalid in (None, "作物", "tree", 1):
                with (
                    self.subTest(index=index, invalid=invalid),
                    self.assertRaisesRegex(ValueError, "kindId"),
                ):
                    invalid_data = _fixture()
                    invalid_data["plants"][index]["kindId"] = invalid
                    professions.scenarios(invalid_data)
            invalid_data = _fixture()
            del invalid_data["plants"][index]["kindId"]
            with self.assertRaisesRegex(ValueError, "kindId"):
                professions.scenarios(invalid_data)

    def test_scenarios_preserve_mixed_yields_nulls_regrowth_wood_and_aging(self):
        from stardew_guide.domain.crops import professions

        data = _fixture()
        before = copy.deepcopy(data)
        normal = professions.scenarios(data)
        bear = professions.scenarios(data, bear=True)
        self.assertEqual(list(normal), ["none", "nonartisan", "artisan", "rancher"])
        for mode, gross, net in [
            ("none", 620, 270),
            ("nonartisan", 632, 274),
            ("artisan", 832, 374),
            ("rancher", 620, 270),
        ]:
            route = normal[mode]["routes"]["410"][0]
            self.assertEqual((route["gross"], route["net"]), (gross, net))
            self.assertEqual(normal[mode]["farmingProfession"], mode)
            self.assertFalse(normal[mode]["bearKnowledge"])
            self.assertTrue(bear[mode]["bearKnowledge"])
        artisan = normal["artisan"]
        plant = artisan["plants"][0]
        self.assertEqual(
            (
                plant["direct"],
                plant["directCurrent"],
                plant["perHarvestDirect"],
                plant["perHarvestBest"],
            ),
            (22, 22, 24.75, 200.75),
        )
        self.assertEqual(
            (plant["seasonRawNet"], plant["seasonBestNet"]), (59.25, 587.25)
        )
        self.assertAlmostEqual(plant["stableNet"], 195.75 / 7)
        self.assertIs(plant["best"], artisan["routes"]["410"][0])
        self.assertFalse(set(plant) & {"nowBest", "ownedBest"})
        self.assertFalse(
            set(artisan["routes"]["410"][0])
            & {"net0", "netCurrent", "known", "available", "owned"}
        )
        bear_plant = bear["artisan"]["plants"][0]
        self.assertEqual(
            (
                bear_plant["perHarvestDirect"],
                bear_plant["perHarvestBest"],
                bear_plant["seasonRawNet"],
                bear_plant["seasonBestNet"],
            ),
            (46.75, 189.75, 125.25, 554.25),
        )
        regrow, tree = artisan["plants"][1:]
        self.assertIsNone(regrow["seasonRawNet"])
        self.assertIsNone(regrow["seasonBestNet"])
        self.assertEqual(regrow["stableNet"], 93.5)
        self.assertEqual(
            (tree["seasonRawNet"], tree["seasonBestNet"], tree["stableNet"]),
            (616, 10472, 374),
        )
        self.assertEqual(
            (
                artisan["aging"][0]["gross"],
                artisan["aging"][0]["perRaw"],
                artisan["aging"][0]["extraPerCaskDay"],
            ),
            (1252, 584, 42),
        )
        self.assertEqual(
            (
                bear["artisan"]["aging"][0]["gross"],
                bear["artisan"]["aging"][0]["perRaw"],
            ),
            (1296, 562),
        )
        self.assertIsNot(normal["none"]["objects"], artisan["objects"])
        self.assertEqual(data, before)

    def test_large_conditional_price_remains_queryable_but_cannot_raise_profession_best(
        self,
    ):
        from stardew_guide.domain.crops import professions

        data = _fixture()
        conditional = copy.deepcopy(data["routes"]["410"][0])
        requirement = {"id": "native:conditional", "expected": True}
        conditional.update(
            conditionStatus="conditional", requirements=[requirement], gross=350132
        )
        conditional["steps"][-1].update(
            price=100000, requirements=[requirement], conditionStatus="conditional"
        )
        data["routes"]["410"].insert(0, conditional)
        value = professions.scenarios(data)["artisan"]
        self.assertEqual(len(value["routes"]["410"]), 2)
        self.assertGreater(value["routes"]["410"][0]["net"], 10000)
        self.assertIs(value["plants"][0]["best"], value["routes"]["410"][1])
        self.assertEqual(value["plants"][0]["seasonBestNet"], 587.25)


if __name__ == "__main__":
    unittest.main()
