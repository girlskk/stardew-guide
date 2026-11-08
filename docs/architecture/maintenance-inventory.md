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
| `pipeline/src/stardew_guide/render/`、`render/templates/` | 页面模型、结构化投影与唯一 HTML 模板；不解析旧产物恢复业务 | [数据流](data-pipeline.md) |
| `pipeline/src/stardew_guide/build/`、`pipeline/src/stardew_guide/build/handbook_payload.py` | 生产输入声明、片段组合和交付；不改变领域规则 | [明文手册](plaintext-handbook.md) |
| `web/pc/{contracts,features,ui,platform,shell}/` | PC 数据合同、应用、状态、视图、公共控件及外壳；旧共同窄屏资源中的 PC 消费者继续保留 | [PC 运行时](pc-runtime.md) |
| `web/core/` | 已具有真实消费者的纯 TypeScript 合同、鱼类／作物／采集品／装备查询及职业目录；不依赖任一前端或平台 | [手机开发合同](mobile-development.md) |
| `web/mobile/` | 独立 React／TypeScript／Taro 工程；页面、状态和平台 I/O 由手机端拥有 | [手机开发](../development/mobile.md) |
| `tools/` | 检查、采集、导出、共享核心和手机构建及唯一清理入口；产品源码不反向导入工具 | [检查指南](../development/testing.md)、[采集约定](source-tools.md) |
| `tests/` | 有效检查、辅助和独立预期；不复制进产品执行目录 | [检查分层](../development/testing.md#检查逐项分类) |
| 根 `requirements-*.txt`、`package.json`、`package-lock.json` | 安装声明、命令与唯一根 npm 锁文件；子工程不建立第二份安装锁 | [环境准备](../development/setup.md) |
| `data_sources/` | 已采集游戏／Mod 事实、语义证据和图标；按下节真实消费者保留 | [采集约定](source-tools.md) |
| `outputs/reports/`、`outputs/exports/` | 独立报告与按需中文导出；不成为数据生产输入 | [PC 开发](../development/pc.md) |
| `outputs/checks/current/` | 同用途覆盖的机器结果及仍在比较的基准；过往 review 保留自己的执行身份 | [检查指南](../development/testing.md) |
| `.build/` | 可再生执行缓存、当前有效接受输入及共享核心／手机／工具构建；不能整体视为可删缓存 | [清理合同](cleanup-execution.md) |
| `.codex/`、本地依赖安装与原始来源 | 本机配置与安装环境，不作为自有源码纳管；保留与否取决于真实消费者 | 根 `.gitignore` 与[清理合同](cleanup-execution.md) |

精确纳管例外由根 `.gitignore` 维护；它仅开放明确项目元数据和有限语义／图标证据，不包含原始 Mod 自身的全部 manifest。设备获取、实体详情来源只开放各自项目 manifest，手机装备、饰品名称、设备和动物证据与其它现役有限采集证据按同一边界纳管。手机工具产生的 `web/mobile/.swc/` 编译插件缓存与本地安装依赖一样不纳入源码提交。`.gitattributes` 的 `* -text` 保留源码、模板、资源和正式产物的现有字节，不禁用文本 diff；不修改用户 Git 全局配置，不隐式统一混合换行。只改版本管理边界不意味着升级来源快照或推进功能基准。

## 来源与真实消费者

生产来源按稳定 ID 读取，版本、目录内容与声明文件以相应 manifest 和实际适配器为准。清单不是可重新分发游戏数据的声明；未纳入 Git 的原始证据仍可能是必要输入。

<!-- docs-sources: ../../pipeline/src/stardew_guide/build/inputs.py -->

| 来源，相对 `data_sources/` | 直接读取者或用途 |
| --- | --- |
| `2026-10-02/` | `guide_context.py` 及基础作物、鱼类、动物和物品适配；原版／Mod 当前资产与内容归属 |
| `2026-10-02-device-acquisition/` | `device_acquisition.py`；设备获取事实 |
| `equipment-acquisition-2026-11-01/` | `data/device_acquisition.py`；已核实设备获取方法、设施、交换与报价语义，构建校验其声明版本与文件 |
| `2026-10-03-woody-acquisition/` | `woody_acquisition.py`；木本获取事实 |
| `cooking-2026-10-18/` | `data/cooking_sources.py`、物品归属读取及料理页面模型；配方、物品与实际来源 |
| `combat-2026-10-25/` | `data/combat_sources.py`、战斗规则／装备适配及钓点到达条件；原生战斗与地点证据 |
| `combat-player-information-2026-10-28/` | 战斗规则、玩家资料和钓点到达适配 |
| `combat-trinket-appearance-2026-10-30/` | `data/combat_rules.py`；饰品外观规则 |
| `pig-planning-2026-10-28/` | `data/pig_planning.py`；猪与松露规划事实 |
| `entity-detail-content-2026-11-07/` | `data/item_details.py`、`data/fishing_access.py`；普通物品自身资料与地点到达条件 |
| `semantic-evidence/` | `data/semantic_evidence.py` 按稳定证据 ID 提供游戏语义；规则、采集与独立检查按声明消费 |
| `navigation-icons-v3.json` | `data/navigation_icons.py` 与统一构建；PC 导航图标 |
| `mobile-fish-icons-2026-11-07.json` | `tools/sources/collect_mobile_fish_icons.py` 采集，`tools/export_mobile.py` 消费；原生鱼类图标与来源 |
| `mobile-crop-icons-2026-11-08.json` | `tools/sources/collect_mobile_crop_icons.py` 采集，`tools/export_mobile.py` 消费；按原生ID保存作物和种子精灵、纹理及版本证据 |
| `mobile-crop-harvest-2026-11-08.json` | `tools/sources/capture_mobile_crop_harvest.py` 采集，手机数据预检消费；同版原生收获经验逻辑与适用分支 |
| `mobile-forage-icons-2026-11-08.json` | `tools/sources/collect_mobile_forage_icons.py` 采集，手机数据导出消费；已收录采集品原生16px精灵与版本／纹理来源 |
| `mobile-forage-native-2026-11-08.json` | `tools/sources/capture_mobile_forage_native.py` 采集，`data/mobile_forage_sources.py`及手机数据预检消费；同版FTM生成、可拾取和地面物品语义，未升级原快照 |
| `mobile-detail-icons-2026-11-08.json` | `tools/sources/collect_mobile_detail_icons.py` 采集，`tools/mobile.mjs`直接消费；三品质星标、金币、能量与生命小图及原生矩形／IL证据 |
| `mobile-equipment-native-2026-11-08.json` | `tools/sources/capture_mobile_equipment_native.py`采集，手机装备适配与预检消费。同版原生等级、基础出售参考、提示属性、精灵矩形、青蛙伙伴及饰品弹射物防护的完整有限成员IL |
| `mobile-equipment-icons-2026-11-08.json` | `tools/sources/collect_mobile_equipment_icons.py`采集，手机装备导出与产物验证消费；按qualified原生ID保存8／16／20px真实精灵、矩形及来源 |
| `mobile-trinket-localization-2026-11-08.json` | `tools/sources/capture_mobile_trinket_localization.py`采集，手机装备适配与输入预检消费；仅同版原生饰品DisplayName引用的8个真实英文名称，不升级整个快照 |
| `mobile-artisan-icons-2026-11-08.json` | `tools/sources/collect_mobile_artisan_icons.py`有限采集，手机工匠导出与输入／产物检查消费；按Category=-26原生ID选择的同版16px图标、声明纹理与来源，不从参考图裁图 |
| `mobile-plants-native-2026-11-08.json` | `tools/sources/capture_mobile_plants_native.py`有限采集；手机植物适配、输入预检及模型消费。同版WildTrees资产、明确作者补充和树／果树／茶树／CustomBush必要完整语义，不是重放CP产生的完整Mod快照 |
| `mobile-plants-icons-2026-11-08.json` | `tools/sources/collect_mobile_plants_icons.py`有限采集；手机植物导出与实际产物检查消费。花／草药、种苗及木本产物按原生ID保存真实16px精灵，独立plants资源不跨分包借图 |
| `mobile-device-icons-2026-11-08.json` | `tools/sources/collect_mobile_device_icons.py`有限采集；手机设备导出与实际产物检查消费。同版原生机器16×32及磨坊64×128图像，新增设备按已声明纹理读取 |
| `mobile-animal-icons-2026-11-08.json` | `tools/sources/collect_mobile_animal_icons.py`有限采集；手机动物导出与实际产物检查消费。同版原生动物默认帧与畜产品精灵，按动物原生键／qualified物品ID保留矩形、版本及声明Mod纹理 |
| `mobile-catalogue-icons-2026-11-08.json` | `tools/sources/collect_mobile_catalogue_icons.py`复用已证精灵并有限补采；`tools/mobile-catalogue-icons.mjs`与实际产物检查消费。固定首页分类图标及原生矩形随主包提供，不以领域是否已加载或当前Mod结果决定图标 |

新增字段同时登记类型、单位、空值、来源、场景和版本；新增来源接入当前清单、实际读取者、构建输入与适用检查。快照升级和代码结构迁移分别维护；不得按日期、扩展名、Git 未跟踪状态或旧 review 是否提及来判断保留价值。

## 构建与机器事实入口

| 事实 | 权威入口与边界 |
| --- | --- |
| PC 生产输入、命令入口与资源 | `pipeline/src/stardew_guide/build/inputs.py` 的 `EXECUTION_INPUTS`、`ENTRY_INPUTS` 与 `RESOURCE_FILES`；新增模块必须同批接入导入、实际消费者和检查 |
| 构建阶段及数据装配 | [数据流](data-pipeline.md)与实际 `tools/build_unified.py`；只复制显式生产输入，不递归带入 tests／tools 或旧报告 |
| 共享核心与手机产物 | `tools/build_core.cjs`、`tools/export_mobile.py`、`tools/mobile.mjs`；输出职责见[目录说明](repository-layout.md) |
| 数据 schema、存储键与公开接口 | [架构合同索引](README.md#领域与公共合同索引)中对应所有者；不另维护易漂移的版本矩阵 |
| 当前正式产物、接受输入与发布 | [项目状态](../status.md)指向实际回执、保留输入及独立 review；历史输出字节不作为当前事实 |
| 完整功能内容基准 | `outputs/checks/current/functional-baseline/`；必须在接受候选前有真实比较输入，不先推进基准再自比 |
| 产品检查选择 | `tools/checks/run_checks.py` 注册表及 `--list`；文档轻量检查另由 `tools/checks/check_docs.py` 执行 |
| 综合图鉴覆盖台账 | `tools/checks/entity_coverage_inventory.py`、`tests/integration/check_entity_coverage_inventory.py` 和 `outputs/checks/current/entity-coverage-*.json`；必须绑定明确交付回执、build root 与正式 index |

覆盖生成器由一次 `entity_descriptions.cjs` 读取同批资源与数据槽，消费领域轻量 describe 和职业纯模型，记录原生身份、详情目标、分类、核心事实、获取与覆盖状态；不遍历完整 facet，也不成为产品输入。实际综合图鉴由公开 entries 和目录模型组合。已枚举数量、known／partial／unknown 与尚未评估分别表达，不把目录计数当作全游戏资料已经穷尽。维护台账通过不代表重新执行产品、浏览器或性能验收。

## 依赖声明与保留条件

普通构建与产品依赖的精确版本只在根依赖声明与锁文件维护。安装和预检的 CLI／环境优先级、错误行为见[环境准备](../development/setup.md#依赖声明与可发现运行环境)；可选的微信实际运行验收依赖按下表的独立用途管理。

| 依赖 | 真实消费者与保留条件 |
| --- | --- |
| Python 普通构建包 | 根 `requirements-build.txt`；普通来源读取及构建需要 json5，不要求 CLR 或游戏安装 |
| Python 采集包 | 根 `requirements-sources.txt`；pythonnet、clr_loader、cffi、pycparser 仅用于需要它们的采集工作 |
| `.build/dependencies/pylibs/` | 生产适配仍优先使用的真实本地包；预检参数不自动改变生产导入位置，替代环境通过实际消费者验收前保留 |
| 根 npm 依赖 | PC core 的 esbuild、独立 Taro 手机工程、工匠分包中纯JS gzip解码的fflate及Playwright等维护检查；统一由根 npm 锁定安装 |
| `.build/dependencies/html-qa/basichtml.cjs` | 仍被实际 DOM 检查使用的登记单文件；来源与版本由 `package.json` 的 `stardewGuide.vendoredDom` 维护，不能仅因 npm 安装同包就删除 |
| `.build/dependencies/wechat-qa/` | 官方 npm `miniprogram-automator`，用于连接微信开发者工具执行实际产物抽样运行及后续复验；本机验收安装版本由此目录的 package.json／package-lock.json 锁定，不进入产品、普通构建或手机工程依赖。保留至微信待验收与必要复验结束；实际消费者退出后按唯一清理入口处理 |
| Windows Google Chrome | 实际 PC／H5 浏览器检查；路径和版本由当前执行报告记录 |

html-qa 的来源曾完成官方 npm 文件直接字节比较，原验收保留其历史身份。当前离线预检只核对登记、路径、版本、存在性与 API，不联网、不生成指纹，也不声称每次重做上游比较。只有安装包替代全部真实消费者并完成验收后，登记的本地 fallback 才能退出。

pylibs 中无实际消费者的额外包不自动成为项目必需项；例如现有 Markdown 包没有当前源码消费者。清理必须按具体目标核对，并执行[单一维护入口](cleanup-execution.md#单一维护入口)；本页的保留条件不授予删除权限。
