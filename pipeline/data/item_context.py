"""读取原生任务及物品获取相关的已声明场景证据。"""

from .public_evidence import collection, evidence_ref, read_evidence_json


def read_detail_assets(source_root, game_version, identities, *, consumer):
    """读取当前明确声明的原始场景条目。"""
    package, manifest = collection(source_root, "entity-context")
    if (
        manifest.get("schemaVersion") != 1
        or manifest.get("packageId") != "entity-context"
        or game_version.replace(" build ", ".") != manifest.get("gameVersion")
    ):
        raise ValueError("Current explicit quest evidence package required")
    values, refs = {}, {}
    for identity in identities:
        entries = [entry for entry in manifest["entries"] if entry["id"] == identity]
        if len(entries) != 1 or consumer not in entries[0].get("consumers", []):
            raise ValueError(
                "Current explicit native quest evidence required: " + identity
            )
        path = (package / entries[0]["path"]).resolve()
        if not path.is_relative_to(package) or not path.is_file():
            raise ValueError("Missing/outside native quest evidence: " + identity)
        values[identity] = read_evidence_json(source_root, identity)
        refs[identity] = evidence_ref(source_root, identity)
    return values, refs


def read_quest_contexts(source_root, game_version):
    """读取明确的原版任务场景，无需模拟 Mod 或存档。"""
    values, refs = read_detail_assets(
        source_root,
        game_version,
        ("asset.game:Data/Quests", "asset.game:Data/Quests.zh-CN"),
        consumer="pipeline/data/item_context.py",
    )
    original = values["asset.game:Data/Quests"]
    localized = values["asset.game:Data/Quests.zh-CN"]
    if set(original) != set(localized):
        raise ValueError("Native quest/localization identities differ")
    return [
        (
            identity,
            value.split("/"),
            localized[identity].split("/"),
            [ref + "#" + identity for ref in refs.values()],
        )
        for identity, value in original.items()
    ]


def quest_context_cases(sources, source_root):
    """采集到的原生任务及明确支持的 SVE 斧头覆盖。"""
    base = read_quest_contexts(source_root, sources["source"]["gameVersion"])
    override = []
    if sources["profile"] == "modded":
        for source in sources["mods"]:
            if source["modId"] != "FlashShifter.StardewValleyExpandedCP":
                continue
            for index, change in enumerate(
                source["data"].get("Changes", [])
                if isinstance(source["data"], dict)
                else []
            ):
                if (
                    change.get("Action") != "EditData"
                    or change.get("Target") != "Data/Quests"
                    or "100" not in (change.get("Entries") or {})
                ):
                    continue
                value = change["Entries"]["100"]
                if (
                    change.get("When")
                    or not isinstance(value, str)
                    or value.split("/")[4] != "Robin (O)788 Forest 109 83"
                ):
                    raise ValueError(
                        "Current explicit SVE Robin quest context required"
                    )
                translated = sources["localizer"].resolve(value, mod_id=source["modId"])
                override.append(
                    (
                        "100:SVE",
                        value.split("/"),
                        translated.split("/"),
                        [
                            "public-data:modded:mod:"
                            + source["path"][5:]
                            + "#Changes/"
                            + str(index)
                            + "/Entries/100"
                        ],
                        dict(requires=["V", "SVE"], excludes=[]),
                    )
                )
        if len(override) != 1:
            raise ValueError("One current SVE Robin quest override required")
    return [
        (
            identity,
            original,
            localized,
            refs,
            dict(
                requires=["V"],
                excludes=["SVE"] if override and identity == "100" else [],
            ),
        )
        for identity, original, localized, refs in base
    ] + override
