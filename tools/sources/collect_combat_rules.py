"""Capture the declared combat rule evidence; maintenance only.

The game, author configuration and selected decompiled semantic input are
explicit arguments. Product builds consume the resulting package exclusively.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
from datetime import datetime
from io import StringIO
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

from stardew_guide.data.public_evidence import evidence_record, read_evidence_text
from stardew_guide.data.source_json import read_source_json
from unpack_assets import collect_assets

WORK = Path(__file__).resolve().parents[2]

PACKAGE = "public-data"
SEMANTIC_IDS = {
    "MineShaft": "game.mine-shaft",
    "GameLocation": "game.game-location",
    "Object": "game.object",
    "FarmAnimal": "game.farm-animal",
    "FishingRod": "game.fishing-rod",
    "ItemQueryResolver": "game.item-query-resolver",
    "Utility": "game.utility",
}
RAW = (
    "Data/Monsters",
    "Data/Locations",
    "Data/MonsterSlayerQuests",
    "Strings/Locations",
    "Strings/EnchantmentNames",
    "Data/Machines",
    "Data/Monsters.zh-CN",
    "Strings/Locations.zh-CN",
    "Strings/EnchantmentNames.zh-CN",
)
RUNTIME = (
    "Data_Monsters",
    "Data_Locations",
    "Data_MonsterSlayerQuests",
    "spacechase0.SpaceCore_SpawnableDefinitions",
    "spacechase0.SpaceCore_SpawningGroups",
    "spacechase0.SpaceCore_Dungeons",
    "Data_TriggerActions",
)
SKILL_TYPES = (
    "SwordAndSorcerySMAPI.SorcerySkill",
    *(
        f"SwordAndSorcerySMAPI.Framework.ModSkills.{n}Skill"
        for n in ("Rogue", "Druidics", "Bardics", "Paladin")
    ),
)
MONSTER_BEHAVIOR_TYPES = tuple(
    "Bat BigSlime BlueSquid Bug DinoMonster Duggy DustSpirit "
    "DwarvishSentry Fly Ghost GreenSlime Grub HotHead LavaLurk "
    "Leaper MetalHead Monster Mummy RockCrab RockGolem Serpent "
    "ShadowBrute ShadowGuy ShadowShaman Shooter Skeleton Spiker "
    "SquidKid".split()
)
MONSTER_SEMANTIC_METHODS = (
    "getExtraDropItems",
    "parseMonsterInfo",
    "BuffForAdditionalDifficulty",
    "GetBaseDifficultyLevel",
    "InitializeForLocation",
    "setHard",
    "makeStickBug",
    "mateWith",
    "makeTigerSlime",
    "behaviorAtGameTick",
    "takeDamage",
    "update",
    "updateAnimation",
    "defaultMovementBehavior",
    "hitWithTool",
    "collide",
    "onDealContactDamage",
    "collisionWithFarmerBehavior",
    "DropBomb",
    "sharedDeathAnimation",
    "crumble",
    "performCrumble",
    "behaviorAfterCrumble",
    "behaviorAfterRevival",
    "OnEmergeAnimationEnd",
    "OnDiveAnimationEnd",
    "TargetInRange",
    "SetRandomMovement",
    "updateMovement",
    "TakesDamageFromHitbox",
    "OverlapsFarmerForDamage",
    "GetBoundingBox",
    "IsRoyalSerpent",
    "IsValidLandingTile",
    "doJump",
)


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", "utf8")


def plain_markup(value):
    # These are display-only author documents. Native references remain visible.
    text = re.sub(r"\[(?:itemtooltip|item)=(.*?)\]", r"\1", value)
    text = re.sub(r"\[(?:image|link|anchor|font|color|offset|scale)[^\]]*\]", "", text)
    text = re.sub(r"\[/?[a-zA-Z][^\]]*\]", "", text)
    return re.sub(r"\n[ \t]*\n(?:[ \t]*\n)+", "\n\n", text.replace("\r", "")).strip()


def method_excerpt(text, names):
    """Keep exact complete members, using the decompiler's brace indentation."""
    lines = text.splitlines()
    selected = []
    for index, line in enumerate(lines):
        if not any(re.search(r"\b" + re.escape(name) + r"\(", line) for name in names):
            continue
        if not re.match(r"\s*(?:public|private|protected|internal) ", line):
            continue
        indent = re.match(r"\s*", line)[0]
        end = next(
            (i for i in range(index + 1, len(lines)) if lines[i] == indent + "}"), None
        )
        if end is not None:
            selected.append("\n".join(lines[index : end + 1]))
    if not selected:
        raise ValueError("No declared semantic members found: " + repr(names))
    return "\n\n".join(selected) + "\n"


def assembly_version(path):
    """Read metadata with Cecil; never load or execute a mod assembly."""
    sys.path.insert(0, str(WORK / ".build/dependencies/pylibs"))
    import pythonnet

    if pythonnet.get_runtime_info() is None:
        pythonnet.load("coreclr")
    import clr

    game = next(
        parent
        for parent in path.parents
        if (parent / "smapi-internal/Mono.Cecil.dll").is_file()
    )
    clr.AddReference(str(game / "smapi-internal/Mono.Cecil.dll"))
    from Mono.Cecil import AssemblyDefinition

    assembly = AssemblyDefinition.ReadAssembly(str(path))
    try:
        return str(assembly.Name.Version)
    finally:
        assembly.Dispose()


def capture_monster_behaviors(game, package, staging, tool):
    """Supplement current native members without recapturing unrelated assets."""
    if assembly_version(game / "Stardew Valley.dll") != "1.6.15.24356":
        raise ValueError("Monster evidence requires the declared game assembly version")
    manifest_path = package / "rules-manifest.json"
    manifest = json.loads(manifest_path.read_text("utf8"))
    if manifest.get("packageId") != PACKAGE or manifest.get("schemaVersion") != 1:
        raise ValueError("Current explicit combat rules manifest required")
    entries = {entry["id"]: entry for entry in manifest["entries"]}
    selected = [
        (
            "game",
            "StardewValley.Monsters." + name,
            game / "Stardew Valley.dll",
            (name, *MONSTER_SEMANTIC_METHODS),
        )
        for name in MONSTER_BEHAVIOR_TYPES
    ]
    selected.append(
        (
            "spacecore",
            "SpaceCore.Skills",
            game / "Mods/SpaceCore/SpaceCore.dll",
            ("GetSkillLevel",),
        )
    )
    for group, typename, assembly, members in selected:
        path = staging / (typename + ".decompiled.cs")
        path.parent.mkdir(parents=True, exist_ok=True)
        if not path.is_file():
            subprocess.run(
                [
                    "dotnet",
                    str(tool),
                    "-t",
                    typename,
                    str(assembly),
                    "-o",
                    str(staging),
                ],
                check=True,
                capture_output=True,
            )
        relative = "rules/semantic/" + group + "/" + path.name
        raw = path.read_text("utf8")
        declaration = ""
        if typename == "StardewValley.Monsters.RockCrab":
            declaration = (
                next(
                    line
                    for line in raw.splitlines()
                    if "NetInt shellHealth = new NetInt(5)" in line
                )
                + "\n\n"
            )
        (package / relative).write_text(
            declaration + method_excerpt(raw, members), "utf8"
        )
        identity = "combat.rules.semantic." + typename
        version = (
            ("Stardew Valley" if group == "game" else "SpaceCore")
            + " assembly "
            + assembly_version(assembly)
        )
        if identity in entries and entries[identity]["sourceVersion"] != version:
            raise ValueError(
                "Behavior supplement must not silently upgrade source version: "
                + identity
            )
        entries[identity] = dict(
            id=identity,
            path=relative,
            consumer="combat_monster_behaviors native movement, attack, protection and defeat rules"
            if group == "game"
            else "combat_rules native cumulative skill experience thresholds",
            sourceVersion=version,
            captureContext=dict(
                assemblyGroup=group,
                decompiler="ilspycmd 8.2.0.7535",
                captureContext="finite current-entity behavior members; not executed during build",
            ),
        )
    sns = game / "Mods/Sword & Sorcery/[SMAPI] Sword & Sorcery/SwordAndSorcerySMAPI.dll"
    factories = staging / "SwordAndSorcerySMAPI.ModSnS.decompiled.cs"
    if not factories.is_file():
        subprocess.run(
            [
                "dotnet",
                str(tool),
                "-t",
                "SwordAndSorcerySMAPI.ModSnS",
                str(sns),
                "-o",
                str(staging),
            ],
            check=True,
            capture_output=True,
        )
    lines = factories.read_text("utf8").splitlines()
    excerpts = []
    for kind in ("Skull", "MagmaSprite"):
        begin = next(
            i
            for i, line in enumerate(lines)
            if 'SpaceCore.RegisterSpawnableMonster("' + kind + '"' in line
        )
        end = next(i for i in range(begin + 1, len(lines)) if lines[i] == "\t\t});")
        excerpts.append("\n".join(lines[begin : end + 1]))
    relative = "rules/semantic/sns/ModSnS.MonsterFactories.cs"
    (package / relative).write_text(
        "// Exact calls from ModSnS.GameLoop_GameLaunched.\n"
        + "\n\n".join(excerpts)
        + "\n",
        "utf8",
    )
    entries["combat.rules.semantic.ModSnS.MonsterFactories"] = dict(
        id="combat.rules.semantic.ModSnS.MonsterFactories",
        path=relative,
        consumer="combat_monster_behaviors native SNS Skull and MagmaSprite factories",
        sourceVersion="KCC.SnS manifest 2.3.10; assembly " + assembly_version(sns),
        captureContext=dict(
            assemblyGroup="sns",
            decompiler="ilspycmd 8.2.0.7535",
            sourceMember="SwordAndSorcerySMAPI.ModSnS.GameLoop_GameLaunched",
            nativeRegistrationKeys=["Skull", "MagmaSprite"],
        ),
    )
    manifest["entries"] = list(entries.values())
    write_json(manifest_path, manifest)


def capture_placement_devices(game, package, staging, tool):
    """Keep only native members used by the two already-recorded devices."""
    from stardew_guide.data.semantic_evidence import read_semantic_text

    if assembly_version(game / "Stardew Valley.dll") != "1.6.15.24356":
        raise ValueError(
            "Placement evidence requires the declared game assembly version"
        )
    animal = staging / "StardewValley.FarmAnimal.decompiled.cs"
    if not animal.is_file():
        subprocess.run(
            [
                "dotnet",
                str(tool),
                "-t",
                "StardewValley.FarmAnimal",
                str(game / "Stardew Valley.dll"),
                "-o",
                str(staging),
            ],
            check=True,
            capture_output=True,
        )
    raw_object = read_semantic_text(WORK, "game.object")
    lines = raw_object.splitlines()
    snippets = []
    for identity in ("272", "165"):
        begin = next(
            i
            for i, line in enumerate(lines)
            if line == '\t\tcase "(BC)' + identity + '":'
        )
        end = next(
            i for i in range(begin + 1, len(lines)) if lines[i].startswith("\t\tcase ")
        )
        snippets.append(
            "// Exact Object.DayUpdate case (BC)"
            + identity
            + ".\n"
            + "\n".join(lines[begin:end])
        )
    snippets.append(
        "// Exact FarmAnimal.pet member.\n"
        + method_excerpt(animal.read_text("utf8"), ["pet"])
    )
    raw_animal = animal.read_text("utf8").splitlines()
    begin = next(
        i
        for i, line in enumerate(raw_animal)
        if "foreach (Object value in gameLocation.objects.Values)" in line
    )
    end = next(
        i for i in range(begin + 1, len(raw_animal)) if raw_animal[i] == "\t\t\t}"
    )
    snippets.append(
        "// Exact FarmAnimal.dayUpdate automatic-produce collection loop.\n"
        + "\n".join(raw_animal[begin : end + 1])
    )
    relative = "equipment/semantic/PlacementDevices.cs"
    target = package / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text("\n\n".join(snippets) + "\n", "utf8")
    manifest_path = package / "equipment-manifest.json"
    manifest = json.loads(manifest_path.read_text("utf8"))
    entries = {entry["id"]: entry for entry in manifest["entries"]}
    identity = "combat.equipment.semantic.PlacementDevices"
    entries[identity] = dict(
        id=identity,
        path=relative,
        consumer="combat_equipment placement effects of existing auto-grabber and auto-petter",
        sourceVersion="Stardew Valley assembly 1.6.15.24356",
        captureContext=dict(
            decompiler="ilspycmd 8.2.0.7535",
            nativeItemIds=["(BC)165", "(BC)272"],
            registeredSemanticSource="game.object",
            nativeMembers=[
                "Object.DayUpdate",
                "FarmAnimal.pet",
                "FarmAnimal.dayUpdate",
            ],
        ),
    )
    manifest["entries"] = list(entries.values())
    write_json(manifest_path, manifest)


def capture_mannequin_placement(game, package, staging, tool):
    """Retain the five mannequin members and exact overnight swap consumer."""
    if assembly_version(game / "Stardew Valley.dll") != "1.6.15.24356":
        raise ValueError(
            "Mannequin evidence requires the declared game assembly version"
        )
    for typename in ("StardewValley.Objects.Mannequin", "StardewValley.Farmer"):
        path = staging / (typename + ".decompiled.cs")
        if not path.is_file():
            subprocess.run(
                [
                    "dotnet",
                    str(tool),
                    "-t",
                    typename,
                    str(game / "Stardew Valley.dll"),
                    "-o",
                    str(staging),
                ],
                check=True,
                capture_output=True,
            )
    members = (
        "placementAction",
        "checkForAction",
        "performObjectDropInAction",
        "performToolAction",
        "DayUpdate",
    )
    mannequin = (staging / "StardewValley.Objects.Mannequin.decompiled.cs").read_text(
        "utf8"
    )
    farmer = (
        (staging / "StardewValley.Farmer.decompiled.cs").read_text("utf8").splitlines()
    )
    begin = next(
        i
        for i, line in enumerate(farmer)
        if "if (shirtItem.Value == null || pantsItem.Value == null ||" in line
    )
    end = next(i for i in range(begin + 1, len(farmer)) if farmer[i] == "\t}")
    swap = "\n".join(farmer[begin:end])
    if (
        "mannequin.swappedWithFarmerTonight.Value = true" not in swap
        or len(swap.splitlines()) != 17
    ):
        raise ValueError(
            "Exact seventeen-line Farmer.dayupdate mannequin consumer required"
        )
    relative = "equipment/semantic/Mannequin.Placement.cs"
    (package / relative).write_text(
        "// Exact StardewValley.Objects.Mannequin members.\n"
        + method_excerpt(mannequin, members)
        + "\n// Exact terminal guard and loop from StardewValley.Farmer.dayupdate.\n"
        + swap
        + "\n",
        "utf8",
    )
    manifest_path = package / "equipment-manifest.json"
    manifest = json.loads(manifest_path.read_text("utf8"))
    entries = {entry["id"]: entry for entry in manifest["entries"]}
    identity = "combat.equipment.semantic.Mannequin"
    entries[identity] = dict(
        id=identity,
        path=relative,
        consumer="combat_equipment placement effects of two existing cursed mannequin IDs",
        sourceVersion="Stardew Valley assembly 1.6.15.24356",
        captureContext=dict(
            decompiler="ilspycmd 8.2.0.7535",
            nativeItemIds=["(M)CursedMannequinFemale", "(M)CursedMannequinMale"],
            nativeMembers=["Mannequin." + name for name in members]
            + ["Farmer.dayupdate:mannequin-guard-and-loop"],
        ),
    )
    manifest["entries"] = list(entries.values())
    write_json(manifest_path, manifest)


def capture(game, exports, semantic, package, staging, weapon_semantic):
    entries = []
    game_version = assembly_version(game / "Stardew Valley.dll")
    semantic_versions = {
        "game": "Stardew Valley assembly " + game_version,
        "sns": "KCC.SnS manifest 2.3.10; assembly "
        + assembly_version(
            game
            / "Mods/Sword & Sorcery/[SMAPI] Sword & Sorcery/SwordAndSorcerySMAPI.dll"
        ),
        "ftm": "FarmTypeManager assembly "
        + assembly_version(game / "Mods/FarmTypeManager/FarmTypeManager.dll"),
        "spacecore": "SpaceCore assembly "
        + assembly_version(game / "Mods/SpaceCore/SpaceCore.dll"),
    }
    context = {
        "capturedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "purpose": "Public combat catalogue; no save-state eligibility filtering",
        "gameRoot": str(game),
        "exportRoot": str(exports),
        "semanticTool": "official ilspycmd 8.2.0.7535 / net6.0",
    }

    def record(identity, relative, consumer, version, capture_context):
        entries.append(
            dict(
                id=identity,
                path=relative,
                consumer=consumer,
                sourceVersion=version,
                captureContext=capture_context,
            )
        )

    def capture_json(identity, path, relative, consumer, version, transform=None):
        value = read_source_json(path)
        if transform:
            value = transform(value)
        write_json(package / relative, value)
        record(
            identity,
            relative,
            consumer,
            version,
            dict(
                sourcePath=str(path),
                sourceModifiedAt=datetime.fromtimestamp(path.stat().st_mtime)
                .astimezone()
                .isoformat(timespec="seconds"),
            ),
        )
        return value

    def producer_version(path):
        for parent in path.parents:
            if not parent.is_relative_to(game / "Mods"):
                break
            manifest = parent / "manifest.json"
            if manifest.is_file():
                record = read_source_json(manifest)
                return record["UniqueID"] + "@" + str(record["Version"])
        raise ValueError("No declared author manifest for " + str(path))

    staging.mkdir(parents=True, exist_ok=True)
    needed = tuple(
        asset
        for asset in RAW
        if not (staging / (asset.replace("/", "_") + ".json")).exists()
    )
    if needed:
        collect_assets(game, staging, needed)
    for asset in RAW:
        filename = asset.replace("/", "_") + ".json"
        capture_json(
            "combat.rules.vanilla." + asset.replace("/", "."),
            staging / filename,
            "rules/raw/vanilla/" + filename,
            "combat_rules vanilla facts",
            game_version,
        )
    for asset in RUNTIME:
        capture_json(
            "combat.rules.runtime." + asset.replace("_", "."),
            exports / (asset + ".json"),
            "rules/raw/runtime/" + asset + ".json",
            "combat_rules runtime facts",
            game_version + " with declared content manifests",
        )
    # Existing registered game semantics remain a real evidence consumer. Only
    # the members newly consumed by combat are included in this package.
    existing = {
        "MineShaft": [
            "getMonsterForThisLevel",
            "BuffMonsterIfNecessary",
            "getMineArea",
            "populateLevel",
            "spawnFlyingMonsterOffScreen",
            "checkForBuriedItem",
            "monsterDrop",
            "getSpecialItemForThisMineLevel",
            "getTreasureRoomItem",
        ],
        "GameLocation": [
            "monsterDrop",
            "onMonsterKilled",
            "performTenMinuteUpdate",
            "setUpLocationSpecificFlair",
            "digUpArtifactSpot",
            "checkForBuriedItem",
        ],
        "Object": ["OutputAnvil"],
        "FarmAnimal": ["DigUpProduce"],
        "FishingRod": ["doDoneFishing", "tickUpdate"],
        "ItemQueryResolver": ["RANDOM_ARTIFACT_FOR_DIG_SPOT"],
        "Utility": ["trySpawnRareObject", "getRandomCosmeticItem", "tryRollMysteryBox"],
    }
    for classname, methods in existing.items():
        evidence_id = SEMANTIC_IDS[classname]
        source_root, definition = evidence_record(WORK, evidence_id)
        source_path = source_root / definition["path"]
        relative = "rules/semantic/game/" + classname + ".Combat.cs"
        target = package / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(
            method_excerpt(
                StringIO(read_evidence_text(WORK, evidence_id), newline=None).read(),
                methods,
            ),
            "utf8",
        )
        record(
            "combat.rules.semantic." + classname + ".Combat",
            relative,
            "combat_rules native generation, kill, and forge qualification",
            game_version,
            {"registeredSemanticSource": str(source_path), "consumedMembers": methods},
        )
    weapon_target = package / "rules/semantic/game/MeleeWeapon.Forge.cs"
    weapon_target.write_text(
        method_excerpt(
            weapon_semantic.read_text("utf8"),
            [
                "attemptAddRandomInnateEnchantment",
                "getItemLevel",
                "GetMaxForges",
                "CanForge",
                "Forge",
                "transform",
                "isGalaxyWeapon",
                "CanAddEnchantment",
                "animateSpecialMove",
                "doAnimateSpecialMove",
                "isScythe",
                "IsScythe",
            ],
        ),
        "utf8",
    )
    record(
        "combat.rules.semantic.MeleeWeapon.Forge",
        "rules/semantic/game/MeleeWeapon.Forge.cs",
        "combat_rules full forge qualifications, innate groups, transformation and appearance",
        game_version,
        {
            "selectedNativeType": "StardewValley.Tools.MeleeWeapon",
            "decompiler": "ilspycmd 8.2.0.7535",
        },
    )

    author_specs = {
        "sns-dungeon": ("Sword & Sorcery/[CP] Sword & Sorcery/Data/Dungeon.json", None),
        "sns-arsenal": (
            "Sword & Sorcery/[CP] Sword & Sorcery/Data/Quests & Items/Arsenal.json",
            None,
        ),
        "sns-smapi-config": (
            "Sword & Sorcery/[SMAPI] Sword & Sorcery/config.json",
            None,
        ),
        "sns-cp-config": ("Sword & Sorcery/[CP] Sword & Sorcery/config.json", None),
        "sns-smapi-manifest": (
            "Sword & Sorcery/[SMAPI] Sword & Sorcery/manifest.json",
            None,
        ),
        "sns-cp-manifest": ("Sword & Sorcery/[CP] Sword & Sorcery/manifest.json", None),
        "ftm-sve": (
            "Stardew Valley Expanded/[FTM] Stardew Valley Expanded/content.json",
            lambda d: {
                k: d[k]
                for k in (
                    "MonsterSpawnEnabled",
                    "Monster_Spawn_Settings",
                    "File_Conditions",
                )
            },
        ),
        "ftm-rsv": (
            "Ridgeside Village/[FTM] Ridgeside Village/content.json",
            lambda d: {
                k: d[k]
                for k in (
                    "MonsterSpawnEnabled",
                    "Monster_Spawn_Settings",
                    "File_Conditions",
                )
            },
        ),
        "ftm-manifest": ("FarmTypeManager/manifest.json", None),
        "spacecore-manifest": ("SpaceCore/manifest.json", None),
        "sve-monsters": (
            "Stardew Valley Expanded/[CP] Stardew Valley Expanded/code/Other/Monsters.json",
            lambda d: {
                "Changes": [
                    change
                    for change in d["Changes"]
                    if change.get("Target") == "Data/Monsters"
                ]
            },
        ),
        "sve-shadow-peace": (
            "Stardew Valley Expanded/[CP] Stardew Valley Expanded/code/NPCs/Krobus.json",
            lambda d: {
                "Changes": [
                    change
                    for change in d["Changes"]
                    if change.get("Target") == "Data/Monsters"
                ]
            },
        ),
    }
    for identity, (relative, transform) in author_specs.items():
        path = game / "Mods" / relative
        if not path.is_file():
            raise FileNotFoundError("Declared author evidence is missing: " + str(path))
        capture_json(
            "combat.rules.author." + identity,
            path,
            "rules/raw/authors/" + identity + ".json",
            "combat_rules author conditions",
            producer_version(path),
            transform,
        )
    i18n = {}
    used_functions = {
        re.sub("[^a-z0-9]", "", function.lower())
        for typename in SKILL_TYPES
        for function in re.findall(
            r"I18n\.(\w+)",
            (semantic / "sns" / (typename + ".decompiled.cs")).read_text("utf8"),
        )
    }
    for lang in ("default", "zh"):
        path = (
            game
            / "Mods/Sword & Sorcery/[SMAPI] Sword & Sorcery/i18n"
            / (lang + ".json")
        )
        i18n[lang] = capture_json(
            "combat.rules.author.sns-i18n-" + lang,
            path,
            "rules/raw/authors/sns-i18n-" + lang + ".json",
            "combat skill and operation display resources",
            "SNS manifest 2.3.10",
            lambda d: {
                k: v
                for k, v in d.items()
                if re.sub("[^a-z0-9]", "", k.lower()) in used_functions
                or any(
                    k.lower().startswith(prefix)
                    for prefix in (
                        "rogue",
                        "druidics",
                        "bardics",
                        "paladin",
                        "witchcraft",
                        "ability.shadowstep",
                        "level.",
                        "anvil.",
                        "research.",
                        "recipe.",
                    )
                )
            },
        )
    chapters = {}
    for lang in ("default", "zh"):
        path = (
            game
            / f"Mods/Sword & Sorcery/[CP] Sword & Sorcery/i18n/{lang}/Handbook.json"
        )
        chapters[lang] = capture_json(
            "combat.rules.author.sns-handbook-" + lang,
            path,
            "rules/raw/authors/sns-handbook-" + lang + ".json",
            "combat skills full author explanations",
            "SNS manifest 2.3.10",
            lambda d: {
                k: v
                for k, v in d.items()
                if any(
                    token in k
                    for token in (
                        "ArtificerSkill",
                        "DruidicsSkill",
                        "DruidicsProfessions",
                        "BardicsSkill",
                        "BardicsProfessions",
                        "PaladinSkill",
                        "PaladinProfessions",
                        "SorcererSkill",
                        "SorcererProfessions",
                        "Underforge",
                    )
                )
            },
        )

    semantic_files = []
    for group in ("game", "sns", "ftm", "spacecore"):
        directory = semantic / group
        if not directory.is_dir():
            continue
        for path in sorted(directory.glob("*.cs")):
            # ModSnS is captured below as the consumed declaration/method excerpts.
            if (
                path.name == "SwordAndSorcerySMAPI.ModSnS.decompiled.cs"
                or not path.stat().st_size
            ):
                continue
            relative = "rules/semantic/" + group + "/" + path.name
            target = package / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            if group == "ftm":
                target.write_text(
                    method_excerpt(
                        path.read_text("utf8"),
                        [
                            "ApplyMonsterSettings",
                            "SpawnMonster",
                            "ValidateMonsterTypes",
                            "NpcListChanged",
                            "ParseSavedObjectsFromItemList",
                            "CreateItem",
                        ],
                    ),
                    "utf8",
                )
            elif group == "game" and ".Monsters." in path.name:
                classname = path.name.split(".")[-3]
                raw = path.read_text("utf8")
                declaration = (
                    next(
                        line
                        for line in raw.splitlines()
                        if "NetInt shellHealth = new NetInt(5)" in line
                    )
                    + "\n\n"
                    if classname == "RockCrab"
                    else ""
                )
                target.write_text(
                    declaration
                    + method_excerpt(raw, [classname, *MONSTER_SEMANTIC_METHODS]),
                    "utf8",
                )
            elif path.name == "StardewValley.Locations.VolcanoDungeon.decompiled.cs":
                target.write_text(
                    method_excerpt(
                        path.read_text("utf8"),
                        [
                            "GenerateContents",
                            "GenerateEntities",
                            "GenerateDirtTiles",
                            "performTenMinuteUpdate",
                            "spawnFlyingMonsterOffScreen",
                            "isMushroomLevel",
                            "isMonsterLevel",
                        ],
                    ),
                    "utf8",
                )
            elif path.name == "StardewValley.Locations.Summit.decompiled.cs":
                target.write_text(
                    method_excerpt(path.read_text("utf8"), ["getEndSlideshow"]), "utf8"
                )
            elif path.name in (
                "StardewValley.Locations.BugLand.decompiled.cs",
                "StardewValley.Locations.Woods.decompiled.cs",
                "StardewValley.Locations.IslandSecret.decompiled.cs",
                "StardewValley.Locations.IslandWest.decompiled.cs",
            ):
                target.write_text(
                    method_excerpt(
                        path.read_text("utf8"),
                        [
                            "InitializeBugLand",
                            "hostSetup",
                            "DayUpdate",
                            "resetSharedState",
                        ],
                    ),
                    "utf8",
                )
            elif path.name == "StardewValley.Farm.decompiled.cs":
                target.write_text(
                    method_excerpt(
                        path.read_text("utf8"),
                        [
                            "performTenMinuteUpdate",
                            "spawnGroundMonsterOffScreen",
                            "spawnFlyingMonstersOffScreen",
                        ],
                    ),
                    "utf8",
                )
            elif path.name == "StardewValley.Objects.BreakableContainer.decompiled.cs":
                target.write_text(
                    method_excerpt(path.read_text("utf8"), ["releaseContents"]), "utf8"
                )
            elif path.name.startswith("StardewValley.TerrainFeatures."):
                target.write_text(
                    method_excerpt(
                        path.read_text("utf8"),
                        [
                            "performToolAction",
                            "TryGetDrop",
                            "AdjustStackSizeWhenShaving",
                        ],
                    ),
                    "utf8",
                )
            elif path.name == "StardewValley.Objects.Ring.decompiled.cs":
                target.write_text(
                    method_excerpt(path.read_text("utf8"), ["CanCombine", "Combine"]),
                    "utf8",
                )
            elif path.name == "StardewValley.Debris.decompiled.cs":
                target.write_text(
                    method_excerpt(path.read_text("utf8"), ["InitializeResource"]),
                    "utf8",
                )
            else:
                shutil.copyfile(path, target)
            identity = "combat.rules.semantic." + path.stem.removesuffix(".decompiled")
            record(
                identity,
                relative,
                "combat_rules verified rule semantics",
                semantic_versions[group],
                {
                    "assemblyGroup": group,
                    "decompiler": "ilspycmd 8.2.0.7535",
                    "captureContext": "maintenance selected types; not executed during build",
                },
            )
            semantic_files.append(identity)
    mod = semantic / "sns/SwordAndSorcerySMAPI.ModSnS.decompiled.cs"
    if mod.is_file():
        lines = mod.read_text("utf8").splitlines()
        begin = next(
            i
            for i, line in enumerate(lines)
            if "Dictionary<string, string> ExquisiteGemMappings" in line
        )
        end = next(
            i
            for i, line in enumerate(lines[begin:], begin)
            if "private static ModSnS instance" in line
        )
        text = (
            "// ModSnS: consumed public mappings and quantities; original declaration excerpt.\n"
            + "\n".join(lines[begin:end])
            + "\n"
        )
        target = package / "rules/semantic/sns/ModSnS.ArsenalMappings.cs"
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(text, "utf8")
        record(
            "combat.rules.semantic.ModSnS.ArsenalMappings",
            "rules/semantic/sns/ModSnS.ArsenalMappings.cs",
            "combat_rules Arsenal slot materials and amounts",
            "SNS manifest 2.3.10",
            {
                "sourceType": "SwordAndSorcerySMAPI.ModSnS",
                "decompiler": "ilspycmd 8.2.0.7535",
            },
        )
        target = package / "rules/semantic/sns/ModSnS.MonsterLifecycle.cs"
        target.write_text(
            method_excerpt(
                mod.read_text("utf8"),
                [
                    "World_LocationListChanged",
                    "World_NpcListChanged",
                    "GameLoop_UpdateTicking",
                    "Player_Warped",
                ],
            ),
            "utf8",
        )
        record(
            "combat.rules.semantic.ModSnS.MonsterLifecycle",
            "rules/semantic/sns/ModSnS.MonsterLifecycle.cs",
            "combat_rules global monster health and Duskspire spawn conditions",
            "SNS manifest 2.3.10",
            {
                "sourceType": "SwordAndSorcerySMAPI.ModSnS",
                "decompiler": "ilspycmd 8.2.0.7535",
            },
        )
    skills = capture_skills(semantic, i18n, chapters)
    recipe_ids = {
        identity
        for skill in skills
        for level in skill["levels"]
        for identity in level.get("recipeIds", [])
    }
    recipes = {}
    objects = read_source_json(exports / "Data_Objects.json")
    for kind, filename in (
        ("crafting", "Data_CraftingRecipes.json"),
        ("cooking", "Data_CookingRecipes.json"),
    ):
        raw = read_source_json(exports / filename)
        subset = {
            identity: raw[identity]
            for identity in sorted(recipe_ids)
            if identity in raw
        }
        relative = "rules/raw/runtime/SkillRecipes-" + kind + ".json"
        capture_json(
            "combat.rules.runtime.SkillRecipes." + kind,
            exports / filename,
            relative,
            "combat skill level native recipe display and qualified outputs",
            game_version + " with declared content manifests",
            lambda data, identities=set(subset): {
                key: value for key, value in data.items() if key in identities
            },
        )
        for identity, value in subset.items():
            fields = value.split("/")
            output = fields[2].split()[0]
            if not output.startswith("("):
                output = (
                    "(BC)"
                    if kind == "crafting" and fields[3].lower() == "true"
                    else "(O)"
                ) + output
            display_name = fields[-1]
            if display_name in ("null", "", "default"):
                native_object = objects.get(output.removeprefix("(O)"), {})
                display_name = native_object.get("DisplayName") or identity
            recipes[identity] = dict(
                id=identity,
                kind=kind,
                name=display_name,
                outputItemId=output,
                sourceRefs=["combat.rules.runtime.SkillRecipes." + kind],
            )
    missing = recipe_ids - recipes.keys()
    if missing:
        raise ValueError(
            "Native skill recipes missing from captured definitions: "
            + ", ".join(sorted(missing))
        )
    for skill in skills:
        for level in skill["levels"]:
            entries_for_level = [
                deepcopy_recipe(recipes[identity])
                for identity in level.get("recipeIds", [])
            ]
            level["recipes"] = entries_for_level
            if entries_for_level:
                level["text"] = (
                    level["text"].split("解锁配方：")[0].rstrip("；")
                    + "；解锁配方："
                    + "、".join(entry["name"] for entry in entries_for_level)
                )
    document = {
        "schemaVersion": 1,
        "packageId": PACKAGE,
        "capture": context,
        "skills": skills,
        "semanticRefs": semantic_files,
    }
    write_json(package / "rules.json", document)
    record(
        "combat.rules.facts",
        "rules.json",
        "data.combat_rules.build",
        "schema1",
        context,
    )
    write_json(
        package / "rules-manifest.json",
        dict(
            schemaVersion=1,
            packageId=PACKAGE,
            evidenceGroup="rules",
            entries=entries,
            provenance=context,
        ),
    )
    return document


def deepcopy_recipe(value):
    return {
        key: list(field) if isinstance(field, list) else field
        for key, field in value.items()
    }


def capture_skills(semantic, i18n, chapters):
    resource = {**i18n["default"], **i18n["zh"]}
    normalized = {
        re.sub("[^a-z0-9]", "", key.lower()): value for key, value in resource.items()
    }

    def display(function):
        value = normalized.get(re.sub("[^a-z0-9]", "", function.lower()))
        if value is None:
            raise ValueError("Missing actual skill language key: " + function)
        return value.replace("^", "\n").replace("{{farmerName}}", "农场主")

    chapter_keys = {
        "Rogue": "guidebook.chapter.NEA.ArtificerSkill",
        "Druidics": "guidebook.chapter.COT.DruidicsSkill",
        "Bardics": "guidebook.chapter.UP.BardicsSkill",
        "Paladin": "guidebook.chapter.Epilogue.PaladinSkill",
        "Witchcraft": "guidebook.chapter.TOP.SorcererSkill",
    }
    result = []
    for typename in SKILL_TYPES:
        path = semantic / "sns" / (typename + ".decompiled.cs")
        text = path.read_text("utf8")
        identity = re.search(r': base\("([^"]+)"\)', text)[1]
        native = identity.rsplit(".", 1)[1]
        name_func = re.search(
            r"public override string GetName\(\).*?return I18n\.(\w+)\(", text, re.S
        )[1]
        source = "combat.rules.semantic." + typename
        branches, properties = {}, {}
        for match in re.finditer(
            r'(\w+) = new (?:GenericProfession|AetherBuffProfession)\(\(Skill\)\(object\)this, "([^"]+)", (.*?), (.*?)\);',
            text,
        ):
            variable, native_id, namepart, descpart = match.groups()
            name = re.search(r"I18n\.(\w+)", namepart)[1]
            desc = " ".join(
                display(function) for function in re.findall(r"I18n\.(\w+)", descpart)
            )
            branches[variable] = dict(
                id=identity + "/" + native_id,
                nativeId=native_id,
                name=display(name),
                description=desc,
                level=None,
                parentId=None,
                conditionText="",
                sourceRefs=[source, "combat.rules.author.sns-i18n-zh"],
            )
        for prop, variable in re.findall(r"(Profession\w+) = (\w+);", text):
            if variable in branches:
                properties[prop] = branches[variable]
        for level, left, right, parent in re.findall(
            r"new ProfessionPair\((\d+), \(Profession\)\(object\)(\w+), \(Profession\)\(object\)(\w+), \(Profession\)(?:\(object\))?(\w+)\)",
            text,
        ):
            for prop in (left, right):
                branch = properties[prop]
                branch["level"] = int(level)
                branch["parentId"] = (
                    None if parent == "null" else properties[parent]["id"]
                )
                branch["conditionText"] = f"{level}级可选" + (
                    ""
                    if parent == "null"
                    else "；需先选择" + properties[parent]["name"]
                )
        if len(branches) != 6 or any(b["level"] is None for b in branches.values()):
            raise ValueError("Incomplete native profession tree: " + identity)
        unlock_events = re.findall(r'eventsSeen\.Contains\("([^"]+)"\)', text)
        unlock = "已观看事件 " + "、".join(unlock_events) if unlock_events else ""
        if native == "Paladin":
            unlock = "观看任一 SnS.Ch4.Intermission.* 事件；或启用作者配置 EarlyPaladinUnlock"
        chapter_key = chapter_keys[native]
        chapter = chapters["zh"].get(
            chapter_key, chapters["default"].get(chapter_key, "")
        )
        array_match = re.search(r"new string\[11\]\[\]\s*\{(.*?)\n\s*\};", text, re.S)
        recipe_levels = {}
        if array_match:
            rows = re.findall(
                r"(?:new string\[\d+\] \{[^}]*\}|null|Array\.Empty<string>\(\))",
                array_match[1],
            )
            if len(rows) != 11:
                raise ValueError(
                    "Native skill level recipe array is incomplete: " + identity
                )
            recipe_levels = {
                level: re.findall(r'"([^"]+)"', row) for level, row in enumerate(rows)
            }
        switch_levels = {}
        switch = re.search(r"switch \(level\)(.*?)return (?:list|new List)", text, re.S)
        if switch:
            for number, block in re.findall(
                r"case (\d+):(.*?)(?:break;|(?=case \d+:))", switch[1], re.S
            ):
                leaf_functions = [
                    function
                    for function in re.findall(r"I18n\.(\w+)\(", block)
                    if function
                    not in ("Research_Spell", "Recipe_Crafting", "Recipe_Cooking")
                ]
                switch_levels[int(number)] = [
                    display(function) for function in dict.fromkeys(leaf_functions)
                ]
        bard_songs = {
            1: "Buff",
            2: "Battle",
            3: "Restoration",
            4: "Protection",
            6: "Time",
            7: "Horse",
            8: "Crops",
            9: "Obelisk",
        }
        levels = []
        for level in range(1, 11):
            notes = []
            if native == "Rogue":
                notes.append("最大生命值 +3（DoLevelPerk 每级，包括5/10级）")
            elif native == "Paladin":
                notes.append("最大生命值 +5（DoLevelPerk 每级，包括5/10级）")
            elif native == "Druidics":
                notes.append(
                    display("Druidics_Level_Generic").replace("{{bonus}}", "1")
                )
                if level % 5:
                    notes.append(display("Level_Manacap").replace("{{amount}}", "5"))
                if level == 1:
                    notes.append(display("Druidics_Level_1"))
                if level == 3:
                    notes.append(display("Witchcraft_Spell_RevivePlant_Name"))
            elif native in ("Bardics", "Witchcraft") and level % 5:
                notes.append(display("Level_Manacap").replace("{{amount}}", "10"))
            if native == "Bardics" and level in bard_songs:
                song = bard_songs[level]
                notes.extend(
                    [
                        display("Bardics_Song_" + song + "_Name").replace(
                            "{{horseName}}", "坐骑"
                        ),
                        display("Bardics_Song_" + song + "_Description"),
                    ]
                )
            notes.extend(switch_levels.get(level, []))
            for prefix in (
                ("RogueSkill_Unlock_", "PaladinSkill_Unlock_")
                if native in ("Rogue", "Paladin")
                else ()
            ):
                key = prefix + str(level)
                if re.sub("[^a-z0-9]", "", key.lower()) in normalized:
                    notes.append(display(key))
            if level in (5, 10):
                notes.append("选择本级职业分支；10级分支依赖5级选择")
            recipes = recipe_levels.get(level, [])
            if native == "Witchcraft" and level == 4:
                recipes = ["DN.SnS_TeleportCircle"]
            if recipes:
                notes.append("解锁配方：" + "、".join(recipes))
            levels.append(
                dict(
                    level=level,
                    text="；".join(dict.fromkeys(notes)),
                    recipeIds=recipes,
                    conditionText="",
                    sourceRefs=[source, "combat.rules.author.sns-i18n-zh"],
                )
            )
        curve = re.search(r"ExperienceCurve = new int\[10\] \{ ([^}]+) \}", text)
        result.append(
            dict(
                id=identity,
                nativeId=identity,
                name=display(name_func),
                pack="SNS",
                requires=["ES"],
                description=plain_markup(chapter),
                conditionText=unlock,
                unlockText=unlock,
                levelingText="独立的SpaceCore技能，经验和职业分支不与原版战斗技能合并",
                experienceCurve=[int(n.strip()) for n in curve[1].split(",")],
                levels=levels,
                branches=list(branches.values()),
                sourceRefs=[
                    source,
                    "combat.rules.author.sns-i18n-zh",
                    "combat.rules.author.sns-handbook-zh",
                ],
            )
        )
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game-root", type=Path, required=True)
    parser.add_argument("--export-root", type=Path)
    parser.add_argument("--semantic-root", type=Path)
    parser.add_argument(
        "--entity-details",
        action="store_true",
        help="Supplement only current monster/XP and two placement-device semantic consumers.",
    )
    parser.add_argument(
        "--ilspy-tool",
        type=Path,
        help="Explicit official ILSpyCmd DLL for finite same-version member capture.",
    )
    parser.add_argument(
        "--package", type=Path, default=WORK / ".build/source-capture/combat"
    )
    parser.add_argument("--staging", type=Path)
    parser.add_argument(
        "--weapon-semantic",
        type=Path,
        default=WORK
        / ".build/combat-module/equipment/semantic/game-weapon/StardewValley.Tools.MeleeWeapon.decompiled.cs",
    )
    args = parser.parse_args()
    args.staging = args.staging or WORK / (
        ".build/detail-completeness/capture/combat"
        if args.entity_details
        else ".build/combat-module/rules-vanilla"
    )
    for key in (
        "game_root",
        "export_root",
        "semantic_root",
        "package",
        "staging",
        "weapon_semantic",
    ):
        value = getattr(args, key)
        setattr(args, key, value.resolve() if value is not None else None)
    if not args.package.is_relative_to((WORK / ".build/source-capture").resolve()):
        parser.error("Capture destination must stay in .build/source-capture")
    if args.entity_details:
        if args.ilspy_tool is None or not args.ilspy_tool.is_file():
            parser.error("--entity-details requires --ilspy-tool")
        if not args.staging.is_relative_to(
            (WORK / ".build/detail-completeness/capture/combat").resolve()
        ):
            parser.error(
                "Finite entity-detail capture must stay in its declared staging root"
            )
        capture_monster_behaviors(
            args.game_root, args.package, args.staging, args.ilspy_tool.resolve()
        )
        capture_placement_devices(
            args.game_root, args.package, args.staging, args.ilspy_tool.resolve()
        )
        capture_mannequin_placement(
            args.game_root, args.package, args.staging, args.ilspy_tool.resolve()
        )
        print(
            "Captured current native monster behaviors, XP semantics and four placement-item rules"
        )
        return
    if args.export_root is None or args.semantic_root is None:
        parser.error("Full capture requires --export-root and --semantic-root")
    if not args.staging.is_relative_to((WORK / ".build/combat-module").resolve()):
        parser.error("Staging must stay in .build/combat-module")
    capture(
        args.game_root,
        args.export_root,
        args.semantic_root,
        args.package,
        args.staging,
        args.weapon_semantic,
    )
    print("Captured combat rule evidence and five independent skill trees")


if __name__ == "__main__":
    main()
