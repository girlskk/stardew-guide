"""Exercise template layout diagnostics without formatting product HTML."""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tools/checks"))
import check_template_style as style  # noqa: E402

PC = style.TEMPLATES / "example.html"


class TemplateStyleTests(unittest.TestCase):
    def test_inline_content_and_sensitive_whitespace(self):
        source = (
            '<section\n  title="${label}"\n>\n'
            "  <p>$name <b>$$</b><span>!</span></p>\n"
            "  <pre><div><div>  </div></div></pre>\n"
            "  <textarea><div><div></textarea>\n"
            '  <script>const text = "<p><p>";</script>\n'
            "  <!-- <div><div> -->\n"
            "</section>"
        )
        self.assertEqual(style.check_template(PC, source), [])

    def test_packed_blocks_report_once_per_line_including_closing_tags(self):
        source = "<table><tr><td>$value</td>\n</tr></table>"
        issues = style.check_template(PC, source)
        self.assertEqual([(row, col) for row, col, _ in issues], [(1, 8), (2, 6)])

    def test_python_placeholders_only_apply_to_substituted_fragments(self):
        source = "<p>\n  ${invalid-name}\n</p>"
        self.assertEqual(style.check_template(PC, source)[0][:2], (2, 3))
        literal = style.TEMPLATES / "global-controls.html"
        self.assertEqual(style.check_template(literal, source), [])

    def test_mobile_interpolation_preserves_positions_and_allows_dollars(self):
        source = '<%= "<p><p>" %>\n<p>$</p><p>x</p>'
        issues = style.check_template(style.MOBILE, source)
        self.assertEqual([(row, col) for row, col, _ in issues], [(2, 9)])
        self.assertIn("unclosed", style.check_template(style.MOBILE, "<%= x")[0][2])


if __name__ == "__main__":
    unittest.main()
