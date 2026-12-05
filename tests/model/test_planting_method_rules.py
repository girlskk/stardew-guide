"""Independent planting method facts, with handwritten prices and route choices."""

import subprocess
import sys
import unittest
from copy import deepcopy
from pathlib import Path

WORK = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(WORK), str(WORK / "pipeline/src")]


def _step(machine, *, count_in=1, count_out=1, minutes=800, days=None, bulk=False):
    return {
        "machine": machine,
        "preserve": None,
        "flavorKind": None,
        "requirements": [],
        "input": count_in,
        "count": count_out,
        "minutes": minutes,
        "days": days,
        "bulk": bulk,
        "rule": "rule:" + machine,
        "output": "product:" + machine,
    }


def _route(net, machines, *, steps=None, disabled=False, path="任意路径"):
    return {
        "net": net,
        "machines": list(machines),
        "disabled": disabled,
        "conditionStatus": "unconditional",
        "path": path,
        "rawCount": 2,
        "extraCost": [],
        "steps": [_step(machine) for machine in machines] if steps is None else steps,
    }


PEPPER_SEED = "Cornucopia_BellPepperSeeds"
PEPPERS = (
    "Cornucopia_BellPepper",
    "Cornucopia_BellPepperYellow",
    "Cornucopia_BellPepperOrange",
    "Cornucopia_BellPepperGreen",
)


def _fixture():
    objects = {
        "fruit": {"name": "水果显示", "price": 20, "category": -79},
        "veg": {"name": "蔬菜显示", "price": 10, "category": -75},
        "wood": {"name": "果树产物", "price": 50, "category": -79},
        "382": {"name": "煤炭", "price": 15, "category": -15},
    }
    routes = {
        "fruit": [
            _route(999, ["disabled"], disabled=True),
            _route(
                30, ["jar"], steps=[_step("jar", count_in=2, count_out=3)], path="首条"
            ),
            _route(30, ["jar"], path="并列后条"),
            _route(
                40,
                ["jar", "dry"],
                steps=[
                    _step("jar", count_in=2, count_out=3),
                    _step("dry", count_in=3, days=1, minutes=None),
                ],
                path="加工链",
            ),
        ],
        "veg": [_route(15, ["jar"], path="蔬菜加工")],
        "wood": [_route(70, ["wood-only"], path="木本加工")],
    }
    routes["fruit"][1]["extraCost"] = [("382", 1), ("other", 100), ("382", 2)]
    for item in PEPPERS:
        objects[item] = {
            "name": item,
            "price": 20 if item == PEPPERS[0] else 10,
            "category": -75,
        }
        routes[item] = deepcopy(
            routes["fruit"] if item == PEPPERS[0] else routes["veg"]
        )
    plants = [
        {
            "seed": "crop",
            "item": "fruit",
            "kind": "作物",
            "kindId": "crop",
            "yields": {"fruit": 2},
            "growth": 7,
            "regrow": -1,
            "harvests": 3,
            "cost": 5,
            "seedCost": 5,
            "seedPurchaseAvailable": True,
            "direct": 20,
            "seasonBestNet": 225,
            "seasonRawNet": 105,
        },
        {
            "seed": PEPPER_SEED,
            "item": PEPPERS[0],
            "kind": "作物",
            "kindId": "crop",
            "yields": {
                PEPPERS[0]: 1,
                PEPPERS[1]: 0.1,
                PEPPERS[2]: 0.1,
                PEPPERS[3]: 0.1,
            },
            "growth": 10,
            "regrow": 4,
            "harvests": 4,
            "cost": 7,
            "seedCost": 7,
            "seedPurchaseAvailable": True,
            "direct": 20,
            "seasonBestNet": 171,
            "seasonRawNet": 85,
        },
        {
            "seed": "tree",
            "item": "wood",
            "kind": "果树",
            "kindId": "fruit-tree",
            "yields": {"wood": 1},
            "growth": 28,
            "regrow": 1,
            "harvests": 28,
            "cost": None,
            "seedCost": None,
            "seedPurchaseAvailable": False,
            "direct": 50,
            "seasonBestNet": 1960,
            "seasonRawNet": 1400,
        },
    ]
    for plant in plants:
        plant.update(nativeSeedId=plant["seed"], harvestRuleId="normal")
    return {
        "plants": plants,
        "objects": objects,
        "routes": routes,
        "machines": {mid: [mid + "设备", mid] for mid in ("jar", "dry", "wood-only")},
    }


def _evaluate(data, *, profession="none", bear=False):
    from stardew_guide.domain.crops import planting_methods

    return planting_methods.evaluate(
        data["plants"],
        data["objects"],
        data["routes"],
        profession=profession,
        bear=bear,
    )


class PlantingMethodRuleContracts(unittest.TestCase):
    def test_fresh_import_and_real_calls_read_no_files_or_environment(self):
        script = r"""
import os
import sys
from pathlib import Path
from unittest.mock import patch

sys.path[:0] = sys.argv[1:]


def reject(*args, **kwargs):
    raise AssertionError("Pure planting methods must not read files or environment")


plants = [
    {
        "seed": "p",
        "item": "fruit",
        "kindId": "crop",
        "yields": {"fruit": 1},
        "harvests": 2,
        "regrow": 2,
        "seedCost": 5,
        "direct": 20,
        "seasonBestNet": 55,
        "seasonRawNet": 35,
    }
]
objects = {"fruit": {"price": 20, "category": -79}}
routes = {
    "fruit": [
        {
            "net": 30,
            "disabled": False,
            "conditionStatus": "unconditional",
            "machines": ["jar"],
            "rawCount": 1,
            "extraCost": [],
            "steps": [
                {"machine": "jar", "input": 1, "count": 1, "minutes": 800, "days": None}
            ],
        }
    ]
}
with (
    patch("builtins.open", reject),
    patch.object(Path, "open", reject),
    patch.object(Path, "read_text", reject),
    patch.object(Path, "read_bytes", reject),
    patch("os.getenv", reject),
    patch.object(os._Environ, "__getitem__", reject),
):
    from stardew_guide.domain.crops import planting_methods

    value = planting_methods.evaluate(
        plants, objects, routes, profession="none", bear=False
    )
    assert value["plants"]["p"]["jar"]["net"] == 55
    assert value["selectionRoutes"]["fruit"][0]["work"]["jar"]["days"] == 0.5
    assert (
        planting_methods.seasonal_net(
            plants[0], value["plants"]["p"]["jar"]["selections"]
        )
        == 55
    )
    assert planting_methods.seasonal_raw_sales(plants[0], objects) == {"fruit": 22}
    boundary = [
        {"amount": 1, "unitNet": 1e16},
        {"amount": 1, "unitNet": 1.0},
        {"amount": 1, "unitNet": 1.0},
    ]
    calendar = {"kindId": "crop", "harvests": 1, "regrow": -1, "seedCost": 0}
    assert planting_methods.seasonal_net(calendar, boundary) == 10000000000000002.0
    assert (
        planting_methods.seasonal_net(calendar, boundary, sequential=True)
        == 10000000000000000.0
    )
assert (
    not {
        "stardew_guide.data.guide_context",
        "stardew_guide.render.planting_methods",
        "stardew_guide.render.planting_selected",
        "stardew_guide.data.content_packs_crops",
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
            ],
            capture_output=True,
            text=True,
            encoding="utf8",
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_crop_catalogue_order_excludes_disabled_and_woody_only_sequences(self):
        value = _evaluate(_fixture())
        self.assertEqual(
            value["methods"],
            [
                {"id": "best", "mode": "best", "machines": ()},
                {"id": "raw", "mode": "raw", "machines": ()},
                {"id": "jar", "mode": "chain", "machines": ("jar",)},
                {"id": "jar|dry", "mode": "chain", "machines": ("jar", "dry")},
            ],
        )
        self.assertEqual(list(value["plants"]), ["crop", PEPPER_SEED])
        self.assertEqual(list(value["selectionPlans"]), ["crop", PEPPER_SEED, "tree"])
        self.assertNotIn(
            "usedDeviceIds",
            value,
            "Retired physical-device selection no longer emits an unused catalogue",
        )

    def test_explicit_route_indices_preserve_disabled_positions_and_tie_order(self):
        value = _evaluate(_fixture())
        self.assertEqual(
            [route["routeIndex"] for route in value["selectionRoutes"]["fruit"]],
            [1, 2, 3],
        )
        choice = value["plants"]["crop"]["jar"]
        self.assertEqual(
            choice["selections"],
            [{"item": "fruit", "amount": 2, "raw": 20, "routeIndex": 1, "unitNet": 30}],
        )
        self.assertEqual(choice["net"], 165)
        self.assertEqual(
            value["plants"]["crop"]["best"]["selections"][0]["routeIndex"], 3
        )

    def test_bell_pepper_four_outputs_and_missing_complete_chain(self):
        value = _evaluate(_fixture())
        self.assertEqual(value["plants"][PEPPER_SEED]["jar"]["net"], 131)
        self.assertEqual(
            value["plants"][PEPPER_SEED]["jar"]["selections"],
            [
                {
                    "item": PEPPERS[0],
                    "amount": 1,
                    "raw": 20,
                    "routeIndex": 1,
                    "unitNet": 30,
                },
                *[
                    {
                        "item": item,
                        "amount": 0.1,
                        "raw": 10,
                        "routeIndex": 0,
                        "unitNet": 15,
                    }
                    for item in PEPPERS[1:]
                ],
            ],
        )
        self.assertNotIn("jar|dry", value["plants"][PEPPER_SEED])
        self.assertEqual(
            [
                selection["routeIndex"]
                for selection in value["plants"][PEPPER_SEED]["best"]["selections"]
            ],
            [3, 0, 0, 0],
        )
        self.assertEqual(value["plants"][PEPPER_SEED]["best"]["net"], 171)
        self.assertEqual(value["plants"][PEPPER_SEED]["raw"]["net"], 85)
        self.assertNotIn("bestPresentation", value)

    def test_same_value_best_remains_raw_and_no_route_still_has_raw(self):
        data = _fixture()
        data["routes"]["fruit"] = [_route(20, ["jar"])]
        for item in PEPPERS[1:]:
            data["routes"][item] = []
        value = _evaluate(data)
        self.assertEqual(
            value["plants"]["crop"]["best"]["selections"][0]["routeIndex"], None
        )
        self.assertEqual(
            value["plants"]["crop"]["best"]["selections"][0]["unitNet"], 20
        )
        self.assertNotIn("jar", value["plants"][PEPPER_SEED])
        self.assertEqual(value["selectionRoutes"][PEPPERS[1]], [])
        self.assertEqual(
            value["plants"][PEPPER_SEED]["best"]["selections"][1]["routeIndex"], None
        )
        from stardew_guide.render.planting_methods import build

        methods, _ = build(
            data, profession="none", bear=False, times=lambda route: "时间"
        )
        self.assertIn(
            PEPPERS[1] + "直接出售", methods["plants"][PEPPER_SEED]["best"]["path"]
        )

    def test_seasonal_net_unknown_zero_harvest_and_regrowth(self):
        from stardew_guide.domain.crops import planting_methods

        selections = [{"amount": 0.5, "unitNet": 40}, {"amount": 0.25, "unitNet": 15}]
        self.assertEqual(
            planting_methods.seasonal_net(
                {"kindId": "crop", "regrow": 3, "harvests": 4, "seedCost": 7},
                selections,
            ),
            88,
        )
        self.assertEqual(
            planting_methods.seasonal_net(
                {"kindId": "crop", "regrow": -1, "harvests": 4, "seedCost": 7},
                selections,
            ),
            67,
        )
        self.assertEqual(
            planting_methods.seasonal_net(
                {"kindId": "crop", "regrow": -1, "harvests": 0, "seedCost": 7},
                selections,
            ),
            -7,
        )
        self.assertEqual(
            planting_methods.seasonal_net(
                {"kindId": "crop", "regrow": 3, "harvests": 0, "seedCost": 0},
                selections,
            ),
            0,
        )
        self.assertIsNone(
            planting_methods.seasonal_net(
                {"kindId": "crop", "regrow": -1, "harvests": 3, "seedCost": None},
                selections,
            )
        )
        self.assertIsNone(
            planting_methods.seasonal_net(
                {"kindId": "crop", "regrow": -1, "harvests": 3, "seedCost": 0}, None
            )
        )
        data = _fixture()
        data["plants"][0].update(seedCost=None, seasonRawNet=None, seasonBestNet=None)
        self.assertTrue(
            all(
                choice["net"] is None
                for choice in _evaluate(data)["plants"]["crop"].values()
            )
        )

    def test_selected_route_work_coal_and_unscaled_batch_days(self):
        value = _evaluate(_fixture())
        first = value["selectionRoutes"]["fruit"][0]
        self.assertEqual(
            first["work"], {"jar": {"days": 0.25, "batches": 0.5, "bulk": False}}
        )
        self.assertEqual(
            (first["coalUnits"], first["coalReferencePrice"], first["batchDays"]),
            (1.5, 15, 0.5),
        )
        chain = value["selectionRoutes"]["fruit"][2]
        self.assertEqual(
            chain["work"],
            {
                "jar": {"days": 0.25, "batches": 0.5, "bulk": False},
                "dry": {"days": 0.5, "batches": 0.5, "bulk": False},
            },
        )
        self.assertEqual(
            (chain["coalUnits"], chain["coalReferencePrice"], chain["batchDays"]),
            (0, 0, 1.5),
        )
        data = _fixture()
        data["routes"]["fruit"][1]["extraCost"] = [("382", 0)]
        zero_coal = _evaluate(data)["selectionRoutes"]["fruit"][0]
        self.assertEqual(
            (zero_coal["coalUnits"], zero_coal["coalReferencePrice"]), (0, 0)
        )

    def test_distinct_compensated_and_sequential_seasonal_accumulation(self):
        from stardew_guide.domain.crops import planting_methods

        plant = {"kindId": "crop", "harvests": 1, "regrow": -1, "seedCost": 0}
        selections = [
            {"amount": 1, "unitNet": 1e16},
            {"amount": 1, "unitNet": 1.0},
            {"amount": 1, "unitNet": 1.0},
        ]
        self.assertEqual(
            planting_methods.seasonal_net(plant, selections), 10000000000000002.0
        )
        self.assertEqual(
            planting_methods.seasonal_net(plant, selections, sequential=False),
            10000000000000002.0,
        )
        self.assertEqual(
            planting_methods.seasonal_net(plant, selections, sequential=True),
            10000000000000000.0,
        )
        mixed = [
            {"amount": 1, "unitNet": 1e16},
            {"amount": 1, "unitNet": 1},
            {"amount": 1, "unitNet": 1},
        ]
        self.assertEqual(
            planting_methods.seasonal_net(plant, mixed), 10000000000000000.0
        )
        with self.assertRaises(TypeError):
            planting_methods.seasonal_net(plant, selections, sequential=1)

    def test_profession_bear_and_four_output_raw_prices_are_explicit(self):
        from stardew_guide.domain.crops import planting_methods

        expected = {"none": 20, "nonartisan": 22, "artisan": 22, "rancher": 20}
        for profession, price in expected.items():
            with self.subTest(profession=profession):
                value = _evaluate(_fixture(), profession=profession)
                self.assertEqual(value["selectionPlans"]["crop"][0]["raw"], price)
                self.assertEqual(value["selectionPlans"][PEPPER_SEED][0]["raw"], price)
                self.assertEqual(
                    [
                        entry["raw"]
                        for entry in value["selectionPlans"][PEPPER_SEED][1:]
                    ],
                    [11 if profession in ("nonartisan", "artisan") else 10] * 3,
                )
        data = _fixture()
        data["objects"]["410"] = {"price": 20, "category": -79}
        data["plants"][0].update(item="410", yields={"410": 1})
        self.assertEqual(
            _evaluate(data, profession="none", bear=True)["selectionPlans"]["crop"][0][
                "raw"
            ],
            60,
        )
        self.assertEqual(
            _evaluate(data, profession="artisan", bear=True)["selectionPlans"]["crop"][
                0
            ]["raw"],
            66,
        )
        data = _fixture()
        self.assertEqual(
            planting_methods.seasonal_raw_sales(data["plants"][0], data["objects"]),
            {"fruit": 22},
        )
        self.assertEqual(
            planting_methods.seasonal_raw_sales(data["plants"][1], data["objects"]),
            {PEPPERS[0]: 22, **{item: 11 for item in PEPPERS[1:]}},
        )
        self.assertEqual(
            _evaluate(data, profession="artisan")["selectionPlans"][PEPPER_SEED][1][
                "raw"
            ],
            11,
        )

    def test_no_current_machine_or_personal_progress_limits_coverage(self):
        data = _fixture()
        data["progress"] = {
            "public": False,
            "recipes": [],
            "placedMachines": {},
            "storedMachines": {},
        }
        data["machines"] = {}
        value = _evaluate(data)
        self.assertEqual(
            [method["id"] for method in value["methods"]],
            ["best", "raw", "jar", "jar|dry"],
        )
        self.assertEqual(len(value["selectionRoutes"]["fruit"]), 3)
        for plant in data["plants"]:
            plant["kindId"] = "fruit-tree"
        self.assertEqual(_evaluate(data)["plants"], {})
        self.assertEqual(
            list(_evaluate(data)["selectionPlans"]), ["crop", PEPPER_SEED, "tree"]
        )

    def test_display_text_does_not_control_facts_or_adapter_time(self):
        from stardew_guide.render.planting_methods import build

        data = _fixture()
        before = _evaluate(data)
        before_adapter = build(
            data, profession="none", bear=False, times=lambda route: "time"
        )
        for plant in data["plants"]:
            plant["kind"] = "arbitrary display"
        self.assertEqual(
            build(data, profession="none", bear=False, times=lambda route: "time"),
            before_adapter,
        )
        for obj in data["objects"].values():
            obj["name"] = "changed label"
        for routes in data["routes"].values():
            for route in routes:
                route["path"] = "直接出售"
        self.assertEqual(_evaluate(data), before)
        data = _fixture()
        data["routes"]["fruit"][3]["path"] = "直接出售"
        methods, facts = build(
            data, profession="none", bear=False, times=lambda route: "typed-route-time"
        )
        self.assertEqual(methods["plants"]["crop"]["best"]["time"], "typed-route-time")
        self.assertNotIn("options", methods)
        self.assertFalse(
            any(key in methods for key in ("machineProgress", "machineAvailability"))
        )
        self.assertEqual(
            facts["plants"]["crop"]["best"]["selections"][0]["routeIndex"], 3
        )

    def test_selected_way_catalogue_includes_raw_and_complete_ordered_routes(self):
        from unittest.mock import patch

        from stardew_guide.render.planting_methods import build
        from stardew_guide.render.planting_selected import enrich_selected

        data = _fixture()
        data["routes"]["independent"] = [_route(10, ["other-only"])]
        data["machines"]["other-only"] = ["任意同名设备", "other-only"]
        methods, facts = build(
            data, profession="none", bear=False, times=lambda route: ""
        )
        methods["machineNames"] = {
            mid: values[0] for mid, values in data["machines"].items()
        }
        with patch(
            "stardew_guide.render.planting_selected.route_packs", return_value=[]
        ):
            enrich_selected(methods, data, facts)
        self.assertEqual(
            methods["selectionDevices"],
            [
                {
                    "id": "raw",
                    "name": "直接出售（不加工）",
                    "chain": False,
                    "machines": [],
                },
                {"id": "jar", "name": "jar设备", "chain": False, "machines": ["jar"]},
                {
                    "id": "other-only",
                    "name": "任意同名设备",
                    "chain": False,
                    "machines": ["other-only"],
                },
                {
                    "id": "wood-only",
                    "name": "wood-only设备",
                    "chain": False,
                    "machines": ["wood-only"],
                },
                {
                    "id": "chain:jar|dry",
                    "name": "jar设备 ＋ dry设备",
                    "chain": True,
                    "machines": ["jar", "dry"],
                },
            ],
        )
        self.assertEqual(
            [route["selectionId"] for route in methods["selectionRoutes"]["fruit"]],
            ["jar", "jar", "chain:jar|dry"],
        )
        self.assertEqual(
            methods["selectionRoutes"]["wood"][0]["selectionId"], "wood-only"
        )
        self.assertNotIn("options", methods)

    def test_inputs_and_mutable_results_are_isolated(self):
        data = _fixture()
        before = deepcopy(data)
        value = _evaluate(data)
        value["selectionRoutes"]["fruit"][0]["machines"].append("invented")
        value["selectionRoutes"]["fruit"][0]["work"]["jar"]["days"] = 999
        value["selectionPlans"]["crop"][0]["raw"] = 999
        self.assertEqual(data, before)
        again = _evaluate(data)
        self.assertEqual(again["selectionRoutes"]["fruit"][0]["machines"], ["jar"])
        self.assertEqual(
            again["selectionRoutes"]["fruit"][0]["work"]["jar"]["days"], 0.25
        )
        self.assertEqual(again["selectionPlans"]["crop"][0]["raw"], 20)

    def test_same_display_paths_keep_four_distinct_item_and_rule_identities(self):
        from stardew_guide.render.planting_methods import build

        data = _fixture()
        data["routes"][PEPPERS[0]][1]["path"] = "相同名称"
        for item in PEPPERS[1:]:
            data["routes"][item][0]["path"] = "相同名称"
        methods, facts = build(
            data, profession="none", bear=False, times=lambda route: "同一时长"
        )
        value = methods["plants"][PEPPER_SEED]["jar"]
        self.assertEqual(value["path"], "；".join(["相同名称"] * 4))
        self.assertEqual(value["net"], 131)
        self.assertEqual(
            [
                selection["item"]
                for selection in facts["plants"][PEPPER_SEED]["jar"]["selections"]
            ],
            list(PEPPERS),
        )
        self.assertEqual(value["time"], "同一时长")
        for index, item in enumerate(PEPPERS):
            data["routes"][item][1 if index == 0 else 0]["path"] = "改译" + str(index)
        changed, changed_facts = build(
            data, profession="none", bear=False, times=lambda route: "同一时长"
        )
        self.assertEqual(
            changed["plants"][PEPPER_SEED]["jar"]["path"],
            "；".join("改译" + str(index) for index in range(4)),
        )
        self.assertEqual(changed_facts, facts)
        expected_best = ["加工链", "改译1", "改译2", "改译3"]
        self.assertEqual(
            changed["plants"][PEPPER_SEED]["best"]["path"], "；".join(expected_best)
        )
        self.assertEqual(changed["plants"][PEPPER_SEED]["best"]["time"], "同一时长")

    def test_kind_id_is_required_even_for_woody_or_empty_choice_records(self):
        from stardew_guide.domain.crops import planting_methods

        for invalid in (None, True, 1, "", "作物", "tree", "crop ", [], {}):
            for index in (0, 2):
                with (
                    self.subTest(invalid=invalid, index=index),
                    self.assertRaisesRegex(ValueError, "kindId"),
                ):
                    data = _fixture()
                    data["plants"][index]["kindId"] = invalid
                    _evaluate(data)
        for index in (0, 2):
            data = _fixture()
            del data["plants"][index]["kindId"]
            with self.assertRaisesRegex(ValueError, "kindId"):
                _evaluate(data)
        plant = _fixture()["plants"][0]
        del plant["kindId"]
        with self.assertRaisesRegex(ValueError, "kindId"):
            planting_methods.seasonal_net(plant, None)
        with self.assertRaisesRegex(ValueError, "kindId"):
            planting_methods.seasonal_raw_sales(plant, {})

    def test_current_contracts_have_no_implicit_profession_or_crop_fallback(self):
        from stardew_guide.domain.crops import planting_methods

        data = _fixture()
        with self.assertRaises(ValueError):
            _evaluate(data, profession="old-artisan")
        with self.assertRaises(TypeError):
            _evaluate(data, bear=1)
        data["plants"].append(deepcopy(data["plants"][0]))
        with self.assertRaises(ValueError):
            _evaluate(data)
        with self.assertRaises(TypeError):
            planting_methods.evaluate([], {}, {})


if __name__ == "__main__":
    unittest.main()
