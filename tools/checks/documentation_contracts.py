"""Read-only checks for explicit documentation commands, evidence and facts.

Never executes Markdown commands or selected product checks. Fact extraction
reads source without executing it. Bindings live beside the claims.
"""

from __future__ import annotations

import ast
import json
import re
import runpy
import shlex


def blocks(text):
    fence = None
    lines = []
    for number, line in enumerate(text.splitlines(), 1):
        match = re.match(r"^\s{0,3}(`{3,}|~{3,})(.*)$", line)
        if fence is None and match:
            fence = (match.group(1), match.group(2).strip(), number)
            lines = []
        elif (
            fence
            and match
            and match.group(1)[0] == fence[0][0]
            and len(match.group(1)) >= len(fence[0])
        ):
            yield fence[1], fence[2], lines
            fence = None
        elif fence:
            lines.append((number, line))


def without_examples(text):
    fence = None
    result = []
    for line in text.splitlines():
        marker = re.match(r"^\s{0,3}(`{3,}|~{3,})", line)
        if marker:
            token = marker.group(1)
            if fence is None:
                fence = token
            elif token[0] == fence[0] and len(token) >= len(fence):
                fence = None
            result.append("")
        else:
            result.append(line if fence is None else "")
    return "\n".join(result)


def comments(text, kind):
    text = without_examples(text)
    text = re.sub(r"(`+)[^\n]*?\1", "", text)
    pattern = r"<!--\s*docs-" + re.escape(kind) + r":\s*(.*?)\s*-->"
    for match in re.finditer(pattern, text, re.S):
        yield text.count("\n", 0, match.start()) + 1, match.group(1)


def local_path(root, document, relative):
    if (
        not isinstance(relative, str)
        or not relative
        or re.match(r"^(?:[A-Za-z]+:|[/\\])", relative)
    ):
        raise ValueError("绑定必须使用文档相对路径")
    target = (document.parent / relative).resolve()
    if not target.is_relative_to(root):
        raise ValueError("绑定超出仓库")
    return target


def current_result(root, target):
    result_directories = (
        ".build/maintenance",
        ".build/pc/current/validation",
        ".build/pc/validation",
        ".build/pc/release",
        ".build/mobile/validation",
        ".build/mobile/h5/validation",
        ".build/mobile/weapp/validation",
    )
    return target.suffix == ".json" and any(
        target.is_relative_to(root / directory) for directory in result_directories
    )


def pointer(document, selector):
    if not selector.startswith("/"):
        selector = "/" + selector
    value = document
    for part in selector[1:].split("/"):
        part = part.replace("~1", "/").replace("~0", "~")
        value = value[int(part)] if isinstance(value, list) else value[part]
    return value


def evidence_bindings(root, path, text, fail):
    bound, latest = {}, set()
    for line, raw in comments(text, "evidence"):
        try:
            values = json.loads(raw)
            if not isinstance(values, dict) or not values:
                raise ValueError("证据绑定必须是非空对象")
            for relative, expected in values.items():
                target = local_path(root, path, relative)
                if (
                    not current_result(root, target)
                    or not isinstance(expected, dict)
                    or not expected
                ):
                    raise ValueError("证据绑定须指向current JSON并声明执行身份")
                identity = {
                    "batch",
                    "runId",
                    "recordedAt",
                    "capturedAt",
                    "startedAt",
                    "completedAt",
                    "buildRoot",
                    "candidate",
                    "artifact",
                    "acceptanceReceipt",
                    "validatedAt",
                }
                identity_values = [
                    value
                    for key, value in expected.items()
                    if set(key.strip("/").split("/")) & identity
                ]

                def has_identity(value):
                    return (
                        isinstance(value, str)
                        and bool(value.strip())
                        or isinstance(value, dict)
                        and any(
                            isinstance(value.get(key), str) and value[key].strip()
                            for key in {
                                "path",
                                "runId",
                                "buildRoot",
                                "candidate",
                                "artifact",
                            }
                        )
                    )

                if not any(has_identity(value) for value in identity_values):
                    raise ValueError(
                        "证据不能只绑定status、数量或target；须有批次、运行或明确输入身份"
                    )
                if target in bound:
                    raise ValueError("同一结果重复声明证据身份")
                actual = json.loads(target.read_text("utf-8-sig"))
                strong = {
                    "runId",
                    "recordedAt",
                    "startedAt",
                    "completedAt",
                    "validatedAt",
                }
                present = {
                    key
                    for key in strong
                    if isinstance(actual.get(key), str) and actual[key].strip()
                }
                if present and not any(key.strip("/") in present for key in expected):
                    raise ValueError(
                        "报告已有明确运行身份，绑定须包含其中至少一项："
                        + ", ".join(sorted(present))
                    )
                for selector, value in expected.items():
                    if json.dumps(
                        pointer(actual, selector), sort_keys=True
                    ) != json.dumps(value, sort_keys=True):
                        raise ValueError(f"证据身份不匹配：{relative} 的 {selector}")
                bound[target] = expected
        except (ValueError, TypeError, KeyError, IndexError, OSError) as error:
            fail(path, line, "evidence-identity", str(error))
    for line, raw in comments(text, "latest"):
        try:
            relative = path.relative_to(root).as_posix()
            if relative != "docs/status.md" and not relative.startswith(
                "docs/development/"
            ):
                raise ValueError(
                    "最新结果入口只归status或development，不作为历史验收证据"
                )
            values = json.loads(raw)
            if not isinstance(values, list) or not all(
                isinstance(value, str) for value in values
            ):
                raise ValueError("最新入口声明须为路径数组")
            for value in values:
                target = local_path(root, path, value)
                if not current_result(root, target):
                    raise ValueError("最新入口必须指向current JSON")
                latest.add(target)
        except (ValueError, TypeError) as error:
            fail(path, line, "evidence-identity", str(error))
    return set(bound) | latest


def command_checks(root, path, text, fail):
    count, manual = 0, []
    relative = path.relative_to(root).as_posix()
    historical = (
        relative.startswith("docs/review/")
        or relative.startswith("docs/plans/")
        and bool(re.search(r"^> 类型：[^\n]+；状态：[^\n]*(?:历史|已完成)", text, re.M))
    )
    package = root / "package.json"
    scripts = (
        json.loads(package.read_text("utf-8-sig")).get("scripts", {})
        if package.is_file()
        else {}
    )
    for info, _, lines in blocks(text):
        words = info.lower().split()
        if not words or words[0] not in {
            "powershell",
            "ps1",
            "sh",
            "bash",
            "shell",
            "cmd",
        }:
            continue
        if (
            "example" in words
            or "historical" in words
            or historical
            and "current" not in words
        ):
            continue
        if relative.startswith("docs/plans/") and "current" not in words:
            manual.append(
                {
                    "file": relative,
                    "line": lines[0][0] if lines else 1,
                    "reason": "现役计划命令须明确标记current、historical或example",
                }
            )
            continue
        pending, start = "", 0
        for line, raw in lines:
            value = raw.strip()
            if not value or value.startswith("#"):
                continue
            if not pending:
                start = line
            pending += value.rstrip("`").rstrip("\\").rstrip() + " "
            if value.endswith(("`", "\\")):
                continue
            value, pending = pending.strip(), ""
            try:
                tokens = [
                    token.strip("\"'") for token in shlex.split(value, posix=False)
                ]
            except ValueError:
                manual.append(
                    {"file": relative, "line": start, "reason": "命令模板需要人工核对"}
                )
                continue
            if not tokens:
                continue
            executable = tokens[0].lower().removesuffix(".exe")
            script = None
            if executable in {"py", "python", "python3", "node"}:
                if tokens[1:] in (["--version"], ["-v"], ["--help"], ["-h"]):
                    continue
                if "-m" in tokens or "-c" in tokens:
                    continue  # System module or code example; never execute it.
                position = 1
                while position < len(tokens) and tokens[position].startswith("-"):
                    option = tokens[position]
                    position += (
                        2
                        if option
                        in {"-X", "-W", "--require", "-r", "--loader", "--import"}
                        else 1
                    )
                script = tokens[position] if position < len(tokens) else None
            elif (
                executable in {"npm", "npm.cmd"}
                and len(tokens) > 2
                and tokens[1] == "run"
            ):
                count += 1
                if tokens[2] not in scripts:
                    fail(
                        path, start, "current-command", "npm script未登记：" + tokens[2]
                    )
                continue
            elif (
                executable in {"npm", "npm.cmd"}
                and len(tokens) > 1
                and tokens[1] in {"ci", "install", "--version", "-v"}
            ):
                continue
            elif executable == "&" and "-File" in tokens:
                position = tokens.index("-File") + 1
                script = tokens[position] if position < len(tokens) else None
            else:
                if not executable.startswith(
                    ("$", "#", "}", "{")
                ) and executable not in {"if", "else", "foreach", "for"}:
                    manual.append(
                        {
                            "file": relative,
                            "line": start,
                            "reason": "未识别的命令形式，须人工核对",
                        }
                    )
                continue
            if not script or any(mark in script for mark in ("<", ">", "$", "*")):
                manual.append(
                    {
                        "file": relative,
                        "line": start,
                        "reason": "动态脚本入口须人工核对",
                    }
                )
                continue
            count += 1
            target = (root / script).resolve()
            if not target.is_relative_to(root) or not target.is_file():
                fail(
                    path,
                    start,
                    "current-command",
                    "当前命令脚本不存在或超出仓库：" + script,
                )
    return count, manual


def js_assignments(source, name):
    """Tokenize literal declarations so comments and strings cannot impersonate code."""
    token_pattern = r"""/\*.*?\*/|//[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|[A-Za-z_$][\w$]*|\d+|[^\s]"""
    tokens = [
        match.group()
        for match in re.finditer(token_pattern, source, re.S)
        if not match.group().startswith(("//", "/*"))
    ]
    values = []
    for index in range(1, len(tokens) - 2):
        if (
            tokens[index] != name
            or tokens[index - 1] not in {"const", "let", "var", ","}
            or tokens[index + 1] != "="
        ):
            continue
        start = index + 2
        if tokens[start] == "[":
            end = next(
                (at for at in range(start + 1, len(tokens)) if tokens[at] == "]"), None
            )
            if end is None:
                raise ValueError("未结束的字面量数组")
            values.append(ast.literal_eval("".join(tokens[start : end + 1])))
        elif tokens[start].isdigit():
            values.append(int(tokens[start]))
        else:
            raise ValueError("事实来源必须为明确字面量声明")
    return values


def fact_checks(root, path, text, fail):
    count = 0
    text = without_examples(text)
    pattern = r'\[([^\]\n]+)\]\(([^\s)]+)\s+"docs-fact:([^"\n]+)"\)'
    for match in re.finditer(pattern, text):
        line = text.count("\n", 0, match.start()) + 1
        try:
            kind, name = match.group(3).rsplit(":", 1)
            source = local_path(root, path, match.group(2)).read_text("utf-8-sig")
            label = match.group(1)
            if kind == "python-key":
                tree = ast.parse(source)
                values = {
                    ast.literal_eval(value)
                    for node in ast.walk(tree)
                    if isinstance(node, ast.Dict)
                    for key, value in zip(node.keys, node.values)
                    if isinstance(key, ast.Constant)
                    and key.value == name
                    and isinstance(value, ast.Constant)
                }
                claimed = int(label.removeprefix(name + ":"))
                if values != {claimed}:
                    raise ValueError(
                        f"{name}声明与生产者不一致：{sorted(map(str, values))}"
                    )
            elif kind == "js-const":
                values = js_assignments(source, name)
                if not values or any(
                    value != int(label.removeprefix(name + ":")) for value in values
                ):
                    raise ValueError(name + "声明与源码常量不一致")
            elif kind == "js-array":
                values = js_assignments(source, name)
                if not values or any(
                    value != [part.strip() for part in label.split(",")]
                    for value in values
                ):
                    raise ValueError(name + "合法类型与源码不一致")
            else:
                raise ValueError("未知事实绑定类型：" + kind)
            count += 1
        except (ValueError, SyntaxError, TypeError, OSError) as error:
            fail(path, line, "current-fact", str(error))
    return count


def source_checks(root, path, text, fail):
    count = 0
    for line, relative in comments(text, "sources"):
        try:
            source = local_path(root, path, relative)
            tree = ast.parse(source.read_text("utf-8-sig"))
            packages = set()
            for node in ast.walk(tree):
                if isinstance(node, ast.Constant) and isinstance(node.value, str):
                    match = re.fullmatch(
                        r"data_sources/([^/]+)(?:/manifest\.json)?", node.value
                    )
                    if match and not match.group(1).endswith(".json"):
                        packages.add(match.group(1))
            if not packages:
                raise ValueError("未找到显式生产来源声明，不能报告集合检查通过")
            listed = set(re.findall(r"^\| `([^`/]+)/` \|", text, re.M))
            if packages - listed:
                raise ValueError(
                    "来源表遗漏显式生产输入：" + ", ".join(sorted(packages - listed))
                )
            count += len(packages)
        except (ValueError, SyntaxError, OSError) as error:
            fail(path, line, "source-inventory", str(error))
    return count


def scope_checks(root, fail):
    """Inspect the maintenance registry only; never run selected checks."""
    source = root / "tools/checks/run_checks.py"
    if not source.is_file():
        return 0
    try:
        contracts = runpy.run_path(str(source))["selection_contracts"]()
        count = 0
        for mode, entries in contracts.items():
            for entry in entries:
                if mode in {"quick", "delivery"} and entry["target"] not in {
                    "pc",
                    "maintenance",
                }:
                    raise ValueError("PC检查选择包含非PC目标：" + entry["id"])
                if mode == "mobile" and entry["target"] == "pc":
                    raise ValueError("手机检查选择包含PC目标：" + entry["id"])
                count += 1
        if not count:
            raise ValueError("没有可核对的实际检查选择")
        return count
    except Exception as error:
        fail(source, 1, "check-scope", str(error))
        return 0
