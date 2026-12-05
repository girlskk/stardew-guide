// Read the actual current delivery and compare its complete same-batch pages.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const WORK = path.resolve(__dirname, "../..");
const {
  readHandbook,
  extractTemplateHosts,
} = require("../helpers/read-handbook.cjs");
const {
  createArtifactJsonDecoder,
} = require("../helpers/decode-artifact-json.cjs");
const flags = {
  "--candidate": "candidate",
  "--build-root": "buildRoot",
  "--output": "output",
};
const options = {};
for (let i = 2; i < process.argv.length; i += 2) {
  const name = flags[process.argv[i]];
  assert(
    name &&
      process.argv[i + 1] &&
      !process.argv[i + 1].startsWith("--") &&
      !options[name],
    "Expected --candidate FILE --build-root DIR [--output FILE]",
  );
  options[name] = path.resolve(process.argv[i + 1]);
}
assert(options.candidate && options.buildRoot);
options.output ??= path.resolve(
  WORK,
  ".build/pc/validation/handbook-payload-validation.json",
);
const { source, rawPayload, profiles } = readHandbook(options.candidate);
const hosts = extractTemplateHosts(source);
const reader = fs.readFileSync(
  path.join(WORK, "web/pc/shell/page-reader.js"),
  "utf8",
);
assert.deepEqual(Object.keys(rawPayload).sort(), [
  "definitions",
  "pieces",
  "profiles",
]);
assert.equal(Object.keys(rawPayload.definitions).length, 6);
assert.equal(hosts.length, Object.keys(rawPayload.pieces).length);
assert.equal(new Set(hosts.map((host) => host.id)).size, hosts.length);
assert(
  source.replace(/\r\n/g, "\n").includes(reader.replace(/\r\n/g, "\n")),
  "Complete current reader is bound to candidate",
);
assert.deepEqual(Object.keys(profiles).sort(), ["modded", "vanilla"]);
function makeReader(values = hosts) {
  const nodes = values.map((host) => ({
    id: host.id,
    dataset: { guidePiece: host.kind },
    content: {
      children: [
        {
          tagName: "NOSCRIPT",
          hasAttribute: (name) => name === "data-guide-source",
          textContent: host.content,
        },
      ],
    },
  }));
  const document = {
    getElementById: (id) =>
      id === "app-payload" ? { textContent: JSON.stringify(rawPayload) } : null,
    querySelectorAll: (selector) =>
      nodes.filter((node) => selector === 'template[id="' + node.id + '"]'),
  };
  const context = vm.createContext({ window: {}, document, TextEncoder });
  vm.runInContext(reader, context);
  return context.window.readGuidePage;
}
const read = makeReader();
const pages = [];
const transports = [];
const decode = createArtifactJsonDecoder(rawPayload, hosts);
function assertVersionless(value, label) {
  if (value && typeof value === "object") {
    assert(!Object.hasOwn(value, "schemaVersion"), label);
    for (const child of Object.values(value)) {
      assertVersionless(child, label);
    }
  }
}

async function main() {
  for (const [scene, bundle] of Object.entries(profiles)) {
    const { assemblies, ...expected } = JSON.parse(
      fs.readFileSync(
        path.join(options.buildRoot, scene, "work/profile-bundle.json"),
        "utf8",
      ),
    );
    assert.deepEqual(bundle, expected, "Complete same-batch bundle " + scene);
    assert.deepEqual(
      Object.keys(assemblies).sort(),
      Object.keys(bundle.pages).sort(),
    );
    for (const [kind, page] of Object.entries(bundle.pages)) {
      assert.equal(read(kind, rawPayload.profiles[scene].inputs[kind]), page);
      for (const [, attributes, body] of page.matchAll(
        /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/g,
      )) {
        if (/(?:^|\s)type=["']application\/json["'](?:\s|$)/.test(attributes)) {
          assertVersionless(JSON.parse(body), `${scene}/${kind} ${attributes}`);
        }
      }
      pages.push({
        profile: scene,
        kind,
        htmlBytes: Buffer.byteLength(page),
        pieceReferences: rawPayload.definitions[kind].parts.length,
        inputSlots: Object.keys(rawPayload.profiles[scene].inputs[kind].values)
          .length,
      });
    }
    for (const kind of ["cooking", "combat"]) {
      const decoded = await decode(bundle.pages[kind], {
        kind,
        id: kind + "-data",
        format: "stardew-" + kind + "-data-gzip",
      });
      assertVersionless(decoded.data, `${scene}/${kind} decoded facts`);
      assert.deepEqual(
        decoded.data,
        JSON.parse(
          fs.readFileSync(
            path.join(options.buildRoot, scene, "work", kind + "-data.json"),
            "utf8",
          ),
        ),
        "Complete same-batch decoded " + kind + " facts " + scene,
      );
      transports.push({
        profile: scene,
        kind,
        format: decoded.format,
        carrierBytes: decoded.carrierBytes,
        decodedBytes: decoded.decodedBytes,
        nativeDecompressionStream: true,
        completeSameBatchInput: true,
      });
    }
  }
  const descriptor = rawPayload.profiles.vanilla.inputs.animals;
  const id = rawPayload.definitions.animals.parts.find((part) => part.ref).ref;
  const target = hosts.find((host) => host.id === id);
  const negatives = [
    () =>
      makeReader(hosts.filter((host) => host.id !== id))("animals", descriptor),
    () => makeReader([...hosts, target])("animals", descriptor),
    () =>
      makeReader(
        hosts.map((host) =>
          host.id === id ? { ...host, kind: "invalid" } : host,
        ),
      )("animals", descriptor),
    () =>
      makeReader(
        hosts.map((host) =>
          host.id === id ? { ...host, content: host.content + "bad" } : host,
        ),
      )("animals", descriptor),
    () =>
      read("animals", {
        ...descriptor,
        values: {
          ...descriptor.values,
          [Object.keys(descriptor.values)[0]]: "guide-piece-999999",
        },
      }),
    () => read("animals", { ...descriptor, values: {} }),
    () => read("animals", { ...descriptor, bytes: descriptor.bytes + 1 }),
    () => read("animals", { ...descriptor, bytes: -1 }),
    () => read("old page source"),
    () => read({ encoding: "gzip-base64", data: "old", bytes: 1 }),
  ];
  for (const fail of negatives) {
    assert.throws(fail);
  }
  const counts = Object.fromEntries(
    ["literal", "script", "style", "data", "markup", "text"].map((kind) => [
      kind,
      Object.values(rawPayload.pieces).filter((piece) => piece.kind === kind)
        .length,
    ]),
  );
  const refs =
    Object.values(rawPayload.definitions).reduce(
      (total, page) => total + page.parts.filter((part) => part.ref).length,
      0,
    ) +
    Object.values(rawPayload.profiles)
      .flatMap((profile) => Object.values(profile.inputs))
      .reduce((total, page) => total + Object.keys(page.values).length, 0);
  assert(refs > hosts.length, "Current declared fragments are reused");
  const initial = source.slice(0, source.indexOf('<script id="app-script">'));
  const initialHosts = extractTemplateHosts(initial);
  const defaultRefs = new Set([
    ...rawPayload.definitions.planting.parts
      .filter((part) => part.ref)
      .map((part) => part.ref),
    ...Object.values(rawPayload.profiles.vanilla.inputs.planting.values),
  ]);
  assert.deepEqual(
    new Set(initialHosts.map((host) => host.id)),
    defaultRefs,
    "Only the default page dependencies are parsed before bootstrap",
  );
  const report = {
    input: options.candidate,
    buildRoot: options.buildRoot,
    status: "passed",
    checkedAt: new Date().toISOString(),
    bytes: Buffer.byteLength(source),
    pages,
    transports,
    plainTemplates: hosts.length,
    pieceKinds: counts,
    pieceReferences: refs,
    initialTemplates: initialHosts.length,
    negativeCases: negatives.length,
    passed: pages.length + negatives.length + transports.length,
    scope:
      "All 12 current page source bytes and complete same-batch bundles; " +
      "strict independent outer reader; actual artifact shared UMD decoder " +
      "with native Node DecompressionStream preserves all cooking/combat " +
      "facts; actual Chrome verified separately",
  };
  fs.mkdirSync(path.dirname(options.output), { recursive: true });
  fs.writeFileSync(options.output, JSON.stringify(report, null, 2));
  console.log(
    "PASS: 12 complete page sources match same-batch bundles; explicit shared pool; " +
      negatives.length +
      " malformed reader cases rejected",
  );
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
