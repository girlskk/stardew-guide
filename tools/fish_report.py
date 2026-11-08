"""Run the current stardew_guide.build.fish_report command from the repository."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "pipeline/src"), str(ROOT / ".build/dependencies/pylibs")]
from stardew_guide.build.fish_report import main

if __name__ == "__main__":
    main()
