# 检查选择与验收

> 类型：操作指南；适用：PC、共享核心、独立手机与维护工具；状态：现役。

检查以真实改动影响为范围。新增、移动或退出用例前，按[测试组织与维护规范](../standards/test-organization.md)确定归属、命名和执行入口。运行时先定位规则、合同、生产者和消费者，再选择对应检查；已接受且未受影响的结果不重复全量执行。当前接受入口和已知限制见[项目状态](../status.md)。

## 源码格式与可读性

先[安装维护工具](setup.md#代码书写工具)。按[全项目书写规范](../standards/code-style.md)检查新增和修改的源码。根 npm 命令调用[统一入口](../../tools/checks/check_style.py)，路径从仓库根指定，允许一次传入多个文件或目录。

```powershell
npm run style:check
npm run style:check -- tools/checks/check_style.py web/mobile/src/index.html
npm run style:check -- --verbose web/pc
npm run style:format -- tools/checks/check_style.py
```

- `style:check` 默认只读审计全部已接入源码。指定路径时检查整个所选文件，包含未提交和新增文件。输出按工具分组，长列表默认截取首尾，`--verbose` 展开全部诊断。工具缺失、路径无可检查文件或任一检查失败均返回非零。超过 120 字符仅提示，另看实际显示宽度。
- `style:format` 必须显式给出范围。它直接写回所选可格式化文件，随后检查，检查失败仍保留已写入的修改。Ruff 只排版，不自动修复导入或规则。Prettier 排版脚本、样式和 JSON。PowerShell 入口用 Invoke-Formatter 并保留 UTF-8 BOM 状态和统一行尾。清理工具和 HTML 模板只检查，手工调整时遵守各自合同。
- 自动发现覆盖根脚本与 JSON 配置，以及 `pipeline/`、`web/`、`tools/`、`tests/` 的 Python、JS、TS、JSX、TSX、声明、CSS、SCSS、JSON、PowerShell、HTML。排除正式和导出的根 HTML、锁文件、依赖、缓存、来源和产物。目录和扩展名见统一入口。Markdown、TOML、嵌入字符串、代码示例及特殊空白人工复核，新增类型同步更新检查范围。
- ESLint 全仓配置复用[手机与核心规则](../../tools/mobile-eslint.config.mjs)，另查控制体括号和独立变量声明。选择 TS 系列文件还会使用与 `mobile:typecheck` 相同的 TypeScript 7 编译器检查整个[手机 TypeScript 工程](../../web/mobile/tsconfig.json)，类型检查结果只覆盖该工程。`mobile:check` 的范围见[手机开发](mobile.md#选择检查)。Stylelint 核对 CSS 与 SCSS，微信 `page` 选择器只在手机 SCSS 放行。
- 模板检查识别同一行挤放的结构标签，分开处理 PC 原样片段、Python 占位符语法与手机入口插值边界。新增原样片段时同步核对检查工具的消费方式分类。变量绑定、转义、空白呈现、生成后 DOM 和编译样式仍按实际产物验证。
- 定点通过只对所选范围有效。修复本次引入的问题，区分已有诊断并如实报告。全量未通过时不得宣称全仓合规。涉及产品输入时按下文执行对应构建与功能检查，最后运行文档审计。

修改书写检查入口或模板检查器时，分别用下列隔离回归验证扫描范围、工具失败以及模板空白与嵌入代码的合同。

```powershell
py -3.12 -B -X utf8 tests/integration/test_style_entry.py
py -3.12 -B -X utf8 tests/integration/test_template_style.py
```

## 检查逐项分类

产品检查只有 `tests/` 一份来源，统一注册入口为 `tools/checks/run_checks.py`。`--domain` 选择登记领域，`--only` 选择注册检查 ID；加工相关检查按实际注册的 crops／shell 等域选择，不能自行假设存在 `--domain processing`。注册项、前置依赖、输入要求和可选浏览器／性能范围以当前源码及 `--list` 为准。普通文档修改可以单独使用下方轻量入口；产品检查实际执行后也必须经过同一文档审计才能完成。

| 层次或入口 | 实际验证范围 | 不能替代的证据 |
| --- | --- | --- |
| `check_architecture_semantics.py` | 当前六页完整装配、声明模型、两环境报告及现役资源的精确比较；输入必须同批且基线在接受前真实保留 | 构建本身、浏览器功能和性能；不能先推进基线再自比接受新实现 |
| `check_environment.py` | Python／Node／依赖和明确浏览器路径的离线预检，分别报告失败与未运行 | 安装、构建、游戏或浏览器执行 |
| `compare_browser_performance.py` | 同合同／环境、分组、方法与原预算的精简数值比较，拒绝诊断记录冒充接受结果 | 新的采样或任意不同负载间的速度比较 |
| `cleanup_workspace.ps1` 及维护契约检查 | 唯一 schema3 的预检／Plan／Apply、范围保护、空来源子树、reparse 与首错停止；测试只操作隔离夹具 | 实际用户目标的删除授权或被拒绝后的重试许可 |

各层的目录和证据要求见[测试分层](../standards/test-organization.md#先选验证层次)。下面按功能示范如何选择实际登记项。

| 功能 | 模型或组件 | 实际产物或运行时 |
| --- | --- | --- |
| 综合图鉴 | `comprehensive-catalogue-model` 核对数据和查询，`comprehensive-catalogue-view` 在模拟 DOM 验证视图接线 | `chrome-comprehensive-catalogue` 验证同批实际候选页面的目录和详情入口 |
| 鱼类状态与水域规划 | `fish-page-state` 核对状态，`fish-input-runtime` 核对模拟 DOM 的挂载和释放，`mobile-waters-planning-model` 检查手机资料进入共同模型 | `mobile-planning` 验证 H5 规划操作。微信模拟器入口见[手机开发](mobile.md#检查与输出) |
| 战斗与奖励 | `combat-model` 使用独立事实夹具，`actual-combat-model` 在 `input-set` 后核对两套同批战斗资料 | `actual-combat` 核对实际手册内嵌资料及入口。`chrome-combat-module` 验证实际页面操作 |

上表只提供常见查找入口。每次选择及依赖以 `--list` 为准。

运行时临时夹具按[构建产物的归属与生命周期](../architecture/repository-layout.md#构建产物的归属与生命周期)放在 `.build/tests/` 下。该目录的 `workspace-maintenance/boundary-tests/` 和 `workspace-maintenance/cleanup-tests/` 分别供[构建边界测试](../../tests/integration/test_build_boundaries.py)和[清理契约测试](../../tests/integration/test_cleanup_execution.py)使用，`shell-table/` 供[外壳表格测试](../../tests/integration/test_shell_tables.py)使用。用例结束时清理本次临时文件，保留暂存入口。

[手机动物导出检查](../../tests/model/test_mobile_animals_export.py)读取正式手机输入中的工匠资料，在 `.build/tests/mobile/animal-export/<本次运行>/<场景>/` 分别生成原版和 Mod 的 `animal-data.json`。每轮分配独立目录，测试结束或准备失败时释放本轮夹具。

```powershell
py -3.12 -B -X utf8 tools/checks/run_checks.py --mode quick --list
py -3.12 -B -X utf8 tools/checks/run_checks.py --mode domain --domain crops --list
py -3.12 -B -X utf8 tools/checks/run_checks.py --mode domain --domain shell --list
py -3.12 -B -X utf8 tools/checks/run_checks.py --mode mobile --list
```

这些命令只查看选择，不生成产物、不运行文档或产品检查、不写回执。每个注册项同时声明 `target`、领域、检查层次和前置依赖；`scope` 表示模型／实际产物／浏览器等检查层次，`target` 表示实际产品对象，两者不能混用。PC quick／domain／delivery 只接受 PC 或维护对象；mobile 只接受独立手机数据、质量、产物及 H5 对象。只读 `selection_contracts()` 返回各模式的真实选择并校验范围，供文档工具核对，无产品执行或文件写入。

普通 quick／domain／delivery 不自动追加性能测量；CSS 等价、导航和交互性能均按显式 scope 与匹配比较输入执行。delivery 不允许 `--only` 缩窄；新产品变更按实际影响选择必要检查，不重复已经接受且不受影响的完整检查。

实际产物和检查辅助读取当前 manifest、六页定义和环境输入，料理与战斗各有一个 gzip JSON 承载格式；无旧手册、偏好、字段、协议或路径回退。加工延期行仍按当前 manifest／原生记录引用验证。启动失败、I/O 失败、坏输入、停用／释放及迟到结果是有效负例，不能因退出旧结构而删掉这些当前行为检查。


## 执行 PC 检查

```powershell
py -3.12 -B -X utf8 tools/checks/run_checks.py --mode quick

py -3.12 -B -X utf8 tools/checks/accept_pc.py --mode domain --domain shell --only actual-payload

$environmentProbe = py -3.12 -B -X utf8 tools/checks/check_environment.py --browser
if ($LASTEXITCODE -ne 0) {
    throw ($environmentProbe | Out-String)
}
$chrome = ($environmentProbe | ConvertFrom-Json).checks | Where-Object name -eq 'chrome'
$browser = '--chrome', $chrome.executable, '--playwright', 'node_modules/playwright'
py -3.12 -B -X utf8 tools/checks/accept_pc.py --mode delivery @browser
```

上面的交付命令从环境预检取得本机 Chrome 路径，再显式传给 PC 验收。自定义安装可在预检阶段设置 `STARDEW_GUIDE_CHROME`。

`quick` 直接检查源码，使用现成的统一检查入口。临时验收入口为本批构建候选，以同批手册、模型和报告运行所选检查，且在检查与文档审计通过后清理该批目录。失败时保留工作产物和检查结果，按输出批次路径继续诊断。验收精简结论写入 `.build/pc/validation/pc-temporary-acceptance.json`。

`domain` 需要实际登记领域，可用 `--only` 选择注册检查，附加 `--browser` 才加入该模式的浏览器范围。`delivery` 要求完整选择并始终包含浏览器。加工按注册表的 crops／shell 等归属选择。运行前可用 `run_checks.py --list` 查看注册项和前置依赖。

附加 `--entity-coverage` 可在同一临时批次核对当前正式综合图鉴的实体覆盖。该检查以根 `index.html`、`.build/pc/current/` 内两套场景资料包及 `.build/pc/current/validation/pc-formal-acceptance.json` 为输入。完整台账写入本批的 `checks/`，与候选共同按批次清理，失败时留在该批供排查。通过后在正式工作目录保存精简回执 `.build/pc/current/validation/entity-coverage-validation.json`。临时候选检查和正式产物覆盖核验各自使用实际读到的产物。

```powershell
py -3.12 -B -X utf8 tools/checks/accept_pc.py --mode domain --domain shell --only actual-payload --entity-coverage
```

需要分步检查时，先按 [PC 手动候选指南](pc.md#保留候选供手动诊断) 生成同批候选，再将明确路径交给统一检查入口。假定候选与执行目录采用该指南的示例路径：

```powershell
$batchRoot = '.build/pc/tmp/manual-example'
$inputsForCheck = '--candidate', "$batchRoot/candidate/index.html"
$inputsForCheck += '--build-root', "$batchRoot/build"
$inputsForCheck += '--output', "$batchRoot/checks/check-run.json"
py -3.12 -B -X utf8 tools/checks/run_checks.py --mode domain --domain shell --only actual-payload @inputsForCheck
```

验收从 `--build-root` 指定目录的 `<环境>/outputs/` 读取独立报告，并与同批手册和场景模型核对。

PC 交付覆盖 Windows Chrome 桌面窗口、file 与 HTTP 两种静态入口。直接筛选、桌面列设置与桌面表格几何由 `chrome-pc-filter-controls`、`chrome-pc-table-settings`、`chrome-pc-table-density` 验证。涉及桌面布局或帮助的改动，根据实际影响从同批产物核对窄窗口的控件换行、表格滚动和桌面帮助。旧共同网页的触屏模拟以[历史执行记录](../architecture/mobile-integration.md)为准，独立 H5 触控模拟和微信实际产物由手机检查入口处理。

## 结构比较与性能

在替换正式产物前完成新旧对比。候选和完整模型在 `.build/pc/tmp/` 的同一批次，旧版是根 `index.html` 和 `.build/pc/current/` 中的正式场景模型及独立报告。功能发生预期变化时，按变更范围验收新行为并对未变范围做回归。正式替换之后的读回验证该次发布实际写入的内容。

本次改动应保持完整手册内容一致时，可在临时验收中选 `functional-content`。它读取正式手册及正式目录内两套完整资料包，核对其属于同一版本，再与独立候选逐页比较。此检查只验证内容一致性。需要性能采样时，按下文选择相应范围。

```powershell
py -3.12 -B -X utf8 tools/checks/accept_pc.py --mode domain --domain shell --only functional-content --only actual-payload --only actual-pages
```

需要核对完整页面装配、模型及独立报告时，可对 [手动候选](pc.md#保留候选供手动诊断) 运行架构语义检查，并指定双方的入口和构建根。

```powershell
$batchRoot = '.build/pc/tmp/manual-example'
$comparison = '--candidate', "$batchRoot/candidate/index.html"
$comparison += '--build-root', "$batchRoot/build"
$comparison += '--baseline', 'index.html'
$comparison += '--baseline-build-root', '.build/pc/current'
$comparison += '--source-root', '.'
$comparison += '--output', '.build/pc/validation/architecture-semantics-validation.json'
py -3.12 -B -X utf8 tests/integration/check_architecture_semantics.py @comparison
```

结构比较从双方构建根的 `<环境>/outputs/` 读取报告。`--verify-execution-copies` 适用于执行副本仍完整的批次。对比结果和批次身份归相应用途回执。

性能只针对本批受影响目标，在相同合同、方法、环境、负载、计时终点和预算下比较。`delivery --performance` 先从根 `index.html` 取得正式版导航前测，再从候选取得后测，两次测量使用同一本机 Chrome 和方法。样本随临时验收批次，预算见[导航性能预算](../../tests/performance/navigation-budget.json)。名称固定的旧专项前测和历史样本归 `.build/pc/validation/performance-reference/`，查阅时须核对原测环境。`--interaction-operations` 仅配合 `--mode domain --domain shell --browser --only interaction-performance --interaction-performance`。独立浏览器采样器和比较器各自使用实际的 `--operations` 参数。

[浏览器性能比较测试](../../tests/integration/test_browser_performance.py) 在 `.build/tests/browser-performance/comparison-tests/` 下创建每个用例的临时目录，写入模拟前后测和预算。测试退出时清理用例文件，保留暂存入口。

## 手机、文档与结果记录

手机命令和双端构建前置见[手机开发](mobile.md)。文档变更运行：

```powershell
py -3.12 -B -X utf8 tools/checks/check_docs.py
```

该轻量入口核对本地链接、标题锚点及明确绑定的命令、证据和事实，按分项报告范围，不构建产品。真实语义、规则归属和实际执行身份仍由本次任务集成者核对；未检查项不能冒称通过。只有修改检查器自身时，运行其定点回归 `py -3.12 -B -X utf8 tests/integration/test_documentation_check.py`；普通文案修改不重复检查器单元测试。

[查看最新文档检查](../../.build/maintenance/documentation-check.json)仅反映最近一次静态检查；分项的checked计数、not-run／partial和人工核对项须一并读取，不代表历史执行或全部语义已经通过。
<!-- docs-latest: ["../../.build/maintenance/documentation-check.json"] -->

普通统一结果写入 `.build/pc/validation/check-run.json`，手机结果写入 `mobile-check-run.json` 及相应同用途 JSON；当前结果覆盖，不归档原始操作流水。每次实际执行有独立 `runId`。产品结果先写入当前路径，再对整个文档集合运行同一只读审计，避免在覆盖前只验证到旧证据。审计结果记录为该回执的 `documentation` 字段，产品 `counts` 继续只统计已选择的产品检查；任何文档失败、审计异常或未返回通过，均使总状态失败、命令退出非零。审计失败时已执行的产品结果保持其真实身份，不为获得通过而重跑产品；修正对应文档后使用独立文档入口复核并在交付中分别说明。

结果区分通过、失败、未执行、有限复用及所读候选，模拟不写成真机。文档审计只静态读取已约定的命令形式和实际声明，不执行 Markdown 里的安装、构建、删除或发布字符串。只改文档无需重建产品，移动文档若影响检查中的路径，只补对应定点验证。
