"""Independent handwritten fish price contracts, without captured-data oracle."""

import subprocess
import sys
import unittest
from copy import deepcopy
from pathlib import Path

WORK = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(WORK / "pipeline/src"))


class FishPriceRuleContracts(unittest.TestCase):
    def test_fresh_import_and_calls_read_no_files_or_environment(self):
        script = r"""
import os
import sys
from pathlib import Path
from unittest.mock import patch

sys.path[:0] = sys.argv[1:]


def reject(*args, **kwargs):
    raise AssertionError("Pure fish prices must not read data or environment")


with (
    patch("builtins.open", reject),
    patch.object(Path, "open", reject),
    patch.object(Path, "read_text", reject),
    patch.object(Path, "read_bytes", reject),
    patch("os.getenv", reject),
    patch.object(os._Environ, "__getitem__", reject),
):
    from stardew_guide.domain.fish import prices

    assert prices.raw_prices(65) == [
        [65, 81, 97, 130],
        [81, 101, 121, 162],
        [97, 121, 145, 195],
    ]
    assert prices.processing_prices(167, rivera=False)["smoked"][0][0][2] == 501
    assert prices.processing_prices(65, rivera=True)["riveraPrices"][1][0] == 162
assert (
    not {
        "stardew_guide.data.guide_context",
        "stardew_guide.build.stages.scan_all_fish",
        "stardew_guide.build.stages.fish_report_render",
        "stardew_guide.data.content_packs",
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

    def test_raw_quality_then_profession_floor_and_axis_order(self):
        from stardew_guide.domain.fish import prices

        self.assertEqual(
            prices.raw_prices(65),
            [[65, 81, 97, 130], [81, 101, 121, 162], [97, 121, 145, 195]],
        )
        self.assertEqual(
            prices.raw_prices(167),
            [[167, 208, 250, 334], [208, 260, 312, 417], [250, 312, 375, 501]],
        )

    def test_smoked_all_profession_quality_and_artisan_axes(self):
        from stardew_guide.domain.fish import prices

        result = prices.processing_prices(65, rivera=False)
        self.assertEqual(list(result), ["smoked", "riveraPrices", "riveraSmoked"])
        self.assertEqual(
            result["smoked"],
            [
                [[130, 162, 195, 260], [162, 202, 243, 325], [195, 243, 292, 390]],
                [[182, 226, 273, 364], [227, 283, 341, 455], [273, 340, 409, 546]],
            ],
        )
        self.assertEqual(
            result["riveraPrices"],
            [[65, 81, 97, 130], [81, 101, 121, 162], [97, 121, 145, 195]],
        )
        self.assertEqual(result["riveraSmoked"], result["smoked"])

    def test_rivera_multiplication_before_final_integer_and_secret_stage(self):
        from stardew_guide.domain.fish import prices

        result = prices.processing_prices(65, rivera=True)
        self.assertEqual(
            result["riveraPrices"],
            [[130, 162, 194, 260], [162, 202, 242, 325], [195, 243, 291, 390]],
        )
        self.assertEqual(
            result["riveraSmoked"],
            [
                [[195, 243, 292, 390], [243, 303, 365, 487], [292, 364, 438, 585]],
                [[273, 340, 409, 546], [341, 425, 511, 682], [409, 510, 614, 819]],
            ],
        )
        self.assertEqual(
            result["smoked"],
            [
                [[130, 162, 195, 260], [162, 202, 243, 325], [195, 243, 292, 390]],
                [[182, 226, 273, 364], [227, 283, 341, 455], [273, 340, 409, 546]],
            ],
        )

    def test_double_base_before_quality_floor_and_existing_examples(self):
        from stardew_guide.domain.fish import prices

        self.assertEqual(
            prices.processing_prices(167, rivera=False)["smoked"][0][0][2], 501
        )
        self.assertEqual(
            prices.processing_prices(200, rivera=False)["smoked"][1][0][0], 560
        )
        self.assertEqual(
            prices.processing_prices(65, rivera=False)["smoked"][1][2][1], 340
        )

    def test_zero_and_float32_integer_boundary(self):
        from stardew_guide.domain.fish import prices

        self.assertEqual(prices.raw_prices(0), [[0, 0, 0, 0]] * 3)
        for rivera in (False, True):
            with self.subTest(rivera=rivera):
                result = prices.processing_prices(0, rivera=rivera)
                self.assertEqual(result["smoked"], [[[0, 0, 0, 0]] * 3] * 2)
                self.assertEqual(result["riveraPrices"], [[0, 0, 0, 0]] * 3)
                self.assertEqual(result["riveraSmoked"], [[[0, 0, 0, 0]] * 3] * 2)
        self.assertEqual(prices.raw_prices(16_777_217)[0][0], 16_777_217)
        result = prices.processing_prices(16_777_217, rivera=True)
        self.assertEqual(result["smoked"][0][0][0], 33_554_432)
        self.assertEqual(result["riveraPrices"][0][0], 33_554_432)
        self.assertEqual(result["riveraSmoked"][0][0][0], 50_331_648)

    def test_explicit_current_input_types_and_required_rivera(self):
        from stardew_guide.domain.fish import prices

        for base in (None, True, False, 65.0, "65", [], {}):
            with self.subTest(base=base):
                with self.assertRaises(TypeError):
                    prices.raw_prices(base)
                with self.assertRaises(TypeError):
                    prices.processing_prices(base, rivera=False)
        with self.assertRaises(ValueError):
            prices.raw_prices(-1)
        with self.assertRaises(ValueError):
            prices.processing_prices(-1, rivera=True)
        for rivera in (None, 0, 1, "RSV", [], {}):
            with self.subTest(rivera=rivera), self.assertRaises(TypeError):
                prices.processing_prices(65, rivera=rivera)
        with self.assertRaises(TypeError):
            prices.processing_prices(65)

    def test_inputs_and_independent_results_do_not_mutate_each_other(self):
        from stardew_guide.domain.fish import prices

        arguments = {"base": 65, "rivera": True}
        before = deepcopy(arguments)
        first = prices.processing_prices(**arguments)
        second = prices.processing_prices(**arguments)
        raw_first = prices.raw_prices(arguments["base"])
        raw_second = prices.raw_prices(arguments["base"])
        first["smoked"][0][0][0] = -1
        first["riveraPrices"][0][0] = -1
        first["riveraSmoked"][0][0][0] = -1
        raw_first[0][0] = -1
        self.assertEqual(second["smoked"][0][0][0], 130)
        self.assertEqual(second["riveraPrices"][0][0], 130)
        self.assertEqual(second["riveraSmoked"][0][0][0], 195)
        self.assertEqual(raw_second[0][0], 65)
        self.assertEqual(arguments, before)


if __name__ == "__main__":
    unittest.main()
