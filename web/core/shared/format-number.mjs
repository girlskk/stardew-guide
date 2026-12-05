function incrementDigits(digits) {
  let index = digits.length - 1;
  while (digits[index] === "9") {
    index -= 1;
  }
  const prefix = digits.slice(0, Math.max(0, index));
  const digit = Number(digits[index] ?? "0") + 1;
  const suffix = "0".repeat(digits.length - index - 1);
  return prefix + digit + suffix;
}

function formatDecimal(value, maximumFractionDigits, decimalShift, suffix) {
  if (!Number.isFinite(value)) {
    return "-";
  }
  if (!Number.isInteger(maximumFractionDigits) || maximumFractionDigits < 0) {
    throw new RangeError("Expected a nonnegative number of fraction digits");
  }

  // Round the decimal digits so values such as 1.005 round to 1.01.
  const [mantissa, exponent = "0"] = Math.abs(value).toString().split("e");
  const [whole, fraction = ""] = mantissa.split(".");
  const digits = whole + fraction;
  const decimalIndex = whole.length + Number(exponent) + decimalShift;
  const integer =
    decimalIndex <= 0
      ? "0"
      : digits
          .slice(0, decimalIndex)
          .padEnd(decimalIndex, "0")
          .replace(/^0+(?=\d)/, "");
  const decimals =
    decimalIndex < 0
      ? "0".repeat(-decimalIndex) + digits
      : digits.slice(decimalIndex);

  const kept = decimals.slice(0, maximumFractionDigits);
  const rounded =
    decimals[maximumFractionDigits] >= "5"
      ? incrementDigits(integer + kept)
      : integer + kept;
  const splitAt = rounded.length - kept.length;
  const grouped = rounded
    .slice(0, splitAt)
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const tail = rounded.slice(splitAt).replace(/0+$/, "");
  const sign = value < 0 || Object.is(value, -0) ? "-" : "";
  return sign + grouped + (tail ? "." + tail : "") + suffix;
}

export function formatNumber(value, maximumFractionDigits = 2) {
  return formatDecimal(value, maximumFractionDigits, 0, "");
}

export function formatPercent(value, maximumFractionDigits = 2) {
  return formatDecimal(value, maximumFractionDigits, 2, "%");
}
