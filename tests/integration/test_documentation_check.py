"""Regression cases for documentation checks; no product builds or cleanup."""

import importlib.util
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools/checks"))
SPEC = importlib.util.spec_from_file_location(
    "check_docs", ROOT / "tools/checks/check_docs.py"
)
DOCS = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(DOCS)
ROLE = "> 类型：合同；适用：测试；状态：现役。\n"


class DocumentationChecks(unittest.TestCase):
    def fixture(self, files):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        root = Path(temporary.name)
        files = {
            "README.md": "# 首页\n",
            "AGENTS.md": "# 规则\n",
            "docs/README.md": "# 文档\n",
            **files,
        }
        for name, content in files.items():
            path = root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(content, "utf-8")
        return root

    def test_chinese_duplicate_heading_and_source_line_links(self):
        root = self.fixture(
            {
                "README.md": "[合同](docs/contract.md#原版与-mod-1)\n[源码](pipeline/source.py:2)",
                "docs/contract.md": "# 合同\n"
                + ROLE
                + "\n## 原版与 Mod\n\n## 原版与 Mod\n",
                "pipeline/source.py": "# first\nvalue = 1\n",
            }
        )
        self.assertEqual(DOCS.audit(root)["errors"], [])

    def test_missing_file_heading_and_orphan_are_distinct(self):
        root = self.fixture(
            {
                "README.md": "[页面](docs/one.md#不存在)\n[旧结果](outputs/old.json)",
                "docs/one.md": "# 一\n" + ROLE,
                "docs/two.md": "# 二\n" + ROLE,
            }
        )
        result = DOCS.audit(root)
        self.assertEqual(
            result["ruleCounts"], {"heading-link": 1, "local-link": 1, "navigation": 1}
        )

    def test_fenced_and_inline_examples_are_not_links(self):
        root = self.fixture(
            {
                "README.md": (
                    "# 测试\n"
                    "```md\n"
                    "[x](missing.md)\n"
                    "```\n"
                    "`[x](missing.md)`\n"
                    "~~~md\n"
                    "[x](missing.md)\n"
                    "~~~\n"
                )
            }
        )
        self.assertEqual(DOCS.audit(root)["errors"], [])

    def test_parentheses_spaces_and_reference_destinations(self):
        root = self.fixture(
            {
                "README.md": (
                    "[a](docs/topic(v1).md)\n"
                    "[b](<docs/topic two.md>)\n"
                    "[c][id]\n"
                    "[id]: docs/topic(v1).md"
                ),
                "docs/topic(v1).md": "# 一\n" + ROLE,
                "docs/topic two.md": "# 二\n" + ROLE,
            }
        )
        self.assertEqual(DOCS.audit(root)["errors"], [])

    def test_scope_metadata_and_current_entry_boundary(self):
        root = self.fixture(
            {
                "README.md": "# 首页\n## 历史批次索引\n当前29,782,547字节\n[x](docs/one.md)",
                "docs/one.md": "# 缺少身份\n",
            }
        )
        self.assertEqual(
            DOCS.audit(root)["ruleCounts"], {"current-entry": 2, "document-role": 1}
        )

    def test_historical_counts_remain_legal(self):
        root = self.fixture(
            {
                "README.md": "[验收](docs/review/old.md)",
                "docs/review/old.md": "# 当时验收\n> 类型：验收；适用：PC；状态：历史。\n当时29,782,547字节。\n",
            }
        )
        self.assertEqual(DOCS.audit(root)["errors"], [])

    def test_missing_root_and_entries_cannot_pass(self):
        root = self.fixture({}) / "not-created"
        self.assertEqual(DOCS.audit(root)["status"], "failed")
        self.assertEqual(
            DOCS.audit(root)["ruleCounts"], {"scan-root": 1, "entry-file": 3}
        )
        empty = self.fixture({}) / "empty"
        empty.mkdir()
        self.assertEqual(DOCS.audit(empty)["ruleCounts"], {"entry-file": 3})

    def test_undefined_reference_is_reported_at_use(self):
        root = self.fixture({"README.md": "# 首页\n[架构][missing]\n"})
        result = DOCS.audit(root)
        self.assertEqual(result["ruleCounts"], {"reference-link": 1})
        self.assertEqual(result["errors"][0]["line"], 2)

    def test_unused_reference_definition_cannot_make_document_reachable(self):
        root = self.fixture(
            {
                "README.md": "[unused]: docs/one.md\n",
                "docs/one.md": "# 一\n" + ROLE,
            }
        )
        self.assertEqual(DOCS.audit(root)["ruleCounts"], {"navigation": 1})

    def test_reference_uses_resolve_case_whitespace_collapsed_and_shortcut(self):
        root = self.fixture(
            {
                "README.md": (
                    "[架构][  MY   ref ]\n"
                    "[one][]\n"
                    "[two]\n"
                    "[my ref]: docs/one.md\n"
                    "[one]: docs/one.md\n"
                    "[two]: docs/two.md"
                ),
                "docs/one.md": "# 一\n" + ROLE,
                "docs/two.md": "# 二\n" + ROLE,
            }
        )
        self.assertEqual(DOCS.audit(root)["errors"], [])

    def test_current_commands_validate_paths_and_npm_without_execution(self):
        root = self.fixture(
            {
                "README.md": (
                    "```powershell\n"
                    "py -3.12 -B -X utf8 tools/real.py\n"
                    "node tools/real.cjs\n"
                    "npm.cmd run build\n"
                    "```"
                ),
                "tools/real.py": 'raise RuntimeError("must never execute")',
                "tools/real.cjs": 'throw new Error("must never execute")',
                "package.json": '{"scripts":{"build":"exit 99"}}',
            }
        )
        report = DOCS.audit(root)
        self.assertEqual(report["errors"], [])
        self.assertEqual(report["coverage"]["currentCommands"], 3)

    def test_broken_current_template_fails_while_historical_path_is_legal(self):
        root = self.fixture(
            {
                "README.md": "[计划](docs/plans/coverage.md)\n[历史](docs/review/old.md)",
                "docs/plans/coverage.md": "# 当前模板\n"
                + ROLE
                + "\n```powershell current\npy -3.12 work/tools/gone.py\nnpm run missing\n```",
                "docs/review/old.md": "# 历史\n"
                + ROLE
                + "\n```powershell\npy work/old.py\n```",
            }
        )
        self.assertEqual(DOCS.audit(root)["ruleCounts"], {"current-command": 2})

    def test_example_and_dynamic_commands_are_not_executed_or_reported_as_validated(
        self,
    ):
        root = self.fixture(
            {
                "README.md": (
                    "```powershell example\n"
                    "py does-not-exist.py\n"
                    "```\n"
                    "```powershell\n"
                    'py "<本批脚本>"\n'
                    "```"
                )
            }
        )
        report = DOCS.audit(root)
        self.assertEqual(report["errors"], [])
        self.assertEqual(report["coverage"]["currentCommands"], 0)
        self.assertEqual(len(report["manualReview"]["commandTemplates"]), 1)

    def test_legal_work_execution_path_is_not_rejected_by_keyword(self):
        root = self.fixture(
            {
                "README.md": "```powershell\npy .build/demo/vanilla/work/task.py\n```",
                ".build/demo/vanilla/work/task.py": "# fixture",
            }
        )
        self.assertEqual(DOCS.audit(root)["errors"], [])

    def test_replaced_evidence_fails_despite_existing_passed_result(self):
        root = self.fixture(
            {
                "README.md": "[记录](docs/review/one.md)",
                "docs/review/one.md": "# 记录\n"
                + ROLE
                + (
                    "\n"
                    "[结果](../../.build/maintenance/result.json)\n"
                    '<!-- docs-evidence: {"../../.build/maintenance/'
                    'result.json":{"batch":"original"}} -->'
                ),
                ".build/maintenance/result.json": '{"batch":"replacement","status":"passed"}',
            }
        )
        self.assertEqual(DOCS.audit(root)["status"], "failed")
        self.assertIn("evidence-identity", DOCS.audit(root)["ruleCounts"])

    def test_nested_evidence_identity_and_array_pointer_match(self):
        root = self.fixture(
            {
                "README.md": "[记录](docs/review/one.md)",
                "docs/review/one.md": "# 记录\n"
                + ROLE
                + (
                    "\n"
                    "[结果](../../.build/maintenance/result.json)\n"
                    '<!-- docs-evidence: {"../../.build/maintenance/'
                    'result.json":{"runId":"one","/checks/0/'
                    'artifact":"candidate.html"}} -->'
                ),
                ".build/maintenance/result.json": '{"runId":"one","checks":[{"artifact":"candidate.html"}]}',
            }
        )
        self.assertEqual(DOCS.audit(root)["errors"], [])

    def test_unbound_current_link_and_status_only_binding_fail(self):
        root = self.fixture(
            {
                "README.md": "[结果](.build/maintenance/result.json)",
                ".build/maintenance/result.json": '{"status":"passed"}',
            }
        )
        self.assertEqual(DOCS.audit(root)["ruleCounts"], {"evidence-identity": 1})
        (root / "README.md").write_text(
            (
                "[结果](.build/maintenance/result.json)\n"
                '<!-- docs-evidence: {".build/maintenance/'
                'result.json":{"status":"passed"}} -->'
            ),
            "utf-8",
        )
        self.assertIn("evidence-identity", DOCS.audit(root)["ruleCounts"])

    def test_latest_results_are_allowed_only_for_current_operational_entries(self):
        root = self.fixture(
            {
                "README.md": "[指南](docs/development/check.md)",
                "docs/development/check.md": "# 指南\n"
                + ROLE
                + (
                    "\n"
                    "[最新](../../.build/maintenance/result.json)\n"
                    '<!-- docs-latest: ["../../.build/maintenance/result.json"] '
                    "-->"
                ),
                ".build/maintenance/result.json": "{}",
            }
        )
        self.assertEqual(DOCS.audit(root)["errors"], [])
        file = root / "docs/development/check.md"
        file.write_text(
            file.read_text("utf-8").replace("docs-latest:", "docs-evidence:"), "utf-8"
        )
        self.assertEqual(DOCS.audit(root)["status"], "failed")

    def test_source_bound_facts_detect_version_and_legal_kind_drift(self):
        root = self.fixture(
            {
                "README.md": "[合同](docs/contract.md)",
                "docs/contract.md": "# 合同\n"
                + ROLE
                + (
                    "\n"
                    "[schemaVersion:5](../source.py "
                    '"docs-fact:python-key:schemaVersion")\n'
                    "[schemaVersion:10](../state.js "
                    '"docs-fact:js-const:schemaVersion")\n'
                    '[fish, combat](../state.js "docs-fact:js-array:kinds")'
                ),
                "source.py": "def prepare():\n return {'schemaVersion': 5}\n",
                "state.js": "const schemaVersion=10,kinds=['fish','combat'];",
            }
        )
        self.assertEqual(DOCS.audit(root)["errors"], [])
        (root / "state.js").write_text(
            "const schemaVersion=11,kinds=['fish'];", "utf-8"
        )
        self.assertEqual(DOCS.audit(root)["ruleCounts"], {"current-fact": 2})

    def test_production_source_inventory_omission_is_detected_without_import(self):
        root = self.fixture(
            {
                "README.md": "[来源](docs/inventory.md)",
                "docs/inventory.md": "# 来源\n"
                + ROLE
                + "\n<!-- docs-sources: ../inputs.py -->\n| `one/` | consumer |",
                "inputs.py": (
                    "raise RuntimeError('never import')\n"
                    "required=['data_sources/one/manifest.json', 'data_sources/two/"
                    "manifest.json']"
                ),
            }
        )
        self.assertEqual(DOCS.audit(root)["ruleCounts"], {"source-inventory": 1})
        file = root / "docs/inventory.md"
        file.write_text(file.read_text("utf-8") + "\n| `two/` | consumer |", "utf-8")
        self.assertEqual(DOCS.audit(root)["errors"], [])

    def test_documentation_binding_examples_are_not_active_declarations(self):
        root = self.fixture(
            {
                "README.md": (
                    "`<!-- docs-sources: missing.py -->`\n"
                    "```md\n"
                    '<!-- docs-evidence: {"missing.json":{}} -->\n'
                    "<!-- docs-sources: missing.py -->\n"
                    "[schemaVersion:2](missing.py "
                    '"docs-fact:python-key:schemaVersion")\n'
                    "```"
                )
            }
        )
        self.assertEqual(DOCS.audit(root)["errors"], [])

    def test_runner_selection_scope_is_checked_without_executing_products(self):
        root = self.fixture(
            {
                "tools/checks/run_checks.py": (
                    "def selection_contracts():\n"
                    ' return {"delivery":[{"id":"touch","target":"mobile-h5"}]}\n'
                )
            }
        )
        self.assertEqual(DOCS.audit(root)["ruleCounts"], {"check-scope": 1})
        file = root / "tools/checks/run_checks.py"
        file.write_text(
            'def selection_contracts():\n return {"delivery":[{"id":"pc","target":"pc"}]}\n',
            "utf-8",
        )
        self.assertEqual(DOCS.audit(root)["errors"], [])

    def test_js_comments_and_strings_cannot_supply_fact_declarations(self):
        root = self.fixture(
            {
                "README.md": "[合同](docs/contract.md)",
                "docs/contract.md": "# 合同\n"
                + ROLE
                + '\n[fish, combat](../state.js "docs-fact:js-array:kinds")',
                "state.js": (
                    '// kinds=["fish","combat"] old\n'
                    'const text="kinds=[\\"fish\\",\\"combat\\"]";\n'
                    'const kinds=["fish"];'
                ),
            }
        )
        self.assertEqual(DOCS.audit(root)["ruleCounts"], {"current-fact": 1})

    def test_empty_check_groups_are_not_reported_as_passed(self):
        root = self.fixture({})
        report = DOCS.audit(root)
        self.assertEqual(report["checks"]["structure"]["status"], "passed")
        for name in ["commands", "evidence", "facts", "sources", "scopes"]:
            self.assertEqual(report["checks"][name]["status"], "not-run")

    def test_exe_variants_and_unknown_commands_have_honest_coverage(self):
        root = self.fixture(
            {
                "README.md": (
                    "```powershell\n"
                    "python.exe tools/missing.py\n"
                    "custom-tool do-work\n"
                    "node --version\n"
                    "```"
                )
            }
        )
        report = DOCS.audit(root)
        self.assertEqual(report["ruleCounts"], {"current-command": 1})
        self.assertEqual(report["coverage"]["currentCommands"], 1)
        self.assertEqual(len(report["manualReview"]["commandTemplates"]), 1)

    def test_empty_identity_and_ignoring_available_run_identity_cannot_pass(self):
        root = self.fixture(
            {
                "README.md": (
                    "[结果](.build/maintenance/result.json)\n"
                    '<!-- docs-evidence: {".build/maintenance/'
                    'result.json":{"candidate":null}} -->'
                ),
                ".build/maintenance/result.json": '{"candidate":null,"runId":"replacement","batch":"shared"}',
            }
        )
        self.assertIn("evidence-identity", DOCS.audit(root)["ruleCounts"])

        (root / "README.md").write_text(
            (
                "[结果](.build/maintenance/result.json)\n"
                '<!-- docs-evidence: {".build/maintenance/'
                'result.json":{"batch":"shared"}} -->'
            ),
            "utf-8",
        )
        self.assertIn("evidence-identity", DOCS.audit(root)["ruleCounts"])

    def test_unclassified_active_plan_commands_require_review(self):
        root = self.fixture(
            {
                "README.md": "[计划](docs/plans/active.md)",
                "docs/plans/active.md": "# 计划\n"
                + ROLE
                + "\n```powershell\npy missing.py\n```",
            }
        )
        report = DOCS.audit(root)
        self.assertEqual(report["checks"]["commands"]["status"], "partial")
        self.assertEqual(len(report["manualReview"]["commandTemplates"]), 1)


if __name__ == "__main__":
    unittest.main()
