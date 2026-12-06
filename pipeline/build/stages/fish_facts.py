"""在同一场景中补齐鱼价、加工价格和钓点资料。"""

import json
from pathlib import Path

from pipeline.data.fish_habitat_projection import content_counts, enrich
from pipeline.data.fishing_sites import build as build_fishing_sites
from pipeline.data.guide_context import IS_VANILLA
from pipeline.domain.fish import prices as fish_prices


def main():
    work = Path.cwd()
    rows = json.loads((work / "all-fish-data.json").read_text("utf8"))
    audit = json.loads((work / "all-fish-audit.json").read_text("utf8"))
    assert not audit["errors"], audit["errors"]
    assert len({row["id"] for row in rows}) == len(rows)
    assert audit["counts"] == content_counts(rows)
    if not IS_VANILLA:
        assert (
            next(
                row
                for row in rows
                if row["id"] == "FlashShifter.StardewValleyExpandedCP_Turretfish"
            )["prices"][2][3]
            == 30000
        )

    for row in rows:
        row.update(
            fish_prices.processing_prices(
                row["base"], rivera=row["contentPack"] == "RSV"
            )
        )
    enrich(rows, json.loads((work / "fish-habitats.json").read_text("utf8")))
    build_fishing_sites()
    (work / "fish-prices.json").write_text(
        json.dumps(rows, ensure_ascii=False, indent=2), "utf8"
    )


if __name__ == "__main__":
    main()
