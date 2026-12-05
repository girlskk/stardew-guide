const buffLabels: Readonly<Record<string, string>> = {
  FarmingLevel: "耕种",
  FishingLevel: "钓鱼",
  MiningLevel: "采矿",
  LuckLevel: "运气",
  ForagingLevel: "采集",
  MaxStamina: "最大能量",
  MagneticRadius: "磁性",
  Speed: "速度",
  Defense: "防御",
  Attack: "攻击",
  AttackMultiplier: "攻击倍率",
  Immunity: "免疫",
  KnockbackMultiplier: "击退倍率",
  WeaponSpeedMultiplier: "武器速度倍率",
  CriticalChanceMultiplier: "暴击率倍率",
  CriticalPowerMultiplier: "暴击伤害倍率",
  WeaponPrecisionMultiplier: "武器精准倍率",
};

export function buffAttributeLabel(attribute: string, value: number): string {
  const amount = `${value > 0 ? "+" : ""}${value}`;
  return `${buffLabels[attribute] ?? attribute}（${amount}）`;
}

export function buffDurationLabel(duration: {
  readonly kind: "none" | "timed" | "day";
  readonly milliseconds: number | null;
}): string {
  if (duration.kind === "day") {
    return "当天有效";
  }
  if (duration.kind === "none") {
    return "无计时到期";
  }
  if (duration.milliseconds === null) {
    return "时长未明确";
  }
  const seconds = Math.round(duration.milliseconds / 1000);
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return minutes ? `${minutes} 分 ${remaining} 秒` : `${remaining} 秒`;
}
