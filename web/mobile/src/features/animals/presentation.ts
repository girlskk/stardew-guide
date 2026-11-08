import type { Animal } from "../../../../core/domains/animals/contracts";
import { skills } from "../../../../core/domains/professions/catalogue";

export function money(value: number): string {
  return value.toLocaleString("zh-CN", { maximumFractionDigits: 0 });
}

export function productionSummary(animal: Animal): string {
  return `${animal.housing.label} · ${animal.matureDays} 天成年 · 基础产出周期 ${animal.produceDays} 天`;
}

export function producerSummary(
  ids: readonly string[],
  animals: ReadonlyMap<string, Animal>,
): string {
  const producers = ids.flatMap((id) => {
    const animal = animals.get(id);
    return animal ? [animal.name] : [];
  });
  if (!producers.length) return "来源动物资料尚未明确";
  return (
    "产自 · " +
    producers.slice(0, 2).join("、") +
    (producers.length > 2 ? "等" : "")
  );
}

export function probability(value: number): string {
  return (
    (value * 100).toLocaleString("zh-CN", { maximumFractionDigits: 4 }) + "%"
  );
}

export function professionLabel(id: string): string {
  for (const skill of skills)
    for (const branch of skill.branches) {
      if (branch.id === id) return branch.name;
      const child = branch.children.find(([native]) => native === id);
      if (child) return child[1];
    }
  return "职业资料尚未明确";
}
