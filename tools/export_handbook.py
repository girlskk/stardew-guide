"""按明确请求原样导出已接受的手册，保存到 .build/pc/exports。

该工具属于维护输出适配层，只依赖 Python 标准库。输入为明确选定的手册，默认读取 index。
输出与输入逐字节一致。操作范围仅为复制指定文件。
"""

from __future__ import annotations

import argparse
import os
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def export_handbook(source: Path, target: Path, *, replace: bool = False) -> None:
    source, target = source.resolve(), target.resolve()
    if not target.is_relative_to(ROOT / ".build/pc/exports"):
        raise ValueError("Export target must be beneath .build/pc/exports")
    if source == target:
        raise ValueError("Export target must differ from its source")
    content = source.read_bytes()
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(
        dir=target.parent, suffix=".html", delete=False
    ) as stream:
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
            # 使用已完成的文件建立硬链接，可排他创建目标，避免先检查后写入的竞争，
            # 也能防止失败时留下仅写入一部分的导出文件。
            os.link(pending, target)
    finally:
        pending.unlink(missing_ok=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=ROOT / "index.html")
    parser.add_argument(
        "--output", type=Path, default=ROOT / ".build/pc/exports/星露谷数据手册.html"
    )
    parser.add_argument(
        "--replace", action="store_true", help="Explicitly replace an existing export"
    )
    args = parser.parse_args()
    try:
        export_handbook(args.source, args.output, replace=args.replace)
    except (OSError, ValueError) as error:
        parser.exit(1, "Export failed: " + str(error) + "\n")
    print("Exported unchanged:", args.source.resolve(), "->", args.output.resolve())


if __name__ == "__main__":
    main()
