"""Check explicit same-batch crop inputs, candidate pages and standalone reports.

This entry checks actual same-batch integration and exercises the public
current processing references with actual candidate data. It does not inject source into
the candidate, compute a second business model, or write file hashes.
"""
import argparse
from decimal import Decimal, ROUND_HALF_UP
import html
import json
from pathlib import Path
import re
import sys

WORK = Path(__file__).resolve().parents[2]
sys.dont_write_bytecode = True
sys.path.insert(0, str(WORK / 'pipeline/src'))
sys.path.insert(0, str(WORK / "tests/helpers"))
from stardew_guide.build.handbook_payload import unpack_profiles
from processing_records import defer_route_rows, expand_route_rows, read_records, verify_roundtrip

SCENARIOS = ('vanilla', 'modded')
REPORTS = {'planting': '星露谷Mod收益全表.html', 'processing': '星露谷四季加工优先级.html',
           'fish': '星露谷Mod鱼类价格.html'}
MODES = {'none', 'nonartisan', 'artisan', 'rancher'}


def json_block(page, identifier):
    matches = re.findall(r'<script\b[^>]*id="' + re.escape(identifier) + r'"[^>]*>(.*?)</script>', page, re.S)
    if len(matches) != 1:
        raise ValueError('Expected one JSON block: ' + identifier)
    return json.loads(matches[0])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('candidate', 'build-root', 'reports-root'):
        parser.add_argument('--' + name, type=Path, required=True)
    args = parser.parse_args()
    candidate, build_root, reports_root = (path.resolve() for path in
                                          (args.candidate, args.build_root, args.reports_root))
    if not candidate.is_file():
        raise FileNotFoundError(candidate)
    identity = {'candidate': str(candidate), 'buildRoot': str(build_root), 'reportsRoot': str(reports_root),
                'mode': 'actual generated candidate and same-batch inputs; no source substitution'}
    raw = candidate.read_text('utf8')
    profiles = unpack_profiles(json_block(raw, 'app-payload'), raw)
    assert set(profiles) == set(SCENARIOS)
    report = {**identity, 'malformedReferences': 'Separate registered processing-records prerequisite; not rerun here',
              'processingPacking': {}, 'cropSemantics': {}, 'standaloneReportChecks': [],
              'independentRules': 'Separate explicit run_checks prerequisites; this entry does not execute or claim them'}
    for name, profile in profiles.items():
        same_batch = json.loads((build_root / name / 'work/profile-bundle.json').read_text('utf8'))
        assert profile == {key:value for key,value in same_batch.items() if key != 'assemblies'}, name + ': candidate differs from declared same-batch profile bundle'
        for kind, filename in REPORTS.items():
            standalone = reports_root / name / filename
            generated = build_root / name / 'outputs' / filename
            assert standalone.read_bytes() == generated.read_bytes(), str(standalone) + ': differs from same-batch report'
            report['standaloneReportChecks'].append({'profile': name, 'kind': kind, 'file': str(standalone), 'passed': True})
        page = profile['pages']['processing']
        repacked = defer_route_rows(page)
        counts = verify_roundtrip(page, repacked)
        assert defer_route_rows(repacked) == repacked
        assert verify_roundtrip(expand_route_rows(page), repacked) == counts
        standalone = (reports_root / name / REPORTS['processing']).read_text('utf8')
        records = read_records(page)
        assert records == read_records(standalone), name + ': standalone/embedded processing values differ'
        expanded_processing = expand_route_rows(page)
        route_rows = [row for row in re.findall(r'<tr\b[^>]*>.*?</tr>', expanded_processing, re.S) if 'class="priority-record"' in row]
        assert len(route_rows) == len(records)
        for row, record in zip(route_rows, records):
            cells = {re.search(r'\bdata-column-id="([^"]+)"', attrs)[1]: body
                     for attrs, body in re.findall(r'<td\b([^>]*)>(.*?)</td>', row, re.S)}
            assert len(cells) == 12 and 'sale' in cells and 'return' not in cells
            displayed = html.unescape(re.sub(r'<[^>]*>', '', cells['sale'])).replace(',', '').strip()
            expected = None if record['none'] else record['salePrices']['artisan']
            assert displayed == '—' if expected is None else float(displayed) == float(Decimal(str(expected)).quantize(Decimal('1'), rounding=ROUND_HALF_UP)), (name, record['cropKey'], displayed, expected)
            sale_opening = re.search(r'<td\b[^>]*data-column-id="sale"[^>]*>', row)[0]
            sort_value = re.search(r'\bdata-sort-value="([^"]*)"', sale_opening)[1]
            assert sort_value == '' if expected is None else abs(float(sort_value) - expected) < 1e-8
            expected_coal = sum(aux['count'] for aux in record.get('auxiliaries', []) if aux['item'] == '382')
            assert abs(record['coalUnits'] - expected_coal) < 1e-10
            assert record['coalReferencePrice'] == (15 if expected_coal else 0)
        report['processingSaleColumnChecks'] = report.get('processingSaleColumnChecks', {})
        report['processingSaleColumnChecks'][name] = {'rows': len(route_rows), 'allGrossSaleValuesAndCoalQuantitiesValid': True}
        for record in records:
            for key in ('professionValues', 'salePrices', 'auxiliaryCosts'):
                assert set(record[key]) == MODES, (name, key)
        report['processingPacking'][name] = {**counts, 'standaloneRecordsIdentical': True,
                                              'decompressedBytes': len(page.encode()), 'packingIdempotent': True}
        crop = profile['pages']['planting']
        methods = json_block(crop, 'planting-method-data')
        assert set(methods['professions']) == MODES
        assert methods['agriculturistGrowth']['472']['none']['days'] == 3
        assert methods['agriculturistGrowth']['472']['none']['seeds'] == 9
        assert methods['agriculturistGrowth']['499']['none']['days'] == 25
        assert methods['agriculturistGrowth']['499']['none']['harvests'] == 1
        examples = []
        for record in records:
            if any(aux['item'] == '176' for aux in record.get('auxiliaries', [])):
                cost = record['auxiliaryCosts']
                assert cost['rancher'] > cost['none']
                examples.append({'cropKey': record['cropKey'], 'machine': record['machine'],
                                 'noneCost': cost['none'], 'rancherCost': cost['rancher']})
        if name != 'vanilla':
            assert examples
        regression = json.loads((build_root / name / 'work/crop-regression.json').read_text('utf8'))
        assert regression['result'] == 'pass'
        assert regression['growthScenarios'] == len(methods['growth']) * 8
        objects = json.loads((build_root / name / 'work/results.json').read_text('utf8'))['objects']
        assert objects['424']['rancherEligible'] is True
        assert objects['306']['rancherEligible'] is True
        if name != 'vanilla':
            assert objects['Cornucopia_NutCheese']['rancherEligible'] is True
            assert objects['Cornucopia_GarlicMayonnaise']['rancherEligible'] is True
            assert objects['Cornucopia_Butter']['rancherEligible'] is False
        report['cropSemantics'][name] = {'growthScenarios': regression['growthScenarios'],
                                        'farmingModes': list(methods['professions']),
                                        'partialContentFourModeControllerIncluded': True,
                                        'rancherEggAuxiliaryExamples': examples[:3]}
    print(json.dumps(report, ensure_ascii=False))
    print('PASS: 6 same-batch reports and 2 complete base crop/processing candidate models; independent rules run separately.')


if __name__ == '__main__':
    main()
