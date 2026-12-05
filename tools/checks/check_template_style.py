"""Read-only layout checks for PC and mobile HTML templates.

Check literal block boundaries and placeholder syntax. Rendering tests still
own substitutions, escaping, whitespace effects and the final DOM.
"""

import argparse
import re
from html.parser import HTMLParser
from pathlib import Path
from string import Template

ROOT = Path(__file__).resolve().parents[2]
TEMPLATES = ROOT / "pipeline/src/stardew_guide/render/templates"
MOBILE = ROOT / "web/mobile/src/index.html"

# These PC fragments are inserted verbatim by renderers, without Template.substitute.
LITERAL_FRAGMENTS = {
    "crop-detail-dialog.html",
    "fish-habitat-dialog.html",
    "fish-pond-dialog.html",
    "fish-ponds.html",
    "fishing-site-dialog.html",
    "fishing-sites.html",
    "global-controls.html",
    "guide-help-animal-products.html",
    "guide-help-environment.html",
    "guide-help-fish-processing.html",
    "guide-help-fish-smoking.html",
    "processing-equipment.html",
}
BLOCKS = set(
    """
    html head body title meta link style script header footer main nav aside
    section article dialog details summary form fieldset div p h1 h2 h3 h4 h5 h6
    ol ul li dl dt dd table caption colgroup thead tbody tfoot tr th td
    figure figcaption blockquote pre
    """.split()
)


class BlockLayout(HTMLParser):
    """Report each cramped line once, allowing a short element on one line."""

    CDATA_CONTENT_ELEMENTS = (*HTMLParser.CDATA_CONTENT_ELEMENTS, "textarea", "title")

    def __init__(self):
        super().__init__()
        self.issues = {}
        self.last_tag = None
        self.in_pre = False

    def handle_starttag(self, tag, attrs):
        if self.in_pre or tag not in BLOCKS:
            return

        line, column = self.getpos()
        self.check_boundary(line, column, tag, closing=False)
        self.last_tag = (line + self.get_starttag_text().count("\n"), tag)
        self.in_pre = tag == "pre"

    def handle_endtag(self, tag):
        if tag == "pre":
            self.in_pre = False
        if self.in_pre or tag not in BLOCKS:
            return

        line, column = self.getpos()
        self.check_boundary(line, column, tag, closing=True)
        self.last_tag = (line, None)

    def check_boundary(self, line, column, tag, *, closing):
        if self.last_tag is None or self.last_tag[0] != line:
            return
        if closing and self.last_tag[1] == tag:
            return

        marker = f"</{tag}>" if closing else f"<{tag}>"
        self.issues.setdefault(line, (column + 1, f"start {marker} on a new line"))


def location(source: str, offset: int) -> tuple[int, int]:
    return source.count("\n", 0, offset) + 1, offset - source.rfind("\n", 0, offset)


def check_template(path: Path, source: str) -> list[tuple[int, int, str]]:
    issues = []
    if path == MOBILE:
        # Mask complete EJS spans without shifting HTML positions or parsing JS.
        source = re.sub(
            r"<%.*?%>",
            lambda match: re.sub(r"[^\n]", " ", match.group()),
            source,
            flags=re.DOTALL,
        )
        opening = source.find("<%")
        if opening >= 0:
            issues.append((*location(source, opening), "unclosed mobile interpolation"))
    elif path.relative_to(TEMPLATES).as_posix() not in LITERAL_FRAGMENTS:
        for match in Template.pattern.finditer(source):
            if match.group("invalid") is not None:
                issues.append(
                    (
                        *location(source, match.start()),
                        "invalid string.Template placeholder",
                    )
                )

    parser = BlockLayout()
    parser.feed(source)
    parser.close()
    issues.extend(
        (line, column, message) for line, (column, message) in parser.issues.items()
    )
    return sorted(issues)


def main() -> int:
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument(
        "files", nargs="*", type=Path, help="default: all PC and mobile HTML templates"
    )
    args = cli.parse_args()
    paths = sorted(
        {path.resolve() for path in args.files or [*TEMPLATES.rglob("*.html"), MOBILE]}
    )
    if not args.files and paths == [MOBILE]:
        cli.error(f"no HTML templates found in {TEMPLATES}")

    failures = 0
    for path in paths:
        if path != MOBILE and (
            not path.is_relative_to(TEMPLATES) or path.suffix != ".html"
        ):
            cli.error(
                f"expected {MOBILE} or an HTML template under {TEMPLATES}: {path}"
            )
        try:
            issues = check_template(path, path.read_text(encoding="utf-8-sig"))
        except (OSError, UnicodeError) as error:
            cli.error(str(error))

        for line, column, message in issues:
            print(f"{path.relative_to(ROOT)}:{line}:{column}: {message}")
        failures += len(issues)

    print(f"Template style: {len(paths)} files, {failures} issues")
    return int(failures > 0)


if __name__ == "__main__":
    raise SystemExit(main())
