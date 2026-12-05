import { spawnSync } from "node:child_process";
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { setTimeout as pause } from "node:timers/promises";

const outputRoots = {
  h5: ".build/mobile/h5",
  weapp: ".build/mobile/weapp",
};

function verifyBuildId(id) {
  if (
    typeof id !== "string" ||
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)
  ) {
    throw new Error("Invalid mobile build ID");
  }
  return id;
}

export function weappTemporaryDirectory(workspace, id) {
  return path.resolve(workspace, outputRoots.weapp, "tmp", verifyBuildId(id));
}

export function h5TemporaryDirectory(workspace, id) {
  return path.resolve(workspace, outputRoots.h5, "tmp", verifyBuildId(id));
}

export function readH5BuildId(directory) {
  const manifest = path.join(directory, "data-release.json");
  return verifyBuildId(JSON.parse(readFileSync(manifest, "utf8")).id);
}

function verifyH5Product(directory) {
  if (!statSync(path.join(directory, "index.html")).isFile()) {
    throw new Error(`Expected an H5 index: ${directory}`);
  }
  return readH5BuildId(directory);
}

export function readWeappBuildId(directory) {
  const manifest = path.join(directory, "weapp-build.json");
  return verifyBuildId(JSON.parse(readFileSync(manifest, "utf8")).id);
}

export function verifyWeappProject(directory) {
  for (const file of [
    "app.js",
    "app.json",
    "app.wxss",
    "common.wxss",
    "project.config.json",
  ]) {
    if (!statSync(path.join(directory, file)).isFile()) {
      throw new Error(`Expected WeChat project file: ${file}`);
    }
  }
  return readWeappBuildId(directory);
}

export function currentWeappDirectory(workspace) {
  const directory = path.resolve(workspace, outputRoots.weapp, "current");
  verifyWeappProject(directory);
  return directory;
}

function verifyOutputDirectory(directory) {
  const info = lstatSync(directory, { throwIfNoEntry: false });
  if (!info) {
    return false;
  }
  if (!info.isDirectory() || realpathSync(directory) !== directory) {
    throw new Error(
      `Expected an ordinary mobile output directory: ${directory}`,
    );
  }
  return true;
}

function cleanReplacedProduct(
  workspace,
  target,
  directory,
  retired,
  id,
  verify,
) {
  const batch = `${target}-replacement-${id}`;
  const manifest = path.join(
    workspace,
    ".build/maintenance",
    `mobile-${batch}.json`,
  );
  mkdirSync(path.dirname(manifest), { recursive: true });
  writeFileSync(
    manifest,
    JSON.stringify(
      {
        schemaVersion: 3,
        workspace,
        batch,
        cacheTargets: [path.relative(workspace, retired)],
        obsoleteFiles: [],
        emptySourceDirectories: [],
        retainedInputs: [],
        protectedPaths: [path.relative(workspace, directory)],
        excludedTargets: [],
      },
      null,
      2,
    ) + "\n",
    { flag: "wx" },
  );

  const systemRoot = process.env.SystemRoot ?? "";
  // A Windows path can start with a slash or drive label without being complete.
  if (path.win32.parse(systemRoot).root.length < 3) {
    throw new Error(
      `Could not start ${target} output cleanup for ${retired}: ` +
        "SystemRoot must be an absolute Windows directory",
    );
  }
  const host = path.win32.join(
    systemRoot,
    "System32/WindowsPowerShell/v1.0/powershell.exe",
  );
  const cleanup = (mode) => {
    const result = spawnSync(
      host,
      [
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        path.join(workspace, "tools/cleanup_workspace.ps1"),
        "-ManifestPath",
        manifest,
        "-ExpectedBatch",
        batch,
        "-Mode",
        mode,
      ],
      { cwd: workspace, stdio: "inherit" },
    );
    if (result.error || result.status !== 0) {
      throw new Error(`${target} output cleanup ${mode} failed: ${retired}`, {
        cause: result.error,
      });
    }
  };

  cleanup("Plan");
  // Windows PowerShell writes UTF-8 with a BOM.
  const plan = JSON.parse(
    readFileSync(manifest, "utf8").replace(/^\uFEFF/, ""),
  );
  if (
    plan.planned.targetEntries.length !== 1 ||
    plan.planned.targetEntries[0].path !== retired ||
    plan.planned.protectedPaths.length !== 1 ||
    plan.planned.protectedPaths[0] !== directory ||
    verify(directory) !== id
  ) {
    throw new Error(`${target} output cleanup plan changed: ${manifest}`);
  }
  cleanup("Apply");
  if (verifyOutputDirectory(retired) || verify(directory) !== id) {
    throw new Error(
      `${target} output cleanup verification failed: ${manifest}`,
    );
  }
  const receipt = path.join(
    workspace,
    outputRoots[target],
    "validation",
    `mobile-${target}-replacement-cleanup.json`,
  );
  mkdirSync(path.dirname(receipt), { recursive: true });
  renameSync(manifest, receipt);
}

function replaceProductDirectory(candidate, directory, retired, target) {
  if (verifyOutputDirectory(retired)) {
    throw new Error(
      `${target} replacement destination already exists: ${retired}`,
    );
  }

  const replacing = verifyOutputDirectory(directory);
  if (replacing) {
    try {
      renameSync(directory, retired);
    } catch (error) {
      throw new Error(
        `Could not replace the ${target} product at ${directory}. ` +
          (target === "weapp"
            ? "If DevTools has locked it, close that project and retry. "
            : "") +
          `The completed candidate is at ${candidate}.`,
        { cause: error },
      );
    }
  }
  try {
    renameSync(candidate, directory);
  } catch (error) {
    if (replacing && !verifyOutputDirectory(directory)) {
      try {
        renameSync(retired, directory);
      } catch (restoreError) {
        throw new AggregateError(
          [error, restoreError],
          `${target} product replacement and restoration failed: ${directory}. ` +
            `The previous product is at ${retired}.`,
        );
      }
    }
    throw error;
  }
  return replacing;
}

export async function publishMobileProduct(workspace, target, id) {
  if (target !== "h5" && target !== "weapp") {
    throw new Error("Mobile output target must be h5 or weapp");
  }
  const output = path.resolve(workspace, outputRoots[target]);
  const candidate = path.join(output, "tmp", verifyBuildId(id));
  const directory = path.join(output, "current");
  const retired = path.join(path.dirname(candidate), `${id}.replaced`);
  const verify = target === "h5" ? verifyH5Product : verifyWeappProject;
  if (!verifyOutputDirectory(candidate) || verify(candidate) !== id) {
    throw new Error(`Expected a complete ${target} build: ${candidate}`);
  }

  let replacing;
  const retryIntervals = [250, 750, 1500, 3000];
  for (let attempt = 0; ; attempt += 1) {
    try {
      replacing = replaceProductDirectory(
        candidate,
        directory,
        retired,
        target,
      );
      break;
    } catch (error) {
      const delay = retryIntervals[attempt];
      if (!delay || !["EPERM", "EBUSY"].includes(error.code)) {
        throw error;
      }
      // Windows may still hold a staged file briefly after it was copied.
      await pause(delay);
    }
  }
  if (verify(directory) !== id) {
    throw new Error(`Expected ${target} build ${id} at ${directory}`);
  }

  if (replacing) {
    try {
      cleanReplacedProduct(workspace, target, directory, retired, id, verify);
    } catch (error) {
      throw new Error(
        `The ${target} product was published at ${directory}, ` +
          `but cleanup of ${retired} failed.`,
        { cause: error },
      );
    }
  }
  return directory;
}
