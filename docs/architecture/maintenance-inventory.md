# 当前维护清单

> 类型：维护清单；适用：源码、来源、依赖与本地产物；状态：现役。

本页说明哪些文件由谁消费、为什么保留，以及到哪里读取机器事实。目录全貌见[源码职责](repository-layout.md)，操作见[开发指南](../development/setup.md)，当前实现、验收和发布身份统一见[项目状态](../status.md)。不在本页维护当前字节数、实体总数、检查数量或历史批次索引。

## 版本管理与文件分类

自有源码、模板、样式、有效检查、维护工具、独立小夹具、依赖声明、AGENTS 和 docs 由 Git 管理。`index.html` 是唯一纳管的正式生成产物；H5、微信、独立报告和检查结果按本地输出管理。暂存、提交、推送和发布是不同操作，不因构建或整理文档自动执行。

| 文件或目录，相对仓库根 | 真实职责与消费者 | 主说明 |
| --- | --- | --- |
| `tools/build_unified.py`、`tools/fish_report.py` | PC 统一交付与独立鱼类报告入口 | [PC 开发](../development/pc.md) |
| `pipeline/src/stardew_guide/build/stages/` 及包内适配 | 现役生成阶段与职责明确的包内适配；只按真实消费者保留 | [迁移映射](migration.md) |
| `pipeline/src/stardew_guide/data/`、`domain/` | 来源适配、明确事实与纯规则；文件和环境由适配边界准备，规则只消费显式输入 | [数据流](data-pipeline.md) |
| `pipeline/src/stardew_guide/render/` 及其 `templates/` | 页面模型、结构化投影与 Python 渲染的 HTML 模板 | [数据流](data-pipeline.md) |
| `pipeline/src/stardew_guide/build/`、`pipeline/src/stardew_guide/build/handbook_payload.py` | 生产输入声明、片段组合和交付；不改变领域规则 | [明文手册](plaintext-handbook.md) |
| `web/pc/{contracts,features,ui,platform,shell}/` | PC 数据合同、应用、状态、视图、公共控件及外壳。PC 筛选／规划分组与列设置资源由 presentation.js 和 presentation.css 提供 | [PC 运行时](pc-runtime.md) |
| `web/core/` | 纯领域合同、查询与跨端计算，包含 TypeScript 和 JavaScript 模块 | [共享边界](README.md#两条交付链与共享边界) |
| `web/mobile/` | 独立 React／TypeScript／Taro 工程；页面、状态和平台 I/O 由手机端拥有 | [手机开发](../development/mobile.md) |
| `tools/` | 检查、采集、导出、共享核心和手机构建及唯一清理入口；产品源码不反向导入工具 | [检查指南](../development/testing.md)、[采集约定](source-tools.md) |
| `tests/` | 有效检查、辅助和独立预期；不复制进产品执行目录 | [检查分层](../development/testing.md#检查逐项分类) |
| 根 `requirements-*.txt`、`package.json`、`package-lock.json` | 安装声明、命令与唯一根 npm 锁文件；子工程不建立第二份安装锁 | [环境准备](../development/setup.md) |
| `data_sources/` | 已采集游戏／Mod 事实、语义证据和图标；按下节真实消费者保留 | [采集约定](source-tools.md) |
| `.build/pc/current/<环境>/outputs/`、`.build/pc/exports/` | 同批 PC 独立报告与按需中文手册导出 | [PC 开发](../development/pc.md) |
| `.build/pc/current/validation/`、`.build/pc/validation/`、`.build/pc/release/` | 正式批次验证、PC 构建尝试和检查、线上发布各归实际身份 | [PC 开发](../development/pc.md) |
| `.build/mobile/validation/`、`.build/mobile/<端>/validation/` | 手机双端和单端验收的当前精简结果 | [手机开发](../development/mobile.md) |
| `.build/maintenance/`、`tests/performance/` | 工作区维护结果和清理清单、受控的性能预算 | [检查指南](../development/testing.md) |
| `.build/` | 可再生执行缓存、当前有效接受输入及共享核心／手机／工具构建；不能整体视为可删缓存 | [清理合同](cleanup-execution.md) |
| `.codex/`、本地依赖安装与原始来源 | 本机配置与安装环境，不作为自有源码纳管；保留与否取决于真实消费者 | 根 `.gitignore` 与[清理合同](cleanup-execution.md) |

根 `.gitignore` 声明公共来源可纳管的范围，包括资产与图像 manifest、`catalogues/`、`evidence.json`、按签名唯一保存的原生成员及明确列出的有限语义／本地化 JSON。原始游戏资产、作者来源树及未开放的完整 C# 证据按本地生产输入保留。设备获取、实体详情、装备、饰品名称和动物等用途共用这套公共元数据与证据边界。

2026-11-20 复核时，当前维护工作树已使用公共来源布局，`git ls-files -- data_sources` 仍列出此前按批次和用途分设的清单。源码克隆能取得的范围取决于所检出版本实际跟踪的文件，环境准备仍按[来源准备](../development/setup.md#来源准备)核对完整的生产输入。

手机工具产生的 `web/mobile/.swc/` 编译插件缓存与本地安装依赖一样不纳入源码提交。`.gitattributes` 的 `* -text` 保留源码、模板、资源和正式产物的现有字节，不禁用文本 diff；不修改用户 Git 全局配置，不隐式统一混合换行。只改版本管理边界不意味着升级来源快照或推进功能基准。

## 来源与真实消费者

生产来源按稳定 ID 读取，按[公共来源合同](data-pipeline.md#公共来源的归并合同)维护唯一现役内容；版本、目录内容与声明文件以相应 manifest 和实际适配器为准。清单不是可重新分发游戏数据的声明；未纳入 Git 的原始证据仍可能是必要输入。

<!-- docs-sources: ../../pipeline/src/stardew_guide/build/inputs.py -->

| 来源，相对 `data_sources/` | 直接读取者或用途 |
| --- | --- |
| `assets/` | 唯一原生资产及作者内容库；`public_assets.py`按原生资产键读取，作物、鱼类、动物、料理、战斗与各端共用。版本、原生归属、条件差异及文件来源由本库manifest登记 |
| `evidence.json`、`semantics/` | `public_evidence.py`按稳定证据ID读取；完整原生成员IL按签名唯一保存，有限用途文档只引用成员ID。生产与人工核对的用途及真实消费者在同一索引维护 |
| `icons/` | `public_icons.py`提供按qualified原生ID、明确变体及图像用途唯一保存的原生图片；PC导航、料理与手机共用。端内分包只在构建输出中生成 |
| `catalogues/`、`facts/` | 原生事实及规则适配的显式选择索引和已核实结构化资料；索引引用公共资产、作者内容和语义，不复制来源实体，不按采集日期或调用端选包 |
| `textures/` | 仍由真实精灵采集工具消费的原始纹理证据；游戏原图和已采集的内容修改有明确来源，替换纹理不改变实体身份 |

新增字段同时登记类型、单位、空值、来源、场景和版本；新增来源接入当前清单、实际读取者、构建输入与适用检查。快照升级和代码结构迁移分别维护；不得按日期、扩展名、Git 未跟踪状态或旧 review 是否提及来判断保留价值。

## 构建与机器事实入口

| 事实 | 权威入口与边界 |
| --- | --- |
| PC 生产输入、命令入口与资源 | `pipeline/src/stardew_guide/build/inputs.py` 的 `EXECUTION_INPUTS`、`ENTRY_INPUTS` 与 `RESOURCE_FILES`；新增模块必须同批接入导入、实际消费者和检查 |
| 构建阶段及数据装配 | [数据流](data-pipeline.md)与实际 `tools/build_unified.py`；只复制显式生产输入，不递归带入 tests／tools 或旧报告 |
| 共享核心与手机产物 | `tools/build_core.cjs`、`tools/export_mobile.py`、`tools/mobile.mjs`；输出职责见[目录说明](repository-layout.md) |
| 数据 schema、存储键与公开接口 | [架构合同索引](README.md#领域与公共合同索引)中对应所有者；不另维护易漂移的版本矩阵 |
| 当前正式产物、接受输入与发布 | [项目状态](../status.md)指向实际回执、保留输入及独立 review；历史输出字节不作为当前事实 |
| 发布前功能对照 | 根 `index.html`、`.build/pc/current/` 内同一正式版本的完整场景资料包及报告。候选来自 `.build/pc/tmp/`；替换前完成对照，检验结论与版本身份归回执。 |
| 产品检查选择 | `tools/checks/run_checks.py` 注册表及 `--list`；文档轻量检查另由 `tools/checks/check_docs.py` 执行 |
| 综合图鉴覆盖核验 | `tools/checks/entity_coverage_inventory.py` 和 `tests/integration/check_entity_coverage_inventory.py` 读取正式 `index.html` 及其 `.build/pc/current/` 场景资料。完整台账随 `.build/pc/tmp/` 本批验收清理，精简回执归被核验的正式工作目录。具体命令和输出见[检查指南](../development/testing.md#执行-pc-检查)。 |

覆盖生成器由一次 `entity_descriptions.cjs` 读取同批资源与数据槽，消费领域轻量 describe 和职业纯模型，记录原生身份、详情目标、分类、核心事实、获取与覆盖状态；不遍历完整 facet，也不成为产品输入。实际综合图鉴由公开 entries 和目录模型组合。已枚举数量、known／partial／unknown 与尚未评估分别表达，不把目录计数当作全游戏资料已经穷尽。维护台账通过不代表重新执行产品、浏览器或性能验收。

## 依赖声明与保留条件

普通构建与产品依赖的精确版本只在根依赖声明与锁文件维护。安装和预检的 CLI／环境优先级、错误行为见[环境准备](../development/setup.md#依赖声明与可发现运行环境)；可选的微信实际运行验收依赖按下表的独立用途管理。

| 依赖 | 真实消费者与保留条件 |
| --- | --- |
| Python 普通构建包 | 根 `requirements-build.txt`；普通来源读取及构建需要 json5，不要求 CLR 或游戏安装 |
| Python 采集包 | 根 `requirements-sources.txt`；pythonnet、clr_loader、cffi、pycparser 仅用于需要它们的采集工作 |
| `.build/dependencies/pylibs/` | 统一构建及手机数据导出的来源校验要求来源根内的 `json5` 本地包。依赖位置、预检与安装方式见[来源准备](../development/setup.md#来源准备)，按实际消费者保留 |
| 书写检查依赖 | 根 npm 锁定前端工具，`.build/dependencies/style-python/` 和 `.build/dependencies/powershell/` 分别供 Ruff 和 PSScriptAnalyzer 使用，缓存归 `.build/ruff/`。安装见[代码书写工具](../development/setup.md#代码书写工具)。这些工具不进入产品载荷。 |
| 根 npm 依赖 | PC core 的 esbuild、独立 Taro 手机工程、工匠分包中纯JS gzip解码的fflate及Playwright等维护检查；统一由根 npm 锁定安装 |
| `.build/dependencies/html-qa/basichtml.cjs` | 仍被实际 DOM 检查使用的登记单文件；来源与版本由 `package.json` 的 `stardewGuide.vendoredDom` 维护，不能仅因 npm 安装同包就删除 |
| `.build/dependencies/wechat-qa/` | 官方 npm `miniprogram-automator`，连接微信开发者工具执行实际产物抽样运行。图鉴实体图标检查使用同一安装中的 `pngjs` 和 `jpeg-js` 解码产物 PNG 与模拟器截图。本机验收版本由此目录的 package.json／package-lock.json 锁定，依赖仅用于本机验收。保留至微信待验收与必要复验结束，实际消费者退出后按唯一清理入口处理 |
| Windows Google Chrome | 实际 PC／H5 浏览器检查；路径和版本由当前执行报告记录 |

html-qa 的来源曾完成官方 npm 文件直接字节比较，原验收保留其历史身份。当前离线预检只核对登记、路径、版本、存在性与 API，不联网、不生成指纹，也不声称每次重做上游比较。只有安装包替代全部真实消费者并完成验收后，登记的本地 fallback 才能退出。

pylibs 中无实际消费者的额外包不自动成为项目必需项；例如现有 Markdown 包没有当前源码消费者。清理必须按具体目标核对，并执行[单一维护入口](cleanup-execution.md#单一维护入口)；本页的保留条件不授予删除权限。
