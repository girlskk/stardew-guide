"""投影手机采集物事实，售价和恢复值由共用 Python 领域计算。

图鉴成员依照明确的原生出现规则识别，物品类别是独立事实。
售价为四档原生品质 0/1/2/4 下每件生成或采集物品的金币数。
增益时长以实际毫秒计，用途清单允许为空或不完整。
"""

from __future__ import annotations

from stardew_guide.domain.cooking.rules import evaluate_item
from stardew_guide.domain.crops.prices import sale_price

from .cooking_localization import object_display_text
from .cooking_sources import source_ref
from .mobile_crops import recipe_uses
from .mobile_forage_sources import occurrences

QUALITIES = (0, 1, 2, 4)


def project(
    *, profile, provenance, packs, sources, owners, icons, ftm, location_labels
):
    objects = sources["assets"]["Data/Objects"]
    facts, skipped = occurrences(
        sources=sources, owners=owners, ftm=ftm, location_labels=location_labels
    )
    uses = recipe_uses(sources, facts.keys(), objects, owners)
    result = []
    for native, locations in sorted(facts.items()):
        obj = objects[native]
        qid = "(O)" + native
        values = [
            evaluate_item(
                qid,
                obj,
                quality,
                buff_definitions=sources["assets"]["Data/Buffs"],
                extension=sources["assets"]
                .get("spacechase0.SpaceCore/ObjectExtensionData", {})
                .get(native),
            )
            for quality in QUALITIES
        ]
        # 原生 Object.getPriceAfterMultipliers 不会给生成的水果应用农耕人加成，
        # 生成的蔬菜和花卉仍适用正常规则。
        category = 0 if obj.get("Category") == -79 else obj.get("Category")
        prices = {
            key: [
                sale_price(native, category, obj["Price"], mode, quality, bear=bear)
                for quality in QUALITIES
            ]
            for key, mode, bear in [
                ("none", "none", False),
                ("tiller", "nonartisan", False),
                ("bear", "none", True),
                ("tillerBear", "nonartisan", True),
            ]
        }

        def localize(value, description=False):
            return object_display_text(
                qid, sources["localizer"].resolve(value), description=description
            )

        notes = (
            ["售价按地面生成采集物计算；水果不受农耕人加成。"]
            if obj.get("Category") == -79
            else []
        )
        if any(row["quality"] == "forage" for row in locations):
            notes.append(
                "地面拾取按采集等级决定品质；植物学家使符合采集资格的拾取物为铱星。品质表展示各品质物品数值。"
            )
        if values[0]["buffs"]:
            ordinary = {
                effect["effectInstanceId"]: (index, effect)
                for index, effect in enumerate(values[0]["buffs"], start=1)
            }
            changed_durations = {}
            for index, label in ((1, "银星"), (2, "金星"), (3, "铱星")):
                for effect in values[index]["buffs"]:
                    duration = effect["duration"]
                    group, baseline = ordinary[effect["effectInstanceId"]]
                    if (
                        duration["kind"] == "timed"
                        and duration["milliseconds"]
                        != baseline["duration"]["milliseconds"]
                    ):
                        seconds = duration["milliseconds"] // 1000
                        changed_durations.setdefault((group, seconds), []).append(label)
            for (group, seconds), labels in changed_durations.items():
                group_label = f"第{group}组增益" if len(ordinary) > 1 else "增益"
                notes.append(
                    f"{'、'.join(labels)}品质{group_label}持续{seconds // 60}分{seconds % 60}秒。"
                )
        description = localize(obj.get("Description") or "", True)
        if qid == "(O)FlashShifter.StardewValleyExpandedCP_Golden_Ocean_Flower":
            # SVE 默认 i18n 文本来源为 object.golden-ocean-flower.description。
            description = "送给别人时，会给对方留下难忘的印象。"
        result.append(
            dict(
                id=native,
                name=localize(obj.get("DisplayName") or obj["Name"]),
                en=obj["Name"],
                contentPack=owners[native],
                icon=icons.get(native),
                base=obj["Price"],
                prices=prices,
                restoration=(
                    {
                        key: [value[key] for value in values]
                        for key in ("energy", "health")
                    }
                    if obj.get("Edibility", -300) > -300
                    else None
                ),
                buffs=[
                    dict(
                        id=value["effectInstanceId"],
                        attributes=value["attributes"],
                        duration=value["duration"],
                    )
                    for value in values[0]["buffs"]
                ],
                description=description,
                notes=notes,
                sources=locations,
                uses=uses[native],
                usesCoverage="partial",
                sourceRefs=[
                    source_ref(sources, "Data/Objects", native),
                    "evidence:game.object#getPriceAfterMultipliers",
                    "evidence:game.game-location#GetHarvestSpawnedObjectQuality",
                ],
            )
        )
    return dict(
        profile=profile,
        provenance={key: provenance[key] for key in ("sourceId", "gameVersion")},
        contentPacks=packs,
        items=result,
        coverage=dict(
            kind="partial",
            notes=[
                "已收录原生地点采集生成与当前SVE、RSV启用的FTM采集规则；不是所有来源的完整清单。",
                "树木、灌木、锄地、矿井专用生成、怪物掉落及尚未解析的动态物品选择器不在本清单覆盖范围。",
                "用途仅含已证明的料理与制作配方；空白不表示没有其他用途。",
                "未展开的非普通物品生成候选：" + str(skipped),
            ],
        ),
    )
