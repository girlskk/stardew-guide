"""Export an accepted handbook unchanged into outputs/exports, on explicit request.

Layer: maintenance output adapter. Input: an explicitly chosen handbook (index by
default). Output: a byte-identical export. Dependencies: Python standard library.
No generation, data reads, publication, setting changes or source imports.
"""
from __future__ import annotations

import argparse
import os
from pathlib import Path
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def export_handbook(source: Path, target: Path, *, replace: bool = False) -> None:
    source, target = source.resolve(), target.resolve()
    if not target.is_relative_to(ROOT / 'outputs/exports'):
        raise ValueError('Export target must be beneath outputs/exports')
    if source == target:
        raise ValueError('Export target must differ from its source')
    content = source.read_bytes()
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = ROOT / '.build/exports'
    temporary.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=temporary, suffix='.html', delete=False) as stream:
        pending = Path(stream.name)
        try:
            stream.write(content)
        except BaseException:
            stream.close()
            pending.unlink(missing_ok=True)
            raise
    try:
        if replace:
            os.replace(pending, target)
        else:
            # Linking the completed file gives exclusive creation without a
            # check-then-write race or a partially written export on failure.
            os.link(pending, target)
    finally:
        pending.unlink(missing_ok=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=ROOT / 'index.html')
    parser.add_argument('--output', type=Path, default=ROOT / 'outputs/exports/星露谷数据手册.html')
    parser.add_argument('--replace', action='store_true', help='Explicitly replace an existing export')
    args = parser.parse_args()
    try:
        export_handbook(args.source, args.output, replace=args.replace)
    except (OSError, ValueError) as error:
        parser.exit(1, 'Export failed: ' + str(error) + '\n')
    print('Exported unchanged:', args.source.resolve(), '->', args.output.resolve())


if __name__ == '__main__':
    main()
