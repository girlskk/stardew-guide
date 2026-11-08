"""Read the explicitly captured combat package; never consult a game install."""
import json
from pathlib import Path

from .combat_equipment import build as equipment_facts, project_recipe_unlocks, content_ownership_source
from .combat_rules import (build as rule_facts, player_information_evidence_files,
                          trinket_appearance_evidence_files, TRINKET_APPEARANCE_PACKAGE)
from stardew_guide.domain.combat.catalogue import compose

PACKAGE = 'combat-2026-10-25'
PLAYER_INFORMATION_PACKAGE = 'combat-player-information-2026-10-28'


def evidence_files(package):
    """Validate the current explicit manifest and actual producer consumers."""
    root = Path(package).resolve()
    document = json.loads((root / 'manifest.json').read_text('utf8'))
    if document.get('schemaVersion') != 1 or document.get('packageId') != PACKAGE:
        raise ValueError('Current combat source manifest required')
    if set(document.get('groups', {})) != {'equipment', 'rules'}:
        raise ValueError('Both combat evidence groups are required')
    files, identities = [root / 'manifest.json'], set()
    for group, relative in document['groups'].items():
        path = (root / relative).resolve()
        if not path.is_relative_to(root) or not path.is_file():
            raise ValueError('Invalid combat group manifest path')
        files.append(path)
        manifest = json.loads(path.read_text('utf8'))
        if manifest.get('schemaVersion') != 1 or manifest.get('packageId') != PACKAGE or manifest.get('evidenceGroup') != group:
            raise ValueError('Invalid combat evidence group: ' + group)
        if group == 'equipment':
            _, ownership_path, _ = content_ownership_source(root, manifest)
            files.append(ownership_path)
        for entry in manifest['entries']:
            identity = (group, entry['id'])
            if identity in identities or not entry.get('consumer'):
                raise ValueError('Duplicate or unconsumed combat evidence: ' + repr(identity))
            identities.add(identity)
            target = (root / entry['path']).resolve()
            if not target.is_relative_to(root) or not target.is_file():
                raise ValueError('Missing or outside combat evidence: ' + entry['path'])
            files.append(target)
    _, player_files = player_information_evidence_files(root.parent / PLAYER_INFORMATION_PACKAGE)
    files.extend(player_files)
    _, appearance_files = trinket_appearance_evidence_files(root.parent / TRINKET_APPEARANCE_PACKAGE)
    files.extend(appearance_files)
    return document, tuple(files)


def load(source_root, profile, content_sources):
    package = Path(source_root).resolve() / 'data_sources' / PACKAGE
    evidence, _ = evidence_files(package)
    equipment = equipment_facts(package, profile)
    rules = rule_facts(package, profile, equipment['items'])
    equipment = project_recipe_unlocks(equipment, rules['skills'])
    if set(evidence['contentVersions']) != {pack['id'] for pack in content_sources}:
        raise ValueError('Explicit current combat content versions required')
    sources = [{'id': 'V', 'name': '原版', 'version': evidence['gameVersion']}]
    for pack in content_sources:
        current = evidence['contentVersions'][pack['id']]
        sources.append(dict(id=pack['id'], name=pack['name'], **current))
    player_manifest, _ = player_information_evidence_files(package.parent / PLAYER_INFORMATION_PACKAGE)
    appearance_manifest, _ = trinket_appearance_evidence_files(package.parent / TRINKET_APPEARANCE_PACKAGE)
    return compose(equipment, rules, profile=profile, sources=sources,
                   evidence={**evidence, 'playerInformation': player_manifest, 'trinketAppearance': appearance_manifest})
