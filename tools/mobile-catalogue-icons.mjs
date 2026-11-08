import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

/** Presentation category identities, independent of any lazy data domain. */
export const catalogueIconIds = Object.freeze([
  "seeds",
  "crops",
  "flowers",
  "honey",
  "trees",
  "shrubs",
  "fish",
  "animals",
  "animal-products",
  "forage",
  "cooking",
  "artisan-goods",
  "devices",
  "sites",
  "equipment",
  "trinkets",
  "monsters",
]);

const source = "data_sources/mobile-catalogue-icons-2026-11-08.json";
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const plainRecord = (value) =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const nativeText = (value) =>
  typeof value === "string" &&
  value.length > 0 &&
  value.trim() === value &&
  !/[\u0000-\u001f]/.test(value);
function fail(identity) {
  throw new Error(
    `Current native catalogue icon evidence required: ${identity}`,
  );
}

/** Read self-contained proof; ordinary builds never access a game install. */
export function readCatalogueIcons(root) {
  const captured = JSON.parse(readFileSync(path.join(root, source), "utf8"));
  if (
    !plainRecord(captured) ||
    captured.schemaVersion !== 1 ||
    captured.sourceId !== "mobile-catalogue-icons" ||
    captured.gameVersion !== "1.6.15.24356" ||
    !plainRecord(captured.icons) ||
    Object.keys(captured.icons).sort().join() !==
      [...catalogueIconIds].sort().join()
  )
    fail("schema/categories");
  const result = {};
  for (const identity of catalogueIconIds) {
    const entry = captured.icons[identity];
    if (
      !plainRecord(entry) ||
      !nativeText(entry.nativeId) ||
      !nativeText(entry.sourceAsset) ||
      !Array.isArray(entry.sourceRect) ||
      entry.sourceRect.length !== 4 ||
      entry.sourceRect.some(
        (value) => !Number.isSafeInteger(value) || value < 0,
      ) ||
      entry.sourceRect[2] === 0 ||
      entry.sourceRect[3] === 0 ||
      !Array.isArray(entry.sourceRefs) ||
      entry.sourceRefs.length === 0 ||
      entry.sourceRefs.some((value) => !nativeText(value)) ||
      new Set(entry.sourceRefs).size !== entry.sourceRefs.length ||
      typeof entry.dataUrl !== "string" ||
      !entry.dataUrl.startsWith("data:image/png;base64,")
    )
      fail(identity);
    const encoded = entry.dataUrl.slice("data:image/png;base64,".length);
    if (
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
        encoded,
      )
    )
      fail(identity + "/base64");
    const bytes = Buffer.from(encoded, "base64");
    if (
      bytes.toString("base64") !== encoded ||
      bytes.length < 33 ||
      !bytes.subarray(0, 8).equals(pngSignature) ||
      bytes.readUInt32BE(8) !== 13 ||
      bytes.subarray(12, 16).toString("ascii") !== "IHDR" ||
      bytes.readUInt32BE(16) !== entry.sourceRect[2] ||
      bytes.readUInt32BE(20) !== entry.sourceRect[3]
    )
      fail(identity + "/PNG dimensions");
    result[identity] = Object.freeze({ ...entry, bytes });
  }
  return Object.freeze(result);
}

/** Emit the tiny navigation resources beside either real mobile target. */
export async function writeCatalogueIcons(root, outputTargetDirectory) {
  const target = path.resolve(outputTargetDirectory);
  const buildRoot = path.resolve(root, ".build");
  if (!target.startsWith(buildRoot + path.sep))
    throw new Error("Catalogue assets belong under the current .build target");
  const entries = readCatalogueIcons(root);
  const directory = path.join(target, "static/assets/ui/catalogue");
  await mkdir(directory, { recursive: true });
  let bytes = 0;
  const files = [];
  for (const identity of catalogueIconIds) {
    const relative = `static/assets/ui/catalogue/${identity}.png`;
    await writeFile(path.join(target, relative), entries[identity].bytes);
    bytes += entries[identity].bytes.length;
    files.push(relative);
  }
  return Object.freeze({ icons: catalogueIconIds.length, bytes, files });
}
