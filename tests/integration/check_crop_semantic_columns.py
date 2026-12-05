"""Check semantic crop columns against actual same-batch HTML and raw models."""

import json
import sys
from pathlib import Path

# Disable bytecode writes before importing local modules in standalone checks.
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "helpers"))
from crop_semantics import verify_page  # noqa: E402
from scenario_inputs import scenario_inputs  # noqa: E402

if __name__ == "__main__":
    inputs = scenario_inputs(__doc__)
    models = inputs.read_json("results.json")
    native_inputs = inputs.read_json("extracted.json")
    embedded = verify_page(
        inputs.page("planting"),
        models,
        native_inputs=native_inputs,
        profile=inputs.data_profile,
    )
    standalone = (inputs.work.parent / "outputs" / "星露谷Mod收益全表.html").read_text(
        "utf8"
    )
    independent = verify_page(
        standalone,
        models,
        native_inputs=native_inputs,
        profile=inputs.data_profile,
        standalone=True,
    )
    print(
        json.dumps(
            {
                "profile": inputs.profile,
                "passed": True,
                "embedded": embedded,
                "standalone": independent,
            },
            ensure_ascii=False,
        )
    )
