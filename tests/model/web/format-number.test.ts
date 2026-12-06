import assert from "node:assert/strict";
import { test } from "node:test";
import {
  formatNumber,
  formatPercent,
} from "../../../web/core/shared/format-number.mjs";

test("shared number formatting groups, rounds and preserves missing values", () => {
  assert.equal(formatNumber(null), "-");
  assert.equal(formatNumber(undefined), "-");
  assert.equal(formatNumber(NaN), "-");
  assert.equal(formatNumber(Infinity), "-");
  assert.equal(formatNumber(0), "0");
  assert.equal(formatNumber(1234.5), "1,234.5");
  assert.equal(formatNumber(999.995), "1,000");
  assert.equal(formatNumber(-1.005), "-1.01");
  assert.equal(formatNumber(1234.5, 0), "1,235");
  assert.equal(formatNumber(0.000001, 6), "0.000001");
  assert.equal(formatNumber(1.23456, 3), "1.235");
  assert.equal(formatNumber(1.23456, 4), "1.2346");
  assert.equal(formatPercent(null), "-");
  assert.equal(formatPercent(0), "0%");
  assert.equal(formatPercent(0.00035), "0.04%");
  assert.equal(formatPercent(1.5e-8, 6), "0.000002%");
});
