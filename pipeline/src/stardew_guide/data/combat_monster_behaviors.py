"""Finite native behavior facts for the monsters already in the catalogue.

This source adapter reads only declared current semantic members. Rules attach
to native monster IDs and constructor data; display names never select a rule.
It does not add monsters, calculate a player's combat outcome or infer missing
behaviors from the common Sword & Sorcery health multiplier.
"""

import json
import re
from pathlib import Path

from .public_assets import read_asset, source_path

NATIVE_CLASSES = {
    "Green Slime": "GreenSlime",
    "Frost Jelly": "GreenSlime",
    "Sludge": "GreenSlime",
    "Tiger Slime": "GreenSlime",
    "Dust Spirit": "DustSpirit",
    **{
        identity: "Bat"
        for identity in (
            "Bat",
            "Frost Bat",
            "Lava Bat",
            "Iridium Bat",
            "Haunted Skull",
            "Magma Sprite",
            "Magma Sparker",
            "Bat:StardewValley.Monsters.Bat:mineLevel:-666",
        )
    },
    **{
        identity: "RockGolem"
        for identity in ("Stone Golem", "Wilderness Golem", "Iridium Golem")
    },
    "Grub": "Grub",
    "Fly": "Fly",
    "Shadow Guy": "ShadowGuy",
    **{identity: "Ghost" for identity in ("Ghost", "Carbon Ghost", "Putrid Ghost")},
    "Duggy": "Duggy",
    "Magma Duggy": "Duggy",
    **{
        identity: "RockCrab"
        for identity in (
            "Rock Crab",
            "Truffle Crab",
            "Lava Crab",
            "Iridium Crab",
            "False Magma Cap",
            "Stick Bug",
        )
    },
    "Squid Kid": "SquidKid",
    "Shadow Brute": "ShadowBrute",
    "Shadow Shaman": "ShadowShaman",
    "Skeleton": "Skeleton",
    "Skeleton:StardewValley.Monsters.Skeleton:isMage:true": "Skeleton",
    "Metal Head": "MetalHead",
    "Spiker": "Spiker",
    "Bug": "Bug",
    "Mummy": "Mummy",
    "Big Slime": "BigSlime",
    "Serpent": "Serpent",
    "Royal Serpent": "Serpent",
    "Pepper Rex": "DinoMonster",
    "Lava Lurk": "LavaLurk",
    "Hot Head": "HotHead",
    "Dwarvish Sentry": "DwarvishSentry",
    "Shadow Sniper": "Shooter",
    "Spider": "Leaper",
    "Blue Squid": "BlueSquid",
    "Duskspire Behemoth": "DuskspireMonster",
    "Duskspire Remnant": "DuskspireMonster",
}
SPACECORE_CLASSES = dict(
    RockCrab="RockCrab",
    Skeleton="Skeleton",
    DinoMonster="DinoMonster",
    RockGolem="RockGolem",
    Bat="Bat",
    MetalHead="MetalHead",
    Skull="Bat",
    Serpent="Serpent",
    BlueSquid="BlueSquid",
    MagmaSprite="Bat",
)


def attach_monster_behaviors(package, profile, monsters):
    """Attach current rule arrays, preserving the supplied native directory."""
    root = Path(package).resolve()
    manifest = json.loads((root / "catalogues/combat-rules.json").read_text("utf8"))
    if manifest.get("schemaVersion") != 1 or manifest.get("packageId") != "public-data":
        raise ValueError("Current explicit monster semantic manifest required")
    entries = {entry["id"]: entry for entry in manifest["entries"]}
    texts = {}

    def evidence(identity):
        if identity not in texts:
            entry = entries[identity]
            target = source_path(root, entry)
            if (
                not target.is_relative_to(root)
                or not target.is_file()
                or not entry.get("consumer")
            ):
                raise ValueError(
                    "Declared native monster behavior evidence required: " + identity
                )
            texts[identity] = target.read_text("utf8")
        return texts[identity]

    definitions = (
        read_asset(
            root / "assets", "spacechase0.SpaceCore/SpawnableDefinitions", content=True
        )
        if profile == "modded"
        else {}
    )
    for monster in monsters.values():
        identity = monster["id"]
        definition = (
            definitions[monster["definitionId"]] if "definitionId" in monster else None
        )
        additional = definition["MonsterAdditionalData"] or {} if definition else {}
        extra_refs = []
        native_class = NATIVE_CLASSES.get(identity)
        if definition:
            kind = definition["MonsterType"]
            native_class = SPACECORE_CLASSES[kind]
            extra_refs = [
                "combat.rules.runtime.spacechase0.SpaceCore.SpawnableDefinitions#"
                + monster["definitionId"],
                "combat.rules.semantic.SpaceCore.Dungeons.SpawnableImpl#MonsterFactory",
            ]
            if kind in ("Skull", "MagmaSprite"):
                source = "combat.rules.semantic.ModSnS.MonsterFactories"
                if 'RegisterSpawnableMonster("' + kind + '"' not in evidence(source):
                    raise ValueError("Native SNS monster factory required: " + kind)
                extra_refs.append(source + "#GameLoop_GameLaunched/" + kind)
        if native_class is None:
            raise ValueError(
                "Existing monster needs an explicit native class: " + identity
            )
        typename = (
            "SwordAndSorcerySMAPI."
            if native_class == "DuskspireMonster"
            else "StardewValley.Monsters."
        ) + native_class
        source = "combat.rules.semantic." + typename
        native_text = evidence(source)
        rules = []

        def add(
            kind, method, key, text, *sentinels, source_id=source, related_methods=()
        ):
            raw = native_text if source_id == source else evidence(source_id)
            if not re.search(r"\b" + re.escape(method) + r"\(", raw) or any(
                token not in raw for token in sentinels
            ):
                raise ValueError(
                    "Reviewed native behavior member differs: "
                    + identity
                    + "/"
                    + method
                    + "/"
                    + key
                )
            rule_id = (
                identity
                + ":behavior:"
                + (
                    typename
                    if source_id == source
                    else source_id.removeprefix("combat.rules.semantic.")
                )
                + "."
                + method
                + ":"
                + key
            )
            rules.append(
                dict(
                    id=rule_id,
                    kind=kind,
                    text=text,
                    sourceRefs=[
                        source_id + "#" + member
                        for member in (method, *related_methods)
                    ]
                    + extra_refs,
                )
            )

        if native_class == "GreenSlime":
            add(
                "movement",
                "behaviorAtGameTick",
                "charge-jump",
                "接近玩家后会蓄力跳跃扑击；堆叠状态下不执行这次跳跃。",
                "readyToJump = 800",
                "stackedSlimes.Value <= 0",
            )
            add(
                "attack",
                "onDealContactDamage",
                "slimed",
                "接触造成伤害时有机会施加黏液减速；史莱姆克星戒指、蛇蜥之爪等免疫条件会阻止该效果。",
                "who.Immunity",
                "BasiliskPaw",
                'applyBuff("13")',
            )
        elif native_class == "DustSpirit":
            add(
                "movement",
                "behaviorAtGameTick",
                "hopping-charge",
                "跳跃移动；发现玩家后会改变追逐路线，随后冲向玩家。",
                "chargingFarmer",
                "seenFarmer",
            )
            add(
                "attack",
                "behaviorAtGameTick",
                "break-stones",
                "跳跃过程中有机会破坏相邻的可破坏石头和树枝。",
                "IsBreakableStone()",
                "IsTwig()",
            )
        elif native_class == "Bat":
            add(
                "movement",
                "behaviorAtGameTick",
                "flying-pursuit",
                "发现附近玩家后持续转向并飞行追击，以接触造成伤害。",
                "seenPlayer.Value = true",
                "targetRotation",
            )
            if (
                identity == "Magma Sparker"
                or definition
                and definition["MonsterType"] == "MagmaSprite"
                and "Sparkler" in additional
            ):
                add(
                    "attack",
                    "behaviorAtGameTick",
                    "lunge",
                    "接近玩家时会蓄力，随后沿目标方向高速冲刺。",
                    "canLunge.Value",
                    "lungeVelocity = vector * 25f",
                )
        elif native_class == "RockGolem":
            add(
                "movement",
                "behaviorAtGameTick",
                "wake-and-pursue",
                "玩家进入感知范围后苏醒，完成起身动作后在地面追逐玩家。",
                "rockGolemSpawn",
                "seenPlayer.Value = true",
            )
        elif native_class == "Grub":
            add(
                "defeat",
                "behaviorAtGameTick",
                "metamorphosis",
                "普通幼虫生命降至最大生命的一半再减2点或以下时，开始逃离并准备化蛹；强化幼虫受伤后即可触发。化蛹结束后变为苍蝇。",
                "base.MaxHealth / 2 - 2",
                "new Fly(base.Position, hard.Value)",
            )
            add(
                "protection",
                "takeDamage",
                "pupation-immunity",
                "进入化蛹状态后不再受到普通伤害，应在化蛹完成前击杀。",
                "if (pupating.Value)",
                "return 0;",
            )
        elif native_class == "Fly":
            add(
                "movement",
                "updateAnimation",
                "flying-pursuit",
                "持续转向玩家并加速飞行追击，以接触造成伤害。",
                "xVelocity +=",
                "targetRotation",
            )
        elif native_class == "Ghost":
            if "isGlider.Value = true;" not in native_text:
                raise ValueError("Native Ghost constructor movement override required")
            # The Ghost constructor overrides the raw Data/Monsters flag.
            monster["isGlider"] = True
            add(
                "movement",
                "behaviorAtGameTick",
                "contact-relocation",
                "漂浮接近玩家；与正在受伤无敌中的玩家重叠时，可重新出现在附近可通行的位置。",
                "temporarilyInvincible",
                "vector3.X * 64f",
                related_methods=("Ghost",),
            )
            if identity == "Putrid Ghost":
                add(
                    "attack",
                    "behaviorAtGameTick",
                    "putrid-projectile",
                    "先停顿蓄力再冲向玩家，靠近后喷吐会造成恶心的投射物。",
                    "GhostVariant.Putrid",
                    'basicProjectile.debuff.Value = "25"',
                )
        elif native_class == "Duggy":
            add(
                "attack",
                "behaviorAtGameTick",
                "burrow-ambush",
                "潜伏在地下，在附近玩家站立的可挖掘地面钻出攻击，随后再次潜入地下。",
                "base.IsInvisible = false",
                "Diggable",
                "base.IsInvisible = true",
            )
        elif native_class == "RockCrab":
            if identity == "Stick Bug" or additional.get("IsStickBug") is True:
                add(
                    "protection",
                    "hitWithTool",
                    "stick-no-pickaxe",
                    "树枝伪装不适用岩石蟹的镐击破壳规则。",
                    "if (isStickBug.Value)",
                    "return false;",
                )
            else:
                add(
                    "protection",
                    "takeDamage",
                    "stationary-shell",
                    "外壳完整且缩回伪装时会挡住伤害；活动时可以攻击。",
                    "Sprite.currentFrame % 4 == 0 && !shellGone.Value",
                    "num = 0",
                )
                add(
                    "protection",
                    "hitWithTool",
                    "remove-shell",
                    "用镐敲击5次可去除外壳；炸弹也能破壳。失去外壳后会逃离玩家。",
                    "shellHealth.Value--",
                    "shellGone.Value = true",
                    "new NetInt(5)",
                    related_methods=("takeDamage", "behaviorAtGameTick"),
                )
                if identity == "Truffle Crab":
                    add(
                        "movement",
                        "behaviorAtGameTick",
                        "truffle-shell",
                        "松露蟹接近玩家时会主动脱去伪装。",
                        'name.Equals("Truffle Crab")',
                    )
        elif native_class == "SquidKid":
            add(
                "attack",
                "behaviorAtGameTick",
                "fireballs",
                "向玩家发射可以反弹的火球；危险变体会连续发射4枚。",
                "numFireballsLeft = 4",
                "BasicProjectile(15, 10",
            )
        elif native_class == "ShadowGuy":
            add(
                "movement",
                "behaviorAtGameTick",
                "teleport-and-retreat",
                "发现玩家后追踪；生命低于30时会尝试远离玩家，并可沿传送路径迅速换位。",
                "base.Health < 30",
                "teleportationPath.MoveNext()",
            )
            add(
                "attack",
                "behaviorAtGameTick",
                "ranged-spells",
                "施法时停下，向玩家发射负面效果投射物或火球。",
                'new DebuffingProjectile("18"',
                "new BasicProjectile(10",
            )
        elif native_class == "ShadowShaman":
            add(
                "attack",
                "behaviorAtGameTick",
                "debuff-or-heal",
                "施法时会发射削弱防御的投射物，或治疗附近生命比例最低的怪物；普通治疗60点，危险变体治疗250点。",
                'new DebuffingProjectile("14"',
                "isHardModeMonster.Value ? 250 : 60",
            )
            add(
                "movement",
                "behaviorAtGameTick",
                "low-health-retreat",
                "生命低于30时会尝试远离玩家。",
                "base.Health < 30",
            )
        elif native_class == "Skeleton":
            mage = (
                identity == "Skeleton:StardewValley.Monsters.Skeleton:isMage:true"
                or additional.get("IsMage") is True
            )
            add(
                "attack",
                "behaviorAtGameTick",
                "mage-spells" if mage else "bone-throw",
                "以法术远程攻击，随机发射冰冻投射物或造成双倍接触伤害的火焰投射物。"
                if mage
                else "发现玩家后追逐，在有视线时停下投掷骨头；农场怪物不执行投骨攻击。",
                "isMage.Value",
                "base.DamageToFarmer * 2" if mage else "!base.wildernessFarmMonster",
            )
        elif native_class == "Spiker":
            add(
                "movement",
                "behaviorAtGameTick",
                "line-charge",
                "玩家进入其朝向的同一行或列附近时，会沿固定方向冲撞。",
                "targetDirection",
                "moving.Value = true",
            )
            add(
                "protection",
                "takeDamage",
                "invulnerable",
                "不接受普通伤害判定，无法通过常规攻击击杀。",
                "return -1;",
            )
        elif native_class == "Bug":
            add(
                "movement",
                "Bug",
                "straight-line",
                "沿当前方向直线移动；碰到阻挡时会掉头。",
                "setMovingInFacingDirection()",
                related_methods=("collide",),
            )
            add(
                "protection",
                "takeDamage",
                "armored-bug",
                "骷髅洞穴的装甲变体免疫炸弹与普通攻击；需要用带虫子杀手附魔的近战武器攻击。",
                "isArmoredBug.Value",
                "BugKillerEnchantment",
            )
        elif native_class == "Mummy":
            add(
                "defeat",
                "takeDamage",
                "revival-finish",
                "普通致命攻击会使其倒地，随后复活；倒地时用炸弹终结，或以带十字军附魔的近战武器直接击杀。",
                "reviveTimer.Value = 10000",
                "CrusaderEnchantment",
                "if (isBomb)",
            )
        elif native_class == "BigSlime":
            add(
                "defeat",
                "takeDamage",
                "split-on-death",
                "击杀时有75%概率分裂为2–4只小史莱姆。",
                "Game1.random.NextDouble() < 0.75",
                "Game1.random.Next(2, 5)",
            )
        elif native_class == "Serpent":
            add(
                "movement",
                "behaviorAtGameTick",
                "flying-pursuit",
                "持续转向玩家并飞行追击；受击会暂时打断转向。",
                "targetRotation",
                "wasHitCounter",
            )
            if identity == "Royal Serpent" or additional.get("SegmentCount", 0) > 1:
                add(
                    "attack",
                    "OverlapsFarmerForDamage",
                    "segmented-body",
                    "身体分节也参与接触伤害和被攻击判定，需同时避开头部与躯干。",
                    "foreach (Vector3 segment in segments)",
                    "boundingBox.Intersects(boundingBox2)",
                )
        elif native_class == "DinoMonster":
            add(
                "attack",
                "behaviorAtGameTick",
                "flame-breath",
                "靠近玩家后停下并蓄力，随后持续喷出扇形火焰；喷火结束后进入短暂间隔。",
                "totalFireTime = 3000",
                "nextFireTime = 500",
                "attackState.Set(1)",
            )
        elif native_class == "LavaLurk":
            add(
                "movement",
                "behaviorAtGameTick",
                "lava-swim",
                "在岩浆中游动，在潜伏、露头、射击与下潜之间循环。",
                "State.Submerged",
                "State.Firing",
                "CheckInWater",
            )
            add(
                "protection",
                "takeDamage",
                "submerged",
                "完全潜入岩浆时不能被击中；露头后可攻击。",
                "State.Submerged",
                "return -1;",
            )
            add(
                "attack",
                "behaviorAtGameTick",
                "lava-projectiles",
                "露出后瞄准玩家连续发射火球，再次下潜。",
                "new BasicProjectile(25",
                "targettedFarmer",
            )
        elif native_class == "HotHead":
            add(
                "attack",
                "takeDamage",
                "low-health-fuse",
                "受伤后生命低于25时，开始2.4秒引信并加速；引信结束会爆炸。",
                "base.Health < 25",
                "timeUntilExplode.Value = 2.4f",
            )
            add(
                "defeat",
                "sharedDeathAnimation",
                "death-bomb",
                "死亡也会留下爆炸物，需及时离开爆炸范围。",
                "DropBomb()",
            )
        elif native_class == "DwarvishSentry":
            add(
                "movement",
                "behaviorAtGameTick",
                "intermittent-pursuit",
                "朝玩家移动，在移动一段时间后停顿，再恢复追逐。",
                "pauseTimer < 10000f",
                "pauseTimer = Game1.random.Next(5000)",
            )
        elif native_class == "Shooter":
            add(
                "attack",
                "behaviorAtGameTick",
                "aimed-arrows",
                "玩家接近同一行或列时停下瞄准，沿朝向发射箭矢；发射和收招期间不移动。",
                "shooting.Value = true",
                "basicProjectile.debuff.Value = projectileDebuff",
            )
        elif native_class == "Leaper":
            add(
                "movement",
                "behaviorAtGameTick",
                "leaping-pursuit",
                "连续跳跃移动；接近玩家时会选择玩家附近的有效落点扑击。",
                "withinPlayerThreshold(5)",
                "IsValidLandingTile",
            )
        elif native_class == "BlueSquid":
            add(
                "movement",
                "behaviorAtGameTick",
                "pulse-movement",
                "以间歇喷射方式移动，接近玩家后会蓄力发射投射物。",
                "justThrust",
                "projectileIntroTimer.Value = 1000f",
            )
            add(
                "attack",
                "behaviorAtGameTick",
                "debuff-projectile",
                "蓄力后发射会施加虚弱效果的投射物。",
                'new DebuffingProjectile("27"',
            )
        elif native_class == "DuskspireMonster":
            add(
                "movement",
                "updateMovement",
                "pursuit",
                "沿玩家方向追逐，攻击、施法和眩晕时暂停移动。",
                "noMovementTime.Value",
                "velocityTowardPlayer",
            )
            add(
                "attack",
                "SwingEvent_onEvent",
                "melee-swing",
                "近身时挥击，攻击范围覆盖身体周围的玩家。",
                "boundingBox.Inflate(32, 0)",
                "item.takeDamage(base.DamageToFarmer",
            )
            add(
                "attack",
                "update",
                "radial-debuffs",
                "施法动作会向周围发射16枚投射物，分别携带随机负面效果。",
                "i < 16",
                "new DebuffingProjectile",
            )
            add(
                "protection",
                "GetBoundingBox",
                "swing-hitbox",
                "挥击阶段身体碰撞范围扩大。",
                "Sprite.CurrentFrame >= 44",
                "Sprite.CurrentFrame <= 49",
            )
            add(
                "protection",
                "Prefix",
                "frog-trinket",
                "魔法青蛙饰品不会直接吞噬此首领，而是改为造成80–120点基础伤害。",
                "damageMonster(m.GetBoundingBox(), 80, 120",
                source_id=source,
            )
        monster["behaviorRules"] = rules
        monster["sourceRefs"] = list(
            dict.fromkeys(
                [
                    *monster["sourceRefs"],
                    *[
                        ref.split("#")[0]
                        for rule in rules
                        for ref in rule["sourceRefs"]
                    ],
                ]
            )
        )
    return monsters
