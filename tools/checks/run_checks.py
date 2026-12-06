"""对一个已声明的批次运行显式 quick、domain、delivery 或 mobile 检查。

此维护入口直接使用候选产物，其职责限于执行检查。构建、发布、安装依赖、变更产品规则和替换源码均另有入口。
性能检查可选。缺少依赖时记为失败；前置条件失败时跳过依赖它的检查。
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import time
from dataclasses import dataclass
from pathlib import Path
from uuid import uuid4

WORK = Path(__file__).resolve().parents[2]

# 从工作区导入本地模块前禁用字节码写入。
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(WORK / "tests/helpers"))
sys.path.insert(0, str(WORK))

from check_environment import discover_installed_chrome  # noqa: E402
from compare_browser_performance import operation_ids  # noqa: E402
from handbook_content import decode_handbook  # noqa: E402
from mobile_check_registry import mobile_checks  # noqa: E402
from pc_artifact_checks import pc_artifact_checks  # noqa: E402
from pc_browser_checks import pc_browser_checks  # noqa: E402
from pc_source_checks import pc_source_checks  # noqa: E402

from pipeline.build.inputs import (  # noqa: E402
    PC_FORMAL_ROOT,
    PC_VALIDATION_ROOT,
    REPORT_FILES,
)

ROOT = WORK
MOBILE_OUTPUT = WORK / ".build/mobile"
PC_CHECK_RESULTS = WORK / PC_VALIDATION_ROOT
PC_PERFORMANCE_REFERENCE = PC_CHECK_RESULTS / "performance-reference"
NAVIGATION_BUDGET = WORK / "tests/performance/navigation-budget.json"

SCENARIOS = ("vanilla", "modded")
DOMAINS = ("crops", "fish", "animals", "cooking", "combat", "shell", "maintenance")
TARGETS = (
    "pc",
    "maintenance",
    "mobile-data",
    "mobile-product",
    "mobile-artifact",
    "mobile-h5",
)


@dataclass(frozen=True)
class Check:
    id: str
    domains: tuple[str, ...]
    command: tuple[str, ...]
    requires: tuple[str, ...] = ()
    scope: str = "model"
    target: str = "pc"


def arguments(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--mode", required=True, choices=("quick", "domain", "delivery", "mobile")
    )
    parser.add_argument("--domain", choices=DOMAINS)
    for name in (
        "candidate",
        "build-root",
        "output",
        "temporary-root",
        "playwright",
        "chrome",
    ):
        parser.add_argument("--" + name, type=Path)
    parser.add_argument("--node", default=shutil.which("node"))
    parser.add_argument(
        "--browser",
        action="store_true",
        help="Run actual Windows Chrome in domain mode; delivery always requires it",
    )
    parser.add_argument(
        "--performance",
        action="store_true",
        help="Explicitly collect navigation samples and compare the unchanged budget",
    )
    parser.add_argument(
        "--interaction-performance",
        action="store_true",
        help=(
            "Explicit isolated interaction baseline; requires domain shell, "
            "browser and only interaction-performance"
        ),
    )
    parser.add_argument(
        "--interaction-operations",
        type=operation_ids,
        help="Explicit measured interaction IDs; original predecessors remain untimed setup",
    )
    parser.add_argument(
        "--css-equivalence",
        action="store_true",
        help=(
            "Explicit costly two-delivery computed-style comparison; "
            "requires domain, browser and both baseline inputs"
        ),
    )
    parser.add_argument(
        "--list", action="store_true", help="List selection without executing checks"
    )
    parser.add_argument(
        "--only",
        action="append",
        default=[],
        help="Focused registered check ID; delivery cannot use --only",
    )
    parser.add_argument(
        "--baseline",
        type=Path,
        help="Explicit baseline handbook index.html; domain comparison only",
    )
    parser.add_argument(
        "--baseline-build-root",
        type=Path,
        help="Same-batch build root for the declared baseline index",
    )
    args = parser.parse_args(argv)
    if args.mode == "domain" and not args.domain:
        parser.error("--mode domain requires --domain")
    if args.mode != "domain" and args.domain:
        parser.error("--domain only applies to --mode domain")
    if args.mode == "quick" and any(
        (
            args.candidate,
            args.build_root,
            args.browser,
            args.performance,
        )
    ):
        parser.error(
            "quick checks have no generated-input or browser scope; use domain or delivery"
        )
    if args.baseline and args.mode != "domain":
        parser.error("--baseline is a domain comparison, not a delivery or quick check")
    if args.baseline_build_root and not args.baseline:
        parser.error("--baseline-build-root requires explicit --baseline")
    if args.mode == "mobile" and any((args.candidate, args.build_root)):
        parser.error(
            "mobile checks read .build/mobile; PC candidate/build/report inputs do not apply"
        )
    if (
        args.mode in ("domain", "delivery")
        and not args.list
        and not all((args.candidate, args.build_root))
    ):
        parser.error("domain/delivery require explicit --candidate and --build-root")
    if args.mode == "delivery" and args.only:
        parser.error("delivery cannot be narrowed with --only; use domain")
    if "cooking-performance" in args.only and not (
        args.mode == "domain"
        and args.domain == "cooking"
        and args.browser
        and args.only == ["cooking-performance"]
    ):
        parser.error(
            (
                "isolated cooking-performance requires domain cooking --browser "
                "--only cooking-performance"
            )
        )
    if "query-refinement-measurement" in args.only and not (
        args.mode == "domain"
        and args.domain == "shell"
        and args.browser
        and args.only == ["query-refinement-measurement"]
    ):
        parser.error(
            (
                "query-refinement-measurement requires isolated domain shell "
                "--browser --only query-refinement-measurement"
            )
        )
    if args.performance and args.mode != "delivery":
        parser.error("--performance requires delivery")
    if (
        args.performance
        and not args.list
        and args.candidate.resolve() == (WORK / "index.html").resolve()
    ):
        parser.error(
            "--performance requires a candidate distinct from the formal index"
        )
    if args.browser and args.mode == "domain" and args.domain == "maintenance":
        parser.error(
            (
                "--browser applies to an application domain; choose crops, fish, "
                "animals, cooking or shell"
            )
        )
    if args.css_equivalence and not (
        args.mode == "domain"
        and args.browser
        and args.baseline
        and args.baseline_build_root
    ):
        parser.error(
            (
                "--css-equivalence requires domain --browser with --baseline and "
                "--baseline-build-root"
            )
        )
    if args.interaction_performance and not (
        args.mode == "domain"
        and args.domain == "shell"
        and args.browser
        and args.only == ["interaction-performance"]
        and not any((args.performance, args.css_equivalence, args.baseline))
    ):
        parser.error(
            (
                "--interaction-performance requires domain shell --browser "
                "--only interaction-performance without other comparison scopes"
            )
        )
    if args.interaction_operations is not None and not args.interaction_performance:
        parser.error("--interaction-operations requires --interaction-performance")
    if args.mode == "mobile":
        if args.chrome is None:
            chrome = os.environ.get("CHROME_PATH")
            args.chrome = (
                Path(chrome) if chrome is not None else discover_installed_chrome()
            )
        args.playwright = args.playwright or ROOT / "node_modules/playwright"
    if args.chrome is not None:
        args.chrome = args.chrome.resolve()
    if args.playwright is not None:
        args.playwright = args.playwright.resolve()
    if args.mode == "mobile":
        args.mobile_h5_results = (
            args.output.resolve().parent
            if args.output
            else MOBILE_OUTPUT / "h5/validation"
        )
        default_output = MOBILE_OUTPUT / "validation/mobile-check-run.json"
        default_temporary = WORK / ".build/tests/mobile/check-run"
    else:
        default_output = PC_CHECK_RESULTS / "check-run.json"
        default_temporary = WORK / ".build/tests/pc/check-run"
    args.output = (args.output or default_output).resolve()
    args.temporary_root = (args.temporary_root or default_temporary).resolve()
    return args


def registry(args) -> list[Check]:
    """小型显式命令注册表，检查入口以明确配置为准。"""
    py = (sys.executable, "-B", "-X", "utf8")
    node = args.node or "node"

    def p(file, *flags):
        return (*py, str(WORK / file), *map(str, flags))

    def n(file, *flags):
        return (node, str(WORK / file), *map(str, flags))

    if args.mode == "mobile":
        return mobile_checks(args, Check, p, n)
    result = pc_source_checks(Check, p, n, WORK, DOMAINS)
    if args.mode == "quick":
        return result
    candidate = args.candidate or Path("<candidate>")
    build = args.build_root or Path("<build-root>")
    output = args.output.parent
    result.extend(
        pc_artifact_checks(
            args, Check, p, n, WORK, DOMAINS, PC_FORMAL_ROOT, candidate, build, output
        )
    )
    result.extend(
        pc_browser_checks(
            args,
            Check,
            p,
            n,
            WORK,
            DOMAINS,
            PC_PERFORMANCE_REFERENCE,
            NAVIGATION_BUDGET,
            candidate,
            build,
            output,
        )
    )
    return result


def select_checks(checks, args) -> set[str]:
    lookup = {check.id: check for check in checks}
    if len(lookup) != len(checks):
        raise ValueError("Duplicate registered check ID")
    unknown = set(args.only) - lookup.keys()
    if unknown:
        raise ValueError("Unknown check IDs: " + ", ".join(sorted(unknown)))
    if args.mode == "domain" and any(
        args.domain not in lookup[id].domains for id in args.only
    ):
        raise ValueError("Requested check is outside the declared domain")
    selected = (
        set(args.only)
        if args.only
        else {
            check.id
            for check in checks
            if args.mode != "domain" or args.domain in check.domains
        }
    )
    pending = list(selected)
    while pending:
        for dependency in lookup[pending.pop()].requires:
            if dependency not in lookup:
                raise ValueError("Unknown prerequisite: " + dependency)
            if dependency not in selected:
                selected.add(dependency)
                pending.append(dependency)
    validate_selection(checks, args.mode, selected)
    return selected


def validate_selection(checks, mode, selected):
    """将 PC、维护和独立手机检查限定在各自声明的范围内。"""
    allowed = set(TARGETS) - {"pc"} if mode == "mobile" else {"pc", "maintenance"}
    for check in checks:
        if check.id not in selected:
            continue
        if check.target not in allowed:
            raise ValueError(
                "Check target is outside the declared product scope: " + check.id
            )


def selection_contracts():
    """读取当前的检查选择和目标，无需执行检查或写入文件。"""
    result = {}
    for mode in ("quick", "delivery", "mobile"):
        args = arguments(["--mode", mode, "--list"])
        checks = registry(args)
        selected = select_checks(checks, args)
        result[mode] = [
            {
                "id": check.id,
                "target": check.target,
                "scope": check.scope,
                "domains": list(check.domains),
                "command": list(check.command),
            }
            for check in checks
            if check.id in selected
        ]
    return result


def verify_inputs(args):
    """绑定正式入口所用的 index，并校验已声明构建的全部直接报告。"""
    candidate, build = (
        args.candidate.resolve(),
        args.build_root.resolve(),
    )
    profiles = decode_handbook(candidate.read_text("utf8"))
    if set(profiles) != set(SCENARIOS):
        raise ValueError("Candidate must contain exactly two supported base profiles")
    checked = []
    for scenario in SCENARIOS:
        bundle = build / scenario / "work/profile-bundle.json"
        complete = {
            key: value
            for key, value in json.loads(bundle.read_text("utf8")).items()
            if key != "assemblies"
        }
        if complete != profiles[scenario]:
            raise ValueError(
                "Candidate differs from declared build bundle: " + scenario
            )
        for filename in REPORT_FILES:
            source = build / scenario / "outputs" / filename
            text = source.read_text("utf-8-sig").strip()
            if source.suffix == ".html":
                valid = text.lower().startswith(
                    "<!doctype html>"
                ) and text.lower().endswith("</html>")
            else:
                valid = text.startswith("# ")
            if not valid:
                raise ValueError(
                    "Incomplete report from declared build: " + str(source)
                )
            checked.append(str(source))
    return {
        "candidate": str(candidate),
        "buildRoot": str(build),
        "reportPaths": checked,
        "scenarios": list(SCENARIOS),
        "reportFiles": list(REPORT_FILES),
        "reportCount": len(checked),
    }


def verify_mobile_inputs():
    datasets = json.loads((ROOT / "web/mobile/datasets.json").read_text("utf8"))
    data_root = MOBILE_OUTPUT / "inputs/current/data"
    standard_files = {}
    packed_files = {}
    for name, contract in datasets.items():
        standard = data_root / f"{name}.json"
        standard_files[name] = standard
        if "packed" in (contract["h5"], contract["weapp"]):
            packed_files[name] = data_root / f"{name}.packed.json"

    sizes = {}
    for file in (*standard_files.values(), *packed_files.values()):
        if not file.is_file():
            raise FileNotFoundError(
                "Missing current mobile data; run npm run mobile:data: " + str(file)
            )
        sizes[file] = file.stat().st_size

    profile_fields = {"profiles": dict}
    catalogue_fields = {"provenance": dict, "contentPacks": list, "items": list}
    special_fields = {
        "crops": {**profile_fields, "cropAlternatives": list},
        "artisan-index": {**profile_fields, "kind": str},
        "honey-index": {**profile_fields, "kind": str},
        "planting-planning": {**profile_fields, "annualAlternatives": list},
        "monsters": {**catalogue_fields, "commonDropIndex": list},
        "monster-rewards": {**catalogue_fields, "groups": list, "locations": list},
    }
    for name, file in standard_files.items():
        document = json.loads(file.read_text("utf8"))
        error = f"Invalid current mobile {file.name}"
        fields = special_fields.get(name, profile_fields)
        if (
            not isinstance(document, dict)
            or set(document) != set(fields)
            or any(not isinstance(document[key], kind) for key, kind in fields.items())
        ):
            raise ValueError(f"{error}: expected fields {', '.join(sorted(fields))}")
        if datasets[name]["profiles"]:
            profiles = document["profiles"]
            if set(profiles) != set(SCENARIOS) or any(
                not isinstance(profile, dict) for profile in profiles.values()
            ):
                raise ValueError(f"{error}: expected vanilla and modded profiles")
        if name in ("artisan-index", "honey-index") and document[
            "kind"
        ] != name.removesuffix("-index"):
            raise ValueError(f"{error}: expected the registered list kind")

    for name, file in packed_files.items():
        document = json.loads(file.read_text("utf8"))
        if (
            not isinstance(document, dict)
            or set(document) != {"encoding", "jsonBytes", "data"}
            or document["encoding"] != "gzip-base64"
            or type(document["jsonBytes"]) is not int
            or document["jsonBytes"] != sizes[standard_files[name]]
            or not isinstance(document["data"], str)
            or not document["data"]
            or len(document["data"]) % 4 != 0
        ):
            raise ValueError(
                f"Invalid current mobile {file.name}: expected gzip-base64 carrier metadata"
            )

    return {
        "productRoot": str(MOBILE_OUTPUT),
        "data": [{"path": str(file), "bytes": size} for file, size in sizes.items()],
    }


def execute(check, args, env):
    if check.id == "mobile-input-set":
        return verify_mobile_inputs()
    if check.id == "input-set":
        return verify_inputs(args)
    if check.scope == "browser" or check.scope == "performance":
        if sys.platform != "win32":
            raise ValueError("Browser scope requires Windows Chrome")
        if (
            not args.chrome
            or not args.chrome.is_file()
            or not args.playwright
            or not (args.playwright / "package.json").is_file()
        ):
            raise FileNotFoundError(
                "Browser scope requires explicit existing --chrome and --playwright"
            )
    commands = [check.command]
    if check.scope == "scenario":
        commands = [(*check.command, "--profile", scenario) for scenario in SCENARIOS]
    exits = []
    for command in commands:
        run = subprocess.run(
            command,
            cwd=ROOT,
            env=env,
            capture_output=True,
            text=True,
            encoding="utf8",
            errors="replace",
        )
        exits.append(run.returncode)
        if run.returncode:
            error = RuntimeError(
                f"Exit {run.returncode}: " + (run.stderr or run.stdout)[-2400:]
            )
            error.exit_code = run.returncode
            raise error
    return {"exitCodes": exits}


def run(args):
    run_started = time.perf_counter()
    checks = registry(args)
    selected = select_checks(checks, args)
    report = {
        "schemaVersion": 1,
        "mode": args.mode,
        "domain": args.domain,
        "status": "passed",
        "checks": [],
        "scope": (
            "actual declared batch; no build, publication, source overlays "
            "or dependency installation"
        ),
        "performanceRequested": args.performance,
        "browserRequested": args.mode in ("delivery", "mobile") or args.browser,
    }
    if args.mode == "mobile":
        report.update(
            productRoot=str(MOBILE_OUTPUT),
            wechatRuntime="not-run; this mode inspects WeChat artifacts only",
        )
    report["interactionPerformanceRequested"] = args.interaction_performance
    report["interactionOperationsRequested"] = args.interaction_operations
    if args.list:
        report["status"] = "not-run"
        report["checks"] = [
            {
                "id": check.id,
                "scope": check.scope,
                "target": check.target,
                "domains": list(check.domains),
                "requires": list(check.requires),
                "selected": check.id in selected,
                "command": list(check.command),
            }
            for check in checks
        ]
        return report
    report["runId"] = str(uuid4())
    env = dict(os.environ, PYTHONDONTWRITEBYTECODE="1", PYTHONIOENCODING="utf-8")
    if args.candidate:
        env["GUIDE_CHECK_CANDIDATE"] = str(args.candidate.resolve())
    env["GUIDE_CHECK_OUTPUT"] = str(args.output.parent)
    env["PYTHONPATH"] = os.pathsep.join(
        [
            str(WORK),
            str(WORK / "tests/helpers"),
            env.get("PYTHONPATH", ""),
        ]
    )
    states = {}
    for check in checks:
        item = {
            "id": check.id,
            "scope": check.scope,
            "target": check.target,
            "domains": list(check.domains),
            "requires": list(check.requires),
        }
        if check.id not in selected:
            item.update(status="skipped", reason="outside requested scope")
        elif any(states.get(required) != "passed" for required in check.requires):
            item.update(status="skipped", reason="prerequisite did not pass")
            report["status"] = "failed"
        else:
            check_started = time.perf_counter()
            try:
                item.update(status="passed", **execute(check, args, env))
            except Exception as error:
                item.update(status="failed", error=str(error))
                report["status"] = "failed"
            item["seconds"] = round(time.perf_counter() - check_started, 3)
        states[check.id] = item["status"]
        report["checks"].append(item)
        print(item["status"].upper() + ": " + check.id, flush=True)
    report["counts"] = {
        status: sum(item["status"] == status for item in report["checks"])
        for status in ("passed", "failed", "skipped")
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    # 检查复用结果路径的引用前，先写入本次执行身份。
    # 读取旧结果会漏报已被替代的引用。
    args.output.write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", "utf8"
    )
    try:
        report["documentation"] = audit_documentation(ROOT)
        if report["documentation"].get("status") != "passed":
            report["status"] = "failed"
    except Exception as error:
        report["documentation"] = {"status": "failed", "error": str(error)}
        report["status"] = "failed"
    print("DOCUMENTATION: " + report["documentation"]["status"].upper(), flush=True)
    report["seconds"] = round(time.perf_counter() - run_started, 3)
    args.output.write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", "utf8"
    )
    return report


def audit_documentation(root):
    """使用与独立文档命令相同的只读审计。"""
    from check_docs import audit

    return audit(root)


def main(argv=None):
    args = arguments(argv)
    report = run(args)
    print(
        json.dumps(
            report
            if args.list
            else {
                "status": report["status"],
                "counts": report["counts"],
                "output": str(args.output),
            },
            ensure_ascii=False,
        )
    )
    return 1 if report["status"] == "failed" else 0


if __name__ == "__main__":
    raise SystemExit(main())
