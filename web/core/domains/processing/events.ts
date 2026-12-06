export interface ProductionEvents {
  readonly susan: boolean;
  readonly morganAnimalGoods: boolean;
  readonly morganAnimalGoodsCurrent: boolean;
  readonly marnieCheese: boolean;
  readonly sigMansplainsHoney: boolean;
}

export interface ProductionEventConditions {
  readonly selectedMods: readonly string[];
  readonly artisanEvents: ProductionEvents;
}

export const defaultProductionEvents: ProductionEvents = Object.freeze({
  susan: false,
  morganAnimalGoods: false,
  morganAnimalGoodsCurrent: false,
  marnieCheese: false,
  sigMansplainsHoney: false,
});

export const productionEventKeys = Object.freeze(
  Object.keys(defaultProductionEvents) as (keyof ProductionEvents)[],
);

/** 显式传入用户选择，保留游戏规则对当前玩家的含义。 */
export function normalizeProductionEvents(value: unknown): ProductionEvents {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { ...defaultProductionEvents };
  }
  const input = value as Record<string, unknown>;
  const current = input.morganAnimalGoodsCurrent === true;
  return {
    susan: input.susan === true,
    morganAnimalGoods: input.morganAnimalGoods === true || current,
    morganAnimalGoodsCurrent: current,
    marnieCheese: input.marnieCheese === true,
    sigMansplainsHoney: input.sigMansplainsHoney === true,
  };
}

export function effectiveProductionEvents(
  conditions: ProductionEventConditions,
): ProductionEvents {
  const selected = normalizeProductionEvents(conditions.artisanEvents);
  const sve = conditions.selectedMods.includes("SVE");
  return {
    susan: sve && selected.susan,
    morganAnimalGoods: sve && selected.morganAnimalGoods,
    morganAnimalGoodsCurrent: sve && selected.morganAnimalGoodsCurrent,
    marnieCheese: sve && selected.marnieCheese,
    sigMansplainsHoney:
      conditions.selectedMods.includes("BF") && selected.sigMansplainsHoney,
  };
}

export function matchesProductionEvents(
  when: Readonly<Partial<ProductionEvents>>,
  active: ProductionEvents,
): boolean {
  return (Object.keys(when) as (keyof ProductionEvents)[]).every(
    (key) => when[key] === active[key],
  );
}
