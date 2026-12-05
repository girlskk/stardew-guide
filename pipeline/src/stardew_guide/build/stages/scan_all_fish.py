"""Build the fish catalogue from the selected, independently verified asset profile."""

import json
import re
from pathlib import Path

from stardew_guide.data.guide_context import (
    DATA_ROOT,
    IS_VANILLA,
    PROFILE,
    asset,
    provenance,
    source_pack,
    vanilla_asset,
)
from stardew_guide.data.public_assets import asset_reference
from stardew_guide.domain.fish import prices as fish_prices
from stardew_guide.domain.fish.habitats import catch_profile
from stardew_guide.render.fish_habitat_ui import content_counts

W = Path.cwd()
objects = asset("Data/Objects")
fish_definitions = asset("Data/Fish")
fish_source = asset_reference(DATA_ROOT, "Data/Fish", content=not IS_VANILLA)
zh = asset("Strings/Objects.zh-CN")
vanilla = vanilla_asset("Data/Objects")
labels = {
    "FlashShifter.StardewValleyExpandedCP": "SVE",
    "Rafseazz.RSVCP": "山脊村",
    "EastScarp": "东斯卡普",
    "DN.SnS": "剑与魔法",
    "MadDog.HashtagBearFam": "熊家族",
}


def label(iid):
    if iid in vanilla:
        return "原版"
    return next(
        (name for prefix, name in labels.items() if iid.startswith(prefix)), "其他模组"
    )


def display(o):
    s = o.get("DisplayName", o["Name"])
    match = re.fullmatch(r"\[LocalizedText Strings\\Objects:([^\]]+)\]", s)
    return zh.get(match[1], o["Name"]) if match else s


rows = []
for iid, o in objects.items():
    if o.get("Category") != -4:
        continue
    base = o["Price"]
    content_pack = source_pack(iid, vanilla)
    if content_pack not in {"V", "MC", "MF", "AM", "SVE", "RSV", "ES", "SNS", "BF"}:
        raise ValueError("Fish needs a stable content owner: " + iid)
    rows.append(
        dict(
            id=iid,
            name=display(o),
            en=fish_definitions.get(iid, o["Name"]).split("/")[0],
            pack=label(iid),
            contentPack=content_pack,
            base=base,
            legendary="fish_legendary" in (o.get("ContextTags") or []),
            catchProfile=catch_profile(
                fish_definitions.get(iid),
                source_refs=[fish_source + "#" + iid]
                if iid in fish_definitions
                else [],
            ),
            source="Data/Objects",
            profile=PROFILE,
            prices=fish_prices.raw_prices(base),
        )
    )
rows.sort(key=lambda r: (-r["base"], r["name"]))
counts = content_counts(rows)
audit = dict(
    profile=PROFILE,
    provenance=provenance(),
    counts=counts,
    sources=[
        dict(
            name="原版资产" if IS_VANILLA else "当前模组运行资产",
            version=provenance()["gameVersion"],
            file="Data/Objects",
        )
    ],
    errors=[],
    pricePatches=[],
    vanillaPatches=[],
)
(W / "all-fish-data.json").write_text(
    json.dumps(rows, ensure_ascii=False, indent=2), "utf8"
)
(W / "all-fish-audit.json").write_text(
    json.dumps(audit, ensure_ascii=False, indent=2), "utf8"
)
# Bootstrap the catalogue for habitat/pond generation; fish_report enriches it later.
(W / "fish-prices.json").write_text(
    json.dumps(rows, ensure_ascii=False, indent=2), "utf8"
)
print(
    json.dumps(dict(profile=PROFILE, fish=len(rows), counts=counts), ensure_ascii=True)
)
