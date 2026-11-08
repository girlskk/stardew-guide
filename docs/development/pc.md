# PC 开发与构建

> 类型：操作指南；适用：Windows Chrome 单文件手册及独立报告；状态：现役。

先完成[环境与来源准备](setup.md)。本页命令从仓库根执行，源码结构见[架构总览](../architecture/README.md)。PC 页面来自 Python 模板和 Web 资源，修改生成逻辑、模板、脚本或样式后应重建实际产物。

## 使用现有手册

用 Windows Chrome 直接打开根目录 `index.html`，启用 JavaScript。HTTP 静态入口与 file 离线入口是不同验收情形，实际覆盖见[项目状态](../status.md)。

## 构建候选供开发检查

```powershell
py -3.12 -B -X utf8 tools/build_unified.py --build-root .build/manual-validation/build --candidate-root .build/manual-validation/candidate
```

本命令生成完整两环境候选，根目录正式 `index.html` 不被替换。示例执行目录必须为空；已有内容时选择本批新的明确目录。仅复制生产清单声明的输入，普通构建不采集、不读取个人存档，也不使用旧报告恢复事实。

候选入口是 `.build/manual-validation/candidate/index.html`，独立报告位于候选目录的 `outputs/reports/`。检查必须同时指定本批候选、模型执行目录与报告目录，见[检查指南](testing.md)。

## 生成本地正式手册

```powershell
py -3.12 -B -X utf8 tools/build_unified.py
```

本命令完成当前构建自检后，向仓库根交付报告和回执，最后替换正式 `index.html`；不会提交或发布。构建失败应依据回执说明实际交付进度，不假定所有输出一起回滚。需要检查候选时采用上一节的 `--candidate-root`。

`--profile vanilla` 或 `--profile modded` 只生成指定环境，不交付统一手册；`--prepare-only` 只准备显式输入。具体参数以 [build_unified.py](../../tools/build_unified.py) 为准。

## 独立鱼类报告与中文导出

```powershell
py -3.12 -B -X utf8 tools/fish_report.py --profile modded
py -3.12 -B -X utf8 tools/export_handbook.py
```

鱼类入口重新生成所选环境上游数据及报告，输出在 `outputs/reports/<环境>/`，不更新统一手册。中文导出复制明确手册到 `outputs/exports/星露谷数据手册.html`，默认不覆盖；可通过 `--source`、`--output` 指定文件，只有明确需要覆盖时使用 `--replace`。

## 修改与交付

领域规则使用显式数据与条件；页面消费结构化结果。先明确生产者、合同、消费者及检查，再合批构建。共享核心变更须检查受影响 PC 与手机消费者；仅文档变更不重建。接受产物与发布是不同步骤，见[交付与发布](release.md)。构建缓存和退出文件遵守[唯一清理流程](../architecture/cleanup-execution.md#单一维护入口)。
