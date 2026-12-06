"""校验各来源适配器共用的明确原生 ID 归属声明。

该层仅作纯数据适配。内容归属直接取自声明，缺失 ID 由调用方处理。
"""

CONTENT_PACKS = frozenset(
    {"V", "MC", "MF", "AM", "CR", "SVE", "RSV", "ES", "SNS", "BF"}
)

# 精确的作者 UniqueID 来自现役采集清单，物品 ID 文本不提供归属依据。
CREATOR_PACKS = {
    "cornucopia.cookingrecipes": "CR",
    "cornucopia.morecrops": "MC",
    "cornucopia.moreflowers": "MF",
    "cornucopia.artisanmachines": "AM",
    "flashshifter.stardewvalleyexpandedcp": "SVE",
    "rafseazz.rsvcp": "RSV",
    "lemurkat.eastscarp": "ES",
    "lemurkat.eastscarpnpcs": "ES",
    "dn.sns": "SNS",
    "maddog.hashtagbearfam": "BF",
}


def object_owners(
    objects, vanilla_objects, declarations, definitions, internal_items=()
):
    """根据明确的创建补丁和作者证据解析原始 O 类 ID。

    定义由创建者的 UniqueID 与原生 Entries 组成，由来源适配器从顶层 Data/Objects
    补丁中选出。对已有物品字段的补丁不能声明物品归其创建。共享或回退定义依据
    明确的采集声明解析，无法解决的冲突直接报错。
    """
    import re

    claims = {}
    for creator, entries in definitions:
        pack = CREATOR_PACKS.get(creator.casefold())
        if pack is None:
            continue
        for raw, definition in entries.items():
            native = re.sub(r"\{\{modid\}\}", lambda _: creator, raw, flags=re.I)
            if (
                native in objects
                and native not in vanilla_objects
                and isinstance(definition, dict)
                and isinstance(definition.get("Name"), str)
                and "Type" in definition
            ):
                claims.setdefault(native, set()).add(pack)
    owners = {}
    for native in objects:
        if native in vanilla_objects:
            owners[native] = "V"
        elif native in declarations:
            owners[native] = declarations[native]
        elif len(claims.get(native, ())) == 1:
            owners[native] = next(iter(claims[native]))
        elif len(claims.get(native, ())) > 1:
            raise ValueError("Unresolved native object creator claims: " + native)
        else:
            owners[native] = "OTHER"
    for record in internal_items:
        native = record["id"].removeprefix("(O)")
        if native in objects:
            owners[native] = record["contentPack"]
    return owners


def declared_owners(manifest):
    """返回现役清单中完整且经校验的原生 ID 映射。"""
    entries = manifest.get("itemPacks") if isinstance(manifest, dict) else None
    if not isinstance(entries, dict):
        raise ValueError("Explicit current native item ownership mapping required")
    for native, pack in entries.items():
        if (
            not isinstance(native, str)
            or not native
            or native.strip() != native
            or native.startswith("(")
            or any(ord(char) < 32 or ord(char) == 127 for char in native)
            or not isinstance(pack, str)
            or pack not in CONTENT_PACKS
        ):
            raise ValueError(
                "Invalid native item ownership declaration: " + str(native)
            )
    return dict(entries)
