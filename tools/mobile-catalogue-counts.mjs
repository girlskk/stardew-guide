import { build } from "esbuild";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { compileFunction } from "node:vm";

export async function writeCatalogueCounts(root) {
  const output = path.join(root, ".build/mobile/inputs/current/data");
  const temporary = path.join(root, ".build/mobile/inputs/tmp");
  const source = path.join(root, "tools/mobile-catalogue-counts.ts");
  const { outputFiles } = await build({
    entryPoints: [source],
    bundle: true,
    platform: "node",
    format: "cjs",
    write: false,
  });
  const module = { exports: {} };
  const initialize = compileFunction(
    outputFiles[0].text,
    ["require", "module", "exports"],
    { filename: source },
  );
  initialize(createRequire(import.meta.url), module, module.exports);
  const generated = module.exports.buildCatalogueCounts(root);
  await mkdir(output, { recursive: true });
  await mkdir(temporary, { recursive: true });
  const staged = path.join(temporary, `catalogue-counts-${randomUUID()}.json`);
  await writeFile(staged, JSON.stringify(generated), { flag: "wx" });
  await rename(staged, path.join(output, "catalogue-counts.json"));
}
