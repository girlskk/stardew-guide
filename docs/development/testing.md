# 检查选择与验收

> 类型：操作指南；适用：PC、共享核心、独立手机与维护工具；状态：现役。

检查以真实改动影响为范围。先定位规则、合同、生产者和消费者，再选择对应检查；已接受且未受影响的结果不重复全量执行。当前接受入口和已知限制见[项目状态](../status.md)。

## 检查逐项分类

产品检查只有 `tests/` 一份来源，统一注册入口为 `tools/checks/run_checks.py`。`--domain` 选择登记领域，`--only` 选择注册检查 ID；加工相关检查按实际注册的 crops／shell 等域选择，不能自行假设存在 `--domain processing`。注册项、前置依赖、输入要求和可选浏览器／性能范围以当前源码及 `--list` 为准。普通文档修改可以单独使用下方轻量入口；产品检查实际执行后也必须经过同一文档审计才能完成。

| 层次或入口 | 实际验证范围 | 不能替代的证据 |
| --- | --- | --- |
| `tests/model/` | 独立公式、原生身份、合法条件、边界、当前状态规范化与注入式存储；预期不能由被测实现自证 | 实际产物连接、Chrome 行为、视觉或性能 |
| `tests/integration/` | 当前契约、页面资源／输入绑定、生命周期、DOM 组件、实际候选模型／报告及完整装配 | 未运行的真实浏览器、触摸模拟和发布验收 |
| `tests/browser/` | PC 使用明确同批实际产物的 Windows Chrome file／HTTP；独立 H5 通过 mobile 模式运行实际手机构建的 Chrome 视口／触摸模拟 | Android 真机、微信运行、未约定浏览器或未经执行的性能预算 |
| `tests/helpers/`、`tests/fixtures/` | 当前公开检查辅助、DOM／HTTP／输入读取与独立小型预期 | 产品运行模块；产品不得反向导入或截取测试源码 |
| `check_architecture_semantics.py` | 当前六页完整装配、声明模型、两环境报告及现役资源的精确比较；输入必须同批且基线在接受前真实保留 | 构建本身、浏览器功能和性能；不能先推进基线再自比接受新实现 |
| `check_environment.py` | Python／Node／依赖和明确浏览器路径的离线预检，分别报告失败与未运行 | 安装、构建、游戏或浏览器执行 |
| `compare_browser_performance.py` | 同合同／环境、分组、方法与原预算的精简数值比较，拒绝诊断记录冒充接受结果 | 新的采样或任意不同负载间的速度比较 |
| `cleanup_workspace.ps1` 及维护契约检查 | 唯一 schema3 的预检／Plan／Apply、范围保护、reparse 与首错停止；测试只操作隔离夹具 | 实际用户目标的删除授权或被拒绝后的重试许可 |

```powershell
py -3.12 -B -X utf8 tools/checks/run_checks.py --mode quick --list
py -3.12 -B -X utf8 tools/checks/run_checks.py --mode domain --domain crops --list
py -3.12 -B -X utf8 tools/checks/run_checks.py --mode domain --domain shell --list
```

这些命令只查看选择，不生成产物、不运行文档或产品检查、不写回执。每个注册项同时声明 `target`、领域、检查层次和前置依赖；`scope` 表示模型／实际产物／浏览器等检查层次，`target` 表示实际产品对象，两者不能混用。PC quick／domain／delivery 只接受 PC 或维护对象；mobile 只接受独立手机数据、质量、产物及 H5 对象。只读 `selection_contracts()` 返回各模式的真实选择并校验范围，供文档工具核对，无产品执行或文件写入。

普通 quick／domain／delivery 不自动追加性能测量；CSS 等价、导航和交互性能均按显式 scope 与匹配比较输入执行。delivery 不允许 `--only` 缩窄；新产品变更按实际影响选择必要检查，不重复已经接受且不受影响的完整检查。

当前实际产物和检查辅助只读取 v7 manifest、六页 definition 与环境输入，料理／战斗事实使用各自唯一 gzip JSON 格式；无旧手册、偏好、字段、协议或路径回退。加工延期行仍按当前 manifest／原生记录引用验证。启动失败、I/O 失败、坏输入、停用／释放及迟到结果是有效负例，不能因退出旧结构而删掉这些当前行为检查。


## 执行 PC 检查

```powershell
py -3.12 -B -X utf8 tools/checks/run_checks.py --mode quick
py -3.12 -B -X utf8 tools/checks/run_checks.py --mode domain --domain crops --candidate .build/manual-validation/candidate/index.html --build-root .build/manual-validation/build --reports-root .build/manual-validation/candidate/outputs/reports
py -3.12 -B -X utf8 tools/checks/run_checks.py --mode delivery --candidate .build/manual-validation/candidate/index.html --build-root .build/manual-validation/build --reports-root .build/manual-validation/candidate/outputs/reports --chrome "C:/Program Files/Google/Chrome/Application/chrome.exe" --playwright node_modules/playwright
```

先按 [PC 指南](pc.md) 生成同批候选。`domain` 需要实际登记领域，`--browser` 才加入该模式的浏览器范围；`delivery` 必须完整选择且始终要求浏览器。加工按注册表的实际 crops／shell 等归属检查，不存在可假定的 processing 领域参数。`--list` 可在运行前查看注册项及前置依赖。

PC 交付不再登记旧共同手机呈现的整组触摸流程，也不提供 WebKit 验收参数。现存混合脚本中的桌面列设置、直接筛选和桌面密度由 `chrome-pc-filter-controls`、`chrome-pc-table-settings`、`chrome-pc-table-density` 明确选择各自桌面 cases；这些分支实际创建无触摸的桌面上下文。PC 公共分页、语义列、设备选择和生命周期检查继续按真实职责保留。选择器拒绝退役触摸脚本重新进入注册，也拒绝共享脚本省略 cases 或带入窄屏分支；不能仅因文件名包含 mobile 就裁掉有效 PC 检查。旧脚本的物理保留不构成当前手机验收承诺。

## 结构比较与性能

架构语义入口为 `tests/integration/check_architecture_semantics.py`。对新候选接受时，基线必须是变更前真实保留的接受集合；不能先推进基线，再用自己证明自己。基准推进后的正式读回可使用当前接受输入，但必须标成读回身份。

```powershell
py -3.12 -B -X utf8 tests/integration/check_architecture_semantics.py --candidate "<本批候选index>" --build-root "<本批模型目录>" --reports-root "<本批报告目录>" --baseline "<明确功能基准目录>" --baseline-build-root "<该基准的接受模型目录>" --source-root . --output outputs/checks/current/architecture-semantics-validation.json
```

`--verify-execution-copies` 只用于清理前完整执行副本的真实核对，清理后不能声称重读已退出文件。当前功能基准位于 `outputs/checks/current/functional-baseline/`；具体接受模型根由当前接受记录确定。

性能只针对本批受影响目标，在明确相同合同、方法、环境、负载、计时终点和原预算下比较。`--performance` 属于 delivery；`--interaction-operations` 仅配合 `--mode domain --domain shell --browser --only interaction-performance --interaction-performance`。独立浏览器采样器／比较器使用其实际 `--operations` 参数，不能混用。

## 手机、文档与结果记录

手机命令和双端构建前置见[手机开发](mobile.md)。文档变更运行：

```powershell
py -3.12 -B -X utf8 tools/checks/check_docs.py
```

该轻量入口核对本地链接、标题锚点及明确绑定的命令、证据和事实，按分项报告范围，不构建产品。真实语义、规则归属和实际执行身份仍由本次任务集成者核对；未检查项不能冒称通过。只有修改检查器自身时，运行其定点回归 `py -3.12 -B -X utf8 tests/integration/test_documentation_check.py`；普通文案修改不重复检查器单元测试。

[查看最新文档检查](../../outputs/checks/current/documentation-check.json)仅反映最近一次静态检查；分项的checked计数、not-run／partial和人工核对项须一并读取，不代表历史执行或全部语义已经通过。
<!-- docs-latest: ["../../outputs/checks/current/documentation-check.json"] -->

普通统一结果写入 `outputs/checks/current/check-run.json`，手机结果写入 `mobile-check-run.json` 及相应同用途 JSON；当前结果覆盖，不归档原始操作流水。每次实际执行有独立 `runId`。产品结果先写入当前路径，再对整个文档集合运行同一只读审计，避免在覆盖前只验证到旧证据。审计结果记录为该回执的 `documentation` 字段，产品 `counts` 继续只统计已选择的产品检查；任何文档失败、审计异常或未返回通过，均使总状态失败、命令退出非零。审计失败时已执行的产品结果保持其真实身份，不为获得通过而重跑产品；修正对应文档后使用独立文档入口复核并在交付中分别说明。

结果区分通过、失败、未执行、有限复用及所读候选，模拟不写成真机。文档审计只静态读取已约定的命令形式和实际声明，不执行 Markdown 里的安装、构建、删除或发布字符串。只改文档无需重建产品，移动文档若影响检查中的路径，只补对应定点验证。
