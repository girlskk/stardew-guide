"""独立检查检查入口的范围、依赖和失败处理契约。"""

from __future__ import annotations

import base64
import contextlib
import gzip
import importlib.util
import io
import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.dont_write_bytecode = True
WORK = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location(
    "guide_check_runner", WORK / "tools/checks/run_checks.py"
)
Runner = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = Runner
spec.loader.exec_module(Runner)

import accept_pc as AcceptPC  # noqa: E402


class ManagedEntityCoverageChecks(unittest.TestCase):
    coverage_args = [
        "--mode",
        "domain",
        "--domain",
        "shell",
        "--only",
        "actual-payload",
        "--entity-coverage",
    ]
    coverage_name = "entity-coverage-validation.json"

    def test_entity_coverage_is_managed_only_after_a_product_run(self):
        batch = WORK / ".build/pc/tmp/accept-fixture"
        options, delegated = AcceptPC.acceptance_arguments(self.coverage_args, batch)
        self.assertTrue(options.entity_coverage)
        self.assertEqual(options.build_root, batch / "build")
        self.assertNotIn("--entity-coverage", delegated)
        with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
            AcceptPC.acceptance_arguments(
                ["--mode", "quick", "--entity-coverage"], batch
            )

    def test_verified_coverage_retains_only_the_formal_receipt(self):
        for verifies in (True, False):
            with self.subTest(verifies=verifies), tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp).resolve()
                formal = root / ".build/pc/current"
                receipt = formal / "validation" / self.coverage_name
                receipt.parent.mkdir(parents=True)
                receipt.write_text('"previous"\n', "utf8")
                accepted = formal / "validation/pc-formal-acceptance.json"
                accepted.write_text(
                    '{"batch": "formal-batch", "runId": "formal-run"}\n', "utf8"
                )
                batch = root / ".build/pc/tmp/accept-fixture"
                checks = batch / "checks"
                checks.mkdir(parents=True)
                inventory = checks / "entity-coverage-inventory.json"
                options, delegated = AcceptPC.acceptance_arguments(
                    self.coverage_args, batch
                )

                def run_step(command, *, cwd):
                    program = Path(command[4]).name
                    if program == "build_unified.py":
                        return subprocess.CompletedProcess(command, 0)
                    output = Path(command[command.index("--output") + 1])
                    if program == "run_checks.py":
                        self.assertEqual(output, options.output)
                        output.write_text(
                            '{"status":"passed","runId":"checks","checks":[]}', "utf8"
                        )
                        return subprocess.CompletedProcess(command, 0)
                    self.assertEqual(cwd, root)
                    for flag, path in (
                        ("--index", root / "index.html"),
                        ("--build-root", formal),
                        ("--acceptance-receipt", accepted),
                    ):
                        self.assertEqual(Path(command[command.index(flag) + 1]), path)
                    if program == "entity_coverage_inventory.py":
                        self.assertEqual(output, inventory)
                        output.write_text('{"entities":[]}', "utf8")
                        return subprocess.CompletedProcess(command, 0)
                    self.assertEqual(program, "check_entity_coverage_inventory.py")
                    self.assertEqual(output, checks / self.coverage_name)
                    self.assertEqual(
                        Path(command[command.index("--inventory") + 1]), inventory
                    )
                    self.assertTrue(inventory.is_file())
                    if verifies:
                        output.write_text('{"status":"passed","profiles":{}}', "utf8")
                    return subprocess.CompletedProcess(command, 0 if verifies else 1)

                summary = {"status": "failed"}
                with (
                    patch.object(AcceptPC, "WORK", root),
                    patch.object(AcceptPC.subprocess, "run", side_effect=run_step),
                    patch(
                        "pipeline.build.cleanup.retire_build_roots",
                        return_value={"status": "complete"},
                    ) as clean,
                ):
                    code = AcceptPC.run_acceptance(batch, options, delegated, summary)
                self.assertEqual(code, 0 if verifies else 1)
                self.assertFalse(
                    (root / ".build/pc/validation" / self.coverage_name).exists()
                )
                if verifies:
                    clean.assert_called_once()
                    self.assertEqual(
                        clean.call_args.args[:3], (root, [batch], [formal])
                    )
                    self.assertFalse((checks / self.coverage_name).exists())
                    self.assertEqual(summary["entityCoverage"]["receipt"], str(receipt))
                    result = json.loads(receipt.read_text("utf8"))
                    self.assertEqual(result["acceptedBuildRunId"], "formal-run")
                    self.assertEqual(result["runId"], batch.name)
                    self.assertEqual(result["checkRunId"], "checks")
                else:
                    clean.assert_not_called()
                    self.assertEqual(summary["phase"], "entity-coverage")
                    self.assertEqual(receipt.read_text("utf8"), '"previous"\n')
                    self.assertTrue(inventory.is_file())


class RunnerChecks(unittest.TestCase):
    def setUp(self):
        # 检查运行器的测试样例在隔离的临时工作区写入数据。
        # 下方专门的用例也将实际文档审查绑定至各自的临时工作区。
        self.real_documentation_audit = Runner.audit_documentation
        guard = patch.object(
            Runner, "audit_documentation", return_value={"status": "passed"}
        )
        self.addCleanup(guard.stop)
        guard.start()

    def test_mobile_has_an_independent_current_product_scope(self):
        args = Runner.arguments(["--mode", "mobile", "--list"])
        checks = Runner.registry(args)
        expected = {
            "mobile-input-set",
            "mobile-monsters",
            "mobile-cooking",
            "mobile-planning",
            "mobile-waters-planning-model",
            "mobile-planting-planning-model",
            "mobile-monsters-data-model",
            "mobile-cooking-data-model",
            "mobile-data-model",
            "mobile-crop-data-model",
            "mobile-forage-data-model",
            "mobile-quality",
            "mobile-artifacts",
            "mobile-h5",
            "mobile-list-ui",
            "mobile-settings-presentation",
            "mobile-catalogue-icons",
            "mobile-catalogue-counts",
            "mobile-fish-detail",
            "mobile-forage",
            "mobile-seeds",
            "mobile-equipment",
            "mobile-trinkets",
            "mobile-artisan",
            "mobile-plants",
            "mobile-devices",
            "mobile-animals",
            "mobile-honey",
            "mobile-equipment-data-model",
            "mobile-trinkets-data-model",
            "mobile-artisan-data-model",
            "mobile-plants-data-model",
            "mobile-animals-data-model",
        }
        self.assertEqual(Runner.select_checks(checks, args), expected)
        self.assertIsNone(args.candidate)
        self.assertIsNone(args.build_root)
        self.assertEqual(args.output.name, "mobile-check-run.json")
        report = Runner.run(args)
        self.assertEqual(report["productRoot"], str(WORK / ".build/mobile"))
        self.assertTrue(report["browserRequested"])
        self.assertIn("not-run", report["wechatRuntime"])
        self.assertFalse(any("input-set" in check.requires for check in checks))
        for identity, path in [
            ("mobile-monsters", "tests/runtime/h5/check-monsters.cjs"),
            ("mobile-cooking", "tests/runtime/h5/check-cooking.cjs"),
            ("mobile-planning", "tests/runtime/h5/check-planning.cjs"),
            (
                "mobile-waters-planning-model",
                "tests/model/check-mobile-water-planning.cjs",
            ),
            (
                "mobile-planting-planning-model",
                "tests/integration/check-mobile-planting-planning.cjs",
            ),
            (
                "mobile-monsters-data-model",
                "tests/model/test_mobile_monsters_export.py",
            ),
            ("mobile-cooking-data-model", "tests/model/test_mobile_cooking_export.py"),
            ("mobile-data-model", "tests/model/test_mobile_fish_export.py"),
            ("mobile-crop-data-model", "tests/model/test_mobile_crops_export.py"),
            ("mobile-forage-data-model", "tests/model/test_mobile_forage_export.py"),
            ("mobile-forage", "tests/runtime/h5/check-forage.cjs"),
            ("mobile-seeds", "tests/runtime/h5/check-seeds.cjs"),
            ("mobile-equipment", "tests/runtime/h5/check-equipment.cjs"),
            (
                "mobile-equipment-data-model",
                "tests/model/test_mobile_equipment_export.py",
            ),
            (
                "mobile-trinkets-data-model",
                "tests/model/test_mobile_trinkets_export.py",
            ),
            ("mobile-trinkets", "tests/runtime/h5/check-trinkets.cjs"),
            ("mobile-artisan-data-model", "tests/model/test_mobile_artisan_export.py"),
            ("mobile-artisan", "tests/runtime/h5/check-artisan.cjs"),
            ("mobile-plants-data-model", "tests/model/test_mobile_plants_export.py"),
            ("mobile-plants", "tests/runtime/h5/check-plants.cjs"),
            ("mobile-devices", "tests/runtime/h5/check-devices.cjs"),
            ("mobile-animals", "tests/runtime/h5/check-animals.cjs"),
            ("mobile-animals-data-model", "tests/model/test_mobile_animals_export.py"),
            ("mobile-quality", "tools/mobile.mjs"),
            ("mobile-artifacts", "tests/integration/check-mobile-artifacts.cjs"),
            (
                "mobile-catalogue-icons",
                "tests/runtime/h5/check-catalogue-icons.cjs",
            ),
            (
                "mobile-settings-presentation",
                "tests/runtime/h5/check-settings-presentation.cjs",
            ),
            ("mobile-list-ui", "tests/runtime/h5/check-list-ui.cjs"),
            ("mobile-h5", "tests/runtime/h5/check-app.cjs"),
        ]:
            self.assertIn(
                str(WORK / path),
                next(check.command for check in checks if check.id == identity),
            )

    def test_mobile_generated_checks_never_enter_quick_or_pc_delivery(self):
        for mode in ("quick", "delivery"):
            args = Runner.arguments(["--mode", mode, "--list"])
            self.assertTrue(
                {
                    "mobile-quality",
                    "mobile-data-model",
                    "mobile-artifacts",
                    "mobile-h5",
                    "mobile-catalogue-icons",
                }.isdisjoint({check.id for check in Runner.registry(args)})
            )
        focused = Runner.arguments(
            ["--mode", "mobile", "--list", "--only", "mobile-quality"]
        )
        self.assertEqual(
            Runner.select_checks(Runner.registry(focused), focused),
            {
                "mobile-input-set",
                "mobile-data-model",
                "mobile-crop-data-model",
                "mobile-forage-data-model",
                "mobile-equipment-data-model",
                "mobile-trinkets-data-model",
                "mobile-artisan-data-model",
                "mobile-plants-data-model",
                "mobile-animals-data-model",
                "mobile-quality",
            },
        )
        for flag in ("--candidate", "--build-root"):
            with (
                contextlib.redirect_stderr(io.StringIO()),
                self.assertRaises(SystemExit),
            ):
                Runner.arguments(["--mode", "mobile", "--list", flag, "pc-artifact"])

    def test_catalogue_icons_browser_uses_actual_mobile_scope_and_shared_prerequisites(
        self,
    ):
        args = Runner.arguments(
            ["--mode", "mobile", "--list", "--only", "mobile-catalogue-icons"]
        )
        checks = Runner.registry(args)
        check = next(check for check in checks if check.id == "mobile-catalogue-icons")
        self.assertEqual(check.target, "mobile-h5")
        self.assertEqual(check.scope, "browser")
        self.assertEqual(check.requires, ("mobile-quality", "mobile-artifacts"))
        self.assertIn(
            str(WORK / "tests/runtime/h5/check-catalogue-icons.cjs"), check.command
        )
        for flag in ("--chrome", "--playwright", "--output"):
            self.assertIn(flag, check.command)
        self.assertEqual(
            check.command[check.command.index("--output") + 1],
            str(
                WORK / ".build/mobile/h5/validation/mobile-catalogue-icons-browser.json"
            ),
        )
        self.assertEqual(
            Runner.select_checks(checks, args),
            {
                "mobile-input-set",
                "mobile-data-model",
                "mobile-crop-data-model",
                "mobile-forage-data-model",
                "mobile-equipment-data-model",
                "mobile-trinkets-data-model",
                "mobile-artisan-data-model",
                "mobile-plants-data-model",
                "mobile-animals-data-model",
                "mobile-quality",
                "mobile-artifacts",
                "mobile-catalogue-icons",
            },
        )

    def test_pc_delivery_registers_desktop_cases_and_desktop_device_selections(self):
        args = Runner.arguments(["--mode", "delivery", "--list"])
        checks = Runner.registry(args)
        selected = Runner.select_checks(checks, args)
        self.assertFalse(
            any(identity.startswith("chrome-mobile-") for identity in selected)
        )
        self.assertTrue(
            {
                "semantic-columns",
                "table-pagination",
                "processing-device-scopes",
                "chrome-pc-filter-controls",
                "chrome-pc-table-settings",
                "chrome-pc-table-density",
            }
            <= selected
        )
        desktop = {
            check.id: check for check in checks if check.id.startswith("chrome-pc-")
        }
        expected = {
            "chrome-pc-filter-controls": "desktop-columns,desktop-direct-filters",
            "chrome-pc-table-settings": "pc-columns",
            "chrome-pc-table-density": "desktop-geometry",
        }
        for identity, cases in expected.items():
            self.assertEqual(desktop[identity].target, "pc")
            command = desktop[identity].command
            self.assertEqual(command[command.index("--cases") + 1], cases)
            self.assertEqual(
                Path(command[1]),
                WORK / "tests/runtime/pc" / (identity.removeprefix("chrome-") + ".cjs"),
            )
        for check in checks:
            if check.scope == "browser":
                self.assertFalse(
                    any(Path(arg).name.startswith("mobile-") for arg in check.command)
                )
                for flag in ("--devices", "--presentations", "--modes"):
                    if flag in check.command:
                        values = check.command[check.command.index(flag) + 1].split(",")
                        self.assertNotIn("mobile", values, check.id)

    def test_product_targets_are_validated_and_selection_contracts_are_read_only(self):
        pc = Runner.arguments(["--mode", "delivery", "--list"])
        mobile = Runner.arguments(["--mode", "mobile", "--list"])
        for args, check in [
            (pc, Runner.Check("wrong", ("shell",), (), target="mobile-h5")),
            (mobile, Runner.Check("wrong", ("mobile",), (), target="pc")),
            (pc, Runner.Check("wrong", ("shell",), (), target="unregistered")),
        ]:
            with self.assertRaisesRegex(
                ValueError, "outside the declared product scope"
            ):
                Runner.select_checks([check], args)
        with (
            patch.object(Runner, "execute", side_effect=AssertionError("read only")),
            patch.object(
                Runner, "audit_documentation", side_effect=AssertionError("read only")
            ),
        ):
            contracts = Runner.selection_contracts()
        self.assertEqual(set(contracts), {"quick", "delivery", "mobile"})
        for mode in ("quick", "delivery"):
            self.assertTrue(
                all(row["target"] in {"pc", "maintenance"} for row in contracts[mode])
            )
        self.assertEqual(
            {row["target"] for row in contracts["mobile"]},
            {"mobile-data", "mobile-product", "mobile-artifact", "mobile-h5"},
        )

    def test_documentation_failure_blocks_every_execution_mode_after_new_result_is_written(
        self,
    ):
        for mode in ("quick", "domain", "delivery", "mobile"):
            with self.subTest(mode=mode), tempfile.TemporaryDirectory() as directory:
                base = Path(directory)
                argv = ["--mode", mode, "--output", str(base / "result.json")]
                if mode == "domain":
                    argv += ["--domain", "shell"]
                if mode in ("domain", "delivery"):
                    argv += [
                        "--candidate",
                        str(base / "index.html"),
                        "--build-root",
                        str(base / "build"),
                    ]
                args = Runner.arguments(argv)
                args.output.write_text('{"runId":"old-execution"}', "utf8")
                target = "mobile-data" if mode == "mobile" else "pc"
                checks = [
                    Runner.Check(
                        "fixture",
                        ("mobile" if mode == "mobile" else "shell",),
                        (),
                        target=target,
                    )
                ]

                def audit(root):
                    current = json.loads(args.output.read_text("utf8"))
                    self.assertNotEqual(current["runId"], "old-execution")
                    self.assertEqual(current["checks"][0]["status"], "passed")
                    self.assertEqual(current["checks"][0]["target"], target)
                    return {
                        "status": "failed",
                        "errors": [
                            {"rule": "evidence-identity", "message": "replaced result"}
                        ],
                    }

                with (
                    patch.object(Runner, "registry", return_value=checks),
                    patch.object(Runner, "execute", return_value={}),
                    patch.object(Runner, "audit_documentation", side_effect=audit),
                    patch.object(Runner, "arguments", return_value=args),
                    contextlib.redirect_stdout(io.StringIO()),
                ):
                    self.assertEqual(Runner.main(), 1)
                report = json.loads(args.output.read_text("utf8"))
                self.assertEqual(report["status"], "failed")
                self.assertEqual(
                    report["counts"], {"passed": 1, "failed": 0, "skipped": 0}
                )
                self.assertEqual(
                    report["documentation"]["errors"][0]["rule"], "evidence-identity"
                )

    def test_documentation_audit_exception_and_real_invalid_workspace_fail_closed(self):
        with tempfile.TemporaryDirectory() as directory:
            base = Path(directory)
            args = Runner.arguments(
                ["--mode", "quick", "--output", str(base / "result.json")]
            )
            checks = [
                Runner.Check("fixture", ("maintenance",), (), target="maintenance")
            ]
            for audit in (
                self.real_documentation_audit,
                lambda root: (_ for _ in ()).throw(ValueError("cannot audit")),
            ):
                with (
                    patch.object(Runner, "ROOT", base),
                    patch.object(Runner, "registry", return_value=checks),
                    patch.object(Runner, "execute", return_value={}),
                    patch.object(Runner, "audit_documentation", side_effect=audit),
                    contextlib.redirect_stdout(io.StringIO()),
                ):
                    report = Runner.run(args)
                self.assertEqual(report["status"], "failed")
                self.assertEqual(report["documentation"]["status"], "failed")

    def test_mobile_input_failure_skips_artifact_consumers_without_building(self):
        with tempfile.TemporaryDirectory() as directory:
            base = Path(directory)
            args = Runner.arguments(
                ["--mode", "mobile", "--output", str(base / "run.json")]
            )

            def execute(check, args, env):
                if check.id == "mobile-input-set":
                    raise FileNotFoundError("current mobile data missing")
                self.assertIn(
                    check.id,
                    {
                        "mobile-data-model",
                        "mobile-crop-data-model",
                        "mobile-forage-data-model",
                        "mobile-equipment-data-model",
                        "mobile-trinkets-data-model",
                        "mobile-artisan-data-model",
                        "mobile-plants-data-model",
                        "mobile-animals-data-model",
                    },
                )
                return {"exitCodes": [0]}

            with (
                patch.object(Runner, "execute", side_effect=execute),
                contextlib.redirect_stdout(io.StringIO()),
            ):
                report = Runner.run(args)
            states = {check["id"]: check["status"] for check in report["checks"]}
            self.assertEqual(
                states,
                {
                    "mobile-input-set": "failed",
                    "mobile-monsters": "skipped",
                    "mobile-cooking": "skipped",
                    "mobile-planning": "skipped",
                    "mobile-waters-planning-model": "skipped",
                    "mobile-planting-planning-model": "skipped",
                    "mobile-monsters-data-model": "skipped",
                    "mobile-cooking-data-model": "skipped",
                    "mobile-data-model": "passed",
                    "mobile-crop-data-model": "passed",
                    "mobile-forage-data-model": "passed",
                    "mobile-equipment-data-model": "passed",
                    "mobile-trinkets-data-model": "passed",
                    "mobile-artisan-data-model": "passed",
                    "mobile-plants-data-model": "passed",
                    "mobile-animals-data-model": "passed",
                    "mobile-quality": "skipped",
                    "mobile-artifacts": "skipped",
                    "mobile-h5": "skipped",
                    "mobile-list-ui": "skipped",
                    "mobile-settings-presentation": "skipped",
                    "mobile-catalogue-icons": "skipped",
                    "mobile-catalogue-counts": "skipped",
                    "mobile-fish-detail": "skipped",
                    "mobile-forage": "skipped",
                    "mobile-seeds": "skipped",
                    "mobile-equipment": "skipped",
                    "mobile-trinkets": "skipped",
                    "mobile-artisan": "skipped",
                    "mobile-plants": "skipped",
                    "mobile-devices": "skipped",
                    "mobile-animals": "skipped",
                    "mobile-honey": "skipped",
                },
            )
            self.assertEqual(report["status"], "failed")

    def test_mobile_input_set_requires_all_domains_and_current_shapes(self):
        with tempfile.TemporaryDirectory() as directory:
            product = Path(directory)
            data = product / "inputs/current/data"
            data.mkdir(parents=True)
            registry = json.loads((WORK / "web/mobile/datasets.json").read_text("utf8"))
            profiled = {"profiles": {"vanilla": {}, "modded": {}}}
            monster_base = {"provenance": {}, "contentPacks": [], "items": []}
            canonical = {
                "crops": {**profiled, "cropAlternatives": []},
                "artisan-index": {**profiled, "kind": "artisan"},
                "honey-index": {**profiled, "kind": "honey"},
                "planting-planning": {**profiled, "annualAlternatives": []},
                "monsters": {**monster_base, "commonDropIndex": []},
                "monster-rewards": {**monster_base, "groups": [], "locations": []},
            }
            expected = {}
            for name, contract in registry.items():
                raw = json.dumps(canonical.get(name, profiled)).encode("utf8")
                expected[f"{name}.json"] = raw
                if "packed" in (contract["h5"], contract["weapp"]):
                    expected[f"{name}.packed.json"] = json.dumps(
                        {
                            "encoding": "gzip-base64",
                            "jsonBytes": len(raw),
                            "data": base64.b64encode(
                                gzip.compress(raw, mtime=0)
                            ).decode("ascii"),
                        }
                    ).encode("utf8")
            self.assertEqual(len(expected), 35)
            self.assertIn("recovery-planning.json", expected)
            self.assertIn("planting-planning.json", expected)
            self.assertIn("monster-rewards.json", expected)
            args = Runner.arguments(["--mode", "mobile", "--list"])
            check = next(
                value
                for value in Runner.registry(args)
                if value.id == "mobile-input-set"
            )
            with patch.object(Runner, "MOBILE_OUTPUT", product):
                for name, payload in expected.items():
                    (data / name).write_bytes(payload)
                for name in (
                    "catalogue.packed.json",
                    "monster-rewards.packed.json",
                    "equipment-comparison.packed.json",
                    "recovery-planning.packed.json",
                ):
                    (data / name).unlink()
                    with self.assertRaisesRegex(FileNotFoundError, name):
                        Runner.execute(check, args, {})
                    (data / name).write_bytes(expected[name])
                carrier = json.loads(expected["catalogue.packed.json"])
                malformed = {
                    "crops.json": profiled,
                    "honey-index.json": {**profiled, "kind": "artisan"},
                    "devices.json": {"profiles": {"vanilla": {}}},
                    "catalogue.packed.json": {
                        **carrier,
                        "jsonBytes": carrier["jsonBytes"] + 1,
                    },
                }
                for name, payload in malformed.items():
                    (data / name).write_text(json.dumps(payload), encoding="utf8")
                    with self.assertRaisesRegex(ValueError, re.escape(name)):
                        Runner.execute(check, args, {})
                    (data / name).write_bytes(expected[name])
                result = Runner.execute(check, args, {})
            self.assertEqual(
                {Path(row["path"]).name for row in result["data"]}, set(expected)
            )

    def test_planning_atlas_source_checks_have_real_current_consumers(self):
        args = Runner.arguments(["--mode", "quick", "--list"])
        checks = {check.id: check for check in Runner.registry(args)}
        for identity, relative in [
            ("pig-planning", "tests/model/test_pig_planning.py"),
            (
                "processing-device-scopes",
                "tests/model/check-processing-device-scopes.cjs",
            ),
            (
                "processing-device-view",
                "tests/integration/check-processing-device-view.cjs",
            ),
        ]:
            self.assertIn(identity, checks)
            self.assertTrue((WORK / relative).is_file())
            self.assertIn(str(WORK / relative), checks[identity].command)

    def test_shared_processing_source_adapters_have_registered_model_consumers(self):
        args = Runner.arguments(["--mode", "quick", "--list"])
        checks = {check.id: check for check in Runner.registry(args)}
        for identity, relative in [
            ("cooking-input-states", "tests/model/test_cooking_inputs.py"),
            ("processing-rule-owners", "tests/model/test_processing_rule_owners.py"),
        ]:
            self.assertIn(str(WORK / relative), checks[identity].command)
            self.assertIn("cooking", checks[identity].domains)

    def test_planning_atlas_browser_and_performance_are_explicit_scopes(self):
        expected = {
            "chrome-processing-device-scopes": {
                "input-set",
                "actual-payload",
                "processing-device-scopes",
                "processing-device-view",
            },
            "chrome-fish-query-details": {
                "input-set",
                "actual-payload",
                "fish-application",
                "fish-page-state",
                "fish-pack-filters",
                "fish-page-lifecycle",
                "fish-input-runtime",
            },
            "chrome-animal-pig-planning": {
                "input-set",
                "actual-payload",
                "actual-animal-page",
                "animal-model-rules",
                "pig-planning",
            },
            "planning-atlas-performance": {"input-set"},
        }
        for identity, dependencies in expected.items():
            with self.subTest(identity=identity):
                args = Runner.arguments(
                    [
                        "--mode",
                        "domain",
                        "--domain",
                        "shell",
                        "--browser",
                        "--list",
                        "--only",
                        identity,
                    ]
                )
                selected = Runner.select_checks(Runner.registry(args), args)
                self.assertEqual(selected, dependencies | {identity})

    def test_combat_build_model_requires_bound_artifact_inputs(self):
        current = WORK / ".build" / "declared-current-batch"
        args = Runner.arguments(
            [
                "--mode",
                "domain",
                "--domain",
                "combat",
                "--list",
                "--build-root",
                str(current),
                "--only",
                "actual-combat-model",
            ]
        )
        check = next(
            check
            for check in Runner.registry(args)
            if check.id == "actual-combat-model"
        )
        self.assertEqual(
            check.command[check.command.index("--build-root") + 1],
            str(current.resolve()),
        )
        self.assertEqual(check.scope, "artifact")
        self.assertEqual(
            Runner.select_checks(Runner.registry(args), args),
            {"actual-combat-model", "input-set", "combat-model"},
        )
        defaults = Runner.arguments(
            ["--mode", "quick", "--list", "--only", "combat-model"]
        )
        check = next(
            check for check in Runner.registry(defaults) if check.id == "combat-model"
        )
        self.assertFalse(any(part == "--build-root" for part in check.command))

    def test_shared_search_presentation_uses_actual_six_domain_candidate(self):
        args = Runner.arguments(
            [
                "--mode",
                "domain",
                "--domain",
                "shell",
                "--browser",
                "--list",
                "--only",
                "chrome-search-presentation",
            ]
        )
        checks = Runner.registry(args)
        self.assertEqual(
            Runner.select_checks(checks, args),
            {
                "chrome-search-presentation",
                "input-set",
                "actual-payload",
                "search-presentation",
            },
        )
        check = next(
            check for check in checks if check.id == "chrome-search-presentation"
        )
        self.assertEqual(check.scope, "browser")
        self.assertIn(
            "tests/runtime/pc/search-presentation.cjs",
            " ".join(check.command).replace("\\", "/"),
        )
        for flag in (
            "--candidate",
            "--build-root",
            "--temp",
            "--visual-output",
            "--playwright",
            "--chrome",
        ):
            self.assertIn(flag, check.command)

    def test_search_presentation_performance_is_an_explicit_bounded_after_check(self):
        args = Runner.arguments(
            [
                "--mode",
                "domain",
                "--domain",
                "shell",
                "--browser",
                "--list",
                "--only",
                "search-presentation-performance",
            ]
        )
        checks = Runner.registry(args)
        self.assertEqual(
            Runner.select_checks(checks, args),
            {"search-presentation-performance", "input-set"},
        )
        check = next(
            check for check in checks if check.id == "search-presentation-performance"
        )
        self.assertEqual(check.scope, "performance")
        self.assertIn("--phase", check.command)
        self.assertEqual(check.command[check.command.index("--phase") + 1], "after")
        self.assertIn("--baseline", check.command)
        self.assertNotIn("--interaction-operations", check.command)

    def test_ingredient_overview_uses_actual_cooking_and_native_model(self):
        args = Runner.arguments(
            [
                "--mode",
                "domain",
                "--domain",
                "cooking",
                "--browser",
                "--list",
                "--only",
                "chrome-cooking-ingredient-overview",
            ]
        )
        checks = Runner.registry(args)
        self.assertEqual(
            Runner.select_checks(checks, args),
            {
                "chrome-cooking-ingredient-overview",
                "input-set",
                "actual-payload",
                "actual-cooking",
                "cooking-model",
                "cooking-application",
            },
        )
        check = next(
            check
            for check in checks
            if check.id == "chrome-cooking-ingredient-overview"
        )
        self.assertEqual(check.scope, "browser")
        self.assertIn(
            "tests/runtime/pc/cooking-ingredient-overview.cjs",
            " ".join(check.command).replace("\\", "/"),
        )
        for flag in (
            "--candidate",
            "--build-root",
            "--temp",
            "--visual-output",
            "--playwright",
            "--chrome",
        ):
            self.assertIn(flag, check.command)

    def test_current_combat_browser_scopes_replace_retired_relationship_ui(self):
        args = Runner.arguments(
            ["--mode", "domain", "--domain", "combat", "--browser", "--list"]
        )
        checks = Runner.registry(args)
        ids = {check.id for check in checks}
        retired = {
            "chrome-combat-readability",
            "chrome-combat-filter-monster-details",
            "chrome-combat-player-summaries",
            "chrome-combat-location-rules",
            "chrome-combat-unified-rewards",
            "chrome-combat-query-comparison-skills",
            "chrome-combat-relation-queries",
        }
        self.assertTrue(retired.isdisjoint(ids))
        self.assertTrue(
            {
                "chrome-combat-search-details",
                "chrome-combat-equipment-query",
                "chrome-combat-module",
            }
            <= ids
        )
        old = Runner.arguments(
            [
                "--mode",
                "domain",
                "--domain",
                "combat",
                "--browser",
                "--list",
                "--only",
                "chrome-combat-relation-queries",
            ]
        )
        with self.assertRaisesRegex(ValueError, "Unknown check IDs"):
            Runner.select_checks(Runner.registry(old), old)

    def test_combat_search_details_have_current_native_pair_and_view_contracts(self):
        args = Runner.arguments(
            [
                "--mode",
                "domain",
                "--domain",
                "combat",
                "--browser",
                "--list",
                "--only",
                "chrome-combat-search-details",
            ]
        )
        checks = Runner.registry(args)
        self.assertEqual(
            Runner.select_checks(checks, args),
            {
                "chrome-combat-search-details",
                "input-set",
                "actual-payload",
                "actual-combat",
                "actual-combat-model",
                "combat-model",
                "combat-view",
                "combat-runtime",
                "search-presentation",
            },
        )
        check = next(
            check for check in checks if check.id == "chrome-combat-search-details"
        )
        self.assertEqual(check.scope, "browser")
        self.assertIn(
            "tests/runtime/pc/combat-search-details.cjs",
            " ".join(check.command).replace("\\", "/"),
        )
        for flag in (
            "--candidate",
            "--build-root",
            "--output",
            "--temp",
            "--visual-output",
            "--playwright",
            "--chrome",
        ):
            self.assertIn(flag, check.command)

    def test_monster_details_performance_is_explicit_and_scoped(self):
        ordinary = Runner.arguments(["--mode", "delivery", "--list"])
        self.assertNotIn(
            "combat-monster-details-performance",
            {check.id for check in Runner.registry(ordinary)},
        )
        for domain in ("combat", "shell"):
            args = Runner.arguments(
                [
                    "--mode",
                    "domain",
                    "--domain",
                    domain,
                    "--browser",
                    "--list",
                    "--only",
                    "combat-monster-details-performance",
                ]
            )
            checks = Runner.registry(args)
            self.assertEqual(
                Runner.select_checks(checks, args),
                {"combat-monster-details-performance", "input-set"},
            )
            check = next(
                check
                for check in checks
                if check.id == "combat-monster-details-performance"
            )
            self.assertEqual(check.scope, "performance")
            self.assertTrue(
                check.command[check.command.index("--baseline") + 1].endswith(
                    "combat-filter-monster-performance-before.json"
                )
            )
            self.assertTrue(
                check.command[check.command.index("--output") + 1].endswith(
                    "combat-filter-monster-performance-after.json"
                )
            )

    def test_combat_equipment_query_uses_same_batch_artifact_and_browser_inputs(self):
        args = Runner.arguments(
            [
                "--mode",
                "domain",
                "--domain",
                "combat",
                "--browser",
                "--list",
                "--only",
                "chrome-combat-equipment-query",
            ]
        )
        checks = Runner.registry(args)
        selected = Runner.select_checks(checks, args)
        self.assertEqual(
            selected,
            {
                "chrome-combat-equipment-query",
                "input-set",
                "actual-payload",
                "actual-combat",
                "actual-combat-model",
                "combat-model",
            },
        )
        check = next(
            check for check in checks if check.id == "chrome-combat-equipment-query"
        )
        self.assertEqual(check.scope, "browser")
        self.assertEqual(check.domains, ("combat", "shell"))
        self.assertTrue(
            any(value.endswith("combat-equipment-query.cjs") for value in check.command)
        )
        for flag in (
            "--candidate",
            "--build-root",
            "--temp",
            "--visual-output",
            "--playwright",
            "--chrome",
        ):
            self.assertIn(flag, check.command)
        self.assertTrue(
            check.command[check.command.index("--output") + 1].endswith(
                "combat-equipment-query-browser.json"
            )
        )

    def test_current_pc_scope_rejects_webkit(self):
        ordinary = Runner.arguments(["--mode", "delivery", "--list"])
        self.assertNotIn(
            "cross-engine-frame-ready",
            {check.id for check in Runner.registry(ordinary)},
        )
        for mode in ("quick", "delivery"):
            with (
                contextlib.redirect_stderr(io.StringIO()),
                self.assertRaises(SystemExit),
            ):
                Runner.arguments(["--mode", mode, "--list", "--webkit", "webkit.exe"])
        with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
            Runner.arguments(
                [
                    "--mode",
                    "domain",
                    "--domain",
                    "shell",
                    "--browser",
                    "--list",
                    "--webkit",
                    "webkit.exe",
                ]
            )

    def test_query_refinement_is_explicit_and_measurement_is_isolated(self):
        ordinary = Runner.arguments(["--mode", "delivery", "--list"])
        self.assertNotIn(
            "query-refinement-measurement",
            {check.id for check in Runner.registry(ordinary)},
        )
        for check_id, phase, scope in (
            ("chrome-query-refinement", "functional", "browser"),
            ("query-refinement-measurement", "measure", "performance"),
        ):
            args = Runner.arguments(
                [
                    "--mode",
                    "domain",
                    "--domain",
                    "shell",
                    "--browser",
                    "--list",
                    "--only",
                    check_id,
                ]
            )
            checks = Runner.registry(args)
            self.assertEqual(
                Runner.select_checks(checks, args), {check_id, "input-set"}
            )
            check = next(value for value in checks if value.id == check_id)
            self.assertEqual(check.scope, scope)
            self.assertEqual(check.command[check.command.index("--phase") + 1], phase)
            self.assertIn("--build-root", check.command)
        for argv in (
            ["--mode", "delivery", "--list", "--only", "query-refinement-measurement"],
            [
                "--mode",
                "domain",
                "--domain",
                "shell",
                "--list",
                "--only",
                "query-refinement-measurement",
            ],
            [
                "--mode",
                "domain",
                "--domain",
                "shell",
                "--browser",
                "--list",
                "--only",
                "query-refinement-measurement",
                "--only",
                "input-set",
            ],
        ):
            with (
                contextlib.redirect_stderr(io.StringIO()),
                self.assertRaises(SystemExit),
            ):
                Runner.arguments(argv)

    def test_current_crop_content_regression_is_registered(self):
        args = Runner.arguments(["--mode", "quick", "--list", "--only", "crop-content"])
        checks = Runner.registry(args)
        self.assertEqual(Runner.select_checks(checks, args), {"crop-content"})
        check = next(check for check in checks if check.id == "crop-content")
        self.assertIn("crops", check.domains)
        self.assertTrue(
            any(
                str(value)
                .replace("\\", "/")
                .endswith("tests/model/check-crop-content.cjs")
                for value in check.command
            )
        )

    def test_actual_pages_checks_bound_inputs_without_a_comparison_scope(self):
        args = Runner.arguments(["--mode", "delivery", "--list"])
        check = next(
            check for check in Runner.registry(args) if check.id == "actual-pages"
        )
        self.assertNotIn("--changes", check.command)
        self.assertNotIn("--baseline", check.command)
        self.assertIn("--candidate", check.command)
        self.assertIn("--build-root", check.command)

    def test_scope_rejects_missing_or_mixed_inputs(self):
        for argv in (
            ["--mode", "domain"],
            ["--mode", "delivery"],
            ["--mode", "quick", "--candidate", "index.html"],
            ["--mode", "quick", "--performance"],
            ["--mode", "delivery", "--only", "seed-costs"],
        ):
            with (
                contextlib.redirect_stderr(io.StringIO()),
                self.assertRaises(SystemExit),
            ):
                Runner.arguments(argv)

    def test_domain_requires_dependencies_and_rejects_unknown_id(self):
        args = Runner.arguments(
            [
                "--mode",
                "domain",
                "--domain",
                "crops",
                "--list",
                "--only",
                "crop-integration",
            ]
        )
        selected = Runner.select_checks(Runner.registry(args), args)
        self.assertEqual(
            selected,
            {
                "crop-integration",
                "crop-regressions",
                "input-set",
                "processing-records",
                "crop-calendars",
                "crop-availability",
                "crop-workload",
                "recipe-evidence",
                "farming-price-rules",
            },
        )
        args.only = ["misspelled-check"]
        with self.assertRaisesRegex(ValueError, "Unknown check IDs"):
            Runner.select_checks(Runner.registry(args), args)
        args.only = ["actual-fish-assumptions"]
        with self.assertRaisesRegex(ValueError, "outside the declared domain"):
            Runner.select_checks(Runner.registry(args), args)

    def test_missing_dependency_fails_without_claiming_dependent_passed(self):
        checks = [
            Runner.Check("dependency", ("crops",), ("does-not-exist",)),
            Runner.Check("dependent", ("crops",), (), ("dependency",)),
            Runner.Check("outside", ("fish",), ()),
        ]
        with tempfile.TemporaryDirectory() as directory:
            args = Runner.arguments(
                [
                    "--mode",
                    "quick",
                    "--output",
                    str(Path(directory) / "result.json"),
                    "--only",
                    "dependent",
                ]
            )
            with (
                patch.object(Runner, "registry", return_value=checks),
                patch.object(
                    Runner, "execute", side_effect=FileNotFoundError("missing runtime")
                ),
                contextlib.redirect_stdout(io.StringIO()),
            ):
                report = Runner.run(args)
            self.assertEqual(report["status"], "failed")
            self.assertEqual(
                [item["status"] for item in report["checks"]],
                ["failed", "skipped", "skipped"],
            )
            self.assertEqual(report["checks"][1]["reason"], "prerequisite did not pass")
            self.assertEqual(report["counts"], {"passed": 0, "failed": 1, "skipped": 2})
            self.assertEqual(json.loads(args.output.read_text("utf8")), report)

    def test_delivery_requires_browser_but_does_not_default_performance(self):
        args = Runner.arguments(["--mode", "delivery", "--list"])
        checks = Runner.registry(args)
        ids = {check.id for check in checks}
        self.assertTrue(
            {"chrome-global", "chrome-crops", "actual-pages", "input-set"} <= ids
        )
        self.assertNotIn("navigation-performance", ids)
        chrome = next(check for check in checks if check.id == "chrome-global")
        with self.assertRaises((ValueError, FileNotFoundError)):
            Runner.execute(chrome, args, {})

    def test_list_does_not_execute_or_write_results(self):
        with tempfile.TemporaryDirectory() as directory:
            args = Runner.arguments(
                [
                    "--mode",
                    "quick",
                    "--list",
                    "--output",
                    str(Path(directory) / "result.json"),
                ]
            )
            with (
                patch.object(
                    Runner, "execute", side_effect=AssertionError("must not execute")
                ),
                patch.object(
                    Runner,
                    "audit_documentation",
                    side_effect=AssertionError("must not audit"),
                ),
            ):
                report = Runner.run(args)
            self.assertEqual(report["status"], "not-run")
            self.assertFalse(args.output.exists())

    def test_source_metadata_scope_and_standalone_recovery_inputs_are_explicit(self):
        args = Runner.arguments(
            ["--mode", "delivery", "--list", "--build-root", "formal-build"]
        )
        checks = {check.id: check for check in Runner.registry(args)}
        self.assertEqual(checks["metadata-rendering"].scope, "source")
        command = checks["chrome-r5-crops-animals"].command
        self.assertEqual(command[command.index("--build-root") + 1], "formal-build")
        self.assertNotIn("storage-read-recovery", checks)
        ordinary = Runner.arguments(["--mode", "domain", "--domain", "fish", "--list"])
        self.assertNotIn(
            "fish-location-alignment", {check.id for check in Runner.registry(ordinary)}
        )
        focused = Runner.arguments(
            [
                "--mode",
                "domain",
                "--domain",
                "fish",
                "--browser",
                "--list",
                "--build-root",
                "formal-build",
                "--only",
                "fish-location-alignment",
            ]
        )
        registered = Runner.registry(focused)
        self.assertEqual(
            Runner.select_checks(registered, focused),
            {"fish-location-alignment", "input-set", "actual-payload"},
        )
        alignment = next(
            check for check in registered if check.id == "fish-location-alignment"
        )
        self.assertEqual(alignment.domains, ("fish", "shell"))
        self.assertEqual(alignment.scope, "browser")
        command = alignment.command
        self.assertEqual(command[command.index("--build-root") + 1], "formal-build")
        self.assertEqual(
            command[command.index("--output") + 1],
            str(focused.output.parent / "fish-location-alignment-browser"),
        )
        self.assertEqual(
            command[command.index("--temp") + 1],
            str(focused.temporary_root / "fish-location-alignment-chrome"),
        )

    def test_expensive_css_comparison_requires_explicit_scope_and_actual_baselines(
        self,
    ):
        argv = [
            "--mode",
            "domain",
            "--domain",
            "shell",
            "--list",
            "--browser",
            "--baseline",
            "reference",
            "--baseline-build-root",
            "reference-build",
        ]
        self.assertNotIn(
            "chrome-css-equivalence",
            {check.id for check in Runner.registry(Runner.arguments(argv))},
        )
        args = Runner.arguments(
            argv + ["--css-equivalence", "--only", "chrome-css-equivalence"]
        )
        selected = Runner.select_checks(Runner.registry(args), args)
        self.assertEqual(
            selected,
            {
                "chrome-css-equivalence",
                "input-set",
                "actual-payload",
                "actual-pages",
                "architecture-semantics",
            },
        )
        for invalid in (
            ["--mode", "quick", "--list", "--css-equivalence"],
            ["--mode", "delivery", "--list", "--css-equivalence"],
            [
                "--mode",
                "domain",
                "--domain",
                "shell",
                "--list",
                "--browser",
                "--css-equivalence",
            ],
        ):
            with (
                contextlib.redirect_stderr(io.StringIO()),
                self.assertRaises(SystemExit),
            ):
                Runner.arguments(invalid)

    def test_total_elapsed_is_not_last_check_elapsed(self):
        checks = [
            Runner.Check("first", ("maintenance",), ()),
            Runner.Check("second", ("maintenance",), ()),
        ]
        with tempfile.TemporaryDirectory() as directory:
            args = Runner.arguments(
                ["--mode", "quick", "--output", str(Path(directory) / "result.json")]
            )
            with (
                patch.object(Runner, "registry", return_value=checks),
                patch.object(Runner, "execute", return_value={}),
                patch.object(
                    Runner.time,
                    "perf_counter",
                    side_effect=[100, 110, 113, 120, 125, 130],
                ),
                contextlib.redirect_stdout(io.StringIO()),
            ):
                report = Runner.run(args)
            self.assertEqual([item["seconds"] for item in report["checks"]], [3, 5])
            self.assertEqual(report["seconds"], 30)

    def test_interaction_baseline_is_explicit_isolated_and_actual_input_scoped(self):
        ordinary = Runner.arguments(["--mode", "delivery", "--list"])
        self.assertNotIn(
            "interaction-performance", {check.id for check in Runner.registry(ordinary)}
        )
        argv = [
            "--mode",
            "domain",
            "--domain",
            "shell",
            "--browser",
            "--list",
            "--interaction-performance",
            "--only",
            "interaction-performance",
        ]
        args = Runner.arguments(argv)
        checks = Runner.registry(args)
        self.assertEqual(
            Runner.select_checks(checks, args), {"input-set", "interaction-performance"}
        )
        entry = next(check for check in checks if check.id == "interaction-performance")
        self.assertEqual(entry.scope, "performance")
        self.assertNotIn("--operations", entry.command)
        selected = ["processing-device-detail-first", "planting-profession-recompute"]
        narrowed = Runner.arguments(
            argv + ["--interaction-operations", ",".join(selected)]
        )
        narrow_entry = next(
            check
            for check in Runner.registry(narrowed)
            if check.id == "interaction-performance"
        )
        self.assertEqual(
            narrow_entry.command[-2:], ("--operations", ",".join(selected))
        )
        self.assertEqual(
            Runner.select_checks(Runner.registry(narrowed), narrowed),
            {"input-set", "interaction-performance"},
        )
        for invalid in (
            ["--mode", "quick", "--list", "--interaction-performance"],
            ["--mode", "delivery", "--list", "--interaction-performance"],
            [
                "--mode",
                "domain",
                "--domain",
                "shell",
                "--browser",
                "--list",
                "--interaction-performance",
            ],
            argv + ["--only", "chrome-global"],
            argv + ["--baseline", "reference"],
            argv + ["--interaction-operations", "unknown"],
            argv
            + [
                "--interaction-operations",
                "planting-filter-restore,planting-filter-restore",
            ],
            argv + ["--interaction-operations", ""],
            ["--mode", "delivery", "--list", "--interaction-operations", selected[0]],
        ):
            with (
                contextlib.redirect_stderr(io.StringIO()),
                self.assertRaises(SystemExit),
            ):
                Runner.arguments(invalid)

    def test_same_batch_checks_all_declared_html_and_markdown_reports(self):
        self.assertEqual(len(Runner.REPORT_FILES), 6)
        self.assertEqual(sum(name.endswith(".html") for name in Runner.REPORT_FILES), 3)
        self.assertEqual(sum(name.endswith(".md") for name in Runner.REPORT_FILES), 3)
        with tempfile.TemporaryDirectory() as directory:
            base = Path(directory)
            candidate = base / "index.html"
            candidate.write_text("fixture", "utf8")
            args = Runner.arguments(
                [
                    "--mode",
                    "domain",
                    "--domain",
                    "crops",
                    "--candidate",
                    str(candidate),
                    "--build-root",
                    str(base / "build"),
                ]
            )
            profiles = {
                scenario: {"fixture": scenario} for scenario in Runner.SCENARIOS
            }
            for scenario in Runner.SCENARIOS:
                work = args.build_root / scenario / "work"
                work.mkdir(parents=True)
                (work / "profile-bundle.json").write_text(
                    json.dumps(profiles[scenario]), "utf8"
                )
                for filename in Runner.REPORT_FILES:
                    source = args.build_root / scenario / "outputs" / filename
                    source.parent.mkdir(parents=True, exist_ok=True)
                    data = (
                        "<!doctype html><html><body>Report</body></html>"
                        if source.suffix == ".html"
                        else "# Report"
                    )
                    source.write_text(data, "utf8")
            with patch.object(Runner, "decode_handbook", return_value=profiles):
                receipt = Runner.verify_inputs(args)
                self.assertEqual(receipt["reportCount"], 12)
                self.assertEqual(
                    {Path(report) for report in receipt["reportPaths"]},
                    {
                        args.build_root / scenario / "outputs" / filename
                        for scenario in Runner.SCENARIOS
                        for filename in Runner.REPORT_FILES
                    },
                )
                markdown = next(
                    name for name in Runner.REPORT_FILES if name.endswith(".md")
                )
                source = args.build_root / "vanilla" / "outputs" / markdown
                source.write_text("incomplete", "utf8")
                with self.assertRaisesRegex(ValueError, "Incomplete report"):
                    Runner.verify_inputs(args)
                obsolete = base / "outputs/reports/vanilla" / markdown
                obsolete.parent.mkdir(parents=True)
                source.rename(obsolete)
                with self.assertRaises(FileNotFoundError):
                    Runner.verify_inputs(args)

    def test_registry_owns_all_current_rule_and_view_checks(self):
        args = Runner.arguments(["--mode", "delivery", "--list"])
        checks = Runner.registry(args)
        paths = {
            argument
            for check in checks
            for argument in check.command
            if argument.endswith((".cjs", ".js", ".py"))
        }
        self.assertFalse(
            any(Path(value).parent == WORK for value in paths),
            "Checks have one tests/tools owner, without top-level forwarding copies",
        )
        self.assertTrue(
            {
                "crop-calendars",
                "crop-workload",
                "recipe-evidence",
                "fish-captured-rules",
                "pond-probability",
                "pond-capacity",
                "animal-captured-rules",
                "animal-model-rules",
                "fish-animal-content",
                "page-unions",
                "current-views",
                "actual-animal-page",
            }
            <= {check.id for check in checks}
        )
        rendering = next(check for check in checks if check.id == "page-rendering")
        self.assertEqual(rendering.domains, Runner.DOMAINS)
        self.assertTrue(
            any(value.endswith("test_page_rendering.py") for value in rendering.command)
        )
        shell_tables = next(
            check for check in checks if check.id == "shell-tables-rendering"
        )
        self.assertEqual(
            shell_tables.domains, ("maintenance", "shell", "crops", "fish")
        )
        self.assertTrue(
            any(
                value.endswith("test_shell_tables.py") for value in shell_tables.command
            )
        )
        page_context = next(check for check in checks if check.id == "page-context")
        self.assertEqual(page_context.domains, ("shell",))
        self.assertTrue(
            any(
                value.endswith("check-page-context.cjs")
                for value in page_context.command
            )
        )
        scenarios = [check for check in checks if check.scope == "scenario"]
        self.assertTrue(scenarios)
        self.assertTrue(
            all(
                "--build-root" in check.command and check.requires == ("input-set",)
                for check in scenarios
            )
        )

    def test_crop_semantics_expands_both_environments_and_rejects_either_failure(self):
        from subprocess import CompletedProcess

        args = Runner.arguments(
            [
                "--mode",
                "domain",
                "--domain",
                "shell",
                "--list",
                "--only",
                "crop-semantic-columns",
            ]
        )
        check = next(
            row for row in Runner.registry(args) if row.id == "crop-semantic-columns"
        )
        self.assertEqual(check.scope, "scenario")
        self.assertEqual(check.requires, ("input-set",))
        self.assertNotIn("--profile", check.command)
        for failed_profile in (None, "vanilla", "modded"):
            calls = []

            def execute(command, **kwargs):
                self.assertEqual(command[-2], "--profile")
                profile = command[-1]
                calls.append(profile)
                return CompletedProcess(
                    command,
                    1 if profile == failed_profile else 0,
                    stdout="",
                    stderr="single-environment semantic damage"
                    if profile == failed_profile
                    else "",
                )

            with (
                self.subTest(failed_profile=failed_profile),
                patch.object(Runner.subprocess, "run", side_effect=execute),
            ):
                if failed_profile is None:
                    self.assertEqual(
                        Runner.execute(check, args, {}), {"exitCodes": [0, 0]}
                    )
                else:
                    with self.assertRaisesRegex(
                        RuntimeError, "single-environment semantic damage"
                    ):
                        Runner.execute(check, args, {})
            self.assertEqual(
                calls,
                ["vanilla"] if failed_profile == "vanilla" else ["vanilla", "modded"],
            )

    def test_cooking_and_unchanged_navigation_performance_are_explicit(self):
        args = Runner.arguments(["--mode", "delivery", "--list", "--performance"])
        checks = {check.id: check for check in Runner.registry(args)}
        self.assertTrue(
            {
                "cooking-model",
                "cooking-rules",
                "cooking-catalogue",
                "actual-cooking",
                "chrome-cooking",
                "cooking-performance",
                "navigation-performance-planting-animals",
                "navigation-performance-fish-processing",
                "performance-budget-planting-animals",
                "performance-budget-fish-processing",
            }
            <= checks.keys()
        )
        for name, kinds in [
            ("planting-animals", "planting,animals"),
            ("fish-processing", "fish,processing"),
        ]:
            check = checks["navigation-performance-" + name]
            command = check.command
            self.assertEqual(command[command.index("--kinds") + 1], kinds)
            self.assertEqual(command[command.index("--width") + 1], "1366")
            baseline_id = "navigation-baseline-" + name
            baseline = checks[baseline_id].command
            self.assertIn(baseline_id, check.requires)
            self.assertEqual(
                Path(baseline[baseline.index("--candidate") + 1]), WORK / "index.html"
            )
            comparison = checks["performance-budget-" + name].command
            self.assertEqual(
                Path(comparison[comparison.index("--baseline") + 1]),
                Path(baseline[baseline.index("--output") + 1]) / "chrome-baseline.json",
            )
            self.assertEqual(
                Path(comparison[comparison.index("--policy") + 1]),
                WORK / "tests/performance/navigation-budget.json",
            )
        isolated = Runner.arguments(
            [
                "--mode",
                "domain",
                "--domain",
                "cooking",
                "--browser",
                "--list",
                "--only",
                "cooking-performance",
            ]
        )
        self.assertEqual(
            Runner.select_checks(Runner.registry(isolated), isolated),
            {"input-set", "cooking-performance"},
        )

    def test_equipment_performance_has_an_explicit_affected_only_entry(self):
        args = Runner.arguments(
            [
                "--mode",
                "domain",
                "--domain",
                "combat",
                "--browser",
                "--list",
                "--only",
                "combat-equipment-performance",
            ]
        )
        registered = Runner.registry(args)
        self.assertEqual(
            Runner.select_checks(registered, args),
            {"combat-equipment-performance", "input-set"},
        )
        check = next(
            value for value in registered if value.id == "combat-equipment-performance"
        )
        self.assertEqual(check.scope, "performance")
        self.assertTrue(
            any(
                value.endswith("combat-equipment-performance.cjs")
                for value in check.command
            )
        )
        normal = Runner.arguments(
            ["--mode", "domain", "--domain", "combat", "--browser", "--list"]
        )
        self.assertNotIn(
            "combat-equipment-performance",
            {value.id for value in Runner.registry(normal)},
        )

    def test_comparison_is_explicit_and_does_not_mix_with_delivery(self):
        for mode in ("quick", "delivery"):
            with (
                contextlib.redirect_stderr(io.StringIO()),
                self.assertRaises(SystemExit),
            ):
                Runner.arguments(
                    ["--mode", mode, "--list", "--baseline", "some-baseline"]
                )
        args = Runner.arguments(
            [
                "--mode",
                "domain",
                "--domain",
                "crops",
                "--list",
                "--baseline",
                "some-baseline",
            ]
        )
        self.assertIn(
            "functional-content", {check.id for check in Runner.registry(args)}
        )
        scope = ["--mode", "domain", "--domain", "shell", "--list"]
        unselected = Runner.arguments(scope)
        self.assertNotIn(
            "functional-content", {check.id for check in Runner.registry(unselected)}
        )
        focused = Runner.arguments([*scope, "--only", "functional-content"])
        checks = Runner.registry(focused)
        self.assertEqual(
            Runner.select_checks(checks, focused), {"input-set", "functional-content"}
        )
        check = next(check for check in checks if check.id == "functional-content")
        self.assertEqual(
            Path(check.command[check.command.index("--baseline") + 1]),
            WORK / "index.html",
        )
        self.assertEqual(
            Path(check.command[check.command.index("--baseline-build-root") + 1]),
            WORK / Runner.PC_FORMAL_ROOT,
        )

    def test_functional_content_rejects_comparing_an_index_to_itself(self):
        with tempfile.TemporaryDirectory() as directory:
            base = Path(directory)
            index = base / "index.html"
            index.write_text("same physical file", "utf8")
            output = base / "comparison.json"
            result = subprocess.run(
                [
                    sys.executable,
                    "-B",
                    "-X",
                    "utf8",
                    str(
                        WORK / "tests/integration/check_handbook_content_equivalence.py"
                    ),
                    "--candidate",
                    str(index),
                    "--baseline",
                    str(index),
                    "--output",
                    str(output),
                ],
                capture_output=True,
                check=False,
            )
            self.assertEqual(result.returncode, 1)
            report = json.loads(output.read_text("utf8"))
            self.assertFalse(report["passed"])
            self.assertEqual(
                report["error"],
                "Candidate and baseline must be distinct handbook files",
            )

    def test_current_calendar_and_atlas_contracts_have_real_registered_consumers(self):
        quick = Runner.arguments(["--mode", "quick", "--list"])
        checks = {check.id: check for check in Runner.registry(quick)}
        expected = {
            "season-calendar-rules": "test_season_calendar_rules.py",
            "season-calendar": "check-season-calendar.cjs",
            "crop-season-application": "check-crop-season-application.cjs",
            "seasonal-report-calendar": "test_seasonal_report_calendar.py",
            "processing-equipment": "check-processing-equipment.cjs",
            "processing-equipment-facts": "test_processing_equipment.py",
            "processing-atlas": "check-processing-atlas.cjs",
            "processing-atlas-facts": "test_processing_atlases.py",
            "source-json": "test_source_json.py",
        }
        for identity, filename in expected.items():
            self.assertTrue(
                any(value.endswith(filename) for value in checks[identity].command)
            )
            self.assertEqual(checks[identity].scope, "model")
            self.assertEqual(checks[identity].requires, ())
        args = Runner.arguments(
            [
                "--mode",
                "domain",
                "--domain",
                "shell",
                "--browser",
                "--list",
                "--only",
                "processing-atlases-season-profit",
            ]
        )
        registered = Runner.registry(args)
        self.assertEqual(
            Runner.select_checks(registered, args),
            {
                "processing-atlases-season-profit",
                "input-set",
                "actual-payload",
                "actual-pages",
            },
        )
        browser = next(
            check
            for check in registered
            if check.id == "processing-atlases-season-profit"
        )
        self.assertEqual(browser.scope, "browser")
        self.assertTrue(
            any(
                value.endswith("processing-atlases-season-profit.cjs")
                for value in browser.command
            )
        )

    def test_combat_skill_experience_has_its_own_pc_artifact_acceptance(self):
        args = Runner.arguments(
            [
                "--mode",
                "domain",
                "--domain",
                "combat",
                "--browser",
                "--list",
                "--only",
                "chrome-combat-skill-experience",
            ]
        )
        checks = Runner.registry(args)
        self.assertEqual(
            Runner.select_checks(checks, args),
            {
                "input-set",
                "actual-payload",
                "actual-combat",
                "actual-combat-model",
                "combat-model",
                "combat-view",
                "combat-runtime",
                "chrome-combat-skill-experience",
            },
        )
        check = next(
            check for check in checks if check.id == "chrome-combat-skill-experience"
        )
        self.assertEqual(check.target, "pc")
        self.assertEqual(check.scope, "browser")
        self.assertIn(
            str(WORK / "tests/runtime/pc/combat-skill-experience.cjs"), check.command
        )
        self.assertNotIn("--visual-output", check.command)

    def test_combat_player_information_has_artifact_dependencies_and_isolated_performance(
        self,
    ):
        args = Runner.arguments(
            [
                "--mode",
                "domain",
                "--domain",
                "combat",
                "--browser",
                "--list",
                "--only",
                "chrome-combat-player-information",
            ]
        )
        checks = Runner.registry(args)
        self.assertEqual(
            Runner.select_checks(checks, args),
            {
                "input-set",
                "actual-payload",
                "actual-combat",
                "actual-combat-model",
                "combat-model",
                "combat-view",
                "combat-runtime",
                "chrome-combat-player-information",
            },
        )
        args = Runner.arguments(
            [
                "--mode",
                "domain",
                "--domain",
                "combat",
                "--browser",
                "--list",
                "--only",
                "combat-player-information-performance",
            ]
        )
        checks = Runner.registry(args)
        self.assertEqual(
            Runner.select_checks(checks, args),
            {"input-set", "combat-player-information-performance"},
        )

    def test_workshop_clarity_has_its_own_current_artifact_consumer(self):
        args = Runner.arguments(
            [
                "--mode",
                "domain",
                "--domain",
                "combat",
                "--browser",
                "--list",
                "--candidate",
                "candidate.html",
                "--build-root",
                "same-build",
                "--only",
                "chrome-combat-workshop-clarity",
            ]
        )
        checks = Runner.registry(args)
        self.assertEqual(
            Runner.select_checks(checks, args),
            {
                "chrome-combat-workshop-clarity",
                "input-set",
                "actual-payload",
                "actual-combat",
                "actual-combat-model",
                "combat-model",
                "combat-view",
            },
        )
        check = next(
            check for check in checks if check.id == "chrome-combat-workshop-clarity"
        )
        self.assertEqual(check.scope, "browser")
        self.assertEqual(
            check.requires,
            ("input-set", "actual-payload", "actual-combat", "combat-view"),
        )
        self.assertIn(
            str(WORK / "tests/runtime/pc/workshop-clarity.cjs"), check.command
        )
        for flag in (
            "--candidate",
            "--build-root",
            "--output",
            "--temp",
            "--visual-output",
            "--playwright",
            "--chrome",
        ):
            self.assertIn(flag, check.command)
        self.assertEqual(
            check.command[check.command.index("--candidate") + 1], "candidate.html"
        )
        self.assertEqual(
            check.command[check.command.index("--build-root") + 1], "same-build"
        )
        self.assertTrue(
            check.command[check.command.index("--output") + 1].endswith(
                "workshop-clarity-browser.json"
            )
        )
        generic = (WORK / "tests/runtime/pc/combat-forging-localization.cjs").read_text(
            "utf8"
        )
        categories = re.search(r"\bconst\s+categories\s*=\s*(\[[^;]+\])", generic)
        self.assertIsNotNone(categories)
        self.assertEqual(json.loads(categories[1]), ["forge", "enchant", "rings"])
        self.assertNotRegex(generic, r"""['"]workshop['"]""")
        self.assertNotIn("DN.SnS_ArtificerShield:projectiles", generic)
        self.assertNotIn("DN.SnS_SorcererShield:throw-shockwave", generic)

    def test_trinket_reforge_has_native_item_artifact_and_current_runtime_dependencies(
        self,
    ):
        args = Runner.arguments(
            [
                "--mode",
                "domain",
                "--domain",
                "combat",
                "--browser",
                "--list",
                "--candidate",
                "candidate.html",
                "--build-root",
                "same-build",
                "--only",
                "chrome-combat-trinket-reforge",
            ]
        )
        checks = Runner.registry(args)
        self.assertEqual(
            Runner.select_checks(checks, args),
            {
                "chrome-combat-trinket-reforge",
                "input-set",
                "actual-payload",
                "actual-combat",
                "actual-combat-model",
                "combat-model",
                "combat-view",
                "combat-runtime",
            },
        )
        check = next(
            check for check in checks if check.id == "chrome-combat-trinket-reforge"
        )
        self.assertEqual(check.scope, "browser")
        self.assertEqual(
            check.requires,
            (
                "input-set",
                "actual-payload",
                "actual-combat",
                "combat-view",
                "combat-runtime",
            ),
        )
        self.assertIn(str(WORK / "tests/runtime/pc/trinket-reforge.cjs"), check.command)
        for flag in (
            "--candidate",
            "--build-root",
            "--output",
            "--temp",
            "--visual-output",
            "--playwright",
            "--chrome",
        ):
            self.assertIn(flag, check.command)
        self.assertEqual(
            check.command[check.command.index("--candidate") + 1], "candidate.html"
        )
        self.assertEqual(
            check.command[check.command.index("--build-root") + 1], "same-build"
        )
        self.assertTrue(
            check.command[check.command.index("--output") + 1].endswith(
                "trinket-reforge-browser.json"
            )
        )
        generic = (WORK / "tests/runtime/pc/combat-forging-localization.cjs").read_text(
            "utf8"
        )
        categories = re.search(r"\bconst\s+categories\s*=\s*(\[[^;]+\])", generic)
        self.assertIsNotNone(categories)
        self.assertEqual(json.loads(categories[1]), ["forge", "enchant", "rings"])
        self.assertNotRegex(generic, r"""['"]reforge['"]""")

    def test_forging_localization_uses_actual_artifact_and_isolated_budget(self):
        args = Runner.arguments(
            [
                "--mode",
                "domain",
                "--domain",
                "combat",
                "--browser",
                "--list",
                "--only",
                "chrome-combat-forging-localization",
            ]
        )
        self.assertEqual(
            Runner.select_checks(Runner.registry(args), args),
            {
                "input-set",
                "actual-payload",
                "actual-combat",
                "actual-combat-model",
                "combat-model",
                "combat-view",
                "chrome-combat-forging-localization",
            },
        )
        args = Runner.arguments(
            [
                "--mode",
                "domain",
                "--domain",
                "combat",
                "--browser",
                "--list",
                "--only",
                "forging-player-text-performance",
            ]
        )
        self.assertEqual(
            Runner.select_checks(Runner.registry(args), args),
            {"input-set", "forging-player-text-performance"},
        )


if __name__ == "__main__":
    unittest.main()
