// Explicit same-batch JSON reader for Node checks. No source-adjacent cache fallback.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const scenarios = ["vanilla", "modded"];
function readInputs(argv = process.argv.slice(2)) {
  const flags = {};
  for (let i = 0; i < argv.length; i += 2) {
    assert(
      ["--build-root", "--profile"].includes(argv[i]) &&
        argv[i + 1] &&
        !argv[i + 1].startsWith("--"),
      "Expected --build-root DIR [--profile SCENARIO]",
    );
    assert(!Object.hasOwn(flags, argv[i]), "Duplicate option");
    flags[argv[i]] = argv[i + 1];
  }
  assert(flags["--build-root"], "--build-root is required");
  const root = path.resolve(flags["--build-root"]);
  const selected = flags["--profile"] ? [flags["--profile"]] : scenarios;
  assert(
    selected.every((profile) => scenarios.includes(profile)),
    "Unknown scenario",
  );
  return selected.map((profile) => {
    const folder = path.join(root, profile, "work");
    const read = (name) =>
      JSON.parse(fs.readFileSync(path.join(folder, name), "utf8"));
    const bundle = read("profile-bundle.json");
    assert.equal(bundle.provenance.profile, profile);
    assert(
      !Object.hasOwn(bundle.provenance, "susanBonus"),
      "Events are explicit runtime conditions",
    );
    return { profile, folder, read, bundle };
  });
}
module.exports = { readInputs, scenarios };
