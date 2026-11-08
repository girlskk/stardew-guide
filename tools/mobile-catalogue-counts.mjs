import { build } from "esbuild";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
export async function writeCatalogueCounts(root) {
  const output = path.join(root, ".build/mobile");
  await mkdir(path.join(output, "data"), { recursive: true });
  const file = path.join(output, "catalogue-counts-generator.cjs");
  await build({
    entryPoints: [path.join(root, "tools/mobile-catalogue-counts.ts")],
    outfile: file,
    bundle: true,
    platform: "node",
    format: "cjs",
  });
  const generated = createRequire(import.meta.url)(file).buildCatalogueCounts(
    root,
  );
  await writeFile(
    path.join(output, "data/catalogue-counts.json"),
    JSON.stringify(generated),
  );
}
