// Synthetic coverage contracts only; never launch Chrome or record measured timings.
"use strict";
const assert = require("node:assert/strict");
const {
  buildSelection,
  navigationPlan,
  summarize,
  validateCoverage,
} = require("../helpers/performance-coverage.cjs");
function synthetic(selection, repetitions = 5) {
  const result = {
    methodology: {
      repetitions,
      diagnosticOnly: false,
      selectedKinds: selection.kinds,
      coldKind: selection.coldKind,
      selectedViewports: selection.viewports.map(
        (v) => `${v.width}x${v.height}`,
      ),
      selectedProtocols: selection.protocols,
    },
    runs: [],
  };
  for (const protocol of selection.protocols) {
    for (const viewport of selection.viewports) {
      for (const profile of ["vanilla", "modded", "modded_susan"]) {
        for (const kind of selection.kinds) {
          for (const operation of [
            kind === selection.coldKind ? "cold-entry" : "first-page-entry",
            "cached-return",
          ]) {
            for (let repetition = 1; repetition <= repetitions; repetition++) {
              result.runs.push({
                protocol,
                viewport: `${viewport.width}x${viewport.height}`,
                profile,
                kind,
                activeKind: kind,
                operation,
                repetition,
                milliseconds: [7, 1, 4, 10, 2][(repetition - 1) % 5],
                observedViewport: {
                  ...viewport,
                  devicePixelRatio: 1,
                  visualScale: 1,
                },
                mountedFrames: 2,
                allMountedFrameElements: 9,
                ...(operation === "cached-return"
                  ? {
                      fromKind: selection.kinds.find((other) => other !== kind),
                    }
                  : {}),
              });
            }
          }
        }
      }
    }
  }
  result.summaries = summarize(result);
  return result;
}
const full = synthetic(buildSelection({}));
assert.equal(validateCoverage(full).expectedGroups, 120);
assert.equal(full.runs.length, 600);
const narrow = synthetic(
  buildSelection({
    "performance-only": "true",
    width: "1366",
    kinds: "planting,processing",
  }),
);
const coverage = validateCoverage(narrow);
assert.equal(coverage.expectedGroups, 24);
assert.equal(coverage.sampleCount, 120);
assert.deepEqual(coverage.selectedKinds, ["planting", "processing"]);
const httpOnly = synthetic(
  buildSelection({
    "performance-only": "true",
    width: "1366",
    kinds: "planting,processing",
    protocols: "http",
  }),
);
assert.equal(validateCoverage(httpOnly).expectedGroups, 12);
assert.equal(httpOnly.runs.length, 60);
assert.deepEqual(httpOnly.methodology.selectedProtocols, ["http"]);
for (const args of [
  { protocols: "http" },
  { "performance-only": true, protocols: "ftp" },
  { "performance-only": true, protocols: "http,http" },
  { "performance-only": true, protocols: "" },
]) {
  assert.throws(() => buildSelection(args));
}
assert(
  narrow.summaries.every(
    (group) =>
      group.samples === 5 &&
      group.medianMilliseconds === 4 &&
      group.maxMilliseconds === 10 &&
      group.minMilliseconds === 1,
  ),
  "Original exact quantiles are untouched",
);
for (const args of [
  { width: "1366" },
  { kinds: "planting,processing" },
  { "performance-only": "true", width: "1600" },
  { "performance-only": "true", kinds: "planting" },
  { "performance-only": "true", kinds: "planting,planting" },
  { "performance-only": "true", kinds: "planting,unknown" },
]) {
  assert.throws(() => buildSelection(args));
}
const omitted = synthetic(
  buildSelection({
    "performance-only": true,
    width: "1366",
    kinds: "planting,processing",
  }),
);
omitted.runs.pop();
omitted.summaries = summarize(omitted);
assert.throws(() => validateCoverage(omitted));
const duplicate = structuredClone(narrow);
duplicate.runs[1].repetition = duplicate.runs[0].repetition;
assert.throws(() => validateCoverage(duplicate));
const extra = structuredClone(narrow);
extra.summaries[0].kind = "fish";
assert.throws(() => validateCoverage(extra));
const samePage = structuredClone(narrow);
samePage.runs.find((run) => run.operation === "cached-return").fromKind =
  "planting";
assert.throws(() => validateCoverage(samePage));
const scaled = structuredClone(narrow);
scaled.runs[0].observedViewport.devicePixelRatio = 2;
assert.throws(() => validateCoverage(scaled));
console.log(
  "PASS: synthetic full600/narrow120 coverage, exact group " +
    "identities/repetitions/quantiles, invalid scope, " +
    "missing/extra/duplicate samples, cache origin and DPR boundaries",
);

// Eight explicit affected identities keep all four-page setup steps in each selected context.
const retryGroups = [];
for (const protocol of ["file", "http"]) {
  for (const profile of ["modded", "modded_susan"]) {
    for (const operation of ["first-page-entry", "cached-return"]) {
      retryGroups.push({
        protocol,
        viewport: "1366x768",
        profile,
        kind: "fish",
        operation,
      });
    }
  }
}
const retryArgs = {
  "performance-only": true,
  width: "1366",
  kinds: "planting,processing,fish,animals",
  "measure-groups": "explicit.json",
};
const originalFourKinds = buildSelection({
  "performance-only": true,
  width: "1366",
  kinds: "planting,processing,fish,animals",
});
assert.equal(validateCoverage(synthetic(originalFourKinds)).expectedGroups, 48);
assert.equal(navigationPlan(originalFourKinds).length, 6);
assert(
  navigationPlan(originalFourKinds).every(
    (context) =>
      context.sequence.length === 8 &&
      context.sequence.every((step) => step.measured),
  ),
  "No selector retains the original 48-group navigation scope",
);
const retrySelection = buildSelection(retryArgs, [...retryGroups].reverse());
assert.deepEqual(
  retrySelection.measureGroups,
  retryGroups,
  "Input order does not change original navigation order",
);
function navigationSynthetic() {
  const plan = navigationPlan(retrySelection);
  const report = {
    methodology: {
      repetitions: 5,
      diagnosticOnly: false,
      selectedProtocols: retrySelection.protocols,
      selectedViewports: ["1366x768"],
      selectedKinds: retrySelection.kinds,
      coldKind: "planting",
      selectedMeasureGroups: retrySelection.measureGroups,
    },
    navigationExecution: { contexts: plan },
    navigationTrace: [],
    runs: [],
    preparations: [],
  };
  for (const context of plan) {
    for (let repetition = 1; repetition <= 5; repetition++) {
      for (const step of context.sequence) {
        const { sequence, ...contextIdentity } = context;
        const { measured, ...stepIdentity } = step;
        const identity = { ...contextIdentity, ...stepIdentity, repetition };
        report.navigationTrace.push({ ...identity, measured });
        const row = {
          ...identity,
          status: "passed",
          activeKind: step.kind,
          observedViewport: {
            width: 1366,
            height: 768,
            devicePixelRatio: 1,
            visualScale: 1,
          },
          mountedFrames: 2,
          allMountedFrameElements: 9,
          ...(step.operation === "cached-return"
            ? { cachedFrameIdentityVerified: true }
            : {}),
        };
        (measured ? report.runs : report.preparations).push({
          ...row,
          ...(measured
            ? { milliseconds: [7, 1, 4, 10, 2][repetition - 1] }
            : {}),
        });
      }
    }
  }
  report.summaries = summarize(report);
  return report;
}
const retry = navigationSynthetic();
const retryCoverage = validateCoverage(retry);
assert.equal(retryCoverage.expectedGroups, 8);
assert.equal(retryCoverage.sampleCount, 40);
assert.equal(retryCoverage.preparationCount, 120);
assert.equal(retryCoverage.selectedContexts, 4);
assert.deepEqual(
  retry.navigationExecution.contexts[0].sequence.map((step) => [
    step.kind,
    step.operation,
    step.measured,
  ]),
  [
    ["planting", "cold-entry", false],
    ["processing", "first-page-entry", false],
    ["fish", "first-page-entry", true],
    ["animals", "first-page-entry", false],
    ["planting", "cached-return", false],
    ["processing", "cached-return", false],
    ["fish", "cached-return", true],
    ["animals", "cached-return", false],
  ],
);
for (const groups of [
  [],
  [retryGroups[0], retryGroups[0]],
  [{ ...retryGroups[0], extra: "ignored" }],
  [{ ...retryGroups[0], profile: "unknown" }],
  [{ ...retryGroups[0], kind: "cooking" }],
  [{ ...retryGroups[0], operation: "cold-entry" }],
  [{ ...retryGroups[0], viewport: "1920x1080" }],
]) {
  assert.throws(() => buildSelection(retryArgs, groups));
}
for (const args of [
  { ...retryArgs, smoke: true },
  { ...retryArgs, repetitions: "1" },
  { ...retryArgs, "measure-groups": true },
  { ...retryArgs, "performance-only": false },
]) {
  assert.throws(() => buildSelection(args, retryGroups));
}
for (const mutate of [
  (report) => report.preparations.pop(),
  (report) => report.preparations.reverse(),
  (report) => report.runs.reverse(),
  (report) => {
    report.preparations[0].milliseconds = 1;
  },
  (report) => {
    report.preparations[0].status = "failed";
  },
  (report) => {
    report.preparations[0].activeKind = "fish";
  },
  (report) => {
    report.preparations[0].observedViewport.devicePixelRatio = 2;
  },
  (report) => {
    report.runs[0].profile = "vanilla";
  },
  (report) => {
    report.runs[0].milliseconds = NaN;
  },
  (report) => {
    report.runs[0].status = "failed";
  },
  (report) => {
    report.preparations.find(
      (row) => row.operation === "cached-return",
    ).cachedFrameIdentityVerified = false;
  },
  (report) => {
    report.runs.find((row) => row.operation === "cached-return").fromKind =
      "animals";
  },
  (report) => report.navigationExecution.contexts[0].sequence.reverse(),
  (report) => report.navigationTrace.reverse(),
  (report) => report.methodology.selectedMeasureGroups.reverse(),
  (report) => {
    report.methodology.repetitions = 1;
  },
  (report) => {
    report.summaries[0].medianMilliseconds = 1;
  },
]) {
  const report = structuredClone(retry);
  mutate(report);
  assert.throws(() => validateCoverage(report));
}
console.log(
  "PASS: exact navigation retry 8 groups/40 samples, original 120 " +
    "untimed preparations and 160-step trace, fixed " +
    "contexts/order/quantiles/cache identity, rejected invalid selector " +
    "and scope/preparation/timing mutations",
);

// The separate interaction entry is import-safe: no CLI parsing, directories,
// artifact access or Chrome launch happens when its pure contracts are required.
const interaction = require("../browser/interaction-performance.cjs");
const operationIds = [
  "planting-filter-restore",
  "processing-filter-restore",
  "sites-weather-recompute",
  "animal-building-restore",
  "processing-numeric-sort",
  "processing-device-detail-first",
  "processing-device-detail-reopen",
  "planting-profession-recompute",
  "processing-profession-recompute",
  "fish-profession-recompute",
  "animal-event-recompute",
];
assert.deepEqual(
  interaction.operations.map((op) => op.id),
  operationIds,
);
assert.deepEqual(
  interaction.operations.map((op) => op.kind),
  [
    "planting",
    "processing",
    "fish",
    "animals",
    "processing",
    "processing",
    "processing",
    "planting",
    "processing",
    "fish",
    "animals",
  ],
);
assert(
  interaction.operations.every(
    (op) => op.start && op.completion && op.stableIds,
  ),
);
assert.throws(() => interaction.selection("false"));
function interactionSynthetic(diagnostic = false, ids = null) {
  const selected = interaction.selection(diagnostic, ids);
  const plan = interaction.executionPlan(selected);
  const report = {
    methodology: {
      selection: selected,
      diagnosticOnly: diagnostic,
      operations: structuredClone(interaction.operations),
    },
    runs: [],
    preparations: [],
  };
  if (ids) {
    report.operationExecution = {
      measuredOperations: selected.operationIds,
      sequence: plan,
    };
  }
  for (const protocol of selected.protocols) {
    for (const profile of selected.profiles) {
      for (
        let repetition = 1;
        repetition <= selected.repetitions;
        repetition++
      ) {
        for (const step of plan) {
          const op = interaction.operations.find(
            (op) => op.id === step.operation,
          );
          const identity = {
            protocol,
            profile,
            viewport: "1366x768",
            kind: op.kind,
            operation: op.id,
            repetition,
            status: "passed",
          };
          (step.measured ? report.runs : report.preparations).push(
            step.measured
              ? {
                  ...identity,
                  milliseconds: [7, 1, 4, 10, 2][repetition - 1],
                  activeKind: op.kind,
                  observedViewport: {
                    width: 1366,
                    height: 768,
                    devicePixelRatio: 1,
                    visualScale: 1,
                  },
                }
              : identity,
          );
        }
      }
    }
  }
  report.summaries = interaction.summarize(report.runs);
  return report;
}
const interactionFull = interactionSynthetic();
const interactionCoverage = interaction.validateCoverage(interactionFull);
assert.equal(interactionCoverage.expectedGroups, 66);
assert.equal(interactionCoverage.sampleCount, 330);
assert.equal(interactionCoverage.failedSamples, 0);
assert.equal(interactionCoverage.diagnosticOnly, false);
assert(
  interactionFull.summaries.every(
    (group) =>
      group.samples === 5 &&
      group.medianMilliseconds === 4 &&
      group.maxMilliseconds === 10 &&
      group.minMilliseconds === 1,
  ),
);
const diagnostic = interactionSynthetic(true);
assert.equal(interaction.validateCoverage(diagnostic).expectedGroups, 11);
assert.equal(diagnostic.runs.length, 11);
assert.equal(interaction.validateCoverage(diagnostic).diagnosticOnly, true);
for (const mutation of [
  (report) => report.runs.pop(),
  (report) => {
    report.runs[1] = { ...report.runs[0] };
  },
  (report) => {
    report.runs[0].operation = "cached-return";
  },
  (report) => {
    report.runs[0].activeKind = "animals";
  },
  (report) => {
    report.runs[0].observedViewport.visualScale = 2;
  },
  (report) => {
    report.runs[0].milliseconds = NaN;
  },
  (report) => {
    report.methodology.operations[0].completion = "Only wait for two frames";
  },
  (report) => {
    report.methodology.selection.profiles.pop();
  },
  (report) => {
    report.methodology.selection.repetitions = 1;
  },
  (report) => {
    report.methodology.diagnosticOnly = true;
  },
]) {
  const report = structuredClone(interactionFull);
  mutation(report);
  report.summaries = interaction.summarize(report.runs);
  assert.throws(() => interaction.validateCoverage(report));
}
const failedInteraction = structuredClone(interactionFull);
Object.assign(failedInteraction.runs[0], {
  status: "failed",
  milliseconds: null,
});
failedInteraction.summaries = interaction.summarize(failedInteraction.runs);
const failedCoverage = interaction.validateCoverage(failedInteraction);
assert.equal(failedCoverage.status, "failed");
assert.equal(failedCoverage.sampleCount, 330);
assert.equal(failedCoverage.failedSamples, 1);
assert.equal(failedInteraction.summaries[0].samples, 5);
assert.equal(failedInteraction.summaries[0].failedSamples, 1);
assert.equal(failedInteraction.summaries[0].medianMilliseconds, null);
const hiddenFailure = structuredClone(failedInteraction);
hiddenFailure.runs.shift();
hiddenFailure.summaries = interaction.summarize(hiddenFailure.runs);
assert.throws(() => interaction.validateCoverage(hiddenFailure));
const changedSummary = structuredClone(interactionFull);
changedSummary.summaries[0].medianMilliseconds = 1;
assert.throws(() => interaction.validateCoverage(changedSummary));
assert.throws(() =>
  interaction.parseArgs(["--candidate", "index.html", "--width", "1920"]),
);
assert.throws(() =>
  interaction.parseArgs([
    "--candidate",
    "index.html",
    "--candidate",
    "index.html",
  ]),
);
console.log(
  "PASS: synthetic interaction 66/330 and diagnostic 11, fixed " +
    "operations/IDs/completions, exact quantiles, import safety, complete " +
    "failed attempts and rejected " +
    "omission/duplicate/method/scope/viewport/summary mutations",
);

const affectedIds = [
  "planting-filter-restore",
  "animal-building-restore",
  "processing-device-detail-first",
  "planting-profession-recompute",
  "animal-event-recompute",
];
const affected = interactionSynthetic(false, affectedIds);
const affectedCoverage = interaction.validateCoverage(affected);
assert.equal(affectedCoverage.expectedGroups, 30);
assert.equal(affectedCoverage.sampleCount, 150);
assert.equal(affectedCoverage.preparationCount, 180);
assert.equal(affectedCoverage.diagnosticOnly, false);
assert.deepEqual(affected.methodology.selection.operationIds, affectedIds);
assert.deepEqual(
  interaction.selection(false, [...affectedIds].reverse()).operationIds,
  affectedIds,
  "CLI choice preserves the registered execution order",
);
const reopenOnly = interactionSynthetic(false, [
  "processing-device-detail-reopen",
]);
assert.equal(interaction.validateCoverage(reopenOnly).sampleCount, 30);
assert(
  reopenOnly.operationExecution.sequence.some(
    (step) =>
      step.operation === "processing-device-detail-first" && !step.measured,
  ),
  "First opening remains untimed setup for the same iframe/row/dialog reopen contract",
);
for (const ids of [
  [],
  ["unknown"],
  [affectedIds[0], affectedIds[0]],
  [""],
  [" " + affectedIds[0]],
]) {
  assert.throws(() => interaction.selection(false, ids));
}
assert.throws(() => interaction.selection(true, affectedIds));
for (const mutation of [
  (report) => report.runs.pop(),
  (report) => report.preparations.pop(),
  (report) => report.preparations.reverse(),
  (report) => {
    report.preparations[0].milliseconds = 4;
  },
  (report) => {
    report.preparations[0].status = "skipped";
  },
  (report) => {
    report.runs[0].operation = "processing-device-detail-reopen";
  },
  (report) => {
    report.operationExecution.sequence[0].measured = false;
  },
  (report) => {
    report.methodology.selection.operationIds.reverse();
  },
  (report) => {
    report.methodology.selection.protocols = ["file"];
  },
  (report) => {
    report.methodology.selection.repetitions = 1;
  },
  (report) => {
    report.methodology.selection.profiles = ["vanilla"];
  },
]) {
  const report = structuredClone(affected);
  mutation(report);
  report.summaries = interaction.summarize(report.runs);
  assert.throws(() => interaction.validateCoverage(report));
}
const failedPreparation = structuredClone(affected);
failedPreparation.preparations[0].status = "failed";
assert.equal(interaction.validateCoverage(failedPreparation).status, "failed");
const explicitCli = [
  "--candidate",
  "index.html",
  "--output",
  "out",
  "--temp",
  "temp",
  "--playwright",
  "pw",
  "--chrome",
  "chrome",
];
assert.equal(
  interaction.parseArgs([...explicitCli, "--operations", affectedIds.join(",")])
    .operations,
  affectedIds.join(","),
);
for (const ids of [
  "unknown",
  affectedIds[0] + "," + affectedIds[0],
  affectedIds[0] + ",",
]) {
  assert.throws(() =>
    interaction.parseArgs([...explicitCli, "--operations", ids]),
  );
}
assert.throws(() =>
  interaction.parseArgs([
    ...explicitCli,
    "--operations",
    affectedIds.join(","),
    "--diagnostic",
    "true",
  ]),
);
console.log(
  "PASS: affected 30/150 exact coverage, original 180 untimed " +
    "predecessors, standalone reopen dependencies, explicit CLI and " +
    "rejected scope/order/preparation/failure omissions",
);

// Real Frame lookup only returns primitive IDs; fake surfaces throw if a locator
// or srcdoc preview is touched. No browser, Playwright or product input is used.
async function verifyFrameAccess() {
  const vm = require("node:vm");
  const access = require("../helpers/performance-frame-access.cjs");
  assert(
    access.FRAME_ACCESS_METHOD.includes(
      "no iframe ElementHandle or srcdoc preview",
    ),
  );
  function fakeFrame(id) {
    const state = { detached: false, evaluations: 0, animationFrames: 0 };
    const element =
      id === null
        ? null
        : {
            id,
            get srcdoc() {
              throw new Error("srcdoc preview is forbidden");
            },
          };
    const scope = vm.createContext({
      window: { frameElement: element },
      requestAnimationFrame: (callback) => {
        state.animationFrames++;
        callback();
      },
    });
    return {
      state,
      isDetached: () => state.detached,
      locator: () => assert.fail("Frame locator is forbidden"),
      evaluate: async (fn) => {
        state.evaluations++;
        return vm.runInContext("(" + fn.toString() + ")()", scope);
      },
    };
  }
  const main = fakeFrame(null);
  const first = fakeFrame("frame-modded-fish");
  const other = fakeFrame("frame-modded-animals");
  const nodes = new Map([["frame-modded-fish", { id: "frame-modded-fish" }]]);
  const scope = vm.createContext({
    document: { getElementById: (id) => nodes.get(id) },
  });
  let attached = [main, first, other];
  let frameEnumerations = 0;
  const page = {
    frames: () => {
      frameEnumerations++;
      return attached;
    },
    locator: () => assert.fail("Iframe locator is forbidden"),
    evaluate: async (fn, arg) =>
      vm.runInContext("(" + fn.toString() + ")", scope)(arg),
  };
  assert.equal(await access.frameForId(page, "frame-modded-fish"), first);
  const evaluations = first.state.evaluations;
  const enumerations = frameEnumerations;
  assert.equal(await access.frameForId(page, "frame-modded-fish"), first);
  assert.equal(
    first.state.evaluations,
    evaluations,
    "Cached Frame does not re-enumerate or serialize a DOM element",
  );
  assert.equal(frameEnumerations, enumerations);
  assert.equal(
    await access.frameForId({ frames: () => [other] }, "frame-modded-animals"),
    other,
    "Frame caches belong to each Page",
  );
  first.state.detached = true;
  const replacement = fakeFrame("frame-modded-fish");
  attached = [main, first, other, replacement];
  assert.equal(
    await access.frameForId(page, "frame-modded-fish"),
    replacement,
    "Detached Frame is not reused",
  );
  await assert.rejects(
    () => access.frameForId(page, "frame-modded-missing"),
    /no attached Playwright Frame/,
  );
  await access.twoAnimationFrames(replacement);
  assert.equal(
    replacement.state.animationFrames,
    2,
    "Completion retains exactly two animation frames",
  );
  assert.equal(await access.markCachedFrame(page, "frame-modded-fish"), "kept");
  assert.equal(
    await access.cachedFrameIdentity(page, "frame-modded-fish"),
    "kept",
  );
  nodes.set("frame-modded-fish", { id: "frame-modded-fish" });
  assert.equal(
    await access.cachedFrameIdentity(page, "frame-modded-fish"),
    undefined,
    "Replacing a node with the same ID does not preserve its marker",
  );
  await assert.rejects(
    () => access.markCachedFrame(page, "missing"),
    /Missing cached iframe/,
  );
  await assert.rejects(
    () => access.cachedFrameIdentity(page, "missing"),
    /Missing cached iframe/,
  );
  console.log(
    "PASS: primitive-ID real Frame lookup, per-page cache/detach " +
      "replacement, exactly two animation frames, marker identity detects " +
      "node replacement; iframe locators and srcdoc access forbidden",
  );
}
verifyFrameAccess().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
