// Shared handbook readers and small actual-data fixtures; no test suite side effects.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { readHandbook } = require("./read-handbook.cjs");
const { createPriorityRecordReader } = require("./read-priority-records.cjs");
const { createEnvironment } = require("./dom-environment.cjs");
const { readCookingData } = require("./read-cooking-data.cjs");
const workRoot = path.resolve(__dirname, "../..");
const decode = (s) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
const plain = (s) => decode(s.replace(/<[^>]*>/g, "")).trim();
const sortedUnique = (values) => [...new Set(values)].sort();
const sameSet = (actual, expected, message) =>
  assert.deepEqual(sortedUnique(actual), sortedUnique(expected), message);
const unique = (values, message) =>
  assert.equal(values.length, new Set(values).size, message);
const json = (html, id) =>
  id === "cooking-data"
    ? readCookingData(html)
    : JSON.parse(
        html.match(
          new RegExp(
            '<script\\b[^>]*id="' + id + '"[^>]*>([\\s\\S]*?)<\\/script>',
          ),
        )[1],
      );
const section = (html, id) => {
  const match = html.match(
    new RegExp('<section\\b[^>]*id="' + id + '"[^>]*>[\\s\\S]*?<\\/section>'),
  );
  assert(match, "source section " + id);
  return match[0];
};
const details = (html, cls) => {
  const match = html.match(
    new RegExp(
      '<details\\b[^>]*class="[^" ]*' +
        cls +
        '[^" ]*"[^>]*>[\\s\\S]*?<\\/details>',
    ),
  );
  assert(match, "details " + cls);
  return match[0];
};
const records = (html, source = html) => {
  const read = createPriorityRecordReader(source);
  return [...html.matchAll(/<span class="priority-record"[^>]*><\/span>/g)].map(
    (m) => read(m[0]),
  );
};
const recordIdentity = (record) => {
  const data = { ...record };
  delete data.seasons;
  return JSON.stringify(data);
};
const visible = (panel) =>
  panel.querySelectorAll("tbody tr").filter((row) => !row.hidden);
const plantIds = (panel) =>
  panel
    .querySelectorAll("tbody tr")
    .map((row) => row.dataset.plantId)
    .filter(Boolean);
const allowedSeeds = new Set([
  "472",
  "481",
  "499",
  "885",
  "347",
  "745",
  "69",
  "835",
  "613",
  "433",
  "302",
  "251",
]);
function plantingFixture(
  html,
  plants,
  allowed = allowedSeeds,
  { projectViewMemberships = false } = {},
) {
  // Row identity is explicit. Labels and formatted cells never supply an ID;
  // structural rows without an entity ID remain untouched.
  html = html.replace(/<tr\b[^>]*>[\s\S]*?<\/tr>/g, (row) => {
    const seed = row.match(/^<tr\b[^>]*\bdata-plant-id="([^"]+)"/)?.[1];
    return seed && !allowed.has(seed) ? "" : row;
  });
  if (projectViewMemberships) {
    assert.match(
      html,
      /<script\b[^>]*\bid="crop-view-data"/,
      "Explicit application fixture requires canonical view facts",
    );
    const views = json(html, "crop-view-data");
    views.memberships = Object.fromEntries(
      Object.entries(views.memberships).map(([role, members]) => [
        role,
        role === "aging"
          ? members
          : Array.isArray(members)
            ? members.filter((id) => allowed.has(id))
            : Object.fromEntries(
                Object.entries(members).map(([season, ids]) => [
                  season,
                  ids.filter((id) => allowed.has(id)),
                ]),
              ),
      ]),
    );
    html = html.replace(
      /(<script\b[^>]*\bid="crop-view-data"[^>]*>)[\s\S]*?(<\/script>)/,
      (_, start, end) =>
        start + JSON.stringify(views).replaceAll("<", "\\u003c") + end,
    );
  }
  return html;
}

function loadFixtures(
  input = process.env.GUIDE_CHECK_CANDIDATE ||
    process.argv
      .slice(2)
      .find((value) => !value.startsWith("--") && /\.html$/i.test(value)) ||
    path.join(workRoot, "index.html"),
  options = {},
) {
  const data = readHandbook(path.resolve(input));
  return {
    ...module.exports,
    environment: createEnvironment({ skipAutowidth: true, ...options }),
    input: path.resolve(input),
    full: data.source,
    payload: data.profiles,
  };
}
module.exports = {
  decode,
  plain,
  sortedUnique,
  sameSet,
  unique,
  json,
  section,
  details,
  records,
  recordIdentity,
  visible,
  plantIds,
  allowedSeeds,
  plantingFixture,
  loadFixtures,
};
