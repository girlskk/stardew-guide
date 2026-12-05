"""从仓库根目录运行现役 stardew_guide.build.unified 命令。"""

import sys
from pathlib import Path

sys.path.insert(
    0, str(Path(__file__).resolve().parents[1] / ".build/dependencies/pylibs")
)
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "pipeline/src"))

from stardew_guide.build.unified import main

ROOT = Path(__file__).resolve().parents[1]

if __name__ == "__main__":
    main()
