# PC 开发与构建

> 类型：操作指南；适用：Windows Chrome 单文件手册及独立报告；状态：现役。

先完成[环境与来源准备](setup.md)。本页命令从仓库根执行，源码结构见[架构总览](../architecture/README.md)。PC 页面来自 Python 模板和 Web 资源，修改生成逻辑、模板、脚本或样式后应重建实际产物。

手写脚本、样式和 Python 模板遵守[全项目书写规范](../standards/code-style.md)，按[检查指南](testing.md#源码格式与可读性)执行。

## 使用现有手册

用 Windows Chrome 直接打开根目录 `index.html`，启用 JavaScript。HTTP 静态入口与 file 离线入口是不同验收情形，实际覆盖见[项目状态](../status.md)。

## 选择正式交付或临时验收

| 用途 | 工作目录与结果 |
| --- | --- |
| 正式交付 | 从根 `index.html` 打开统一手册。从 `.build/pc/current/vanilla/outputs/` 和 `.build/pc/current/modded/outputs/` 查看两环境的独立报告。固定构建目录保留当前一份工作产物，供装配和复验。 |
| 临时验收 | `.build/pc/tmp/` 为每次验收分配独立执行目录。对照时从根 `index.html` 与 `.build/pc/current/` 读取旧版。所选检查与文档审计全部通过后清理整批目录，失败时保留诊断材料。 |

## 运行临时验收

```powershell
py -3.12 -B -X utf8 tools/checks/accept_pc.py --mode domain --domain shell --only actual-payload
```

此例在同一批次构建候选、运行实际载荷检查及其前置检查，结束后按验收结果处理临时目录。最新精简结果写入 `.build/pc/validation/pc-temporary-acceptance.json`。更多检查范围及浏览器参数见[检查指南](testing.md#执行-pc-检查)。

发布新版本前，按实际改动验收临时候选。应保持手册内容一致的改动可选 `functional-content`，由[结构比较与性能指南](testing.md#结构比较与性能)中的命令读取旧版正式产物。完成所需的回归和新行为检查后，再运行正式构建。

## 保留候选供手动诊断

```powershell
$buildPaths = '--build-root', '.build/pc/tmp/manual-example/build'
$buildPaths += '--candidate-root', '.build/pc/tmp/manual-example/candidate'
py -3.12 -B -X utf8 tools/build_unified.py @buildPaths
```

本命令在指定目录生成两环境候选，供分步复验或保留失败现场。示例构建目录必须为空，有内容时请为本批选择新目录。候选目录下的 `validation/build-execution.json` 记录本批构建和中间件清理状态。诊断结束后按[清理流程](../architecture/cleanup-execution.md#单一维护入口)退出这批手动候选。

候选入口是 `.build/pc/tmp/manual-example/candidate/index.html`，独立报告位于同批 `build/<环境>/outputs/`。检查时指定本批候选和构建目录，脚本由构建目录定位报告。见[检查指南](testing.md#执行-pc-检查)。

如果两份完整`profile-bundle.json`已生成，只有外壳组装失败或需要重新核对组装，可复用同一批生成结果：

```powershell
py -3.12 -B -X utf8 tools/build_unified.py @buildPaths --assemble-only
```

该入口要求两份生成执行副本与全部现役`EXECUTION_INPUTS`逐字节相同，重新验证公共来源和完整产物，再组装候选。只由统一外壳消费的脚本在最终装配时从现役入口读取。回执明确`generationReused:true`及本次实际阶段。生成输入已变化时必须重新生成受影响阶段或选择新的完整构建。

## 生成本地正式手册

```powershell
py -3.12 -B -X utf8 tools/build_unified.py
```

本命令在独立工作目录生成两环境资料。内置结构和语法校验通过后切换到固定 `.build/pc/current/`，并核对其中两环境的报告。根 `index.html` 最后替换。读回已交付文件后清理本轮中间件和被替换的上一份正式工作产物。出错时按 `.build/pc/validation/build-execution.json` 确认已交付文件和失败阶段。执行范围是本地构建与交付。

正式构建通过后在 `.build/pc/current/validation/` 保存结构校验与 `pc-formal-acceptance.json`。该回执绑定本次正式入口、两套资料包和独立报告的读回结果。实际浏览器检查使用独立回执，按对应执行范围核对。

仅更新统一外壳，且游戏数据、公共证据和场景执行输入仍与固定正式工作目录一致时，可直接使用同一入口重新装配：

```powershell
py -3.12 -B -X utf8 tools/build_unified.py --assemble-only
```

首次建立固定正式工作目录、游戏数据或公共证据发生变化时执行完整构建。早先批次的接受目录和记录仍按其原批次解释。

首页和综合图鉴改动后，可用 `node tests/runtime/pc/pc-catalogue-startup.cjs` 测量正式入口。Windows Chrome 分别打开 file 与本地 HTTP，每种协议使用三个新浏览器上下文。计时从导航和实际首页点击分别读取，结束条件为全 Mod 完整目录与首屏四十行可见。结果写入 `.build/pc/validation/pc-catalogue-startup.json`。原版、部分 Mod、筛选排序及关联详情另按当前浏览器功能脚本验收。仅复验首页的单页和关联子页失败时，为 `tests/runtime/pc/home-modules.cjs` 的实际产物命令附 `--retry-only true` 和独立回执路径。

`--profile vanilla` 或 `--profile modded` 只生成指定环境，不交付统一手册；`--prepare-only` 只准备显式输入。具体参数以 [build_unified.py](../../tools/build_unified.py) 为准。

两场景候选和正式构建通过内置结构及脚本校验并读回交付后，自动清理本轮的 `rendered-profile.json`、`rendered-crop-view.json`、`rendered-fish-view.json` 和本轮专用语法检查目录。保留场景输入、`profile-bundle.json`、模型、报告和 `unified-*.html` 供装配与复验。`--assemble-only` 清理本轮语法检查目录。正式重装配改变根 `index.html` 时，同时退出上一版的覆盖核验回执，后续按需复验。单场景、仅准备或执行根在仓库 `.build` 之外时跳过自动清理。

生成、校验或交付失败时保留当轮诊断文件。自动清理失败时，命令以失败退出，构建回执分别记录已交付产物和清理阶段。自动清理沿用[唯一清理流程](../architecture/cleanup-execution.md#单一维护入口)。浏览器等进一步验收通过临时验收入口按[检查指南](testing.md#执行-pc-检查)选择。

## 独立鱼类报告与中文导出

```powershell
py -3.12 -B -X utf8 tools/fish_report.py --profile modded
py -3.12 -B -X utf8 tools/export_handbook.py
```

鱼类入口重新生成所选环境上游数据及报告，供单独诊断。命令打印该批的 `.build/pc/tmp/fish-<环境>-*/build/<环境>/outputs/` 报告路径，报告内的物品详情使用当前正式手册。诊断结束后按[清理流程](../architecture/cleanup-execution.md#单一维护入口)退出该批。中文导出复制明确手册到 `.build/pc/exports/星露谷数据手册.html`，默认不覆盖；可通过 `--source`、`--output` 指定文件，只有明确需要覆盖时使用 `--replace`。

## 修改与交付

领域规则使用显式数据与条件；页面消费结构化结果。先明确生产者、合同、消费者及检查，再合批构建。共享核心变更须检查受影响 PC 与手机消费者；仅文档变更不重建。接受产物与发布是不同步骤，见[交付与发布](release.md)。构建缓存和退出文件遵守[唯一清理流程](../architecture/cleanup-execution.md#单一维护入口)。
