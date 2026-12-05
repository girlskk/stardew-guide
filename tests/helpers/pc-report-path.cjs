"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const profiles = new Set(["vanilla", "modded"]);
const htmlReports = new Set([
  "星露谷Mod收益全表.html",
  "星露谷四季加工优先级.html",
  "星露谷Mod鱼类价格.html",
]);

function reportRelativePath(profile, filename) {
  assert(profiles.has(profile), "Explicit PC report scenario required");
  assert(htmlReports.has(filename), "Unknown standalone HTML report");
  return path.join(profile, "outputs", filename);
}

function reportPath(buildRoot, profile, filename) {
  return path.join(buildRoot, reportRelativePath(profile, filename));
}

function reportRequestPath(buildRoot, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const match = /^\/reports\/(vanilla|modded)\/([^/]+)$/.exec(decoded);
  if (!match || !htmlReports.has(match[2])) {
    return null;
  }
  return reportPath(buildRoot, match[1], match[2]);
}

function reportUrl(buildRoot, profile, filename, currentUrl) {
  const file = reportPath(buildRoot, profile, filename);
  if (new URL(currentUrl).protocol === "file:") {
    return pathToFileURL(file);
  }
  return new URL(
    "/reports/" + profile + "/" + encodeURIComponent(filename),
    currentUrl,
  );
}

function reportHandbookPaths(
  buildRoot,
  candidate,
  testRoute = "/reports/vanilla/report.html",
) {
  const routes = new Set(["/index.html"]);
  for (const profile of profiles) {
    const directory = path.join(buildRoot, profile, "outputs");
    const relative = path.relative(directory, candidate);
    assert(
      !path.isAbsolute(relative),
      "The report and handbook must share a drive",
    );
    const href = relative.split(path.sep).map(encodeURIComponent).join("/");
    const { pathname } = new URL(href, "http://localhost" + testRoute);
    routes.add(pathname);
    routes.add(decodeURIComponent(pathname));
  }
  return routes;
}

module.exports = {
  reportHandbookPaths,
  reportPath,
  reportRelativePath,
  reportRequestPath,
  reportUrl,
};
