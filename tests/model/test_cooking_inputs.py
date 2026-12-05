"""Shared input-state contracts with independent native-shaped source facts."""

import sys
import unittest
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.data import cooking_inputs

WORK = Path(__file__).resolve().parents[2]


def fixture():
    objects = {
        native: dict(Name="Same display name", Price=10)
        for native in ("24", "613", "296", "289", "194", "139", "128", "812", "holder")
    }
    sources = dict(
        profile="vanilla",
        sourceRoot=WORK / "data_sources",
        internalItems=[dict(id="(O)holder")],
        assets={
            "Data/Objects": objects,
            "Data/CookingRecipes": {"Fried Egg": "176 1/10 10/194 1"},
        },
        entries={
            ("vanilla", asset): dict(origin="game", id=asset)
            for asset in ("Data/Objects", "Data/CookingRecipes")
        },
    )
    plants = [
        dict(seed="472", kindId="crop", yields={"24": 1}),
        dict(seed="472", kindId="crop", yields={"24": 1}),
        dict(seed="633", kindId="fruit-tree", yields={"613": 1}),
        dict(seed="native-bush", kindId="bush", yields={"296": 1}),
        dict(seed="not-a-user-item", kindId="crop", yields={"holder": 1, "missing": 1}),
    ]
    fish = [dict(id="139", prices=[[75, 93, 112, 150]])]
    animals = dict(products=[dict(id="289")])
    ponds = dict(
        fish=[
            dict(
                id="139",
                canPond=True,
                roePrice=67,
                rewards=[
                    dict(id="812", reachable=True, roe=True, rewardRuleId="salmon-roe"),
                    dict(
                        id="812", reachable=False, roe=True, rewardRuleId="unreachable"
                    ),
                ],
            ),
            dict(
                id="128",
                canPond=True,
                roePrice=130,
                rewards=[
                    dict(
                        id="812",
                        reachable=True,
                        roe=True,
                        rewardRuleId="pufferfish-roe",
                    )
                ],
            ),
            dict(
                id="locked",
                canPond=False,
                rewards=[
                    dict(
                        id="812", reachable=True, roe=True, rewardRuleId="not-pondable"
                    )
                ],
            ),
        ]
    )
    return sources, dict(
        crops=dict(visiblePlants=plants), fish=fish, animals=animals, ponds=ponds
    )


class CookingInputTests(unittest.TestCase):
    def test_tags_keep_native_identity_properties_and_capture_mechanism(self):
        egg = dict(
            Name="Native Egg+",
            Category=-5,
            ContextTags=["MAYO_ITEM"],
            DisplayName="任意译名",
        )
        original = deepcopy(egg)
        self.assertEqual(
            cooking_inputs.object_tags("Opaque-ID", egg, {}),
            {"id_o_opaque-id", "item_native_egg_", "category_egg", "mayo_item"},
        )
        self.assertEqual(egg, original)
        native_fish = dict(Name="Same display name", Category=-4)
        definitions = {
            "159": "Native/fish/rod",
            "715": "Native/trap/any",
            "139": "Native/fish/rod",
        }
        self.assertIn(
            "fish_legendary",
            cooking_inputs.object_tags("159", native_fish, definitions),
        )
        self.assertIn(
            "fish_crab_pot", cooking_inputs.object_tags("715", native_fish, definitions)
        )
        self.assertIn(
            "fish_rod", cooking_inputs.object_tags("139", native_fish, definitions)
        )
        self.assertFalse(
            any(
                tag.startswith("fish_")
                for tag in cooking_inputs.object_tags(
                    "unproved", native_fish, {"unproved": {"kind": "rod"}}
                )
            )
        )

    def test_quality_sources_deduplicate_and_roe_keeps_each_native_preserve(self):
        sources, inputs = fixture()
        original = deepcopy((sources, inputs))
        owners = {native: "V" for native in sources["assets"]["Data/Objects"]}
        owners["289"] = "SVE"
        with patch.object(cooking_inputs, "object_owners", return_value=owners):
            states = cooking_inputs.build_input_states(sources, **inputs)
        self.assertEqual((sources, inputs), original)
        self.assertEqual(
            set(states), {"(O)" + native for native in owners if native != "holder"}
        )
        for native in ("24", "613", "139", "289"):
            self.assertEqual(
                [row["quality"] for row in states["(O)" + native]], [0, 1, 2, 4]
            )
        self.assertEqual([row["quality"] for row in states["(O)296"]], [0])
        self.assertEqual([row["quality"] for row in states["(O)194"]], [0, 2])
        self.assertEqual(
            states["(O)24"][0]["sourceRefs"],
            [
                "public-data:game:Data/Objects#24",
                "crop-page-model.json#visiblePlants/472/yields/24",
            ],
        )
        self.assertEqual(
            states["(O)194"][1]["sourceRefs"],
            ["public-data:game:Data/CookingRecipes#Fried Egg"],
        )
        self.assertTrue(all(row["contentPack"] == "SVE" for row in states["(O)289"]))
        self.assertTrue(all(row["priceSource"] == "fish" for row in states["(O)139"]))
        self.assertEqual(
            [
                (row["quality"], row["preserve"], row.get("basePrice"))
                for row in states["(O)812"]
            ],
            [(0, None, None), (0, "(O)139", 67), (0, "(O)128", 130)],
        )
        self.assertEqual(
            states["(O)812"][1]["sourceRefs"], ["fish-ponds.json#139/salmon-roe"]
        )
        self.assertEqual(
            states["(O)812"][2]["sourceRefs"], ["fish-ponds.json#128/pufferfish-roe"]
        )

    def test_incomplete_capture_quality_matrix_is_rejected(self):
        sources, inputs = fixture()
        inputs["fish"][0]["prices"] = [[75, 93, 112]]
        with patch.object(
            cooking_inputs,
            "object_owners",
            return_value={native: "V" for native in sources["assets"]["Data/Objects"]},
        ):
            with self.assertRaisesRegex(ValueError, "four native quality prices"):
                cooking_inputs.build_input_states(sources, **inputs)


if __name__ == "__main__":
    unittest.main()
