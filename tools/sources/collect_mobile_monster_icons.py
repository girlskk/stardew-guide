"""Capture game sprites and the Sword & Sorcery author's handbook icons."""

from __future__ import annotations

import argparse
import sys
from datetime import datetime, timezone
from pathlib import Path

from collect_mobile_catalogue_icons import (
    ASSETS_ROOT,
    OUTPUT,
    VERSION,
    WORK,
    XnbTextures,
    asset_reference,
    crop_native,
    data_url,
    native_sprite_defaults,
    read_asset,
)

sys.path.insert(0, str(WORK / "pipeline/src"))
from public_icon_collection import merge_capture, merge_ui_capture
from stardew_guide.data.public_icons import image
from stardew_guide.data.source_json import read_source_json

BASE = "Characters/Monsters/"
MONSTER_SOURCE = "semantics:game/StardewValley.Monsters."
DEFAULT_FRAME = (16, 24)
SNS = Path("Sword & Sorcery/[CP] Sword & Sorcery")
SNS_ASSET = "Textures/DN.SnS/SnSMonsterIcons"

# Non-default frame sizes come from the native constructor or shadow/flight
# rendering rules. Emerged/jumping frames show Duggy and the spider clearly.
GAME_FRAMES = {
    "Blue Squid": ("BlueSquid", 0, 0, 24, 24),
    "Bug": ("Bug", 0, 0, 16, 16),
    "Big Slime": ("BigSlime", 32, 0, 32, 32),
    "Duggy": ("Duggy", 0, 24, 16, 24),
    "Dwarvish Sentry": ("DwarvishSentry", 0, 0, 16, 16),
    "Green Slime": ("GreenSlime", 16, 0, 16, 24),
    "Haunted Skull": ("Bat", 0, 32, 16, 16),
    "Lava Lurk": ("LavaLurk", 16, 16, 16, 16),
    "Magma Duggy": ("Duggy", 0, 24, 16, 24),
    "Magma Sparker": ("Bat", 0, 0, 16, 16),
    "Magma Sprite": ("Bat", 0, 0, 16, 16),
    "Metal Head": ("MetalHead", 0, 0, 16, 16),
    "Pepper Rex": ("DinoMonster", 0, 0, 32, 32),
    "Royal Serpent": ("Serpent", 0, 0, 32, 32),
    "Serpent": ("Serpent", 0, 0, 32, 32),
    "Shadow Brute": ("ShadowBrute", 0, 0, 16, 32),
    "Shadow Sniper": ("Shooter", 0, 0, 32, 32),
    "Skeleton": ("Skeleton", 0, 0, 16, 32),
    "Spiker": ("Spiker", 0, 0, 16, 16),
    "Spider": ("Leaper", 0, 32, 32, 32),
    "Squid Kid": ("SquidKid", 0, 0, 16, 16),
    "Stick Bug": ("RockCrab", 16, 0, 16, 24),
}
MAGE = "Skeleton:StardewValley.Monsters.Skeleton:isMage:true"
DOLL = "Bat:StardewValley.Monsters.Bat:mineLevel:-666"
ASSET_VARIANTS = {
    "Shadow Guy": "Shadow Girl",
    MAGE: "Skeleton Mage",
}
TINTS = {
    # One ordinary roll for each species. Colors vary in the game.
    "Big Slime": (12, 248, 8, 255),
    "Green Slime": (48, 240, 15, 255),
    "Frost Jelly": (48, 175, 240, 255),
    "Sludge": (240, 15, 48, 255),
    DOLL: (255, 50, 50, 255),
}
CATALOGUE_FRAMES = {
    "Big Slime",
    "Green Slime",
    "Haunted Skull",
    "Lava Lurk",
    "Spider",
    "Stick Bug",
    DOLL,
}

# Exact combat IDs and the icon coordinates explicitly cited by the author.
SNS_ICONS = {
    "Stygium Crab": (16, 0),
    "Stygium Rex": (64, 16),
    "Stygium Golem": (48, 0),
    "Stygium Golem (Blue)": (64, 0),
    "Stygium Bat": (0, 0),
    "Stygium Head": (32, 48),
    "Stygium Skull": (64, 32),
    "Stygium False Mushroom": (32, 16),
    "Stygium Squid": (0, 48),
    "Stygium Droplet": (32, 0),
    "Stygium Serpent": (48, 32),
    "Stygium Miner": (0, 32),
    "Stygium Miner Mage": (16, 32),
    "Stygium Skeleton": (0, 16),
    "Stygium Party Skeleton": (16, 16),
    "Stygium Leviathan": (32, 32),
    "Duskspire Behemoth": (0, 64),
}


def sprite_methods(game):
    import clr

    clr.AddReference(str(game / "smapi-internal/Mono.Cecil.dll"))
    from Mono.Cecil import AssemblyDefinition

    expected = {
        "Bat": {"reloadSprite", "drawAboveAllLayers"},
        "BigSlime": {".ctor", "draw"},
        "GreenSlime": {"reloadSprite", "draw"},
        "Leaper": {"reloadSprite"},
        "Serpent": {"reloadSprite", "InitializeAttributes"},
        "ShadowGuy": {"reloadSprite"},
        "Skeleton": {"reloadSprite"},
    }
    assembly = AssemblyDefinition.ReadAssembly(str(game / "Stardew Valley.dll"))
    try:
        if str(assembly.Name.Version) != VERSION:
            raise ValueError("Matched game assembly version required")
        return [
            method_evidence(method, instructions)
            for owner in assembly.MainModule.Types
            if str(owner.Namespace) == "StardewValley.Monsters"
            for method in owner.Methods
            if str(method.Name) in expected.get(str(owner.Name), ()) and method.HasBody
            if (instructions := relevant_sprite_instructions(method))
        ]
    finally:
        assembly.Dispose()


def method_evidence(method, instructions=None):
    return dict(
        signature=str(method.FullName),
        instructions=[
            dict(
                offset=int(ins.Offset),
                opcode=str(ins.OpCode),
                operand=str(ins.Operand) if ins.Operand is not None else None,
            )
            for ins in (
                method.Body.Instructions if instructions is None else instructions
            )
        ],
    )


def relevant_sprite_instructions(method):
    instructions = list(method.Body.Instructions)
    anchors = (
        "AnimatedSprite::.ctor",
        "AnimatedSprite::set_Sprite",
        "textureName",
        "Microsoft.Xna.Framework.Color",
        "::color",
        "get_SourceRect",
        "objectSpriteSheet",
    )
    indices = {
        index
        for i, ins in enumerate(instructions)
        if any(anchor in str(ins.Operand) for anchor in anchors)
        for index in range(max(0, i - 4), min(len(instructions), i + 2))
    }
    return [instructions[index] for index in sorted(indices)]


def game_icons(game):
    from PIL import Image, ImageChops
    from stardew_guide.data.public_icons import read_catalogue

    catalogue = read_catalogue(OUTPUT)
    definitions = read_asset(ASSETS_ROOT, "Data/Monsters")
    non_catalogue_ids = {
        "Cat",
        "Crow",
        "Fireball",
        "Frog",
        "Skeleton Mage",
        "Skeleton Warrior",
    }
    identities = (
        *sorted(definitions.keys() - non_catalogue_ids),
        "Haunted Skull",
        "Stick Bug",
        MAGE,
        DOLL,
    )
    textures = XnbTextures(game)
    source = asset_reference(ASSETS_ROOT, "Data/Monsters")
    records = {}
    for native in dict.fromkeys(identities):
        identity = "(Monster)" + native
        if identity in catalogue["entities"] and native not in CATALOGUE_FRAMES:
            records[identity] = image(catalogue, identity)
            continue
        base = "Skeleton" if native == MAGE else "Bat" if native == DOLL else native
        asset = (
            BASE + "Green Slime"
            if native in {"Frost Jelly", "Sludge"}
            else "Maps/springobjects"
            if native == DOLL
            else BASE + ASSET_VARIANTS.get(native, native)
        )
        if not (game / "Content" / (asset + ".xnb")).is_file():
            continue
        owner, *rect = (
            ("Bat", 112, 64, 16, 16)
            if native == DOLL
            else GAME_FRAMES.get(base, (None, 0, 0, *DEFAULT_FRAME))
        )
        refs = [
            MONSTER_SOURCE + "Monster.decompiled.cs",
            "native-icons:rules/sprite-defaults#StardewValley.AnimatedSprite",
        ]
        if base in definitions:
            refs.append(source + "#" + base)
        if owner:
            refs.append(MONSTER_SOURCE + owner + ".decompiled.cs")
        if native in TINTS or native in ASSET_VARIANTS or native in GAME_FRAMES:
            refs.append("native-icons:rules/monster-sprites#" + base)
        record = crop_native(
            textures, native_id=identity, asset=asset, rect=rect, source_refs=refs
        )
        if native in TINTS:
            sheet, _ = textures.read(asset)
            x, y, width, height = rect
            sprite = sheet.crop((x, y, x + width, y + height)).convert("RGBA")
            tint = TINTS[native]
            record["dataUrl"] = data_url(
                ImageChops.multiply(sprite, Image.new("RGBA", sprite.size, tint))
            )
            record["tintRgba"] = list(tint)
            if not owner:
                record["sourceRefs"].append(MONSTER_SOURCE + "GreenSlime.decompiled.cs")
        records[identity] = record
    return records


def sns_icons(game):
    from PIL import Image

    installed = game / "Mods" / SNS
    declared = ASSETS_ROOT / "mods" / SNS
    manifest = read_source_json(installed / "manifest.json")
    if manifest["UniqueID"] != "DN.SnS" or manifest["Version"] != "2.3.10":
        raise ValueError("Sword & Sorcery 2.3.10 required for its authored sprites")
    dungeon = read_source_json(declared / "Data/Dungeon.json")["Changes"]
    load = next(
        change
        for change in dungeon
        if change.get("Action") == "Load"
        and SNS_ASSET in map(str.strip, change.get("Target", "").split(","))
    )
    relative = load["FromFile"].replace("{{TargetWithoutPath}}", "SnSMonsterIcons")
    handbook_path = "i18n/default/Handbook.json"
    handbook = "\n".join(read_source_json(declared / handbook_path).values())
    monster_ids = {
        key
        for change in dungeon
        if change.get("Target") == "Data/Monsters"
        for key in change.get("Entries", {})
    }
    atlas_path = installed / relative
    with Image.open(atlas_path) as source:
        atlas = source.convert("RGBA")
    records = {}
    for native, (x, y) in SNS_ICONS.items():
        rect = [x, y, 16, 16]
        marker = "[icon=" + SNS_ASSET + ":" + ",".join(map(str, rect)) + "]"
        if native not in monster_ids or marker not in handbook:
            raise ValueError("Sword & Sorcery monster icon evidence changed: " + native)
        sprite = atlas.crop((x, y, x + 16, y + 16))
        if not sprite.getbbox():
            raise ValueError("Empty Sword & Sorcery monster icon: " + native)
        identity = "(Monster)" + native
        records[identity] = dict(
            nativeId=identity,
            sourceAsset=SNS_ASSET,
            sourceRect=rect,
            sourceTextureSize=list(atlas.size),
            capturedFrom=str(atlas_path),
            sourceRefs=[
                f"public-data:mods/{SNS.as_posix()}/Data/Dungeon.json#{native}",
                f"public-data:mods/{SNS.as_posix()}/{handbook_path}#{marker}",
            ],
            dataUrl=data_url(sprite),
        )
    return records


def remnant_icon(game):
    """The remnant uses the SMAPI boss class and its separate in-game sprite."""
    from Mono.Cecil import AssemblyDefinition
    from PIL import Image

    installed = game / "Mods" / SNS.parent / "[SMAPI] Sword & Sorcery"
    assembly = AssemblyDefinition.ReadAssembly(
        str(installed / "SwordAndSorcerySMAPI.dll")
    )
    native = "Duskspire Remnant"
    asset = "assets/duskspire-behemoth.png"
    try:
        if str(assembly.Name.Version) != "2.3.9.0":
            raise ValueError("Matched Sword & Sorcery SMAPI assembly version required")
        types = {str(owner.Name): owner for owner in assembly.MainModule.Types}
        warp = next(
            m for m in types["ModSnS"].Methods if str(m.Name) == "Player_Warped"
        )
        reload = next(
            m
            for m in types["DuskspireMonster"].Methods
            if str(m.Name) == "reloadSprite"
        )
        warp_il = list(warp.Body.Instructions)
        start = next(i for i, ins in enumerate(warp_il) if str(ins.Operand) == native)
        spawn = warp_il[start : start + 3]
        reload_il = list(reload.Body.Instructions)
        start = next(i for i, ins in enumerate(reload_il) if str(ins.Operand) == asset)
        frame = reload_il[start + 3 : start + 7]
        if (
            "DuskspireMonster::.ctor" not in str(spawn[1].Operand)
            or [int(ins.Operand) for ins in frame[1:3]] != [96, 96]
            or "AnimatedSprite::.ctor" not in str(frame[3].Operand)
        ):
            raise ValueError("Sword & Sorcery remnant sprite rule changed")
        evidence = [method_evidence(warp, spawn), method_evidence(reload)]
    finally:
        assembly.Dispose()
    atlas_path = installed / asset
    with Image.open(atlas_path) as image_source:
        rect = [0, 0, 96, 96]
        sprite = image_source.convert("RGBA").crop((0, 0, 96, 96))
        if image_source.width < 96 or image_source.height < 96 or not sprite.getbbox():
            raise ValueError("Sword & Sorcery remnant frame is invalid")
        record = dict(
            nativeId="(Monster)" + native,
            sourceAsset=asset,
            sourceRect=rect,
            sourceTextureSize=list(image_source.size),
            capturedFrom=str(atlas_path),
            sourceRefs=[
                f"public-data:mods/{SNS.as_posix()}/Data/Dungeon.json#{native}",
                "native-icons:rules/sns-remnant-sprite#DuskspireMonster",
            ],
            dataUrl=data_url(sprite),
        )
    return record, evidence


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game-root", type=Path, required=True)
    args = parser.parse_args()
    game = args.game_root.resolve()
    from pythonnet import load

    load("coreclr")
    _, defaults = native_sprite_defaults(game)
    game_records = game_icons(game)
    mod_records = sns_icons(game)
    remnant, remnant_evidence = remnant_icon(game)
    mod_records[remnant["nativeId"]] = remnant
    merge_capture(
        OUTPUT,
        {"game": {"items": game_records}, "content": {"items": mod_records}},
        collection_name="monster",
        captured_at=datetime.now(timezone.utc).isoformat(),
        rules={
            "sprite-defaults": defaults,
            "monster-sprites": sprite_methods(game),
            "sns-remnant-sprite": remnant_evidence,
        },
    )
    merge_ui_capture(
        OUTPUT,
        {
            identity: record
            for identity, record in game_records.items()
            if identity.removeprefix("(Monster)") in CATALOGUE_FRAMES
        },
        group="monster-catalogue",
    )
    print(
        f"Captured {len(game_records)} game and {len(mod_records)} Sword & Sorcery monster icons"
    )


if __name__ == "__main__":
    main()
