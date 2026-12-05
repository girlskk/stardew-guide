"use strict";

const { statSync } = require("node:fs");
const path = require("node:path");

function resolveChromeExecutable(configuredPath) {
  if (process.platform !== "win32") {
    throw new Error("Browser checks require Windows Google Chrome");
  }

  const override = configuredPath ?? process.env.CHROME_PATH;
  if (override !== undefined) {
    const setting = configuredPath === undefined ? "CHROME_PATH" : "--chrome";
    if (!override.trim()) {
      throw new Error(`${setting} must specify a Google Chrome executable`);
    }

    const executable = path.resolve(override);
    if (!statSync(executable, { throwIfNoEntry: false })?.isFile()) {
      throw new Error(`${setting} is not an existing file: ${executable}`);
    }
    return executable;
  }

  for (const variable of [
    "PROGRAMFILES",
    "PROGRAMFILES(X86)",
    "LOCALAPPDATA",
  ]) {
    const directory = process.env[variable];
    if (!directory) {
      continue;
    }
    const executable = path.resolve(
      directory,
      "Google/Chrome/Application/chrome.exe",
    );
    if (statSync(executable, { throwIfNoEntry: false })?.isFile()) {
      return executable;
    }
  }

  throw new Error(
    "Windows Google Chrome not found; set --chrome or CHROME_PATH",
  );
}

module.exports = { resolveChromeExecutable };
