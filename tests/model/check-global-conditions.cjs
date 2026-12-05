// Independent game profession IDs and observable cross-domain condition results.
// No DOM, storage, transport, generated HTML or implementation-source evaluation.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const C = require("../../web/pc/contracts/global-conditions.js");
const Professions = require("../../web/core/domains/professions/catalogue.ts");
const passed = [];
function test(name, run) {
  run();
  passed.push(name);
}
const empty = () => ({
  schemaVersion: 1,
  revision: 0,
  professions: {},
  events: {},
});
const choose = (skill, level5, level10) => ({
  ...empty(),
  professions: { [skill]: { level5, level10 } },
});

test("Independent 30-ID five-skill game catalogue", () => {
  assert.equal(
    C.skills,
    Professions.skills,
    "PC consumes the same native profession catalogue",
  );
  const expected = {
    farming: [
      ["0", ["2", "3"]],
      ["1", ["4", "5"]],
    ],
    fishing: [
      ["6", ["8", "9"]],
      ["7", ["10", "11"]],
    ],
    foraging: [
      ["12", ["14", "15"]],
      ["13", ["16", "17"]],
    ],
    mining: [
      ["18", ["20", "21"]],
      ["19", ["22", "23"]],
    ],
    combat: [
      ["24", ["26", "27"]],
      ["25", ["28", "29"]],
    ],
  };
  assert.deepEqual(
    Object.fromEntries(
      C.skills.map((skill) => [
        skill.id,
        skill.branches.map((branch) => [
          branch.id,
          branch.children.map((child) => child[0]),
        ]),
      ]),
    ),
    expected,
  );
  const ids = C.skills.flatMap((skill) =>
    skill.branches.flatMap((branch) => [
      branch.id,
      ...branch.children.map((child) => child[0]),
    ]),
  );
  assert.equal(new Set(ids).size, 30);
  assert.deepEqual(
    ids.map(Number).sort((a, b) => a - b),
    Array.from({ length: 30 }, (_, id) => id),
  );
  for (const [skill, branches] of Object.entries(expected)) {
    for (const [parent, children] of branches) {
      for (const child of children) {
        const value = C.normalize(choose(skill, parent, child));
        assert.deepEqual(value.professions[skill], {
          level5: parent,
          level10: child,
        });
        assert(C.hasProfession(value, parent));
        assert(C.hasProfession(value, child));
      }
    }
  }
});

test("Missing, old schema and corrupt values have explicit defaults", () => {
  const defaults = C.defaults();
  for (const value of [
    null,
    [],
    false,
    "old",
    {
      schemaVersion: 0,
      professions: { farming: { level5: "1", level10: "4" } },
      events: { bearKnowledge: true },
    },
    { schemaVersion: 2 },
    { professions: { farming: { level5: "1", level10: "4" } } },
  ]) {
    assert.deepEqual(C.normalize(value), defaults);
  }
  for (const skill of Object.values(defaults.professions)) {
    assert.deepEqual(skill, { level5: null, level10: null });
  }
  for (const [key, value] of Object.entries(defaults.events)) {
    assert.deepEqual(value, key === "fishingEvents" ? [] : false);
  }
  assert.deepEqual(C.normalize({ ...empty(), revision: 2.5 }).revision, 0);
  assert.equal(C.normalize({ ...empty(), revision: -1 }).revision, 0);
  assert.equal(C.normalize({ ...empty(), revision: 17 }).revision, 17);
  assert.deepEqual(
    C.normalize(choose("farming", "0", "4")).professions.farming,
    { level5: "0", level10: null },
  );
  assert.deepEqual(
    C.normalize(choose("farming", null, "4")).professions.farming,
    { level5: null, level10: null },
  );
  assert.deepEqual(
    C.normalize(choose("farming", "13", "16")).professions.farming,
    { level5: null, level10: null },
  );
  assert.deepEqual(C.normalize(choose("farming", 1, 4)).professions.farming, {
    level5: null,
    level10: null,
  });
  assert.deepEqual(
    C.normalize(choose("combat", "25", "99")).professions.combat,
    { level5: "25", level10: null },
  );
});

test("Changing or clearing the level-five parent clears incompatible level-ten", () => {
  const original = C.normalize(choose("farming", "1", "4"));
  const switched = C.selectProfession(original, "farming", 5, "0");
  assert.deepEqual(switched.professions.farming, {
    level5: "0",
    level10: null,
  });
  const chicken = C.selectProfession(switched, "farming", 10, "2");
  assert.deepEqual(chicken.professions.farming, { level5: "0", level10: "2" });
  assert.deepEqual(
    C.selectProfession(chicken, "farming", 5, "").professions.farming,
    { level5: null, level10: null },
  );
  assert.deepEqual(
    C.selectProfession(original, "farming", 10, "2").professions.farming,
    { level5: "1", level10: null },
  );
  assert.deepEqual(C.selectProfession(original, "unknown", 5, "0"), original);
  assert.deepEqual(C.selectProfession(original, "farming", 7, "0"), original);
  assert.deepEqual(original.professions.farming, { level5: "1", level10: "4" });
});

test("Farming derivation uses legal artisan, agriculturist and animal branches", () => {
  const artisan = C.derive(choose("farming", "1", "4"));
  assert.equal(artisan.farmingMode, "artisan");
  assert(artisan.tiller && artisan.artisan);
  assert(!artisan.rancher && !artisan.agriculturist);
  const agriculture = C.derive(choose("farming", "1", "5"));
  assert.equal(agriculture.farmingMode, "nonartisan");
  assert(agriculture.tiller && agriculture.agriculturist);
  assert(!agriculture.artisan);
  const chicken = C.derive(choose("farming", "0", "2"));
  assert(chicken.rancher && chicken.coopmaster);
  assert(!chicken.shepherd && !chicken.tiller && !chicken.artisan);
  assert.equal(chicken.farmingMode, "none");
  const sheep = C.derive(choose("farming", "0", "3"));
  assert(sheep.rancher && sheep.shepherd);
  assert(!sheep.coopmaster);
  const base = C.derive(choose("farming", "1", null));
  assert(base.tiller && !base.artisan && !base.agriculturist);
  assert.equal(base.farmingMode, "nonartisan");
});

test("Fishing and foraging flags preserve game branch identity", () => {
  assert.equal(C.derive(choose("fishing", "6", null)).fishingProfession, 1);
  assert.equal(C.derive(choose("fishing", "6", "8")).fishingProfession, 2);
  assert.equal(C.derive(choose("fishing", "6", "9")).fishingProfession, 1);
  assert.equal(C.derive(choose("fishing", "7", "11")).fishingProfession, 0);
  const botanist = C.derive(choose("foraging", "13", "16"));
  assert(botanist.gatherer && botanist.botanist && !botanist.tapper);
  const tapper = C.derive(choose("foraging", "12", "15"));
  assert(tapper.tapper && !tapper.gatherer && !tapper.botanist);
});

test("Independent simultaneous skill choices yield complete cross-domain flags", () => {
  const value = {
    ...empty(),
    professions: {
      farming: { level5: "1", level10: "5" },
      foraging: { level5: "12", level10: "15" },
      fishing: { level5: "6", level10: "8" },
      mining: { level5: "18", level10: "20" },
      combat: { level5: "25", level10: "29" },
    },
  };
  assert.deepEqual(C.derive(value), {
    farmingMode: "nonartisan",
    fishingProfession: 2,
    tiller: true,
    artisan: false,
    agriculturist: true,
    rancher: false,
    coopmaster: false,
    shepherd: false,
    gatherer: false,
    botanist: false,
    tapper: true,
    blacksmith: true,
    gemologist: false,
    assumptions: { coalPrice: 250, hayPrice: 50, dailyLuck: 0 },
  });
  assert(C.hasProfession(value, 29));
  assert(!C.hasProfession(value, 24));
  assert(C.derive(choose("mining", "19", "23")).gemologist);
  assert(!C.derive(choose("mining", "19", "23")).blacksmith);
  assert(C.derive(choose("mining", "18", "20")).blacksmith);
  assert(!C.derive(choose("mining", "18", "20")).gemologist);
  for (const [key, flag] of Object.entries(C.derive(C.defaults()))) {
    assert.deepEqual(
      flag,
      key === "farmingMode"
        ? "none"
        : key === "fishingProfession"
          ? 0
          : key === "assumptions"
            ? { coalPrice: 250, hayPrice: 50, dailyLuck: 0 }
            : false,
    );
  }
});

test("Unavailable Mod events are masked without changing original selection", () => {
  let selected = empty();
  for (const id of [
    "bearKnowledge",
    "susan",
    "rivera",
    "artifactGuide",
    "goldenCracker",
    "fish-1056732",
    "fish-5553210",
    "fish-69069247",
  ]) {
    selected = C.selectEvent(selected, id, true);
  }
  const before = JSON.parse(JSON.stringify(selected));
  const vanilla = C.effective(selected, []);
  const sve = C.effective(selected, ["SVE"]);
  const rsv = C.effective(selected, ["RSV"]);
  assert.deepEqual(selected, before);
  assert.deepEqual(C.effective(selected, ["SVE", "RSV"]), selected);
  assert(!vanilla.events.susan && !vanilla.events.rivera);
  assert.deepEqual(vanilla.events.fishingEvents, []);
  for (const id of ["bearKnowledge", "artifactGuide", "goldenCracker"]) {
    assert(vanilla.events[id]);
  }
  assert(sve.events.susan && !sve.events.rivera);
  assert.deepEqual(sve.events.fishingEvents, [
    "1056732",
    "5553210",
    "69069247",
  ]);
  assert(rsv.events.rivera && !rsv.events.susan);
  assert.deepEqual(rsv.events.fishingEvents, []);
  assert.deepEqual(
    C.selectEvent(selected, "fish-5553210", false).events.fishingEvents,
    ["1056732", "69069247"],
  );
  assert.deepEqual(C.selectEvent(selected, "unknown", true), selected);
  assert.deepEqual(
    C.normalize({
      ...empty(),
      events: {
        fishingEvents: ["unknown", "5553210", "5553210"],
        bearKnowledge: "true",
      },
    }).events.fishingEvents,
    ["5553210"],
  );
  assert(
    !C.normalize({
      ...empty(),
      events: { artifactGuide: 1, goldenCracker: "true" },
    }).events.artifactGuide,
  );
});

test("Book and cracker catalogue has explicit use semantics and defaults off", () => {
  const book = C.events.find((entry) => entry.id === "artifactGuide");
  const cracker = C.events.find((entry) => entry.id === "goldenCracker");
  assert(book.name.includes("已阅读"));
  assert(book.description.includes("×3"));
  assert(cracker.name.includes("已使用"));
  assert(cracker.description.includes("猪不适用"));
  assert(cracker.description.includes("并非只解锁获取资格"));
  assert.equal(C.defaults().events.artifactGuide, false);
  assert.equal(C.defaults().events.goldenCracker, false);
  const read = C.selectEvent(empty(), "artifactGuide", true);
  assert(read.events.artifactGuide && !read.events.goldenCracker);
  const used = C.selectEvent(empty(), "goldenCracker", true);
  assert(used.events.goldenCracker && !used.events.artifactGuide);
});

test("Shared numeric assumptions normalize independently without local-state migration", () => {
  assert.deepEqual(C.defaults().assumptions, {
    coalPrice: 250,
    hayPrice: 50,
    dailyLuck: 0,
  });
  const selected = choose("farming", "1", "4");
  selected.events = { artifactGuide: true };
  const extended = C.normalize(selected);
  assert.equal(extended.professions.farming.level10, "4");
  assert(extended.events.artifactGuide);
  assert.deepEqual(extended.assumptions, C.defaults().assumptions);
  for (const value of ["", null, false, "25", NaN, Infinity, -1]) {
    assert.equal(
      C.normalize({
        ...selected,
        assumptions: { coalPrice: value, hayPrice: 7.5, dailyLuck: 0.125 },
      }).assumptions.coalPrice,
      250,
    );
  }
  assert.deepEqual(
    C.normalize({
      ...selected,
      assumptions: { coalPrice: 0, hayPrice: 0, dailyLuck: -0.1 },
    }).assumptions,
    { coalPrice: 0, hayPrice: 0, dailyLuck: -0.1 },
  );
  for (const value of [-0.10001, 0.12501, "0", null]) {
    assert.equal(
      C.normalize({ ...selected, assumptions: { dailyLuck: value } })
        .assumptions.dailyLuck,
      0,
    );
  }
  assert.deepEqual(
    C.normalize({ ...selected, coal: 5, hayPrice: 9, luck: 0.1 }).assumptions,
    C.defaults().assumptions,
  );
  let next = C.selectAssumption(extended, "coalPrice", 12.5);
  next = C.selectAssumption(next, "hayPrice", 75);
  next = C.selectAssumption(next, "dailyLuck", 0.05);
  assert.deepEqual(C.derive(next).assumptions, {
    coalPrice: 12.5,
    hayPrice: 75,
    dailyLuck: 0.05,
  });
  assert.deepEqual(C.effective(next, []).assumptions, next.assumptions);
  for (const [id, value] of [
    ["unknown", 1],
    ["coalPrice", -2],
    ["hayPrice", null],
    ["dailyLuck", 1],
  ]) {
    assert.deepEqual(C.selectAssumption(next, id, value), next);
  }
  assert.deepEqual(extended.assumptions, C.defaults().assumptions);
  assert.equal(next.professions.farming.level10, "4");
  assert(next.events.artifactGuide);
});

const report = {
  scope:
    "Pure public condition contract, independent game profession IDs and " +
    "numeric assumption expectations; no browser claim.",
  passed,
};
const output =
  process.env.GUIDE_CHECK_OUTPUT ||
  path.resolve(__dirname, "../../.build/pc/validation");
fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(
  path.join(output, "global-conditions-model-check.json"),
  JSON.stringify(report, null, 2),
);
console.log(
  "PASS global condition contract: " +
    passed.length +
    " suites, 30 profession IDs, legal branches, defaults, effect flags and event masking.",
);
