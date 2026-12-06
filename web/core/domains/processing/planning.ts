import {
  assertProfiles,
  record,
  requireData,
  type Profiles,
} from "../../shared/planning-profiles";
import { auxiliaryCost } from "./route-costs.mjs";
import { itemSalePrice } from "../items/sale-price.mjs";
import type { ProcessingConditions } from "./conditions";
type CashMode = Record<string, readonly [number, number, number]>;
interface PlanStep {
  machine: string;
  rule: string;
  input: string;
  output: string;
  days: number;
  batch: number;
  count: number;
}
export interface PlanRoute {
  id: string;
  group: "crop" | "animal";
  kind: string;
  item: string;
  inputIdentity: string;
  label: string;
  quality: number;
  owner: string;
  owners: string[];
  packs: string[];
  seasons: string[];
  produceTypes?: string[];
  houses?: Record<string, string>;
  steps: PlanStep[];
  fuels: [string, number, number][];
  products: {
    id: string;
    label: string;
    quality: number;
    count: number;
    preserve: string | null;
  }[];
  amount: number;
  work: number;
  indoorWork: number;
  bulk: boolean;
  condition: string;
  requirements: string[];
  cropPrices?: Record<string, CashMode>;
  coalPrice?: number;
  price?: number | null;
  raw?: number;
}
interface PriceObject {
  id: string;
  name: string;
  price: number;
  category: number | null;
  type: string | null;
  isBar: boolean;
  rancherEligible: boolean;
}
export interface ProcessingProfile {
  profile: string;
  routes: PlanRoute[];
  objects: Record<string, PriceObject>;
  names: Record<string, string>;
  machines: Record<string, string>;
  animals: Record<string, { name: string; pack: string }>;
}
export function parseProcessing(value: unknown): Profiles<ProcessingProfile> {
  assertProfiles(value);
  for (const profile of Object.values(value.profiles)) {
    requireData(
      record(profile) &&
        record(profile.machines) &&
        record(profile.objects) &&
        record(profile.names) &&
        record(profile.animals) &&
        Array.isArray(profile.routes),
      "processing profile",
    );
    const ids = new Set<string>();
    const machines = profile.machines;
    const objects = profile.objects;
    const animals = profile.animals;
    requireData(
      Object.values(animals).every(
        (animal) =>
          record(animal) &&
          typeof animal.name === "string" &&
          Boolean(animal.name) &&
          typeof animal.pack === "string" &&
          Boolean(animal.pack),
      ),
      "processing source animals",
    );
    for (const r of profile.routes) {
      requireData(
        record(r) &&
          typeof r.id === "string" &&
          (r.group === "animal" || r.group === "crop") &&
          typeof r.inputIdentity === "string" &&
          typeof r.owner === "string" &&
          Array.isArray(r.packs) &&
          Array.isArray(r.owners) &&
          Array.isArray(r.seasons) &&
          Array.isArray(r.steps) &&
          r.steps.length &&
          Array.isArray(r.products) &&
          r.products.length &&
          Array.isArray(r.fuels) &&
          typeof r.work === "number" &&
          r.work >= 0 &&
          typeof r.indoorWork === "number" &&
          r.indoorWork >= 0,
        "processing route",
      );
      const id = JSON.stringify([r.group, r.id]);
      requireData(!ids.has(id), id);
      ids.add(id);
      requireData(
        r.steps.every(
          (s) =>
            record(s) &&
            typeof s.machine === "string" &&
            Object.hasOwn(machines, s.machine) &&
            typeof s.rule === "string" &&
            typeof s.batch === "number" &&
            s.batch > 0 &&
            typeof s.days === "number" &&
            s.days >= 0,
        ),
        "processing steps",
      );
      if (r.group === "crop") {
        requireData(
          Array.isArray(r.produceTypes) &&
            r.produceTypes.every((id) => typeof id === "string"),
          "crop produce types",
        );
        requireData(
          record(r.cropPrices) &&
            record(r.cropPrices.base) &&
            typeof r.coalPrice === "number",
          "crop prices",
        );
        for (const c of Object.values(r.cropPrices)) {
          requireData(
            record(c) &&
              ["none", "nonartisan", "artisan", "rancher"].every(
                (k) =>
                  Array.isArray(c[k]) &&
                  c[k].length === 3 &&
                  c[k].every(
                    (v) => typeof v === "number" && Number.isFinite(v),
                  ),
              ),
            "crop prices by profession",
          );
        }
      } else {
        requireData(
          typeof r.item === "string" &&
            Object.hasOwn(objects, r.item) &&
            r.owners.length > 0 &&
            r.owners.every(
              (id) => typeof id === "string" && Object.hasOwn(animals, id),
            ) &&
            typeof r.raw === "number" &&
            (typeof r.price === "number" || r.price === null) &&
            r.products.every(
              (p) =>
                record(p) &&
                typeof p.id === "string" &&
                Object.hasOwn(objects, p.id),
            ) &&
            r.fuels.every(
              (f) => Array.isArray(f) && Object.hasOwn(objects, f[0]),
            ),
          "route prices",
        );
      }
    }
  }
  return value as Profiles<ProcessingProfile>;
}
function needed<T>(value: T | undefined, field: string): T {
  if (value === undefined) {
    throw new Error("缺少加工事实 · " + field);
  }
  return value;
}
export function evaluateRoute(
  data: ProcessingProfile,
  r: PlanRoute,
  c: ProcessingConditions,
  indoors: boolean,
) {
  const coalUnits = r.fuels.reduce(
    (sum, [item, n]) => sum + (item === "382" ? n : 0),
    0,
  );
  const work = indoors ? r.indoorWork : r.work;
  let raw: number;
  let sale: number | null;
  let cost: number;
  if (r.cropPrices) {
    const key = c.susan
      ? c.bearKnowledge
        ? "susan-bear"
        : "susan"
      : c.bearKnowledge
        ? "bear"
        : "base";
    const table = r.cropPrices[key] ?? needed(r.cropPrices.base, "base");
    const mode = c.artisan
      ? "artisan"
      : c.rancher
        ? "rancher"
        : c.tiller
          ? "nonartisan"
          : "none";
    const prices = needed(table[mode], mode);
    raw = prices[0];
    sale = r.condition === "unsupported" ? null : prices[1];
    cost = auxiliaryCost(
      { coalUnits, coalReferencePrice: needed(r.coalPrice, "coalPrice") },
      prices[2],
      c.coalPrice,
    );
  } else {
    const price = (id: string, base: number, quality: number) =>
      itemSalePrice(
        {
          ...needed(data.objects[id], id),
          salePrice: Math.floor(base * (1 + quality * 0.25)),
        },
        c,
      );
    raw = price(r.item, needed(r.raw, r.item), r.quality);
    const final = needed(r.products[0], "products");
    sale =
      r.price == null
        ? null
        : price(final.id, r.price, final.quality) * r.amount;
    cost = r.fuels.reduce(
      (sum, [id, n, q]) =>
        sum +
        n *
          (id === "382"
            ? c.coalPrice
            : price(id, needed(data.objects[id], id).price, q)),
      0,
    );
  }
  const gain = sale === null ? null : sale - cost - raw;
  return {
    raw,
    sale,
    cost,
    gain,
    work,
    efficiency: gain !== null && !r.bulk && work > 0 ? gain / work : null,
  };
}
