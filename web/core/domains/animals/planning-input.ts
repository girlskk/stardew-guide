import { create } from "./planning";
import type { LivestockFacts } from "./planning";

export type AnimalPlans = {
  profiles: Record<"vanilla" | "modded", LivestockFacts>;
};
export function parseAnimalPlans(raw: unknown): AnimalPlans {
  if (
    !raw ||
    typeof raw !== "object" ||
    Object.keys(raw).join() !== "profiles"
  ) {
    throw new Error("养殖资料不完整");
  }
  const data = raw as AnimalPlans;
  for (const profile of ["vanilla", "modded"] as const) {
    const facts = data.profiles?.[profile];
    if (
      facts?.profile !== profile ||
      !Array.isArray(facts.animals) ||
      !Array.isArray(facts.products) ||
      !facts.objects ||
      !facts.routes ||
      !facts.machines ||
      !facts.machinePacks ||
      !facts.pigPlanning ||
      Object.keys(facts.pigPlanning).length !== 11
    ) {
      throw new Error("养殖资料不完整");
    }
    create(facts);
  }
  return data;
}
export function selectLivestock(
  data: AnimalPlans,
  mods: readonly string[],
): LivestockFacts {
  const facts = data.profiles[mods.length ? "modded" : "vanilla"];
  const allowed = (id: string) => id === "V" || mods.includes(id);
  const animals = facts.animals.filter((a) => allowed(a.contentPack));
  const ids = new Set(animals.map((a) => a.id));
  const products = facts.products
    .map((p) => ({ ...p, animalIds: p.animalIds.filter((id) => ids.has(id)) }))
    .filter((p) => allowed(p.contentPack) && p.animalIds.length);
  const machines = Object.fromEntries(
    Object.entries(facts.machines).filter(([id]) =>
      allowed(facts.machinePacks[id] ?? ""),
    ),
  );
  const routes = Object.fromEntries(
    products.map((p) => [
      p.id,
      Object.fromEntries(
        Object.entries(facts.routes[p.id] ?? {}).map(([q, rows]) => [
          q,
          rows.filter(
            (r) =>
              r.contentPacks.every(allowed) &&
              r.machines.every((id) => Object.hasOwn(machines, id)),
          ),
        ]),
      ),
    ]),
  );
  return { ...facts, animals, products, machines, routes };
}
