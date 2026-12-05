"""Compare completed Chrome operation measurements with the recorded budget.

Maintenance layer: complete run records or retained group summaries in, a
comparison record out. No product imports, file fingerprints, source overlays,
browser launch or baseline rewriting.
"""

import argparse
import json
import math
from copy import deepcopy
from pathlib import Path

INTERACTION_OPERATIONS = (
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
)


def operation_ids(value):
    values = value.split(",")
    known = [identity for identity, _ in INTERACTION_OPERATIONS]
    if (
        not values
        or len(values) != len(set(values))
        or any(value not in known for value in values)
    ):
        raise argparse.ArgumentTypeError(
            "Provide nonempty, distinct registered interaction IDs"
        )
    return [identity for identity in known if identity in values]


def interaction_scope(measurement, requested, *, candidate):
    "Validate exact fixed scope before comparing a projection; never rewrite a measurement."
    method = measurement["methodology"]
    selected = method.get("selection", {})
    all_ids = [identity for identity, _ in INTERACTION_OPERATIONS]
    measured = selected.get("operationIds", all_ids)
    fixed = {
        "diagnosticOnly": False,
        "protocols": ["file", "http"],
        "profiles": ["vanilla", "modded", "modded_susan"],
        "viewport": {"width": 1366, "height": 768},
        "repetitions": 5,
    }
    expected_selection = {
        **fixed,
        **({"operationIds": requested} if "operationIds" in selected else {}),
    }
    declarations = method.get("operations", [])
    valid = (
        selected == expected_selection
        and method.get("diagnosticOnly") is False
        and method.get("repetitions") == 5
        and measured in (all_ids, requested)
        and (not candidate or measured == requested and "operationIds" in selected)
        and [(op.get("id"), op.get("kind")) for op in declarations]
        == list(INTERACTION_OPERATIONS)
        and all(
            set(op) == {"id", "kind", "start", "completion", "stableIds"}
            and all(isinstance(op[field], str) and op[field] for field in op)
            for op in declarations
        )
    )
    expected = {
        (protocol, "1366x768", profile, kind, identity)
        for protocol in fixed["protocols"]
        for profile in fixed["profiles"]
        for identity, kind in INTERACTION_OPERATIONS
        if identity in measured
    }
    dimensions = ("protocol", "viewport", "profile", "kind", "operation")

    def identity(row):
        return tuple(row.get(field) for field in dimensions)

    groups = measurement["summaries"]
    valid = (
        valid
        and len(groups) == len(expected)
        and {identity(row) for row in groups} == expected
    )
    valid = valid and all(
        type(row.get("samples")) is int and row["samples"] == 5 for row in groups
    )
    last = max(
        (all_ids.index(value) for value in measured if value in all_ids), default=-1
    )
    sequence = [
        {"operation": value, "measured": value in measured}
        for value in all_ids[: last + 1]
    ]
    preparation_ids = [step["operation"] for step in sequence if not step["measured"]]
    if "operationIds" in selected:
        valid = valid and measurement.get("operationExecution") == {
            "measuredOperations": requested,
            "sequence": sequence,
        }
        valid = (
            valid
            and measurement["counts"].get("preparations") == len(preparation_ids) * 30
        )
        valid = (
            valid
            and type(measurement["counts"].get("preparationsFailed")) is int
            and measurement["counts"]["preparationsFailed"] == 0
        )
    if "runs" in measurement:
        expected_runs, expected_preparations = [], []
        kinds = dict(INTERACTION_OPERATIONS)
        for protocol in fixed["protocols"]:
            for profile in fixed["profiles"]:
                for repetition in range(1, 6):
                    for step in sequence:
                        value = (
                            protocol,
                            "1366x768",
                            profile,
                            kinds[step["operation"]],
                            step["operation"],
                            repetition,
                        )
                        (
                            expected_runs if step["measured"] else expected_preparations
                        ).append(value)
        valid = (
            valid
            and [(*identity(row), row.get("repetition")) for row in measurement["runs"]]
            == expected_runs
        )
        valid = valid and all(
            row.get("status") == "passed"
            and type(row.get("milliseconds")) in (int, float)
            and math.isfinite(row["milliseconds"])
            and row["milliseconds"] > 0
            for row in measurement["runs"]
        )
        if valid:
            for group in groups:
                times = sorted(
                    row["milliseconds"]
                    for row in measurement["runs"]
                    if identity(row) == identity(group)
                )
                valid = (
                    valid
                    and len(times) == 5
                    and group["medianMilliseconds"] == times[2]
                    and group["maxMilliseconds"] == times[4]
                )
                if "minMilliseconds" in group:
                    valid = valid and group["minMilliseconds"] == times[0]
        preparations = measurement.get("preparations", [])
        valid = (
            valid
            and [(*identity(row), row.get("repetition")) for row in preparations]
            == expected_preparations
        )
        valid = valid and all(
            row.get("status") == "passed" and "milliseconds" not in row
            for row in preparations
        )
    normalized = deepcopy(method)
    normalized.get("selection", {}).pop("operationIds", None)
    return valid, normalized


def navigation_scope(measurement, requested, *, candidate):
    """Prove an exact navigation projection with the original full preparation sequence."""
    method = measurement["methodology"]
    normalized = deepcopy(method)
    normalized.pop("selectedMeasureGroups", None)
    dimensions = ("protocol", "viewport", "profile", "kind", "operation")

    def identity(row):
        return tuple(row.get(field) for field in dimensions)

    try:
        protocols, viewports, kinds = (
            method[field]
            for field in ("selectedProtocols", "selectedViewports", "selectedKinds")
        )

        def known(values, allowed):
            return (
                isinstance(values, list)
                and bool(values)
                and len(values) == len(set(values))
                and set(values) <= set(allowed)
            )

        valid = (
            known(protocols, ("file", "http"))
            and known(viewports, ("1366x768", "1920x1080"))
            and known(kinds, ("planting", "processing", "fish", "animals", "cooking"))
            and len(kinds) >= 2
            and method["coldKind"] == kinds[0]
            and type(method["repetitions"]) is int
            and method["repetitions"] == 5
            and method["diagnosticOnly"] is False
            and method["functionalFlowsEnabled"] is False
            and method["conditionState"]
            == (
                "current global schema; farming 1/4; other skills empty; Susan "
                "follows declared scenario"
            )
        )
        if not valid:
            return False, normalized, []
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
        contexts = [
            {"protocol": protocol, "viewport": viewport, "profile": profile}
            for protocol in protocols
            for viewport in viewports
            for profile in ("vanilla", "modded", "modded_susan")
        ]
        all_groups = [
            {**context, "kind": step["kind"], "operation": step["operation"]}
            for context in contexts
            for step in sequence
        ]
        allowed = {identity(group) for group in all_groups}
        if not (
            isinstance(requested, list)
            and bool(requested)
            and all(
                isinstance(group, dict)
                and set(group) == set(dimensions)
                and all(isinstance(group[field], str) for field in dimensions)
                for group in requested
            )
        ):
            return False, normalized, []
        requested_keys = {identity(group) for group in requested}
        valid = (
            valid
            and len(requested_keys) == len(requested)
            and requested_keys <= allowed
        )
        canonical = [group for group in all_groups if identity(group) in requested_keys]
        selected = method.get("selectedMeasureGroups")
        scoped = candidate or "selectedMeasureGroups" in method
        measured_keys = allowed
        if scoped:
            if not (
                isinstance(selected, list)
                and bool(selected)
                and all(
                    isinstance(group, dict)
                    and set(group) == set(dimensions)
                    and all(isinstance(group[field], str) for field in dimensions)
                    for group in selected
                )
            ):
                return False, normalized, canonical
            measured_keys = {identity(group) for group in selected}
            source_canonical = [
                group for group in all_groups if identity(group) in measured_keys
            ]
            valid = (
                valid
                and len(measured_keys) == len(selected)
                and measured_keys <= allowed
                and selected == source_canonical
            )
            # The reference is validated in its complete actually measured scope;
            # only the final comparison projects it to the explicit requested IDs.
            valid = valid and (
                measured_keys == requested_keys
                if candidate
                else requested_keys <= measured_keys
            )
        expected_groups = measured_keys
        groups = measurement["summaries"]
        valid = (
            valid
            and len(groups) == len(expected_groups)
            and {identity(row) for row in groups} == expected_groups
        )
        valid = valid and all(
            type(row.get("samples")) is int and row["samples"] == 5 for row in groups
        )
        expected_runs, expected_preparations, trace, execution = [], [], [], []
        for context in contexts:
            steps = [
                {**step, "measured": identity({**context, **step}) in measured_keys}
                for step in sequence
            ]
            if scoped and not any(step["measured"] for step in steps):
                continue
            execution.append({**context, "sequence": steps})
            for repetition in range(1, 6):
                for step in steps:
                    row = {
                        **context,
                        **{
                            field: value
                            for field, value in step.items()
                            if field != "measured"
                        },
                        "repetition": repetition,
                    }
                    (
                        expected_runs if step["measured"] else expected_preparations
                    ).append(row)
                    trace.append({**row, "measured": step["measured"]})

        def sample_identity(row):
            return {
                **{field: row.get(field) for field in dimensions},
                "repetition": row.get("repetition"),
                **({"fromKind": row["fromKind"]} if "fromKind" in row else {}),
            }

        runs = measurement.get("runs")
        if scoped or runs is not None:
            valid = (
                valid
                and isinstance(runs, list)
                and [sample_identity(row) for row in runs] == expected_runs
            )
            for row in runs or []:
                observed = row.get("observedViewport", {})
                valid = valid and (
                    type(row.get("milliseconds")) in (int, float)
                    and math.isfinite(row["milliseconds"])
                    and row["milliseconds"] > 0
                    and row.get("activeKind") == row.get("kind")
                    and f"{observed.get('width')}x{observed.get('height')}"
                    == row.get("viewport")
                    and observed.get("devicePixelRatio") == 1
                    and observed.get("visualScale") == 1
                )
            if valid:
                for group in groups:
                    times = sorted(
                        row["milliseconds"]
                        for row in runs
                        if identity(row) == identity(group)
                    )
                    valid = (
                        valid
                        and len(times) == 5
                        and group["medianMilliseconds"] == times[2]
                        and group["maxMilliseconds"] == times[4]
                    )
                    if "minMilliseconds" in group:
                        valid = valid and group["minMilliseconds"] == times[0]
        if scoped:
            preparations = measurement.get("preparations", [])
            valid = valid and measurement.get("navigationExecution") == {
                "contexts": execution
            }
            valid = valid and measurement.get("navigationTrace") == trace
            valid = (
                valid
                and [sample_identity(row) for row in preparations]
                == expected_preparations
            )
            valid = valid and measurement["counts"].get("preparations") == len(
                expected_preparations
            )
            valid = (
                valid
                and type(measurement["counts"].get("preparationsFailed")) is int
                and measurement["counts"]["preparationsFailed"] == 0
            )
            for row in (runs or []) + preparations:
                observed = row.get("observedViewport", {})
                valid = valid and (
                    row.get("status") == "passed"
                    and row.get("activeKind") == row.get("kind")
                    and f"{observed.get('width')}x{observed.get('height')}"
                    == row.get("viewport")
                    and observed.get("devicePixelRatio") == 1
                    and observed.get("visualScale") == 1
                    and (
                        row.get("operation") != "cached-return"
                        or row.get("cachedFrameIdentityVerified") is True
                    )
                )
            valid = valid and all("milliseconds" not in row for row in preparations)
        return bool(valid), normalized, canonical
    except (KeyError, TypeError, ValueError):
        return False, normalized, []


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("baseline", "candidate", "policy", "output"):
        parser.add_argument("--" + name, type=Path, required=True)
    scope = parser.add_mutually_exclusive_group()
    scope.add_argument(
        "--operations",
        type=operation_ids,
        help="Explicit interaction subset, projected from the intact original measurement",
    )
    scope.add_argument(
        "--measure-groups",
        type=Path,
        help="Explicit navigation identity JSON array; proves all original untimed setup steps",
    )
    args = parser.parse_args()

    def load(path):
        return json.loads(path.read_text("utf-8-sig"))

    baseline, candidate, policy = (
        load(args.baseline),
        load(args.candidate),
        load(args.policy),
    )
    # These formulas are the existing investigation thresholds, not a new
    # acceptance standard chosen after looking at this candidate's timings.
    assert (
        policy["medianLimit"] == "baseline median + max(50 ms, 25% of baseline median)"
    )
    assert (
        policy["maximumLimit"]
        == "baseline maximum + max(100 ms, 50% of baseline maximum)"
    )
    fields = sorted(baseline["environment"].keys() | candidate["environment"].keys())
    dimensions = policy["groupBy"]

    def key(group):
        return tuple(group[field] for field in dimensions)

    old = {key(group): group for group in baseline["summaries"]}
    new = {key(group): group for group in candidate["summaries"]}
    assert len(old) == len(baseline["summaries"]) and len(new) == len(
        candidate["summaries"]
    )

    def measurement_validity(measurement, groups):
        sample_types_valid = all(
            type(group["samples"]) is int for group in groups.values()
        )
        sample_count = sum(
            group["samples"]
            for group in groups.values()
            if type(group["samples"]) is int
        )
        counts = measurement["counts"]
        raw_counts_match = True
        if "runs" in measurement:
            runs = measurement["runs"]
            raw_counts_match = isinstance(runs, list) and len(runs) == sample_count
            if raw_counts_match:
                raw_counts = {}
                for run in runs:
                    identity = key(run)
                    raw_counts[identity] = raw_counts.get(identity, 0) + 1
                raw_counts_match = raw_counts == {
                    identity: group["samples"] for identity, group in groups.items()
                }

        def finite(value):
            return type(value) in (int, float) and math.isfinite(value) and value > 0

        return {
            "completed": isinstance(measurement.get("finishedAt"), str)
            and bool(measurement["finishedAt"].strip()),
            "errorFree": all(
                type(counts[field]) is int and counts[field] == 0
                for field in (
                    "checksFailed",
                    "pageErrors",
                    "consoleErrors",
                    "failedRequests",
                )
            ),
            "nonemptyGroups": bool(groups),
            "minimumSamplesMet": sample_types_valid
            and all(
                group["samples"] >= policy["minimumSamples"]
                for group in groups.values()
            ),
            "summaryCountsMatch": sample_types_valid
            and type(counts["runs"]) is int
            and counts["runs"] == sample_count,
            "rawCountsMatch": raw_counts_match,
            "finiteTimings": all(
                all(
                    finite(group.get(field))
                    for field in ("medianMilliseconds", "maxMilliseconds")
                )
                for group in groups.values()
            ),
            "noFailedSamples": all(
                type(group.get("failedSamples", 0)) is int
                and group.get("failedSamples", 0) == 0
                for group in groups.values()
            ),
            "samples": sample_count,
        }

    validity = {
        "baseline": measurement_validity(baseline, old),
        "candidate": measurement_validity(candidate, new),
    }
    valid_fields = (
        "completed",
        "errorFree",
        "nonemptyGroups",
        "minimumSamplesMet",
        "summaryCountsMatch",
        "rawCountsMatch",
        "finiteTimings",
        "noFailedSamples",
    )
    same_methodology = baseline["methodology"] == candidate["methodology"] and all(
        "operationIds" not in value["methodology"].get("selection", {})
        and "selectedMeasureGroups" not in value["methodology"]
        for value in (baseline, candidate)
    )
    projection = None
    if args.operations:
        assert dimensions == ["protocol", "viewport", "profile", "kind", "operation"], (
            "Interaction projection requires the exact operation dimensions"
        )
        assert policy["minimumSamples"] == 5, (
            "Interaction projection retains five repetitions"
        )
        baseline_scope, before_method = interaction_scope(
            baseline, args.operations, candidate=False
        )
        candidate_scope, after_method = interaction_scope(
            candidate, args.operations, candidate=True
        )
        same_methodology = (
            baseline_scope and candidate_scope and before_method == after_method
        )
        projection = {
            "operationIds": args.operations,
            "baselineScopeValid": baseline_scope,
            "candidateScopeValid": candidate_scope,
            "baselineIdentity": {
                field: baseline.get(field)
                for field in ("batch", "startedAt", "finishedAt", "artifact", "counts")
            },
            "baselineSourceGroups": len(old),
            "candidateSourceGroups": len(new),
            "methodologyComparison": (
                "Only the validated selection.operationIds is projected; "
                "complete operation contracts, order, fixed context preparation "
                "and every other methodology field must match. Original files "
                "and counts remain unchanged."
            ),
        }
        old = {
            identity: group
            for identity, group in old.items()
            if group["operation"] in args.operations
        }
        projection["baselineProjectedGroups"] = len(old)
    if args.measure_groups:
        assert dimensions == ["protocol", "viewport", "profile", "kind", "operation"], (
            "Navigation projection requires exact identity dimensions"
        )
        assert policy["minimumSamples"] == 5, (
            "Navigation projection retains five repetitions"
        )
        requested = load(args.measure_groups)
        baseline_scope, before_method, selected = navigation_scope(
            baseline, requested, candidate=False
        )
        candidate_scope, after_method, after_selected = navigation_scope(
            candidate, requested, candidate=True
        )
        same_methodology = (
            baseline_scope
            and candidate_scope
            and before_method == after_method
            and selected == after_selected
        )
        projection = {
            "measureGroups": selected,
            "baselineScopeValid": baseline_scope,
            "candidateScopeValid": candidate_scope,
            "baselineIdentity": {
                field: baseline.get(field)
                for field in ("batch", "startedAt", "finishedAt", "artifact", "counts")
            },
            "baselineSourceGroups": len(old),
            "candidateSourceGroups": len(new),
            "baselineMeasuredSelection": baseline["methodology"].get(
                "selectedMeasureGroups"
            ),
            "methodologyComparison": (
                "The complete actually measured baseline scope is validated "
                "before projection to the exact requested IDs; the candidate "
                "measures exactly those IDs. Each side retains its full original "
                "page order, scenario fixtures, every context preparation, "
                "cached frame identity, five repetitions and all timing "
                "contracts. All other methodology fields and original "
                "files/counts remain unchanged."
            ),
        }
        selected_keys = {key(group) for group in selected}
        old = {
            identity: group
            for identity, group in old.items()
            if identity in selected_keys
        }
        projection["baselineProjectedGroups"] = len(old)
    report = {
        "baseline": str(args.baseline.resolve()),
        "candidate": str(args.candidate.resolve()),
        "policy": str(args.policy.resolve()),
        "environmentFieldsCompared": fields,
        "sameEnvironment": baseline["environment"] == candidate["environment"],
        "sameMethodology": same_methodology,
        "diagnosticData": bool(
            baseline["methodology"].get("diagnosticOnly")
            or candidate["methodology"].get("diagnosticOnly")
        ),
        "sameGroups": old.keys() == new.keys(),
        "completed": all(value["completed"] for value in validity.values()),
        "measurementValidity": validity,
        "measurementCondition": (
            "Separate performance-only run after all project "
            "build/model/functional tests ended; no concurrent project tests "
            "or builds."
        ),
        "conditionState": candidate["methodology"].get("conditionState"),
        "groups": [],
        "passed": False,
    }
    if projection is not None:
        report[
            "navigationProjection" if args.measure_groups else "operationProjection"
        ] = projection
    for identity in sorted(old.keys() & new.keys()):
        before, after = old[identity], new[identity]
        valid_timings = all(
            type(group.get(field)) in (int, float)
            and math.isfinite(group[field])
            and group[field] > 0
            for group in (before, after)
            for field in ("medianMilliseconds", "maxMilliseconds")
        )
        median_limit = (
            before["medianMilliseconds"] + max(50, 0.25 * before["medianMilliseconds"])
            if valid_timings
            else None
        )
        maximum_limit = (
            before["maxMilliseconds"] + max(100, 0.5 * before["maxMilliseconds"])
            if valid_timings
            else None
        )
        report["groups"].append(
            {
                **{field: after[field] for field in dimensions},
                "samples": after["samples"],
                "baselineMedianMs": before["medianMilliseconds"],
                "candidateMedianMs": after["medianMilliseconds"],
                "medianLimitMs": median_limit,
                "baselineMaximumMs": before["maxMilliseconds"],
                "candidateMaximumMs": after["maxMilliseconds"],
                "maximumLimitMs": maximum_limit,
                "passed": valid_timings
                and type(before["samples"]) is int
                and type(after["samples"]) is int
                and before["samples"] >= policy["minimumSamples"]
                and after["samples"] >= policy["minimumSamples"]
                and after["medianMilliseconds"] <= median_limit
                and after["maxMilliseconds"] <= maximum_limit,
            }
        )
    sample_count = validity["candidate"]["samples"]
    report["counts"] = {
        "groups": len(new),
        "samples": sample_count,
        "exceeded": sum(not group["passed"] for group in report["groups"]),
    }
    report["passed"] = (
        report["sameEnvironment"]
        and report["sameMethodology"]
        and not report["diagnosticData"]
        and report["sameGroups"]
        and report["completed"]
        and all(value[field] for value in validity.values() for field in valid_fields)
        and all(group["passed"] for group in report["groups"])
    )
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", "utf8"
    )
    print(
        json.dumps(
            {
                "passed": report["passed"],
                **report["counts"],
                "sameEnvironment": report["sameEnvironment"],
            }
        )
    )
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
