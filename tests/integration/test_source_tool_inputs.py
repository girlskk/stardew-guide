"""Exercise collection command contracts without loading CLR or collecting assets."""

from __future__ import annotations

import argparse
import builtins
import contextlib
import importlib.util
import io
import json
import subprocess
import sys
import tempfile
import unittest
import uuid
from contextlib import contextmanager
from copy import deepcopy
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT
SOURCES = WORK / "tools/sources"


class SourceToolInputs(unittest.TestCase):
    @contextmanager
    def runtime_adapter(self):
        original_import, original_read = builtins.__import__, Path.read_text

        def guarded_import(name, *args, **kwargs):
            if name in {
                "stardew_guide.build.stages.compute",
                "stardew_guide.data.machine_data",
                "stardew_guide.data.guide_context",
            }:
                raise AssertionError(
                    "Runtime comparison must consume the explicit pure rule API"
                )
            return original_import(name, *args, **kwargs)

        def guarded_read(path, *args, **kwargs):
            if path.name == "compute.py":
                raise AssertionError(
                    "Runtime comparison must not extract compute source"
                )
            return original_read(path, *args, **kwargs)

        with (
            patch("builtins.__import__", guarded_import),
            patch.object(Path, "read_text", guarded_read),
        ):
            spec = importlib.util.spec_from_file_location(
                "source_tool_runtime_fixture", SOURCES / "compare_runtime.py"
            )
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
            yield module

    def runtime_fixture(self):
        objects = {
            "fruit": {"Name": "Fruit", "Price": 23, "Category": -79, "Edibility": 5},
            "382": {"Name": "Coal", "Price": 250, "Category": -15},
        }
        for item_id, name in (
            ("348", "Wine"),
            ("350", "Juice"),
            ("344", "Jelly"),
            ("342", "Pickles"),
        ):
            objects[item_id] = {"Name": name, "Price": 100, "Category": -26}
        first = {
            "Id": "First",
            "Triggers": [{"RequiredItemId": "(O)fruit", "RequiredCount": 2}],
            "OutputItem": [
                {
                    "ItemId": "FLAVORED_ITEM Wine DROP_IN_ID",
                    "MinStack": 2,
                    "MaxStack": 4,
                    "PriceModifiers": [
                        {"Modification": "Multiply", "Amount": 2},
                        {"Modification": "Add", "Amount": 1},
                    ],
                }
            ],
            "MinutesUntilReady": 0,
            "DaysUntilReady": -1,
        }
        later = deepcopy(first)
        later["Id"] = "Later"
        later["OutputItem"][0]["PriceModifiers"] = [
            {"Modification": "Add", "Amount": 999}
        ]
        machines = {
            "(BC)12": {
                "AdditionalConsumedItems": [{"ItemId": "(O)382", "RequiredCount": 2}],
                "OutputRules": [first, later],
            }
        }
        return objects, machines

    def run_tool(self, path, *arguments):
        return subprocess.run(
            [sys.executable, "-B", str(path), *map(str, arguments)],
            cwd=ROOT,
            capture_output=True,
            text=True,
            timeout=15,
        )

    def unpack_entries(self):
        return [
            SOURCES / name
            for name in ("unpack_vanilla.py", "unpack_fishing.py", "unpack_animals.py")
        ]

    def test_all_help_commands_are_available_without_game_inputs(self):
        entries = self.unpack_entries()
        entries += [SOURCES / "compare_runtime.py"]
        for entry in entries:
            with self.subTest(entry=entry):
                result = self.run_tool(entry, "--help")
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertIn("usage:", result.stdout)

    def test_cooking_evidence_reopens_sprites_from_explicit_texture_roots(self):
        module = self.capture_module("add_cooking_evidence.py")
        with tempfile.TemporaryDirectory() as temporary:
            workspace = Path(temporary)
            package = workspace / ".build/source-capture/cooking"
            game = workspace / "Game installation"
            runtime = workspace / "Runtime exports"
            vanilla_texture = game / "Content/Maps/springobjects.xnb"
            modded_texture = runtime / "Mods_Author_Texture.png"
            package.mkdir(parents=True)
            vanilla_texture.parent.mkdir(parents=True)
            runtime.mkdir()
            vanilla_texture.write_bytes(b"fixture vanilla XNB")
            modded_texture.write_bytes(b"fixture runtime PNG")
            manifest = package / "manifest.json"
            manifest.write_text('{"entries":[]}', encoding="utf8")
            semantics = workspace / "icon-semantics.json"
            semantics.write_text("{}", encoding="utf8")
            index = workspace / "icon-index.json"
            historical_path = str(workspace / "previous machine" / "texture.png")
            index.write_text(
                json.dumps(
                    {
                        "schemaVersion": 1,
                        "profiles": {
                            scope: {
                                "items": {
                                    "(O)fixture": {
                                        "sourceTexture": asset,
                                        "capturedFrom": historical_path,
                                    }
                                },
                                "variants": {},
                            }
                            for scope, asset in (
                                ("vanilla", "Maps/springobjects"),
                                ("modded", "Mods/Author/Texture"),
                            )
                        },
                    }
                ),
                encoding="utf8",
            )
            script = str(workspace / "tools/sources/add_cooking_evidence.py")
            arguments = [
                script,
                "--game-root",
                str(game),
                "--package",
                str(package),
                "--staging",
                str(workspace / ".build/staging"),
                "--icons-index",
                str(index),
                "--icon-semantics",
                str(semantics),
            ]
            with (
                patch.object(module, "__file__", script),
                patch.object(sys, "path", [str(SOURCES), *sys.path]),
            ):
                error = io.StringIO()
                with (
                    patch.object(sys, "argv", arguments),
                    contextlib.redirect_stderr(error),
                    self.assertRaises(SystemExit),
                ):
                    module.main()
                self.assertIn("requires --runtime-textures", error.getvalue())
                self.assertEqual(json.loads(manifest.read_text("utf8"))["entries"], [])
                self.assertFalse((package / "textures").exists())

                with (
                    patch.object(
                        sys, "argv", [*arguments, "--runtime-textures", str(runtime)]
                    ),
                    contextlib.redirect_stdout(io.StringIO()),
                ):
                    module.main()

            self.assertEqual(
                (package / "textures/vanilla/Maps_springobjects.xnb").read_bytes(),
                vanilla_texture.read_bytes(),
            )
            self.assertEqual(
                (package / "textures/modded/Mods_Author_Texture.png").read_bytes(),
                modded_texture.read_bytes(),
            )
            exported = json.loads((package / "icons/item-icons.json").read_text("utf8"))
            modded = exported["profiles"]["modded"]["items"]["(O)fixture"]
            self.assertEqual(modded["capturedFrom"], historical_path)
            self.assertEqual(
                modded["sourceRefs"], ["public-data:modded:texture/Mods/Author/Texture"]
            )

    def finite_capture_entries(self):
        return (
            "capture_mobile_equipment_native.py",
            "capture_mobile_crop_harvest.py",
            "capture_mobile_forage_native.py",
            "capture_mobile_trinket_localization.py",
            "capture_mobile_plants_native.py",
            "capture_equipment_semantics.py",
        )

    def capture_module(self, name):
        spec = importlib.util.spec_from_file_location(
            "native_capture_input_" + Path(name).stem, SOURCES / name
        )
        module = importlib.util.module_from_spec(spec)
        with patch.object(sys, "path", [str(SOURCES), *sys.path]):
            spec.loader.exec_module(module)
        return module

    def test_finite_capture_help_declares_staging_without_loading_native_dependencies(
        self,
    ):
        for name in self.finite_capture_entries():
            with self.subTest(name=name):
                result = self.run_tool(SOURCES / name, "--help")
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertIn(".build", result.stdout)

    def test_finite_capture_rejects_public_and_outside_outputs_before_native_loading(
        self,
    ):
        original_import = builtins.__import__

        def guarded_import(name, *args, **kwargs):
            if name in {"pythonnet", "clr"}:
                raise AssertionError(
                    "Output boundary must be checked before native loading"
                )
            return original_import(name, *args, **kwargs)

        for name in self.finite_capture_entries():
            module = self.capture_module(name)
            for output in (
                WORK / "data_sources/semantics/plants.json",
                WORK / "native-capture.json",
                WORK / ".build",
            ):
                arguments = [WORK / "missing-game-input", output]
                if name == "capture_equipment_semantics.py":
                    arguments.append(WORK / ".build/source-capture/native-assets")
                with (
                    self.subTest(name=name, output=output),
                    patch("builtins.__import__", guarded_import),
                    patch.object(
                        Path,
                        "mkdir",
                        side_effect=AssertionError(
                            "Rejected capture must not create directories"
                        ),
                    ),
                    patch.object(
                        Path,
                        "write_text",
                        side_effect=AssertionError("Rejected capture must not write"),
                    ),
                ):
                    with self.assertRaisesRegex(ValueError, r"below \.build"):
                        module.capture(*arguments)

    def test_finite_capture_accepts_staging_before_native_loader_without_writes(self):
        class NativeLoaderReached(Exception):
            pass

        original_import = builtins.__import__

        def guarded_import(name, *args, **kwargs):
            if name == "pythonnet":
                raise NativeLoaderReached()
            return original_import(name, *args, **kwargs)

        for name in self.finite_capture_entries():
            module = self.capture_module(name)
            arguments = [
                WORK / "missing-game-input",
                WORK / ".build/source-capture/finite-input-check.json",
            ]
            if name == "capture_equipment_semantics.py":
                arguments.append(WORK / ".build/source-capture/native-assets")
            with (
                self.subTest(name=name),
                patch("builtins.__import__", guarded_import),
                patch.object(
                    module,
                    "read_source_json",
                    return_value={"Version": "same-version-fixture"},
                    create=True,
                ),
                patch.object(
                    Path,
                    "mkdir",
                    side_effect=AssertionError(
                        "Native loading was intercepted before writes"
                    ),
                ),
                patch.object(
                    Path,
                    "write_text",
                    side_effect=AssertionError(
                        "Native loading was intercepted before writes"
                    ),
                ),
            ):
                with self.assertRaises(NativeLoaderReached):
                    module.capture(*arguments)

    def test_device_semantic_capture_requires_explicit_staged_asset_inputs(self):
        module = self.capture_module("capture_equipment_semantics.py")
        with self.assertRaisesRegex(ValueError, r"input staging below \.build"):
            module.capture(
                WORK / "missing-game-input",
                WORK / ".build/source-capture/device",
                WORK / "data_sources/assets",
            )

    def test_detail_capture_rejects_public_destinations_before_native_operations(self):
        module = self.capture_module("capture_detail_content.py")
        destination = WORK / "data_sources/entity-context"
        operations = [
            lambda: module.capture(
                WORK / "missing-game",
                WORK / ".build/accepted",
                destination,
                WORK / "missing-tool",
            ),
            lambda: module.capture_item_exchange_dialogue(
                WORK / "missing-game", destination
            ),
            lambda: module.capture_event_item_context(
                WORK / "missing-game",
                destination,
                WORK / "missing-tool",
                WORK / ".build/stage",
            ),
            lambda: module.capture_special_orders(
                WORK / "missing-game", destination, WORK / ".build/stage"
            ),
        ]
        with patch.object(
            module,
            "native_text_assets",
            side_effect=AssertionError("Rejected destination must not collect"),
        ):
            for index, operation in enumerate(operations):
                with (
                    self.subTest(operation=index),
                    self.assertRaisesRegex(
                        ValueError, ".build/source-capture/entity-context"
                    ),
                ):
                    operation()

    def test_frog_appearance_capture_has_one_explicit_staging_destination(self):
        module = self.capture_module("collect_combat_equipment.py")
        root = WORK / ".build/uncreated-source-boundary-fixture"
        with patch.object(module, "WORK", root):
            with self.assertRaisesRegex(
                ValueError, ".build/source-capture/trinket-appearance"
            ):
                module.capture_trinket_appearance(
                    root / "missing-game",
                    root / ".build/stage",
                    root / "data_sources/trinket-appearance",
                    root / "missing-tool",
                )
            with self.assertRaisesRegex(
                ValueError, "Explicit official ILSpyCmd tool required"
            ):
                module.capture_trinket_appearance(
                    root / "missing-game",
                    root / ".build/stage",
                    root / ".build/source-capture/trinket-appearance",
                    root / "missing-tool",
                )
        self.assertFalse(root.exists())

    def test_unpack_requires_explicit_game_and_staging_paths(self):
        for entry in self.unpack_entries():
            with self.subTest(entry=entry):
                result = self.run_tool(entry)
                self.assertEqual(result.returncode, 2, result.stderr)
                self.assertIn("--game-root", result.stderr)
                self.assertIn("--output", result.stderr)
                self.assertNotIn("Traceback", result.stderr)

    def test_unpack_rejects_evidence_and_deleted_legacy_destinations(self):
        for entry in self.unpack_entries():
            for output in (WORK / "data_sources/assets", WORK / "vanilla"):
                with self.subTest(entry=entry, output=output):
                    result = self.run_tool(
                        entry,
                        "--game-root",
                        WORK / "missing-game-input",
                        "--output",
                        output,
                    )
                    self.assertEqual(result.returncode, 2, result.stderr)
                    self.assertIn(".build", result.stderr)
                    self.assertNotIn("Traceback", result.stderr)

    def test_unpack_missing_game_fails_before_creating_staging(self):
        output = WORK / ".build" / ("source-input-check-" + uuid.uuid4().hex)
        for entry in self.unpack_entries():
            with self.subTest(entry=entry):
                result = self.run_tool(
                    entry, "--game-root", output / "missing-game", "--output", output
                )
                self.assertEqual(result.returncode, 2, result.stderr)
                self.assertIn("Missing game collection inputs", result.stderr)
                self.assertNotIn("Traceback", result.stderr)
                self.assertFalse(output.exists())

    def test_runtime_comparison_refuses_old_cache_and_source_outputs(self):
        entry = SOURCES / "compare_runtime.py"
        result = self.run_tool(entry)
        self.assertEqual(result.returncode, 2, result.stderr)
        self.assertIn("--export-root", result.stderr)
        result = self.run_tool(
            entry, "--export-root", WORK / "missing-export", "--model-root", WORK
        )
        self.assertEqual(result.returncode, 2, result.stderr)
        self.assertIn("source-adjacent old caches are unsupported", result.stderr)
        result = self.run_tool(
            entry,
            "--export-root",
            WORK / "missing-export",
            "--model-root",
            WORK / ".build/pc/current/modded/work",
            "--output",
            WORK / "runtime-comparison.json",
        )
        self.assertEqual(result.returncode, 2, result.stderr)
        self.assertIn("beneath .build/maintenance", result.stderr)
        result = self.run_tool(entry, "--export-root", WORK / "missing-export")
        self.assertEqual(result.returncode, 2, result.stderr)
        self.assertIn("--model-root", result.stderr)
        result = self.run_tool(
            entry,
            "--export-root",
            WORK / "missing-export",
            "--model-root",
            WORK / ".build/pc/current/modded/work",
        )
        self.assertEqual(result.returncode, 2, result.stderr)
        self.assertIn("Missing runtime comparison inputs", result.stderr)

    def test_runtime_adapter_calls_current_rules_with_zero_time_and_immutable_exports(
        self,
    ):
        objects, machines = self.runtime_fixture()
        original_objects, original_machines = deepcopy(objects), deepcopy(machines)
        with self.runtime_adapter() as tool:
            prepared = tool.comparison_inputs(
                objects, machines, {"12": ["display label", "recipe"]}
            )
            analysis = tool.processing_routes.step_options(
                **prepared, item="fruit", price=23
            )
            self.assertEqual(analysis["unresolved"], [])
            steps = analysis["options"]
            self.assertEqual(len(steps), 1)
            self.assertEqual(
                tool.signature(steps[0]),
                {
                    "output": "348",
                    "price": 139,
                    "count": 3.0,
                    "input": 2,
                    "minutes": 0,
                    "days": None,
                    "fuels": [("382", 2)],
                    "rule": "First",
                    "quality": 0,
                    "preserve": "fruit",
                    "conditionStatus": "unconditional",
                    "requirements": [],
                    "disabled": False,
                },
            )
            self.assertEqual(steps[0]["sourceRef"], ("machine", 0))
            self.assertNotIn("sourceRef", tool.signature(steps[0]))
            self.assertEqual(prepared["objects"], original_objects)
            self.assertNotIn("Wine", prepared["objects"])
            self.assertEqual(objects, original_objects)
            self.assertEqual(machines, original_machines)
            self.assertNotIn("Wine", objects)

    def test_runtime_comparison_executes_real_adapter_and_keeps_export_limitations(
        self,
    ):
        objects, machines = self.runtime_fixture()
        runtime_objects = deepcopy(objects)
        runtime_objects["fruit"]["Price"] = 31
        provenance = {
            "sourceId": "fixture",
            "profile": "modded",
            "gameVersion": "fixture-version",
            "capturedAt": "fixture-time",
        }
        model_root = WORK / ".build/source-tool-fixture/work"
        export_root = WORK / ".build/source-tool-fixture/exports"
        args = SimpleNamespace(
            model_root=model_root,
            export_root=export_root,
            output=ROOT / ".build/maintenance/source-tool-fixture.json",
        )
        prior = {
            "profile": "modded",
            "provenance": provenance,
            "priceEvents": {},
            "machines": {"12": ["display label", "recipe"]},
            "routes": {"fruit": []},
        }
        inputs = {
            model_root / "results.json": prior,
            model_root / "extracted.json": {
                "provenance": provenance,
                "objects": objects,
            },
            model_root / "effective-machines.json": machines,
            export_root / "Data_Objects.json": runtime_objects,
            export_root / "Data_Machines.json": machines,
        }
        original_inputs, written = deepcopy(inputs), {}

        def write(path, value, *unused_args, **unused_kwargs):
            written[path] = value
            return len(value)

        with (
            self.runtime_adapter() as tool,
            patch.object(tool, "read", lambda path: deepcopy(inputs[path])),
            patch.object(Path, "mkdir"),
            patch.object(Path, "write_text", autospec=True, side_effect=write),
            patch("builtins.print"),
        ):
            tool.compare(argparse.ArgumentParser(), args)
        self.assertEqual(inputs, original_inputs)
        self.assertEqual(set(written), {args.output})
        result = json.loads(written[args.output])
        self.assertEqual(
            result["differences"],
            [
                {
                    "item": "fruit",
                    "machine": "12",
                    "before": [
                        {
                            "output": "348",
                            "price": 139,
                            "count": 3.0,
                            "input": 2,
                            "minutes": 0,
                            "days": None,
                            "fuels": [["382", 2]],
                            "rule": "First",
                            "quality": 0,
                            "preserve": "fruit",
                            "conditionStatus": "unconditional",
                            "requirements": [],
                            "disabled": False,
                        }
                    ],
                    "after": [
                        {
                            "output": "348",
                            "price": 187,
                            "count": 3.0,
                            "input": 2,
                            "minutes": 0,
                            "days": None,
                            "fuels": [["382", 2]],
                            "rule": "First",
                            "quality": 0,
                            "preserve": "fruit",
                            "conditionStatus": "unconditional",
                            "requirements": [],
                            "disabled": False,
                        }
                    ],
                    "classification": {"kind": "unexplained-current-input-difference"},
                }
            ],
        )
        self.assertEqual(result["unresolved"], [])
        self.assertEqual(result["modelIdentity"], provenance)
        self.assertIn(
            "Export version and runtime scenario are not validated by this comparison.",
            result["limitations"],
        )
        self.assertNotIn("sourceRef", written[args.output])

    def test_native_conditional_branches_and_unresolved_admission_are_preserved(self):
        objects, machines = self.runtime_fixture()
        first, later = machines["(BC)12"]["OutputRules"]
        first["Triggers"][0]["Condition"] = (
            "PLAYER_HAS_MAIL Current fixture.native.flag Any"
        )
        with self.runtime_adapter() as tool:
            prepared = tool.comparison_inputs(
                objects, machines, {"12": ["display", "recipe"]}
            )
            analysis = tool.processing_routes.step_options(
                **prepared, item="fruit", price=23
            )
            self.assertEqual(analysis["unresolved"], [])
            grouped = tool.machine_options(analysis)
            self.assertEqual(
                [value["rule"] for value in grouped["12"]], ["First", "Later"]
            )
            self.assertEqual(
                [value["conditionStatus"] for value in grouped["12"]],
                ["conditional", "conditional"],
            )
            self.assertEqual(
                [value["requirements"][0]["expected"] for value in grouped["12"]],
                [True, False],
            )
            first["Triggers"][0]["Condition"] = "UNSUPPORTED_NATIVE Input explicit"
            prepared = tool.comparison_inputs(
                objects, machines, {"12": ["display", "recipe"]}
            )
            analysis = tool.processing_routes.step_options(
                **prepared, item="fruit", price=23
            )
            self.assertEqual(analysis["options"], [])
            (issue,) = analysis["unresolved"]
            self.assertEqual(
                (issue["machineId"], issue["ruleId"], issue["query"]),
                ("12", "First", "UNSUPPORTED_NATIVE Input explicit"),
            )

    def test_raw_maxstack_sentinel_matches_native_minimum_without_mutating_exports(
        self,
    ):
        for minimum in (2, 3):
            with self.subTest(minimum=minimum):
                objects, machines = self.runtime_fixture()
                output = machines["(BC)12"]["OutputRules"][0]["OutputItem"][0]
                output.update(MinStack=minimum, MaxStack=-1)
                original = deepcopy((objects, machines))
                with self.runtime_adapter() as tool:
                    prepared = tool.comparison_inputs(
                        objects, machines, {"12": ["display", "recipe"]}
                    )
                    self.assertEqual(
                        prepared["rules"][0]["OutputItem"][0]["MaxStack"], minimum
                    )
                    analysis = tool.processing_routes.step_options(
                        **prepared, item="fruit", price=23
                    )
                    (step,) = analysis["options"]
                    self.assertEqual(step["count"], minimum)
                self.assertEqual((objects, machines), original)
                self.assertEqual(output["MaxStack"], -1)

    def test_only_exact_native_susan_price_change_is_explained(self):
        objects, machines = self.runtime_fixture()
        with self.runtime_adapter() as tool:
            prepared = tool.comparison_inputs(
                objects, machines, {"12": ["display", "recipe"]}
            )
            (step,) = tool.processing_routes.step_options(
                **prepared, item="fruit", price=23
            )["options"]
            before = tool.signature(step)
            before.update(output="346", price=200)
            after = dict(before, price=300)
            rules = {
                "susan": {
                    "eventId": "5407917",
                    "prices": {"346": {"base": 200, "active": 300}},
                    "sourceRefs": ["fixture:native-event#5407917"],
                }
            }
            explained = tool.classify_difference([before], [after], rules)
            self.assertEqual(
                (
                    explained["kind"],
                    explained["eventId"],
                    explained["modelState"],
                    explained["runtimeState"],
                ),
                ("captured-event-state", "5407917", "base", "active"),
            )
            self.assertEqual(
                explained["nativeFields"],
                [{"itemId": "(O)346", "field": "Price", "model": 200, "runtime": 300}],
            )
            for changed in (
                dict(after, count=2),
                dict(after, price=301),
                dict(after, output="303"),
            ):
                self.assertEqual(
                    tool.classify_difference([before], [changed], rules),
                    {"kind": "unexplained-current-input-difference"},
                )

    def test_runtime_model_identity_accepts_only_current_base_environment_sources(self):
        model_root = WORK / ".build/source-tool-fixture/work"
        args = SimpleNamespace(model_root=model_root)
        for profile in ("vanilla", "modded"):
            provenance = {
                "sourceId": "fixture",
                "profile": profile,
                "gameVersion": "fixture-version",
                "capturedAt": "fixture-time",
            }
            inputs = {
                model_root / "results.json": {
                    "profile": profile,
                    "provenance": deepcopy(provenance),
                },
                model_root / "extracted.json": {
                    "provenance": deepcopy(provenance),
                    "objects": {},
                },
                model_root / "effective-machines.json": {},
            }
            with (
                self.runtime_adapter() as tool,
                patch.object(tool, "read", lambda path: deepcopy(inputs[path])),
            ):
                self.assertEqual(
                    tool.model_inputs(argparse.ArgumentParser(), args)[-1], provenance
                )
                for filename in ("results.json", "extracted.json"):
                    inputs[model_root / filename]["provenance"]["susanBonus"] = False
                    with (
                        contextlib.redirect_stderr(io.StringIO()),
                        self.assertRaises(SystemExit),
                    ):
                        tool.model_inputs(argparse.ArgumentParser(), args)
                    del inputs[model_root / filename]["provenance"]["susanBonus"]


if __name__ == "__main__":
    unittest.main()
