/* Project the existing pure page descriptors into the handbook's compact catalogue. */
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createApplications } = require("./page_applications.cjs");

const build = process.argv[2];
const source = process.argv[3];
assert(build && source, "Explicit build and source directories required");
const resources = Object.fromEntries(
  [
    "web/pc/features/items/directory.js",
    "web/pc/features/catalogue/model.js",
  ].map((id) => [id, fs.readFileSync(path.join(source, id), "utf8")]),
);
const profiles = {};
for (const profile of ["vanilla", "modded"]) {
  const bundle = JSON.parse(
    fs.readFileSync(
      path.join(build, profile, "work/profile-bundle.json"),
      "utf8",
    ),
  );
  const { current, Descriptor, applications, cooking } = createApplications(
    bundle,
    { resources },
  );
  assert.equal(cooking.profile, profile);
  try {
    const directory = current.load("web/pc/features/items/directory.js");
    const input = current.load("web/pc/contracts/effective-input.js");
    const model = current.load("web/pc/features/catalogue/model.js");
    const { professions, ...providers } = applications;
    const claims = Object.values(providers).flatMap((app) => app.entries());
    claims.push(
      ...Descriptor.enumerate(
        professions.entries().map(({ id }) => ({ kind: "profession", id })),
        professions.describe,
      ),
    );
    const descriptors = directory.combine(claims);
    const sources = (
      profile === "vanilla" ? ["V"] : ["V", ...input.packIds, "OTHER"]
    ).map((id) => ({ id, label: input.sourceLabel(id) }));
    profiles[profile] = model.pack(model.prepare({ descriptors, sources }));
    assert.deepEqual(
      model.pack(model.prepare({ packedRows: profiles[profile], sources })),
      profiles[profile],
    );
  } finally {
    for (const app of Object.values(applications)) {
      app.dispose?.();
    }
  }
}
process.stdout.write(JSON.stringify({ profiles }));
