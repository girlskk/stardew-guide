"""Independent native animal-product sale cases, without adapter snapshots."""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.domain.crops.prices import sale_price

WORK = Path(__file__).resolve().parents[2]


class AnimalProductSaleContracts(unittest.TestCase):
    def test_artifact_book_uses_native_eligibility_not_the_dinosaur_identity(self):
        # Dinosaur Egg has native Type=Arch; a changed display name or another
        # native artifact must receive the same rule. An egg with another Type
        # must not receive the book bonus just because its ID is familiar.
        for native in ("107", "another-native-artifact"):
            self.assertEqual(
                sale_price(
                    native, 0, 350, "none", artifact_eligible=True, artifact_book=True
                ),
                1050,
            )
        self.assertEqual(
            sale_price(
                "107", 0, 350, "none", artifact_eligible=False, artifact_book=True
            ),
            350,
        )
        self.assertEqual(
            sale_price(
                "107", 0, 350, "none", artifact_eligible=True, artifact_book=False
            ),
            350,
        )

    def test_quality_truncates_before_book_multiplier(self):
        qualities = (0, 1, 2, 4)
        self.assertEqual(
            [
                sale_price(
                    "107",
                    0,
                    350,
                    "none",
                    quality,
                    artifact_eligible=True,
                    artifact_book=True,
                )
                for quality in qualities
            ],
            [1050, 1311, 1575, 2100],
        )

    def test_unaffected_products_preserve_native_profession_rules(self):
        qualities = (0, 1, 2, 4)
        self.assertEqual(
            [
                sale_price(
                    "184",
                    -6,
                    125,
                    "rancher",
                    quality,
                    rancher_eligible=True,
                    artifact_book=True,
                )
                for quality in qualities
            ],
            [150, 187, 224, 300],
        )
        self.assertEqual(
            sale_price(
                "430", -17, 625, "rancher", rancher_eligible=False, artifact_book=True
            ),
            625,
        )
        self.assertEqual(
            sale_price(
                "107",
                0,
                350,
                "rancher",
                rancher_eligible=False,
                artifact_eligible=True,
                artifact_book=True,
            ),
            1050,
        )


if __name__ == "__main__":
    unittest.main()
