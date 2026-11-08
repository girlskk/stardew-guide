"""Read the explicit native icon evidence for the six shell modules.

Data adapter: one captured schema3 JSON path in, module-ID/data-URL mapping out.
No game install, names, domain rules or rendered pages are consulted at build time.
"""
import base64
import json
from pathlib import Path


IDENTITIES = {'crops': ('object', '(O)400'), 'processing': ('big-craftable', '(BC)12'), 'fish': ('object', '(O)163'),
              'animals': ('farm-animal', 'White Chicken'), 'cooking': ('object', '(O)204'), 'combat': ('weapon', '(W)65')}


def read_icons(path):
    evidence = json.loads(Path(path).read_text('utf8'))
    if evidence.get('schemaVersion') != 3 or evidence.get('sourceId') != 'navigation-icons':
        raise ValueError('Current navigation icon evidence is required')
    if not evidence.get('gameVersion') or set(evidence['modules']) != set(IDENTITIES):
        raise ValueError('Complete versioned module icons are required')
    icons = {}
    for identity, native in IDENTITIES.items():
        record = evidence['modules'][identity]
        if (record['entityKind'], record['nativeId']) != native or not record['sourceRefs']:
            raise ValueError('Unexpected native icon identity: ' + identity)
        if identity == 'animals' and record.get('variantId') != 'adult':
            raise ValueError('The animal module requires the native farm chicken')
        source = record['dataUrl']
        if not source.startswith('data:image/png;base64,'):
            raise ValueError('Embedded PNG required: ' + identity)
        data = base64.b64decode(source.split(',', 1)[1], validate=True)
        height = 32 if identity == 'processing' else 16
        if not data.startswith(b'\x89PNG\r\n\x1a\n') or int.from_bytes(data[16:20], 'big') != 16 or int.from_bytes(data[20:24], 'big') != height:
            raise ValueError('Native PNG dimensions required: ' + identity)
        icons[identity] = source
    return icons
