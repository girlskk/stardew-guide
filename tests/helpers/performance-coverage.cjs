// Pure performance selection and coverage contracts; no browser, files or timers.
"use strict";
const assert = require("node:assert/strict");
const KINDS = ["planting", "processing", "fish", "animals", "cooking"];
const VIEWPORTS = [
  { width: 1366, height: 768 },
  { width: 1920, height: 1080 },
];
const SCENARIOS = ["vanilla", "modded", "modded_susan"];
const GROUP_FIELDS = ["protocol", "viewport", "profile", "kind", "operation"];
const groupKey = (group) => GROUP_FIELDS.map((field) => group[field]).join("|");
function buildSelection(args, measureGroups) {
  const performanceOnly =
    args["performance-only"] === true || args["performance-only"] === "true";
  if (
    args.width !== undefined ||
    args.kinds !== undefined ||
    args.protocols !== undefined ||
    args["measure-groups"] !== undefined
  ) {
    assert(
      performanceOnly,
      "--width/--kinds/--protocols/--measure-groups require --performance-only",
    );
  }
  const widths =
    args.width === undefined
      ? args.smoke
        ? [1366]
        : VIEWPORTS.map((view) => view.width)
      : [Number(args.width)];
  assert(
    widths.every((width) => VIEWPORTS.some((view) => view.width === width)),
    "--width must be 1366 or 1920",
  );
  const kinds =
    args.kinds === undefined
      ? KINDS.slice()
      : String(args.kinds)
          .split(",")
          .map((kind) => kind.trim());
  assert(
    kinds.length >= 2 &&
      kinds.every((kind) => KINDS.includes(kind)) &&
      new Set(kinds).size === kinds.length,
    "--kinds must contain at least two distinct known page IDs",
  );
  const protocols =
    args.protocols === undefined
      ? args.smoke
        ? ["file"]
        : ["file", "http"]
      : String(args.protocols)
          .split(",")
          .map((protocol) => protocol.trim());
  assert(
    protocols.length &&
      protocols.every((protocol) => ["file", "http"].includes(protocol)) &&
      new Set(protocols).size === protocols.length,
    "--protocols must select distinct file/http entries",
  );
  const selection = {
    protocols,
    viewports: VIEWPORTS.filter((view) => widths.includes(view.width)),
    kinds,
    coldKind: kinds[0],
  };
  if (args["measure-groups"] !== undefined) {
    assert.equal(
      typeof args["measure-groups"],
      "string",
      "--measure-groups requires a JSON file",
    );
    assert(
      args["measure-groups"].trim(),
      "--measure-groups requires a JSON file",
    );
    assert(
      !args.smoke,
      "Explicit measured groups cannot use diagnostic smoke mode",
    );
    assert.equal(
      Number(args.repetitions || 5),
      5,
      "Explicit measured groups retain five repetitions",
    );
    selection.measureGroups = validateMeasureGroups(measureGroups, selection);
  } else {
    assert.equal(
      measureGroups,
      undefined,
      "Measured groups require the explicit CLI option",
    );
  }
  return selection;
}
function validateMeasureGroups(groups, selection) {
  assert(
    Array.isArray(groups) && groups.length,
    "Measured groups must be a nonempty JSON array",
  );
  const allowed = navigationPlan(selection).flatMap((context) =>
    context.sequence.map((step) => ({
      ...Object.fromEntries(
        GROUP_FIELDS.slice(0, 3).map((field) => [field, context[field]]),
      ),
      kind: step.kind,
      operation: step.operation,
    })),
  );
  const allowedKeys = new Set(allowed.map(groupKey));
  const requested = new Set();
  for (const group of groups) {
    assert(
      group &&
        typeof group === "object" &&
        !Array.isArray(group) &&
        Object.keys(group).length === GROUP_FIELDS.length &&
        GROUP_FIELDS.every(
          (field) =>
            Object.hasOwn(group, field) && typeof group[field] === "string",
        ),
      "Each measured group has exactly protocol/viewport/profile/kind/operation string fields",
    );
    const key = groupKey(group);
    assert(
      allowedKeys.has(key),
      "Measured group belongs to the declared navigation scope",
    );
    assert(!requested.has(key), "Measured group identities are unique");
    requested.add(key);
  }
  return allowed.filter((group) => requested.has(groupKey(group)));
}
// Full preparation order is unchanged even when only some steps are timed.
function navigationPlan(selection) {
  const selected = selection.measureGroups
    ? new Set(selection.measureGroups.map(groupKey))
    : null;
  const contexts = [];
  for (const protocol of selection.protocols) {
    for (const view of selection.viewports) {
      for (const profile of SCENARIOS) {
        const identity = {
          protocol,
          viewport: `${view.width}x${view.height}`,
          profile,
        };
        const sequence = [];
        for (const kind of selection.kinds) {
          sequence.push({
            kind,
            operation:
              kind === selection.coldKind ? "cold-entry" : "first-page-entry",
          });
        }
        let fromKind = selection.kinds.at(-1);
        for (const kind of selection.kinds) {
          sequence.push({ kind, operation: "cached-return", fromKind });
          fromKind = kind;
        }
        for (const step of sequence) {
          step.measured =
            selected === null ||
            selected.has(groupKey({ ...identity, ...step }));
        }
        if (sequence.some((step) => step.measured)) {
          contexts.push({ ...identity, sequence });
        }
      }
    }
  }
  return contexts;
}
function summarize(result) {
  const groups = new Map();
  for (const run of result.runs) {
    // The first P0 capture stored the measured dimensions in the identity field.
    // Recover its exact identity from the measured dimensions; timings are untouched.
    if (typeof run.viewport === "object") {
      run.observedViewport = run.viewport;
      run.viewport = `${run.viewport.width}x${run.viewport.height}`;
    }
    const key = [
      run.protocol,
      run.viewport,
      run.profile,
      run.kind,
      run.operation,
    ].join("|");
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key).push(run);
  }
  return [...groups.values()].map((runs) => {
    const values = runs.map((r) => r.milliseconds).sort((a, b) => a - b);
    const base = runs[0];
    return {
      protocol: base.protocol,
      viewport: base.viewport,
      profile: base.profile,
      kind: base.kind,
      operation: base.operation,
      samples: values.length,
      medianMilliseconds:
        values.length % 2
          ? values[(values.length - 1) / 2]
          : (values[values.length / 2 - 1] + values[values.length / 2]) / 2,
      maxMilliseconds: Math.max(...values),
      minMilliseconds: Math.min(...values),
      maxMountedFrames: Math.max(...runs.map((r) => r.mountedFrames)),
      maxAllMountedFrameElements: Math.max(
        ...runs.map((r) => r.allMountedFrameElements),
      ),
    };
  });
}
function validateCoverage(result) {
  const method = result.methodology;
  const protocols =
    method.selectedProtocols ||
    (method.diagnosticOnly ? ["file"] : ["file", "http"]);
  const viewports =
    method.selectedViewports ||
    (method.diagnosticOnly ? ["1366x768"] : ["1366x768", "1920x1080"]);
  const kinds = method.selectedKinds || KINDS;
  const coldKind = method.coldKind || kinds[0];
  assert(
    protocols.length &&
      protocols.every((protocol) => ["file", "http"].includes(protocol)) &&
      new Set(protocols).size === protocols.length,
    "known unique protocols",
  );
  assert(
    viewports.length &&
      viewports.every((viewport) =>
        VIEWPORTS.some((view) => `${view.width}x${view.height}` === viewport),
      ) &&
      new Set(viewports).size === viewports.length,
    "known unique viewports",
  );
  assert(
    kinds.length >= 2 &&
      kinds.every((kind) => KINDS.includes(kind)) &&
      new Set(kinds).size === kinds.length,
    "known unique selected kinds",
  );
  assert.equal(coldKind, kinds[0], "cold page is the first declared kind");
  assert(
    Number.isInteger(method.repetitions) && method.repetitions > 0,
    "positive repetition count",
  );
  const expected = new Set();
  for (const protocol of protocols) {
    for (const viewport of viewports) {
      for (const profile of SCENARIOS) {
        for (const kind of kinds) {
          expected.add(
            [
              protocol,
              viewport,
              profile,
              kind,
              kind === coldKind ? "cold-entry" : "first-page-entry",
            ].join("|"),
          );
          expected.add(
            [protocol, viewport, profile, kind, "cached-return"].join("|"),
          );
        }
      }
    }
  }
  let plan = null;
  if (Object.hasOwn(method, "selectedMeasureGroups")) {
    assert.equal(
      method.diagnosticOnly,
      false,
      "Explicit group measurements are not diagnostics",
    );
    assert.equal(
      method.repetitions,
      5,
      "Explicit group measurements retain five repetitions",
    );
    const selection = buildSelection(
      {
        "performance-only": true,
        "measure-groups": "declared.json",
        kinds: kinds.join(","),
        protocols: protocols.join(","),
      },
      method.selectedMeasureGroups,
    );
    selection.viewports = viewports.map((value) =>
      VIEWPORTS.find((view) => `${view.width}x${view.height}` === value),
    );
    selection.measureGroups = validateMeasureGroups(
      method.selectedMeasureGroups,
      { ...selection, measureGroups: undefined },
    );
    assert.deepEqual(
      method.selectedMeasureGroups,
      selection.measureGroups,
      "Measured identities use the original navigation order",
    );
    plan = navigationPlan(selection);
    assert.deepEqual(
      result.navigationExecution,
      { contexts: plan },
      "The original full navigation preparation sequence is declared exactly",
    );
    expected.clear();
    for (const group of selection.measureGroups) {
      expected.add(groupKey(group));
    }
  }
  const groupKeys = result.summaries.map((group) =>
    [
      group.protocol,
      group.viewport,
      group.profile,
      group.kind,
      group.operation,
    ].join("|"),
  );
  assert.equal(
    groupKeys.length,
    expected.size,
    "all selected protocol/viewport/scenario/page operations recorded",
  );
  assert.equal(
    new Set(groupKeys).size,
    expected.size,
    "performance group identities are unique",
  );
  assert(
    groupKeys.every((key) => expected.has(key)),
    "only declared performance groups are recorded",
  );
  assert(
    result.summaries.every((group) => group.samples === method.repetitions),
    "every group has the selected repetition count",
  );
  assert.equal(
    result.runs.length,
    expected.size * method.repetitions,
    "all actual samples recorded",
  );
  const repetitions = new Map();
  for (const run of result.runs) {
    const key = [
      run.protocol,
      run.viewport,
      run.profile,
      run.kind,
      run.operation,
    ].join("|");
    assert(expected.has(key), "sample belongs to declared coverage");
    assert.equal(
      run.activeKind,
      run.kind,
      "observed active frame matches requested page",
    );
    assert.equal(
      `${run.observedViewport.width}x${run.observedViewport.height}`,
      run.viewport,
      "actual viewport matches declared viewport",
    );
    assert.equal(run.observedViewport.devicePixelRatio, 1, "fixed DPR");
    assert.equal(run.observedViewport.visualScale, 1, "fixed page scale");
    assert(
      Number.isFinite(run.milliseconds) && run.milliseconds > 0,
      "valid elapsed time",
    );
    assert(
      Number.isInteger(run.repetition) &&
        run.repetition >= 1 &&
        run.repetition <= method.repetitions,
      "valid sample repetition",
    );
    if (!repetitions.has(key)) {
      repetitions.set(key, new Set());
    }
    assert(
      !repetitions.get(key).has(run.repetition),
      "each group has one sample per repetition",
    );
    repetitions.get(key).add(run.repetition);
    if (run.operation === "cached-return" && run.fromKind !== undefined) {
      assert(
        run.fromKind !== run.kind && kinds.includes(run.fromKind),
        "cached return starts from another selected kind",
      );
    }
  }
  if (plan) {
    const expectedRuns = [];
    const expectedPreparations = [];
    const expectedTrace = [];
    for (const context of plan) {
      for (let repetition = 1; repetition <= method.repetitions; repetition++) {
        for (const step of context.sequence) {
          const identity = {
            protocol: context.protocol,
            viewport: context.viewport,
            profile: context.profile,
            kind: step.kind,
            operation: step.operation,
            repetition,
            ...(step.fromKind ? { fromKind: step.fromKind } : {}),
          };
          (step.measured ? expectedRuns : expectedPreparations).push(identity);
          expectedTrace.push({ ...identity, measured: step.measured });
        }
      }
    }
    const identity = (row) => ({
      ...Object.fromEntries(GROUP_FIELDS.map((field) => [field, row[field]])),
      repetition: row.repetition,
      ...(row.fromKind !== undefined ? { fromKind: row.fromKind } : {}),
    });
    assert.deepEqual(
      result.runs.map(identity),
      expectedRuns,
      "Measured samples preserve exact original context/repetition/navigation order",
    );
    assert(
      Array.isArray(result.preparations),
      "Untimed original preparations are recorded",
    );
    assert.deepEqual(
      result.preparations.map(identity),
      expectedPreparations,
      "Every unmeasured navigation remains in its original order",
    );
    assert.deepEqual(
      result.navigationTrace,
      expectedTrace,
      "Actual measured and untimed navigation steps retain the complete original interleaving",
    );
    for (const row of [...result.runs, ...result.preparations]) {
      assert.equal(
        row.status,
        "passed",
        "Every measured step and preparation completed",
      );
      assert.equal(
        row.activeKind,
        row.kind,
        "Preparation observed the requested page",
      );
      assert.equal(
        `${row.observedViewport.width}x${row.observedViewport.height}`,
        row.viewport,
        "Preparation viewport matches",
      );
      assert.equal(
        row.observedViewport.devicePixelRatio,
        1,
        "Preparation fixed DPR",
      );
      assert.equal(
        row.observedViewport.visualScale,
        1,
        "Preparation fixed page scale",
      );
      if (row.operation === "cached-return") {
        assert.equal(
          row.cachedFrameIdentityVerified,
          true,
          "Every cached navigation verifies the same iframe identity",
        );
      }
    }
    assert(
      result.preparations.every((row) => !Object.hasOwn(row, "milliseconds")),
      "Preparations are never timed samples",
    );
    assert.deepEqual(
      result.summaries,
      summarize(result),
      "Summaries are the exact measured sample quantiles",
    );
  }
  return {
    status: "passed",
    expectedGroups: expected.size,
    samplesPerGroup: method.repetitions,
    sampleCount: result.runs.length,
    selectedProtocols: protocols,
    selectedViewports: viewports,
    selectedKinds: kinds,
    ...(plan
      ? {
          preparationCount: result.preparations.length,
          selectedContexts: plan.length,
        }
      : {}),
  };
}
module.exports = {
  buildSelection,
  navigationPlan,
  summarize,
  validateCoverage,
};
