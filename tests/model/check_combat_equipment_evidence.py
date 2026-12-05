"""Finite source-versus-catalogue acceptance for current combat equipment.

This check accepts the explicit same-batch candidate or formal evidence root.
It does not collect game data or build the product.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

# Disable bytecode writes before importing local modules in standalone checks.
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
from stardew_guide.data.combat_equipment import BUFF_FIELDS, STAT_FIELDS, build  # noqa: E402
from stardew_guide.data.public_assets import read_asset, source_path  # noqa: E402
from stardew_guide.data.public_definitions import project_definitions  # noqa: E402


def check(package):
    def read(relative):
        return json.loads((package / relative).read_text("utf8"))

    vanilla, modded = build(package, "vanilla"), build(package, "modded")
    original = {row["id"]: row for row in vanilla["equipment"]}
    current = {row["id"]: row for row in modded["equipment"]}
    items = {row["id"]: row for row in modded["items"]}
    vraw = read_asset(package / "assets", "Data/Weapons")
    mraw = read_asset(package / "assets", "Data/Weapons", content=True)
    assert {key for key in original if key.startswith("(W)")} == {
        "(W)" + key for key in vraw
    }
    assert {key for key in current if key.startswith("(W)")} == {
        "(W)" + key for key in mraw
    }
    for table, rows in ((vraw, original), (mraw, current)):
        for key, native in table.items():
            row = rows["(W)" + key]
            if row["categoryId"] == "ranged":
                assert all(value is None for value in row["stats"].values()), key
            else:
                for source_field, field in STAT_FIELDS.items():
                    assert row["stats"][field] == native.get(source_field), (key, field)
            assert row["id"] == row["itemId"]
    assert original["(W)65"]["name"] and vraw["65"]["SpriteIndex"] == 65
    assert vraw["65"]["Texture"].replace("\\", "/") == "TileSheets/weapons"
    for key in ("32", "33", "34"):
        assert original["(W)" + key]["categoryId"] == "ranged"
        assert original["(W)" + key]["ammoIds"]
    assert current["(W)DN.SnS_Bow"]["ammoIds"]
    assert current["(W)DN.SnS_longlivetheking_gun"]["ammoIds"]
    assert current["(W)DN.SnS_PaladinShield"]["stats"]["armorValue"] == 35
    assert (
        current["(W)FlashShifter.StardewValleyExpandedCP_Heavy_Shield"]["stats"][
            "armorValue"
        ]
        is None
    )
    assert (
        current["(W)4"]["categoryId"] == "melee"
        and current["(W)4"]["stats"]["armorValue"] is None
    )
    assert current["(W)4"]["modifiedBy"] == ["SVE"]
    assert current["(W)4"]["vanilla"]["stats"] == original["(W)4"]["stats"]
    assert (
        current["(W)4"]["vanilla"]["mechanismText"] == original["(W)4"]["mechanismText"]
    )
    assert (
        current["(W)4"]["vanilla"]["specialAction"] == original["(W)4"]["specialAction"]
    )
    assert all(
        row["specialAction"] and not row["mechanismText"]
        for row in [*vanilla["equipment"], *modded["equipment"]]
        if row["categoryId"] == "melee"
    )
    assert "举剑格挡" in original["(W)62"]["specialAction"]["text"]
    assert "范围重击" in original["(W)63"]["specialAction"]["text"]
    assert "4次快速刺击" in original["(W)64"]["specialAction"]["text"]
    assert all(
        "不触发" in original["(W)" + key]["specialAction"]["text"]
        for key in ("47", "53", "66")
    )
    assert all(
        row["specialAction"] is None
        for row in [*vanilla["equipment"], *modded["equipment"]]
        if row["categoryId"] != "melee"
    )
    assert original["(W)4"]["acquisitions"][0]["shopName"] == "探险家公会"
    assert (
        current["(W)DN.SnS_ArtificerShield"]["usageSummary"]
        == "主手／副手；使用护甲容量"
    )
    shield_projectiles = next(
        effect
        for effect in current["(W)DN.SnS_ArtificerShield"]["effects"]
        if effect["id"].endswith(":projectiles")
    )
    assert shield_projectiles["summary"] == "主手或副手持有：远程弹药伤害×175%（取整）"
    assert (
        shield_projectiles["value"] == 1.75
        and shield_projectiles["unit"] == "multiplier"
    )
    assert all(
        effect.get("overview") is False
        for row in modded["equipment"]
        for effect in row["effects"]
        if effect["id"] == row["itemId"] + ":shield-capacity"
    )
    assert current["(O)863"]["modifiedBy"] == ["SNS"]
    assert current["(O)863"]["vanilla"]["effects"] == original["(O)863"]["effects"]
    knapsack = current["(S)MadDog.HashtagBearFam_GathererKnapsack"]
    assert {
        effect["stat"]: effect["value"]
        for effect in knapsack["effects"]
        if effect["stat"]
    } == {"MiningLevel": 2, "LuckLevel": 2, "Speed": 2, "MagneticRadius": 64}
    assert (
        next(
            effect
            for effect in knapsack["effects"]
            if effect["stat"] == "MagneticRadius"
        )["unit"]
        == "pixel"
    )
    flower = current["(S)MadDog.HashtagBearFam_PrismaticFlower"]
    assert {
        effect["stat"]: effect["value"]
        for effect in flower["effects"]
        if effect["stat"]
    } == {"FarmingLevel": 7}
    fish = current["(S)MadDog.HashtagBearFam_PrismaticFish"]
    assert {
        effect["stat"]: effect["value"] for effect in fish["effects"] if effect["stat"]
    } == {"FarmingLevel": 5, "FishingLevel": -10, "ForagingLevel": 5}
    for key in ("Stuffed_Kraken", "Stuffed_Bear", "Stuffed_Dog"):
        row = current["(O)MadDog.HashtagBearFam_" + key]
        assert any(effect.get("conditions") for effect in row["effects"])
    assert items["(O)MadDog.HashtagBearFam_BearFamilyKeyChain"]["requires"] == ["SNS"]
    # Check every currently materialized wearable's complete numeric fields,
    # including noncombat stats and negatives, against the real runtime Buff.
    wearables = read_asset(
        package / "assets", "spacechase0.SpaceCore/WearableData", content=True
    )
    buffs = read_asset(package / "assets", "Data/Buffs", content=True)
    for item_id, definition in wearables.items():
        buff_id = definition["BuffIdToApply"]
        expected = {
            key: value
            for key, value in buffs[buff_id]["Effects"].items()
            if key in BUFF_FIELDS and value != 0
        }
        prefix = "wearable:" + item_id + ":" + buff_id + ":"
        effects = (
            current[item_id]["effects"]
            if item_id in current
            else items[item_id]["heldEffect"]["effects"]
        )
        actual = {
            effect["stat"]: effect["value"]
            for effect in effects
            if effect["id"].startswith(prefix) and effect["stat"]
        }
        assert actual == expected, (item_id, actual, expected)
    disabled = {
        "(TR)DN.SnS_" + key + "Keychain"
        for key in ("Book", "Emeritus", "HectorWolf", "OwlBoy")
    }
    assert disabled <= set(items) and not disabled.intersection(current)
    assert disabled == {row["id"] for row in modded["coverage"]["notEnabled"]}
    assert "(O)DN.SnS_destykeychain" in current
    held_ids = {
        "(T)DN.SnS_Stygium" + kind for kind in ("Hoe", "Pickaxe", "Axe", "WateringCan")
    }
    held_ids.update({"(O)DN.SnS_StygiumOre", "(O)DN.SnS_StygiumBar"})
    assert {
        identity for identity, item in items.items() if item["heldEffect"] is not None
    } == held_ids
    assert not held_ids.intersection(current)
    assert all(
        row["nativeType"] != "T"
        for row in current.values()
        if row["categoryId"] == "trinkets"
    )
    assert {
        row["id"] for row in current.values() if row["categoryId"] == "trinkets"
    } == {
        *(row["id"] for row in original.values() if row["categoryId"] == "trinkets"),
        "(O)DN.SnS_destykeychain",
        "(O)MadDog.HashtagBearFam_BearFamilyKeyChain",
    }
    assert all("heldEffect" in row for row in [*vanilla["items"], *modded["items"]])
    knapsack_offers = current["(S)MadDog.HashtagBearFam_GathererKnapsack"][
        "acquisitions"
    ]
    assert any(
        row.get("shopId") == "MadDog.HashtagBearFam_GunShop"
        and row["price"] == 2500
        and not row["isRecipe"]
        for row in knapsack_offers
    )
    assert all(
        "；；" not in row["conditionText"] and not row["conditionText"].startswith("；")
        for row in knapsack_offers
    )
    assert all(
        row["acquisitionStatusText"]
        for row in [
            *vanilla["items"],
            *vanilla["equipment"],
            *modded["items"],
            *modded["equipment"],
        ]
    )
    for rows in (original, current):
        for identity, fragment in (
            ("(W)65", "女巫屋"),
            ("(W)4", "五彩碎片"),
            ("(W)53", "gotGoldenScythe"),
            ("(W)14", "不能把5%"),
            ("(W)51", "不能把5%"),
        ):
            assert any(
                fragment in row["text"] + row["conditionText"]
                for row in rows[identity]["acquisitions"]
            ), identity
    assert any(
        row.get("isRecipe")
        and row["kind"] == "recipe-shop"
        and "制作配方" in row["text"]
        for row in original["(O)801"]["acquisitions"]
    )
    tailor_sources = read_asset(package / "assets", "Data/TailoringRecipes")
    for recipe in tailor_sources:
        outputs = [
            value
            for value in [
                recipe["CraftedItemId"],
                recipe["CraftedItemIdFeminine"],
                *(recipe["CraftedItemIds"] or []),
            ]
            if value
        ]
        for identity in outputs:
            if identity not in original:
                continue
            record = next(
                row
                for row in original[identity]["acquisitions"]
                if row.get("recipeId") == recipe["Id"]
            )
            assert [material["slot"] for material in record["materials"]] == [
                "left",
                "right",
            ]
            assert record["materials"][0]["requiredTags"] == recipe["FirstItemTags"]
            assert record["materials"][1]["requiredTags"] == recipe["SecondItemTags"]
            assert record["materials"][1]["consumed"] == recipe["SpendRightItem"]
            assert not record["requires"]
    for row in modded["equipment"]:
        for record in row["acquisitions"]:
            if record["kind"] == "tailoring":
                for material in record["materials"]:
                    label = "左槽：" if material["slot"] == "left" else "右槽："
                    assert material["count"] == 1 and material["text"].startswith(label)
                    if material["itemIds"]:
                        assert material["text"] == label + "／".join(
                            items[key]["name"] for key in material["itemIds"]
                        )
                assert not any(
                    items[key]["pack"] != "V"
                    and items[key]["pack"] in record["requires"]
                    for material in record["materials"]
                    for key in material["itemIds"]
                )
    assert "(M)CursedMannequinMale" in items and "(M)CursedMannequinFemale" in items
    for row in modded["items"]:
        for acquisition in row["acquisitions"]:
            assert acquisition["pack"] and isinstance(acquisition["requires"], list)
            assert all(key in items for key in acquisition["itemIds"])
    for row in modded["equipment"]:
        assert all(key in items for key in row.get("ammoIds", []))
        assert not any(
            effect["id"].endswith(":native-description") for effect in row["effects"]
        )
    assert "!(item is MeleeWeapon)" in (
        package / "semantics/sns-equipment-slots.cs"
    ).read_text("utf8")
    manifest = read("catalogues/equipment.json")
    assert len(manifest["entries"]) == len({row["id"] for row in manifest["entries"]})
    resources = [
        ("asset", row["assetRef"]["id"], row["assetRef"]["origin"])
        if "assetRef" in row
        else ("file", row["path"])
        for row in manifest["entries"]
    ]
    assert len(resources) == len(set(resources)), (
        "Each declared native identity/origin or explicit evidence file is unique"
    )
    declared_method_count = 0
    for entry in manifest["entries"]:
        names = entry.get("consumedMembers", [])
        if not names:
            continue
        source = source_path(package, entry).read_text("utf8")
        for name in names:
            definition = re.search(
                r"^(?P<indent>[\t ]+)(?:public|private|internal|protected)[^\n]*\b"
                + re.escape(name)
                + r"\([^;\n]*\)[^\n]*\n(?P=indent)\{.*?^(?P=indent)\}",
                source,
                re.M | re.S,
            )
            assert definition is not None, (
                entry["id"],
                name,
                "real member declaration required; invocations do not count",
            )
            declared_method_count += 1
    assert declared_method_count == 28
    source_ids = {row["id"] for row in manifest["entries"]}
    source_ref_count = 0

    def source_closure(value):
        nonlocal source_ref_count
        if isinstance(value, list):
            for child in value:
                source_closure(child)
        elif isinstance(value, dict):
            for key, child in value.items():
                if key == "sourceRefs":
                    assert child and all(
                        ref.split("#", 1)[0] in source_ids for ref in child
                    ), child
                    source_ref_count += len(child)
                else:
                    source_closure(child)

    for content in (False, True):
        source_closure(
            project_definitions(read("facts/equipment.json"), content=content)
        )
        source_closure(
            project_definitions(
                read("facts/equipment-acquisitions.json"), content=content
            )
        )
    for row in items.values():
        if row["nativeType"] in ("H", "S", "T") and row["pack"] != "V":
            assert any(
                ref.startswith("combat.equipment.author:") for ref in row["sourceRefs"]
            ), row["id"]
            assert not any(
                ref.startswith(
                    "combat.equipment.runtime:Data/"
                    + {"H": "Hats", "S": "Shirts", "T": "Tools"}[row["nativeType"]]
                )
                for ref in row["sourceRefs"]
            ), row["id"]
    assert manifest["frameworkVersions"]["KCC.SnS"] == {
        "manifestVersion": "2.3.10",
        "entryDll": "SwordAndSorcerySMAPI.dll",
        "assemblyVersion": "2.3.9.0",
    }
    return dict(
        status="passed",
        package=str(package),
        vanillaEquipment=len(original),
        moddedEquipment=len(current),
        items=len(items),
        runtimeWearableRules=len(wearables),
        authorAndRuntimeWearableRules=modded["coverage"]["wearableRules"],
        conditionalWearableRules=modded["coverage"]["conditionalWearableRules"],
        notEnabled=len(disabled),
        declaredEvidenceFiles=len(manifest["entries"]),
        sourceReferences=source_ref_count,
        tailoringRecipes=len(tailor_sources),
        acquisitionKnownEquipment=dict(
            vanilla=vanilla["coverage"]["acquisitionKnownEquipment"],
            modded=modded["coverage"]["acquisitionKnownEquipment"],
        ),
        actualDeclaredMethodDefinitions=declared_method_count,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--package", type=Path, required=True)
    args = parser.parse_args()
    print(json.dumps(check(args.package.resolve()), ensure_ascii=False))
