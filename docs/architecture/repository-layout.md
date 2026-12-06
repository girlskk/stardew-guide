# 源码职责与目录

> 类型：目录说明；适用：全部现役源码与构建输出；状态：现役。

从下表选一个功能，再按要改的内容找文件。游戏事实和构建期计算主要在 `pipeline/`，浏览器和手机运行时的规则与界面在 `web/`。打开 PC 手册用根目录的 `index.html`，这个文件由构建生成。当前交付与验收见[项目状态](../status.md)。

## 按功能找源码

发现资料缺项时先看「数据入口」，数值、筛选或比较有误时看「计算或查询」。两端的页面分别维护，改措辞、布局和交互时直接进对应端的栏目。表中列的是可以着手阅读的文件，各功能的接口和规则见[领域合同索引](README.md#领域与公共合同索引)。

| 功能 | 数据入口 | 计算或查询 | PC 界面 | 手机界面 |
| --- | --- | --- | --- | --- |
| 综合图鉴 | 各领域提供实体资料，PC 由[目录组合](../../web/pc/features/items/directory.js)合并 | [PC 目录筛选](../../web/pc/features/catalogue/model.js)、[手机分类入口](../../web/mobile/src/features/catalogue/categories.ts) | [综合图鉴](../../web/pc/features/catalogue/view.js) | [图鉴首页](../../web/mobile/src/pages/catalogue/index.tsx) |
| 作物、种子与种植 | [共用种植事实](../../pipeline/data/planting_facts.py)、[手机作物资料](../../pipeline/data/mobile_crops.py) | [构建期收获规则](../../pipeline/domain/crops/harvest.py)、[共享种植模型](../../web/core/domains/crops/planting-model.mjs)、[共享季历](../../web/core/domains/crops/season-calendar.mjs) | [作物页面生成](../../pipeline/render/crop_page.py)、[作物交互](../../web/pc/features/crops/runtime.js) | [作物图鉴](../../web/mobile/src/crop/pages/crops/index.tsx)、[种子图鉴](../../web/mobile/src/crop/pages/seeds/index.tsx)、[种植规划](../../web/mobile/src/planting/pages/calendar/index.tsx)、[果树与灌木](../../web/mobile/src/planting/pages/woody/index.tsx)、[换季保肥](../../web/mobile/src/planting/pages/transition/index.tsx)、[蜂房收益](../../web/mobile/src/planting/pages/honey/index.tsx)、[木桶陈酿](../../web/mobile/src/planting/pages/aging/index.tsx) |
| 花、树与灌木 | [PC 作物输入](../../pipeline/render/crop_inputs.py)、[手机植物资料](../../pipeline/data/mobile_plants.py) | [手机植物查询](../../web/core/domains/plants/catalogue.ts) | [木本种植模板](../../pipeline/render/templates/crop-woody-embedded.html) | [植物目录](../../web/mobile/src/plants/pages/list/index.tsx) |
| 采集品 | [手机出现地点与季节](../../pipeline/data/mobile_forage_sources.py)、[手机采集资料](../../pipeline/data/mobile_forage.py) | [手机采集品筛选](../../web/core/domains/forage/catalogue.ts) | [综合图鉴](../../web/pc/features/catalogue/view.js) | [采集品目录](../../web/mobile/src/forage/pages/list/index.tsx) |
| 加工、工匠物品与设备 | [机器输入](../../pipeline/data/machine_data.py)、[设备资料](../../pipeline/data/processing_equipment.py)、[手机加工规划输入](../../pipeline/data/mobile_planning_processing.py) | [构建期加工记录](../../pipeline/domain/processing/records.py)、[PC 加工查询](../../web/pc/features/processing/application.js)、[手机加工规划](../../web/core/domains/processing/planning.ts) | [加工页面生成](../../pipeline/render/processing_page.py)、[加工交互](../../web/pc/features/processing/controls.js) | [工匠物品](../../web/mobile/src/artisan/pages/list/index.tsx)、[花蜜图鉴](../../web/mobile/src/honey/pages/list/index.tsx)、[花蜜详情](../../web/mobile/src/artisandetail/pages/honey/index.tsx)、[单件工匠详情](../../web/mobile/src/artisandetail/pages/item/index.tsx)、[设备](../../web/mobile/src/devices/pages/list/index.tsx)、[作物加工规划](../../web/mobile/src/processingplan/pages/routes/index.tsx) |
| 鱼类图鉴 | [手机鱼类资料](../../pipeline/data/mobile_fish.py) | [构建期售价矩阵](../../pipeline/domain/fish/prices.py)、[共享售价选择](../../web/core/domains/fish/prices.ts) | [鱼类页面生成](../../pipeline/render/fish_page.py)、[鱼类交互](../../web/pc/features/fish/runtime.js) | [鱼类列表](../../web/mobile/src/pages/fish-list/index.tsx)、[鱼类详情](../../web/mobile/src/pages/fish/index.tsx) |
| 钓点、鱼塘与熏鱼 | [鱼塘数据生成](../../pipeline/build/stages/fish_ponds.py)、[手机水域规划输入](../../pipeline/data/mobile_planning_waters.py) | 共享的[钓点期望](../../web/core/domains/fish/sites.mjs)、[鱼塘收益与材料](../../web/core/domains/fish/pond.mjs)、[熏鱼收益](../../web/core/domains/fish/smoking.mjs) | [鱼类应用](../../web/pc/features/fish/application.js)、[鱼塘界面](../../web/pc/features/fish/ponds.js) | [钓点图鉴](../../web/mobile/src/pages/sites/index.tsx)、[钓点详情](../../web/mobile/src/pages/site/index.tsx)、[钓点收益](../../web/mobile/src/waters/pages/sites/index.tsx)、[鱼塘赚钱](../../web/mobile/src/waters/pages/pond/index.tsx)、[鱼塘材料](../../web/mobile/src/waters/pages/pond-materials/index.tsx)、[熏鱼赚钱](../../web/mobile/src/waters/pages/smoking/index.tsx) |
| 动物、畜产品与养殖 | [动物资料](../../pipeline/data/animal_data.py)、[手机动物与畜产品](../../pipeline/data/mobile_animals.py) | [共享养殖、加工与史莱姆规划](../../web/core/domains/animals/planning.js) | [动物界面](../../web/pc/features/animals/view.js) | [动物目录](../../web/mobile/src/animals/pages/list/index.tsx)、[畜产品目录](../../web/mobile/src/animals/pages/products/index.tsx)、[养殖规划](../../web/mobile/src/livestock/pages/farm/index.tsx)、[畜产品加工](../../web/mobile/src/processingplan/pages/animal/index.tsx) |
| 料理、原料与配餐 | [料理载荷](../../pipeline/data/cooking_catalogue.py)、[手机料理资料](../../pipeline/data/mobile_cooking.py) | [共享配餐计算](../../web/core/domains/meals/pairing.js) | [料理界面](../../web/pc/features/cooking/view.js) | [料理目录](../../web/mobile/src/cooking/pages/list/index.tsx)、[原料反查](../../web/mobile/src/cooking/pages/ingredients/index.tsx)、[配餐](../../web/mobile/src/meals/pages/pairing/index.tsx)、[恢复性价比](../../web/mobile/src/meals/pages/recovery/index.tsx) |
| 装备、饰品与比较 | [装备原生事实](../../pipeline/data/combat_equipment.py)、[手机装备资料](../../pipeline/data/mobile_equipment.py) | [构建期装备属性换算](../../pipeline/domain/combat/equipment_values.py)、[共享装备比较](../../web/core/domains/equipment/comparison.js) | [战斗界面](../../web/pc/features/combat/view.js) | [装备目录](../../web/mobile/src/equipment/pages/list/index.tsx)、[饰品目录](../../web/mobile/src/equipment/pages/trinkets/index.tsx)、[装备比较](../../web/mobile/src/equipment/pages/compare/index.tsx) |
| 怪物、掉落与讨伐 | [原生战斗规则](../../pipeline/data/combat_rules.py)、[手机怪物资料](../../pipeline/data/mobile_monsters.py) | [PC 战斗查询](../../web/pc/features/combat/application.js)、[手机怪物查询](../../web/core/domains/monsters/catalogue.ts) | [战斗界面](../../web/pc/features/combat/view.js) | [怪物目录](../../web/mobile/src/monsters/pages/list/index.tsx)、[怪物详情](../../web/mobile/src/monsters/pages/item/index.tsx)、[掉落奖励详情](../../web/mobile/src/monsterrewards/pages/item/index.tsx) |

手机的一级入口是图鉴、规划和我的，页面与分包统一登记在[路由配置](../../web/mobile/src/app.config.ts)。PC 的多领域页面进入和装载见[PC 运行时](pc-runtime.md)。

功能地图串联规则、事实、页面和检查。实际文件按其输入输出和变化原因归到数据适配、规则、端内应用、界面、构建或验收，层内按实际所有领域维护。跨功能组件归所在端的共用 UI，领域模型只提供事实及业务结果。打包分组仍以真实加载路径和平台资源边界为准。多个领域或运行目标共用同一接口时，整理按[跨领域接口所有权](data-pipeline.md#跨领域接口的所有权)一次核对真实调用方。

PC 的[实体详情查询](../../web/pc/features/items/query.js)解析不同领域提供的事实，外壳管理请求的窗口、场景和生命周期。作物计算与加工规划共同消费[加工路线成本](../../web/core/domains/processing/route-costs.mjs)。手机种植与加工分包共用[作物分类](../../web/mobile/src/features/planning/crop-classification.ts)和[加工方式设置模型](../../web/mobile/src/features/planning/processing-ways.ts)，料理加载及置顶状态由[料理分包](../../web/mobile/src/cooking/data.ts)持有。

## 目录职责

```text
README.md / AGENTS.md                使用入口与执行约束
package.json / package-lock.json     根 JavaScript 依赖与命令
requirements-*.txt                   构建、采集和代码检查依赖
.editorconfig / ruff.toml            编辑器约定和 Python 格式检查
.vscode/settings.json               VS Code 的 Python 导入搜索路径
.prettier* / *.config.mjs            前端排版、脚本和样式检查
index.html                          构建生成的正式 PC 单文件手册
node_modules/                       本地安装的 JavaScript 依赖
pipeline/                           Python 包与数据生产根目录
  data/                             来源、事实与证据适配
  domain/                           显式输入的纯领域规则
  render/                           PC 页面模型与渲染
    templates/                     Python 渲染的 HTML 模板
  build/                            输入声明、组装与交付
    stages/                         在执行目录运行的数据／页面生产阶段
web/
  core/                             纯领域合同、校验、查询及跨端共享规则
  pc/
    contracts/                      PC 条件、数据与消息合同
    features/                       PC 领域模型、状态、应用与视图
    ui/                             PC 公共组件、表格与样式
    platform/                       载体解码、生命周期与显示状态调度
    shell/                          PC 外壳与导航装载
  mobile/                           React / TypeScript / Taro 工程
    config/
    src/app.config.ts               主包、普通分包与底部导航的路由登记
    src/pages/                      主包页面，包括图鉴、鱼类、规划与我的
    src/{features,ui,platform}/     端内流程、共用组件与平台 I/O
    src/<分包>/pages/                普通分包页面，具体路径见路由配置
tools/                              构建、采集、导出、检查与清理命令
tests/                              有效检查和复用夹具
  model/                            业务规则、查询及独立状态验证
  integration/                      契约、实际资料读回、装配和模拟组件
  runtime/{pc,h5,wechat}/             实际页面操作入口和对应端的用例
  fixtures/                         可复用测试样本
  helpers/                          多个入口共用的测试辅助
  performance/                      已审定的性能预算
data_sources/                       原始来源、证据及明确清单
.build/
  dependencies/                     仍有消费者的本地 pylibs 与 html-qa
  pc/
    browser-runtime/                PC 页面嵌入的浏览器编译资源
    current/                        正式工作产物、两环境报告和同批验证
    tmp/                            隔离的 PC 候选和复验明细
    validation/                     构建尝试和检查摘要
    release/                        线上发布回执
    exports/                        按需导出的中文手册
  mobile/
    inputs/                         H5 与微信共用资料及导出暂存
    h5/                             H5 正式产物、临时批次和验证
    weapp/                          微信正式项目、临时批次和验证
    validation/                     双端产物及共同检查结果
  maintenance/                     文档审计、清理清单和结果
  source-capture/                    已登记来源的采集暂存
  tests/                            隔离检查夹具及测试临时目录
  ruff/                             Ruff 工具缓存
```

## 构建产物的归属与生命周期

新增或修改 `.build/` 写入前，先从实际写入者、读取者和保留期限确定归属，再选上表中的现有目录。功能、测试名称和单次批次放在所属目录下。确有新的常驻一级目录需求时，在同批说明用途、读写入口及清理条件，并更新本节。

| 写入内容 | 归属与退出条件 |
| --- | --- |
| 正式构建及当前共享构建输入 | 使用对应端的 `current/` 或 `.build/mobile/inputs/current/`。验收同批新产物后再完成替换。PC 的正式入口和报告路径见[PC 开发指南](../development/pc.md#选择正式交付或临时验收)。 |
| 候选、调试构建和该批验收明细 | 归实际构建端的 `tmp/<批次>/`。手机共享资料的导出执行副本归 `.build/mobile/inputs/tmp/`。托管验收通过后清理本轮批次。仍用于排查或预览的项目保留至用途结束。 |
| 检查为本次执行生成的夹具 | 归 `.build/tests/<测试组>/<用途>/<本次运行>/`。每次运行使用自己的子目录，测试结束后清理本轮夹具。人工维护的独立预期和可复用夹具归 `tests/`。 |
| 需要留存的机器结论 | 正式产物回执归对应的 `validation/`，工作区维护回执归 `.build/maintenance/`。同用途结果按登记路径更新，历史执行身份留在原验收文档。手机验收回执放在 H5 和微信的正式交付目录外。 |
| 采集暂存、本地依赖及工具缓存 | 采集和候选来源归 `.build/source-capture/`，本地依赖和 Ruff 缓存沿用[维护清单](maintenance-inventory.md#依赖声明与保留条件)登记的路径。 |

变更写入目录时，同时核对默认命令、产物读取和检查入口，以及成功、失败和再次运行时的保留范围。清理按[单一维护入口](cleanup-execution.md#单一维护入口)执行。

## 常见跨功能改动

| 任务 | 主要入口与边界 |
| --- | --- |
| 读取新游戏字段或来源 | `pipeline/data/`；登记稳定 ID、版本、单位、空值和消费者 |
| 改价格、生长、产出等规则 | 从上表定位构建期 `domain/` 或运行时 `web/core/domains/` 的实际规则。纯规则接收显式事实，名称与来源读取归数据适配层 |
| 改 PC 生成内容或模板 | `render/`、`render/templates/`；同批更新构建声明 |
| 改 PC 交互 | `web/pc/features/<领域>/` 的 application/state/view/runtime；不要把领域规则加入 shell |
| 改共同实体详情 | `web/pc/features/items/` 组合各领域公开 facet；普通自身事实由 `data/item_details.py` 生产 |
| 改手机界面 | `web/mobile/src/pages/` 和各普通分包的 `pages/` 分别持有各自页面，`features/`、`ui/`、`platform/` 分别处理端内流程、共用组件与平台 I/O |
| 改手机查询或跨端规则 | `web/core/domains/` 对应领域。具体共享范围由 PC 的资源声明和两端实际导入确定，见下节 |
| 改构建与检查 | `tools/` 持有执行入口，`tests/` 按[测试组织与维护规范](../standards/test-organization.md)存放用例与夹具 |

## 当前入口与资源登记

`pipeline/build/inputs.py` 以仓库根为基准声明的生产输入及 `RESOURCE_FILES` 是 PC 构建复制依据。`prepare_execution` 在每个 profile 的独立执行目录中只复制声明内容，不能递归复制源码目录顺带带入工具、测试或旧报告。新增模块同时接入导入、实际消费者、构建与适用检查。

[PC 浏览器资源构建](../../tools/build_pc_runtime.cjs)把鱼类售价、职业目录、鱼类规划和作物规划使用的 TypeScript／ESM 入口编译到 `.build/pc/browser-runtime/`。PC 构建按[资源声明](../../pipeline/build/inputs.py)把同批资源复制到各场景的执行目录，组装和复验读取对应快照。养殖、配餐及装备差异的共享 JavaScript 由 PC 作为源文件嵌入。手机直接导入 `web/core` 中使用的模块。两端各自持有运行状态和存储。

[手机资料导出](../../tools/export_mobile.py)调用 `pipeline/build/mobile_export.py`，生成图鉴标准资料、原生图标及规划输入。场景执行、同批聚合和写入由 `build/` 编排，规划及跨图鉴关联的结构化投影归 `data/`。分开运行原版和 Mod 场景，执行副本只复制明确登记的输入。领域合同与查询归对应的 `web/core/domains/`。[app.config.ts](../../web/mobile/src/app.config.ts)登记页面与普通分包，[planning-data.json](../../web/mobile/planning-data.json)登记规划载荷与分包映射，[datasets.json](../../web/mobile/datasets.json)统一声明领域版本、profile 结构和两端交付格式。构建输入预检、资源复制、运行时加载和统一检查读取同一资料登记。

[构建资料准备入口](../../tools/mobile/prepare-data.ts)校验全部登记领域，核对标准资料与压缩内容，并生成工匠派生资料及轻量首页计数。手机图鉴定义分类和计数口径，构建与运行时共用手机的微信图标分包映射。[共用加载器](../../web/mobile/src/platform/delivered-data.ts)在运行时检查必要结构；压缩资料的解码边界见[手机压缩资料合同](mobile-development.md#手机压缩资料合同)。H5 从 `static/data/` 的固定路径按需读取资料，微信读取随附的主包或分包文件。鱼类两端交付 `catalogue.packed.json`，通用奖励独立装载。[手机构建入口](../../tools/mobile.mjs)提供 H5、微信构建和预览，实际路径、定向导出前置及检查命令见[手机开发指南](../development/mobile.md#检查与输出)。

Python 模块按实际职责入包；`tools/build_unified.py`、`tools/fish_report.py` 仅引导包路径并调用公开入口，生产代码不反向导入工具。各生成阶段以显式执行目录作为当前工作目录，源码位置不决定 JSON 输出位置。每个 profile 下的执行 `work/` 仅表示隔离运行空间，不能当作已退出的仓库源码根。

仓库命令将仓库根加入 Python 搜索路径，场景执行器将当前执行根加入子进程搜索路径。两者分别从自己的根目录导入 `pipeline`。场景的 `pipeline/__init__.py` 与所需模块按生产清单复制，阶段使用 `python -m pipeline.build.stages.<阶段>` 启动。

## 数据、依赖与输出

版本管理范围按[维护清单](maintenance-inventory.md#版本管理与文件分类)确认。原始游戏与 Mod 来源、本机依赖按[环境与数据准备](../development/setup.md)配置。普通构建要求明确声明的数据来源，缺失时报告错误。

`.build/dependencies/pylibs`、`.build/dependencies/html-qa` 等仍有消费者的依赖，在替代环境通过实际验收前保留。当前运行准备见 [维护清单](maintenance-inventory.md)。`.build/dependencies/` 作为实际依赖受清理工具内置保护。证据数量与实际版本以现役 manifest 为准，目录文档不复制每批数量。

`.build` 同时包含可再生执行文件和仍有比较用途的接受输入，不能按缓存目录名整体删除。当前接受身份见 [项目状态](../status.md)，清理遵循 [唯一维护入口](cleanup-execution.md#单一维护入口)。
