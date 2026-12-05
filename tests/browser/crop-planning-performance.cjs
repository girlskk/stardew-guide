/* Actual-artifact crop planning/catalogue navigation before and after this batch.
 * Reuses P0 timing and coverage; raw samples and browser directories are temporary.
 * --existing-raw summarizes an already completed same-batch measurement without rerunning it.
 */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { validateCoverage } = require("../helpers/performance-coverage.cjs");
const args = Object.fromEntries(
  process.argv.slice(2).reduce((all, item, i, items) => {
    if (item.startsWith("--")) {
      all.push([item.slice(2), items[i + 1]]);
    }
    return all;
  }, []),
);
for (const key of [
  "phase",
  "candidate",
  "output",
  "temporary-root",
  "playwright",
  "chrome",
]) {
  assert.equal(typeof args[key], "string", "--" + key + " required");
}
assert(["before", "after"].includes(args.phase), "phase is before or after");
const candidate = path.resolve(args.candidate);
const output = path.resolve(args.output);
const temporary = path.resolve(args["temporary-root"]);
const rawOutput = path.join(temporary, "raw-" + args.phase);
fs.mkdirSync(output, { recursive: true });
const childArgs = [
  path.join(__dirname, "p0-baseline.cjs"),
  "--candidate",
  candidate,
  "--output",
  rawOutput,
  "--temporary-root",
  path.join(temporary, "chrome-" + args.phase),
  "--playwright",
  path.resolve(args.playwright),
  "--chrome",
  path.resolve(args.chrome),
  "--batch",
  "crop-planning-" + args.phase,
  "--performance-only",
  "--width",
  "1366",
  "--kinds",
  "planting,processing",
  "--repetitions",
  "5",
];
let exitCode = 0;
let elapsedMilliseconds;
if (!args["existing-raw"]) {
  const started = Date.now();
  const child = spawnSync(process.execPath, childArgs, { stdio: "inherit" });
  exitCode = child.status;
  elapsedMilliseconds = Date.now() - started;
  assert.equal(child.error, undefined, "P0 starts successfully");
}
const rawPath = args["existing-raw"]
  ? path.resolve(args["existing-raw"])
  : path.join(rawOutput, "chrome-baseline.json");
const raw = JSON.parse(fs.readFileSync(rawPath, "utf8"));
assert.equal(raw.batch, "crop-planning-" + args.phase, "same batch and phase");
assert.equal(
  path.resolve(raw.artifact.path),
  candidate,
  "same measured candidate",
);
assert.deepEqual(raw.methodology.selectedKinds, ["planting", "processing"]);
assert.deepEqual(raw.methodology.selectedProtocols, ["file", "http"]);
assert.deepEqual(raw.methodology.selectedViewports, ["1366x768"]);
assert.equal(raw.methodology.repetitions, 5);
assert.equal(raw.methodology.diagnosticOnly, false);
assert.deepEqual(
  validateCoverage(raw),
  raw.performanceCoverage,
  "complete retained P0 raw coverage",
);
const { runs, screenshots, ...report } = raw;
report.execution = {
  source: args["existing-raw"]
    ? "Previously completed same-batch P0 measurement; this invocation only summarizes it."
    : "P0 child process invoked by this wrapper.",
  startedAt: raw.startedAt,
  finishedAt: raw.finishedAt,
  elapsedMilliseconds:
    elapsedMilliseconds ??
    Date.parse(raw.finishedAt) - Date.parse(raw.startedAt),
  command: { executable: process.execPath, args: childArgs },
  exitCode,
};
report.scope =
  "Actual explicit crop planning deep link, crop planning and crop " +
  "processing catalogue first/cached navigation; three profiles, " +
  "file/HTTP, PC 1366x768, five repetitions. The accepted product moves " +
  "the catalogue to its own processing module; the page kind, timing " +
  "boundaries and coverage remain the same.";
report.navigation = {
  planting: { domain: "crops", view: "planting" },
  processing:
    args.phase === "before"
      ? { domain: "crops", view: "processing" }
      : { domain: "processing", view: "crops" },
  change:
    "The processing catalogue moves from the crop menu to the dedicated " +
    "processing menu. Both phases use the actual domain and submenu " +
    "buttons; no source overlay or former-route recovery is used.",
};
report.retention =
  "Retain this compact summary and its before/after counterpart until " +
  "the next related accepted crop planning/catalogue navigation batch " +
  "replaces the pair. Raw samples and browser directories under the " +
  "declared temporary root are cleanup inputs.";
report.budget = {
  source: "tests/performance/navigation-budget.json",
  minimumSamples: 5,
  medianLimit: "baseline median + max(50 ms, 25% of baseline median)",
  maximumLimit: "baseline maximum + max(100 ms, 50% of baseline maximum)",
  onExceed:
    "Investigate measurement conditions and repeat only the affected group " +
    "once; retain failures and do not weaken thresholds.",
};
if (args.phase === "after") {
  const baseline = JSON.parse(
    fs.readFileSync(
      path.join(output, "crop-planning-performance-before.json"),
      "utf8",
    ),
  );
  const key = (row) =>
    [row.protocol, row.viewport, row.profile, row.kind, row.operation].join(
      "|",
    );
  const before = new Map(baseline.summaries.map((row) => [key(row), row]));
  assert.deepEqual(
    report.environment,
    baseline.environment,
    "same complete measurement environment",
  );
  assert.deepEqual(
    report.methodology,
    baseline.methodology,
    "same measurement timing, conditions and selected coverage",
  );
  assert.equal(
    before.size,
    report.summaries.length,
    "same complete selected coverage",
  );
  report.comparison = {
    before: {
      batch: baseline.batch,
      startedAt: baseline.startedAt,
      artifact: baseline.artifact,
    },
    sameEnvironment: true,
    sameMethodology: true,
    navigationTargetChanged: true,
    groups: report.summaries.map((row) => {
      const old = before.get(key(row));
      assert(old, "baseline group exists");
      const medianLimit =
        old.medianMilliseconds + Math.max(50, old.medianMilliseconds * 0.25);
      const maximumLimit =
        old.maxMilliseconds + Math.max(100, old.maxMilliseconds * 0.5);
      return {
        identity: key(row),
        beforeMedianMilliseconds: old.medianMilliseconds,
        afterMedianMilliseconds: row.medianMilliseconds,
        medianLimitMilliseconds: medianLimit,
        beforeMaximumMilliseconds: old.maxMilliseconds,
        afterMaximumMilliseconds: row.maxMilliseconds,
        maximumLimitMilliseconds: maximumLimit,
        passed:
          row.medianMilliseconds <= medianLimit &&
          row.maxMilliseconds <= maximumLimit,
      };
    }),
  };
  report.comparison.failedGroups = report.comparison.groups.filter(
    (row) => !row.passed,
  ).length;
}
const filename = path.join(
  output,
  "crop-planning-performance-" + args.phase + ".json",
);
fs.writeFileSync(filename, JSON.stringify(report, null, 2) + "\n");
console.log(
  JSON.stringify({
    phase: args.phase,
    status: report.status,
    coverage: report.performanceCoverage,
    elapsedMilliseconds: report.execution.elapsedMilliseconds,
    failedBudgetGroups: report.comparison?.failedGroups || 0,
    output: filename,
  }),
);
if (
  exitCode !== 0 ||
  report.status !== "baseline-recorded" ||
  report.comparison?.failedGroups
) {
  process.exitCode = 1;
}
