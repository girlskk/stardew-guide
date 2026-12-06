"""定位受支持的作者内容包及其明确的纹理声明。"""

import re
from pathlib import Path

from pipeline.data.source_json import read_source_json

WORK = Path(__file__).resolve().parents[2]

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


def declared_textures(game, wanted):
    """核对明确的目标声明，发现不受支持的图像修改时拒绝采集。"""
    manifest = read_source_json(WORK / "data_sources/catalogues/equipment.json")
    loads, edits = {}, set()
    for relative in PACK_ROOTS.values():
        root = game / "Mods" / relative
        installed = read_source_json(root / "manifest.json")
        uid = installed["UniqueID"]
        if manifest["sourceVersions"][uid] != installed["Version"]:
            raise ValueError("Installed content version differs: " + uid)
        for path in root.rglob("*.json"):
            raw = path.read_bytes()
            text = raw.decode(
                "utf-16" if raw.startswith((b"\xff\xfe", b"\xfe\xff")) else "utf-8-sig"
            )
            if not re.search(
                r'["\']Action["\']\s*:\s*["\'](?:Load|EditImage)["\']', text
            ):
                continue
            # 只有具有精确相关目标标记的文件才会交给 JSON 读取器。
            targets = re.findall(r'"Target"\s*:\s*"([^"\n]+)"', text)
            normalized = {
                value.strip().replace("\\\\", "/").replace("{{ModId}}", uid)
                for target in targets
                for value in target.split(",")
            }
            if not wanted.intersection(normalized):
                continue
            document = read_source_json(path)
            for patch in (
                document.get("Changes", []) if isinstance(document, dict) else []
            ):
                for target in str(patch.get("Target", "")).split(","):
                    target = target.strip().replace("\\", "/").replace("{{ModId}}", uid)
                    if target not in wanted:
                        continue
                    if patch.get("Action") == "EditImage":
                        edits.add(target)
                    elif patch.get("Action") == "Load":
                        relative = (
                            str(patch["FromFile"])
                            .replace("\\", "/")
                            .replace("{{ModId}}", uid)
                        )
                        relative = relative.replace(
                            "{{TargetWithoutPath}}", target.rsplit("/", 1)[-1]
                        )
                        if "{{" not in relative:
                            candidate = (root / relative).resolve()
                            if not candidate.is_relative_to(root.resolve()):
                                raise ValueError("Texture escapes content pack")
                            loads.setdefault(target, set()).add(candidate)
    return loads, edits
