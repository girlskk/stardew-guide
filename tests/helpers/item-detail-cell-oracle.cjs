// Independent browser-test reading of the current facet cell contract.
"use strict";
const assert = require("node:assert/strict");
const primitive = (value) =>
  value === null || ["string", "number", "boolean"].includes(typeof value);
const defaultText = (value) =>
  value === null
    ? "待补充"
    : typeof value === "boolean"
      ? value
        ? "是"
        : "否"
      : String(value);
function cellText(value, format = defaultText) {
  if (primitive(value)) {
    return format(value);
  }
  assert(
    value && value.type === "inline" && Array.isArray(value.tokens),
    "Current structured inline cell required",
  );
  return value.tokens
    .map((token) => {
      if (typeof token === "string") {
        return token;
      }
      assert(
        token &&
          token.type === "link" &&
          typeof token.label === "string" &&
          token.reference &&
          typeof token.reference.id === "string",
        "Inline link retains an explicit native reference",
      );
      return token.label;
    })
    .join("");
}
function cellLinks(value) {
  if (primitive(value)) {
    return [];
  }
  cellText(value);
  return value.tokens
    .filter((token) => typeof token !== "string")
    .map((token) => ({
      kind: token.reference.kind || "item",
      id: token.reference.id,
      label: token.label,
      reference: token.reference,
    }));
}
function sectionCells(section) {
  return [
    ...(section.paragraphs || []),
    ...(section.facts || []).map((fact) => fact.value),
    ...(section.rows?.values || []).flat(),
  ];
}
const referenceKey = (value) =>
  JSON.stringify([
    value.kind || "item",
    value.id,
    value.variantId ?? null,
    value.quality ?? null,
    value.preserve ?? null,
  ]);
function sourceText(row) {
  const primary =
    row.reference ||
    (row.kind === "machine"
      ? (row.links || []).find((link) => link.kind === "processing-device")
      : null);
  const toRef = (link) =>
    link.kind === "item"
      ? link.reference || { id: link.id }
      : { kind: link.kind, id: link.id };
  return [
    row.label,
    ...(row.links || [])
      .filter(
        (link) =>
          !primary || referenceKey(toRef(link)) !== referenceKey(primary),
      )
      .map((link) => link.label),
  ].join(" · ");
}
function resultLinks(result) {
  return [
    ...(result.acquisitions || []).flatMap((row) => [
      ...(row.reference
        ? [
            {
              kind: row.reference.kind || "item",
              id: row.reference.id,
              label: row.label,
              reference: row.reference,
            },
          ]
        : []),
      ...(row.links || []),
      ...["cost", "quantity", "condition"].flatMap((key) =>
        cellLinks(row[key]),
      ),
    ]),
    ...(result.sections || []).flatMap((section) => [
      ...(section.links || []),
      ...sectionCells(section).flatMap(cellLinks),
    ]),
  ];
}
function resultText(result) {
  return [
    result.item?.name,
    result.item?.description,
    result.item?.sourceLabel,
    ...(result.sections || []).flatMap((section) => [
      section.title,
      ...(section.rows?.columns || []),
      ...(section.facts || []).map((fact) => fact.label),
      ...sectionCells(section).map((value) => cellText(value)),
      ...(section.links || []).map((link) => link.label),
    ]),
    ...(result.acquisitions || []).flatMap((row) => [
      row.label,
      ...["cost", "quantity", "condition"].map((key) => cellText(row[key])),
      ...(row.links || []).map((link) => link.label),
    ]),
    ...(result.acquisitionNotes || []).map((note) => note.text),
  ]
    .filter((value) => value !== null && value !== undefined)
    .join("\n");
}
module.exports = {
  cellText,
  cellLinks,
  sectionCells,
  resultLinks,
  resultText,
  sourceText,
};
