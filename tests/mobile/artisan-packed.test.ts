import assert from "node:assert/strict";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { decodeArtisanPayload } from "../../web/mobile/src/artisan/packed";

function carrier(value: unknown) {
  const source = Buffer.from(JSON.stringify(value), "utf8");
  return {
    schemaVersion: 1,
    encoding: "gzip-base64",
    jsonBytes: source.length,
    data: gzipSync(source).toString("base64"),
  };
}
test("artisan carrier decodes Unicode and native identities without Node/DOM at runtime", () => {
  const source = {
    schemaVersion: 1,
    id: "(O)340",
    name: "蓝爵士蜂蜜",
    quality: [0, 1, 2, 4],
    unknown: null,
  };
  assert.deepEqual(decodeArtisanPayload(carrier(source)), source);
});
test("artisan carrier rejects wrong schema, invalid base64, byte lengths and broken gzip", () => {
  const source = carrier({ name: "上古水果酒" });
  for (const value of [
    null,
    [],
    {},
    { ...source, schemaVersion: 2 },
    { ...source, encoding: "json" },
    { ...source, jsonBytes: 0 },
    { ...source, jsonBytes: 70 * 1024 * 1024 },
    { ...source, jsonBytes: source.jsonBytes + 1 },
    { ...source, data: "bad%%%" },
    { ...source, data: "AAAA" },
    { ...source, extra: 1 },
  ])
    assert.throws(() => decodeArtisanPayload(value));
  const broken = Buffer.from(source.data, "base64");
  broken[0] = 0;
  assert.throws(() =>
    decodeArtisanPayload({ ...source, data: broken.toString("base64") }),
  );
  const badTrailer = Buffer.from(source.data, "base64");
  badTrailer[badTrailer.length - 8] ^= 1;
  assert.throws(
    () =>
      decodeArtisanPayload({ ...source, data: badTrailer.toString("base64") }),
    /checksum/,
  );
  const invalidJson = Buffer.from("unquoted");
  assert.throws(() =>
    decodeArtisanPayload({
      ...source,
      jsonBytes: invalidJson.length,
      data: gzipSync(invalidJson).toString("base64"),
    }),
  );
});
