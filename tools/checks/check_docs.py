"""Validate local documentation links, anchors, navigation and writing boundaries.

This reads documentation and referenced files only. It does not build products,
fetch websites, validate historical execution claims or delete anything.
"""

from __future__ import annotations

import argparse
import json
import re
import unicodedata
from collections import Counter, deque
from pathlib import Path
from urllib.parse import unquote
from uuid import uuid4

from documentation_contracts import (
    command_checks,
    current_result,
    evidence_bindings,
    fact_checks,
    scope_checks,
    source_checks,
)

ROOT = Path(__file__).resolve().parents[2]
ENTRY_FILES = ("README.md", "AGENTS.md", "docs/README.md")
CURRENT_ENTRIES = (
    "README.md",
    "docs/architecture/README.md",
    "docs/architecture/migration.md",
    "docs/architecture/maintenance-inventory.md",
)


def prose_lines(text):
    """Keep line numbers while excluding fenced examples from link checks."""
    fence = None
    for number, line in enumerate(text.splitlines(), 1):
        marker = re.match(r"^\s{0,3}(`{3,}|~{3,})", line)
        if marker:
            token = marker.group(1)
            if fence is None:
                fence = token
                continue
            if token[0] == fence[0] and len(token) >= len(fence):
                fence = None
                continue
        if fence is None:
            yield number, line


def plain_label(text):
    text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"<[^>]*>", "", text)
    return text.replace("`", "").replace("*", "")


def heading_slug(text):
    text = plain_label(text).strip().lower()
    text = "".join(c for c in text if c in "-_ " or unicodedata.category(c)[0] in "LNM")
    return text.replace(" ", "-")


def anchors(text):
    result = set()
    for _, line in prose_lines(text):
        result.update(re.findall(r'<a\s+(?:id|name)=["\']([^"\']+)["\']', line))
        heading = re.match(r"^ {0,3}#{1,6}\s+(.+?)(?:\s+#+\s*)?$", line)
        if not heading:
            continue
        base = heading_slug(heading.group(1))
        value, suffix = base, 0
        while value in result:
            suffix += 1
            value = f"{base}-{suffix}"
        result.add(value)
    return result


def inline_links(line):
    """Read inline destinations, including escaped/nested parentheses and <...>."""
    for match in re.finditer(r"!?\[[^\]\n]*\]\(", line):
        start = match.end()
        if start < len(line) and line[start] == "<":
            end = line.find(">", start + 1)
            if end != -1 and re.match(
                r'(?:\s+["\'][^\n]*["\'])?\s*\)', line[end + 1 :]
            ):
                yield line[start + 1 : end]
            continue
        depth, escaped, end = 1, False, start
        while end < len(line):
            char = line[end]
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == "(":
                depth += 1
            elif char == ")":
                depth -= 1
                if depth == 0:
                    break
            end += 1
        if depth == 0:
            value = line[start:end].strip()
            value = re.sub(r'\s+["\'][^\n]*["\']$', "", value)
            yield re.sub(r"\\([()\\])", r"\1", value)


def document_links(text):
    lines = []
    definitions = {}

    def label_key(label):
        return " ".join(label.split()).casefold()

    for number, raw in prose_lines(text):
        # Do not treat a literal Markdown example in an inline code span as a link.
        line = re.sub(r"(`+).*?\1", "", raw)
        definition = re.match(r"^ {0,3}\[([^\]]+)\]:\s*(?:<([^>]+)>|(\S+))", line)
        if definition:
            definitions.setdefault(
                label_key(definition.group(1)),
                definition.group(2) or definition.group(3),
            )
        else:
            lines.append((number, line))
    for number, line in lines:
        for target in inline_links(line):
            yield number, target
        explicit = r"(?<!\\)!?\[([^\[\]\n]+)\]\[([^\]\n]*)\]"
        for match in re.finditer(explicit, line):
            key = label_key(match.group(2) or match.group(1))
            yield number, definitions.get(key)
        remainder = re.sub(explicit, "", line)
        for match in re.finditer(r"(?<!\\)\[([^\[\]\n]+)\](?![\[(])", remainder):
            key = label_key(match.group(1))
            # A bare bracketed phrase without a definition is ordinary text.
            if key in definitions:
                yield number, definitions[key]


def audit(root):
    root = root.resolve()
    files = [root / name for name in ENTRY_FILES if (root / name).is_file()]
    files = sorted(set(files + list((root / "docs").rglob("*.md"))))
    texts = {path: path.read_text("utf-8-sig") for path in files}
    document_anchors = {path: anchors(text) for path, text in texts.items()}
    graph = {path: set() for path in files}
    errors = []
    count = 0
    coverage = {
        "currentCommands": 0,
        "evidenceReferences": 0,
        "boundFacts": 0,
        "declaredSourcePackages": 0,
    }
    manual_commands = []

    def fail(path, line, rule, message):
        errors.append(
            {
                "file": path.relative_to(root).as_posix(),
                "line": line,
                "rule": rule,
                "message": message,
            }
        )

    if not root.is_dir():
        fail(root, 1, "scan-root", "扫描根目录不存在或不是目录")
    for name in ENTRY_FILES:
        if not (root / name).is_file():
            fail(root / name, 1, "entry-file", "必要的文档入口不存在")

    for path, text in texts.items():
        relative = path.relative_to(root).as_posix()
        bindings = evidence_bindings(root, path, text, fail)
        commands, manual = command_checks(root, path, text, fail)
        coverage["currentCommands"] += commands
        manual_commands.extend(manual)
        coverage["boundFacts"] += fact_checks(root, path, text, fail)
        coverage["declaredSourcePackages"] += source_checks(root, path, text, fail)
        if path.name != "README.md" and relative != "AGENTS.md":
            first = "\n".join(text.splitlines()[:8])
            if not re.search(r"^> 类型：.+；适用：.+；状态：.+", first, re.M):
                fail(path, 1, "document-role", "正文首屏缺少类型、适用范围和状态")
        if relative in CURRENT_ENTRIES:
            for number, line in prose_lines(text):
                if re.match(r"^#{1,6}\s+.*历史.*(?:索引|批次)", line):
                    fail(
                        path, number, "current-entry", "历史批次索引应归计划或验收索引"
                    )
                if re.search(r"\d{1,3}(?:,\d{3})+\s*字节", line):
                    fail(
                        path,
                        number,
                        "current-entry",
                        "精确执行字节数应归执行记录，不复制在当前入口",
                    )
        for number, destination in document_links(text):
            count += 1
            if destination is None:
                fail(path, number, "reference-link", "引用式链接未找到对应定义")
                continue
            if re.match(r"^(?:https?://|mailto:|tel:)", destination, re.I):
                continue
            if destination.startswith("file://") or re.match(
                r"^[A-Za-z]:[/\\]", destination
            ):
                fail(
                    path,
                    number,
                    "portable-link",
                    "仓库文档使用相对链接，不使用本机绝对文件链接",
                )
                continue
            location, _, fragment = destination.partition("#")
            location = unquote(location.split("?", 1)[0])
            location = re.sub(r":\d+(?::\d+)?$", "", location)
            target = (path.parent / location).resolve() if location else path
            if not target.is_relative_to(root):
                fail(path, number, "local-link", f"链接超出仓库：{destination}")
                continue
            if not target.exists():
                fail(path, number, "local-link", f"目标不存在：{destination}")
                continue
            if target in graph:
                graph[path].add(target)
            if current_result(root, target):
                coverage["evidenceReferences"] += 1
                if target not in bindings:
                    fail(
                        path,
                        number,
                        "evidence-identity",
                        "current结果链接缺少就近执行身份或最新入口声明",
                    )
            if fragment and target.suffix.lower() == ".md":
                target_anchors = document_anchors.get(target)
                if target_anchors is None:
                    target_anchors = anchors(target.read_text("utf-8-sig"))
                if unquote(fragment) not in target_anchors:
                    fail(path, number, "heading-link", f"标题锚点不存在：{destination}")

    seen = set()
    pending = deque(root / name for name in ENTRY_FILES if root / name in graph)
    while pending:
        path = pending.popleft()
        if path not in seen:
            seen.add(path)
            pending.extend(graph[path] - seen)
    for path in files:
        if path not in seen:
            fail(
                path, 1, "navigation", "文档没有从 README／AGENTS／docs 导航可达的入口"
            )
    coverage["registeredSelections"] = scope_checks(root, fail)
    groups = {
        "structure": {
            "scan-root",
            "entry-file",
            "document-role",
            "current-entry",
            "reference-link",
            "portable-link",
            "local-link",
            "heading-link",
            "navigation",
        },
        "commands": {"current-command"},
        "evidence": {"evidence-identity"},
        "facts": {"current-fact"},
        "sources": {"source-inventory"},
        "scopes": {"check-scope"},
    }
    executed = {
        "structure": len(files),
        "commands": coverage["currentCommands"],
        "evidence": coverage["evidenceReferences"],
        "facts": coverage["boundFacts"],
        "sources": coverage["declaredSourcePackages"],
        "scopes": coverage["registeredSelections"],
    }
    return {
        "schemaVersion": 2,
        "status": "failed" if errors else "passed",
        "documents": len(files),
        "links": count,
        "errors": errors,
        "ruleCounts": dict(Counter(error["rule"] for error in errors)),
        "coverage": coverage,
        "checks": {
            name: {
                "status": "failed"
                if any(error["rule"] in rules for error in errors)
                else "partial"
                if name == "commands" and manual_commands
                else "passed"
                if executed[name]
                else "not-run",
                "checked": executed[name],
            }
            for name, rules in groups.items()
        },
        "manualReview": {
            "status": "required",
            "commandTemplates": manual_commands,
            "scope": (
                "Changed topics: meaning, ownership, current/history and actual "
                "acceptance; not automatically verified"
            ),
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    report = audit(args.root)
    report["runId"] = str(uuid4())
    output = args.output or args.root / ".build/maintenance/documentation-check.json"
    if args.root.is_dir() or args.output:
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(
            json.dumps(report, ensure_ascii=False, indent=2) + "\n", "utf-8"
        )
    print(
        f"Documentation: {report['status']}; "
        f"{report['documents']} documents; "
        f"{report['links']} links; "
        f"{len(report['errors'])} errors"
    )
    for error in report["errors"][:30]:
        print(f"{error['file']}:{error['line']} [{error['rule']}] {error['message']}")
    if len(report["errors"]) > 30:
        print(f"Full details: {output}")
    return int(bool(report["errors"]))


if __name__ == "__main__":
    raise SystemExit(main())
