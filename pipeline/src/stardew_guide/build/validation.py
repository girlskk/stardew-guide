"""Structural and JavaScript checks run before replacing the published handbook."""
import hashlib
import json
import re
import shutil
import subprocess
from pathlib import Path
from stardew_guide.build.handbook_payload import FORMAT, PAGE_KINDS, pack_profiles, unpack_profiles

def validate(profiles, shell, directory):
    def model(page, identifier):
        matches = re.findall(r'<script\b[^>]*id="' + re.escape(identifier) + r'"[^>]*>(.*?)</script>', page, re.S)
        if len(matches) != 1:
            raise ValueError('Expected one model block: ' + identifier)
        return json.loads(matches[0])

    expected = {'vanilla': (71, 14), 'modded': (155, 21)}
    assert set(profiles) == set(expected)
    checks = 0
    row_source_hosts = 0
    scripts = {}
    for name, profile in profiles.items():
        assert set(profile['pages']) == set(PAGE_KINDS)
        assert (len(model(profile['pages']['fish'], 'fish-data')),
                len(model(profile['pages']['animals'], 'animal-data')['animals'])) == expected[name]
        assert 'counts' not in profile and 'contentCounts' not in profile, (name, 'retired display totals')
        assert profile['provenance']['personalSaveRequired'] is False
        assert 'susanBonus' not in profile['provenance'], 'Events belong to explicit runtime conditions'
        codes = [pack['id'] for pack in profile['contentPacks']]
        assert len(codes) == len(set(codes)) == 9, (name, 'content catalogue')
        assert profile['contentPacks'] == profiles['modded']['contentPacks']
        for kind, html in profile['pages'].items():
            assert '<html' in html and '</html>' in html, (name, kind, 'incomplete HTML')
            assert 'stardew-ready' in html, (name, kind, 'missing navigation handshake')
            if 'new DecompressionStream(' in html:
                assert kind in {'cooking', 'combat'}, (name, kind, 'shared compressed model adapter ownership')
            for attrs, content in re.findall(r'<script\b([^>]*)>(.*?)</script\s*>', html, re.S | re.I):
                if 'application/json' in attrs:
                    json.loads(content); checks += 1
                elif attrs == ' id="priority-row-sources" type="text/plain"':
                    assert kind == 'processing', (name, kind, 'processing row source ownership')
                    row_source_hosts += 1
                elif 'src=' not in attrs:
                    scripts[hashlib.sha256(content.encode()).hexdigest()] = content
    # Renderers fill declared Template slots once. Literal token-shaped text in
    # data or source is valid content; do not reinterpret it as a missing slot.
    payload = model(shell, 'app-payload')
    assert payload['format'] == FORMAT, 'Expected readable plaintext handbook format'
    assert payload == pack_profiles(profiles), 'Shell manifest differs from the generated profiles'
    complete = {name: {key: value for key, value in profile.items() if key != 'assemblies'} for name, profile in profiles.items()}
    assert unpack_profiles(payload, shell) == complete, 'Literal fragments changed generated page source'
    assert not any(token in shell for token in ('gzip-base64', 'decodeGuidePage', 'atob(record.data)')), 'Retired compressed page loader remains'
    node = shutil.which('node')
    if not node: raise RuntimeError('Node.js is required to check embedded JavaScript before publishing.')
    directory = Path(directory); directory.mkdir(parents=True, exist_ok=True)
    for key, content in scripts.items():
        path = directory / (key + '.js'); path.write_text(content, 'utf8')
        result = subprocess.run([node, '--check', str(path)], capture_output=True, text=True, encoding='utf8')
        if result.returncode: raise ValueError('Embedded JavaScript syntax error: ' + result.stderr)
    app = directory / 'unified-app.js'
    outer_scripts = re.findall(r'<script id="app-script">(.*?)</script>', shell, re.S)
    if len(outer_scripts) != 1:
        raise ValueError('Expected one explicit shell bootstrap')
    assert 'DecompressionStream' not in outer_scripts[0], 'Outer shell must read literal native page carriers'
    app.write_text(outer_scripts[0], 'utf8')
    subprocess.run([node, '--check', str(app)], check=True)
    assert row_source_hosts == 2, 'Expected one inert processing row source per base profile'
    return {'profiles': len(profiles), 'pages': len(profiles) * len(PAGE_KINDS), 'jsonBlocks': checks, 'uniqueScripts': len(scripts) + 1,
            'literalProcessingRowSources': row_source_hosts,
            'format': FORMAT, 'literalTemplates': len(payload['pieces']), 'commonPageDefinitions': len(payload['definitions']),
            'explicitEnvironmentInputs': True, 'originalPageBytesPreserved': True,
            'nativeTextCarrier': 'One inert noscript text carrier per template; actual Chrome verifies literal text and no premature execution.',
            'visualInspection': 'Not performed; static structure and script syntax checks only.'}
