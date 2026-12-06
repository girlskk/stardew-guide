"""为料理图鉴补充明确的专用证据、图标和图鉴元数据。"""

from .native_content import PACKAGE, read_content, source_ref
from .public_icons import cooking_icons, read_catalogue


def load(source_root, profile):
    """装配现役料理来源，保留共同原生内容的原始身份。"""
    sources = read_content(source_root, profile)
    internal_items = _internal_items(sources)
    origin = sources["source"]
    limitations = origin.pop("limitations")
    origin.update(label="游戏与 Mod 中文料理资料", limitations=limitations)
    return dict(
        profile=sources.pop("profile"),
        assets=sources.pop("assets"),
        vanilla=sources.pop("vanilla"),
        icons=cooking_icons(
            read_catalogue(sources["sourceRoot"] / "icons/manifest.json")
        ),
        internalItems=internal_items,
        **sources,
    )


def _internal_items(sources):
    if "selph.ExtraMachineConfig.Holder" not in sources["assets"]["Data/Objects"]:
        return []
    return [
        dict(
            id="(O)selph.ExtraMachineConfig.Holder",
            contentPack="EMC",
            kind="technical-placeholder",
            sourceRefs=[
                source_ref(sources, "Data/Objects", "selph.ExtraMachineConfig.Holder"),
                PACKAGE + ":modded:mod:ExtraMachineConfig/manifest.json#UniqueID",
                PACKAGE
                + ":modded:mod:ExtraMachineConfig/i18n/default.json#HolderDescription",
            ],
        )
    ]
