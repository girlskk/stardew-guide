import assert from "node:assert/strict";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { decodePackedJson } from "../../../web/mobile/src/platform/packed-json";

function carrier(value: unknown) {
  const source = Buffer.from(JSON.stringify(value), "utf8");
  return {
    encoding: "gzip-base64",
    jsonBytes: source.length,
    data: gzipSync(source).toString("base64"),
  };
}
test("artisan carrier decodes Unicode and native identities without Node/DOM at runtime", () => {
  const source = {
    id: "(O)340",
    name: "蓝爵士蜂蜜",
    quality: [0, 1, 2, 4],
    unknown: null,
  };
  assert.deepEqual(decodePackedJson(carrier(source)), source);
});
test("packed JSON reads every base64 tail and rejects a non-alphabet character inside the payload", () => {
  const padding = new Set<number>();
  for (let i = 0; i < 20; i++) {
    const value = { id: "(O)340", count: "abcdefghijklmnopqrst".slice(0, i) };
    const packed = carrier(value);
    padding.add(packed.data.length - packed.data.replace(/=+$/, "").length);
    assert.deepEqual(decodePackedJson(packed), value);
    for (const invalid of ["=", "!", "蜜"]) {
      assert.throws(
        () =>
          decodePackedJson({
            ...packed,
            data: packed.data.slice(0, 12) + invalid + packed.data.slice(13),
          }),
        /base64/,
      );
    }
  }
  assert.deepEqual([...padding].sort(), [0, 1, 2]);
});
test("artisan carrier rejects malformed envelopes, invalid base64, byte lengths and broken gzip", () => {
  const source = carrier({ name: "上古水果酒" });
  for (const value of [
    null,
    [],
    {},
    { ...source, encoding: "json" },
    { ...source, jsonBytes: 0 },
    { ...source, jsonBytes: 70 * 1024 * 1024 },
    { ...source, jsonBytes: source.jsonBytes + 1 },
    { ...source, data: "bad%%%" },
    { ...source, data: "AAAA" },
    { ...source, extra: 1 },
  ]) {
    assert.throws(() => decodePackedJson(value));
  }
  const broken = Buffer.from(source.data, "base64");
  broken[0] = 0;
  assert.throws(() =>
    decodePackedJson({ ...source, data: broken.toString("base64") }),
  );
  const badSize = Buffer.from(source.data, "base64");
  badSize[badSize.length - 4] ^= 1;
  assert.throws(
    () => decodePackedJson({ ...source, data: badSize.toString("base64") }),
    /gzip byte length mismatch/,
  );
  const invalidJson = Buffer.from("unquoted");
  assert.throws(() =>
    decodePackedJson({
      ...source,
      jsonBytes: invalidJson.length,
      data: gzipSync(invalidJson).toString("base64"),
    }),
  );
});
test("artisan carrier decodes unchanged JSON when only the gzip CRC32 differs", () => {
  const value = { name: "上古水果酒" };
  const source = carrier(value);
  const badChecksum = Buffer.from(source.data, "base64");
  badChecksum[badChecksum.length - 8] ^= 1;
  assert.deepEqual(
    decodePackedJson({ ...source, data: badChecksum.toString("base64") }),
    value,
  );
});
