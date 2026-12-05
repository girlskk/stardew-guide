import { readFileSync } from "node:fs";
import path from "node:path";

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const record = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** Resolve public native images by explicit purpose and identity, never profile. */
export function readPublicUiIcons(root, group) {
  const catalogue = JSON.parse(
    readFileSync(path.join(root, "data_sources/icons/manifest.json"), "utf8"),
  );
  if (
    catalogue.schemaVersion !== 1 ||
    catalogue.sourceId !== "native-icons" ||
    catalogue.gameVersion !== "1.6.15.24356" ||
    !record(catalogue.entities) ||
    !record(catalogue.derived) ||
    !record(catalogue.ui?.[group])
  ) {
    throw new Error("Current public native image catalogue required");
  }
  const result = {};
  for (const [identity, reference] of Object.entries(catalogue.ui[group])) {
    const owner = catalogue.entities[reference.entityId];
    const base = owner?.variants?.[reference.variantId];
    const derived = catalogue.derived[reference.derivedId];
    const image = Object.hasOwn(reference, "derivedId")
      ? derived?.variants?.[derived.defaultVariant]
      : base;
    if (
      !record(base) ||
      !record(image) ||
      !Array.isArray(image.sourceRefs) ||
      image.sourceRefs.length === 0 ||
      typeof image.dataUrl !== "string" ||
      !image.dataUrl.startsWith("data:image/png;base64,")
    ) {
      throw new Error(
        "Missing public native image reference: " + group + "/" + identity,
      );
    }
    const encoded = image.dataUrl.slice("data:image/png;base64,".length);
    const bytes = Buffer.from(encoded, "base64");
    const rectangle = base.sourceRect;
    if (
      bytes.toString("base64") !== encoded ||
      bytes.length < 33 ||
      !bytes.subarray(0, 8).equals(pngSignature) ||
      bytes.subarray(12, 16).toString("ascii") !== "IHDR" ||
      !Array.isArray(rectangle) ||
      rectangle.length !== 4 ||
      rectangle.some((value) => !Number.isSafeInteger(value) || value < 0) ||
      bytes.readUInt32BE(16) !== rectangle[2] ||
      bytes.readUInt32BE(20) !== rectangle[3]
    ) {
      throw new Error("Invalid public native image: " + group + "/" + identity);
    }
    result[identity] = Object.freeze({
      ...image,
      ...reference,
      nativeId: reference.derivedId ?? reference.nativeId ?? reference.entityId,
      sourceAsset: base.sourceAsset ?? base.sourceTexture,
      sourceRect: rectangle,
      bytes,
    });
  }
  return Object.freeze(result);
}
