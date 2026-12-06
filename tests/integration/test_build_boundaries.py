"""检查显式输入和交付失败，独立于实际构建。

夹具只放在 .build/tests/workspace-maintenance/boundary-tests。
检查范围限于输入和交付边界。
"""

import importlib
import io
import json
import os
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from pipeline.build import cleanup, delivery, inputs

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT


class BuildBoundaries(unittest.TestCase):
    def setUp(self):
        allowed = (WORK / ".build/tests/workspace-maintenance").resolve()
        fixture_root = (allowed / "boundary-tests").resolve()
        if (
            not allowed.is_relative_to(WORK.resolve())
            or not fixture_root.is_relative_to(allowed)
            or fixture_root == allowed
        ):
            raise RuntimeError("Fixture target escaped its declared root")
        fixture_root.mkdir(parents=True, exist_ok=True)
        if any(
            path.is_symlink() or path.is_junction()
            for path in (fixture_root, *fixture_root.parents)
        ):
            raise RuntimeError("Fixture ancestor is a filesystem link")
        self.temporary = tempfile.TemporaryDirectory(prefix="case-", dir=fixture_root)
        self.base = Path(self.temporary.name).resolve()
        if not self.base.is_relative_to(fixture_root) or self.base == fixture_root:
            raise RuntimeError("Temporary fixture escaped its declared root")
        self.addCleanup(self.temporary.cleanup)
        self.code, self.data, self.evidence = (
            self.base / name for name in ("code", "data", "evidence")
        )
        for relative in inputs.EXECUTION_INPUTS + inputs.ENTRY_INPUTS:
            self.write(self.code / relative, ("declared " + relative).encode())
        self.data = self.evidence / "data_sources/assets"
        public = self.evidence / "data_sources"
        self.write(
            public / "assets/manifest.json",
            json.dumps(
                dict(
                    schemaVersion=1,
                    sourceId="public-data",
                    gameVersion="1.6.15.24356",
                    itemPacks={},
                    conditions=[],
                    assets={
                        "Data/Objects": dict(
                            game="game/objects.json", content="game/objects.json"
                        )
                    },
                    files={
                        "game/objects.json": dict(
                            bytes=2, sources=[dict(recordedFrom="explicit fixture")]
                        )
                    },
                )
            ).encode(),
        )
        self.write(
            public / "catalogues/cooking.json",
            json.dumps(
                dict(
                    schemaVersion=2,
                    packageId="public-data",
                    entries=[
                        dict(
                            id="Data/Objects",
                            origin="game",
                            path="assets/game/objects.json",
                            consumer="explicit cooking fixture",
                        )
                    ],
                )
            ).encode(),
        )
        self.write(public / "assets/game/objects.json", b"{}")
        self.write(
            public / "catalogues/combat.json",
            json.dumps(
                dict(
                    schemaVersion=1,
                    packageId="public-data",
                    groups=dict(
                        equipment="catalogues/equipment.json",
                        rules="catalogues/combat-rules.json",
                    ),
                )
            ).encode(),
        )
        for group, filename in [
            ("equipment", "equipment.json"),
            ("rules", "combat-rules.json"),
        ]:
            self.write(
                public / "catalogues" / filename,
                json.dumps(
                    dict(
                        schemaVersion=1,
                        packageId="public-data",
                        evidenceGroup=group,
                        entries=[
                            dict(
                                id=group + ":fixture",
                                path="facts/" + group + ".json",
                                consumer="explicit fixture",
                            )
                        ],
                        **(
                            dict(
                                contentOwnershipSource=dict(
                                    id="native-content-ownership:assets:itemPacks",
                                    packageId="assets",
                                    path="manifest.json",
                                    selector="itemPacks",
                                    consumer="combat_equipment.build: current native content ownership",
                                )
                            )
                            if group == "equipment"
                            else {}
                        ),
                    )
                ).encode(),
            )
            self.write(public / ("facts/" + group + ".json"), b"{}")
        records = {}

        def evidence(identity, relative):
            records[identity] = dict(
                path=relative,
                format="csharp-source",
                source=dict(kind="game", id="StardewValley", version="1.6.15.24356"),
                usage="runtime-verification",
                consumers=["explicit boundary fixture"],
                purpose="Finite fixture",
            )
            self.write(public / relative, b"// declared evidence")

        evidence("game.example", "semantics/game/example.cs")
        evidence("device.fixture", "facts/device/source.json")
        evidence("wood.fixture", "facts/wood/source.json")
        evidence(
            "detail.content.native-location-access", "world/native-location-access.cs"
        )
        player_ids = [
            "combat.player." + value
            for value in ["skill-experience", "native-entry", "maps", "patches"]
        ]
        for identity in player_ids:
            evidence(
                identity, "world/" + identity.removeprefix("combat.player.") + ".json"
            )
        appearance_ids = [
            "combat.trinket-appearance." + value
            for value in ["frog-draw", "prismatic", "texture"]
        ]
        appearance_paths = {
            "frog-draw": "semantics/game/HungryFrogCompanion.Draw.cs",
            "prismatic": "semantics/game/Utility.Prismatic.cs",
            "texture": "textures/TileSheets_companions.png",
        }
        for identity in appearance_ids:
            evidence(identity, appearance_paths[identity.rsplit(".", 1)[1]])
            records[identity]["consumers"] = [
                "pipeline.data.combat_rules.trinket_reforge_appearance"
            ]
        collections = {
            "world-access": dict(
                sourceVersions=dict(
                    game="1.6.15.24356", SNS="2.3.9.0", SVE="1.15.11", RSV="2.5.17"
                ),
                entryIds=player_ids,
            ),
            "trinket-appearance": dict(
                gameVersion="1.6.15.24356",
                texture=dict(asset="TileSheets/companions", width=256, height=256),
                prismatic=dict(
                    colors=[
                        [255, 0, 0, 255],
                        [255, 120, 0, 255],
                        [255, 217, 0, 255],
                        [0, 255, 0, 255],
                        [0, 255, 255, 255],
                        [238, 130, 238, 255],
                    ],
                    stepMilliseconds=1500,
                ),
                entryIds=appearance_ids,
            ),
        }
        self.write(
            public / "evidence.json",
            json.dumps(
                dict(
                    schemaVersion=1,
                    packageId="public-evidence",
                    gameVersion="1.6.15.24356",
                    records=records,
                    collections=collections,
                )
            ).encode(),
        )
        self.write(
            self.evidence / "data_sources/icons/manifest.json", b'{"schemaVersion":1}'
        )
        self.write(
            self.evidence / ".build/dependencies/pylibs/json5/__init__.py",
            b"# dependency",
        )

    @staticmethod
    def write(path, value):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(value)

    def validate(self):
        from pipeline.data.public_evidence import clear_evidence_cache

        clear_evidence_cache()
        return inputs.validate_inputs(self.code, self.data, self.evidence)

    def test_complete_inputs_and_missing_code(self):
        required = self.validate()
        self.assertIn(str(self.code / inputs.EXECUTION_INPUTS[0]), required)
        missing = self.code / "pipeline/build/stages/report.py"
        missing.unlink()
        with self.assertRaises(FileNotFoundError) as caught:
            self.validate()
        self.assertIn(str(missing), str(caught.exception))
        self.assertFalse((self.base / "execution").exists())

    def test_missing_supplementary_evidence(self):
        for folder in ("device", "wood"):
            missing = self.evidence / "data_sources/facts" / folder / "source.json"
            missing.unlink()
            with self.subTest(folder=folder), self.assertRaises(ValueError) as caught:
                self.validate()
            self.assertIn("facts/" + folder + "/source.json", str(caught.exception))
            self.write(missing, b"{}")

    def test_missing_semantic_evidence(self):
        missing = self.evidence / "data_sources/semantics/game/example.cs"
        missing.unlink()
        with self.assertRaises(ValueError) as caught:
            self.validate()
        self.assertIn("semantics/game/example.cs", str(caught.exception))

    def test_current_finite_detail_evidence_is_explicit_and_required(self):
        missing = self.evidence / "data_sources/world/native-location-access.cs"
        self.assertIn(str(missing), self.validate())
        missing.unlink()
        with self.assertRaisesRegex(ValueError, "Missing or outside public evidence"):
            self.validate()

    def test_navigation_icon_evidence_is_required(self):
        missing = self.evidence / "data_sources/icons/manifest.json"
        self.assertIn(str(missing), self.validate())
        missing.unlink()
        with self.assertRaises(FileNotFoundError) as caught:
            self.validate()
        self.assertIn(str(missing), str(caught.exception))

    def test_combat_inputs_are_explicit_and_cannot_escape_package(self):
        folder = self.evidence / "data_sources"
        manifest = json.loads(
            (folder / "catalogues/combat-rules.json").read_text("utf8")
        )
        missing = folder / "facts/rules.json"
        missing.unlink()
        with self.assertRaisesRegex(ValueError, "Missing or outside public asset"):
            self.validate()
        self.write(missing, b"{}")
        manifest["entries"][0]["path"] = "../outside.json"
        self.write(
            folder / "catalogues/combat-rules.json", json.dumps(manifest).encode()
        )
        with self.assertRaisesRegex(ValueError, "Invalid public asset path"):
            self.validate()

    def test_cooking_inputs_are_complete_and_scoped(self):
        folder = self.evidence / "data_sources"
        missing = folder / "assets/game/objects.json"
        missing.unlink()
        with self.assertRaisesRegex(ValueError, "Missing or outside public asset"):
            self.validate()
        self.write(missing, b"{}")
        manifest = json.loads((folder / "catalogues/cooking.json").read_text("utf8"))
        for bad in ("../outside.json", str(self.base / "outside.json")):
            changed = json.loads(json.dumps(manifest))
            changed["entries"][0]["path"] = bad
            self.write(folder / "catalogues/cooking.json", json.dumps(changed).encode())
            with self.assertRaisesRegex(ValueError, "Invalid public asset path"):
                self.validate()
        manifest["entries"].append(dict(manifest["entries"][0]))
        self.write(folder / "catalogues/cooking.json", json.dumps(manifest).encode())
        with self.assertRaisesRegex(ValueError, "Invalid public cooking source entry"):
            self.validate()

    def test_missing_node_dependency_is_failure(self):
        with (
            patch.object(inputs.shutil, "which", return_value=None),
            self.assertRaisesRegex(RuntimeError, "Node.js"),
        ):
            self.validate()

    def test_invalid_manifest_relative_paths(self):
        for relative in ("../outside.cs", str(self.base / "absolute.cs")):
            with self.subTest(relative=relative):
                target = self.evidence / "data_sources/evidence.json"
                document = json.loads(target.read_text("utf8"))
                document["records"]["game.example"]["path"] = relative
                self.write(target, json.dumps(document).encode())
                with self.assertRaisesRegex(ValueError, "Invalid public evidence path"):
                    self.validate()

    def test_execution_copies_only_declared_production(self):
        for relative in (
            "unused.py",
            "check-never.py",
            "tests/private.cjs",
            ".build/old.html",
        ):
            self.write(self.code / relative, b"not declared")
        execution = inputs.prepare_execution(
            self.base / "execution", "vanilla", self.code
        )
        copied = {
            path.relative_to(execution).as_posix()
            for path in execution.rglob("*")
            if path.is_file()
        }
        self.assertEqual(copied, set(inputs.EXECUTION_INPUTS))
        for relative in inputs.EXECUTION_INPUTS:
            self.assertEqual(
                (execution / relative).read_bytes(), (self.code / relative).read_bytes()
            )
        self.assertEqual(list((execution.parent / "outputs").iterdir()), [])

    def test_stage_imports_pipeline_from_each_declared_execution_copy(self):
        from pipeline.build.scenarios import PROFILES, run_stage, scenario_environment

        package = "pipeline/__init__.py"
        stage = "pipeline/build/stages/analyze.py"
        declared = (package, stage)
        for path in declared:
            self.assertIn(path, inputs.EXECUTION_INPUTS)
            self.assertIn(path, inputs.MOBILE_EXECUTION_INPUTS)
        self.write(self.code / package, (WORK / package).read_bytes())
        probe = """
import os
import sys
from pathlib import Path

import pipeline

work = Path.cwd()
assert Path(pipeline.__file__).resolve() == work / "pipeline/__init__.py"
assert Path(__file__).resolve() == work / "pipeline/build/stages/analyze.py"
assert os.environ["STARDEW_GUIDE_PROFILE"] == sys.argv[1]
"""
        self.write(self.code / stage, probe.encode("utf8"))

        for profile in PROFILES:
            with self.subTest(profile=profile):
                work = inputs.prepare_execution(
                    self.base / "execution", profile, self.code, declared
                )
                with patch.dict(os.environ, {"PYTHONPATH": str(WORK)}):
                    environment = scenario_environment(work, profile)
                python_paths = environment["PYTHONPATH"].split(os.pathsep)
                self.assertEqual(python_paths[0], str(work))
                self.assertNotIn(str(WORK), python_paths)
                with redirect_stdout(io.StringIO()):
                    record = run_stage(
                        work,
                        profile,
                        "pipeline.build.stages.analyze",
                        environment,
                        arguments=(profile,),
                    )
                self.assertEqual(record["exitCode"], 0)

    def test_mobile_execution_uses_declared_facts_without_pc_presentation(self):
        for relative in inputs.MOBILE_INPUTS:
            self.write(self.code / relative, b"mobile adapter")
        work = inputs.prepare_execution(
            self.base / "mobile", "vanilla", self.code, inputs.MOBILE_EXECUTION_INPUTS
        )
        files = {
            path.relative_to(work).as_posix()
            for path in work.rglob("*")
            if path.is_file()
        }
        self.assertEqual(files, set(inputs.MOBILE_EXECUTION_INPUTS))
        self.assertFalse(files.intersection(inputs.RESOURCE_FILES))
        self.assertFalse(files.intersection(inputs.PC_SCENARIO_INPUTS))
        self.assertFalse(any(path.startswith("pipeline/render/") for path in files))

    def test_mobile_planning_projections_take_independent_facts_and_explicit_profile(
        self,
    ):
        from pipeline.data.mobile_planning_processing import (
            project_processing_planning,
        )
        from pipeline.data.mobile_planning_waters import project_waters_planning

        sites = {"profile": "modded", "sites": []}
        ponds = {"snapshot": {"profile": "modded"}, "fish": []}
        crops = {"profile": "vanilla", "objects": {}, "plants": [], "machines": {}}
        animals = {"profile": "vanilla", "products": [], "animals": [], "machines": {}}

        waters = project_waters_planning([], sites, ponds, profile="modded")
        processing = project_processing_planning(crops, animals, profile="vanilla")

        self.assertEqual(
            waters, {"profile": "modded", "fish": [], "sites": [], "ponds": []}
        )
        self.assertEqual(processing["profile"], "vanilla")
        self.assertEqual(processing["routes"], [])
        with self.assertRaisesRegex(ValueError, "Mixed profiles in waters"):
            project_waters_planning(
                [{"profile": "vanilla"}], sites, ponds, profile="modded"
            )
        with self.assertRaisesRegex(ValueError, "Mixed profiles in processing"):
            project_processing_planning(crops, animals, profile="modded")

    def test_borrowed_mobile_facts_are_checked_before_execution_or_projection(self):
        from pipeline.build import mobile_export
        from pipeline.data import guide_context

        source = dict(
            sourceId="public-data",
            gameVersion="1.6.15.24356",
            capturedAt="2026-10-02T12:24:02+08:00",
        )
        cooking_source = dict(
            id="public-data",
            gameVersion="1.6.15 build 24356",
            capturedAt="2026-10-17T19:01:18+00:00",
        )
        borrowed = self.base / "scenarios"
        current = self.code / ".build/mobile/inputs/current"
        catalogue = {
            "profiles": {
                profile: {"profile": profile, "provenance": source}
                for profile in ("vanilla", "modded")
            }
        }
        catalogue_path = current / "data/catalogue.json"
        self.write(catalogue_path, json.dumps(catalogue).encode())
        vanilla = borrowed / "vanilla/work"
        self.write(
            vanilla / "results.json",
            json.dumps(
                dict(profile="vanilla", provenance=dict(source, profile="vanilla"))
            ).encode(),
        )
        self.write(
            vanilla / "cooking-data.json",
            json.dumps(
                dict(
                    profile="vanilla", source=dict(cooking_source, scenarioId="vanilla")
                )
            ).encode(),
        )
        planting = vanilla / "planting-facts.json"
        root_args = ["--scenario-data-root", str(borrowed)]

        with (
            patch.object(guide_context, "manifest", return_value=source) as manifest,
            patch.object(inputs, "validate_scenario_inputs"),
            patch.object(inputs, "validate_mobile_inputs"),
            patch.object(mobile_export.MobileInputDelivery, "icon_catalogue"),
            patch.object(mobile_export, "run_worker") as run_worker,
            patch.object(mobile_export, "export_planning") as export_planning,
        ):
            with self.assertRaises(FileNotFoundError) as caught:
                mobile_export.main(self.code, root_args)
            self.assertEqual(Path(caught.exception.filename), planting)

            self.write(planting, b"{broken")
            with self.assertRaisesRegex(
                ValueError, "Invalid scenario fact JSON: .*planting-facts.json"
            ):
                mobile_export.main(self.code, ["--planning-only", *root_args])

            self.write(
                vanilla / "cooking-data.json",
                json.dumps(
                    dict(
                        profile="vanilla",
                        source=dict(cooking_source, id="other", scenarioId="vanilla"),
                    )
                ).encode(),
            )
            with self.assertRaisesRegex(
                ValueError, "Wrong source identity .*cooking-data.json"
            ):
                mobile_export.main(self.code, ["--planning-only", *root_args])

        run_worker.assert_not_called()
        export_planning.assert_not_called()
        manifest.assert_called_once()
        self.assertFalse((current.parent / "tmp").exists())
        self.assertEqual(json.loads(catalogue_path.read_text("utf8")), catalogue)

    def test_assembly_reuses_exact_generation_inputs_with_current_shell_only(self):
        from pipeline.build.unified import require_generation_inputs

        execution = inputs.prepare_execution(
            self.base / "execution", "vanilla", self.code
        )
        shell = "web/pc/shell/app.js"
        self.assertIn(shell, inputs.ENTRY_INPUTS)
        self.assertIn(shell, inputs.SHELL_SCRIPT_FILES)
        self.assertFalse((execution / shell).exists())
        self.write(self.code / shell, b"updated shell")
        require_generation_inputs(execution, self.code)

        generation = inputs.EXECUTION_INPUTS[0]
        self.write(self.code / generation, b"changed generation input")
        with self.assertRaisesRegex(
            ValueError, "Generation inputs changed before assembly"
        ):
            require_generation_inputs(execution, self.code)

    def test_html_templates_have_one_declared_source(self):
        prefix = Path("pipeline/render/templates")
        declared = {
            relative
            for relative in inputs.EXECUTION_INPUTS
            if relative.endswith(".html")
        }
        actual = {
            path.relative_to(WORK).as_posix()
            for path in (WORK / prefix).rglob("*.html")
        }
        self.assertTrue(declared, "Current rendering requires explicit template inputs")
        self.assertEqual(
            declared, actual, "Every template is a real declared execution input"
        )
        self.assertTrue(
            all(Path(relative).is_relative_to(prefix) for relative in declared)
        )
        self.assertEqual(
            {path.name for path in WORK.glob("*.html")},
            {"index.html"},
            "Only the formal handbook belongs at the repository root",
        )

    def test_stale_execution_is_rejected_without_reusing_content(self):
        stale = self.base / "execution/vanilla/work/results.json"
        self.write(stale, b"old result")
        with self.assertRaisesRegex(FileExistsError, "must be empty"):
            inputs.prepare_execution(self.base / "execution", "vanilla", self.code)
        self.assertEqual(stale.read_bytes(), b"old result")
        self.assertFalse((stale.parent / "pipeline/build/stages/report.py").exists())

    def test_invalid_execution_name(self):
        for name in ("../escape", "vanilla/child", ""):
            with self.subTest(name=name), self.assertRaises(ValueError):
                inputs.prepare_execution(self.base / "execution", name, self.code)

    def publication_fixture(self):
        destination = self.base / "publication"
        outputs = {
            "index.html": b"new index",
            "validation/pc-formal-acceptance.json": b"pending acceptance",
            "validation/verified-build-checks.json": b"new checks",
        }
        for relative in outputs:
            self.write(destination / relative, ("old " + relative).encode())
        return (
            destination,
            outputs,
            sorted(key for key in outputs if key != "index.html") + ["index.html"],
        )

    def assert_no_staging_files(self, destination):
        self.assertFalse(list(destination.rglob("*.new")))

    def formal_publication_fixture(self, *, replacing=True):
        destination, outputs, ordered = self.publication_fixture()
        formal = destination / ".build/pc/current"
        staged = destination / ".build/pc/tmp/formal-case/build"
        report = Path("vanilla/outputs/report.html")
        if replacing:
            self.write(formal / "work.json", b"old work")
            self.write(formal / report, b"old report")
            self.write(formal / inputs.PC_FORMAL_ACCEPTANCE_RECEIPT, b"old acceptance")
        self.write(staged / "work.json", b"new work")
        self.write(staged / report, b"new report")
        return destination, outputs, ordered, formal, staged, {report: b"new report"}

    @unittest.skipUnless(os.name == "nt", "Native build cleanup requires Windows")
    def test_assembly_cleanup_only_targets_coverage_receipt_when_invalidated(self):
        build = self.base / inputs.PC_FORMAL_ROOT
        directory = build / "validation/syntax-test"
        directory.mkdir(parents=True)
        receipt = build / inputs.PC_ENTITY_COVERAGE_RECEIPT
        self.write(receipt, b"previous coverage receipt")
        with patch.object(cleanup, "_apply_cleanup", return_value={}) as apply:
            for invalidated in (False, True):
                with self.subTest(invalidated=invalidated):
                    cleanup.clean_build_intermediates(
                        self.base,
                        build,
                        directory,
                        [],
                        self.base,
                        {},
                        {"vanilla": {}},
                        reused_generation=True,
                        outcome={},
                        retire_entity_coverage=invalidated,
                    )
                    targets, files = apply.call_args.args[1:3]
                    self.assertEqual(receipt in targets, invalidated)
                    self.assertEqual(receipt in files, invalidated)
                    self.assertEqual(targets[directory], "directory")

    def test_formal_delivery_lock_excludes_other_commands_until_released(self):
        formal = self.base / ".build/pc/current"
        with delivery.formal_delivery_lock(formal):
            with self.assertRaisesRegex(
                RuntimeError, "Could not lock formal PC delivery"
            ):
                with delivery.formal_delivery_lock(formal):
                    self.fail("Concurrent formal delivery acquired the same lock")
        with delivery.formal_delivery_lock(formal):
            self.assertTrue((formal.parent / "current.lock").is_file())

    def test_formal_handoff_transfers_work_and_leaves_retired_work_for_cleanup(self):
        destination, outputs, ordered, formal, staged, reports = (
            self.formal_publication_fixture()
        )
        updated = delivery.publish_formal_build(
            formal, staged, destination, outputs, reports
        )
        self.assertEqual(updated, ordered)
        self.assertEqual((formal / "work.json").read_bytes(), b"new work")
        self.assertEqual(
            (formal / "vanilla/outputs/report.html").read_bytes(), b"new report"
        )
        self.assertFalse(staged.exists())
        previous = staged.parent / "previous" / "work.json"
        self.assertEqual(previous.read_bytes(), b"old work")
        self.assertEqual((destination / "index.html").read_bytes(), b"new index")

    def test_formal_handoff_has_no_previous_directory_on_first_success(self):
        destination, outputs, ordered, formal, staged, reports = (
            self.formal_publication_fixture(replacing=False)
        )
        updated = delivery.publish_formal_build(
            formal, staged, destination, outputs, reports
        )
        self.assertEqual(updated, ordered)
        self.assertEqual((formal / "work.json").read_bytes(), b"new work")
        self.assertFalse((staged.parent / "previous").exists())

    def test_formal_handoff_rejects_an_occupied_retirement_path(self):
        destination, outputs, _, formal, staged, reports = (
            self.formal_publication_fixture()
        )
        previous = staged.parent / "previous" / "work.json"
        self.write(previous, b"another work tree")
        with self.assertRaisesRegex(FileExistsError, "Previous PC work destination"):
            delivery.publish_formal_build(formal, staged, destination, outputs, reports)
        self.assertEqual((formal / "work.json").read_bytes(), b"old work")
        self.assertEqual((staged / "work.json").read_bytes(), b"new work")
        self.assertEqual(previous.read_bytes(), b"another work tree")

    def test_formal_handoff_restore_after_new_work_rename_fails(self):
        destination, outputs, _, formal, staged, reports = (
            self.formal_publication_fixture()
        )
        actual_move = delivery.move_work_directory

        def move(source, target):
            if source == staged:
                raise PermissionError("Injected candidate work rename failure")
            actual_move(source, target)

        with (
            patch.object(delivery, "move_work_directory", side_effect=move),
            self.assertRaises(delivery.PublicationError) as caught,
        ):
            delivery.publish_formal_build(formal, staged, destination, outputs, reports)
        self.assertEqual(caught.exception.updated, [])
        self.assertEqual((formal / "work.json").read_bytes(), b"old work")
        self.assertEqual((staged / "work.json").read_bytes(), b"new work")
        self.assertFalse((staged.parent / "previous").exists())
        self.assertEqual((destination / "index.html").read_bytes(), b"old index.html")

    def test_formal_handoff_keeps_work_for_the_index_that_was_replaced(self):
        for replaced in (False, True):
            with self.subTest(index_replaced=replaced):
                destination, outputs, ordered, formal, staged, reports = (
                    self.formal_publication_fixture()
                )
                actual_publish = delivery.publish_outputs

                def replace(source, target):
                    if target != destination / "index.html":
                        source.replace(target)
                    elif replaced:
                        source.replace(target)
                        target.write_bytes(b"corrupt index after replacement")
                    else:
                        raise PermissionError("Injected index replacement failure")

                def publish(root, values):
                    return actual_publish(root, values, replace=replace)

                with (
                    patch.object(delivery, "publish_outputs", side_effect=publish),
                    self.assertRaises(delivery.PublicationError) as caught,
                ):
                    delivery.publish_formal_build(
                        formal, staged, destination, outputs, reports
                    )
                self.assert_no_staging_files(destination)
                if replaced:
                    self.assertEqual(caught.exception.updated, ordered)
                    self.assertEqual((formal / "work.json").read_bytes(), b"new work")
                    self.assertFalse(
                        (formal / inputs.PC_FORMAL_ACCEPTANCE_RECEIPT).exists()
                    )
                    self.assertFalse(staged.exists())
                    previous = staged.parent / "previous" / "work.json"
                    self.assertEqual(previous.read_bytes(), b"old work")
                else:
                    self.assertEqual(caught.exception.updated, ordered[:-1])
                    self.assertEqual(caught.exception.pending, ["index.html"])
                    self.assertEqual((formal / "work.json").read_bytes(), b"old work")
                    self.assertEqual(
                        (formal / inputs.PC_FORMAL_ACCEPTANCE_RECEIPT).read_bytes(),
                        b"old acceptance",
                    )
                    self.assertEqual((staged / "work.json").read_bytes(), b"new work")
                    self.assertFalse((staged.parent / "previous").exists())

    def test_formal_report_readback_failure_restores_work_before_publication(self):
        destination, outputs, _, formal, staged, reports = (
            self.formal_publication_fixture()
        )
        actual_move = delivery.move_work_directory
        report = next(iter(reports))

        def move(source, target):
            actual_move(source, target)
            if source == staged:
                (target / report).write_bytes(b"changed report")

        with (
            patch.object(delivery, "move_work_directory", side_effect=move),
            self.assertRaisesRegex(
                delivery.PublicationError, "work file differs"
            ) as caught,
        ):
            delivery.publish_formal_build(formal, staged, destination, outputs, reports)
        self.assertEqual(caught.exception.updated, [])
        self.assertEqual((destination / "index.html").read_bytes(), b"old index.html")
        self.assertEqual((formal / report).read_bytes(), b"old report")
        self.assertEqual((staged / report).read_bytes(), b"changed report")

    def test_unified_reports_are_read_from_work_and_excluded_from_publication(self):
        from pipeline.build.unified import (
            PROFILES,
            output_bytes,
            read_work_reports,
        )

        build = self.base / "build"
        expected = {
            Path(profile) / "outputs" / name: (profile + name).encode("utf8")
            for profile in PROFILES
            for name in inputs.REPORT_FILES
        }
        for relative, report in expected.items():
            self.write(build / relative, report)
        self.assertEqual(read_work_reports(build), expected)
        self.assertEqual(
            set(output_bytes("handbook", {}, Path("validation"))),
            {"index.html", "validation/verified-build-checks.json"},
        )

    def test_assembly_preserves_only_matching_formal_acceptance(self):
        from pipeline.build.unified import preserved_formal_receipt

        formal = self.base / inputs.PC_FORMAL_ROOT
        index = self.base / "index.html"
        receipt = formal / inputs.PC_FORMAL_ACCEPTANCE_RECEIPT
        self.write(index, b"formal")
        record = {
            "status": "passed",
            "readbackAllBytesEqual": True,
            "authorityIndexLast": True,
            "indexBytes": 6,
            "buildRoot": str(formal),
            "index": str(index),
            "runId": "previous-run",
            "batch": "previous-batch",
        }
        self.write(receipt, json.dumps(record).encode())
        self.assertTrue(preserved_formal_receipt(receipt, index, b"formal"))
        self.assertFalse(preserved_formal_receipt(receipt, index, b"change"))
        self.write(receipt, json.dumps({**record, "status": "pending"}).encode())
        self.assertFalse(preserved_formal_receipt(receipt, index, b"formal"))

    def test_report_link_uses_the_final_work_tree_location(self):
        from pipeline.build.scenarios import scenario_environment

        temporary = self.base / ".build/pc/tmp/formal-case/build/vanilla/work"
        formal = self.base / ".build/pc/current/vanilla/outputs"
        environment = scenario_environment(
            temporary,
            "vanilla",
            handbook_index=self.base / "index.html",
            report_dir=formal,
        )
        self.assertEqual(
            environment["STARDEW_GUIDE_REPORT_HANDBOOK"], "../../../../../index.html"
        )

    def test_fish_report_leaves_only_its_temporary_scenario_reports(self):
        from pipeline.build import fish_report

        def prepare(build, profile, _):
            work = build / profile / "work"
            work.mkdir(parents=True)
            return work

        def run_stage(work, profile, stage, environment):
            self.assertEqual(profile, "vanilla")
            self.assertEqual(
                environment["STARDEW_GUIDE_REPORT_HANDBOOK"],
                "../../../../../../../index.html",
            )
            if stage == fish_report.STAGES[-1]:
                for filename in inputs.FISH_REPORT_FILES:
                    self.write(work.parent / "outputs" / filename, b"fish report")

        with (
            patch.object(fish_report, "ROOT", self.base),
            patch.object(fish_report, "prepare_pc_sources"),
            patch.object(fish_report, "prepare_execution", side_effect=prepare),
            patch.object(fish_report, "run_stage", side_effect=run_stage),
            redirect_stdout(io.StringIO()),
        ):
            fish_report.main(["--profile", "vanilla"])
        (batch,) = (self.base / inputs.PC_TEMP_ROOT).iterdir()
        reports = batch / "build/vanilla/outputs"
        self.assertTrue(batch.name.startswith("fish-vanilla-"))
        self.assertEqual(
            {report.name for report in reports.iterdir()}, set(inputs.FISH_REPORT_FILES)
        )
        self.assertFalse((self.base / "outputs").exists())

    def test_publication_stages_all_outputs_and_updates_index_last(self):
        destination, outputs, ordered = self.publication_fixture()
        calls = []

        def replace(source, target):
            if not calls:
                staged = list(destination.rglob("*.new"))
                self.assertEqual(
                    len(staged),
                    len(outputs),
                    "All bytes are staged before the first update",
                )
                self.assertEqual(
                    {path.read_bytes() for path in staged}, set(outputs.values())
                )
            relative = target.relative_to(destination).as_posix()
            if relative != "index.html":
                self.assertEqual(
                    (destination / "index.html").read_bytes(), b"old index.html"
                )
            calls.append(relative)
            source.replace(target)

        updated = delivery.publish_outputs(destination, outputs, replace=replace)
        self.assertEqual(calls, ordered)
        self.assertEqual(updated, ordered)
        for relative, value in outputs.items():
            self.assertEqual((destination / relative).read_bytes(), value)
        self.assert_no_staging_files(destination)

    def assert_publication_failure(self, failed_relative):
        destination, outputs, ordered = self.publication_fixture()
        updated = []

        def replace(source, target):
            relative = target.relative_to(destination).as_posix()
            if relative == failed_relative:
                raise PermissionError("Injected write rejection at " + relative)
            source.replace(target)
            updated.append(relative)

        with self.assertRaises(delivery.PublicationError) as caught:
            delivery.publish_outputs(destination, outputs, replace=replace)
        error = caught.exception
        failed_index = ordered.index(failed_relative)
        self.assertEqual(error.updated, ordered[:failed_index])
        self.assertEqual(error.updated, updated)
        self.assertEqual(error.pending, ordered[failed_index:])
        self.assertIsInstance(error.__cause__, PermissionError)
        self.assertEqual((destination / "index.html").read_bytes(), b"old index.html")
        for relative in ordered:
            expected = (
                outputs[relative]
                if relative in updated
                else ("old " + relative).encode()
            )
            self.assertEqual((destination / relative).read_bytes(), expected)
        self.assert_no_staging_files(destination)

    def test_metadata_write_failure_reports_no_updated_outputs(self):
        self.assert_publication_failure("validation/pc-formal-acceptance.json")

    def test_second_metadata_write_failure_reports_partial_commit_and_unchanged_index(
        self,
    ):
        self.assert_publication_failure("validation/verified-build-checks.json")

    def test_index_write_failure_reports_prior_outputs_and_unchanged_index(self):
        self.assert_publication_failure("index.html")

    def test_staging_write_failure_updates_nothing(self):
        destination, outputs, ordered = self.publication_fixture()
        original_fdopen = os.fdopen
        opened = 0

        class FailingWriter:
            def __init__(self, handle):
                self.handle = handle

            def __enter__(self):
                return self

            def __exit__(self, *_):
                self.handle.close()

            def write(self, _):
                raise OSError("Injected staging write failure")

        def fdopen(descriptor, mode):
            nonlocal opened
            opened += 1
            handle = original_fdopen(descriptor, mode)
            return FailingWriter(handle) if opened == 2 else handle

        with (
            patch.object(delivery.os, "fdopen", side_effect=fdopen),
            self.assertRaises(delivery.PublicationError) as caught,
        ):
            delivery.publish_outputs(destination, outputs)
        self.assertEqual(caught.exception.updated, [])
        self.assertEqual(caught.exception.pending, ordered)
        for relative in ordered:
            self.assertEqual(
                (destination / relative).read_bytes(), ("old " + relative).encode()
            )
        self.assert_no_staging_files(destination)

    def test_staging_silent_byte_corruption_updates_nothing(self):
        destination, outputs, ordered = self.publication_fixture()
        original_fdopen = os.fdopen

        class CorruptWriter:
            def __init__(self, handle):
                self.handle = handle

            def __enter__(self):
                return self

            def __exit__(self, *_):
                self.handle.close()

            def write(self, value):
                # 成功返回写入长度并不能证明实际字节正确。
                return self.handle.write(bytes(len(value)))

            def flush(self):
                return self.handle.flush()

            def fileno(self):
                return self.handle.fileno()

        def fdopen(descriptor, mode):
            return CorruptWriter(original_fdopen(descriptor, mode))

        with (
            patch.object(delivery.os, "fdopen", side_effect=fdopen),
            self.assertRaises(delivery.PublicationError) as caught,
        ):
            delivery.publish_outputs(destination, outputs)
        self.assertEqual(caught.exception.updated, [])
        self.assertEqual(caught.exception.pending, ordered)
        for relative in ordered:
            self.assertEqual(
                (destination / relative).read_bytes(), ("old " + relative).encode()
            )
        self.assert_no_staging_files(destination)

    def test_replace_silent_byte_corruption_reports_updated_and_preserves_index(self):
        destination, outputs, ordered = self.publication_fixture()
        first = ordered[0]

        def replace(source, target):
            source.replace(target)
            # 模拟文件系统操作返回成功但写入字节错误。
            target.write_bytes(bytes(len(outputs[first])))

        with self.assertRaises(delivery.PublicationError) as caught:
            delivery.publish_outputs(destination, outputs, replace=replace)
        self.assertEqual(
            caught.exception.updated,
            [first],
            "The replaced file has already changed even when readback fails",
        )
        self.assertEqual(caught.exception.pending, ordered[1:])
        self.assertEqual((destination / first).read_bytes(), bytes(len(outputs[first])))
        for relative in ordered[1:]:
            self.assertEqual(
                (destination / relative).read_bytes(), ("old " + relative).encode()
            )
        self.assertEqual((destination / "index.html").read_bytes(), b"old index.html")
        self.assert_no_staging_files(destination)

    def test_invalid_publication_paths_are_rejected_before_writes(self):
        destination, outputs, _ = self.publication_fixture()
        invalid = ["../escape.html", str(self.base / "absolute.html"), "", "."]
        if os.name == "nt":
            invalid.extend(["D:relative.html", "C:relative.html"])
        for relative in invalid:
            with self.subTest(relative=relative), self.assertRaises(ValueError):
                delivery.publish_outputs(destination, {**outputs, relative: b"invalid"})
        self.assertEqual((destination / "index.html").read_bytes(), b"old index.html")
        self.assert_no_staging_files(destination)

    def test_non_bytes_and_missing_index_are_rejected(self):
        for outputs in ({"index.html": "text"}, {"outputs/report.html": b"no index"}):
            with self.subTest(outputs=outputs), self.assertRaises(ValueError):
                delivery.publish_outputs(self.base / "invalid-output", outputs)
        self.assertFalse((self.base / "invalid-output").exists())

    def test_runner_failure_identifies_scene_stage_and_failure_output(self):
        builder = importlib.import_module("pipeline.build.unified")
        calls = []

        def runner(command, **options):
            calls.append((command, options))
            return SimpleNamespace(returncode=9, stdout="out", stderr="stage details")

        execution = self.base / "execution/vanilla/work"
        environment = {"EXPLICIT_INPUT": "fixture"}
        with redirect_stdout(io.StringIO()), self.assertRaises(RuntimeError) as caught:
            builder.run_stage(
                execution,
                "vanilla",
                "pipeline.build.stages.report",
                environment,
                runner=runner,
            )
        self.assertIn(
            "Scenario vanilla failed at pipeline.build.stages.report",
            str(caught.exception),
        )
        self.assertIn("stage details", str(caught.exception))
        self.assertEqual(caught.exception.stage_result["profile"], "vanilla")
        self.assertEqual(
            caught.exception.stage_result["stage"], "pipeline.build.stages.report"
        )
        self.assertEqual(caught.exception.stage_result["exitCode"], 9)
        self.assertEqual(calls[0][0][-1], "pipeline.build.stages.report")
        self.assertEqual(calls[0][1]["cwd"], execution)
        self.assertEqual(calls[0][1]["env"], environment)


if __name__ == "__main__":
    unittest.main(verbosity=2)
