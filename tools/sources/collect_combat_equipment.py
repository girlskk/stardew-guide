"""Collect declared combat equipment evidence once; ordinary builds only read it.

Inputs: installed game assets, user CP exports and active supported author files.
Output: equipment.json, equipment-manifest.json and their finite raw evidence.
No save is read, no game is started, no prior source package is overwritten and
no hashes, restore points or general Content Patcher execution are introduced.
"""

from __future__ import annotations

import argparse
import copy
import json
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from io import StringIO
from pathlib import Path

# Disable bytecode writes before importing local modules from the checkout.
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
sys.path.insert(
    0, str(Path(__file__).resolve().parents[2] / ".build/dependencies/pylibs")
)

from stardew_guide.data.combat_equipment import (  # noqa: E402
    BUFF_FIELDS,
    QUALIFIERS,
    acquisition_facts,
    apply_acquisition_facts,
    fill_basic_melee_mechanisms,
    prepare,
)
from stardew_guide.data.combat_equipment import (  # noqa: E402
    validate_capture as validate,
)
from stardew_guide.data.public_evidence import evidence_record, read_evidence_text  # noqa: E402
from stardew_guide.data.source_json import read_source_json  # noqa: E402
from unpack_assets import collect_assets  # noqa: E402

WORK = Path(__file__).resolve().parents[2]

SEMANTIC_IDS = {
    "GameLocation": "game.game-location",
    "MineShaft": "game.mine-shaft",
    "FishingRod": "game.fishing-rod",
}

PACK_ROOTS = {
    "SVE": "Stardew Valley Expanded/[CP] Stardew Valley Expanded",
    "RSV": "Ridgeside Village/[CP] Ridgeside Village",
    "ES": "East Scarp REMASTERED/East Scarp Core",
    "SNS": "Sword & Sorcery/[CP] Sword & Sorcery",
    "BF": "Bear Family Custom NPCs",
    "MC": "[CP] Cornucopia More Crops",
    "MF": "[CP] Cornucopia More Flowers",
    "AM": "[CP] Cornucopia Artisan Machines",
    "CR": "[CP] Cornucopia Cooking Recipes",
}
ASSETS = (
    "Data/Weapons",
    "Data/Boots",
    "Data/Trinkets",
    "Data/Objects",
    "Data/Buffs",
    "Data/Shops",
    "Data/CraftingRecipes",
    "Data/Hats",
    "Data/Shirts",
    "Data/Pants",
    "Data/Tools",
    "Data/BigCraftables",
    "Data/Mannequins",
    "Strings/Weapons.zh-CN",
    "Strings/Objects.zh-CN",
    "Strings/1_6_Strings.zh-CN",
    "Strings/StringsFromCSFiles.zh-CN",
    "Strings/UI.zh-CN",
    "Strings/EnchantmentNames.zh-CN",
    "Strings/Shirts.zh-CN",
    "Strings/Pants.zh-CN",
    "Strings/Tools.zh-CN",
    "Strings/BigCraftables.zh-CN",
    "Data/Boots.zh-CN",
    "Data/Hats.zh-CN",
)
RUNTIME = {
    asset: asset.replace("/", "_") + ".json"
    for asset in (
        "Data/Weapons",
        "Data/Boots",
        "Data/Trinkets",
        "Data/Objects",
        "Data/Buffs",
        "Data/Shops",
        "Data/CraftingRecipes",
        "Data/BigCraftables",
        "spacechase0.SpaceCore/WearableData",
        "spacechase0.SpaceCore/ObjectExtensionData",
    )
}
TARGETS = {"data/" + asset.lower(): asset for asset in QUALIFIERS}
TARGETS.update(
    {"data/buffs": "Buffs", "spacechase0.spacecore/wearabledata": "WearableData"}
)
TARGETS["data/shops"] = "Shops"
STRING_ASSETS = (
    "Weapons",
    "Objects",
    "1_6_Strings",
    "StringsFromCSFiles",
    "UI",
    "EnchantmentNames",
    "Shirts",
    "Pants",
    "Tools",
    "BigCraftables",
)
MELEE_METHODS = (
    "ReloadData",
    "FireProjectile",
    "IsScythe",
    "specialCooldown",
    "animateSpecialMove",
    "doAnimateSpecialMove",
    "triggerDefenseSwordFunction",
    "doDefenseSwordFunction",
    "triggerDaggerFunction",
    "doDaggerFunction",
    "triggerClubFunction",
    "beginSpecialMove",
    "quickStab",
)


def need(condition, message):
    if not condition:
        raise ValueError(message)


def exact_method_excerpt(text, name):
    """Select a real C# member definition, never a same-name invocation."""
    match = re.search(
        r"^(?P<indent>[\t ]+)(?:public|private|internal|protected)[^\n]*\b"
        + re.escape(name)
        + r"\([^;\n]*\)[^\n]*\n(?P=indent)\{.*?^(?P=indent)\}",
        text,
        re.M | re.S,
    )
    need(match is not None, "Missing actual declared method " + name)
    return match[0]


def write_new(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("x", encoding="utf8") as handle:
        handle.write(json.dumps(data, ensure_ascii=False, indent=2) + "\n")


def condition_text(conditions):
    result = []
    for condition in conditions:
        for key, value in condition.items():
            if key.lower().startswith("hasseenevent"):
                result.append("剧情条件 " + key + " = " + str(value))
            elif key.lower().startswith("hasmod"):
                result.append("内容依赖 " + key + " = " + str(value))
            elif key.lower().startswith("hasflag"):
                result.append("剧情标记 " + key + " = " + str(value))
            else:
                result.append("作者条件 " + key + " = " + str(value))
    return "；".join(dict.fromkeys(result))


def content_dependencies(conditions, supported_uids):
    dependencies = set()
    for condition in conditions:
        for field, expected in condition.items():
            if field.lower() == "hasmod" and isinstance(expected, str):
                dependencies.update(
                    supported_uids[part.strip()]
                    for part in expected.split(",")
                    if part.strip() in supported_uids
                )
    return sorted(dependencies)


def token_resolver(uid, translations, config, translation_sources=None, used=None):
    def resolve(value):
        if isinstance(value, dict):
            return {resolve(key): resolve(item) for key, item in value.items()}
        if isinstance(value, list):
            return [resolve(item) for item in value]
        if not isinstance(value, str):
            return value

        def sub(match):
            token = match[1].strip()
            if token.lower() == "modid":
                return uid
            if token.lower().startswith("i18n:"):
                key = token.split(":", 1)[1].strip()
                need(
                    key in translations, "Missing author translation " + uid + ":" + key
                )
                if (
                    used is not None
                    and translation_sources
                    and key in translation_sources
                ):
                    used.add(translation_sources[key])
                return str(translations[key])
            # Config substitutions are evidence of this supported configuration;
            # their raw conditions stay separately attached to the source record.
            if token in config and isinstance(config[token], (str, int, float, bool)):
                return str(config[token])
            return match[0]

        return re.sub(r"\{\{([^{}]+)\}\}", sub, value)

    return resolve


def active_author_files(mod_root, resolve):
    """Follow only literal active Include declarations, retaining their When.

    This is a finite source walk, not a CP patch interpreter. Dynamic includes
    unrelated to our exact equipment targets do not become guessed inputs.
    """
    queue, seen, records = [("content.json", [], [])], set(), []
    while queue:
        relative, inherited, trail = queue.pop(0)
        key = (relative.casefold(), json.dumps(inherited, sort_keys=True))
        if key in seen:
            continue
        seen.add(key)
        path = mod_root / relative
        need(
            path.resolve().is_relative_to(mod_root.resolve()), "Escaping author Include"
        )
        if not path.is_file():
            continue
        raw = path.read_text("utf-8-sig")
        if '"Include"' not in raw and not any(
            re.search(
                r'"Target"\s*:\s*"' + re.escape(target).replace("/", r"[/\\]") + r'"',
                raw,
                re.I,
            )
            for target in TARGETS
        ):
            continue
        data = read_source_json(path)
        for change in data.get("Changes", []):
            conditions = inherited + ([change["When"]] if change.get("When") else [])
            if change.get("Action") == "Include":
                for include in resolve(change.get("FromFile", "")).split(","):
                    include = include.strip().replace("\\", "/")
                    if include and "{{" not in include:
                        queue.append((include, conditions, trail + [path]))
            else:
                target = change.get("Target", "").replace("\\", "/").lower()
                if target in TARGETS and change.get("Action") == "EditData":
                    records.append(
                        dict(
                            path=path,
                            change=change,
                            conditions=conditions,
                            asset=TARGETS[target],
                            includeSources=trail,
                        )
                    )
    return records


def capture(
    game_root, export_root, staging, package, *, reuse_staging=False, publish=True
):
    need(
        staging.is_relative_to((WORK / ".build/combat-module").resolve()),
        "Equipment staging must be in this combat batch",
    )
    need(
        package.is_relative_to((WORK / ".build/source-capture").resolve()),
        "Equipment capture must remain in source-capture staging",
    )
    need(
        not (package / "equipment.json").exists()
        and not (package / "equipment-manifest.json").exists(),
        "Equipment package cannot be overwritten",
    )
    vanilla_staging = staging / "vanilla"
    if not reuse_staging:
        need(not vanilla_staging.exists(), "Choose fresh equipment capture staging")
        collect_assets(game_root, vanilla_staging, ASSETS)
    else:
        # Explicit same-batch development captures may be merged into a fresh
        # formal package; no source package or older snapshot is resumed.
        for asset in ASSETS:
            name = asset.replace("/", "_") + ".json"
            if not (vanilla_staging / name).is_file():
                other = staging / "vanilla-extra" / name
                need(
                    other.is_file(), "Missing same-batch captured vanilla asset " + name
                )
    destination = package
    package = staging / "package"
    package.mkdir(parents=True, exist_ok=True)
    entries = []
    source_versions = {}
    framework_versions = {}

    def keep(source, relative, identity, context, version="1.6.15.24356"):
        dest = package / relative
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, dest)
        entries.append(
            dict(
                id=identity,
                path=relative,
                consumer="stardew_guide.data.combat_equipment.build",
                sourceVersion=version,
                captureContext=context,
                capturedFrom=str(source.resolve()),
                sourceModifiedAt=datetime.fromtimestamp(
                    source.stat().st_mtime, timezone.utc
                ).isoformat(),
            )
        )

    for relative in (
        "ContentPatcher",
        "SpaceCore",
        "ItemExtensions",
        "CustomCompanions",
        "Sword & Sorcery/[SMAPI] Sword & Sorcery",
        "Ridgeside Village/RidgesideVillage",
        "Ridgeside Village/[CC] Ridgeside Village",
    ):
        folder = game_root / "Mods" / relative
        manifest_path = folder / "manifest.json"
        manifest = read_source_json(manifest_path)
        uid, version = manifest["UniqueID"], manifest["Version"]
        record = dict(manifestVersion=version, entryDll=manifest.get("EntryDll"))
        if record["entryDll"]:
            assembly = str((folder / record["entryDll"]).resolve()).replace("'", "''")
            query = (
                "[Reflection.AssemblyName]::GetAssemblyName('"
                + assembly
                + "').Version.ToString()"
            )
            record["assemblyVersion"] = subprocess.run(
                ["powershell", "-NoProfile", "-Command", query],
                check=True,
                capture_output=True,
                text=True,
            ).stdout.strip()
        framework_versions[uid] = record
        source_versions[uid] = version
        keep(
            manifest_path,
            "equipment/raw/frameworks/" + uid + ".manifest.json",
            "combat.equipment.framework:" + uid,
            "Actual installed manifest; assembly identity version recorded separately.",
            version,
        )

    raw = {}
    for asset in ASSETS:
        name = asset.replace("/", "_") + ".json"
        path = vanilla_staging / name
        if not path.is_file():
            path = staging / "vanilla-extra" / name
        raw[asset] = read_source_json(path)
        keep(
            path,
            "equipment/raw/vanilla/" + name,
            "combat.equipment.vanilla:" + asset,
            "Unmodified game content, zh-CN explicitly requested where localized.",
        )
    vanilla_assets = {
        asset: copy.deepcopy(raw["Data/" + asset]) for asset in QUALIFIERS
    }
    vanilla_assets["Boots"] = raw["Data/Boots.zh-CN"]
    vanilla_assets["Hats"] = raw["Data/Hats.zh-CN"]
    vanilla_assets.update(
        {asset: raw["Data/" + asset] for asset in ("Buffs", "Shops", "CraftingRecipes")}
    )
    vanilla_assets["Strings"] = {
        "Strings/" + asset: raw["Strings/" + asset + ".zh-CN"]
        for asset in STRING_ASSETS
    }
    vanilla_identities = {
        f"({qualifier}){key}": dict(
            pack="V",
            requires=[],
            sourceRefs=["combat.equipment.vanilla:Data/" + asset + "#" + key],
        )
        for asset, qualifier in QUALIFIERS.items()
        for key in vanilla_assets[asset]
    }
    for asset in ("Boots", "Hats"):
        for key in vanilla_assets[asset]:
            vanilla_identities["(" + QUALIFIERS[asset] + ")" + key][
                "sourceRefs"
            ].append("combat.equipment.vanilla:Data/" + asset + ".zh-CN#" + key)
    mod_assets = copy.deepcopy(vanilla_assets)
    runtime = {}
    for asset, filename in RUNTIME.items():
        source = export_root / filename
        need(source.is_file(), "Missing explicit combat runtime export " + filename)
        runtime[asset] = read_source_json(source)
        keep(
            source,
            "equipment/raw/runtime/" + filename,
            "combat.equipment.runtime:" + asset,
            "User CP runtime export; this record validates one loaded "
            "context, not all reader progress.",
        )
        if asset.startswith("Data/"):
            mod_assets[asset[5:]] = copy.deepcopy(runtime[asset])
    for asset in STRING_ASSETS:
        source = export_root / ("Strings_" + asset + ".json")
        if source.is_file():
            mod_assets["Strings"]["Strings/" + asset] = read_source_json(source)
            keep(
                source,
                "equipment/raw/runtime/" + source.name,
                "combat.equipment.runtime:Strings/" + asset,
                "Current exported Chinese display strings.",
            )
    identities = copy.deepcopy(vanilla_identities)
    owner_rules, wearable_rules, modified_by, authored_buffs, acquisition_sources = (
        {},
        [],
        {},
        {},
        {},
    )
    authored_buff_sources = {}
    shop_owners = {}
    supported_uids = {}
    discovered, translation_contexts = [], []
    for pack, relative in PACK_ROOTS.items():
        mod_root = game_root / "Mods" / relative
        manifest = read_source_json(mod_root / "manifest.json")
        uid, version = manifest["UniqueID"], manifest["Version"]
        supported_uids[uid] = pack
        source_versions[uid] = version
        translations, translation_sources, used_translations = {}, {}, set()
        for locale in ("default", "zh"):
            direct = mod_root / "i18n" / (locale + ".json")
            folder = mod_root / "i18n" / locale
            paths = (
                [direct]
                if direct.is_file()
                else sorted(folder.rglob("*.json"))
                if folder.is_dir()
                else []
            )
            for path in paths:
                values = read_source_json(path)
                translations.update(values)
                translation_sources.update({key: path for key in values})
        translation_contexts.append((pack, version, mod_root, used_translations))
        config_path = mod_root / "config.json"
        config = read_source_json(config_path) if config_path.is_file() else {}
        resolve = token_resolver(
            uid, translations, config, translation_sources, used_translations
        )
        records = active_author_files(mod_root, resolve)
        relevant_paths = {record["path"] for record in records}
        relevant_paths.update(
            path for record in records for path in record["includeSources"]
        )
        relevant_paths.add(mod_root / "content.json")
        relevant_paths.add(mod_root / "manifest.json")
        for path in sorted(relevant_paths):
            rel = path.relative_to(mod_root).as_posix()
            keep(
                path,
                "equipment/raw/authored/" + pack + "/" + rel,
                "combat.equipment.author:" + pack + ":" + rel,
                "Actual active Include source; original conditions and tokens retained.",
                version,
            )
        for record in records:
            discovered.append((pack, uid, resolve, record))
    for pack, uid, resolve, record in discovered:
        asset, change, conditions = (
            record["asset"],
            record["change"],
            record["conditions"],
        )
        path = record["path"]
        ref = (
            "combat.equipment.author:"
            + pack
            + ":"
            + path.relative_to(game_root / "Mods" / PACK_ROOTS[pack]).as_posix()
        )
        if asset == "Shops":

            def offers(shop_id, values):
                if isinstance(values, list):
                    iterable = [(None, item) for item in values]
                elif isinstance(values, dict):
                    iterable = values.items()
                else:
                    return
                for entry_key, offer in iterable:
                    if not isinstance(offer, dict) or not offer.get("ItemId"):
                        continue
                    resolved_offer = resolve(offer)
                    offer_id = str(
                        resolved_offer.get("Id")
                        or entry_key
                        or ("item:" + resolved_offer["ItemId"])
                    )
                    acquisition_sources["shop:" + shop_id + ":" + offer_id] = dict(
                        pack=pack,
                        requires=content_dependencies(
                            resolve(conditions), supported_uids
                        ),
                        conditions=resolve(conditions),
                        conditionText=condition_text(resolve(conditions)),
                        sourceRefs=[ref + "#" + shop_id + "/" + offer_id],
                    )
                    # Direct authored offers absent from this captured progress
                    # are still genuine queryable acquisition facts. Keep their
                    # actual conditions; do not evaluate a collector's events.
                    direct_id = resolved_offer["ItemId"]
                    if (
                        isinstance(direct_id, str)
                        and " " not in direct_id
                        and "{{" not in direct_id
                    ):
                        current_shop = mod_assets["Shops"].setdefault(
                            shop_id, dict(Items=[])
                        )
                        existing_offers = current_shop.get("Items") or []
                        if not any(
                            str(value.get("Id") or ("item:" + str(value.get("ItemId"))))
                            == offer_id
                            for value in existing_offers
                        ):
                            acquisition_sources["shop:" + shop_id + ":" + offer_id][
                                "primarySourceRefs"
                            ] = [ref + "#" + shop_id + "/" + offer_id]
                            resolved_offer["Id"] = offer_id
                            current_shop["Items"] = [*existing_offers, resolved_offer]

            target_field = resolve(change.get("TargetField") or [])
            if len(target_field) >= 2 and target_field[1] == "Items":
                offers(target_field[0], change.get("Entries") or {})
            for shop_id, definition in (change.get("Entries") or {}).items():
                if isinstance(definition, dict):
                    shop_id = resolve(shop_id)
                    if shop_id not in vanilla_assets["Shops"]:
                        shop_owners[shop_id] = pack
                    offers(shop_id, definition.get("Items") or [])
            for shop_id, definition in (change.get("Fields") or {}).items():
                if isinstance(definition, dict):
                    offers(resolve(shop_id), definition.get("Items") or [])
            continue
        if asset in QUALIFIERS:
            for native_key, fields in (change.get("Fields") or {}).items():
                key = resolve(native_key)
                item_id = "(" + QUALIFIERS[asset] + ")" + key
                if (
                    item_id in vanilla_identities
                    and key in mod_assets[asset]
                    and isinstance(fields, dict)
                ):
                    expected = resolve(fields)
                    current = mod_assets[asset][key]
                    if isinstance(current, dict) and all(
                        current.get(field) == value for field, value in expected.items()
                    ):
                        modified_by.setdefault(item_id, []).append(pack)
                        identities[item_id]["sourceRefs"].append(ref + "#Fields/" + key)
        for native_key, value in (change.get("Entries") or {}).items():
            key = resolve(native_key)
            if value is None or "{{" in key:
                continue
            if asset == "Buffs":
                buff = resolve(value)
                # Only the actual BuffEffects members can be applied. Unknown
                # author fields such as Effects.Luck are not LuckLevel.
                buff["Effects"] = {
                    field: amount
                    for field, amount in (buff.get("Effects") or {}).items()
                    if field in BUFF_FIELDS
                }
                authored_buffs[key] = buff
                authored_buff_sources[key] = ref + "#" + key
                continue
            if asset == "WearableData":
                buff_id = resolve(value.get("BuffIdToApply"))
                if buff_id:
                    rule_conditions = resolve(conditions)
                    requires = content_dependencies(rule_conditions, supported_uids)
                    wearable_rules.append(
                        dict(
                            id="wearable:" + key + ":" + buff_id,
                            itemId=key,
                            buffId=buff_id,
                            pack=pack,
                            requires=sorted(set(requires)),
                            conditions=rule_conditions,
                            conditionText=condition_text(rule_conditions),
                            sourceRefs=[ref + "#" + key],
                        )
                    )
                continue
            if asset not in QUALIFIERS:
                continue
            item_id = "(" + QUALIFIERS[asset] + ")" + key
            owner_rules.setdefault(item_id, []).append(pack)
            if item_id not in vanilla_identities:
                dependencies = set(
                    content_dependencies(resolve(conditions), supported_uids)
                )
                if pack == "SNS":
                    dependencies.add("ES")
                dependencies.discard(pack)
                runtime_refs = (
                    ["combat.equipment.runtime:Data/" + asset + "#" + key]
                    if key in runtime.get("Data/" + asset, {})
                    else []
                )
                identities[item_id] = dict(
                    pack=pack,
                    requires=sorted(dependencies),
                    sourceRefs=[ref + "#" + key, *runtime_refs],
                    conditions=resolve(conditions),
                    conditionText=condition_text(resolve(conditions)),
                )
            else:
                modified_by.setdefault(item_id, []).append(pack)
            if asset in ("Hats", "Shirts", "Pants", "Tools"):
                resolved = resolve(value)
                if isinstance(resolved, str):
                    need(
                        "{{" not in resolved,
                        "Unresolved authored wearable definition " + item_id,
                    )
                else:
                    for field in ("Name", "DisplayName", "Description"):
                        if resolved.get(field):
                            need(
                                "{{" not in str(resolved[field]),
                                "Unresolved authored equipment field "
                                + item_id
                                + "/"
                                + field,
                            )
                # The scoped clothing tables are not in the runtime export;
                # direct authored native entries and their conditions suffice.
                mod_assets[asset][key] = resolved
    mod_assets["Buffs"].update(
        {
            key: value
            for key, value in authored_buffs.items()
            if key not in mod_assets["Buffs"]
        }
    )
    # Explicit native namespaces remain a secondary authored identity lookup;
    # no display name is ever used. All supported current records should have
    # an author Entries owner or be the original game's exact native ID.
    unowned = []
    for asset, qualifier in QUALIFIERS.items():
        for key in mod_assets[asset]:
            item_id = "(" + qualifier + ")" + key
            if item_id not in identities:
                unowned.append(item_id)
    # These native tool/weapon keys are provided by the author's C# registration
    # or under a supported native namespace and retain that explicit provenance.
    for item_id in list(unowned):
        raw_key = item_id.split(")", 1)[1]
        matches = [
            (uid, pack)
            for uid, pack in supported_uids.items()
            if raw_key.startswith(uid + "_")
        ]
        if len(matches) == 1:
            uid, pack = matches[0]
            asset = next(
                asset
                for asset, qualifier in QUALIFIERS.items()
                if item_id.startswith("(" + qualifier + ")")
            )
            need(
                raw_key in runtime.get("Data/" + asset, {}),
                "Native namespace record needs its real retained runtime asset "
                + item_id,
            )
            identities[item_id] = dict(
                pack=pack,
                requires=["ES"] if pack == "SNS" else [],
                sourceRefs=[
                    "combat.equipment.runtime:Data/" + asset + "#" + raw_key,
                    "combat.equipment.author:" + pack + ":manifest.json#" + uid,
                ],
            )
            unowned.remove(item_id)
    # These native definitions are always loaded for Guidebook tooltips, but
    # their actual obtaining paths and ability providers require Trinket Tinker.
    # Its uninstalled integration is not a reader-progress restriction.
    tt_items = [
        "(TR)DN.SnS_" + key + "Keychain"
        for key in ("Book", "Emeritus", "HectorWolf", "OwlBoy")
    ]
    tt_text = "本期支持组合未启用Trinket Tinker；该伴随钥饰的正常获取和能力路径均要求mushymato.TrinketTinker，不将说明文字当作已生效能力。"
    tt_sources = [
        "combat.equipment.author:SNS:content.json#KeyChainType",
        "combat.equipment.author:SNS:Data/Mail.json#TriggerActions",
        "combat.equipment.game:StardewValley.Objects.Trinkets.Trinket#GetEffect",
    ]
    for item_id in tt_items:
        need(
            item_id in identities,
            "Missing actual TT tooltip native definition " + item_id,
        )
        key = item_id.split(")", 1)[1]
        need(
            mod_assets["Trinkets"][key].get("TrinketEffectClass") is None,
            "Unexpected active TT native effect provider",
        )
        identities[item_id]["equipmentUnavailableText"] = tt_text
    mail_path = game_root / "Mods" / PACK_ROOTS["SNS"] / "Data/Mail.json"
    keep(
        mail_path,
        "equipment/raw/authored/SNS/Data/Mail.json",
        "combat.equipment.author:SNS:Data/Mail.json",
        "Keychain mail TriggerActions explicitly require the Trinket Tinker HasMod token.",
        source_versions["DN.SnS"],
    )
    for pack, version, mod_root, paths in translation_contexts:
        for path in sorted(paths):
            relative = path.relative_to(mod_root).as_posix()
            keep(
                path,
                "equipment/raw/authored/" + pack + "/" + relative,
                "combat.equipment.author:" + pack + ":" + relative,
                "Actual translated values consumed by the retained native author entries.",
                version,
            )
    # Runtime WearableData and author branches use one identity per item/buff;
    # the author's condition wins over its current-context materialization.
    seen = {(row["itemId"], row["buffId"]) for row in wearable_rules}
    for item_id, value in runtime["spacechase0.SpaceCore/WearableData"].items():
        buff_id = value.get("BuffIdToApply")
        if (item_id, buff_id) not in seen:
            need(item_id in identities, "Unknown active wearable owner " + item_id)
            wearable_rules.append(
                dict(
                    id="wearable:" + item_id + ":" + buff_id,
                    itemId=item_id,
                    buffId=buff_id,
                    requires=[],
                    conditions=[],
                    conditionText="",
                    sourceRefs=[
                        "combat.equipment.runtime:spacechase0.SpaceCore/WearableData#"
                        + item_id
                    ],
                )
            )
    for rule in wearable_rules:
        buff_id = rule["buffId"]
        rule["sourceRefs"].append(
            "combat.equipment.runtime:Data/Buffs#" + buff_id
            if buff_id in runtime["Data/Buffs"]
            else authored_buff_sources[buff_id]
        )
        rule["note"] = (
            "SpaceCore在装备、当前持有物或工具附件中检测此物品，每次刷新100毫秒效果；移除后不再刷新。同一原生物品ID使用同一效果来源，不因持有重复副本叠加。"
        )
        rule["sourceRefs"].append(
            "combat.equipment.spacecore:SpaceCore.VanillaAssetExpansion.VanillaAssetExpansion#GameLoop_UpdateTicking"
        )
    vanilla_effects, mod_effects, semantic_sources = capture_equipment_semantics(
        game_root, staging, mod_assets
    )
    cc_root = game_root / "Mods/Ridgeside Village/[CC] Ridgeside Village"
    for item_id, companion in {
        "(O)Rafseazz.RSVCP_The_Beautiful_Serpent_s_Ring": "RingSpirit",
        "(O)Rafseazz.RSVCP_The_Fairy_Doe_Fox_s_Ring": "SpiritFoxRing",
        "(O)Rafseazz.RSVCP_The_Ring_of_the_Ridge_Deities": "MistFoxRing",
    }.items():
        path = cc_root / "Companions" / companion / "companion.json"
        data = read_source_json(path)
        native = mod_assets["Objects"][item_id.split(")", 1)[1]]
        custom = native["CustomFields"]
        companion_id = custom["PeacefulEnd.CustomCompanions/Companions/0/Id"]
        need(
            companion_id == "Rafseazz.RSVCC." + data["Name"],
            "Actual RSV companion registry ID mismatch",
        )
        count = int(custom["PeacefulEnd.CustomCompanions/Companions/0/NumberToSummon"])
        relative = "equipment/raw/companions/" + companion + ".json"
        ref = "combat.equipment.companion:" + companion_id
        keep(
            path,
            relative,
            ref,
            "Actual native ring CustomFields companion registry ID and installed companion definition.",
            source_versions["Rafseazz.RSVCC"],
        )
        detail = (
            "佩戴时召唤"
            + str(count)
            + "名随行伙伴（"
            + companion_id
            + "）；该定义是随行外观行为，不据名称附加攻击、回复或角色属性。"
        )
        if data.get("Light"):
            detail += (
                "伙伴自带光源，原生光照半径 " + str(data["Light"]["Radius"]) + "。"
            )
        mod_effects.setdefault(item_id, []).append(
            dict(
                id=item_id + ":companion",
                stat=None,
                value=None,
                unit=None,
                text=detail,
                conditionText="佩戴并启用RSV及其CustomCompanions组件时",
                requires=["RSV"],
                sourceRefs=[
                    ref,
                    "combat.equipment.cc:CustomCompanions.Framework.Managers.RingManager#HandleContentPatcherRing",
                ],
            )
        )
    modified_by.setdefault("(O)863", []).append("SNS")
    for shop_id, shop in mod_assets["Shops"].items():
        owner = shop_owners.get(shop_id)
        if owner:
            for offer in shop.get("Items") or []:
                offer_id = str(offer.get("Id") or ("item:" + str(offer.get("ItemId"))))
                acquisition_sources.setdefault(
                    "shop:" + shop_id + ":" + offer_id,
                    dict(
                        pack=owner,
                        requires=[],
                        sourceRefs=[
                            "combat.equipment.runtime:Data/Shops#"
                            + shop_id
                            + "/"
                            + offer_id
                        ],
                    ),
                )
    for source, identity in semantic_sources:
        semantic_version = (
            "1.6.15.24356"
            if identity.startswith("combat.equipment.game:")
            else framework_versions[
                {
                    "spacecore": "spacechase0.SpaceCore",
                    "sns": "KCC.SnS",
                    "rsv": "Rafseazz.RidgesideVillage",
                    "cc": "PeacefulEnd.CustomCompanions",
                }[identity.split(".", 2)[2].split(":", 1)[0]]
            ]["manifestVersion"]
        )
        keep(
            source,
            "equipment/raw/semantic/" + source.name,
            identity,
            "Actual scoped game or Mod class implementing equipment behavior; no save state.",
            semantic_version,
        )
    vanilla = prepare(
        profile="vanilla",
        assets=vanilla_assets,
        identities=vanilla_identities,
        native_effects=vanilla_effects,
        coverage=dict(
            source="Unmodified same-version game assets",
            outsideSupportedItems=[],
            summary="覆盖当前原版装备、原生数值和已核装备机制；图鉴不使用某次角色实例的随机属性。",
            notes=[
                dict(
                    id="native-stat-units",
                    text="武器速度、暴击倍率、击退、防御、免疫和护甲容量保留各自原生单位；弹弓使用弹药规则，不采用近战占位数值。",
                )
            ],
            deferred=[],
            notEnabled=[],
        ),
    )
    # Compare numeric/display business fields, not environment-specific refs.
    for item_id in modified_by:
        modified_by[item_id] = list(dict.fromkeys(modified_by[item_id]))
    modded = prepare(
        profile="modded",
        assets=mod_assets,
        identities=identities,
        wearable_rules=wearable_rules,
        native_effects=mod_effects,
        modified_by=modified_by,
        vanilla=vanilla,
        acquisition_sources=acquisition_sources,
        coverage=dict(
            source="Declared supported merged assets plus active author conditions",
            outsideSupportedItems=unowned,
            rawRuntimeCounts={asset: len(value) for asset, value in runtime.items()},
            conditionalWearableRules=sum(
                bool(row["conditions"]) for row in wearable_rules
            ),
            summary="覆盖本期原版及已支持内容包的九类装备；保留作者已证实的全部剧情条件分支，不按采集角色进度裁剪。",
            notes=[
                dict(
                    id="wearable-rule-owner",
                    text="SpaceCore可穿戴加成读取真实BuffEffects字段；正负值和剧情条件全部保留，重复副本不重复叠加。",
                ),
                dict(
                    id="buff-field-validity",
                    text="熊家族部分原文或自定义字段与实际Buff不同：Effects.Luck不是LuckLevel；虚弱之戒的实际加成按当前Buff列出，不从原文推导生命或能量再生。",
                ),
                dict(
                    id="capacity-distinct",
                    text="剑与魔法护甲容量与原版防御分开显示；护甲槽明确排除近战武器，盾牌主副手、职业倍率和耗损机制另行说明。",
                ),
            ],
            deferred=[],
            notEnabled=[
                dict(
                    id=item_id,
                    name=mod_assets["Trinkets"][item_id.split(")", 1)[1]][
                        "DisplayName"
                    ],
                    text=tt_text,
                    conditionText="需要mushymato.TrinketTinker；本期未启用该框架",
                    sourceRefs=tt_sources,
                )
                for item_id in tt_items
            ],
        ),
    )
    payload = dict(
        schemaVersion=1,
        packageId="public-data",
        capturedAt=datetime.now(timezone.utc).isoformat(),
        sourceVersions=source_versions,
        frameworkVersions=framework_versions,
        profiles=dict(vanilla=vanilla, modded=modded),
    )
    (package / "equipment.json").write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n", "utf8"
    )
    entries.append(
        dict(
            id="combat.equipment.catalogue",
            path="equipment.json",
            consumer="stardew_guide.data.combat_equipment.build",
            sourceVersion="schema1",
            captureContext="Normalized explicit native facts for both current profiles.",
        )
    )
    manifest = dict(
        schemaVersion=1,
        packageId="public-data",
        evidenceGroup="equipment",
        capturedAt=datetime.now(timezone.utc).isoformat(),
        entries=entries,
        sourceVersions=source_versions,
        frameworkVersions=framework_versions,
        rawExportContexts="Core combat exports 2026-10-25 11:46 and wearable export 12:01 "
        "Asia/Shanghai; separate capture contexts retained, no claim of "
        "one atomic world.",
    )
    (package / "equipment-manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", "utf8"
    )
    if not publish:
        return payload
    destination.mkdir(parents=True, exist_ok=True)
    paths = [entry["path"] for entry in entries] + ["equipment-manifest.json"]
    need(len(paths) == len(set(paths)), "Duplicate equipment evidence destination")
    need(
        all(not (destination / path).exists() for path in paths),
        "Formal equipment evidence already exists",
    )
    for relative in paths:
        target = destination / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(package / relative, target)
    return payload


def capture_equipment_semantics(game_root, staging, assets):
    """Capture the finite real equipment classes and their reviewed rule facts.

    ILSpy is the one official shared batch tool, never a product dependency.
    Numeric values below are keyed by native IDs and checked against these
    actual source methods. They are not inferred from translated descriptions.
    """
    tool = (
        WORK
        / ".build/combat-module/tools/ilspycmd-8.2.0.7535/tools/net6.0/any/ilspycmd.dll"
    )
    need(tool.is_file(), "Missing declared shared official ILSpy batch tool")
    sources = []
    specifications = [
        ("game-ring", "StardewValley.Objects.Ring", "game"),
        ("game-weapon", "StardewValley.Tools.MeleeWeapon", "game"),
        ("game-buff", "StardewValley.Buff", "game"),
        ("game-slingshot", "StardewValley.Tools.Slingshot", "game"),
        ("game-trinket", "StardewValley.Objects.Trinkets.Trinket", "game"),
        ("game-trinket-effect", "StardewValley.Objects.Trinkets.TrinketEffect", "game"),
        (
            "game-quiver",
            "StardewValley.Objects.Trinkets.MagicQuiverTrinketEffect",
            "game",
        ),
        ("game-ice", "StardewValley.Objects.Trinkets.IceOrbTrinketEffect", "game"),
        ("game-fairy", "StardewValley.Objects.Trinkets.FairyBoxTrinketEffect", "game"),
        (
            "game-companion",
            "StardewValley.Objects.Trinkets.CompanionTrinketEffect",
            "game",
        ),
        (
            "game-rainbow",
            "StardewValley.Objects.Trinkets.RainbowHairTrinketEffect",
            "game",
        ),
        ("game-farmer", "StardewValley.Farmer", "game"),
        (
            "spacecore-expansion",
            "SpaceCore.VanillaAssetExpansion.VanillaAssetExpansion",
            "SpaceCore",
        ),
        (
            "spacecore-buff",
            "SpaceCore.VanillaAssetExpansion.BuffOnAddedCustomPatch",
            "SpaceCore",
        ),
        ("sns-extensions", "SwordAndSorcerySMAPI.Extensions", "SnS"),
        ("sns-armor", "SwordAndSorcerySMAPI.FarmerArmorBlocksDamagePatch", "SnS"),
        ("sns-bow", "SwordAndSorcerySMAPI.SlingshowBowAmmoDamagePatch", "SnS"),
        ("sns-bow-attach", "SwordAndSorcerySMAPI.SlingshowBowAmmoAttachPatch1", "SnS"),
        ("sns-rings", "SwordAndSorcerySMAPI.FarmerRingEffectsMultiplierPatch", "SnS"),
        (
            "sns-keychains",
            "SwordAndSorcerySMAPI.Framework.DualWieldingAndWeapons.KeychainsAndTrinkets",
            "SnS",
        ),
        ("sns-druidshield", "SwordAndSorcerySMAPI.ModCoT", "SnS"),
        ("sns-bardshield", "SwordAndSorcerySMAPI.ModUP", "SnS"),
        (
            "sns-sorcerershield",
            "SwordAndSorcerySMAPI.Framework.Shield.ThrownShield",
            "SnS",
        ),
        ("sns-registration", "SwordAndSorcerySMAPI.ModSnS", "SnS"),
        ("rsv-rings", "RidgesideVillage.Rings", "RSV"),
        ("cc-ringmanager", "CustomCompanions.Framework.Managers.RingManager", "CC"),
    ]
    assemblies = {
        "game": game_root / "Stardew Valley.dll",
        "SpaceCore": game_root / "Mods/SpaceCore/SpaceCore.dll",
        "SnS": game_root
        / "Mods/Sword & Sorcery/[SMAPI] Sword & Sorcery/SwordAndSorcerySMAPI.dll",
    }
    assemblies["RSV"] = (
        game_root / "Mods/Ridgeside Village/RidgesideVillage/RidgesideVillage.dll"
    )
    assemblies["CC"] = game_root / "Mods/CustomCompanions/CustomCompanions.dll"
    texts = {}
    for folder, typename, group in specifications:
        output = staging / "semantic" / folder
        path = output / (typename + ".decompiled.cs")
        if not path.is_file():
            subprocess.run(
                [
                    "dotnet",
                    str(tool),
                    "-t",
                    typename,
                    str(assemblies[group]),
                    "-o",
                    str(output),
                ],
                check=True,
                capture_output=True,
            )
        text = path.read_text("utf8")
        need(
            "class " + typename.rsplit(".", 1)[1] in text,
            "Invalid captured equipment type " + typename,
        )
        texts[typename] = text
        if typename == "StardewValley.Farmer":
            # Keep only the actual damage method used for Yoba/Phoenix/
            # Protection rather than an entire unrelated Farmer decompilation.
            match = re.search(
                r"^\tpublic void takeDamage\([^\n]+\).*?^\t\}", text, re.M | re.S
            )
            need(match is not None, "Farmer ring damage rule was not captured")
            path = staging / "semantic/game-farmer-ring-damage.cs"
            path.write_text(
                "// Exact method excerpt from StardewValley.Farmer\n" + match[0] + "\n",
                "utf8",
            )
        elif typename == "SpaceCore.VanillaAssetExpansion.VanillaAssetExpansion":
            match = re.search(
                r"^\tprivate static void GameLoop_UpdateTicking\([^\n]+\).*?^\t\}",
                text,
                re.M | re.S,
            )
            need(
                match is not None,
                "SpaceCore wearable application method was not captured",
            )
            path = staging / "semantic/spacecore-wearable-application.cs"
            path.write_text(
                "// Exact method excerpt from SpaceCore.VanillaAssetExpansion.VanillaAssetExpansion\n"
                + match[0]
                + "\n",
                "utf8",
            )
        elif typename in ("SwordAndSorcerySMAPI.ModCoT", "SwordAndSorcerySMAPI.ModUP"):
            method = (
                "GameLoop_UpdateTicking"
                if typename.endswith("ModCoT")
                else "GetSongLimit"
            )
            excerpt = exact_method_excerpt(text, method)
            path = staging / (
                "semantic/" + typename.rsplit(".", 1)[1] + "-" + method + ".cs"
            )
            path.write_text(
                "// Exact method excerpt from " + typename + "\n" + excerpt + "\n",
                "utf8",
            )
        elif typename == "SwordAndSorcerySMAPI.ModSnS":
            lines = [
                line
                for line in text.splitlines()
                if "SpaceCore.RegisterEquipmentSlot" in line
            ]
            need(
                len(lines) == 2
                and any("!(item is MeleeWeapon)" in line for line in lines),
                "Actual armor slot predicate changed",
            )
            path = staging / "semantic/sns-equipment-slots.cs"
            path.write_text(
                "// Exact equipment registration statements from SwordAndSorcerySMAPI.ModSnS.Entry\n"
                + "\n".join(lines)
                + "\n",
                "utf8",
            )
        elif typename == "StardewValley.Tools.MeleeWeapon":
            methods = [exact_method_excerpt(text, method) for method in MELEE_METHODS]
            path = staging / "semantic/game-weapon-data-projectile.cs"
            path.write_text(
                "// Exact method excerpts from StardewValley.Tools.MeleeWeapon\n"
                + "\n\n".join(methods)
                + "\n",
                "utf8",
            )
        sources.append((path, "combat.equipment." + group.lower() + ":" + typename))
    ring = texts["StardewValley.Objects.Ring"]
    need(
        "effects.MagneticRadius.Value += 64f" in ring
        and "effects.AttackMultiplier.Value += 0.1f" in ring,
        "Native ring stat evidence changed",
    )
    need(
        "who.health + 2" in ring
        and "who.Stamina + 4f" in ring
        and "Game1.random.NextBool(0.25)" in ring,
        "Native on-kill equipment evidence changed",
    )
    need(
        "25 + 5 * SkillExtensions.GetCustomSkillLevel"
        in texts["SwordAndSorcerySMAPI.SlingshowBowAmmoDamagePatch"],
        "Actual SnS bow damage rule changed",
    )
    native = {}

    def add(
        item,
        rule,
        text,
        stat=None,
        value=None,
        unit=None,
        condition="",
        group="game",
        typename="StardewValley.Objects.Ring",
        requires=(),
    ):
        effect = dict(
            id=item + ":" + rule,
            text=text,
            stat=stat,
            value=value,
            unit=unit,
            conditionText=condition,
            sourceRefs=["combat.equipment." + group + ":" + typename + "#" + rule],
            requires=list(requires),
        )
        native.setdefault(item, []).append(effect)
        return effect

    for key, values in {
        "518": [("MagneticRadius", 64, "pixel", "磁吸半径 +64 像素")],
        "519": [("MagneticRadius", 128, "pixel", "磁吸半径 +128 像素")],
        "527": [
            ("MagneticRadius", 128, "pixel", "磁吸半径 +128 像素"),
            ("AttackMultiplier", 0.1, "multiplier-addition", "伤害倍率加成 +10%"),
        ],
        "528": [],
        "529": [
            ("KnockbackMultiplier", 0.1, "multiplier-addition", "击退倍率加成 +10%")
        ],
        "530": [("Defense", 1, "defense", "防御 +1")],
        "531": [
            (
                "CriticalChanceMultiplier",
                0.1,
                "multiplier-addition",
                "暴击几率倍率加成 +10%，不是直接增加10个百分点",
            )
        ],
        "532": [
            (
                "CriticalPowerMultiplier",
                0.1,
                "multiplier-addition",
                "暴击威力倍率加成 +10%",
            )
        ],
        "533": [
            (
                "WeaponSpeedMultiplier",
                0.1,
                "multiplier-addition",
                "武器速度倍率加成 +10%",
            )
        ],
        "534": [("AttackMultiplier", 0.1, "multiplier-addition", "伤害倍率加成 +10%")],
        "810": [("Defense", 5, "defense", "防御 +5")],
        "859": [("LuckLevel", 1, "level", "幸运等级 +1")],
        "887": [("Immunity", 4, "immunity", "免疫 +4")],
        "888": [("MagneticRadius", 128, "pixel", "磁吸半径 +128 像素")],
    }.items():
        for stat, value, unit, text in values:
            add(
                "(O)" + key,
                "AddEquipmentEffects:" + stat,
                text,
                stat,
                value,
                unit,
                "佩戴时",
            )
    for key in ("516", "517", "527", "888"):
        add(
            "(O)" + key,
            "onEquip:light",
            "提供照明；光源大小按戒指和所在场景的实际照明规则处理。",
            condition="佩戴时",
        )
    add(
        "(O)520",
        "slime-immunity",
        "避免受到原生普通史莱姆和大史莱姆的接触伤害；其他攻击仍按实际伤害路径判断。",
    )
    add(
        "(O)521",
        "onMonsterSlay:warrior",
        "击杀怪物时按10%＋幸运等级÷100判定；成功获得攻击 +10，持续5秒。",
        "Attack",
        10,
        "attack-buff",
        "击杀并触发时",
    )
    add(
        "(O)522",
        "onMonsterSlay:health",
        "每次击杀恢复生命2点，不超过最大生命。",
        "health",
        2,
        "health",
        "击杀怪物时",
    )
    add(
        "(O)523",
        "onMonsterSlay:speed",
        "击杀怪物后移动速度 +2，持续3秒。",
        "Speed",
        2,
        "native-speed",
        "击杀怪物时",
    )
    add(
        "(O)524",
        "takeDamage:yoba",
        "受伤时有机会获得5秒祝福；概率按(0.9－当前生命÷100)÷(3－幸运等级整除10)计算，生命不超过15时另加0.2，已有该祝福时不再次触发。",
        condition="受伤并满足实际触发条件时",
        typename="StardewValley.Farmer",
    )
    add(
        "(O)525",
        "buff-duration",
        "被认定为负面且有计时时长的效果持续时间减半；全日效果不套用减半。",
        "debuffDurationMultiplier",
        0.5,
        "duration-multiplier",
        typename="StardewValley.Buff",
    )
    add(
        "(O)526",
        "extra-drop-roll",
        "怪物常规战利品额外判定一次，不保证每种掉落物都成双；独立脚本额外掉落仍按其规则。",
    )
    add(
        "(O)811",
        "onMonsterSlay:napalm",
        "击杀时在怪物处产生半径2的爆炸，不伤玩家；农场和史莱姆屋不破坏地形。",
        condition="击杀怪物时",
    )
    add(
        "(O)839",
        "takeDamage:thorns",
        "受到接触伤害时反伤攻击者；反伤量与实际伤害／防御及怪物受伤路径相关。",
        condition="受到符合条件的伤害时",
        typename="StardewValley.Farmer",
    )
    add(
        "(O)860",
        "onMonsterSlay:coffee",
        "击杀时先以25%判定咖啡；失败后再以10%判定三倍浓缩咖啡（最终7.5%），同次不是两项同时掉落。",
        condition="击杀怪物时",
    )
    add(
        "(O)861",
        "takeDamage:invincibility",
        "每份戒指效果计数使受伤后的无敌时间增加400毫秒，叠加在原生1200毫秒基础上。",
        "postHitInvincibility",
        400,
        "millisecond",
        typename="StardewValley.Farmer",
    )
    add(
        "(O)862",
        "onMonsterSlay:stamina",
        "每次击杀恢复能量4点，不超过最大能量。",
        "stamina",
        4,
        "energy",
        "击杀怪物时",
    )
    add(
        "(O)863",
        "takeDamage:revive",
        "每天限触发一次：生命耗尽时恢复至最大生命的50%再加戒指效果计数，取整且不超过最大生命。",
        condition="致命伤且当天尚未触发时",
        typename="StardewValley.Farmer",
    )
    add(
        "(O)880",
        "combined-ring",
        "保留实际组合的各枚戒指效果；实例组合内容不同，本图鉴不假定一组组合或提前展开全部两两组合。",
    )
    for key, multiplier in [("32", 1), ("33", 2), ("34", 4)]:
        add(
            "(W)" + key,
            "slingshot-damage",
            "原生弹弓伤害倍率 ×"
            + str(multiplier)
            + "；先取弹药伤害与其随机范围，再乘伤害倍率加成。",
            "ammoDamageMultiplier",
            multiplier,
            "multiplier",
            typename="StardewValley.Tools.Slingshot",
        )
    add(
        "(TR)FrogEgg",
        "frog",
        "召唤吞食怪物的青蛙；颜色有8种原生变体，重铸改变随机变体，吞食资格与间隔按伙伴规则。",
        typename="StardewValley.Objects.Trinkets.CompanionTrinketEffect",
    )
    add(
        "(TR)MagicQuiver",
        "random-stats",
        "自动发射魔法箭，索敌范围500像素。完美：30–35伤害／0.9秒；快速："
        "基础伤害8–12，上限另加5／0.60–0.70秒；重型：基础伤害23–38，"
        "上限另加5／1.5–2.0秒；普通：基础伤害13–28，"
        "上限另加5／1.1–2.1秒。生成按4%完美，其余再10%分到快速或重型各半，"
        "剩余普通；不将条件概率视为全体概率。",
        typename="StardewValley.Objects.Trinkets.MagicQuiverTrinketEffect",
    )
    add(
        "(TR)IceRod",
        "random-stats",
        "自动发射穿透冰球，索敌范围600像素；间隔3–5秒，冰冻2–4秒；另有5%完美品，固定间隔3秒和冰冻4秒。",
        typename="StardewValley.Objects.Trinkets.IceOrbTrinketEffect",
    )
    add(
        "(TR)FairyBox",
        "random-stats",
        "妖精等级1–5；治疗间隔为5－0.3×等级秒，治疗强度为0.7＋0.1×等级。依据上次治疗后的造成／承受伤害与最大生命计算治疗，并有±25%随机扰动；不是固定每秒回复。",
        typename="StardewValley.Objects.Trinkets.FairyBoxTrinketEffect",
    )
    add(
        "(TR)ParrotEgg",
        "random-stats",
        "鹦鹉等级1–4，生成上限由累计收入决定：min(4,1＋累计收入整除750000)。每级使金币连续判定概率为等级×10%，击杀后重复判定直到失败，可能多枚金币。",
        typename="StardewValley.Objects.Trinkets.TrinketEffect",
    )
    add(
        "(TR)IridiumSpur",
        "random-stats",
        "原生随机参数为5–10秒；暴击触发加速时使用该持续时长，不以某次实例随机值代表整个图鉴。",
        typename="StardewValley.Objects.Trinkets.TrinketEffect",
    )
    add(
        "(TR)BasiliskPaw",
        "debuff-immunity",
        "免疫原版按该饰品检查的负面效果；不表示任意Mod自定义伤害或特殊剧情状态都被阻止。",
        typename="StardewValley.Objects.Trinkets.Trinket",
    )
    add(
        "(TR)MagicHairDye",
        "hair-color",
        "佩戴时头发按五彩碎片颜色变化；没有附加攻击或防御数值。",
        typename="StardewValley.Objects.Trinkets.RainbowHairTrinketEffect",
    )
    modded = copy.deepcopy(native)

    def mod_add(
        item,
        rule,
        text,
        stat=None,
        value=None,
        unit=None,
        condition="",
        typename="SwordAndSorcerySMAPI.Extensions",
        pack="SNS",
        group="sns",
    ):
        effect = dict(
            id=item + ":" + rule,
            text=text,
            stat=stat,
            value=value,
            unit=unit,
            conditionText=condition,
            sourceRefs=["combat.equipment." + group + ":" + typename + "#" + rule],
            requires=[pack],
        )
        modded.setdefault(item, []).append(effect)
        return effect

    mod_add(
        "(W)DN.SnS_Bow",
        "bow-ammo",
        "需arrow_item箭矢。原生GetAmmoDamage被替换为25＋5×奇械师等级；最终发射还含弹弓随机浮动和适用的伤害加成，不把未提供等级默认为0。",
        typename="SwordAndSorcerySMAPI.SlingshowBowAmmoDamagePatch",
    )
    mod_add(
        "(W)DN.SnS_longlivetheking_gun",
        "gun-ammo",
        "需bullet_item子弹；基础弹药伤害为25＋5×奇械师等级，再乘2.5并取整；第二附件槽可装真实钥饰。后续发射随机与加成另外处理。",
        typename="SwordAndSorcerySMAPI.SlingshowBowAmmoDamagePatch",
    )
    mod_add(
        "(W)DN.SnS_ArtificerShield",
        "projectiles",
        "主手或副手持有奇械师盾时，弹弓／弓／枪GetAmmoDamage结果额外乘1.75并取整，不直接增加武器表的基础近战伤害。",
        "ammoDamageMultiplier",
        1.75,
        "multiplier",
        typename="SwordAndSorcerySMAPI.SlingshowBowAmmoDamagePatch",
    )
    mod_add(
        "(W)DN.SnS_DruidShield",
        "transformation-upkeep",
        "主手或副手持有时，跳过变形状态每3秒消耗1点以太的持续扣除；不代表所有施法或变形启动费用都免除。",
        typename="SwordAndSorcerySMAPI.ModCoT",
    )
    mod_add(
        "(W)DN.SnS_BardShield",
        "daily-song-limit",
        "主手或副手持有时，有限歌曲每日使用上限增加1次（基础1次变为2次）；两手同持不重复增加。",
        "songLimitAddition",
        1,
        "use-per-day",
        typename="SwordAndSorcerySMAPI.ModUP",
    )
    mod_add(
        "(W)DN.SnS_SorcererShield",
        "throw-shockwave",
        "投掷盾牌命中怪物时，有15%概率在碰撞中心生成震荡波，传入该投盾的实际Damage；不将投盾伤害当作常驻额外伤害。",
        "shockwaveChance",
        0.15,
        "probability",
        typename="SwordAndSorcerySMAPI.Framework.Shield.ThrownShield",
    )
    for key, definition in assets["Weapons"].items():
        custom = definition.get("CustomFields") or {}
        if "DN.SnS_Shield" in custom:
            mod_add(
                "(W)" + key,
                "shield-capacity",
                "盾牌主手和副手的护甲容量计入角色护甲：圣骑士对应职业可使盾牌容量合计乘2或4；角色职业、魔法护甲和护甲耗损另行应用，不改写表内基础容量。",
                typename="SwordAndSorcerySMAPI.Extensions",
            )
    for key, definition in assets["Objects"].items():
        custom = definition.get("CustomFields") or {}
        if "ArmorValue" in custom and "armor_item" in (
            definition.get("ContextTags") or []
        ):
            mod_add(
                "(O)" + key,
                "armor-capacity",
                "在独立护甲槽装备后提供表列基础容量；相应奇械师职业使本体容量乘1.5，魔法护甲另加50。剩余容量大于0时吸收本次完整命中，已用容量增加至上限；不把溢出部分再作为生命伤害。",
                typename="SwordAndSorcerySMAPI.Extensions",
            )
            mod_add(
                "(O)" + key,
                "armor-absorption",
                "护甲吸收遵循实际受伤分支并给予临时无敌；容量不是原版防御，也不是每次固定减伤值。",
                typename="SwordAndSorcerySMAPI.FarmerArmorBlocksDamagePatch",
            )
    mod_add(
        "(O)863",
        "sns-story-revive",
        "完成希露丝相应剧情后，凤凰戒指效果计数额外增加1；这是剧情赋予的角色规则，即使未实际佩戴该戒指也参与计数。",
        condition="观看SnS第三章希露丝9号剧情后",
        typename="SwordAndSorcerySMAPI.FarmerRingEffectsMultiplierPatch",
    )
    mod_add(
        "(O)Rafseazz.RSVCP_Glove_of_the_Assassin",
        "WithinPlayerThreshold_Prefix",
        "佩戴时，将怪物通过NPC.withinPlayerThreshold(int)判断的警戒阈值改为max(原阈值整除2,2)；不等于所有怪物视野一律减少50%。",
        condition="佩戴时",
        typename="RidgesideVillage.Rings",
        pack="RSV",
        group="rsv",
    )
    mod_add(
        "(O)Rafseazz.RSVCP_Glove_of_the_Assassin",
        "Ghost_Prefix",
        "幽灵行为和动画前缀另行处理：当幽灵在视口右边界或下边界之外时停止原行为并朝向玩家；此实际分支不检查左边界或上边界。",
        condition="佩戴且幽灵满足实际视口位置分支时",
        typename="RidgesideVillage.Rings",
        pack="RSV",
        group="rsv",
    )
    projections = {
        "(TR)MagicQuiver": "自动向附近怪物发射魔法箭；间隔和伤害由饰品品质及随机参数决定，全部范围见效果。",
        "(TR)IceRod": "自动发射冰球并冻结怪物；间隔3–5秒、冰冻2–4秒，完美品固定3秒／4秒。",
        "(TR)FairyBox": "召唤1–5级治疗妖精，治疗量与战斗伤害记录、最大生命及等级有关。",
        "(TR)ParrotEgg": "召唤1–4级鹦鹉，在击杀怪物时寻找金币；实际可生成等级上限受累计收入影响。",
        "(TR)IridiumSpur": "暴击时获得加速；随机持续时长5–10秒。",
    }
    for item, description in projections.items():
        native[item][0]["descriptionText"] = description
        modded[item][0]["descriptionText"] = description
    return native, modded, sources


def refresh_melee_mechanisms(staging, package):
    """Finish native baseline mechanisms from this batch's existing cache."""
    need(
        package.is_relative_to((WORK / ".build/source-capture").resolve()),
        "Equipment capture must remain in source-capture staging",
    )
    need(
        staging.is_relative_to((WORK / ".build/combat-module").resolve()),
        "Current combat staging required",
    )
    manifest_path = package / "equipment-manifest.json"
    manifest = read_source_json(manifest_path)
    indexed = {entry["id"]: entry for entry in manifest["entries"]}
    selections = {
        "combat.equipment.game:StardewValley.Tools.MeleeWeapon": (
            staging
            / "semantic/game-weapon/StardewValley.Tools.MeleeWeapon.decompiled.cs",
            MELEE_METHODS,
        ),
        "combat.equipment.game:StardewValley.Farmer": (
            staging / "semantic/game-farmer/StardewValley.Farmer.decompiled.cs",
            ("takeDamage",),
        ),
        "combat.equipment.spacecore:SpaceCore.VanillaAssetExpansion.VanillaAssetExpansion": (
            staging
            / "semantic/spacecore-expansion/SpaceCore.VanillaAssetExpansion.VanillaAssetExpansion.decompiled.cs",
            ("GameLoop_UpdateTicking",),
        ),
        "combat.equipment.sns:SwordAndSorcerySMAPI.ModCoT": (
            staging
            / "semantic/sns-druidshield/SwordAndSorcerySMAPI.ModCoT.decompiled.cs",
            ("GameLoop_UpdateTicking",),
        ),
        "combat.equipment.sns:SwordAndSorcerySMAPI.ModUP": (
            staging
            / "semantic/sns-bardshield/SwordAndSorcerySMAPI.ModUP.decompiled.cs",
            ("GetSongLimit",),
        ),
        "combat.equipment.acquisition:ItemRegistry": (
            staging / "semantic/game-registry/StardewValley.ItemRegistry.decompiled.cs",
            ("RegisterItemTypes", "GetTypeDefinitionFor"),
        ),
        "combat.equipment.acquisition:ItemContextTagManager": (
            staging
            / "semantic/game-tags/StardewValley.ItemContextTagManager.decompiled.cs",
            ("GetBaseContextTags", "SanitizeContextTag"),
        ),
        "combat.equipment.acquisition:TailoringMenu": (
            staging
            / "semantic/game-tailoring/StardewValley.Menus.TailoringMenu.decompiled.cs",
            (
                "GetRecipeForItems",
                "HasRequiredTags",
                "CraftItem",
                "SpendLeftItem",
                "SpendRightItem",
            ),
        ),
        "combat.equipment.acquisition:GameLocation.HiddenAcquisition": (
            None,
            ("getGalaxySword",),
        ),
        "combat.equipment.acquisition:FishingRod.TreasureAcquisition": (
            None,
            ("openTreasureMenuEndFunction",),
        ),
    }
    changed, definitions = [], 0
    for identity, (source, names) in selections.items():
        entry = indexed[identity]
        target = package / entry["path"]
        captured = target.read_text("utf8")
        missing = []
        for name in names:
            try:
                exact_method_excerpt(captured, name)
            except ValueError:
                missing.append(name)
        if missing:
            need(
                source is not None and source.is_file(),
                "Same-version cache required to repair actual member excerpt "
                + identity,
            )
            raw = source.read_text("utf8")
            replacement = (
                "// Exact declared native members from "
                + identity.split(":", 1)[1]
                + "\n"
                + "\n\n".join(exact_method_excerpt(raw, name) for name in names)
                + "\n"
            )
            for name in names:
                exact_method_excerpt(replacement, name)
            target.write_text(replacement, "utf8")
            changed.append(entry["path"])
            entry["capturedFrom"] = str(source)
            entry["sourceModifiedAt"] = datetime.fromtimestamp(
                source.stat().st_mtime, timezone.utc
            ).isoformat()
        entry["consumedMembers"] = list(names)
        definitions += len(names)
    payload_path = package / "equipment.json"
    payload = read_source_json(payload_path)
    before = copy.deepcopy(payload)
    payload["profiles"]["vanilla"] = fill_basic_melee_mechanisms(
        payload["profiles"]["vanilla"]
    )
    payload["profiles"]["modded"] = fill_basic_melee_mechanisms(
        payload["profiles"]["modded"], vanilla_data=payload["profiles"]["vanilla"]
    )

    def unchanged(value):
        if isinstance(value, dict):
            return {
                key: unchanged(child)
                for key, child in value.items()
                if key not in ("mechanismText", "sourceRefs")
            }
        if isinstance(value, list):
            return [unchanged(child) for child in value]
        return value

    need(
        unchanged(payload) == unchanged(before),
        "Only missing native mechanisms and their provenance may change",
    )
    for data in payload["profiles"].values():
        validate(data)
    payload_path.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n", "utf8"
    )
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", "utf8"
    )
    return dict(
        status="completed",
        checkedMemberDefinitions=definitions,
        repairedExcerptFiles=changed,
        filledMechanisms={
            profile: sum(
                not previous["mechanismText"] and bool(current["mechanismText"])
                for previous, current in zip(
                    before["profiles"][profile]["equipment"],
                    payload["profiles"][profile]["equipment"],
                )
            )
            for profile in ("vanilla", "modded")
        },
    )


def extend_acquisitions(game_root, staging, package, *, refresh=False):
    """Add new declared acquisition evidence to this authorized current batch."""
    need(
        package.is_relative_to((WORK / ".build/source-capture").resolve()),
        "Equipment capture must remain in source-capture staging",
    )
    need(
        staging.is_relative_to((WORK / ".build/combat-module").resolve()),
        "Current combat staging required",
    )
    base = read_source_json(package / "equipment.json")
    manifest = read_source_json(package / "equipment-manifest.json")
    existing_entries = {row["id"]: row for row in manifest["entries"]}
    need(
        refresh == ("combat.equipment.acquisition.catalogue" in existing_entries),
        "Explicit acquisition refresh mode must match the current batch state",
    )
    cache = staging / "acquisition-publication"
    cache.mkdir(parents=True, exist_ok=True)
    additions, files, entries = {}, [], []

    def keep_text(value, relative, identity, source, context):
        if (
            identity in existing_entries
            and identity != "combat.equipment.acquisition.catalogue"
        ):
            need(
                existing_entries[identity]["path"] == relative
                and (package / relative).is_file(),
                "Existing acquisition evidence path changed",
            )
            return
        target = cache / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(value, "utf8")
        if identity not in existing_entries:
            entries.append(
                dict(
                    id=identity,
                    path=relative,
                    consumer="stardew_guide.data.combat_equipment.build",
                    sourceVersion="1.6.15.24356"
                    if ":BF:" not in identity
                    else "MadDog.HashtagBearFam 1.1.1",
                    captureContext=context,
                    capturedFrom=str(source),
                )
            )
        files.append(relative)

    def retain(source, relative, identity, context):
        keep_text(source.read_text("utf-8-sig"), relative, identity, source, context)

    def method(text, name):
        match = re.search(
            r"^(?P<indent>[\t ]+)(?:public|private|internal|protected)[^\n]*\b"
            + re.escape(name)
            + r"\([^\n]*\).*?^(?P=indent)\}",
            text,
            re.M | re.S,
        )
        need(match is not None, "Missing exact acquisition method " + name)
        return match[0]

    def branch(text, name):
        match = re.search(
            r'^(?P<indent>[\t ]+)case "' + re.escape(name) + r'":', text, re.M
        )
        if match is None:
            # The compiler-generated C# may dispatch by string length/letter;
            # retain the containing actual case, never fabricate a case label.
            anchor = text.find('"' + name + '"')
            need(anchor >= 0, "Missing actual acquisition action " + name)
            matches = list(
                re.finditer(r"^(?P<indent>[\t ]+)case [^\n]+:", text[:anchor], re.M)
            )
            need(matches, "Missing containing native switch case " + name)
            match = matches[-1]
        following = text[match.end() :]
        end = re.search(
            r"^" + re.escape(match["indent"]) + r"(?:case [^\n]+:|default:)",
            following,
            re.M,
        )
        need(end is not None, "Unclosed acquisition case " + name)
        return match[0] + following[: end.start()]

    assets = staging / "acquisition-assets"
    required = tuple(
        asset
        for asset in ("Data/TailoringRecipes", "Data/Furniture")
        if not (assets / (asset.replace("/", "_") + ".json")).is_file()
    )
    if required:
        collect_assets(game_root, assets, required)
    tailoring = read_source_json(assets / "Data_TailoringRecipes.json")
    furniture = read_source_json(assets / "Data_Furniture.json")
    for asset in ("Data/TailoringRecipes", "Data/Furniture"):
        source = assets / (asset.replace("/", "_") + ".json")
        retain(
            source,
            "equipment/acquisition/raw/" + source.name,
            "combat.equipment.acquisition:" + asset,
            "Unmodified same-version native asset; Tailoring recipes and "
            "registry-priority furniture IDs.",
        )
    for label, folder, typename, names in (
        (
            "ItemRegistry",
            "game-registry",
            "StardewValley.ItemRegistry",
            ("RegisterItemTypes", "GetTypeDefinitionFor"),
        ),
        (
            "ItemContextTagManager",
            "game-tags",
            "StardewValley.ItemContextTagManager",
            ("GetBaseContextTags", "SanitizeContextTag"),
        ),
        (
            "TailoringMenu",
            "game-tailoring",
            "StardewValley.Menus.TailoringMenu",
            (
                "GetRecipeForItems",
                "HasRequiredTags",
                "CraftItem",
                "SpendLeftItem",
                "SpendRightItem",
            ),
        ),
    ):
        source = staging / "semantic" / folder / (typename + ".decompiled.cs")
        if not source.is_file():
            tool = (
                WORK
                / ".build/combat-module/tools/ilspycmd-8.2.0.7535/tools/net6.0/any/ilspycmd.dll"
            )
            subprocess.run(
                [
                    "dotnet",
                    str(tool),
                    "-t",
                    typename,
                    str(game_root / "Stardew Valley.dll"),
                    "-o",
                    str(source.parent),
                ],
                check=True,
                capture_output=True,
            )
        text = source.read_text("utf8")
        keep_text(
            "// Exact native methods from "
            + typename
            + "\n"
            + "\n\n".join(method(text, name) for name in names),
            "equipment/acquisition/semantic/" + label + ".cs",
            "combat.equipment.acquisition:" + label,
            source,
            "Finite actual methods consumed by current equipment acquisition adaptation.",
        )
    location_id = SEMANTIC_IDS["GameLocation"]
    source_root, definition = evidence_record(WORK, location_id)
    location_path = source_root / definition["path"]
    location_text = StringIO(read_evidence_text(WORK, location_id), newline=None).read()
    snippets = [
        branch(location_text, name)
        for name in (
            "SpecialWaterDroppable",
            "ForestPylon",
            "WizardHatch",
            "MagicWarp",
            "legendarySword",
            "GoldenScythe",
        )
    ]
    snippets.append(method(location_text, "getGalaxySword"))
    keep_text(
        "// Exact native acquisition cases and method from GameLocation\n"
        + "\n\n".join(snippets),
        "equipment/acquisition/semantic/GameLocation.HiddenAcquisition.cs",
        "combat.equipment.acquisition:GameLocation.HiddenAcquisition",
        location_path,
        "Actual hidden exchanges, current input costs and access "
        "alternatives; no current save is read.",
    )
    mine_id = SEMANTIC_IDS["MineShaft"]
    source_root, definition = evidence_record(WORK, mine_id)
    mine_path = source_root / definition["path"]
    mine_text = method(
        StringIO(read_evidence_text(WORK, mine_id), newline=None).read(), "loadLevel"
    )
    stop = mine_text.find("\n\t\t\tif (getMineArea(level) == 121)")
    need(stop > 0, "Missing actual native mine layout selection")
    keep_text(
        "// Exact opening and native layout-selection statements from MineShaft.loadLevel\n"
        + mine_text[:stop]
        + "\n",
        "equipment/acquisition/semantic/MineShaft.LayoutSelection.cs",
        "combat.equipment.acquisition:MineShaft.LayoutSelection",
        mine_path,
        "Actual level100 native layout20 selection; not a guessed Mines/100 file.",
    )
    event_source = (
        WORK
        / ".build/combat-module/acquisition-decompiled/StardewValley.Event.decompiled.cs"
    )
    event_text = event_source.read_text("utf8")
    keep_text(
        "// Exact case from Event.DefaultCommands.AwardFestivalPrize\n"
        + branch(event_text, "meowmere"),
        "equipment/acquisition/semantic/Event.MeowmereReward.cs",
        "combat.equipment.acquisition:Event.MeowmereReward",
        event_source,
        "Actual awardFestivalPrize meowmere command grants native weapon65.",
    )
    map_source = WORK / ".build/combat-module/acquisition-map-evidence.json"
    retain(
        map_source,
        "equipment/acquisition/raw/MapActions.json",
        "combat.equipment.acquisition:MapActions",
        "Native XNB map properties and Action/TouchAction tiles, read "
        "with the installed content runtime; no save data.",
    )
    bf_root = game_root / "Mods" / PACK_ROOTS["BF"]
    bf_locations = read_source_json(bf_root / "Data/LocationsData.json")
    selected = [
        change
        for change in bf_locations["Changes"]
        if change.get("FromFile") == "assets/Maps/Custom_BearFamGunShopPatch.tmx"
    ]
    keep_text(
        json.dumps(dict(Changes=selected), ensure_ascii=False, indent=2) + "\n",
        "equipment/acquisition/raw/BF.GunShopLocation.json",
        "combat.equipment.acquisition:BF:GunShopLocation",
        bf_root / "Data/LocationsData.json",
        "Exact authored map-change objects governing the Gunnar shop "
        "location and content condition.",
    )
    retain(
        bf_root / "assets/Maps/Custom_BearFamGunShopPatch.tmx",
        "equipment/acquisition/raw/BF.GunShopPatch.tmx",
        "combat.equipment.acquisition:BF:GunShopPatch",
        "Actual shop action and opening hours, not inferred from display names.",
    )
    fishing_id = SEMANTIC_IDS["FishingRod"]
    source_root, definition = evidence_record(WORK, fishing_id)
    fishing_path = source_root / definition["path"]
    keep_text(
        "// Exact complete native method from FishingRod\n"
        + method(
            StringIO(read_evidence_text(WORK, fishing_id), newline=None).read(),
            "openTreasureMenuEndFunction",
        ),
        "equipment/acquisition/semantic/FishingRod.TreasureAcquisition.cs",
        "combat.equipment.acquisition:FishingRod.TreasureAcquisition",
        fishing_path,
        "Native fishing treasure weapon conditions, independent "
        "conditional rolls, and instance innate enchantment calls.",
    )
    # The only active supported author Tailoring declaration is an East Scarp
    # optional-NPC recipe whose output is absent from this supported catalogue.
    # Keep the base recipe facts distinct rather than inventing its hat record.
    for profile, facts in base["profiles"].items():
        capture_profile = "vanilla" if profile == "vanilla" else "runtime"
        shops = read_source_json(
            package / ("equipment/raw/" + capture_profile + "/Data_Shops.json")
        )
        objects = read_source_json(
            package / ("equipment/raw/" + capture_profile + "/Data_Objects.json")
        )
        categories = {"(O)" + key: value["Category"] for key, value in objects.items()}
        generated = acquisition_facts(
            profile=profile,
            items=facts["items"],
            shops=shops,
            tailoring=tailoring,
            furniture_ids=list(furniture),
            categories=categories,
        )
        for records in generated.values():
            for record in records:
                if record.get("shopId") == "MadDog.HashtagBearFam_GunShop":
                    record["text"] = record["text"].replace(
                        "商店 MadDog.HashtagBearFam_GunShop",
                        "冈纳的山地商店（矿井入口附近）",
                    )
                    condition_parts = (
                        record.get("conditionText") or "",
                        "地图补丁要求BearFamExtraMembers标记；开放6:00–24:00。未启用SVE时摊位在山地(54,7)，启用SVE时在(80,10)。",
                    )
                    record["conditionText"] = "；".join(
                        part.strip("； \t\r\n")
                        for part in condition_parts
                        if part.strip("； \t\r\n")
                    )
                    record["sourceRefs"].extend(
                        [
                            "combat.equipment.author:BF:Data/Shops.json#MadDog.HashtagBearFam_GunShop",
                            "combat.equipment.acquisition:BF:GunShopLocation",
                            "combat.equipment.acquisition:BF:GunShopPatch",
                        ]
                    )

        def hidden(item_id, rule_id, text, materials=(), condition="", item_ids=()):
            generated.setdefault(item_id, []).append(
                dict(
                    id="hidden:" + rule_id,
                    kind="hidden-interaction",
                    pack="V",
                    requires=[],
                    text=text,
                    itemIds=list(item_ids),
                    materials=list(materials),
                    outputCount=1,
                    conditionText=condition,
                    sourceRefs=[
                        "combat.equipment.acquisition:GameLocation.HiddenAcquisition#"
                        + rule_id,
                        "combat.equipment.acquisition:MapActions",
                    ],
                )
            )

        hidden(
            "(O)FarAwayStone",
            "SpecialWaterDroppable",
            "把古代玩偶投入原版矿井100层湖边或火山顶层Caldera的特殊水面互动格，消耗1个古代玩偶并获得1块遥远之石。",
            [dict(itemId="(O)103", count=1, text="古代玩偶", consumed=True)],
            item_ids=["(O)103"],
            condition="在SpecialWaterDroppable互动格手持古代玩偶；MineShaft额外要求内部层数100，Caldera不属于MineShaft。",
        )
        generated["(O)FarAwayStone"][-1]["sourceRefs"].append(
            "combat.equipment.acquisition:MineShaft.LayoutSelection"
        )
        hidden(
            "(W)65",
            "ForestPylon",
            "在法师塔地下室把1块遥远之石交给森林晶塔，触发猫咪事件获得喵刀。遥远之石可由古代玩偶在矿井100层或火山顶层Caldera换取。",
            [dict(itemId="(O)FarAwayStone", count=1, text="遥远之石", consumed=True)],
            item_ids=["(O)FarAwayStone", "(O)103"],
            condition="进入地下室可走法师1000友情点（4心）的WizardHatch，或已能到达女巫屋者使用其MagicWarp传送。4心并非所有通路的全局必要条件；代码不以已激活标记禁止再次交石。",
        )
        generated["(W)65"][-1]["sourceRefs"].extend(
            [
                "combat.equipment.vanilla:Strings/1_6_Strings.zh-CN#ForestPylonEvent",
                "combat.equipment.acquisition:Event.MeowmereReward",
            ]
        )
        hidden(
            "(W)4",
            "legendarySword",
            "在沙漠三根柱子中央的原生legendarySword互动格手持1块五彩碎片，事件完成后得到银河剑并消耗碎片。",
            [dict(itemId="(O)74", count=1, text="五彩碎片", consumed=True)],
            item_ids=["(O)74"],
            condition="当前没有galaxySword领取标记；原版Desert触发格(37,11)，事件延时完成后给物品。",
        )
        hidden(
            "(W)53",
            "GoldenScythe",
            "在采石场矿井尽头的金色镰刀雕像互动，获得金镰刀。",
            condition="没有gotGoldenScythe领取标记且背包有空位；已经领取后的同一互动只执行传回矿井，不重复授予镰刀。",
        )
        for weapon in ("14", "51"):
            generated.setdefault("(W)" + weapon, []).append(
                dict(
                    id="fishing-treasure:(W)" + weapon,
                    kind="fishing-treasure",
                    pack="V",
                    requires=[],
                    itemIds=[],
                    materials=[],
                    outputCount=1,
                    text="钓鱼宝箱的武器奖励路径；此渠道产生的实例会调用原生随机先天附魔，并标为specialItem，不能据此假定所有同ID武器自带固定附魔。",
                    conditionText="钓鱼等级至少2，farmer.specialItems不含原生ID "
                    + weapon
                    + "；进入普通奖品Next(4)的case3、再Next(3)的case2后，"
                    "独立按0.05×(1+日幸运)×(clearWaterDistance/5)判定。宝箱本身、抽取轮数、金箱专用池及分支都有额外前提，不能把5%作为每个宝箱总概率。",
                    sourceRefs=[
                        "combat.equipment.acquisition:FishingRod.TreasureAcquisition#openTreasureMenuEndFunction"
                    ],
                )
            )
        additions[profile] = generated
        validate(apply_acquisition_facts(facts, generated))
    result = dict(schemaVersion=1, packageId="public-data", profiles=additions)
    catalogue_path = "equipment-acquisitions.json"
    keep_text(
        json.dumps(result, ensure_ascii=False, indent=2) + "\n",
        catalogue_path,
        "combat.equipment.acquisition.catalogue",
        "Declared raw assets and finite semantic methods above",
        "Current supplementary native acquisition facts; ordinary builds "
        "only read these explicit facts.",
    )
    need(
        all(
            not (package / relative).exists()
            or (refresh and relative == catalogue_path)
            for relative in files
        ),
        "Acquisition evidence destination already exists",
    )
    source_ids = {entry["id"] for entry in manifest["entries"] + entries}

    def closed(value):
        if isinstance(value, list):
            for child in value:
                closed(child)
        elif isinstance(value, dict):
            for key, child in value.items():
                if key == "sourceRefs":
                    need(
                        all(ref.split("#", 1)[0] in source_ids for ref in child),
                        "Unclosed acquisition source reference " + repr(child),
                    )
                else:
                    closed(child)

    closed(result)
    for relative in files:
        target = package / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(cache / relative, target)
    manifest["entries"].extend(entries)
    (package / "equipment-manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", "utf8"
    )
    return dict(
        status="captured",
        newEvidenceFiles=len(entries),
        acquisitions={
            profile: sum(len(rows) for rows in values.values())
            for profile, values in additions.items()
        },
    )


def capture_trinket_appearance(game_root, staging, package, tool):
    """Collect only native static frog rows and their actual prismatic rule.

    One independent same-version evidence package; earlier source snapshots and
    game installation are never overwritten. ILSpy is a maintenance input only.
    """
    game_root, staging, package, tool = (
        Path(path).resolve() for path in (game_root, staging, package, tool)
    )
    need(
        staging.is_relative_to((WORK / ".build").resolve()),
        "Appearance staging must stay under .build",
    )
    need(
        package.parent == (WORK / ".build/source-capture").resolve()
        and package.name == "trinket-appearance",
        "Appearance evidence requires .build/source-capture/trinket-appearance staging",
    )
    need(not package.exists(), "Appearance evidence destination already exists")
    need(tool.is_file(), "Explicit official ILSpyCmd tool required")
    assembly = game_root / "Stardew Valley.dll"
    need(assembly.is_file(), "Current native game assembly required")
    from collect_cooking_icons import XnbTextures

    texts = {}
    for typename, directory in (
        ("StardewValley.Companions.HungryFrogCompanion", "semantic"),
        ("StardewValley.Utility", "utility"),
    ):
        output = staging / directory
        path = output / (typename + ".decompiled.cs")
        if not path.exists():
            subprocess.run(
                ["dotnet", str(tool), "-t", typename, str(assembly), "-o", str(output)],
                check=True,
                capture_output=True,
            )
        texts[typename] = path.read_text("utf8")
    companion = exact_method_excerpt(
        texts["StardewValley.Companions.HungryFrogCompanion"], "Draw"
    )
    for fragment in (
        '"TileSheets\\\\companions"',
        "16 + whichVariant.Value * 16, 16, 16",
        "whichVariant.Value == 7",
        "Utility.GetPrismaticColor()",
        "Color.White",
    ):
        need(fragment in companion, "Native frog appearance rule changed: " + fragment)
    utility = texts["StardewValley.Utility"]
    palette_match = re.search(
        r"\tpublic static Color\[\] PRISMATIC_COLORS = new Color\[6\]\s*\{.*?\n\t\};",
        utility,
        re.S,
    )
    need(palette_match is not None, "Native prismatic palette declaration required")
    palette_source = palette_match[0]
    for fragment in (
        "Color.Red",
        "new Color(255, 120, 0)",
        "new Color(255, 217, 0)",
        "Color.Lime",
        "Color.Cyan",
        "Color.Violet",
    ):
        need(
            fragment in palette_source, "Native prismatic palette changed: " + fragment
        )
    prismatic = exact_method_excerpt(utility, "GetPrismaticColor")
    need(
        "float num = 1500f;" in prismatic and "% PRISMATIC_COLORS.Length" in prismatic,
        "Native prismatic period rule changed",
    )
    lerp = exact_method_excerpt(utility, "Lerp")
    need("return a + t * (b - a);" in lerp, "Native prismatic interpolation changed")
    image, xnb = XnbTextures(game_root).read("TileSheets/companions")
    import clr  # noqa: F401 - register the CLR namespace importer before System imports.
    from Microsoft.Xna.Framework import Color
    from System.Diagnostics import FileVersionInfo

    version = str(FileVersionInfo.GetVersionInfo(str(assembly)).FileVersion)
    need(version == "1.6.15.24356", "Explicit same-version appearance capture required")
    colors = [
        [int(getattr(color, channel)) for channel in ("R", "G", "B", "A")]
        for color in (
            Color.Red,
            Color(255, 120, 0),
            Color(255, 217, 0),
            Color.Lime,
            Color.Cyan,
            Color.Violet,
        )
    ]
    need(image.width >= 256 and image.height >= 144, "Native frog texture rows missing")
    package.mkdir(parents=True)
    (package / "HungryFrogCompanion.Draw.cs").write_text(
        "// Exact native Draw method; no current save is read.\n" + companion + "\n",
        "utf8",
    )
    (package / "Utility.Prismatic.cs").write_text(
        "// Exact native palette and methods.\n"
        + palette_source
        + "\n\n"
        + prismatic
        + "\n\n"
        + lerp
        + "\n",
        "utf8",
    )
    image.save(package / "TileSheets_companions.png", format="PNG")
    data_consumer = "stardew_guide.data.combat_rules.trinket_reforge_appearance"
    manifest = dict(
        schemaVersion=1,
        packageId=package.name,
        capturedAt=datetime.now(timezone.utc).isoformat(),
        gameVersion=version,
        scope="Native resting, unfed frog companion appearance; all eight "
        "variant rows, with actual prismatic tint cycle. No save or "
        "prior snapshot upgrade.",
        decompiler="official ILSpyCmd 8.2.0.7535 / net6.0",
        texture=dict(
            asset="TileSheets/companions", width=image.width, height=image.height
        ),
        prismatic=dict(colors=colors, stepMilliseconds=1500),
        entries=[
            dict(
                id="combat.trinket-appearance.frog-draw",
                path="HungryFrogCompanion.Draw.cs",
                consumer=data_consumer,
                capturedFrom=str(assembly),
                members=["StardewValley.Companions.HungryFrogCompanion.Draw"],
            ),
            dict(
                id="combat.trinket-appearance.prismatic",
                path="Utility.Prismatic.cs",
                consumer=data_consumer,
                capturedFrom=str(assembly),
                members=[
                    "StardewValley.Utility.PRISMATIC_COLORS",
                    "StardewValley.Utility.GetPrismaticColor",
                    "StardewValley.Utility.Lerp",
                ],
            ),
            dict(
                id="combat.trinket-appearance.texture",
                path="TileSheets_companions.png",
                consumer=data_consumer,
                capturedFrom=str(xnb),
                asset="TileSheets/companions",
            ),
        ],
    )
    write_new(package / "manifest.json", manifest)
    return dict(
        status="captured",
        packageId=package.name,
        sourceFiles=4,
        gameVersion=version,
        textureSize=list(image.size),
        prismaticColors=colors,
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game-root", type=Path, required=True)
    parser.add_argument("--export-root", type=Path)
    parser.add_argument("--staging", type=Path, required=True)
    parser.add_argument("--package", type=Path, required=True)
    parser.add_argument("--reuse-same-batch-staging", action="store_true")
    parser.add_argument(
        "--staging-only",
        action="store_true",
        help="Validate this same-batch capture in build cache before immutable publication.",
    )
    parser.add_argument(
        "--extend-acquisitions",
        action="store_true",
        help="Capture the authorized current acquisition channels without replacing existing evidence.",
    )
    parser.add_argument(
        "--refresh-acquisitions",
        action="store_true",
        help="Finish this authorized acquisition batch while preserving existing raw evidence.",
    )
    parser.add_argument(
        "--refresh-melee-mechanisms",
        action="store_true",
        help="Complete approved native baseline mechanisms from same-batch semantic cache only.",
    )
    parser.add_argument(
        "--trinket-appearance",
        action="store_true",
        help="Capture the current native frog rendering evidence into "
        ".build/source-capture/trinket-appearance.",
    )
    parser.add_argument(
        "--ilspy-tool",
        type=Path,
        help="Explicit official ILSpyCmd DLL for the finite appearance capture.",
    )
    args = parser.parse_args()
    if not args.package.resolve().is_relative_to(
        (WORK / ".build/source-capture").resolve()
    ):
        parser.error(
            "--package must stay in .build/source-capture; import verified facts explicitly"
        )
    if args.trinket_appearance:
        if args.ilspy_tool is None:
            parser.error("--trinket-appearance requires --ilspy-tool")
        print(
            json.dumps(
                capture_trinket_appearance(
                    args.game_root.resolve(),
                    args.staging.resolve(),
                    args.package.resolve(),
                    args.ilspy_tool.resolve(),
                ),
                ensure_ascii=False,
            )
        )
        return
    if args.refresh_melee_mechanisms:
        print(
            json.dumps(
                refresh_melee_mechanisms(
                    args.staging.resolve(), args.package.resolve()
                ),
                ensure_ascii=False,
            )
        )
        return
    if args.extend_acquisitions or args.refresh_acquisitions:
        print(
            json.dumps(
                extend_acquisitions(
                    args.game_root.resolve(),
                    args.staging.resolve(),
                    args.package.resolve(),
                    refresh=args.refresh_acquisitions,
                ),
                ensure_ascii=False,
            )
        )
        return
    if args.export_root is None:
        parser.error("Equipment capture requires --export-root")
    result = capture(
        args.game_root.resolve(),
        args.export_root.resolve(),
        args.staging.resolve(),
        args.package.resolve(),
        reuse_staging=args.reuse_same_batch_staging,
        publish=not args.staging_only,
    )
    print(
        json.dumps(
            {profile: data["coverage"] for profile, data in result["profiles"].items()},
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    main()
