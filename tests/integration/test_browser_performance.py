"""Synthetic comparison contracts; no Chrome or measured timings."""

import json
import subprocess
import sys
import tempfile
import unittest
from copy import deepcopy
from pathlib import Path

sys.dont_write_bytecode = True
WORK = Path(__file__).resolve().parents[2]
ENTRY = WORK / "tools/checks/compare_browser_performance.py"


class BrowserPerformanceComparison(unittest.TestCase):
    def setUp(self):
        cache = WORK / ".build/tests/browser-performance/comparison-tests"
        cache.mkdir(parents=True, exist_ok=True)
        self.directory = tempfile.TemporaryDirectory(dir=cache)
        self.addCleanup(self.directory.cleanup)
        self.base = Path(self.directory.name)
        self.before = {
            "environment": {
                "platform": "synthetic",
                "chrome": "fixture",
                "viewport": [1366, 768],
            },
            "methodology": {
                "timer": "UI action to complete result plus two frames",
                "repetitions": 5,
                "diagnosticOnly": False,
            },
            "summaries": [
                {
                    "protocol": "file",
                    "viewport": "1366x768",
                    "profile": "vanilla",
                    "kind": "planting",
                    "operation": "filter-restore",
                    "samples": 5,
                    "medianMilliseconds": 100,
                    "maxMilliseconds": 200,
                }
            ],
            "counts": {
                "runs": 5,
                "checksFailed": 0,
                "pageErrors": 0,
                "consoleErrors": 0,
                "failedRequests": 0,
            },
            "finishedAt": "synthetic completed fixture, not a measurement",
        }
        self.after = deepcopy(self.before)
        self.after["summaries"][0].update(medianMilliseconds=150, maxMilliseconds=300)
        self.policy = {
            "medianLimit": "baseline median + max(50 ms, 25% of baseline median)",
            "maximumLimit": "baseline maximum + max(100 ms, 50% of baseline maximum)",
            "minimumSamples": 5,
            "groupBy": ["protocol", "viewport", "profile", "kind", "operation"],
        }
        self.operation_scope = None
        self.navigation_groups = None

    def compare(self, expected):
        paths = {
            name: self.base / (name + ".json")
            for name in ("baseline", "candidate", "policy", "output")
        }
        for name, value in (
            ("baseline", self.before),
            ("candidate", self.after),
            ("policy", self.policy),
        ):
            paths[name].write_text(json.dumps(value), "utf8")
        command = [sys.executable, "-B", "-X", "utf8", str(ENTRY)]
        for name, path in paths.items():
            command.extend(["--" + name, str(path)])
        if self.operation_scope is not None:
            command.extend(["--operations", ",".join(self.operation_scope)])
        if self.navigation_groups is not None:
            selected = self.base / "measure-groups.json"
            selected.write_text(json.dumps(self.navigation_groups), "utf8")
            command.extend(["--measure-groups", str(selected)])
        run = subprocess.run(command, capture_output=True, text=True, encoding="utf8")
        self.assertEqual(run.returncode, 0 if expected else 1, run.stderr + run.stdout)
        report = json.loads(paths["output"].read_text("utf8"))
        self.assertEqual(report["passed"], expected)
        return report

    def test_exact_handwritten_thresholds_pass(self):
        result = self.compare(True)
        self.assertEqual(result["groups"][0]["medianLimitMs"], 150)
        self.assertEqual(result["groups"][0]["maximumLimitMs"], 300)

    def test_either_threshold_exceeded_is_rejected(self):
        for key, value in (("medianMilliseconds", 150.1), ("maxMilliseconds", 300.1)):
            with self.subTest(key=key):
                original = deepcopy(self.after)
                self.after["summaries"][0][key] = value
                self.compare(False)
                self.after = original

    def test_changed_or_added_environment_field_is_rejected(self):
        self.after["environment"]["viewport"] = [1920, 1080]
        self.assertFalse(self.compare(False)["sameEnvironment"])
        self.after = deepcopy(self.before)
        self.after["environment"]["extraIdentity"] = "another environment"
        self.assertFalse(self.compare(False)["sameEnvironment"])

    def test_changed_methodology_is_rejected_even_with_equal_groups(self):
        self.after["methodology"]["timer"] = (
            "only a control change, without waiting for results"
        )
        report = self.compare(False)
        self.assertTrue(report["sameGroups"])
        self.assertFalse(report["sameMethodology"])

    def test_diagnostic_cannot_be_a_budget_even_when_methods_match(self):
        self.before["methodology"]["diagnosticOnly"] = True
        self.after["methodology"]["diagnosticOnly"] = True
        self.assertTrue(self.compare(False)["diagnosticData"])

    def test_missing_group_is_rejected(self):
        self.after["summaries"] = []
        self.after["counts"]["runs"] = 0
        self.assertFalse(self.compare(False)["sameGroups"])

    def test_both_measurements_must_be_completed(self):
        for side, attribute in (("baseline", "before"), ("candidate", "after")):
            for completion in ("missing", None, "", "   "):
                with self.subTest(side=side, completion=completion):
                    original = deepcopy(getattr(self, attribute))
                    measurement = getattr(self, attribute)
                    if completion == "missing":
                        del measurement["finishedAt"]
                    else:
                        measurement["finishedAt"] = completion
                    result = self.compare(False)
                    self.assertFalse(result["completed"])
                    self.assertFalse(result["measurementValidity"][side]["completed"])
                    setattr(self, attribute, original)

    def test_error_counts_in_either_measurement_reject_comparison(self):
        for side, attribute in (("baseline", "before"), ("candidate", "after")):
            for field in (
                "checksFailed",
                "pageErrors",
                "consoleErrors",
                "failedRequests",
            ):
                with self.subTest(side=side, field=field):
                    measurement = getattr(self, attribute)
                    measurement["counts"][field] = 1
                    result = self.compare(False)
                    self.assertFalse(result["measurementValidity"][side]["errorFree"])
                    measurement["counts"][field] = 0

    def test_empty_groups_cannot_form_a_successful_comparison(self):
        for measurement in (self.before, self.after):
            measurement["summaries"] = []
            measurement["counts"]["runs"] = 0
        result = self.compare(False)
        self.assertTrue(result["sameGroups"])
        self.assertEqual(result["counts"]["groups"], 0)
        for side in ("baseline", "candidate"):
            self.assertFalse(result["measurementValidity"][side]["nonemptyGroups"])

    def test_minimum_samples_apply_to_both_measurements(self):
        for side, attribute in (("baseline", "before"), ("candidate", "after")):
            with self.subTest(side=side):
                measurement = getattr(self, attribute)
                measurement["summaries"][0]["samples"] = 4
                measurement["counts"]["runs"] = 4
                result = self.compare(False)
                self.assertFalse(
                    result["measurementValidity"][side]["minimumSamplesMet"]
                )
                self.assertTrue(
                    result["measurementValidity"][side]["summaryCountsMatch"]
                )
                measurement["summaries"][0]["samples"] = 5
                measurement["counts"]["runs"] = 5

    def test_each_summary_total_must_match_its_measurement_count(self):
        for side, attribute in (("baseline", "before"), ("candidate", "after")):
            with self.subTest(side=side):
                measurement = getattr(self, attribute)
                measurement["counts"]["runs"] = 6
                result = self.compare(False)
                self.assertFalse(
                    result["measurementValidity"][side]["summaryCountsMatch"]
                )
                measurement["counts"]["runs"] = 5

    def test_raw_runs_must_match_their_group_summaries(self):
        for measurement in (self.before, self.after):
            group = measurement["summaries"][0]
            measurement["runs"] = [
                {field: group[field] for field in self.policy["groupBy"]}
                for _ in range(5)
            ]
        self.compare(True)
        for side, attribute in (("baseline", "before"), ("candidate", "after")):
            for change in ("missing-run", "different-group"):
                with self.subTest(side=side, change=change):
                    measurement = getattr(self, attribute)
                    original = deepcopy(measurement["runs"])
                    if change == "missing-run":
                        measurement["runs"].pop()
                    else:
                        measurement["runs"][0]["profile"] = "unregistered-fixture"
                    result = self.compare(False)
                    self.assertFalse(
                        result["measurementValidity"][side]["rawCountsMatch"]
                    )
                    measurement["runs"] = original

    def test_non_integer_sample_and_error_counts_are_rejected(self):
        for side, attribute in (("baseline", "before"), ("candidate", "after")):
            for samples in (True, 5.0, "5"):
                with self.subTest(side=side, samples=samples):
                    measurement = getattr(self, attribute)
                    measurement["summaries"][0]["samples"] = samples
                    result = self.compare(False)
                    self.assertFalse(
                        result["measurementValidity"][side]["minimumSamplesMet"]
                    )
                    measurement["summaries"][0]["samples"] = 5
            measurement["counts"]["checksFailed"] = False
            result = self.compare(False)
            self.assertFalse(result["measurementValidity"][side]["errorFree"])
            measurement["counts"]["checksFailed"] = 0

    def interaction_fixture(self):
        """Handwritten actual-scope-shaped data, without pretending to measure a browser."""
        operations = [
            ("planting-filter-restore", "planting"),
            ("processing-filter-restore", "processing"),
            ("sites-weather-recompute", "fish"),
            ("animal-building-restore", "animals"),
            ("processing-numeric-sort", "processing"),
            ("processing-device-detail-first", "processing"),
            ("processing-device-detail-reopen", "processing"),
            ("planting-profession-recompute", "planting"),
            ("processing-profession-recompute", "processing"),
            ("fish-profession-recompute", "fish"),
            ("animal-event-recompute", "animals"),
        ]
        self.operation_scope = [
            "planting-filter-restore",
            "animal-building-restore",
            "processing-device-detail-first",
            "planting-profession-recompute",
            "animal-event-recompute",
        ]
        method = {
            "selection": {
                "diagnosticOnly": False,
                "protocols": ["file", "http"],
                "profiles": ["vanilla", "modded", "modded_susan"],
                "viewport": {"width": 1366, "height": 768},
                "repetitions": 5,
            },
            "diagnosticOnly": False,
            "repetitions": 5,
            "operations": [
                {
                    "id": identity,
                    "kind": kind,
                    "start": "fixture start " + identity,
                    "completion": "fixture completion " + identity,
                    "stableIds": "fixture native ID " + identity,
                }
                for identity, kind in operations
            ],
            "context": "fixed original sequence in the same context",
            "timer": "unchanged real UI timer",
        }
        self.before.update(
            batch="synthetic original baseline",
            startedAt="original start",
            artifact={"path": "original fixture", "bytes": 123},
            methodology=method,
            summaries=[],
            runs=[],
        )
        self.before["counts"]["runs"] = 330
        for protocol in ("file", "http"):
            for profile in ("vanilla", "modded", "modded_susan"):
                for identity, kind in operations:
                    self.before["summaries"].append(
                        {
                            "protocol": protocol,
                            "viewport": "1366x768",
                            "profile": profile,
                            "kind": kind,
                            "operation": identity,
                            "samples": 5,
                            "failedSamples": 0,
                            "medianMilliseconds": 100,
                            "maxMilliseconds": 200,
                        }
                    )
                for repetition in range(1, 6):
                    for identity, kind in operations:
                        self.before["runs"].append(
                            {
                                "protocol": protocol,
                                "viewport": "1366x768",
                                "profile": profile,
                                "kind": kind,
                                "operation": identity,
                                "repetition": repetition,
                                "status": "passed",
                                "milliseconds": [80, 90, 100, 160, 200][repetition - 1],
                            }
                        )
        self.after = deepcopy(self.before)
        self.after["batch"] = "synthetic affected after"
        self.after["methodology"]["selection"]["operationIds"] = self.operation_scope[:]
        self.after["summaries"] = [
            value
            for value in self.after["summaries"]
            if value["operation"] in self.operation_scope
        ]
        self.after["preparations"] = [
            value
            for value in self.after["runs"]
            if value["operation"] not in self.operation_scope
        ]
        for preparation in self.after["preparations"]:
            preparation.pop("milliseconds")
        self.after["runs"] = [
            value
            for value in self.after["runs"]
            if value["operation"] in self.operation_scope
        ]
        self.after["counts"].update(runs=150, preparations=180, preparationsFailed=0)
        self.after["operationExecution"] = {
            "measuredOperations": self.operation_scope[:],
            "sequence": [
                {"operation": identity, "measured": identity in self.operation_scope}
                for identity, _ in operations
            ],
        }

    def test_explicit_subset_projects_original_without_rewriting_measurement(self):
        self.interaction_fixture()
        original = deepcopy(self.before)
        result = self.compare(True)
        self.assertEqual(
            result["counts"], {"groups": 30, "samples": 150, "exceeded": 0}
        )
        projection = result["operationProjection"]
        self.assertEqual(projection["baselineSourceGroups"], 66)
        self.assertEqual(projection["baselineProjectedGroups"], 30)
        self.assertEqual(projection["baselineIdentity"]["counts"]["runs"], 330)
        self.assertEqual(
            projection["baselineIdentity"]["batch"], "synthetic original baseline"
        )
        self.assertEqual(
            json.loads((self.base / "baseline.json").read_text("utf8")), original
        )
        self.assertEqual(result["groups"][0]["medianLimitMs"], 150)
        self.assertEqual(result["groups"][0]["maximumLimitMs"], 300)

    def test_subset_requires_explicit_comparison_option(self):
        self.interaction_fixture()
        self.operation_scope = None
        self.assertFalse(self.compare(False)["sameMethodology"])

    def test_subset_only_ignores_exact_registered_selection_difference(self):
        for changed in (
            "timer",
            "context",
            "completion",
            "stable-id",
            "operation-order",
            "environment",
            "subset-id-order",
        ):
            with self.subTest(changed=changed):
                self.interaction_fixture()
                if changed in ("timer", "context"):
                    self.after["methodology"][changed] = "changed"
                elif changed in ("completion", "stable-id"):
                    self.after["methodology"]["operations"][0][
                        "completion" if changed == "completion" else "stableIds"
                    ] = "changed"
                elif changed == "operation-order":
                    self.after["methodology"]["operations"].reverse()
                elif changed == "subset-id-order":
                    self.after["methodology"]["selection"]["operationIds"].reverse()
                else:
                    self.after["environment"]["chrome"] = "different"
                self.compare(False)

    def test_subset_rejects_missing_duplicate_scope_and_preparation_records(self):
        for changed in (
            "missing-group",
            "missing-run",
            "duplicate-run",
            "wrong-repetition",
            "failed-run",
            "missing-preparation",
            "reordered-preparation",
            "timed-preparation",
            "failed-preparation",
            "wrong-preparation-count",
            "missing-sequence",
            "reordered-sequence",
            "wrong-selected-measurement",
            "extra-protocol",
            "missing-profile",
            "too-few-repetitions",
            "forged-summary",
            "invalid-elapsed",
        ):
            with self.subTest(changed=changed):
                self.interaction_fixture()
                if changed == "missing-group":
                    self.after["summaries"].pop()
                elif changed == "missing-run":
                    self.after["runs"].pop()
                elif changed == "duplicate-run":
                    self.after["runs"][1] = deepcopy(self.after["runs"][0])
                elif changed == "wrong-repetition":
                    self.after["runs"][0]["repetition"] = 2
                elif changed == "failed-run":
                    self.after["runs"][0]["status"] = "failed"
                elif changed == "missing-preparation":
                    self.after["preparations"].pop()
                elif changed == "reordered-preparation":
                    self.after["preparations"].reverse()
                elif changed == "timed-preparation":
                    self.after["preparations"][0]["milliseconds"] = 4
                elif changed == "failed-preparation":
                    self.after["preparations"][0]["status"] = "failed"
                elif changed == "wrong-preparation-count":
                    self.after["counts"]["preparations"] = 179
                elif changed == "missing-sequence":
                    del self.after["operationExecution"]
                elif changed == "reordered-sequence":
                    self.after["operationExecution"]["sequence"].reverse()
                elif changed == "wrong-selected-measurement":
                    self.after["operationExecution"]["sequence"][0]["measured"] = False
                elif changed == "extra-protocol":
                    self.after["methodology"]["selection"]["protocols"].append("ftp")
                elif changed == "missing-profile":
                    self.after["methodology"]["selection"]["profiles"].pop()
                elif changed == "forged-summary":
                    self.after["summaries"][0]["medianMilliseconds"] = 1
                elif changed == "invalid-elapsed":
                    self.after["runs"][0]["milliseconds"] = None
                else:
                    self.after["methodology"]["selection"]["repetitions"] = 1
                self.compare(False)

    def test_subset_cannot_hide_failed_unselected_baseline_group(self):
        self.interaction_fixture()
        next(
            value
            for value in self.before["summaries"]
            if value["operation"] == "sites-weather-recompute"
        )["failedSamples"] = 1
        result = self.compare(False)
        self.assertFalse(result["measurementValidity"]["baseline"]["noFailedSamples"])

    def test_invalid_or_failed_summary_timings_are_not_successful_samples(self):
        for value in (None, float("nan"), float("inf"), True, -1):
            with self.subTest(value=value):
                self.after["summaries"][0]["medianMilliseconds"] = value
                self.assertFalse(
                    self.compare(False)["measurementValidity"]["candidate"][
                        "finiteTimings"
                    ]
                )

    def navigation_fixture(self, include_animals=False):
        """The 48-group retained baseline and an explicit 8-group retry, all synthetic."""
        kinds = ["planting", "processing", "fish", "animals"]
        method = {
            "selectedProtocols": ["file", "http"],
            "selectedViewports": ["1366x768"],
            "selectedKinds": kinds,
            "coldKind": "planting",
            "repetitions": 5,
            "diagnosticOnly": False,
            "functionalFlowsEnabled": False,
            "conditionState": (
                "current global schema; farming 1/4; other skills empty; Susan "
                "follows declared scenario"
            ),
            "coldEntry": "fixture unchanged navigation to shell and two frames",
            "firstPageEntry": "fixture unchanged UI to ready and two frames",
            "cachedReturn": "fixture unchanged UI with iframe identity check",
            "timer": "unchanged real UI timer",
            "browserCache": "fresh context per repetition",
        }
        sequence = [
            {
                "kind": kind,
                "operation": "cold-entry" if index == 0 else "first-page-entry",
            }
            for index, kind in enumerate(kinds)
        ]
        sequence += [
            {"kind": kind, "operation": "cached-return", "fromKind": kinds[index - 1]}
            for index, kind in enumerate(kinds)
        ]
        self.before.update(
            batch="synthetic original navigation baseline",
            startedAt="original start",
            artifact={"path": "retained original fixture", "bytes": 123},
            methodology=method,
            summaries=[],
        )
        self.before["counts"]["runs"] = 240
        self.after = deepcopy(self.before)
        self.after.update(
            batch="synthetic navigation retry",
            runs=[],
            preparations=[],
            navigationTrace=[],
            navigationExecution={"contexts": []},
        )
        self.navigation_groups = []
        for protocol in ("file", "http"):
            for profile in ("vanilla", "modded", "modded_susan"):
                context = {
                    "protocol": protocol,
                    "viewport": "1366x768",
                    "profile": profile,
                }
                steps = [
                    {
                        **step,
                        "measured": (step["kind"] == "fish" and profile != "vanilla")
                        or (include_animals and step["kind"] == "animals"),
                    }
                    for step in sequence
                ]
                for step in sequence:
                    group = {
                        **context,
                        "kind": step["kind"],
                        "operation": step["operation"],
                        "samples": 5,
                        "medianMilliseconds": 100,
                        "maxMilliseconds": 200,
                        "minMilliseconds": 80,
                    }
                    self.before["summaries"].append(group)
                    if (profile != "vanilla" and step["kind"] == "fish") or (
                        include_animals and step["kind"] == "animals"
                    ):
                        self.after["summaries"].append(deepcopy(group))
                        self.navigation_groups.append(
                            {field: group[field] for field in self.policy["groupBy"]}
                        )
                if not any(step["measured"] for step in steps):
                    continue
                self.after["navigationExecution"]["contexts"].append(
                    {**context, "sequence": steps}
                )
                for repetition in range(1, 6):
                    for step in steps:
                        identity = {
                            **context,
                            **{
                                key: value
                                for key, value in step.items()
                                if key != "measured"
                            },
                            "repetition": repetition,
                        }
                        self.after["navigationTrace"].append(
                            {**identity, "measured": step["measured"]}
                        )
                        row = {
                            **identity,
                            "status": "passed",
                            "activeKind": step["kind"],
                            "observedViewport": {
                                "width": 1366,
                                "height": 768,
                                "devicePixelRatio": 1,
                                "visualScale": 1,
                            },
                        }
                        if step["operation"] == "cached-return":
                            row["cachedFrameIdentityVerified"] = True
                        if step["measured"]:
                            self.after["runs"].append(
                                {
                                    **row,
                                    "milliseconds": [80, 90, 100, 160, 200][
                                        repetition - 1
                                    ],
                                }
                            )
                        else:
                            self.after["preparations"].append(row)
        self.after["methodology"]["selectedMeasureGroups"] = deepcopy(
            self.navigation_groups
        )
        self.after["counts"].update(
            runs=len(self.after["runs"]),
            preparations=len(self.after["preparations"]),
            preparationsFailed=0,
        )

    def navigation_superset_fixture(self):
        self.navigation_fixture(include_animals=True)
        self.after["methodology"]["frameAccess"] = (
            "fixture real Frame by primitive ID without iframe preview"
        )
        self.before = deepcopy(self.after)
        self.before["batch"] = "synthetic corrected twenty-group before"
        self.navigation_groups = [
            row
            for row in self.navigation_groups
            if row["kind"] == "fish"
            and row["operation"] == "first-page-entry"
            and (row["protocol"], row["profile"]) != ("file", "modded")
        ]
        dimensions = self.policy["groupBy"]

        def key(row):
            return tuple(row[field] for field in dimensions)

        requested = {key(row) for row in self.navigation_groups}
        source_rows = {
            (*key(row), row["repetition"]): row
            for row in self.before["runs"] + self.before["preparations"]
        }
        self.after.update(
            runs=[],
            preparations=[],
            navigationTrace=[],
            navigationExecution={"contexts": []},
        )
        for context in self.before["navigationExecution"]["contexts"]:
            identity = {
                field: context[field] for field in ("protocol", "viewport", "profile")
            }
            steps = [
                {**step, "measured": key({**identity, **step}) in requested}
                for step in context["sequence"]
            ]
            if not any(step["measured"] for step in steps):
                continue
            self.after["navigationExecution"]["contexts"].append(
                {**identity, "sequence": steps}
            )
            for repetition in range(1, 6):
                for step in steps:
                    trace = {
                        **identity,
                        **{
                            field: value
                            for field, value in step.items()
                            if field != "measured"
                        },
                        "repetition": repetition,
                        "measured": step["measured"],
                    }
                    self.after["navigationTrace"].append(trace)
                    row = deepcopy(source_rows[(*key(trace), repetition)])
                    if step["measured"]:
                        self.after["runs"].append(row)
                    else:
                        row.pop("milliseconds", None)
                        self.after["preparations"].append(row)
        self.after["methodology"]["selectedMeasureGroups"] = deepcopy(
            self.navigation_groups
        )
        self.after["summaries"] = [
            deepcopy(group)
            for group in self.before["summaries"]
            if key(group) in requested
        ]
        self.after["counts"].update(runs=15, preparations=105, preparationsFailed=0)

    def test_navigation_twenty_group_reference_projects_exact_three_after_full_validation(
        self,
    ):
        self.navigation_superset_fixture()
        original = deepcopy(self.before)
        result = self.compare(True)
        self.assertEqual(result["counts"], {"groups": 3, "samples": 15, "exceeded": 0})
        projection = result["navigationProjection"]
        self.assertTrue(projection["baselineScopeValid"])
        self.assertTrue(projection["candidateScopeValid"])
        self.assertEqual(projection["baselineSourceGroups"], 20)
        self.assertEqual(len(projection["baselineMeasuredSelection"]), 20)
        self.assertEqual(projection["baselineProjectedGroups"], 3)
        self.assertEqual(projection["baselineIdentity"]["counts"]["runs"], 100)
        self.assertEqual(projection["baselineIdentity"]["counts"]["preparations"], 140)
        self.assertEqual(
            json.loads((self.base / "baseline.json").read_text("utf8")), original
        )
        self.assertEqual(result["groups"][0]["medianLimitMs"], 150)
        self.assertEqual(result["groups"][0]["maximumLimitMs"], 300)

    def test_navigation_projection_validates_all_unselected_reference_records(self):
        for change in (
            "missing-preparation",
            "trace-order",
            "unselected-time",
            "unselected-summary",
            "cached-identity",
            "changed-method",
            "missing-source-selection",
            "extra-candidate-groups",
        ):
            with self.subTest(change=change):
                self.navigation_superset_fixture()
                if change == "missing-preparation":
                    self.before["preparations"].pop()
                elif change == "trace-order":
                    self.before["navigationTrace"].reverse()
                elif change == "unselected-time":
                    next(
                        row for row in self.before["runs"] if row["kind"] == "animals"
                    )["milliseconds"] = 999
                elif change == "unselected-summary":
                    next(
                        row
                        for row in self.before["summaries"]
                        if row["kind"] == "animals"
                    )["medianMilliseconds"] = 101
                elif change == "cached-identity":
                    next(
                        row
                        for row in self.before["runs"]
                        if row["kind"] == "animals"
                        and row["operation"] == "cached-return"
                    )["cachedFrameIdentityVerified"] = False
                elif change == "changed-method":
                    self.before["methodology"]["frameAccess"] = "iframe preview method"
                elif change == "missing-source-selection":
                    self.before["methodology"]["selectedMeasureGroups"].pop()
                else:
                    self.after = deepcopy(self.before)
                self.assertFalse(self.compare(False)["sameMethodology"])

    def test_navigation_projection_cannot_request_an_unmeasured_reference_group(self):
        self.navigation_superset_fixture()
        self.navigation_groups.append(
            {
                "protocol": "file",
                "viewport": "1366x768",
                "profile": "vanilla",
                "kind": "fish",
                "operation": "first-page-entry",
            }
        )
        result = self.compare(False)
        self.assertFalse(result["navigationProjection"]["baselineScopeValid"])

    def test_navigation_exact_groups_preserve_intact_baseline_and_budget(self):
        self.navigation_fixture()
        original = deepcopy(self.before)
        self.navigation_groups.reverse()  # CLI order cannot change execution order.
        result = self.compare(True)
        self.assertEqual(result["counts"], {"groups": 8, "samples": 40, "exceeded": 0})
        projection = result["navigationProjection"]
        self.assertTrue(projection["baselineScopeValid"])
        self.assertTrue(projection["candidateScopeValid"])
        self.assertEqual(projection["baselineSourceGroups"], 48)
        self.assertEqual(projection["baselineProjectedGroups"], 8)
        self.assertEqual(projection["baselineIdentity"]["counts"]["runs"], 240)
        self.assertEqual(
            json.loads((self.base / "baseline.json").read_text("utf8")), original
        )
        self.assertEqual(result["groups"][0]["medianLimitMs"], 150)
        self.assertEqual(result["groups"][0]["maximumLimitMs"], 300)

    def test_navigation_projection_requires_explicit_scope(self):
        self.navigation_fixture()
        self.navigation_groups = None
        self.assertFalse(self.compare(False)["sameMethodology"])

    def test_navigation_selector_rejects_non_identity_json(self):
        for value in ({}, [], ["fish"], [None], [{"protocol": "file"}]):
            with self.subTest(value=value):
                self.navigation_fixture()
                self.navigation_groups = value
                self.assertFalse(self.compare(False)["sameMethodology"])

    def test_corrected_navigation_equal_eight_group_methods_are_comparable(self):
        self.navigation_fixture()
        self.after["methodology"]["frameAccess"] = (
            "fixture real Frame by primitive ID without iframe preview"
        )
        self.before = deepcopy(self.after)
        self.before["batch"] = "synthetic corrected eight-group before"
        result = self.compare(True)
        self.assertEqual(result["counts"], {"groups": 8, "samples": 40, "exceeded": 0})
        self.assertEqual(result["navigationProjection"]["baselineSourceGroups"], 8)
        self.assertEqual(
            result["navigationProjection"]["baselineIdentity"]["counts"][
                "preparations"
            ],
            120,
        )

    def test_corrected_navigation_cannot_mix_frame_access_or_hide_baseline_preparation(
        self,
    ):
        for change in (
            "missing-before-method",
            "different-method",
            "missing-before-preparation",
            "reordered-before-trace",
            "timed-before-preparation",
            "before-cached-identity",
        ):
            with self.subTest(change=change):
                self.navigation_fixture()
                self.after["methodology"]["frameAccess"] = (
                    "fixture real Frame by primitive ID without iframe preview"
                )
                self.before = deepcopy(self.after)
                if change == "missing-before-method":
                    del self.before["methodology"]["frameAccess"]
                elif change == "different-method":
                    self.before["methodology"]["frameAccess"] = (
                        "iframe ElementHandle preview"
                    )
                elif change == "missing-before-preparation":
                    self.before["preparations"].pop()
                elif change == "reordered-before-trace":
                    self.before["navigationTrace"].reverse()
                elif change == "timed-before-preparation":
                    self.before["preparations"][0]["milliseconds"] = 1
                else:
                    next(
                        row
                        for row in self.before["preparations"]
                        if row["operation"] == "cached-return"
                    )["cachedFrameIdentityVerified"] = False
                self.assertFalse(self.compare(False)["sameMethodology"])

    def test_default_comparison_also_rejects_different_frame_access(self):
        self.after["methodology"]["frameAccess"] = "fixture corrected real Frame access"
        self.assertFalse(self.compare(False)["sameMethodology"])
        self.before["methodology"]["frameAccess"] = self.after["methodology"][
            "frameAccess"
        ]
        self.assertTrue(self.compare(True)["sameMethodology"])

    def test_navigation_rejects_changed_method_and_incomplete_preparation(self):
        changes = (
            "timer",
            "condition",
            "kinds-order",
            "missing-group",
            "missing-run",
            "duplicate-run",
            "wrong-repetition",
            "failed-run",
            "timing",
            "summary",
            "scope-order",
            "extra-scope-field",
            "duplicate-scope",
            "missing-preparation",
            "preparation-order",
            "timed-preparation",
            "failed-preparation",
            "wrong-preparation-page",
            "scaled-preparation",
            "cached-identity",
            "wrong-cached-origin",
            "missing-trace",
            "trace-order",
            "execution-order",
            "preparation-count",
            "profile",
            "diagnostic",
            "repetitions",
            "environment",
        )
        for change in changes:
            with self.subTest(change=change):
                self.navigation_fixture()
                if change == "timer":
                    self.after["methodology"]["timer"] = "changed"
                elif change == "condition":
                    self.after["methodology"]["conditionState"] = (
                        "other professions or Susan default"
                    )
                elif change == "kinds-order":
                    self.after["methodology"]["selectedKinds"].reverse()
                elif change == "missing-group":
                    self.after["summaries"].pop()
                elif change == "missing-run":
                    self.after["runs"].pop()
                elif change == "duplicate-run":
                    self.after["runs"][1] = deepcopy(self.after["runs"][0])
                elif change == "wrong-repetition":
                    self.after["runs"][0]["repetition"] = 2
                elif change == "failed-run":
                    self.after["runs"][0]["status"] = "failed"
                elif change == "timing":
                    self.after["runs"][0]["milliseconds"] = None
                elif change == "summary":
                    self.after["summaries"][0]["medianMilliseconds"] = 1
                elif change == "scope-order":
                    self.after["methodology"]["selectedMeasureGroups"].reverse()
                elif change == "extra-scope-field":
                    self.navigation_groups[0]["extra"] = "ignored"
                elif change == "duplicate-scope":
                    self.navigation_groups.append(deepcopy(self.navigation_groups[0]))
                elif change == "missing-preparation":
                    self.after["preparations"].pop()
                elif change == "preparation-order":
                    self.after["preparations"].reverse()
                elif change == "timed-preparation":
                    self.after["preparations"][0]["milliseconds"] = 1
                elif change == "failed-preparation":
                    self.after["preparations"][0]["status"] = "failed"
                elif change == "wrong-preparation-page":
                    self.after["preparations"][0]["activeKind"] = "fish"
                elif change == "scaled-preparation":
                    self.after["preparations"][0]["observedViewport"]["visualScale"] = 2
                elif change == "cached-identity":
                    next(
                        row
                        for row in self.after["preparations"]
                        if row["operation"] == "cached-return"
                    )["cachedFrameIdentityVerified"] = False
                elif change == "wrong-cached-origin":
                    next(
                        row
                        for row in self.after["runs"]
                        if row["operation"] == "cached-return"
                    )["fromKind"] = "animals"
                elif change == "missing-trace":
                    del self.after["navigationTrace"]
                elif change == "trace-order":
                    self.after["navigationTrace"].reverse()
                elif change == "execution-order":
                    self.after["navigationExecution"]["contexts"][0][
                        "sequence"
                    ].reverse()
                elif change == "preparation-count":
                    self.after["counts"]["preparations"] = 119
                elif change == "profile":
                    self.after["runs"][0]["profile"] = "vanilla"
                elif change == "diagnostic":
                    self.after["methodology"]["diagnosticOnly"] = True
                elif change == "repetitions":
                    self.after["methodology"]["repetitions"] = 1
                else:
                    self.after["environment"]["chrome"] = "different"
                self.compare(False)


if __name__ == "__main__":
    unittest.main()
