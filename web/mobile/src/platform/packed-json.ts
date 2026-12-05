import { gunzipSync, strFromU8 } from "fflate/browser";

const alphabet =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const digits = new Uint8Array(128).fill(128);
for (let i = 0; i < alphabet.length; i++) {
  digits[alphabet.charCodeAt(i)] = i;
}
const maxJsonBytes = 64 * 1024 * 1024;

/** Decode the same build-validated carrier on H5 and WeChat. */
export function decodePackedJson(value: unknown): unknown {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Invalid packed JSON carrier");
  }
  const envelope = value as Record<string, unknown>;
  if (
    Object.keys(envelope).sort().join() !== "data,encoding,jsonBytes" ||
    envelope.encoding !== "gzip-base64" ||
    typeof envelope.jsonBytes !== "number" ||
    !Number.isSafeInteger(envelope.jsonBytes) ||
    envelope.jsonBytes <= 0 ||
    envelope.jsonBytes > maxJsonBytes ||
    typeof envelope.data !== "string" ||
    envelope.data.length % 4 !== 0 ||
    envelope.data.length === 0 ||
    envelope.data.length > maxJsonBytes
  ) {
    throw new Error("Invalid packed JSON carrier metadata");
  }
  const encoded = envelope.data;
  const padding = encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0;
  const compressed = new Uint8Array((encoded.length / 4) * 3 - padding);
  const end = encoded.length - padding;
  let output = 0;
  for (let index = 0; index < end; index += 4) {
    const a = digits[encoded.charCodeAt(index)] ?? 128;
    const b = digits[encoded.charCodeAt(index + 1)] ?? 128;
    const c =
      index + 2 < end ? (digits[encoded.charCodeAt(index + 2)] ?? 128) : 0;
    const d =
      index + 3 < end ? (digits[encoded.charCodeAt(index + 3)] ?? 128) : 0;
    if ((a | b | c | d) >= 128) {
      throw new Error("Invalid packed JSON base64");
    }
    compressed[output++] = (a << 2) | (b >> 4);
    if (index + 2 < end) {
      compressed[output++] = (b << 4) | (c >> 2);
    }
    if (index + 3 < end) {
      compressed[output++] = (c << 6) | d;
    }
  }
  if (compressed.length < 18 || compressed[0] !== 31 || compressed[1] !== 139) {
    throw new Error("Invalid packed JSON gzip frame");
  }
  const frame = new DataView(compressed.buffer);
  const declared = frame.getUint32(compressed.length - 4, true);
  if (declared !== envelope.jsonBytes) {
    throw new Error("Packed JSON gzip byte length mismatch");
  }
  const decoded = gunzipSync(compressed, {
    out: new Uint8Array(envelope.jsonBytes),
  });
  if (decoded.length !== envelope.jsonBytes) {
    throw new Error("Packed JSON decoded byte length mismatch");
  }
  return JSON.parse(strFromU8(decoded)) as unknown;
}
