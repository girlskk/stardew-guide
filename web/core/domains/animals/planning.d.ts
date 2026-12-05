export interface FarmAnimal {
  id: string;
  name: string;
  House: string;
  contentPack: string;
  buy: number | null;
  DaysToMature: number;
}
export interface Product {
  id: string;
  name: string;
  contentPack: string;
  animalIds: string[];
}
export interface Route {
  machines: string[];
  contentPacks: string[];
  path: string;
  output: string;
  work: number;
  amount: number;
}
export interface LivestockFacts {
  profile: string;
  animals: FarmAnimal[];
  products: Product[];
  objects: Record<string, { name: string; contentPack: string }>;
  machines: Record<string, string>;
  machinePacks: Record<string, string>;
  routes: Record<string, Record<string, Route[]>>;
  pigPlanning: {
    defaultForageDaysPerSeason: number;
    defaultTrufflesPerForageDay: number;
    seasonDays: number;
  };
}
export interface FarmSettings {
  days: number;
  friendship: number;
  hayDays: number;
  quality: string;
  pigForageDaysPerSeason: number;
  truffles: number;
  foragingLevel: number;
  slimes: number;
  water: number;
}
export type FarmConditions = FarmSettings & {
  devices: string[];
  hayPrice: number;
  luck: number;
  coal: number;
  cracker: boolean;
  bearKnowledge: boolean;
  artifact: boolean;
  rancher: boolean;
  tiller: boolean;
  artisan: boolean;
  coopmaster: boolean;
  shepherd: boolean;
  tapper: boolean;
  gatherer: boolean;
  botanist: boolean;
  gemologist: boolean;
  blacksmith: boolean;
};
interface FarmResult {
  daily: number;
  raw: number;
  net: number;
  feed: number;
  units: number;
  work: number;
  interval: number;
  choices: {
    id: string;
    itemId: string;
    quality: number;
    quantity: number;
    route: Route | null;
  }[];
  equipmentGroups: { id: string; machineIds: string[] }[];
  equipmentStatus: "selected" | "no-output" | "unavailable";
  products: { itemId: string; probability: number }[];
}
interface ProductResult {
  id: string;
  itemId: string;
  animalIds: string[];
  raw: number;
  gross: number;
  net: number;
  gain: number;
  work: number;
  batchMinutes: number | null;
  route: Route | null;
  preferred: boolean;
  inputs: { itemId: string; quantity: number; kind: string }[];
}
interface SlimeResult {
  days: number;
  balls: number;
  slime: number;
  mineral: number;
  gain: number;
  eggValue: number;
  eggGain: number;
  work: number;
  periodTotals: { raw: number; pressed: number; combined: number };
  eggs: { id: string; probability: number; price: number; gain: number }[];
}
export function create(data: LivestockFacts): {
  animal: (a: FarmAnimal, s: FarmConditions) => FarmResult;
  productRows: (
    quality: number,
    house: string,
    s: FarmConditions,
  ) => ProductResult[];
  slime: (s: FarmConditions, days: number) => SlimeResult;
  pigPlanning: (s: FarmConditions) => { forageDays: number };
};
