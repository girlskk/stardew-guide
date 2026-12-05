"""Explicit price payload boundary, independent of captured/native adapter output."""

import sys
import unittest
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import stardew_guide.data.guide_context as guide_context

WORK = Path(__file__).resolve().parents[2]


class PriceEventProjectionContracts(unittest.TestCase):
    def test_price_payload_has_only_current_price_facts_and_is_fresh(self):
        price_rule = dict(
            eventId="5407917",
            contentPack="SVE",
            prices={"303": dict(base=300, active=450)},
            sourceRefs=["native-price-patch"],
        )
        complete = {
            "susan": dict(
                price_rule,
                playerScope="any-player",
                consumption=[
                    dict(
                        itemId="(O)348",
                        preserve=None,
                        baseEdibility=20,
                        activeEdibility=60,
                        sourceRefs=["native-consumption-patch"],
                    )
                ],
            )
        }
        original = deepcopy(complete)
        with patch.object(guide_context, "_price_events", return_value=complete):
            result = guide_context.price_events()
            self.assertEqual(result, {"susan": price_rule})
            self.assertEqual(
                list(result["susan"]),
                ["eventId", "contentPack", "prices", "sourceRefs"],
            )
            result["susan"]["prices"]["303"]["active"] = 1
            result["susan"]["sourceRefs"].append("local")
            self.assertEqual(complete, original)
            self.assertEqual(guide_context.price_events(), {"susan": price_rule})

    def test_empty_current_profile_stays_empty(self):
        with patch.object(guide_context, "_price_events", return_value={}):
            self.assertEqual(guide_context.price_events(), {})

    def test_missing_current_price_field_is_rejected(self):
        for omitted in ("eventId", "contentPack", "prices", "sourceRefs"):
            rule = dict(eventId="5407917", contentPack="SVE", prices={}, sourceRefs=[])
            del rule[omitted]
            with (
                self.subTest(field=omitted),
                patch.object(
                    guide_context, "_price_events", return_value={"susan": rule}
                ),
            ):
                with self.assertRaises(KeyError):
                    guide_context.price_events()


if __name__ == "__main__":
    unittest.main()
