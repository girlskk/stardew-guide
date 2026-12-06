"""从仓库根目录运行现役 pipeline.build.unified 命令。"""

import sys
from pathlib import Path

sys.path.insert(
    0, str(Path(__file__).resolve().parents[1] / ".build/dependencies/pylibs")
)
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from pipeline.build.unified import main

ROOT = Path(__file__).resolve().parents[1]

if __name__ == "__main__":
    main()
