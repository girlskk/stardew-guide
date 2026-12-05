"""Targeted renderer contract check; no product build or browser claim."""

import json
import re
import sys
from copy import deepcopy
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "pipeline/src"))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tests" / "helpers"))
from json_payload import decode_combat_payload
from stardew_guide.build.json_payload import encode_json_payload
from stardew_guide.render.combat_page import (
    CONTROLLERS,
    HEAD_RESOURCES,
    TAIL_RESOURCES,
    render_page,
)

WORK = Path(__file__).resolve().parents[2]


def main():
    data = dict(
        profile="modded",
        sources=[dict(id="V", name="原版", version="1.6.15")],
        evidence={"privateMaintenanceField": "do not show"},
        items=[],
        equipment=[],
        monsters=[],
        locations=[],
        spawns=[],
        drops=[],
        operations=[],
        skills=[],
        slayerRewards=[],
        coverage={
            "equipment": {
                "summary": "装备范围",
                "notes": [{"id": "note", "text": "实际说明"}],
                "deferred": [
                    {
                        "id": "later",
                        "name": "后期资料",
                        "text": "缺失字段",
                        "conditionText": "可核实后补齐",
                    }
                ],
                "notEnabled": [
                    {
                        "id": "(TR)explicit-extension",
                        "name": "同名装备",
                        "text": "原生说明",
                        "conditionText": "已证扩展条件",
                    }
                ],
            },
            "rules": {
                "summary": "规则范围",
                "limitations": [{"id": "limit", "text": "真实限制"}],
                "deferred": [],
                "inactive": [
                    {
                        "id": "disabled",
                        "text": "当前可用性未成立",
                        "sourceRefs": ["fixture:current-native"],
                    }
                ],
            },
        },
    )
    resources = (*HEAD_RESOURCES, *CONTROLLERS, *TAIL_RESOURCES)

    def source(name):
        if name.endswith(".html"):
            return (WORK / name).read_text("utf8")
        assert name in resources or name in (
            "web/pc/ui/tokens.css",
            "web/pc/features/combat/report.css",
        )
        return "/* declared resource */"

    class Assembly:
        def __init__(self):
            self.parameters = []

        def parameter(self, name, value, *, kind):
            self.parameters.append((name, kind))
            return value

    assembly = Assembly()
    html = render_page(
        data,
        source,
        assembly=assembly,
        encoded_payload=encode_json_payload(data, format="stardew-combat-data-gzip"),
    )
    for coverage in (
        None,
        {},
        {"summary": "旧结构"},
        {"equipment": {"summary": "缺必填列表"}, "rules": data["coverage"]["rules"]},
    ):
        invalid = dict(data, coverage=coverage)
        try:
            render_page(invalid, source, encoded_payload="explicit-current-payload")
        except ValueError as error:
            assert "coverage" in str(error)
        else:
            raise AssertionError(
                "Missing current help facts must fail rather than render empty coverage"
            )
    for section, key in (("equipment", "notes"), ("rules", "limitations")):
        for entry in ("旧字符串说明", {"id": "without-text"}):
            invalid = deepcopy(data)
            invalid["coverage"][section][key] = [entry]
            try:
                render_page(invalid, source, encoded_payload="explicit-current-payload")
            except ValueError as error:
                assert "coverage" in str(error)
            else:
                raise AssertionError(
                    "Old or incomplete coverage records cannot receive guessed text"
                )
    try:
        render_page(
            dict(data, profile="unknown"),
            source,
            encoded_payload=encode_json_payload(
                data, format="stardew-combat-data-gzip"
            ),
        )
    except ValueError as error:
        assert "valid profile" in str(error)
    else:
        raise AssertionError("Combat rendering must reject an unknown profile")
    carrier = re.search(
        r'<script id="combat-data" type="application/json">(.*?)</script>', html, re.S
    )
    assert carrier and decode_combat_payload(carrier[1]) == data
    assert set(json.loads(carrier[1])) == {"format", "bytes", "data"}
    for text in (
        "缺失字段",
        "真实限制",
        "实际说明",
        "补充规则与待补资料",
        "已证扩展条件",
    ):
        assert text in html
    visible = html.split('<script id="combat-data"')[0]
    for retired in (
        "装备范围",
        "规则范围",
        "来源与版本",
        'data-help-topic="sources"',
        "1.6.15",
        "privateMaintenanceField",
    ):
        assert retired not in visible
    assert "${" not in html
    assert "<pre" not in html
    assert (
        "攻击速度（原生值）" in html and "trunc((s+8)/2)" in html and "Type=2" in html
    )
    assert "privateMaintenanceField" not in html.split('<script id="combat-data"')[0]
    assert ("data:combat-data", "data") in assembly.parameters
    assert ("view:combat-help", "markup") in assembly.parameters
    assert len(resources) == len(set(resources))
    print(
        (
            "PASS combat renderer: explicit declared resources, PageAssembly "
            "parameters, shared priorities, real rules and missing facts "
            "retained; source/version presentation retired."
        )
    )


if __name__ == "__main__":
    main()
