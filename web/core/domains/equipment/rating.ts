import type { Equipment } from "./contracts";

export interface WeaponRating {
  readonly ruleId: "weapon-base-v2";
  /** Handbook reference points, 0–100; neither a native stat nor measured DPS. */
  readonly score: number;
  readonly methodology: string;
}

const clamp = (value: number, max = 1) => Math.min(max, Math.max(0, value));
const damageScale = 120;
const float = Math.fround;

function expectedDamagePoints(
  min: number,
  max: number,
  criticalChance: number,
  criticalPower: number,
): number {
  const rolls = max - min + 1;
  // Ordinary hits roll equally over both endpoints; native hits deal at least 1.
  const ordinary = (min + max) / 2 + (min === 0 ? 1 / rolls : 0);
  if (ordinary >= damageScale || criticalChance === 0) {
    return clamp(ordinary / damageScale) * 80;
  }

  // GameLocation.damageMonster converts the float critical roll to an int.
  // Below the scale cap the number of damage rolls is bounded by the scale.
  let criticalTotal = 0;
  const power = float(criticalPower);
  for (let roll = min; roll <= max; roll++) {
    criticalTotal += Math.max(1, Math.trunc(float(roll * power)));
  }
  const expected =
    ordinary * (1 - criticalChance) + (criticalTotal / rolls) * criticalChance;
  return clamp(expected / damageScale) * 80;
}

/** Fixed reference scale: unaffected by names, prices, filters or comparison pool. */
export function weaponRating(
  item: Pick<Equipment, "kind" | "stats">,
): WeaponRating | null {
  if (!["sword", "dagger", "club"].includes(item.kind)) {
    return null;
  }
  const { minDamage, maxDamage, speed, critChance, critMultiplier, defense } =
    item.stats;
  if (
    minDamage === null ||
    maxDamage === null ||
    speed === null ||
    critChance === null ||
    critMultiplier === null ||
    defense === null ||
    ![minDamage, maxDamage, speed, critChance, critMultiplier, defense].every(
      Number.isFinite,
    ) ||
    !Number.isSafeInteger(minDamage) ||
    !Number.isSafeInteger(maxDamage) ||
    minDamage < 0 ||
    maxDamage < minDamage ||
    critChance < 0 ||
    critChance > 1 ||
    critMultiplier < 1 ||
    !Number.isFinite(float(critMultiplier)) ||
    float(maxDamage * float(critMultiplier)) >= 2 ** 31
  ) {
    return null;
  }
  // MeleeWeapon.DoDamage adjusts a dagger's base critical chance.
  const chance = clamp(
    item.kind === "dagger"
      ? float(float(float(critChance) + float(0.005)) * float(1.12))
      : float(critChance),
  );
  const damage = expectedDamagePoints(
    minDamage,
    maxDamage,
    chance,
    critMultiplier,
  );
  const handling = clamp((speed + 8) / 24) * 10;
  const protection = clamp(defense / 10) * 10;
  return {
    ruleId: "weapon-base-v2",
    score: Math.round(damage + handling + protection),
    methodology:
      "普通攻击每次命中的期望伤害占80分，速度和防御各占10分。伤害按基础伤害范围、暴击率和暴击倍率加权，计入匕首的原生暴击调整，期望伤害120点时取得伤害满分。职业、装备强化、增益、怪物属性和特殊攻击另会影响实战。",
  };
}
