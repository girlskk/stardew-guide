"""从公共来源登记读取共用原生对象、语言资源和作者内容。"""

from __future__ import annotations

from copy import deepcopy
from pathlib import Path

from .native_localization import Localizer
from .price_events import from_sources as price_event_rules
from .public_assets import source_path
from .public_evidence import read_evidence_json
from .source_json import read_source_json

PACKAGE = "public-data"


def load_native_content(source_root, profile):
    """读取种植、鱼类和加工查询所用的物品、信件与语言资源。"""
    return read_content(
        source_root, profile, asset_ids={"Data/Objects", "Data/mail", "Data/mail.zh-CN"}
    )


def read_content(source_root, profile, *, asset_ids=None):
    """从唯一来源登记读取声明的内容。料理装配需要完整的登记范围。"""
    if profile not in {"vanilla", "modded"}:
        raise ValueError("Unknown native content profile: " + str(profile))
    root = Path(source_root).resolve() / "data_sources"
    manifest = read_source_json(root / "catalogues/cooking.json")
    if manifest.get("schemaVersion") != 2 or manifest.get("packageId") != PACKAGE:
        raise ValueError("Unsupported cooking evidence manifest")
    ownership = manifest.get("contentOwnershipSource")
    if ownership != dict(
        packageId="assets",
        path="manifest.json",
        selector="itemPacks",
        consumer="cooking_sources.load: explicit native item ownership shared with guide_context",
    ):
        raise ValueError("Current declared native item ownership source required")
    exclusions = {row["id"]: row for row in manifest.get("excludedEntries", [])}
    entries, assets, strings, mods, parsed, unused, asset_refs = (
        {},
        {},
        {},
        [],
        {},
        [],
        {},
    )
    parsed_files = {}
    semantic_ids = {
        root / row["path"]: row["id"]
        for row in manifest["entries"]
        if row["id"].startswith("rules/")
    }

    def read(path):
        path = Path(path)
        if path not in parsed_files:
            parsed_files[path] = (
                read_evidence_json(source_root, semantic_ids[path])
                if path in semantic_ids
                else read_source_json(path)
            )
        return deepcopy(parsed_files[path])

    for entry in manifest["entries"]:
        identity = entry["id"]
        if (
            asset_ids is not None
            and not entry.get("path", "").startswith("assets/mods/")
            and not identity.startswith("Strings/")
            and identity not in asset_ids
        ):
            continue
        path = source_path(root, entry)
        relative = path.relative_to(root).as_posix()
        if not path.is_relative_to(root) or not path.is_file():
            raise ValueError("Missing/outside declared cooking evidence: " + relative)
        scope = "vanilla" if entry["origin"] == "game" else "modded"
        entries[(scope, entry["id"])] = entry
        if entry.get("format", "json") != "json":
            continue
        if relative.startswith("assets/mods/"):
            if (
                profile != "vanilla"
                or "/i18n/" in relative.casefold()
                or relative.endswith("/manifest.json")
            ):
                if entry["id"] in exclusions:
                    unused.append(exclusions[entry["id"]])
                else:
                    parsed[relative.removeprefix("assets/")] = read(path)
            continue
        if scope != "vanilla" and profile == "vanilla":
            continue
        value = read(path)
        if entry["id"].startswith("Strings/") and (
            scope == "vanilla" or profile != "vanilla"
        ):
            canonical = entry["id"].removesuffix(".zh-CN")
            strings[canonical] = value
            asset_refs[canonical] = PACKAGE + ":" + entry["origin"] + ":" + entry["id"]
        if scope == "vanilla":
            assets[entry["id"]] = value
    if profile != "vanilla":
        for (scope, asset), entry in entries.items():
            if (
                scope == "modded"
                and not entry.get("path", "").startswith("assets/mods/")
                and entry.get("format", "json") == "json"
                and asset not in {"cooking/icons", "cooking/native-flavor-icons"}
            ):
                assets[asset] = read(source_path(root, entry))
    manifests = {}
    for relative, raw in parsed.items():
        if (
            relative.endswith("/manifest.json")
            and isinstance(raw, dict)
            and raw.get("UniqueID")
        ):
            manifests[relative.rsplit("/", 1)[0]] = raw
    translations, translation_refs = {}, {}
    for folder, definition in manifests.items():
        mod_id = definition["UniqueID"]
        translations[mod_id] = {}
        files = [
            (path, raw)
            for path, raw in parsed.items()
            if path.startswith(folder + "/i18n/") and isinstance(raw, dict)
        ]
        for language in ("default", "zh", "zh-CN"):
            for path, raw in sorted(files):
                tail = path[len(folder + "/i18n/") :]
                if (
                    tail.casefold() == language.casefold() + ".json"
                    or tail.casefold().startswith(language.casefold() + "/")
                ):
                    translations[mod_id].update(raw)
                    for key in raw:
                        translation_refs[(mod_id, key)] = (
                            PACKAGE + ":modded:mod:" + path[5:] + "#" + key
                        )
    for relative, raw in parsed.items():
        if "/i18n/" in relative or relative.endswith(
            ("/manifest.json", "/config.json")
        ):
            continue
        owners = [
            (folder, definition)
            for folder, definition in manifests.items()
            if relative.startswith(folder + "/")
        ]
        if not owners:
            continue
        folder, owner = max(owners, key=lambda row: len(row[0]))
        mods.append(
            dict(
                path=relative,
                data=raw,
                modId=owner["UniqueID"],
                config=parsed.get(folder + "/config.json", {}),
                manifest=owner,
            )
        )
    vanilla_objects = read(source_path(root, entries[("vanilla", "Data/Objects")]))
    events = price_event_rules(
        profile=profile,
        objects=assets["Data/Objects"],
        vanilla_objects=vanilla_objects,
        patches=[
            (PACKAGE + ":modded:mod:" + source["path"][5:], source["data"])
            for source in mods
        ],
        vanilla_source_ref=PACKAGE + ":vanilla:Data/Objects",
    )
    # 证据可能是在事件之后采集的。以基础图鉴为准，
    # 明确的事件规则由对应领域计算。
    for rule in events.values():
        for native, prices in rule["prices"].items():
            assets["Data/Objects"][native] = dict(
                assets["Data/Objects"][native], Price=prices["base"]
            )
        for entry in rule["consumption"]:
            native = entry["itemId"][3:]
            assets["Data/Objects"][native] = dict(
                assets["Data/Objects"][native], Edibility=entry["baseEdibility"]
            )
    localizer = Localizer(strings, translations, asset_refs, translation_refs)
    # 这些缺失的原生 Strings 键由明确限定范围的 Mod 补丁提供。
    # 已有本地化键保留原版身份，解析后的运行时物品文本已包含生效的翻译改动。
    for source in mods:
        for change in (
            source["data"].get("Changes", [])
            if isinstance(source["data"], dict)
            else []
        ):
            target = str(change.get("Target", "")).replace("\\", "/")
            if target in strings and change.get("Action") == "EditData":
                for key, value in (change.get("Entries") or {}).items():
                    if key not in strings[target] and isinstance(value, str):
                        strings[target][key] = localizer.resolve(
                            value, mod_id=source["modId"]
                        )
                        refs = localizer.references(value, mod_id=source["modId"])
                        if refs:
                            localizer.asset_refs[(target, key)] = tuple(refs)
    return dict(
        profile=profile,
        assets=assets,
        vanilla={
            key: read(source_path(root, entry))
            for (scope, key), entry in entries.items()
            if scope == "vanilla"
            and not key.startswith("mod:")
            and entry.get("format", "json") == "json"
        },
        itemEventRules=events,
        localizer=localizer,
        mods=mods,
        translations=translations,
        entries=entries,
        sourceRoot=root,
        excludedSources=unused,
        source=dict(
            id=PACKAGE,
            gameVersion=manifest["gameVersion"],
            capturedAt=manifest["capturedAt"],
            language=manifest["language"],
            modVersions=[]
            if profile == "vanilla"
            else [
                dict(id=value["UniqueID"], version=value.get("Version"))
                for _, value in sorted(manifests.items())
            ],
            limitations=manifest["limitations"],
        ),
    )


def source_ref(sources, asset, key="", *, profile=None):
    scope = profile or ("vanilla" if sources["profile"] == "vanilla" else "modded")
    if (scope, asset) not in sources["entries"]:
        scope = "vanilla"
    entry = sources["entries"][(scope, asset)]
    return (
        PACKAGE
        + ":"
        + entry["origin"]
        + ":"
        + entry["id"]
        + ("#" + str(key) if key else "")
    )
