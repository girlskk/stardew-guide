import { randomUUID } from "node:crypto";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { compileFunction } from "node:vm";
import { build } from "esbuild";

export async function prepareMobileData(root) {
  const output = path.join(root, ".build/mobile/inputs/current/data");
  const temporary = path.join(root, ".build/mobile/inputs/tmp");
  const source = path.join(root, "tools/mobile/prepare-data.ts");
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
  const { catalogueIconIds, files } =
    module.exports.prepareMobileDataFiles(output);

  await mkdir(temporary, { recursive: true });
  for (const [name, content] of files) {
    const destination = path.join(output, name);
    await mkdir(path.dirname(destination), { recursive: true });
    const staged = path.join(temporary, `delivery-${randomUUID()}.tmp`);
    await writeFile(staged, content, { flag: "wx" });
    await rename(staged, destination);
  }
  return catalogueIconIds;
}
