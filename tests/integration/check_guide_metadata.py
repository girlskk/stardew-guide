"""Check current player help and retired provenance presentation, without a browser."""

import re
import sys
from html.parser import HTMLParser
from pathlib import Path

# Disable bytecode writes before importing local modules in standalone checks.
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))

from stardew_guide.render.guide_help import (  # noqa: E402
    domain_help,
    overview_markup,
    processing_help,
    profile_help,
    render_help,
)


class Text(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.parts = []
        self.feed(source)

    def handle_data(self, data):
        self.parts.append(data)


class HelpTree(HTMLParser):
    def __init__(self, source):
        super().__init__()
        (
            self.roots,
            self.topics,
            self.identifiers,
            self.topic_meta,
            self.priority_topics,
        ) = [], [], [], [], []
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get("id") == "guide-data-info":
            self.roots.append((tag, attrs))
        if "data-help-topic" in attrs:
            self.topics.append(attrs["data-help-topic"])
            self.topic_meta.append(
                (
                    attrs.get("data-help-section"),
                    attrs.get("data-help-label"),
                    attrs.get("data-help-description"),
                )
            )
        if "data-guide-help-overview-topic" in attrs:
            self.priority_topics.append(attrs["data-guide-help-overview-topic"])
        if "id" in attrs:
            self.identifiers.append(attrs["id"])


for profile in ("vanilla", "modded"):
    for domain in ("crops", "fish", "animals"):
        w = Path(__file__).resolve().parents[2]

        def reader(relative):
            return (w / relative).read_text("utf8")

        rendered = render_help(domain, profile, reader, hidden=domain != "animals")
        tree = HelpTree(rendered)
        assert len(tree.roots) == 1 and tree.roots[0][0] == "section"
        attrs = tree.roots[0][1]
        assert attrs["data-role"] == "guide-help"
        assert attrs["data-guide-help-domain"] == (
            "planting" if domain == "crops" else domain
        )
        assert ("hidden" in attrs) is (domain != "animals")
        assert len(tree.topics) == len(set(tree.topics)), (
            profile,
            domain,
            "duplicate help topics",
        )
        assert len(tree.priority_topics) == 3 and set(tree.priority_topics) <= set(
            tree.topics
        )
        assert all(
            section in ("rules", "conditions", "reference") and label and description
            for section, label, description in tree.topic_meta
        )
        assert tree.topics[0] not in ("scope", "sources", "environment", "events"), (
            "Practical module topics lead the page"
        )
        assert "scope" not in tree.topics and "sources" not in tree.topics
        assert len(tree.identifiers) == len(set(tree.identifiers)), (
            profile,
            domain,
            "duplicate IDs",
        )
        assert {"environment", "events"} <= set(tree.topics)
        for retired in (
            "guide-content-catalogue",
            "guide-help-mods",
            "guide-help-config",
            "animal-snapshot",
            "animal-sources",
            "来源依据",
            "核实范围",
        ):
            assert retired not in rendered, (profile, domain, retired)
        assert (
            "<!--guide-profile:" not in rendered
            and "<!--/guide-profile-->" not in rendered
        )
        assert (
            "data-help-domain=" not in rendered and "data-help-target=" not in rendered
        )
        if profile == "vanilla":
            assert 'class="modded-only"' not in rendered, (
                domain,
                "inapplicable Mod help retained",
            )
    print(
        "PASS player help:",
        profile,
        "actual rules and conditions retained; provenance UI retired",
    )

w = Path(__file__).resolve().parents[2]
templates = w / "pipeline/src/stardew_guide/render/templates"
common = (templates / "guide-help-environment.html").read_text("utf8")
for event in ["熊的知识", "5407917", "里维拉", "1056732", "5553210", "69069247"]:
    assert event in common
assert common.count('data-help-topic="events"') == 1
for domain in ["crops", "fish", "animals"]:
    rendered_domain_help = domain_help(reader, domain, "modded")
    topics = re.findall(
        'data-help-topic="([^"]+)"',
        profile_help(common, "modded") + rendered_domain_help,
    )
    assert len(topics) == len(set(topics)), domain + " help topic collision"
    assert "${" not in rendered_domain_help, domain + " help contains an unfilled slot"

marked = (
    "before<!--guide-profile:modded--><p>Mod-only rule</p><!--/guide-profile-->after"
)
assert profile_help(marked, "modded") == "before<p>Mod-only rule</p>after"
assert profile_help(marked, "vanilla") == "beforeafter"
for malformed in (
    "<!--guide-profile:unknown-->x<!--/guide-profile-->",
    "<!--guide-profile:modded-->x",
    "<!--/guide-profile-->",
    (
        "<!--guide-profile:modded--><!--guide-profile:modded-->x<!--/"
        "guide-profile--><!--/guide-profile-->"
    ),
):
    try:
        profile_help(malformed, "modded")
    except ValueError:
        pass
    else:
        raise AssertionError("Malformed explicit profile block accepted: " + malformed)
try:
    profile_help(marked, "unknown")
except ValueError:
    pass
else:
    raise AssertionError("Unknown help profile accepted")
print("PASS common player topics: environment and events across all domains")

for kind in ("planting", "processing", "fish", "animals", "cooking", "combat"):
    overview = overview_markup(kind)
    tree = HelpTree(overview)
    assert len(tree.priority_topics) == 3 and len(set(tree.priority_topics)) == 3
    assert overview.count('class="guide-help-intro"') == 1
    assert "先看这些" in overview and "<details" not in overview
for profile in ("vanilla", "modded"):
    processing = HelpTree(processing_help(reader, profile))
    assert processing.topics == [
        "processing",
        "time",
        "controls",
        "products",
        "fish-processing",
        "smoking",
        "environment",
        "events",
    ]
    assert processing.priority_topics == ["processing", "products", "fish-processing"]
    assert set(processing.priority_topics) <= set(processing.topics)
try:
    overview_markup("unknown")
except ValueError:
    pass
else:
    raise AssertionError("Unknown help overview accepted")
print(
    (
        "PASS reading priorities: six explicit modules, three linked "
        "conclusions each, short declared topic metadata"
    )
)
