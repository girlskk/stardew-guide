"""从仓库根运行手机图鉴及规划资料导出命令。"""

import sys
from pathlib import Path

if __name__ == "__main__":
    workspace = Path(__file__).resolve().parents[1]
    sys.path.insert(0, str(workspace))

    from pipeline.build.mobile_export import main

    main(workspace)
