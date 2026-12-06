import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  parseAnimalPlans,
  selectLivestock,
} from "../../../web/core/domains/animals/planning-input";
import { create } from "../../../web/core/domains/animals/planning";
import type { FarmConditions } from "../../../web/core/domains/animals/planning";
const read = (id: string): unknown =>
  JSON.parse(
    readFileSync(".build/mobile/inputs/current/data/" + id + ".json", "utf8"),
  ) as unknown;

test("养殖按真实周期与原生品质计算，零觅食和零补水分别保留合法零产量", () => {
  const data = parseAnimalPlans(read("livestock-planning"));
  const base = selectLivestock(data, []);
  const m = create(base);
  const s: FarmConditions = {
    days: 7,
    hayDays: 7,
    friendship: 1000,
    pigForageDaysPerSeason: 0,
    truffles: 3,
    foragingLevel: 10,
    slimes: 20,
    water: 4,
    quality: "0",
    devices: [],
    hayPrice: 50,
    coal: 250,
    luck: 0,
    cracker: false,
    bearKnowledge: false,
    artifact: false,
    rancher: false,
    tiller: false,
    artisan: false,
    coopmaster: false,
    shepherd: false,
    tapper: false,
    gatherer: false,
    botanist: false,
    gemologist: false,
    blacksmith: false,
  };
  const pig = base.animals.find((a) => a.id === "Pig");
  assert(pig);
  const animal = m.animal(pig, s);
  assert.equal(animal.units, 0);
  assert.equal(animal.feed, 350);
  assert.equal(animal.net, -350);
  assert.equal(animal.daily, -50);
  const egg = m.productRows(0, "Coop", s).find((p) => p.itemId === "176");
  assert(egg);
  assert.equal(egg.raw, 50);
  assert.equal(egg.gain, 0);
  const slime = m.slime(s, 28);
  assert.equal(slime.balls, 4);
  assert.equal(slime.slime, 60);
  assert.equal(slime.eggs.length, 4);
  assert.equal(slime.periodTotals.raw, 28 * 60 * 5);
  assert.equal(m.slime({ ...s, water: 0 }, 28).periodTotals.combined, 0);
});
