import { gunzipSync, strFromU8 } from "fflate/browser";

const alphabet =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const maxJsonBytes = 64 * 1024 * 1024;
const crcTable = new Uint32Array(256);
for (let index = 0; index < crcTable.length; index++) {
  let value = index;
  for (let bit = 0; bit < 8; bit++)
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  crcTable[index] = value >>> 0;
}

/** A single platform-neutral carrier; business validation runs after decoding. */
export function decodeArtisanPayload(value: unknown): unknown {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error("Invalid artisan carrier");
  const envelope = value as Record<string, unknown>;
  if (
    Object.keys(envelope).sort().join() !==
      "data,encoding,jsonBytes,schemaVersion" ||
    envelope.schemaVersion !== 1 ||
    envelope.encoding !== "gzip-base64" ||
    typeof envelope.jsonBytes !== "number" ||
    !Number.isSafeInteger(envelope.jsonBytes) ||
    envelope.jsonBytes <= 0 ||
    envelope.jsonBytes > maxJsonBytes ||
    typeof envelope.data !== "string" ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
      envelope.data,
    ) ||
    envelope.data.length === 0 ||
    envelope.data.length > maxJsonBytes
  )
    throw new Error("Invalid artisan carrier metadata");
  const encoded = envelope.data;
  const padding = encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0;
  const compressed = new Uint8Array((encoded.length / 4) * 3 - padding);
  let output = 0;
  for (let index = 0; index < encoded.length; index += 4) {
    const a = alphabet.indexOf(encoded.charAt(index));
    const b = alphabet.indexOf(encoded.charAt(index + 1));
    const c =
      encoded.charAt(index + 2) === "="
        ? 0
        : alphabet.indexOf(encoded.charAt(index + 2));
    const d =
      encoded.charAt(index + 3) === "="
        ? 0
        : alphabet.indexOf(encoded.charAt(index + 3));
    const group = (a << 18) | (b << 12) | (c << 6) | d;
    if (output < compressed.length) compressed[output++] = group >>> 16;
    if (output < compressed.length) compressed[output++] = group >>> 8;
    if (output < compressed.length) compressed[output++] = group;
  }
  if (compressed.length < 18 || compressed[0] !== 31 || compressed[1] !== 139)
    throw new Error("Invalid artisan gzip frame");
  const frame = new DataView(compressed.buffer);
  const declared = frame.getUint32(compressed.length - 4, true);
  if (declared !== envelope.jsonBytes)
    throw new Error("Artisan gzip byte length mismatch");
  const decoded = gunzipSync(compressed, {
    out: new Uint8Array(envelope.jsonBytes),
  });
  if (decoded.length !== envelope.jsonBytes)
    throw new Error("Artisan decoded byte length mismatch");
  // gunzipSync inflates bytes; validate the gzip format's own trailer too.
  let crc = 0xffffffff;
  for (const byte of decoded)
    crc = (crcTable[(crc ^ byte) & 255] as number) ^ (crc >>> 8);
  const expectedCrc = frame.getUint32(compressed.length - 8, true);
  if ((crc ^ 0xffffffff) >>> 0 !== expectedCrc)
    throw new Error("Artisan gzip checksum mismatch");
  return JSON.parse(strFromU8(decoded)) as unknown;
}
